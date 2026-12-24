// Everything she saves lives in this browser's IndexedDB.
import { cleanRoom } from './room/look.js';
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
export const putAll = (list) => tx('items', 'readwrite', (t) => { for (const i of list) t.objectStore('items').put(i); });
// A new entry, with everything that isn't said left empty.
export const fresh = (i) => ({ id: crypto.randomUUID(), figId: null, name: '', brand: 'smiski', qty: 1, paid: null, value: null, date: '', note: '', added: Date.now(), thumb: null, ...i });
export const del = (id) => tx(['items', 'photos'], 'readwrite', (t) => { t.objectStore('items').delete(id); t.objectStore('photos').delete(id); });
export const dropPhoto = (id) => tx('photos', 'readwrite', (t) => { t.objectStore('photos').delete(id); });
export const getKV = (k, d) => tx('kv', 'readonly', (t) => t.objectStore('kv').get(k)).then((v) => (v instanceof IDBRequest || v === undefined ? d : v));
export const setKV = (k, v) => tx('kv', 'readwrite', (t) => { t.objectStore('kv').put(v, k); });

export async function dump() {
  const items = await all(), photos = {};
  for (const i of items) { const p = await photo(i.id); if (p) photos[i.id] = p; }
  return { app: 'shelfie', version: 1, saved: new Date().toISOString(), items, photos, wishlist: await getKV('wishlist', []), history: await getKV('history', []), figHist: await getKV('figHist', {}), profile: { ...cleanProfile(await getKV('profile', null)), handle: '' }, pics: cleanPics(await getKV('pics', null)), room: cleanRoom(await getKV('room', null)), pet: await getKV('pet', null), records: await getKV('records', null) };
}
export const wipe = () => tx(['items', 'photos', 'kv'], 'readwrite', (t) => { for (const n of ['items', 'photos', 'kv']) t.objectStore(n).clear(); });
export const wishes = (l) => (Array.isArray(l) ? l : []).filter(isFig);
export const isPic = (s) => typeof s === 'string' && /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(s);
const isDay = (s) => typeof s === 'string' && /^\d{4}-\d\d-\d\d$/.test(s) && !Number.isNaN(Date.parse(s));
const isId = (s) => typeof s === 'string' && /^[\w-]{1,64}$/.test(s) && s !== '__proto__';
const isFig = (s) => typeof s === 'string' && /^s[am]-[a-z0-9-]{1,120}$/.test(s);
const num = (v) => (Number.isFinite(v) && v >= 0 ? v : null);
// Someone's own labels for a figure. No doubles, whatever the capitals.
export const TAGS = 8;
export const cleanTags = (l) => { const seen = new Set(); return (Array.isArray(l) ? l : []).filter((t) => typeof t === 'string').map((t) => t.replace(/[#\s]+/g, ' ').trim().slice(0, 24).trim()).filter((t) => t && !seen.has(t.toLowerCase()) && seen.add(t.toLowerCase())).slice(0, TAGS); };
// Everything arriving from a file or the account goes through here.
export const clean = (list) => list.filter((i) => i && isId(i.id)).map((i) => ({
  id: i.id, figId: isFig(i.figId) ? i.figId : null, name: String(i.name || '').slice(0, 80), brand: i.brand === 'sonny' ? 'sonny' : 'smiski',
  qty: Math.min(99, Math.max(1, Math.round(i.qty) || 1)), paid: num(i.paid), value: num(i.value), date: isDay(i.date) ? i.date : '', note: String(i.note || '').slice(0, 500),
  added: num(i.added) || Date.now(), thumb: isPic(i.thumb) && i.thumb.length < 3e5 ? i.thumb : null, photoAt: num(i.photoAt) || (i.thumb ? 1 : 0), stock: i.stock === true, trade: i.trade === true, ...(cleanTags(i.tags).length && { tags: cleanTags(i.tags) }) }));
export function joinHistory(...lists) {
  const days = new Map();
  for (const l of lists) for (const h of Array.isArray(l) ? l : []) if (isDay(h?.d) && Number.isFinite(h.v)) days.set(h.d, { d: h.d, v: h.v });
  // While a price stays the same, its first and last day say it all. The days in between are drawn again when shown.
  return [...days.values()].sort((x, y) => (x.d < y.d ? -1 : 1)).filter((h, i, l) => h.v !== l[i - 1]?.v || h.v !== l[i + 1]?.v);
}
// My history and the saved one. Two devices can have noted a different price for the same day. For past days the saved one
// counts, so they end up the same instead of correcting each other forever. Today, the device that is open knows best.
export const meet = (mine = [], saved = [], now = new Date(Date.now() - new Date().getTimezoneOffset() * 6e4).toISOString().slice(0, 10)) => joinHistory(mine, saved, mine.filter((h) => h.d >= now));
const dayAfter = (d, n) => new Date(Date.parse(d) + n * 864e5).toISOString().slice(0, 10);
// Adds today's price. A price that didn't change adds nothing, so there is nothing new to save online either.
export function noted(list, d, v) {
  const old = list.filter((h) => h.d < d), last = old.at(-1), had = list.some((h) => h.d === d), late = list.filter((h) => h.d > d);
  if (!last || (last.v === v && !had)) return joinHistory(last ? list : [...late, { d, v }]);
  return joinHistory(old, last.v !== v && last.d < dayAfter(d, -1) ? [{ d: dayAfter(d, -1), v: last.v }] : [], late, [{ d, v }]);
}
// Every day of a price history up to today, for the graph.
export function daily(list, d, v) {
  const l = v == null || list.at(-1)?.d >= d ? list : noted([...list, { d, v }], d, v);
  return l.flatMap((h, i) => { const out = [h]; if (l[i + 1]?.v === h.v) for (let t = dayAfter(h.d, 1); t < l[i + 1].d && out.length < 365; t = dayAfter(t, 1)) out.push({ d: t, v: h.v }); return out; });
}
export const isAvatar = (s) => typeof s === 'string' && /^a([1-9]|1\d|2[0-4])$/.test(s); // the ready-made profile pictures
export const THEMES = { '': 'Classic', wood: 'Wood', cloud: 'Clouds', candy: 'Candy shop', marble: 'Marble', garden: 'Garden', neon: 'Neon', space: 'Space', blossom: 'Blossom', spooky: 'Halloween', snowy: 'Christmas', beach: 'Beach', sunset: 'Sunset', berry: 'Strawberry', cafe: 'Café', forest: 'Forest', rainbow: 'Rainbow', library: 'Library', aurora: 'Aurora', ocean: 'Ocean', picnic: 'Picnic', bubble: 'Bubble bath', matcha: 'Matcha', arcade: 'Arcade', lemon: 'Lemon', cabin: 'Cabin', moon: 'Moonlight', gold: 'Golden' };
export const BANNERS = { b1: 'Blush', b2: 'Meadow', b3: 'Night sky', b4: 'Sunset', b5: 'Clouds', b6: 'Candy', b7: 'Dusk', b8: 'Ocean', b9: 'Polka dots', b10: 'Wildflowers', b11: 'Fireflies', b12: 'Gingham', b13: 'Northern lights', b14: 'Lavender', b15: 'Rainbow', b16: 'Retro waves', b17: 'Cherry blossom', b18: 'Halloween', b19: 'Winter lights', b20: 'Autumn leaves', b21: 'Beach day', b22: 'Rainy day', b23: 'City lights', b24: 'Strawberries', b25: 'Outer space', b26: 'Mushroom forest', b27: 'Ice cream', b28: 'Star shower', b29: 'Balloons', b30: 'Koi pond', b31: 'Sunflowers', b32: 'Cozy shelf' };
export const isBanner = (b) => typeof b === 'string' && Object.hasOwn(BANNERS, b);
export const isTheme = (t) => typeof t === 'string' && Object.hasOwn(THEMES, t);
// A month and day, like 04-27, that really exists.
export const isBday = (s) => { if (typeof s !== 'string' || !/^\d\d-\d\d$/.test(s)) return false; const d = new Date(`2024-${s}T00:00Z`); return !Number.isNaN(+d) && d.toISOString().slice(5, 10) === s; };
// Favorites are a plain list, plus which of the six spots each one stands on. Without that, they simply start at the first spot.
export const SPOTS = 6;
export const layOut = (p, ok = () => true) => { const l = Array(SPOTS).fill(''), s = goodSlots(p.favs, p.slots) ? p.slots : p.favs.map((_, i) => i); p.favs.slice(0, SPOTS).forEach((id, i) => { if (ok(id)) l[s[i]] = id; }); return l; };
export const fromSpots = (l) => { const seen = new Set(), at = (Array.isArray(l) ? l : []).slice(0, SPOTS).map((id) => (isFig(id) && !seen.has(id) && seen.add(id) ? id : '')); return { favs: at.filter(Boolean), slots: at.flatMap((id, i) => (id ? [i] : [])) }; };
const goodSlots = (favs, s) => Array.isArray(s) && s.length === favs.length && s.every((n, i) => Number.isInteger(n) && n >= 0 && n < SPOTS && (!i || n > s[i - 1]));
// The way it is stored online: empty spots are empty text, which older versions of the app just skip.
export const spotText = (l) => JSON.stringify(l.slice(0, l.reduce((n, id, i) => (id ? i + 1 : n), 0)));
const favsOf = (p) => { const favs = [...new Set(wishes(p?.favs))].slice(0, SPOTS); return { favs, slots: goodSlots(favs, p?.slots) ? [...p.slots] : favs.map((_, i) => i) }; };
export const cleanProfile = (p) => ({ name: String(p?.name || '').slice(0, 30), handle: typeof p?.handle === 'string' && /^[a-z0-9_]{3,20}$/.test(p.handle) ? p.handle : '', avatar: isFig(p?.avatar) || isAvatar(p?.avatar) || p?.avatar === 'photo' ? p.avatar : '', bio: String(p?.bio || '').replace(/\s+/g, ' ').slice(0, 160), banner: isBanner(p?.banner) || p?.banner === 'photo' ? p.banner : '', pics: Math.round(num(p?.pics) || 0), extras: p?.extras === true, ...favsOf(p), showShelf: p?.showShelf !== false, showWish: p?.showWish !== false, showFeed: p?.showFeed !== false, bday: isBday(p?.bday) ? p.bday : '', theme: isTheme(p?.theme) ? p.theme : '', updated: num(p?.updated) || 0 });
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
  await setKV('profile', { ...p, name: p.name || was.name, bio: p.bio || was.bio, avatar: p.avatar || was.avatar, banner: p.banner || was.banner, bday: p.bday || was.bday, theme: p.theme || was.theme, ...(p.favs.length ? {} : { favs: was.favs, slots: was.slots }), ...(use && { pics: v }), updated: v });
  const room = cleanRoom(b.room), now = cleanRoom(await getKV('room', null)); if (room.updated && !now.updated) await setKV('room', { ...room, shown: false, updated: v });
  if (b.pet && !(await getKV('pet', null))?.v) await setKV('pet', { ...b.pet, open: false, out: null }); // cleaned when it is read. Visits need a new yes
  await setKV('history', joinHistory(b.history, await getKV('history', [])));
  const fh = await getKV('figHist', {}); for (const i of items) fh[i.id] = joinHistory(b.figHist?.[i.id], fh[i.id]);
  await setKV('figHist', fh);
  return items.length;
}
