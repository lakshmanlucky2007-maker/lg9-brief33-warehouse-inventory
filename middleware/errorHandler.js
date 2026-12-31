// Global error handler mounted last in app.js — formats all errors as { success: false, error }
const { logError } = require('../utils/logger');

const errorHandler = async (err, req, res, next) => {
  if (res.headersSent) {
    return next(err);
  }

  // 1. Malformed JSON payload from express.json()
  if (err instanceof SyntaxError && err.status === 400 && 'body' in err) {
    return res.status(400).json({
      success: false,
      error: 'Malformed JSON in request body',
    });
  }

  // 2. Invalid MongoDB ObjectId (CastError)
  if (err.name === 'CastError') {
    return res.status(400).json({
      success: false,
      error: 'Invalid resource ID format',
    });
  }

  // 3. Mongoose schema validation error
  if (err.name === 'ValidationError') {
    const message = Object.values(err.errors)
      .map((val) => val.message)
      .join(', ');
    return res.status(400).json({
      success: false,
      error: message || 'Validation failed',
    });
  }

  // 4. MongoDB duplicate key error (code 11000)
  if (err.code === 11000) {
    const field = Object.keys(err.keyPattern || err.keyValue || {})[0] || 'field';
    const label = field === 'sku' ? 'SKU' : field;
    return res.status(409).json({
      success: false,
      error: `Duplicate value: ${label} already exists`,
    });
  }

  // 5. Unexpected server error — log safely without exposing internal details
  await logError(req, err);
  return res.status(500).json({
    success: false,
    error: 'Internal server error',
  });
};

module.exports = errorHandler;
