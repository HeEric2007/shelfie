// Everything about the pet that is remembered: who it is, how close you are, what it wears, where it lives and its diary.
// Friendship only ever goes up. Nothing bad happens to a pet that is left alone for a while.
import * as db from '../db.js';
import { app, uid } from '../friends/core.js';
import { user, store, doc, read } from '../sync.js';
import { commit, put } from '../social.js';
import { PLACES, SNACKS, STARTERS, TOYS, TRICKS, isWear } from './wear.js';

export const NAME = 16, DAY = 864e5, AWAY = 4 * 36e5, FULL = 5;
const LEVELS = [0, 10, 30, 60, 100, 150, 210, 280, 360, 450], TITLES = ['New friends', 'Warming up', 'Pals', 'Good friends', 'Close friends', 'Great friends', 'Best friends', 'Partners', 'Inseparable', 'Family'];
const BONDS = 80, LOG = 100, KINDS = ['met', 'lvl', 'fav', 'set', 'found', 'visit', 'guest', 'day'];
const isFig = (v) => typeof v === 'string' && /^s[am]-[a-z0-9-]{1,120}$/.test(v), num = (n, max = 1e6) => (Number.isFinite(n) && n > 0 ? Math.min(max, Math.round(n)) : 0), time = (t) => Math.min(num(t, 1e15), Date.now());
export const tidyName = (s, n = NAME) => String(s ?? '').replace(/\s+/g, ' ').trim().slice(0, n);
export const cleanLook = (w) => ['h', 'f', 'n'].map((slot, i) => (isWear(w?.[i], slot) ? w[i] : ''));
const cleanBond = (b) => ({ p: num(b?.p), s: time(b?.s), n: tidyName(b?.n), k: b?.k === true, w: cleanLook(b?.w) });
export function clean(p) {
  const v = isFig(p?.v) ? p.v : '', bonds = {};
  for (const [id, b] of Object.entries(p?.bonds && typeof p.bonds === 'object' ? p.bonds : {}).slice(0, BONDS)) if (isFig(id)) bonds[id] = cleanBond(b);
  if (v) bonds[v] ??= cleanBond({ s: p.since, n: p.name }); // from before friendship was counted
  const o = p?.out;
  return { v, auto: p?.auto === true, at: time(p?.at), bonds, pal: isFig(p?.pal) && p.pal !== v ? p.pal : '', place: Object.hasOwn(PLACES, p?.place) ? p.place : '', toy: Object.hasOwn(TOYS, p?.toy) ? p.toy : '', hide: p?.hide !== false, open: p?.open === true,
    treats: num(p?.treats), seen: num(p?.seen), guests: num(p?.guests), day: { d: /^\d{4}-\d\d-\d\d$/.test(p?.day?.d) ? p.day.d : '', hi: p?.day?.hi === true, eat: num(p?.day?.eat, 999) },
    log: (Array.isArray(p?.log) ? p.log : []).filter((e) => KINDS.includes(e?.k)).map((e) => ({ t: time(e.t), k: e.k, v: isFig(e.v) ? e.v : '', x: tidyName(e.x, 60) })).sort((a, b) => b.t - a.t).slice(0, LOG),
    out: typeof o?.to === 'string' && /^[A-Za-z0-9]{1,128}$/.test(o.to) ? { to: o.to, name: tidyName(o.name, 30), t: time(o.t), home: o.home === true } : null };
}
let me = clean(null);
export const load = async () => { me = clean(await db.getKV('pet', null)); settle(); };
export const now = () => me;
export const reset = () => { me = clean(null); K.at = K.sent = 0; clearTimeout(K.timer); };

