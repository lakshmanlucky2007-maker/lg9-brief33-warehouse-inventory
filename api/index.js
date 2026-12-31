// Serverless entry point for Vercel deployments (forwards /api/* to Express app)
require('dotenv').config();
const app = require('../app');

module.exports = app;
