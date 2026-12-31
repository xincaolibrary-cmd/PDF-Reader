// Keeps the whole app on the device so it opens without a connection.
importScripts('version.js');
const CACHE = 'pdf-reader-' + self.APP_VERSION, HOME = new URL('./', location.href).href;
const FILES = ['./', 'index.html', 'style.css', 'app.js', 'store.js', 'box.js', 'windows.js', 'export.js', 'shapes.js', 'text.js', 'toc.js', 'ai.js', 'sign.js', 'certify.js', 'backup.js', 'drive.js', 'providers.js', 'config.js', 'version.js',
  'manifest.webmanifest', 'icons/192.png', 'icons/512.png', 'fonts/atkinson-hyperlegible-next-latin-wght-normal.woff2', 'fonts/atkinson-hyperlegible-next-latin-ext-wght-normal.woff2',
  'lib/pdf.js', 'lib/pdf.worker.js', 'lib/pdf-lib.min.js', 'lib/forge.min.js', 'lib/data.json', 'lib/wasm/jbig2_nowasm_fallback.js', 'lib/wasm/openjpeg_nowasm_fallback.js'];
self.addEventListener('install', e => e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES.map(f => new Request(f, { cache: 'reload' }))))));
// Other apps can live on the same github.io address, so only this app's own files are ever cleared.
async function tidy() {
  for (const k of await caches.keys()) {
    if (k === CACHE) continue; if (k.startsWith('pdf-reader-')) { await caches.delete(k); continue; }
    if (!/^app-\d+\.\d+\.\d+$/.test(k)) continue; // the name used up to version 2.1.0
    const c = await caches.open(k), all = await c.keys(), mine = all.filter(r => r.url.startsWith(HOME));
    if (mine.length && mine.length === all.length) await caches.delete(k); else for (const r of mine) await c.delete(r);
  }
}
self.addEventListener('activate', e => e.waitUntil(tidy().then(() => clients.claim())));
self.addEventListener('message', e => { if (e.data === 'update') self.skipWaiting(); });
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin) return;
  e.respondWith(caches.open(CACHE).then(c => c.match(e.request, { ignoreSearch: true })).then(r => r || fetch(e.request)));
});
