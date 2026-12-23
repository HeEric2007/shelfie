// What people say under a post, how they vote, and the photos in posts.
//   feeds/<me>/talk     comments, stickers and votes on my posts. My friends can read them; each person can only write their own.
//   feeds/<me>/photos   pictures for my posts, one each, so checking for news stays small.
import { store, doc, read, DOCS } from '../sync.js';
import { commit, put } from '../social.js';
import { S, app, friendList, uid } from './core.js';
import { PACK } from './sticker.js';

const EACH = 100, LONG = 200;
export const ANSWERS = { want: 'Want it', have: 'Have it', nah: 'Pass' }; // figure of the day
export const T = { on: null, all: new Map(), at: 0, seen: 0 }; // on: null until asked, false while the database doesn't have this yet
const isKey = (k) => typeof k === 'string' && /^[a-z0-9-]{1,60}$/.test(k), photos = new Map();
const clean = (d) => { const f = read(d); return { id: d.name.split('/').pop(), by: String(f.by || ''), name: String(f.name || 'Someone').slice(0, 30), post: String(f.post || ''), k: f.k, v: String(f.v || '').slice(0, LONG), t: Math.min(Number(f.t) || 0, Date.now()) }; };
const good = (x) => x.by && isKey(x.post) && (x.k === 'say' ? !!x.v.trim() : x.k === 'stick' ? Object.hasOwn(PACK, x.v) : x.k === 'vote' && (x.post.startsWith('day-') ? Object.hasOwn(ANSWERS, x.v) : app.figOf.has(x.v)));
const owners = () => [uid(), ...friendList().map((l) => l.who)];
async function one(u, since) {
  const r = since ? (await store(`${doc(`feeds/${u}`)}:runQuery`, { method: 'POST', body: JSON.stringify({ structuredQuery: { from: [{ collectionId: 'talk' }], where: { fieldFilter: { field: { fieldPath: 't' }, op: 'GREATER_THAN', value: { integerValue: String(since) } } }, limit: 200 } }) })).filter((x) => x.document).map((x) => x.document)
    : (await store(`${doc(`feeds/${u}/talk`)}?pageSize=300`))?.documents || [];
  const m = since ? new Map(T.all.get(u)) : new Map(); for (const x of r.map(clean).filter(good)) m.set(x.id, x); T.all.set(u, m);
}
// Everything once, and after that only what is new. A deleted comment goes away the next time the page is opened.
export async function load(whole) {
  const since = !whole && T.at ? T.at - 6e4 : 0, at = Date.now();
  try { await Promise.all(owners().map((u) => one(u, T.all.has(u) ? since : 0))); T.on = true; T.at = at; } catch (e) { if (e.status !== 403) throw e; T.on = false; }
}
export const said = (who, post) => [...(T.all.get(who)?.values() || [])].filter((x) => x.post === post && x.k !== 'vote').sort((a, b) => a.t - b.t);
export const votes = (who, post) => [...(T.all.get(who)?.values() || [])].filter((x) => x.post === post && x.k === 'vote');
async function write(who, id, f) { const x = { by: uid(), name: (app.prof.name || app.prof.handle).slice(0, 30), t: Date.now(), ...f }; await commit([put(`feeds/${who}/talk/${id}`, x)]); if (!T.all.has(who)) T.all.set(who, new Map()); T.all.get(who).set(id, { id, ...x }); }
export async function say(who, post, k, v) {
  await one(who); const mine = [...T.all.get(who).values()].filter((x) => x.by === uid() && x.k !== 'vote'), used = new Set(mine.map((x) => Number(x.id.split('_')[1]))); let n = Array.from({ length: EACH }, (_, i) => i).find((i) => !used.has(i));
  if (n === undefined) n = Number(mine.sort((a, b) => a.t - b.t)[0].id.split('_')[1]); // the oldest one makes room
  await write(who, `${uid()}_${n}`, { post, k, v: v.trim().slice(0, LONG) });
}
export const vote = (who, post, fig) => write(who, `${uid()}_v-${post}`, { post, k: 'vote', v: fig });
// Figure of the day: everyone's answer sits under their own activity, and only counts there.
export const answered = (who, day) => T.all.get(who)?.get(`${who}_v-day-${day}`)?.v;
export const answer = (day, v) => vote(uid(), `day-${day}`, v);
export async function unsay(who, id) { await commit([{ delete: doc(`feeds/${who}/talk/${id}`) }]); T.all.get(who)?.delete(id); }
// Comments, votes and pictures on posts of mine that are gone.
export async function tidy() {
  if (!T.on || !S.loadedAt) return; const live = new Set(S.mine.map((p) => p.id)), old = [...(T.all.get(uid())?.values() || [])].filter((x) => (x.post.startsWith('day-') ? x.t < Date.now() - 3 * 864e5 : !live.has(x.post))).slice(0, 100);
  if (old.length) { await commit(old.map((x) => ({ delete: doc(`feeds/${uid()}/talk/${x.id}`) }))); for (const x of old) T.all.get(uid()).delete(x.id); }
}
const isPic = (s) => typeof s === 'string' && s.length <= 150000 && /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(s);
export async function photo(who, id) { const k = `${who}/${id}`; if (!photos.has(k)) photos.set(k, store(doc(`feeds/${who}/photos/${id}`)).then((d) => { const v = d && read(d).data; return isPic(v) ? v : ''; }).catch(() => { photos.delete(k); return ''; })); return photos.get(k); }
export async function savePhoto(id, data) { await commit([put(`feeds/${uid()}/photos/${id}`, { data })]); photos.set(`${uid()}/${id}`, Promise.resolve(data)); }
export const dropPost = (id) => commit([{ delete: doc(`feeds/${uid()}/photos/${id}`) }, ...[...(T.all.get(uid())?.values() || [])].filter((x) => x.post === id).slice(0, 150).map((x) => ({ delete: doc(`feeds/${uid()}/talk/${x.id}`) }))]);
// Everything under my own activity, and everything I wrote under a friend's.
export async function traces(who) {
  const names = async (path) => { const out = []; let page = ''; do { const r = await store(`${DOCS}/${path}?pageSize=300&mask.fieldPaths=by${page ? `&pageToken=${encodeURIComponent(page)}` : ''}`); for (const d of r?.documents || []) out.push([`${path}/${d.name.split('/').pop()}`, read(d).by]); page = r?.nextPageToken || ''; } while (page); return out; };
  try { return who === uid() ? [...await names(`feeds/${who}/talk`), ...await names(`feeds/${who}/photos`)].map(([p]) => p) : (await names(`feeds/${who}/talk`)).filter(([, by]) => by === uid()).map(([p]) => p); } catch (e) { if (e.status === 403) return []; throw e; }
}
export const reset = () => { T.all.clear(); photos.clear(); Object.assign(T, { on: null, at: 0, seen: 0 }); };
