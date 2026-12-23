// A guestbook on everyone's profile, where friends leave notes and stickers.
//   walls/<me>          whether mine is open. While it is off, the database lets nobody else read it or write in it.
//   walls/<me>/notes    what friends left. Each can write only as themselves, ten at most, and I can take anything down.
import * as db from '../db.js';
import { store, doc, read } from '../sync.js';
import { commit, put } from '../social.js';
import { ask } from '../pop.js';
import { S, ago, app, first, on, uid } from './core.js';
import { PACK, makeSticker } from './sticker.js';

const EACH = 10, LONG = 140, SHOWN = 9, COLORS = ['Yellow', 'Pink', 'Green', 'Blue', 'Purple', 'White'];
const W = { all: new Map(), open: new Map(), at: new Map(), more: new Set(), here: true, seen: 0 }; // here: false while the database doesn't have this yet
const isPic = (v) => v.length <= 60000 && /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(v);
const clean = (d) => { const f = read(d); return { id: d.name.split('/').pop(), by: String(f.by || ''), name: String(f.name || 'Someone').slice(0, 30), k: f.k, v: String(f.v || ''), c: COLORS[f.c] ? f.c : 0, t: Math.min(Number(f.t) || 0, Date.now()) }; };
const good = (x) => x.by && (x.k === 'note' ? !!x.v.trim() && x.v.length <= LONG : x.k === 'pack' ? Object.hasOwn(PACK, x.v) : x.k === 'pic' && isPic(x.v));
const notes = (who) => [...(W.all.get(who) || [])].sort((a, b) => b.t - a.t), fresh = () => notes(uid()).filter((x) => x.by !== uid() && x.t > W.seen).length;
async function load(who, wait = 0) {
  if (!W.here || Date.now() - (W.at.get(who) || 0) < wait) return;
  try {
    const d = await store(doc(`walls/${who}`)).catch((e) => { if (e.status === 403 && who !== uid()) return null; throw e; }), isOn = d ? read(d).on !== false : true; W.open.set(who, isOn);
    const r = isOn || who === uid() ? await store(`${doc(`walls/${who}/notes`)}?pageSize=300`) : null; W.all.set(who, (r?.documents || []).map(clean).filter(good)); W.at.set(who, Date.now());
  } catch (e) { if (e.status !== 403) throw e; if (who === uid()) W.here = false; W.open.set(who, false); W.at.set(who, Date.now()); }
}
/* Mine is looked at once when the app opens, and after that only for what is new. */
export async function sync() {
  const me = uid(); if (!W.here || !app.prof.handle) return; W.seen ||= await db.getKV('wallSeen', 0);
  if (!W.at.has(me)) return load(me); if (!W.open.get(me)) return;
  const since = W.at.get(me) - 6e5, at = Date.now(), r = await store(`${doc(`walls/${me}`)}:runQuery`, { method: 'POST', body: JSON.stringify({ structuredQuery: { from: [{ collectionId: 'notes' }], where: { fieldFilter: { field: { fieldPath: 't' }, op: 'GREATER_THAN', value: { integerValue: String(since) } } }, limit: 100 } }) });
  const m = new Map(W.all.get(me).map((x) => [x.id, x])); for (const x of r.filter((y) => y.document).map((y) => clean(y.document)).filter(good)) m.set(x.id, x); W.all.set(me, [...m.values()]); W.at.set(me, at);
}
export const unread = () => (W.here && W.open.get(uid()) ? fresh() : 0);
async function look() { const t = Math.max(0, ...notes(uid()).map((x) => x.t)); if (t > W.seen) { W.seen = t; await db.setKV('wallSeen', t); } app.dot(); }
async function leave(who, k, v, c = 0) {
  await load(who); if (!W.open.get(who)) throw new Error('Their guestbook is off right now.');
  const mine = W.all.get(who).filter((x) => x.by === uid()).sort((a, b) => a.t - b.t), used = new Set(mine.map((x) => x.id)); let id = Array.from({ length: EACH }, (_, i) => `${uid()}_${i}`).find((i) => !used.has(i)) || mine[0].id; // the oldest one makes room
  const x = { by: uid(), name: (app.prof.name || app.prof.handle).slice(0, 30), k, v, c, t: Date.now() }; await commit([put(`walls/${who}/notes/${id}`, x)]); W.all.set(who, [...W.all.get(who).filter((y) => y.id !== id), { id, ...x }]);
}
async function drop(who, id) { await commit([{ delete: doc(`walls/${who}/notes/${id}`) }]); W.all.set(who, W.all.get(who).filter((x) => x.id !== id)); }
// What to clear when a friendship ends, or when an account is deleted.
export async function traces(who) {
  const names = async (u) => ((await store(`${doc(`walls/${u}/notes`)}?pageSize=300&mask.fieldPaths=by`))?.documents || []).map((d) => [`walls/${u}/notes/${d.name.split('/').pop()}`, read(d).by]), quiet = (p) => p.catch((e) => { if (e.status === 403) return []; throw e; });
  if (who === uid()) return [...(await quiet(names(who))).map(([p]) => p), ...(W.here ? [`walls/${who}`] : [])];
  // A guestbook that is off can't be read, but what I left there is always at one of these places.
  if (!W.here) return []; return [...Array.from({ length: EACH }, (_, i) => `walls/${who}/notes/${uid()}_${i}`), ...(await quiet(names(uid()))).filter(([, by]) => by === who).map(([p]) => p)];
}
export const reset = () => { for (const m of [W.all, W.open, W.at, W.more]) m.clear(); W.here = true; W.seen = 0; };

