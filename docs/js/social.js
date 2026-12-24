// Profiles and friends. Friends see a name, favorites and (if allowed) which figures someone has or wants.
// Prices, notes and photos are never part of a profile. The database rules decide who can read what.
import { store, doc, DOCS, read, user } from './sync.js';
import config from './account-config.js';
import { cleanPics, cleanTags, fromSpots, getKV, setKV, isBday, isAvatar, isBanner, isTheme, layOut, spotText } from './db.js';

export const FAVS = 6;
export const handleOf = (s) => String(s).trim().toLowerCase().replace(/^@/, '');
export const okHandle = (h) => typeof h === 'string' && /^[a-z0-9_]{3,20}$/.test(h);
const list = (s) => { try { const l = JSON.parse(s); return Array.isArray(l) ? l.filter((x) => typeof x === 'string' && /^s[am]-[a-z0-9-]{1,120}$/.test(x)) : []; } catch { return []; } };
const spots = (d) => { let l = []; try { l = JSON.parse(d.favs); } catch { /* nothing picked */ } const on = d.shelf ? new Set(list(d.shelf)) : null; return fromSpots(Array.isArray(l) && on ? l.map((id) => (on.has(id) ? id : '')) : l); };
// The wishlist starts with the ones wanted most, and a mark like "*2" says how many those are. Older versions of the app skip the mark.
const wanted = (s, l) => { try { const n = JSON.parse(s)[0]; return /^\*[1-5]$/.test(n) ? l.slice(0, Number(n[1])) : []; } catch { return []; } };
// Tags they chose to show come after the figures on their shelf. Older versions of the app skip those too.
const shown = (s) => { try { const l = JSON.parse(s), on = new Set(list(s)); return l.filter((x) => x && typeof x === 'object' && !Array.isArray(x)).slice(0, 3).map((x) => ({ t: cleanTags([x.t])[0] || '', f: [...new Set(Array.isArray(x.f) ? x.f : [])].filter((id) => on.has(id)).slice(0, 60) })).filter((x) => x.t && x.f.length); } catch { return []; } };
// Everything that arrives from another person goes through here.
const clean = (uid, d) => ({ uid, name: String(d.name || '').slice(0, 30), handle: okHandle(d.handle) ? d.handle : '', avatar: d.avatar === 'photo' || isAvatar(d.avatar) ? d.avatar : list(JSON.stringify([d.avatar]))[0] || '', bio: String(d.bio || '').slice(0, 160), banner: isBanner(d.banner) || d.banner === 'photo' ? d.banner : '', pics: Number(d.pics) || 0, ...spots(d), shelf: d.shelf ? [...new Set(list(d.shelf))] : null, shelves: d.shelf ? shown(d.shelf) : [], wish: d.wish ? [...new Set(list(d.wish))] : null, top: d.wish ? wanted(d.wish, [...new Set(list(d.wish))]) : [], count: Math.max(0, Math.min(99999, Math.round(d.count) || 0)), updated: Number(d.updated) || 0, handleAt: Number(d.handleAt) || 0, feed: d.feed !== false, bday: isBday(d.bday) ? d.bday : '', theme: isTheme(d.theme) ? d.theme : '', raw: [d.shelf || '', d.wish || '', d.count] });
export const commit = (writes) => store(`${DOCS}:commit`, { method: 'POST', body: JSON.stringify({ writes }) });
export const put = (path, f, more) => ({ update: { name: doc(path), fields: Object.fromEntries(Object.entries(f).map(([k, v]) => [k, Array.isArray(v) ? { arrayValue: { values: v.map((x) => ({ stringValue: x })) } } : typeof v === 'boolean' ? { booleanValue: v } : typeof v === 'number' ? { integerValue: String(v) } : { stringValue: v }])) }, ...more });

