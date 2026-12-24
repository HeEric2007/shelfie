// The app itself opens from the saved copy, so a weak signal never holds it up. Prices: network first, saved copy if that is slow.
// Pictures and big scanner files: saved copy first.
const LIST = ['', 'app.css', 'js/look.js', 'js/app.js', 'js/db.js', 'js/sync.js', 'js/social.js', 'js/account-config.js', 'js/pricing.js', 'js/scan.js', 'js/scan-worker.js', 'js/customize.js', 'js/confetti.js', 'js/reorder.js', 'js/howto.js', 'js/player.js', 'js/pick.js', 'js/pop.js', 'js/pull.js', 'js/several.js', 'js/movers.js', 'js/records.js', 'js/watch.js', 'js/sold.js', 'js/odds.js', 'js/store.js', 'js/pulls.js', 'js/tags.js', 'js/wanted.js', 'js/shelves.js', 'js/calendar.js', ...['index', 'state', 'scene', 'wear', 'visit', 'page'].map((f) => `js/pet/${f}.js`), 'js/room/look.js', 'js/room/handle.js', 'js/room/room.js', 'js/room/paint.js', 'js/room/share.js', 'js/room/send.js', 'js/room/booth.js', 'js/room/shots.js', 'js/room/camera.js', ...['index', 'core', 'feed', 'trade', 'gift', 'compare', 'badge', 'note', 'birthday', 'taste', 'group', 'room', 'goal', 'pickset', 'wall', 'sticker', 'talk', 'day', 'swap'].map((f) => `js/friends/${f}.js`), 'manifest.webmanifest', 'privacy.html', 'icons/icon-180.png', 'data/catalog.json'];
// tools/stamp.mjs fills this in when the site is published: a fingerprint of every file above, so any change makes a new version.
const STAMP = null;
const PAGES = `pages-${STAMP ? STAMP.id : 'local'}`, LIVE = 'pages-live', BIG = 'scanner-v4', SLOW = 2500;
const here = (f) => new URL(f || './', self.registration.scope).href;
const hash = async (r) => [...new Uint8Array(await crypto.subtle.digest('SHA-256', await r.arrayBuffer()))].map((b) => b.toString(16).padStart(2, '0')).join('');

// Files that did not change are copied from the last version. A file that does not match its fingerprint stops the update,
// so old and new files are never mixed. The phone keeps the version it has and tries again next time.
async function install() {
  const old = await Promise.all((await caches.keys()).filter((k) => /^pages-/.test(k) && k !== LIVE).map((k) => caches.open(k)));
  const got = await Promise.all(LIST.map(async (f) => {
    const want = STAMP?.files[f];
    if (want) for (const c of old) { const r = await c.match(here(f)); if (r && await hash(r.clone()) === want) return [f, r]; }
    const r = await fetch(new Request(here(f), { cache: 'reload' }));
    if (!r.ok || (want && await hash(r.clone()) !== want)) throw new Error(`${f || 'index.html'} is not ready yet`);
    return [f, r];
  }));
  const c = await caches.open(PAGES); await Promise.all(got.map(([f, r]) => c.put(here(f), r)));
}
self.addEventListener('install', (e) => e.waitUntil(install().then(() => self.skipWaiting())));
// Other sites on the same github.io address share this storage, so only Shelfie's own old copies are cleared.
self.addEventListener('activate', (e) => e.waitUntil(caches.keys().then((k) => Promise.all(k.filter((x) => /^(pages|scanner)-(v\d+|local|[0-9a-f]{12})$/.test(x) && x !== PAGES && x !== BIG).map((x) => caches.delete(x)))).then(() => caches.open(BIG)).then((c) => c.delete(here('vendor/figures-v1.onnx'))).then(() => self.clients.claim()))); // that one was replaced by v3

// A redone picture has a new ?number, and takes the place of the old one.
const keep = async (e, name, opts) => {
  const r = await fetch(e.request, opts);
  if (r.ok) { const copy = r.clone(); e.waitUntil(caches.open(name).then(async (c) => { if (name === BIG) await c.delete(e.request, { ignoreSearch: true }); return c.put(e.request, copy); }).catch(() => {})); }
  return r;
};
async function answer(e, u) {
  if (/\/vendor\/(ort|figures-)|\/img\//.test(u.pathname)) return await (await caches.open(BIG)).match(e.request) || keep(e, BIG);
  const path = u.origin + u.pathname.replace(/\/index\.html$/, '/'), mine = LIST.some((f) => here(f) === path), pages = await caches.open(PAGES);
  if (STAMP && mine) { const hit = await pages.match(path); if (hit) return hit; }
  // no-cache asks the site whether the file changed.
  const name = mine ? PAGES : LIVE, fresh = keep(e, name, { cache: 'no-cache' });
  const hit = await (await caches.open(name)).match(e.request, { ignoreSearch: true }) || (e.request.mode === 'navigate' && await pages.match(here('')));
  if (!hit) return fresh;
  e.waitUntil(fresh.catch(() => {}));
  return Promise.race([fresh.catch(() => hit), new Promise((ok) => setTimeout(ok, SLOW, hit))]);
}
self.addEventListener('fetch', (e) => {
  const u = new URL(e.request.url);
  // The tutorial video streams straight from the site: it is big, and players ask for it in pieces.
  if (e.request.method === 'GET' && u.origin === location.origin && !/\/video\//.test(u.pathname) && u.href.startsWith(self.registration.scope)) e.respondWith(answer(e, u));
});
