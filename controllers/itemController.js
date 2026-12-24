/**
 * LG9 – Brief 33: Warehouse Inventory
 * Role 4: Pappireddy Charan Reddy (252U1R9118)
 * Responsibility: CRUD operations on Items, stock adjustments & Limit Rule enforcement
 */

const Item = require('../models/Item');
const Bin = require('../models/Bin');

const BIN_POPULATE_FIELDS = 'code zone capacity currentLoad';

/**
 * @desc    Create a new inventory item in a bin (enforces Limit Rule & Data Rule)
 * @route   POST /api/items
 * @access  Protected
 */
const createItem = async (req, res, next) => {
  try {
    const { name, sku, category, quantity = 0, unit = 'pcs', bin: binId } = req.body;
    const normalizedSku = sku.toUpperCase().trim();
    const initialQty = Number(quantity);

    const existingSku = await Item.findOne({ sku: normalizedSku });
    if (existingSku) {
      res.status(409);
      throw new Error(`Item with SKU '${normalizedSku}' already exists`);
    }

    const targetBin = await Bin.findById(binId);
    if (!targetBin) {
      res.status(404);
      throw new Error('Target bin not found');
    }

    // Limit Rule: A bin has a capacity limit
    if (targetBin.currentLoad + initialQty > targetBin.capacity) {
      res.status(400);
      throw new Error(
        `Limit Rule violation: Adding ${initialQty} unit(s) exceeds bin '${targetBin.code}' capacity (currentLoad: ${targetBin.currentLoad}, capacity: ${targetBin.capacity}, available: ${targetBin.capacity - targetBin.currentLoad})`
      );
    }

    const item = await Item.create({
      name: name.trim(),
      sku: normalizedSku,
      category: category ? category.trim() : 'General',
      quantity: initialQty,
      unit: unit ? unit.trim() : 'pcs',
      bin: targetBin._id,
      createdBy: req.user._id,
    });

    if (initialQty > 0) {
      targetBin.currentLoad += initialQty;
      await targetBin.save();
    }

    const populated = await item.populate('bin', BIN_POPULATE_FIELDS);

    return res.status(201).json({
      success: true,
      message: 'Item created successfully',
      data: populated,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * @desc    Get all inventory items (supports optional ?bin= and ?category= filters)
 * @route   GET /api/items
 * @access  Protected
 */
const getItems = async (req, res, next) => {
  try {
    const filter = {};
    if (req.query.bin) {
      filter.bin = req.query.bin;
    }
    if (req.query.category) {
      filter.category = req.query.category;
    }

    const items = await Item.find(filter)
      .populate('bin', BIN_POPULATE_FIELDS)
      .sort({ createdAt: -1 });

    return res.status(200).json({
      success: true,
      count: items.length,
      data: items,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * @desc    Get single item by ID
 * @route   GET /api/items/:id
 * @access  Protected
 */
const getItemById = async (req, res, next) => {
  try {
    const item = await Item.findById(req.params.id).populate('bin', BIN_POPULATE_FIELDS);
    if (!item) {
      res.status(404);
      throw new Error('Item not found');
    }

    return res.status(200).json({
      success: true,
      data: item,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * @desc    Update item metadata, bin assignment, or quantity (enforces Access, Data & Limit rules)
 * @route   PUT /api/items/:id
 * @access  Protected
 */
const updateItem = async (req, res, next) => {
  try {
    const item = await Item.findById(req.params.id);
    if (!item) {
      res.status(404);
      throw new Error('Item not found');
    }

    const { name, sku, category, unit, quantity, bin: newBinId } = req.body;

    if (sku !== undefined) {
      const normalizedSku = String(sku).toUpperCase().trim();
      const duplicate = await Item.findOne({
        sku: normalizedSku,
        _id: { $ne: item._id },
      });
      if (duplicate) {
        res.status(409);
        throw new Error(`Another item with SKU '${normalizedSku}' already exists`);
      }
      item.sku = normalizedSku;
    }

    const nextQuantity = quantity !== undefined ? Number(quantity) : item.quantity;

    // Data Rule: Stock cannot go negative
    if (nextQuantity < 0) {
      res.status(400);
      throw new Error('Data Rule violation: Stock cannot go negative');
    }

    // Access Rule: Only supervisors can remove stock
    if (nextQuantity < item.quantity && req.user.role !== 'supervisor') {
      res.status(403);
      throw new Error('Access Rule violation: Only supervisors can remove stock');
    }

    const currentBin = await Bin.findById(item.bin);
    const isMovingBin = newBinId && String(newBinId) !== String(item.bin);

    if (isMovingBin) {
      const targetBin = await Bin.findById(newBinId);
      if (!targetBin) {
        res.status(404);
        throw new Error('Target bin not found');
      }

      // Limit Rule on destination bin
      if (targetBin.currentLoad + nextQuantity > targetBin.capacity) {
        res.status(400);
        throw new Error(
          `Limit Rule violation: Moving ${nextQuantity} unit(s) exceeds bin '${targetBin.code}' capacity (${targetBin.currentLoad}/${targetBin.capacity})`
        );
      }

      if (currentBin) {
        currentBin.currentLoad = Math.max(0, currentBin.currentLoad - item.quantity);
        await currentBin.save();
      }

      targetBin.currentLoad += nextQuantity;
      await targetBin.save();
      item.bin = targetBin._id;
    } else if (nextQuantity !== item.quantity && currentBin) {
      const delta = nextQuantity - item.quantity;

      // Limit Rule on same bin when increasing quantity
      if (delta > 0 && currentBin.currentLoad + delta > currentBin.capacity) {
        res.status(400);
        throw new Error(
          `Limit Rule violation: Increasing stock by ${delta} exceeds bin '${currentBin.code}' capacity (${currentBin.currentLoad}/${currentBin.capacity})`
        );
      }

      currentBin.currentLoad = Math.max(0, currentBin.currentLoad + delta);
      await currentBin.save();
    }

    if (name !== undefined) item.name = String(name).trim();
    if (category !== undefined) item.category = String(category).trim();
    if (unit !== undefined) item.unit = String(unit).trim();
    item.quantity = nextQuantity;

    await item.save();
    const populated = await item.populate('bin', BIN_POPULATE_FIELDS);

    return res.status(200).json({
      success: true,
      message: 'Item updated successfully',
      data: populated,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * @desc    Add stock to an existing item (enforces Limit Rule)
 * @route   PATCH /api/items/:id/add-stock
 * @access  Protected (staff & supervisor)
 */
const addStock = async (req, res, next) => {
  try {
    const amount = Number(req.body.amount);
    const item = await Item.findById(req.params.id);
    if (!item) {
      res.status(404);
      throw new Error('Item not found');
    }

    const bin = await Bin.findById(item.bin);
    if (!bin) {
      res.status(404);
      throw new Error('Assigned bin not found');
    }

    // Limit Rule: A bin has a capacity limit
    if (bin.currentLoad + amount > bin.capacity) {
      res.status(400);
      throw new Error(
        `Limit Rule violation: Adding ${amount} unit(s) exceeds bin '${bin.code}' capacity (currentLoad: ${bin.currentLoad}, capacity: ${bin.capacity}, available: ${bin.capacity - bin.currentLoad})`
      );
    }

    item.quantity += amount;
    bin.currentLoad += amount;

    await item.save();
    await bin.save();

    const populated = await item.populate('bin', BIN_POPULATE_FIELDS);

    return res.status(200).json({
      success: true,
      message: `Added ${amount} unit(s) to '${item.name}'`,
      data: populated,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * @desc    Remove stock from an existing item (enforces Supervisor Access Rule & non-negative Data Rule)
 * @route   PATCH /api/items/:id/remove-stock
 * @access  Protected + Supervisor Only (requireSupervisor)
 */
const removeStock = async (req, res, next) => {
  try {
    const amount = Number(req.body.amount);
    const item = await Item.findById(req.params.id);
    if (!item) {
      res.status(404);
      throw new Error('Item not found');
    }

    // Data Rule: Stock cannot go negative
    if (item.quantity - amount < 0) {
      res.status(400);
      throw new Error(
        `Data Rule violation: Stock cannot go negative (available: ${item.quantity}, attempted removal: ${amount})`
      );
    }

    const bin = await Bin.findById(item.bin);

    item.quantity -= amount;
    await item.save();

    if (bin) {
      bin.currentLoad = Math.max(0, bin.currentLoad - amount);
      await bin.save();
    }

    const populated = await item.populate('bin', BIN_POPULATE_FIELDS);

    return res.status(200).json({
      success: true,
      message: `Removed ${amount} unit(s) from '${item.name}'`,
      data: populated,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * @desc    Delete an item and release its load from its bin
 * @route   DELETE /api/items/:id
 * @access  Protected
 */
const deleteItem = async (req, res, next) => {
  try {
    const item = await Item.findById(req.params.id);
    if (!item) {
      res.status(404);
      throw new Error('Item not found');
    }

    if (item.quantity > 0 && req.user.role !== 'supervisor') {
      res.status(403);
      throw new Error(
        'Access Rule violation: Only supervisors can delete an item that currently holds stock'
      );
    }

    const bin = await Bin.findById(item.bin);
    if (bin && item.quantity > 0) {
      bin.currentLoad = Math.max(0, bin.currentLoad - item.quantity);
      await bin.save();
    }

    await item.deleteOne();

    return res.status(200).json({
      success: true,
      message: `Item '${item.name}' (${item.sku}) deleted successfully`,
    });
  } catch (error) {
    next(error);
  }
};

module.exports = {
  createItem,
  getItems,
  getItemById,
  updateItem,
  addStock,
  removeStock,
  deleteItem,
};
