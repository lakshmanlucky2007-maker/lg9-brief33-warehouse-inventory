const Item = require('../models/Item');
const Warehouse = require('../models/Warehouse');

const MAX_ITEMS_PER_WAREHOUSE = 5;

const escapeRegex = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

// POST /api/items (Enforces Limit Rule: max 5 items/warehouse & Data Rule: stock >= 0, unique SKU)
const addItem = async (req, res, next) => {
  try {
    const { warehouseId, sku, name, category, quantity, unitPrice } = req.body || {};

    if (
      typeof warehouseId !== 'string' ||
      typeof sku !== 'string' ||
      typeof name !== 'string' ||
      !warehouseId.trim() ||
      !sku.trim() ||
      !name.trim()
    ) {
      return res.status(400).json({
        success: false,
        message: 'warehouseId, sku, and name are required.',
      });
    }

    const parsedQty = quantity === undefined ? 0 : Number(quantity);
    if (!Number.isInteger(parsedQty) || parsedQty < 0) {
      return res.status(400).json({
        success: false,
        message: 'Data Rule: Quantity must be a non-negative integer.',
      });
    }

    const parsedPrice = unitPrice === undefined ? 0 : Number(unitPrice);
    if (Number.isNaN(parsedPrice) || parsedPrice < 0) {
      return res.status(400).json({
        success: false,
        message: 'Unit price cannot be negative.',
      });
    }

    const warehouse = await Warehouse.findById(warehouseId.trim());
    if (!warehouse) {
      return res.status(404).json({
        success: false,
        message: 'Warehouse not found.',
      });
    }

    // Limit Rule: a warehouse can hold at most 5 items
    const currentCount = await Item.countDocuments({ warehouseId: warehouse._id });
    if (currentCount >= MAX_ITEMS_PER_WAREHOUSE) {
      return res.status(400).json({
        success: false,
        message: `Limit Rule: ${warehouse.name} already holds ${MAX_ITEMS_PER_WAREHOUSE} items.`,
      });
    }

    const item = await Item.create({
      warehouseId: warehouse._id,
      sku: sku.trim().toUpperCase(),
      name: name.trim(),
      category: typeof category === 'string' && category.trim() ? category.trim() : 'General',
      quantity: parsedQty,
      unitPrice: parsedPrice,
      createdBy: req.user.userId,
    });

    await item.populate('warehouseId', 'name location');

    res.status(201).json({
      success: true,
      message: 'Item added successfully.',
      data: item,
    });
  } catch (error) {
    next(error);
  }
};

// GET /api/items (Supports optional warehouseId, category, and search filters)
const getAllItems = async (req, res, next) => {
  try {
    const filter = {};

    if (typeof req.query.warehouseId === 'string' && req.query.warehouseId.trim()) {
      filter.warehouseId = req.query.warehouseId.trim();
    }

    if (typeof req.query.category === 'string' && req.query.category.trim()) {
      filter.category = new RegExp(`^${escapeRegex(req.query.category.trim())}$`, 'i');
    }

    if (typeof req.query.search === 'string' && req.query.search.trim()) {
      const regex = new RegExp(escapeRegex(req.query.search.trim()), 'i');
      filter.$or = [{ name: regex }, { sku: regex }, { category: regex }];
    }

    const allowedSorts = ['name', 'quantity', 'unitPrice', 'createdAt'];
    const sortField = allowedSorts.includes(req.query.sort) ? req.query.sort : 'name';
    const sortOrder = req.query.order === 'desc' ? -1 : 1;

    const items = await Item.find(filter)
      .populate('warehouseId', 'name location')
      .sort({ [sortField]: sortOrder });

    res.status(200).json({
      success: true,
      count: items.length,
      data: items,
    });
  } catch (error) {
    next(error);
  }
};

// GET /api/items/:id
const getItemById = async (req, res, next) => {
  try {
    const item = await Item.findById(req.params.id).populate('warehouseId', 'name location');
    if (!item) {
      return res.status(404).json({
        success: false,
        message: 'Item not found.',
      });
    }

    res.status(200).json({
      success: true,
      data: item,
    });
  } catch (error) {
    next(error);
  }
};

