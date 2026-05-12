'use strict';

/**
 * carrierChkService.js
 *
 * Fetches carrier details from carrierchk.com.
 *
 * Per-request isolation (critical for 30 parallel calls):
 *   ✅ Unique proxy IP      — from proxyPool.nextBatch()
 *   ✅ Unique device profile — 30 different browser/OS fingerprints
 *   ✅ Fresh token per call  — no shared token = no shared session
 *   ✅ Exponential backoff   — 429 → mark proxy bad → retry with new proxy
 *   ✅ Max 4 retries         — each retry uses a fresh proxy + device
 */

const axios               = require('axios');
const { HttpsProxyAgent } = require('https-proxy-agent');
const proxyPool           = require('./proxyPool');
const logger              = require('../utils/logger');

const BASE_URL    = 'https://carrierchk.com';
const MAX_RETRIES = 4;
const BACKOFF_BASE = 5_000;   // 5s base, doubles each retry

// ── 30 distinct device profiles ───────────────────────────────────────────────
const DEVICES = [
  { ua: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36',                                          platform: '"Windows"', mobile: '?0', chUA: '"Google Chrome";v="124", "Not-A.Brand";v="99"' },
  { ua: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0.0.0 Safari/537.36',                                    platform: '"macOS"',   mobile: '?0', chUA: '"Google Chrome";v="125", "Not-A.Brand";v="99"' },
  { ua: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36',                                          platform: '"Windows"', mobile: '?0', chUA: '"Google Chrome";v="126", "Not-A.Brand";v="99"' },
  { ua: 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36',                                                    platform: '"Linux"',   mobile: '?0', chUA: '"Google Chrome";v="124", "Not-A.Brand";v="99"' },
  { ua: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 14_4_1) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/123.0.0.0 Safari/537.36',                                     platform: '"macOS"',   mobile: '?0', chUA: '"Google Chrome";v="123", "Not-A.Brand";v="99"' },
  { ua: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:125.0) Gecko/20100101 Firefox/125.0',                                                                         platform: '"Windows"', mobile: '?0', chUA: '"Firefox";v="125", "Not-A.Brand";v="99"' },
  { ua: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10.15; rv:124.0) Gecko/20100101 Firefox/124.0',                                                                     platform: '"macOS"',   mobile: '?0', chUA: '"Firefox";v="124", "Not-A.Brand";v="99"' },
  { ua: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36 Edg/124.0.0.0',                           platform: '"Windows"', mobile: '?0', chUA: '"Microsoft Edge";v="124", "Not-A.Brand";v="99"' },
  { ua: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.4 Safari/605.1.15',                                    platform: '"macOS"',   mobile: '?0', chUA: '"Safari";v="17", "Not-A.Brand";v="99"' },
  { ua: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36',                                          platform: '"Windows"', mobile: '?0', chUA: '"Google Chrome";v="122", "Not-A.Brand";v="99"' },
  { ua: 'Mozilla/5.0 (X11; Ubuntu; Linux x86_64; rv:123.0) Gecko/20100101 Firefox/123.0',                                                                           platform: '"Linux"',   mobile: '?0', chUA: '"Firefox";v="123", "Not-A.Brand";v="99"' },
  { ua: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 13_6) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/121.0.0.0 Safari/537.36',                                       platform: '"macOS"',   mobile: '?0', chUA: '"Google Chrome";v="121", "Not-A.Brand";v="99"' },
  { ua: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',                                          platform: '"Windows"', mobile: '?0', chUA: '"Google Chrome";v="120", "Not-A.Brand";v="99"' },
  { ua: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:122.0) Gecko/20100101 Firefox/122.0',                                                                         platform: '"Windows"', mobile: '?0', chUA: '"Firefox";v="122", "Not-A.Brand";v="99"' },
  { ua: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/119.0.0.0 Safari/537.36',                                    platform: '"macOS"',   mobile: '?0', chUA: '"Google Chrome";v="119", "Not-A.Brand";v="99"' },
  { ua: 'Mozilla/5.0 (X11; Linux x86_64; rv:121.0) Gecko/20100101 Firefox/121.0',                                                                                   platform: '"Linux"',   mobile: '?0', chUA: '"Firefox";v="121", "Not-A.Brand";v="99"' },
  { ua: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/118.0.0.0 Safari/537.36 Edg/118.0.0.0',                           platform: '"Windows"', mobile: '?0', chUA: '"Microsoft Edge";v="118", "Not-A.Brand";v="99"' },
  { ua: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 12_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/16.6 Safari/605.1.15',                                       platform: '"macOS"',   mobile: '?0', chUA: '"Safari";v="16", "Not-A.Brand";v="99"' },
  { ua: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/117.0.0.0 Safari/537.36',                                          platform: '"Windows"', mobile: '?0', chUA: '"Google Chrome";v="117", "Not-A.Brand";v="99"' },
  { ua: 'Mozilla/5.0 (Windows NT 11.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/127.0.0.0 Safari/537.36',                                          platform: '"Windows"', mobile: '?0', chUA: '"Google Chrome";v="127", "Not-A.Brand";v="99"' },
  { ua: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_14_6) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/116.0.0.0 Safari/537.36',                                    platform: '"macOS"',   mobile: '?0', chUA: '"Google Chrome";v="116", "Not-A.Brand";v="99"' },
  { ua: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:120.0) Gecko/20100101 Firefox/120.0',                                                                         platform: '"Windows"', mobile: '?0', chUA: '"Firefox";v="120", "Not-A.Brand";v="99"' },
  { ua: 'Mozilla/5.0 (X11; Fedora; Linux x86_64; rv:119.0) Gecko/20100101 Firefox/119.0',                                                                           platform: '"Linux"',   mobile: '?0', chUA: '"Firefox";v="119", "Not-A.Brand";v="99"' },
  { ua: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/115.0.0.0 Safari/537.36 Edg/115.0.0.0',                           platform: '"Windows"', mobile: '?0', chUA: '"Microsoft Edge";v="115", "Not-A.Brand";v="99"' },
  { ua: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 11_7_10) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/15.6 Safari/605.1.15',                                    platform: '"macOS"',   mobile: '?0', chUA: '"Safari";v="15", "Not-A.Brand";v="99"' },
  { ua: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/114.0.0.0 Safari/537.36',                                          platform: '"Windows"', mobile: '?0', chUA: '"Google Chrome";v="114", "Not-A.Brand";v="99"' },
  { ua: 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/113.0.0.0 Safari/537.36',                                                    platform: '"Linux"',   mobile: '?0', chUA: '"Google Chrome";v="113", "Not-A.Brand";v="99"' },
  { ua: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/112.0.0.0 Safari/537.36',                                    platform: '"macOS"',   mobile: '?0', chUA: '"Google Chrome";v="112", "Not-A.Brand";v="99"' },
  { ua: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:118.0) Gecko/20100101 Firefox/118.0',                                                                         platform: '"Windows"', mobile: '?0', chUA: '"Firefox";v="118", "Not-A.Brand";v="99"' },
  { ua: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/147.0.0.0 Safari/537.36',                                          platform: '"Windows"', mobile: '?0', chUA: '"Google Chrome";v="147", "Not.A/Brand";v="8", "Chromium";v="147"' },
];

let _devCursor = 0;

function _nextDevice() {
  const d = DEVICES[_devCursor % DEVICES.length];
  _devCursor++;
  return d;
}

function _buildHeaders(device) {
  return {
    'accept':             '*/*',
    'accept-language':    'en-US,en;q=0.9',
    'priority':           'u=1, i',
    'referer':            `${BASE_URL}/`,
    'sec-ch-ua':          device.chUA,
    'sec-ch-ua-mobile':   device.mobile,
    'sec-ch-ua-platform': device.platform,
    'sec-fetch-dest':     'empty',
    'sec-fetch-mode':     'cors',
    'sec-fetch-site':     'same-origin',
    'user-agent':         device.ua,
  };
}

function _makeConfig(device, proxyUrl) {
  const cfg = { headers: _buildHeaders(device), timeout: 15_000 };
  if (proxyUrl) {
    const agent  = new HttpsProxyAgent(proxyUrl);
    cfg.httpsAgent = agent;
    cfg.httpAgent  = agent;
    cfg.proxy      = false;
  }
  return cfg;
}

/**
 * Fetch a fresh token — always uses the same proxy+device as the carrier call
 * so the token is tied to that specific IP session.
 */
async function _fetchFreshToken(device, proxyUrl) {
  const res = await axios.get(`${BASE_URL}/api/token`, _makeConfig(device, proxyUrl));
  const token = res.data?.token;
  if (!token) throw new Error('No token in response');
  return token;
}

// ── Jitter ────────────────────────────────────────────────────────────────────
function jitter(minMs = 200, maxMs = 600) {
  return new Promise(r => setTimeout(r, minMs + Math.random() * (maxMs - minMs)));
}

// ── Main lookup ───────────────────────────────────────────────────────────────
/**
 * Look up a single MC number.
 *
 * Each attempt uses:
 *   - A fresh proxy from the pool (different IP)
 *   - A fresh device fingerprint (different browser/OS)
 *   - A fresh token fetched through that same proxy (tied to that IP)
 *
 * @param {string|number} mcNumber
 * @param {string|null}   assignedProxy  — pre-assigned proxy (from batch allocation)
 * @returns {Promise<object>}
 */
async function lookupMc(mcNumber, assignedProxy = undefined) {
  const mc = String(mcNumber).replace(/\D/g, '');
  if (!mc) throw new Error('Invalid MC number');

  let lastError;

  for (let attempt = 0; attempt <= MAX_RETRIES; attempt++) {
    // On first attempt use the pre-assigned proxy; on retries get a fresh one
    const proxyUrl = attempt === 0 && assignedProxy !== undefined
      ? assignedProxy
      : proxyPool.next();

    const device = _nextDevice();

    logger.debug(`[CarrierChk] MC ${mc} attempt ${attempt + 1}/${MAX_RETRIES + 1} | proxy: ${proxyUrl ? proxyUrl.split('@').pop() : 'direct'} | ${device.ua.slice(0, 35)}…`);

    try {
      // Fresh token through this proxy — no shared session
      const token = await _fetchFreshToken(device, proxyUrl);

      const cfg  = _makeConfig(device, proxyUrl);
      cfg.params = { type: 'mc', value: mc, token };

      const res     = await axios.get(`${BASE_URL}/api/carrier`, cfg);
      const carrier = res.data?.carrier;

      if (!carrier) {
        throw new Error(`No carrier data returned for MC ${mc}`);
      }

      // ── Normalise ─────────────────────────────────────────────────────────
      return {
        legalName:      carrier.legal_name        || null,
        dbaName:        carrier.dba_name          || null,
        phone:          carrier.phone             || carrier.telephone || null,
        cellPhone:      carrier.cell_phone        || null,
        email:          carrier.email_address     || null,
        dotNumber:      carrier.dot_number        || null,
        status:         carrier.status_code       || carrier.status   || null,
        physicalStreet: carrier.phy_street        || null,
        physicalCity:   carrier.phy_city          || null,
        physicalState:  carrier.phy_state         || null,
        physicalZip:    carrier.phy_zip           || null,
        officer1:       carrier.company_officer_1 || null,
        officer2:       carrier.company_officer_2 || null,
        carrierData:    res.data,
      };

    } catch (err) {
      lastError = err;
      const status = err.response?.status;

      if (status === 429) {
        proxyPool.markBad(proxyUrl);
        const waitMs = BACKOFF_BASE * Math.pow(2, attempt);
        logger.warn(`[CarrierChk] 429 MC ${mc} attempt ${attempt + 1} — proxy banned, waiting ${waitMs / 1000}s`);
        if (attempt < MAX_RETRIES) {
          await new Promise(r => setTimeout(r, waitMs));
          continue;
        }
      } else if (status === 401 || status === 403) {
        proxyPool.markBad(proxyUrl);
        if (attempt < MAX_RETRIES) continue;
      } else if (err.code === 'ECONNREFUSED' || err.code === 'ETIMEDOUT' || err.code === 'ECONNRESET') {
        // Proxy connection error — mark bad and retry immediately
        proxyPool.markBad(proxyUrl);
        if (attempt < MAX_RETRIES) continue;
      } else {
        throw err;
      }
    }
  }

  throw lastError || new Error(`Failed after ${MAX_RETRIES + 1} attempts for MC ${mc}`);
}

module.exports = { lookupMc, jitter };
