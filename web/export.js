// Writes the marks into a copy of the PDF as standard annotations, so other
// apps (Acrobat, Edge, Xodo) can show, edit or remove them.
import { arrowHead, cloudCurve, polyOf } from './shapes.js';
import { fitText, FACE, LEAD, PAD, widthOf } from './text.js';

let lib;
export const pdfLib = () => lib ||= new Promise((res, rej) => {
  if (window.PDFLib) return res(window.PDFLib);
  const s = document.createElement('script');
  s.src = 'lib/pdf-lib.min.js';
  s.onload = () => res(window.PDFLib);
  s.onerror = () => { lib = null; rej(new Error('Part of the app did not load. Check your connection and try again.')); };
  document.head.append(s);
});

const rgb = c => [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16) / 255);
export const f = x => (+x).toFixed(2);

export async function read(blob) {
  const { PDFDocument } = await pdfLib();
  try { return await PDFDocument.load(await blob.arrayBuffer(), { updateMetadata: false }); }
  catch (e) {
    throw new Error(/encrypt/i.test(e.message) ? 'This PDF is protected, so the app cannot make a copy, print or extract pages from it. Your markups stay in the app.' : 'This PDF is damaged in a way that stops a copy being made. Your markups stay in the app.');
  }
}
const pdfBlob = async doc => new Blob([await doc.save()], { type: 'application/pdf' });
export const boxOf = ([a, b, c, d]) => [Math.min(a, c), Math.min(b, d), Math.max(a, c), Math.max(b, d)];
const reach = m => { // the area a mark covers, a little generously
  const v = m.k === 'hl' ? m.q.flat() : m.p, xs = v.filter((_, i) => i % 2 === 0), ys = v.filter((_, i) => i % 2), pad = m.k === 'note' ? 11 : (m.w || 0) + (/cloud/.test(m.sh) ? 12 : 1) + (m.a ? 6 + m.w * 3 : 0);
  const lo = a => a.reduce((x, y) => Math.min(x, y)), hi = a => a.reduce((x, y) => Math.max(x, y)); return [lo(xs) - pad, lo(ys) - pad, hi(xs) + pad, hi(ys) + pad];
};
const meet = (a, b) => a[0] < b[2] && b[0] < a[2] && a[1] < b[3] && b[1] < a[3];

// A finished copy. rotations: page -> degrees added. only: the page numbers to keep.
// open: opens a PDF for drawing, needed when something is redacted.
// loose: leave ordinary marks out, because they stay editable elsewhere.
export async function markedCopy(blob, marks, { rotations = new Map(), only = null, open, loose = false, progress, ai = null } = {}) {
  const { degrees } = await pdfLib();
  if (only) marks = marks.filter(m => only.includes(m.page));
  const boxes = new Map(); for (const { page, item: m } of marks) if (m.k === 'redact') boxes.set(page, [...(boxes.get(page) || []), boxOf(m.p)]);
  const under = marks.filter(({ page, item: m }) => m.k !== 'redact' && boxes.get(page)?.some(b => meet(b, reach(m))));
  let doc = await read(blob), pictures = null;
  if (boxes.size) { // marks touching a redacted area become part of the picture, and are cut with it
    await annotate(doc, under); const seen = await open(await pdfBlob(doc)); pictures = new Map(); doc = await read(blob);
    try { let n = 0; for (const [page, list] of boxes) { progress?.(++n, boxes.size); pictures.set(page, await picture(await seen.getPage(page), list)); } } finally { seen.loadingTask.destroy(); }
  }
  const pages = doc.getPages();
  if (pictures || only) await cut(doc, pages, pictures || new Map(), only);
  for (const [n, r] of rotations) if (r && (!only || only.includes(n))) pages[n - 1].setRotation(degrees(((pages[n - 1].getRotation().angle + r) % 360 + 360) % 360));
  if (ai?.list.length) {
    const bad = lostWords(pictures || new Map()), late = new Set(marks.filter(x => x.item.k === 'redact' && x.item.at > ai.at).map(x => x.page)); // what a title may give away
    await outline(doc, ai.list.filter(b => (!only || only.includes(b.n)) && !late.has(b.n) && !bits(b.title).some(w => bad.has(w))).map(b => ({ ...b, page: pages[b.n - 1] })));
  }
  if (!loose) await annotate(doc, marks.filter(x => x.item.k !== 'redact' && !under.includes(x)), pages);
  const left = marks.filter(x => x.item.k !== 'redact' && !under.includes(x)).map(x => ({ item: x.item, page: only ? only.indexOf(x.page) + 1 : x.page }));
  return { blob: await pdfBlob(doc), left, redacted: [...boxes.values()].flat().length };
}

