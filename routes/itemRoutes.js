const express = require('express');
const {
  addItem,
  getAllItems,
  getItemById,
  updateItem,
  adjustStock,
  deleteItem,
} = require('../controllers/itemController');
const authenticateToken = require('../middlewares/authenticateToken');
const authorizeRole = require('../middlewares/authorizeRole');

const router = express.Router();

router.use(authenticateToken);

router.get('/', getAllItems);
router.get('/:id', getItemById);
router.post('/', addItem);
router.put('/:id', updateItem);
router.patch('/:id/stock', adjustStock);
router.delete('/:id', authorizeRole('admin'), deleteItem);

module.exports = router;
