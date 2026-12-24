// Optional account. The phone's copy is always the working copy; this keeps a second one online.
// Newest edit of each figure wins, and price histories are joined, so nothing is lost by signing in.
import config from './account-config.js';
import * as db from './db.js';

export const available = !!(config.apiKey && config.projectId);
const AUTH = 'https://identitytoolkit.googleapis.com/v1/accounts', TOKEN = 'https://securetoken.googleapis.com/v1/token';
export const DOCS = `projects/${config.projectId}/databases/(default)/documents`, STORE = 'https://firestore.googleapis.com/v1';
const WORDS = {
  EMAIL_EXISTS: 'That email already has an account. Tap Sign in instead.', INVALID_LOGIN_CREDENTIALS: 'That email and password don’t match.', INVALID_PASSWORD: 'That email and password don’t match.', EMAIL_NOT_FOUND: 'That email and password don’t match.',
  INVALID_EMAIL: 'That doesn’t look like an email address.', WEAK_PASSWORD: 'Use a password with at least 8 characters.', MISSING_PASSWORD: 'Type a password.', TOO_MANY_ATTEMPTS_TRY_LATER: 'Too many tries. Wait a few minutes.', ADMIN_ONLY_OPERATION: 'New accounts are switched off for this app.', OPERATION_NOT_ALLOWED: 'Email sign-in isn’t switched on in Firebase yet.', USER_DISABLED: 'This account was switched off.',
  PASSWORD_DOES_NOT_MEET_REQUIREMENTS: 'Use at least 8 characters, a capital letter and a symbol.',
  BAD_CODE: 'That access code didn’t work. Check it, or ask for a new one. Each code works once.', NEEDS_CODE: 'This account needs an access code before it can save online.',
};
let me = null, token = null, until = 0;
const fail = (code) => Object.assign(new Error(WORDS[code]), { code });
export const user = () => me;
// Adds something to the saved sign-in, unless that person signed out while we waited for an answer.
const keep = async (uid, more) => { if (!me || me.uid !== uid) throw new Error('You signed out.'); me = { ...me, ...more }; await db.setKV('account', me); };
export const load = async () => { me = available ? await db.getKV('account', null) : null; return me; };

