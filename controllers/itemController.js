// CRUD handlers for Items, enforcing the Limit Rule (max 5/warehouse), Data Rule, and CSV stream export
const { pipeline } = require('stream');
const Item = require('../models/Item');
const Warehouse = require('../models/Warehouse');
const { createItemCsvTransform } = require('../utils/csvTransform');
const { logError } = require('../utils/logger');

const MAX_ITEMS_PER_WAREHOUSE = 5;

// Escapes special regex characters in user search text
const escapeRegex = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

// Counts items in a warehouse (optionally excluding one item ID when moving)
const countItemsInWarehouse = (warehouseId, excludeId) => {
  const filter = { warehouseId };
  if (excludeId) filter._id = { $ne: excludeId };
  return Item.countDocuments(filter);
};

// Builds MongoDB filter and sort objects from validated query parameters
const buildQueryOptions = async (query) => {
  const filter = {};

  if (query.warehouseId && query.warehouseId.trim()) {
    filter.warehouseId = query.warehouseId.trim();
  }
  if (query.category && query.category.trim()) {
    const safeCat = escapeRegex(query.category.trim());
    filter.category = new RegExp(`^${safeCat}$`, 'i');
  }
  if (query.search && query.search.trim()) {
    // Multi-word case-insensitive search across item name, SKU, category, and warehouse name
    const tokens = query.search.trim().split(/\s+/).filter(Boolean);
    const andClauses = await Promise.all(
      tokens.map(async (tok) => {
        const regex = new RegExp(escapeRegex(tok), 'i');
        const matchingWhIds = await Warehouse.find({
          $or: [{ name: regex }, { location: regex }],
        }).distinct('_id');

        const orFields = [{ name: regex }, { sku: regex }, { category: regex }];
        if (matchingWhIds.length > 0) {
          orFields.push({ warehouseId: { $in: matchingWhIds } });
        }
        return { $or: orFields };
      })
    );

    if (andClauses.length === 1) {
      filter.$or = andClauses[0].$or;
    } else if (andClauses.length > 1) {
      filter.$and = andClauses;
    }
  }

  const sortField = query.sort || 'name';
  const sortDirection = query.order && query.order.toLowerCase() === 'desc' ? -1 : 1;
  const sortOption = { [sortField]: sortDirection };

  return { filter, sortOption };
};

// POST /api/items — creates a new item after checking Warehouse existence, unique SKU, and Limit Rule
const createItem = async (req, res, next) => {
  try {
    const warehouseId = req.body.warehouseId.trim();
    const sku = req.body.sku.trim().toUpperCase();
    const name = req.body.name.trim();
    const category = req.body.category !== undefined ? req.body.category.trim() || 'General' : 'General';
    const quantity = req.body.quantity !== undefined ? req.body.quantity : 0;
    const unitPrice = req.body.unitPrice !== undefined ? req.body.unitPrice : 0;

    const warehouse = await Warehouse.findById(warehouseId);
    if (!warehouse) {
      return res.status(404).json({
        success: false,
        error: 'Warehouse not found',
      });
    }

    // Data Rule: every SKU must be unique
    const duplicate = await Item.findOne({ sku });
    if (duplicate) {
      return res.status(409).json({
        success: false,
        error: 'Duplicate SKU: an item with this SKU already exists',
      });
    }

    // Limit Rule: at most 5 items per warehouse
    const used = await countItemsInWarehouse(warehouseId);
    if (used >= MAX_ITEMS_PER_WAREHOUSE) {
      return res.status(400).json({
        success: false,
        error: `Limit Rule: ${warehouse.name} already holds ${MAX_ITEMS_PER_WAREHOUSE} items`,
      });
    }

    const item = await Item.create({
      warehouseId,
      sku,
      name,
      category,
      quantity,
      unitPrice,
      createdBy: req.user.id,
    });

    await item.populate('warehouseId', 'name');

    return res.status(201).json({
      success: true,
      data: item,
    });
  } catch (error) {
    return next(error);
  }
};

// GET /api/items — supports warehouseId, category, search, sort, order; populates warehouse name
const getItems = async (req, res, next) => {
  try {
    const { filter, sortOption } = await buildQueryOptions(req.query);
    const items = await Item.find(filter)
      .populate('warehouseId', 'name')
      .sort(sortOption);

    return res.status(200).json({
      success: true,
      count: items.length,
      data: items,
    });
  } catch (error) {
    return next(error);
  }
};

