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
  // Layout classes shared with the CSS and the galaxy: "stacked" = portrait screens up to tablet size
  // (3D above, text below); "short" = phones in landscape. Both stack chapter 02's scenes.
  const STACKED_MQ = window.matchMedia('(max-aspect-ratio: 1/1) and (max-width: 1200px)');
  const SHORT_MQ = window.matchMedia('(max-height: 520px) and (min-aspect-ratio: 1/1)');
  const isStacked = () => STACKED_MQ.matches || SHORT_MQ.matches;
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
    mobile: isStacked(),
    stackBeats: SHORT_MQ.matches, // phones in landscape show chapter 02's scenes one below another
    calm: false,        // phones and tablets: the 3D is background only (slower moves, lighter rendering)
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
    // Fetch the other language's page as soon as the pointer or focus reaches the switch, so it opens instantly.
    const prefetch = () => {
      const l = document.createElement('link');
      l.rel = 'prefetch'; l.href = a.href.split('#')[0];
      document.head.appendChild(l);
    };
    a.addEventListener('pointerenter', prefetch, { once: true });
    a.addEventListener('focus', prefetch, { once: true });
    a.addEventListener('touchstart', prefetch, { once: true, passive: true });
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
  // "I'm a buyer", "Discuss your product" and the like answer the form's first question for the visitor.
  document.querySelectorAll('[data-role-link]').forEach((a) => {
    a.addEventListener('click', () => {
      const radio = document.querySelector(`input[name="role"][value="${a.dataset.roleLink}"]`);
      if (radio) { radio.checked = true; window.dispatchEvent(new CustomEvent('truwio:role', { detail: a.dataset.roleLink })); }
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
    const navLinks = [...document.querySelectorAll('.nav-menu a[href^="#"]')]; // includes the "Get in touch" button, so Contact is marked too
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
    // Phones also split a few long chapters into scenes (data-phone-beats) so each scene fits the screen.
    const PHONE_MQ = window.matchMedia('(max-aspect-ratio: 1/1) and (max-width: 700px)');
    // Phones and tablets (touch screens up to tablet width) use flow mode, see below.
    const FLOW_MQ = window.matchMedia('(max-width: 1200px) and (pointer: coarse)');
    let beatChapters = [];
    const computeBeats = () => {
      beatChapters = chapters.map((ch) => {
        const n = +(ch.dataset.beats || (PHONE_MQ.matches && ch.dataset.phoneBeats) || 0);
        return n ? { n, beats: [...ch.querySelectorAll('[data-beat]')] } : null;
      });
    };
    computeBeats();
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

    /* ---------- Measuring ---------- */
    // Screen height without the phone's address bar (100svh). Mobile browsers resize the window
    // every time the address bar slides in or out while scrolling; measuring with this stable
    // height keeps chapters from jumping, and those resizes are ignored below.
    const vhProbe = document.createElement('div');
    vhProbe.setAttribute('aria-hidden', 'true');
    vhProbe.style.cssText = 'position:fixed;top:0;left:0;width:0;height:100vh;height:100svh;visibility:hidden;pointer-events:none';
    body.appendChild(vhProbe);
    const viewH = () => vhProbe.offsetHeight || window.innerHeight;
    let vh = viewH(), lastW = window.innerWidth;
    let M = []; // { top, readEnd, next }
    const measure = () => {
      if (FLOW_MQ.matches !== flow) setFlow(FLOW_MQ.matches);
      if (flow) { flowMeasure(); return; }
      vh = viewH(); lastW = window.innerWidth;
      state.mobile = isStacked();
      state.stackBeats = SHORT_MQ.matches;
      computeBeats();
      M = chapters.map((ch) => {
        const stage = ch.querySelector('.stage');
        const phoneDwell = PHONE_MQ.matches && ch.dataset.phoneDwell;
        const dwell = (phoneDwell ? parseFloat(phoneDwell) : parseFloat(ch.dataset.dwell || '0') * (state.mobile && !ch.dataset.beats ? 0.7 : 1)) * vh;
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
    let lastChapter = -1, lastNav = null, lastSteps = -1, lastMarkets = -1;
    // Which top-menu item is active. Usually the chapter's own id, but a chapter made of scenes
    // (02: suppliers, buyers, results) shares one cinematic chapter between two menu items, so each
    // scene names its menu item in data-nav: the scene on screen (or, on phones where the scenes
    // are stacked, the scene at the middle of the screen) decides.
    const navKeyFor = (ci) => {
      const b = beatChapters[ci];
      if (!b) return chapters[ci].id;
      let beat = b.beats[beatAt(state.local[ci], b.n)];
      if (state.stackBeats) b.beats.forEach((el) => { if (el.getBoundingClientRect().top < vh * 0.5) beat = el; });
      return (beat && beat.dataset.nav) || chapters[ci].id;
    };
    const update = () => {
      if (flow) { flowUpdate(); return; }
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
        // Only touch the page when a value changes: most frames change nothing, and writing
        // styles on every scroll frame is what makes text stutter on phones.
        const ex = Math.round((state.reduced ? Math.min(exit * 2, 1) : exit) * 1000) / 1000;
        if (ex !== c.ex) {
          c.ex = ex;
          const content = c.stage.firstElementChild;
          if (content) content.style.setProperty('--exit', ex);
          c.stage.style.setProperty('--exit', ex);
        }
        const active = s >= c.top - 0.62 * vh && s <= c.next - 0.15 * vh;
        if (active !== c.active) { c.active = active; c.el.classList.toggle('is-active', active); }
      });

      // Discovery steps and market rings unfold with reading progress.
      const on = (p) => [0.02, 0.27, 0.52, 0.77].filter((t) => p >= t).length;
      const sOn = state.reduced ? 4 : on(state.local[1]);
      if (sOn !== lastSteps) {
        lastSteps = sOn;
        steps.forEach((el, j) => el.classList.toggle('is-on', j < sOn));
        if (stepsList) stepsList.style.setProperty('--steps', Math.max(0, (sOn - 1) / 3));
      }
      const mOn = state.reduced ? 4 : on(state.local[4]);
      if (mOn !== lastMarkets) { lastMarkets = mOn; markets.forEach((el, j) => el.classList.toggle('is-on', j < mOn)); }
      beatChapters.forEach((b, j) => {
        if (!b) return;
        const shown = beatAt(state.local[j], b.n);
        if (shown === b.shown) return;
        b.shown = shown;
        b.beats.forEach((el, i) => el.classList.toggle('is-shown', i === shown));
      });

      // Rail + nav
      if (rail) rail.style.setProperty('--journey', (k / (2 * N - 1)).toFixed(4));
      if (current !== lastChapter) {
        lastChapter = current;
        railLinks.forEach((a, j) => {
          a.classList.toggle('is-past', j < current);
          if (j === current) a.setAttribute('aria-current', 'step'); else a.removeAttribute('aria-current');
        });
      }
      const navKey = navKeyFor(current);
      if (navKey !== lastNav) {
        lastNav = navKey;
        navLinks.forEach((a) => {
          if (a.getAttribute('href').slice(1) === navKey) a.setAttribute('aria-current', 'true'); else a.removeAttribute('aria-current');
        });
      }
    };

    /* ---------- Flow mode (phones and tablets) ----------
       The page scrolls like an ordinary website: every chapter is laid out one after another at its
       natural height, all scenes and steps are shown, and nothing on the page is driven by the scroll
       position. The 3D galaxy stays in the background, calmer and dimmer, and glides to the scene of the
       chapter being read. */
    let flow = false;
    const allOn = () => {
      chapters.forEach((ch) => ch.classList.add('is-active'));
      beatChapters.forEach((b) => { if (b) { b.shown = -1; b.beats.forEach((el) => el.classList.add('is-shown')); } });
      steps.forEach((el) => el.classList.add('is-on'));
      if (stepsList) stepsList.style.setProperty('--steps', 1);
      markets.forEach((el) => el.classList.add('is-on'));
      lastSteps = 4; lastMarkets = 4;
    };
    const setFlow = (on) => {
      flow = on;
      state.calm = on;
      doc.classList.toggle('flow', on);
      if (on) {
        doc.classList.remove('intro-play');
        chapters.forEach((ch) => { ch.style.removeProperty('--dwell'); });
        M.forEach((c) => { c.ex = 0; c.active = undefined; const content = c.stage.firstElementChild; if (content) content.style.removeProperty('--exit'); c.stage.style.removeProperty('--exit'); c.stage.style.removeProperty('--stick'); });
      } else {
        // Back to the journey (e.g. a tablet docked to a mouse): the journey sets everything again.
        beatChapters.forEach((b) => { if (b) b.shown = undefined; });
        lastSteps = -1; lastMarkets = -1;
      }
      lastChapter = -1; lastNav = null;
    };
    let beatTops = [], flowNav = null;
    const flowMeasure = () => {
      vh = viewH(); lastW = window.innerWidth;
      state.mobile = isStacked(); state.stackBeats = true;
      computeBeats();
      allOn();
      M = chapters.map((ch) => ({ el: ch, stage: ch.querySelector('.stage'), top: ch.getBoundingClientRect().top + window.scrollY }));
      // Page positions of the scenes, read once here so scrolling itself never measures the layout
      beatTops = beatChapters.map((b) => (b ? b.beats.map((el) => el.getBoundingClientRect().top + window.scrollY) : null));
      flowUpdate();
    };
    const flowUpdate = () => {
      if (!M.length) return;
      // The chapter being read: the last one whose top has passed 40% of the screen.
      const probe = window.scrollY + vh * 0.4;
      let ci = 0;
      for (let j = 0; j < N; j++) if (M[j].top <= probe) ci = j;
      // Chapters made of scenes: the scene being read picks the 3D composition.
      let key = ci === 0 ? 0 : 2 * ci + 0.75;
      const b = beatChapters[ci];
      if (b) {
        let j = 0, nav = 0;
        const tops = beatTops[ci] || [];
        tops.forEach((t, i) => { if (t < window.scrollY + vh * 0.55) j = i; if (t < window.scrollY + vh * 0.5) nav = i; });
        flowNav = (b.beats[nav] && b.beats[nav].dataset.nav) || chapters[ci].id;
        key = 2 * ci + beatHome(j, b.n);
        state.local[ci] = beatHome(j, b.n);
      }
      for (let j = 0; j < N; j++) if (!b || j !== ci) state.local[j] = j < ci ? 1 : j > ci ? 0 : 0.5;
      if (key !== state.k) { state.k = key; if (state.wake) state.wake(); }
      state.chapter = ci;
      const navKey = b ? flowNav : chapters[ci].id;
      if (navKey !== lastNav) {
        lastNav = navKey;
        navLinks.forEach((a) => { if (a.getAttribute('href').slice(1) === navKey) a.setAttribute('aria-current', 'true'); else a.removeAttribute('aria-current'); });
      }
    };

    // Browsers fire scroll once per frame, just before drawing, so updating here (rather than in a
    // later animation frame) gives the 3D scene this frame's position instead of the last one.
    window.addEventListener('scroll', update, { passive: true });
    let rt;
    window.addEventListener('resize', () => {
      if (window.innerWidth === lastW && viewH() === vh) return; // address bar only: nothing moved
      clearTimeout(rt); rt = setTimeout(measure, 120);
    });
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
      if (beat && beatChapters[ci] && !state.stackBeats) {
        return { top: m.top + beatHome(+beat.dataset.beat, beatChapters[ci].n) * (m.readEnd - m.top), ci };
      }
      const inStage = el.getBoundingClientRect().top - m.stage.getBoundingClientRect().top;
      const top = clamp(m.top + Math.max(0, inStage - 100) * (m.overflow > 0 ? 1 : 0), m.top, m.readEnd);
      return { top, ci };
    };
    const go = (hash, { push = true, instant = false } = {}) => {
      const el = hash && hash.length > 1 ? document.getElementById(decodeURIComponent(hash.slice(1))) : null;
      if (!el) return false;
      if (flow) {
        // Ordinary scrolling to the section, just below the floating header.
        const headerH = header ? header.getBoundingClientRect().bottom : 0;
        // A chapter lands with its text (not its padded top) just below the header
        const anchor = el.classList.contains('chapter') ? (el.querySelector('.content') || el) : el;
        const top = Math.max(0, anchor.getBoundingClientRect().top + window.scrollY - headerH - 16);
        window.scrollTo({ top: el === chapters[0] || hash === '#top' ? 0 : top, behavior: instant || state.reduced ? 'instant' : 'smooth' });
        if (push) history.pushState(null, '', hash);
        const focusEl = el.matches('[tabindex]') ? el : el.querySelector('[tabindex="-1"]');
        if (focusEl) focusEl.focus({ preventScroll: true });
        return true;
      }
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
    chapters.forEach((ch, ci) => {
      if (!ch.querySelector('[data-beat]')) return;
      ch.addEventListener('focusin', (e) => {
        const b = beatChapters[ci];
        const beat = e.target.closest('[data-beat]');
        if (!b || !beat || beat.classList.contains('is-shown') || state.stackBeats || flow) return;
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
    const formStarted = Date.now(); // sent along so the endpoint can drop instant (bot) submissions
    const email = (form.dataset.email || '').trim();
    const turnstile = initTurnstile(form);
    const emailRe = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

    const fields = {
      name: { el: form.elements.name, test: (v) => v.trim().length > 0, msg: 'errName' },
      email: { el: form.elements.email, test: (v) => emailRe.test(v.trim()), msg: 'errEmail' },
      role: { el: form.querySelector('.roles'), test: () => !!form.querySelector('input[name="role"]:checked'), msg: 'errRole' },
      topic: { el: form.querySelector('[data-step="2"]'), test: () => !!form.querySelector('input[name="topic"]:checked:not(:disabled)'), msg: 'errTopic' },
    };
    const radioKey = (key) => key === 'role' || key === 'topic';
    const setErr = (key, on) => {
      const f = fields[key];
      const out = form.querySelector(`[data-err-for="${key}"]`);
      f.el.setAttribute('aria-invalid', on ? 'true' : 'false');
      if (out) out.textContent = on ? (S[f.msg] || '') : '';
    };
    const check = (key) => {
      const f = fields[key];
      const v = !radioKey(key) && f.el.value !== undefined ? f.el.value : '';
      const ok = f.test(v);
      setErr(key, !ok);
      return ok;
    };
    // Once a field has been flagged, clear its error as soon as it becomes valid - while typing,
    // not on blur. Re-checking on blur changed the layout between mouse-down and mouse-up on the
    // next control (the error line disappeared), so that click was lost.
    Object.keys(fields).forEach((key) => {
      const ev = radioKey(key) ? 'change' : 'input';
      const target = radioKey(key) ? form.querySelectorAll(`input[name="${key}"]`) : [fields[key].el];
      target.forEach((t) => t.addEventListener(ev, () => {
        if (fields[key].el.getAttribute('aria-invalid') !== 'true') return;
        const v = !radioKey(key) && fields[key].el.value !== undefined ? fields[key].el.value : '';
        if (fields[key].test(v)) setErr(key, false);
      }));
    });

    /* ---------- One question at a time ----------
       Steps: 1 who you are, 2 what would help (options depend on step 1), 3 a few words (optional),
       4 where to reply. Picking an option moves on by itself; Back returns. All answers live in the
       one form, so sending works exactly as before. */
    const steps = [...form.querySelectorAll('[data-step]')];
    const total = steps.length;
    const top = form.querySelector('[data-wiz-top]');
    const back = form.querySelector('[data-wiz-back]');
    const count = form.querySelector('[data-wiz-count]');
    const bar = form.querySelector('[data-wiz-bar]');
    const done = form.querySelector('[data-wiz-done]');
    let at = 1;
    form.classList.add('is-wizard');
    const roleNow = () => (form.querySelector('input[name="role"]:checked') || {}).value;
    const syncTopics = () => {
      const role = roleNow();
      form.querySelectorAll('[data-for-role]').forEach((g) => {
        const on = g.dataset.forRole === role;
        g.hidden = !on;
        g.querySelectorAll('input').forEach((i) => { i.disabled = !on; if (!on) i.checked = false; });
      });
    };
    const show = (n, { focus = true } = {}) => {
      at = Math.max(1, Math.min(total, n));
      if (at >= 2) syncTopics();
      steps.forEach((st) => { st.hidden = Number(st.dataset.step) !== at; });
      form.querySelectorAll('[data-step-part]').forEach((el) => { el.hidden = Number(el.dataset.stepPart) !== at; });
      done.hidden = true; top.hidden = false;
      back.hidden = at === 1;
      count.textContent = (S.stepOf || '{n} / {total}').replace('{n}', at).replace('{total}', total);
      bar.style.transform = `scaleX(${at / total})`;
      summary.hidden = true;
      if (focus) {
        // On the last step go straight to the first box to fill in; elsewhere the question is read out.
        const target = at === total ? form.elements.name : steps[at - 1].querySelector('.step-q');
        target.focus({ preventScroll: true });
        // Bring the form into view when its top, or the box to fill in, is off screen or under the header.
        const r = form.getBoundingClientRect(), tr = target.getBoundingClientRect();
        const hb = header ? header.getBoundingClientRect().bottom : 0;
        if (r.top < hb || r.top > window.innerHeight * 0.6 || tr.bottom > window.innerHeight - 24) window.scrollBy({ top: r.top - hb - 16, behavior: state.reduced ? 'instant' : 'smooth' });
      }
    };
    let moving = false;
    const advanceFrom = (input) => {
      if (moving) return;
      moving = true;
      const n = Number(input.closest('[data-step]').dataset.step);
      setErr(input.name, false);
      setTimeout(() => { moving = false; show(n + 1); }, state.reduced ? 0 : 180); // a moment to see the choice light up
    };
    // A tap or click on an option card moves on by itself. The card (the label) gets the event in every
    // browser; the click it forwards to the hidden radio looks "synthetic" in Safari, so it is not used.
    form.querySelectorAll('.choice').forEach((card) => card.addEventListener('click', () => {
      const input = document.getElementById(card.htmlFor);
      if (!input || input.disabled) return;
      input.checked = true;
      input.dispatchEvent(new Event('change', { bubbles: true }));
      advanceFrom(input);
    }));
    // Keyboard: arrow keys only select (so people can look through the options); Space or Enter moves on.
    form.addEventListener('keydown', (e) => {
      if (!e.target.matches('input[type="radio"]') || (e.key !== 'Enter' && e.key !== ' ')) return;
      e.preventDefault();
      e.target.checked = true;
      e.target.dispatchEvent(new Event('change', { bubbles: true }));
      advanceFrom(e.target);
    });
    form.querySelectorAll('[data-wiz-next]').forEach((b) => b.addEventListener('click', () => show(at + 1)));
    back.addEventListener('click', () => show(at - 1));
    window.addEventListener('truwio:role', () => show(2, { focus: false }));
    form.querySelector('[data-wiz-again]').addEventListener('click', () => { status.textContent = ''; status.className = 'form-status field-full'; show(1); });
    show(1, { focus: false });

    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      status.textContent = ''; status.className = 'form-status field-full';
      if (at < total) { show(at + 1); return; } // Enter on an earlier step just moves on
      const bad = ['role', 'topic', 'name', 'email'].filter((k) => !check(k));
      if (bad.length) {
        const first = fields[bad[0]].el;
        const stepOf = Number(first.closest('[data-step]').dataset.step);
        if (stepOf !== at) show(stepOf, { focus: false });
        summary.hidden = false;
        summary.textContent = S.errSummary || '';
        (first.matches('fieldset') ? first.querySelector('input:not(:disabled)') : first).focus();
        return;
      }
      summary.hidden = true;
      if (form.elements._gotcha.value) return; // spam trap filled (the server checks it too)

      const data = new FormData(form);
      // The chosen option heads the message, so the email reads "Interested in: ..." and then the words.
      const words = String(data.get('message') || '').trim();
      data.set('message', `${S.topicLine || 'Interested in'}: ${data.get('topic')}${words ? `\n\n${words}` : ''}`);
      data.delete('topic');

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
        // POST the form data to the site's own endpoint (worker/index.js), which emails it to Truwio.
        data.set('t', String(formStarted));
        if (turnstile) data.set('cf-turnstile-response', await turnstile.token());
        const res = await fetch(endpoint, { method: 'POST', body: data, headers: { Accept: 'application/json' } });
        if (!res.ok) {
          // The endpoint explains rejections as { errors: [{ field, code }] }: mark those fields.
          const body = await res.json().catch(() => ({}));
          (body.errors || []).forEach((er) => { if (er.field && fields[er.field]) setErr(er.field, true); });
          const firstBad = (body.errors || []).map((er) => fields[er.field]).find(Boolean);
          if (firstBad) show(Number(firstBad.el.closest('[data-step]').dataset.step), { focus: false });
          // A short reason (e.g. "verify" or Cloudflare's E_... code) is shown after the message,
          // so a setup problem can be read straight off the page.
          throw new Error(String(body.code || body.error || res.status));
        }
        form.reset();
        Object.keys(fields).forEach((k) => fields[k].el.removeAttribute('aria-invalid'));
        status.textContent = S.success || 'OK'; // read out by screen readers; the panel below says it on screen
        status.classList.add('ok', 'is-quiet');
        steps.forEach((st) => { st.hidden = true; });
        form.querySelectorAll('[data-step-part]').forEach((el) => { el.hidden = true; });
        top.hidden = true; done.hidden = false;
        done.querySelector('.step-q').focus({ preventScroll: true });
        // Only a delivered message completes the connection in the galaxy.
        state.success = performance.now(); if (state.wake) state.wake();
        window.dispatchEvent(new CustomEvent('truwio:connected'));
      } catch (err) {
        const why = err && /^[A-Za-z0-9_]{1,60}$/.test(err.message) ? ` (${err.message})` : '';
        status.textContent = (S.error || 'Error') + why;
        status.classList.add('bad');
      } finally {
        submit.disabled = false;
        submit.innerHTML = label;
        if (turnstile) turnstile.reset(); // a token is valid for one message only
      }
    });
  }

  /* Cloudflare Turnstile: loaded on the first interaction with the form (not on page load, so it costs
     visitors who never use the form nothing). token() resolves with the current token, waiting up to
     15 s for the check to finish; an empty string lets the endpoint answer with its own error. */
  function initTurnstile(form) {
    const key = (form.dataset.turnstile || '').trim();
    const slot = form.querySelector('[data-turnstile-slot]');
    if (!key || !slot) return null;
    let token = '';
    let waiters = [];
    let widget = null;
    let loading = null;
    let failed = false; // the script could not load or the widget errored: don't keep the visitor waiting
    const settle = (t) => { token = t; failed = !t; waiters.forEach((w) => w(t)); waiters = []; };
    const load = () => loading || (loading = new Promise((resolve) => {
      const s = document.createElement('script');
      s.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
      s.async = true;
      s.onload = () => {
        try {
          widget = window.turnstile.render(slot, {
            sitekey: key,
            action: 'contact',
            appearance: 'interaction-only',
            theme: 'dark',
            language: document.documentElement.lang || 'auto',
            callback: (t) => settle(t),
            'expired-callback': () => { token = ''; failed = false; },
            'error-callback': () => { settle(''); return true; },
          });
        } catch (_) { settle(''); }
        resolve();
      };
      s.onerror = () => { settle(''); resolve(); };
      document.head.appendChild(s);
    }));
    form.addEventListener('focusin', load, { once: true });
    form.addEventListener('pointerdown', load, { once: true });
    return {
      token: async () => {
        await load();
        if (token || failed) return token;
        return new Promise((resolve) => {
          waiters.push(resolve);
          setTimeout(() => resolve(token), 15000);
        });
      },
      reset: () => {
        token = ''; failed = false;
        if (widget !== null && window.turnstile) { try { window.turnstile.reset(widget); } catch (_) { /* ignore */ } }
      },
    };
  }
})();
