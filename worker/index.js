// Truwio website on Cloudflare Workers.
// Static pages are served straight from ./docs (see wrangler.jsonc); this code runs only for /api/*.
// POST /api/contact sends the contact form to Truwio's mailbox with Cloudflare's own email binding,
// so no third-party form service sees the message and nothing is stored here.

const LIMITS = { name: 200, company: 200, email: 254, message: 5000 };
const MIN_FILL_MS = 2500; // humans need longer than this to fill the form
const EMAIL_RE = /^[^\s@<>()",;:]+@[^\s@<>()",;:]+\.[^\s@<>()",;:]{2,}$/;

const json = (body, status = 200) => new Response(JSON.stringify(body), {
  status,
  headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', 'x-content-type-options': 'nosniff' },
});
const oneLine = (s) => String(s || '').replace(/[\r\n\t]+/g, ' ').trim();
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

export function validate(f) {
  const v = {
    name: oneLine(f.name),
    company: oneLine(f.company),
    email: oneLine(f.email),
    role: oneLine(f.role),
    message: String(f.message || '').replace(/\r\n?/g, '\n').trim(),
  };
  const errors = [];
  if (!v.name || v.name.length > LIMITS.name) errors.push({ field: 'name', code: 'invalid' });
  if (v.company.length > LIMITS.company) errors.push({ field: 'company', code: 'too_long' });
  if (!EMAIL_RE.test(v.email) || v.email.length > LIMITS.email) errors.push({ field: 'email', code: 'invalid' });
  if (v.role !== 'supplier' && v.role !== 'buyer') errors.push({ field: 'role', code: 'invalid' });
  if (!v.message || v.message.length > LIMITS.message) errors.push({ field: 'message', code: 'invalid' });
  return { v, errors };
}

export function buildMail(v, env) {
  const role = v.role === 'buyer' ? 'Buyer' : 'Supplier';
  const rows = [['Name', v.name], ['Company', v.company || '-'], ['Email', v.email], ['Role', role]];
  const text = `${rows.map(([k, x]) => `${k}: ${x}`).join('\n')}\n\n${v.message}\n\n-- \nSent from the contact form on truwio.com. Reply to this email to answer ${v.name}.`;
  const html = `<table style="border-collapse:collapse;font:14px/1.5 sans-serif">${rows.map(([k, x]) => `<tr><td style="padding:2px 12px 2px 0;color:#666">${k}</td><td><strong>${esc(x)}</strong></td></tr>`).join('')}</table>`
    + `<p style="font:14px/1.6 sans-serif;white-space:pre-wrap">${esc(v.message)}</p>`
    + `<p style="font:12px sans-serif;color:#888">Sent from the contact form on truwio.com. Reply to this email to answer ${esc(v.name)}.</p>`;
  // The inbox shows the sender's company (or their name when they have none) as the "from" name,
  // while the address stays Truwio's own; Reply still goes to the person who wrote.
  const sender = (v.company || v.name).replace(/["<>\\@]/g, '').trim().slice(0, 70) || 'Truwio website';
  return {
    to: env.CONTACT_TO,
    from: { email: env.CONTACT_FROM, name: sender },
    replyTo: { email: v.email, name: v.name.slice(0, 100) },
    subject: `${v.company ? `${v.company} - ` : ''}New ${role.toLowerCase()} enquiry from ${v.name}`.slice(0, 200),
    text,
    html,
  };
}

// A plain page for browsers that post the form without JavaScript (the page's script normally sends it).
const page = (title, body, status = 200) => new Response(
  `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">`
  + `<title>${title} - Truwio</title><body style="font:16px/1.6 system-ui,sans-serif;max-width:36rem;margin:12vh auto;padding:0 1.2rem;color:#1b2233">`
  + `<h1 style="font-size:1.4rem">${title}</h1>${body}<p><a href="/#contact">Back to the website</a></p></body></html>`,
  { status, headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store', 'x-content-type-options': 'nosniff', 'content-security-policy': "default-src 'none'; style-src 'unsafe-inline'" } },
);

// Asks Cloudflare whether the Turnstile token from the form is genuine, unused and recent, was made
// for this form (action "contact") and on one of this site's own hostnames.
const TURNSTILE_ACTION = 'contact';
async function verifyTurnstile(token, request, env) {
  if (!token || token.length > 2048) return false;
  const hostnames = new Set(String(env.TURNSTILE_HOSTNAMES || '').split(',').map((h) => h.trim().toLowerCase()).filter(Boolean));
  if (!hostnames.size) { console.error('turnstile: TURNSTILE_HOSTNAMES is empty'); return false; }
  let out;
  try {
    const res = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ secret: env.TURNSTILE_SECRET, response: token, remoteip: request.headers.get('cf-connecting-ip') || undefined }),
      signal: AbortSignal.timeout(10000),
    });
    if (!res.ok) throw new Error(`siteverify ${res.status}`);
    out = await res.json();
  } catch (e) {
    console.error('turnstile check failed', e && e.message);
    return false;
  }
  if (out.success !== true) { console.warn('turnstile rejected', out['error-codes']); return false; }
  if (out.action !== TURNSTILE_ACTION || !hostnames.has(String(out.hostname || '').toLowerCase())) {
    console.warn('turnstile mismatch', out.action, out.hostname);
    return false;
  }
  return true;
}

