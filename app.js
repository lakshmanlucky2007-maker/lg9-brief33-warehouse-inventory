/**
 * LG9 – Brief 33: Warehouse Inventory
 * Role 1: Patchigolla Lakshman (252U1R9120)
 * Responsibility: Express application setup & route mounting
 */

const path = require('path');
const express = require('express');
const cors = require('cors');

const registerRoutes = require('./routes/registerRoutes');
const loginRoutes = require('./routes/loginRoutes');
const binRoutes = require('./routes/binRoutes');
const itemRoutes = require('./routes/itemRoutes');
const { notFoundHandler, errorHandler } = require('./middleware/errorMiddleware');

const app = express();

// Core middleware
app.use(cors());
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// Optional static frontend dashboard
app.use(express.static(path.join(__dirname, 'public')));

// API Health endpoint
app.get('/api/health', (req, res) => {
  res.status(200).json({
    success: true,
    group: 'LG9',
    brief: 'Brief 33 – Warehouse Inventory',
    status: 'OK',
    rules: {
      accessRule: 'Only supervisors can remove stock',
      dataRule: 'Stock cannot go negative',
      limitRule: 'A bin has a capacity limit',
    },
    timestamp: new Date().toISOString(),
  });
});

// Mount modular routes by Role
app.use('/api/auth', registerRoutes); // Role 1: POST /api/auth/register
app.use('/api/auth', loginRoutes);    // Role 2: POST /api/auth/login
app.use('/api/bins', binRoutes);      // Role 4: /api/bins CRUD
app.use('/api/items', itemRoutes);    // Role 4: /api/items CRUD + stock operations

// Role 5: Centralized 404 and error handling
app.use(notFoundHandler);
app.use(errorHandler);

module.exports = app;
