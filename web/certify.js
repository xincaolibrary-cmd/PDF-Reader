// Certified digital signatures. The PDF is signed on this device with a
// certificate file; neither the file nor its password is ever sent anywhere.
// The signature is added after the end of the PDF, so earlier ones stay valid.
import { pdfLib, read, signOps, textPicture, f, boxOf } from './export.js';
import { widthOf } from './text.js';

let lib;
const getForge = () => lib ||= new Promise((res, rej) => {
  const s = document.createElement('script'); s.src = 'lib/forge.min.js'; s.onload = () => res(window.forge);
  s.onerror = () => { lib = null; rej(new Error('Part of the app did not load. Check your connection and try again.')); }; document.head.append(s);
});
const bin = u => { let t = ''; for (let i = 0; i < u.length; i += 8192) t += String.fromCharCode(...u.subarray(i, i + 8192)); return t; };
const raw = t => Uint8Array.from(t, c => c.charCodeAt(0));
const utf8 = t => { try { return new TextDecoder('utf-8', { fatal: true }).decode(raw(t)); } catch { return t; } };
const cn = a => { const v = (a.getField('CN') || a.getField('O') || a.attributes[0])?.value || 'Unknown'; return /[^\x00-\xff]/.test(v) ? v : utf8(v); };

// ---------- the certificate file, kept on this device only, still locked by its password
export const kept = () => { try { return JSON.parse(localStorage.getItem('certificate') || 'null'); } catch { return null; } };
export const forget = () => localStorage.removeItem('certificate');
export async function unlock(b64, password) {
  const forge = await getForge(); let p12;
  try { p12 = forge.pkcs12.pkcs12FromAsn1(forge.asn1.fromDer(atob(b64)), false, password); }
  catch (e) { throw new Error(/password|MAC/i.test(e.message) ? 'That password does not open this certificate.' : 'This certificate file could not be read.'); }
  const bags = t => p12.getBags({ bagType: forge.pki.oids[t] })[forge.pki.oids[t]] || [], key = [...bags('pkcs8ShroudedKeyBag'), ...bags('keyBag')].find(b => b.key)?.key, certs = bags('certBag').map(b => b.cert).filter(Boolean);
  const cert = key && certs.find(c => c.publicKey?.n && c.publicKey.n.equals(key.n)); // the one that belongs to the key
  if (!cert) throw new Error('This file does not hold an RSA certificate with its private key, so it cannot sign here.');
  return { key, cert, chain: [cert, ...certs.filter(c => c !== cert)], name: cn(cert.subject), issuer: cn(cert.issuer), until: +cert.validity.notAfter, from: +cert.validity.notBefore, own: cert.isIssuer(cert) };
}
export async function keep(b64, password) {
  const c = await unlock(b64, password), info = { b64, name: c.name, issuer: c.issuer, until: c.until, own: c.own }; localStorage.setItem('certificate', JSON.stringify(info)); return info;
}
export async function create({ name, email, org }, password) { // a certificate the person makes for themselves
  const forge = await getForge(), k = await crypto.subtle.generateKey({ name: 'RSASSA-PKCS1-v1_5', modulusLength: 3072, publicExponent: new Uint8Array([1, 0, 1]), hash: 'SHA-256' }, true, ['sign', 'verify']);
  const key = forge.pki.privateKeyFromAsn1(forge.asn1.fromDer(bin(new Uint8Array(await crypto.subtle.exportKey('pkcs8', k.privateKey)))));
  const c = forge.pki.createCertificate(); c.publicKey = forge.pki.setRsaPublicKey(key.n, key.e); c.serialNumber = '01' + forge.util.bytesToHex(forge.random.getBytesSync(15));
  c.validity.notBefore = new Date(Date.now() - 3600e3); c.validity.notAfter = new Date(); c.validity.notAfter.setFullYear(c.validity.notAfter.getFullYear() + 5);
  const T = forge.asn1.Type.UTF8, who = [{ name: 'commonName', value: name, valueTagClass: T }, ...(org ? [{ name: 'organizationName', value: org, valueTagClass: T }] : []), ...(email ? [{ name: 'emailAddress', value: email }] : [])];
  c.setSubject(who); c.setIssuer(who);
  c.setExtensions([{ name: 'basicConstraints', cA: false, critical: true }, { name: 'keyUsage', digitalSignature: true, nonRepudiation: true, critical: true }, { name: 'subjectKeyIdentifier' }, ...(email ? [{ name: 'subjectAltName', altNames: [{ type: 1, value: email }] }] : [])]);
  c.sign(key, forge.md.sha256.create());
  return btoa(forge.asn1.toDer(forge.pkcs12.toPkcs12Asn1(key, [c], password, { algorithm: 'aes256', count: 100000, friendlyName: 'PDF Reader signature' })).getBytes());
}

