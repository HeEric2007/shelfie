// Shelves a few friends fill together.
//   groups/<id>          its name, style and who is in it. Joining always needs the invited person's own yes.
//   groups/<id>/things   what is on it: figures, wanted spots, notes and stickers. Each has a place, a tilt and a size.
// Places are in thousandths of the shelf's width, so it looks the same on every screen.
import * as db from '../db.js';
import { store, doc, read } from '../sync.js';
import { commit, put, find } from '../social.js';
import { ask } from '../pop.js';
import { app, first, friendList, list, meFirst, on, uid } from './core.js';
import { makeSticker, PACK } from './sticker.js';
import * as goal from './goal.js';

const MAX = 8, EACH = 40, ROW = 400, LEAST = 3, MOST = 20;
const R = { groups: null, things: new Map(), at: 0 };
const isGroup = (id) => typeof id === 'string' && /^[a-z0-9]{12,24}$/.test(id), people = (d, k) => (d.fields[k]?.arrayValue?.values || []).map((v) => v.stringValue).filter((u) => typeof u === 'string');
const whole = (n, lo, hi, d) => (Number.isFinite(n) ? Math.round(Math.min(hi, Math.max(lo, n))) : d);
// Everything that arrives from another person goes through these.
const cleanGroup = (d) => { const f = read(d); return { id: d.name.split('/').pop(), name: String(f.name || 'Our shelf').slice(0, 40), look: db.isTheme(f.look) ? f.look : '', banner: db.isBanner(f.banner) ? f.banner : 'b1', by: String(f.by || ''), people: people(d, 'people'), invited: people(d, 'invited') }; };
const okThing = { who: (v) => v.length <= 30, part: (v) => goal.okPart(v), fig: (v) => app.figOf.has(v), want: (v) => app.figOf.has(v), note: (v) => !!v.trim() && v.length <= 90, pack: (v) => Object.hasOwn(PACK, v), pic: (v) => v.length <= 60000 && /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(v) };
const cleanThing = (d) => { const f = read(d); return { id: d.name.split('/').pop(), by: String(f.by || ''), k: f.k, v: String(f.v || ''), x: whole(f.x, 0, 1000, 500), y: whole(f.y, 0, 9000, ROW), turn: whole(f.turn, -180, 180, 0), size: whole(f.size, 40, 250, 100), t: Number(f.t) || 0 }; };
const good = (x) => Object.hasOwn(okThing, x.k) && okThing[x.k](x.v);
const rows = async (field) => (await find.raw('groups', field, 'ARRAY_CONTAINS', uid())).map(cleanGroup).filter((g) => isGroup(g.id));
// Not everyone on a shelf is friends with everyone else, so each person leaves the name they go by.
const called = (u) => [...R.things.values()].flat().find((x) => x.k === 'who' && x.by === u)?.v.split(' ')[0];
const byName = (u) => (u === uid() ? 'You' : app.esc(app.people.has(u) ? first(u) : called(u) || 'Someone')), mineIn = () => (R.groups || []).filter((g) => g.people.includes(uid())), asked = () => (R.groups || []).filter((g) => g.invited.includes(uid()));

