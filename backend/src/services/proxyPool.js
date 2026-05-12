'use strict';

/**
 * proxyPool.js
 *
 * Maintains a large pool of working HTTP proxies for parallel requests.
 *
 * Sources (all free, no API key):
 *   1. ProxyScrape  — https://api.proxyscrape.com
 *   2. GeoNode      — https://proxylist.geonode.com
 *   3. ProxyList    — https://www.proxy-list.download
 *   4. FreeProxyList— https://free-proxy-list.net (scraped)
 *
 * Target: 60+ working proxies so 30 parallel slots always have a unique IP.
 *
 * Usage:
 *   proxyPool.init()           — start background fetch (call once at startup)
 *   proxyPool.next()           — get next proxy (round-robin)
 *   proxyPool.markBad(url)     — remove a bad proxy, trigger refresh if low
 *   proxyPool.size()           — current pool size
 *   proxyPool.status()         — full status object
 */

const axios               = require('axios');
const { HttpsProxyAgent } = require('https-proxy-agent');
const logger              = require('../utils/logger');

const TARGET_POOL_SIZE     = 60;   // aim for 60 working proxies
const MIN_POOL_SIZE        = 30;   // trigger refresh below this
const TEST_TIMEOUT_MS      = 6_000;
const REFRESH_INTERVAL_MS  = 8 * 60 * 1000;   // refresh every 8 min
const MAX_CONCURRENT_TESTS = 40;               // test 40 at a time

// Fast test endpoint — just checks connectivity, no rate limit
const TEST_URL = 'https://api.ipify.org?format=json';

let _pool       = [];
let _cursor     = 0;
let _refreshing = false;
let _lastRefresh = 0;

// ── Proxy sources ─────────────────────────────────────────────────────────────

async function _fetchProxyScrape() {
  try {
    const { data } = await axios.get('https://api.proxyscrape.com/v3/free-proxy-list/get', {
      params: {
        request:     'displayproxies',
        protocol:    'http',
        timeout:     4000,
        country:     'US,CA,GB,DE,FR,NL,SE,NO,AU',
        ssl:         'all',
        anonymity:   'elite,anonymous',
      },
      timeout: 12_000,
      responseType: 'text',
    });
    const list = data.split('\n')
      .map(l => l.trim())
      .filter(l => /^\d+\.\d+\.\d+\.\d+:\d+$/.test(l))
      .map(l => `http://${l}`);
    logger.debug(`[ProxyPool] ProxyScrape: ${list.length} raw`);
    return list;
  } catch (e) {
    logger.warn(`[ProxyPool] ProxyScrape failed: ${e.message}`);
    return [];
  }
}

async function _fetchGeoNode() {
  try {
    const pages = await Promise.all([1, 2, 3].map(page =>
      axios.get('https://proxylist.geonode.com/api/proxy-list', {
        params: { limit: 100, page, sort_by: 'speed', sort_type: 'asc', protocols: 'http,https', anonymityLevel: 'elite,anonymous' },
        timeout: 12_000,
      }).then(r => (r.data?.data || []).map(p => `http://${p.ip}:${p.port}`))
        .catch(() => [])
    ));
    const list = pages.flat();
    logger.debug(`[ProxyPool] GeoNode: ${list.length} raw`);
    return list;
  } catch (e) {
    logger.warn(`[ProxyPool] GeoNode failed: ${e.message}`);
    return [];
  }
}

async function _fetchProxyListDownload() {
  try {
    const { data } = await axios.get('https://www.proxy-list.download/api/v1/get', {
      params: { type: 'http', anon: 'elite', country: 'US' },
      timeout: 10_000,
      responseType: 'text',
    });
    const list = data.split('\n')
      .map(l => l.trim())
      .filter(l => /^\d+\.\d+\.\d+\.\d+:\d+$/.test(l))
      .map(l => `http://${l}`);
    logger.debug(`[ProxyPool] ProxyListDownload: ${list.length} raw`);
    return list;
  } catch (e) {
    logger.warn(`[ProxyPool] ProxyListDownload failed: ${e.message}`);
    return [];
  }
}

async function _fetchOpenProxySpace() {
  try {
    const { data } = await axios.get('https://openproxyspace.com/api/proxy-list', {
      params: { type: 'http', limit: 200 },
      timeout: 10_000,
    });
    const list = (data?.data || []).map(p => `http://${p.ip}:${p.port}`);
    logger.debug(`[ProxyPool] OpenProxySpace: ${list.length} raw`);
    return list;
  } catch (e) {
    logger.warn(`[ProxyPool] OpenProxySpace failed: ${e.message}`);
    return [];
  }
}

