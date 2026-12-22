// Pages and prices: network first, saved copy when offline. Big scanner files: saved copy first.
const PAGES = 'pages-v1', BIG = 'scanner-v1';
self.addEventListener('install', (e) => { self.skipWaiting(); e.waitUntil(caches.open(PAGES).then((c) => c.addAll(['./', 'app.css', 'js/app.js', 'js/db.js', 'js/sync.js', 'js/account-config.js', 'js/pricing.js', 'js/scan.js', 'js/scan-worker.js', 'js/mascot.js', 'js/confetti.js', 'manifest.webmanifest', 'icons/icon-180.png', 'data/catalog.json']))); });
self.addEventListener('activate', (e) => e.waitUntil(caches.keys().then((k) => Promise.all(k.filter((x) => x !== PAGES && x !== BIG).map((x) => caches.delete(x)))).then(() => self.clients.claim())));
self.addEventListener('fetch', (e) => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin) return;
  const big = u.pathname.includes('/vendor/');
  e.respondWith((async () => {
    const c = await caches.open(big ? BIG : PAGES);
    if (big) { const hit = await c.match(e.request); if (hit) return hit; }
    try {
      const r = await fetch(e.request);
      if (r.ok) e.waitUntil(c.put(e.request, r.clone()).catch(() => {}));
      return r;
    } catch (err) {
      const hit = await c.match(e.request, { ignoreSearch: true }) || (e.request.mode === 'navigate' && await c.match('./'));
      if (hit) return hit; throw err;
    }
  })());
});