/* ---- loading ---- */
export async function sync() {
  if (Date.now() - R.at < 15e3 && R.groups) return;
  try { const [a, b] = await Promise.all([rows('people'), rows('invited')]); R.groups = [...a, ...b]; R.at = Date.now(); } catch (e) { if (e.status !== 403) throw e; R.groups = null; return; } // not switched on in this database yet
  await tidy();
}
let edits = 0; // counts my own changes, so an answer that left before one of them can't undo it on screen
const load = async (id, still = () => true) => { const r = await store(`${doc(`groups/${id}/things`)}?pageSize=300`), two = r?.nextPageToken ? await store(`${doc(`groups/${id}/things`)}?pageSize=300&pageToken=${encodeURIComponent(r.nextPageToken)}`) : null; const l = [...(r?.documents || []), ...(two?.documents || [])].map(cleanThing).filter(good); if (still()) R.things.set(id, l); return l; };
async function signIn(g) { const l = R.things.get(g.id) || await load(g.id), old = l.filter((x) => x.k === 'who' && x.by === uid()), name = (app.prof.name || app.prof.handle).slice(0, 30); if (old.length === 1 && old[0].v === name) return; if (old.length) await drop(g.id, old); await place(g, 'who', name, { x: 0, y: 0, size: 100 }); }
// A figure that left my collection leaves the shelves too.
const gone = (l) => l.filter((x) => x.k === 'fig' && x.by === uid() && !app.owned(x.v));
let had = null;
async function tidy() {
  const now = JSON.stringify([...new Set(app.items.map((i) => i.figId))].sort()); if (had === now) return; had = now;
  for (const g of mineIn()) { const l = await load(g.id), out = gone(l), old = goal.stale(l); if (out.length) await drop(g.id, out);
    if (old.length) { edits++; await commit(old.map(({ x, v }) => put(`groups/${g.id}/things/${x.id}`, { v }, { updateMask: { fieldPaths: ['v'] }, currentDocument: { exists: true } }))); R.things.set(g.id, R.things.get(g.id).map((x) => { const n = old.find((o) => o.x.id === x.id); return n ? { ...x, v: n.v } : x; })); edits++; } }
}
async function drop(id, l) { edits++; for (let i = 0; i < l.length; i += 9) await commit(l.slice(i, i + 9).map((x) => ({ delete: doc(`groups/${id}/things/${x.id}`) }))); R.things.set(id, (R.things.get(id) || []).filter((x) => !l.some((y) => y.id === x.id))); edits++; }
export const news = () => asked().length;
export const reset = () => { R.groups = null; R.things.clear(); R.at = 0; had = null; };
// Everything of mine on shared shelves, for when an account is deleted.
export async function leaveAll() { R.at = 0; await sync(); for (const g of asked()) await answer(g, false); for (const g of mineIn()) await leave(g); }

/* ---- who is in ---- */
const edit = (g, f) => commit([put(`groups/${g.id}`, f, { updateMask: { fieldPaths: Object.keys(f) }, currentDocument: { exists: true } })]);
const fresh = async (g) => { const d = await store(doc(`groups/${g.id}`)); if (!d) throw new Error('That shelf isn’t there anymore.'); return Object.assign(g, cleanGroup(d)); };
async function answer(g, yes) { await fresh(g); const invited = g.invited.filter((u) => u !== uid()); await edit(g, yes ? { people: [...g.people, uid()], invited } : { invited }); }
async function leave(g) {
  await fresh(g); const l = await load(g.id), rest = g.people.filter((u) => u !== uid());
  if (!rest.length) { await drop(g.id, l); await commit([{ delete: doc(`groups/${g.id}`) }]); return; }
  await drop(g.id, l.filter((x) => x.by === uid())); await edit(g, { people: rest, by: g.by === uid() ? rest[0] : g.by });
}
const again = async () => { R.at = 0; await sync(); };

/* ---- on the Friends page ---- */
const faces = (l) => `<span class="faces">${l.slice(0, 5).map((u) => app.face(u === uid() ? app.me() : app.people.get(u) || {})).join('')}</span>`;
export function page() {
  if (!R.groups || !friendList().length && !R.groups.length) return '';
  return `<h2>Shared shelves</h2>${asked().map((g) => `<div class="note"><p><b>${byName(g.by)}</b> invited you to <b>${app.esc(g.name)}</b>, a shelf you fill together.</p><div class="row"><button type="button" class="btn" data-join="${g.id}">Join</button><button type="button" class="btn alt" data-pass="${g.id}">No thanks</button></div></div>`).join('')}
    ${mineIn().map((g) => `<a class="note group" href="#friends/${g.id}">${faces(g.people)}<span><b>${app.esc(g.name)}</b><small>${list(meFirst(g.people).map(byName))}</small></span><i aria-hidden="true">›</i></a>`).join('')}
    <button type="button" class="btn alt wide" data-newroom style="background:var(--card);margin-bottom:14px">${mineIn().length ? 'Start another shelf' : 'Start a shelf together'}</button>`;
}
export function wire(root) {
  on(root, '[data-join]', async (b, d) => { const g = R.groups.find((x) => x.id === d.join); await answer(g, true); await again(); const now = R.groups.find((x) => x.id === g.id); if (now) await signIn(now); app.dot(); app.toast('You’re in!'); location.hash = `#friends/${g.id}`; });
  on(root, '[data-pass]', async (b, d) => { await answer(R.groups.find((x) => x.id === d.pass), false); await again(); app.dot(); app.render(true); });
  on(root, '[data-newroom]', () => settings(null));
}

