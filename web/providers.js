// Google Drive, spoken to directly from the device. The app asks for the
// narrowest permission there is (drive.file): it can only see files it made itself.
import { googleClientId } from './config.js';
import { Conflict, SignIn } from './drive.js';
import { box } from './box.js';
import { tell, hear } from './windows.js';

const native = window.Native; // the Android app's bridge, see MainActivity.java
const get = k => { try { return JSON.parse(box.get(k)); } catch { return null; } };
const set = (k, v) => v == null ? box.del(k) : box.set(k, JSON.stringify(v));

// The Android side answers through window.nativeReply(id, error, value).
const waiting = new Map(); let seq = 0;
window.nativeReply = (id, err, val) => { const w = waiting.get(id); waiting.delete(id); err ? w?.[1](new Error(err)) : w?.[0](val); };
export const callNative = (fn, ...a) => new Promise((ok, no) => { waiting.set(++seq, [ok, no]); native[fn](seq, ...a); });

async function call(token, url, o = {}) {
  for (let i = 0; ; i++) {
    const r = await fetch(url, { ...o, headers: { ...o.headers, Authorization: 'Bearer ' + await token(i > 0) } });
    if (r.status === 401 && !i) continue; // token ran out early: get a new one, once
    if (r.status === 401) throw new SignIn();
    if (r.status === 403 && /storageQuota/i.test(await r.clone().text())) throw Object.assign(new Error('full'), { full: true });
    if (!r.ok && r.status !== 404) throw new Error(`${r.status} ${(await r.text()).slice(0, 200)}`);
    return r;
  }
}

// ---------- Google Drive
const G = 'https://www.googleapis.com/drive/v3/files', GU = 'https://www.googleapis.com/upload/drive/v3/files', GS = 'https://www.googleapis.com/auth/drive.file';
let gToken = null, gClient = null;
hear({ pass(t) { if (t.until > (gToken?.until || 0)) gToken = t; }, 'pass?'() { if (gToken?.until > Date.now()) tell('pass', gToken); }, 'pass-'() { gToken = null; } }); // one sign-in serves every window
if (!native) tell('pass?');
const gsi = () => window.google?.accounts?.oauth2 ? Promise.resolve() : new Promise((ok, no) => document.head.append(Object.assign(document.createElement('script'), { src: 'https://accounts.google.com/gsi/client', onload: ok, onerror: () => no(new Error('offline')) })));
async function googleToken(fresh, tapped) {
  if (!fresh && gToken?.until > Date.now()) return gToken.value;
  if (native) {
    const value = await callNative('googleToken', !!tapped, fresh && gToken ? gToken.value : '').catch(e => { throw /signin/.test(e.message) ? new SignIn() : e; });
    gToken = { value, until: Date.now() + 40 * 60000 }; return value;
  }
  // In a browser Google only hands out one-hour passes, and opens its window only after a tap.
  if (!tapped && !navigator.userActivation?.isActive) throw new SignIn();
  await gsi();
  return new Promise((ok, no) => {
    gClient ||= google.accounts.oauth2.initTokenClient({ client_id: googleClientId, scope: GS, callback() {} });
    gClient.callback = r => { if (!r.access_token) return no(new SignIn()); gToken = { value: r.access_token, until: Date.now() + (r.expires_in - 120) * 1000 }; tell('pass', gToken); ok(gToken.value); };
    gClient.error_callback = () => no(new SignIn()); gClient.requestAccessToken({ prompt: '' });
  });
}
export const googleDrive = {
  name: 'Google Drive', ready: () => !!(native || googleClientId),
  signIn: () => googleToken(false, true),
  signOut() { gToken = null; tell('pass-'); set('google-folders', null); },
  async folder(kind) {
    const saved = get('google-folders') || {}; if (saved[kind]) return saved[kind];
    const name = kind === 'pdf' ? 'PDF Reader' : 'App data', parent = kind === 'pdf' ? 'root' : await this.folder('pdf');
    const q = `name='${name}' and mimeType='application/vnd.google-apps.folder' and '${parent}' in parents and trashed=false`;
    let id = (await (await call(googleToken, `${G}?fields=files(id)&orderBy=createdTime&q=${encodeURIComponent(q)}`)).json()).files[0]?.id;
    id ||= (await (await call(googleToken, G + '?fields=id', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name, parents: [parent], mimeType: 'application/vnd.google-apps.folder' }) })).json()).id;
    set('google-folders', { ...get('google-folders'), [kind]: id }); return id;
  },
  async list() {
    const out = {};
    for (const kind of ['pdf', 'data']) {
      const files = []; let page = '', id = await this.folder(kind);
      do {
        const r = await (await call(googleToken, `${G}?pageSize=1000&fields=nextPageToken,files(id,name,size,md5Checksum,mimeType)&q=${encodeURIComponent(`'${id}' in parents and trashed=false`)}${page && '&pageToken=' + page}`)).json();
        if (!r.files) { set('google-folders', null); throw new Error('The folder is gone'); }
        files.push(...r.files.filter(f => f.md5Checksum)); page = r.nextPageToken || '';
      } while (page);
      out[kind] = files.map(f => ({ id: f.id, name: f.name, size: +f.size, tag: f.md5Checksum }));
    }
    return out;
  },
  async read(f) { const r = await call(googleToken, `${G}/${f.id}?alt=media`); if (r.status === 404) throw new Error('This PDF is no longer in Google Drive.'); return r.blob(); },
  async write(kind, name, blob, old) {
    const fields = 'fields=id,name,md5Checksum';
    if (old) { const now = await (await call(googleToken, `${G}/${old.id}?fields=md5Checksum,trashed`)).json(); if (now.md5Checksum !== old.tag) throw new Conflict(); if (now.trashed) old = null; }
    const meta = old ? {} : { name, parents: [await this.folder(kind)] };
    const s = await call(googleToken, `${GU}${old ? '/' + old.id : ''}?uploadType=resumable&${fields}`, { method: old ? 'PATCH' : 'POST', headers: { 'Content-Type': 'application/json', 'X-Upload-Content-Type': blob.type }, body: JSON.stringify(meta) });
    const r = await call(googleToken, s.headers.get('Location'), { method: 'PUT', body: blob }), j = await r.json(); return { id: j.id, name: j.name, tag: j.md5Checksum };
  },
  remove: f => call(googleToken, `${G}/${f.id}`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: '{"trashed":true}' }), // to the bin, not gone for good
};
