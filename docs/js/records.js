// Private lists: prices being watched, figures that were sold or traded away, blind boxes that were opened, the wishes wanted most, and the tags shown on the profile.
// Each entry carries the time it last changed, and the newest one wins, so two devices never undo each other's work.
import * as db from './db.js';
import { user, store, doc, read } from './sync.js';
import { commit, put } from './social.js';

const isFig = (v) => typeof v === 'string' && /^s[am]-[a-z0-9-]{1,120}$/.test(v), isId = (v) => typeof v === 'string' && /^[\w-]{1,64}$/.test(v) && v !== '__proto__', isDay = (v) => typeof v === 'string' && /^\d{4}-\d\d-\d\d$/.test(v) && !Number.isNaN(Date.parse(v));
const cash = (v) => (Number.isFinite(v) && v >= 0 ? Math.min(1e7, Math.round(v * 100) / 100) : null), time = (v) => (Number.isFinite(v) && v > 0 ? Math.min(Math.round(v), Date.now() + 864e5) : 0), text = (v, n) => String(v ?? '').slice(0, n), many = (v) => Math.min(99, Math.max(1, Math.round(v) || 1));
const OLD = 200 * 864e5, MOST = 1500, FIT = 480000;
const KINDS = {
  watch: [isFig, (e) => (cash(e.p) === null ? null : { p: cash(e.p), s: cash(e.s) })], // p: tell me at this price. s: the price it was at when the message was closed
  sold: [isId, (e) => (['sold', 'trade'].includes(e.k) ? { k: e.k, d: isDay(e.d) ? e.d : '', q: many(e.q), p: cash(e.p), paid: cash(e.paid), f: isFig(e.f) ? e.f : null, n: text(e.n, 80), b: e.b === 'sonny' ? 'sonny' : 'smiski',
    i: isId(e.i) ? e.i : '', all: e.all === true, note: text(e.note, 500), ...(db.cleanTags(e.tags).length && { tags: db.cleanTags(e.tags) }), got: isDay(e.got) ? e.got : '', at: time(e.at), v: cash(e.v), x: e.k === 'trade' && e.x && isFig(e.x.f) ? { f: e.x.f, i: isId(e.x.i) ? e.x.i : '', was: cash(e.x.was), more: e.x.more === true } : null } : null)],
  pull: [isId, (e) => (isFig(e.f) ? { f: e.f, d: isDay(e.d) ? e.d : '', p: cash(e.p), c: Number.isFinite(e.c) && e.c >= 0 && e.c <= 1 ? Math.round(e.c * 1e4) / 1e4 : null, n: typeof e.n === 'boolean' ? e.n : null } : null)], // c: the chance of a new one before opening it. n: whether it was new
  top: [isFig, () => ({})],
  show: [isId, (e) => { const [t] = db.cleanTags([e.t]); return t ? { t, o: time(e.o) } : null; }],
};
// Everything goes through here, whether it comes from this device, a backup or the account.
export function clean(r) {
  const out = {};
  for (const [kind, [ok, tidy]] of Object.entries(KINDS)) {
    const rows = Object.entries(r?.[kind] && typeof r[kind] === 'object' ? r[kind] : {}).filter(([id, e]) => ok(id) && e && typeof e === 'object').map(([id, e]) => { const u = time(e.u) || 1, body = e.gone === true ? { gone: true } : tidy(e); return body && [id, { u, ...body }]; }).filter((x) => x && !(x[1].gone && Date.now() - x[1].u > OLD));
    out[kind] = Object.fromEntries(rows.sort((a, b) => b[1].u - a[1].u).slice(0, MOST));
  }
  return out;
}
export function join(a, b) {
  const out = {}; for (const kind in KINDS) { out[kind] = { ...a[kind] }; for (const [id, e] of Object.entries(b[kind])) { const mine = out[kind][id]; if (!mine || e.u > mine.u || e.u === mine.u && JSON.stringify(e) > JSON.stringify(mine)) out[kind][id] = e; } }
  return clean(out);
}
let R = clean(null);
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
export const load = async () => { R = clean(await db.getKV('records', null)); };
export const reset = () => { R = clean(null); Object.assign(K, { at: 0, dirty: false }); clearTimeout(K.timer); };
export const get = (kind, id) => { const e = Object.hasOwn(R[kind], id) ? R[kind][id] : null; return e && !e.gone ? e : null; };
export const list = (kind) => Object.entries(R[kind]).filter(([, e]) => !e.gone).map(([id, e]) => ({ id, ...e }));
export async function set(kind, id, e) { R = clean({ ...R, [kind]: { ...R[kind], [id]: { ...(e || { gone: true }), u: Math.max(Date.now(), (R[kind][id]?.u || 0) + 1) } } }); await db.setKV('records', R); K.dirty = true; later(3e3); }
export const drop = (kind, id) => set(kind, id, null);
export async function restore(r) { const next = join(R, clean(r)); if (!same(next, R)) { R = next; await db.setKV('records', R); K.dirty = true; later(3e3); } }

/* ---- keeping it online ---- */
// Like the pet, it has a private spot of its own next to the collection, marked like a removed figure so every version of the app skips it.
const K = { at: 0, dirty: false, timer: 0 }, spot = () => `users/${user().uid}/items/records`;
function later(ms, next = 2e4) { if (!user()?.member) return; clearTimeout(K.timer); K.timer = setTimeout(() => sync(true).catch(() => later(next, Math.min(next * 2, 6e5))), ms); }
let busy = null;
// Says whether something new came in from another device.
export function sync(now) { if (busy && now) return busy.catch(() => {}).then(() => sync(true)); return busy ??= once(now).finally(() => { busy = null; }); }
async function once(now) {
  if (!user()?.member || !now && !K.dirty && Date.now() - K.at < 3e5) return false;
  const { uid } = user(), d = await store(doc(spot())), f = d && read(d); let theirs = clean(null); if (user()?.uid !== uid) return false;
  if (f?.data) try { theirs = clean(JSON.parse(f.data)); } catch { /* unreadable, so mine stays */ }
  const next = join(R, theirs), news = !same(next, R); if (news) { R = next; await db.setKV('records', R); }
  K.at = Date.now(); K.dirty = false;
  if (!same(next, theirs)) {
    let out = next; for (let n = MOST; JSON.stringify(out).length > FIT; n -= 100) out = { ...next, sold: Object.fromEntries(Object.entries(next.sold).slice(0, n)), pull: Object.fromEntries(Object.entries(next.pull).slice(0, n)) }; // far more than anyone has
    // Only if nobody else saved in between. Otherwise it reads again and tries once more.
    try { await commit([put(spot(), { data: JSON.stringify(out), hist: '', updated: Date.now(), deleted: true }, { currentDocument: d ? { updateTime: d.updateTime } : { exists: false } })]); } catch (e) { K.dirty = true; throw e; }
  }
  return news;
}
globalThis.document?.addEventListener('visibilitychange', () => { if (document.hidden && K.dirty) sync(true).catch(() => {}); });
