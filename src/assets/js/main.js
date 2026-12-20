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
    // Phones also split a few long chapters into scenes (data-phone-beats) so each scene fits the screen.
    const PHONE_MQ = window.matchMedia('(max-aspect-ratio: 1/1) and (max-width: 700px)');
    // Touch screens in portrait (phones and tablets) use paged mode, see below.
    const PAGED_MQ = window.matchMedia('(max-aspect-ratio: 1/1) and (max-width: 1200px) and (pointer: coarse)');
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
      if (typingOn) { remeasureAfterTyping = true; return; } // the keyboard is open: keep everything still
      const wantPaged = PAGED_MQ.matches && !SHORT_MQ.matches;
      if (wantPaged !== paged) setPaged(wantPaged);
      if (paged) { computeBeats(); pagedMeasure(); return; }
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
    // The chapter the reader settled on, read a moment after scrolling stops: a resize (turning
    // the phone) shifts the scroll position before it can be measured again.
    let stableCi = 0, stableT = 0;
    const update = () => {
      if (paged) { pagedScroll(); return; }
      if (!M.length) return;
      clearTimeout(stableT); stableT = setTimeout(() => { if (!paged) stableCi = state.chapter; }, 300);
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

    /* ---------- Paged mode (portrait touch screens) ----------
       Each chapter - and each scene of a chapter split into scenes - is one fixed, vertically centred
       page. Scrolling moves nothing on screen except the progress line of the chapter rail; once the
       visitor has scrolled far enough (the swap point), the page changes with a timed transition: the
       camera flies on, the old text fades out and the new text rises in. Scrolling is held still
       during the transition, which also stops a fling from skipping pages. */
    let paged = false, pages = [], cur = 0, D = 1, base = 0, lock = false, lockT = 0, settleT = 0;
    let typingOn = false, remeasureAfterTyping = false;
    const footer = document.querySelector('.site-footer');
    const footerHome = document.createComment('footer');
    const SWAP = 0.7; // share of a page's scroll band to cover before the page changes
    const R = (p) => base + p * D; // scroll position where page p rests
    const pageKey = (pg) => {
      const b = beatChapters[pg.ci];
      if (b && pg.beat >= 0) return 2 * pg.ci + beatHome(pg.beat, b.n);
      return pg.ci === 0 ? 0 : 2 * pg.ci + 0.75; // the hero rests on the logo; others once their scene has formed
    };
    const pageOf = (ci, beat = -1) => {
      const i = pages.findIndex((pg) => pg.ci === ci && (beat < 0 || pg.beat === beat));
      return i < 0 ? 0 : i;
    };
    const stageOf = (p) => chapters[pages[p].ci].querySelector('.stage');
    // A page scrolls inside itself only when its content really does not fit (the contact form,
    // the FAQ with answers open). Otherwise a swipe would latch onto that page for a few pixels
    // instead of turning it.
    const fitCheck = (st) => {
      st.classList.remove('is-tall');
      const content = st.firstElementChild;
      if (content) content.style.removeProperty('zoom');
      // A page a little taller than the screen is shrunk to fit, so it never needs a short inner
      // scroll before it turns. Pages with the form keep full size (iOS zooms into small fields)
      // and so does an FAQ with an answer open.
      let over = st.scrollHeight - st.clientHeight;
      if (over > 2 && content && !st.querySelector('form, details[open]')) {
        let z = 1;
        for (let i = 0; i < 4 && over > 2; i++) {
          const h = content.getBoundingClientRect().height;
          z = Math.max(0.78, z * (h - over - 2) / h);
          content.style.zoom = z.toFixed(3);
          over = st.scrollHeight - st.clientHeight;
          if (z === 0.78) break;
        }
      }
      const tall = over > 2;
      st.classList.toggle('is-tall', tall);
      if (!tall) st.scrollTop = 0;
    };
    const pagedMeasure = () => {
      vh = viewH(); lastW = window.innerWidth;
      state.mobile = isStacked(); state.stackBeats = false;
      const keep = pages[cur] || { ci: state.chapter || 0, beat: -1 };
      pages = [];
      chapters.forEach((ch, ci) => {
        const b = beatChapters[ci];
        for (let j = 0; j < (b ? b.n : 1); j++) pages.push({ ci, beat: b ? j : -1 });
      });
      D = Math.round(vh * 0.6);
      chapters.forEach((ch, ci) => {
        const n = pages.filter((pg) => pg.ci === ci).length;
        // The last page gets a full screen so the document ends exactly where that page rests.
        ch.style.height = `${ci === N - 1 ? vh : n * D}px`;
      });
      base = chapters[0].getBoundingClientRect().top + window.scrollY;
      chapters.forEach((ch) => fitCheck(ch.querySelector('.stage')));
      const p = pageOf(keep.ci, keep.beat);
      setPage(p, { instant: true });
      window.scrollTo({ top: R(p), behavior: 'instant' });
    };
    const setPage = (p, { instant = false, far = false } = {}) => {
      const pg = pages[p];
      cur = p;
      const b = beatChapters[pg.ci];
      chapters.forEach((ch, i) => {
        const on = i === pg.ci;
        ch.classList.toggle('is-page', on);
        ch.classList.toggle('is-active', on);
      });
      if (b && pg.beat >= 0) { b.shown = pg.beat; b.beats.forEach((el, i) => el.classList.toggle('is-shown', i === pg.beat)); }
      for (let j = 0; j < N; j++) state.local[j] = j < pg.ci ? 1 : j > pg.ci ? 0 : (b ? beatHome(Math.max(0, pg.beat), b.n) : 1);
      state.chapter = pg.ci;
      state.k = pageKey(pg);
      if (instant || far) state.jump = { k: state.k, instant: instant || state.reduced };
      const sOn = pg.ci >= 1 ? 4 : 0, mOn = pg.ci >= 4 ? 4 : 0;
      if (sOn !== lastSteps) { lastSteps = sOn; steps.forEach((el, j) => el.classList.toggle('is-on', j < sOn)); if (stepsList) stepsList.style.setProperty('--steps', sOn ? 1 : 0); }
      if (mOn !== lastMarkets) { lastMarkets = mOn; markets.forEach((el, j) => el.classList.toggle('is-on', j < mOn)); }
      if (pg.ci !== lastChapter) {
        lastChapter = pg.ci;
        railLinks.forEach((a, j) => {
          a.classList.toggle('is-past', j < pg.ci);
          if (j === pg.ci) a.setAttribute('aria-current', 'step'); else a.removeAttribute('aria-current');
        });
      }
      const beatEl = b && pg.beat >= 0 ? b.beats[pg.beat] : null;
      const navKey = (beatEl && beatEl.dataset.nav) || chapters[pg.ci].id;
      if (navKey !== lastNav) {
        lastNav = navKey;
        navLinks.forEach((a) => { if (a.getAttribute('href').slice(1) === navKey) a.setAttribute('aria-current', 'true'); else a.removeAttribute('aria-current'); });
      }
      const st = stageOf(p);
      fitCheck(st);
      if (st.scrollTop && !instant) st.scrollTop = 0; // a page always opens at its top
      railFill(0);
      if (state.wake) state.wake();
    };
    const railFill = (f) => {
      if (!rail || !pages.length) return;
      const k0 = pageKey(pages[cur]);
      const to = pages[cur + (f >= 0 ? 1 : -1)];
      const k = to ? k0 + (pageKey(to) - k0) * Math.min(1, Math.abs(f) / SWAP) : k0;
      rail.style.setProperty('--journey', (k / (2 * N - 1)).toFixed(4));
    };
    // Change page: hold scrolling still (this also ends a fling), move to the page's resting
    // position, and release once the transition has played.
    const turn = (to, { instant = false, far = false } = {}) => {
      to = Math.max(0, Math.min(pages.length - 1, to));
      clearTimeout(settleT);
      if (to === cur && !instant) { window.scrollTo({ top: R(cur), behavior: 'smooth' }); return; }
      lock = true;
      // Freezing scrolling for the transition ends any fling, so the next swipe starts fresh.
      doc.classList.add('page-turning');
      setPage(to, { instant, far });
      window.scrollTo({ top: R(to), behavior: 'instant' });
      clearTimeout(lockT);
      lockT = setTimeout(() => {
        doc.classList.remove('page-turning');
        lock = false;
        window.scrollTo({ top: R(cur), behavior: 'instant' });
      }, instant || state.reduced ? 60 : 650);
    };
    const pagedScroll = () => {
      if (!pages.length) return;
      if (lock || typingOn) return;
      const f = (window.scrollY - R(cur)) / D;
      railFill(f);
      if (f >= SWAP && cur < pages.length - 1) { turn(cur + 1); return; }
      if (f <= -SWAP && cur > 0) { turn(cur - 1); return; }
      // Not far enough: once scrolling stops, ease back to where the page rests.
      clearTimeout(settleT);
      if (Math.abs(f) > 0.02) settleT = setTimeout(() => { if (!lock && !typingOn) window.scrollTo({ top: R(cur), behavior: 'smooth' }); }, 260);
    };
    const setPaged = (on) => {
      paged = on;
      doc.classList.toggle('paged', on);
      clearTimeout(lockT); lock = false; doc.classList.remove('page-turning');
      if (on) {
        // Resume on the chapter that was on screen (e.g. after turning the phone back upright).
        clearTimeout(stableT); if (M.length) state.chapter = stableCi;
        // The footer becomes the end of the contact page.
        if (footer && !footerHome.parentNode) { footer.before(footerHome); chapters[N - 1].querySelector('.stage').appendChild(footer); }
        M.forEach((c) => { c.ex = 0; const content = c.stage.firstElementChild; if (content) content.style.removeProperty('--exit'); c.stage.style.removeProperty('--exit'); c.active = undefined; });
      } else {
        if (footer && footerHome.parentNode) { footerHome.replaceWith(footer); }
        const ci = pages[cur] ? pages[cur].ci : 0;
        chapters.forEach((ch) => { ch.style.removeProperty('height'); ch.classList.remove('is-page'); const st = ch.querySelector('.stage'); st.classList.remove('is-tall'); if (st.firstElementChild) st.firstElementChild.style.removeProperty('zoom'); });
        pages = [];
        requestAnimationFrame(() => { if (M[ci]) window.scrollTo({ top: M[ci].top, behavior: 'instant' }); });
      }
    };

    // Opening or closing an FAQ answer can make that page taller than the screen.
    document.addEventListener('toggle', (e) => { if (paged && e.target.closest) { const st = e.target.closest('.stage'); if (st) fitCheck(st); } }, true);

    /* While a form field is focused (the keyboard is open) nothing changes page, and the contact
       page is fitted to the part of the screen above the keyboard with the field kept in view. */
    const isField = (el) => !!el && el.matches && el.matches('input:not([type="radio"]):not([type="checkbox"]):not([type="hidden"]), textarea, select');
    const vv = window.visualViewport;
    const fitToKeyboard = () => {
      if (!typingOn) return;
      const st = stageOf(cur);
      if (vv) { st.style.top = `${vv.offsetTop}px`; st.style.height = `${vv.height}px`; }
      const f = document.activeElement;
      if (!isField(f) || !st.contains(f)) return;
      const r = f.getBoundingClientRect(), sr = st.getBoundingClientRect();
      const label = f.closest('.field, .field-full');
      const top = label ? Math.min(r.top, label.getBoundingClientRect().top) : r.top;
      if (top < sr.top + 12 || r.bottom > sr.bottom - 12) st.scrollTop += top - sr.top - Math.max(12, (sr.height - (r.bottom - top)) * 0.3);
    };
    let fitRaf = 0;
    const queueFit = () => { if (!fitRaf) fitRaf = requestAnimationFrame(() => { fitRaf = 0; fitToKeyboard(); }); };
    if (vv) { vv.addEventListener('resize', queueFit); vv.addEventListener('scroll', queueFit); }
    document.addEventListener('focusin', (e) => {
      if (!paged || !isField(e.target)) return;
      const ci = chapterOf(e.target);
      if (ci >= 0 && pages[cur] && pages[cur].ci !== ci) turn(pageOf(ci), { instant: true });
      typingOn = true; clearTimeout(settleT);
      doc.classList.add('typing');
      queueFit(); setTimeout(queueFit, 350); // again once the keyboard has finished opening
    });
    document.addEventListener('focusout', () => {
      if (!typingOn) return;
      setTimeout(() => {
        if (isField(document.activeElement)) return; // moved to the next field
        typingOn = false;
        doc.classList.remove('typing');
        const st = stageOf(cur); st.style.removeProperty('top'); st.style.removeProperty('height');
        if (remeasureAfterTyping) { remeasureAfterTyping = false; measure(); } else window.scrollTo({ top: R(cur), behavior: 'instant' });
      }, 300);
    });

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
      if (paged && pages.length) {
        const ci = chapterOf(el);
        const beat = el.closest('[data-beat]');
        const p = ci < 0 ? pages.length - 1 : pageOf(ci, beat && beatChapters[ci] ? +beat.dataset.beat : -1);
        const far = Math.abs(pages[p].ci - pages[cur].ci) >= 2;
        if (far && !instant && !state.reduced && flash) { flash.classList.remove('is-on'); void flash.offsetWidth; flash.classList.add('is-on'); }
        turn(p, { instant, far });
        if (push) history.pushState(null, '', hash);
        const focusEl = el.matches('[tabindex]') ? el : el.querySelector('[tabindex="-1"]');
        if (focusEl) focusEl.focus({ preventScroll: true });
        // An element further down a long page (the contact form, the footer): bring it into view.
        if (el !== chapters[pages[p].ci] && !el.closest('[data-beat]')) {
          const st = stageOf(p);
          requestAnimationFrame(() => { const off = el.getBoundingClientRect().top - st.getBoundingClientRect().top; if (off > st.clientHeight * 0.6) st.scrollTop += off - 90; });
        }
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
        if (!b || !beat || beat.classList.contains('is-shown') || state.stackBeats || paged) return;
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
      message: { el: form.elements.message, test: (v) => v.trim().length > 1, msg: 'errMessage' },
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
    // Once a field has been flagged, clear its error as soon as it becomes valid - while typing,
    // not on blur. Re-checking on blur changed the layout between mouse-down and mouse-up on the
    // next control (the error line disappeared), so that click was lost.
    Object.keys(fields).forEach((key) => {
      const ev = key === 'role' ? 'change' : 'input';
      const target = key === 'role' ? form.querySelectorAll('input[name="role"]') : [fields[key].el];
      target.forEach((t) => t.addEventListener(ev, () => {
        if (fields[key].el.getAttribute('aria-invalid') !== 'true') return;
        const v = key !== 'role' && fields[key].el.value !== undefined ? fields[key].el.value : '';
        if (fields[key].test(v)) setErr(key, false);
      }));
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
      if (form.elements._gotcha.value) return; // spam trap filled (the server checks it too)

      const data = new FormData(form);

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
          // A short reason (e.g. "verify" or Cloudflare's E_... code) is shown after the message,
          // so a setup problem can be read straight off the page.
          throw new Error(String(body.code || body.error || res.status));
        }
        form.reset();
        Object.keys(fields).forEach((k) => fields[k].el.removeAttribute('aria-invalid'));
        status.textContent = S.success || 'OK';
        status.classList.add('ok');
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