// ---------- the app's bookmarks, written as the PDF's own
async function outline(doc, list) {
  if (!list.length) return; const { PDFName: N, PDFHexString, PDFDict } = await pdfLib(), cx = doc.context, cat = doc.catalog, top = { kids: [], level: -1 }, path = [top];
  for (const b of list) { while (path.at(-1).level >= b.level) path.pop(); const it = { ...b, kids: [] }; path.at(-1).kids.push(it); path.push(it); }
  const write = (kids, parent) => { // links the items of one level together
    const refs = kids.map(() => cx.nextRef());
    kids.forEach((k, i) => { const d = { Title: PDFHexString.fromText(k.title), Parent: parent, Dest: [k.page.ref, 'XYZ', null, k.top, null] }; if (i) d.Prev = refs[i - 1]; if (i < kids.length - 1) d.Next = refs[i + 1];
      if (k.kids.length) { const r = write(k.kids, refs[i]); Object.assign(d, { First: r[0], Last: r.at(-1), Count: -r.length }); } cx.assign(refs[i], cx.obj(d)); });
    return refs;
  };
  const own = cat.lookup(N.of('Outlines')), last = own instanceof PDFDict && own.lookup(N.of('Last'));
  if (last instanceof PDFDict) { // the PDF already has bookmarks: add these after them, under one heading
    const root = cat.get(N.of('Outlines')), prev = own.get(N.of('Last')), [r] = write([{ title: 'AI bookmarks', page: list[0].page, top: null, kids: top.kids }], root);
    cx.lookup(r).set(N.of('Prev'), prev); last.set(N.of('Next'), r); own.set(N.of('Last'), r); const c = own.get(N.of('Count')); if (c) own.set(N.of('Count'), cx.obj(c.asNumber() + 1)); return;
  }
  const root = cx.nextRef(), r = write(top.kids, root); cx.assign(root, cx.obj({ Type: 'Outlines', First: r[0], Last: r.at(-1), Count: r.length })); cat.set(N.of('Outlines'), root);
}

