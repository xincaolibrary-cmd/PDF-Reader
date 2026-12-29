// Typed text. Line breaks are worked out from Helvetica's own letter widths, so
// a text looks the same on every device and in the saved PDF.
const W = [278,278,355,556,556,889,667,191,333,333,389,584,278,333,278,278,556,556,556,556,556,556,556,556,556,556,278,278,584,584,584,556,1015,667,667,722,722,667,611,778,722,278,500,667,556,833,722,778,667,778,722,667,611,722,667,944,667,667,611,278,278,278,469,556,333,556,556,500,556,556,278,556,556,222,222,500,222,833,556,556,556,556,333,500,278,556,500,722,500,500,500,334,260,334,584];
export const FACE = 'Helvetica, Arial, "Liberation Sans", sans-serif', LEAD = 1.25, PAD = 5;
const wide = /[\u1100-\u115f\u2e80-\ua4cf\uac00-\ud7a3\uf900-\ufaff\ufe30-\ufe6f\uff00-\uff60\uffe0-\uffe6\u{1f300}-\u{1faff}\u{20000}-\u{3fffd}]/u;
const one = ch => wide.test(ch) ? 1000 : W[(ch.normalize('NFD').codePointAt(0)) - 32] || 556;
export const widthOf = (t, fs) => [...t].reduce((n, c) => n + one(c), 0) * fs / 1000;

export function wrap(text, fs, max) { // -> lines; max is null for typewriter text, which never wraps
  const out = [];
  for (const para of text.replace(/\t/g, '    ').split('\n')) {
    if (max == null) { out.push(para); continue; }
    let line = '';
    for (let part of para.match(/\s+|[^\s\u2e80-\ua4cf\uac00-\ud7a3\uff00-\uff60]+|./gu) || []) {
      if (widthOf(line + part.trimEnd(), fs) <= max) { line += part; continue; }
      if (line.trim()) { out.push(line.trimEnd()); line = ''; part = part.trimStart(); }
      while (part && widthOf(part, fs) > max) { // a word longer than the box is cut
        const c = [...part]; let k = 1; while (k < c.length && widthOf(c.slice(0, k + 1).join(''), fs) <= max) k++;
        out.push(c.slice(0, k).join('')); part = c.slice(k).join('');
      }
      line = part;
    }
    out.push(line.trimEnd());
  }
  return out;
}
// Size of the box the text needs. Text boxes keep their width; typewriter text grows with the words.
export function fitText(m, W, H) {
  const pad = m.box ? PAD : 0, lines = wrap(m.tx, m.fs, m.box ? W - 2 * pad : null), need = lines.length * m.fs * LEAD + 2 * pad;
  return m.box ? { W, H: Math.max(H, need), lines } : { W: Math.max(m.fs, ...lines.map(l => widthOf(l, m.fs))), H: need, lines };
}
