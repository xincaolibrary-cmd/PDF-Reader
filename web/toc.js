// Finds headings in a PDF that has no table of contents of its own, from the
// size of the letters, the numbering, and where each line stands.
const NUM = /^(\d{1,2}(?:\.\d{1,2}){0,4})\.?\s+(?=\D)/, WORD = /^(chapter|part|section|appendix|annex|capítulo|anexo|chapitre|kapitel)\s+([\dIVXLC]+|[A-Z])\b|^第\s*[\d一二三四五六七八九十百]+\s*[章节節部]/i;

export async function findHeadings(doc, progress, alive) {
  const lines = [], sizes = new Map(), step = Math.max(1, Math.ceil(doc.numPages / 1500)); let letters = 0;
  for (let n = 1; n <= doc.numPages; n += step) {
    const page = await doc.getPage(n), { items } = await page.getTextContent(); if (!alive()) return null;
    const view = page.view, tall = view[3] - view[1]; let cur = null;
    for (const i of items) {
      if (i.str === undefined) continue;
      const [a, b, c, d, x, y] = i.transform, size = Math.round(Math.hypot(c, d) * 2) / 2, level = Math.abs(b) < Math.abs(a) * .1;
      if (i.str.trim() && level && size > 2) {
        const gap = cur && x - cur.x1;
        if (cur && Math.abs(cur.y - y) < size * .4 && gap < size * 4 && gap > -size) { cur.str += (gap > size * .15 && !/\s$/.test(cur.str) ? ' ' : '') + i.str; cur.size = Math.max(cur.size, size); cur.x1 = x + i.width; }
        else lines.push(cur = { n, x, x1: x + i.width, y, size, str: i.str, at: (y - view[1]) / tall });
        letters += i.str.length; sizes.set(size, (sizes.get(size) || 0) + i.str.length);
      } else if (cur && i.str) cur.str += ' ';
    }
    if (n % 25 < step) { progress(n / doc.numPages); await new Promise(r => setTimeout(r)); }
  }
  if (!letters) return { scan: true, list: [] };
  const body = [...sizes].sort((a, b) => b[1] - a[1])[0][0];
  for (const l of lines) l.str = l.str.replace(/\s+/g, ' ').trim();
  // running headers and footers repeat from page to page at the same height
  const seen = new Map(), key = l => (WORD.test(l.str) || NUM.test(l.str) ? l.str : l.str.replace(/\d+/g, '#')).toLowerCase() + '/' + l.size + '@' + Math.round(l.at * 40);
  for (const l of lines) { const k = key(l); if (!seen.has(k)) seen.set(k, new Set()); seen.get(k).add(l.n); }
  const often = l => seen.get(key(l)).size >= 3 && (l.at > .88 || l.at < .1 || seen.get(key(l)).size > doc.numPages / 2);
  const deep = lines.some(l => /^\d{1,2}\.\d{1,2}\s+\p{L}/u.test(l.str) && l.str.length < 90);
  const heads = [];
  lines.forEach((l, i) => {
    const t = l.str; if (t.length < 2 || t.length > 160 || !/\p{L}{2}|[\u2e80-\ua4cf]/u.test(t) || /\.{4,}|(\. ){3,}|…{2,}/.test(t) || often(l)) return;
    const num = t.match(NUM), big = l.size >= body * 1.12, depth = num ? num[1].split('.').length : 0;
    const alone = !(lines[i + 1]?.n === l.n && Math.abs(lines[i + 1].y - l.y) < l.size * .4) && !(lines[i - 1]?.n === l.n && Math.abs(lines[i - 1].y - l.y) < l.size * .4);
    const plain = alone && t.length < 90 && l.size >= body * .95 && !/[.;,:]$/.test(t) && (WORD.test(t) || (depth > 1 || (depth === 1 && deep)) && /^\p{Lu}|^[\u2e80-\ua4cf]/u.test(t.replace(NUM, '')));
    const item = o => o && o.n === l.n && Math.abs(o.y - l.y) < l.size * 2 && NUM.test(o.str); // one of a list, not a heading
    if (!big && (!plain || (depth === 1 && (item(lines[i - 1]) || item(lines[i + 1]))))) return;
    const last = heads.at(-1); // a heading that runs over two lines
    if (last && last.i === i - 1 && last.n === l.n && last.size === l.size && last.y - l.y > 0 && last.y - l.y < l.size * 1.7 && !num && !WORD.test(t) && last.big === big) { last.title += ' ' + t; last.y = l.y; last.i = i; return; }
    heads.push({ n: l.n, x: l.x, y: l.y, top: l.y + l.size * 1.4, size: l.size, title: t, depth, big, i });
  });
  let list = heads.filter(x => x.title.length <= 200); const limit = Math.max(40, doc.numPages * 6);
  if (list.length > limit) { const s = [...new Set(list.map(x => x.size))].sort((a, b) => b - a); let k = s.length; while (k > 1 && list.length > limit) { k--; list = list.filter(x => x.size >= s[k - 1]); } }
  const ranks = [...new Set(list.filter(x => x.big && !x.depth).map(x => x.size))].sort((a, b) => b - a);
  for (const x of list) x.level = WORD.test(x.title) && !/^section/i.test(x.title) ? 0 : Math.min(3, x.depth ? x.depth - 1 : x.big ? Math.max(0, ranks.indexOf(x.size)) : 0);
  let was = -1; for (const x of list) { x.level = Math.min(x.level, was + 1); was = x.level; } // never skip a step
  return { list };
}