// ---------- redaction. The page is redrawn as a picture with the areas blacked
// out, and that picture replaces everything the page used to hold.
async function picture(pg, boxes) {
  const [x0, y0, x1, y1] = pg.view, w = x1 - x0, h = y1 - y0, k = Math.min(3, Math.sqrt(70e6 / (w * h))), T = 2048, tiles = [];
  const W = Math.round(w * k), H = Math.round(h * k), box = boxes.map(b => [(b[0] - x0) * k - 1, (y1 - b[3]) * k - 1, (b[2] - x0) * k + 1, (y1 - b[1]) * k + 1]);
  for (let ty = 0; ty < H; ty += T) for (let tx = 0; tx < W; tx += T) {
    const cv = document.createElement('canvas'); cv.width = Math.min(T, W - tx); cv.height = Math.min(T, H - ty);
    await pg.render({ canvas: cv, viewport: pg.getViewport({ scale: k / (pg.userUnit || 1), rotation: 0, offsetX: -tx, offsetY: -ty }) }).promise;
    const g = cv.getContext('2d'); g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = 1; g.globalCompositeOperation = 'source-over'; g.fillStyle = '#000'; for (const b of box) g.fillRect(b[0] - tx, b[1] - ty, b[2] - b[0], b[3] - b[1]);
    const jpg = await new Promise(r => cv.toBlob(r, 'image/jpeg', .92)); if (!jpg) throw new Error('This page is too large to redact on this device.');
    tiles.push({ jpg: await jpg.arrayBuffer(), x: x0 + tx / k, y: y1 - (ty + cv.height) / k, w: cv.width / k, h: cv.height / k }); cv.width = 0;
  }
  const words = []; // what was removed, so the same words can be cleared from bookmarks
  for (const i of (await pg.getTextContent()).items) { if (!i.str?.trim()) continue; const [a, b, c, d, x, y] = i.transform, q = [[0, -.25], [i.width / (Math.hypot(a, b) || 1), 0], [0, 1], [i.width / (Math.hypot(a, b) || 1), 1]].map(([u, v]) => [x + a * u + c * v, y + b * u + d * v]), r = [Math.min(...q.map(p => p[0])), Math.min(...q.map(p => p[1])), Math.max(...q.map(p => p[0])), Math.max(...q.map(p => p[1]))]; if (boxes.some(b => meet(b, r))) words.push(i.str); }
  return { tiles, words };
}
const bits = t => t.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim().split(' ').flatMap(w => /[\u2e80-\ua4cf\uac00-\ud7a3]/.test(w) ? (w.length < 3 ? [w] : [...w].slice(1).map((c, i) => w[i] + c)) : w.length > 3 || /\d\d/.test(w) ? [w] : []);
const lostWords = pictures => new Set([...pictures.values()].flatMap(p => p.words.flatMap(bits)));
// Takes pages or page contents out, along with every other place a PDF can keep the same information.
async function cut(doc, pages, pictures, only) {
  const { PDFName: N, PDFDict, PDFArray, PDFRef, PDFStream, PDFRawStream, decodePDFRawStream, PDFHexString, PDFString } = window.PDFLib, cx = doc.context, cat = doc.catalog, get = o => o instanceof PDFRef ? cx.lookup(o) : o;
  const gone = i => only && !only.includes(i + 1), lost = new Set(); // pictures and forms used by pages that change
  for (const p of pages) { // shared settings move down to each page, so nothing hangs on by the family tree
    for (const k of ['Resources', 'MediaBox', 'CropBox', 'Rotate']) { const v = p.node.getInheritableAttribute(N.of(k)); if (v) p.node.set(N.of(k), v); }
  }
  const xobj = p => { const r = get(p.node.get(N.of('Resources'))), x = r instanceof PDFDict && get(r.get(N.of('XObject'))); return x instanceof PDFDict ? x : null; };
  pages.forEach((p, i) => { if (pictures.has(i + 1) || gone(i)) for (const [, v] of xobj(p)?.entries() || []) lost.add(String(v)); });
  const climb = n => { const d = get(n); if (!(d instanceof PDFDict) || String(d.get(N.of('Type'))) !== '/Pages') return; d.delete(N.of('Resources')); for (const k of get(d.get(N.of('Kids')))?.asArray?.() || []) climb(k); }; climb(cat.get(N.of('Pages')));
  pages.forEach((p, i) => {
    if (pictures.has(i + 1) || gone(i)) return; const x = xobj(p); if (!x || ![...x.entries()].some(([, v]) => lost.has(String(v)))) return;
    let text = ''; const c = get(p.node.get(N.of('Contents')));
    try { for (const s of c instanceof PDFArray ? c.asArray().map(get) : c ? [c] : []) text += new TextDecoder('latin1').decode(s instanceof PDFRawStream ? decodePDFRawStream(s).decode() : s.getContents()) + '\n'; } catch { return; }
    const r = get(p.node.get(N.of('Resources'))).clone(cx), nx = x.clone(cx); for (const [k, v] of x.entries()) if (lost.has(String(v)) && !text.includes(k.asString()) && !text.includes(k.decodeText())) nx.delete(k);
    r.set(N.of('XObject'), nx); p.node.set(N.of('Resources'), r);
  });
  for (const k of ['AcroForm', 'StructTreeRoot', 'MarkInfo', 'Metadata', 'PieceInfo', 'AF', 'Threads', 'Collection', 'OpenAction', 'AA', 'SpiderInfo', 'DSS', 'Perms']) cat.delete(N.of(k));
  const names = get(cat.get(N.of('Names'))), dests = names instanceof PDFDict && names.get(N.of('Dests')); cat.delete(N.of('Names')); if (dests) cat.set(N.of('Names'), cx.obj({ Dests: dests }));
  cx.trailerInfo.Info = undefined;
  if (only) cat.delete(N.of('Outlines'));
  else { // bookmarks that share a word with what was removed: better to lose one too many
    const bad = lostWords(pictures), seen = new Set();
    const walk = r => { for (let o = get(r); o instanceof PDFDict && !seen.has(o); o = get(o.get(N.of('Next')))) { seen.add(o); const t = get(o.get(N.of('Title'))); if (t instanceof PDFString || t instanceof PDFHexString) { if (bits(t.decodeText()).some(w => bad.has(w))) o.set(N.of('Title'), PDFHexString.fromText('Redacted')); } walk(o.get(N.of('First'))); } };
    walk(get(cat.get(N.of('Outlines')))?.get?.(N.of('First')));
  }
  for (let i = 0; i < pages.length; i++) {
    const node = pages[i].node, pic = pictures.get(i + 1); if (gone(i)) continue;
    for (const k of ['Thumb', 'PieceInfo', 'Metadata', 'StructParents', 'B', 'AF', 'AA']) node.delete(N.of(k));
    if (pic) {
      for (const [k] of [...node.entries()]) if (!['Type', 'Parent', 'MediaBox', 'CropBox', 'Rotate', 'UserUnit'].includes(k.decodeText())) node.delete(k);
      const x = {}; let ops = ''; for (const [j, t] of pic.tiles.entries()) { x['T' + j] = (await doc.embedJpg(t.jpg)).ref; ops += `q ${f(t.w)} 0 0 ${f(t.h)} ${f(t.x)} ${f(t.y)} cm /T${j} Do Q\n`; }
      node.set(N.of('Resources'), cx.obj({ XObject: x })); node.set(N.of('Contents'), cx.register(cx.flateStream(ops)));
    } else for (const a of get(node.get(N.of('Annots')))?.asArray?.() || []) { const d = get(a); if (d instanceof PDFDict && String(get(d.get(N.of('Subtype')))) === '/Widget') for (const k of ['Parent', 'Kids', 'StructParent']) d.delete(N.of(k)); }
  }
  for (let i = pages.length - 1; i >= 0; i--) if (gone(i)) { const ref = pages[i].ref; doc.removePage(i); cx.delete(ref); }
  await doc.flush(); sweep(cx, { PDFDict, PDFArray, PDFRef, PDFStream });
}
function sweep(cx, { PDFDict, PDFArray, PDFRef, PDFStream }) { // drops everything no longer reachable, so nothing removed is left in the file
  const keep = new Set(), todo = [cx.trailerInfo.Root, cx.trailerInfo.Info]; let o;
  while (todo.length) {
    o = todo.pop(); if (!o) continue;
    if (o instanceof PDFRef) { const k = o.toString(); if (!keep.has(k)) { keep.add(k); todo.push(cx.lookup(o)); } }
    else if (o instanceof PDFStream) todo.push(o.dict); else if (o instanceof PDFDict) for (const [, v] of o.entries()) todo.push(v); else if (o instanceof PDFArray) todo.push(...o.asArray());
  }
  for (const [r] of cx.enumerateIndirectObjects()) if (!keep.has(r.toString())) cx.delete(r);
}

