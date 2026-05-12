'use strict';

/**
 * phoneQueue.js — Background phone lookup queue
 *
 * NOTE: The Puppeteer/FMCSA scraper is commented out.
 * Phone lookup now uses the CarrierChk API via carrierChkService.
 * The Certificate model is enriched directly by carrierQueue.
 * This queue is kept for legacy lead-based lookups if needed.
 */

const Lead              = require('../models/Lead');
// const { lookupByMcNumber } = require('./fmcsaService');  // ← scraper commented out
const { lookupMc, jitter } = require('./carrierChkService'); // ← API-based lookup
const logger            = require('../utils/logger');

// ── Internal state ────────────────────────────────────────────────────────────
const _queue    = [];          // array of leadId strings waiting to be processed
let   _running  = false;       // is the worker loop active?
let   _current  = null;        // leadId currently being processed
let   _stopped  = false;       // graceful stop flag
const _results  = new Map();   // leadId → { status, phone, error, processedAt }

// ── Public API ────────────────────────────────────────────────────────────────

/**
 * Add a single lead ID to the queue.
 * Skips if already queued or currently processing.
 * @param {string} leadId
 */
function add(leadId) {
  const id = String(leadId);
  if (_current === id || _queue.includes(id)) {
    logger.debug(`[Queue] ${id} already in queue — skipped`);
    return;
  }
  _queue.push(id);
  logger.info(`[Queue] Enqueued ${id} — queue length: ${_queue.length}`);
  _startWorker();
}

/**
 * Add multiple lead IDs to the queue.
 * @param {string[]} leadIds
 */
function addMany(leadIds) {
  let added = 0;
  for (const id of leadIds) {
    const sid = String(id);
    if (_current !== sid && !_queue.includes(sid)) {
      _queue.push(sid);
      added++;
    }
  }
  logger.info(`[Queue] Enqueued ${added} leads — queue length: ${_queue.length}`);
  _startWorker();
}

/**
 * Get current queue status snapshot.
 */
function status() {
  return {
    running:    _running,
    current:    _current,
    queued:     [..._queue],
    queueLength:_queue.length,
    results:    Object.fromEntries(_results),
  };
}

/**
 * Stop the worker after the current item finishes.
 */
function stop() {
  _stopped = true;
  logger.info('[Queue] Stop requested — will finish current item then halt');
}

/**
 * Resume after stop.
 */
function resume() {
  _stopped = false;
  _startWorker();
}

// ── Internal worker ───────────────────────────────────────────────────────────

function _startWorker() {
  if (_running || _stopped) return;
  _running = true;
  // Run async without blocking the caller
  _processNext().catch((err) => {
    logger.error(`[Queue] Worker crashed: ${err.message}`);
    _running = false;
    _current = null;
  });
}

async function _processNext() {
  while (_queue.length > 0 && !_stopped) {
    _current = _queue.shift();
    logger.info(`[Queue] Processing ${_current} — ${_queue.length} remaining`);

    try {
      await _processLead(_current);
    } catch (err) {
      // Already handled inside _processLead — just continue
      logger.error(`[Queue] Unexpected error for ${_current}: ${err.message}`);
    }

    _current = null;

    // Small pause between lookups
    if (_queue.length > 0) {
      await new Promise(r => setTimeout(r, 800));
    }
  }

  _running = false;
  _current = null;
  logger.info('[Queue] Worker idle — queue empty');
}

async function _processLead(leadId) {
  // Load the lead from DB
  const lead = await Lead.findById(leadId);
  if (!lead) {
    logger.warn(`[Queue] Lead ${leadId} not found in DB — skipping`);
    _results.set(leadId, { status: 'error', error: 'Lead not found', processedAt: new Date() });
    return;
  }

  // Skip if already has a phone
  if (lead.phone && lead.status === 'ready_to_call') {
    logger.info(`[Queue] ${lead.fullNumber} already has phone — skipping`);
    _results.set(leadId, { status: 'skipped', phone: lead.phone, processedAt: new Date() });
    return;
  }

  // Mark as fetching in DB so UI can show progress
  lead.status = 'fetching';
  await lead.save();

  logger.info(`[Queue] Looking up MC: ${lead.mcNumber} (${lead.fullNumber})`);

  try {
    // Use CarrierChk API (scraper commented out)
    const data = await lookupMc(lead.mcNumber);
    await jitter(500, 1200); // polite delay

    lead.phone     = data.phone || data.cellPhone || null;
    lead.fmcsaData = data.carrierData || data;
    lead.status    = lead.phone ? 'ready_to_call' : 'not_found';
    await lead.save();

    const result = { status: lead.status, phone: lead.phone, processedAt: new Date() };
    _results.set(leadId, result);

    logger.info(`[Queue] ✅ ${lead.fullNumber} → phone: ${lead.phone || 'not found'}`);

  } catch (err) {
    lead.status = 'not_found';
    await lead.save();

    _results.set(leadId, { status: 'not_found', error: err.message, processedAt: new Date() });
    logger.warn(`[Queue] ❌ ${lead.fullNumber} → ${err.message}`);
  }
}

function _sleep(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

module.exports = { add, addMany, status, stop, resume };