async function call(url, body, form) {
  let r;
  try { r = await fetch(`${url}?key=${config.apiKey}`, { method: 'POST', headers: { 'Content-Type': form ? 'application/x-www-form-urlencoded' : 'application/json' }, body: form ? new URLSearchParams(body) : JSON.stringify(body), signal: AbortSignal.timeout(15000) }); } catch { throw new Error('Could not connect. Check your internet and try again.'); }
  const j = await r.json().catch(() => ({}));
  if (!r.ok) { const code = String(j.error?.message || '').split(' ')[0]; const e = new Error(WORDS[code] || `Sign-in problem (${code || r.status})`); e.code = code; throw e; }
  return j;
}
async function enter(kind, email, password) {
  const j = await call(`${AUTH}:${kind}`, { email, password, returnSecureToken: true });
  me = { uid: j.localId, email: j.email, refresh: j.refreshToken }; token = j.idToken; until = Date.now() + (j.expiresIn - 120) * 1000;
  await db.setKV('account', me);
}
export const signIn = (e, p) => enter('signInWithPassword', e, p);
export const NEEDS = [['8 characters', (p) => p.length >= 8], ['a capital letter', (p) => /\p{Lu}/u.test(p)], ['a symbol, like ! or ?', (p) => /[^\p{L}\p{N}\s]/u.test(p)]];
export const weak = (p) => NEEDS.filter(([, ok]) => !ok(p)).map(([t]) => t);
// Codes are typed by hand, so spaces, dashes and small letters don't matter.
export const tidy = (code) => String(code).toUpperCase().replace(/[^A-Z0-9]/g, '');
export const signUp = async (e, p, code) => {
  if (weak(p).length) throw fail('PASSWORD_DOES_NOT_MEET_REQUIREMENTS');
  if (tidy(code).length !== 8) throw fail('BAD_CODE');
  await enter('signUp', e, p);
  try { await claim(code); } catch (err) {
    // No code, no account: free the email again so another try works.
    if (err.code === 'BAD_CODE') { await call(`${AUTH}:delete`, { idToken: token }); await forget(); }
    throw err;
  }
};
const forget = async () => { me = null; token = null; until = 0; await db.setKV('account', null); };
export const doc = (path) => `${DOCS}/${path}`;
// Marks the code as used and this person as a member in one step. The database rules check both.
export async function claim(code) {
  code = tidy(code); if (!/^[A-Z2-9]{8}$/.test(code)) throw fail('BAD_CODE'); const { uid } = me;
  const writes = [{ update: { name: doc(`codes/${code}`), fields: { uid: { stringValue: me.uid } } }, updateMask: { fieldPaths: ['uid'] }, currentDocument: { exists: true } }, { update: { name: doc(`members/${me.uid}`), fields: { code: { stringValue: code } } }, currentDocument: { exists: false } }];
  try { await store(`${DOCS}:commit`, { method: 'POST', body: JSON.stringify({ writes }) }); } catch (e) { throw [400, 403, 404, 409].includes(e.status) ? fail('BAD_CODE') : e; }
  await keep(uid, { member: true });
}
/* Only the owner's account can do these. For everyone else the database refuses, and the app shows nothing. */
export async function codes() {
  try {
    const r = await store(`${DOCS}/codes?pageSize=300`);
    return (r?.documents || []).map((d) => ({ code: d.name.split('/').pop(), ...read(d) })).sort((a, b) => b.made - a.made);
  } catch (e) { if (e.status === 403) return null; throw e; }
}
export async function newCode(name) {
  const letters = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789', code = [...crypto.getRandomValues(new Uint8Array(8))].map((n) => letters[n % 32]).join('');
  await store(`${DOCS}:commit`, { method: 'POST', body: JSON.stringify({ writes: [{ update: { name: doc(`codes/${code}`), fields: { name: { stringValue: name.slice(0, 60) }, uid: { stringValue: '' }, owner: { booleanValue: false }, made: { integerValue: String(Date.now()) } } }, currentDocument: { exists: false } }] }) });
  return code;
}
// Also takes down their profile and frees their username.
export const revoke = ({ code, uid, handle }) => store(`${DOCS}:commit`, { method: 'POST', body: JSON.stringify({ writes: [...(uid ? [{ delete: doc(`members/${uid}`) }, { delete: doc(`profiles/${uid}`) }] : []), ...(handle ? [{ delete: doc(`handles/${handle}`) }] : []), { delete: doc(`codes/${code}`) }] }) }).then((r) => { if (uid) for (const k of ['pics', 'feeds', 'walls', 'rooms', 'pets']) store(doc(`${k}/${uid}`), { method: 'DELETE' }).catch(() => {}); return r; });
export const reset = (email) => call(`${AUTH}:sendOobCode`, { requestType: 'PASSWORD_RESET', email }).catch((e) => { if (e.code !== 'EMAIL_NOT_FOUND') throw e; });
// Several requests often start at once. They share one renewal instead of each asking for their own.
let renewing = null;
const bearer = async () => { if (Date.now() < until) return token; if (!me) throw new Error('Please sign in again.'); return (renewing ??= renew(me).finally(() => { renewing = null; })); };
async function renew({ uid, refresh }) {
  try {
    const j = await call(TOKEN, { grant_type: 'refresh_token', refresh_token: refresh }, true);
    if (me?.uid !== uid) throw new Error('You signed out.');
    if (Date.now() < until) return token; // signed in again meanwhile
    token = j.id_token; until = Date.now() + (j.expires_in - 120) * 1000;
    if (j.refresh_token !== refresh) await keep(uid, { refresh: j.refresh_token });
    return token;
  } catch (e) { if (/TOKEN_EXPIRED|USER_|INVALID_REFRESH|INVALID_GRANT/.test(e.code)) throw new Error('Please sign in again.'); throw e; }
}
export async function store(path, init = {}) {
  const auth = await bearer(); let r;
  try { r = await fetch(`${STORE}/${path}`, { ...init, headers: { Authorization: `Bearer ${auth}`, 'Content-Type': 'application/json' }, signal: AbortSignal.timeout(60000) }); } catch { throw new Error('No connection. Your changes are saved here and will sync later.'); }
  if (r.status === 404 && !init.method) return null;
  if (!r.ok) throw Object.assign(new Error(r.status === 403 ? 'This account can’t save online right now.' : r.status === 429 ? 'The free daily limit was reached. It will sync tomorrow.' : `Sync problem (HTTP ${r.status})`), { status: r.status });
  return r.json();
}
const home = () => `${DOCS}/users/${me.uid}`;
const write = (path, f, only) => ({ ...(only && { updateMask: { fieldPaths: Object.keys(f) } }), update: { name: `${home()}/${path}`, fields: Object.fromEntries(Object.entries(f).map(([k, v]) => [k, typeof v === 'string' ? { stringValue: v } : typeof v === 'boolean' ? { booleanValue: v } : { integerValue: String(Math.round(v)) }])) } });
export const read = (d) => Object.fromEntries(Object.entries(d.fields || {}).map(([k, v]) => [k, v.stringValue ?? v.booleanValue ?? (v.timestampValue ? Date.parse(v.timestampValue) : Number(v.integerValue))]));
// Every request also stamps the shelf with a new mark, which is how other devices know to look again.
async function commit(writes, state) {
  // Kept well under the 10 MB request limit.
  for (let i = 0, batch = [], size = 0; i <= writes.length; i++) {
    const n = i < writes.length ? JSON.stringify(writes[i]).length : 0;
    if (batch.length && (i === writes.length || size + n > 4e6 || batch.length >= 200)) { await store(`${DOCS}:commit`, { method: 'POST', body: JSON.stringify({ writes: [...batch, write('meta/state', { ...state, rev: crypto.randomUUID() })] }) }); batch = []; size = 0; }
    if (i < writes.length) { batch.push(writes[i]); size += n; }
  }
}
const parse = (s, d) => { try { return JSON.parse(s) ?? d; } catch { return d; } };
const stamp = (i) => i.updated || i.added || 1;

