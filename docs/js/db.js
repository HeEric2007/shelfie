// Everything she saves lives in this browser's IndexedDB.
let db;
const open = () => (db ??= new Promise((ok, no) => {
  const r = indexedDB.open('shelfie', 1);
  r.onupgradeneeded = () => { r.result.createObjectStore('items', { keyPath: 'id' }); r.result.createObjectStore('photos'); r.result.createObjectStore('kv'); };
  r.onsuccess = () => ok(r.result);
  r.onerror = () => { db = null; no(r.error); };
}));
async function tx(stores, mode, fn) {
  const t = (await open()).transaction(stores, mode);
  const out = fn(t);
  return new Promise((ok, no) => { t.oncomplete = () => ok(out?.result ?? out); t.onerror = t.onabort = () => no(t.error || new Error('Storage is full or unavailable')); });
}
export const all = () => tx('items', 'readonly', (t) => t.objectStore('items').getAll());
export const photo = (id) => tx('photos', 'readonly', (t) => t.objectStore('photos').get(id)).then((v) => (typeof v === 'string' ? v : null));
export const put = (item, pic) => tx(['items', 'photos'], 'readwrite', (t) => { t.objectStore('items').put(item); if (pic) t.objectStore('photos').put(pic, item.id); });
export const del = (id) => tx(['items', 'photos'], 'readwrite', (t) => { t.objectStore('items').delete(id); t.objectStore('photos').delete(id); });
export const getKV = (k, d) => tx('kv', 'readonly', (t) => t.objectStore('kv').get(k)).then((v) => (v instanceof IDBRequest || v === undefined ? d : v));
export const setKV = (k, v) => tx('kv', 'readwrite', (t) => { t.objectStore('kv').put(v, k); });

export async function dump() {
  const items = await all(), photos = {};
  for (const i of items) { const p = await photo(i.id); if (p) photos[i.id] = p; }
  return { app: 'shelfie', version: 1, saved: new Date().toISOString(), items, photos, wishlist: await getKV('wishlist', []), history: await getKV('history', []), figHist: await getKV('figHist', {}) };
}
const isPic = (s) => typeof s === 'string' && /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(s);
const num = (v) => (Number.isFinite(v) && v >= 0 ? v : null);
export async function restore(b) {
  if (b?.app !== 'shelfie' || !Array.isArray(b.items)) throw new Error('That file is not a Shelfie backup.');
  const items = b.items.filter((i) => i && typeof i.id === 'string').map((i) => ({
    id: i.id, figId: typeof i.figId === 'string' ? i.figId : null, name: String(i.name || '').slice(0, 80), brand: i.brand === 'sonny' ? 'sonny' : 'smiski',
    qty: Math.min(99, Math.max(1, Math.round(i.qty) || 1)), paid: num(i.paid), value: num(i.value), date: /^\d{4}-\d\d-\d\d$/.test(i.date) ? i.date : '', note: String(i.note || '').slice(0, 500),
    added: num(i.added) || Date.now(), thumb: isPic(i.thumb) ? i.thumb : null }));
  // Merges by id, so restoring never removes anything already saved.
  await tx(['items', 'photos'], 'readwrite', (t) => { for (const i of items) { t.objectStore('items').put(i); if (isPic(b.photos?.[i.id])) t.objectStore('photos').put(b.photos[i.id], i.id); } });
  const wish = (Array.isArray(b.wishlist) ? b.wishlist : []).filter((x) => typeof x === 'string');
  await setKV('wishlist', [...new Set([...(await getKV('wishlist', [])), ...wish])]);
  const hist = new Map([...(Array.isArray(b.history) ? b.history : []), ...(await getKV('history', []))].filter((h) => /^\d{4}-\d\d-\d\d$/.test(h?.d) && Number.isFinite(h.v)).map((h) => [h.d, { d: h.d, v: h.v }]));
  await setKV('history', [...hist.values()].sort((x, y) => (x.d < y.d ? -1 : 1)));
  const ok = (l) => (Array.isArray(l) ? l : []).filter((h) => /^\d{4}-\d\d-\d\d$/.test(h?.d) && Number.isFinite(h.v)).map((h) => ({ d: h.d, v: h.v })), fh = await getKV('figHist', {});
  for (const i of items) fh[i.id] = [...new Map([...ok(b.figHist?.[i.id]), ...ok(fh[i.id])].map((h) => [h.d, h])).values()].sort((x, y) => (x.d < y.d ? -1 : 1));
  await setKV('figHist', fh);
  return items.length;
}
