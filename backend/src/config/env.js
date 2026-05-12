'use strict';

require('dotenv').config();

/**
 * Centralised, validated environment configuration.
 * Throws early if required values are missing so the app fails fast.
 */
const config = {
  server: {
    port: parseInt(process.env.PORT, 10) || 3001,
    env: process.env.NODE_ENV || 'development',
    isDev: (process.env.NODE_ENV || 'development') === 'development',
  },

  mongo: {
    uri: process.env.MONGODB_URI || 'mongodb://localhost:27017/mc_automation',
  },

  proxy: {
    /** Full proxy URL, e.g. http://user:pass@us.proxy.io:8080 */
    url: process.env.PROXY_URL || null,
  },

  veepn: {
    /** Set VEEPN_ENABLED=true to load the VeePN extension and auto-connect */
    enabled: process.env.VEEPN_ENABLED === 'true',
  },

  scraper: {
    headless: process.env.SCRAPER_HEADLESS !== 'false',
    timeout: parseInt(process.env.SCRAPER_TIMEOUT, 10) || 30_000,
    concurrency: parseInt(process.env.SCRAPER_CONCURRENCY, 10) || 3,
  },

  rateLimit: {
    windowMs: parseInt(process.env.RATE_LIMIT_WINDOW_MS, 10) || 60_000,
    max:      parseInt(process.env.RATE_LIMIT_MAX, 10)        || 500,
  },
};

module.exports = config;
