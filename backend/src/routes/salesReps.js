'use strict';

/**
 * /api/sales-reps routes
 *
 * GET    /api/sales-reps          — paginated list with filters
 * POST   /api/sales-reps          — create a new sales rep
 * GET    /api/sales-reps/:id      — get single rep
 * PUT    /api/sales-reps/:id      — update rep
 * PATCH  /api/sales-reps/:id/toggle-active — toggle active/inactive
 * DELETE /api/sales-reps/:id      — delete rep
 */

const { Router } = require('express');
const SalesRep   = require('../models/SalesRep');
const logger     = require('../utils/logger');

const router = Router();

// ── GET /api/sales-reps ───────────────────────────────────────────────────────
router.get('/', async (req, res) => {
  try {
    const {
      page   = 1,
      limit  = 10,
      search = '',
      role   = '',
      active = '',
    } = req.query;

    const query = {};

    if (role)   query.role = role;
    if (active !== '') query.isActive = active === 'true';

    if (search) {
      query.$or = [
        { name:        { $regex: search, $options: 'i' } },
        { callingName: { $regex: search, $options: 'i' } },
        { email:       { $regex: search, $options: 'i' } },
      ];
    }

    const [reps, total] = await Promise.all([
      SalesRep.find(query)
        .sort({ createdAt: -1 })
        .skip((+page - 1) * +limit)
        .limit(+limit)
        .lean(),
      SalesRep.countDocuments(query),
    ]);

    res.json({ success: true, total, page: +page, limit: +limit, reps });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// ── POST /api/sales-reps ──────────────────────────────────────────────────────
router.post('/', async (req, res) => {
  try {
    const { name, callingName, role, email, phone } = req.body;

    if (!name?.trim())        return res.status(400).json({ success: false, error: 'Name is required' });
    if (!callingName?.trim()) return res.status(400).json({ success: false, error: 'Calling name is required' });
    if (!role)                return res.status(400).json({ success: false, error: 'Role is required' });

    const { ROLES } = require('../models/SalesRep');
    if (!ROLES.includes(role)) {
      return res.status(400).json({ success: false, error: `Role must be one of: ${ROLES.join(', ')}` });
    }

    const rep = await SalesRep.create({ name: name.trim(), callingName: callingName.trim(), role, email, phone });
    logger.info(`[SalesReps] Created: ${rep.name} (${rep.role})`);
    res.status(201).json({ success: true, data: rep });
  } catch (err) {
    if (err.code === 11000) return res.status(409).json({ success: false, error: 'Duplicate entry' });
    res.status(500).json({ success: false, error: err.message });
  }
});

// ── GET /api/sales-reps/:id ───────────────────────────────────────────────────
router.get('/:id', async (req, res) => {
  try {
    const rep = await SalesRep.findById(req.params.id).lean();
    if (!rep) return res.status(404).json({ success: false, error: 'Sales rep not found' });
    res.json({ success: true, data: rep });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// ── PUT /api/sales-reps/:id ───────────────────────────────────────────────────
router.put('/:id', async (req, res) => {
  try {
    const { name, callingName, role, email, phone, isActive } = req.body;

    const update = {};
    if (name        !== undefined) update.name        = name.trim();
    if (callingName !== undefined) update.callingName = callingName.trim();
    if (role        !== undefined) update.role        = role;
    if (email       !== undefined) update.email       = email;
    if (phone       !== undefined) update.phone       = phone;
    if (isActive    !== undefined) update.isActive    = isActive;

    const rep = await SalesRep.findByIdAndUpdate(req.params.id, update, { new: true, runValidators: true }).lean();
    if (!rep) return res.status(404).json({ success: false, error: 'Sales rep not found' });

    logger.info(`[SalesReps] Updated: ${rep.name}`);
    res.json({ success: true, data: rep });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// ── PATCH /api/sales-reps/:id/toggle-active ───────────────────────────────────
router.patch('/:id/toggle-active', async (req, res) => {
  try {
    const rep = await SalesRep.findById(req.params.id);
    if (!rep) return res.status(404).json({ success: false, error: 'Sales rep not found' });
    rep.isActive = !rep.isActive;
    await rep.save();
    res.json({ success: true, data: rep });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// ── DELETE /api/sales-reps/:id ────────────────────────────────────────────────
router.delete('/:id', async (req, res) => {
  try {
    const rep = await SalesRep.findByIdAndDelete(req.params.id).lean();
    if (!rep) return res.status(404).json({ success: false, error: 'Sales rep not found' });
    logger.info(`[SalesReps] Deleted: ${rep.name}`);
    res.json({ success: true, deleted: rep });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

module.exports = router;