/* ---- name, style, banner and people ---- */
const sheet = () => document.querySelector('#sheet'), $ = (s, r = document) => r.querySelector(s);
function settings(g) {
  let look = g?.look || '', banner = g?.banner || 'b1'; const invite = new Set(), room = MAX - (g ? g.people.length + g.invited.length : 1), free = friendList().filter((l) => !g || !g.people.includes(l.who) && !g.invited.includes(l.who));
  const person = (u, note, end = '') => `<li>${app.face(u === uid() ? app.me() : app.people.get(u) || {})}<span><b>${byName(u)}</b><small>${note}</small></span>${end}</li>`;
  const out = (u) => (g.by === uid() && u !== uid() ? `<button type="button" class="btn alt" data-out="${app.esc(u)}">Remove</button>` : '');
  app.panel(g ? 'Shelf settings' : 'Start a shelf', `<form id="rf" novalidate><label>Name<input name="name" maxlength="40" autocomplete="off" placeholder="like Our dream shelf" value="${app.esc(g?.name || '')}"></label>
    ${g ? `<div class="field"><span>Who’s in</span><ul class="codes ppl">${g.people.map((u) => person(u, u === g.by ? 'Started it' : 'Can add and move things', out(u))).join('')}${g.invited.map((u) => person(u, 'Invited, hasn’t answered yet', out(u))).join('')}</ul></div>` : ''}
    <div class="field"><span>Invite friends</span>${free.length && room > 0 ? `<p class="soft small" style="font-weight:400;margin:4px 0">Up to ${MAX} people. They choose whether to join.</p>${free.map((l) => `<label class="tick"><input type="checkbox" name="inv" value="${app.esc(l.who)}">${app.esc(app.people.get(l.who).name)}</label>`).join('')}` : `<p class="soft small" style="font-weight:400;margin:4px 0">${room > 0 ? 'All your friends are already here.' : `It’s full. A shelf holds ${MAX} people.`}</p>`}</div>
    <div class="field"><span>Shelf style</span><div class="strip wide">${Object.entries(db.THEMES).map(([k, n]) => `<button type="button" data-rlook="${k}" aria-label="${n}"><span class="sample shelf look look-${k}"><span class="fig"><span class="pic"></span></span></span><small>${n}</small></button>`).join('')}</div></div>
    <div class="field"><span>Banner</span><div class="strip wide">${Object.entries(db.BANNERS).map(([k, n]) => `<button type="button" data-rban="${k}" aria-label="${n}"><div class="cover ${k}"></div></button>`).join('')}</div></div>
    <p class="err" id="rerr" role="alert"></p><div class="save"><button class="btn wide">${g ? 'Save' : 'Start the shelf'}</button></div>${g ? '<p style="text-align:center"><button type="button" class="link" id="rleave">Leave this shelf</button></p>' : ''}</form>`);
  const f = $('#rf'), mark = () => { sheet().querySelectorAll('[data-rlook]').forEach((b) => b.setAttribute('aria-pressed', b.dataset.rlook === look)); sheet().querySelectorAll('[data-rban]').forEach((b) => b.setAttribute('aria-pressed', b.dataset.rban === banner)); }; mark();
  sheet().querySelectorAll('[data-rlook]').forEach((b) => { b.onclick = () => { look = b.dataset.rlook; mark(); }; }); sheet().querySelectorAll('[data-rban]').forEach((b) => { b.onclick = () => { banner = b.dataset.rban; mark(); }; });
  on(sheet(), '[data-out]', async (b, d) => { const n = byName(d.out); if (!await ask(`Remove ${n.replace(/&#?\w+;/g, '')}?`, 'What they put on this shelf comes off too.', 'Remove')) return; await fresh(g); await drop(g.id, (await load(g.id)).filter((x) => x.by === d.out)); await edit(g, { people: g.people.filter((u) => u !== d.out), invited: g.invited.filter((u) => u !== d.out) }); await again(); app.close(); app.render(true); app.toast('Removed'); });
  if (g) on(sheet(), '#rleave', async () => { if (!await ask('Leave this shelf?', g.people.length > 1 ? 'Everything you put on it comes off. The others keep the rest.' : 'You’re the only one here, so the shelf will be deleted.', 'Leave')) return; await leave(g); await again(); app.close(); location.hash = '#friends'; app.toast('You left the shelf'); });
  f.onsubmit = async (e) => {
    e.preventDefault(); const b = $('.save button', f), say = (t) => { $('#rerr').textContent = t; }, name = f.elements.name.value.trim(); if (!name) return say('Give the shelf a name first.');
    f.querySelectorAll('[name=inv]:checked').forEach((c) => invite.add(c.value)); if (invite.size > room) return say(`There’s room for ${room} more.`);
    b.disabled = true; say('');
    try {
      let at = g; if (g) await edit(g, { name, look, banner }); else { at = { id: crypto.randomUUID().replace(/-/g, '').slice(0, 20), name, look, banner, by: uid(), people: [uid()], invited: [] }; const { id, ...rest } = at; await commit([put(`groups/${id}`, { ...rest, made: Date.now() }, { currentDocument: { exists: false } })]); await signIn(at); }
      for (const u of invite) { await fresh(at); await edit(at, { invited: [...at.invited, u] }); }
      await again(); app.close(); app.toast(invite.size ? 'Invite sent' : 'Saved'); if (g) app.render(true); else location.hash = `#friends/${at.id}`;
    } catch (err) { if (f.isConnected) { say(err.message); b.disabled = false; } }
  };
}

