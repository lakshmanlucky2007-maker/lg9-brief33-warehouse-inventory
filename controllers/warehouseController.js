// CRUD handlers for Warehouses (admin writes, any logged-in user reads)
const Warehouse = require('../models/Warehouse');
const Item = require('../models/Item');

// POST /api/warehouses (admin only)
const createWarehouse = async (req, res, next) => {
  try {
    const name = req.body.name.trim();
    const location = req.body.location.trim();
    const managerName = req.body.managerName ? req.body.managerName.trim() : '';
    const managerEmail = req.body.managerEmail ? req.body.managerEmail.trim().toLowerCase() : '';

    const existing = await Warehouse.findOne({ name });
    if (existing) {
      return res.status(409).json({
        success: false,
        error: 'Warehouse name already exists',
      });
    }

    const warehouse = await Warehouse.create({
      name,
      location,
      managerName,
      managerEmail,
    });

    return res.status(201).json({
      success: true,
      data: warehouse,
    });
  } catch (error) {
    return next(error);
  }
};

// GET /api/warehouses (any authenticated user)
const getWarehouses = async (req, res, next) => {
  try {
    const [warehouses, counts] = await Promise.all([
      Warehouse.find().sort({ name: 1 }).lean(),
      Item.aggregate([{ $group: { _id: '$warehouseId', count: { $sum: 1 } } }]),
    ]);

    const countMap = new Map(counts.map((entry) => [String(entry._id), entry.count]));
    const data = warehouses.map((wh) => ({
      ...wh,
      itemCount: countMap.get(String(wh._id)) || 0,
    }));

    return res.status(200).json({
      success: true,
      count: data.length,
      data,
    });
  } catch (error) {
    return next(error);
  }
};

// GET /api/warehouses/:id (any authenticated user)
const getWarehouseById = async (req, res, next) => {
  try {
    const warehouse = await Warehouse.findById(req.params.id).lean();
    if (!warehouse) {
      return res.status(404).json({
        success: false,
        error: 'Warehouse not found',
      });
    }

    const itemCount = await Item.countDocuments({ warehouseId: warehouse._id });

    return res.status(200).json({
      success: true,
      data: { ...warehouse, itemCount },
    });
  } catch (error) {
    return next(error);
  }
};

// PUT /api/warehouses/:id (admin only)
const updateWarehouse = async (req, res, next) => {
  try {
    const warehouse = await Warehouse.findById(req.params.id);
    if (!warehouse) {
      return res.status(404).json({
        success: false,
        error: 'Warehouse not found',
      });
    }

    const { name, location, managerName, managerEmail } = req.body;
    if (name !== undefined) warehouse.name = name.trim();
    if (location !== undefined) warehouse.location = location.trim();
    if (managerName !== undefined) warehouse.managerName = managerName.trim();
    if (managerEmail !== undefined) warehouse.managerEmail = managerEmail.trim().toLowerCase();

    await warehouse.save();

    return res.status(200).json({
      success: true,
      data: warehouse,
    });
  } catch (error) {
    return next(error);
  }
};

// DELETE /api/warehouses/:id (admin only; blocked if warehouse still holds items)
const deleteWarehouse = async (req, res, next) => {
  try {
    const warehouse = await Warehouse.findById(req.params.id);
    if (!warehouse) {
      return res.status(404).json({
        success: false,
        error: 'Warehouse not found',
      });
    }

    const itemCount = await Item.countDocuments({ warehouseId: warehouse._id });
    if (itemCount > 0) {
      return res.status(400).json({
        success: false,
        error: 'Cannot delete warehouse while it still contains items',
      });
    }

    await warehouse.deleteOne();

    return res.status(200).json({
      success: true,
      message: 'Warehouse deleted',
    });
  } catch (error) {
    return next(error);
  }
};

module.exports = {
  createWarehouse,
  getWarehouses,
  getWarehouseById,
  updateWarehouse,
  deleteWarehouse,
};
