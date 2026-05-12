'use strict';

/**
 * carrierQueue.js
 *
 * Background queue that enriches Certificate records with carrier details
 * from the CarrierChk API.
 *
 * Processing strategy:
 *   - Processes certificates in CHUNKS of 10 (parallel within chunk)
 *   - 1–2 second jitter between individual requests within a chunk
 *   - 2–3 second pause between chunks
 *   - Skips certificates that are already enriched
 *   - Stores results directly on the Certificate document
 *   - Keeps a rolling log of the last 200 events for the UI
 */

const Certificate          = require('../models/Certificate');
const { lookupMc, jitter } = require('./carrierChkService');
const proxyPool            = require('./proxyPool');
const logger               = require('../utils/logger');

const CONCURRENCY = 30;   // 30 parallel requests, each with its own proxy+device
const MAX_LOGS    = 300;

// ── Internal state ────────────────────────────────────────────────────────────
let _queue   = [];
let _running = false;
let _current = [];
let _done    = 0;
let _failed  = 0;
let _total   = 0;
const _logs  = [];   // { ts, level, msg }

// ── Log helper — writes to Winston AND keeps in-memory for UI ─────────────────
function _log(level, msg) {
  const entry = { ts: new Date().toISOString(), level, msg };
  _logs.push(entry);
  if (_logs.length > MAX_LOGS) _logs.shift();
  if (level === 'error') logger.error(`[CarrierQueue] ${msg}`);
  else if (level === 'warn')  logger.warn(`[CarrierQueue] ${msg}`);
  else                        logger.info(`[CarrierQueue] ${msg}`);
}

// ── Public API ────────────────────────────────────────────────────────────────

function enqueue(certIds) {
  const newIds = certIds.map(String).filter(id => !_queue.includes(id) && !_current.includes(id));
  _queue.push(...newIds);
  _total += newIds.length;
  _log('info', `Enqueued ${newIds.length} certs — ${_queue.length} pending`);
  _startWorker();
}

/**
 * Re-enqueue all certs that previously failed enrichment.
 * Clears their enrichError so they will be retried.
 */
async function retryFailed() {
  const failed = await Certificate.find({
    enriched:    { $ne: true },
    enrichError: { $ne: null },
  }).select('_id number').lean();

  if (failed.length === 0) {
    _log('info', 'No failed certs to retry');
    return 0;
  }

  // Clear error flag so _processCert won't skip them
  await Certificate.updateMany(
    { _id: { $in: failed.map(c => c._id) } },
    { $set: { enrichError: null, enrichedAt: null } }
  );

  const ids = failed.map(c => String(c._id));
  _log('info', `Retrying ${ids.length} failed certs: ${failed.map(c => c.number).join(', ')}`);

  // Reset counters for the retry session
  _done   = 0;
  _failed = 0;
  _total  = ids.length;

  _queue.push(...ids.filter(id => !_queue.includes(id) && !_current.includes(id)));
  _startWorker();
  return ids.length;
}

function status() {
  return {
    running:  _running,
    pending:  _queue.length,
    current:  _current[0] || null,   // single ID (sequential)
    done:     _done,
    failed:   _failed,
    total:    _total,
    progress: _total > 0 ? Math.round(((_done + _failed) / _total) * 100) : 0,
    logs:     [..._logs],
  };
}

function reset() {
  _done = 0; _failed = 0; _total = 0;
  _logs.length = 0;
}

// ── Worker ────────────────────────────────────────────────────────────────────

function _startWorker() {
  if (_running) return;
  _running = true;
  _processAll().catch(err => {
    _log('error', `Worker crashed: ${err.message}`);
    _running = false;
    _current = [];
  });
}

async function _processAll() {
  const poolSize = proxyPool.size();
  _log('info', `▶ Worker started — ${_queue.length} certs | ${poolSize} proxies | ${CONCURRENCY} parallel slots`);

  while (_queue.length > 0) {
    // Take next batch of up to CONCURRENCY
    const batch = _queue.splice(0, CONCURRENCY);
    _current    = [...batch];

    // Pre-allocate one unique proxy per slot BEFORE firing requests
    // This guarantees each parallel request starts with a different IP
    const proxies = proxyPool.nextBatch(batch.length);

    _log('info', `── Batch of ${batch.length} | ${_queue.length} remaining | proxies: ${proxies.filter(Boolean).length} assigned`);

    // Fire all in parallel — each with its pre-assigned proxy
    await Promise.allSettled(
      batch.map(async (certId, idx) => {
        // Tiny stagger (0–200ms) to avoid exact-same-millisecond bursts
        await jitter(idx * 10, idx * 10 + 200);
        await _processCert(certId, proxies[idx]);
      })
    );

    _current = [];

    // Brief pause between batches (500ms–1s)
    if (_queue.length > 0) {
      await jitter(500, 1000);
    }
  }

  _running = false;
  _current = [];
  _log('info', `✅ Done — ${_done} enriched, ${_failed} failed`);
}

async function _processCert(certId, assignedProxy) {
  const cert = await Certificate.findById(certId);
  if (!cert) {
    _log('warn', `Cert ${certId} not found in DB — skipping`);
    _failed++;
    return;
  }

  if (cert.enriched) {
    _log('info', `${cert.number} already enriched — skipping`);
    _done++;
    return;
  }

  const mc = cert.number.match(/MC-(\d+)-C/i)?.[1];
  if (!mc) {
    _log('warn', `Cannot extract MC digits from: ${cert.number}`);
    _failed++;
    return;
  }

  _log('info', `🔍 Fetching MC-${mc} (${cert.number}) via ${assignedProxy ? assignedProxy.split('@').pop() : 'direct'}…`);

  try {
    const data = await lookupMc(mc, assignedProxy);

    await Certificate.findByIdAndUpdate(certId, {
      $set: {
        enriched:       true,
        enrichedAt:     new Date(),
        enrichError:    null,
        legalName:      data.legalName,
        dbaName:        data.dbaName,
        phone:          data.phone,
        cellPhone:      data.cellPhone,
        email:          data.email,
        dotNumber:      data.dotNumber,
        status:         data.status,
        physicalStreet: data.physicalStreet,
        physicalCity:   data.physicalCity,
        physicalState:  data.physicalState,
        physicalZip:    data.physicalZip,
        officer1:       data.officer1,
        officer2:       data.officer2,
        carrierData:    data.carrierData,
      },
    });

    _done++;
    _log('info', `✅ ${cert.number} → ${data.legalName || 'unknown'} | phone: ${data.phone || 'none'} | officer: ${data.officer1 || '—'}`);

  } catch (err) {
    _failed++;
    await Certificate.findByIdAndUpdate(certId, {
      $set: { enrichError: err.message, enrichedAt: new Date() },
    }).catch(() => {});
    _log('error', `❌ ${cert.number} → ${err.message}`);
  }
}

module.exports = { enqueue, retryFailed, status, reset };