async function annotate(doc, marks, pages = doc.getPages()) {
  const { PDFName, PDFHexString, StandardFonts } = await pdfLib(), cx = doc.context; let helv;
  for (const { page, item: m } of marks) {
    const pg = pages[page - 1]; if (!pg) continue;
    const col = rgb(m.c), rg = col.map(f).join(' ');
    const soft = m.k === 'hl' || m.hl;
    let xs = [], ys = [], ops = '', extra = {}, res = {}, frame = null;
    if (m.k === 'hl') {
      for (const [x0, y0, x1, y1] of m.q) {
        xs.push(x0, x1); ys.push(y0, y1);
        ops += `${f(x0)} ${f(y0)} ${f(x1 - x0)} ${f(y1 - y0)} re f\n`;
      }
      extra = { Subtype: 'Highlight', QuadPoints: m.q.flatMap(([x0, y0, x1, y1]) => [x0, y1, x1, y1, x0, y0, x1, y0]) };
      ops = `${rg} rg\n` + ops;
    } else if (m.k === 'note') {
      const [x, y] = m.p;
      xs = [x - 10, x + 10]; ys = [y - 10, y + 10];
      ops = `${rg} rg 0.15 0.15 0.15 RG 1 w ${f(x - 9)} ${f(y - 9)} 18 18 re B\n` +
        [4, 0, -4].map(d => `${f(x - 5)} ${f(y + d)} m ${f(x + 5)} ${f(y + d)} l S\n`).join('');
      extra = { Subtype: 'Text', Name: 'Comment' };
    } else if (m.k === 'text' || m.k === 'sign') { // drawn upright in its own frame, then turned to match the page as it was read
      const b = boxOf(m.p), side = m.r % 180, W = side ? b[3] - b[1] : b[2] - b[0], H = side ? b[2] - b[0] : b[3] - b[1], t = m.r * Math.PI / 180;
      frame = { rect: b, box: [0, 0, W, H], m: [Math.cos(t), Math.sin(t), -Math.sin(t), Math.cos(t), 0, 0].map(n => Math.round(n)) };
      if (m.k === 'text') {
        const { lines } = fitText(m, W, H), pad = m.box ? PAD : 0; let enc = null;
        try { helv ||= await doc.embedFont(StandardFonts.Helvetica); enc = lines.map(l => helv.encodeText(l).toString()); } catch {}
        if (m.box) ops += `${m.f ? '1 1 1 rg ' : ''}${rg} RG 1 w 0.5 0.5 ${f(W - 1)} ${f(H - 1)} re ${m.f ? 'B' : 'S'}\n`;
        if (enc) { res.Font = { H: helv.ref }; ops += `BT /H ${f(m.fs)} Tf ${rg} rg ${f(m.fs * LEAD)} TL ${f(pad)} ${f(H - pad - m.fs)} Td\n` + enc.map(e => `${e} Tj T*\n`).join('') + 'ET\n'; }
        else { const png = await textPicture(m, lines, W, H, pad); res.XObject = { P: (await doc.embedPng(png)).ref }; ops += `q ${f(W)} 0 0 ${f(H)} 0 0 cm /P Do Q\n`; } // other alphabets
        extra = { Subtype: 'FreeText', DA: PDFHexString.fromText(`/Helv ${m.fs} Tf ${rg} rg`), IT: m.box ? 'FreeText' : 'FreeTextTypeWriter', Contents: PDFHexString.fromText(m.tx) };
      } else {
        if (!m.v && !m.img) continue; // a place kept for a signature shows only once it is signed
        ops += await signOps(doc, m, 0, 0, W, H, res);
        extra = { Subtype: 'Stamp', Name: 'Signature' };
      }
    } else if (m.k === 'shape') {
      const v = []; for (let i = 0; i < m.p.length; i += 2) v.push([m.p[i], m.p[i + 1]]);
      const cloud = /cloud/.test(m.sh), poly = polyOf(m.sh, v);
      for (const [x, y] of poly) { xs.push(x); ys.push(y); }
      ops = `${rg} RG ${rg} rg ${f(m.w)} w 1 J 1 j\n`;
      if (m.sh === 'ellipse') {
        const [x0, y0] = poly[0], [x1, y1] = poly[2], cx0 = (x0 + x1) / 2, cy0 = (y0 + y1) / 2, a = Math.abs(x1 - x0) / 2, b = Math.abs(y1 - y0) / 2, q = .5523;
        ops += `${f(cx0 + a)} ${f(cy0)} m\n` + [[a, b * q, a * q, b, 0, b], [-a * q, b, -a, b * q, -a, 0], [-a, -b * q, -a * q, -b, 0, -b], [a * q, -b, a, -b * q, a, 0]].map(c => c.map((n, i) => f(n + (i % 2 ? cy0 : cx0))).join(' ') + ' c\n').join('');
      } else if (cloud) { const { start, curves } = cloudCurve(poly, m.w); for (const [x, y] of curves.flat()) { xs.push(x); ys.push(y); } ops += `${start.map(f).join(' ')} m\n` + curves.map(c => c.flat().map(f).join(' ') + ' c\n').join(''); }
      else ops += poly.map((c, i) => `${c.map(f).join(' ')} ${i ? 'l' : 'm'}\n`).join('');
      ops += m.f ? 'h /F gs f\n' : 'h S\n';
      if (m.f) ops += ops.slice(ops.indexOf('\n') + 1, ops.lastIndexOf('h /F')).replace(/^/, '/G gs\n') + 'h S\n'; // fill is see-through, the edge is not
      extra = { Subtype: m.sh === 'ellipse' ? 'Circle' : m.sh === 'rect' || m.sh === 'cloud' ? 'Square' : 'Polygon', BS: { W: m.w },
        ...(/^p/.test(m.sh) ? { Vertices: m.p } : {}), ...(cloud ? { BE: { S: 'C', I: 1 } } : {}), ...(m.f ? { IC: col } : {}) };
    } else {
      const p = m.p;
      for (let i = 0; i < p.length; i += 2) { xs.push(p[i]); ys.push(p[i + 1]); }
      ops = `${rg} RG ${f(m.w)} w 1 J 1 j\n${f(p[0])} ${f(p[1])} m\n`;
      if (p.length === 2) ops += `${f(p[0])} ${f(p[1])} l\n`;
      for (let i = 2; i < p.length; i += 2) ops += `${f(p[i])} ${f(p[i + 1])} l\n`;
      if (m.a) {
        const h = arrowHead(p, m.w);
        xs.push(h[0], h[2]); ys.push(h[1], h[3]);
        ops += `${f(h[0])} ${f(h[1])} m ${f(p[2])} ${f(p[3])} l ${f(h[2])} ${f(h[3])} l\n`;
      }
      ops += 'S\n';
      extra = m.k === 'line'
        ? { Subtype: 'Line', L: p, LE: ['None', m.a ? 'OpenArrow' : 'None'], BS: { W: m.w } }
        : { Subtype: 'Ink', InkList: [p], BS: { W: m.w } };
    }
    if (frame) { xs = [0]; ys = [0]; }
    const pad = (m.w || 0) + 1;
    const lo = a => a.reduce((x, y) => Math.min(x, y)), hi = a => a.reduce((x, y) => Math.max(x, y));
    const rect = frame ? frame.rect : [lo(xs) - pad, lo(ys) - pad, hi(xs) + pad, hi(ys) + pad];
    const gs = soft ? { CA: .45, ca: .45, BM: 'Multiply' } : { CA: 1, ca: 1 };
    const ap = cx.register(cx.flateStream('/G gs\n' + ops, {
      Type: 'XObject', Subtype: 'Form', BBox: frame ? frame.box : rect, ...(frame ? { Matrix: frame.m } : {}), Resources: { ExtGState: { G: gs, F: { CA: .18, ca: .18 } }, ...res },
      ...(soft ? { Group: { S: 'Transparency' } } : {}),
    }));
    const an = cx.obj({ Type: 'Annot', ...extra, Rect: rect, C: col, CA: soft ? .45 : 1, F: 4, P: pg.ref, AP: { N: ap } });
    an.set(PDFName.of('NM'), PDFHexString.fromText(m.id));
    if (m.note) an.set(PDFName.of('Contents'), PDFHexString.fromText(m.note));
    pg.node.addAnnot(cx.register(an));
  }
}
// The handwritten look of a signature, inside the box x y W H.
export async function signOps(doc, m, x, y, W, H, res) {
  if (m.img) { res.XObject = { ...res.XObject, P: (await doc.embedPng(m.img)).ref }; return `q ${f(W)} 0 0 ${f(H)} ${f(x)} ${f(y)} cm /P Do Q\n`; }
  let ops = `q ${(W / m.sw).toFixed(5)} 0 0 ${(H / m.sh2).toFixed(5)} ${f(x)} ${f(y)} cm ${rgb(m.c).map(f).join(' ')} RG ${f(m.pen)} w 1 J 1 j\n`;
  for (const l of m.v) { // the same smooth curve as on screen, as cubic pieces
    const P = i => [l[i], m.sh2 - l[i + 1]], n = l.length, put = c => c.map(f).join(' '); let a = P(0); ops += `${put(a)} m\n`;
    for (let i = 2; i < n - 2; i += 2) { const q = P(i), e = P(i + 2).map((v, j) => (v + q[j]) / 2); ops += `${put([...a.map((v, j) => v + 2 / 3 * (q[j] - v)), ...e.map((v, j) => v + 2 / 3 * (q[j] - v)), ...e])} c\n`; a = e; }
    ops += `${put(n > 2 ? P(n - 2) : [a[0] + .01, a[1]])} l S\n`;
  }
  return ops + 'Q\n';
}
export async function textPicture(m, lines, W, H, pad) {
  const k = Math.min(5, 3000 / Math.max(W, H)), c = document.createElement('canvas'); c.width = Math.ceil(W * k); c.height = Math.ceil(H * k);
  const g = c.getContext('2d'); g.scale(c.width / W, c.height / H); g.fillStyle = m.c; g.font = `${m.fs}px ${FACE}`;
  lines.forEach((l, i) => { const w = g.measureText(l).width; if (!w) return; g.save(); g.translate(pad, pad + m.fs + i * m.fs * LEAD); g.scale(widthOf(l, m.fs) / w, 1); g.fillText(l, 0, 0); g.restore(); });
  return c.toDataURL('image/png');
}

