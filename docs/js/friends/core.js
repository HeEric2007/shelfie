// What friends share with each other, and how it travels. Each feature next to this file only draws and reacts.
//   feeds/<me>          my recent activity and the doubles I'd trade. Friends can read it.
//   mail/<to>_<from>    what one person sent another: reactions and ready-made notes. Only those two can read it.
//   gifts/<me>/claims   which wishes someone is getting. Everyone's friends can see it except the person it is for.
import * as db from '../db.js';
import { user, store, doc, read } from '../sync.js';
import { commit, put, find } from '../social.js';

export const app = {}; // filled in by app.js: the page, the catalog, and what is on the shelf
export const S = { feeds: new Map(), inbox: new Map(), sent: new Map(), claims: new Map(), mine: [], ops: [], loadedAt: 0, seen: 0, wished: [] };
export const uid = () => user()?.uid;
const KEEP = 30, FIT = 60000;
const parse = (s, d) => { try { return JSON.parse(s) ?? d; } catch { return d; } };
const figs = (l) => [...new Set(db.wishes(l))].filter((id) => app.figOf.has(id));
const isKey = (k) => /^[a-z0-9-]{1,60}$/.test(k);

// Everything that arrives from another person goes through these.
const cleanPosts = (s) => { const l = parse(s, []); return (Array.isArray(l) ? l : []).filter((p) => p && isKey(p.id) && ['add', 'set', 'box', 'wish', 'fav', 'look', 'badge', 'photo', 'poll'].includes(p.k) && Number.isFinite(p.t)).map((p) => { const f = figs(p.f).slice(0, 24); return { id: p.id, k: p.k, t: Math.min(p.t, Date.now()), f, n: Math.min(9999, Math.max(f.length, Math.round(p.n) || 0)), s: app.setOf(p.s) ? p.s : '', x: typeof p.x === 'string' ? p.x.slice(0, 200) : '' }; }).filter((p) => ({ set: p.s, box: p.s && p.f.length, look: true, photo: true, badge: p.x, poll: p.x && p.f.length > 1 && p.f.length < 5 })[p.k] ?? p.f.length).slice(0, KEEP); };
const cleanFeed = (d) => ({ posts: cleanPosts(d.posts), trade: figs(parse(d.trade, [])) });
const pairs = (s, ok) => { const o = parse(s, {}); return Object.fromEntries(Object.entries(o && typeof o === 'object' ? o : {}).filter(([k, v]) => isKey(k) && typeof v === 'string' && ok(v)).slice(0, 60)); };
const listOf = (s) => { const l = parse(s, []); return Array.isArray(l) ? l : []; };
const cleanMail = (d) => ({ react: pairs(d.react, isKey), note: listOf(d.note).filter((x) => x && isKey(x.k) && Number.isFinite(x.t)).map((x) => ({ k: x.k, t: Math.min(x.t, Date.now()) })).slice(-5), at: d.at || 0 });

/* ---- my own activity ---- */
export const sharing = () => app.prof.showFeed && app.prof.showShelf;
// New posts wait here until they are online, so adding a figure without a connection still counts.
function apply(posts, ops) {
  const all = new Map(posts.map((p) => [p.id, p]));
  for (const o of ops) {
    if (o.gone) all.delete(o.id);
    else if (o.k === 'add') { const was = all.get(o.id), fresh = o.f.filter((id) => !was?.f.includes(id)); all.set(o.id, { ...o, f: [...fresh, ...(was?.f || [])], n: (was?.n || 0) + fresh.length }); } else all.set(o.id, o);
  }
  // Something taken off the shelf again disappears from here too.
  return [...all.values()].map((p) => { if (!['add', 'wish', 'fav'].includes(p.k)) return p; const f = p.f.filter((id) => app.owned(id)); return { ...p, f: f.slice(0, 24), n: p.n - (p.f.length - f.length) }; })
    .filter((p) => (['add', 'wish', 'fav', 'box'].includes(p.k) ? p.f.length : p.k === 'set' ? app.setDone(p.s) : true)).sort((a, b) => b.t - a.t).slice(0, KEEP);
}
export async function post(o) {
  if (!uid() || !app.prof.handle || !sharing()) return;
  S.ops.push({ t: Date.now(), f: [], s: '', x: '', n: 0, ...o }); S.mine = apply(S.mine, S.ops.slice(-1)); await db.setKV('feedOps', S.ops); app.push();
}
// One post a day for new figures, so filling in a whole shelf doesn't flood anyone.
let tell = post; // the Feed swaps in one that respects what someone chose to share
export const telling = (f) => { tell = f; };
export async function added(figId, done, wished) { if (!wished) await tell({ id: `a-${app.today()}`, k: 'add', f: [figId] }); const s = app.seriesOf.get(figId).id; if (done) await tell({ id: `s-${s}`, k: 'set', s }); }
export async function syncMine() {
  const ops = S.ops.slice(), d = await store(doc(`feeds/${uid()}`)), raw = d && read(d), own = raw && cleanFeed(raw);
  let posts = sharing() ? apply(own?.posts || [], ops) : []; while (JSON.stringify(posts).length > FIT) posts = posts.slice(0, -1);
  let trade = [...new Set(app.items.filter((i) => i.trade && app.figOf.has(i.figId)).map((i) => i.figId))].sort(); while (JSON.stringify(trade).length > FIT) trade = trade.slice(0, -1);
  const next = { posts: JSON.stringify(posts), trade: JSON.stringify(trade) };
  if (!raw || raw.posts !== next.posts || raw.trade !== next.trade) await commit([put(`feeds/${uid()}`, { ...next, updated: Date.now() })]);
  S.mine = posts; S.ops = S.ops.filter((o) => !ops.includes(o)); await db.setKV('feedOps', S.ops);
}

