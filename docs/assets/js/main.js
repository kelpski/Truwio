/* Truwio — site behaviour. No dependencies. */
(() => {
  'use strict';

  const doc = document.documentElement;
  doc.classList.add('js');
  const reduceMQ = window.matchMedia('(prefers-reduced-motion: reduce)');
  let reduced = reduceMQ.matches;

  /* ---------- Header state ---------- */
  const header = document.querySelector('[data-header]');
  const onScroll = () => header && header.classList.toggle('is-scrolled', window.scrollY > 24);
  onScroll();
  window.addEventListener('scroll', onScroll, { passive: true });

  /* ---------- Mobile nav ---------- */
  const toggle = document.querySelector('[data-nav-toggle]');
  const menu = document.querySelector('[data-nav-menu]');
  if (toggle && menu) {
    const label = toggle.querySelector('[data-nav-label]');
    const setOpen = (open) => {
      toggle.setAttribute('aria-expanded', String(open));
      menu.classList.toggle('is-open', open);
      header.classList.toggle('menu-open', open);
      if (label) label.textContent = open ? toggle.dataset.labelClose : toggle.dataset.labelOpen;
    };
    toggle.addEventListener('click', () => setOpen(toggle.getAttribute('aria-expanded') !== 'true'));
    menu.addEventListener('click', (e) => { if (e.target.closest('a')) setOpen(false); });
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && toggle.getAttribute('aria-expanded') === 'true') { setOpen(false); toggle.focus(); }
    });
    window.matchMedia('(min-width: 1081px)').addEventListener('change', (e) => { if (e.matches) setOpen(false); });
  }

  /* ---------- Keep the section when switching language ---------- */
  document.querySelectorAll('[data-lang-switch]').forEach((a) => {
    a.addEventListener('click', () => {
      if (location.hash && location.hash.length > 1) a.href = a.href.split('#')[0] + location.hash;
    });
  });

  /* ---------- Active nav link ---------- */
  const navLinks = [...document.querySelectorAll('.nav-menu a[href^="#"]:not(.btn)')];
  if (navLinks.length && 'IntersectionObserver' in window) {
    const map = new Map(navLinks.map((a) => [a.getAttribute('href').slice(1), a]));
    const spy = new IntersectionObserver((entries) => {
      entries.forEach((en) => {
        if (!en.isIntersecting) return;
        navLinks.forEach((a) => a.removeAttribute('aria-current'));
        const link = map.get(en.target.id);
        if (link) link.setAttribute('aria-current', 'true');
      });
    }, { rootMargin: '-45% 0px -50% 0px' });
    document.querySelectorAll('main section[id]').forEach((s) => spy.observe(s));
  }

  /* ---------- Scroll reveals ---------- */
  const revealEls = document.querySelectorAll('.reveal, .connector, [data-rings]');
  if ('IntersectionObserver' in window && !reduced) {
    const io = new IntersectionObserver((entries) => {
      entries.forEach((en) => {
        if (en.isIntersecting) { en.target.classList.add('is-in'); io.unobserve(en.target); }
      });
    }, { rootMargin: '0px 0px -8% 0px', threshold: 0.12 });
    revealEls.forEach((el) => io.observe(el));
  } else {
    revealEls.forEach((el) => el.classList.add('is-in'));
  }

  /* ---------- Steps progress line ---------- */
  const steps = document.querySelector('[data-steps]');
  if (steps && !reduced) {
    let ticking = false;
    const update = () => {
      ticking = false;
      const r = steps.getBoundingClientRect();
      const vh = window.innerHeight;
      const p = Math.min(1, Math.max(0, (vh * 0.85 - r.top) / (r.height + vh * 0.35)));
      steps.style.setProperty('--progress', p.toFixed(3));
    };
    window.addEventListener('scroll', () => { if (!ticking) { ticking = true; requestAnimationFrame(update); } }, { passive: true });
    window.addEventListener('resize', update);
    update();
  } else if (steps) {
    steps.style.setProperty('--progress', '1');
  }

  /* ---------- Card glow follows pointer ---------- */
  document.querySelectorAll('.card, .step').forEach((el) => {
    el.addEventListener('pointermove', (e) => {
      const r = el.getBoundingClientRect();
      el.style.setProperty('--mx', `${e.clientX - r.left}px`);
      el.style.setProperty('--my', `${e.clientY - r.top}px`);
    });
  });

  /* ---------- Contact form: pre-select role from CTA ---------- */
  document.querySelectorAll('[data-role-link]').forEach((a) => {
    a.addEventListener('click', () => {
      const radio = document.querySelector(`input[name="role"][value="${a.dataset.roleLink}"]`);
      if (radio) radio.checked = true;
    });
  });
  const supplierHero = document.querySelector('.hero .btn-primary');

  /* ---------- Contact form ---------- */
  const form = document.getElementById('contact-form');
  if (form) initForm(form);

  async function initForm(form) {
    let S = {};
    try {
      const res = await fetch(document.body.dataset.strings, { cache: 'force-cache' });
      if (res.ok) S = await res.json();
    } catch (_) { /* fall back to browser validation messages */ }

    const status = form.querySelector('[data-form-status]');
    const summary = form.querySelector('[data-form-summary]');
    const submit = form.querySelector('[data-submit]');
    const endpoint = (form.dataset.endpoint || '').trim();
    const email = (form.dataset.email || '').trim();
    const emailRe = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

    const fields = {
      name: { el: form.elements.name, test: (v) => v.trim().length > 0, msg: 'errName' },
      email: { el: form.elements.email, test: (v) => emailRe.test(v.trim()), msg: 'errEmail' },
      role: { el: form.querySelector('.roles'), test: () => !!form.querySelector('input[name="role"]:checked'), msg: 'errRole' },
      message: { el: form.elements.message, test: (v) => v.trim().length > 1, msg: 'errMessage' },
      consent: { el: form.elements.consent, test: () => form.elements.consent.checked, msg: 'errConsent' },
    };

    const setErr = (key, on) => {
      const f = fields[key];
      const out = form.querySelector(`[data-err-for="${key}"]`);
      f.el.setAttribute('aria-invalid', on ? 'true' : 'false');
      if (out) out.textContent = on ? (S[f.msg] || '') : '';
    };
    const check = (key) => {
      const f = fields[key];
      const v = f.el.value !== undefined && key !== 'role' ? f.el.value : '';
      const ok = f.test(v);
      setErr(key, !ok);
      return ok;
    };

    // Re-validate a field once the user has touched it.
    Object.keys(fields).forEach((key) => {
      const ev = key === 'consent' || key === 'role' ? 'change' : 'blur';
      const target = key === 'role' ? form.querySelectorAll('input[name="role"]') : [fields[key].el];
      target.forEach((t) => t.addEventListener(ev, () => { if (fields[key].el.hasAttribute('aria-invalid')) check(key); }));
    });

    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      status.textContent = ''; status.className = 'form-status field-full';
      const bad = Object.keys(fields).filter((k) => !check(k));
      if (bad.length) {
        summary.hidden = false;
        summary.textContent = S.errSummary || '';
        const first = fields[bad[0]].el;
        (first.matches('fieldset, .roles') ? first.querySelector('input') : first).focus();
        return;
      }
      summary.hidden = true;
      if (form.elements.website.value) return; // spam trap filled

      const data = new FormData(form);
      data.delete('website');

      if (!endpoint) {
        // No form service configured yet: fall back to the visitor's email app.
        if (email) {
          const body = [
            `${S.name || 'Name'}: ${data.get('name')}`,
            `${S.company || 'Company'}: ${data.get('company') || '—'}`,
            `${S.email || 'Email'}: ${data.get('email')}`,
            `${S.role || 'Role'} ${data.get('role') === 'buyer' ? S.roleBuyer : S.roleSupplier}`,
            '',
            data.get('message'),
          ].join('\n');
          status.textContent = S.notConnected || '';
          window.location.href = `mailto:${email}?subject=${encodeURIComponent(S.mailSubject || 'Enquiry')}&body=${encodeURIComponent(body)}`;
        } else {
          status.textContent = S.notConnectedNoEmail || '';
          status.classList.add('bad');
        }
        return;
      }

      const label = submit.innerHTML;
      submit.disabled = true;
      submit.textContent = S.sending || '…';
      try {
        const res = await fetch(endpoint, { method: 'POST', body: data, headers: { Accept: 'application/json' } });
        if (!res.ok) throw new Error(String(res.status));
        form.reset();
        Object.keys(fields).forEach((k) => fields[k].el.removeAttribute('aria-invalid'));
        status.textContent = S.success || 'OK';
        status.classList.add('ok');
      } catch (_) {
        status.textContent = S.error || 'Error';
        status.classList.add('bad');
      } finally {
        submit.disabled = false;
        submit.innerHTML = label;
      }
    });
  }
  if (supplierHero) supplierHero.addEventListener('click', () => {
    const radio = document.querySelector('input[name="role"][value="supplier"]');
    if (radio) radio.checked = true;
  });

  /* ---------- Hero network ---------- */
  const canvas = document.querySelector('[data-network]');
  if (canvas && canvas.getContext) initNetwork(canvas);

  function initNetwork(canvas) {
    const ctx = canvas.getContext('2d');
    const AMBER = [255, 181, 71];
    const CYAN = [46, 230, 255];
    let W = 0, H = 0, DPR = 1, nodes = [], links = [], raf = 0, last = 0, spawnTimer = 0, visible = true;

    // Pre-rendered glow sprites (cheaper than shadowBlur every frame).
    const sprite = (rgb) => {
      const s = document.createElement('canvas');
      const size = 64; s.width = s.height = size;
      const g = s.getContext('2d');
      const grd = g.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
      grd.addColorStop(0, `rgba(${rgb},0.9)`);
      grd.addColorStop(0.18, `rgba(${rgb},0.45)`);
      grd.addColorStop(1, `rgba(${rgb},0)`);
      g.fillStyle = grd; g.fillRect(0, 0, size, size);
      return s;
    };
    const glowA = sprite(AMBER.join(','));
    const glowC = sprite(CYAN.join(','));

    const rand = (a, b) => a + Math.random() * (b - a);

    function resize() {
      const r = canvas.getBoundingClientRect();
      DPR = Math.min(window.devicePixelRatio || 1, 2);
      W = r.width; H = r.height;
      canvas.width = Math.round(W * DPR); canvas.height = Math.round(H * DPR);
      ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
      const count = Math.round(Math.min(78, Math.max(26, (W * H) / 17000)));
      nodes = Array.from({ length: count }, () => {
        const supplier = Math.random() < 0.34;
        return {
          x: rand(0, W), y: rand(0, H),
          vx: rand(-0.012, 0.012), vy: rand(-0.008, 0.008),
          r: supplier ? rand(1.6, 2.6) : rand(1.1, 2.1),
          supplier, phase: rand(0, Math.PI * 2), links: 0,
        };
      });
      links = [];
      if (reduced) seedStatic();
    }

    function spawnLink() {
      const free = nodes.filter((n) => n.supplier && n.links < 2);
      if (!free.length) return;
      const a = free[(Math.random() * free.length) | 0];
      const maxD = Math.min(340, Math.max(180, W * 0.24));
      const cands = nodes.filter((b) => !b.supplier && b.links < 2 && Math.hypot(b.x - a.x, b.y - a.y) < maxD && Math.hypot(b.x - a.x, b.y - a.y) > 60 && !links.some((l) => l.a === a && l.b === b));
      if (!cands.length) return;
      const b = cands[(Math.random() * cands.length) | 0];
      a.links++; b.links++;
      links.push({ a, b, t: 0, life: rand(7, 11), bend: rand(0.18, 0.32) * (Math.random() < 0.5 ? -1 : 1) });
    }

    function seedStatic() {
      for (let i = 0; i < 9; i++) spawnLink();
      links.forEach((l) => { l.t = 2.2; });
    }

    function ctrl(l) {
      const mx = (l.a.x + l.b.x) / 2, my = (l.a.y + l.b.y) / 2;
      const dx = l.b.x - l.a.x, dy = l.b.y - l.a.y;
      return [mx - dy * l.bend, my + dx * l.bend];
    }
    function qpt(ax, ay, cx, cy, bx, by, t) {
      const u = 1 - t;
      return [u * u * ax + 2 * u * t * cx + t * t * bx, u * u * ay + 2 * u * t * cy + t * t * by];
    }

    function draw(dt, now) {
      ctx.clearRect(0, 0, W, H);

      // Move nodes
      if (!reduced) {
        for (const n of nodes) {
          n.x += n.vx * dt; n.y += n.vy * dt;
          if (n.x < -20) n.x = W + 20; else if (n.x > W + 20) n.x = -20;
          if (n.y < -20) n.y = H + 20; else if (n.y > H + 20) n.y = -20;
        }
      }

      // Faint mesh
      const D = 130, D2 = D * D;
      ctx.lineWidth = 0.6;
      for (let i = 0; i < nodes.length; i++) {
        const a = nodes[i];
        for (let j = i + 1; j < nodes.length; j++) {
          const b = nodes[j];
          const dx = a.x - b.x, dy = a.y - b.y, d2 = dx * dx + dy * dy;
          if (d2 < D2) {
            ctx.strokeStyle = `rgba(120,190,255,${(1 - d2 / D2) * 0.11})`;
            ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
          }
        }
      }

      // Supplier → buyer arcs
      for (let i = links.length - 1; i >= 0; i--) {
        const l = links[i];
        if (!reduced) l.t += dt / 1000;
        const grow = Math.min(1, l.t / 1.8);
        const fade = l.t > l.life - 1.6 ? Math.max(0, (l.life - l.t) / 1.6) : 1;
        if (l.t >= l.life) { l.a.links--; l.b.links--; links.splice(i, 1); continue; }
        const [cx, cy] = ctrl(l);
        const ease = 1 - Math.pow(1 - grow, 3);

        // Draw the partial curve by sampling
        const steps = 28;
        const n = Math.max(1, Math.round(steps * ease));
        const grad = ctx.createLinearGradient(l.a.x, l.a.y, l.b.x, l.b.y);
        grad.addColorStop(0, `rgba(${AMBER},${0.85 * fade})`);
        grad.addColorStop(1, `rgba(${CYAN},${0.85 * fade})`);
        ctx.beginPath();
        ctx.moveTo(l.a.x, l.a.y);
        for (let s = 1; s <= n; s++) {
          const [px, py] = qpt(l.a.x, l.a.y, cx, cy, l.b.x, l.b.y, (s / steps));
          ctx.lineTo(px, py);
        }
        ctx.strokeStyle = grad;
        ctx.lineWidth = 3.5; ctx.globalAlpha = 0.16; ctx.stroke();
        ctx.lineWidth = 1.2; ctx.globalAlpha = 1; ctx.stroke();

        // Travelling pulse once connected
        if (grow >= 1 && !reduced) {
          const pt = ((l.t - 1.8) / 2.4) % 1;
          const [px, py] = qpt(l.a.x, l.a.y, cx, cy, l.b.x, l.b.y, pt);
          ctx.globalAlpha = fade;
          ctx.drawImage(pt < 0.5 ? glowA : glowC, px - 9, py - 9, 18, 18);
          ctx.globalAlpha = 1;
        }
        // Connection flash at the buyer end
        if (grow >= 1) {
          const k = Math.max(0, 1 - (l.t - 1.8) / 1.2);
          if (k > 0 || reduced) {
            const s = reduced ? 22 : 22 + 30 * (1 - k);
            ctx.globalAlpha = (reduced ? 0.5 : k * 0.9) * fade;
            ctx.drawImage(glowC, l.b.x - s / 2, l.b.y - s / 2, s, s);
            ctx.globalAlpha = 1;
          }
        }
      }

      // Nodes
      for (const n of nodes) {
        const tw = reduced ? 1 : 0.75 + 0.25 * Math.sin(now / 1400 + n.phase);
        const active = n.links > 0;
        const g = n.supplier ? glowA : glowC;
        const s = (active ? 16 : 10) * n.r * tw;
        ctx.globalAlpha = active ? 0.95 : 0.55;
        ctx.drawImage(g, n.x - s / 2, n.y - s / 2, s, s);
        ctx.globalAlpha = 1;
        ctx.fillStyle = n.supplier ? `rgba(${AMBER},0.95)` : `rgba(${CYAN},0.9)`;
        ctx.beginPath(); ctx.arc(n.x, n.y, n.r * 0.75, 0, Math.PI * 2); ctx.fill();
      }
    }

    function frame(now) {
      raf = 0;
      const dt = Math.min(64, now - (last || now));
      last = now;
      spawnTimer -= dt;
      if (spawnTimer <= 0 && links.length < Math.max(4, Math.round(nodes.length / 7))) {
        spawnLink();
        spawnTimer = rand(900, 1700);
      }
      draw(dt, now);
      if (visible && !document.hidden && !reduced) raf = requestAnimationFrame(frame);
    }
    const start = () => { if (!raf && !reduced) { last = 0; raf = requestAnimationFrame(frame); } };
    const stop = () => { if (raf) cancelAnimationFrame(raf); raf = 0; };

    resize();
    if (reduced) draw(0, 0); else start();

    let rt;
    window.addEventListener('resize', () => {
      clearTimeout(rt);
      rt = setTimeout(() => { resize(); if (reduced) draw(0, 0); }, 150);
    });
    if ('IntersectionObserver' in window) {
      new IntersectionObserver(([en]) => { visible = en.isIntersecting; visible ? start() : stop(); }).observe(canvas);
    }
    document.addEventListener('visibilitychange', () => (document.hidden ? stop() : start()));
    reduceMQ.addEventListener('change', (e) => {
      reduced = e.matches;
      if (reduced) { stop(); resize(); draw(0, 0); } else { resize(); start(); }
    });
  }
})();
