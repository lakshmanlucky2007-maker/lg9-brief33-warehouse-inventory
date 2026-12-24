/**
 * LG9 – Brief 33: Warehouse Inventory
 * Role 3: Parimishetti Sri Sai Ram (252U1R9119)
 * Responsibility: Access Rule enforcement — "Only supervisors can remove stock"
 */

const requireSupervisor = (req, res, next) => {
  if (!req.user) {
    res.status(401);
    return next(new Error('Authentication required before checking role access'));
  }

  if (req.user.role !== 'supervisor') {
    res.status(403);
    return next(
      new Error('Access Rule violation: Only supervisors can remove stock')
    );
  }

  next();
};

module.exports = { requireSupervisor };
