/* Truwio — the galaxy.
   One persistent WebGL scene. main.js writes the scroll state into `state`
   (state.k = camera key, state.local[i] = reading progress per chapter); this module
   reads it every frame, moves the camera along a spline and drives each chapter's visuals.
   Everything glows through additive shaders (no post-processing), so it stays light. */
import {
  WebGLRenderer, Scene, PerspectiveCamera, Vector3, Color, CatmullRomCurve3, QuadraticBezierCurve3,
  BufferGeometry, Float32BufferAttribute, Points, ShaderMaterial, AdditiveBlending, NormalBlending,
  TubeGeometry, Mesh, Group, Sprite, SpriteMaterial, CanvasTexture, SphereGeometry, MeshBasicMaterial,
  RingGeometry, LineSegments, MathUtils, DoubleSide, SRGBColorSpace,
} from 'three';

const CYAN = new Color('#2ee6ff');
const AMBER = new Color('#ffb547');
const ICE = new Color('#c9dcff');
const V = (x, y, z) => new Vector3(x, y, z);
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const smooth = (t) => { t = clamp(t); return t * t * (3 - 2 * t); };
const ramp = (v, a, b) => smooth((v - a) / (b - a));
const rand = (a, b) => a + Math.random() * (b - a);
const easeOut = (t) => 1 - Math.pow(1 - clamp(t), 3);

/* ------------------------------------------------------------------------
   Shaders
   ------------------------------------------------------------------------ */
const POINT_VERT = /* glsl */`
  attribute float aSize;
  attribute vec3 aColor;
  attribute float aSeed;
  #ifdef USE_MIX
  attribute vec3 aFrom;
  uniform float uMix;
  #endif
  uniform float uTime, uPixel, uScale, uAlpha, uDrift, uTwinkle, uAspect, uMouseOn;
  uniform vec2 uMouse, uFade;
  varying vec3 vColor;
  varying float vAlpha;
  void main() {
    vec3 p = position;
    #ifdef USE_MIX
    float m = smoothstep(0.0, 1.0, clamp(uMix * 1.35 - aSeed * 0.35, 0.0, 1.0));
    p = mix(aFrom, position, m);
    #endif
    p += vec3(sin(uTime * 0.07 + aSeed * 37.0), cos(uTime * 0.05 + aSeed * 23.0), sin(uTime * 0.04 + aSeed * 11.0)) * uDrift;
    vec4 mv = modelViewMatrix * vec4(p, 1.0);
    float d = max(-mv.z, 0.001);
    gl_Position = projectionMatrix * mv;
    vec2 ndc = gl_Position.xy / gl_Position.w;
    vec2 dm = ndc - uMouse;
    float l = length(dm * vec2(uAspect, 1.0));
    gl_Position.xy += normalize(dm + 1e-5) * uMouseOn * smoothstep(0.22, 0.0, l) * 0.03 * gl_Position.w;
    float tw = mix(1.0, 0.6 + 0.4 * sin(uTime * (0.5 + aSeed * 1.9) + aSeed * 61.0), uTwinkle);
    gl_PointSize = clamp(aSize * uScale * uPixel / d, 0.0, 64.0 * uPixel);
    vAlpha = uAlpha * tw * smoothstep(uFade.y, uFade.x, d) * smoothstep(0.4, 2.2, d);
    #ifdef USE_MIX
    vAlpha *= mix(0.25, 1.0, m);
    #endif
    vColor = aColor;
  }`;
const POINT_FRAG = /* glsl */`
  varying vec3 vColor;
  varying float vAlpha;
  void main() {
    float r = length(gl_PointCoord - 0.5);
    float a = pow(smoothstep(0.5, 0.0, r), 2.4) + smoothstep(0.14, 0.0, r) * 0.7;
    gl_FragColor = vec4(vColor * a * vAlpha, 1.0);
  }`;

const TUBE_VERT = /* glsl */`
  varying vec2 vUv;
  varying float vFres;
  void main() {
    vUv = uv;
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    vec3 n = normalize(normalMatrix * normal);
    vFres = abs(dot(n, normalize(-mv.xyz)));
    gl_Position = projectionMatrix * mv;
  }`;
const TUBE_FRAG = /* glsl */`
  uniform vec3 uColorA, uColorB;
  uniform float uTime, uDraw, uLit, uBase, uIntensity, uPulseFreq, uPulseSpeed, uGlow, uAmberMix, uFromEnd;
  varying vec2 vUv;
  varying float vFres;
  void main() {
    float u = uFromEnd > 0.5 ? 1.0 - vUv.x : vUv.x;
    vec3 col = mix(uColorA, uColorB, smoothstep(0.0, 1.0, vUv.x));
    col = mix(col, vec3(1.0, 0.71, 0.28), uAmberMix * smoothstep(0.75, 1.0, sin(vUv.x * 140.0 - uTime * 0.8)));
    float drawn = smoothstep(uDraw + 0.004, uDraw - 0.01, u);
    float lit = smoothstep(uLit + 0.012, uLit - 0.03, u);
    float pulse = pow(fract(u * uPulseFreq - uTime * uPulseSpeed), 14.0) * lit;
    float head = smoothstep(0.025, 0.0, abs(u - min(uDraw, uLit))) * step(u, 1.0) * (1.0 - step(0.999, min(uDraw, uLit)));
    float a = (uBase * (1.0 - lit) + lit * 0.8 + pulse * 1.6 + head * 1.8) * drawn * uIntensity;
    float f = uGlow > 0.5 ? pow(vFres, 2.6) * 0.22 : pow(vFres, 0.8);
    gl_FragColor = vec4(col * a * f, 1.0);
  }`;

const RIM_FRAG = /* glsl */`
  uniform vec3 uColor; uniform float uAlpha;
  varying float vFres;
  void main() { float r = pow(1.0 - vFres, 3.0); gl_FragColor = vec4(uColor * r * uAlpha, 1.0); }`;

const STREAK_VERT = /* glsl */`
  attribute float aEnd;
  uniform float uTime, uLen, uSpeed;
  varying float vA;
  void main() {
    vec3 p = position;
    float z = mod(p.z + uTime * uSpeed, 70.0) - 70.0;
    z += aEnd * uLen;
    vA = aEnd;
    gl_Position = projectionMatrix * vec4(p.xy, z, 1.0);
  }`;
const STREAK_FRAG = /* glsl */`
  uniform float uOpacity; varying float vA;
  void main() { gl_FragColor = vec4(vec3(0.75, 0.95, 1.0) * uOpacity * (0.25 + vA * 0.75), 1.0); }`;

/* ------------------------------------------------------------------------
   Helpers
   ------------------------------------------------------------------------ */
const shared = { uTime: { value: 0 }, uPixel: { value: 1 }, uScale: { value: 800 }, uAspect: { value: 1.6 }, uMouse: { value: [0, 0] }, uMouseOn: { value: 1 } };

function pointsMaterial({ alpha = 1, drift = 0, twinkle = 1, fade = [70, 170], mix = false } = {}) {
  return new ShaderMaterial({
    vertexShader: POINT_VERT, fragmentShader: POINT_FRAG,
    defines: mix ? { USE_MIX: '' } : {},
    uniforms: {
      ...shared,
      uAlpha: { value: alpha }, uDrift: { value: drift }, uTwinkle: { value: twinkle },
      uFade: { value: fade }, uMix: { value: 0 },
    },
    transparent: true, depthWrite: false, blending: AdditiveBlending,
  });
}
function pointsGeometry(pos, col, size, seed, from) {
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(pos, 3));
  g.setAttribute('aColor', new Float32BufferAttribute(col, 3));
  g.setAttribute('aSize', new Float32BufferAttribute(size, 1));
  g.setAttribute('aSeed', new Float32BufferAttribute(seed, 1));
  if (from) g.setAttribute('aFrom', new Float32BufferAttribute(from, 3));
  return g;
}

