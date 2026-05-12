'use strict';

const { Router }    = require('express');
const multer        = require('multer');
const path          = require('path');
const fs            = require('fs');
const Certificate   = require('../models/Certificate');
const { parsePdf }  = require('../services/pdfService');
const carrierQueue  = require('../services/carrierQueue');
const logger        = require('../utils/logger');

const router = Router();

// ── Multer config — save to uploads/pdfs/ ────────────────────────────────────
const UPLOAD_DIR = path.resolve(__dirname, '../../uploads/pdfs');
fs.mkdirSync(UPLOAD_DIR, { recursive: true });

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => cb(null, UPLOAD_DIR),
  filename:    (_req, file, cb) => {
    const ts   = Date.now();
    const safe = file.originalname.replace(/[^a-zA-Z0-9._-]/g, '_');
    cb(null, `${ts}-${safe}`);
  },
});

const upload = multer({
  storage,
  limits: { fileSize: 50 * 1024 * 1024 }, // 50 MB
  fileFilter: (_req, file, cb) => {
    if (file.mimetype === 'application/pdf' || file.originalname.endsWith('.pdf')) {
      cb(null, true);
    } else {
      cb(new Error('Only PDF files are allowed'));
    }
  },
});

// ── POST /api/upload/pdf ──────────────────────────────────────────────────────
router.post('/pdf', upload.single('pdf'), async (req, res) => {
  const filePath = req.file?.path;

  try {
    if (!req.file) {
      return res.status(400).json({ success: false, error: 'No PDF file uploaded. Use field name "pdf".' });
    }

    logger.info(`[Upload] Received: ${req.file.originalname} (${(req.file.size / 1024).toFixed(1)} KB)`);

    // ── Parse PDF ─────────────────────────────────────────────────────────────
    const pdfBuffer = fs.readFileSync(filePath);
    const records   = await parsePdf(pdfBuffer, req.file.originalname);

    if (records.length === 0) {
      return res.status(422).json({
        success: false,
        error: 'No records found in the CERTIFICATES section of this PDF.',
      });
    }

    // ── Save to MongoDB (upsert — never creates duplicates) ──────────────────
    // bulkWrite with updateOne+upsert:
    //   - If number already exists → skip (no update, no duplicate)
    //   - If number is new         → insert
    const bulkOps = records.map(r => ({
      updateOne: {
        filter: { number: r.number },
        update: { $setOnInsert: r },   // only write on INSERT, never overwrite
        upsert: true,
      },
    }));

    const bulkResult = await Certificate.bulkWrite(bulkOps, { ordered: false });
    const inserted   = bulkResult.upsertedCount;   // truly new records
    const skipped    = records.length - inserted;  // already existed

    logger.info(`[Upload] ${inserted} new, ${skipped} duplicate(s) skipped out of ${records.length} parsed`);

    // ── Kick off background enrichment for NEW records only ───────────────────
    // Get the _ids of newly inserted certs (not enriched yet)
    const newCerts = await Certificate.find({
      number:   { $in: records.map(r => r.number) },
      enriched: false,
      enrichError: null,
    }).select('_id').lean();

    const newIds = newCerts.map(c => String(c._id));
    if (newIds.length > 0) {
      carrierQueue.reset();   // reset session counters for fresh progress display
      carrierQueue.enqueue(newIds);
      logger.info(`[Upload] Kicked off enrichment for ${newIds.length} new certs`);
    }

    // ── Delete uploaded file ──────────────────────────────────────────────────
    fs.unlinkSync(filePath);
    logger.info(`[Upload] Deleted uploaded file: ${filePath}`);

    return res.json({
      success:  true,
      inserted,
      skipped,
      total:    records.length,
      enriching: newIds.length,
      records,
    });

  } catch (err) {
    logger.error(`[Upload] Error: ${err.message}`);

    // Always clean up the file on error
    if (filePath) {
      try { fs.unlinkSync(filePath); } catch { /* already gone */ }
    }

    return res.status(500).json({ success: false, error: err.message });
  }
});

// ── GET /api/upload/job-status — enrichment queue progress + logs ─────────────
router.get('/job-status', (req, res) => {
  const proxyPool = require('../services/proxyPool');
  res.json({
    success: true,
    data: {
      ...carrierQueue.status(),
      proxyPool: proxyPool.status(),
    },
  });
});

