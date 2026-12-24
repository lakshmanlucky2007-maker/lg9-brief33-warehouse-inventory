/**
 * LG9 – Brief 33: Warehouse Inventory
 * Role 3: Parimishetti Sri Sai Ram (252U1R9119)
 * Responsibility: Bearer JWT authentication middleware
 */

const jwt = require('jsonwebtoken');
const User = require('../models/User');

const protect = async (req, res, next) => {
  try {
    const authHeader = req.headers.authorization;

    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      res.status(401);
      throw new Error('Authentication required: Bearer token missing');
    }

    const token = authHeader.split(' ')[1];
    if (!token) {
      res.status(401);
      throw new Error('Authentication required: Token is empty');
    }

    let decoded;
    try {
      decoded = jwt.verify(token, process.env.JWT_SECRET);
    } catch (jwtErr) {
      res.status(401);
      throw new Error('Invalid or expired authentication token');
    }

    const user = await User.findById(decoded.id);
    if (!user) {
      res.status(401);
      throw new Error('User belonging to this token no longer exists');
    }

    req.user = user;
    next();
  } catch (error) {
    next(error);
  }
};

module.exports = { protect };
