'use strict';

/**
 * Simple request validation helpers.
 * Returns a 400 with a descriptive message when validation fails.
 */

/**
 * Validate that `req.body.url` is a well-formed HTTP/HTTPS URL.
 */
function requireUrl(req, res, next) {
  const { url } = req.body;

  if (!url || typeof url !== 'string') {
    return res.status(400).json({ success: false, error: '`url` is required in the request body.' });
  }

  try {
    const parsed = new URL(url);
    if (!['http:', 'https:'].includes(parsed.protocol)) {
      throw new Error('Protocol must be http or https');
    }
  } catch {
    return res.status(400).json({ success: false, error: `Invalid URL: "${url}"` });
  }

  next();
}

module.exports = { requireUrl };
