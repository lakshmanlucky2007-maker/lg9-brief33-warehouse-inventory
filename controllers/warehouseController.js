const Warehouse = require('../models/Warehouse');
const Item = require('../models/Item');

// POST /api/warehouses (Admin only - Access Rule)
const addWarehouse = async (req, res, next) => {
  try {
    const { name, location, managerName, managerEmail } = req.body;

    if (
      typeof name !== 'string' ||
      typeof location !== 'string' ||
      !name.trim() ||
      !location.trim()
    ) {
      return res.status(400).json({
        success: false,
        message: 'Warehouse name and location are required.',
      });
    }

    const warehouse = await Warehouse.create({
      name: name.trim(),
      location: location.trim(),
      managerName: typeof managerName === 'string' ? managerName.trim() : '',
      managerEmail: typeof managerEmail === 'string' ? managerEmail.trim().toLowerCase() : '',
    });

    res.status(201).json({
      success: true,
      message: 'Warehouse added successfully.',
      data: warehouse,
    });
  } catch (error) {
    next(error);
  }
};

// GET /api/warehouses
const getAllWarehouses = async (req, res, next) => {
  try {
    const warehouses = await Warehouse.find().sort({ name: 1 });
    const data = await Promise.all(
      warehouses.map(async (wh) => ({
        ...wh.toObject(),
        itemCount: await Item.countDocuments({ warehouseId: wh._id }),
      }))
    );

    res.status(200).json({
      success: true,
      count: data.length,
      data,
    });
  } catch (error) {
    next(error);
  }
};

// GET /api/warehouses/:id
const getWarehouseById = async (req, res, next) => {
  try {
    const warehouse = await Warehouse.findById(req.params.id);
    if (!warehouse) {
      return res.status(404).json({
        success: false,
        message: 'Warehouse not found.',
      });
    }

    const itemCount = await Item.countDocuments({ warehouseId: warehouse._id });
    res.status(200).json({
      success: true,
      data: { ...warehouse.toObject(), itemCount },
    });
  } catch (error) {
    next(error);
  }
};

// PUT /api/warehouses/:id (Admin only - Access Rule)
const updateWarehouse = async (req, res, next) => {
  try {
    const updates = {};
    if (typeof req.body.name === 'string') updates.name = req.body.name.trim();
    if (typeof req.body.location === 'string') updates.location = req.body.location.trim();
    if (typeof req.body.managerName === 'string') updates.managerName = req.body.managerName.trim();
    if (typeof req.body.managerEmail === 'string') {
      updates.managerEmail = req.body.managerEmail.trim().toLowerCase();
    }

    const warehouse = await Warehouse.findByIdAndUpdate(req.params.id, updates, {
      new: true,
      runValidators: true,
    });

    if (!warehouse) {
      return res.status(404).json({
        success: false,
        message: 'Warehouse not found.',
      });
    }

    res.status(200).json({
      success: true,
      message: 'Warehouse updated successfully.',
      data: warehouse,
    });
  } catch (error) {
    next(error);
  }
};

// DELETE /api/warehouses/:id (Admin only - Access Rule)
const deleteWarehouse = async (req, res, next) => {
  try {
    const warehouse = await Warehouse.findById(req.params.id);
    if (!warehouse) {
      return res.status(404).json({
        success: false,
        message: 'Warehouse not found.',
      });
    }

    const itemCount = await Item.countDocuments({ warehouseId: warehouse._id });
    if (itemCount > 0) {
      return res.status(400).json({
        success: false,
        message: 'Cannot delete warehouse while it still contains items.',
      });
    }

    await warehouse.deleteOne();
    res.status(200).json({
      success: true,
      message: 'Warehouse deleted successfully.',
    });
  } catch (error) {
    next(error);
  }
};

module.exports = {
  addWarehouse,
  getAllWarehouses,
  getWarehouseById,
  updateWarehouse,
  deleteWarehouse,
};