async function handleContact(request, env) {
  if (request.method !== 'POST') return json({ ok: false, error: 'method' }, 405);

  // Only accept posts made from this website's own pages.
  const origin = request.headers.get('origin');
  const host = new URL(request.url).host;
  if (origin && new URL(origin).host !== host) return json({ ok: false, error: 'origin' }, 403);

  const type = request.headers.get('content-type') || '';
  if (!/multipart\/form-data|application\/x-www-form-urlencoded/.test(type)) return json({ ok: false, error: 'type' }, 415);
  if (Number(request.headers.get('content-length') || 0) > 32 * 1024) return json({ ok: false, error: 'size' }, 413);

  let form;
  try { form = Object.fromEntries(await request.formData()); } catch { return json({ ok: false, error: 'body' }, 400); }

  // The page's script asks for JSON and adds the time the form was opened ("t").
  const viaScript = (request.headers.get('accept') || '').includes('application/json');
  const started = Number(form.t);
  if (!viaScript || !started) {
    const to = esc(env.CONTACT_TO);
    return page('Please send your message by email', `<p>The contact form needs JavaScript to send messages. Please write to <a href="mailto:${to}">${to}</a> instead - your message reaches the same inbox.</p><p lang="lv">Kontaktformai ziņu nosūtīšanai vajadzīgs JavaScript. Lūdzu, rakstiet uz <a href="mailto:${to}">${to}</a> - ziņa nonāks tajā pašā pastkastē.</p>`);
  }

  // Spam traps: a hidden field people leave empty, and a minimum time on the page.
  // Bots get a normal-looking success so they do not learn to adapt; nothing is sent.
  if (form._gotcha || Date.now() - started < MIN_FILL_MS) return json({ ok: true });

  const { v, errors } = validate(form);
  if (errors.length) return json({ ok: false, errors }, 422);

  // Cloudflare Turnstile: checked only once the secret is set (Worker settings > Variables and Secrets).
  if (env.TURNSTILE_SECRET) {
    const human = await verifyTurnstile(String(form['cf-turnstile-response'] || ''), request, env);
    if (!human) return json({ ok: false, error: 'verify' }, 403);
  }

  try {
    await env.EMAIL.send(buildMail(v, env));
    return json({ ok: true });
  } catch (e) {
    console.error('contact send failed', e && e.code, e && e.message);
    // Cloudflare's error code (e.g. E_RECIPIENT_PLAN_RESTRICTED) says what to fix; it holds no personal data.
    const code = e && typeof e.code === 'string' && /^E_[A-Z_]{3,60}$/.test(e.code) ? e.code : 'E_UNKNOWN';
    return json({ ok: false, error: 'send', code }, 502);
  }
}

export default {
  async fetch(request, env) {
    const { pathname } = new URL(request.url);
    if (pathname === '/api/contact') return handleContact(request, env);
    if (pathname.startsWith('/api/')) return json({ ok: false, error: 'not_found' }, 404);
    return env.ASSETS.fetch(request);
  },
};