// A small practice PDF, made on the spot.
export async function samplePdf() {
  const { PDFDocument, StandardFonts, rgb: C } = await pdfLib();
  const d = await PDFDocument.create(), B = await d.embedFont(StandardFonts.HelveticaBold), R = await d.embedFont(StandardFonts.Helvetica);
  d.setTitle('Practice pages');
  const page = (title, lines) => {
    const p = d.addPage([595, 842]);
    p.drawText(title, { x: 60, y: 740, size: 28, font: B });
    lines.forEach((l, i) => p.drawText(l, { x: 60, y: 690 - i * 24, size: 14, font: R, color: C(.12, .12, .12) }));
    return p;
  };
  page('Try the markup tools', [
    'Choose the highlighter and drag across this sentence. The colour', 'follows the words, even when you go over the end of a line.', '',
    'Choose the line tool and underline this one. It straightens itself.', '',
    'Choose the note tool and tap in the margin to write a comment.', '',
    'Tap any mark while reading to recolour, move or delete it.', '', 'Sketch in the box below with the pen.',
  ]).drawRectangle({ x: 60, y: 120, width: 475, height: 280, borderColor: C(.6, .6, .6), borderWidth: 1 });
  page('Reading', [
    'Pinch with two fingers to zoom. On a laptop, hold Ctrl and scroll.', '',
    'Search finds a word anywhere in the document.', '', 'The app remembers the page you stopped on.',
  ]);
  return new Blob([await d.save()], { type: 'application/pdf' });
}
