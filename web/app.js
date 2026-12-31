import { box as local } from './box.js';
import * as S from './store.js';
import { markedCopy, samplePdf } from './export.js';
import { googleDrive, callNative } from './providers.js';
import { repository } from './config.js';
import { arrowHead, outlineOf, cloudCurve, polyOf } from './shapes.js';
import { fitText, widthOf, FACE, LEAD, PAD } from './text.js';
import { findHeadings } from './toc.js';
import * as AI from './ai.js';
import * as Sign from './sign.js';
import * as Cert from './certify.js';

const $ = id => document.getElementById(id);
const h = (tag, props = {}, ...kids) => {
  const e = Object.assign(document.createElement(tag), props);
  for (const [k, v] of Object.entries(props.attrs || {})) e.setAttribute(k, v);
  e.append(...kids.filter(k => k != null)); return e;
};
const NS = 'http://www.w3.org/2000/svg';
const s = (tag, a) => { const e = document.createElementNS(NS, tag); for (const k in a) e.setAttribute(k, a[k]); return e; };
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const native = window.Native, inClaude = !!window.claude?.use; // the Android shell, or the page inside Claude
const press = (e, v) => e.setAttribute('aria-pressed', !!v);

// ---------- icons
const ICON = {
  back: 'M15 5l-7 7 7 7', on: 'M9 5l7 7-7 7', home: 'M4 4h4v16H4zM10 4h4v16h-4zM16 5l4-1 3 15-4 1z', minus: 'M5 12h14', plus: 'M5 12h14M12 5v14', x: 'M6 6l12 12M18 6L6 18', up: 'M6 15l6-6 6 6', down: 'M6 9l6 6 6-6',
  search: 'M11 4a7 7 0 100 14 7 7 0 000-14zM16 16l4.5 4.5', list: 'M9 6h11M9 12h11M9 18h11M4 6h.01M4 12h.01M4 18h.01',
  moon: 'M20 14A8.5 8.5 0 0110 4a8.5 8.5 0 1010 10z', full: 'M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5', save: 'M12 4v11M7 11l5 5 5-5M5 20h14',
  arrow: 'M5 3l14 8-6 2-3 6z', hand: 'M8 13V5.5a1.5 1.5 0 013 0V11M11 11V4.5a1.5 1.5 0 013 0V11M14 11V6a1.5 1.5 0 013 0v8c0 4-2 7-6 7-3 0-4.5-1.5-6-4l-2-3.5c-.8-1.5 1-2.5 2-1.5l2 2',
  shape: 'M4 4h10v10H4zM14 9.5a5.5 5.5 0 11-4.5 10', rect: 'M4 6h16v12H4z', ellipse: 'M12 5.5c5 0 9 2.9 9 6.5s-4 6.5-9 6.5-9-2.9-9-6.5 4-6.5 9-6.5z', tri: 'M12 4l9 16H3z', poly: 'M5 9l8-5 7 6-3 9H7z',
  cloud: 'M6 8a3 3 0 015-2 3 3 0 015 0 3 3 0 013 4 3 3 0 010 5 3 3 0 01-4 3 3 3 0 01-5 0 3 3 0 01-5-2 3 3 0 01-1-5 3 3 0 012-3z', pcloud: 'M5 10a2.5 2.5 0 012-4 2.5 2.5 0 014-2 2.5 2.5 0 014 1 2.5 2.5 0 014 3 2.5 2.5 0 01-1 5 2.5 2.5 0 01-2 4 2.5 2.5 0 01-4 2 2.5 2.5 0 01-5-1 2.5 2.5 0 01-2-4 2.5 2.5 0 010-4z', marker: 'M9 14l8-10 4 3-8 10zM9 14l-2 4 1 1 5-2M4 21h9', pen: 'M4 20l1-4L16 5l3 3L8 19zM13.5 7.5l3 3',
  line: 'M5 19L19 5', note: 'M5 4h14v11l-5 5H5zM14 20v-5h5M8.5 9h7M8.5 12.5h4', eraser: 'M8 19l-4-4 10-10 6 6-8 8zM9 10l6 6M8 19h12',
  type: 'M5 7V5h14v2M12 5v14M9 19h6', tbox: 'M3 5h18v14H3zM8 10V9h8v1M12 9v7', sign: 'M3 17c3-1 6-12 8-12s-3 11-1 11 3-5 4-5 0 5 2 5 2-2 4-2M3 21h18', redact: 'M4 4h16v16H4zM7 9h10v6H7zM8 10h8M8 12h8M8 14h8', page: 'M6 3h8l4 4v14H6zM14 3v4h4M9 12h.01M12 12h.01M15 12h.01',
  undo: 'M8 5L4 9l4 4M4 9h10a5 5 0 010 10h-3', redo: 'M16 5l4 4-4 4M20 9H10a5 5 0 000 10h3', more: 'M12 6h.01M12 12h.01M12 18h.01',
};
const icon = n => { const g = s('svg', { viewBox: '0 0 24 24', 'aria-hidden': 'true' }); g.append(s('path', { d: ICON[n], ...(n === 'more' ? { 'stroke-width': 3 } : {}) })); return g; };
document.querySelectorAll('[data-i]').forEach(e => { e.append(icon(e.dataset.i)); e.title = e.getAttribute('aria-label'); });

// ---------- small preferences, kept per device
const pref = { zoom: 1, light: 'day', finger: true, penSeen: false, arrow: false, tab: 'marks', shape: { c: '#d92121', w: 2, kind: 'rect', fill: false },
  type: { c: '#1c1c1c', fs: 12 }, tbox: { c: '#1c1c1c', fs: 12, fill: false }, redact: {}, sign: { c: '#1f3fd6' }, sigw: 170,
  hl: { c: '#ffd91a' }, pen: { c: '#1f3fd6', w: 2 }, line: { c: '#d92121', w: 2 }, note: { c: '#ffd91a' } };
try { Object.assign(pref, JSON.parse(local.get('prefs') || '{}')); } catch {}
const prefWas = {}; for (const k in pref) prefWas[k] = JSON.stringify(pref[k]);
const keep = () => { try { const all = JSON.parse(local.get('prefs') || '{}'); for (const k in pref) { const v = JSON.stringify(pref[k]); if (v !== prefWas[k] || !(k in all)) all[k] = pref[k]; prefWas[k] = v; } local.set('prefs', JSON.stringify(all)); } catch {} }; // only what changed here: other windows keep theirs
const SOFT = [['#ffd91a', 'Yellow'], ['#5fd068', 'Green'], ['#4aa8ff', 'Blue'], ['#ff6fae', 'Pink'], ['#ff9a3d', 'Orange']];
const INKS = [['#1c1c1c', 'Black'], ['#1f3fd6', 'Blue'], ['#d92121', 'Red'], ['#16803c', 'Green'], ['#8a2be2', 'Purple']];
const SHAPES = [['rect', 'Rectangle'], ['ellipse', 'Ellipse'], ['tri', 'Triangle'], ['poly', 'Polygon'], ['cloud', 'Cloud'], ['pcloud', 'Cloud with your own corners']];
const WIDTHS = [[1, 'Fine'], [2, 'Medium'], [4, 'Thick'], [8, 'Very thick']];

// ---------- messages
let toastT;
function toast(t, ms = 4500) { $('toast').textContent = t; $('toast').hidden = false; clearTimeout(toastT); if (ms) toastT = setTimeout(() => $('toast').hidden = true, ms); }
const hush = () => { $('toast').hidden = true; };
function ask({ title, text, value, type = 'text', ok, danger, acts }) {
  const d = $('ask');
  return new Promise(res => {
    let out = null;
    const inp = value == null ? null : h('input', { id: 'askInput', type, value, attrs: { 'aria-label': title } });
    const buttons = acts ? acts.map(([v, label]) => h('button', { className: 'btn', type: 'button', textContent: label, onclick() { out = v; d.close(); } }))
      : [h('button', { className: 'btn', type: 'button', textContent: 'Cancel', onclick: () => d.close() }), h('button', { className: 'btn strong', textContent: ok })];
    const f = h('form', { onsubmit(e) { e.preventDefault(); out = inp ? inp.value : true; d.close(); } },
      h('h2', { textContent: title }), text ? h('p', { textContent: text }) : null, inp, h('div', { className: 'acts' }, ...buttons));
    d.replaceChildren(f); d.onclose = () => res(out); d.showModal(); inp?.select();
  });
}

// ---------- PDF engine
let engine;
const getEngine = () => engine ||= import('./lib/pdf.js').then(m => { m.GlobalWorkerOptions.workerSrc = new URL('lib/pdf.worker.js', location.href.split('#')[0]).href; return m; })
  .catch(e => { engine = null; throw e; });
// Character maps, stand-in fonts and image decoders sit in one file, fetched only when a PDF needs them.
let extras;
class Extras {
  async fetch({ filename }) {
    extras ||= fetch('lib/data.json').then(r => { if (!r.ok) throw new Error('data ' + r.status); return r.json(); }).catch(e => { extras = null; throw e; });
    const b = (await extras)[filename]; if (!b) throw new Error('Missing ' + filename);
    return Uint8Array.from(atob(b), c => c.charCodeAt(0));
  }
}
async function load(blob, name) {
  const lib = await getEngine(), base = new URL('lib/', new URL('.', location.href.split('#')[0])).href;
  const task = lib.getDocument({ data: new Uint8Array(await blob.arrayBuffer()), cMapUrl: base + 'cmaps/', cMapPacked: true,
    standardFontDataUrl: base + 'standard_fonts/', wasmUrl: base + 'wasm/', useWorkerFetch: false, BinaryDataFactory: Extras, isEvalSupported: false, enableXfa: false });
  task.onPassword = async (go, why) => {
    const p = await ask({ title: why === 2 ? 'That password did not work' : 'This PDF needs a password', text: name, value: '', type: 'password', ok: 'Open' });
    p == null ? task.destroy() : go(p);
  };
  return task.promise;
}

