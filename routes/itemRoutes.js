/**
 * LG9 – Brief 33: Warehouse Inventory
 * Role 4: Pappireddy Charan Reddy (252U1R9118)
 * Responsibility: Item CRUD & stock adjustment routes
 */

const express = require('express');
const {
  createItem,
  getItems,
  getItemById,
  updateItem,
  addStock,
  removeStock,
  deleteItem,
} = require('../controllers/itemController');
const { protect } = require('../middleware/authMiddleware');
const { requireSupervisor } = require('../middleware/accessMiddleware');
const {
  validateItemCreate,
  validateItemUpdate,
  validateStockChange,
  enforceNonNegativeStock,
} = require('../middleware/validationMiddleware');

const router = express.Router();

router.use(protect);

router.route('/').get(getItems).post(validateItemCreate, createItem);
router
  .route('/:id')
  .get(getItemById)
  .put(validateItemUpdate, updateItem)
  .delete(deleteItem);

// Stock operations
router.patch('/:id/add-stock', validateStockChange, addStock);
router.patch(
  '/:id/remove-stock',
  requireSupervisor,
  validateStockChange,
  enforceNonNegativeStock,
  removeStock
);

module.exports = router;
