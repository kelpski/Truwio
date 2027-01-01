// Truwio static site builder. Usage: node build.mjs [--release]
// Renders src/templates/*.html once per language into docs/ (EN at the root, LV in /lv/).
// --release refuses to build while any [[placeholder]] would be published.
import { readFileSync, writeFileSync, mkdirSync, cpSync, rmSync, readdirSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = dirname(fileURLToPath(import.meta.url));
const SRC = join(ROOT, 'src');
const OUT = join(ROOT, 'docs');
const SOURCE_LANGS = ['en', 'lv']; // text files kept in src/ (checked against each other)
const DEFAULT = 'en';

const cfg = JSON.parse(readFileSync(join(ROOT, 'site.config.json'), 'utf8'));
// Optional Cloudflare services (site.config.json): Turnstile site key and Web Analytics (automatic beacon injection).
const TURNSTILE_KEY = typeof cfg.turnstileSiteKey === 'string' && /^[0-9a-zA-Z_-]{10,}$/.test(cfg.turnstileSiteKey) ? cfg.turnstileSiteKey : '';
const WEB_ANALYTICS = cfg.cloudflareWebAnalytics === true;
const dict = Object.fromEntries(SOURCE_LANGS.map((l) => [l, JSON.parse(readFileSync(join(SRC, 'i18n', `${l}.json`), 'utf8'))]));
const legal = Object.fromEntries(SOURCE_LANGS.map((l) => [l, JSON.parse(readFileSync(join(SRC, 'legal', `${l}.json`), 'utf8'))]));
const RELEASE = process.argv.includes('--release');
// Published languages: "languages" in site.config.json (e.g. ["en"] or ["en", "lv"]).
const LANGS = (cfg.languages || ['en']).filter((l) => SOURCE_LANGS.includes(l));
const MULTI = LANGS.length > 1;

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
for (const l of SOURCE_LANGS) {
  const ks = new Set(keys(dict[l]));
  for (const k of base) if (!ks.has(k)) throw new Error(`${l}.json is missing "${k}"`);
  for (const k of ks) if (!base.has(k)) console.warn(`warn: ${l}.json has extra key "${k}"`);
}
// Legal documents must have the same documents and the same sections in both languages.
for (const [doc, d] of Object.entries(legal[DEFAULT].docs)) {
  for (const l of SOURCE_LANGS) {
    const o = legal[l].docs[doc];
    if (!o) throw new Error(`legal/${l}.json is missing document "${doc}"`);
    const a = d.sections.map((x) => x.id).join(','), b = o.sections.map((x) => x.id).join(',');
    if (a !== b) throw new Error(`legal/${l}.json "${doc}" sections differ: ${b} vs ${a}`);
  }
}

const siteUrl = isPh(cfg.siteUrl) ? phAttr(cfg.siteUrl) : cfg.siteUrl.replace(/\/$/, '');
const LEGAL_DOCS = ['privacy', 'terms', 'notice', 'accessibility', 'licences'];
const pages = [
  { tpl: 'index.html', out: { en: 'index.html', lv: 'lv/index.html' }, url: { en: '/', lv: '/lv/' } },
  ...LEGAL_DOCS.map((doc) => {
    const slug = legal[DEFAULT].docs[doc].slug;
    // Folder URLs (/privacy/) work the same on Cloudflare Pages, GitHub Pages and locally.
    // (Cloudflare Pages redirects /x.html to /x, so .html URLs would make canonical links redirect.)
    return { tpl: 'legal.html', doc, out: { en: `${slug}index.html`, lv: `lv/${slug}index.html` }, url: { en: `/${slug}`, lv: `/lv/${slug}` } };
  }),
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
  c.vatText = isPh(cfg.vatNumber) ? dict[lang].footer.vatNone : esc(cfg.vatNumber);
  c.endpoint = isPh(cfg.formEndpoint) ? '' : cfg.formEndpoint;
  // Cloudflare Turnstile (spam check on the contact form). Empty site key = switched off.
  c.turnstileKey = TURNSTILE_KEY;
  // Optional "Book a call" link (site.config.json: bookingUrl, bookingProvider). Hidden while empty.
  const booking = typeof cfg.bookingUrl === 'string' && /^https:\/\//.test(cfg.bookingUrl) ? cfg.bookingUrl : '';
  const bt = dict[lang].contact;
  c.bookingRowHtml = booking ? `<div><dt>${esc(bt.bookingLabel)}</dt><dd><a href="${esc(booking)}" target="_blank" rel="noopener">${esc(bt.bookingLink)}<span class="sr-only"> ${esc(bt.bookingNewTab)}</span></a></dd></div>` : '';
  c.bookingPrivacyHtml = booking ? bt.bookingPrivacy.replace('{{provider}}', esc(cfg.bookingProvider || '[[CONFIRM: booking provider name]]')) : '';
  c.year = String(new Date().getFullYear());
  return c;
}

// Legal dates are stored as YYYY-MM-DD and shown as "3 December 2026" (EN) / "03.12.2026." (LV).
const MONTHS_EN = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
function fmtDate(iso, lang) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(iso || ''));
  if (!m) return phHtml(esc(iso));
  return lang === 'lv' ? `${m[3]}.${m[2]}.${m[1]}.` : `${+m[3]} ${MONTHS_EN[+m[2] - 1]} ${m[1]}`;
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
    // Internal links name the actual file (".../index.html") so they work on every host and preview,
    // including ones that do not serve a folder's index.html (raw.githack, opening files from disk).
    // Canonical, hreflang and sitemap URLs below stay clean ("/privacy/").
    home: lang === DEFAULT ? `${root}index.html` : `${root}lv/index.html`,
    ...Object.fromEntries(LEGAL_DOCS.map((d) => [d, `${root}${lang === DEFAULT ? '' : 'lv/'}${legal[DEFAULT].docs[d].slug}index.html`])),
    alt: other ? `${root}${page.out[other]}` : '',
    canonical: `${siteUrl}${page.url[lang]}`,
    hrefEn: `${siteUrl}${page.url.en}`,
    hrefLv: `${siteUrl}${page.url.lv}`,
    hreflangHtml: MULTI ? LANGS.map((l) => `<link rel="alternate" hreflang="${l}" href="${siteUrl}${page.url[l]}">`).concat(`<link rel="alternate" hreflang="x-default" href="${siteUrl}${page.url[DEFAULT]}">`).join('\n  ') : '',
    ogImage: `${siteUrl}/assets/img/og-image.png`,
  };
  const L = legal[lang];
  p.legalLabel = esc(dict[lang].footer.legalPages);
  p.legalBack = esc(L.ui.back);
  p.legalToc = esc(L.ui.toc);
  p.legalLinksHtml = '<ul>' + LEGAL_DOCS.map((d) => `<li><a href="${p[d]}"${page.doc === d ? ' aria-current="page"' : ''}>${esc(L.docs[d].nav)}</a></li>`).join('') + '</ul>';
  if (page.doc) {
    const d = L.docs[page.doc];
    p.docTitle = esc(d.title);
    p.docDescription = esc(d.description);
    p.docIntro = phHtml(d.intro);
    const eff = fmtDate(cfg.legalEffectiveDate, lang), upd = fmtDate(cfg.legalUpdatedDate || cfg.legalEffectiveDate, lang), ver = esc(cfg.legalVersion);
    p.docMeta = `${esc(L.ui.effective)}: ${eff} · ${esc(L.ui.updated)}: ${upd} · ${esc(L.ui.version)} ${ver}`;
    p.docToc = d.sections.map((x) => `<li><a href="#${x.id}">${esc(x.title)}</a></li>`).join('');
    p.docBody = d.sections.map((x) => `<section id="${x.id}" aria-labelledby="${x.id}-h"><h2 id="${x.id}-h">${esc(x.title)}</h2>${phHtml(x.html)}</section>`).join('\n      ');
    p.docDraftNote = /\[\[/.test(JSON.stringify(d)) || isPh(cfg.legalEffectiveDate) ? `<p class="draft-note"><mark class="ph">[ ]</mark> ${esc(L.ui.draftNote)}</p>` : '';
  }
  // Structured data for search engines, built as real JSON (only facts already shown on the page).
  if (page.tpl === 'index.html') {
    const strip = (h) => String(h).replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim();
    const faq = [];
    for (let i = 1; t.faq[`q${i}`]; i++) faq.push({ '@type': 'Question', name: strip(t.faq[`q${i}`]), acceptedAnswer: { '@type': 'Answer', text: strip(t.faq[`a${i}`]) } });
    const person = { '@type': 'Person', '@id': `${siteUrl}/#founder`, name: 'Kristofers Ķelpis', jobTitle: lang === 'lv' ? 'Dibinātājs' : 'Founder', image: `${siteUrl}/assets/img/kristofers-960.webp`, worksFor: { '@id': `${siteUrl}/#business` } };
    if (!isPh(cfg.linkedin)) person.sameAs = [cfg.linkedin];
    const business = {
      '@type': 'ProfessionalService', '@id': `${siteUrl}/#business`, name: 'Truwio', url: `${siteUrl}/`,
      logo: `${siteUrl}/assets/img/favicon-512.png`, image: p.ogImage,
      slogan: strip(t.footer.tagline), description: t.meta.description,
      founder: { '@id': `${siteUrl}/#founder` },
      areaServed: ['Latvia', 'Lithuania', 'Estonia', 'Europe'], knowsLanguage: ['en', 'lv'],
      address: { '@type': 'PostalAddress', streetAddress: 'Tīnūžu šoseja 21', addressLocality: 'Ikšķile', addressRegion: 'Ogres novads', postalCode: 'LV-5052', addressCountry: 'LV' },
    };
    if (!isPh(cfg.email)) business.email = cfg.email;
    const graph = [
      { '@type': 'WebSite', '@id': `${siteUrl}/#website`, url: `${siteUrl}/`, name: 'Truwio', inLanguage: ['en', 'lv'], publisher: { '@id': `${siteUrl}/#business` } },
      { '@type': 'WebPage', '@id': `${p.canonical}#page`, url: p.canonical, name: t.meta.title, description: t.meta.description, inLanguage: lang, isPartOf: { '@id': `${siteUrl}/#website` }, about: { '@id': `${siteUrl}/#business` } },
      business, person,
    ];
    if (faq.length) graph.push({ '@type': 'FAQPage', '@id': `${p.canonical}#faq`, inLanguage: lang, mainEntity: faq });
    p.jsonLd = JSON.stringify({ '@context': 'https://schema.org', '@graph': graph }, null, 2).replace(/</g, '\\u003c').replace(/\n/g, '\n  ');
  }
  const t0 = dict[lang];
  // EN | LV pill: the page's own language is the filled bubble (EN cyan, LV amber); the link goes to the other.
  const pill = [lang, other].sort().map((l) => `<span class="lang-opt lang-${l}${l === lang ? ' is-current' : ''}">${l}</span>`).join('');
  p.langSwitchHtml = other ? `<a class="lang-switch" href="${p.alt}" hreflang="${other}" lang="${other}" data-lang-switch><span class="sr-only"><span lang="${lang}">${esc(t0.ui.langLabel)}:</span> ${esc(t0.ui.switchTo)}</span><span class="lang-pill" aria-hidden="true">${pill}</span></a>` : '';
  p.langSwitchFooterHtml = other ? `<a href="${p.alt}" hreflang="${other}" lang="${other}" data-lang-switch>${esc(t0.ui.switchTo)}</a>` : '';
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
  return withCsp(html.replace(/[ \t]+$/gm, '')); // drop indentation left by empty optional slots
}

// Content-Security-Policy, per page: only this site's own files (the contact form posts to /api/contact on the same site),
// plus Cloudflare's analytics beacon and the Turnstile check when those are switched on in site.config.json.
// Inline scripts are allowed by their SHA-256 hash (computed here), so no 'unsafe-inline' is needed.
function withCsp(html) {
  const hashes = [...html.matchAll(/<script(?![^>]*\bsrc=)(?![^>]*application\/ld\+json)[^>]*>([\s\S]*?)<\/script>/g)]
    .map((m) => `'sha256-${createHash('sha256').update(m[1], 'utf8').digest('base64')}'`);
  const csp = [
    "default-src 'self'",
    ["script-src 'self'", ...hashes, WEB_ANALYTICS && 'https://static.cloudflareinsights.com', TURNSTILE_KEY && 'https://challenges.cloudflare.com'].filter(Boolean).join(' '),
    "style-src 'self'", "img-src 'self' data: blob:", "font-src 'self'", "connect-src 'self'", "form-action 'self'",
    TURNSTILE_KEY && 'frame-src https://challenges.cloudflare.com',
    "base-uri 'self'", "object-src 'none'", "worker-src 'self' blob:", "manifest-src 'self'", 'upgrade-insecure-requests',
  ].filter(Boolean).join('; ');
  return html.replace('<meta charset="utf-8">', `<meta charset="utf-8">\n  <meta http-equiv="Content-Security-Policy" content="${csp}">`);
}

rmSync(OUT, { recursive: true, force: true });
mkdirSync(OUT, { recursive: true });
cpSync(join(SRC, 'assets'), join(OUT, 'assets'), { recursive: true });
cpSync(join(SRC, 'favicon.ico'), join(OUT, 'favicon.ico')); // browsers and Google ask for /favicon.ico

const unfinished = [];
for (const page of pages) {
  const tpl = readFileSync(join(SRC, 'templates', page.tpl), 'utf8');
  for (const lang of LANGS) {
    const file = join(OUT, page.out[lang]);
    mkdirSync(dirname(file), { recursive: true });
    const html = render(tpl, lang, page);
    if (/class="ph"/.test(html)) unfinished.push(page.out[lang]);
    writeFileSync(file, html);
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
  // Minify the site's own script and styles in the output (sources in src/ stay readable).
  const { transform } = await import('esbuild');
  for (const [f, loader] of [['js/main.js', 'js'], ['css/styles.css', 'css'], ['css/journey.css', 'css']]) {
    const file = join(OUT, 'assets', f);
    const out = await transform(readFileSync(file, 'utf8'), { loader, minify: true, target: loader === 'js' ? 'es2020' : undefined, legalComments: 'none' });
    writeFileSync(file, out.code);
  }
} catch (err) {
  if (err && err.code === 'ERR_MODULE_NOT_FOUND') {
    console.error('esbuild is missing: run `npm install` once, then `node build.mjs` again.');
    process.exit(1);
  }
  throw err;
}

writeFileSync(join(OUT, 'robots.txt'), `User-agent: *\nAllow: /\n\nSitemap: ${siteUrl}/sitemap.xml\n`);
const urls = pages.flatMap((pg) => LANGS.map((l) => `  <url>\n    <loc>${siteUrl}${pg.url[l]}</loc>\n${MULTI ? LANGS.map((x) => `    <xhtml:link rel="alternate" hreflang="${x}" href="${siteUrl}${pg.url[x]}"/>`).join('\n') + `\n    <xhtml:link rel="alternate" hreflang="x-default" href="${siteUrl}${pg.url[DEFAULT]}"/>\n` : ''}  </url>`));
writeFileSync(join(OUT, 'sitemap.xml'), `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">\n${urls.join('\n')}\n</urlset>\n`);
writeFileSync(join(OUT, '.nojekyll'), '');
// Old .html addresses -> folder addresses (Cloudflare Pages / Netlify read _redirects).
writeFileSync(join(OUT, '_redirects'), LEGAL_DOCS.flatMap((d) => {
  const slug = legal[DEFAULT].docs[d].slug, old = slug.replace(/\/$/, '.html');
  return [`/${old} /${slug} 301`, ...(LANGS.includes('lv') ? [`/lv/${old} /lv/${slug} 301`] : [])];
}).join('\n') + '\n');
// A real 404 page: without one, Cloudflare Pages answers unknown URLs with the home page and status 200.
{
  const e = dict.en, l = dict.lv;
  writeFileSync(join(OUT, '404.html'), withCsp(`<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="robots" content="noindex">
  <title>Page not found - Truwio</title>
  <link rel="icon" href="/favicon.ico" sizes="48x48">
  <link rel="icon" href="/assets/img/favicon.svg" type="image/svg+xml">
  <link rel="stylesheet" href="/assets/css/styles.css">
</head>
<body class="page-legal">
  <main id="main" class="legal-main">
    <article class="wrap prose">
      <p class="kicker">404</p>
      <h1>Page not found</h1>
      <p class="lead">This page does not exist, or it has moved.</p>
      <p><a class="btn btn-primary" href="/">${esc(e.ui.backHome)}</a></p>
${LANGS.includes('lv') ? `      <h2 lang="lv">Lapa nav atrasta</h2>
      <p lang="lv">Šāda lapa neeksistē vai ir pārvietota.</p>
      <p lang="lv"><a class="btn btn-ghost" href="/lv/">${esc(l.ui.backHome)}</a></p>` : ''}
    </article>
  </main>
</body>
</html>
`));
}
// Security headers for hosts that read a _headers file (Netlify, Cloudflare Pages). GitHub Pages ignores it.
writeFileSync(join(OUT, '_headers'), `/*
  Strict-Transport-Security: max-age=31536000; includeSubDomains
  X-Content-Type-Options: nosniff
  X-Frame-Options: DENY
  Content-Security-Policy: frame-ancestors 'none'
  Referrer-Policy: strict-origin-when-cross-origin
  Permissions-Policy: camera=(), microphone=(), geolocation=(), payment=(), usb=(), interest-cohort=()
  Cross-Origin-Opener-Policy: same-origin
`);
if (!isPh(cfg.email)) {
  mkdirSync(join(OUT, '.well-known'), { recursive: true });
  const expires = new Date(Date.now() + 365 * 864e5).toISOString().replace(/\.\d+Z$/, 'Z');
  writeFileSync(join(OUT, '.well-known', 'security.txt'), `Contact: mailto:${cfg.email}\nExpires: ${expires}\nPreferred-Languages: en, lv\nCanonical: ${siteUrl}/.well-known/security.txt\n`);
}

const left = Object.entries(cfg).filter(([k, v]) => !k.startsWith('_') && !['vatNumber', 'formEndpoint', 'bookingUrl', 'bookingProvider', 'turnstileSiteKey'].includes(k) && typeof v === 'string' && isPh(v)).map(([k]) => k);
console.log(`Built ${pages.length * LANGS.length} pages into docs/.`);
if (left.length) console.log(`Placeholders still in site.config.json: ${left.join(', ')}`);
if (unfinished.length) {
  const msg = `Pages with unfinished [[placeholders]]: ${unfinished.join(', ')}`;
  if (RELEASE) { console.error(`Release build refused. ${msg}`); process.exit(1); }
  console.log(`${msg}  (not ready for release)`);
} else if (RELEASE) console.log('Release check passed: no placeholders.');