// GET /api/items/export/csv — streams CSV using Mongoose cursor + custom Transform + stream.pipeline
const exportItemsCsv = async (req, res, next) => {
  try {
    const { filter, sortOption } = await buildQueryOptions(req.query);

    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="warehouse-items.csv"');

    const cursor = Item.find(filter)
      .populate('warehouseId', 'name')
      .sort(sortOption)
      .cursor();

    const csvTransform = createItemCsvTransform();

    pipeline(cursor, csvTransform, res, async (err) => {
      if (err) {
        if (err.code === 'ERR_STREAM_PREMATURE_CLOSE') return;
        await logError(req, err);
        if (!res.headersSent) {
          res.status(500).json({ success: false, error: 'Failed to export CSV' });
        } else {
          res.end();
        }
      }
    });
  } catch (error) {
    return next(error);
  }
};

// GET /api/items/:id — returns a single item
const getItemById = async (req, res, next) => {
  try {
    const item = await Item.findById(req.params.id).populate('warehouseId', 'name');
    if (!item) {
      return res.status(404).json({
        success: false,
        error: 'Item not found',
      });
    }

    return res.status(200).json({
      success: true,
      data: item,
    });
  } catch (error) {
    return next(error);
  }
};

// PUT /api/items/:id — updates name, category, unitPrice or warehouseId (re-checks Limit Rule on move)
const updateItem = async (req, res, next) => {
  try {
    const item = await Item.findById(req.params.id);
    if (!item) {
      return res.status(404).json({
        success: false,
        error: 'Item not found',
      });
    }

    const { name, category, unitPrice, warehouseId } = req.body;

    // Re-check Limit Rule when moving item to a different warehouse
    if (warehouseId && String(warehouseId.trim()) !== String(item.warehouseId)) {
      const targetId = warehouseId.trim();
      const targetWarehouse = await Warehouse.findById(targetId);
      if (!targetWarehouse) {
        return res.status(404).json({
          success: false,
          error: 'Warehouse not found',
        });
      }

      const used = await countItemsInWarehouse(targetId, item._id);
      if (used >= MAX_ITEMS_PER_WAREHOUSE) {
        return res.status(400).json({
          success: false,
          error: `Limit Rule: ${targetWarehouse.name} already holds ${MAX_ITEMS_PER_WAREHOUSE} items`,
        });
      }

      item.warehouseId = targetId;
    }

    if (name !== undefined) item.name = name.trim();
    if (category !== undefined) item.category = category.trim() || 'General';
    if (unitPrice !== undefined) item.unitPrice = unitPrice;

    await item.save();
    await item.populate('warehouseId', 'name');

    return res.status(200).json({
      success: true,
      data: item,
    });
  } catch (error) {
    return next(error);
  }
};

// PATCH /api/items/:id/stock — atomic $inc with $gte guard so stock never drops below 0
const adjustStock = async (req, res, next) => {
  try {
    const { change } = req.body;
    const minQuantityRequired = change < 0 ? -change : 0;

    const updatedItem = await Item.findOneAndUpdate(
      { _id: req.params.id, quantity: { $gte: minQuantityRequired } },
      { $inc: { quantity: change } },
      { new: true }
    ).populate('warehouseId', 'name');

    if (!updatedItem) {
      const exists = await Item.exists({ _id: req.params.id });
      if (!exists) {
        return res.status(404).json({
          success: false,
          error: 'Item not found',
        });
      }
      return res.status(400).json({
        success: false,
        error: 'Data Rule: stock cannot go below zero',
      });
    }

    return res.status(200).json({
      success: true,
      data: updatedItem,
    });
  } catch (error) {
    return next(error);
  }
};

// DELETE /api/items/:id — admin only
const deleteItem = async (req, res, next) => {
  try {
    const item = await Item.findById(req.params.id);
    if (!item) {
      return res.status(404).json({
        success: false,
        error: 'Item not found',
      });
    }

    await item.deleteOne();

    return res.status(200).json({
      success: true,
      message: 'Item deleted',
    });
  } catch (error) {
    return next(error);
  }
};

module.exports = {
  MAX_ITEMS_PER_WAREHOUSE,
  createItem,
  getItems,
  exportItemsCsv,
  getItemById,
  updateItem,
  adjustStock,
  deleteItem,
};
