// Backup files are ordinary .zip files: your PDFs, plus library.json with the markups.
const T = Uint32Array.from({ length: 256 }, (_, n) => { for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1; return n; });
const crc = u => { let c = ~0; for (let i = 0; i < u.length; i++) c = T[(c ^ u[i]) & 255] ^ (c >>> 8); return ~c >>> 0; };
const rec = parts => { // [bytes, value] pairs, little-endian
  const v = new DataView(new ArrayBuffer(parts.reduce((s, [n]) => s + n, 0))); let o = 0;
  for (const [n, x] of parts) { n === 2 ? v.setUint16(o, x, true) : v.setUint32(o, x, true); o += n; } return v.buffer;
};

export async function makeZip(entries) { // [{name, blob}], stored as they are: PDFs are already compressed
  const body = [], dir = []; let at = 0;
  for (const { name, blob } of entries) {
    const n = new TextEncoder().encode(name), c = crc(new Uint8Array(await blob.arrayBuffer()));
    const meta = [[2, 20], [2, 0x800], [2, 0], [2, 0], [2, 0x5c21], [4, c], [4, blob.size], [4, blob.size], [2, n.length], [2, 0]];
    body.push(rec([[4, 0x04034b50], ...meta]), n, blob);
    dir.push(rec([[4, 0x02014b50], [2, 20], ...meta, [2, 0], [2, 0], [2, 0], [4, 0], [4, at]]), n);
    at += 30 + n.length + blob.size;
    if (at > 4e9) throw new Error('This library is too large for one backup file.');
  }
  const size = dir.reduce((s, d) => s + d.byteLength, 0);
  return new Blob([...body, ...dir, rec([[4, 0x06054b50], [2, 0], [2, 0], [2, entries.length], [2, entries.length], [4, size], [4, at], [2, 0]])], { type: 'application/zip' });
}

export async function readZip(file) { // -> Map name -> Blob
  const bad = () => new Error('This is not a backup made by this app.');
  const tail = await file.slice(-22).arrayBuffer(); if (tail.byteLength < 22) throw bad();
  const end = new DataView(tail); if (end.getUint32(0, true) !== 0x06054b50) throw bad();
  const at = end.getUint32(16, true), v = new DataView(await file.slice(at, at + end.getUint32(12, true)).arrayBuffer()), out = new Map();
  for (let o = 0; o + 46 <= v.byteLength;) {
    if (v.getUint32(o, true) !== 0x02014b50 || v.getUint16(o + 10, true)) throw bad();
    const size = v.getUint32(o + 20, true), nl = v.getUint16(o + 28, true), xl = v.getUint16(o + 30, true) + v.getUint16(o + 32, true), head = v.getUint32(o + 42, true);
    const name = new TextDecoder().decode(new Uint8Array(v.buffer, o + 46, nl)), h = new DataView(await file.slice(head, head + 30).arrayBuffer());
    const from = head + 30 + h.getUint16(26, true) + h.getUint16(28, true);
    out.set(name, file.slice(from, from + size)); o += 46 + nl + xl;
  }
  return out;
}
