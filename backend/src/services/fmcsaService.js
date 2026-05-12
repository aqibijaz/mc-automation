'use strict';

/**
 * fmcsaService.js
 *
 * Selectors confirmed from find.html and sample_1.html:
 *
 * PAGE URL  : https://safer.fmcsa.dot.gov/CompanySnapshot.aspx
 *
 * FORM (find.html):
 *   MC/MX radio : input[name="query_param"][value="MC_MX"]
 *   Text input  : input[name="query_string"]          (id="4")
 *   Submit btn  : input[type="SUBMIT"]
 *
 * RESULTS (sample_1.html):
 *   Wait for    : td.querylabelbkg  containing text "USDOT INFORMATION"
 *   Phone row   : a[href*="#Phone"] → closest th → next sibling td
 *   Address     : #physicaladdressvalue
 *   Legal name  : th.querylabelbkg whose text = "Legal Name:" → next td.queryfield
 */

const { newPage } = require('./browserPool');
const logger = require('../utils/logger');

const FMCSA_URL   = 'https://safer.fmcsa.dot.gov/CompanySnapshot.aspx';
const NAV_TIMEOUT = 60_000;

/**
 * Look up a carrier by MC/MX number on FMCSA SAFER.
 * Opens a new tab in the existing Chrome window, performs the search,
 * extracts the phone number + carrier data, closes the tab.
 *
 * @param {string|number} mcNumber  e.g. "1387374"
 * @returns {Promise<object>}
 */
