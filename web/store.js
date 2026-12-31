// Storage. Everything is saved on this device first (IndexedDB), then copied
// to the owner's cloud so their other devices can pick it up: their own Google
// Drive in the installed app, or their Claude account inside Claude.
import { driveSync } from './drive.js';
import { tell, hear } from './windows.js';
import { makeZip, readZip } from './backup.js';
const LIMIT = 32 * 1024 * 1024; // largest file the cloud space accepts
const NAMES = ['files', 'books', 'marks'];

// ---------- local database, with an in-memory stand-in if it is blocked
let idb = null;
const mem = Object.fromEntries(NAMES.map(n => [n, new Map()]));
const ready = new Promise(res => {
  try {
    const r = indexedDB.open('pdf-reader', 1);
    r.onupgradeneeded = () => NAMES.forEach(n => r.result.createObjectStore(n));
    r.onsuccess = () => { idb = r.result; res(); };
    r.onerror = r.onblocked = () => res();
  } catch { res(); }
});
const run = (name, mode, fn) => new Promise((res, rej) => {
  const tx = idb.transaction(name, mode), rq = fn(tx.objectStore(name));
  tx.oncomplete = () => res(rq.result);
  tx.onerror = tx.onabort = () => rej(tx.error);
});
const local = {
  async get(n, k) { await ready; return idb ? run(n, 'readonly', s => s.get(k)) : mem[n].get(k); },
  async put(n, k, v) { await ready; return idb ? run(n, 'readwrite', s => s.put(v, k)) : void mem[n].set(k, v); },
  async del(n, k) { await ready; return idb ? run(n, 'readwrite', s => s.delete(k)) : void mem[n].delete(k); },
  async keys(n) { await ready; return idb ? run(n, 'readonly', s => s.getAllKeys()) : [...mem[n].keys()]; },
  // Read, change and write in one step, so two windows cannot overwrite each other.
  async mix(n, k, fn) {
    await ready; if (!idb) { const v = fn(mem[n].get(k)); mem[n].set(k, v); return v; }
    return new Promise((res, rej) => { let out; const tx = idb.transaction(n, 'readwrite'), s = tx.objectStore(n), g = s.get(k); g.onsuccess = () => { try { s.put(out = fn(g.result), k); } catch (e) { tx.abort(); rej(e); } }; tx.oncomplete = () => res(out); tx.onerror = tx.onabort = () => rej(tx.error); });
  },
  async all(n) { await ready; return idb ? run(n, 'readonly', s => s.getAll()) : [...mem[n].values()]; },
};

// ---------- state
export const books = new Map();      // id -> book
let marks = new Map();               // page -> {book, page, items, dirty}, for the open book
let openId = null, unsubMarks = null;
const on = { books() {}, marks() {}, status() {}, drive() {} };
export const listen = o => Object.assign(on, o);

export let status = { mode: 'connecting', text: 'Connecting to sync…' };
const say = (mode, text) => { status = { mode, text }; on.status(status); if (leading) tell('status', status); };

const stamp = old => Math.max(Date.now(), (old || 0) + 1);
const copy = o => o === undefined ? o : JSON.parse(JSON.stringify(o));

export async function init() {
  for (const b of await local.all('books')) books.set(b.id, b);
  try { navigator.storage?.persist?.(); } catch {}
}

