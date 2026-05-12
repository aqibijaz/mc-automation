'use strict';

const mongoose = require('mongoose');

const CertificateSchema = new mongoose.Schema(
  {
    // ── From PDF ──────────────────────────────────────────────────────────────
    number:    { type: String, required: true, trim: true },
    title:     { type: String, required: true, trim: true },
    published: { type: String, trim: true },
    sourceFile:{ type: String, trim: true },

    // ── From CarrierChk API enrichment ────────────────────────────────────────
    enriched:       { type: Boolean, default: false },
    enrichedAt:     { type: Date,    default: null  },
    enrichError:    { type: String,  default: null  },  // error message if enrichment failed

    // Carrier details
    legalName:      { type: String, trim: true, default: null },
    dbaName:        { type: String, trim: true, default: null },
    phone:          { type: String, trim: true, default: null },
    cellPhone:      { type: String, trim: true, default: null },
    email:          { type: String, trim: true, default: null },
    dotNumber:      { type: String, trim: true, default: null },
    status:         { type: String, trim: true, default: null },  // 'A' = Active

    // Address
    physicalStreet: { type: String, trim: true, default: null },
    physicalCity:   { type: String, trim: true, default: null },
    physicalState:  { type: String, trim: true, default: null },
    physicalZip:    { type: String, trim: true, default: null },

    // Officers
    officer1:       { type: String, trim: true, default: null },
    officer2:       { type: String, trim: true, default: null },

    // Raw API snapshot
    carrierData:    { type: mongoose.Schema.Types.Mixed, default: null },
  },
  { timestamps: true }
);

// Index for fast lookups — number must be unique to prevent duplicate MC entries
CertificateSchema.index({ number: 1 }, { unique: true });
CertificateSchema.index({ sourceFile: 1 });
CertificateSchema.index({ enriched: 1 });

module.exports = mongoose.model('Certificate', CertificateSchema);
