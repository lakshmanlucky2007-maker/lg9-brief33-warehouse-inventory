/**
 * LG9 – Brief 33: Warehouse Inventory
 * Role 4: Pappireddy Charan Reddy (252U1R9118)
 * Responsibility: Bin model supporting the Limit Rule ("A bin has a capacity limit")
 */

const mongoose = require('mongoose');

const binSchema = new mongoose.Schema(
  {
    code: {
      type: String,
      required: [true, 'Bin code is required'],
      unique: true,
      uppercase: true,
      trim: true,
    },
    zone: {
      type: String,
      required: [true, 'Warehouse zone is required'],
      trim: true,
      default: 'Zone A',
    },
    description: {
      type: String,
      trim: true,
      default: '',
    },
    capacity: {
      type: Number,
      required: [true, 'Bin capacity is required'],
      min: [1, 'Bin capacity must be at least 1'],
    },
    currentLoad: {
      type: Number,
      default: 0,
      min: [0, 'Bin current load cannot be negative'],
    },
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
    },
  },
  {
    timestamps: true,
    toJSON: { virtuals: true },
    toObject: { virtuals: true },
  }
);

binSchema.virtual('availableCapacity').get(function () {
  return Math.max(0, this.capacity - this.currentLoad);
});

module.exports = mongoose.model('Bin', binSchema);
