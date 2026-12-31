// Express application configuration: JSON body parser, static frontend, API routes, 404 & global error handler
const path = require('path');
const express = require('express');

const authRoutes = require('./routes/authRoutes');
const warehouseRoutes = require('./routes/warehouseRoutes');
const itemRoutes = require('./routes/itemRoutes');
const errorHandler = require('./middleware/errorHandler');

const app = express();

// Parse incoming JSON bodies
app.use(express.json());

// Serve plain HTML, CSS and JS frontend from public/
app.use(express.static(path.join(__dirname, 'public')));

// Mount REST API routes
app.use('/api/auth', authRoutes);
app.use('/api/warehouses', warehouseRoutes);
app.use('/api/items', itemRoutes);

// Return JSON 404 for unknown /api routes
app.use('/api', (req, res) => {
  res.status(404).json({
    success: false,
    error: `API route not found: ${req.method} ${req.originalUrl}`,
  });
});

// Mount global error handler last
app.use(errorHandler);

module.exports = app;