// A short fingerprint of everything on this device that gets synced.
async function localMark() {
  const all = [(await db.all()).map((i) => [i.id, stamp(i)]), await db.getKV('gone', {}), await db.getKV('figHist', {}), await db.getKV('history', []), await db.getKV('wishlist', []), await db.getKV('wishAt', 0)];
  return [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(JSON.stringify(all))))].map((b) => b.toString(16).padStart(2, '0')).join('');
}
let running = null, again = false;
export function sync() {
  if (!me || leaving) return Promise.resolve(false);
  if (running) { again = true; return running; }
  const { uid } = me; running = (async () => {
    try {
      if (!me.member) { const member = !!(await store(doc(`members/${me.uid}`))); await keep(uid, { member }); if (!member) throw fail('NEEDS_CODE'); }
      let c = false; do { again = false; c = (await once()) || c; } while (again); return c;
    } catch (e) {
      if (e.status === 403 && me?.uid === uid) { await keep(uid, { member: false }); throw fail('NEEDS_CODE'); } // access was taken away
      throw e;
    } finally { running = null; }
  })();
  return running;
}
async function once() {
  // Read before anything else, so a change made meanwhile is always noticed next time.
  const { uid } = me, mark = await localMark(), stateDoc = await store(`${home()}/meta/state`), state = stateDoc ? read(stateDoc) : {};
  if (state.rev && state.rev === me.rev && mark === me.mark) { await keep(uid, { synced: Date.now() }); return false; }
  const remote = new Map(); let page = '';
  do {
    const r = await store(`${home()}/items?pageSize=300${page ? `&pageToken=${encodeURIComponent(page)}` : ''}`);
    for (const d of r?.documents || []) remote.set(d.name.split('/').pop(), read(d));
    page = r?.nextPageToken || '';
  } while (page);
  const [local, gone, hist] = [new Map((await db.all()).map((i) => [i.id, i])), await db.getKV('gone', {}), await db.getKV('figHist', {})];
  const up = [], newHist = {}; let changed = false;

  for (const id of new Set([...remote.keys(), ...local.keys(), ...Object.keys(gone)])) {
    const r = remote.get(id), l = local.get(id), lt = Math.max(l ? stamp(l) : 0, gone[id] || 0);
    if (r && r.updated > lt) {
      if (r.deleted) { if (l) { await db.del(id); changed = true; } continue; }
      const [item] = db.clean([{ ...parse(r.data, {}), id }]); if (!item) continue;
      if (l && l.photoAt !== item.photoAt) await db.dropPhoto(id);
      await db.put({ ...item, updated: r.updated }); changed = true;
    } else if (lt && (!r || lt > r.updated)) {
      if (!l || (gone[id] || 0) >= stamp(l)) { up.push(write(`items/${id}`, { deleted: true, updated: lt, data: '', hist: '' })); if (r?.data) up.push({ delete: `${home()}/photos/${id}` }); continue; }
      const p = await db.photo(id);
      if (p && p.length < 9e5 && !(r && !r.deleted && parse(r.data, {}).photoAt === l.photoAt)) up.push(write(`photos/${id}`, { data: p }));
    } else if (!l) continue;
    const joined = db.joinHistory(parse(r?.hist, []), hist[id]), text = JSON.stringify(joined);
    newHist[id] = joined;
    if (JSON.stringify(hist[id] || []) !== text) changed = true;
    const mine = lt >= (r?.updated || 0) ? l : null;
    if (r && !r.deleted && lt <= r.updated) { if (r.hist !== text) up.push(write(`items/${id}`, { hist: text }, true)); } // new price only, so the picture is not sent again
    else up.push(write(`items/${id}`, { deleted: false, updated: mine ? stamp(l) : r.updated, data: mine ? JSON.stringify(l) : r.data, hist: text }));
  }
  const wish = await db.getKV('wishlist', []), wishAt = await db.getKV('wishAt', 0), history = await db.getKV('history', []);
  const joinedDays = db.joinHistory(parse(state.history, []), history), firstTime = !wishAt && wish.length;
  // Lists from before the first sign-in are joined; after that the newest list wins.
  const theirs = db.wishes(parse(state.wishlist, []));
  const list = firstTime ? [...new Set([...theirs, ...wish])] : (state.wishAt || 0) > wishAt ? theirs : wish, at = firstTime ? Date.now() : Math.max(wishAt, state.wishAt || 0);
  if (JSON.stringify(list) !== JSON.stringify(wish) || JSON.stringify(joinedDays) !== JSON.stringify(history)) changed = true;
  const next = { wishlist: JSON.stringify(list), wishAt: at, history: JSON.stringify(joinedDays) };
  if (!state.rev || state.wishlist !== next.wishlist || state.history !== next.history || state.wishAt !== at) up.push(write('meta/state', next, true));
  await commit(up, next);
  // Edits made while syncing are newer than what was read, so join again instead of overwriting.
  const nowHist = await db.getKV('figHist', {}); for (const id in newHist) nowHist[id] = db.joinHistory(newHist[id], nowHist[id]);
  await db.setKV('figHist', nowHist); await db.setKV('history', db.joinHistory(joinedDays, await db.getKV('history', [])));
  if ((await db.getKV('wishAt', 0)) === wishAt) { await db.setKV('wishlist', list); await db.setKV('wishAt', at); }
  for (const i of await db.all()) if (i.photoAt && (await db.photo(i.id)) === null) { const d = await store(`${home()}/photos/${i.id}`), p = d && read(d).data; if (db.isPic(p)) await db.put(i, p); }
  // Only a pass that found nothing to do proves both sides match, so only that one lets the next sync skip.
  const same = !up.length && !changed; await keep(uid, { synced: Date.now(), rev: same ? state.rev : '', mark: same ? mark : '' });
  return changed;
}
// Deletes everything this account has stored online, then the sign-in itself. What is on this device stays.
export async function remove(password, handle, more) {
  await enterAgain(password);
  if (await codes()) throw new Error('This account runs Shelfie and holds the access codes, so it can’t be deleted here.');
  leaving = true; // or a sync in between would upload everything again
  try {
    const names = async (kind) => { const out = []; let page = ''; do { const r = await store(`${home()}/${kind}?pageSize=300&mask.fieldPaths=updated${page ? `&pageToken=${encodeURIComponent(page)}` : ''}`); out.push(...(r?.documents || []).map((d) => d.name)); page = r?.nextPageToken || ''; } while (page); return out; };
    const drop = async (list) => { for (let i = 0; i < list.length; i += 200) await store(`${DOCS}:commit`, { method: 'POST', body: JSON.stringify({ writes: list.slice(i, i + 200).map((n) => ({ delete: n })) }) }); };
    if (me.member) {
      await running?.catch(() => {});
      await drop([...(await names('items')), ...(await names('photos')), `${home()}/meta/state`, doc(`pics/${me.uid}`), ...more.map(doc)]);
      // The profile, username and membership only go together. The database checks that.
      await drop([doc(`members/${me.uid}`), doc(`profiles/${me.uid}`), ...(handle ? [doc(`handles/${handle}`)] : [])]);
      me = { ...me, member: false };
    }
    await call(`${AUTH}:delete`, { idToken: token });
    await forget();
  } finally { leaving = false; }
}
let leaving = false;
async function enterAgain(password) {
  const j = await call(`${AUTH}:signInWithPassword`, { email: me.email, password, returnSecureToken: true });
  token = j.idToken; until = Date.now() + (j.expiresIn - 120) * 1000; me = { ...me, refresh: j.refreshToken }; await db.setKV('account', me);
}
export async function signOut() {
  if (!me.member) return forget(); // nothing was stored online, so everything stays on this device
  await sync(); // throws if it cannot upload, so nothing unsaved is cleared
  me = null; token = null; until = 0; await db.wipe();
}
