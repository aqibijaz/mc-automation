'use strict';

/**
 * ScraperService — high-level scraping helpers built on top of BrowserPool.
 *
 * Each method opens a fresh page, performs its task, then closes the page.
 * The shared browser instance is reused across calls.
 */

const { newPage } = require('./browserPool');
const logger = require('../utils/logger');

/**
 * Scrape the full HTML content of a URL.
 * @param {string} url
 * @param {{ waitUntil?: string }} [options]
 * @returns {Promise<{ url: string; title: string; html: string; status: number }>}
 */
async function scrapeHtml(url, options = {}) {
  const page = await newPage();
  try {
    logger.debug(`[ScraperService] scrapeHtml → ${url}`);

    const response = await page.goto(url, {
      waitUntil: options.waitUntil || 'networkidle2',
    });

    const status = response ? response.status() : 0;
    const title = await page.title();
    const html = await page.content();

    return { url, title, html, status };
  } finally {
    await page.close();
  }
}

/**
 * Scrape visible text content from a URL.
 * @param {string} url
 * @param {{ selector?: string }} [options]
 * @returns {Promise<{ url: string; title: string; text: string }>}
 */
async function scrapeText(url, options = {}) {
  const page = await newPage();
  try {
    logger.debug(`[ScraperService] scrapeText → ${url}`);

    await page.goto(url, { waitUntil: 'networkidle2' });

    const title = await page.title();

    const selector = options.selector || 'body';
    const text = await page.$eval(selector, (el) => el.innerText.trim());

    return { url, title, text };
  } finally {
    await page.close();
  }
}

/**
 * Take a full-page screenshot of a URL.
 * @param {string} url
 * @returns {Promise<{ url: string; title: string; screenshot: Buffer }>}
 */
async function screenshot(url) {
  const page = await newPage();
  try {
    logger.debug(`[ScraperService] screenshot → ${url}`);

    await page.goto(url, { waitUntil: 'networkidle2' });
    const title = await page.title();
    const screenshotBuffer = await page.screenshot({ fullPage: true });

    return { url, title, screenshot: screenshotBuffer };
  } finally {
    await page.close();
  }
}

/**
 * Evaluate arbitrary JS in the context of a page and return the result.
 * @param {string} url
 * @param {string} evalScript  — stringified JS expression, e.g. "document.title"
 * @returns {Promise<{ url: string; result: unknown }>}
 */
async function evaluatePage(url, evalScript) {
  const page = await newPage();
  try {
    logger.debug(`[ScraperService] evaluatePage → ${url}`);

    await page.goto(url, { waitUntil: 'networkidle2' });
    // eslint-disable-next-line no-new-func
    const fn = new Function(`return (${evalScript})`);
    const result = await page.evaluate(fn);

    return { url, result };
  } finally {
    await page.close();
  }
}

/**
 * Detect the public IP as seen by the browser (useful to verify proxy/VPN region).
 * @returns {Promise<{ ip: string; region: string | null }>}
 */
async function detectPublicIp() {
  const page = await newPage();
  try {
    logger.debug('[ScraperService] detectPublicIp');

    await page.goto('https://api.ipify.org?format=json', { waitUntil: 'networkidle2' });
    const raw = await page.$eval('body', (el) => el.innerText);
    const { ip } = JSON.parse(raw);

    // Quick geo lookup (no API key required)
    await page.goto(`https://ipapi.co/${ip}/json/`, { waitUntil: 'networkidle2' });
    const geoRaw = await page.$eval('body', (el) => el.innerText);
    const geo = JSON.parse(geoRaw);

    return {
      ip,
      country: geo.country_name || null,
      region: geo.region || null,
      city: geo.city || null,
      org: geo.org || null,
    };
  } finally {
    await page.close();
  }
}

module.exports = { scrapeHtml, scrapeText, screenshot, evaluatePage, detectPublicIp };
