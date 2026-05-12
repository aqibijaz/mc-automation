'use strict';

/**
 * /api/proxy routes
 *
 * GET  /api/proxy/find   — find a working free US proxy and return it
 * POST /api/proxy/test   — test if a given proxy URL is working
 */

const { Router } = require('express');
const { getUsProxy } = require('../utils/freeProxy');
const logger = require('../utils/logger');

const router = Router();

// ── FIND FREE US PROXY ────────────────────────────────────────────────────────
router.get('/find', async (req, res, next) => {
  try {
    logger.info('[Route] GET /api/proxy/find');
    const proxy = await getUsProxy();

    if (!proxy) {
      return res.status(503).json({
        success: false,
        error: 'No working free US proxies found right now.',
        tip: 'Install Proton VPN (free) on your Mac and connect to a US server — no proxy URL needed. https://protonvpn.com/download',
      });
    }

    res.json({
      success: true,
      data: {
        proxy,
        usage: `Set PROXY_URL=${proxy} in your .env file, then restart the server.`,
        tip: 'Free proxies are unstable. For reliable US routing, use Proton VPN (free): https://protonvpn.com/download',
      },
    });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