// ── Test a single proxy ───────────────────────────────────────────────────────

async function _testProxy(proxyUrl) {
  try {
    const agent = new HttpsProxyAgent(proxyUrl);
    const res = await axios.get(TEST_URL, {
      httpsAgent:     agent,
      httpAgent:      agent,
      proxy:          false,
      timeout:        TEST_TIMEOUT_MS,
      validateStatus: s => s === 200,
    });
    return !!(res.data?.ip);
  } catch {
    return false;
  }
}

// ── Refresh pool ──────────────────────────────────────────────────────────────

async function _refresh() {
  if (_refreshing) return;
  _refreshing = true;
  logger.info('[ProxyPool] Refreshing proxy pool…');

  try {
    // Fetch all sources in parallel
    const [ps, gn, pld, ops] = await Promise.all([
      _fetchProxyScrape(),
      _fetchGeoNode(),
      _fetchProxyListDownload(),
      _fetchOpenProxySpace(),
    ]);

    // Deduplicate
    const candidates = [...new Set([...ps, ...gn, ...pld, ...ops])];
    logger.info(`[ProxyPool] ${candidates.length} unique candidates — testing ${MAX_CONCURRENT_TESTS} at a time…`);

    // Test in batches until we have TARGET_POOL_SIZE working proxies
    const working = [];
    for (let i = 0; i < candidates.length; i += MAX_CONCURRENT_TESTS) {
      const batch   = candidates.slice(i, i + MAX_CONCURRENT_TESTS);
      const results = await Promise.allSettled(batch.map(p => _testProxy(p)));
      results.forEach((r, idx) => {
        if (r.status === 'fulfilled' && r.value) working.push(batch[idx]);
      });
      logger.debug(`[ProxyPool] Tested ${Math.min(i + MAX_CONCURRENT_TESTS, candidates.length)}/${candidates.length} — ${working.length} working so far`);
      if (working.length >= TARGET_POOL_SIZE) break;
    }

    if (working.length > 0) {
      _pool    = working;
      _cursor  = 0;
      logger.info(`[ProxyPool] ✅ Pool ready — ${_pool.length} working proxies`);
    } else {
      logger.warn('[ProxyPool] ⚠️  No working proxies found — direct requests will be used');
    }
  } catch (err) {
    logger.error(`[ProxyPool] Refresh error: ${err.message}`);
  } finally {
    _refreshing  = false;
    _lastRefresh = Date.now();
  }
}

// ── Public API ────────────────────────────────────────────────────────────────

function init() {
  _refresh().catch(() => {});
  setInterval(() => _refresh().catch(() => {}), REFRESH_INTERVAL_MS);
}

/**
 * Get next proxy (round-robin). Returns null if pool empty.
 */
function next() {
  if (_pool.length === 0) return null;
  const proxy = _pool[_cursor % _pool.length];
  _cursor++;
  return proxy;
}

/**
 * Get N unique proxies at once for a parallel batch.
 * Returns array of length n (some may be null if pool is small).
 */
function nextBatch(n) {
  const result = [];
  const used   = new Set();
  for (let i = 0; i < n; i++) {
    if (_pool.length === 0) { result.push(null); continue; }
    // Try to find a proxy not already in this batch
    let proxy = null;
    for (let attempt = 0; attempt < _pool.length; attempt++) {
      const candidate = _pool[_cursor % _pool.length];
      _cursor++;
      if (!used.has(candidate)) {
        proxy = candidate;
        used.add(candidate);
        break;
      }
    }
    result.push(proxy);
  }
  return result;
}

function markBad(proxyUrl) {
  if (!proxyUrl) return;
  const before = _pool.length;
  _pool = _pool.filter(p => p !== proxyUrl);
  if (_pool.length < before) {
    logger.debug(`[ProxyPool] Removed bad proxy — ${_pool.length} remaining`);
  }
  if (_pool.length < MIN_POOL_SIZE && !_refreshing) {
    logger.warn(`[ProxyPool] Pool low (${_pool.length}/${MIN_POOL_SIZE}) — triggering refresh`);
    _refresh().catch(() => {});
  }
}

function size()   { return _pool.length; }
function status() { return { size: _pool.length, refreshing: _refreshing, lastRefresh: _lastRefresh }; }

module.exports = { init, next, nextBatch, markBad, size, status };