export async function profile(uid) { const d = await store(doc(`profiles/${uid}`)); return d && clean(uid, read(d)); }
const fields = (p, have) => ({ name: p.name, handle: p.handle, avatar: p.avatar || '', favs: spotText(layOut(p, (id) => have.shelf.includes(id))), shelf: p.showShelf ? JSON.stringify([...have.shelf, ...(have.shelves || [])]) : '', wish: p.showWish ? JSON.stringify([...(have.top ? [`*${have.top}`] : []), ...have.wish]) : '', count: have.count, updated: p.updated, feed: p.showFeed, bday: p.bday, theme: p.theme, ...((p.extras || p.bio || p.banner || p.pics) && { bio: p.bio || '', banner: p.banner || '', pics: p.pics || 0 }) });
// Profile picture and banner live on their own, so checking on friends stays small.
export async function pictures(uid) { const d = await store(doc(`pics/${uid}`)); return cleanPics(d && read(d)); }
export const savePictures = (p) => commit([put(`pics/${user().uid}`, { photo: p.photo, banner: p.banner, v: p.v })]);
const WEEK = 7 * 864e5;
// Only names the fields being written, so the date of the last username change is left alone. The database sets that date itself.
const mine = (p, have, stamp) => { const f = fields(p, have); return put(`profiles/${user().uid}`, f, { updateMask: { fieldPaths: Object.keys(f) }, ...(stamp && { updateTransforms: [{ fieldPath: 'handleAt', setToServerValue: 'REQUEST_TIME' }] }) }); };
export async function handles() { const r = await store(`${DOCS}/handles?pageSize=300`); return new Map((r?.documents || []).map((d) => [read(d).uid, d.name.split('/').pop()])); } // owner only
export async function save(p, have, oldHandle) {
  const uid = user().uid, moved = p.handle !== oldHandle, writes = [mine(p, have, moved)];
  if (moved) {
    if (oldHandle) { const wait = ((await profile(uid))?.handleAt || 0) + WEEK - Date.now(); if (wait > 0) throw new Error(`You can change your username once a week. Try again in ${wait > 864e5 ? `${Math.ceil(wait / 864e5)} days` : 'a day'}.`); }
    const held = await store(doc(`handles/${p.handle}`));
    if (held && read(held).uid !== uid) throw new Error('Someone already has that username. Try another.');
    if (!held) writes.push(put(`handles/${p.handle}`, { uid }, { currentDocument: { exists: false } }));
    if (oldHandle) writes.push({ delete: doc(`handles/${oldHandle}`) });
  }
  await commit(writes);
}
// Newest edit wins between devices. Returns the profile this device should use.
export async function syncProfile(local, have) {
  const theirs = await profile(user().uid);
  if (!theirs) return local.handle ? (await save(local, have, ''), local) : local;
  let p = local;
  if (!local.handle || theirs.updated > local.updated) p = { name: theirs.name, handle: theirs.handle, avatar: theirs.avatar, bio: theirs.bio, banner: theirs.banner, pics: theirs.pics, extras: local.extras || !!(theirs.bio || theirs.banner || theirs.pics), ...(({ favs, slots }) => ({ favs, slots }))(theirs.favs.length || local.handle ? theirs : local), showShelf: theirs.shelf !== null, showWish: theirs.wish !== null, showFeed: theirs.feed, bday: theirs.bday, theme: theirs.theme, updated: theirs.updated };
  const f = fields(p, have);
  if (p.updated > theirs.updated || p.handle !== theirs.handle) await save(p, have, theirs.handle);
  else if (JSON.stringify([f.shelf, f.wish, f.count]) !== JSON.stringify(theirs.raw) || f.favs !== spotText(layOut(theirs))) await commit([mine(p, have)]);
  return p;
}

/* A friendship is one shared note with both people on it. It only counts once the other person says yes. */
const pair = (a, b) => (a < b ? [a, b] : [b, a]);
// The database only answers when the question is limited to things that involve me.
const query = async (collectionId, fieldPath, op, stringValue) => (await store(`${DOCS}:runQuery`, { method: 'POST', body: JSON.stringify({ structuredQuery: { from: [{ collectionId }], where: { fieldFilter: { field: { fieldPath }, op, value: { stringValue } } }, limit: 200 } }) })).filter((r) => r.document).map((r) => r.document);
export const find = async (...q) => (await query(...q)).map((d) => ({ ...read(d), id: d.name.split('/').pop(), at: Date.parse(d.updateTime) }));
find.raw = query;
export async function links() {
  const me = user().uid;
  return (await query('links', 'people', 'ARRAY_CONTAINS', me)).map((d) => { const f = d.fields, who = f.people.arrayValue.values.map((v) => v.stringValue).find((u) => u !== me); return { id: d.name.split('/').pop(), who, ok: f.ok.booleanValue, mine: f.by.stringValue === me, to: okHandle(f.to.stringValue) ? f.to.stringValue : '' }; });
}
export async function ask(handle, known) {
  handle = handleOf(handle); if (!okHandle(handle)) throw new Error('Usernames use letters, numbers and _, like amanda_22.');
  const d = await store(doc(`handles/${handle}`)); if (!d) throw new Error(`Nobody here is called @${handle}. Check the spelling.`);
  const them = read(d).uid, me = user().uid; if (them === me) throw new Error('That’s you!');
  const l = known.find((x) => x.who === them);
  if (l?.ok) throw new Error('You’re already friends.');
  if (l?.mine) throw new Error('You already asked. They just need to say yes.');
  if (l) { await accept(l); return 'You’re friends now'; }
  const people = pair(me, them);
  await commit([put(`links/${people.join('_')}`, { people, by: me, to: handle, ok: false }, { currentDocument: { exists: false } })]);
  return 'Request sent';
}
export const accept = (l) => commit([put(`links/${l.id}`, { ok: true }, { updateMask: { fieldPaths: ['ok'] }, currentDocument: { exists: true } })]);
// The creator is known by account id, so nobody gets the color by picking the same name.
export const creator = config.creator?.uid && okHandle(config.creator.handle) ? config.creator : null;
export const isCreator = (uid) => !!creator && uid === creator.uid;
// Makes a member and the creator friends, once per account. The mark that it happened is saved like a deleted figure,
// which every device already skips, so removing the creator later sticks.
export async function meetCreator(known) {
  const me = user().uid; if (!creator || me === creator.uid || await getKV('metCreator', '') === me) return false;
  const mark = `users/${me}/items/met-creator`, l = known.find((x) => x.who === creator.uid); let fresh = false;
  if (!await store(doc(mark))) {
    const writes = [put(mark, { data: '', hist: '', updated: Date.now(), deleted: true })];
    if (!l) {
      const held = await store(doc(`handles/${creator.handle}`)); if (!held || read(held).uid !== creator.uid) return false; // that username belongs to someone else now
      const people = pair(me, creator.uid); writes.push(put(`links/${people.join('_')}`, { people, by: me, to: creator.handle, ok: false }, { currentDocument: { exists: false } }));
    } else if (!l.ok && !l.mine) writes.push(put(`links/${l.id}`, { ok: true }, { updateMask: { fieldPaths: ['ok'] }, currentDocument: { exists: true } }));
    await commit(writes); fresh = !l?.ok;
  }
  await setKV('metCreator', me); return fresh;
}
export const unlink = (l, more = []) => commit([...more, `links/${l.id}`].map((p) => ({ delete: doc(p) })));
