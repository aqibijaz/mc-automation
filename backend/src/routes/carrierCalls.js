'use strict';

/**
 * /api/carrier-calls routes
 *
 * POST   /api/carrier-calls                    — create a new call record from a certificate
 * GET    /api/carrier-calls                    — list with filters (status, truckType, search, page, limit)
 * GET    /api/carrier-calls/by-cert/:certId    — get call record for a certificate
 * GET    /api/carrier-calls/:id                — get single call record
 * PUT    /api/carrier-calls/:id                — update (save stepper progress)
 * PATCH  /api/carrier-calls/:id/status         — update status only
 */

const { Router }   = require('express');
const CarrierCall  = require('../models/CarrierCall');
const Certificate  = require('../models/Certificate');
const logger       = require('../utils/logger');

const { CALL_STATUSES, TRUCK_TYPES } = CarrierCall;

const router = Router();

// ── GET /api/carrier-calls/by-cert/:certId ────────────────────────────────────
// Must be defined BEFORE /:id to avoid param collision
router.get('/by-cert/:certId', async (req, res) => {
  try {
    const call = await CarrierCall.findOne({ certificateId: req.params.certId }).lean();
    if (!call) return res.status(404).json({ success: false, error: 'No call record for this certificate' });
    res.json({ success: true, data: call });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// ── POST /api/carrier-calls/batch-by-certs ────────────────────────────────────
// ONE request to get call statuses for a whole page of certificates.
// Body: { certIds: ["id1", "id2", ...] }
// Returns: { success, map: { certId: callRecord } }
router.post('/batch-by-certs', async (req, res) => {
  try {
    const { certIds } = req.body;
    if (!Array.isArray(certIds) || certIds.length === 0) {
      return res.json({ success: true, map: {} });
    }

    const calls = await CarrierCall.find({
      certificateId: { $in: certIds },
    })
      .select('certificateId status truckType calledAt companyName phone mcNumber')
      .lean();

    // Build certId → call map
    const map = {};
    for (const c of calls) {
      map[String(c.certificateId)] = c;
    }

    res.json({ success: true, map });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// ── POST /api/carrier-calls ───────────────────────────────────────────────────
router.post('/', async (req, res) => {
  try {
    const { certificateId, mcNumber, companyName, phone, ...rest } = req.body;

    if (!certificateId) {
      return res.status(400).json({ success: false, error: 'certificateId is required' });
    }
    if (!mcNumber) {
      return res.status(400).json({ success: false, error: 'mcNumber is required' });
    }

    // Verify certificate exists
    const cert = await Certificate.findById(certificateId).lean();
    if (!cert) return res.status(404).json({ success: false, error: 'Certificate not found' });

    // Upsert — one call record per certificate
    const call = await CarrierCall.findOneAndUpdate(
      { certificateId },
      {
        $setOnInsert: { certificateId, mcNumber },
        $set: {
          companyName: companyName || cert.legalName || cert.title || '',
          phone:       phone       || cert.phone     || '',
          ...rest,
        },
      },
      { upsert: true, new: true }
    );

    res.status(201).json({ success: true, data: call });
  } catch (err) {
    logger.error(`[CarrierCalls] POST error: ${err.message}`);
    res.status(500).json({ success: false, error: err.message });
  }
});

// ── GET /api/carrier-calls ────────────────────────────────────────────────────
router.get('/', async (req, res) => {
  try {
    const {
      status, truckType, region, search,
      page = 1, limit = 25,
      dateFrom, dateTo,
    } = req.query;

    const query = {};

    if (status)    query.status    = status;
    if (truckType) query.truckType = truckType;
    if (region)    query['operations.preferredRegions'] = region;

    if (dateFrom || dateTo) {
      query.calledAt = {};
      if (dateFrom) query.calledAt.$gte = new Date(dateFrom);
      if (dateTo)   query.calledAt.$lte = new Date(new Date(dateTo).setHours(23, 59, 59, 999));
    }

    if (search) {
      query.$or = [
        { mcNumber:    { $regex: search, $options: 'i' } },
        { companyName: { $regex: search, $options: 'i' } },
        { phone:       { $regex: search, $options: 'i' } },
      ];
    }

    const [calls, total] = await Promise.all([
      CarrierCall.find(query)
        .sort({ createdAt: -1 })
        .skip((+page - 1) * +limit)
        .limit(+limit)
        .lean(),
      CarrierCall.countDocuments(query),
    ]);

    // Stats aggregation
    const stats = await CarrierCall.aggregate([
      { $group: { _id: '$status', count: { $sum: 1 } } },
    ]);
    const statMap = {};
    stats.forEach(s => { statMap[s._id] = s.count; });

    res.json({ success: true, total, page: +page, calls, stats: statMap });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// ── GET /api/carrier-calls/:id ────────────────────────────────────────────────
router.get('/:id', async (req, res) => {
  try {
    const call = await CarrierCall.findById(req.params.id).lean();
    if (!call) return res.status(404).json({ success: false, error: 'Call record not found' });
    res.json({ success: true, data: call });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// ── PUT /api/carrier-calls/:id ────────────────────────────────────────────────
router.put('/:id', async (req, res) => {
  try {
    const updates = { ...req.body };
    delete updates._id;
    delete updates.certificateId; // never change the cert link
    delete updates.createdAt;

    // If status is being set to a terminal state, record completedAt
    if (updates.status && ['qualified', 'not_interested', 'disqualified'].includes(updates.status)) {
      updates.completedAt = updates.completedAt || new Date();
    }

    // If calledAt not set yet and we're updating, set it now
    const existing = await CarrierCall.findById(req.params.id).lean();
    if (!existing) return res.status(404).json({ success: false, error: 'Call record not found' });

    if (!existing.calledAt && !updates.calledAt) {
      updates.calledAt = new Date();
    }

    const call = await CarrierCall.findByIdAndUpdate(
      req.params.id,
      { $set: updates },
      { new: true, runValidators: true }
    ).lean();

    res.json({ success: true, data: call });
  } catch (err) {
    logger.error(`[CarrierCalls] PUT error: ${err.message}`);
    res.status(500).json({ success: false, error: err.message });
  }
});

// ── PATCH /api/carrier-calls/:id/status ──────────────────────────────────────
router.patch('/:id/status', async (req, res) => {
  try {
    const { status, callBackDate, followUpDate, notes } = req.body;

    if (!CALL_STATUSES.includes(status)) {
      return res.status(400).json({
        success: false,
        error: `Invalid status. Valid: ${CALL_STATUSES.join(', ')}`,
      });
    }

    const updates = { status };
    if (callBackDate !== undefined) updates.callBackDate = callBackDate;
    if (followUpDate !== undefined) updates.followUpDate = followUpDate;
    if (notes        !== undefined) updates.notes        = notes;

    if (['qualified', 'not_interested', 'disqualified'].includes(status)) {
      updates.completedAt = new Date();
    }

    const call = await CarrierCall.findByIdAndUpdate(
      req.params.id,
      { $set: updates },
      { new: true }
    ).lean();

    if (!call) return res.status(404).json({ success: false, error: 'Call record not found' });
    res.json({ success: true, data: call });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

module.exports = router;
