'use strict';
const mongoose = require('mongoose');

// Call outcome statuses
const CALL_STATUSES = [
  'pending',        // not called yet
  'no_answer',      // called, no answer
  'call_back',      // asked to call back later
  'not_interested', // ignored/rejected
  'qualified',      // completed qualification
  'follow_up',      // needs follow-up
  'disqualified',   // doesn't meet criteria
];

// Truck types
const TRUCK_TYPES = [
  'box_truck',
  'dry_van',
  'reefer',
  'flatbed',
  'hotshot',
  'power_only',
  'cargo_van',
  'sprinter_van',
];

// Regions
const REGIONS = ['western', 'mountain', 'central', 'eastern'];

const CarrierCallSchema = new mongoose.Schema({
  // Link to Certificate
  certificateId: { type: mongoose.Schema.Types.ObjectId, ref: 'Certificate', required: true },
  mcNumber:      { type: String, required: true, trim: true },
  companyName:   { type: String, trim: true },
  phone:         { type: String, trim: true },

  // Call status
  status:        { type: String, enum: CALL_STATUSES, default: 'pending' },
  callBackDate:  { type: Date, default: null },
  followUpDate:  { type: Date, default: null },
  notes:         { type: String, trim: true, default: '' },

  // Step 1: Truck type
  truckType:     { type: String, enum: [...TRUCK_TYPES, null], default: null },

  // Step 2: Equipment details (depends on truck type)
  equipment: {
    // Box Truck
    hasLiftgate:      { type: Boolean, default: null },
    hasPalletJack:    { type: Boolean, default: null },
    truckLength:      { type: String, default: null }, // '26ft', '30ft', etc.
    scaleCapacity:    { type: String, default: null }, // '10k', '45k', etc.

    // Dry Van / Reefer / Flatbed
    trailerLength:    { type: String, default: null }, // '48ft', '53ft'
    hasSwingDoor:     { type: Boolean, default: null },
    hasEtracks:       { type: Boolean, default: null },
    hasStraps:        { type: Boolean, default: null },

    // Reefer specific
    canMaintainNegTemp: { type: Boolean, default: null },
    hasReeferBreakdown: { type: Boolean, default: null },
    hasMotorCargo100k:  { type: Boolean, default: null },

    // Hotshot / Flatbed
    hasCDL:           { type: Boolean, default: null },
    hasRamps:         { type: Boolean, default: null },
    rampType:         { type: String, default: null }, // 'normal', 'mega'
    hasChains:        { type: Boolean, default: null },
    hasBinders:       { type: Boolean, default: null },
    hasTarps:         { type: Boolean, default: null },
    hasPPE:           { type: Boolean, default: null },

    // Power Only
    hasTrailerInterchange: { type: Boolean, default: null },
    trailerInterchangeAmt: { type: String, default: null },
  },

  // Step 3: Operations
  operations: {
    hasStartedHauling: { type: Boolean, default: null },
    preferredRegions:  { type: [String], default: [] },
    driveType:         { type: String, default: null }, // 'regional', 'otr'
    needsFirstLoad:    { type: Boolean, default: null },
    firstLoadLocation: { type: String, trim: true, default: '' },
    firstLoadDate:     { type: String, trim: true, default: '' },
  },

  // Step 4: Outcome
  outcome: {
    interested:        { type: Boolean, default: null },
    needsSetup:        { type: Boolean, default: null }, // insurance, factoring, ELD
    agreedToDispatch:  { type: Boolean, default: null },
    marketRateShared:  { type: Boolean, default: false },
  },

  // Metadata
  calledAt:    { type: Date, default: null },
  calledBy:    { type: String, trim: true, default: 'Jackson' },
  completedAt: { type: Date, default: null },

}, { timestamps: true });

CarrierCallSchema.index({ certificateId: 1 });
CarrierCallSchema.index({ status: 1 });
CarrierCallSchema.index({ mcNumber: 1 });
CarrierCallSchema.index({ truckType: 1 });

module.exports = mongoose.model('CarrierCall', CarrierCallSchema);
module.exports.CALL_STATUSES = CALL_STATUSES;
module.exports.TRUCK_TYPES   = TRUCK_TYPES;
module.exports.REGIONS       = REGIONS;