// What two devices know, put together. The newest choice wins; friendship, counts and the diary only add up.
export function join(a, b) {
  const rank = (p) => (p.v ? 2 - p.auto : 0), [n, o] = (rank(a) - rank(b) || a.at - b.at) >= 0 ? [a, b] : [b, a], bonds = {}; // a pet someone picked beats one that moved in by itself
  for (const id of new Set([...Object.keys(n.bonds), ...Object.keys(o.bonds)])) { const x = n.bonds[id], y = o.bonds[id]; bonds[id] = x && y ? { ...x, p: Math.max(x.p, y.p), s: Math.min(x.s || y.s, y.s || x.s), k: x.k || y.k } : x || y; }
  const log = new Map([...n.log, ...o.log].map((e) => [`${e.k} ${e.v} ${e.x} ${['found', 'visit', 'guest'].includes(e.k) ? e.t : ''}`, e]));
  return clean({ ...n, bonds, log: [...log.values()], treats: Math.max(n.treats, o.treats), seen: Math.max(n.seen, o.seen), guests: Math.max(n.guests, o.guests), day: n.day.d === o.day.d ? { d: n.day.d, hi: n.day.hi || o.day.hi, eat: Math.max(n.day.eat, o.day.eat) } : n.day.d > o.day.d ? n.day : o.day });
}
// Everyone has a pet. Without one, or when the figure left the collection, a starter moves in until another is picked.
export function settle() {
  if (is() || !app.figOf?.size) return; const v = Object.keys(STARTERS).find((id) => id.startsWith(app.cat === 'sonny' ? 'sa-' : 'sm-') && app.figOf.get(id)?.img); if (!v) return;
  me = clean({ ...me, v, auto: true, pal: me.pal === v ? '' : me.pal, bonds: { ...me.bonds, [v]: me.bonds[v] || { s: Date.now(), n: STARTERS[v] } } }); db.setKV('pet', me).catch(() => {});
}
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
export async function meet(p) {
  const other = clean(p); if (!other.at) return false;
  const next = join(me, other); if (same(next, me)) return false;
  const looks = next.v !== me.v || next.at !== me.at && !same([next.pal, next.place, next.toy, next.bonds[next.v]?.w], [me.pal, me.place, me.toy, me.bonds[me.v]?.w]);
  me = next; await db.setKV('pet', me); settle(); return looks;
}
// slow: small things, like a treat, wait a little and travel together.
export async function save(o, slow) { me = clean({ ...me, ...o, at: Math.max(Date.now(), me.at + 1) }); await db.setKV('pet', me); later(slow ? 2e4 : 3e3); }

/* ---- who it is ---- */
export const is = () => (me.v && app.figOf.get(me.v)?.img && (app.owned(me.v) || Object.hasOwn(STARTERS, me.v)) ? me.v : '');
export const pal = () => (me.pal && me.pal !== me.v && app.figOf.get(me.pal)?.img && app.owned(me.pal) ? me.pal : '');
export const bond = (v = me.v) => me.bonds[v] || cleanBond(null);
export const callName = (v = me.v) => bond(v).n || app.figOf.get(v)?.name || 'Your pet';
export const days = (v = me.v) => { const a = new Date(bond(v).s || Date.now()), b = new Date(); return Math.max(1, Math.round((new Date(b.getFullYear(), b.getMonth(), b.getDate()) - new Date(a.getFullYear(), a.getMonth(), a.getDate())) / DAY) + 1); };
export const levelOf = (p) => LEVELS.findLastIndex((n) => p >= n) + 1;
export const level = (v = me.v) => levelOf(bond(v).p);
export const title = (n) => TITLES[n - 1];
export const steps = () => { const p = bond().p, n = levelOf(p), a = LEVELS[n - 1], b = LEVELS[n]; return { n, title: title(n), part: b ? (p - a) / (b - a) : 1, left: b ? b - p : 0 }; };
export const top = () => Math.max(1, ...Object.values(me.bonds).map((b) => levelOf(b.p)));
export const tricks = (n = level()) => Object.keys(TRICKS).filter((k) => TRICKS[k][1] <= n);
// Away visiting a friend.
export const away = () => (me.out && !me.out.home && Date.now() - me.out.t < AWAY ? me.out : null);
export const stats = () => ({ treats: me.treats, seen: me.seen, guests: me.guests, level: top(), days: Math.max(me.v ? days() : 0, ...me.log.filter((e) => e.k === 'day').map((e) => Number(e.x) || 0)) });
export async function choose(v, name) {
  const first = !me.bonds[v], b = { ...bond(v), s: bond(v).s || Date.now(), n: tidyName(name) }, bonds = { [v]: b, ...Object.fromEntries(Object.entries(me.bonds).filter(([id]) => id !== v).slice(0, BONDS - 1)) };
  await save({ v, auto: false, bonds, pal: me.pal === v ? '' : me.pal, log: first ? [{ t: Date.now(), k: 'met', v }, ...me.log] : me.log });
}
export const wear = (slot, k) => { const w = [...bond().w], i = 'hfn'.indexOf(slot); w[i] = w[i] === k ? '' : k; return save({ bonds: { ...me.bonds, [me.v]: { ...bond(), w } } }); };
export const note = (k, x = '', v = me.v) => ({ t: Date.now(), k, v, x });

