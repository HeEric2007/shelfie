// Pages and prices: network first, saved copy when offline. Big scanner files: saved copy first.
const PAGES = 'pages-v2', BIG = 'scanner-v4';
self.addEventListener('install', (e) => { self.skipWaiting(); e.waitUntil(caches.open(PAGES).then((c) => c.addAll(['./', 'app.css', 'js/look.js', 'js/app.js', 'js/db.js', 'js/sync.js', 'js/social.js', 'js/account-config.js', 'js/pricing.js', 'js/scan.js', 'js/scan-worker.js', 'js/mascot.js', 'js/confetti.js', 'js/reorder.js', ...['index', 'core', 'feed', 'trade', 'gift', 'compare', 'unbox', 'badge', 'note', 'birthday', 'taste', 'group'].map((f) => `js/friends/${f}.js`), 'manifest.webmanifest', 'privacy.html', 'icons/icon-180.png', 'data/catalog.json', 'vendor/three-lite.js'].map((f) => new Request(f, { cache: 'reload' }))))); });
// Other sites on the same github.io address share this storage, so only Shelfie's own old copies are cleared.
self.addEventListener('activate', (e) => e.waitUntil(caches.keys().then((k) => Promise.all(k.filter((x) => /^(pages|scanner)-v\d+$/.test(x) && x !== PAGES && x !== BIG).map((x) => caches.delete(x)))).then(() => self.clients.claim())));
self.addEventListener('fetch', (e) => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin) return;
  const big = /\/vendor\/(ort|figures-)|\/img\//.test(u.pathname);
  e.respondWith((async () => {
    const c = await caches.open(big ? BIG : PAGES);
    if (big) { const hit = await c.match(e.request); if (hit) return hit; }
    try {
      // no-cache asks the site whether the file changed, so an update is never mixed with old files.
      const r = await fetch(e.request, big ? {} : { cache: 'no-cache' });
      if (r.ok) e.waitUntil(c.put(e.request, r.clone()).catch(() => {}));
      return r;
    } catch (err) {
      const hit = await c.match(e.request, { ignoreSearch: true }) || (e.request.mode === 'navigate' && await c.match('./'));
      if (hit) return hit; throw err;
    }
  })());
});