// ---------- the signature itself: a CMS message about the PDF's fingerprint
function cms(forge, id, digest) {
  const a = forge.asn1, U = a.Class.UNIVERSAL, X = a.Class.CONTEXT_SPECIFIC, T = a.Type, seq = (...v) => a.create(U, T.SEQUENCE, true, v), set = (...v) => a.create(U, T.SET, true, v), oct = v => a.create(U, T.OCTETSTRING, false, v);
  const oid = o => a.create(U, T.OID, false, a.oidToDer(o).getBytes()), nul = () => a.create(U, T.NULL, false, ''), sha = () => seq(oid('2.16.840.1.101.3.4.2.1'), nul()), int = n => a.create(U, T.INTEGER, false, a.integerToDer(n).getBytes());
  const der = c => a.toDer(forge.pki.certificateToAsn1(c)).getBytes(), md = forge.md.sha256.create(); md.update(der(id.cert));
  const tbs = forge.pki.certificateToAsn1(id.cert).value[0].value, v = tbs[0].tagClass === X ? 1 : 0, serial = tbs[v], issuer = tbs[v + 2]; // copied exactly as they stand in the certificate
  const attrs = [seq(oid('1.2.840.113549.1.9.3'), set(oid('1.2.840.113549.1.7.1'))), seq(oid('1.2.840.113549.1.9.4'), set(oct(digest))),
    seq(oid('1.2.840.113549.1.9.16.2.47'), set(seq(seq(seq(oct(md.digest().getBytes()))))))].sort((x, y) => { const p = a.toDer(x).getBytes(), q = a.toDer(y).getBytes(); return p < q ? -1 : 1; });
  const m = forge.md.sha256.create(); m.update(a.toDer(set(...attrs)).getBytes());
  const signer = seq(int(1), seq(issuer, serial), sha(), a.create(X, 0, true, attrs), seq(oid('1.2.840.113549.1.1.1'), nul()), oct(id.key.sign(m)));
  return a.toDer(seq(oid('1.2.840.113549.1.7.2'), a.create(X, 0, true, [seq(int(1), set(sha()), seq(oid('1.2.840.113549.1.7.1')), a.create(X, 0, true, id.chain.map(c => forge.pki.certificateToAsn1(c))), set(signer))]))).getBytes();
}

