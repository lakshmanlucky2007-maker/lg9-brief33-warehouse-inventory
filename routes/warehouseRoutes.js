// Routes for /api/warehouses — all require login; create/update/delete require admin
const express = require('express');
const {
  createWarehouse,
  getWarehouses,
  getWarehouseById,
  updateWarehouse,
  deleteWarehouse,
} = require('../controllers/warehouseController');
const { protect, authorizeRoles } = require('../middleware/authMiddleware');
const { validateWarehouse, validateWarehouseUpdate } = require('../middleware/validateRequest');

const router = express.Router();

router.use(protect);

router
  .route('/')
  .get(getWarehouses)
  .post(authorizeRoles('admin'), validateWarehouse, createWarehouse);

router
  .route('/:id')
  .get(getWarehouseById)
  .put(authorizeRoles('admin'), validateWarehouseUpdate, updateWarehouse)
  .delete(authorizeRoles('admin'), deleteWarehouse);

module.exports = router;