// ---------- books
export async function hash(buf) {
  try {
    const d = new Uint8Array(await crypto.subtle.digest('SHA-256', buf));
    return [...d.slice(0, 12)].map(x => x.toString(16).padStart(2, '0')).join('');
  } catch {
    let a = 2166136261, b = 5381;
    for (const x of new Uint8Array(buf)) { a = Math.imul(a ^ x, 16777619); b = (Math.imul(b, 33) + x) | 0; }
    return (a >>> 0).toString(16) + (b >>> 0).toString(16) + buf.byteLength.toString(16);
  }
}
// Another window may have saved something newer since this one last looked. Each part of a
// book keeps its newest value. Only the window that syncs (mine) decides what is in the cloud.
const PLAIN = ['title', 'name', 'pages', 'size', 'thumb', 'added', 'del', 't'], CLOUD = ['cloud', 'seen', 'asset'];
function blend(b, o, mine) {
  if (!o) return b; const newer = o.t > b.t || (o.pt || 0) > (b.pt || 0) || (!b.del && !o.del && (o.ai?.at || 0) > (b.ai?.at || 0));
  if (o.t > b.t) { for (const k of PLAIN) b[k] = o[k] ?? null; if (b.del) b.ai = null; }
  if ((o.pt || 0) > (b.pt || 0)) { b.pos = o.pos; b.pt = o.pt; }
  if (!b.del && !o.del && (o.ai?.at || 0) > (b.ai?.at || 0)) b.ai = o.ai;
  if (!mine) for (const k of CLOUD) b[k] = o[k] ?? null;
  b.dirty = mine ? (newer && o.dirty ? 1 : b.dirty) : (b.dirty || o.dirty ? 1 : 0); return b;
}
async function saveBook(b, mine = true) {
  await local.mix('books', b.id, o => copy(blend(b, o, mine || leading))); tell('book', b.id);
}
function takeBook(o, mine) { // what is saved here -> what this window knows
  const b = books.get(o.id); if (!b) return void books.set(o.id, o); const ahead = b.t > o.t || (b.pt || 0) > (o.pt || 0) || (b.ai?.at || 0) > (o.ai?.at || 0);
  blend(b, o, mine); if (!mine && !ahead) b.dirty = o.dirty;
}
// The same for the marks of one page: the newest version of each mark is kept.
function blendMarks(rec, o) {
  if (o) for (const [id, it] of Object.entries(o.items)) if (it.t > (rec.items[id]?.t || 0)) { rec.items[id] = it; rec.dirty = rec.dirty.filter(x => x !== id); if (o.dirty.includes(id)) rec.dirty.push(id); }
  return rec;
}
async function saveMarks(rec) {
  await local.mix('marks', rec.book + ':' + rec.page, o => copy(blendMarks(rec, copy(o)))); tell('marks', rec.book, rec.page);
}

export async function addBook(id, blob, info) {
  await local.put('files', id, blob);
  const old = books.get(id);
  const b = { pos: { n: 1, f: 0 }, pt: 0, asset: null, ...(old && !old.del ? old : {}), ...(old && !old.del ? {} : info),
    id, size: blob.size, del: 0, t: stamp(old?.t), dirty: 1 };
  if (old?.del) b.asset = b.cloud = null;
  books.set(id, b);
  await saveBook(b, !old || !!old.del);
  on.books(); queue(500);
  return b;
}
export async function editBook(id, change) {
  const b = books.get(id); if (!b) return;
  Object.assign(b, change, { t: stamp(b.t), dirty: 1 });
  await saveBook(b, false); on.books(); queue(800);
}
export async function setPos(id, pos) {
  const b = books.get(id); if (!b || b.del) return;
  Object.assign(b, { pos, pt: stamp(b.pt), dirty: 1 });
  await saveBook(b, false); queue(4000);
}
async function dropLocal(id) {
  await local.del('files', id);
  for (const k of await local.keys('marks')) if (k.startsWith(id + ':')) await local.del('marks', k);
}
export async function removeBook(id) {
  const b = books.get(id); if (!b) return;
  Object.assign(b, { del: 1, thumb: null, ai: null, t: stamp(b.t), dirty: 1 });
  await saveBook(b, false); await dropLocal(id);
  on.books(); queue(0);
}
export const hasFile = async id => (await local.keys('files')).includes(id);

export async function getFile(id, progress) {
  const f = await local.get('files', id);
  if (f) return f;
  const b = books.get(id);
  if (b?.cloud && drive) { const got = await drive.read(b.cloud); await local.put('files', id, got).catch(() => {}); return got; }
  if (!b?.asset) throw new Error(b?.cloud ? 'This PDF is in your cloud drive. Connect it on the library page to open the PDF here.' : 'This PDF is only on the device where you added it. Add the same file here and your markups will appear.');
  const r = await fetch('/_blob/' + b.asset);
  if (!r.ok) throw new Error('The PDF could not be downloaded. Check your connection and try again.');
  const parts = []; let got = 0;
  for (const rd = r.body.getReader(); ;) {
    const { done, value } = await rd.read();
    if (done) break;
    parts.push(value); got += value.length; progress?.(got / b.size);
  }
  const blob = new Blob(parts, { type: 'application/pdf' });
  await local.put('files', id, blob).catch(() => {});
  return blob;
}