export async function signedBefore(blob) { return /\/ByteRange\s*\[/.test(new TextDecoder('latin1').decode(await blob.arrayBuffer())); }

// place: {page, m} is the box on the page. final: nobody may change the PDF afterwards except to sign it too.
export async function signPdf(blob, id, { page, m, reason = '', final = true, when = new Date() }) {
  const forge = await getForge(), L = await pdfLib(), { PDFName: N, PDFDict, PDFArray, PDFRef, PDFHexString, PDFNumber, StandardFonts } = L;
  let doc = await read(blob), old = new Uint8Array(await blob.arrayBuffer()), tail = new TextDecoder('latin1').decode(old.subarray(-2048)), prev = +(tail.match(/startxref\s+(\d+)\s+%%EOF\s*$/)?.[1] ?? -1);
  let head = prev >= 0 ? new TextDecoder('latin1').decode(old.subarray(prev, prev + 40)) : '';
  if (!/^\s*(xref|\d+\s+\d+\s+obj)/.test(head)) { // an untidy file is written out afresh first
    blob = new Blob([await doc.save({ useObjectStreams: false })]); doc = await read(blob); old = new Uint8Array(await blob.arrayBuffer()); tail = new TextDecoder('latin1').decode(old.subarray(-2048)); prev = +tail.match(/startxref\s+(\d+)\s+%%EOF\s*$/)[1]; head = 'xref';
  }
  const cx = doc.context, get = o => o instanceof PDFRef ? cx.lookup(o) : o, cat = doc.catalog, before = cx.largestObjectNumber, changed = new Map(), pg = doc.getPages()[page - 1];
  const touch = (ref, o) => changed.set(ref.objectNumber, [ref, o]);
  const perms = get(cat.get(N.of('Perms'))), signed = await signedBefore(blob);
  if (perms instanceof PDFDict && perms.get(N.of('DocMDP'))) { const sig = get(perms.get(N.of('DocMDP'))), p = get(get(get(sig?.get?.(N.of('Reference')))?.get?.(0))?.get?.(N.of('TransformParams')))?.get?.(N.of('P')); if (String(p) === '1') throw new Error('Its author locked this PDF against any change, so another signature cannot be added.'); }

  // how it looks on the page
  const b = boxOf(m.p), side = m.r % 180, W = side ? b[3] - b[1] : b[2] - b[0], H = side ? b[2] - b[0] : b[3] - b[1], t = m.r * Math.PI / 180, font = await doc.embedFont(StandardFonts.Helvetica), res = {};
  const two = n => String(n).padStart(2, '0'), z = -when.getTimezoneOffset(), zone = `${z < 0 ? '-' : '+'}${two(Math.abs(z) / 60 | 0)}:${two(Math.abs(z) % 60)}`, day = `${when.getFullYear()}-${two(when.getMonth() + 1)}-${two(when.getDate())}`, hour = `${two(when.getHours())}:${two(when.getMinutes())}:${two(when.getSeconds())}`;
  const drawn = !!(m.v || m.img), lines = [`Digitally signed by ${id.name}`, `${day} ${hour} ${zone}`, ...(reason ? [reason] : [])], room = drawn ? H * .42 : H, fs = Math.min(11, (room - 2) / (lines.length * 1.25 + .15), ...lines.map(l => (W - 4) * 10 / widthOf(l, 10)));
  let ops = '0.1 0.1 0.1 rg\n'; if (drawn) { const h = H - room, k = Math.min(W / m.sw, h / m.sh2); ops = await signOps(doc, m, (W - m.sw * k) / 2, room + (h - m.sh2 * k) / 2, m.sw * k, m.sh2 * k, res) + ops; }
  let coded; try { coded = lines.map(l => font.encodeText(l).toString()); } catch {}
  if (coded) ops += `BT /H ${f(fs)} Tf ${f(fs * 1.25)} TL 2 ${f(room - fs)} Td\n` + coded.map(l => `${l} Tj T*\n`).join('') + 'ET\n';
  else { res.XObject = { ...res.XObject, N: (await doc.embedPng(await textPicture({ fs, c: '#1a1a1a' }, lines, W, room, 2))).ref }; ops += `q ${f(W)} 0 0 ${f(room)} 0 0 cm /N Do Q\n`; } // names in other alphabets
  const ap = cx.register(cx.flateStream(ops, { Type: 'XObject', Subtype: 'Form', BBox: [0, 0, W, H], Matrix: [Math.cos(t), Math.sin(t), -Math.sin(t), Math.cos(t), 0, 0].map(n => Math.round(n)), Resources: { Font: { H: font.ref }, ...res } }));

  const sig = cx.nextRef(), field = cx.nextRef(), widget = cx.obj({ Type: 'Annot', Subtype: 'Widget', FT: 'Sig', Rect: b, F: 132, P: pg.ref, AP: { N: ap } });
  widget.set(N.of('T'), PDFHexString.fromText('Signature ' + when.getTime().toString(36))); widget.set(N.of('V'), sig); cx.assign(field, widget);
  const put = (d, k, ref) => { const l = get(d.get(N.of(k))); d.set(N.of(k), cx.obj([...(l instanceof PDFArray ? l.asArray() : []), ref])); };
  put(pg.node, 'Annots', field); touch(pg.ref, pg.node);
  let form = cat.get(N.of('AcroForm')); if (!(get(form) instanceof PDFDict)) { form = cx.obj({}); cat.set(N.of('AcroForm'), form); }
  put(get(form), 'Fields', field); get(form).set(N.of('SigFlags'), PDFNumber.of(3)); if (form instanceof PDFRef) touch(form, get(form));
  final = final && !signed; if (final) cat.set(N.of('Perms'), cx.obj({ DocMDP: sig }));
  touch(cx.trailerInfo.Root, cat);
  await doc.flush(); for (const [ref, o] of cx.enumerateIndirectObjects()) if (ref.objectNumber > before) touch(ref, o);

  // the added part of the file
  const ROOM = 2 * Math.max(8192, cms(forge, id, 'x'.repeat(32)).length + 1024), out = [], at = new Map(); let pos = old.length;
  const push = u => { if (typeof u === 'string') u = raw(u); out.push(u); pos += u.length; }; push('\n');
  for (const [n, [ref, o]] of changed) { at.set(n, [pos, ref.generationNumber]); push(`${n} ${ref.generationNumber} obj\n`); const u = new Uint8Array(o.sizeInBytes()); o.copyBytesInto(u, 0); push(u); push('\nendobj\n'); }
  const text = s => PDFHexString.fromText(s).toString(), gap = ' '.repeat(40); at.set(sig.objectNumber, [pos, 0]);
  push(`${sig.objectNumber} 0 obj\n<</Type/Sig/Filter/Adobe.PPKLite/SubFilter/ETSI.CAdES.detached/Name${text(id.name)}/M(D:${day.replace(/-/g, '')}${hour.replace(/:/g, '')}${zone.replace(':', "'")}')${reason ? '/Reason' + text(reason) : ''}${final ? '/Reference[<</Type/SigRef/TransformMethod/DocMDP/TransformParams<</Type/TransformParams/P 2/V/1.2>>>>]' : ''}/ByteRange `);
  const rangeAt = pos; push(gap); push('/Contents '); const from = pos; push('<' + '0'.repeat(ROOM) + '>'); const to = pos; push('>>\nendobj\n');
  const stream = !/^\s*xref/.test(head), xref = pos, self = cx.largestObjectNumber + 1, size = self + (stream ? 1 : 0); if (stream) at.set(self, [xref, 0]);
  const nums = [...at.keys()].sort((x, y) => x - y), runs = []; for (const n of nums) { const r = runs.at(-1); r && r[0] + r[1] === n ? r[1]++ : runs.push([n, 1]); }
  const common = `/Size ${size}/Root ${cx.trailerInfo.Root}${cx.trailerInfo.Info ? '/Info ' + cx.trailerInfo.Info : ''}${cx.trailerInfo.ID ? '/ID ' + cx.trailerInfo.ID : ''}/Prev ${prev}`;
  if (stream) {
    const d = new Uint8Array(nums.length * 7); nums.forEach((n, i) => { const [o, g] = at.get(n); d.set([1, o >>> 24, o >>> 16 & 255, o >>> 8 & 255, o & 255, g >> 8, g & 255], i * 7); });
    push(`${self} 0 obj\n<</Type/XRef/W[1 4 2]/Index[${runs.flat().join(' ')}]${common}/Length ${d.length}>>stream\n`); push(d); push('\nendstream\nendobj\n');
  } else push('xref\n' + runs.map(([n, c]) => `${n} ${c}\n` + Array.from({ length: c }, (_, i) => { const [o, g] = at.get(n + i); return `${String(o).padStart(10, '0')} ${String(g).padStart(5, '0')} n \n`; }).join('')).join('') + `trailer\n<<${common}>>\n`);
  push(`startxref\n${xref}\n%%EOF\n`);

  const all = new Uint8Array(pos); all.set(old); let p = old.length; for (const u of out) { all.set(u, p); p += u.length; }
  all.set(raw(`[0 ${from} ${to} ${pos - to}]`.padEnd(40)), rangeAt);
  const rest = new Uint8Array(from + pos - to); rest.set(all.subarray(0, from)); rest.set(all.subarray(to), from);
  const hex = forge.util.bytesToHex(cms(forge, id, bin(new Uint8Array(await crypto.subtle.digest('SHA-256', rest)))));
  all.set(raw(hex), from + 1); return new Blob([all], { type: 'application/pdf' });
}
