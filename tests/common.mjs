// Shared by the tests: a tiny web server, a pretend Google Drive, and browser "devices".
// PDFs used for testing are made on the spot; none are kept in this repository.
import http from 'node:http'; import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path'; import crypto from 'node:crypto';
import { chromium } from 'playwright';
export const root = path.resolve(import.meta.dirname, '../web'), tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'pdf-reader-'));
const types = { js: 'text/javascript', html: 'text/html', css: 'text/css', json: 'application/json', webmanifest: 'application/manifest+json', png: 'image/png' };
export const wait = ms => new Promise(r => setTimeout(r, ms));
let bad = 0; export const ok = (name, pass, more = '') => { console.log(pass ? 'ok  ' : 'FAIL', name, pass ? '' : more); if (!pass) bad++; };

export async function start(overrides = {}) {
  const srv = http.createServer((q, r) => {
    let u = decodeURIComponent(q.url.split('?')[0]).replace(/^\/app/, ''); if (u === '/' || !u) u = '/index.html'; const f = path.join(root, u);
    const body = overrides[u] ?? (fs.existsSync(f) ? fs.readFileSync(f) : null);
    r.writeHead(body == null ? 404 : 200, { 'content-type': types[u.split('.').pop()] || 'application/octet-stream' }); r.end(body ?? '');
  }); await new Promise(r => srv.listen(0, r));
  const url = `http://localhost:${srv.address().port}/app/`, browser = await chromium.launch(process.env.CHROMIUM ? { executablePath: process.env.CHROMIUM } : {});
  const device = async (opts = {}, setup) => {
    const c = await browser.newContext({ acceptDownloads: true, ...opts }); c.setDefaultTimeout(5000); await setup?.(c); const p = await c.newPage(); p.errs = [];
    p.on('pageerror', e => p.errs.push(e.message)); p.on('console', m => m.type() === 'error' && !/Failed to load resource|ERR_/.test(m.text()) && p.errs.push(m.text()));
    await p.goto(url); await p.waitForFunction(() => document.getElementById('version').textContent); return p;
  };
  return { url, browser, device, async end() { await browser.close(); srv.close(); fs.rmSync(tmp, { recursive: true, force: true }); console.log(bad ? `${bad} failed` : 'all passed'); process.exit(bad ? 1 : 0); } };
}
export async function makePdf(browser, name, pages = 6) {
  const p = await browser.newPage(), f = path.join(tmp, name + '.pdf'); let html = `<title>${name}</title>`;
  for (let i = 1; i <= pages; i++) html += `<h1 style="break-before:page">Chapter ${i}</h1>` + `<p style="font:15px serif">The quick brown fox number ${i} jumps over the lazy dog.</p>`.repeat(5);
  await p.setContent(html); await p.pdf({ path: f, format: 'A4' }); await p.close(); return f;
}
export const lib = (p, f, a) => p.evaluate(`(async()=>{const S=await import('./store.js');return (${f})(S,${JSON.stringify(a ?? null)})})()`);
export const marks = p => lib(p, 'S=>S.allItems().map(x=>({page:x.page,...x.item}))');
export async function until(what, f, ms = 12000) { const t = Date.now(); for (;;) { let v; try { v = await f(); } catch {} if (v) { ok(what, true); return v; } if (Date.now() - t > ms) { ok(what, false, 'timed out'); return; } await wait(150); } }

// Just enough of Google Drive's interface for the app, kept in memory.
export function pretendDrive() {
  const files = new Map(); let n = 0, fail = null; const sessions = new Map(), log = [];
  const add = f => { f.id ||= 'f' + ++n; files.set(f.id, f); return f; };
  const sum = b => crypto.createHash('md5').update(b).digest('hex'), show = f => ({ id: f.id, name: f.name, mimeType: f.mimeType, trashed: !!f.trashed, ...(f.body ? { size: '' + f.body.length, md5Checksum: sum(f.body) } : {}) });
  const route = async r => {
    const q = r.request(), u = new URL(q.url()), m = q.method(), id = u.pathname.match(/files\/([^/]+)$/)?.[1], json = (o, h = {}) => r.fulfill({ status: 200, headers: { 'access-control-allow-origin': '*', 'access-control-expose-headers': 'Location', ...h }, contentType: 'application/json', body: JSON.stringify(o) });
    if (m === 'OPTIONS') return r.fulfill({ status: 204, headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*, authorization, content-type, x-upload-content-type', 'access-control-allow-methods': '*' } });
    if (fail) return r.fulfill({ status: fail, headers: { 'access-control-allow-origin': '*' }, body: '{}' });
    log.push(m + ' ' + u.pathname);
    if (u.searchParams.has('upload_id')) { const s = sessions.get(u.searchParams.get('upload_id')); const f = s.id ? files.get(s.id) : add(s); f.body = q.postDataBuffer(); return json(show(f)); }
    if (u.pathname.startsWith('/upload/')) { const k = 'u' + ++n; sessions.set(k, id ? { id } : { ...q.postDataJSON() }); return json({}, { Location: `https://www.googleapis.com/upload/drive/v3/files?upload_id=${k}` }); }
    if (m === 'POST') return json(show(add(q.postDataJSON())));
    if (m === 'PATCH') { Object.assign(files.get(id), q.postDataJSON()); return json(show(files.get(id))); }
    if (id) { const f = files.get(id); if (!f) return r.fulfill({ status: 404, headers: { 'access-control-allow-origin': '*' }, body: '{}' }); return u.searchParams.get('alt') === 'media' ? r.fulfill({ status: 200, headers: { 'access-control-allow-origin': '*' }, body: f.body }) : json(show(f)); }
    const s = u.searchParams.get('q'), parent = s.match(/'([^']+)' in parents/)[1], name = s.match(/name='([^']+)'/)?.[1];
    json({ files: [...files.values()].filter(f => !f.trashed && f.parents.includes(parent) && (!name || f.name === name)).map(show) });
  };
  return { files, log, set fail(v) { fail = v; }, names: () => [...files.values()].filter(f => !f.trashed).map(f => f.name).sort(),
    async setup(c) {
      await c.route('https://www.googleapis.com/**', route);
      await c.route('https://accounts.google.com/gsi/client', r => r.fulfill({ contentType: 'text/javascript', body: `window.google={accounts:{oauth2:{initTokenClient:o=>({requestAccessToken(){setTimeout(()=>this.callback({access_token:'t',expires_in:3600}),20)}})}}}` }));
    } };
}
