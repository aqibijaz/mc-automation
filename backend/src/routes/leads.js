'use strict';

/**
 * /api/leads routes
 *
 * POST   /api/leads/from-certificate/:certId  — create lead from a certificate record
 * GET    /api/leads                            — list all leads (with filters)
 * GET    /api/leads/:id                        — get single lead
 *
 * POST   /api/leads/:id/find-phone             — enqueue ONE lead for background phone lookup
 *                                                Returns 202 immediately, scraping runs in background
 * POST   /api/leads/find-phones-bulk           — enqueue ALL pending/not_found leads at once
 * GET    /api/leads/queue/status               — get current queue state (for polling)
 *
 * PATCH  /api/leads/:id/status                 — update status manually
 * POST   /api/leads/:id/feedback               — add feedback entry
 *
 * NOTE: The existing /api/fmcsa/carrier/:mcNumber route is completely
 *       separate and unaffected by any of this.
 */

const { Router }   = require('express');
const Lead         = require('../models/Lead');
const Certificate  = require('../models/Certificate');
const phoneQueue   = require('../services/phoneQueue');
const logger       = require('../utils/logger');

const router = Router();

// ── Helper ────────────────────────────────────────────────────────────────────
function extractMcDigits(fullNumber) {
  const m = fullNumber.match(/MC-(\d+)-C/i);
  return m ? m[1] : null;
}

// ── GET /api/leads/queue/status ───────────────────────────────────────────────
// Must be defined BEFORE /:id routes to avoid param collision
router.get('/queue/status', (req, res) => {
  res.json({ success: true, data: phoneQueue.status() });
});

