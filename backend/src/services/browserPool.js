'use strict';

/**
 * BrowserPool
 *
 * Flow on server start:
 *  1. Clear any stale Chrome lock files
 *  2. Launch Chrome with VeePN extension loaded (from extensions/veepn/)
 *  3. Open VeePN popup tab → wait for it to render
 *  4. Click Connect button → wait until status shows "Connected"
 *  5. Close the popup tab — Chrome stays open in background
 *  6. Every API request opens a NEW TAB in this same Chrome, does work, closes tab
 *  7. Chrome is NEVER closed during normal operation
 */

const puppeteer = require('puppeteer-extra');
const StealthPlugin = require('puppeteer-extra-plugin-stealth');
const path = require('path');
const fs   = require('fs');
const config = require('../config/env');
const logger = require('../utils/logger');

puppeteer.use(StealthPlugin());

// ── Paths ─────────────────────────────────────────────────────────────────────
const USER_DATA_DIR  = path.resolve(__dirname, '../../chrome-profile');
const VEEPN_EXT_PATH = path.resolve(__dirname, '../../extensions/veepn');
// Popup URL — known from manifest: "default_popup": "src/popup/popup.html"
// We use a placeholder; real URL is built after we know the extension ID
const VEEPN_POPUP_RELATIVE = 'src/popup/popup.html';

/** @type {import('puppeteer').Browser | null} */
let _browser = null;

// ── Lock file cleanup ─────────────────────────────────────────────────────────
function clearLockFiles() {
  const locks = [
    path.join(USER_DATA_DIR, 'SingletonLock'),
    path.join(USER_DATA_DIR, 'SingletonCookie'),
    path.join(USER_DATA_DIR, 'SingletonSocket'),
    path.join(USER_DATA_DIR, 'Default', 'LOCK'),
    path.join(USER_DATA_DIR, 'Default', 'lockfile'),
  ];
  for (const f of locks) {
    try { fs.unlinkSync(f); } catch { /* fine — file didn't exist */ }
  }
}

// ── VeePN auto-connect ────────────────────────────────────────────────────────

/**
 * Find the runtime extension ID that Chrome assigned to VeePN.
 * We identify VeePN specifically by checking if the extension has
 * the popup file we know exists: src/popup/popup.html
 */
async function findVeePN(browser) {
  // Give the service worker a moment to register
  await new Promise((r) => setTimeout(r, 3000));

  // Get all targets and find extension ones
  const targets = await browser.targets();
  const extIds = new Set();

  for (const t of targets) {
    const url = t.url();
    if (url.startsWith('chrome-extension://')) {
      const match = url.match(/chrome-extension:\/\/([a-z]+)/);
      if (match) extIds.add(match[1]);
    }
  }

  logger.info(`[VeePN] Found ${extIds.size} extension(s): ${[...extIds].join(', ')}`);

  // For each extension ID, check if it has the VeePN popup file
  for (const id of extIds) {
    const testUrl = `chrome-extension://${id}/src/popup/popup.html`;
    const testPage = await browser.newPage();
    try {
      const response = await testPage.goto(testUrl, { waitUntil: 'domcontentloaded', timeout: 5000 });
      if (response && response.status() !== 404) {
        // Verify it's VeePN by checking page content
        const hasRoot = await testPage.$('#root').catch(() => null);
        if (hasRoot) {
          logger.info(`[VeePN] ✅ Found VeePN extension: ${id}`);
          await testPage.close().catch(() => {});
          return id;
        }
      }
    } catch {
      // not this one
    } finally {
      await testPage.close().catch(() => {});
    }
  }

  // Fallback: wait for service worker target
  try {
    const swTarget = await browser.waitForTarget(
      (t) => t.type() === 'service_worker' && t.url().startsWith('chrome-extension://'),
      { timeout: 10_000 }
    );
    const match = swTarget.url().match(/chrome-extension:\/\/([a-z]+)/);
    if (match) {
      logger.info(`[VeePN] Extension ID (via SW fallback): ${match[1]}`);
      return match[1];
    }
  } catch {
    logger.warn('[VeePN] Could not find VeePN extension via service worker');
  }

  return null;
}

/**
 * Open the VeePN popup in a tab, click Connect, wait for Connected status.
 * Closes the popup tab when done — Chrome window stays open.
 */
