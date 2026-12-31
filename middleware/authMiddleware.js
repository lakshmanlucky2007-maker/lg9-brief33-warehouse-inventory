// Authentication (protect) and Role-Based Authorization (authorizeRoles) middleware
const jwt = require('jsonwebtoken');

// Verifies Bearer token and attaches { id, role } to req.user
const protect = (req, res, next) => {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return res.status(401).json({
      success: false,
      error: 'Not authorized, token missing',
    });
  }

  const token = authHeader.split(' ')[1];
  if (!token) {
    return res.status(401).json({
      success: false,
      error: 'Not authorized, token missing',
    });
  }

  try {
    const decoded = jwt.verify(token, process.env.JWT_SECRET);
    req.user = { id: decoded.id, role: decoded.role };
    return next();
  } catch (error) {
    return res.status(401).json({
      success: false,
      error: 'Not authorized, token invalid or expired',
    });
  }
};

// Access Rule: allows only listed roles (e.g. 'admin'), otherwise returns 403
const authorizeRoles = (...roles) => (req, res, next) => {
  if (!req.user || !roles.includes(req.user.role)) {
    return res.status(403).json({
      success: false,
      error: 'Forbidden: only the admin can perform this action',
    });
  }
  return next();
};

module.exports = { protect, authorizeRoles };
