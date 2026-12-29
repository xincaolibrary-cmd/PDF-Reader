// Writes the marks into a copy of the PDF as standard annotations, so other
// apps (Acrobat, Edge, Xodo) can show, edit or remove them.
import { arrowHead, cloudCurve, polyOf } from './shapes.js';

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
const f = x => (+x).toFixed(2);

export async function markedCopy(blob, marks) {
  const { PDFDocument, PDFName, PDFHexString } = await pdfLib();
  let doc;
  try { doc = await PDFDocument.load(await blob.arrayBuffer(), { updateMetadata: false }); }
  catch (e) {
    throw new Error(/encrypt/i.test(e.message) ? 'This PDF is protected, so a marked-up copy cannot be made. Your markups stay in the app.' : 'This PDF is damaged in a way that stops a copy being made. Your markups stay in the app.');
  }
  const cx = doc.context, pages = doc.getPages();
  for (const { page, item: m } of marks) {
    const pg = pages[page - 1]; if (!pg) continue;
    const col = rgb(m.c), rg = col.map(f).join(' ');
    const soft = m.k === 'hl' || m.hl;
    let xs = [], ys = [], ops = '', extra = {};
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
    const pad = (m.w || 0) + 1;
    const lo = a => a.reduce((x, y) => Math.min(x, y)), hi = a => a.reduce((x, y) => Math.max(x, y));
    const rect = [lo(xs) - pad, lo(ys) - pad, hi(xs) + pad, hi(ys) + pad];
    const gs = soft ? { CA: .45, ca: .45, BM: 'Multiply' } : { CA: 1, ca: 1 };
    const ap = cx.register(cx.flateStream('/G gs\n' + ops, {
      Type: 'XObject', Subtype: 'Form', BBox: rect, Resources: { ExtGState: { G: gs, F: { CA: .18, ca: .18 } } },
      ...(soft ? { Group: { S: 'Transparency' } } : {}),
    }));
    const an = cx.obj({ Type: 'Annot', ...extra, Rect: rect, C: col, CA: soft ? .45 : 1, F: 4, P: pg.ref, AP: { N: ap } });
    an.set(PDFName.of('NM'), PDFHexString.fromText(m.id));
    if (m.note) an.set(PDFName.of('Contents'), PDFHexString.fromText(m.note));
    pg.node.addAnnot(cx.register(an));
  }
  return new Blob([await doc.save()], { type: 'application/pdf' });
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