function tube(curve, { radius = 0.03, segments = 200, radial = 8, colorA = CYAN, colorB = AMBER, base = 0.15,
  pulseFreq = 20, pulseSpeed = 0.4, amber = 0, glowRadius = 6, intensity = 1, fromEnd = false } = {}) {
  const uniforms = {
    uTime: shared.uTime, uColorA: { value: colorA.clone() }, uColorB: { value: colorB.clone() },
    uDraw: { value: 1 }, uLit: { value: 1 }, uBase: { value: base }, uIntensity: { value: intensity },
    uPulseFreq: { value: pulseFreq }, uPulseSpeed: { value: pulseSpeed }, uGlow: { value: 0 },
    uAmberMix: { value: amber }, uFromEnd: { value: fromEnd ? 1 : 0 },
  };
  const mat = (glow) => new ShaderMaterial({
    vertexShader: TUBE_VERT, fragmentShader: TUBE_FRAG,
    uniforms: { ...uniforms, uGlow: { value: glow ? 1 : 0 } },
    transparent: true, depthWrite: false, blending: AdditiveBlending,
  });
  const group = new Group();
  group.add(new Mesh(new TubeGeometry(curve, segments, radius, radial, false), mat(false)));
  group.add(new Mesh(new TubeGeometry(curve, segments, radius * glowRadius, Math.max(radial, 12), false), mat(true)));
  return { group, u: uniforms };
}

const textureCache = {};
function glowTexture(kind = 'soft') {
  if (textureCache[kind]) return textureCache[kind];
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d');
  if (kind === 'ring') {
    const grd = g.createRadialGradient(64, 64, 40, 64, 64, 62);
    grd.addColorStop(0, 'rgba(255,255,255,0)'); grd.addColorStop(0.7, 'rgba(255,255,255,0.9)'); grd.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = grd; g.fillRect(0, 0, 128, 128);
  } else {
    const grd = g.createRadialGradient(64, 64, 0, 64, 64, 64);
    grd.addColorStop(0, 'rgba(255,255,255,1)'); grd.addColorStop(0.12, 'rgba(255,255,255,0.65)');
    grd.addColorStop(0.35, 'rgba(255,255,255,0.18)'); grd.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = grd; g.fillRect(0, 0, 128, 128);
  }
  const t = new CanvasTexture(c); t.colorSpace = SRGBColorSpace;
  return (textureCache[kind] = t);
}
function glow(color, size, opacity = 1, kind = 'soft') {
  const s = new Sprite(new SpriteMaterial({ map: glowTexture(kind), color, transparent: true, opacity, depthWrite: false, blending: AdditiveBlending }));
  s.scale.setScalar(size);
  s.userData.base = opacity;
  return s;
}
function nebulaTexture(color, seed) {
  const c = document.createElement('canvas'); c.width = c.height = 256;
  const g = c.getContext('2d');
  const col = new Color(color);
  const rgb = `${Math.round(col.r * 255)},${Math.round(col.g * 255)},${Math.round(col.b * 255)}`;
  let s = seed;
  const r = () => ((s = (s * 9301 + 49297) % 233280) / 233280);
  for (let i = 0; i < 26; i++) {
    const x = 128 + (r() - 0.5) * 150, y = 128 + (r() - 0.5) * 110, rad = 30 + r() * 80;
    const grd = g.createRadialGradient(x, y, 0, x, y, rad);
    grd.addColorStop(0, `rgba(${rgb},${0.05 + r() * 0.08})`); grd.addColorStop(1, `rgba(${rgb},0)`);
    g.fillStyle = grd; g.fillRect(0, 0, 256, 256);
  }
  const t = new CanvasTexture(c); t.colorSpace = SRGBColorSpace;
  return t;
}
function latLonToVec(lat, lon, r) {
  const la = MathUtils.degToRad(lat), lo = MathUtils.degToRad(lon);
  return V(Math.cos(la) * Math.sin(lo) * r, Math.sin(la) * r, Math.cos(la) * Math.cos(lo) * r);
}

/* ------------------------------------------------------------------------
   Quality tier
   ------------------------------------------------------------------------ */
function pickTier() {
  const mobile = matchMedia('(max-width: 900px)').matches || matchMedia('(pointer: coarse)').matches;
  const cores = navigator.hardwareConcurrency || 4;
  const mem = navigator.deviceMemory || 4;
  let level = mobile ? (cores >= 6 && mem >= 4 ? 1 : 0) : cores >= 8 ? 2 : 1;
  const tiers = [
    { stars: 2600, dust: 160, sky: 700, dpr: 1.25, streaks: 60 },
    { stars: 5200, dust: 320, sky: 1100, dpr: 1.5, streaks: 110 },
    { stars: 9000, dust: 520, sky: 1600, dpr: 1.75, streaks: 160 },
  ];
  return { level, mobile, ...tiers[level] };
}

/* ========================================================================
   start()
   ======================================================================== */