// ── POST /api/upload/retry-failed — re-enqueue all failed certs ───────────────
router.post('/retry-failed', async (req, res) => {
  try {
    const count = await carrierQueue.retryFailed();
    res.json({ success: true, retrying: count, message: count > 0 ? `${count} failed certs re-queued` : 'No failed certs to retry' });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// ── GET /api/upload/records — fetch stored records ────────────────────────────
router.get('/records', async (req, res) => {
  try {
    const { page = 1, limit = 25, search = '', dateFrom = '', dateTo = '', enrichFilter = '' } = req.query;

    const query = {};

    // Date range filter on createdAt
    if (dateFrom || dateTo) {
      query.createdAt = {};
      if (dateFrom) { const s = new Date(dateFrom); s.setHours(0,0,0,0); query.createdAt.$gte = s; }
      if (dateTo)   { const e = new Date(dateTo);   e.setHours(23,59,59,999); query.createdAt.$lte = e; }
    }

    // Enrichment filter
    if (enrichFilter === 'enriched')   query.enriched = true;
    if (enrichFilter === 'unenriched') query.enriched = { $ne: true };

    if (search) {
      query.$or = [
        { number:    { $regex: search, $options: 'i' } },
        { title:     { $regex: search, $options: 'i' } },
        { legalName: { $regex: search, $options: 'i' } },
        { phone:     { $regex: search, $options: 'i' } },
      ];
    }

    const [certs, total] = await Promise.all([
      Certificate.find(query)
        .sort({ createdAt: -1 })
        .skip((+page - 1) * +limit)
        .limit(+limit)
        .lean(),
      Certificate.countDocuments(query),
    ]);

    res.json({ success: true, total, page: +page, records: certs });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// ── POST /api/upload/sync-selected — create leads + enqueue phone lookup ──────
// Takes an array of certificate _ids, creates leads for each, enqueues all
router.post('/sync-selected', async (req, res) => {
  try {
    const { certIds } = req.body;
    if (!Array.isArray(certIds) || certIds.length === 0) {
      return res.status(400).json({ success: false, error: 'certIds array is required' });
    }

    const certs = await Certificate.find({ _id: { $in: certIds } }).lean();
    if (certs.length === 0) {
      return res.status(404).json({ success: false, error: 'No certificates found' });
    }

    const Lead = require('../models/Lead');
    const phoneQueue = require('../services/phoneQueue');

    // Extract MC digits helper
    const extractMcDigits = (num) => { const m = num.match(/MC-(\d+)-C/i); return m ? m[1] : null; };

    // Bulk upsert leads
    const bulkOps = certs
      .filter(c => extractMcDigits(c.number))
      .map(c => ({
        updateOne: {
          filter: { fullNumber: c.number },
          update: {
            $setOnInsert: {
              certificateId: c._id,
              mcNumber:      extractMcDigits(c.number),
              fullNumber:    c.number,
              companyName:   c.title,
              publishedDate: c.published,
              status:        'pending',
            },
          },
          upsert: true,
        },
      }));

    await Lead.bulkWrite(bulkOps, { ordered: false });

    // Get the lead IDs for these certs (pending or not_found only)
    const leads = await Lead.find({
      fullNumber: { $in: certs.map(c => c.number) },
      status:     { $in: ['pending', 'not_found'] },
    }).select('_id').lean();

    const ids = leads.map(l => String(l._id));
    if (ids.length > 0) phoneQueue.addMany(ids);

    logger.info(`[Upload] Sync selected: ${certs.length} certs → ${ids.length} leads enqueued`);

    res.status(202).json({
      success:  true,
      certs:    certs.length,
      enqueued: ids.length,
      message:  `${ids.length} leads queued for phone lookup`,
    });
  } catch (err) {
    logger.error(`[Upload] sync-selected error: ${err.message}`);
    res.status(500).json({ success: false, error: err.message });
  }
});

// ── DELETE /api/upload/records — delete ALL certificate records ───────────────
router.delete('/records', async (req, res) => {
  try {
    const result = await Certificate.deleteMany({});
    logger.info(`[Upload] Deleted all ${result.deletedCount} certificate records`);
    res.json({ success: true, deleted: result.deletedCount });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// ── DELETE /api/upload/records/:id — delete ONE certificate record ────────────
router.delete('/records/:id', async (req, res) => {
  try {
    const result = await Certificate.findByIdAndDelete(req.params.id);
    if (!result) return res.status(404).json({ success: false, error: 'Record not found' });
    logger.info(`[Upload] Deleted certificate: ${result.number}`);
    res.json({ success: true, deleted: result });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

module.exports = router;
