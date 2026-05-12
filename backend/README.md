# Scraper Backend

Professional Express + Puppeteer scraping backend with:

- **Chromium** via `puppeteer-extra`
- **Stealth plugin** — 17 bot-detection evasion techniques
- **Adblocker plugin** — blocks ads & trackers to reduce bandwidth
- **US-region proxy/VPN** support via `PROXY_URL` env variable
- **Rate limiting**, **Helmet** security headers, **CORS**, **Winston** logging
- Graceful shutdown & browser pool reuse

---

## Quick Start

```bash
# 1. Copy env file and fill in your US proxy credentials
cp .env.example .env

# 2. Start dev server (hot-reload)
npm run dev

# 3. Or start production server
npm start
```

---

## Environment Variables

| Variable | Default | Description |
|---|---|---|
| `PORT` | `3001` | HTTP port |
| `NODE_ENV` | `development` | `development` or `production` |
| `PROXY_URL` | _(empty)_ | US proxy URL — `http://user:pass@host:port` or `socks5://...` |
| `SCRAPER_HEADLESS` | `true` | Run Chromium headless |
| `SCRAPER_TIMEOUT` | `30000` | Navigation timeout (ms) |
| `SCRAPER_CONCURRENCY` | `3` | Max concurrent pages |
| `RATE_LIMIT_WINDOW_MS` | `60000` | Rate limit window (ms) |
| `RATE_LIMIT_MAX` | `30` | Max requests per window |

---

## US Proxy / VPN Setup

Set `PROXY_URL` in `.env` to route all browser traffic through a US endpoint:

```env
# HTTP proxy
PROXY_URL=http://username:password@us.proxy-provider.com:8080

# SOCKS5 proxy
PROXY_URL=socks5://username:password@us.proxy-provider.com:1080
```

Recommended US proxy providers: **Bright Data**, **Oxylabs**, **Smartproxy**, **IPRoyal**.

Verify your region after starting:

```bash
curl http://localhost:3001/api/scraper/ip
```

---

## API Reference

### `GET /health`
Returns server status and config summary.

---

### `POST /api/scraper/html`
Returns the full HTML of a page.

```json
{ "url": "https://example.com", "waitUntil": "networkidle2" }
```

---

### `POST /api/scraper/text`
Returns visible text content.

```json
{ "url": "https://example.com", "selector": "article" }
```

---

### `POST /api/scraper/screenshot`
Returns a base64-encoded full-page PNG screenshot.

```json
{ "url": "https://example.com" }
```

---

### `POST /api/scraper/evaluate`
Evaluates a JS expression in the page context.

```json
{ "url": "https://example.com", "script": "document.title" }
```

---

### `GET /api/scraper/ip`
Detects the public IP and geo-region as seen by the browser.
Use this to verify your proxy is routing through the US.

---

## Project Structure

```
backend/
├── src/
│   ├── config/
│   │   └── env.js            # Centralised env config
│   ├── middleware/
│   │   ├── errorHandler.js   # Global error handler
│   │   └── validate.js       # Request validation helpers
│   ├── routes/
│   │   ├── health.js         # GET /health
│   │   └── scraper.js        # POST /api/scraper/*
│   ├── services/
│   │   ├── browserPool.js    # Puppeteer browser lifecycle
│   │   └── scraperService.js # High-level scraping methods
│   ├── utils/
│   │   └── logger.js         # Winston logger
│   ├── app.js                # Express app factory
│   └── server.js             # Entry point + graceful shutdown
├── logs/                     # Winston log files (gitignored)
├── .env                      # Local env (gitignored)
├── .env.example              # Template
└── package.json
```
