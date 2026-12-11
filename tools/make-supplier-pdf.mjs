// Renders tools/supplier-pdf/overview.html into src/assets/docs/truwio-supplier-overview.pdf
// with contact details from site.config.json. Run: node tools/make-supplier-pdf.mjs
// Needs Playwright with Chromium (npx playwright install chromium, if not present).
import { readFileSync, writeFileSync, mkdirSync, rmSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { createRequire } from 'node:module';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const require = createRequire(join(ROOT, 'package.json'));
const { chromium } = require('playwright');
const cfg = JSON.parse(readFileSync(join(ROOT, 'site.config.json'), 'utf8'));
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const when = new Date(cfg.legalUpdatedDate || Date.now());
const vals = {
  email: cfg.email, siteUrl: cfg.siteUrl, siteHost: cfg.siteUrl.replace(/^https?:\/\//, ''),
  linkedin: cfg.linkedin, linkedinShort: decodeURIComponent(cfg.linkedin).replace(/^https?:\/\/(www\.)?/, '').replace(/\/$/, ''),
  legalName: cfg.legalName, address: cfg.address,
  month: when.toLocaleDateString('en-GB', { month: 'long', year: 'numeric' }),
};
for (const [k, v] of Object.entries(vals)) if (!v || /\[\[/.test(v)) throw new Error(`site.config.json: ${k} is not set`);
const src = join(ROOT, 'tools', 'supplier-pdf', 'overview.html');
const html = readFileSync(src, 'utf8').replace(/\{\{(\w+)\}\}/g, (_, k) => esc(vals[k]));
const tmp = join(ROOT, 'tools', 'supplier-pdf', '.render.html');
writeFileSync(tmp, html);
const out = join(ROOT, 'src', 'assets', 'docs', 'truwio-supplier-overview.pdf');
mkdirSync(dirname(out), { recursive: true });
const browser = await chromium.launch();
try {
  const page = await browser.newPage();
  await page.goto(pathToFileURL(tmp).href); await page.evaluate(() => document.fonts.ready);
  const h = await page.evaluate(() => Math.ceil(document.body.getBoundingClientRect().height));
  if (h > 1123 + 2) throw new Error(`Content is taller than one A4 page (${h}px > 1123px)`);
  await page.pdf({ path: out, format: 'A4', printBackground: true, preferCSSPageSize: true, tagged: true,
    displayHeaderFooter: false, outline: false });
} finally { await browser.close(); rmSync(tmp, { force: true }); }
console.log('Wrote ' + out);
