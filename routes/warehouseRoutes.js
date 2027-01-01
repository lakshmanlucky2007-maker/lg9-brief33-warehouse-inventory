const express = require('express');
const {
  addWarehouse,
  getAllWarehouses,
  getWarehouseById,
  updateWarehouse,
  deleteWarehouse,
} = require('../controllers/warehouseController');
const authenticateToken = require('../middlewares/authenticateToken');
const authorizeRole = require('../middlewares/authorizeRole');

const router = express.Router();

router.use(authenticateToken);

router.get('/', getAllWarehouses);
router.get('/:id', getWarehouseById);

router.post('/', authorizeRole('admin'), addWarehouse);
router.put('/:id', authorizeRole('admin'), updateWarehouse);
router.delete('/:id', authorizeRole('admin'), deleteWarehouse);

module.exports = router;
