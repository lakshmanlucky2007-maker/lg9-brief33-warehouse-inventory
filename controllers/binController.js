/**
 * LG9 – Brief 33: Warehouse Inventory
 * Role 4: Pappireddy Charan Reddy (252U1R9118)
 * Responsibility: CRUD operations on Bins & Limit Rule capacity integrity
 */

const Bin = require('../models/Bin');
const Item = require('../models/Item');

/**
 * @desc    Create a new storage bin
 * @route   POST /api/bins
 * @access  Protected
 */
const createBin = async (req, res, next) => {
  try {
    const { code, zone, description, capacity } = req.body;
    const normalizedCode = code.toUpperCase().trim();

    const existing = await Bin.findOne({ code: normalizedCode });
    if (existing) {
      res.status(409);
      throw new Error(`Bin with code '${normalizedCode}' already exists`);
    }

    const bin = await Bin.create({
      code: normalizedCode,
      zone: zone ? zone.trim() : 'Zone A',
      description: description ? description.trim() : '',
      capacity: Number(capacity),
      currentLoad: 0,
      createdBy: req.user._id,
    });

    return res.status(201).json({
      success: true,
      message: 'Bin created successfully',
      data: bin,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * @desc    Get all storage bins
 * @route   GET /api/bins
 * @access  Protected
 */
const getBins = async (req, res, next) => {
  try {
    const filter = {};
    if (req.query.zone) {
      filter.zone = req.query.zone;
    }

    const bins = await Bin.find(filter).sort({ code: 1 });

    return res.status(200).json({
      success: true,
      count: bins.length,
      data: bins,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * @desc    Get a single bin by ID along with its stored items
 * @route   GET /api/bins/:id
 * @access  Protected
 */
const getBinById = async (req, res, next) => {
  try {
    const bin = await Bin.findById(req.params.id);
    if (!bin) {
      res.status(404);
      throw new Error('Bin not found');
    }

    const items = await Item.find({ bin: bin._id }).sort({ name: 1 });

    return res.status(200).json({
      success: true,
      data: {
        ...bin.toObject(),
        items,
      },
    });
  } catch (error) {
    next(error);
  }
};

/**
 * @desc    Update bin details or capacity (enforces Limit Rule against currentLoad)
 * @route   PUT /api/bins/:id
 * @access  Protected
 */
const updateBin = async (req, res, next) => {
  try {
    const bin = await Bin.findById(req.params.id);
    if (!bin) {
      res.status(404);
      throw new Error('Bin not found');
    }

    const { code, zone, description, capacity } = req.body;

    if (code !== undefined) {
      const normalizedCode = String(code).toUpperCase().trim();
      const duplicate = await Bin.findOne({
        code: normalizedCode,
        _id: { $ne: bin._id },
      });
      if (duplicate) {
        res.status(409);
        throw new Error(`Another bin with code '${normalizedCode}' already exists`);
      }
      bin.code = normalizedCode;
    }

    if (zone !== undefined) {
      bin.zone = String(zone).trim();
    }

    if (description !== undefined) {
      bin.description = String(description).trim();
    }

    if (capacity !== undefined) {
      const newCapacity = Number(capacity);
      // Limit Rule: A bin's capacity cannot be lowered below the stock currently inside it
      if (newCapacity < bin.currentLoad) {
        res.status(400);
        throw new Error(
          `Limit Rule violation: New capacity (${newCapacity}) cannot be less than current load (${bin.currentLoad})`
        );
      }
      bin.capacity = newCapacity;
    }

    await bin.save();

    return res.status(200).json({
      success: true,
      message: 'Bin updated successfully',
      data: bin,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * @desc    Delete an empty bin
 * @route   DELETE /api/bins/:id
 * @access  Protected
 */
const deleteBin = async (req, res, next) => {
  try {
    const bin = await Bin.findById(req.params.id);
    if (!bin) {
      res.status(404);
      throw new Error('Bin not found');
    }

    const itemCount = await Item.countDocuments({ bin: bin._id });
    if (itemCount > 0) {
      res.status(400);
      throw new Error(
        `Cannot delete bin '${bin.code}' while ${itemCount} item record(s) are assigned to it`
      );
    }

    await bin.deleteOne();

    return res.status(200).json({
      success: true,
      message: `Bin '${bin.code}' deleted successfully`,
    });
  } catch (error) {
    next(error);
  }
};

module.exports = {
  createBin,
  getBins,
  getBinById,
  updateBin,
  deleteBin,
};
