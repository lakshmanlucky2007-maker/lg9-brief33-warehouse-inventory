/**
 * LG9 – Brief 33: Warehouse Inventory
 * Role 2: Neeradi Pranitha (252U1R9110)
 * Responsibility: Login & current user routes
 */

const express = require('express');
const { loginUser, getMe } = require('../controllers/loginController');
const { protect } = require('../middleware/authMiddleware');
const { validateLogin } = require('../middleware/validationMiddleware');

const router = express.Router();

router.post('/login', validateLogin, loginUser);
router.get('/me', protect, getMe);

module.exports = router;
