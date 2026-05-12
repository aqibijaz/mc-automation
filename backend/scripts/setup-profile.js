'use strict';

/**
 * setup-profile.js  —  ONE-TIME SETUP
 *
 * Run:  npm run setup-profile
 *
 * What it does:
 *  1. Opens Chrome with the persistent profile (chrome-profile/)
 *  2. Opens the VeePN Chrome Web Store page
 *  3. YOU manually:
 *       a) Click "Add to Chrome" → install VeePN
 *       b) Click the VeePN icon in the toolbar
 *       c) Sign up / log in (free account)
 *       d) Select "United States" server
 *       e) Click Connect — wait until it shows CONNECTED
 *  4. Press ENTER in this terminal
 *  5. Chrome closes — profile saved with VeePN active
 *
 * After this, "npm run dev" will always open Chrome with VeePN already connected.
 */

require('dotenv').config();

const puppeteer = require('puppeteer-extra');
const StealthPlugin = require('puppeteer-extra-plugin-stealth');
const readline = require('readline');
const path = require('path');

puppeteer.use(StealthPlugin());

const USER_DATA_DIR = path.resolve(__dirname, '../chrome-profile');

async function main() {
  console.log('\n╔══════════════════════════════════════╗');
  console.log('║      VeePN Profile Setup             ║');
  console.log('╚══════════════════════════════════════╝\n');
  console.log('Profile will be saved to:');
  console.log(' ', USER_DATA_DIR, '\n');
  console.log('Opening Chrome...\n');

  const browser = await puppeteer.launch({
    headless: false,
    userDataDir: USER_DATA_DIR,
    defaultViewport: null,
    ignoreDefaultArgs: ['--disable-extensions', '--enable-automation'],
    args: [
      '--no-sandbox',
      '--disable-setuid-sandbox',
      '--no-first-run',
      '--no-default-browser-check',
      '--window-size=1280,900',
    ],
  });

  const page = await browser.newPage();
  await page.goto('about:blank').catch(() => {});

  console.log('✅ Chrome is open.\n');
  console.log('Do these steps IN THE CHROME WINDOW:');
  console.log('  1. Go to: https://chromewebstore.google.com');
  console.log('     Search "VeePN" → click "Add to Chrome" → "Add extension"');
  console.log('  2. Click the VeePN icon in the top-right toolbar');
  console.log('  3. Sign up or log in to VeePN (free)');
  console.log('  4. Select "United States" as the server');
  console.log('  5. Click Connect — wait for green CONNECTED status\n');
  console.log('─────────────────────────────────────────');

  const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
  await new Promise((resolve) =>
    rl.question('When VeePN shows CONNECTED → press ENTER here: ', () => {
      rl.close();
      resolve();
    })
  );

  await browser.close();

  console.log('\n✅ Profile saved successfully!');
  console.log('   Run "npm run dev" — Chrome will open with VeePN already connected.\n');
}

main().catch((err) => {
  console.error('\n❌ Setup failed:', err.message);
  process.exit(1);
});