// ---------- windows. Each has its own PDF; what they save is shared, see windows.js.
function newWindow(id, beside) { // no id: the library
  if (native?.openWindow) return native.openWindow(id || '', !!beside);
  const w = Math.min(1200, screen.availWidth - 80), hh = screen.availHeight - 80, k = Math.floor(Math.random() * 5) * 28;
  window.open(new URL(id ? '?book=' + id : '?library', location.href.split(/[?#]/)[0]), 'pdf-reader-' + Date.now(), `noopener,width=${w},height=${hh},left=${(screen.availLeft || 0) + 20 + k},top=${(screen.availTop || 0) + 10 + k}`);
}
const canWindow = !inClaude && (!native || !!native.openWindow) && (!!native || !/Android|iPhone|iPad/.test(navigator.userAgent));
const pickBook = (id, e) => canWindow && (pref.ownWindow || e?.ctrlKey || e?.metaKey || e?.button === 1) ? newWindow(id) : open(id);

// ---------- library
const shown = () => [...S.books.values()].filter(b => !b.del).sort((a, b) => Math.max(b.pt, b.added) - Math.max(a.pt, a.added));
const cover = b => b.thumb?.startsWith('data:image/jpeg;base64,') ? h('img', { src: b.thumb, alt: '' }) : h('span', { className: 'blank', textContent: 'PDF' });
const whereText = b => b.pt ? `Page ${b.pos.n} of ${b.pages}` : `${b.pages} ${b.pages === 1 ? 'page' : 'pages'}, not started`;
function drawLibrary() {
  const all = shown(), q = $('filter').value.trim().toLowerCase(), top = all[0];
  $('empty').hidden = !!top; $('resume').hidden = !top; $('shelfHead').hidden = !top; $('filter').hidden = all.length < 6;
  if (top) $('resume').replaceChildren(cover(top), h('div', {}, h('h2', { textContent: top.title }), h('p', { textContent: whereText(top) }),
    h('button', { className: 'btn strong', textContent: top.pt ? 'Continue reading' : 'Start reading', onclick: e => pickBook(top.id, e) })));
  $('books').replaceChildren(...all.filter(b => !q || b.title.toLowerCase().includes(q)).map(b => h('li', {},
    h('button', { className: 'open', onclick: e => pickBook(b.id, e), onauxclick: e => e.button === 1 && pickBook(b.id, e) }, h('span', { className: 'cover' }, cover(b)), h('b', { textContent: b.title }),
      h('small', { textContent: whereText(b) }), !inClaude || S.canUpload(b) ? null : h('small', { textContent: 'Over 32 MB, not synced' })),
    h('button', { className: 'ic more', onclick: () => menu(b), attrs: { 'aria-label': 'Options for ' + b.title } }, icon('more')))));
}
async function menu(b) {
  const a = await ask({ title: b.title, acts: [['remove', 'Remove'], ['rename', 'Rename'], ...(canWindow ? [['window', 'Open in new window'], ...(native ? [['beside', 'Open side by side']] : [])] : []), ['', 'Close']] });
  if (a === 'window' || a === 'beside') return newWindow(b.id, a === 'beside');
  if (a === 'rename') { const t = await ask({ title: 'Rename', value: b.title, ok: 'Save' }); if (t?.trim()) S.editBook(b.id, { title: t.trim() }); }
  if (a === 'remove' && await ask({ title: `Remove “${b.title}”?`, text: usesDrive ? 'The PDF and its markups will be removed from this app on all your devices. The PDF goes to the bin in your Google Drive, where you can restore it for 30 days.' : inClaude && S.syncing() ? 'The PDF and its markups will be removed from this app on all your synced devices. This cannot be undone.' : 'The PDF and its markups will be removed from this app. This cannot be undone.', ok: 'Remove' })) S.removeBook(b.id);
}
async function add(files, { stay, show, title, marks } = {}) {
  let last, n = 0;
  for (const f of files) {
    toast(files.length > 1 ? `Adding ${++n} of ${files.length}…` : 'Adding…', 0);
    try {
      const blob = new Blob([await f.arrayBuffer()], { type: 'application/pdf' }), id = await S.hash(await blob.arrayBuffer());
      const d = await load(blob, f.name);
      const p = await d.getPage(1), v1 = p.getViewport({ scale: 1 }), v = p.getViewport({ scale: 240 / v1.width });
      const c = h('canvas', { width: 240, height: Math.min(480, Math.round(v.height)) });
      await p.render({ canvas: c, viewport: v }).promise;
      const meta = await d.getMetadata().catch(() => null), t = meta?.info?.Title?.trim();
      const name = f.name.replace(/\.pdf$/i, '');
      last = await S.addBook(id, blob, { name: f.name, title: title || (t && t.length > 5 && !/^about:|:\/\/|untitled|microsoft|\.(docx?|indd|pdf)/i.test(t) ? t : name.replace(/_/g, ' ')), pages: d.numPages, thumb: c.toDataURL('image/jpeg', .75), added: Date.now() });
      if (marks?.length) await S.addMarks(id, marks);
      d.loadingTask.destroy(); hush();
    } catch (e) { console.error(e); toast(e?.name === 'QuotaExceededError' ? 'This device has no space left for that PDF.' : `“${f.name}” could not be opened as a PDF.`, 7000); }
  }
  if (last && stay) toast(`Added “${last.title}” to your library.`); else if (last && files.length === 1 && !show && pref.ownWindow && canWindow && (native || navigator.userActivation?.isActive)) newWindow(last.id); else if (last && (show || files.length === 1)) open(last.id);
}
$('add').onchange = async e => { const f = [...e.target.files]; e.target.value = ''; add(f); };
$('filter').oninput = drawLibrary;
$('sample').onclick = async () => { try { add([new File([await samplePdf()], 'Practice pages.pdf')]); } catch (e) { toast(e.message); } };
addEventListener('dragover', e => e.preventDefault());
addEventListener('drop', e => { e.preventDefault(); const f = [...e.dataTransfer.files].filter(f => /\.pdf$/i.test(f.name) || f.type === 'application/pdf'); if (f.length) add(f); });
// ---------- sync and backup controls
let usesDrive = false; try { usesDrive = local.get('drive') === 'google'; } catch {}
function drawSync(x) {
  $('sync').textContent = !inClaude && !googleDrive.ready() ? 'Saved on this device only. Google Drive has not been set up in this copy of the app.' : x.text;
  $('claudeSync').hidden = !inClaude; if (inClaude) return;
  const on = usesDrive && x.mode !== 'signin';
  $('driveOn').hidden = !googleDrive.ready() || on; $('driveOn').textContent = usesDrive ? 'Sign in to Google Drive' : 'Connect Google Drive';
  $('driveNow').hidden = !on; $('driveOff').hidden = !usesDrive;
}
async function signIn() { // must run straight from a tap, or the browser blocks Google's window
  const first = !usesDrive;
  try { await googleDrive.signIn(); } catch { if (first) toast('Google Drive was not connected.'); return; }
  usesDrive = true; local.set('drive', 'google'); first ? S.useDrive(googleDrive, true) : S.syncNow(); drawSync(S.status);
}
const renew = () => { if (usesDrive && S.status.mode === 'signin' && navigator.onLine) signIn(); }; // Google's browser passes last an hour
const driveChanged = v => { usesDrive = v; S.useDrive(v ? googleDrive : null); drawSync(S.status); }; // in another window
$('driveOn').onclick = signIn; $('driveNow').onclick = () => S.syncNow();
$('driveOff').onclick = async () => {
  if (!await ask({ title: 'Disconnect Google Drive?', text: 'Your PDFs and markups stay on this device and in your Drive. Changes will no longer be copied between them.', ok: 'Disconnect' })) return;
  usesDrive = false; local.del('drive'); googleDrive.signOut(); S.useDrive(null, false); drawSync(S.status);
};
$('backup').onclick = async () => {
  toast('Preparing your backup…', 0);
  try {
    const d = new Date(), { blob, count, missing } = await S.backup(t => toast(`Adding “${t}”…`, 0));
    if (!count) return toast('There is nothing to back up yet.');
    const day = [d.getFullYear(), d.getMonth() + 1, d.getDate()].map(n => String(n).padStart(2, '0')).join('-');
    if (await saveFile(blob, `PDF Reader backup ${day}.zip`) === false) return hush();
    toast(missing.length ? `Backup saved, without ${missing.length} PDF${missing.length > 1 ? 's' : ''} that could not be fetched: ${missing.join(', ').slice(0, 200)}.` : 'Backup saved.', missing.length ? 12000 : 4500);
  } catch (e) { e?.code === 'declined' ? hush() : (console.error(e), toast(e?.message || 'The backup could not be saved.', 8000)); }
};
$('restore').onchange = async e => {
  const f = e.target.files[0]; e.target.value = ''; if (!f) return;
  try { const n = await S.restore(f, t => toast(`Restoring “${t}”…`, 0)); toast(`Restored ${n} PDF${n === 1 ? '' : 's'} with their markups.`); } catch (x) { console.error(x); toast(/backup|large/.test(x?.message) ? x.message : 'That backup could not be read.', 8000); }
};
$('syncOn').checked = S.syncing();
$('syncOn').onchange = e => S.setSync(e.target.checked);

// ---------- open and close
const view = $('view'), pagesEl = $('pages');
let book = null, pdf = null, pages = [], scale = 1, tool = 'read', opening = 0;
let undoS = [], redoS = [], sel = null;

async function open(id) {
  renew();
  const my = ++opening, b = S.books.get(id); if (!b) return;
  toast('Opening…', 0);
  try {
    const blob = await S.getFile(id, p => my === opening && toast(`Downloading ${Math.round(p * 100)}%`, 0));
    const d = await load(blob, b.title);
    if (my !== opening) return d.loadingTask.destroy();
    await shut();
    pdf = d; book = b; undoS = []; redoS = [];
    await S.openMarks(id); headings = null; aim = 0;
    const start = { ...b.pos };
    pages = [];
    // sizes of every page come first, so scrolling and jumping are exact
    for (let i = 1; i <= d.numPages; i += 60) {
      const some = i > 3000 ? Array.from({ length: Math.min(60, d.numPages - i + 1) }, () => pages[0].vp)
        : await Promise.all(Array.from({ length: Math.min(60, d.numPages - i + 1) }, (_, k) => d.getPage(i + k).then(p => p.getViewport({ scale: 1 }))));
      if (my !== opening) return;
      some.forEach(vp => { const p = { n: pages.length + 1, vp0: vp }; pages.push(p); turn(p); });
    }
    $('library').hidden = true; $('reader').hidden = false; $('title').textContent = document.title = b.title; native?.showing?.(id, b.title); $('pageOf').textContent = 'of ' + pages.length;
    pagesEl.replaceChildren(...pages.map(p => {
      p.el = h('div', { className: 'page' }); p.el.dataset.n = p.n;
      p.el.style.setProperty('--w', p.w); p.el.style.setProperty('--h', p.h); return p.el;
    }));
    pages.forEach(p => io.observe(p.el));
    scale = fit() * pref.zoom; applyScale(); setTool('read'); undoButtons();
    goto(start.n, start.f); hush(); drawPanel();
    try { sessionStorage.setItem('pdf-reader:open', id); } catch {}
    if (location.hash !== '#reading') location.hash = 'reading';
    view.focus({ preventScroll: true });
    S.setPos(id, start);
  } catch (e) { if (my === opening) { console.error(e); toast(/destroy/i.test(e?.message) ? 'The PDF was not opened.' : e?.message?.startsWith('T') ? e.message : 'This PDF could not be opened.', 8000); } }
}
async function shut() {
  endType(); hideMenu(); finishPoly(true); closePop(); closeFind(); aiJob?.abort(new Error('closed')); $('selbar').hidden = true;
  if (book) savePos();
  io.disconnect(); pages.forEach(unmount); pages = []; pagesEl.replaceChildren();
  S.closeMarks(); book = null; const d = pdf; pdf = null; await d?.loadingTask.destroy();
}
async function leave() {
  opening++; await shut();
  document.title = 'PDF reader'; native?.showing?.('', 'PDF Reader');
  $('reader').hidden = true; $('library').hidden = false; $('panel').hidden = true;
  try { sessionStorage.removeItem('pdf-reader:open'); } catch {}
  if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
  drawLibrary();
}
$('back').onclick = () => { renew(); const b = book; if (location.hash === '#reading') history.back(); setTimeout(() => { if (b && book === b) leave(); }, 150); };
addEventListener('hashchange', () => { if (location.hash !== '#reading' && book) leave(); });

// ---------- turning pages
function turn(p) { // puts the page at its saved angle; true if that changed anything
  const r = S.turned(p.n); if (p.turned === r) return false; p.turned = r;
  p.vp = r ? p.vp0.clone({ rotation: (p.vp0.rotation + r) % 360 }) : p.vp0; p.w = p.vp.width; p.h = p.vp.height;
  if (!p.el) return true;
  p.el.style.setProperty('--w', p.w); p.el.style.setProperty('--h', p.h); const live = near.has(p); if (sel?.p === p) closePop(); unmount(p); if (live) { near.add(p); mount(p); paint(); } return true;
}
function rotate(list, by) {
  endType(); closePop(); finishPoly(true); const done = [], here = current().n;
  for (const n of list) { const before = S.turnItem(n), after = S.putItem(n, { id: 'rot', k: 'rot', at: 0, note: '', c: '#000000', w: 0, p: [-90, -90, -90, -90], r: (S.turned(n) + by + 360) % 360 }); done.push({ page: n, before, after }); }
  commit(done); goto(here);
}

// ---------- scale and position
const fit = () => Math.min(view.clientWidth - 24, 940) / Math.max(...pages.slice(0, 50).map(p => p.w));
function applyScale() { pagesEl.style.setProperty('--s', scale); $('zoomFit').textContent = Math.round(scale / fit() * 100) + '%'; }
const pageAt = y => { // page whose box holds content height y
  let a = 0, b = pages.length - 1;
  while (a < b) { const m = (a + b) >> 1; pages[m].el.offsetTop + pages[m].el.offsetHeight + 7 < y ? a = m + 1 : b = m; }
  return pages[a];
};
let aim = 0, aimTop = 0; // the page last jumped to, until something scrolls: several can be on screen at once
const current = () => aim && Math.abs(view.scrollTop - aimTop) < 2 && pages[aim - 1] || pageAt(view.scrollTop + view.clientHeight * .4);
function setScale(v, cx, cy) {
  v = clamp(v, fit() * .3, fit() * 8);
  const r = view.getBoundingClientRect(); cx ??= r.left + r.width / 2; cy ??= r.top + r.height / 2;
  const p = pageAt(cy - r.top + view.scrollTop), b = p.el.getBoundingClientRect();
  const fx = (cx - b.left) / b.width, fy = (cy - b.top) / b.height;
  scale = v; applyScale();
  const a = p.el.getBoundingClientRect();
  view.scrollLeft += a.left + fx * a.width - cx; view.scrollTop += a.top + fy * a.height - cy;
  pref.zoom = scale / fit(); keep(); placePop(); if (typing) placeType(); laterPaint();
}
function goto(n, f = 0, center) {
  const p = pages[clamp(n, 1, pages.length) - 1]; if (!p) return;
  view.scrollTop = p.el.offsetTop + f * p.el.offsetHeight - (center ? view.clientHeight * .35 : f ? 0 : 8);
  aim = p.n; aimTop = view.scrollTop;
  onScroll();
}
let posT, frame;
function savePos() {
  clearTimeout(posT); if (!book || !pages.length) return;
  const p = pageAt(view.scrollTop + 20), f = clamp((view.scrollTop - p.el.offsetTop) / p.el.offsetHeight, 0, 1);
  const pos = { n: p.n, f: +f.toFixed(3) };
  if (pos.n !== book.pos.n || pos.f !== book.pos.f) S.setPos(book.id, pos);
}
function onScroll() {
  cancelAnimationFrame(frame);
  frame = requestAnimationFrame(() => {
    if (!pages.length) return;
    if (document.activeElement !== $('pageNo')) $('pageNo').value = current().n;
    $('pageBack').disabled = current().n === 1; $('pageOn').disabled = current().n === pages.length;
    clearTimeout(posT); posT = setTimeout(savePos, 900); paint();
  });
}
view.addEventListener('scroll', onScroll, { passive: true });
addEventListener('pagehide', savePos);
document.addEventListener('visibilitychange', () => document.hidden && savePos());
let lastW = 0;
const sizeWatch = new ResizeObserver(() => {
  if (!pages.length || view.clientWidth === lastW) return;
  lastW = view.clientWidth;
  const p = pageAt(view.scrollTop + 20), f = (view.scrollTop - p.el.offsetTop) / p.el.offsetHeight;
  scale = fit() * pref.zoom; applyScale(); view.scrollTop = p.el.offsetTop + f * p.el.offsetHeight; placePop(); if (typing) placeType(); laterPaint();
});
sizeWatch.observe(view);
$('zoomIn').onclick = () => setScale(scale * 1.2); $('zoomOut').onclick = () => setScale(scale / 1.2); $('zoomFit').onclick = () => setScale(fit());
view.addEventListener('wheel', e => { if (e.ctrlKey || e.metaKey) { e.preventDefault(); setScale(scale * Math.exp(-clamp(e.deltaY, -60, 60) * .005), e.clientX, e.clientY); } }, { passive: false });
$('pageBack').onclick = () => goto(current().n - 1); $('pageOn').onclick = () => goto(current().n + 1);
$('pageNo').onfocus = e => e.target.select();
$('pageNo').onchange = e => { const n = parseInt(e.target.value, 10); e.target.blur(); n ? goto(n) : onScroll(); };
$('pageNo').onkeydown = e => { if (e.key === 'Enter') e.target.blur(); };

// ---------- drawing pages: only those near the screen exist as pixels
const near = new Set();
const io = new IntersectionObserver(es => {
  for (const e of es) {
    const p = pages[e.target.dataset.n - 1]; if (!p || p.el !== e.target) continue;
    if (e.isIntersecting) { near.add(p); mount(p); } else { near.delete(p); unmount(p); }
  }
  paint();
}, { root: view, rootMargin: '80% 0px' });

function mount(p) {
  if (p.svg) return;
  p.svg = s('svg', { class: 'marks', viewBox: `0 0 ${p.w} ${p.h}`, preserveAspectRatio: 'none' });
  p.finds = h('div', { className: 'finds' }); p.text = h('div', { className: 'textLayer' }); p.links = h('div', { className: 'links' });
  p.el.append(p.svg, p.finds, p.text, p.links);
  drawMarks(p);
}
function unmount(p) {
  near.delete(p); p.task?.cancel(); p.tl?.cancel();
  if (sel?.p === p) closePop();
  if (typing?.p === p) return;
  if (stroke?.p === p) return; // never pull a page out from under the pen
  if (corners?.p === p) return;
  for (const k of ['cv', 'svg', 'finds', 'text', 'links']) { p[k]?.remove(); if (k === 'cv' && p.cv) p.cv.width = 0; p[k] = null; }
  p.at = 0; p.tl = p.divs = p.task = null; p.textBusy = false;
}
let painting = false, paintT;
const laterPaint = () => { clearTimeout(paintT); paintT = setTimeout(() => { for (const p of near) if (p.task && p.want !== scale) p.task.cancel(); paint(); }, 160); };
async function paint() {
  if (painting || !pages.length) return; painting = true;
  try {
    for (;;) {
      if (!pages.length || pinch) break;
      const c = current().n, p = [...near].filter(p => p.svg && p.at !== scale && !p.bad).sort((a, b) => Math.abs(a.n - c) - Math.abs(b.n - c))[0];
      if (!p) break;
      await paintPage(p);
    }
  } finally { painting = false; }
}
async function paintPage(p) {
  const want = p.want = scale, doc = pdf;
  try {
    const pg = await doc.getPage(p.n); if (!p.svg || doc !== pdf) return;
    let k = want * (devicePixelRatio || 1); k = Math.min(k, Math.sqrt(14e6 / (p.w * p.h)));
    const cv = h('canvas', { width: Math.round(p.w * k), height: Math.round(p.h * k) });
    const vp = p.vp.clone({ scale: k }); p.task = pg.render({ canvas: cv, viewport: vp });
    await p.task.promise; p.task = null;
    if (!p.svg || doc !== pdf || vp.rotation !== p.vp.rotation) { cv.width = 0; return; }
    if (p.cv) { p.cv.replaceWith(cv); p.cv.width = 0; } else p.el.prepend(cv);
    p.cv = cv; p.at = want;
    if (!p.divs && !p.textBusy) { p.textBusy = true; addText(p, pg, doc).catch(e => e?.name !== 'AbortException' && console.warn(e)); }
  } catch (e) { p.task = null; if (e?.name !== 'RenderingCancelledException' && doc === pdf) { console.error(e); p.bad = true; } }
}
async function addText(p, pg, doc) {
  const { TextLayer } = await getEngine(), tl = p.tl = new TextLayer({ textContentSource: await pg.getTextContent(), container: p.text, viewport: p.vp });
  await tl.render(); if (p.tl !== tl || doc !== pdf) return;
  p.divs = tl.textDivs; p.strs = tl.textContentItemsStr; drawFinds(p);
  for (const a of await pg.getAnnotations()) {
    if (a.subtype !== 'Link' || !p.links || p.tl !== tl) continue;
    const url = /^https?:|^mailto:/i.test(a.url || '') ? a.url : null; if (!url && !a.dest) continue;
    const [x0, y0, x1, y1] = box(p, a.rect);
    const el = url ? h('a', { href: url, target: '_blank', rel: 'noopener noreferrer', title: url }) : h('button', { onclick: () => toDest(a.dest), attrs: { 'aria-label': 'Go to linked page' } });
    el.style.cssText = `left:${x0 / p.w * 100}%;top:${y0 / p.h * 100}%;width:${(x1 - x0) / p.w * 100}%;height:${(y1 - y0) / p.h * 100}%`;
    p.links.append(el);
  }
}
async function toDest(d) {
  try {
    if (typeof d === 'string') d = await pdf.getDestination(d);
    const n = typeof d[0] === 'object' ? await pdf.getPageIndex(d[0]) + 1 : d[0] + 1, p = pages[n - 1];
    const y = d[1]?.name === 'XYZ' ? d[3] : /^FitB?H$/.test(d[1]?.name) ? d[2] : null;
    goto(n, y == null ? 0 : clamp(toView(p, 0, y)[1] / p.h, 0, 1));
  } catch { toast('That link does not lead anywhere in this PDF.'); }
}

// ---------- marks. Stored in the PDF's own coordinates, so they stay put at any zoom.
const toView = (p, x, y) => p.vp.convertToViewportPoint(x, y);
const toPdf = (p, x, y) => p.vp.convertToPdfPoint(x, y).map(v => Math.round(v * 10) / 10);
const box = (p, [a, b, c, d]) => { const [x, y] = toView(p, a, b), [u, v] = toView(p, c, d); return [Math.min(x, u), Math.min(y, v), Math.max(x, u), Math.max(y, v)]; };
const flat = (p, pts) => { const o = []; for (let i = 0; i < pts.length; i += 2) o.push(toView(p, pts[i], pts[i + 1])); return o; };
const tint = c => pref.light === 'night' && c === '#1c1c1c' ? '#f1f1f1' : c;
const smooth = v => {
  if (v.length < 3) return `M${v[0]}L${v[1] || v[0]}`;
  let d = `M${v[0]}`; for (let i = 1; i < v.length - 1; i++) d += `Q${v[i]} ${(v[i][0] + v[i + 1][0]) / 2},${(v[i][1] + v[i + 1][1]) / 2}`;
  return d + `L${v.at(-1)}`;
};
const shapeD = (kind, v, w) => {
  if (kind === 'ellipse') { const [[a, b], [c, d]] = v, rx = Math.abs(c - a) / 2, ry = Math.abs(d - b) / 2, x = Math.min(a, c), y = (b + d) / 2; return `M${x} ${y}a${rx} ${ry} 0 1 0 ${rx * 2} 0a${rx} ${ry} 0 1 0 ${-rx * 2} 0z`; }
  const pts = polyOf(kind, v);
  if (kind === 'cloud' || kind === 'pcloud') { const { start, curves } = cloudCurve(pts, w); return `M${start}` + curves.map(c => `C${c}`).join('') + 'z'; }
  return `M${pts.join('L')}z`;
};
// Text and signatures sit in a frame that stays upright for the way the page was turned when they were made.
function pose(p, m) {
  const [a, b, c, d] = box(p, m.p), t = ((p.vp.rotation - m.r) % 360 + 360) % 360, side = t % 180;
  return { x: (a + c) / 2, y: (b + d) / 2, t, W: side ? d - b : c - a, H: side ? c - a : d - b };
}
function resized(p, m, W, H) { // same top left corner, new size
  const f = pose(p, m), a = f.t * Math.PI / 180, C = Math.round(Math.cos(a)), Z = Math.round(Math.sin(a)), u = (W - f.W) / 2, v = (H - f.H) / 2;
  const x = f.x + u * C - v * Z, y = f.y + u * Z + v * C, hw = (C ? W : H) / 2, hh = (C ? H : W) / 2; return [...toPdf(p, x - hw, y - hh), ...toPdf(p, x + hw, y + hh)];
}
function boxed(p, m) { // typed text, signatures and areas to redact
  if (m.k === 'redact') { const [a, b, c, d] = box(p, m.p); return s('rect', { x: a, y: b, width: c - a, height: d - b, fill: '#000', 'fill-opacity': .55, stroke: '#d92121', 'stroke-width': 1.5 }); }
  const f = pose(p, m), g = s('g', { transform: `translate(${f.x} ${f.y}) rotate(${f.t}) translate(${-f.W / 2} ${-f.H / 2})` }), c = m.f ? m.c : tint(m.c);
  if (m.k === 'text') {
    const pad = m.box ? PAD : 0; if (m.box) g.append(s('rect', { x: .5, y: .5, width: f.W - 1, height: f.H - 1, fill: m.f ? '#fff' : 'none', stroke: c, 'stroke-width': 1 }));
    fitText(m, f.W, f.H).lines.forEach((l, i) => { if (!l.trim()) return; const t = s('text', { x: pad, y: pad + m.fs + i * m.fs * LEAD, 'font-size': m.fs, 'font-family': FACE, fill: c, textLength: widthOf(l, m.fs), lengthAdjust: 'spacingAndGlyphs' }); t.style.whiteSpace = 'pre'; t.textContent = l; g.append(t); });
  } else if (m.img?.startsWith('data:image/png;base64,')) g.append(s('image', { href: m.img, width: f.W, height: f.H, preserveAspectRatio: 'none' }));
  else if (m.v) { const k = s('path', { d: Sign.signPath(m.v), transform: `scale(${f.W / m.sw} ${f.H / m.sh2})`, fill: 'none', stroke: c, 'stroke-width': m.pen, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }); g.append(k); }
  else { const t = s('text', { x: f.W / 2, y: f.H / 2 + 4, 'text-anchor': 'middle', 'font-size': Math.min(12, f.W / 9), 'font-family': FACE, fill: c }); t.textContent = 'Digital signature'; g.append(s('rect', { x: .5, y: .5, width: f.W - 1, height: f.H - 1, fill: 'none', stroke: c, 'stroke-dasharray': '4 3' }), t); }
  return g;
}
const BOXED = /^(text|sign|redact)$/;
function shape(p, m) {
  if (BOXED.test(m.k)) { const o = s('g', {}); o.append(boxed(p, m)); return o; }
  const g = s('g', {}), c = tint(m.c);
  if (m.k === 'hl') {
    g.setAttribute('class', 'soft');
    for (const q of m.q) { const [a, b, u, v] = box(p, q); g.append(s('rect', { x: a, y: b, width: u - a, height: v - b, fill: c })); }
    if (m.note) { const b = box(p, m.q[0]); const o = s('g', {}); o.append(g, s('circle', { cx: b[0] - 5, cy: b[1] + 4, r: 4, fill: c, stroke: '#333', 'stroke-width': .8 })); return o; }
  } else if (m.k === 'note') {
    const [x, y] = toView(p, ...m.p);
    g.append(s('path', { d: `M${x - 10} ${y - 10}h20v14l-6 6h-14z`, fill: m.c, stroke: '#333', 'stroke-width': 1, 'stroke-linejoin': 'round' }),
      s('path', { d: `M${x - 6} ${y - 5}h12M${x - 6} ${y - 1}h12M${x - 6} ${y + 3}h6`, stroke: '#333', 'stroke-width': 1.2 }));
  } else if (m.k === 'shape') {
    g.append(s('path', { d: shapeD(m.sh, flat(p, m.p), m.w), fill: m.f ? c : 'none', 'fill-opacity': .18, stroke: c, 'stroke-width': m.w, 'stroke-linejoin': 'round', 'stroke-linecap': 'round' }));
    if (m.note) { const b = bounds(p, m); g.append(s('circle', { cx: b[0], cy: b[1], r: 4, fill: c, stroke: '#333', 'stroke-width': .8 })); }
  } else {
    const v = flat(p, m.p), d = m.k === 'line' ? `M${v[0]}L${v[1]}` : smooth(v);
    g.append(s('path', { d, fill: 'none', stroke: c, 'stroke-width': m.w, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }));
    if (m.a) { const w = v.flat(), k = arrowHead(w, m.w); g.append(s('path', { d: `M${k[0]} ${k[1]}L${v[1]}L${k[2]} ${k[3]}`, fill: 'none', stroke: c, 'stroke-width': m.w, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' })); }
    if (m.hl) g.setAttribute('class', 'soft');
    if (m.note) g.append(s('circle', { cx: v[0][0], cy: v[0][1] - 6, r: 4, fill: c, stroke: '#333', 'stroke-width': .8 }));
  }
  return g;
}
function drawMarks(p) {
  if (!p?.svg) return;
  p.svg.replaceChildren(...S.items(p.n).filter(m => typing?.m.id !== m.id).map(m => { const g = shape(p, m); g.dataset.id = m.id; return g; }));
  if (sel?.p === p) outline();
}
const bounds = (p, m) => {
  const v = m.k === 'hl' ? m.q.flatMap(q => { const b = box(p, q); return [[b[0], b[1]], [b[2], b[3]]]; }) : flat(p, m.p), pad = m.k === 'note' ? 10 : (m.w || 0) / 2 + 1 + (/cloud/.test(m.sh) ? 10 : 0);
  const xs = v.map(a => a[0]), ys = v.map(a => a[1]), lo = a => a.reduce((x, y) => Math.min(x, y)), hi = a => a.reduce((x, y) => Math.max(x, y));
  return [lo(xs) - pad, lo(ys) - pad, hi(xs) + pad, hi(ys) + pad];
};
function distSeg(x, y, a, b) {
  const dx = b[0] - a[0], dy = b[1] - a[1], l = dx * dx + dy * dy, t = l ? clamp(((x - a[0]) * dx + (y - a[1]) * dy) / l, 0, 1) : 0;
  return Math.hypot(x - a[0] - t * dx, y - a[1] - t * dy);
}
function hit(p, x, y, slack) { // topmost mark under a point, in page units
  const near = slack / scale;
  return S.items(p.n).reverse().find(m => {
    const b = bounds(p, m); if (x < b[0] - near || y < b[1] - near || x > b[2] + near || y > b[3] + near) return false;
    if (m.k === 'note' || BOXED.test(m.k)) return true;
    if (m.k === 'hl') return m.q.some(q => { const r = box(p, q); return x >= r[0] - 2 && x <= r[2] + 2 && y >= r[1] - 1 && y <= r[3] + 1; });
    if (m.k === 'shape') {
      const o = outlineOf(m.sh, flat(p, m.p)), edge = o.some((a, i) => distSeg(x, y, a, o[(i + 1) % o.length]) <= m.w / 2 + near + (/cloud/.test(m.sh) ? 8 : 0));
      return edge || (m.f && o.reduce((odd, a, i) => { const c = o[(i + 1) % o.length]; return (a[1] > y) !== (c[1] > y) && x < (c[0] - a[0]) * (y - a[1]) / (c[1] - a[1]) + a[0] ? !odd : odd; }, false));
    }
    const v = flat(p, m.p); for (let i = 0; i < Math.max(1, v.length - 1); i++) if (distSeg(x, y, v[i], v[i + 1] || v[i]) <= m.w / 2 + near) return true;
    return false;
  });
}
const newId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);

// undo works on small groups of before/after pairs
function commit(changes) {
  changes = changes.filter(c => c.before || c.after); if (!changes.length) return;
  undoS.push(changes); redoS = []; if (undoS.length > 200) undoS.shift(); undoButtons();
}
function replay(from, to, key) {
  const g = from.pop(); if (!g) return; closePop();
  for (const c of g) { const it = c[key]; it ? S.putItem(c.page, { ...it, del: 0 }) : S.removeItem(c.page, c.before || c.after); }
  to.push(g); undoButtons(); const p = pages[g[0].page - 1]; if (p && !p.svg) goto(p.n);
}
const undo = () => { closePop(); replay(undoS, redoS, 'before'); }, redo = () => replay(redoS, undoS, 'after');
function undoButtons() { $('undo').disabled = !undoS.length; $('redo').disabled = !redoS.length; }
$('undo').onclick = undo; $('redo').onclick = redo;
function addMark(p, m) { const it = S.putItem(p.n, { id: newId(), at: Date.now(), note: '', ...m }); commit([{ page: p.n, before: null, after: it }]); return it; }

// ---------- tools
function setTool(t) {
  endType(); finishPoly(true); tool = t; closePop(); getSelection()?.removeAllRanges(); $('selbar').hidden = true;
  document.querySelectorAll('[data-tool]').forEach(b => press(b, b.dataset.tool === t));
  view.classList.toggle('draw', t !== 'read'); view.classList.toggle('pan', t === 'pan'); view.classList.toggle('erase', t === 'erase'); drawOpts();
  if (t === 'sign' && !Sign.saved().length && !Cert.kept()) toast('Choose how your signature looks, then tap where it goes. You add the certificate when you sign.', 7000);
}
$('rail').addEventListener('click', e => { const t = e.target.closest('[data-tool]')?.dataset.tool; if (t) setTool(t === tool ? 'read' : t); });
for (const id of ['rail', 'opts']) $(id).addEventListener('click', e => { if (typing) typing.ta.focus({ preventScroll: true }); else if (e.detail && !$('ask').open) view.focus({ preventScroll: true }); }); // so the space bar pans instead of pressing the last button
const swatch = (list, now, pick) => list.map(([c, name]) => { const b = h('button', { className: 'sw', type: 'button', title: name, onclick: () => pick(c), attrs: { 'aria-label': name, 'aria-pressed': c === now } }); b.style.setProperty('--c', c); return b; });
function drawOpts() {
  const o = $('opts'), k = pref[tool], kids = [], sep = () => h('span', { className: 'sep' });
  if (tool === 'hl' || tool === 'note') kids.push(...swatch(SOFT, k.c, c => { k.c = c; keep(); drawOpts(); }));
  if (tool === 'shape') {
    if (corners) { o.replaceChildren(h('span', { className: 'hint', textContent: corners.v.length < 3 ? 'Tap each corner' : 'Tap the first corner, or' }), ...(corners.v.length > 2 ? [h('button', { className: 'tx', textContent: 'Finish', onclick: () => finishPoly() })] : []), h('button', { className: 'tx', textContent: 'Cancel', onclick: () => finishPoly(true) })); o.hidden = false; return; }
    kids.push(...SHAPES.map(([kind, name]) => h('button', { className: 'ic', title: name, onclick() { k.kind = kind; keep(); drawOpts(); }, attrs: { 'aria-label': name, 'aria-pressed': k.kind === kind } }, icon(kind))), sep());
  }
  if (tool === 'pen' || tool === 'line' || tool === 'shape') {
    kids.push(...swatch(INKS, k.c, c => { k.c = c; keep(); drawOpts(); }), sep(), ...WIDTHS.map(([w, name]) => {
      const b = h('button', { className: 'wd', title: name, onclick() { k.w = w; keep(); drawOpts(); }, attrs: { 'aria-label': name + ' line', 'aria-pressed': k.w === w } }); b.style.setProperty('--px', w * 1.3 + 1); return b; }));
  }
  if (tool === 'type' || tool === 'tbox') {
    const redo = () => { keep(); if (typing) { Object.assign(typing.m, { c: k.c, fs: k.fs, f: tool === 'tbox' && k.fill ? 1 : 0 }); placeType(); } drawOpts(); };
    kids.push(...swatch(INKS, k.c, c => { k.c = c; redo(); }), sep(), ...sizer(k.fs, v => { k.fs = v; redo(); }));
    if (tool === 'tbox') kids.push(sep(), h('button', { className: 'tx', textContent: 'White fill', onclick() { k.fill = !k.fill; redo(); }, attrs: { 'aria-pressed': k.fill } }));
  }
  if (tool === 'redact') kids.push(h('span', { className: 'hint', textContent: 'Drag over what to remove. It is cut out of copies you save, print or extract.' }));
  if (tool === 'sign') {
    const all = Sign.saved(); if (!(k.i < all.length)) k.i = all.length ? 0 : -1;
    const look = (i, el, name) => { const b = h('button', { className: 'look', title: name, onclick() { k.i = i; keep(); drawOpts(); }, attrs: { 'aria-label': name, 'aria-pressed': k.i === i } }); b.append(el); return b; };
    kids.push(...all.map((g, i) => { let el; if (g.img) el = h('img', { src: g.img, alt: '' }); else { el = s('svg', { viewBox: `0 0 ${g.w} ${g.h}` }); el.append(s('path', { d: Sign.signPath(g.v), fill: 'none', stroke: 'currentColor', 'stroke-width': g.pen * 1.4 })); } return look(i, el, `Signature ${i + 1}`); }),
      look(-1, h('span', { textContent: 'Name only' }), 'Name and date only'), sep(),
      h('button', { className: 'tx', textContent: 'Draw new', async onclick() { const g = await Sign.newSignature($('ask')); if (!g) return; const l = [...Sign.saved(), g].slice(-4); try { Sign.store(l); k.i = l.length - 1; keep(); } catch { toast('This device has no space left for another signature.'); } drawOpts(); } }));
    if (k.i >= 0) kids.push(h('button', { className: 'tx', textContent: 'Remove', async onclick() { if (!await ask({ title: 'Remove this signature?', text: 'It is taken out of this list. Places where you already used it do not change.', ok: 'Remove' })) return; Sign.store(all.filter((_, i) => i !== k.i)); k.i = -1; keep(); drawOpts(); } }));
    kids.push(h('button', { className: 'tx', textContent: 'Certificate', onclick: () => certificate() }));
  }
  if (tool === 'line') kids.push(sep(), h('button', { className: 'tx', textContent: 'Arrow', onclick() { pref.arrow = !pref.arrow; keep(); drawOpts(); }, attrs: { 'aria-pressed': pref.arrow } }));
  if (tool === 'shape') kids.push(sep(), h('button', { className: 'tx', textContent: 'Fill', onclick() { k.fill = !k.fill; keep(); drawOpts(); }, attrs: { 'aria-pressed': k.fill } }));
  if (['hl', 'pen', 'line', 'shape', 'tbox', 'redact', 'erase'].includes(tool) && navigator.maxTouchPoints) kids.push(kids.length ? sep() : '', h('button', { className: 'tx', id: 'finger', textContent: pref.finger ? 'Finger draws' : 'Finger scrolls', title: 'Choose what one finger does. Two fingers always move and zoom.', onclick() { pref.finger = !pref.finger; keep(); drawOpts(); }, attrs: { 'aria-pressed': pref.finger } }));
  o.replaceChildren(...kids); o.hidden = !kids.length;
}

const SIZES = [8, 9, 10, 11, 12, 14, 16, 18, 20, 24, 28, 36, 48, 72];
const sizer = (now, pick) => [h('button', { className: 'tx', type: 'button', textContent: 'A−', onclick: () => pick(SIZES.findLast(v => v < now) || 8), attrs: { 'aria-label': 'Smaller text' } }), h('span', { className: 'hint', textContent: now }), h('button', { className: 'tx', type: 'button', textContent: 'A+', onclick: () => pick(SIZES.find(v => v > now) || 72), attrs: { 'aria-label': 'Larger text' } })];

// ---------- typing on the page
let typing = null, typedAt = 0;
function startType(p, m, old) {
  endType(); closePop(); const ta = h('textarea', { className: 'typing' + (m.box ? ' box' : ''), value: m.tx, spellcheck: false, attrs: { 'aria-label': m.box ? 'Text box' : 'Typed text', wrap: m.box ? 'soft' : 'off' } });
  typing = { p, m: { ...m }, old, ta, minH: old ? 0 : pose(p, m).H }; ta.oninput = placeType; p.el.append(ta); drawMarks(p); placeType(); ta.focus({ preventScroll: true }); ta.setSelectionRange(ta.value.length, ta.value.length);
  const r = ta.getBoundingClientRect(), v = view.getBoundingClientRect(); if (r.bottom > v.bottom - 90) view.scrollTop += r.bottom - v.bottom + 90;
}
function placeType() {
  const { p, m, ta, minH } = typing; m.tx = ta.value; const f0 = pose(p, m), n = fitText(m, f0.W, minH); m.p = resized(p, m, n.W, n.H);
  const f = pose(p, m), extra = m.box ? 0 : m.fs * 1.5, W = f.W + extra, a = f.t * Math.PI / 180, x = f.x + extra / 2 * Math.cos(a), y = f.y + extra / 2 * Math.sin(a); // room for the next letter
  ta.style.cssText = `left:${x * scale}px;top:${y * scale}px;width:${W * scale}px;height:${f.H * scale}px;font:${m.fs * scale}px/${LEAD} ${FACE};padding:${(m.box ? PAD : 0) * scale}px;color:${m.f ? m.c : tint(m.c)};caret-color:${m.f ? m.c : tint(m.c)};background:${m.f ? '#fff' : 'transparent'};transform:translate(-50%,-50%) rotate(${f.t}deg)`;
}
function endType() {
  const k = typing; if (!k) return; typing = null; typedAt = Date.now(); const { p, m, old } = k, tx = k.ta.value.replace(/\s+$/, ''); k.ta.remove();
  if (!tx.trim()) { if (old) { S.removeItem(p.n, old); commit([{ page: p.n, before: old, after: null }]); } }
  else { m.tx = tx; const f = pose(p, m), n = fitText(m, f.W, k.minH || f.H); m.p = resized(p, m, n.W, n.H); if (!old) addMark(p, m); else if (JSON.stringify([old.tx, old.c, old.fs, old.f]) !== JSON.stringify([m.tx, m.c, m.fs, m.f])) commit([{ page: p.n, before: old, after: S.putItem(p.n, m) }]); }
  if (!near.has(p)) unmount(p); else drawMarks(p);
}
function newText(p, x, y, w, hh) {
  const boxy = tool === 'tbox', k = pref[tool], fs = k.fs; if (boxy) { w = Math.max(w, 40); hh = Math.max(hh, fs * LEAD + 2 * PAD); } else { w = fs; hh = fs * LEAD; y -= fs * .7; }
  startType(p, { k: 'text', box: boxy ? 1 : 0, tx: '', c: k.c, w: 0, fs, f: boxy && k.fill ? 1 : 0, r: p.vp.rotation, p: [...toPdf(p, x, y), ...toPdf(p, x + w, y + hh)] });
}
function putSignature(p, x, y) {
  const g = Sign.saved()[pref.sign.i], sw = g?.w || 200, sh2 = g?.h || 56, k = Math.min(pref.sigw / sw, p.w * .8 / sw, 110 / sh2), W = sw * k, H = sh2 * k; x = clamp(x - W / 2, 0, p.w - W); y = clamp(y - H / 2, 0, p.h - H);
  const it = addMark(p, { k: 'sign', c: g ? '#1c1c1c' : '#1f3fd6', w: 0, r: p.vp.rotation, p: [...toPdf(p, x, y), ...toPdf(p, x + W, y + H)], sw, sh2, ...(g?.img ? { img: g.img } : g ? { v: g.v, pen: g.pen } : {}) }); setTool('read'); select(p, it);
}

// ---------- text under the highlighter
function textRects(p) { const o = p.el.getBoundingClientRect(); return p.divs.map((d, i) => { if (!d.firstChild || !p.strs[i]?.trim()) return null; const r = d.getBoundingClientRect(); return { i, l: r.left - o.left, t: r.top - o.top, r: r.right - o.left, b: r.bottom - o.top }; }).filter(Boolean); }
const middle = (node, i, rg) => { rg.setStart(node, i); rg.setEnd(node, i + 1); const q = rg.getBoundingClientRect(); return [(q.left + q.right) / 2, (q.top + q.bottom) / 2]; };
const heading = (node, rg) => { const a = middle(node, 0, rg), b = middle(node, node.length - 1, rg); return node.length > 1 ? [b[0] - a[0], b[1] - a[1]] : [1, 0]; }; // which way the words run
const upright = d => Math.abs(d[1]) > Math.abs(d[0]);
function caret(p, rects, x, y) { // x, y in screen pixels from the page corner
  let best, bd = Infinity; const rg = document.createRange();
  for (const r of rects) { const dx = Math.max(r.l - x, 0, x - r.r), dy = Math.max(r.t - y, 0, y - r.b), side = r.b - r.t > (r.r - r.l) * 1.5, d = side ? dx * 4 + dy : dx + dy * 4; if (d < bd) { bd = d; best = r; } }
  if (!best) return null;
  const node = p.divs[best.i].firstChild, o = p.el.getBoundingClientRect(), d = heading(node, rg); let a = 0, b = node.length;
  while (a < b) { const m = (a + b) >> 1, c = middle(node, m, rg); (x + o.left - c[0]) * d[0] + (y + o.top - c[1]) * d[1] > 0 ? a = m + 1 : b = m; }
  return { i: best.i, o: a, d: bd };
}
function lines(p, a, b) { // text between two carets -> boxes per line, and the words
  if (a.i > b.i || (a.i === b.i && a.o > b.o)) [a, b] = [b, a];
  const o = p.el.getBoundingClientRect(), out = [], rg = document.createRange(); let words = '';
  for (let i = a.i; i <= b.i; i++) {
    const n = p.divs[i].firstChild; if (!n || n.nodeType !== 3) { words += ' '; continue; }
    const from = i === a.i ? Math.min(a.o, n.length) : 0, to = i === b.i ? Math.min(b.o, n.length) : n.length; if (from >= to) continue;
    rg.setStart(n, from); rg.setEnd(n, to); words += n.data.slice(from, to) + (p.divs[i].nextSibling?.nodeName === 'BR' ? ' ' : '');
    if (!n.data.slice(from, to).trim()) continue;
    const r = rg.getBoundingClientRect(), c = [r.left - o.left, r.top - o.top, r.right - o.left, r.bottom - o.top].map(v => v / scale), last = out.at(-1);
    const hgt = c[3] - c[1];
    const side = upright(heading(n, document.createRange()));
    if (last && !side && Math.min(last[3], c[3]) - Math.max(last[1], c[1]) > hgt * .5 && c[0] - last[2] < hgt * 2 && c[0] > last[0] - 1) { last[1] = Math.min(last[1], c[1]); last[2] = Math.max(last[2], c[2]); last[3] = Math.max(last[3], c[3]); }
    else out.push(c);
  }
  return { q: out, s: words.replace(/\s+/g, ' ').trim() };
}
const quads = (p, q) => q.map(([a, b, c, d]) => { const [x, y] = toPdf(p, a, b), [u, v] = toPdf(p, c, d); return [Math.min(x, u), Math.min(y, v), Math.max(x, u), Math.max(y, v)]; });

// ---------- pen, mouse and finger
let stroke = null, pinch = null, drag = null, touches = 0, swallow = 0;
const at = (p, e) => { const r = p.el.getBoundingClientRect(); return [(e.clientX - r.left) / scale, (e.clientY - r.top) / scale]; };
const pageOf = e => { const el = e.target.closest?.('.page'); return el && pages[el.dataset.n - 1]; };

view.addEventListener('pointerdown', e => {
  if (e.target.closest('#pop, .typing') || !pages.length) return; if (typing) endType();
  if (e.pointerType === 'pen' && !pref.penSeen) { pref.penSeen = true; pref.finger = false; keep(); drawOpts(); }
  if (stroke || pinch) return;
  if (tool === 'pan' && e.button === 0 || e.button === 1 || (spaceDown && e.button === 0)) { // drag the page itself
    if (e.button === 1) e.preventDefault(); closePop(); cancelAnimationFrame(glideF);
    pan = { id: e.pointerId, x: e.clientX, y: e.clientY, vx: 0, vy: 0, t: e.timeStamp }; view.classList.add('panning'); return;
  }
  const p = pageOf(e); if (!p?.svg) return;
  const [x, y] = at(p, e);
  if (sel?.p === p && sel.m.p && e.button === 0) { // a corner or end of the selected mark
    const i = knobs(sel.m, p).findIndex(k => Math.hypot(k.x - x, k.y - y) * scale < (e.pointerType === 'mouse' ? 9 : 20));
    if (i >= 0) { drag = { id: e.pointerId, x, y, m: sel.m, knob: knobs(sel.m, p)[i] }; getSelection()?.removeAllRanges(); return; }
  }
  if (sel?.p === p && sel.m.k !== 'hl' && e.button === 0) { const b = bounds(p, sel.m), k = 8 / scale; if (x > b[0] - k && x < b[2] + k && y > b[1] - k && y < b[3] + k) { drag = { id: e.pointerId, x, y, m: sel.m, dx: 0, dy: 0 }; getSelection()?.removeAllRanges(); return; } }
  const rub = e.pointerType === 'pen' && (e.buttons & 32), t = rub ? 'erase' : tool;
  if (t === 'read' && e.pointerType === 'mouse' && e.button === 0 && p.divs && !e.target.closest('.links > *')) {
    const from = textAt(p, e); if (from && from.d < 40) textDrag = { id: e.pointerId, from };
    return;
  }
  if (t === 'read' || t === 'note' || t === 'type' || t === 'sign' || (e.button !== 0 && !rub) || (e.pointerType === 'touch' && !pref.finger)) return;
  if (t === 'shape' && /^p/.test(pref.shape.kind)) return addCorner(p, x, y);
  closePop();
  stroke = { id: e.pointerId, type: e.pointerType, t, p, v: [[x, y]], gone: [] };
  if (t === 'erase') return rubOut(x, y);
  const k = t === 'redact' ? { c: '#d92121', w: 1.5, fill: true } : t === 'tbox' ? { c: pref.tbox.c, w: 1 } : pref[t]; stroke.wasTyping = Date.now() - typedAt < 60;
  if (t === 'hl') {
    if (p.divs) { const r = p.el.getBoundingClientRect(); stroke.rects = textRects(p); const c = caret(p, stroke.rects, e.clientX - r.left, e.clientY - r.top); if (c && c.d < 40) stroke.from = c; }
    stroke.el = s('g', { class: 'soft' });
    if (!stroke.from) stroke.el.append(stroke.path = s('path', { fill: 'none', stroke: k.c, 'stroke-width': 12, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }));
  } else stroke.el = stroke.path = s('path', { fill: 'none', stroke: tint(k.c), 'stroke-width': k.w, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' });
  if (t === 'shape') { stroke.path.setAttribute('fill', k.fill ? tint(k.c) : 'none'); stroke.path.setAttribute('fill-opacity', .18); }
  p.svg.append(stroke.el);
  if (t === 'pen') { stroke.d = `M${x},${y}`; stroke.path.setAttribute('d', stroke.d + `L${x},${y}`); }
});
// ---------- pan: drag in any direction, with a little glide after a flick
let pan = null, glideF = 0, spaceDown = false;
addEventListener('pointermove', e => {
  if (pan?.id !== e.pointerId) return;
  const dx = e.clientX - pan.x, dy = e.clientY - pan.y, dt = Math.max(1, e.timeStamp - pan.t);
  view.scrollLeft -= dx; view.scrollTop -= dy;
  Object.assign(pan, { x: e.clientX, y: e.clientY, t: e.timeStamp, vx: .7 * dx / dt + .3 * pan.vx, vy: .7 * dy / dt + .3 * pan.vy });
});
function endPan(e, stop) {
  if (pan?.id !== e.pointerId) return; let { vx, vy, t } = pan; pan = null; view.classList.remove('panning'); swallow = Date.now();
  if (stop || e.timeStamp - t > 60 || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  let last = performance.now(), left = view.scrollLeft, top = view.scrollTop;
  const go = now => { const dt = Math.min(40, now - last); last = now; left -= vx * dt; top -= vy * dt; view.scrollLeft = left; view.scrollTop = top; const f = Math.exp(-dt / 260); vx *= f; vy *= f; if (Math.hypot(vx, vy) > .03) glideF = requestAnimationFrame(go); };
  glideF = requestAnimationFrame(go);
}
addEventListener('pointerup', e => endPan(e)); addEventListener('pointercancel', e => endPan(e, true));
view.addEventListener('mousedown', e => { if (e.button === 1 || pan || drag) e.preventDefault(); });
view.addEventListener('wheel', () => cancelAnimationFrame(glideF), { passive: true });

// ---------- shapes with your own corners: one tap per corner
let corners = null;
function addCorner(p, x, y) {
  closePop(); const o = pref.shape;
  if (corners && corners.p !== p) finishPoly(true);
  if (corners) {
    const [a, b] = corners.v[0], l = corners.v.at(-1);
    if (corners.v.length > 2 && Math.hypot(a - x, b - y) * scale < 18) return finishPoly();
    if (Math.hypot(l[0] - x, l[1] - y) * scale < 5) return;
    corners.v.push([x, y]);
  } else { corners = { p, kind: o.kind, v: [[x, y]], el: s('g', {}) }; p.svg.append(corners.el); }
  drawCorners(); drawOpts();
}
function drawCorners(to) {
  const { v, el, p } = corners, o = pref.shape, c = tint(o.c), pts = to ? [...v, to] : v; if (!el.isConnected) p.svg?.append(el);
  el.replaceChildren(s('path', { d: `M${pts.join('L')}`, fill: 'none', stroke: c, 'stroke-width': o.w, 'stroke-dasharray': '4 4', 'stroke-linejoin': 'round' }), ...v.map((q, i) => s('circle', { cx: q[0], cy: q[1], r: (i ? 3 : 6) / scale, fill: i ? c : '#fff', stroke: c, 'stroke-width': 2 / scale })));
}
function finishPoly(drop) {
  const k = corners; if (!k) return; corners = null; k.el.remove(); const o = pref.shape;
  if (!drop && k.v.length > 2) addMark(k.p, { k: 'shape', sh: k.kind, c: o.c, w: o.w, f: o.fill ? 1 : 0, p: k.v.flatMap(q => toPdf(k.p, ...q)) });
  if (tool === 'shape') drawOpts(); if (!near.has(k.p)) unmount(k.p);
}
view.addEventListener('pointermove', e => { if (corners && e.pointerType === 'mouse' && pageOf(e) === corners.p) drawCorners(at(corners.p, e)); });

// ---------- grab points on the selected mark: every corner of a shape, both ends of a line
function knobs(m, p) {
  if (!/^(shape|line|redact|sign)$/.test(m.k) && !m.box) return [];
  const v = flat(p, m.p);
  if (m.k === 'sign') { const [a, b, c, d] = box(p, m.p), f = (c - a) / (d - b); return [{ x: c, y: d, set: (nx, ny) => { const w = Math.max(24, nx - a, (ny - b) * f); return [[a, b], [a + w, b + w / f]]; } }]; }
  if (m.k === 'line' || /^p/.test(m.sh)) return v.map(([x, y], i) => ({ x, y, set: (nx, ny) => v.map((q, j) => j === i ? [nx, ny] : q) }));
  const [[a, b], [c, d]] = v;
  return [[0, 0], [1, 0], [1, 1], [0, 1]].map(([i, j]) => ({ x: i ? c : a, y: j ? d : b, set: (nx, ny) => [[i ? a : nx, j ? b : ny], [i ? nx : c, j ? ny : d]] }));
}

// Mouse selection follows the nearest words, so blank space between lines cannot make it jump.
let textDrag = null;
const textAt = (p, e) => { const r = p.el.getBoundingClientRect(), c = caret(p, textRects(p), e.clientX - r.left, e.clientY - r.top); return c && { ...c, node: p.divs[c.i].firstChild }; };
view.addEventListener('mousedown', e => {
  if (!textDrag) return; if (e.detail > 1) { textDrag = null; return; } // double and triple clicks pick words and lines
  e.preventDefault(); closePop(); getSelection().removeAllRanges(); view.focus({ preventScroll: true });
});
addEventListener('pointerup', () => { textDrag = null; });
function rubOut(x, y) {
  for (let m; (m = hit(stroke.p, x, y, 9));) { stroke.gone.push({ page: stroke.p.n, before: m, after: null }); S.removeItem(stroke.p.n, m); }
}
const straight = ([x0, y0], [x, y], hard) => { // snaps to level, upright or, with Shift, 45 degrees
  const a = Math.atan2(y - y0, x - x0), step = hard ? Math.PI / 4 : Math.PI / 2, n = Math.round(a / step) * step;
  if (!hard && Math.abs(a - n) > .07) return [x, y];
  const l = Math.hypot(x - x0, y - y0); return [x0 + l * Math.cos(n), y0 + l * Math.sin(n)];
};
addEventListener('pointermove', e => {
  if (drag?.id === e.pointerId && drag.knob) {
    const [x, y] = at(sel.p, e), v = drag.knob.set(clamp(x, 0, sel.p.w), clamp(y, 0, sel.p.h));
    drag.live = { ...drag.m, p: v.flatMap(q => toPdf(sel.p, ...q)) }; const g = shape(sel.p, drag.live); g.dataset.id = drag.m.id;
    sel.p.svg.querySelector(`[data-id="${drag.m.id}"]`)?.replaceWith(g); outline(drag.live); return;
  }
  if (drag?.id === e.pointerId) {
    const [x, y] = at(sel.p, e); drag.dx = x - drag.x; drag.dy = y - drag.y;
    if (Math.hypot(drag.dx, drag.dy) * scale > 4) drag.on = true;
    if (drag.on) { const g = sel.p.svg.querySelector(`[data-id="${sel.m.id}"]`); g?.setAttribute('transform', `translate(${drag.dx} ${drag.dy})`); sel.ring?.setAttribute('transform', `translate(${drag.dx} ${drag.dy})`); }
    return;
  }
  if (textDrag?.id === e.pointerId) {
    const p = pageOf(e), c = p?.divs && textAt(p, e); if (c && textDrag.from.node.isConnected) getSelection().setBaseAndExtent(textDrag.from.node, textDrag.from.o, c.node, c.o);
    return;
  }
  if (stroke?.id !== e.pointerId) return;
  const { p, t, v } = stroke, evs = e.getCoalescedEvents?.() || []; if (!evs.length) evs.push(e);
  if (t === 'erase') return evs.forEach(q => rubOut(...at(p, q)));
  if (t === 'pen' || (t === 'hl' && !stroke.from)) {
    for (const q of evs) { const c = at(p, q), l = v.at(-1); if (Math.hypot(c[0] - l[0], c[1] - l[1]) * scale < 1.2) continue; v.push(c); stroke.d = (stroke.d || `M${v[0]}`) + `L${c}`; }
    if (stroke.d) stroke.path.setAttribute('d', stroke.d);
  } else if (t === 'shape' || t === 'tbox' || t === 'redact') {
    v[1] = at(p, e).map((q, i) => clamp(q, 0, i ? p.h : p.w));
    if (e.shiftKey) { const n = Math.max(Math.abs(v[1][0] - v[0][0]), Math.abs(v[1][1] - v[0][1])); v[1] = v[1].map((q, i) => v[0][i] + Math.sign(q - v[0][i] || 1) * n); }
    stroke.path.setAttribute('d', shapeD(t === 'shape' ? pref.shape.kind : 'rect', v, pref.shape.w));
  } else if (t === 'line') {
    v[1] = straight(v[0], at(p, e), e.shiftKey); let d = `M${v[0]}L${v[1]}`;
    if (pref.arrow) { const k = arrowHead(v.flat(), pref.line.w); d += `M${k[0]} ${k[1]}L${v[1]}L${k[2]} ${k[3]}`; }
    stroke.path.setAttribute('d', d);
  } else {
    const r = p.el.getBoundingClientRect(), c = caret(p, stroke.rects, e.clientX - r.left, e.clientY - r.top);
    if (c) { stroke.got = lines(p, stroke.from, c); stroke.el.replaceChildren(...stroke.got.q.map(([a, b, u, w]) => s('rect', { x: a, y: b, width: u - a, height: w - b, fill: pref.hl.c }))); }
  }
});
function thin(v, tol) { // drop points a straight line already covers
  if (v.length < 3) return v; const keepP = new Uint8Array(v.length); keepP[0] = keepP[v.length - 1] = 1; const st = [[0, v.length - 1]];
  while (st.length) { const [a, b] = st.pop(); let m = 0, k = 0; for (let i = a + 1; i < b; i++) { const d = distSeg(v[i][0], v[i][1], v[a], v[b]); if (d > m) { m = d; k = i; } } if (m > tol) { keepP[k] = 1; st.push([a, k], [k, b]); } }
  return v.filter((_, i) => keepP[i]);
}
function endStroke(cancel) {
  const k = stroke; stroke = null; if (!k) return; k.el?.remove();
  const { p, t, v } = k, o = pref[t], pts = a => a.flatMap(c => toPdf(p, ...c));
  if (t === 'erase') return commit(k.gone);
  if (!cancel) {
    if (t === 'pen') addMark(p, { k: 'ink', c: o.c, w: o.w, p: pts(thin(v, .25)) });
    else if (t === 'line') { if (v[1] && Math.hypot(v[1][0] - v[0][0], v[1][1] - v[0][1]) * scale > 6) addMark(p, { k: 'line', c: o.c, w: o.w, a: pref.arrow ? 1 : 0, p: pts(v) }); }
    else if (t === 'tbox' || t === 'redact') {
      const b = v[1] || v[0], x = Math.min(v[0][0], b[0]), y = Math.min(v[0][1], b[1]), w = Math.abs(b[0] - v[0][0]), hh = Math.abs(b[1] - v[0][1]), real = w * scale > 6 && hh * scale > 6;
      if (t === 'redact') { if (real) addMark(p, { k: 'redact', c: '#d92121', w: 0, p: [...toPdf(p, x, y), ...toPdf(p, x + w, y + hh)] }); }
      else if (real) newText(p, x, y, w, hh); else if (!k.wasTyping) newText(p, Math.min(x, p.w - 60), y, Math.min(200, p.w - Math.min(x, p.w - 60) - 6), 0);
    }
    else if (t === 'shape') {
      const b = v[1] || v[0]; if (Math.abs(b[0] - v[0][0]) * scale > 6 && Math.abs(b[1] - v[0][1]) * scale > 6) { const tri = o.kind === 'tri';
        addMark(p, { k: 'shape', sh: tri ? 'poly' : o.kind, c: o.c, w: o.w, f: o.fill ? 1 : 0, p: pts(tri ? polyOf('tri', v) : v) }); }
    } else if (k.from) { if (k.got?.q.length) addMark(p, { k: 'hl', c: o.c, q: quads(p, k.got.q), s: k.got.s.slice(0, 2000) }); }
    else if (v.length > 2) { const ys = v.map(a => a[1]); let l = thin(v, .4); if (Math.max(...ys) - Math.min(...ys) < 9) { const y = (Math.max(...ys) + Math.min(...ys)) / 2; l = [[v[0][0], y], [v.at(-1)[0], y]]; } addMark(p, { k: 'ink', hl: 1, c: o.c, w: 12, p: pts(l) }); }
  }
  if (!near.has(p)) unmount(p); else drawMarks(p);
}
addEventListener('pointerup', e => {
  if (drag?.id === e.pointerId) {
    const d = drag; drag = null;
    if (d.live && sel) {
      swallow = Date.now(); const p = sel.p; if (d.live.box) { const f = pose(p, d.live), n = fitText(d.live, Math.max(f.W, 30), f.H); d.live.p = resized(p, d.live, n.W, n.H); } if (d.live.k === 'sign') { pref.sigw = pose(p, d.live).W; keep(); }
      const after = S.putItem(p.n, { ...d.live, c: sel.m.c, note: sel.m.note }); commit([{ page: p.n, before: d.m, after }]); select(p, after);
    } else if (d.on && sel) {
      swallow = Date.now(); const q = []; for (const [x, y] of flat(sel.p, d.m.p)) q.push(...toPdf(sel.p, x + d.dx, y + d.dy));
      const p = sel.p, after = S.putItem(p.n, { ...d.m, p: q }); commit([{ page: p.n, before: d.m, after }]); select(p, after);
    }
    return;
  }
  if (stroke?.id === e.pointerId) { swallow = Date.now(); endStroke(); }
});
addEventListener('pointercancel', e => { if (stroke?.id === e.pointerId) endStroke(stroke.t !== 'pen'); textDrag = null; if (drag?.id === e.pointerId) { drag = null; drawMarks(sel?.p); } });

// taps: pick a mark, or place a note
view.addEventListener('click', e => {
  if (e.target.closest('#pop, .links > *') && !(tool === 'note' && !e.target.closest('#pop'))) return;
  if (Date.now() - swallow < 80 || !getSelection().isCollapsed) return;
  const p = pageOf(e); if (!p?.svg || !['read', 'note', 'type', 'sign'].includes(tool)) return closePop();
  if (e.target.closest('.typing')) return;
  const [x, y] = at(p, e), m = hit(p, x, y, e.pointerType === 'mouse' ? 5 : 12);
  if (tool === 'type' && m?.k === 'text') return startType(p, m, m);
  if (m && tool !== 'type' && tool !== 'sign') return select(p, m);
  const had = sel; closePop();
  if (tool === 'type') return newText(p, x, y); if (tool === 'sign') return putSignature(p, x, y);
  if (tool === 'note' && !had) { const it = S.putItem(p.n, { id: newId(), at: Date.now(), k: 'note', c: pref.note.c, p: toPdf(p, clamp(x, 11, p.w - 11), clamp(y, 11, p.h - 11)), note: '' }); select(p, it, true); }
});

// two fingers move and zoom
const two = t => ({ x: (t[0].clientX + t[1].clientX) / 2, y: (t[0].clientY + t[1].clientY) / 2, d: Math.hypot(t[0].clientX - t[1].clientX, t[0].clientY - t[1].clientY) || 1 });
view.addEventListener('touchstart', e => {
  if (e.target.closest('#pop, .typing')) return;
  touches = e.touches.length; const stop = () => e.cancelable && e.preventDefault();
  if (stroke?.type === 'pen') return stop(); // resting palm
  if (touches === 2 && pan) pan = null;
  if (touches === 2) {
    if (stroke) endStroke(true); drag = null; stop();
    const m = two(e.touches), r = pagesEl.getBoundingClientRect(); pinch = { ...m, ox: m.x - r.left, oy: m.y - r.top, k: 1, now: m };
    pagesEl.style.transformOrigin = `${pinch.ox}px ${pinch.oy}px`; pagesEl.style.willChange = 'transform';
  } else if (stroke || drag || pan || corners) stop();
}, { passive: false });
view.addEventListener('touchmove', e => {
  if (!pinch) { if ((stroke || drag || pan) && e.cancelable) e.preventDefault(); return; }
  if (e.cancelable) e.preventDefault(); if (e.touches.length < 2) return;
  const m = two(e.touches), f = fit(); pinch.k = clamp(m.d / pinch.d, f * .3 / scale, f * 8 / scale); pinch.now = m;
  pagesEl.style.transform = `translate(${m.x - pinch.x}px,${m.y - pinch.y}px) scale(${pinch.k})`;
}, { passive: false });
const endPinch = e => {
  touches = e.touches.length; if (!pinch || touches > 1) return;
  const g = pinch; pinch = null; swallow = Date.now(); pagesEl.style.transform = pagesEl.style.willChange = '';
  const r = view.getBoundingClientRect(); view.scrollLeft -= g.now.x - g.x; view.scrollTop -= g.now.y - g.y;
  Math.abs(g.k - 1) > .02 ? setScale(scale * g.k, clamp(g.now.x, r.left, r.right), clamp(g.now.y, r.top, r.bottom)) : paint();
};
view.addEventListener('touchend', endPinch); view.addEventListener('touchcancel', endPinch);

// ---------- the selected mark and its popover
let pop = null;
function outline(m = sel.m) {
  sel.ring?.remove(); const b = bounds(sel.p, m);
  sel.ring = s('g', {}); const ring = s('rect', { x: b[0] - 3, y: b[1] - 3, width: b[2] - b[0] + 6, height: b[3] - b[1] + 6, rx: 3, fill: 'none', stroke: '#1f6fff', 'stroke-width': 1.5 / scale, 'stroke-dasharray': `${5 / scale} ${4 / scale}` });
  sel.ring.append(ring, ...knobs(m, sel.p).map(k => s('circle', { cx: k.x, cy: k.y, r: 6 / scale, fill: '#fff', stroke: '#1f6fff', 'stroke-width': 2 / scale })));
  sel.p.svg.append(sel.ring);
}
function select(p, m, fresh) {
  closePop(); sel = { p, m, start: fresh ? null : m, fresh }; outline();
  let noteT;
  const change = o => { sel.m = S.putItem(p.n, { ...sel.m, ...o }); };
  const ta = h('textarea', { id: 'noteText', value: m.note || '', placeholder: 'Write a note', oninput() { clearTimeout(noteT); noteT = setTimeout(() => sel?.m.id === m.id && change({ note: ta.value }), 300); }, attrs: { 'aria-label': 'Note' } });
  sel.flush = () => { clearTimeout(noteT); if (ta.value !== (sel.m.note || '')) change({ note: ta.value }); };
  const colours = () => m.k === 'redact' || m.img ? h('p', { className: 'hint', textContent: m.img ? 'Signature' : 'This area is cut out of copies you save, print or extract. The PDF in your library keeps it.' }) : h('div', { className: 'in' }, ...swatch(m.k === 'hl' || m.k === 'note' || m.hl ? SOFT : INKS, sel.m.c, c => { sel.flush?.(); change({ c }); row.replaceWith(row = colours()); }));
  let row = colours();
  const btn = (t, fn) => h('button', { className: 'tx', textContent: t, onclick: fn });
  if (BOXED.test(m.k)) sel.flush = null;
  const size = () => h('div', { className: 'in' }, ...sizer(sel.m.fs, fs => { const f = pose(p, sel.m), w = { ...sel.m, fs }, n = fitText(w, f.W, m.box ? f.H * (fs < sel.m.fs ? 0 : 1) : 0); change({ fs, p: resized(p, w, n.W, n.H) }); sz.replaceWith(sz = size()); }));
  let sz = m.k === 'text' ? size() : null;
  pop = h('div', { id: 'pop' }, row, sz, BOXED.test(m.k) ? null : ta, h('div', { className: 'in' },
    btn('Delete', () => { const k = sel; sel = null; pop.remove(); pop = null; k.ring.remove(); S.removeItem(p.n, k.m); commit([{ page: p.n, before: k.start, after: null }]); }),
    m.k === 'text' ? btn('Edit text', () => { const k = sel.m; closePop(); startType(p, S.items(p.n).find(i => i.id === k.id), S.items(p.n).find(i => i.id === k.id)); }) : m.k === 'sign' ? btn('Sign…', () => { const k = sel.m; closePop(); certified(p.n, k); }) : null,
    m.s ? btn('Copy text', () => copyText(m.s)) : null, btn('Done', () => closePop())));
  pop.addEventListener('click', e => e.stopPropagation()); // its buttons redraw themselves
  p.el.append(pop); placePop(); if (fresh && !BOXED.test(m.k)) ta.focus({ preventScroll: false });
}
function placePop() {
  if (!pop || !sel) return; outline();
  const b = bounds(sel.p, sel.m).map(v => v * scale), W = pop.offsetWidth, H = pop.offsetHeight, r = view.getBoundingClientRect(), o = sel.p.el.getBoundingClientRect();
  const left = clamp((b[0] + b[2]) / 2 - W / 2, Math.max(4, r.left - o.left + 4), Math.max(4, Math.min(o.width, r.right - o.left) - W - 4));
  const below = b[3] + 12 + H + o.top < r.bottom - 8, above = b[1] - 12 - H + o.top > r.top;
  pop.style.left = left + 'px'; pop.style.top = (below ? b[3] + 12 : above ? b[1] - 12 - H : clamp(r.bottom - o.top - H - 12, 4, 1e6)) + 'px';
}
function closePop() {
  if (!sel) return; sel.flush?.(); const k = sel; sel = null; drag = null; pop?.remove(); pop = null; k.ring?.remove();
  if (k.m.k === 'note' && !k.m.note.trim()) { S.removeItem(k.p.n, k.m); if (k.start) commit([{ page: k.p.n, before: k.start, after: null }]); return; }
  if (!k.start || k.start.c !== k.m.c || (k.start.note || '') !== (k.m.note || '') || k.start.fs !== k.m.fs) commit([{ page: k.p.n, before: k.start, after: k.m }]);
}
async function copyText(t) { try { await navigator.clipboard.writeText(t); toast('Copied', 1500); } catch { toast('Copying is blocked in this browser.'); } }

// ---------- selecting text while reading
let selT;
document.addEventListener('selectionchange', () => { clearTimeout(selT); selT = setTimeout(selBar, 250); });
function selBar() {
  const g = getSelection(), bar = $('selbar'), n = g.anchorNode?.parentElement;
  if (tool !== 'read' || !book || g.isCollapsed || !n?.closest('.textLayer') || !g.toString().trim()) { bar.hidden = true; return; }
  const make = c => {
    const r = g.rangeCount && g.getRangeAt(0); if (!r) return; const done = [];
    for (const p of [...near].sort((a, b) => a.n - b.n)) {
      if (!p.divs || !r.intersectsNode(p.text)) continue;
      const inn = p.divs.map((d, i) => d.firstChild && r.intersectsNode(d.firstChild) ? i : -1).filter(i => i >= 0); if (!inn.length) continue;
      const a = inn[0], b = inn.at(-1), A = p.divs[a].firstChild, B = p.divs[b].firstChild;
      const got = lines(p, { i: a, o: r.startContainer === A ? r.startOffset : 0 }, { i: b, o: r.endContainer === B ? r.endOffset : B.length });
      if (got.q.length) done.push({ page: p.n, before: null, after: S.putItem(p.n, { id: newId(), at: Date.now(), note: '', k: 'hl', c, q: quads(p, got.q), s: got.s.slice(0, 2000) }) });
    }
    commit(done); g.removeAllRanges(); bar.hidden = true; return done[0];
  };
  bar.replaceChildren(...swatch(SOFT, '', c => { pref.hl.c = c; keep(); make(c); }), h('span', { className: 'sep' }),
    h('button', { className: 'tx', textContent: 'Add note', onclick() { const d = make(pref.hl.c); if (d) { undoS.pop(); undoButtons(); select(pages[d.page - 1], d.after, true); } } }),
    h('button', { className: 'tx', textContent: 'Copy', onclick: () => copyText(g.toString()) }));
  bar.hidden = false;
}
$('selbar').addEventListener('pointerdown', e => e.preventDefault());

// ---------- search
let finds = [], findAt = -1, findRun = 0, query = '';
async function pageText(p, doc) {
  if (p.txt) return p.txt;
  const c = await (await doc.getPage(p.n)).getTextContent(); let str = ''; const starts = [];
  for (const i of c.items) { if (i.str === undefined) continue; starts.push(str.length); str += i.str + (i.hasEOL && !/-$/.test(i.str) ? ' ' : ''); }
  const low = str.toLowerCase(); return p.txt = { str: low.length === str.length ? low : str, starts };
}
async function search(q) {
  const my = ++findRun, doc = pdf; query = q; finds = []; findAt = -1; near.forEach(drawFinds);
  if (!q) { $('hits').textContent = ''; return; }
  const from = current().n;
  for (const p of pages) {
    const { str } = await pageText(p, doc).catch(() => ({ str: '' })); if (my !== findRun) return;
    for (let i = str.indexOf(q), any = i >= 0; ; i = str.indexOf(q, i + q.length)) { if (i < 0) { if (any) drawFinds(p); break; } finds.push({ p, i }); }
    if (findAt < 0) { const k = finds.findIndex(f => f.p.n >= from); if (k >= 0) { findAt = k; show(); } }
    if (p.n % 20 === 0) $('hits').textContent = `${finds.length}, searching…`;
  }
  if (findAt < 0 && finds.length) { findAt = 0; show(); }
  count();
  if (!finds.length && pages.every(p => !p.txt?.str.trim())) toast('This PDF is a scan with no text inside, so it cannot be searched.');
}
const count = () => $('hits').textContent = finds.length ? `${findAt + 1} of ${finds.length}` : 'No matches';
function drawFinds(p) {
  if (!p.finds) return; p.finds.replaceChildren(); if (!query || !p.divs || !p.txt) return;
  const o = p.el.getBoundingClientRect(), rg = document.createRange(), { starts } = p.txt;
  for (const f of finds) {
    if (f.p !== p) continue; const end = f.i + query.length;
    for (let i = 0; i < starts.length; i++) {
      const n = p.divs[i]?.firstChild; if (!n || starts[i] >= end || starts[i] + n.length <= f.i) continue;
      rg.setStart(n, Math.max(0, f.i - starts[i])); rg.setEnd(n, Math.min(n.length, end - starts[i])); const r = rg.getBoundingClientRect(), e = h('i', { className: f === finds[findAt] ? 'now' : '' });
      e.style.cssText = `left:${(r.left - o.left) / o.width * 100}%;top:${(r.top - o.top) / o.height * 100}%;width:${r.width / o.width * 100}%;height:${r.height / o.height * 100}%`; p.finds.append(e); f.y = (r.top - o.top) / o.height;
    }
  }
}
async function show() {
  const f = finds[findAt]; if (!f) return; count();
  if (f.y == null) { // estimate height from the text itself so the jump lands on the match
    const c = await (await pdf.getPage(f.p.n)).getTextContent(), it = c.items.filter(i => i.str !== undefined), k = f.p.txt.starts.findLastIndex(x => x <= f.i);
    if (it[k]) f.y = clamp(toView(f.p, it[k].transform[4], it[k].transform[5])[1] / f.p.h, 0, 1);
  }
  goto(f.p.n, f.y || .001, true); near.forEach(drawFinds);
}
const step = d => { if (finds.length) { findAt = (findAt + d + finds.length) % finds.length; show(); } };
let findT;
$('query').oninput = e => { clearTimeout(findT); findT = setTimeout(() => search(e.target.value.trim().toLowerCase()), 300); };
$('findBar').onsubmit = e => { e.preventDefault(); const q = $('query').value.trim().toLowerCase(); q !== query ? search(q) : step(1); };
$('prev').onclick = () => step(-1); $('findX').onclick = closeFind;
function openFind() { $('findBar').hidden = false; $('query').focus(); $('query').select(); }
function closeFind() { $('findBar').hidden = true; $('query').value = ''; findRun++; query = ''; finds = []; $('hits').textContent = ''; near.forEach(drawFinds); }
$('find').onclick = () => $('findBar').hidden ? openFind() : closeFind();

// ---------- contents and markups panel
const jump = x => { const p = pages[x.n - 1]; goto(x.n, x.top != null && p.vp.rotation === 0 ? clamp(toView(p, x.x, x.top)[1] / p.h, 0, 1) : 0); };
const tocRows = (list, done) => list.map(x => { const b = h('button', { className: 'toc', onclick() { jump(x); done(); } }, h('small', { textContent: x.n }), h('span', { textContent: x.title })); b.style.paddingLeft = 8 + x.level * 16 + 'px'; return b; });
// Bookmarks by Google Gemini: only on request, with a clear yes each time.
let aiJob = null, aiSays = '', aiSeen;
const aiShow = t => { aiSays = t; const e = $('aiSays'); if (e) e.textContent = t; };
async function geminiKey(why) { // asks for the key -> true if there is one afterwards
  if (AI.hasKey() && !why) {
    const a = await ask({ title: 'Google Gemini key', text: 'Your key is on this device only. It is not in your backups, Google Drive or GitHub. Removing it here does not cancel it with Google.', acts: [['', 'Close'], ['drop', 'Remove'], ['new', 'Change']] });
    if (a === 'drop') { AI.setKey(''); toast('Key removed from this device.'); } if (a !== 'new') return AI.hasKey();
  }
  for (;;) {
    const wait = form('Add your Google Gemini key', why || 'You need your own key from Google. It is free, and you add it once on each device.', [{ name: 'key', label: 'Gemini key', in: { type: 'password', spellcheck: false } }], 'Save');
    $('ask').querySelector('p').after(h('ol', {}, h('li', {}, 'Open ', h('a', { href: AI.KEY_PAGE, target: '_blank', rel: 'noopener noreferrer', textContent: 'Google AI Studio' }), ' and sign in.'), h('li', { textContent: 'Choose Create API key, then copy the key.' }), h('li', { textContent: 'Paste it here.' })));
    const v = await wait; if (!v) return false; const k = v.key.trim(); if (/^[\w.-]{20,}$/.test(k)) { AI.setKey(k); return true; } why = 'That does not look like a key. Copy the whole key from Google AI Studio.';
  }
}
async function aiBookmarks() {
  if (aiJob || !book) return; endType(); closePop();
  if (!AI.hasKey() && !await geminiKey()) return;
  if (!book || !await ask({ title: 'Send this PDF’s text to Google?', text: `To make bookmarks, the text of “${book.title}” goes to Google Gemini. With a free key, Google may use it to improve its products, so do not send confidential PDFs. Your markups and redacted areas are not sent.` + (book.ai?.list.length ? ' The new bookmarks replace the ones you have.' : ''), ok: 'Send' })) return;
  if (!navigator.onLine) return toast('You are offline. Connect to the internet to make AI bookmarks.');
  const b = book, job = aiJob = new AbortController(), hidden = new Map(); for (const { page, item: m } of S.allItems()) if (m.k === 'redact') hidden.set(page, [...(hidden.get(page) || []), [Math.min(m.p[0], m.p[2]), Math.min(m.p[1], m.p[3]), Math.max(m.p[0], m.p[2]), Math.max(m.p[1], m.p[3])]]);
  pref.tab = 'toc'; keep(); $('panel').hidden = false; aiSays = 'Reading the PDF…'; drawPanel(); let again = '';
  try {
    const list = await AI.makeBookmarks(pdf, { title: b.title, hidden, progress: aiShow, signal: job.signal }); job.signal.throwIfAborted();
    if (!list) toast('This PDF is a scan with no text inside, so AI bookmarks cannot be made.', 7000);
    else if (!list.length) toast('Gemini found nothing to bookmark in this PDF.', 7000);
    else { await S.editBook(b.id, { ai: { at: Date.now(), list } }); toast(`Added ${list.length} bookmark${list.length === 1 ? '' : 's'}.`); }
  } catch (e) { if (!job.signal.aborted) { console.warn(e); if (e.key) again = e.message; else toast(e.message, 9000); } }
  finally { if (aiJob === job) aiJob = null; }
  if (book === b) drawPanel(); if (again && book === b && await geminiKey(again)) aiBookmarks();
}
function aiBox() { // the top of the contents panel
  if (aiJob) return h('div', { className: 'aibox' }, h('button', { className: 'btn', textContent: 'Stop', onclick() { aiJob?.abort(new Error('stopped')); aiJob = null; drawPanel(); } }), h('p', { id: 'aiSays', textContent: aiSays, attrs: { role: 'status' } }));
  const have = book.ai?.list.length; return h('div', { className: 'aibox' }, h('button', { className: 'btn', textContent: have ? 'Make AI bookmarks again' : 'Make AI bookmarks', onclick: aiBookmarks }),
    have ? h('button', { className: 'btn', textContent: 'Remove AI bookmarks', onclick() { S.editBook(book.id, { ai: { at: Date.now(), list: [] } }); drawPanel(); } }) : null,
    h('p', { textContent: 'Sends this PDF’s text to Google Gemini. Free use lets Google learn from it, so avoid confidential PDFs.' }));
}
let headings = null; // found by the app when the PDF has no contents of its own
const KIND = { text: 'Text', sign: 'Signature', redact: 'Redaction', hl: 'Highlight', ink: 'Sketch', line: 'Line', note: 'Note' };
async function drawPanel() {
  press($('tabToc'), pref.tab === 'toc'); press($('tabMarks'), pref.tab !== 'toc');
  if ($('panel').hidden || !pdf) return; const body = $('panelBody'), doc = pdf, narrow = () => innerWidth <= 900 && ($('panel').hidden = true);
  if (pref.tab === 'toc') {
    const kept = body.scrollTop, put = (...e) => { const l = book.ai?.list || []; body.replaceChildren(aiBox(), ...(l.length ? [h('h3', { textContent: 'AI bookmarks' }), ...tocRows(l, narrow), ...(own ? [h('h3', { textContent: 'Contents of this PDF' }), ...e] : [])] : e)); body.scrollTop = kept; }; let own = false;
    const o = await doc.getOutline().catch(() => null); if (doc !== pdf || pref.tab !== 'toc') return;
    const walk = (l, d) => l.flatMap(i => { const b = h('button', { className: 'toc', textContent: i.title, onclick() { i.dest && toDest(i.dest); narrow(); } }); b.style.paddingLeft = 8 + d * 16 + 'px'; return [b, ...walk(i.items || [], d + 1)]; });
    if (o?.length) { own = true; return put(...walk(o, 0)); } if (book.ai?.list.length) return put();
    if (!headings) {
      const say = h('p', { textContent: 'Building a table of contents…' }); put(say);
      headings = findHeadings(doc, f => { say.textContent = `Building a table of contents… ${Math.round(f * 100)}%`; }, () => doc === pdf).catch(e => { console.error(e); return { list: [] }; });
    }
    const got = await headings; if (!got || doc !== pdf || pref.tab !== 'toc') return;
    if (!got.list.length) { put(h('p', { textContent: got.scan ? 'This PDF is a scan with no text inside, so a table of contents cannot be built.' : 'No headings were found in this PDF.' })); return; }
    put(h('p', { className: 'small', textContent: 'Built from the headings in this PDF.' }), ...tocRows(got.list, narrow)); return;
  }
  const all = S.allItems(); let last = 0; const kids = [];
  for (const { page, item: m } of all) {
    if (page !== last) kids.push(h('h3', { textContent: 'Page ' + (last = page) }));
    const b = h('button', { className: 'item', onclick() { const p = pages[page - 1], y = bounds(p, m)[1] / p.h; goto(page, Math.max(.001, y), true); setTool('read'); narrow(); setTimeout(() => { const now = S.items(page).find(i => i.id === m.id); if (now && p.svg) select(p, now); }, 250); } },
      h('span', {}, m.note ? h('em', { textContent: m.note }) : null, m.tx || m.s || (m.note ? '' : m.hl ? 'Highlight' : m.a ? 'Arrow' : m.k === 'shape' ? { rect: 'Rectangle', ellipse: 'Ellipse', poly: m.p.length === 6 ? 'Triangle' : 'Polygon' }[m.sh] || 'Cloud' : KIND[m.k]))); b.style.setProperty('--c', m.c); kids.push(b);
  }
  if (kids.length) kids.unshift(h('button', { className: 'tx', textContent: 'Copy highlights, notes and text', onclick: () => copyText(all.filter(a => a.item.s || a.item.note || a.item.tx).map(({ page, item: m }) => `Page ${page}${m.s || m.tx ? `: “${m.s || m.tx}”` : ''}${m.note ? `\n  Note: ${m.note}` : ''}`).join('\n\n') || 'No highlights or notes yet') }));
  body.replaceChildren(...(kids.length ? kids : [h('p', { textContent: 'Your highlights, notes, lines and sketches will be listed here.' })]));
}
$('list').onclick = () => { $('panel').hidden = !$('panel').hidden; drawPanel(); }; $('panelX').onclick = () => { $('panel').hidden = true; };
$('tabToc').onclick = () => { pref.tab = 'toc'; keep(); drawPanel(); }; $('tabMarks').onclick = () => { pref.tab = 'marks'; keep(); drawPanel(); };

// ---------- page colour, full screen, saving a copy
function setLight(v) { pref.light = v; view.classList.toggle('sepia', v === 'sepia'); view.classList.toggle('night', v === 'night'); near.forEach(drawMarks); }
$('light').onclick = () => { const o = ['day', 'sepia', 'night']; setLight(o[(o.indexOf(pref.light) + 1) % 3]); keep(); toast({ day: 'White page', sepia: 'Warm page', night: 'Night page' }[pref.light], 1200); };
if (!document.fullscreenEnabled && !native) $('full').hidden = true;
$('full').onclick = () => native ? native.fullScreen() : (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen()).catch(() => toast('Full screen is not available here.'));
async function saveFile(blob, filename) { // false: the person changed their mind
  const dl = inClaude ? await window.claude.use('downloads') : null;
  if (dl) return void await dl.save({ filename, data: blob });
  if (native) { await sendNative(blob); return await callNative('fileSave', filename, blob.type) === 'saved'; } // Android asks where to keep it
  const a = h('a', { href: URL.createObjectURL(blob), download: filename }); a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 6e4);
}
async function sendNative(blob) { // in pieces, so a large file does not have to fit in one message
    native.fileStart(); const step = 3 * 256 * 1024;
    for (let a = 0; a < blob.size; a += step) { const u = new Uint8Array(await blob.slice(a, a + step).arrayBuffer()); let t = ''; for (let i = 0; i < u.length; i += 8192) t += String.fromCharCode(...u.subarray(i, i + 8192)); native.filePart(btoa(t)); }
}
// ---------- finished copies: save, print, extract, sign
let saving = false;
const cleanName = t => t.replace(/[\\/:*?"<>|]+/g, ' ').trim().slice(0, 100);
const turns = () => new Map(pages.map(p => [p.n, S.turned(p.n)]).filter(x => x[1]));
const finished = async (opts = {}) => markedCopy(await S.getFile(book.id), opts.marks || S.allItems(), { rotations: turns(), open: b => load(b, book.title), ai: book.ai, progress: (i, n) => toast(n > 1 ? `Redacting page ${i} of ${n}…` : 'Redacting…', 0), ...opts });
async function busyWith(text, fn) { // one at a time, with errors in plain words
  if (saving || !book) return; saving = true; endType(); closePop(); hideMenu(); toast(text, 0);
  try { await fn(); } catch (e) {
    const m = { declined: '', host_unavailable: 'This app cannot save files. Open the reader in Chrome to save a copy.', rate_limited: 'A save is already waiting for your answer.', too_large: 'This PDF is too large to save from here.' };
    e?.code ? (m[e.code] === '' ? hush() : toast(m[e.code] || 'The copy could not be saved here. Try again in Chrome.', 7000)) : (console.error(e), toast(e.message, 8000));
  } finally { saving = false; }
}
const cutNote = n => n ? ` ${n === 1 ? 'The redacted area was' : `${n} redacted areas were`} cut out of it. The PDF in your library still has the original.` : '';
$('save').onclick = async () => {
  endType(); const place = S.allItems().filter(x => x.item.k === 'sign');
  if (place.length) { const a = await ask({ title: 'Sign this copy?', text: 'A certified digital signature proves who signed and shows if the PDF is changed later. Without it, only the look of the signature is saved.', acts: [['', 'Cancel'], ['no', 'Save unsigned'], ['yes', 'Sign']] }); if (!a) return; if (a === 'yes') return certified(place.at(-1).page, place.at(-1).item); }
  busyWith('Preparing your marked-up copy…', async () => {
    const b = book, { blob, redacted } = await finished(); if (await saveFile(blob, cleanName(b.title) + (redacted ? ' (redacted).pdf' : ' (marked up).pdf')) === false) return hush();
    toast('Saved a copy with your markups.' + cutNote(redacted), redacted ? 9000 : 4500);
  });
};

function pickPages(t, max) { // "1-3, 7" -> [1, 2, 3, 7], or null
  const out = new Set(); for (const part of t.split(/[,;]+/).map(x => x.trim()).filter(Boolean)) { const m = part.match(/^(\d+)(?:\s*[-–]\s*(\d+))?$/); if (!m) return null; const a = +m[1], b = +(m[2] || m[1]); if (a < 1 || b > max || a > b) return null; for (let i = a; i <= b; i++) out.add(i); }
  return out.size ? [...out].sort((a, b) => a - b) : null;
}
async function askPages(title, text, value, ok) {
  for (let again = ''; ;) { const t = await ask({ title, text: again || text, value, ok }); if (t == null) return null; const l = pickPages(t, pages.length); if (l) return l; value = t; again = `Use page numbers from 1 to ${pages.length}, such as 1-3, 7.`; }
}
async function extract() {
  hideMenu(); const list = await askPages('Extract pages', `Which pages? For example 1-3, 7. This PDF has ${pages.length}.`, String(current().n), 'Next'); if (!list) return;
  const to = await ask({ title: list.length === 1 ? `Extract page ${list[0]}` : `Extract ${list.length} pages`, text: 'In your library, the markups stay editable. In a saved file, they are part of the new PDF. Redacted areas are cut out in both.', acts: [['', 'Cancel'], ['file', 'Save as file'], ['lib', 'Add to library']] }); if (!to) return;
  const span = pageRuns(list), name = `${cleanName(book.title)} (${list.length === 1 ? 'page' : 'pages'} ${span})`;
  busyWith('Extracting…', async () => {
    const { blob, left, redacted } = await finished({ only: list, loose: to === 'lib' });
    if (to === 'file') { if (await saveFile(blob, name + '.pdf') === false) return hush(); return toast('Saved the extracted pages.' + cutNote(redacted), redacted ? 9000 : 4500); }
    await add([new File([blob], name + '.pdf')], { stay: true, title: name, marks: left });
  });
}
const pageRuns = l => { const r = []; for (const n of l) { const k = r.at(-1); k && k[1] === n - 1 ? k[1] = n : r.push([n, n]); } return r.map(([a, b]) => a === b ? a : `${a}-${b}`).join(', '); };

async function print() {
  hideMenu(); endType(); let list = pages.map(p => p.n);
  if (!native?.filePrint && pages.length > 1) { list = await askPages('Print', 'Which pages?', `1-${pages.length}`, 'Print'); if (!list) return; }
  busyWith('Preparing to print…', async () => {
    const { blob } = await finished(list.length < pages.length ? { only: list } : {});
    if (native?.filePrint) { await sendNative(blob); await callNative('filePrint', cleanName(book.title)); return hush(); }
    const d = await load(blob, book.title), sheet = h('div', { id: 'sheets' });
    try {
      for (let i = 1; i <= d.numPages; i++) {
        toast(`Preparing page ${i} of ${d.numPages}…`, 0); const pg = await d.getPage(i), v1 = pg.getViewport({ scale: 1 }), k = Math.min(300 / 72, Math.sqrt((d.numPages > 60 ? 4e6 : 9e6) / (v1.width * v1.height))), v = pg.getViewport({ scale: k });
        const cv = h('canvas', { width: Math.round(v.width), height: Math.round(v.height) }); await pg.render({ canvas: cv, viewport: v, intent: 'print' }).promise;
        const pic = await new Promise(r => cv.toBlob(r, 'image/jpeg', .93)); cv.width = 0; const img = h('img', { src: URL.createObjectURL(pic), alt: '' }); await img.decode().catch(() => {});
        sheet.append(h('div', { className: v1.width > v1.height ? 'sheet wide' : 'sheet' }, img)); pg.cleanup();
      }
      sheet.className = sheet.firstChild.className === 'sheet' ? '' : 'first-wide'; document.body.append(sheet); hush(); const t = document.title; document.title = cleanName(book.title);
      const over = () => { document.title = t; sheet.querySelectorAll('img').forEach(i => URL.revokeObjectURL(i.src)); sheet.remove(); }; addEventListener('afterprint', () => setTimeout(over, 500), { once: true }); window.print();
    } finally { d.loadingTask.destroy(); }
  });
}

// ---------- certificate and signing
function form(title, text, fields, ok, extra) { // a small form in the dialog -> its values, or null
  const d = $('ask'); return new Promise(res => {
    let out = null; const ins = fields.map(f => h('input', { type: 'text', value: '', autocomplete: 'off', ...f.in, attrs: { 'aria-label': f.label } }));
    const row = (f, i) => f.in?.type === 'checkbox' ? h('label', { className: 'check' }, ins[i], f.label) : h('label', { className: 'field' }, h('span', { textContent: f.label }), ins[i]);
    d.replaceChildren(h('form', { onsubmit(e) { e.preventDefault(); out = Object.fromEntries(fields.map((f, i) => [f.name, f.in?.type === 'checkbox' ? ins[i].checked : ins[i].value])); d.close(); } }, h('h2', { textContent: title }), text ? h('p', { textContent: text }) : null, ...fields.map(row),
      h('div', { className: 'acts' }, ...(extra || []).map(([v, t]) => h('button', { className: 'btn', type: 'button', textContent: t, onclick() { out = v; d.close(); } })), h('button', { className: 'btn', type: 'button', textContent: 'Cancel', onclick: () => d.close() }), h('button', { className: 'btn strong', textContent: ok }))));
    d.onclose = () => res(out); d.showModal(); ins.find(i => !i.value)?.focus();
  });
}
const b64of = async f => { const u = new Uint8Array(await f.arrayBuffer()); let t = ''; for (let i = 0; i < u.length; i += 8192) t += String.fromCharCode(...u.subarray(i, i + 8192)); return btoa(t); };
const day = t => new Date(t).toLocaleDateString(undefined, { dateStyle: 'medium' });
const pickFile = accept => new Promise(res => { const i = h('input', { type: 'file', accept }); i.onchange = () => res(i.files[0] || null); i.oncancel = () => res(null); i.click(); });
async function certificate() { // add, make, or look after the certificate -> true if there is one afterwards
  endType(); const c = Cert.kept();
  if (c) {
    const a = await ask({ title: c.name, text: `${c.own ? 'Made by you, so others see it as not verified until they choose to trust it.' : `Issued by ${c.issuer}.`} Valid until ${day(c.until)}. It is kept on this device only and is not in your backups or Google Drive.`, acts: [['', 'Close'], ['drop', 'Remove'], ['copy', 'Save certificate file']] });
    if (a === 'copy') { try { if (await saveFile(new Blob([Uint8Array.from(atob(c.b64), x => x.charCodeAt(0))], { type: 'application/x-pkcs12' }), `${cleanName(c.name)} certificate.p12`) !== false) toast('Saved. Add this file on your other device, with the same password.', 7000); } catch { toast('The certificate could not be saved.'); } }
    if (a === 'drop' && await ask({ title: 'Remove this certificate?', text: 'You will need its file and password to add it again. PDFs you already signed do not change.', ok: 'Remove' })) { Cert.forget(); toast('Certificate removed.'); return false; }
    return true;
  }
  let how = await ask({ title: 'Add your certificate', text: 'Make your own on this device, for free. It proves the PDF was not changed after you signed, but other people see your name as not verified until they choose to trust you. If you already have a .pfx or .p12 file, or made a certificate on your other device, add that file instead.', acts: [['', 'Cancel'], ['file', 'Add a file'], ['make', 'Make my own']] }); if (!how) return false;
  try {
    if (how === 'file') {
      const f = await pickFile('.p12,.pfx,.cer,.crt,.pem,application/x-pkcs12'); if (!f) return false; const b64 = await b64of(f);
      if (/\.(cer|crt|der|pem|p7b)$/i.test(f.name)) { // the public half only
        const next = await ask({ title: 'This file cannot sign on its own', text: `“${f.name}” holds only the public part of a certificate. Signing also needs its private key, which comes in a .pfx or .p12 file. If the certificate is installed on your Windows laptop, you may be able to export it from there with its private key. Otherwise, ask whoever issued it.`, acts: [['', 'Close'], ['make', 'Make my own instead']] }); if (!next) return false; how = 'make';
      } else
        for (let why = 'The app asks for the password each time you sign and never stores it.'; ;) { const v = await form('Certificate password', why, [{ name: 'pw', label: 'Password', in: { type: 'password' } }], 'Add'); if (!v) return false; try { const got = await Cert.keep(b64, v.pw); toast(`Added the certificate of ${got.name}.`); return true; } catch (e) { if (!/password/.test(e.message)) throw e; why = e.message; } }
    }
    for (let why = 'Your name appears on everything you sign. If you forget the password, the certificate cannot be used again.', v = {}; ;) {
      v = await form('Make your certificate', why, [{ name: 'name', label: 'Full name', in: { value: v.name || '' } }, { name: 'org', label: 'Company (optional)', in: { value: v.org || '' } }, { name: 'email', label: 'Email (optional)', in: { type: 'email', value: v.email || '' } }, { name: 'pw', label: 'Password, 8 characters or more', in: { type: 'password' } }, { name: 'pw2', label: 'Password again', in: { type: 'password' } }], 'Make'); if (!v) return false;
      if (!v.name.trim()) { why = 'Enter your name.'; continue; } if (v.pw.length < 8) { why = 'Use a password of 8 characters or more.'; continue; } if (v.pw !== v.pw2) { why = 'The two passwords are not the same.'; continue; }
      toast('Making your certificate…', 0); await Cert.keep(await Cert.create({ name: v.name.trim(), org: v.org.trim(), email: v.email.trim() }, v.pw), v.pw); toast('Your certificate is ready. To sign on another device too, save its file from Signing certificate in the page menu.', 9000); return true;
    }
  } catch (e) { console.error(e); toast(e.message, 8000); return false; }
}
async function certified(page, m) {
  if (!Cert.kept() && !await certificate()) return; const c = Cert.kept(), src = await S.getFile(book.id).catch(() => null), old = src && await Cert.signedBefore(src), others = S.allItems().filter(x => x.item.id !== m.id), plain = !others.length && !turns().size && (old || !book.ai?.list.length); let id, v = {};
  for (let why = `Signing as ${c.name}. The signed PDF is a new file.` + (old && !plain ? ' This PDF already has a digital signature. Adding your markups will make that earlier signature invalid.' : ''); ;) {
    v = await form('Sign with your certificate', why, [{ name: 'pw', label: 'Certificate password', in: { type: 'password' } }, { name: 'reason', label: 'Reason (optional)', in: { value: v.reason || '' } }, ...(old && plain ? [] : [{ name: 'final', label: 'Certify: allow no changes except more signatures', in: { type: 'checkbox', checked: v.final ?? true } }])], 'Sign'); if (!v) return;
    toast('Checking the certificate…', 0); try { id = await Cert.unlock(c.b64, v.pw); hush(); break; } catch (e) { hush(); why = e.message; }
  }
  if (id.until < Date.now() || id.from > Date.now()) return toast(id.from > Date.now() ? `This certificate is not valid until ${day(id.from)}.` : `This certificate ran out on ${day(id.until)}, so it can no longer sign.`, 8000);
  busyWith('Signing…', async () => {
    const b = book, base = plain ? { blob: src, redacted: 0 } : await finished({ marks: others }); toast('Signing…', 0);
    const blob = await Cert.signPdf(base.blob, id, { page, m, reason: v.reason.trim(), final: !!v.final });
    if (await saveFile(blob, cleanName(b.title) + ' (signed).pdf') === false) return hush(); toast(`Signed and saved as ${id.name}.` + cutNote(base.redacted), 8000);
  });
}

// ---------- page menu
const hideMenu = () => { $('menu').hidden = true; press($('more'), false); };
$('more').onclick = () => {
  if (!$('menu').hidden) return hideMenu(); endType(); closePop(); const n = current().n, all = pages.map(p => p.n);
  const it = (t, fn) => h('button', { className: 'mi', textContent: t, onclick() { hideMenu(); fn(); } });
  $('menu').replaceChildren(it('Print…', print), it('Extract pages…', extract), it('AI bookmarks…', aiBookmarks), h('hr'), ...(canWindow ? [it('Open another PDF in a new window', () => newWindow()), h('hr')] : []), it(`Turn page ${n} right`, () => rotate([n], 90)), it(`Turn page ${n} left`, () => rotate([n], -90)), it('Turn all pages right', () => rotate(all, 90)), it('Turn all pages left', () => rotate(all, -90)), h('hr'), it('Signing certificate…', () => certificate()), it('Google Gemini key…', () => geminiKey()), $('light').offsetParent ? '' : it('Page colour', () => $('light').click()));
  $('menu').hidden = false; press($('more'), true); $('menu').firstChild.focus();
};
addEventListener('pointerdown', e => { if (!$('menu').hidden && !e.target.closest('#menu, #more')) hideMenu(); });

// ---------- keyboard
addEventListener('keydown', e => {
  if (!book || $('ask').open) return; const k = e.key.toLowerCase(), busy = /INPUT|TEXTAREA/.test(e.target.tagName);
  if ((e.ctrlKey || e.metaKey) && k === 'f') { e.preventDefault(); return openFind(); }
  if ((e.ctrlKey || e.metaKey) && k === 'p') { e.preventDefault(); return print(); }
  if (k === 'enter' && corners) return finishPoly();
  if (k === ' ' && !busy && !/BUTTON/.test(e.target.tagName)) { e.preventDefault(); spaceDown = true; view.classList.add('pan'); return; }
  if (k === 'escape') { if (typing) endType(); else if (!$('menu').hidden) hideMenu(); else if (corners) finishPoly(true); else if (sel) closePop(); else if (!$('findBar').hidden) closeFind(); else setTool('read'); return; }
  if (busy) return;
  if (e.ctrlKey || e.metaKey) {
    const f = { z: e.shiftKey ? redo : undo, y: redo, '=': () => setScale(scale * 1.2), '+': () => setScale(scale * 1.2), '-': () => setScale(scale / 1.2), 0: () => setScale(fit()) }[k]; if (f) { e.preventDefault(); f(); } return;
  }
  if (k === 'delete' && sel) return [...pop.querySelectorAll('.tx')].find(b => b.textContent === 'Delete').click();
  const t = { v: 'read', m: 'pan', h: 'hl', p: 'pen', l: 'line', s: 'shape', n: 'note', e: 'erase', t: 'type', b: 'tbox', g: 'sign', r: 'redact' }[k]; if (t && !e.altKey) return setTool(t);
  if (k === 'arrowright') $('pageOn').click(); if (k === 'arrowleft') $('pageBack').click();
});

addEventListener('keyup', e => { if (e.key === ' ') { spaceDown = false; view.classList.toggle('pan', tool === 'pan'); } });

// ---------- start
let panelT;
S.listen({
  books() { if (!book) drawLibrary(); else if (S.books.get(book.id)?.del) leave(); else { $('title').textContent = document.title = book.title; if (aiSeen !== book.ai?.at) { aiSeen = book.ai?.at; drawPanel(); } } },
  marks(n) { const p = pages[n - 1]; if (p?.el && turn(p)) { const c = scale; scale = fit() * pref.zoom; if (Math.abs(scale - c) > .001) { applyScale(); laterPaint(); } } if (p && sel?.p === p) { const m = S.items(n).find(i => i.id === sel.m.id); if (m) sel.m = m; } drawMarks(p); clearTimeout(panelT); panelT = setTimeout(drawPanel, 200); },
  status: drawSync, drive: driveChanged,
});
setLight(pref.light);
await S.init().catch(console.error); drawSync(S.status);
drawLibrary();
$('ownWindow').checked = !!pref.ownWindow; $('ownWindow').parentNode.hidden = !canWindow; $('ownWindow').onchange = e => { pref.ownWindow = e.target.checked; keep(); };
addEventListener('storage', e => { if (e.key === 'pdf-reader:prefs' && e.newValue) $('ownWindow').checked = pref.ownWindow = !!JSON.parse(e.newValue).ownWindow; });
let was; const want = new URLSearchParams(location.search), first = want.get('book');
try { if (location.search) { sessionStorage.removeItem('pdf-reader:open'); history.replaceState(null, '', location.pathname); } was = sessionStorage.getItem('pdf-reader:open'); } catch {}
if (first && S.books.get(first) && !S.books.get(first).del) open(first);
else if (was && location.hash === '#reading' && S.books.get(was) && !S.books.get(was).del) open(was);
if (inClaude) S.connect(); else S.useDrive(usesDrive && googleDrive.ready() ? googleDrive : null);
$('version').textContent = 'Version ' + self.APP_VERSION;
$('privacy').parentNode.hidden = inClaude; if (native) $('privacy').onclick = e => { e.preventDefault(); const [owner, name] = repository.split('/'); native.openUrl(`https://${owner}.github.io/${name}/privacy.html`); };

// ---------- being an installed app
// PDFs opened from Windows arrive here; from Android through openIncoming.
window.launchQueue?.setConsumer(async p => { if (p.files?.length) add(await Promise.all(p.files.map(f => f.getFile())), { show: true }); });
window.openIncoming = async (path, name) => { try { const r = await fetch(path); if (!r.ok) throw 0; await add([new File([await r.blob()], name)]); } catch { toast('That PDF could not be read.'); } };
window.openBook = id => { if (S.books.get(id) && !S.books.get(id).del) open(id); };
window.goBack = () => { if ($('ask').open) $('ask').close(); else if (typing) endType(); else if (!$('menu').hidden) hideMenu(); else if (sel) closePop(); else if (book) $('back').click(); else return false; return true; };
native?.ready();
if (!inClaude && !native && 'serviceWorker' in navigator) {
  const reg = await navigator.serviceWorker.register('sw.js').catch(() => null);
  const offer = w => { $('version').replaceChildren(h('button', { className: 'btn', textContent: 'Update ready. Restart the app', onclick: () => w.postMessage('update') })); };
  if (reg?.waiting && navigator.serviceWorker.controller) offer(reg.waiting);
  reg?.addEventListener('updatefound', () => { const w = reg.installing; w.addEventListener('statechange', () => { if (w.state === 'installed' && navigator.serviceWorker.controller) offer(w); }); });
  const had = navigator.serviceWorker.controller; navigator.serviceWorker.addEventListener('controllerchange', () => { if (had) { endType(); closePop(); setTimeout(() => location.reload(), 400); } }); // every window restarts together, on the page it was on
}
if (native && repository) fetch(`https://api.github.com/repos/${repository}/releases/latest`).then(r => r.json()).then(r => {
  const n = v => v.replace(/^v/, '').split('.').reduce((a, b) => a * 1000 + +b, 0);
  if (n(r.tag_name) > n(self.APP_VERSION)) $('version').replaceChildren(h('button', { className: 'btn', textContent: `Get version ${r.tag_name.replace(/^v/, '')}`, onclick: () => native.openUrl(r.html_url) }));
}).catch(() => {});