async function connectVeePN(browser) {
  logger.info('[VeePN] Starting auto-connect...');

  const extId = await findVeePN(browser);
  if (!extId) {
    logger.warn('[VeePN] Extension ID not found — skipping auto-connect');
    return;
  }

  const popupUrl = `chrome-extension://${extId}/${VEEPN_POPUP_RELATIVE}`;
  logger.info(`[VeePN] Opening popup: ${popupUrl}`);

  const page = await browser.newPage();

  try {
    await page.goto(popupUrl, { waitUntil: 'networkidle0', timeout: 20_000 });

    // Wait for React to render the popup UI
    logger.info('[VeePN] Waiting for popup UI to render...');
    await page.waitForSelector('#root > *', { timeout: 15_000 });
    await new Promise((r) => setTimeout(r, 2000));

    // ── Check if already connected ────────────────────────────────────────────
    const alreadyConnected = await page.evaluate(() => {
      const text = document.body.innerText.toLowerCase();
      return text.includes('connected') || text.includes('protected');
    });

    if (alreadyConnected) {
      logger.info('[VeePN] ✅ Already connected!');
      return;
    }

    // ── Try to find and click the Connect / Power button ──────────────────────
    logger.info('[VeePN] Looking for Connect button...');

    // Take a screenshot so we can debug if needed
    await page.screenshot({
      path: path.resolve(__dirname, '../../logs/veepn-popup.png'),
      fullPage: true,
    }).catch(() => {});

    // Strategy 1: button with text "connect" / "turn on" / "enable"
    let clicked = await page.evaluate(() => {
      const buttons = Array.from(document.querySelectorAll('button, [role="button"]'));
      for (const btn of buttons) {
        const txt = btn.textContent.trim().toLowerCase();
        if (['connect', 'turn on', 'enable', 'start'].includes(txt)) {
          btn.click();
          return `clicked: "${btn.textContent.trim()}"`;
        }
      }
      return null;
    });

    // Strategy 2: any clickable element with connect-related class names
    if (!clicked) {
      clicked = await page.evaluate(() => {
        const el = document.querySelector(
          '[class*="connect"], [class*="power"], [class*="toggle"], [class*="btn-main"], [class*="switch"]'
        );
        if (el) { el.click(); return `clicked class: ${el.className}`; }
        return null;
      });
    }

    // Strategy 3: the first large button in the popup (usually the power button)
    if (!clicked) {
      clicked = await page.evaluate(() => {
        const btns = Array.from(document.querySelectorAll('button'));
        if (btns.length > 0) {
          btns[0].click();
          return `clicked first button: "${btns[0].textContent.trim()}"`;
        }
        return null;
      });
    }

    if (clicked) {
      logger.info(`[VeePN] ${clicked}`);
    } else {
      logger.warn('[VeePN] No connect button found — check logs/veepn-popup.png');
    }

    // ── Wait for Connected status ─────────────────────────────────────────────
    logger.info('[VeePN] Waiting for Connected status (up to 30s)...');
    try {
      await page.waitForFunction(
        () => {
          const text = document.body.innerText.toLowerCase();
          return text.includes('connected') || text.includes('protected');
        },
        { timeout: 30_000 }
      );
      logger.info('[VeePN] ✅ VeePN Connected to US server!');

      // Screenshot of connected state
      await page.screenshot({
        path: path.resolve(__dirname, '../../logs/veepn-connected.png'),
        fullPage: true,
      }).catch(() => {});

    } catch {
      logger.warn('[VeePN] Could not confirm Connected — check logs/veepn-popup.png');
      logger.warn('[VeePN] Proceeding anyway — VeePN may still be connecting');
    }

    await new Promise((r) => setTimeout(r, 1500));

  } finally {
    await page.close().catch(() => { /* popup may have closed itself — that's fine */ });
    logger.info('[VeePN] Popup tab closed — Chrome stays open');
  }
}

// ── Browser init ──────────────────────────────────────────────────────────────

/**
 * Called ONCE at server startup.
 * Launches Chrome with VeePN extension, connects VPN, keeps browser open.
 */
async function initBrowser() {
  if (_browser && _browser.connected) return _browser;

  logger.info('[BrowserPool] Clearing stale lock files...');
  clearLockFiles();

  logger.info('[BrowserPool] Launching Chrome...');
  logger.info(`[BrowserPool] Profile  : ${USER_DATA_DIR}`);
  logger.info(`[BrowserPool] Extension: ${VEEPN_EXT_PATH}`);

  _browser = await puppeteer.launch({
    headless: false,
    userDataDir: USER_DATA_DIR,
    defaultViewport: null,
    timeout: config.scraper.timeout,
    ignoreDefaultArgs: [
      '--disable-extensions',
      '--enable-automation',
    ],
    args: [
      '--no-sandbox',
      '--disable-setuid-sandbox',
      '--disable-dev-shm-usage',
      '--no-first-run',
      '--no-default-browser-check',
      `--disable-extensions-except=${VEEPN_EXT_PATH}`,
      `--load-extension=${VEEPN_EXT_PATH}`,
      '--lang=en-US,en',
      '--accept-lang=en-US',
      '--window-size=1280,900',
    ],
  });

  logger.info('[BrowserPool] ✅ Chrome launched');

  _browser.on('disconnected', () => {
    logger.warn('[BrowserPool] ⚠️  Chrome was closed unexpectedly');
    _browser = null;
  });

  // Auto-connect VeePN
  try {
    await connectVeePN(_browser);
  } catch (err) {
    logger.warn(`[BrowserPool] VeePN connect warning: ${err.message} — continuing anyway`);
  }

  logger.info('[BrowserPool] 🟢 Browser ready — waiting for API requests');
  return _browser;
}

// ── Public API ────────────────────────────────────────────────────────────────

/**
 * Returns the live browser. Throws if not yet initialised.
 */
function getBrowser() {
  if (!_browser || !_browser.connected) {
    throw new Error('Browser not ready yet — server is still starting up, try again in a moment');
  }
  return _browser;
}

/**
 * Opens a NEW TAB in the existing Chrome window.
 * Caller must call page.close() when done.
 */
async function newPage() {
  const browser = getBrowser();
  const page = await browser.newPage();

  await page.setExtraHTTPHeaders({ 'Accept-Language': 'en-US,en;q=0.9' });
  await page.setUserAgent(
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) ' +
    'AppleWebKit/537.36 (KHTML, like Gecko) ' +
    'Chrome/138.0.0.0 Safari/537.36'
  );
  page.setDefaultNavigationTimeout(config.scraper.timeout);
  page.setDefaultTimeout(config.scraper.timeout);

  return page;
}

/**
 * Close Chrome — only called on server SIGINT/SIGTERM.
 */
async function closeBrowser() {
  if (_browser) {
    await _browser.close().catch(() => {});
    _browser = null;
    logger.info('[BrowserPool] Chrome closed');
  }
}

module.exports = { initBrowser, getBrowser, newPage, closeBrowser };