/* ---- the shelf itself ---- */
const view = { id: '', edit: false, pick: '' }; let busy = 0, saving = Promise.resolve();
const wide = { fig: 24, want: 24, note: 27, pack: 17, pic: 25 }; // hundredths of the shelf's width at normal size
const label = (x) => (x.k === 'fig' ? `${app.figOf.get(x.v).name}, from ${byName(x.by)}` : x.k === 'want' ? `Wanted: ${app.figOf.get(x.v).name}` : x.k === 'note' ? `Note from ${byName(x.by)}` : `Sticker from ${byName(x.by)}`);
const inner = (x) => (x.k === 'fig' ? app.pic(app.figOf.get(x.v).img) : x.k === 'want' ? `${app.pic(app.figOf.get(x.v).img)}<em>Wanted</em>` : x.k === 'note' ? `<span>${app.esc(x.v)}</span><small>${byName(x.by)}</small>` : `<img src="${x.k === 'pack' ? `img/stickers/${x.v}.svg` : app.esc(x.v)}" alt="" draggable="false">`);
const put2 = (el, x) => { el.style.setProperty('--x', x.x / 10); el.style.setProperty('--y', x.y / 10); el.style.setProperty('--r', `${x.turn}deg`); el.style.setProperty('--w', (wide[x.k] * x.size) / 100); };
const stands = (x) => x.k === 'fig' || x.k === 'want';
const height = (l) => Math.min(MOST, Math.max(LEAST, ...l.map((x) => Math.ceil(x.y / ROW))) + (view.edit ? 1 : 0));
const mayRemove = (g, x) => x.by === uid() || g.by === uid();