/* ---- friends ---- */
let turn = 0; // An answer that was overtaken by something newer is thrown away.
export async function load(friends) {
  const mine = ++turn, me = uid(), who = new Set(friends.map((l) => l.who)), feeds = new Map(), side = (rows, mine) => new Map(rows.map(({ id, ...d }) => [id.split('_')[mine ? 0 : 1], cleanMail(d)]).filter(([u]) => who.has(u)));
  const [inbox, sent] = await Promise.all([find('mail', 'to', 'EQUAL', me), find('mail', 'from', 'EQUAL', me),
    ...friends.map(async ({ who: u }) => { const d = await store(doc(`feeds/${u}`)).catch(() => null); if (d) feeds.set(u, cleanFeed(read(d))); })]);
  if (mine !== turn) return;
  Object.assign(S, { feeds, inbox: side(inbox, false), sent: side(sent, true), loadedAt: Date.now() });
}
export async function one(u) { const at = turn, d = await store(doc(`feeds/${u}`)); if (d && at === turn) S.feeds.set(u, cleanFeed(read(d))); }
// Changes my note to one friend. Reactions to posts that are gone go with them.
export async function send(to, change) {
  // Starts from what is online, so something sent from another device isn't lost.
  const was = await store(doc(`mail/${to}_${uid()}`)), next = cleanMail(was ? read(was) : {}), live = new Set((S.feeds.get(to)?.posts || []).map((p) => p.id)); change(next);
  if (live.size) for (const id in next.react) if (!live.has(id)) delete next.react[id];
  next.note = next.note.slice(-5);
  // The database rules still expect `guess`, from a feature that is gone, so it is always sent empty.
  await commit([put(`mail/${to}_${uid()}`, { to, from: uid(), react: JSON.stringify(next.react), guess: '{}', note: JSON.stringify(next.note) })]);
  turn++; S.sent.set(to, next);
}
// Everything stored between me and one friend, for when the friendship ends.
export async function traces(who) {
  const me = uid(), out = [];
  if (S.sent.has(who)) out.push(`mail/${who}_${me}`); if (S.inbox.has(who)) out.push(`mail/${me}_${who}`);
  const c = await claims(who).catch((e) => { if (e.status === 403) return new Map(); throw e; }); for (const [fig, by] of c) if (by === me) out.push(`gifts/${who}/claims/${fig}`);
  return out;
}
let ask = 0;
export async function claims(who) { const mine = ++ask, r = await store(`${doc(`gifts/${who}/claims`)}?pageSize=300`), m = new Map((r?.documents || []).map((d) => [d.name.split('/').pop(), read(d).by])); if (mine === ask) S.claims.set(who, m); return m; }
export const news = () => [...S.inbox.values()].filter((m) => m.at > S.seen).length;
export async function start() { S.ops = await db.getKV('feedOps', []); S.seen = await db.getKV('friendsSeen', 0); S.wished = await db.getKV('birthdaysSeen', []); }
export async function look() { const at = Math.max(S.seen, ...[...S.inbox.values()].map((m) => m.at)); if (at !== S.seen) await db.setKV('friendsSeen', (S.seen = at)); }
export const reset = () => { turn++; ask++; for (const m of [S.feeds, S.inbox, S.sent, S.claims]) m.clear(); Object.assign(S, { mine: [], ops: [], loadedAt: 0, seen: 0, wished: [] }); };

/* ---- small helpers for drawing ---- */
export const first = (who) => { const p = app.people.get(who); return (p?.name || p?.handle || 'Someone').split(' ')[0]; };
export const friendList = () => (app.friends || []).filter((l) => app.people.has(l.who));
export const meFirst = (l) => (l.includes(uid()) ? [uid(), ...l.filter((u) => u !== uid())] : l);
export const list = (l) => (l.length < 2 ? l.join('') : `${l.slice(0, -1).join(', ')} and ${l.at(-1)}`);
export function ago(t) { const m = Math.max(0, Date.now() - t) / 6e4; return m < 2 ? 'Just now' : m < 60 ? `${Math.round(m)} min ago` : m < 1440 ? `${Math.round(m / 60)}h ago` : m < 2880 ? 'Yesterday' : new Date(t).toLocaleDateString('en-US', { month: 'short', day: 'numeric' }); }
export const mini = (id) => { const f = app.figOf.get(id); return `<button type="button" class="mini" data-fig="${id}" aria-label="${app.esc(f.name)}">${app.pic(f.img)}</button>`; };
// Runs a button's action once at a time and shows what went wrong.
export const on = (root, sel, fn) => root.querySelectorAll(sel).forEach((b) => { b.onclick = async () => { if (b.disabled) return; b.disabled = true; try { await fn(b, b.dataset); } catch (e) { app.toast(e.message); } finally { b.disabled = false; } }; });
