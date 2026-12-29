// Signatures: drawn by hand or taken from a picture. They are kept on this
// device only; a signature placed on a page travels with that PDF's markups.
import { box } from './box.js';
const h = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids.filter(Boolean)); return e; };
export const saved = () => { try { return JSON.parse(box.get('signatures') || '[]'); } catch { return []; } };
export const store = list => box.set('signatures', JSON.stringify(list));

// strokes -> an SVG path in a w by h box
export const signPath = v => v.map(l => {
  if (l.length < 6) return `M${l[0]} ${l[1]}L${l[2] ?? l[0] + .01} ${l[3] ?? l[1]}`;
  let d = `M${l[0]} ${l[1]}`; for (let i = 2; i < l.length - 2; i += 2) d += `Q${l[i]} ${l[i + 1]} ${(l[i] + l[i + 2]) / 2} ${(l[i + 1] + l[i + 3]) / 2}`;
  return d + `L${l.at(-2)} ${l.at(-1)}`;
}).join('');

function trim(strokes, pen) { // cut away the empty margin
  const xs = strokes.flatMap(l => l.filter((_, i) => i % 2 === 0)), ys = strokes.flatMap(l => l.filter((_, i) => i % 2)), lo = a => a.reduce((x, y) => Math.min(x, y)), hi = a => a.reduce((x, y) => Math.max(x, y));
  const x0 = lo(xs) - pen, y0 = lo(ys) - pen, r = n => Math.round(n * 10) / 10;
  return { v: strokes.map(l => l.map((n, i) => r(n - (i % 2 ? y0 : x0)))), w: r(hi(xs) + pen - x0), h: r(hi(ys) + pen - y0), pen };
}
async function fromPicture(file) { // a photo of ink on paper: the paper becomes see-through
  const img = await createImageBitmap(file), k = Math.min(1, 1000 / Math.max(img.width, img.height)), w = Math.max(1, Math.round(img.width * k)), hh = Math.max(1, Math.round(img.height * k));
  const c = h('canvas', { width: w, height: hh }), g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(img, 0, 0, w, hh);
  const px = g.getImageData(0, 0, w, hh), d = px.data, lum = i => d[i] * .3 + d[i + 1] * .59 + d[i + 2] * .11;
  let clear = false; for (let i = 3; i < d.length; i += 4) if (d[i] < 200) { clear = true; break; }
  if (!clear) { const all = []; for (let i = 0; i < d.length; i += 4 * 37) all.push(lum(i)); all.sort((a, b) => a - b); const paper = all[all.length * .6 | 0], ink = all[all.length * .005 | 0], top = paper - (paper - ink) * .25, low = paper - (paper - ink) * .6; for (let i = 0; i < d.length; i += 4) d[i + 3] = Math.max(0, Math.min(255, (top - lum(i)) / Math.max(1, top - low) * 255)); }
  let x0 = w, y0 = hh, x1 = 0, y1 = 0; for (let y = 0; y < hh; y++) for (let x = 0; x < w; x++) if (d[(y * w + x) * 4 + 3] > 90) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
  if (x1 <= x0 || y1 <= y0) throw new Error('empty'); g.putImageData(px, 0, 0);
  const cw = x1 - x0 + 1, ch = y1 - y0 + 1, s = Math.min(1, 480 / cw), o = h('canvas', { width: Math.max(1, Math.round(cw * s)), height: Math.max(1, Math.round(ch * s)) }); o.getContext('2d').drawImage(c, x0, y0, cw, ch, 0, 0, o.width, o.height);
  return { img: o.toDataURL('image/png'), w: o.width, h: o.height };
}
export function newSignature(dialog) { // -> a signature, or null
  return new Promise(res => {
    let out = null, strokes = [], cur = null; const NS = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(NS, 'svg'), path = document.createElementNS(NS, 'path'), pad = h('div', { className: 'signpad' }), err = h('p', { textContent: 'Sign with a pen, finger or mouse.' });
    path.setAttribute('class', 'signink'); svg.append(path); pad.append(svg); const draw = () => path.setAttribute('d', signPath(cur ? [...strokes, cur] : strokes));
    const at = e => { const r = pad.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top].map(n => Math.round(n * 10) / 10); };
    pad.onpointerdown = e => { e.preventDefault(); pad.setPointerCapture(e.pointerId); cur = at(e); cur.id = e.pointerId; draw(); };
    pad.onpointermove = e => { if (cur?.id !== e.pointerId) return; const id = cur.id; for (const q of e.getCoalescedEvents?.().length ? e.getCoalescedEvents() : [e]) { const [x, y] = at(q); if (Math.hypot(x - cur.at(-2), y - cur.at(-1)) > 1.5) cur.push(x, y); } cur.id = id; draw(); };
    pad.onpointerup = pad.onpointercancel = e => { if (cur?.id !== e.pointerId) return; strokes.push([...cur]); cur = null; draw(); };
    const pic = h('input', { type: 'file', accept: 'image/*', async onchange() { const f = pic.files[0]; pic.value = ''; if (!f) return; try { out = await fromPicture(f); dialog.close(); } catch { err.textContent = 'No signature could be found in that picture.'; } } });
    const btn = (t, onclick, c = 'btn') => h('button', { type: 'button', className: c, textContent: t, onclick });
    dialog.replaceChildren(h('h2', { textContent: 'New signature' }), err, pad, h('div', { className: 'acts' },
      h('label', { className: 'btn' }, pic, 'Use a picture'), btn('Clear', () => { strokes = []; draw(); }), btn('Cancel', () => dialog.close()),
      btn('Save signature', () => { if (!strokes.length) { err.textContent = 'Sign in the box first.'; return; } out = trim(strokes, 2.6); dialog.close(); }, 'btn strong')));
    dialog.classList.add('big'); dialog.onclose = () => { dialog.classList.remove('big'); res(out); }; dialog.showModal();
  });
}
