// Truwio static site builder — no dependencies. Usage: node build.mjs
// Renders src/templates/*.html once per language into docs/ (EN at the root, LV in /lv/).
import { readFileSync, writeFileSync, mkdirSync, cpSync, rmSync, readdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = dirname(fileURLToPath(import.meta.url));
const SRC = join(ROOT, 'src');
const OUT = join(ROOT, 'docs');
const LANGS = ['en', 'lv'];
const DEFAULT = 'en';

const cfg = JSON.parse(readFileSync(join(ROOT, 'site.config.json'), 'utf8'));
const dict = Object.fromEntries(LANGS.map((l) => [l, JSON.parse(readFileSync(join(SRC, 'i18n', `${l}.json`), 'utf8'))]));

const PH = /\[\[([^\]]+)\]\]/g;
const isPh = (v) => typeof v !== 'string' || v.trim() === '' || /\[\[/.test(v);
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const phHtml = (s) => String(s).replace(PH, (_, x) => `<mark class="ph" title="Placeholder">[${x}]</mark>`);
const phAttr = (s) => String(s).replace(PH, (_, x) => `[${x}]`);
const get = (obj, path, ctx) => {
  const v = path.split('.').reduce((o, k) => (o == null ? undefined : o[k]), obj);
  if (v === undefined) throw new Error(`Missing key "${path}" (${ctx})`);
  return v;
};

// Cross-check that both languages have the same keys.
const keys = (o, p = '') => Object.entries(o).flatMap(([k, v]) => (typeof v === 'object' ? keys(v, `${p}${k}.`) : [`${p}${k}`]));
const base = new Set(keys(dict[DEFAULT]));
for (const l of LANGS) {
  const ks = new Set(keys(dict[l]));
  for (const k of base) if (!ks.has(k)) throw new Error(`${l}.json is missing "${k}"`);
  for (const k of ks) if (!base.has(k)) console.warn(`warn: ${l}.json has extra key "${k}"`);
}

const siteUrl = isPh(cfg.siteUrl) ? phAttr(cfg.siteUrl) : cfg.siteUrl.replace(/\/$/, '');
const pages = [
  { tpl: 'index.html', out: { en: 'index.html', lv: 'lv/index.html' }, url: { en: '/', lv: '/lv/' } },
  { tpl: 'privacy.html', out: { en: 'privacy.html', lv: 'lv/privacy.html' }, url: { en: '/privacy.html', lv: '/lv/privacy.html' } },
];

function configFor(lang) {
  const c = {};
  for (const [k, v] of Object.entries(cfg)) {
    if (k.startsWith('_')) continue;
    c[k] = v;
  }
  c.emailHtml = isPh(cfg.email) ? phHtml(cfg.email) : `<a href="mailto:${esc(cfg.email)}">${esc(cfg.email)}</a>`;
  c.emailHref = isPh(cfg.email) ? '#contact' : `mailto:${cfg.email}`;
  c.emailReal = isPh(cfg.email) ? '' : cfg.email;
  c.linkedinHtml = isPh(cfg.linkedin) ? phHtml(cfg.linkedin)
    : `<a href="${esc(cfg.linkedin)}" rel="noopener me" target="_blank">${esc(decodeURIComponent(cfg.linkedin).replace(/^https?:\/\/(www\.)?/, '').replace(/\/$/, ''))}</a>`;
  c.vatRowHtml = isPh(cfg.vatNumber) ? '' : `<div><dt>${esc(dict[lang].footer.vat)}</dt><dd>${esc(cfg.vatNumber)}</dd></div>`;
  c.endpoint = isPh(cfg.formEndpoint) ? '' : cfg.formEndpoint;
  c.year = String(new Date().getFullYear());
  return c;
}

function render(tpl, lang, page) {
  const t = dict[lang];
  const depth = page.out[lang].split('/').length - 1;
  const root = depth ? '../'.repeat(depth) : './';
  const other = LANGS.find((l) => l !== lang);
  const p = {
    lang,
    otherLang: other,
    root,
    home: lang === DEFAULT ? `${root}` : `${root}lv/`,
    privacy: lang === DEFAULT ? `${root}privacy.html` : `${root}lv/privacy.html`,
    alt: `${root}${page.out[other]}`.replace(/index\.html$/, ''),
    canonical: `${siteUrl}${page.url[lang]}`,
    hrefEn: `${siteUrl}${page.url.en}`,
    hrefLv: `${siteUrl}${page.url.lv}`,
    ogImage: `${siteUrl}/assets/img/og-image.png`,
  };
  if (p.home === './') p.home = './';
  const c = configFor(lang);
  const ctx = `${lang}/${page.tpl}`;
  const sub = (s, depthLeft = 3) => s.replace(/\{\{\s*([a-z]+)\.([\w.]+)\s*\}\}/g, (m, ns, path) => {
    let v;
    switch (ns) {
      case 't': v = phHtml(get(t, path, ctx)); break;            // HTML content
      case 'a': v = esc(phAttr(get(t, path, ctx))); break;       // attribute-safe text
      case 'c': v = get(c, path, ctx); v = path.endsWith('Html') ? v : phHtml(esc(v)); break;
      case 'ca': v = esc(phAttr(get(c, path, ctx))); break;
      case 'p': v = get(p, path, ctx); break;
      default: throw new Error(`Unknown namespace in ${m} (${ctx})`);
    }
    return depthLeft > 0 && /\{\{/.test(v) ? sub(v, depthLeft - 1) : v;
  });
  const html = sub(tpl);
  if (/\{\{/.test(html)) throw new Error(`Unrendered tag left in ${ctx}`);
  return html;
}

rmSync(OUT, { recursive: true, force: true });
mkdirSync(OUT, { recursive: true });
cpSync(join(SRC, 'assets'), join(OUT, 'assets'), { recursive: true });

for (const page of pages) {
  const tpl = readFileSync(join(SRC, 'templates', page.tpl), 'utf8');
  for (const lang of LANGS) {
    const file = join(OUT, page.out[lang]);
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(file, render(tpl, lang, page));
  }
}

// Strings needed by JS (form messages), per language.
for (const lang of LANGS) {
  const c = dict[lang].contact;
  const js = { ...c };
  for (const k of Object.keys(js)) js[k] = phAttr(js[k]);
  writeFileSync(join(OUT, 'assets', 'js', `strings.${lang}.json`), JSON.stringify(js));
}

// Bundle the 3D galaxy (three.js is tree-shaken into one file served from this site).
try {
  const { build } = await import('esbuild');
  await build({
    entryPoints: [join(SRC, 'scene', 'galaxy.js')], bundle: true, format: 'esm', minify: true,
    target: ['es2020'], legalComments: 'eof', outfile: join(OUT, 'assets', 'js', 'galaxy.js'), logLevel: 'warning',
  });
} catch (err) {
  if (err && err.code === 'ERR_MODULE_NOT_FOUND') {
    console.error('esbuild is missing: run `npm install` once, then `node build.mjs` again.');
    process.exit(1);
  }
  throw err;
}

writeFileSync(join(OUT, 'robots.txt'), `User-agent: *\nAllow: /\n\nSitemap: ${siteUrl}/sitemap.xml\n`);
const urls = pages.flatMap((pg) => LANGS.map((l) => `  <url>\n    <loc>${siteUrl}${pg.url[l]}</loc>\n${LANGS.map((x) => `    <xhtml:link rel="alternate" hreflang="${x}" href="${siteUrl}${pg.url[x]}"/>`).join('\n')}\n    <xhtml:link rel="alternate" hreflang="x-default" href="${siteUrl}${pg.url[DEFAULT]}"/>\n  </url>`));
writeFileSync(join(OUT, 'sitemap.xml'), `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">\n${urls.join('\n')}\n</urlset>\n`);
writeFileSync(join(OUT, '.nojekyll'), '');

const left = Object.entries(cfg).filter(([k, v]) => !k.startsWith('_') && k !== 'vatNumber' && isPh(v)).map(([k]) => k);
console.log(`Built ${pages.length * LANGS.length} pages into docs/.`);
if (left.length) console.log(`Placeholders still in site.config.json: ${left.join(', ')}`);
