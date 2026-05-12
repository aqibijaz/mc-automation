'use strict';

/**
 * /api/scraper routes
 *
 * POST /api/scraper/html        — return full HTML of a page
 * POST /api/scraper/text        — return visible text of a page
 * POST /api/scraper/screenshot  — return a base64 full-page screenshot
 * POST /api/scraper/evaluate    — evaluate JS on a page and return result
 * GET  /api/scraper/ip          — detect public IP / region (proxy check)
 */

const { Router } = require('express');
const { requireUrl } = require('../middleware/validate');
const scraperService = require('../services/scraperService');
const logger = require('../utils/logger');

const router = Router();

// ── HTML ──────────────────────────────────────────────────────────────────────
router.post('/html', requireUrl, async (req, res, next) => {
  try {
    const { url, waitUntil } = req.body;
    const result = await scraperService.scrapeHtml(url, { waitUntil });
    res.json({ success: true, data: result });
  } catch (err) {
    next(err);
  }
});

// ── TEXT ──────────────────────────────────────────────────────────────────────
router.post('/text', requireUrl, async (req, res, next) => {
  try {
    const { url, selector } = req.body;
    const result = await scraperService.scrapeText(url, { selector });
    res.json({ success: true, data: result });
  } catch (err) {
    next(err);
  }
});

// ── SCREENSHOT ────────────────────────────────────────────────────────────────
router.post('/screenshot', requireUrl, async (req, res, next) => {
  try {
    const { url } = req.body;
    const { title, screenshot } = await scraperService.screenshot(url);

    // Return as base64 so it's JSON-friendly
    res.json({
      success: true,
      data: {
        url,
        title,
        screenshot: screenshot.toString('base64'),
        mimeType: 'image/png',
      },
    });
  } catch (err) {
    next(err);
  }
});

// ── EVALUATE ──────────────────────────────────────────────────────────────────
router.post('/evaluate', requireUrl, async (req, res, next) => {
  try {
    const { url, script } = req.body;

    if (!script || typeof script !== 'string') {
      return res.status(400).json({ success: false, error: '`script` is required.' });
    }

    const result = await scraperService.evaluatePage(url, script);
    res.json({ success: true, data: result });
  } catch (err) {
    next(err);
  }
});

// ── IP / REGION CHECK ─────────────────────────────────────────────────────────
router.get('/ip', async (req, res, next) => {
  try {
    logger.info('[Route] GET /api/scraper/ip — checking public IP via browser');
    const result = await scraperService.detectPublicIp();
    res.json({ success: true, data: result });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
