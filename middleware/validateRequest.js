// Request validation middleware preventing NoSQL operator injection and enforcing input rules
const mongoose = require('mongoose');

const EMAIL_REGEX = /^\S+@\S+\.\S+$/;
const ALLOWED_SORT_FIELDS = ['name', 'quantity', 'unitPrice', 'createdAt'];
const ALLOWED_SORT_ORDERS = ['asc', 'desc'];

const isPlainObject = (val) => val !== null && typeof val === 'object' && !Array.isArray(val);
const isNonEmptyString = (val) => typeof val === 'string' && val.trim().length > 0;

// POST /api/auth/register
const validateRegister = (req, res, next) => {
  if (!isPlainObject(req.body)) {
    return res.status(400).json({ success: false, error: 'Invalid request body' });
  }
  const { name, email, password } = req.body;

  if (!isNonEmptyString(name)) {
    return res.status(400).json({ success: false, error: 'Name is required and must be a string' });
  }
  if (!isNonEmptyString(email) || !EMAIL_REGEX.test(email.trim())) {
    return res.status(400).json({ success: false, error: 'A valid email address is required' });
  }
  if (typeof password !== 'string' || password.length < 6) {
    return res.status(400).json({ success: false, error: 'Password must be at least 6 characters' });
  }
  return next();
};

// POST /api/auth/login
const validateLogin = (req, res, next) => {
  if (!isPlainObject(req.body)) {
    return res.status(400).json({ success: false, error: 'Invalid request body' });
  }
  const { email, password } = req.body;

  if (!isNonEmptyString(email) || typeof password !== 'string' || password.length === 0) {
    return res.status(400).json({ success: false, error: 'Email and password are required' });
  }
  return next();
};

// POST /api/warehouses
const validateWarehouse = (req, res, next) => {
  if (!isPlainObject(req.body)) {
    return res.status(400).json({ success: false, error: 'Invalid request body' });
  }
  const { name, location, managerName, managerEmail } = req.body;

  if (!isNonEmptyString(name)) {
    return res.status(400).json({ success: false, error: 'Warehouse name is required' });
  }
  if (!isNonEmptyString(location)) {
    return res.status(400).json({ success: false, error: 'Warehouse location is required' });
  }
  if (managerName !== undefined && typeof managerName !== 'string') {
    return res.status(400).json({ success: false, error: 'managerName must be a string' });
  }
  if (managerEmail !== undefined) {
    if (typeof managerEmail !== 'string') {
      return res.status(400).json({ success: false, error: 'managerEmail must be a string' });
    }
    if (managerEmail.trim() !== '' && !EMAIL_REGEX.test(managerEmail.trim())) {
      return res.status(400).json({ success: false, error: 'managerEmail must be a valid email' });
    }
  }
  return next();
};

// PUT /api/warehouses/:id
const validateWarehouseUpdate = (req, res, next) => {
  if (!isPlainObject(req.body)) {
    return res.status(400).json({ success: false, error: 'Invalid request body' });
  }
  const { name, location, managerName, managerEmail } = req.body;

  if (name !== undefined && !isNonEmptyString(name)) {
    return res.status(400).json({ success: false, error: 'Warehouse name cannot be empty' });
  }
  if (location !== undefined && !isNonEmptyString(location)) {
    return res.status(400).json({ success: false, error: 'Warehouse location cannot be empty' });
  }
  if (managerName !== undefined && typeof managerName !== 'string') {
    return res.status(400).json({ success: false, error: 'managerName must be a string' });
  }
  if (managerEmail !== undefined) {
    if (typeof managerEmail !== 'string') {
      return res.status(400).json({ success: false, error: 'managerEmail must be a string' });
    }
    if (managerEmail.trim() !== '' && !EMAIL_REGEX.test(managerEmail.trim())) {
      return res.status(400).json({ success: false, error: 'managerEmail must be a valid email' });
    }
  }
  return next();
};

