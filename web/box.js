// Small settings on this device. The browser shares this space between every
// app on the same address, so each name starts with this app's own.
const P = 'pdf-reader:';
export const box = {
  get: k => { try { return localStorage.getItem(P + k); } catch { return null; } },
  set: (k, v) => localStorage.setItem(P + k, v),
  del: k => { try { localStorage.removeItem(P + k); } catch {} },
};
// Up to version 2.1.0 the names had no prefix. Bring over what is clearly this app's.
const json = v => { try { return JSON.parse(v); } catch { return null; } };
const OURS = {
  prefs: v => { const o = json(v); return !!o && 'penSeen' in o && 'light' in o; }, drive: v => v === 'google', 'google-folders': v => { const o = json(v); return !!o && ('pdf' in o || 'data' in o); },
  signatures: v => { const l = json(v); return Array.isArray(l) && l.every(x => x && x.w && x.h && (x.v || x.img)); }, certificate: v => { const c = json(v); return !!c && !!c.b64 && 'issuer' in c; },
};
try {
  if (!box.get('moved')) {
    for (const [k, ours] of Object.entries(OURS)) { const v = localStorage.getItem(k); if (v != null && ours(v)) { if (box.get(k) == null) box.set(k, v); localStorage.removeItem(k); } }
    box.set('moved', '1');
  }
} catch {}