// ---------- marks: one record per page, one timestamp per mark, newest wins
export async function openMarks(id) {
  closeMarks(); openId = id;
  const found = new Map();
  for (const r of await local.all('marks')) if (r.book === id) found.set(r.page, r);
  if (openId !== id) return;
  marks = found; watchMarks();
}
export function closeMarks() { unsubMarks?.(); unsubMarks = null; openId = null; marks = new Map(); }
export const items = page => Object.values(marks.get(page)?.items || {}).filter(i => !i.del && i.k !== 'rot').sort((a, b) => a.at - b.at);
// How far a page has been turned is kept beside its marks, so it syncs and undoes like one.
export const turned = page => { const i = marks.get(page)?.items.rot; return i && !i.del ? i.r : 0; };
export const turnItem = page => { const i = marks.get(page)?.items.rot; return i && !i.del ? i : null; };
export async function addMarks(id, list) { // marks for a PDF that is not open
  const by = new Map(); for (const { page, item } of list) by.set(page, { ...by.get(page), [item.id]: copy(item) });
  for (const [page, items] of by) { await mergeMarks(id, page, items); const r = await local.get('marks', id + ':' + page); if (r) { r.dirty = Object.keys(r.items); await saveMarks(r); } }
  queue(500);
}
export const allItems = () => [...marks.keys()].sort((a, b) => a - b).flatMap(p => items(p).map(item => ({ page: p, item })));

export function putItem(page, item) {
  let rec = marks.get(page);
  if (!rec) marks.set(page, rec = { book: openId, page, items: {}, dirty: [] });
  item = { ...item, t: stamp(rec.items[item.id]?.t) };
  rec.items[item.id] = item;
  if (!rec.dirty.includes(item.id)) rec.dirty.push(item.id);
  on.marks(page);
  saveMarks(rec).catch(() => say('error', 'This device is out of space, so new markups are not being saved.'));
  queue(1000);
  return item;
}
export const removeItem = (page, item) => putItem(page, { id: item.id, k: item.k, at: item.at, del: 1, p: null, q: null, s: '', note: '' });

async function mergeMarks(book, page, remote) {
  const mine = book === openId, key = book + ':' + page;
  const rec = (mine ? marks.get(page) : await local.get('marks', key)) || { book, page, items: {}, dirty: [] };
  let changed = false;
  for (const [id, it] of Object.entries(remote || {})) {
    if (!it || (rec.items[id]?.t || 0) >= it.t) continue;
    rec.items[id] = copy(it); rec.dirty = rec.dirty.filter(x => x !== id); changed = true;
  }
  // anything newer here than there still has to be sent, even if it was sent once and overwritten
  for (const [id, it] of Object.entries(rec.items)) if (!rec.dirty.includes(id) && (remote?.[id]?.t || 0) < it.t) { rec.dirty.push(id); changed = true; }
  if (!changed) return;
  if (mine && book === openId) marks.set(page, rec);
  await saveMarks(rec).catch(() => {});
  if (mine && book === openId) on.marks(page);
}

// ---------- cloud copy
let db = null, assets = null, uid = null, unsubBooks = null, timer = 0, due = Infinity, busy = false, wait = 5000;
const skipUpload = new Set();
const bookCol = () => db.collection(`data/users/${uid}/lists/books`);
const markCol = id => db.collection(`data/users/${uid}/lists/marks_${id}`);
let syncOn = true;
try { syncOn = localStorage.getItem('sync') !== 'off'; } catch {}
export const syncing = () => drive ? true : syncOn;

