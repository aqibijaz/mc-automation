'use strict';

const mongoose = require('mongoose');

// ── Status lifecycle ──────────────────────────────────────────────────────────
// pending       → phone not yet fetched
// fetching      → phone lookup in progress
// ready_to_call → phone found, ready to call
// called        → user has called
// feedback_done → user added feedback after call
// no_answer     → called but no answer
// not_found     → phone not found on FMCSA
const STATUSES = [
  'pending',
  'fetching',
  'ready_to_call',
  'called',
  'feedback_done',
  'no_answer',
  'not_found',
];

const FeedbackSchema = new mongoose.Schema(
  {
    note:      { type: String, trim: true },
    calledAt:  { type: Date, default: Date.now },
    addedBy:   { type: String, trim: true, default: 'user' },
  },
  { _id: true, timestamps: true }
);

const LeadSchema = new mongoose.Schema(
  {
    // Reference to the Certificate record
    certificateId: { type: mongoose.Schema.Types.ObjectId, ref: 'Certificate' },

    // MC number digits only — e.g. "1816454"  (extracted from "MC-1816454-C")
    mcNumber:   { type: String, required: true, trim: true },

    // Full number from PDF — e.g. "MC-1816454-C"
    fullNumber: { type: String, required: true, trim: true },

    // Company name from PDF title column
    companyName: { type: String, trim: true },

    // Date from PDF published column
    publishedDate: { type: String, trim: true },

    // Phone fetched from FMCSA
    phone:      { type: String, trim: true, default: null },

    // Full FMCSA data snapshot
    fmcsaData:  { type: mongoose.Schema.Types.Mixed, default: null },

    // Assigned sales rep
    assignedTo: {
      type: mongoose.Schema.Types.ObjectId,
      ref:  'SalesRep',
      default: null,
    },
    assignedAt: { type: Date, default: null },

    // Workflow status
    status: {
      type:    String,
      enum:    STATUSES,
      default: 'pending',
    },

    // Feedback entries (one per call attempt)
    feedbacks: { type: [FeedbackSchema], default: [] },
  },
  { timestamps: true }
);

LeadSchema.index({ mcNumber: 1 });
LeadSchema.index({ status: 1 });
LeadSchema.index({ fullNumber: 1 }, { unique: true });
LeadSchema.index({ assignedTo: 1 });

module.exports = mongoose.model('Lead', LeadSchema);
module.exports.STATUSES = STATUSES;
