// Keeps the whole app on the device so it opens without a connection.
importScripts('version.js');
const CACHE = 'app-' + self.APP_VERSION;
const FILES = ['./', 'index.html', 'style.css', 'app.js', 'store.js', 'export.js', 'shapes.js', 'text.js', 'toc.js', 'sign.js', 'certify.js', 'backup.js', 'drive.js', 'providers.js', 'config.js', 'version.js',
  'manifest.webmanifest', 'icons/192.png', 'icons/512.png', 'fonts/atkinson-hyperlegible-next-latin-wght-normal.woff2', 'fonts/atkinson-hyperlegible-next-latin-ext-wght-normal.woff2',
  'lib/pdf.js', 'lib/pdf.worker.js', 'lib/pdf-lib.min.js', 'lib/forge.min.js', 'lib/data.json', 'lib/wasm/jbig2_nowasm_fallback.js', 'lib/wasm/openjpeg_nowasm_fallback.js'];
self.addEventListener('install', e => e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES.map(f => new Request(f, { cache: 'reload' }))))));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith('app-') && k !== CACHE).map(k => caches.delete(k)))).then(() => clients.claim())));
self.addEventListener('message', e => { if (e.data === 'update') self.skipWaiting(); });
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin) return;
  e.respondWith(caches.open(CACHE).then(c => c.match(e.request, { ignoreSearch: true })).then(r => r || fetch(e.request)));
});
