/* Truwio - page behaviour. No dependencies.
   On the home page this also runs the journey: it turns the native scroll position into
   a camera position for the 3D galaxy (window.truwioJourney), choreographs chapter content
   and loads the galaxy module. The Privacy Policy page only uses the shared parts. */
(() => {
  'use strict';

  const doc = document.documentElement;
  doc.classList.add('js');
  const body = document.body;
  const reduceMQ = window.matchMedia('(prefers-reduced-motion: reduce)');
  const finePointer = window.matchMedia('(pointer: fine)').matches;
  const isJourney = body.classList.contains('journey');
  const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
  const smooth = (t) => t * t * (3 - 2 * t);

  /* ---------- Shared state read by the galaxy every frame ---------- */
  const state = (window.truwioJourney = {
    k: 0,               // camera key: chapter i spans 2i (arrive) → 2i+1 (leave) → 2i+2 (next arrive)
    chapter: 0,
    local: [],          // reading progress within each chapter, 0-1
    focus: null,        // highlighted service in the Connection chapter
    mouse: { x: 0, y: 0 },
    reduced: reduceMQ.matches,
    jump: null,         // set when navigation jumps far; the galaxy glides into the destination
    success: 0,         // timestamp of a delivered contact message
    intro: false,
    mobile: window.matchMedia('(max-width: 900px)').matches,
  });
  reduceMQ.addEventListener('change', (e) => { state.reduced = e.matches; });

  /* ---------- Header ---------- */
  const header = document.querySelector('[data-header]');
  const onScrollHeader = () => header && header.classList.toggle('is-scrolled', window.scrollY > 24);
  onScrollHeader();
  window.addEventListener('scroll', onScrollHeader, { passive: true });

  /* ---------- Mobile nav ---------- */
  const toggle = document.querySelector('[data-nav-toggle]');
  const menu = document.querySelector('[data-nav-menu]');
  let setMenu = () => {};
  if (toggle && menu) {
    const label = toggle.querySelector('[data-nav-label]');
    setMenu = (open) => {
      toggle.setAttribute('aria-expanded', String(open));
      menu.classList.toggle('is-open', open);
      header.classList.toggle('menu-open', open);
      if (label) label.textContent = open ? toggle.dataset.labelClose : toggle.dataset.labelOpen;
    };
    toggle.addEventListener('click', () => setMenu(toggle.getAttribute('aria-expanded') !== 'true'));
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && toggle.getAttribute('aria-expanded') === 'true') { setMenu(false); toggle.focus(); }
    });
    window.matchMedia('(min-width: 1081px)').addEventListener('change', (e) => { if (e.matches) setMenu(false); });
  }

  /* ---------- Language switch: keep the chapter, fade between pages ---------- */
  document.querySelectorAll('[data-lang-switch]').forEach((a) => {
    a.addEventListener('click', (e) => {
      if (e.metaKey || e.ctrlKey || e.shiftKey || e.button) return;
      const hash = location.hash && location.hash.length > 1 ? location.hash : '';
      const href = a.href.split('#')[0] + hash;
      if (state.reduced) { a.href = href; return; }
      e.preventDefault();
      body.classList.add('page-leave');
      setTimeout(() => { location.href = href; }, 220);
    });
  });
  window.addEventListener('pageshow', () => body.classList.remove('page-leave'));

  /* ---------- Contact role pre-selection ---------- */
  document.querySelectorAll('[data-role-link]').forEach((a) => {
    a.addEventListener('click', () => {
      const radio = document.querySelector(`input[name="role"][value="${a.dataset.roleLink}"]`);
      if (radio) radio.checked = true;
    });
  });

  /* ---------- Contact form ---------- */
  const form = document.getElementById('contact-form');
  if (form) initForm(form);

  if (isJourney) initJourney();

  /* ======================================================================
     Journey
     ====================================================================== */
  function initJourney() {
    const chapters = [...document.querySelectorAll('.chapter')];
    const N = chapters.length;
    const railLinks = [...document.querySelectorAll('[data-rail]')];
    const rail = document.querySelector('.chapter-rail');
    const navLinks = [...document.querySelectorAll('.nav-menu a[href^="#"]:not(.btn)')];
    const steps = [...document.querySelectorAll('[data-step]')];
    const stepsList = document.querySelector('[data-steps]');
    const markets = [...document.querySelectorAll('[data-market]')];
    // Chapters split into scenes (data-beats): each scene holds while the camera rests on its key.
    // Must match keyIndex() in galaxy.js: HOLD of the reading range per scene, the rest is camera moves.
    const HOLD = 0.22;
    const beatInfo = (n) => { const move = (1 - n * HOLD) / (n - 1); return { L: HOLD + move, move }; };
    const beatAt = (local, n) => {
      const { L, move } = beatInfo(n);
      const j = Math.min(n - 1, Math.floor(local / L));
      const f = (local - j * L - HOLD) / move;
      return Math.min(n - 1, j + (f > 0.5 ? 1 : 0));
    };
    const beatHome = (j, n) => j * beatInfo(n).L + HOLD / 2;
    const beatChapters = chapters.map((ch) => (ch.dataset.beats ? { n: +ch.dataset.beats, beats: [...ch.querySelectorAll('[data-beat]')] } : null));
    const flash = document.querySelector('.warp-flash');
    state.local = new Array(N).fill(0);

    /* Intro: the logo forms first (animation only; content is in the page from the start). */
    if (!state.reduced && window.scrollY < 10 && !location.hash) {
      doc.classList.add('intro-play');
      state.intro = true;
      setTimeout(() => doc.classList.remove('intro-play'), 4200);
    }

    /* Split headings into words for masked reveals. Elements (like the gradient phrase) stay whole. */
    document.querySelectorAll('[data-split]').forEach((el) => {
      let i = 0;
      const wrap = (node) => {
        const w = document.createElement('span'); w.className = 'w';
        const wi = document.createElement('span'); wi.className = 'wi'; wi.style.setProperty('--i', i++);
        wi.appendChild(node); w.appendChild(wi); return w;
      };
      [...el.childNodes].forEach((node) => {
        if (node.nodeType === 3) {
          const frag = document.createDocumentFragment();
          node.textContent.split(/(\s+)/).forEach((part) => {
            if (!part) return;
            frag.appendChild(/^\s+$/.test(part) ? document.createTextNode(part) : wrap(document.createTextNode(part)));
          });
          el.replaceChild(frag, node);
        } else {
          el.replaceChild(wrap(node.cloneNode(true)), node);
        }
      });
    });
    chapters.forEach((ch) => ch.querySelectorAll('[data-rise]').forEach((el, i) => el.style.setProperty('--r', i)));

    /* ---------- Journey controller: the rail is a draggable timeline ----------
       One source of truth: the scroll position. Dragging, clicking the track and the keyboard
       only ever set the scroll position (via the exact inverse of the scroll → camera mapping);
       the camera, trail, content, labels and this indicator all follow from it in update(). */
    const KEND = 2 * (N - 1);                       // camera key of the last chapter's arrival = 100%
    const thumb = rail && rail.querySelector('.rail-thumb');
    const track = rail && rail.querySelector('.rail-track');
    const hit = rail && rail.querySelector('.rail-hit');
    const tipLabel = rail && rail.querySelector('.tip-label');
    const tipPct = rail && rail.querySelector('.tip-pct');
    const railTexts = railLinks.map((a) => a.querySelector('.rail-label').textContent.trim());
    let R = { y0: 0, h: 1, dots: [] };          // track geometry (dot centres), in rail coordinates
    let lastP = -1, lastTipChapter = -1;
    const invSmooth = (y) => 0.5 - Math.sin(Math.asin(1 - 2 * clamp(y)) / 3);
    // Exact inverse of update(): camera key → scroll position.
    const scrollForK = (k) => {
      k = clamp(k, 0, KEND);
      const i = Math.min(N - 1, Math.floor(k / 2)); const r = k - 2 * i; const m = M[i];
      if (r <= 1 || i === N - 1) return m.top + Math.min(r, 1) * (m.readEnd - m.top);
      return m.readEnd + invSmooth(r - 1) * (m.next - m.readEnd);
    };
    const measureRail = () => {
      if (!rail || !track) return;
      const rr = rail.getBoundingClientRect();
      const dots = railLinks.map((a) => { const d = a.querySelector('.rail-dot').getBoundingClientRect(); return d.top + d.height / 2 - rr.top; });
      R = { y0: dots[0], h: Math.max(1, dots[dots.length - 1] - dots[0]), dots };
      track.style.top = `${R.y0}px`; track.style.height = `${R.h}px`; track.style.bottom = 'auto';
      hit.style.top = `${R.y0 - 16}px`; hit.style.height = `${R.h + 32}px`;
      thumb.style.top = `${R.y0}px`;
      lastP = -1;
    };
    function renderRail(k, current) {
      if (!rail) return;
      const P = clamp(k / KEND);
      if (Math.abs(P - lastP) > 0.0004) {
        lastP = P;
        rail.style.setProperty('--journey', P.toFixed(4));
        if (thumb) thumb.style.transform = `translate3d(0, ${(P * R.h).toFixed(2)}px, 0)`;
        // Dots swell as the indicator passes them.
        railLinks.forEach((a, j) => a.style.setProperty('--near', clamp(1 - Math.abs(P * (N - 1) - j)).toFixed(3)));
        const pct = Math.round(P * 100);
        if (thumb) {
          thumb.setAttribute('aria-valuenow', pct);
          thumb.setAttribute('aria-valuetext', `${railTexts[current]}, ${pct}%`);
        }
        if (tipPct) tipPct.textContent = `${pct}%`;
      }
      if (tipLabel && current !== lastTipChapter) { lastTipChapter = current; tipLabel.textContent = railTexts[current]; }
      if (current !== lastChapter) {
        lastChapter = current;
        railLinks.forEach((a, j) => {
          a.classList.toggle('is-past', j < current);
          if (j === current) a.setAttribute('aria-current', 'step'); else a.removeAttribute('aria-current');
        });
        const id = chapters[current].id;
        navLinks.forEach((a) => {
          const target = a.getAttribute('href').slice(1);
          if (target === id) a.setAttribute('aria-current', 'true'); else a.removeAttribute('aria-current');
        });
      }
    }
    // Move the journey to progress P (0–1). Scroll is set instantly; update() does the rest.
    const seek = (P, { far = false } = {}) => {
      const k = clamp(P) * KEND;
      if (far && !state.reduced && Math.abs(k - state.k) > 4 && flash) {
        flash.classList.remove('is-on'); void flash.offsetWidth; flash.classList.add('is-on');
        state.jump = { k, instant: false };
      }
      window.scrollTo({ top: scrollForK(k), behavior: 'instant' });
      update();
    };
    if (rail && thumb) {
      const progressAt = (clientY) => clamp((clientY - rail.getBoundingClientRect().top - R.y0) / R.h);
      let drag = null, suppressUntil = 0;
      const suppressClick = () => { suppressUntil = performance.now() + 500; };
      const begin = () => {
        drag.active = true;
        rail.classList.add('is-dragging'); doc.classList.add('rail-dragging');
        state.dragging = true;
      };
      const end = (e) => {
        if (!drag) return;
        if (drag.active) { rail.classList.remove('is-dragging'); doc.classList.remove('rail-dragging'); }
        else if (drag.dot >= 0 && e && e.type === 'pointerup') {
          // A press on a dot without dragging is a dot click, whichever element was on top
          // (the indicator can sit over a dot). Navigate like the link would.
          suppressClick();
          go(railLinks[drag.dot].getAttribute('href'));
        }
        state.dragging = false;
        drag = null;
      };
      rail.addEventListener('pointerdown', (e) => {
        if (e.button > 0 || drag) return;
        e.preventDefault();                          // no text selection, no native drag or scroll
        try { rail.setPointerCapture(e.pointerId); } catch (_) {}
        suppressClick();                             // dot clicks are handled below, not by the link
        const y = e.clientY - rail.getBoundingClientRect().top;
        let dot = -1;
        R.dots.forEach((dy, i) => { if (Math.abs(y - dy) < 10) dot = i; });
        const onThumb = !!e.target.closest('.rail-thumb');
        const thumbY = R.y0 + clamp(state.k / KEND) * R.h;
        // Pressing the indicator grabs it, unless it merely overlaps a different dot that was aimed at.
        if (onThumb && (dot < 0 || Math.abs(R.dots[dot] - thumbY) < 4)) dot = -1;
        drag = { id: e.pointerId, y0: e.clientY, active: false, dot };
        if (dot >= 0) return;                        // a dot: navigate on release, or drag if it moves
        begin();
        if (!onThumb) seek(progressAt(e.clientY), { far: true });   // clicking the track jumps straight there
        thumb.focus({ preventScroll: true });
      });
      rail.addEventListener('pointermove', (e) => {
        if (!drag || e.pointerId !== drag.id) return;
        if (!drag.active) {
          if (Math.abs(e.clientY - drag.y0) < 5) return;
          begin();
        }
        seek(progressAt(e.clientY));
      });
      ['pointerup', 'pointercancel'].forEach((t) => rail.addEventListener(t, (e) => { if (drag && e.pointerId === drag.id) end(e); }));
      // Capture moving from a child (e.g. touch's automatic capture on the indicator) to the rail is not an end.
      rail.addEventListener('lostpointercapture', (e) => { if (drag && e.pointerId === drag.id && e.target === rail) end(e); });
      window.addEventListener('blur', () => end());
      // Block the native link click after a scrub or a handled dot press (keyboard Enter is never blocked).
      rail.addEventListener('click', (e) => { if (e.detail > 0 && performance.now() < suppressUntil) { e.preventDefault(); e.stopPropagation(); } }, true);
      // Keyboard: arrows move in small steps, PageUp/PageDown by chapter, Home/End to the ends.
      thumb.addEventListener('keydown', (e) => {
        const P = clamp(state.k / KEND), step = 1 / (8 * (N - 1)), seg = N - 1;
        let to = null;
        if (e.key === 'ArrowDown' || e.key === 'ArrowRight') to = P + step;
        else if (e.key === 'ArrowUp' || e.key === 'ArrowLeft') to = P - step;
        else if (e.key === 'PageDown') to = (Math.floor(P * seg + 1e-3) + 1) / seg;
        else if (e.key === 'PageUp') to = (Math.ceil(P * seg - 1e-3) - 1) / seg;
        else if (e.key === 'Home') to = 0;
        else if (e.key === 'End') to = 1;
        if (to === null) return;
        e.preventDefault();
        seek(to, { far: e.key === 'Home' || e.key === 'End' });
      });
      measureRail();
      window.addEventListener('resize', measureRail);
      if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => { measureRail(); update(); });
    }

    /* ---------- Measuring ---------- */
    let vh = window.innerHeight;
    let M = []; // { top, readEnd, next }
    const measure = () => {
      vh = window.innerHeight;
      state.mobile = window.innerWidth <= 900;
      M = chapters.map((ch) => {
        const stage = ch.querySelector('.stage');
        const dwell = parseFloat(ch.dataset.dwell || '0') * vh * (state.mobile ? 0.7 : 1);
        ch.style.setProperty('--dwell', `${dwell}px`);
        const overflow = Math.max(0, stage.offsetHeight - vh);
        stage.style.setProperty('--stick', `${-overflow}px`);
        return { el: ch, stage, dwell, overflow };
      });
      M.forEach((m, i) => {
        m.top = m.el.getBoundingClientRect().top + window.scrollY;
        m.readEnd = m.top + m.overflow + m.dwell;
      });
      M.forEach((m, i) => { m.next = i < N - 1 ? M[i + 1].top : m.readEnd + vh; });
      update();
    };

    /* ---------- Scroll → camera and choreography ---------- */
    let lastChapter = -1;
    const update = () => {
      if (!M.length) return;
      const s = window.scrollY;
      let i = 0;
      for (let j = 0; j < N; j++) if (s >= M[j].top - 1) i = j;
      const m = M[i];
      let k, current = i;
      if (s <= m.readEnd || i === N - 1) {
        const local = clamp((s - m.top) / Math.max(1, m.readEnd - m.top));
        k = 2 * i + (i === N - 1 && m.readEnd <= m.top ? 1 : local);
      } else {
        const u = clamp((s - m.readEnd) / Math.max(1, m.next - m.readEnd));
        k = 2 * i + 1 + smooth(u);
        if (u > 0.55) current = i + 1;
      }
      state.k = k;
      state.chapter = current;

      M.forEach((c, j) => {
        state.local[j] = clamp((s - c.top) / Math.max(1, c.readEnd - c.top));
        const exit = j === N - 1 ? 0 : clamp((s - c.readEnd) / (0.5 * vh));
        const content = c.stage.firstElementChild;
        if (content) content.style.setProperty('--exit', state.reduced ? Math.min(exit * 2, 1) : exit);
        const active = s >= c.top - 0.62 * vh && s <= c.next - 0.15 * vh;
        c.el.classList.toggle('is-active', active);
      });

      // Discovery steps and market rings unfold with reading progress.
      const on = (p) => [0.02, 0.27, 0.52, 0.77].filter((t) => p >= t).length;
      const sOn = state.reduced ? 4 : on(state.local[1]);
      steps.forEach((el, j) => el.classList.toggle('is-on', j < sOn));
      if (stepsList) stepsList.style.setProperty('--steps', Math.max(0, (sOn - 1) / 3));
      const mOn = state.reduced ? 4 : on(state.local[4]);
      markets.forEach((el, j) => el.classList.toggle('is-on', j < mOn));
      beatChapters.forEach((b, j) => {
        if (!b) return;
        const shown = beatAt(state.local[j], b.n);
        b.beats.forEach((el, i) => el.classList.toggle('is-shown', i === shown));
      });

      // Rail + nav
      renderRail(k, current);
      if (current !== lastChapter) {
        lastChapter = current;
        railLinks.forEach((a, j) => {
          a.classList.toggle('is-past', j < current);
          if (j === current) a.setAttribute('aria-current', 'step'); else a.removeAttribute('aria-current');
        });
        const id = chapters[current].id;
        navLinks.forEach((a) => {
          const target = a.getAttribute('href').slice(1);
          if (target === id) a.setAttribute('aria-current', 'true'); else a.removeAttribute('aria-current');
        });
      }
    };

    let ticking = false;
    window.addEventListener('scroll', () => {
      if (!ticking) { ticking = true; requestAnimationFrame(() => { ticking = false; update(); }); }
    }, { passive: true });
    let rt;
    window.addEventListener('resize', () => { clearTimeout(rt); rt = setTimeout(measure, 120); });
    if ('ResizeObserver' in window) {
      const ro = new ResizeObserver(() => { clearTimeout(rt); rt = setTimeout(measure, 60); });
      chapters.forEach((ch) => ro.observe(ch.querySelector('.stage')));
    }
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(measure);
    measure();

    /* ---------- Navigation: short controlled transitions ---------- */
    const chapterOf = (el) => chapters.indexOf(el.closest('.chapter'));
    const scrollTargetFor = (el) => {
      const ci = chapterOf(el);
      if (ci < 0) return { top: el.getBoundingClientRect().top + window.scrollY - 90, ci: N - 1 };
      const m = M[ci];
      if (el === m.el) return { top: m.top, ci };
      // An element inside a chapter: place it under the header while the stage is pinned.
      const beat = el.closest('[data-beat]');
      if (beat && beatChapters[ci] && !state.mobile) {
        return { top: m.top + beatHome(+beat.dataset.beat, beatChapters[ci].n) * (m.readEnd - m.top), ci };
      }
      const inStage = el.getBoundingClientRect().top - m.stage.getBoundingClientRect().top;
      const top = clamp(m.top + Math.max(0, inStage - 100) * (m.overflow > 0 ? 1 : 0), m.top, m.readEnd);
      return { top, ci };
    };
    const go = (hash, { push = true, instant = false } = {}) => {
      const el = hash && hash.length > 1 ? document.getElementById(decodeURIComponent(hash.slice(1))) : null;
      if (!el) return false;
      const { top, ci } = scrollTargetFor(el);
      const far = Math.abs(ci - state.chapter) >= 2;
      if (instant || state.reduced || far) {
        if (far && !instant && !state.reduced && flash) {
          flash.classList.remove('is-on'); void flash.offsetWidth; flash.classList.add('is-on');
        }
        window.scrollTo({ top, behavior: 'instant' });
        state.jump = { k: 2 * ci + (top > M[ci].top + 2 ? state.local[ci] : 0), instant: instant || state.reduced };
      } else {
        window.scrollTo({ top, behavior: 'smooth' });
      }
      if (push) history.pushState(null, '', hash);
      const focusEl = el.matches('[tabindex]') ? el : el.querySelector('[tabindex="-1"]');
      if (focusEl) focusEl.focus({ preventScroll: true });
      return true;
    };
    document.addEventListener('click', (e) => {
      const a = e.target.closest('a[href^="#"]');
      if (!a || e.metaKey || e.ctrlKey || e.shiftKey) return;
      const hash = a.getAttribute('href');
      if (hash === '#main') return;
      if (go(hash)) { e.preventDefault(); setMenu(false); }
    });
    window.addEventListener('popstate', () => go(location.hash || '#top', { push: false, instant: true }));
    if (location.hash) {
      if ('scrollRestoration' in history) history.scrollRestoration = 'manual';
      requestAnimationFrame(() => go(location.hash, { push: false, instant: true }));
    }

    /* ---------- Keyboard focus inside a resting scene brings that scene forward ---------- */
    beatChapters.forEach((b, ci) => {
      if (!b) return;
      chapters[ci].addEventListener('focusin', (e) => {
        const beat = e.target.closest('[data-beat]');
        if (!beat || beat.classList.contains('is-shown') || state.mobile) return;
        const m = M[ci];
        window.scrollTo({ top: m.top + beatHome(+beat.dataset.beat, b.n) * (m.readEnd - m.top), behavior: 'instant' });
      });
    });

    /* ---------- Service highlights → constellation ---------- */
    document.querySelectorAll('[data-focus]').forEach((li) => {
      const on = () => { state.focus = li.dataset.focus; li.classList.add('is-lit'); };
      const off = () => { if (state.focus === li.dataset.focus) state.focus = null; li.classList.remove('is-lit'); };
      li.addEventListener('pointerenter', on); li.addEventListener('pointerleave', off);
      li.addEventListener('focus', on); li.addEventListener('blur', off);
    });

    /* ---------- Pointer: camera parallax + magnetic buttons ---------- */
    window.addEventListener('pointermove', (e) => {
      state.mouse.x = (e.clientX / window.innerWidth) * 2 - 1;
      state.mouse.y = -((e.clientY / window.innerHeight) * 2 - 1);
    }, { passive: true });
    if (finePointer) {
      document.querySelectorAll('[data-magnetic]').forEach((btn) => {
        btn.addEventListener('pointermove', (e) => {
          if (state.reduced) return;
          const r = btn.getBoundingClientRect();
          const dx = e.clientX - (r.left + r.width / 2), dy = e.clientY - (r.top + r.height / 2);
          btn.style.transform = `translate(${dx * 0.18}px, ${dy * 0.3}px)`;
        });
        btn.addEventListener('pointerleave', () => { btn.style.transform = ''; });
      });
    }

    /* ---------- Load the galaxy ---------- */
    const canvas = document.getElementById('galaxy');
    const gl = (() => {
      try { const c = document.createElement('canvas'); return !!(c.getContext('webgl2') || c.getContext('webgl')); } catch (_) { return false; }
    })();
    if (!gl || !canvas) { doc.classList.add('no-webgl'); return; }
    const src = new URL(body.dataset.galaxy, location.href).href;
    import(src)
      .then((mod) => mod.start({ canvas, state, globeUrl: new URL(body.dataset.globe, location.href).href }))
      .then(() => { canvas.classList.add('is-ready'); doc.classList.add('galaxy-ready'); })
      .catch((err) => { console.warn('Galaxy unavailable:', err); doc.classList.add('no-webgl'); });
  }

  /* ======================================================================
     Contact form
     ====================================================================== */
  async function initForm(form) {
    let S = {};
    try {
      const res = await fetch(body.dataset.strings, { cache: 'force-cache' });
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
      const v = key !== 'role' && f.el.value !== undefined ? f.el.value : '';
      const ok = f.test(v);
      setErr(key, !ok);
      return ok;
    };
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
        if (email) {
          const lines = [
            `${S.name || 'Name'}: ${data.get('name')}`,
            `${S.company || 'Company'}: ${data.get('company') || '-'}`,
            `${S.email || 'Email'}: ${data.get('email')}`,
            `${S.role || 'Role'} ${data.get('role') === 'buyer' ? S.roleBuyer : S.roleSupplier}`,
            '', data.get('message'),
          ].join('\n');
          status.textContent = S.notConnected || '';
          window.location.href = `mailto:${email}?subject=${encodeURIComponent(S.mailSubject || 'Enquiry')}&body=${encodeURIComponent(lines)}`;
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
        // Only a delivered message completes the connection in the galaxy.
        state.success = performance.now();
        window.dispatchEvent(new CustomEvent('truwio:connected'));
      } catch (_) {
        status.textContent = S.error || 'Error';
        status.classList.add('bad');
      } finally {
        submit.disabled = false;
        submit.innerHTML = label;
      }
    });
  }
})();