// PUT /api/items/:id (Re-checks Limit Rule when moving an item to another warehouse)
const updateItem = async (req, res, next) => {
  try {
    const body = req.body || {};
    if (body.quantity !== undefined || body.sku !== undefined) {
      return res.status(400).json({
        success: false,
        message: 'Use PATCH /api/items/:id/stock to adjust quantity; SKU cannot be changed.',
      });
    }

    const item = await Item.findById(req.params.id);
    if (!item) {
      return res.status(404).json({
        success: false,
        message: 'Item not found.',
      });
    }

    const { name, category, unitPrice, warehouseId } = body;

    if (typeof warehouseId === 'string' && warehouseId.trim() !== item.warehouseId.toString()) {
      const targetWarehouse = await Warehouse.findById(warehouseId.trim());
      if (!targetWarehouse) {
        return res.status(404).json({
          success: false,
          message: 'Warehouse not found.',
        });
      }

      const targetCount = await Item.countDocuments({
        warehouseId: targetWarehouse._id,
        _id: { $ne: item._id },
      });

      if (targetCount >= MAX_ITEMS_PER_WAREHOUSE) {
        return res.status(400).json({
          success: false,
          message: `Limit Rule: ${targetWarehouse.name} already holds ${MAX_ITEMS_PER_WAREHOUSE} items.`,
        });
      }

      item.warehouseId = targetWarehouse._id;
    }

    if (typeof name === 'string' && name.trim()) item.name = name.trim();
    if (typeof category === 'string' && category.trim()) item.category = category.trim();
    if (unitPrice !== undefined) {
      const parsedPrice = Number(unitPrice);
      if (Number.isNaN(parsedPrice) || parsedPrice < 0) {
        return res.status(400).json({
          success: false,
          message: 'Unit price cannot be negative.',
        });
      }
      item.unitPrice = parsedPrice;
    }

    await item.save();
    await item.populate('warehouseId', 'name location');

    res.status(200).json({
      success: true,
      message: 'Item updated successfully.',
      data: item,
    });
  } catch (error) {
    next(error);
  }
};

// PATCH /api/items/:id/stock (Access Rule: only admin removes stock; Data Rule: stock never below 0)
const adjustStock = async (req, res, next) => {
  try {
    const rawChange = req.body ? req.body.change : undefined;
    const parsedChange = typeof rawChange === 'boolean' || rawChange === '' || rawChange === null ? NaN : Number(rawChange);
    if (!Number.isInteger(parsedChange) || parsedChange === 0) {
      return res.status(400).json({
        success: false,
        message: 'Stock change must be a non-zero integer.',
      });
    }

    // Access Rule: only supervisors (admin) can remove stock
    if (parsedChange < 0 && req.user.role !== 'admin') {
      return res.status(403).json({
        success: false,
        message: 'Only supervisors (admin) can remove stock.',
      });
    }

    const existingItem = await Item.findById(req.params.id);
    if (!existingItem) {
      return res.status(404).json({
        success: false,
        message: 'Item not found.',
      });
    }

    const minRequired = parsedChange < 0 ? -parsedChange : 0;

    // Atomic update with stock guard (Data Rule)
    const updatedItem = await Item.findOneAndUpdate(
      { _id: req.params.id, quantity: { $gte: minRequired } },
      { $inc: { quantity: parsedChange } },
      { new: true }
    ).populate('warehouseId', 'name location');

    if (!updatedItem) {
      return res.status(400).json({
        success: false,
        message: `Data Rule: Stock cannot go negative. Current stock is ${existingItem.quantity}.`,
      });
    }

    res.status(200).json({
      success: true,
      message: 'Stock updated successfully.',
      data: updatedItem,
    });
  } catch (error) {
    next(error);
  }
};

// DELETE /api/items/:id (Admin only - Access Rule)
const deleteItem = async (req, res, next) => {
  try {
    const item = await Item.findByIdAndDelete(req.params.id);
    if (!item) {
      return res.status(404).json({
        success: false,
        message: 'Item not found.',
      });
    }

    res.status(200).json({
      success: true,
      message: 'Item deleted successfully.',
    });
  } catch (error) {
    next(error);
  }
};

module.exports = {
  addItem,
  getAllItems,
  getItemById,
  updateItem,
  adjustStock,
  deleteItem,
};
