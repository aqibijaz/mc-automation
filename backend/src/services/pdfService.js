'use strict';

/**
 * pdfService.js
 *
 * Parses the FMCSA Register PDF and extracts records from the section:
 *   "CERTIFICATES, PERMITS & LICENSES FILED AFTER JANUARY 1, 1995"
 *   up to (not including):
 *   "CERTIFICATES OF REGISTRATION"
 *
 * PDF column layout (confirmed from mc-data.pdf):
 *   The PDF renders 3 separate column blocks per page chunk:
 *     Block 1: all NUMBER values  (e.g. MC-1011343-C, FF-69711-P)
 *     Block 2: all TITLE values   (e.g. "ELVELOG LLC - HAYWARD, CA")
 *     Block 3: all PUBLISHED dates (e.g. 03/31/2026)
 *
 *   Each block has the same count of rows — we zip them together.
 *   Page headers/footers are stripped before processing.
 */

const pdfParse = require('pdf-parse');
const fs       = require('fs');
const logger   = require('../utils/logger');

// ── Regex patterns ────────────────────────────────────────────────────────────
const RE_NUMBER    = /^(MC|FF|MX|MB|HHG|BI|BX|OS|OM)-[\w-]+$/i;
const RE_DATE      = /^\d{2}\/\d{2}\/\d{4}$/;
// Strip page headers, footers, run date lines
const RE_STRIP     = /^(DECISIONS AND NOTICES|Data Source:|li_register|Run Date:|Run Time:|Page \d|\d{2}\/\d{2}\/\d{4}Run Date)/i;
// Strip the boilerplate intro paragraph lines (long sentences)
const RE_LONG_NOISE = /^(A Daily Summary|Please note|insurance|enforcement|is adequately|of authority|the carrier|full compliance|insurance requirements|NOTICE|NAME CHANGES|Safety Administration|NUMBERTITLEPUBLISHED|NUMBERTITLE)/i;

/**
 * Parse the PDF buffer and return an array of certificate records.
 *
 * @param {Buffer} pdfBuffer
 * @param {string} sourceFile  original filename for reference
 * @returns {Promise<Array<{number, title, published, sourceFile}>>}
 */
async function parsePdf(pdfBuffer, sourceFile) {
  logger.info(`[PDF] Parsing: ${sourceFile}`);

  const data  = await pdfParse(pdfBuffer);
  const lines = data.text.split('\n').map((l) => l.trim()).filter(Boolean);

  // ── 1. Find section boundaries ────────────────────────────────────────────
  const START_MARKER = 'CERTIFICATES, PERMITS & LICENSES FILED';
  const END_MARKER   = 'CERTIFICATES OF REGISTRATION';

  let startIdx = -1;
  let endIdx   = -1;

  for (let i = 0; i < lines.length; i++) {
    if (startIdx === -1 && lines[i].includes(START_MARKER)) {
      startIdx = i + 1; // start after the header line
    }
    if (startIdx !== -1 && endIdx === -1 && lines[i].includes(END_MARKER)) {
      endIdx = i;
      break;
    }
  }

  if (startIdx === -1) {
    throw new Error(`Section "${START_MARKER}" not found in PDF`);
  }
  if (endIdx === -1) {
    throw new Error(`Section "${END_MARKER}" not found in PDF`);
  }

  // Skip past the intro paragraph — advance startIdx until we hit
  // the "NUMBERTITLEPUBLISHED" header line or the first MC/FF number
  for (let i = startIdx; i < endIdx; i++) {
    const l = lines[i];
    if (l === 'NUMBERTITLEPUBLISHED' || l === 'NUMBERTITLE' || RE_NUMBER.test(l)) {
      startIdx = l === 'NUMBERTITLEPUBLISHED' || l === 'NUMBERTITLE' ? i + 1 : i;
      break;
    }
  }

  logger.info(`[PDF] Section found: lines ${startIdx} → ${endIdx} (${endIdx - startIdx} lines)`);

  // ── 2. Extract only the section lines, strip noise ────────────────────────
  const sectionLines = lines
    .slice(startIdx, endIdx)
    .filter((l) => !RE_STRIP.test(l) && !RE_LONG_NOISE.test(l) && l.length > 2);

  // ── 3. Separate into numbers, titles, dates ───────────────────────────────
  const numbers = [];
  const titles  = [];
  const dates   = [];

  for (const line of sectionLines) {
    if (RE_NUMBER.test(line)) {
      numbers.push(line);
    } else if (RE_DATE.test(line)) {
      dates.push(line);
    } else if (line.length > 3) {
      // Everything else that isn't a number or date is a title
      titles.push(line);
    }
  }

  logger.info(`[PDF] Extracted — numbers: ${numbers.length}, titles: ${titles.length}, dates: ${dates.length}`);

  // ── 4. Zip into records — ONLY numbers ending with '-C' ─────────────────
  const count   = Math.min(numbers.length, titles.length);
  const records = [];

  for (let i = 0; i < count; i++) {
    // Only store records where number ends with '-C'
    if (!numbers[i].toUpperCase().endsWith('-C')) continue;
    records.push({
      number:     numbers[i],
      title:      titles[i]  || '',
      published:  dates[i]   || '',
      sourceFile,
    });
  }

  logger.info(`[PDF] Built ${records.length} records from "${sourceFile}"`);
  return records;
}

module.exports = { parsePdf };
