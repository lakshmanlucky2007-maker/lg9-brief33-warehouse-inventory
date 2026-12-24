/**
 * LG9 – Brief 33: Warehouse Inventory
 * Role 4: Pappireddy Charan Reddy (252U1R9118)
 * Responsibility: Item model linked to a storage Bin
 */

const mongoose = require('mongoose');

const itemSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, 'Item name is required'],
      trim: true,
    },
    sku: {
      type: String,
      required: [true, 'Item SKU is required'],
      unique: true,
      uppercase: true,
      trim: true,
    },
    category: {
      type: String,
      trim: true,
      default: 'General',
    },
    quantity: {
      type: Number,
      required: [true, 'Item quantity is required'],
      default: 0,
      min: [0, 'Data Rule violation: Stock cannot go negative'],
    },
    unit: {
      type: String,
      trim: true,
      default: 'pcs',
    },
    bin: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Bin',
      required: [true, 'Target bin ID is required'],
    },
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
    },
  },
  {
    timestamps: true,
  }
);

module.exports = mongoose.model('Item', itemSchema);