// ── GET /api/leads/assigned — leads filtered by assigned sales rep ─────────────
router.get('/assigned', async (req, res) => {
  try {
    const { salesRepId, status, search, date, page = 1, limit = 25 } = req.query;

    const query = {};
    // Only show leads that have been assigned
    query.assignedTo = salesRepId ? salesRepId : { $ne: null };

    if (status) query.status = status;

    if (date) {
      const start = new Date(date); start.setHours(0, 0, 0, 0);
      const end   = new Date(date); end.setHours(23, 59, 59, 999);
      query.assignedAt = { $gte: start, $lte: end };
    }

    if (search) {
      query.$or = [
        { fullNumber:  { $regex: search, $options: 'i' } },
        { companyName: { $regex: search, $options: 'i' } },
        { phone:       { $regex: search, $options: 'i' } },
      ];
    }

    const [leads, total] = await Promise.all([
      Lead.find(query)
        .populate('assignedTo', 'name callingName role')
        .sort({ assignedAt: -1 })
        .skip((+page - 1) * +limit)
        .limit(+limit)
        .lean(),
      Lead.countDocuments(query),
    ]);

    res.json({ success: true, total, page: +page, leads });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// ── POST /api/leads/find-phones-bulk ─────────────────────────────────────────
// ONE call from the frontend:
//   1. Reads ALL certificate records from DB
//   2. Upserts a Lead for each one (bulk, single DB operation)
//   3. Enqueues all new/pending leads for background phone lookup
//   4. Returns 202 immediately — scraping runs in background
router.post('/find-phones-bulk', async (req, res) => {
  try {
    // ── Step 1: Load all certificates ────────────────────────────────────────
    const certs = await Certificate.find({}).lean();

    if (certs.length === 0) {
      return res.json({ success: true, message: 'No certificate records found', enqueued: 0 });
    }

    logger.info(`[Leads] Bulk: processing ${certs.length} certificates`);

    // ── Step 2: Bulk upsert leads (one DB operation, not N calls) ─────────────
    const bulkOps = certs
      .filter(cert => extractMcDigits(cert.number)) // only valid MC-XXXXX-C
      .map(cert => ({
        updateOne: {
          filter: { fullNumber: cert.number },
          update: {
            $setOnInsert: {
              certificateId: cert._id,
              mcNumber:      extractMcDigits(cert.number),
              fullNumber:    cert.number,
              companyName:   cert.title,
              publishedDate: cert.published,
              status:        'pending',
            },
          },
          upsert: true,
        },
      }));

    await Lead.bulkWrite(bulkOps, { ordered: false });
    logger.info(`[Leads] Bulk upsert complete for ${bulkOps.length} leads`);

    // ── Step 3: Find all leads that still need phone lookup ───────────────────
    const pendingLeads = await Lead.find({
      status: { $in: ['pending', 'not_found'] },
    }).select('_id fullNumber').lean();

    if (pendingLeads.length === 0) {
      return res.json({
        success: true,
        message: 'All leads already have phones or are being processed',
        enqueued: 0,
        queue: phoneQueue.status(),
      });
    }

    // ── Step 4: Enqueue all at once ───────────────────────────────────────────
    const ids = pendingLeads.map(l => String(l._id));
    phoneQueue.addMany(ids);

    logger.info(`[Leads] Bulk enqueued ${ids.length} leads for background processing`);

    res.status(202).json({
      success:  true,
      message:  `${ids.length} leads queued for background phone lookup`,
      enqueued: ids.length,
      total:    certs.length,
      queue:    phoneQueue.status(),
    });
  } catch (err) {
    logger.error(`[Leads] find-phones-bulk error: ${err.message}`);
    res.status(500).json({ success: false, error: err.message });
  }
});

// ── POST /api/leads/from-certificate/:certId ──────────────────────────────────
router.post('/from-certificate/:certId', async (req, res) => {
  try {
    const cert = await Certificate.findById(req.params.certId).lean();
    if (!cert) return res.status(404).json({ success: false, error: 'Certificate not found' });

    const mcDigits = extractMcDigits(cert.number);
    if (!mcDigits) {
      return res.status(400).json({ success: false, error: `Cannot extract MC number from: ${cert.number}` });
    }

    const lead = await Lead.findOneAndUpdate(
      { fullNumber: cert.number },
      {
        $setOnInsert: {
          certificateId: cert._id,
          mcNumber:      mcDigits,
          fullNumber:    cert.number,
          companyName:   cert.title,
          publishedDate: cert.published,
          status:        'pending',
        },
      },
      { upsert: true, new: true }
    );

    res.json({ success: true, data: lead });
  } catch (err) {
    logger.error(`[Leads] from-certificate error: ${err.message}`);
    res.status(500).json({ success: false, error: err.message });
  }
});

// ── GET /api/leads ────────────────────────────────────────────────────────────
router.get('/', async (req, res) => {
  try {
    const { status, search, page = 1, limit = 50, date = '' } = req.query;
    const query = {};
    if (status) query.status = status;

    // Filter by date (YYYY-MM-DD)
    if (date) {
      const start = new Date(date);
      start.setHours(0, 0, 0, 0);
      const end = new Date(date);
      end.setHours(23, 59, 59, 999);
      query.createdAt = { $gte: start, $lte: end };
    }

    if (search) {
      query.$or = [
        { fullNumber:  { $regex: search, $options: 'i' } },
        { companyName: { $regex: search, $options: 'i' } },
        { phone:       { $regex: search, $options: 'i' } },
      ];
    }

    const [leads, total] = await Promise.all([
      Lead.find(query)
        .populate('assignedTo', 'name callingName role')
        .sort({ createdAt: -1 })
        .skip((+page - 1) * +limit)
        .limit(+limit)
        .lean(),
      Lead.countDocuments(query),
    ]);

    res.json({ success: true, total, page: +page, leads });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// ── GET /api/leads/:id ────────────────────────────────────────────────────────
router.get('/:id', async (req, res) => {
  try {
    const lead = await Lead.findById(req.params.id).lean();
    if (!lead) return res.status(404).json({ success: false, error: 'Lead not found' });
    res.json({ success: true, data: lead });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// ── POST /api/leads/:id/find-phone ────────────────────────────────────────────
// Enqueues ONE lead — returns 202 immediately, scraping runs in background
router.post('/:id/find-phone', async (req, res) => {
  try {
    const lead = await Lead.findById(req.params.id).lean();
    if (!lead) return res.status(404).json({ success: false, error: 'Lead not found' });

    if (lead.status === 'fetching') {
      return res.json({ success: true, message: 'Already being processed', data: lead });
    }

    // Enqueue — returns immediately
    phoneQueue.add(String(lead._id));

    logger.info(`[Leads] Enqueued ${lead.fullNumber} for phone lookup`);

    res.status(202).json({
      success: true,
      message: `${lead.fullNumber} queued for phone lookup`,
      data:    lead,
      queue:   phoneQueue.status(),
    });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// ── PATCH /api/leads/assign-bulk — assign multiple leads to a sales rep ───────
router.patch('/assign-bulk', async (req, res) => {
  try {
    const { leadIds, salesRepId } = req.body;
    if (!Array.isArray(leadIds) || leadIds.length === 0) {
      return res.status(400).json({ success: false, error: 'leadIds array is required' });
    }

    const SalesRep = require('../models/SalesRep');
    if (salesRepId) {
      const rep = await SalesRep.findById(salesRepId).lean();
      if (!rep) return res.status(404).json({ success: false, error: 'Sales rep not found' });
    }

    const update = salesRepId
      ? { assignedTo: salesRepId, assignedAt: new Date() }
      : { assignedTo: null, assignedAt: null };

    const result = await Lead.updateMany(
      { _id: { $in: leadIds } },
      { $set: update }
    );

    logger.info(`[Leads] Bulk assigned ${result.modifiedCount} leads to rep: ${salesRepId || 'unassigned'}`);
    res.json({ success: true, modified: result.modifiedCount });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// ── PATCH /api/leads/:id/assign — assign single lead ─────────────────────────
router.patch('/:id/assign', async (req, res) => {
  try {
    const { salesRepId } = req.body;
    const SalesRep = require('../models/SalesRep');

    if (salesRepId) {
      const rep = await SalesRep.findById(salesRepId).lean();
      if (!rep) return res.status(404).json({ success: false, error: 'Sales rep not found' });
    }

    const lead = await Lead.findByIdAndUpdate(
      req.params.id,
      { $set: { assignedTo: salesRepId || null, assignedAt: salesRepId ? new Date() : null } },
      { new: true }
    ).populate('assignedTo', 'name callingName role').lean();

    if (!lead) return res.status(404).json({ success: false, error: 'Lead not found' });
    res.json({ success: true, data: lead });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});
router.patch('/:id/status', async (req, res) => {
  try {
    const { status } = req.body;
    const { STATUSES } = require('../models/Lead');

    if (!STATUSES.includes(status)) {
      return res.status(400).json({
        success: false,
        error: `Invalid status. Valid: ${STATUSES.join(', ')}`,
      });
    }

    const lead = await Lead.findByIdAndUpdate(
      req.params.id,
      { status },
      { new: true }
    ).lean();

    if (!lead) return res.status(404).json({ success: false, error: 'Lead not found' });
    res.json({ success: true, data: lead });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// ── POST /api/leads/:id/feedback ──────────────────────────────────────────────
router.post('/:id/feedback', async (req, res) => {
  try {
    const { note, addedBy } = req.body;
    if (!note?.trim()) {
      return res.status(400).json({ success: false, error: 'Feedback note is required' });
    }

    const lead = await Lead.findById(req.params.id);
    if (!lead) return res.status(404).json({ success: false, error: 'Lead not found' });

    lead.feedbacks.push({ note: note.trim(), addedBy: addedBy || 'user', calledAt: new Date() });
    lead.status = 'feedback_done';
    await lead.save();

    res.json({ success: true, data: lead });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

module.exports = router;