// ---------- the owner's own drive
let drive = null, lead = null, leading = false;
const hooks = {
  books, say, saveBook, changed: () => on.books(), localFile: id => local.get('files', id), keyOf: b => b.t + '/' + b.pt,
  async mergeRemote(id, book, pages) {
    mergeBook(id, book); if (books.get(id)?.del) return;
    const mine = (await local.all('marks')).filter(r => r.book === id).map(r => r.page);
    for (const p of new Set([...Object.keys(pages).map(Number), ...mine])) await mergeMarks(id, p, pages[p]);
  },
  async records(id) { return (await local.all('marks')).filter(r => r.book === id).map(r => id === openId ? marks.get(r.page) || r : r); },
  async isDirty(b) { return !!b.dirty || (await hooks.records(b.id)).some(r => r.dirty.length); },
  async packBook(id) {
    const b = books.get(id), { dirty, seen, asset, ...book } = copy(b), pages = {}, sent = { key: hooks.keyOf(b), marks: {} };
    if (!b.del) for (const r of await hooks.records(id)) { pages[r.page] = copy(r.items); sent.marks[r.page] = Object.fromEntries(r.dirty.map(i => [i, r.items[i].t])); }
    return { body: { app: 'pdf-reader', format: 1, book, marks: pages }, sent };
  },
  async markSent(id, sent) {
    const b = books.get(id); if (hooks.keyOf(b) === sent.key) b.dirty = 0; await saveBook(b);
    for (const r of await hooks.records(id)) { const s = sent.marks[r.page]; if (!s || !r.dirty.length) continue; r.dirty = r.dirty.filter(i => r.items[i].t !== s[i]); await saveMarks(r); }
  },
};
export async function useDrive(provider, fresh) { // null lets go of the drive; what is on this device stays
  lead?.abort(); lead = null; leading = false; drive?.stop(); drive = null;
  if (fresh) for (const b of books.values()) { b.cloud = null; b.seen = null; b.dirty = 1; await saveBook(b); }
  if (fresh !== undefined) tell('drive', !!provider); // the person switched it on or off here
  if (!provider) return say('off', 'Saved on this device only');
  say('connecting', `Connecting to ${provider.name}…`); const my = lead = new AbortController();
  if (!navigator.locks) { leading = true; drive = driveSync(hooks, provider); return drive.queue(0); }
  // One window at a time does the syncing. The others ask it to, and take over when it closes.
  let t = 0, due = Infinity; const wake = () => { if (!document.hidden) drive.queue(300); };
  drive = { read: c => provider.read(c), stop() { clearTimeout(t); document.removeEventListener('visibilitychange', wake); },
    queue(ms) { const at = Date.now() + ms; if (at >= due) return; clearTimeout(t); due = at; t = setTimeout(() => { due = Infinity; tell('sync'); }, ms); } };
  document.addEventListener('visibilitychange', wake); tell('status?');
  navigator.locks.request('pdf-reader:sync', { signal: my.signal }, async () => {
    for (const o of await local.all('books')) takeBook(o);
    if (my.signal.aborted) return; drive.stop(); leading = true; drive = driveSync(hooks, provider); drive.queue(0);
    await new Promise(r => my.signal.addEventListener('abort', r));
  }).catch(e => { if (!my.signal.aborted) console.error(e); });
}
hear({
  async book(id) { const o = await local.get('books', id); if (o) takeBook(o, leading); on.books(); },
  async marks(id, page) {
    if (id !== openId) return; const o = await local.get('marks', id + ':' + page); if (!o || id !== openId) return;
    const rec = marks.get(page) || { book: id, page, items: {}, dirty: [] }; blendMarks(rec, o); marks.set(page, rec); on.marks(page);
  },
  sync() { if (leading) drive.queue(0); },
  'status?'() { if (leading) tell('status', status); },
  status(s) { if (drive && !leading) { status = s; on.status(s); } },
  async drive(v) { for (const o of await local.all('books')) takeBook(o); on.drive(v); },
});
export const syncNow = () => drive?.queue(0);

