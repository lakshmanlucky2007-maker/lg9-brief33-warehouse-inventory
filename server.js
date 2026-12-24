/**
 * LG9 – Brief 33: Warehouse Inventory
 * Role 1: Patchigolla Lakshman (252U1R9120)
 * Responsibility: Server entry point
 */

require('dotenv').config({ quiet: true });
const app = require('./app');
const connectDB = require('./config/db');

const PORT = process.env.PORT || 5000;

const startServer = async () => {
  await connectDB();

  app.listen(PORT, () => {
    console.log(`[Server] LG9 Warehouse Inventory API running on http://localhost:${PORT}`);
  });
};

startServer();
