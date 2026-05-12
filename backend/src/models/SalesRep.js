'use strict';

const mongoose = require('mongoose');

const ROLES = ['salesman', 'dispatcher'];

const SalesRepSchema = new mongoose.Schema(
  {
    name:        { type: String, required: true, trim: true },
    callingName: { type: String, required: true, trim: true },
    role:        { type: String, enum: ROLES, required: true },
    email:       { type: String, trim: true, lowercase: true, default: '' },
    phone:       { type: String, trim: true, default: '' },
    isActive:    { type: Boolean, default: true },
  },
  { timestamps: true }
);

SalesRepSchema.index({ role: 1 });
SalesRepSchema.index({ isActive: 1 });
SalesRepSchema.index({ name: 'text', callingName: 'text' });

module.exports = mongoose.model('SalesRep', SalesRepSchema);
module.exports.ROLES = ROLES;
