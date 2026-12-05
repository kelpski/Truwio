// Generates src/assets/data/globe-land.json: evenly spaced dots on the land areas of the globe.
// Source: world-atlas (Natural Earth 1:110m land, public domain). Run: npm run globe
import { readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const topo = JSON.parse(readFileSync(require.resolve('world-atlas/land-110m.json'), 'utf8'));
const [sx, sy] = topo.transform.scale;
const [tx, ty] = topo.transform.translate;

const arcs = topo.arcs.map((arc) => {
  let x = 0, y = 0;
  return arc.map(([dx, dy]) => { x += dx; y += dy; return [x * sx + tx, y * sy + ty]; });
});
const ring = (idxs) => {
  const pts = [];
  idxs.forEach((i, n) => {
    const a = i < 0 ? arcs[~i].slice().reverse() : arcs[i];
    pts.push(...(n ? a.slice(1) : a));
  });
  return pts;
};
const polys = [];
for (const g of topo.objects.land.geometries) {
  const list = g.type === 'Polygon' ? [g.arcs] : g.type === 'MultiPolygon' ? g.arcs : [];
  for (const p of list) {
    const rings = p.map(ring);
    const xs = rings[0].map((q) => q[0]), ys = rings[0].map((q) => q[1]);
    polys.push({ rings, box: [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)] });
  }
}
const inRing = (x, y, r) => {
  let inside = false;
  for (let i = 0, j = r.length - 1; i < r.length; j = i++) {
    const [xi, yi] = r[i], [xj, yj] = r[j];
    if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
};
const onLand = (lon, lat) => polys.some((p) =>
  lon >= p.box[0] && lon <= p.box[2] && lat >= p.box[1] && lat <= p.box[3] &&
  inRing(lon, lat, p.rings[0]) && !p.rings.slice(1).some((h) => inRing(lon, lat, h)));

const N = 26000, out = [];
const golden = Math.PI * (3 - Math.sqrt(5));
for (let i = 0; i < N; i++) {
  const y = 1 - (i / (N - 1)) * 2;
  const lat = Math.asin(y) * 180 / Math.PI;
  const lon = ((((i * golden) * 180 / Math.PI) % 360) + 540) % 360 - 180;
  if (lat < -58) continue;
  if (onLand(lon, lat)) out.push(Math.round(lat * 10), Math.round(lon * 10));
}
writeFileSync(new URL('../src/assets/data/globe-land.json', import.meta.url), JSON.stringify(out));
console.log(`Wrote ${out.length / 2} land dots.`);
