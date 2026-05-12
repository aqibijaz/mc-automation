'use strict';

/**
 * freeProxy.js
 *
 * Fetches a working US proxy from free public sources.
 * These are best-effort — free proxies are unreliable by nature.
 *
 * Usage:
 *   const { getUsProxy } = require('./freeProxy');
 *   const proxy = await getUsProxy();  // e.g. "http://1.2.3.4:8080"
 *
 * Better alternative (truly free, reliable):
 *   Install Proton VPN on your Mac → connect to US server → no proxy needed at all.
 *   https://protonvpn.com/download
 */

const axios = require('axios');
const logger = require('./logger');

/**
 * Fetch US proxies from the free ProxyScrape API.
 * Returns an array of "ip:port" strings.
 */
async function fetchProxyScrapeList() {
  try {
    const { data } = await axios.get(
      'https://api.proxyscrape.com/v3/free-proxy-list/get',
      {
        params: {
          request: 'displayproxies',
          protocol: 'http',
          timeout: 5000,
          country: 'US',
          ssl: 'all',
          anonymity: 'all',
        },
        timeout: 10_000,
        responseType: 'text',
      }
    );

    return data
      .split('\n')
      .map((line) => line.trim())
      .filter((line) => /^\d+\.\d+\.\d+\.\d+:\d+$/.test(line));
  } catch (err) {
    logger.warn(`[freeProxy] ProxyScrape fetch failed: ${err.message}`);
    return [];
  }
}

/**
 * Test if a proxy is alive by making a quick request through it.
 * @param {string} proxyAddr  e.g. "1.2.3.4:8080"
 * @returns {Promise<boolean>}
 */
async function testProxy(proxyAddr) {
  const { HttpsProxyAgent } = require('https-proxy-agent');
  const agent = new HttpsProxyAgent(`http://${proxyAddr}`);

  try {
    const res = await axios.get('https://api.ipify.org?format=json', {
      httpsAgent: agent,
      timeout: 6_000,
    });
    const ip = res.data?.ip;
    logger.debug(`[freeProxy] Proxy ${proxyAddr} → IP: ${ip}`);
    return !!ip;
  } catch {
    return false;
  }
}

/**
 * Get the first working US proxy from free sources.
 * Returns a full proxy URL string like "http://1.2.3.4:8080",
 * or null if none are working right now.
 *
 * @returns {Promise<string|null>}
 */
async function getUsProxy() {
  logger.info('[freeProxy] Fetching free US proxy list...');
  const proxies = await fetchProxyScrapeList();

  if (proxies.length === 0) {
    logger.warn('[freeProxy] No proxies found in list');
    return null;
  }

  logger.info(`[freeProxy] Testing ${Math.min(proxies.length, 20)} proxies...`);

  // Test up to 20 proxies concurrently, return first working one
  const candidates = proxies.slice(0, 20);

  const results = await Promise.allSettled(
    candidates.map(async (addr) => {
      const ok = await testProxy(addr);
      if (!ok) throw new Error('dead');
      return `http://${addr}`;
    })
  );

  const working = results.find((r) => r.status === 'fulfilled');
  if (working) {
    logger.info(`[freeProxy] Found working proxy: ${working.value}`);
    return working.value;
  }

  logger.warn('[freeProxy] No working proxies found right now. Try again or use Proton VPN.');
  return null;
}

module.exports = { getUsProxy };