// POST /api/items
const validateCreateItem = (req, res, next) => {
  if (!isPlainObject(req.body)) {
    return res.status(400).json({ success: false, error: 'Invalid request body' });
  }
  const { warehouseId, sku, name, category, quantity, unitPrice } = req.body;

  if (!isNonEmptyString(warehouseId) || !mongoose.Types.ObjectId.isValid(warehouseId.trim())) {
    return res.status(400).json({ success: false, error: 'A valid warehouseId is required' });
  }
  if (!isNonEmptyString(sku)) {
    return res.status(400).json({ success: false, error: 'SKU is required and must be a string' });
  }
  if (!isNonEmptyString(name)) {
    return res.status(400).json({ success: false, error: 'Item name is required and must be a string' });
  }
  if (category !== undefined && typeof category !== 'string') {
    return res.status(400).json({ success: false, error: 'Category must be a string' });
  }
  if (quantity !== undefined) {
    if (typeof quantity !== 'number' || !Number.isInteger(quantity)) {
      return res.status(400).json({ success: false, error: 'Quantity must be a whole number' });
    }
    if (quantity < 0) {
      return res.status(400).json({ success: false, error: 'Data Rule: quantity cannot be negative' });
    }
  }
  if (unitPrice !== undefined) {
    if (typeof unitPrice !== 'number' || !Number.isFinite(unitPrice) || unitPrice < 0) {
      return res.status(400).json({ success: false, error: 'Unit price must be a non-negative number' });
    }
  }
  return next();
};

// PUT /api/items/:id — allows only name, category, unitPrice, warehouseId
const validateUpdateItem = (req, res, next) => {
  if (!isPlainObject(req.body)) {
    return res.status(400).json({ success: false, error: 'Invalid request body' });
  }
  const { name, category, unitPrice, warehouseId, quantity, sku } = req.body;

  if (quantity !== undefined) {
    return res.status(400).json({
      success: false,
      error: 'Quantity cannot be changed via PUT; use PATCH /api/items/:id/stock instead',
    });
  }
  if (sku !== undefined) {
    return res.status(400).json({
      success: false,
      error: 'SKU cannot be changed after item creation',
    });
  }
  if (name !== undefined && !isNonEmptyString(name)) {
    return res.status(400).json({ success: false, error: 'Item name must be a non-empty string' });
  }
  if (category !== undefined && typeof category !== 'string') {
    return res.status(400).json({ success: false, error: 'Category must be a string' });
  }
  if (unitPrice !== undefined) {
    if (typeof unitPrice !== 'number' || !Number.isFinite(unitPrice) || unitPrice < 0) {
      return res.status(400).json({ success: false, error: 'Unit price must be a non-negative number' });
    }
  }
  if (warehouseId !== undefined) {
    if (!isNonEmptyString(warehouseId) || !mongoose.Types.ObjectId.isValid(warehouseId.trim())) {
      return res.status(400).json({ success: false, error: 'Invalid warehouseId' });
    }
  }
  return next();
};

// PATCH /api/items/:id/stock
const validateStockChange = (req, res, next) => {
  if (!isPlainObject(req.body)) {
    return res.status(400).json({ success: false, error: 'Invalid request body' });
  }
  const { change } = req.body;

  if (typeof change !== 'number' || !Number.isInteger(change) || change === 0) {
    return res.status(400).json({
      success: false,
      error: 'change must be a non-zero integer',
    });
  }
  return next();
};

// GET /api/items and GET /api/items/export/csv query validation
const validateItemQuery = (req, res, next) => {
  const queryKeys = ['warehouseId', 'category', 'search', 'sort', 'order'];
  for (const key of queryKeys) {
    if (req.query[key] !== undefined && typeof req.query[key] !== 'string') {
      return res.status(400).json({
        success: false,
        error: `Query parameter "${key}" must be a string`,
      });
    }
  }

  const { warehouseId, sort, order } = req.query;

  if (warehouseId && !mongoose.Types.ObjectId.isValid(warehouseId.trim())) {
    return res.status(400).json({ success: false, error: 'Invalid warehouseId query parameter' });
  }
  if (sort && !ALLOWED_SORT_FIELDS.includes(sort)) {
    return res.status(400).json({
      success: false,
      error: `Invalid sort field. Allowed: ${ALLOWED_SORT_FIELDS.join(', ')}`,
    });
  }
  if (order && !ALLOWED_SORT_ORDERS.includes(order.toLowerCase())) {
    return res.status(400).json({
      success: false,
      error: 'Invalid order value. Allowed: asc, desc',
    });
  }
  return next();
};

module.exports = {
  validateRegister,
  validateLogin,
  validateWarehouse,
  validateWarehouseUpdate,
  validateCreateItem,
  validateUpdateItem,
  validateStockChange,
  validateItemQuery,
};
