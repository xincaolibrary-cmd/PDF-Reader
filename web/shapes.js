// Geometry shared by the screen and the saved PDF.
export function arrowHead([x1, y1, x2, y2], w) {
  const a = Math.atan2(y2 - y1, x2 - x1), n = 6 + w * 3;
  return [-1, 1].flatMap(s => [x2 - n * Math.cos(a + s * .45), y2 - n * Math.sin(a + s * .45)]);
}

// Corners of a shape. Boxes are kept as two opposite corners, the rest as a list.
export function polyOf(kind, v) {
  if (/^p/.test(kind)) return v;
  const [[a, b], [c, d]] = v.length > 1 ? v : [v[0], v[0]];
  return kind === 'tri' ? [[(a + c) / 2, b], [c, d], [a, d]] : [[a, b], [c, b], [c, d], [a, d]];
}
export function outlineOf(kind, v) {
  if (kind !== 'ellipse') return polyOf(kind, v);
  const [[a, b], [c, d]] = v;
  return Array.from({ length: 48 }, (_, i) => { const t = i * Math.PI / 24; return [(a + c) / 2 + (c - a) / 2 * Math.cos(t), (b + d) / 2 + (d - b) / 2 * Math.sin(t)]; });
}

// Revision cloud: round bumps along each side, always pointing outwards.
// Each bump is a little more than half a circle, drawn as three curves.
const BUMP = (() => {
  const h = .2, r = Math.hypot(.5, h), from = Math.PI + Math.atan2(h, .5), part = -(Math.PI + 2 * Math.atan2(h, .5)) / 3, k = 4 / 3 * Math.tan(part / 4);
  const at = a => [.5 + r * Math.cos(a), h + r * Math.sin(a)], go = a => [-r * Math.sin(a) * k, r * Math.cos(a) * k];
  return [0, 1, 2].map(i => { const a = from + i * part, b = a + part, [x, y] = at(a), [u, v] = at(b), [p, q] = go(a), [s, t] = go(b); return [[x + p, y + q], [u - s, v - t], i === 2 ? [1, 0] : [u, v]]; });
})();
export function cloudCurve(poly, w = 2) {
  const n = poly.length, len = i => Math.hypot(poly[(i + 1) % n][0] - poly[i][0], poly[(i + 1) % n][1] - poly[i][1]);
  const area = poly.reduce((s, [x, y], i) => { const [u, v] = poly[(i + 1) % n]; return s + x * v - u * y; }, 0), out = area > 0 ? 1 : -1;
  const step = Math.max(10 + w * 2, poly.reduce((s, _, i) => s + len(i), 0) / 160), curves = [];
  poly.forEach(([x0, y0], i) => {
    const l = len(i); if (l < .01) return; const [x1, y1] = poly[(i + 1) % n], bumps = Math.max(1, Math.round(l / step));
    const dx = (x1 - x0) / bumps, dy = (y1 - y0) / bumps, nx = dy * out, ny = -dx * out; // along the side, and outwards
    for (let k = 0; k < bumps; k++) for (const c of BUMP) curves.push(c.map(([a, b]) => [x0 + dx * (k + a) + nx * b, y0 + dy * (k + a) + ny * b]));
  });
  return { start: poly[0], curves };
}
