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
export const dropPhoto = (id) => tx('photos', 'readwrite', (t) => { t.objectStore('photos').delete(id); });
export const getKV = (k, d) => tx('kv', 'readonly', (t) => t.objectStore('kv').get(k)).then((v) => (v instanceof IDBRequest || v === undefined ? d : v));
export const setKV = (k, v) => tx('kv', 'readwrite', (t) => { t.objectStore('kv').put(v, k); });

export async function dump() {
  const items = await all(), photos = {};
  for (const i of items) { const p = await photo(i.id); if (p) photos[i.id] = p; }
  return { app: 'shelfie', version: 1, saved: new Date().toISOString(), items, photos, wishlist: await getKV('wishlist', []), history: await getKV('history', []), figHist: await getKV('figHist', {}), profile: { ...cleanProfile(await getKV('profile', null)), handle: '' }, pics: cleanPics(await getKV('pics', null)) };
}
export const wipe = () => tx(['items', 'photos', 'kv'], 'readwrite', (t) => { for (const n of ['items', 'photos', 'kv']) t.objectStore(n).clear(); });
export const wishes = (l) => (Array.isArray(l) ? l : []).filter(isFig);
export const isPic = (s) => typeof s === 'string' && /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(s);
const isDay = (s) => typeof s === 'string' && /^\d{4}-\d\d-\d\d$/.test(s) && !Number.isNaN(Date.parse(s));
const isId = (s) => typeof s === 'string' && /^[\w-]{1,64}$/.test(s) && s !== '__proto__';
const isFig = (s) => typeof s === 'string' && /^s[am]-[a-z0-9-]{1,120}$/.test(s);
const num = (v) => (Number.isFinite(v) && v >= 0 ? v : null);
// Everything arriving from a file or the account goes through here.
export const clean = (list) => list.filter((i) => i && isId(i.id)).map((i) => ({
  id: i.id, figId: isFig(i.figId) ? i.figId : null, name: String(i.name || '').slice(0, 80), brand: i.brand === 'sonny' ? 'sonny' : 'smiski',
  qty: Math.min(99, Math.max(1, Math.round(i.qty) || 1)), paid: num(i.paid), value: num(i.value), date: isDay(i.date) ? i.date : '', note: String(i.note || '').slice(0, 500),
  added: num(i.added) || Date.now(), thumb: isPic(i.thumb) && i.thumb.length < 3e5 ? i.thumb : null, photoAt: num(i.photoAt) || (i.thumb ? 1 : 0), stock: i.stock === true, trade: i.trade === true }));
