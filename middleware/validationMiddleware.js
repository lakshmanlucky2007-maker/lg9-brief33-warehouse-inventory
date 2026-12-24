/**
 * LG9 – Brief 33: Warehouse Inventory
 * Role 5: Patha Srinidhi (252U1R9121)
 * Responsibility: Request payload validation & Data Rule ("Stock cannot go negative")
 */

const mongoose = require('mongoose');
const Item = require('../models/Item');

const EMAIL_REGEX = /^\S+@\S+\.\S+$/;

const sendValidationError = (res, message, errors = []) => {
  return res.status(400).json({
    success: false,
    message,
    errors: errors.length ? errors : [message],
  });
};

const isIntegerNumber = (val) => {
  const num = Number(val);
  return val !== '' && val !== null && val !== undefined && !Number.isBoolean?.(val) && typeof val !== 'boolean' && Number.isInteger(num);
};

// Validate POST /api/auth/register
const validateRegister = (req, res, next) => {
  const { name, email, password, role } = req.body || {};
  const errors = [];

  if (!name || typeof name !== 'string' || !name.trim()) {
    errors.push('Name is required');
  }
  if (!email || typeof email !== 'string' || !EMAIL_REGEX.test(email.trim())) {
    errors.push('A valid email address is required');
  }
  if (!password || typeof password !== 'string' || password.length < 6) {
    errors.push('Password is required and must be at least 6 characters');
  }
  if (role !== undefined && !['staff', 'supervisor'].includes(role)) {
    errors.push("Role must be either 'staff' or 'supervisor'");
  }

  if (errors.length > 0) {
    return sendValidationError(res, errors[0], errors);
  }
  next();
};

// Validate POST /api/auth/login
const validateLogin = (req, res, next) => {
  const { email, password } = req.body || {};
  const errors = [];

  if (!email || typeof email !== 'string' || !EMAIL_REGEX.test(email.trim())) {
    errors.push('A valid email address is required');
  }
  if (!password || typeof password !== 'string') {
    errors.push('Password is required');
  }

  if (errors.length > 0) {
    return sendValidationError(res, errors[0], errors);
  }
  next();
};

// Validate POST /api/bins
const validateBinCreate = (req, res, next) => {
  const { code, capacity } = req.body || {};
  const errors = [];

  if (!code || typeof code !== 'string' || !code.trim()) {
    errors.push('Bin code is required');
  }
  if (!isIntegerNumber(capacity) || Number(capacity) < 1) {
    errors.push('Bin capacity is required and must be a positive integer (>= 1)');
  }

  if (errors.length > 0) {
    return sendValidationError(res, errors[0], errors);
  }
  next();
};

// Validate PUT /api/bins/:id
const validateBinUpdate = (req, res, next) => {
  const { code, zone, description, capacity } = req.body || {};
  const errors = [];

  if (
    code === undefined &&
    zone === undefined &&
    description === undefined &&
    capacity === undefined
  ) {
    errors.push('Provide at least one field to update (code, zone, description, capacity)');
  }
  if (code !== undefined && (typeof code !== 'string' || !code.trim())) {
    errors.push('Bin code cannot be empty');
  }
  if (capacity !== undefined && (!isIntegerNumber(capacity) || Number(capacity) < 1)) {
    errors.push('Bin capacity must be a positive integer (>= 1)');
  }

  if (errors.length > 0) {
    return sendValidationError(res, errors[0], errors);
  }
  next();
};

// Validate POST /api/items (includes Data Rule check on initial quantity)
const validateItemCreate = (req, res, next) => {
  const { name, sku, quantity, bin } = req.body || {};
  const errors = [];

  if (!name || typeof name !== 'string' || !name.trim()) {
    errors.push('Item name is required');
  }
  if (!sku || typeof sku !== 'string' || !sku.trim()) {
    errors.push('Item SKU is required');
  }
  if (!bin || !mongoose.Types.ObjectId.isValid(bin)) {
    errors.push('A valid target bin ObjectId is required');
  }

  if (quantity !== undefined) {
    if (!isIntegerNumber(quantity)) {
      errors.push('Quantity must be an integer');
    } else if (Number(quantity) < 0) {
      return sendValidationError(
        res,
        'Data Rule violation: Stock cannot go negative (initial quantity cannot be less than 0)'
      );
    }
  }

  if (errors.length > 0) {
    return sendValidationError(res, errors[0], errors);
  }
  next();
};

// Validate PUT /api/items/:id (includes Data Rule check on updated quantity)
const validateItemUpdate = (req, res, next) => {
  const { name, sku, category, unit, quantity, bin } = req.body || {};
  const errors = [];

  if (
    name === undefined &&
    sku === undefined &&
    category === undefined &&
    unit === undefined &&
    quantity === undefined &&
    bin === undefined
  ) {
    errors.push('Provide at least one field to update');
  }

  if (name !== undefined && (typeof name !== 'string' || !name.trim())) {
    errors.push('Item name cannot be empty');
  }
  if (sku !== undefined && (typeof sku !== 'string' || !sku.trim())) {
    errors.push('Item SKU cannot be empty');
  }
  if (bin !== undefined && !mongoose.Types.ObjectId.isValid(bin)) {
    errors.push('Target bin must be a valid MongoDB ObjectId');
  }

  if (quantity !== undefined) {
    if (!isIntegerNumber(quantity)) {
      errors.push('Quantity must be an integer');
    } else if (Number(quantity) < 0) {
      return sendValidationError(
        res,
        'Data Rule violation: Stock cannot go negative'
      );
    }
  }

  if (errors.length > 0) {
    return sendValidationError(res, errors[0], errors);
  }
  next();
};

// Validate PATCH /api/items/:id/add-stock and /remove-stock
const validateStockChange = (req, res, next) => {
  const { amount } = req.body || {};

  if (!isIntegerNumber(amount) || Number(amount) <= 0) {
    return sendValidationError(
      res,
      'Stock adjustment amount is required and must be a positive integer greater than 0'
    );
  }
  next();
};

// Explicit Data Rule middleware for stock removal: prevents item.quantity - amount < 0
const enforceNonNegativeStock = async (req, res, next) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      res.status(400);
      throw new Error(`Invalid item ID format: ${req.params.id}`);
    }

    const item = await Item.findById(req.params.id);
    if (!item) {
      res.status(404);
      throw new Error('Item not found');
    }

    const amount = Number(req.body.amount);
    if (item.quantity - amount < 0) {
      return sendValidationError(
        res,
        `Data Rule violation: Stock cannot go negative (available: ${item.quantity}, requested removal: ${amount})`
      );
    }

    next();
  } catch (error) {
    next(error);
  }
};

module.exports = {
  validateRegister,
  validateLogin,
  validateBinCreate,
  validateBinUpdate,
  validateItemCreate,
  validateItemUpdate,
  validateStockChange,
  enforceNonNegativeStock,
};