export function full(el, id) {
  const g = isGroup(id) && mineIn().find((x) => x.id === id);
  if (view.id !== id) Object.assign(view, { id, edit: false, pick: '' });
  if (!g) { el.innerHTML = `<a class="back" href="#friends">‹ Friends</a><p>${R.groups ? 'This shelf isn’t available. You may need to accept the invite first.' : 'Loading…'}</p>`; if (!R.groups) sync().then(() => { R.groups ??= []; if (location.hash === `#friends/${id}`) app.render(true); }).catch((e) => { const p = $('p', el); if (p) p.textContent = e.message; }); return; }
  const l = R.things.get(id); if (!l) load(id).then(() => { if (location.hash === `#friends/${id}`) app.render(true); }).catch((e) => app.toast(e.message));
  else if (l && !l.some((x) => x.k === 'who' && x.by === uid())) signIn(g).catch(() => {});
  const all = (l || []).filter((x) => x.k !== 'who' && x.k !== 'part'), n = all.filter((x) => x.k === 'fig').length;
  el.innerHTML = `<a class="back" href="#friends">‹ Friends</a><div class="top"><div class="cover ${g.banner}"></div></div><div class="roomhead"><div><h1>${app.esc(g.name)}</h1><p class="soft small">${list(meFirst(g.people).map(byName))}${g.invited.length ? `, ${g.invited.length} invited` : ''}</p></div>${faces(g.people)}</div>
    <div class="row roomacts">${view.edit ? '<button type="button" class="btn" data-done>Done</button>' : '<button type="button" class="btn" data-addto>Add to it</button><button type="button" class="btn alt" data-arrange>Arrange</button>'}<button type="button" class="btn alt" data-rset>Settings</button></div>
    ${view.edit ? '<p class="soft small" role="status">Drag anything to move it. Tap it to resize, tilt or remove it.</p>' : ''}
    <div class="room look ${g.look ? `look-${g.look}` : ''} ${view.edit ? 'editing' : ''}">${Array.from({ length: height(all) }, () => '<div class="board"></div>').join('')}${[...all].sort((a, b) => stands(b) - stands(a) || a.t - b.t).map((x) => `<button type="button" class="thing is-${x.k}" data-thing="${app.esc(x.id)}" aria-label="${label(x)}">${inner(x)}</button>`).join('')}${l && !all.length ? '<p class="empty"><span>Nothing here yet.<br>Tap <b>Add to it</b> to put up the first figure.</span></p>' : ''}</div>
    <div id="tools"></div><p class="soft small" style="margin-top:14px">${l ? `${n} figure${n === 1 ? '' : 's'} on this shelf. ` : ''}Only the people in it can see it.</p>${l && !view.edit ? goal.section(g, l, { name: byName, faces }) : ''}`;
  const room = $('.room', el), els = new Map([...el.querySelectorAll('[data-thing]')].map((b) => [b, all.find((x) => x.id === b.dataset.thing)])); for (const [b, x] of els) put2(b, x);
  on(el, '[data-arrange]', () => { view.edit = true; app.render(true); }); on(el, '[data-done]', () => { view.edit = false; view.pick = ''; app.render(true); });
  on(el, '[data-rset]', () => settings(g)); on(el, '[data-addto]', () => adding(g));
  if (l && !view.edit) goal.wire(el, g, l, { name: byName, place, drop, again: () => app.render(true) });
  if (view.edit) { moving(g, room, els); tools(g, els); } else for (const [b, x] of els) b.onclick = () => about(g, x);
}
const keep = (g, x) => { const f = { x: x.x, y: x.y, turn: x.turn, size: x.size }; busy++; saving = saving.then(() => commit([put(`groups/${g.id}/things/${x.id}`, f, { updateMask: { fieldPaths: Object.keys(f) }, currentDocument: { exists: true } })])).catch((e) => app.toast(e.message)).finally(() => { busy--; }); return saving; };
function moving(g, room, els) {
  for (const [b, x] of els) {
    let from = null;
    b.addEventListener('pointerdown', (e) => { if (!e.isPrimary || e.button) return; const r = room.getBoundingClientRect(); from = { id: e.pointerId, px: e.clientX, py: e.clientY, x: x.x, y: x.y, k: 1000 / r.width, far: false, max: (r.height * 1000) / r.width }; try { b.setPointerCapture(e.pointerId); } catch { /* already let go */ } });
    b.addEventListener('pointermove', (e) => { if (!from || e.pointerId !== from.id) return; const dx = e.clientX - from.px, dy = e.clientY - from.py; if (!from.far && Math.hypot(dx, dy) < 6) return; if (!from.far) { from.far = true; busy++; b.classList.add('held'); } put2(b, { ...x, x: whole(from.x + dx * from.k, 0, 1000), y: whole(from.y + dy * from.k, 60, from.max) }); from.nx = whole(from.x + dx * from.k, 0, 1000); from.ny = whole(from.y + dy * from.k, 60, Math.min(9000, from.max)); });
    const end = (ok) => { if (!from) return; const f = from; from = null; if (!f.far) return; busy--; b.classList.remove('held'); if (ok) { x.x = f.nx; x.y = stands(x) ? Math.max(1, Math.round((f.ny - 40) / ROW)) * ROW : f.ny; x.y = Math.min(x.y, Math.floor(f.max / ROW) * ROW || ROW); keep(g, x); } put2(b, x); b.dataset.moved = '1'; setTimeout(() => delete b.dataset.moved, 80); };
    b.addEventListener('pointerup', () => end(true)); b.addEventListener('pointercancel', () => end(false));
    b.addEventListener('touchmove', (e) => { if (e.cancelable) e.preventDefault(); }, { passive: false }); // the page stays still while something is held
    b.addEventListener('dragstart', (e) => e.preventDefault()); b.addEventListener('contextmenu', (e) => e.preventDefault());
    b.onclick = () => { if (b.dataset.moved) return; view.pick = view.pick === x.id ? '' : x.id; tools(g, els); };
  }
}
function tools(g, els) {
  const box = $('#tools'), [b, x] = [...els].find(([, t]) => t.id === view.pick) || []; for (const e of els.keys()) e.classList.toggle('on', e === b);
  if (!x) { box.innerHTML = ''; return; }
  box.innerHTML = `<div class="tools" role="group" aria-label="${label(x)}"><button type="button" data-t="small" aria-label="Smaller">−</button><button type="button" data-t="big" aria-label="Bigger">+</button><button type="button" data-t="left" aria-label="Tilt left">↺</button><button type="button" data-t="right" aria-label="Tilt right">↻</button>${mayRemove(g, x) ? '<button type="button" data-t="off">Remove</button>' : ''}</div>`;
  box.querySelectorAll('[data-t]').forEach((t) => { t.onclick = async () => {
    const d = t.dataset.t; if (d === 'off') { t.disabled = true; try { await drop(g.id, [x]); view.pick = ''; app.render(true); } catch (e) { app.toast(e.message); t.disabled = false; } return; }
    if (d === 'small') x.size = whole(x.size - 15, 40, 250); if (d === 'big') x.size = whole(x.size + 15, 40, 250); if (d === 'left') x.turn = whole(x.turn - 8, -180, 180); if (d === 'right') x.turn = whole(x.turn + 8, -180, 180); put2(b, x); clearTimeout(tools.wait); tools.wait = setTimeout(() => keep(g, x), 500);
  }; });
}
// What something is and who put it there.
function about(g, x) {
  const f = stands(x) && app.figOf.get(x.v), mine = f && app.owned(x.v), me = x.by === uid();
  app.panel(f ? app.esc(f.name) : x.k === 'note' ? 'Note' : 'Sticker', `<div class="hero">${f ? app.pic(f.img) : x.k === 'note' ? `<p class="bignote">${app.esc(x.v)}</p>` : `<img src="${x.k === 'pack' ? `img/stickers/${x.v}.svg` : app.esc(x.v)}" alt="">`}</div>
    <p style="text-align:center">${x.k === 'want' ? `${me ? 'You want' : `${byName(x.by)} wants`} this one on the shelf.${mine ? ' You have it!' : ' Whoever gets it can fill the spot.'}` : `Put up by ${me ? 'you' : byName(x.by)}.`}</p>
    ${x.k === 'want' && mine ? '<button type="button" class="btn wide" data-fill style="margin-bottom:10px">Fill the spot with mine</button>' : ''}<div class="row" style="margin-bottom:24px">${f ? `<button type="button" class="btn alt" data-fig="${f.id}">Open figure</button>` : ''}${mayRemove(g, x) ? '<button type="button" class="btn alt" data-offit>Take it off</button>' : ''}</div>`);
  on(sheet(), '[data-offit]', async () => { await drop(g.id, [x]); app.close(); app.render(true); });
  on(sheet(), '[data-fill]', async () => { await place(g, 'fig', x.v, x); await drop(g.id, [x]); app.close(); app.render(true); app.burst(true); app.toast('You filled the spot!'); });
}

