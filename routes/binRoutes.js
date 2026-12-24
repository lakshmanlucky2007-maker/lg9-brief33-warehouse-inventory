/**
 * LG9 – Brief 33: Warehouse Inventory
 * Role 4: Pappireddy Charan Reddy (252U1R9118)
 * Responsibility: Bin CRUD routes (protected by Role 3 auth middleware)
 */

const express = require('express');
const {
  createBin,
  getBins,
  getBinById,
  updateBin,
  deleteBin,
} = require('../controllers/binController');
const { protect } = require('../middleware/authMiddleware');
const { validateBinCreate, validateBinUpdate } = require('../middleware/validationMiddleware');

const router = express.Router();

router.use(protect);

router.route('/').get(getBins).post(validateBinCreate, createBin);
router
  .route('/:id')
  .get(getBinById)
  .put(validateBinUpdate, updateBin)
  .delete(deleteBin);

module.exports = router;