export function joinHistory(...lists) {
  const days = new Map();
  for (const l of lists) for (const h of Array.isArray(l) ? l : []) if (isDay(h?.d) && Number.isFinite(h.v)) days.set(h.d, { d: h.d, v: h.v });
  return [...days.values()].sort((x, y) => (x.d < y.d ? -1 : 1));
}
export const isAvatar = (s) => typeof s === 'string' && /^a([1-9]|1\d|2[0-4])$/.test(s); // the ready-made profile pictures
export const THEMES = { '': 'Classic', wood: 'Wood', cloud: 'Clouds', candy: 'Candy shop', marble: 'Marble', garden: 'Garden', neon: 'Neon', space: 'Space', blossom: 'Blossom', spooky: 'Halloween', snowy: 'Christmas', beach: 'Beach', sunset: 'Sunset', berry: 'Strawberry', cafe: 'Café', forest: 'Forest' };
export const BANNERS = { b1: 'Blush', b2: 'Meadow', b3: 'Night sky', b4: 'Sunset', b5: 'Clouds', b6: 'Candy', b7: 'Dusk', b8: 'Ocean', b9: 'Polka dots', b10: 'Wildflowers', b11: 'Fireflies', b12: 'Gingham', b13: 'Northern lights', b14: 'Lavender', b15: 'Rainbow', b16: 'Retro waves', b17: 'Cherry blossom', b18: 'Halloween', b19: 'Winter lights', b20: 'Autumn leaves', b21: 'Beach day', b22: 'Rainy day', b23: 'City lights', b24: 'Strawberries', b25: 'Outer space', b26: 'Mushroom forest', b27: 'Ice cream', b28: 'Star shower', b29: 'Balloons', b30: 'Koi pond', b31: 'Sunflowers', b32: 'Cozy shelf' };
export const isBanner = (b) => typeof b === 'string' && Object.hasOwn(BANNERS, b);
export const isTheme = (t) => typeof t === 'string' && Object.hasOwn(THEMES, t);
// A month and day, like 04-27, that really exists.
export const isBday = (s) => { if (typeof s !== 'string' || !/^\d\d-\d\d$/.test(s)) return false; const d = new Date(`2024-${s}T00:00Z`); return !Number.isNaN(+d) && d.toISOString().slice(5, 10) === s; };
export const cleanProfile = (p) => ({ name: String(p?.name || '').slice(0, 30), handle: typeof p?.handle === 'string' && /^[a-z0-9_]{3,20}$/.test(p.handle) ? p.handle : '', avatar: isFig(p?.avatar) || isAvatar(p?.avatar) || p?.avatar === 'photo' ? p.avatar : '', bio: String(p?.bio || '').replace(/\s+/g, ' ').slice(0, 160), banner: isBanner(p?.banner) || p?.banner === 'photo' ? p.banner : '', pics: Math.round(num(p?.pics) || 0), extras: p?.extras === true, favs: [...new Set(wishes(p?.favs))].slice(0, 6), showShelf: p?.showShelf !== false, showWish: p?.showWish !== false, showFeed: p?.showFeed !== false, bday: isBday(p?.bday) ? p.bday : '', theme: isTheme(p?.theme) ? p.theme : '', updated: num(p?.updated) || 0 });
// Her own profile picture and banner. Friends' ones come through here too.
export const cleanPics = (p) => ({ v: Math.round(num(p?.v) || 0), photo: isPic(p?.photo) && p.photo.length <= 60000 ? p.photo : '', banner: isPic(p?.banner) && p.banner.length <= 150000 ? p.banner : '' });
export async function restore(b) {
  if (b?.app !== 'shelfie' || !Array.isArray(b.items)) throw new Error('That file is not a Shelfie backup.');
  const items = clean(b.items).map((i) => ({ ...i, updated: Date.now() }));
  // Merges by id, so restoring never removes anything already saved.
  await tx(['items', 'photos'], 'readwrite', (t) => { for (const i of items) { t.objectStore('items').put(i); if (isPic(b.photos?.[i.id])) t.objectStore('photos').put(b.photos[i.id], i.id); } });
  const wish = wishes(b.wishlist);
  await setKV('wishlist', [...new Set([...(await getKV('wishlist', [])), ...wish])]); await setKV('wishAt', Date.now());
  const p = cleanProfile(await getKV('profile', null)), was = cleanProfile(b.profile); // fills in what is missing, never replaces
  const pics = cleanPics(await getKV('pics', null)), old = cleanPics(b.pics), v = Date.now(), use = !pics.v && old.v;
  if (use) await setKV('pics', { ...old, v });
  await setKV('profile', { ...p, name: p.name || was.name, bio: p.bio || was.bio, avatar: p.avatar || was.avatar, banner: p.banner || was.banner, bday: p.bday || was.bday, theme: p.theme || was.theme, favs: p.favs.length ? p.favs : was.favs, ...(use && { pics: v }), updated: v });
  await setKV('history', joinHistory(b.history, await getKV('history', [])));
  const fh = await getKV('figHist', {}); for (const i of items) fh[i.id] = joinHistory(b.figHist?.[i.id], fh[i.id]);
  await setKV('figHist', fh);
  return items.length;
}
