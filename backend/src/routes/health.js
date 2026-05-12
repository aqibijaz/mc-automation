'use strict';

const { Router } = require('express');
const config = require('../config/env');

const router = Router();

/**
 * GET /health
 * Simple liveness probe — returns server status and config summary.
 */
router.get('/', (req, res) => {
  res.json({
    status: 'ok',
    timestamp: new Date().toISOString(),
    env: config.server.env,
    proxy: config.proxy.url
      ? config.proxy.url.replace(/:[^:@]+@/, ':***@')  // mask password
      : 'none (direct connection)',
    scraper: {
      headless: config.scraper.headless,
      timeout: config.scraper.timeout,
      concurrency: config.scraper.concurrency,
    },
  });
});

module.exports = router;
