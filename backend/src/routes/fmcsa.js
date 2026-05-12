'use strict';

/**
 * /api/fmcsa routes
 *
 * GET  /api/fmcsa/carrier/:mcNumber
 *   — Look up a carrier on FMCSA SAFER by MC/MX number
 *   — Returns phone number + full carrier details
 *
 * Example:
 *   GET /api/fmcsa/carrier/1387374
 */

const { Router } = require('express');
const { lookupByMcNumber } = require('../services/fmcsaService');
const logger = require('../utils/logger');

const router = Router();

router.get('/carrier/:mcNumber', async (req, res, next) => {
  try {
    const { mcNumber } = req.params;

    // Basic validation — must be digits only
    if (!/^\d+$/.test(mcNumber.trim())) {
      return res.status(400).json({
        success: false,
        error: 'MC number must contain digits only (e.g. 1387374)',
      });
    }

    logger.info(`[Route] GET /api/fmcsa/carrier/${mcNumber}`);

    const data = await lookupByMcNumber(mcNumber);

    return res.json({
      success: true,
      data,
    });

  } catch (err) {
    // Pass known HTTP errors (404, 400, 504) through with their status codes
    if (err.statusCode) {
      return res.status(err.statusCode).json({
        success: false,
        error: err.message,
      });
    }
    next(err);
  }
});

module.exports = router;
