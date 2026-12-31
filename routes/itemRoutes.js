// Routes for /api/items — all require login; /export/csv MUST be defined before /:id; delete requires admin
const express = require('express');
const {
  createItem,
  getItems,
  exportItemsCsv,
  getItemById,
  updateItem,
  adjustStock,
  deleteItem,
} = require('../controllers/itemController');
const { protect, authorizeRoles } = require('../middleware/authMiddleware');
const {
  validateCreateItem,
  validateUpdateItem,
  validateStockChange,
  validateItemQuery,
} = require('../middleware/validateRequest');

const router = express.Router();

router.use(protect);

router
  .route('/')
  .get(validateItemQuery, getItems)
  .post(validateCreateItem, createItem);

// Define /export/csv BEFORE /:id so Express does not treat "export" as an item ID
router.get('/export/csv', validateItemQuery, exportItemsCsv);

router
  .route('/:id')
  .get(getItemById)
  .put(validateUpdateItem, updateItem)
  .delete(authorizeRoles('admin'), deleteItem);

router.patch('/:id/stock', validateStockChange, adjustStock);

module.exports = router;