/* ---- adding ---- */
// The next open place: along the boards for figures, scattered for the rest.
function spot(l, k) {
  if (stands({ k })) for (let r = 1; r <= MOST; r++) for (const x of [140, 380, 620, 860]) if (!l.some((t) => stands(t) && t.y === r * ROW && Math.abs(t.x - x) < 130)) return { x, y: r * ROW };
  return { x: 250 + Math.floor(Math.random() * 500), y: 260 + Math.floor(Math.random() * 500) };
}
async function place(g, k, v, at) {
  edits++;
  const l = await load(g.id), used = new Set(l.filter((x) => x.by === uid()).map((x) => Number(x.id.split('_')[1]))), n = Array.from({ length: EACH }, (_, i) => i).find((i) => !used.has(i));
  if (n === undefined) throw new Error(`You can put up ${EACH} things on one shelf. Take something off first.`);
  const x = { id: `${uid()}_${n}`, by: uid(), k, v, turn: k === 'fig' || k === 'want' || k === 'who' || k === 'part' ? 0 : Math.floor(Math.random() * 17) - 8, size: 100, ...(at ? { x: at.x, y: at.y, size: at.size } : spot(l, k)), t: Date.now() }, { id, ...f } = x;
  await commit([put(`groups/${g.id}/things/${id}`, f, { currentDocument: { exists: false } })]); R.things.set(g.id, [...(R.things.get(g.id) || []), x]); edits++;
}
function adding(g) {
  const on2 = new Set((R.things.get(g.id) || []).filter((x) => x.k === 'fig' && x.by === uid()).map((x) => x.v)), mine = [...new Set([...app.items].sort((a, b) => b.added - a.added).map((i) => i.figId))].filter((id) => app.figOf.has(id) && !on2.has(id));
  const all = app.catalog.flatMap((s) => s.figs), grid = (l, attr) => `<div class="shelf flush pick2">${l.map((f) => `<button type="button" class="fig" ${attr}="${f.id}"><span class="pic">${app.pic(f.img)}</span><b>${app.esc(f.name)}</b><small>${app.esc(app.seriesOf.get(f.id).name)}</small></button>`).join('')}${app.gaps(l.length)}</div><div style="height:26px"></div>`;
  const tabs = [['fig', 'Figure'], ['want', 'Wanted'], ['note', 'Note'], ['stick', 'Sticker']]; let tab = 'fig';
  const go = async (k, v) => { await place(g, k, v); app.close(); app.render(true); app.toast(k === 'want' ? 'Wanted spot added' : 'It’s on the shelf'); };
  const draw = () => {
    const box = $('#addbox'); sheet().querySelectorAll('[data-atab]').forEach((b) => b.setAttribute('aria-pressed', b.dataset.atab === tab));
    if (tab === 'fig') { box.innerHTML = mine.length ? `<p class="soft small">From your collection. Everyone here will see it’s yours.</p>${grid(mine.map((id) => app.figOf.get(id)), 'data-putfig')}` : `<p class="soft">${on2.size ? 'Everything you own is already on this shelf.' : 'Add a figure to your collection first, then you can put it here.'}</p>`; on(box, '[data-putfig]', (b, d) => go('fig', d.putfig)); }
    if (tab === 'want') { box.innerHTML = '<p class="soft small">Leaves an empty spot for a figure you hope someone finds.</p><label>Search<input type="search" id="wq" placeholder="rabbit, apple…" autocomplete="off"></label><div id="wl"></div>'; const find2 = () => { const q = $('#wq').value.toLowerCase().trim().split(/\s+/).filter(Boolean), l = q.length ? all.filter((f) => q.every((w) => `${f.name} ${app.seriesOf.get(f.id).name}`.toLowerCase().includes(w))).slice(0, 45) : [...app.wish].filter((id) => app.figOf.has(id)).slice(0, 45).map((id) => app.figOf.get(id)); $('#wl').innerHTML = `${q.length ? '' : l.length ? '<p class="soft small">From your wishlist:</p>' : ''}${l.length ? grid(l, 'data-putwant') : q.length ? '<p class="soft">Nothing matches.</p>' : ''}`; on(box, '[data-putwant]', (b, d) => go('want', d.putwant)); }; $('#wq').oninput = find2; find2(); }
    if (tab === 'note') { box.innerHTML = '<form id="nf" novalidate><label>Note<textarea name="t" rows="2" maxlength="90" placeholder="Found this one in Japan!"></textarea></label><p class="err" id="nerr" role="alert"></p><button class="btn wide" style="margin-bottom:26px">Stick it up</button></form>'; $('#nf').onsubmit = async (e) => { e.preventDefault(); const t = e.target.elements.t.value.trim().replace(/\s+/g, ' '), b = $('button', e.target); if (!t) { $('#nerr').textContent = 'Write something first.'; return; } b.disabled = true; try { await go('note', t); } catch (x) { $('#nerr').textContent = x.message; b.disabled = false; } }; }
    if (tab === 'stick') { box.innerHTML = `<div class="stickers"><label class="add" aria-label="Make one from a photo"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg><small>Your photo</small><input class="sr" type="file" accept="image/*" id="sfile"></label>${Object.entries(PACK).map(([k, n]) => `<button type="button" data-putpack="${k}" aria-label="${n}"><img src="img/stickers/${k}.svg" alt=""></button>`).join('')}</div><div id="smake"></div>`; on(box, '[data-putpack]', (b, d) => go('pack', d.putpack)); $('#sfile').onchange = async (e) => { const f = e.target.files[0]; e.target.value = ''; if (!f) return; try { await makeSticker($('#smake'), f, (src) => go('pic', src)); $('#smake').scrollIntoView({ block: 'nearest' }); } catch (x) { app.toast(x.message); } }; }
  };
  app.panel('Add to the shelf', `<div class="seg four" role="group" aria-label="What to add">${tabs.map(([k, n]) => `<button type="button" data-atab="${k}" aria-pressed="false">${n}</button>`).join('')}</div><div id="addbox"></div>`);
  sheet().querySelectorAll('[data-atab]').forEach((b) => { b.onclick = () => { tab = b.dataset.atab; draw(); }; }); draw();
}
export const known = (id) => R.things.has(id);
// While the shelf is open it follows what the others do, but never while something is being moved.
export async function watch(id) {
  if (!isGroup(id) || busy || document.hidden) return; const now = () => JSON.stringify([R.groups, R.things.get(id)]), before = now(), at = edits, still = () => !busy && at === edits; await again();
  if (!mineIn().some((g) => g.id === id)) { if (location.hash === `#friends/${id}`) app.render(true); return; }
  await load(id, still); if (!still()) return;
  if (before !== now() && location.hash === `#friends/${id}` && !document.querySelector('dialog[open]')) app.render(true);
}
