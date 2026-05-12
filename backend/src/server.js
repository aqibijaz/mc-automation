'use strict';

/**
 * Entry point
 *
 * Startup sequence:
 *  1. Start Express HTTP server
 *  2. Launch Chrome with persistent profile (VeePN already active inside)
 *  3. Chrome stays open for the entire lifetime of the server
 *  4. Each API request opens a new tab, does work, closes that tab
 *  5. On SIGINT/SIGTERM: close Chrome then exit
 */

const createApp = require('./app');
const config = require('./config/env');
const logger = require('./utils/logger');
// const { initBrowser, closeBrowser } = require('./services/browserPool'); // Chrome disabled
const mongoose   = require('mongoose');
const proxyPool  = require('./services/proxyPool');

const app = createApp();
const PORT = config.server.port;

async function start() {
  // ── 1. Connect MongoDB ──────────────────────────────────────────────────────
  try {
    await mongoose.connect(config.mongo.uri);
    logger.info(`✅ MongoDB connected: ${config.mongo.uri}`);
  } catch (err) {
    logger.error(`❌ MongoDB connection failed: ${err.message}`);
    logger.error('   Set MONGODB_URI in .env or start MongoDB locally');
    process.exit(1);
  }

  // ── 2. Start HTTP server ────────────────────────────────────────────────────
  const server = app.listen(PORT, () => {
    logger.info(`🚀 Server running on http://localhost:${PORT}`);
    logger.info(`   Environment : ${config.server.env}`);
  });

  // ── 3. Launch Chrome — DISABLED (using CarrierChk API instead) ──────────────
  // try {
  //   await initBrowser();
  //   logger.info('✅ Ready — Chrome is open with VeePN active');
  // } catch (err) {
  //   logger.error('❌ Failed to launch Chrome: ' + err.message);
  //   logger.error(err.stack || err);
  //   process.exit(1);
  // }

  // ── 3. Init proxy pool (non-blocking — fetches in background) ────────────────
  proxyPool.init();
  logger.info('🌐 Proxy pool initialising in background…');

  logger.info('✅ Ready — API server running (Chrome disabled, using CarrierChk API)');
  logger.info('   Send requests to http://localhost:' + PORT);

  // ── Graceful shutdown ───────────────────────────────────────────────────────
  async function shutdown(signal) {
    logger.info(`\n[Server] ${signal} — shutting down...`);
    server.close(async () => {
      // await closeBrowser(); // Chrome disabled
      logger.info('[Server] Done. Bye 👋');
      process.exit(0);
    });
    setTimeout(() => process.exit(1), 10_000);
  }

  process.on('SIGTERM', () => shutdown('SIGTERM'));
  process.on('SIGINT',  () => shutdown('SIGINT'));

  process.on('unhandledRejection', (reason) => {
    logger.error('[Server] Unhandled rejection:', reason);
  });

  process.on('uncaughtException', (err) => {
    logger.error('[Server] Uncaught exception:', err.message);
  });
}

start();
