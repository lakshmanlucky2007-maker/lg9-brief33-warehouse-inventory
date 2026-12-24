/**
 * LG9 – Brief 33: Warehouse Inventory
 * Role 1: Patchigolla Lakshman (252U1R9120)
 * Responsibility: MongoDB Atlas connection setup
 */

const mongoose = require('mongoose');

const connectDB = async () => {
  try {
    const uri = process.env.MONGO_URI;
    if (!uri) {
      throw new Error('MONGO_URI is missing in .env');
    }

    const conn = await mongoose.connect(uri, {
      dbName: process.env.MONGO_DB_NAME || 'warehouse_inventory',
    });

    console.log(
      `[DB] Connected to MongoDB Atlas: ${conn.connection.host} / ${conn.connection.name}`
    );
    return conn;
  } catch (error) {
    console.error(`[DB] Connection failed: ${error.message}`);
    process.exit(1);
  }
};

module.exports = connectDB;