/* ---- growing closer ---- */
let grew = () => {}; // told about a new level
export const ongrow = (f) => { grew = f; };
const today = () => (me.day.d === app.today() ? me.day : { d: app.today(), hi: false, eat: 0 });
async function gain(n, more = {}, logs = []) {
  const v = me.v; if (!v) return; const was = level(), b = { ...bond(), p: bond().p + n, ...more.bond }, lvl = levelOf(b.p), d = days(), miles = [7, 30, 100, 200, 365, 500, 730, 1000].filter((x) => d >= x && !me.log.some((e) => e.k === 'day' && e.v === v && e.x === String(x))).slice(-1);
  delete more.bond; await save({ ...more, bonds: { ...me.bonds, [v]: b }, log: [...(lvl > was ? [note('lvl', String(lvl))] : []), ...miles.map((x) => note('day', String(x))), ...logs, ...me.log] }, true);
  if (lvl > was) grew(lvl);
}
export const hello = () => (today().hi ? null : gain(3, { day: { ...today(), hi: true } }));
export const favorite = (v = me.v) => { let h = 7; for (const c of v) h = (h * 31 + c.charCodeAt(0)) >>> 0; return Object.keys(SNACKS)[h % Object.keys(SNACKS).length]; };
export const full = () => today().eat >= FULL;
export async function treat(k) {
  const day = today(), loved = favorite() === k, news = loved && !bond().k;
  await gain(day.eat >= FULL ? 0 : loved ? 3 : 2, { treats: me.treats + 1, day: { ...day, eat: day.eat + 1 }, bond: { k: bond().k || loved } }, news ? [note('fav', SNACKS[k].toLowerCase())] : []);
  return { loved, news };
}
export const found = () => gain(5, { seen: me.seen + 1 }, [note('found')]);
export const added = (set, n = 1) => (is() ? gain(2 * n + (set ? 3 : 0), {}, set ? [note('set', set)] : []) : null);
export const cameBack = (name, snack) => gain(5, { treats: me.treats + (snack ? 1 : 0) }, [note('visit', name)]);
export const hosted = (name) => save({ guests: me.guests + 1, log: [note('guest', name), ...me.log] });

/* ---- keeping it online ---- */
// It has a private spot of its own next to the collection, so only this account can read it. It is marked like a removed figure,
// which every version of the app skips.
const K = { at: 0, sent: 0, timer: 0 }, spot = () => doc(`users/${uid()}/items/pet-home`), member = () => user()?.member;
function later(ms, next = 2e4) { if (!member()) return; clearTimeout(K.timer); K.timer = setTimeout(() => sync(true).catch(() => later(next, Math.min(next * 2, 6e5))), ms); }
let busy = null;
export function sync(soon) { if (busy && soon) return busy.catch(() => {}).then(() => sync(true)); return busy ??= once(soon).finally(() => { busy = null; }); }
async function once(soon) {
  if (!member() || !soon && Date.now() - K.at < 3e5) return false; let looks = false;
  const d = await store(spot()), f = d && read(d); K.at = Date.now(); K.sent = f ? Number(f.updated) || 0 : 0;
  if (f?.data) { let p = null; try { p = JSON.parse(f.data); } catch { /* unreadable, so mine stays */ } if (p) { looks = await meet(p); if (!same(me, clean(p)) && me.at <= K.sent) me = { ...me, at: K.sent + 1 }; } }
  if (me.at > K.sent) { const at = me.at; await commit([put(`users/${uid()}/items/pet-home`, { data: JSON.stringify(me), hist: '', updated: at, deleted: true })]); K.sent = at; if (me.at > at) later(3e3); }
  return looks;
}
document.addEventListener('visibilitychange', () => { if (document.hidden && K.at && me.at > K.sent) sync(true).catch(() => {}); });
