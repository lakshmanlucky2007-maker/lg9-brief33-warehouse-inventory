/**
 * LG9 – Brief 33: Warehouse Inventory
 * Role 1: Patchigolla Lakshman (252U1R9120)
 * Responsibility: Registration route definition
 */

const express = require('express');
const { registerUser } = require('../controllers/registerController');
const { validateRegister } = require('../middleware/validationMiddleware');

const router = express.Router();

router.post('/register', validateRegister, registerUser);

module.exports = router;