// ---------- backup file
export async function backup(progress) {
  const list = [...books.values()].filter(b => !b.del), entries = [], out = { app: 'pdf-reader', format: 1, books: [], marks: [] }, names = new Set(), missing = [];
  for (const b of list) {
    progress(b.title); const { dirty, seen, asset, cloud, ...book } = copy(b); let blob = null;
    try { blob = await getFile(b.id); } catch { missing.push(b.title); }
    if (blob) { const base = b.title.replace(/[\\/:*?"<>|\x00-\x1f]+/g, ' ').trim().slice(0, 100) || 'Document'; let n = base; for (let i = 2; names.has(n.toLowerCase()); i++) n = `${base} (${i})`; names.add(n.toLowerCase()); book.file = `PDFs/${n}.pdf`; entries.push({ name: book.file, blob }); }
    // marks of PDFs never opened on this device are fetched too
    if (db) for (const d of (await markCol(b.id).get()).docs) { const v = d.data(); await mergeMarks(b.id, v.page, v.items); }
    out.books.push(book); for (const r of await hooks.records(b.id)) out.marks.push({ book: b.id, page: r.page, items: copy(r.items) });
  }
  entries.unshift({ name: 'library.json', blob: new Blob([JSON.stringify(out)], { type: 'application/json' }) });
  return { blob: await makeZip(entries), count: list.length, missing };
}
export async function restore(file, progress) {
  const zip = await readZip(file), lib = JSON.parse(await zip.get('library.json')?.text() || 'null'); if (lib?.app !== 'pdf-reader') throw new Error('This is not a backup made by this app.');
  for (const { file: name, ...b } of lib.books) {
    progress(b.title); const old = books.get(b.id), blob = zip.get(name);
    if (blob && !await local.get('files', b.id)) await local.put('files', b.id, new Blob([await blob.arrayBuffer()], { type: 'application/pdf' }));
    if (!old || old.del) { const n = { ...copy(b), del: 0, asset: null, cloud: null, t: stamp(Math.max(b.t, old?.t || 0)), dirty: 1 }; books.set(b.id, n); await saveBook(n); }
    else { mergeBook(b.id, { ...b, asset: null, cloud: null }); old.dirty = 1; await saveBook(old); }
    for (const m of lib.marks.filter(m => m.book === b.id)) await mergeMarks(b.id, m.page, m.items);
    for (const r of await hooks.records(b.id)) { r.dirty = Object.keys(r.items); await saveMarks(r); }
  }
  on.books(); queue(500); return lib.books.length;
}

export function setSync(v) {
  syncOn = v;
  try { localStorage.setItem('sync', v ? 'on' : 'off'); } catch {}
  if (v) { skipUpload.clear(); connect(); }
  else { unsubBooks?.(); unsubMarks?.(); unsubBooks = unsubMarks = null; clearTimeout(timer); due = Infinity; say('off', 'Saved on this device only'); }
}

export async function connect() {
  if (!syncOn) return say('off', 'Saved on this device only');
  say('connecting', 'Connecting to sync…');
  if (!db) {
    try {
      const use = n => window.claude?.use ? window.claude.use(n) : null;
      const [d, a, u] = await Promise.all([use('db'), use('assets'), use('user')]);
      uid = await u?.id?.(); if (d && uid) { db = d; assets = a; }
    } catch {}
  }
  if (!syncOn) return;
  if (!db) return say('off', 'Saved on this device only');
  unsubBooks?.();
  unsubBooks = bookCol().onSnapshot(snap => {
    for (const d of snap.docs) mergeBook(d.id, d.data());
    on.books();
    if (!snap.metadata.fromCache && status.mode === 'connecting') { say('ok', 'Synced between your devices'); queue(0); }
  }, () => { unsubBooks = null; say('error', 'Sync stopped. Reload the page to reconnect. Your work is still saved here.'); });
  watchMarks();
}
function watchMarks() {
  if (!db || !syncOn || !openId || unsubMarks) return;
  unsubMarks = markCol(openId).onSnapshot(snap => {
    for (const d of snap.docs) { const v = d.data(); mergeMarks(openId, v.page, v.items); }
  }, () => { unsubMarks = null; });
}
function mergeBook(id, r) {
  if (!r) return;
  const b = books.get(id);
  if (!b) {
    if (r.del) return;
    const n = { ...copy(r), id, dirty: 0 }; books.set(id, n); saveBook(n); return;
  }
  let ch = false;
  if (r.t > b.t) {
    for (const k of ['title', 'name', 'pages', 'size', 'thumb', 'added', 'del', 't']) b[k] = r[k] ?? null;
    ch = true; if (r.del) { b.cloud = b.asset = b.ai = null; dropLocal(id); }
  }
  // Bookmarks carry their own time, because versions before 2.2.0 do not send them back.
  if (!b.del && (r.ai?.at || 0) > (b.ai?.at || 0)) { b.ai = copy(r.ai); ch = true; } else if (!b.del && (b.ai?.at || 0) > (r.ai?.at || 0)) { b.dirty = 1; ch = true; }
  for (const k of ['asset', 'cloud']) if (r[k] && !b[k] && !b.del) { b[k] = r[k]; ch = true; }
  if (r.t < b.t || (r.pt || 0) < (b.pt || 0)) { b.dirty = 1; ch = true; } // newer here: send it again
  if ((r.pt || 0) > (b.pt || 0)) { b.pos = copy(r.pos); b.pt = r.pt; ch = true; }
  if (ch) saveBook(b);
}

function queue(ms) {
  if (drive) return drive.queue(ms);
  if (!db || !syncOn) return;
  const at = Date.now() + ms;
  if (at >= due) return;
  clearTimeout(timer); due = at;
  timer = setTimeout(() => { due = Infinity; flush(); }, ms);
}
async function flush() {
  if (busy) return queue(1000);
  busy = true;
  let note = '';
  try {
    for (const b of [...books.values()]) {
      if (b.del && b.asset) {
        await assets?.delete(b.asset).catch(() => {});
        b.asset = null; b.dirty = 1;
      }
      if (!b.del && !b.asset && assets && !skipUpload.has(b.id)) {
        const f = await local.get('files', b.id);
        if (f && f.size > LIMIT) { skipUpload.add(b.id); }
        else if (f) {
          say('busy', `Copying “${b.title}” to your other devices…`);
          try {
            const up = await assets.upload(f, { type: 'application/pdf' });
            if (b.del) await assets.delete(up.id).catch(() => {});
            else { b.asset = up.id; b.t = stamp(b.t); b.dirty = 1; }
          } catch (e) {
            if (['store_unavailable', 'upstream_error', 'rate_limited'].includes(e?.code)) throw e;
            skipUpload.add(b.id);
            note = e?.code === 'quota_or_state' ? 'Sync space is full. Remove a few PDFs to sync new ones.' : `“${b.title}” could not be synced, so it stays on this device.`;
          }
          on.books();
        }
      }
      if (b.dirty) {
        const { dirty, ...body } = copy(b), key = b.t + '/' + b.pt;
        await bookCol().doc(b.id).set(body);
        if (b.del) for (const d of (await markCol(b.id).get()).docs) await markCol(b.id).doc(d.id).delete();
        if (key === b.t + '/' + b.pt) b.dirty = 0;
        await saveBook(b);
      }
    }
    for (const saved of await local.all('marks')) {
      const rec = saved.book === openId ? marks.get(saved.page) || saved : saved;
      if (!rec.dirty.length || books.get(rec.book)?.del) continue;
      const send = copy(Object.fromEntries(rec.dirty.map(id => [id, rec.items[id]])));
      const ref = markCol(rec.book).doc('p' + rec.page);
      try {
        if ((await ref.get()).exists) await ref.update({ items: send });
        else await ref.set({ page: rec.page, items: copy(rec.items) });
      } catch (e) {
        if (e?.code !== 'invalid_argument') throw e;
        note = `Page ${rec.page} has too many markups to sync. They are safe on this device.`; continue;
      }
      rec.dirty = rec.dirty.filter(id => rec.items[id].t !== send[id]?.t);
      await saveMarks(rec);
    }
    wait = 5000;
    if (syncOn) note ? say('error', note) : say('ok', 'Synced between your devices');
  } catch (e) {
    if (syncOn) {
      if (e?.code === 'quota_exceeded') say('error', 'Sync space is full. Your work is still saved on this device.');
      else { say('error', 'Sync is paused. Your work is saved here and will be sent when the connection returns.'); wait = Math.min(wait * 2, 120000); }
    }
    busy = false; return queue(wait);
  }
  busy = false;
}
export const canUpload = b => drive || !db || b.size <= LIMIT;