export async function start({ canvas, state, globeUrl }) {
  const tier = pickTier();
  const renderer = new WebGLRenderer({ canvas, antialias: tier.level > 0, alpha: false, powerPreference: 'high-performance' });
  renderer.setClearColor(0x05070f, 1);
  const scene = new Scene();
  const camera = new PerspectiveCamera(45, 1, 0.1, 1400);
  scene.add(camera);

  /* ---------- World layout ---------- */
  const W = {
    logoL: V(-1.6, 0, 0), logoR: V(1.6, 0, 0),
    disc: [V(5, 0.6, -46), V(6.3, 1.0, -53), V(6.6, 0.1, -60), V(5.7, -0.5, -67)],
    conn: V(0, 0.4, -120),
    align: V(-6, 0.2, -172),
    globe: V(9.5, 0, -240), R: 7,
    trust: V(-4.6, 0.4, -300),
    clarity: V(0, 0, -336),
    finale: V(0, 5.6, -378),
  };
  const globeGroup = new Group();
  globeGroup.position.copy(W.globe);
  globeGroup.rotation.order = 'XYZ';
  // Face Europe (≈55°N, 22°E) towards the approaching camera.
  globeGroup.rotation.set(MathUtils.degToRad(52), MathUtils.degToRad(-22), 0, 'XYZ');
  globeGroup.updateMatrixWorld(true);
  const onGlobe = (lat, lon, alt = 0) => latLonToVec(lat, lon, W.R * (1 + alt)).applyMatrix4(globeGroup.matrixWorld);
  // XYZ order applies Z, then Y, then X: rotate Y first (longitude), then X (latitude).
  const RIGA = [56.95, 24.1];
  const latviaW = onGlobe(...RIGA);

  /* ---------- The trail ---------- */
  const trailPts = [
    W.logoR.clone(), V(2.6, -0.3, -12), V(4, 0.2, -30), ...W.disc.map((p) => p.clone().add(V(0, -0.15, 0))),
    V(4, 0.2, -84), V(1.6, 0.5, -104), W.conn.clone(), V(-2.6, 0, -140), V(-5, 0.1, -160), W.align.clone(),
    V(-5, 0.2, -186), V(0.5, 0.4, -206), latviaW.clone().add(V(-0.6, 0.2, 2.2)), latviaW.clone(),
    V(4, -1.2, -258), V(-1, 0, -282), W.trust.clone().add(V(0.4, -0.8, 0)), V(-2, 0, -318), W.clarity.clone(),
    V(0, -0.4, -352), V(0, -1.8, -366), V(0, 2.5, -377), W.finale.clone().add(V(0, 0.3, 0)),
  ];
  const trailCurve = new CatmullRomCurve3(trailPts, false, 'centripetal');
  const trail = tube(trailCurve, { radius: 0.03, segments: 1600, radial: 6, base: 0.14, pulseFreq: 90, pulseSpeed: 0.5, amber: 0.6, glowRadius: 7 });
  trail.u.uColorA.value.copy(CYAN); trail.u.uColorB.value.copy(AMBER);
  scene.add(trail.group);
  const trailSamples = trailCurve.getSpacedPoints(1500);

  /* ---------- Camera shots: arrive (A), optional resting scenes, leave (D) per chapter ---------- */
  const G = W.globe;
  const shots = [
    [{ p: V(0, 0.4, 8.5), t: V(0, 0.45, 0), side: 0.9 },                  // 00 origin
     { p: V(1.4, 0.6, -3), t: V(3, 0.2, -26), side: 0.5 }],
    [{ p: V(-1, 1.6, -33), t: V(5.4, 0.4, -50), side: 0.85 },             // 01 discovery
     { p: V(0.6, 1.1, -50), t: V(6.1, 0, -65), side: 0.85 }],
    [{ p: V(2.0, 0.7, -107), t: V(-1.6, 0.1, -120), side: 0.62 },         // 02 suppliers: amber side, text left
     { p: V(-2.0, 0.7, -107), t: V(1.6, 0.1, -120), side: -0.62 },        //    buyers: cyan side, text right
     { p: V(0, 2.2, -104.5), t: V(0, -0.9, -120), side: 0 }],             //    results: whole bridge above the text
    [{ p: V(-2, 1.2, -158), t: V(-6.3, 0.2, -172), side: -0.85 },         // 03 alignment
     { p: V(-3.4, 0.8, -161), t: V(-6, 0, -178), side: -0.85 }],
    [{ p: G.clone().add(V(-3.2, 1.6, 17.5)), t: latviaW.clone(), side: 0.8 },  // 04 expansion
     { p: G.clone().add(V(-10, 5, 33)), t: G.clone().add(V(0, 1.2, 0)), side: 0.72 }],
    [{ p: V(-1, 0.6, -288), t: W.trust.clone(), side: -0.85 },            // 05 trust
     { p: V(-2, 0.5, -291.5), t: W.trust.clone(), side: -0.85 }],
    [{ p: V(0, 0.6, -321), t: V(0, 0.2, -345), side: 0 },                 // 06 clarity
     { p: V(0, 0.6, -327), t: V(0, 0.2, -350), side: 0 }],
    [{ p: V(0, 0.6, -360), t: V(0, 1.8, -378), side: 0 },                 // 07 contact
     { p: V(0, 0.5, -362), t: V(0, 1.8, -378), side: 0 }],
  ];
  const keys = shots.flat();
  const nKeys = keys.length;
  const KMAX = 2 * shots.length - 1;
  const startOf = []; shots.reduce((acc, s, i) => { startOf[i] = acc; return acc + s.length; }, 0);
  // Scenes inside a chapter: each holds for HOLD of the reading range (must match main.js).
  const HOLD = 0.22;
  const sceneMove = (n) => (1 - n * HOLD) / (n - 1);
  const sceneHome = (j, n) => j * (HOLD + sceneMove(n)) + HOLD / 2;
  const sceneAt = (r, n) => {
    const L = HOLD + sceneMove(n); const j = Math.min(n - 1, Math.floor(r / L));
    return Math.min(n - 1, j + ((r - j * L - HOLD) / sceneMove(n) > 0.5 ? 1 : 0));
  };
  // Camera key k (2i = arrive, 2i+1 = leave chapter i) → position along the shot list.
  const keyIndex = (k) => {
    const i = Math.min(shots.length - 1, Math.floor(k / 2)); const r = k - 2 * i;
    const n = shots[i].length, st = startOf[i];
    if (r <= 1) {
      if (n === 2) return st + r;
      const L = HOLD + sceneMove(n); const j = Math.min(n - 1, Math.floor(r / L));
      return st + j + (j < n - 1 ? smooth((r - j * L - HOLD) / sceneMove(n)) : 0);
    }
    return st + n - 1 + (r - 1);
  };
  const camCurve = new CatmullRomCurve3(keys.map((k) => k.p), false, 'centripetal');
  const tgtCurve = new CatmullRomCurve3(keys.map((k) => k.t), false, 'centripetal');
  const sideAt = (x) => {
    const i = Math.min(nKeys - 2, Math.floor(x)); const f = smooth(x - i);
    return MathUtils.lerp(keys[i].side, keys[i + 1].side, f);
  };
  // Camera key → how far along the trail is lit.
  const litTable = [];
  for (let k = 0; k <= KMAX + 1e-6; k += 0.05) {
    const t = tgtCurve.getPoint(keyIndex(k) / (nKeys - 1));
    let best = 0, bd = Infinity;
    trailSamples.forEach((q, j) => { const d = q.distanceToSquared(t); if (d < bd) { bd = d; best = j; } });
    litTable.push(best / (trailSamples.length - 1));
  }
  for (let i = 1; i < litTable.length; i++) litTable[i] = Math.max(litTable[i], litTable[i - 1]);
  const litAt = (k) => {
    const x = clamp(k / 0.05, 0, litTable.length - 1); const i = Math.floor(x);
    return MathUtils.lerp(litTable[i], litTable[Math.min(i + 1, litTable.length - 1)], x - i);
  };

  /* ---------- Starfield around the path ---------- */
  const starColor = () => {
    const r = Math.random();
    return r < 0.6 ? ICE : r < 0.83 ? CYAN : AMBER;
  };
  {
    const n = tier.stars, pos = [], col = [], size = [], seed = [];
    for (let i = 0; i < n; i++) {
      const u = Math.random();
      const base = trailCurve.getPointAt(u);
      const ang = Math.random() * Math.PI * 2;
      const r = 3 + Math.pow(Math.random(), 1.5) * 60;
      pos.push(base.x + Math.cos(ang) * r, base.y + Math.sin(ang) * r * 0.7, base.z + rand(-12, 12));
      const c = starColor(); col.push(c.r, c.g, c.b);
      size.push(0.05 + Math.pow(Math.random(), 3) * 0.3);
      seed.push(Math.random());
    }
    var stars = new Points(pointsGeometry(pos, col, size, seed), pointsMaterial({ fade: [75, 170] }));
    stars.frustumCulled = false;
    scene.add(stars);
  }
  // Distant sky that travels with the camera, so space never ends.
  const sky = (() => {
    const n = tier.sky, pos = [], col = [], size = [], seed = [];
    for (let i = 0; i < n; i++) {
      const v = V(rand(-1, 1), rand(-0.7, 0.7), rand(-1, 1)).normalize().multiplyScalar(rand(500, 700));
      pos.push(v.x, v.y, v.z);
      const c = starColor(); col.push(c.r, c.g, c.b);
      size.push(rand(0.8, 2.6)); seed.push(Math.random());
    }
    const p = new Points(pointsGeometry(pos, col, size, seed), pointsMaterial({ alpha: 0.7, fade: [2000, 3000] }));
    p.frustumCulled = false; scene.add(p); return p;
  })();
  // Cosmic dust: large, faint, slowly drifting.
  const dust = (() => {
    const n = tier.dust, pos = [], col = [], size = [], seed = [];
    const dc = new Color('#3b6f9a');
    for (let i = 0; i < n; i++) {
      const base = trailCurve.getPointAt(Math.random());
      pos.push(base.x + rand(-14, 14), base.y + rand(-8, 8), base.z + rand(-10, 10));
      const c = Math.random() < 0.15 ? AMBER.clone().multiplyScalar(0.6) : dc; col.push(c.r, c.g, c.b);
      size.push(rand(0.5, 1.6)); seed.push(Math.random());
    }
    const p = new Points(pointsGeometry(pos, col, size, seed), pointsMaterial({ alpha: 0.11, drift: 1.4, twinkle: 0, fade: [40, 90] }));
    p.frustumCulled = false; scene.add(p); return p;
  })();
  // Nebula glows far from the path.
  const nebulae = [];
  [['#0e5f7a', -1], ['#1a2a6c', 1], ['#6a3d0e', -1], ['#0c4a66', 1], ['#21306e', -1], ['#5c3610', 1], ['#0e5f7a', 1], ['#1a2a6c', -1], ['#0c4a66', -1], ['#4a2c10', 1]]
    .forEach(([c, s], i) => {
      const base = trailCurve.getPointAt((i + 0.5) / 10);
      const sp = new Sprite(new SpriteMaterial({ map: nebulaTexture(c, i * 97 + 13), transparent: true, opacity: 0.55, depthWrite: false, blending: AdditiveBlending }));
      sp.position.set(base.x + s * rand(45, 90), base.y + rand(-18, 22), base.z - rand(20, 60));
      sp.scale.setScalar(rand(90, 160));
      scene.add(sp); nebulae.push(sp);
    });

  /* ---------- 00 Origin: the logo forms ---------- */
  const logo = (() => {
    const g = new Group();
    const amber = glow(AMBER, 1.6), cyan = glow(CYAN, 1.6);
    const amberCore = glow(new Color('#fff1d6'), 0.35), cyanCore = glow(new Color('#e8fdff'), 0.35);
    const curve = new QuadraticBezierCurve3(W.logoL, V(0, 2.6, 0), W.logoR);
    const full = tube(curve, { radius: 0.045, segments: 120, colorA: AMBER, colorB: CYAN, base: 0, pulseFreq: 4, pulseSpeed: 0.35, glowRadius: 6 });
    g.add(amber, cyan, amberCore, cyanCore, full.group);
    scene.add(g);
    return { g, amber, cyan, amberCore, cyanCore, arc: full };
  })();

  /* ---------- 01 Discovery: four events along the trail ---------- */
  const disc = (() => {
    // Research: scattered particles settle into a constellation.
    const [p0, p1, p2, p3] = W.disc;
    const n = 150, pos = [], from = [], col = [], size = [], seed = [];
    for (let i = 0; i < n; i++) {
      const ring = i % 3 === 0 ? 0.55 : i % 3 === 1 ? 1.1 : 1.65;
      const a = (i / n) * Math.PI * 2 * 3 + ring;
      pos.push(p0.x + Math.cos(a) * ring, p0.y + Math.sin(a) * ring, p0.z + rand(-0.15, 0.15));
      from.push(p0.x + rand(-4, 4), p0.y + rand(-3, 3), p0.z + rand(-4, 4));
      const c = i % 5 === 0 ? AMBER : CYAN; col.push(c.r, c.g, c.b);
      size.push(rand(0.07, 0.16)); seed.push(Math.random());
    }
    const research = new Points(pointsGeometry(pos, col, size, seed, from), pointsMaterial({ mix: true, fade: [60, 120] }));
    research.frustumCulled = false;
    const researchCore = glow(CYAN, 1.2, 0);
    researchCore.position.copy(p0);
    scene.add(research, researchCore);

    // Outreach: rays reach out from the supplier towards potential buyers.
    const hub = glow(AMBER, 1.3, 0); hub.position.copy(p1);
    const rays = [], ends = [];
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2 + 0.3;
      const r = rand(1.7, 2.6);
      const end = p1.clone().add(V(Math.cos(a) * r, Math.sin(a) * r * 0.8, rand(-0.8, 0.8)));
      const mid = p1.clone().lerp(end, 0.5).add(V(0, 0.4, 0));
      const t = tube(new QuadraticBezierCurve3(p1.clone(), mid, end), { radius: 0.014, segments: 40, colorA: AMBER, colorB: CYAN, base: 0, pulseFreq: 3, pulseSpeed: 0.6, glowRadius: 5 });
      t.u.uDraw.value = 0;
      const e = glow(CYAN, 0.5, 0); e.position.copy(end);
      rays.push(t); ends.push(e); scene.add(t.group, e);
    }
    scene.add(hub);

    // Introduction: two nodes find each other.  Deal support: the connection stabilises.
    const pairs = [p2, p3].map((c, j) => {
      const a = c.clone().add(V(-1.3, -0.2, 0)), b = c.clone().add(V(1.3, -0.2, 0));
      const na = glow(AMBER, 1.0, 0), nb = glow(CYAN, 1.0, 0);
      na.position.copy(a); nb.position.copy(b);
      const arc = tube(new QuadraticBezierCurve3(a, c.clone().add(V(0, 1.5, 0)), b), { radius: j ? 0.04 : 0.025, segments: 60, colorA: AMBER, colorB: CYAN, base: 0, pulseFreq: 4, pulseSpeed: j ? 0.9 : 0.4, glowRadius: 6 });
      arc.u.uDraw.value = 0;
      scene.add(na, nb, arc.group);
      return { na, nb, arc };
    });
    const ring = glow(new Color('#ffe2b0'), 2.4, 0, 'ring'); ring.position.copy(p3.clone().add(V(0, 0.55, 0)));
    scene.add(ring);
    return { research, researchCore, hub, rays, ends, pairs, ring };
  })();

  /* ---------- 02 Connection: suppliers and buyers, and the bridge between ---------- */
  const conn = (() => {
    const C = W.conn;
    const cluster = (cx, color, n = 170) => {
      const pos = [], col = [], size = [], seed = [], from = [];
      for (let i = 0; i < n; i++) {
        const v = V(rand(-1, 1), rand(-1, 1), rand(-1, 1)).normalize().multiplyScalar(Math.pow(Math.random(), 0.6) * 1.5);
        pos.push(C.x + cx + v.x, C.y + v.y * 0.9, C.z + v.z);
        from.push(C.x + cx * 1.6 + v.x * 4, C.y + v.y * 3, C.z + v.z * 4);
        const c = Math.random() < 0.85 ? color : ICE; col.push(c.r, c.g, c.b);
        size.push(rand(0.06, 0.18)); seed.push(Math.random());
      }
      const p = new Points(pointsGeometry(pos, col, size, seed, from), pointsMaterial({ mix: true, fade: [60, 120] }));
      p.frustumCulled = false; scene.add(p);
      const core = glow(color, 3.2, 0); core.position.set(C.x + cx, C.y, C.z); scene.add(core);
      return { p, core };
    };
    const sup = cluster(-3.3, AMBER), buy = cluster(3.3, CYAN);
    const a = V(C.x - 3.3, C.y, C.z), b = V(C.x + 3.3, C.y, C.z);
    const main = tube(new QuadraticBezierCurve3(a, V(C.x, C.y + 3.6, C.z), b), { radius: 0.05, segments: 140, colorA: AMBER, colorB: CYAN, base: 0, pulseFreq: 6, pulseSpeed: 0.35, glowRadius: 6 });
    main.u.uDraw.value = 0; scene.add(main.group);
    const strands = [];
    for (let i = 0; i < 7; i++) {
      const s0 = a.clone().add(V(rand(-0.6, 0.6), rand(-0.8, 0.8), rand(-0.8, 0.8)));
      const s1 = b.clone().add(V(rand(-0.6, 0.6), rand(-0.8, 0.8), rand(-0.8, 0.8)));
      const t = tube(new QuadraticBezierCurve3(s0, V(C.x + rand(-0.8, 0.8), C.y + rand(1.2, 3.6), C.z + rand(-2.2, 2.2)), s1), { radius: 0.014, segments: 80, colorA: AMBER, colorB: CYAN, base: 0, pulseFreq: 4, pulseSpeed: rand(0.2, 0.5), glowRadius: 5 });
      t.u.uDraw.value = 0; t.delay = i * 0.07; scene.add(t.group); strands.push(t);
    }
    return { sup, buy, main, strands, boost: { research: 0, buyers: 0, intro: 0, support: 0 } };
  })();

  /* ---------- 03 Alignment: two paths become one ---------- */
  const align = (() => {
    const M = W.align;
    const pa = tube(new CatmullRomCurve3([V(-12, 3.6, -164), V(-9.5, 2.2, -168), V(-7, 0.6, -171), M.clone()]), { radius: 0.03, segments: 90, colorA: AMBER, colorB: new Color('#ffd9a0'), base: 0, pulseFreq: 5, pulseSpeed: 0.4 });
    const pb = tube(new CatmullRomCurve3([V(-1, -3.2, -164), V(-3, -1.8, -168), V(-5.2, -0.3, -171), M.clone()]), { radius: 0.03, segments: 90, colorA: CYAN, colorB: new Color('#c8f6ff'), base: 0, pulseFreq: 5, pulseSpeed: 0.4 });
    const merged = new CatmullRomCurve3([M.clone(), V(-6.4, 0.2, -176), V(-6.6, 0.1, -182)]);
    const pm = tube(merged, { radius: 0.05, segments: 80, colorA: new Color('#f3fbff'), colorB: new Color('#ffe7c2'), base: 0, pulseFreq: 6, pulseSpeed: 0.5 });
    [pa, pb, pm].forEach((t) => { t.u.uDraw.value = 0; scene.add(t.group); });
    const knot = glow(new Color('#ffffff'), 1.4, 0); knot.position.copy(M); scene.add(knot);
    const markers = [0.25, 0.5, 0.75, 1].map((u, i) => {
      const s = glow(i === 3 ? AMBER : CYAN, 0.55, 0); s.position.copy(merged.getPointAt(u)); scene.add(s); return s;
    });
    return { pa, pb, pm, knot, markers };
  })();

  /* ---------- 04 Expansion: the globe (data loads lazily) ---------- */
  globeGroup.visible = false; // shown once built and compiled
  scene.add(globeGroup);
  const globe = { ready: false, assemble: 0 };
  const loadGlobe = () => {
    if (globe.loading) return; globe.loading = true;
    fetch(globeUrl).then((r) => r.json()).then((arr) => {
      const n = arr.length / 2, pos = [], from = [], col = [], size = [], seed = [];
      const land = new Color('#7fdcff');
      for (let i = 0; i < n; i++) {
        const lat = arr[2 * i] / 10, lon = arr[2 * i + 1] / 10;
        const v = latLonToVec(lat, lon, W.R);
        pos.push(v.x, v.y, v.z);
        const f = v.clone().normalize().multiplyScalar(W.R * rand(1.6, 3.2)).add(V(rand(-3, 3), rand(-3, 3), rand(-3, 3)));
        from.push(f.x, f.y, f.z);
        const europe = lat > 35 && lat < 72 && lon > -12 && lon < 42;
        const c = europe ? land : land.clone().multiplyScalar(0.55); col.push(c.r, c.g, c.b);
        size.push(europe ? 0.12 : 0.085); seed.push(Math.random());
      }
      const dots = new Points(pointsGeometry(pos, col, size, seed, from), pointsMaterial({ mix: true, twinkle: 0.4, fade: [80, 160] }));
      dots.frustumCulled = false; dots.renderOrder = 2;
      dots.material.depthTest = true;
      // Dark body hides the far side; rim light gives the atmosphere.
      const body = new Mesh(new SphereGeometry(W.R * 0.985, 48, 32), new MeshBasicMaterial({ color: 0x050a17, transparent: true, opacity: 0 }));
      body.renderOrder = -1;
      const rim = new Mesh(new SphereGeometry(W.R * 1.035, 64, 48), new ShaderMaterial({
        vertexShader: TUBE_VERT, fragmentShader: RIM_FRAG, uniforms: { uColor: { value: CYAN.clone() }, uAlpha: { value: 0 } },
        transparent: true, depthWrite: false, blending: AdditiveBlending, side: DoubleSide,
      }));
      globeGroup.add(body, rim, dots);

      // Markets and routes (illustrative).
      const mk = (lat, lon, color, size) => { const s = glow(color, size, 0); s.position.copy(latLonToVec(lat, lon, W.R * 1.005)); globeGroup.add(s); return s; };
      const arcBetween = (a, b, color, lift) => {
        const va = latLonToVec(a[0], a[1], 1), vb = latLonToVec(b[0], b[1], 1);
        const ang = va.angleTo(vb);
        const pts = [];
        for (let i = 0; i <= 32; i++) {
          const t = i / 32;
          const v = va.clone().lerp(vb, t).normalize(); // close enough to slerp for short arcs
          if (ang > 0.6) { const s = Math.sin(ang); v.copy(va.clone().multiplyScalar(Math.sin((1 - t) * ang) / s).add(vb.clone().multiplyScalar(Math.sin(t * ang) / s))); }
          v.multiplyScalar(W.R * (1.005 + (lift + ang * 0.32) * Math.sin(Math.PI * t)));
          pts.push(v);
        }
        const t = tube(new CatmullRomCurve3(pts), { radius: 0.04, segments: 64, colorA: CYAN, colorB: color, base: 0, pulseFreq: 3, pulseSpeed: 0.45, glowRadius: 6 });
        t.u.uDraw.value = 0; globeGroup.add(t.group); return t;
      };
      const riga = mk(...RIGA, new Color('#ffffff'), 1.0);
      const rings = [0, 1, 2].map(() => { const r = new Mesh(new RingGeometry(0.96, 1, 64), new MeshBasicMaterial({ color: CYAN, transparent: true, opacity: 0, depthWrite: false, blending: AdditiveBlending, side: DoubleSide })); r.position.copy(latLonToVec(...RIGA, W.R * 1.01)); globeGroup.add(r); r.lookAt(W.globe.clone()); return r; });
      const baltic = [[59.44, 24.75], [54.69, 25.28]];
      const europe = [[60.17, 24.94], [59.33, 18.07], [52.23, 21.01], [52.52, 13.4], [55.68, 12.57], [59.91, 10.75], [50.08, 14.44], [48.21, 16.37], [52.37, 4.9], [50.85, 4.35], [48.86, 2.35], [51.5, -0.13], [45.46, 9.19], [40.42, -3.7], [47.5, 19.04]];
      const asia = [[41.01, 28.98], [31.23, 121.47], [37.57, 126.98], [19.08, 72.88], [22.54, 114.06]];
      const routes = {
        baltic: baltic.map((c) => ({ arc: arcBetween(RIGA, c, CYAN, 0.02), node: mk(...c, CYAN, 0.55) })),
        europe: europe.map((c, i) => ({ arc: arcBetween(RIGA, c, new Color('#9cefff'), 0.04), node: mk(...c, new Color('#9cefff'), 0.42), delay: (i % 5) * 0.06 })),
        asia: asia.map((c, i) => ({ arc: arcBetween(c, RIGA, AMBER, 0.12), node: mk(...c, AMBER, 0.6), delay: i * 0.08 })),
      };
      // Prepare the globe's graphics code in the background (no stall on the frame it first
      // appears), and only then show it.
      const done = () => { globeGroup.visible = true; Object.assign(globe, { ready: true, dots, body, rim, riga, rings, routes }); };
      if (renderer.compileAsync) renderer.compileAsync(globeGroup, camera, scene).then(done, done); else done();
    }).catch(() => { globe.failed = true; });
  };

  /* ---------- 05 Trust: a warm, quiet light ---------- */
  const trust = (() => {
    const light = glow(AMBER, 10, 0); light.position.copy(W.trust);
    const core = glow(new Color('#fff3dc'), 1.6, 0); core.position.copy(W.trust);
    const n = 70, pos = [], col = [], size = [], seed = [];
    for (let i = 0; i < n; i++) {
      pos.push(W.trust.x + rand(-4, 4), W.trust.y + rand(-3, 3), W.trust.z + rand(-3, 3));
      col.push(AMBER.r, AMBER.g, AMBER.b); size.push(rand(0.05, 0.12)); seed.push(Math.random());
    }
    const motes = new Points(pointsGeometry(pos, col, size, seed), pointsMaterial({ alpha: 0, drift: 0.5, fade: [40, 80] }));
    motes.frustumCulled = false;
    scene.add(light, core, motes);
    return { light, core, motes };
  })();

  /* ---------- 07 Contact: two streams form the bridge ---------- */
  const finale = (() => {
    const F = W.finale;
    const a = F.clone().add(V(-2.4, -0.2, 0)), b = F.clone().add(V(2.4, -0.2, 0));
    const apex = F.clone().add(V(0, 1.75, 0));
    const streamL = tube(new CatmullRomCurve3([V(-26, 15, -398), V(-14, 11, -389), V(-6.5, 6.9, -381), a.clone()]), { radius: 0.05, segments: 160, colorA: new Color('#7a4a12'), colorB: AMBER, base: 0, pulseFreq: 9, pulseSpeed: 0.7, glowRadius: 6 });
    const streamR = tube(new CatmullRomCurve3([V(26, 15, -398), V(14, 11, -389), V(6.5, 6.9, -381), b.clone()]), { radius: 0.05, segments: 160, colorA: new Color('#0b5a6a'), colorB: CYAN, base: 0, pulseFreq: 9, pulseSpeed: 0.7, glowRadius: 6 });
    const halfL = tube(new QuadraticBezierCurve3(a.clone(), F.clone().add(V(-1.3, 1.8, 0)), apex.clone()), { radius: 0.06, segments: 70, colorA: AMBER, colorB: new Color('#fff1da'), base: 0, pulseFreq: 3, pulseSpeed: 0.5, glowRadius: 6 });
    const halfR = tube(new QuadraticBezierCurve3(b.clone(), F.clone().add(V(1.3, 1.8, 0)), apex.clone()), { radius: 0.06, segments: 70, colorA: CYAN, colorB: new Color('#e6fdff'), base: 0, pulseFreq: 3, pulseSpeed: 0.5, glowRadius: 6 });
    [streamL, streamR, halfL, halfR].forEach((t) => { t.u.uDraw.value = 0; scene.add(t.group); });
    const na = glow(AMBER, 2.2, 0), nb = glow(CYAN, 2.2, 0);
    na.position.copy(a); nb.position.copy(b);
    const flare = glow(new Color('#ffffff'), 3, 0); flare.position.copy(apex);
    const ring = glow(new Color('#dff9ff'), 2, 0, 'ring'); ring.position.copy(apex);
    scene.add(na, nb, flare, ring);
    return { streamL, streamR, halfL, halfR, na, nb, flare, ring };
  })();

  /* ---------- Skip drawing chapters that are faded out ----------
     Every object stays in the scene, but a chapter whose fade is at zero is not drawn at all:
     phones were drawing all chapters (thousands of points) on every frame. */
  const cull = {
    disc: [disc.research, disc.researchCore, disc.hub, ...disc.rays.map((r) => r.group), ...disc.ends, ...disc.pairs.flatMap((p) => [p.na, p.nb, p.arc.group]), disc.ring],
    conn: [conn.sup.p, conn.sup.core, conn.buy.p, conn.buy.core, conn.main.group, ...conn.strands.map((t) => t.group)],
    align: [align.pa.group, align.pb.group, align.pm.group, align.knot, ...align.markers],
    trust: [trust.light, trust.core, trust.motes],
    finale: [finale.streamL.group, finale.streamR.group, finale.halfL.group, finale.halfR.group, finale.na, finale.nb, finale.flare, finale.ring],
  };
  // Prepare every chapter's graphics code now, while the page loads, so hidden chapters do not
  // stall the frame on which they first appear.
  renderer.compile(scene, camera);
  const show = (list, v) => { const on = v > 0.001; if (list.on === on) return; list.on = on; list.forEach((o) => { o.visible = on; }); };

  /* ---------- Light streaks during fast travel ---------- */
  const streaks = (() => {
    const n = tier.streaks, pos = [], end = [];
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2, r = rand(1.5, 9);
      const x = Math.cos(a) * r, y = Math.sin(a) * r * 0.7, z = rand(-70, 0);
      pos.push(x, y, z, x, y, z); end.push(0, 1);
    }
    const g = new BufferGeometry();
    g.setAttribute('position', new Float32BufferAttribute(pos, 3));
    g.setAttribute('aEnd', new Float32BufferAttribute(end, 1));
    const m = new ShaderMaterial({
      vertexShader: STREAK_VERT, fragmentShader: STREAK_FRAG,
      uniforms: { uTime: shared.uTime, uLen: { value: 0 }, uSpeed: { value: 40 }, uOpacity: { value: 0 } },
      transparent: true, depthWrite: false, blending: AdditiveBlending,
    });
    const l = new LineSegments(g, m); l.frustumCulled = false;
    camera.add(l);
    return m;
  })();

  /* ---------- Resize ---------- */
  let calmNow = false;
  let Wpx = 0, Hpx = 0, mobile = false, layoutW = 0;
  // The canvas is sized to the screen height with the address bar hidden (100lvh), so phones
  // do not resize it - which clears the picture - every time the address bar moves.
  const lvhProbe = document.createElement('div');
  lvhProbe.setAttribute('aria-hidden', 'true');
  lvhProbe.style.cssText = 'position:fixed;top:0;left:0;width:0;height:100vh;height:100lvh;visibility:hidden;pointer-events:none';
  document.body.appendChild(lvhProbe);
  let lastSize = '';
  const resize = (force) => {
    const w = window.innerWidth, h = Math.max(window.innerHeight, lvhProbe.offsetHeight || 0);
    if (force !== true && w + 'x' + h === lastSize) return;
    lastSize = w + 'x' + h;
    Wpx = w; Hpx = h;
    // Portrait screens up to tablet size: 3D above the text (same rule as the CSS "stacked" layout).
    mobile = matchMedia('(max-aspect-ratio: 1/1) and (max-width: 1200px)').matches;
    // Scenes scale with the screen height (vertical field of view), so the sideways offset does too:
    // on ultrawide screens it is measured as if the screen were 16:9, keeping each scene beside its text.
    layoutW = Math.min(Wpx, Hpx * 16 / 9);
    // Pixel budget: very large canvases (4K, 5K) render at a lower internal resolution.
    const budget = Math.sqrt(4.5e6 / (Wpx * Hpx));
    // Phones and tablets (calm mode): the 3D is only a background behind ordinary scrolling, so it is
    // drawn at a lower resolution to leave the phone's graphics chip free for smooth scrolling.
    calmNow = !!state.calm;
    const dpr = Math.max(0.5, Math.min(window.devicePixelRatio || 1, tier.dpr * dprScale, budget, calmNow ? 1 : 9));
    renderer.setPixelRatio(dpr);
    renderer.setSize(Wpx, Hpx, false);
    camera.aspect = Wpx / Hpx;
    camera.fov = Wpx / Hpx < 0.8 ? 62 : 45;
    camera.updateProjectionMatrix();
    shared.uPixel.value = dpr;
    shared.uScale.value = (Hpx * 0.5) / Math.tan(MathUtils.degToRad(camera.fov / 2));
    shared.uAspect.value = Wpx / Hpx;
  };
  let dprScale = 1;
  resize(true);
  let lastDraw = 0;
  window.addEventListener('resize', resize);

  /* ---------- Frame loop ---------- */
  let kS = state.reduced ? Math.round(state.k / 2) * 2 : state.k;
  let last = performance.now(), t0 = last, running = true, raf = 0;
  let roll = 0, vel = 0, par = { x: 0, y: 0 };
  let successAt = 0, frames = 0, slowAcc = 0, slowN = 0;
  // Pause after 3 minutes without input (1 minute with reduced motion, where nothing animates anyway).
  const IDLE_MS = state.reduced ? 60e3 : 180e3;
  let lastInput = performance.now(), idleSince = 0;
  // Play the logo intro only if the page has just opened (otherwise show the finished state).
  const introStart = state.intro && performance.now() < 2600 ? performance.now() : -1e9;
  const tmp = V(0, 0, 0), fwd = V(0, 0, 0), right = V(0, 0, 0), upv = V(0, 1, 0);

  const weightNear = (k, center, width) => clamp(1 - Math.abs(k - center) / width);

  const frame = (now) => {
    raf = 0;
    // Calm mode: 30 frames a second is plenty for a slow background, and halves the graphics work.
    if (state.calm && now - lastDraw < 30) { if (running) raf = requestAnimationFrame(frame); return; }
    lastDraw = now;
    if (!!state.calm !== calmNow) { slowAcc = 0; slowN = 0; resize(true); }
    const dt = Math.min(0.064, (now - last) / 1000); last = now;
    const time = (now - t0) / 1000;
    shared.uTime.value = state.reduced ? 0 : time;
    const reduced = state.reduced;

    // --- Camera key ---
    let kT = state.k;
    if (reduced) {
      // Still compositions: one per chapter, or one per resting scene.
      const ch = state.chapter, n = shots[ch].length;
      kT = Math.min(KMAX, ch * 2 + (n > 2 ? sceneHome(sceneAt(state.local[ch] || 0, n), n) : 0));
    }
    if (state.jump) {
      kS = state.jump.instant || reduced ? state.jump.k : Math.max(0, state.jump.k - 0.9);
      state.jump = null;
    }
    const prev = kS;
    kS = reduced ? kT : kS + (kT - kS) * (1 - Math.exp(-dt * (state.calm ? 1.3 : 3.4)));
    if (Math.abs(kT - kS) < 1e-4) kS = kT;
    vel = MathUtils.lerp(vel, (kS - prev) / Math.max(dt, 1e-3), 0.2);
    const k = clamp(kS, 0, KMAX);
    const kp = keyIndex(k);
    const kn = kp / (nKeys - 1);

    // --- Intro (logo forms, camera eases back into the hero composition) ---
    const it = reduced ? 1 : clamp((now - introStart) / 1000 / 3.2);
    const ipos = easeOut(clamp((it - 0.12) / 0.88));

    camCurve.getPoint(kn, tmp);
    const target = tgtCurve.getPoint(kn);
    if (ipos < 1) {
      tmp.lerp(V(0, 0.75, 4.2), 1 - ipos);
      target.lerp(V(0, 0.65, 0), 1 - ipos);
    }
    // Pointer parallax (desktop only).
    const pOn = !reduced && !mobile ? 1 : 0;
    par.x = MathUtils.lerp(par.x, state.mouse.x * pOn, 0.05);
    par.y = MathUtils.lerp(par.y, state.mouse.y * pOn, 0.05);
    fwd.subVectors(target, tmp).normalize();
    right.crossVectors(fwd, upv).normalize();
    tmp.addScaledVector(right, par.x * 0.35).addScaledVector(upv, par.y * 0.22);
    camera.position.copy(tmp);
    camera.up.set(0, 1, 0);
    camera.lookAt(target);
    // Banking from the path's turn and speed.
    const ahead = tgtCurve.getPoint(Math.min(1, kn + 0.02)).sub(target);
    const turn = fwd.clone().cross(ahead.normalize()).y;
    roll = MathUtils.lerp(roll, reduced ? 0 : clamp(-turn * 0.6 * Math.min(1, Math.abs(vel) * 1.2), -0.18, 0.18), 0.06);
    camera.rotateZ(roll);
    // Composition: shift the frame so the chapter's visual sits beside the text.
    const side = sideAt(kp) * (mobile ? 0.12 : 1) * ipos;
    camera.setViewOffset(Wpx, Hpx, -side * 0.2 * layoutW, mobile ? 0.16 * Hpx * ipos : 0, Wpx, Hpx);

    // --- Global atmosphere ---
    const trustW = weightNear(k, 10.5, 1.6), clarityW = weightNear(k, 12.5, 1.4);
    const dim = 1 - 0.45 * trustW - 0.3 * clarityW;
    stars.material.uniforms.uAlpha.value = dim;
    stars.material.uniforms.uTwinkle.value = 1 - 0.6 * clarityW;
    dust.material.uniforms.uAlpha.value = 0.11 * (1 - 0.5 * clarityW);
    sky.position.copy(camera.position);
    shared.uMouse.value = [state.mouse.x, state.mouse.y];
    shared.uMouseOn.value = pOn;
    trail.u.uLit.value = litAt(k) + 0.006;
    trail.u.uIntensity.value = (1 - 0.25 * clarityW) * (1 - 0.5 * clamp((k - 13) / 1));

    const speed = Math.abs(vel);
    streaks.uniforms.uOpacity.value = reduced ? 0 : clamp((speed - 0.35) * 0.55, 0, 0.55);
    streaks.uniforms.uLen.value = clamp(speed * 1.6, 0, 6);
    streaks.uniforms.uSpeed.value = 20 + speed * 30;

    // --- 00 Logo ---
    {
      const approach = reduced ? 1 : easeOut(clamp(it / 0.42));
      const spread = MathUtils.lerp(7.5, 1.6, approach);
      logo.amber.position.set(-spread, 0, 0); logo.cyan.position.set(spread, 0, 0);
      logo.amberCore.position.copy(logo.amber.position); logo.cyanCore.position.copy(logo.cyan.position);
      const draw = reduced ? 1 : smooth(clamp((it - 0.34) / 0.3));
      logo.arc.u.uDraw.value = draw;
      const near = weightNear(k, 0, 2.6);
      [logo.amber, logo.cyan].forEach((s) => { s.material.opacity = 0.9 * Math.max(near, 0.25); });
      [logo.amberCore, logo.cyanCore].forEach((s) => { s.material.opacity = Math.max(near, 0.3); });
      logo.arc.u.uIntensity.value = Math.max(near, 0.3);
    }

    // --- 01 Discovery ---
    {
      const L = state.local[1] || 0;
      const vis = clamp((k - 0.8) / 0.8) * (1 - clamp((k - 4.5) / 1));
      show(cull.disc, vis);
      const st = [0.02, 0.27, 0.52, 0.77].map((t) => (reduced ? (k >= 2 ? 1 : 0) : ramp(L, t, t + 0.16)));
      disc.research.material.uniforms.uMix.value = Math.max(st[0], reduced ? 1 : 0);
      disc.research.material.uniforms.uAlpha.value = vis;
      disc.researchCore.material.opacity = 0.5 * st[0] * vis;
      disc.hub.material.opacity = 0.9 * Math.max(st[1], 0.2) * vis;
      disc.rays.forEach((r, i) => { r.u.uDraw.value = smooth(st[1] * 1.4 - i * 0.05); r.u.uIntensity.value = vis; });
      disc.ends.forEach((e, i) => { e.material.opacity = 0.8 * smooth(st[1] * 1.4 - i * 0.05 - 0.2) * vis; });
      disc.pairs.forEach((p, j) => {
        const s = j === 0 ? st[2] : st[3];
        p.na.material.opacity = p.nb.material.opacity = 0.9 * Math.max(s, 0.15) * vis;
        p.arc.u.uDraw.value = j === 0 ? s : 1 * s;
        p.arc.u.uIntensity.value = vis * (j ? 1.3 : 1);
      });
      const pr = reduced ? 0.5 : (time * 0.5) % 1;
      disc.ring.scale.setScalar(1 + pr * 2.4);
      disc.ring.material.opacity = st[3] * (1 - pr) * 0.6 * vis;
    }

    // --- 02 Connection ---
    {
      const vis = clamp((k - 2.6) / 0.9) * (1 - clamp((k - 6.6) / 1));
      show(cull.conn, vis);
      const form = reduced ? (k >= 4 ? 1 : 0) : clamp((k - 3.5) / 1.4);
      const B = conn.boost;
      ['research', 'buyers', 'intro', 'support'].forEach((key) => { B[key] = MathUtils.lerp(B[key], state.focus === key ? 1 : 0, 0.08); });
      conn.sup.p.material.uniforms.uMix.value = clamp(form * 1.5);
      conn.buy.p.material.uniforms.uMix.value = clamp(form * 1.5);
      conn.sup.p.material.uniforms.uAlpha.value = vis * (1 + B.research * 1.2);
      conn.buy.p.material.uniforms.uAlpha.value = vis * (1 + B.buyers * 1.2);
      conn.sup.core.material.opacity = vis * (0.35 + B.research * 0.6);
      conn.buy.core.material.opacity = vis * (0.35 + B.buyers * 0.6);
      conn.main.u.uDraw.value = smooth((form - 0.25) / 0.6);
      conn.main.u.uIntensity.value = vis * (1 + B.intro * 1.3);
      conn.main.u.uPulseSpeed.value = 0.35 + B.support * 0.9;
      conn.strands.forEach((s) => {
        s.u.uDraw.value = smooth((form - 0.45 - s.delay) / 0.45);
        s.u.uIntensity.value = vis * (0.8 + B.intro * 0.6);
        s.u.uPulseSpeed.value = 0.3 + B.support * 1.0;
      });
    }

    // --- 03 Alignment ---
    {
      const vis = clamp((k - 4.8) / 1) * (1 - clamp((k - 8.2) / 1));
      show(cull.align, vis);
      const f = reduced ? (k >= 6 ? 1 : 0) : clamp((k - 5.5) / 1.2);
      const L = reduced ? 1 : (state.local[3] || 0);
      align.pa.u.uDraw.value = align.pb.u.uDraw.value = smooth(f);
      align.pm.u.uDraw.value = smooth((f - 0.7) / 0.3 + L * 0.3);
      [align.pa, align.pb, align.pm].forEach((t) => { t.u.uIntensity.value = vis; });
      align.knot.material.opacity = 0.8 * smooth((f - 0.8) / 0.2) * vis;
      align.markers.forEach((m, i) => { m.material.opacity = 0.9 * ramp(L, i * 0.22, i * 0.22 + 0.15) * vis; });
    }

    // --- 04 Globe ---
    if (!globe.loading && k > 3.5) loadGlobe();
    if (globe.ready) {
      const vis = clamp((k - 6.4) / 1) * (1 - clamp((k - 10.4) / 1.2));
      globeGroup.visible = vis > 0.001;
      const a = reduced ? (k >= 8 ? 1 : 0) : clamp((k - 6.6) / 1.4);
      const L = reduced ? 1 : (state.local[4] || 0);
      globe.dots.material.uniforms.uMix.value = a;
      globe.dots.material.uniforms.uAlpha.value = vis;
      globe.body.material.opacity = 0.92 * smooth((a - 0.5) / 0.5) * Math.min(1, vis * 2);
      globe.body.visible = vis > 0.001;
      globe.rim.material.uniforms.uAlpha.value = 0.3 * smooth(a) * vis;
      const s1 = ramp(L, 0.0, 0.2), s2 = ramp(L, 0.25, 0.45), s3 = ramp(L, 0.5, 0.72), s4 = ramp(L, 0.75, 0.95);
      globe.riga.material.opacity = (0.3 + 0.7 * s1) * vis * smooth(a);
      globe.rings.forEach((r, i) => {
        const ph = reduced ? 0.4 + i * 0.2 : (time * 0.33 + i / 3) % 1;
        const maxR = 0.4 + 0.9 * s2 + 1.4 * s3;
        r.scale.setScalar(0.1 + ph * maxR);
        r.material.opacity = (1 - ph) * 0.55 * s1 * vis;
      });
      const run = (list, s) => list.forEach((r) => {
        const d = smooth((s - (r.delay || 0)) / (1 - (r.delay || 0)));
        r.arc.u.uDraw.value = d; r.arc.u.uIntensity.value = vis;
        r.node.material.opacity = 0.85 * smooth((d - 0.85) / 0.15) * vis;
      });
      run(globe.routes.baltic, s2); run(globe.routes.europe, s3); run(globe.routes.asia, s4);
    }

    // --- 05 Trust ---
    {
      const w = weightNear(k, 10.4, 1.8);
      show(cull.trust, w);
      trust.light.material.opacity = 0.55 * w;
      trust.core.material.opacity = 0.8 * w;
      trust.motes.material.uniforms.uAlpha.value = w;
    }

    // --- 07 Finale ---
    {
      const f = reduced ? (k >= 14 ? 1 : 0) : clamp((k - 12.4) / 1.45);
      const vis = clamp((k - 11.8) / 1);
      show(cull.finale, vis);
      finale.streamL.u.uDraw.value = finale.streamR.u.uDraw.value = smooth(f);
      [finale.streamL, finale.streamR].forEach((t) => { t.u.uIntensity.value = vis; });
      const form = smooth((f - 0.7) / 0.3);
      if (state.success && state.success !== successAt) successAt = state.success;
      const since = successAt ? (performance.now() - successAt) / 1000 : 99;
      const closing = successAt ? smooth(since / 1.1) : 0;
      const halfDraw = form * (0.9 + 0.1 * closing);
      finale.halfL.u.uDraw.value = finale.halfR.u.uDraw.value = halfDraw;
      const pulse = successAt ? Math.exp(-Math.max(0, since - 1.0) * 1.6) * (since > 1.0 ? 1 : 0) : 0;
      [finale.halfL, finale.halfR].forEach((t) => { t.u.uIntensity.value = vis * (1 + pulse * 2 + closing * 0.4); });
      finale.na.material.opacity = finale.nb.material.opacity = 0.85 * smooth(f) * vis;
      finale.flare.material.opacity = vis * (pulse * 0.95 + closing * 0.25);
      finale.flare.scale.setScalar(3 + pulse * 6);
      const ringT = clamp((since - 1.0) / 1.8);
      finale.ring.scale.setScalar(1 + ringT * 14);
      finale.ring.material.opacity = successAt && since > 1.0 ? (1 - ringT) * 0.7 * vis : 0;
    }

    renderer.render(scene, camera);

    // Adaptive quality: if frames are consistently slow, lower resolution, then star count.
    frames++;
    // Phones and tablets (calm) draw at 30 fps on purpose, so their slow mark is a missed 30 fps frame.
    if (frames > 30 && !reduced) {
      slowAcc += dt; slowN++;
      const slow = calmNow ? 0.045 : 0.024;
      if (slowN >= 90) {
        const avg = slowAcc / slowN; slowAcc = 0; slowN = 0;
        if (avg > slow && dprScale > 0.6) { dprScale *= 0.8; resize(true); }
        else if (avg > slow) stars.geometry.setDrawRange(0, Math.floor(stars.geometry.attributes.position.count * 0.6));
      }
    }
    // Idle pause: after a few minutes with no input and the camera at rest, stop drawing
    // (saves battery and CPU). Any input brings it back; the picture is unchanged meanwhile.
    if (now - lastInput > IDLE_MS && kS === kT && (!successAt || (now - successAt) / 1000 > 6)) {
      idleSince = now; return;
    }
    if (running) raf = requestAnimationFrame(frame);
  };

  const wake = () => {
    lastInput = performance.now();
    if (idleSince) { t0 += lastInput - idleSince; idleSince = 0; }
    if (running && !raf) { last = performance.now(); raf = requestAnimationFrame(frame); }
  };
  for (const ev of ['scroll', 'wheel', 'pointermove', 'pointerdown', 'touchstart', 'keydown', 'resize', 'focusin', 'hashchange'])
    window.addEventListener(ev, wake, { passive: true, capture: true });
  state.wake = wake;

  document.addEventListener('visibilitychange', () => {
    running = !document.hidden;
    if (running) wake();
  });
  // Load the globe early, but only while nobody is scrolling or touching the page, so the work
  // never lands in the middle of a scroll (it used to start at 3.5 s, right when most visitors
  // scroll from the hero to chapter 01, and showed as a hitch).
  const loadWhenIdle = () => {
    if (globe.loading) return;
    if (performance.now() - lastInput < 900) { setTimeout(loadWhenIdle, 600); return; }
    if (window.requestIdleCallback) requestIdleCallback(() => { if (performance.now() - lastInput < 900) loadWhenIdle(); else loadGlobe(); }, { timeout: 1500 });
    else loadGlobe();
  };
  if (globeUrl && (state.k > 3.5 || location.hash === '#markets')) loadGlobe();
  else if (globeUrl) setTimeout(loadWhenIdle, 3500);

  await new Promise((resolve) => { raf = requestAnimationFrame((n) => { frame(n); resolve(); }); });
}
