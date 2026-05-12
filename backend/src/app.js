'use strict';

/**
 * Express application factory.
 * Separated from server.js so it can be imported in tests without binding a port.
 */

const express = require('express');
const helmet = require('helmet');
const cors = require('cors');
const morgan = require('morgan');
const rateLimit = require('express-rate-limit');

const config = require('./config/env');
const logger = require('./utils/logger');
const errorHandler = require('./middleware/errorHandler');
const healthRouter = require('./routes/health');
const scraperRouter = require('./routes/scraper');
const proxyRouter = require('./routes/proxy');
const fmcsaRouter = require('./routes/fmcsa');
const uploadRouter = require('./routes/upload');
const leadsRouter  = require('./routes/leads');
const salesRepsRouter = require('./routes/salesReps');
const carrierCallsRouter = require('./routes/carrierCalls');

function createApp() {
  const app = express();

  // ── Security headers ────────────────────────────────────────────────────────
  app.use(helmet());

  // ── CORS ────────────────────────────────────────────────────────────────────
  app.use(cors());

  // ── Body parsing ────────────────────────────────────────────────────────────
  app.use(express.json({ limit: '1mb' }));
  app.use(express.urlencoded({ extended: true }));

  // ── HTTP request logging ────────────────────────────────────────────────────
  app.use(
    morgan('combined', {
      stream: { write: (msg) => logger.http(msg.trim()) },
      skip: (req) => req.url === '/health',  // don't log health-check noise
    })
  );

  // ── Rate limiting ───────────────────────────────────────────────────────────
  const limiter = rateLimit({
    windowMs: config.rateLimit.windowMs,
    max: config.rateLimit.max,
    standardHeaders: true,
    legacyHeaders: false,
    message: { success: false, error: 'Too many requests — please slow down.' },
  });
  app.use('/api/', limiter);

  // ── Routes ──────────────────────────────────────────────────────────────────
  app.use('/health', healthRouter);
  app.use('/api/scraper', scraperRouter);
  app.use('/api/proxy', proxyRouter);
  app.use('/api/fmcsa', fmcsaRouter);
  app.use('/api/upload', uploadRouter);
  app.use('/api/leads',  leadsRouter);
  app.use('/api/sales-reps', salesRepsRouter);
  app.use('/api/carrier-calls', carrierCallsRouter);

  // ── 404 handler ─────────────────────────────────────────────────────────────
  app.use((req, res) => {
    res.status(404).json({ success: false, error: `Route not found: ${req.method} ${req.url}` });
  });

  // ── Global error handler ────────────────────────────────────────────────────
  app.use(errorHandler);

  return app;
}

module.exports = createApp;
