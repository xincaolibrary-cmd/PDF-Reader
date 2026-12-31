// Keeps the library in step with a folder in the owner's own cloud drive.
//   PDF Reader/<title>.pdf           the PDFs, readable in any app
//   PDF Reader/App data/<id>.json    title, page and markups for one PDF
// Every mark carries the time it last changed and the newest one wins, so
// two devices can work on the same page and both sets of marks survive.
export class Conflict extends Error {}
export class SignIn extends Error {}

export function driveSync(S, drive) {
  let timer = 0, due = Infinity, busy = false, again = false, stopped = false, wait = 5000;
  const where = `Synced with ${drive.name}`;

  function queue(ms = 0) {
    if (stopped) return; if (busy) { again = true; return; }
    const at = Date.now() + ms; if (at >= due) return;
    clearTimeout(timer); due = at; const go = () => { due = Infinity; run(); };
    if (!ms && document.hidden) go(); else timer = setTimeout(go, ms); // a hidden window's timers can run a minute late
  }
  async function run() {
    busy = true; let next = 60000;
    try {
      const note = await cycle(); wait = 5000;
      if (!stopped) S.say(note ? 'error' : 'ok', note || where);
    } catch (e) {
      if (stopped) return;
      if (e instanceof SignIn) { S.say('signin', `Sign in to ${drive.name} again to keep syncing. Your work is saved on this device.`); next = 0; }
      else { console.warn(e); S.say('error', navigator.onLine ? `${drive.name} could not be reached. Your work is saved here and will be sent later.` : 'You are offline. Your work is saved here and will be sent later.'); next = wait = Math.min(wait * 2, 300000); }
    } finally { busy = false; }
    if (again) { again = false; queue(1500); } else if (next) queue(document.hidden ? next * 5 : next);
  }

  const parse = async blob => { try { return JSON.parse(await blob.text()); } catch { return null; } };
  async function pull(id, f) {
    const d = await parse(await drive.read(f)); if (!d?.book) return;
    await S.mergeRemote(id, d.book, d.marks || {}); const b = S.books.get(id);
    if (b) { b.seen = f.tag; await S.saveBook(b); }
  }
  async function push(b, f) {
    for (let tries = 0; ; tries++) {
      const { body, sent } = await S.packBook(b.id);
      try {
        const r = await drive.write('data', b.id + '.json', new Blob([JSON.stringify(body)], { type: 'application/json' }), f);
        b.seen = r.tag; await S.markSent(b.id, sent); return;
      } catch (e) {
        if (!(e instanceof Conflict) || tries > 3) throw e;
        f = (await drive.list()).data.find(x => x.name === b.id + '.json'); if (f) await pull(b.id, f);
      }
    }
  }
  async function cycle() {
    let note = ''; const { pdf, data } = await drive.list(); if (stopped) return;
    const files = new Map(data.filter(f => /^[0-9a-f]+\.json$/.test(f.name)).map(f => [f.name.slice(0, -5), f]));
    for (const [id, f] of files) if (S.books.get(id)?.seen !== f.tag) { await pull(id, f); if (stopped) return; }
    S.changed();
    for (const b of [...S.books.values()]) {
      if (stopped) return;
      if (b.del) { if (b.cloud) { await drive.remove(b.cloud); b.cloud = null; b.dirty = 1; } }
      else if (!b.cloud) {
        const file = await S.localFile(b.id);
        if (file) {
          S.say('busy', `Copying “${b.title}” to ${drive.name}…`);
          try { const r = await drive.write('pdf', fileName(b.title, b.id, pdf), file); b.cloud = { id: r.id, name: r.name }; pdf.push(r); b.dirty = 1; b.t++; await S.saveBook(b); S.changed(); }
          catch (e) { if (!e.full) throw e; note = `${drive.name} is full, so “${b.title}” is only on this device.`; }
        }
      }
      if (await S.isDirty(b)) {
        if (b.del && !files.has(b.id)) { await S.markSent(b.id, { key: S.keyOf(b), marks: {} }); continue; }
        await push(b, files.get(b.id));
      }
    }
    return note;
  }
  const fileName = (t, id, taken) => { const base = t.replace(/[\\/:*?"<>|#%~&{}\x00-\x1f]+/g, ' ').replace(/\s+/g, ' ').replace(/^[ .]+|[ .]+$/g, '').slice(0, 100) || 'Document'; return taken.some(f => f.name.toLowerCase() === (base + '.pdf').toLowerCase()) ? `${base} (${id.slice(0, 4)}).pdf` : base + '.pdf'; };
  const wake = () => { if (!document.hidden) queue(500); };
  document.addEventListener('visibilitychange', wake); addEventListener('online', wake);
  return { queue, read: c => drive.read(c), stop() { stopped = true; clearTimeout(timer); document.removeEventListener('visibilitychange', wake); removeEventListener('online', wake); } };
}