/* ---- drawing ---- */
const tilt = (id) => ([...id].reduce((n, c) => (n * 31 + c.charCodeAt(0)) >>> 0, 7) % 9) - 4;
const art = (x) => (x.k === 'note' ? `<span class="stuck c${x.c}"><span>${app.esc(x.v)}</span></span>` : `<img src="${x.k === 'pack' ? `img/stickers/${x.v}.svg` : app.esc(x.v)}" alt="${x.k === 'pack' ? PACK[x.v] : 'Sticker'}" draggable="false">`);
const by = (x) => (x.by === uid() ? 'You' : app.esc(app.people.has(x.by) ? first(x.by) : x.name.split(' ')[0]));
const sheet = () => document.querySelector('#sheet');
function paint(who) {
  const box = document.querySelector('#wall'); if (!box || box.dataset.of !== who) return; const me = who === uid(), l = notes(who), all = W.more.has(who), shown = all ? l : l.slice(0, SHOWN);
  if (!W.here || !W.at.has(who) || !me && !W.open.get(who)) { box.innerHTML = ''; return; }
  if (me && !W.open.get(who)) { box.innerHTML = '<h2>Guestbook</h2><div class="note"><p>Your guestbook is off. Friends can’t see it or write in it.</p><button type="button" class="btn alt" data-wallon>Turn it on</button></div>'; on(box, '[data-wallon]', () => turn(true)); return; }
  box.innerHTML = `<h2>Guestbook</h2>${l.length ? `<div class="wall">${shown.map((x) => `<button type="button" class="left" data-left="${app.esc(x.id)}" style="--r:${tilt(x.id)}deg" aria-label="${x.k === 'note' ? 'Note' : 'Sticker'} from ${by(x)}">${art(x)}<small>${x.by === uid() ? by(x) : app.named(x.by, by(x))}${me && x.by !== uid() && x.t > W.seen ? ' <i>new</i>' : ''}</small></button>`).join('')}</div>${l.length > shown.length ? `<button type="button" class="link" data-wallall style="margin:4px 0 12px">See all ${l.length}</button>` : ''}` : `<p class="soft">${me ? 'Nothing yet. Friends can leave notes and stickers here.' : 'Nothing yet. Be the first to sign it.'}</p>`}
    ${me ? '<button type="button" class="link quiet2" data-walloff>Turn off my guestbook</button>' : `<button type="button" class="btn alt wide" data-sign style="background:var(--card)">Sign ${app.esc(first(who))}’s guestbook</button>`}`;
  on(box, '[data-wallall]', () => { W.more.add(who); paint(who); }); on(box, '[data-sign]', () => sign(who)); on(box, '[data-left]', (b, d) => about(who, l.find((x) => x.id === d.left)));
  on(box, '[data-walloff]', async () => { if (await ask('Turn off your guestbook?', 'Friends can’t see it or write in it until you turn it back on. Nothing in it is deleted.', 'Turn off')) await turn(false); });
}
async function turn(yes) { await commit([put(`walls/${uid()}`, { on: yes })]); W.open.set(uid(), yes); paint(uid()); app.toast(yes ? 'Your guestbook is on' : 'Your guestbook is off'); }
function about(who, x) {
  app.panel(x.k === 'note' ? 'Note' : 'Sticker', `<div class="hero">${x.k === 'note' ? `<p class="bignote c${x.c}">${app.esc(x.v)}</p>` : art(x)}</div><p style="text-align:center">From ${x.by === uid() ? 'you' : app.named(x.by, app.esc(app.people.get(x.by)?.name || x.name))}, ${ago(x.t).replace(/^[JY]/, (c) => c.toLowerCase())}</p><div class="row" style="margin-bottom:24px">${who === uid() && app.people.has(x.by) ? `<a class="btn" href="#friend/${app.esc(x.by)}" data-close>Visit back</a>` : ''}${who === uid() || x.by === uid() ? '<button type="button" class="btn alt" data-unstick>Take it down</button>' : ''}</div>`);
  on(sheet(), '[data-unstick]', async () => { await drop(who, x.id); app.close(); paint(who); app.toast('Taken down'); });
}
function sign(who) {
  let tab = 'note', c = 0; const name = app.esc(first(who)), done = async (k, v) => { await leave(who, k, v, c); app.close(); paint(who); app.toast(`You signed ${first(who)}’s guestbook`); };
  app.panel(`Sign ${name}’s guestbook`, `<div class="seg" role="group" aria-label="What to leave">${[['note', 'Note'], ['stick', 'Sticker']].map(([k, n]) => `<button type="button" data-wtab="${k}">${n}</button>`).join('')}</div><div id="wbox"></div><p class="soft small" style="margin:14px 0 26px;text-align:center">${name} and ${name}’s friends can see it, with your name.</p>`);
  const draw = () => {
    const box = sheet().querySelector('#wbox'); sheet().querySelectorAll('[data-wtab]').forEach((b) => b.setAttribute('aria-pressed', b.dataset.wtab === tab));
    if (tab === 'note') {
      box.innerHTML = `<form id="wf" novalidate><label class="sr" for="wt">Note</label><textarea id="wt" class="write c${c}" rows="4" maxlength="${LONG}" placeholder="Your shelf is the cutest!"></textarea><div class="dots" role="group" aria-label="Paper">${COLORS.map((n, i) => `<button type="button" class="c${i}" data-paper="${i}" aria-label="${n}" aria-pressed="${i === c}"></button>`).join('')}</div><p class="err" role="alert"></p><button class="btn wide">Leave it</button></form>`;
      const t = box.querySelector('textarea'), err = box.querySelector('.err'); box.querySelectorAll('[data-paper]').forEach((b) => { b.onclick = () => { c = Number(b.dataset.paper); t.className = `write c${c}`; box.querySelectorAll('[data-paper]').forEach((o) => o.setAttribute('aria-pressed', o === b)); }; });
      box.querySelector('form').onsubmit = async (e) => { e.preventDefault(); const v = t.value.trim().replace(/\s+/g, ' '), b = box.querySelector('.btn'); if (!v) { err.textContent = 'Write something first.'; return; } b.disabled = true; try { await done('note', v); } catch (x) { err.textContent = x.message; b.disabled = false; } };
    } else {
      box.innerHTML = `<div class="stickers"><label class="add" aria-label="Make one from a photo"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg><small>Your photo</small><input class="sr" type="file" accept="image/*"></label>${Object.entries(PACK).map(([k, n]) => `<button type="button" data-wpack="${k}" aria-label="${n}"><img src="img/stickers/${k}.svg" alt=""></button>`).join('')}</div><div id="smake"></div>`;
      on(box, '[data-wpack]', (b, d) => done('pack', d.wpack)); box.querySelector('input').onchange = async (e) => { const f = e.target.files[0]; e.target.value = ''; if (!f) return; const m = box.querySelector('#smake'); try { await makeSticker(m, f, (src) => done('pic', src)); m.scrollIntoView({ block: 'nearest' }); } catch (x) { app.toast(x.message); } };
    }
  };
  sheet().querySelectorAll('[data-wtab]').forEach((b) => { b.onclick = () => { tab = b.dataset.wtab; draw(); }; }); draw();
}
const place = (who) => `<div id="wall" data-of="${app.esc(who)}"></div>`;
export const friend = (p) => place(p.uid);
export const mine = () => (uid() && app.prof.handle && S.loadedAt ? place(uid()) : '');
export function wire(root) {
  const box = root.querySelector('#wall'); if (!box) return; const who = box.dataset.of; paint(who);
  load(who, 2e4).then(() => { paint(who); if (who === uid()) setTimeout(() => { if (document.querySelector('#wall')?.dataset.of === who) look().catch(() => {}); }, 1500); }).catch(() => {});
}