async function lookupByMcNumber(mcNumber) {
  const mc = String(mcNumber).replace(/\D/g, '');
  if (!mc) {
    const e = new Error('MC number must contain digits');
    e.statusCode = 400;
    throw e;
  }

  logger.info(`[FMCSA] ── Starting lookup for MC: ${mc} ──`);
  const page = await newPage();

  try {

    // ── STEP 1: Open the FMCSA Company Snapshot page ─────────────────────────
    logger.info('[FMCSA] Step 1 — Opening https://safer.fmcsa.dot.gov/CompanySnapshot.aspx');
    await page.goto(FMCSA_URL, {
      waitUntil: 'domcontentloaded',
      timeout: NAV_TIMEOUT,
    });
    await sleep(800);

    // ── STEP 2: Click the MC/MX Number radio button ───────────────────────────
    // Confirmed from find.html: input[name="query_param"][value="MC_MX"]
    logger.info('[FMCSA] Step 2 — Clicking MC/MX Number radio');
    await page.waitForSelector('input[name="query_param"][value="MC_MX"]', { timeout: 15_000 });
    await page.click('input[name="query_param"][value="MC_MX"]');
    await sleep(400);

    // ── STEP 3: Type the MC number into the input field ───────────────────────
    // Confirmed from find.html: input[name="query_string"]  (id="4")
    logger.info(`[FMCSA] Step 3 — Entering MC number: ${mc}`);
    await page.waitForSelector('input[name="query_string"]', { timeout: 10_000 });
    await page.click('input[name="query_string"]', { clickCount: 3 });
    await page.keyboard.press('Backspace');
    await page.type('input[name="query_string"]', mc, { delay: 80 });
    await sleep(400);

    // ── STEP 4: Click Search ──────────────────────────────────────────────────
    // Confirmed from find.html: input[type="SUBMIT"]
    logger.info('[FMCSA] Step 4 — Clicking Search');
    await Promise.all([
      page.waitForNavigation({ waitUntil: 'domcontentloaded', timeout: NAV_TIMEOUT }),
      page.click('input[type="SUBMIT"]'),
    ]);

    // ── STEP 5: Wait for "USDOT INFORMATION" section ─────────────────────────
    // Confirmed from sample_1.html:
    //   <td colspan="4" class="querylabelbkg" style="text-align:center">USDOT INFORMATION</td>
    logger.info('[FMCSA] Step 5 — Waiting for USDOT INFORMATION section...');
    try {
      await page.waitForFunction(
        () => {
          const cells = document.querySelectorAll('td.querylabelbkg');
          for (const c of cells) {
            if (c.textContent.trim().includes('USDOT INFORMATION')) return true;
          }
          return false;
        },
        { timeout: NAV_TIMEOUT }
      );
      logger.info('[FMCSA] Step 5 — USDOT INFORMATION found ✓');
    } catch {
      // Check if it's a no-results page
      const body = await page.$eval('body', (el) => el.innerText.toLowerCase());
      if (body.includes('no records') || body.includes('0 records') || body.includes('not found')) {
        const e = new Error(`No carrier found for MC number: ${mc}`);
        e.statusCode = 404;
        throw e;
      }
      const e = new Error('Timed out waiting for USDOT INFORMATION — site may be slow');
      e.statusCode = 504;
      throw e;
    }

    // ── STEP 6: Extract phone + carrier data ──────────────────────────────────
    // All selectors confirmed from sample_1.html
    logger.info('[FMCSA] Step 6 — Extracting carrier data');

    const data = await page.evaluate(() => {

      // ── Phone ──────────────────────────────────────────────────────────────
      // <a class="querylabel" href="saferhelp.aspx#Phone">Phone:</a>
      // → closest th → next sibling td
      function getPhone() {
        const a = document.querySelector('a[href*="#Phone"]');
        if (!a) return null;
        const th = a.closest('th');
        if (!th) return null;
        let sib = th.nextElementSibling;
        while (sib) {
          if (sib.tagName === 'TD') return sib.innerText.trim().replace(/\s+/g, ' ') || null;
          sib = sib.nextElementSibling;
        }
        return null;
      }

      // ── Generic field by label text ────────────────────────────────────────
      // <th class="querylabelbkg"><a ...>Label:</a></th>
      // → next sibling td.queryfield
      function getField(labelText) {
        const headers = document.querySelectorAll('th.querylabelbkg');
        for (const th of headers) {
          if (th.innerText.trim().replace(/:$/, '').toLowerCase() === labelText.toLowerCase()) {
            let sib = th.nextElementSibling;
            while (sib) {
              if (sib.tagName === 'TD') return sib.innerText.trim().replace(/\s+/g, ' ') || null;
              sib = sib.nextElementSibling;
            }
          }
        }
        return null;
      }

      // ── Physical address has a dedicated id ───────────────────────────────
      // <td ... id="physicaladdressvalue">
      function getAddress(id) {
        const el = document.getElementById(id);
        return el ? el.innerText.trim().replace(/\s+/g, ' ') : getField(
          id === 'physicaladdressvalue' ? 'Physical Address' : 'Mailing Address'
        );
      }

      // ── MC/MX numbers (anchor links inside the td) ────────────────────────
      function getMcNumbers() {
        const a = document.querySelector('a[href*="#ICCNumbers"]');
        if (!a) return null;
        const th = a.closest('th');
        if (!th) return null;
        let sib = th.nextElementSibling;
        while (sib) {
          if (sib.tagName === 'TD') {
            const links = [...sib.querySelectorAll('a')].map((l) => l.innerText.trim()).filter(Boolean);
            return links.length ? links.join(', ') : sib.innerText.trim() || null;
          }
          sib = sib.nextElementSibling;
        }
        return null;
      }

      // ── Operating authority (two #OOS anchors — pick the right one) ───────
      function getOperatingAuthority() {
        const anchors = document.querySelectorAll('a[href*="#OOS"]');
        for (const a of anchors) {
          if (a.innerText.includes('Operating Authority')) {
            const th = a.closest('th');
            if (!th) continue;
            let sib = th.nextElementSibling;
            while (sib) {
              if (sib.tagName === 'TD') return sib.innerText.trim().split('\n')[0].trim() || null;
              sib = sib.nextElementSibling;
            }
          }
        }
        return null;
      }

      return {
        phone:                    getPhone(),
        legalName:                getField('Legal Name'),
        dbaName:                  getField('DBA Name'),
        entityType:               getField('Entity Type'),
        usdotStatus:              getField('USDOT Status'),
        usdotNumber:              getField('USDOT Number'),
        outOfServiceDate:         getField('Out of Service Date'),
        stateCarrierId:           getField('State Carrier ID Number'),
        mcs150FormDate:           getField('MCS-150 Form Date'),
        mcs150Mileage:            getField('MCS-150 Mileage (Year)'),
        operatingAuthorityStatus: getOperatingAuthority(),
        mcMxFfNumbers:            getMcNumbers(),
        physicalAddress:          getAddress('physicaladdressvalue'),
        mailingAddress:           getAddress('mailingaddressvalue'),
        dunsNumber:               getField('DUNS Number'),
        powerUnits:               getField('Power Units'),
        drivers:                  getField('Drivers'),
      };
    });

    // ── STEP 7: Build clean response ──────────────────────────────────────────
    const result = { mcNumber: mc };
    for (const [key, val] of Object.entries(data)) {
      if (val && val !== '--' && val.trim() !== '') {
        result[key] = val;
      }
    }

    logger.info(`[FMCSA] ✅ Done — phone: ${result.phone || 'not found'} | name: ${result.legalName || 'unknown'}`);
    return result;

  } finally {
    // Close only this tab — Chrome window stays open
    await page.close().catch(() => {});
    logger.info('[FMCSA] Tab closed — Chrome still running');
  }
}

function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

module.exports = { lookupByMcNumber };
