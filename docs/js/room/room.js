// My room: your own figures on shelves you decorate, with wallpaper, lights, plants, signs and stickers.
// It is kept on this device. With an account it is also in rooms/<me>, so it follows you to other devices, and friends can visit if you let them.
import * as db from '../db.js';
import { user, store, doc, read } from '../sync.js';
import { commit, put } from '../social.js';
import { app, first, on, uid } from '../friends/core.js';
import * as pet from '../pet.js';
import { PACK, makeSticker } from '../friends/sticker.js';
import { controls, grip, pinch, reveal, ungrip } from './handle.js';
import { BASE, DARK, DECOR, DEEP, FLOOR, FLOORS, GROUPS, LIGHTS, MOST, NAP, PICS, ROW, SHELVES, SIGNS, STARTS, THINGS, TIMES, UNDER, WALLS, cleanRoom, high, img, light, napY, open, settle, shining, stands, start, tall, wide } from './look.js';

const M = { r: null, at: 0, sent: 0, pet: 0, here: true }, view = { edit: false, pick: -1, undo: [], who: '' }, guests = new Map(); // here: false while the database doesn't have rooms yet
const $ = (s, r = document) => r.querySelector(s), sheet = () => $('#sheet'), whole = (n, lo, hi) => Math.round(Math.min(hi, Math.max(lo, n))), copy = (o) => JSON.parse(JSON.stringify(o));
const member = () => !!(uid() && user()?.member && app.prof.handle);
export const mine = () => M.r && { ...M.r, things: known(M.r) };
export const about = () => (M.r?.updated ? `${count(M.r)} on ${M.r.rows} shel${M.r.rows === 1 ? 'f' : 'ves'}` : 'Decorate a big shelf for your figures');
export async function load() { M.r ??= cleanRoom(await db.getKV('room', null)); return M.r; }

/* ---- keeping it ---- */
let timer = null;
// With no signal it tries again by itself, waiting longer each time.
const later = (ms, next = 2e4) => { clearTimeout(timer); timer = setTimeout(() => sync(true).catch(() => later(next, Math.min(next * 2, 6e5))), ms); };
// The pet travels along with the room. What is online is read again first, so a newer room isn't replaced by an older one.
pet.onsave(() => { M.at = 0; later(3000); });
async function keep() { M.r.updated = Date.now(); await db.setKV('room', M.r); later(4000); }
// A figure that left my collection leaves the room too: right away here, or once everything is synced if it left on another device.
export async function tidy() { await load(); const l = known(M.r); if (view.edit || !app.items.length || l.length === M.r.things.length) return; M.r.things = l; await keep(); }
// Undo can't bring it back.
export async function left(figId) {
  if (app.owned(figId)) return; const stay = (t) => t.k !== 'fig' || t.v !== figId; await load(); for (const r of view.undo) r.things = r.things.filter(stay);
  if (M.r.things.every(stay)) return; M.r.things = M.r.things.filter(stay); view.pick = -1; await keep();
}
// The newest version wins, whichever device it came from.
export async function sync(now) {
  if (!member() || !M.here || !now && Date.now() - M.at < 3e5 || view.edit && !now) return; await load();
  try {
    if (!now || !M.at) { const d = await store(doc(`rooms/${uid()}`)), f = d && read(d); M.at = Date.now(); M.sent = f ? Number(f.updated) || 0 : 0; let r = null; if (f) try { r = JSON.parse(f.data); } catch { /* unreadable, so mine stays */ } M.pet = Number(r?.pet?.at) || 0; if (r?.pet && await pet.meet(r.pet) && ['', '#', '#home'].includes(location.hash) && !$('dialog[open]')) app.render(true); if (r && M.sent > M.r.updated && !view.edit) { { M.r = cleanRoom({ ...r, shown: f.shown === true, updated: M.sent }); await db.setKV('room', M.r); if (location.hash === '#room' && !$('dialog[open]')) app.render(true); } } }
    if (M.r.updated > M.sent || pet.now().at > M.pet) { const { shown, updated, ...r } = M.r, mine = pet.now(); await commit([put(`rooms/${uid()}`, { data: JSON.stringify({ ...r, ...(mine.at ? { pet: mine } : {}) }), shown, updated })]); M.sent = updated; M.pet = mine.at; }
  } catch (e) { if (e.status !== 403) throw e; M.here = false; }
}
export const reset = () => { clearTimeout(timer); Object.assign(M, { r: null, at: 0, sent: 0, pet: 0, here: true }); Object.assign(view, { edit: false, pick: -1, undo: [], who: '' }); guests.clear(); };
document.addEventListener('visibilitychange', () => { if (document.hidden && M.r && (M.at && M.r.updated > M.sent || pet.now().at > M.pet)) sync(true).catch(() => {}); });

/* ---- drawing ---- */
// In my own room only figures I still have are shown. A visitor sees whatever the friend put up.
const shows = (r, t) => t.k !== 'fig' || app.figOf.has(t.v) && (r !== M.r || !!app.owned(t.v)), known = (r) => r.things.filter((t) => shows(r, t));
const name = (t) => (t.k === 'fig' ? app.figOf.get(t.v).name : t.k === 'dec' ? DECOR[t.v][0] : t.k === 'pack' ? PACK[t.v] : t.k === 'sign' ? `Sign: ${t.v}` : 'Sticker');
const inner = (t) => (t.k === 'fig' ? app.pic(app.art(t.v)) : t.k === 'sign' ? `<span class="sign s${t.c}">${app.esc(t.v)}</span>` : `<img src="${t.k === 'dec' ? img(t.v) : t.k === 'pack' ? `img/stickers/${t.v}.svg` : app.esc(t.v)}" alt="" draggable="false">`);
const put2 = (el, t) => { for (const [k, v] of [['x', t.x / 10], ['y', t.y / 10], ['w', wide(t)], ['r', `${t.turn}deg`], ['f', t.flip ? -1 : 1]]) el.style.setProperty(`--${k}`, v); };
const spot = (t) => `--x:${t.x / 10};--y:${t.y / 10};--w:${wide(t)};--r:${t.turn}deg;--f:${t.flip ? -1 : 1}`;
const cls = (t) => `item of-${t.k}${stands(t) ? ' up' : ''}`;
export function scene(r, tag = 'span') {
  const [, a, b] = SHELVES[r.shelf], time = TIMES[r.time], h = tall(r.rows), dark = r.dark && !view.edit;
  const items = r.things.map((t, i) => (!shows(r, t) ? '' : `<${tag}${tag === 'button' ? ' type="button"' : ''} class="${cls(t)}" data-at="${i}" style="${spot(t)}" ${tag === 'button' ? `aria-label="${app.esc(name(t))}"` : ''}>${inner(t)}</${tag}>`)).join('');
  // Lamps and neon shine on top of the evening shade. Smiski glow in the dark, like the real ones.
  const glows = dark ? night(r) : r.time === 'day' ? '' : r.things.filter((t) => light(t) && (t.k !== 'fig' || r.time === 'night' && shows(r, t))).map((t) => { const w = wide(t), y = stands(t) ? t.y / 10 - w * high(t) * (t.k === 'fig' ? 0.45 : 0.62) : t.y / 10; return `<i class="shine${t.k === 'fig' ? ' soft2' : ''}" style="--x:${t.x / 10};--y:${y};--w:${t.k === 'fig' ? w * 1.35 : Math.max(26, w * 2.6)};--c:${light(t)}"></i>`; }).join('');
  return `<div class="scene t-${dark ? 'dark' : r.time}" style="--h:${h / 10};--wall:url(${img(r.wall)});--floor:url(${img(r.floor)});--under:${UNDER[r.wall]};--under2:${UNDER[r.floor]};--a:${a};--b:${b}"><div class="ground" style="height:${DEEP / 10}cqw"></div>${Array.from({ length: r.rows }, (_, i) => `<div class="plank" style="top:${((i + 1) * ROW - BASE) / 10}cqw"></div>${r.lights ? `<div class="string" style="top:${((i + 1) * ROW + 7) / 10}cqw;background-image:url(${img(r.lights)})"></div>` : ''}`).join('')}${items}${dark && !r.things.some((t) => t.k === 'fig' && t.v.startsWith('sm-') && app.figOf.has(t.v)) ? `<img class="nap" src="${img('nightlight')}" alt="" style="left:${NAP.x / 10}%;top:${napY(r) / 10}cqw;width:${NAP.w}cqw">` : ''}${time[1] ? `<div class="shade" style="background:${time[1]};opacity:${time[2]}"></div>` : ''}${glows}</div>`;
}
// Lights off. One layer holds the darkness with a soft pool of light around everything that shines, and on top of it each Smiski
// is drawn once more in green, in its own shape. Things it holds stay dark, because the green only shows on what is pale.
function night(r) {
  const l = shining(r, (v) => shows(r, { k: 'fig', v })), at = (o) => `--x:${o.x / 10};--y:${o.y / 10};--w:${o.w / 10};--c:${o.c};--o:${o.a}`;
  const green = l.filter((o) => o.fig).map((o) => { const t = r.things[o.i], f = app.figOf.get(t.v); return f.img ? `<i class="item up glows" data-lit="${o.i}" style="${spot(t)}"><i style="--m:url('${app.esc(new URL(app.art(t.v), document.baseURI).href)}')"></i></i>` : ''; }).join('');
  let n = 0; const zs = r.things.map((t, i) => { const f = t.k === 'fig' && !t.v.startsWith('sm-') && shows(r, t); if (!f) return ''; const [x, y, s] = app.faceOf(t.v), w = wide(t); return `<i class="zzz${n++ < 14 ? ' moves' : ''}" data-zz="${i}" style="--x:${t.x / 10 + (t.flip ? -1 : 1) * w * (x - 0.5 + s * 0.3)};--y:${t.y / 10 - w * (4 / 3) * (1 - y) - w * s * 0.34};--w:${w};--d:${(i * 7) % 10 / -3}s">z<b>z</b><b>z</b></i>`; }).join('');
  return `<div class="gloom" style="background-color:${DARK}">${r.lights ? Array.from({ length: r.rows }, (_, i) => `<i class="band" style="top:${((i + 1) * ROW - 70) / 10}cqw"></i>`).join('') : ''}${l.map((o) => `<i class="pool" ${o.fig ? `data-pool="${o.i}"` : ''} style="${at(o)}"></i>`).join('')}</div>${l.filter((o) => !o.fig).map((o) => `<i class="shine" style="${at({ ...o, w: o.w * 0.6 })}"></i>`).join('')}${green}${zs}`;
}
const BULB = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 18h6M10 21h4M8.5 15.5C6.8 14.3 6 12.5 6 10.5a6 6 0 0 1 12 0c0 2-.8 3.8-2.5 5z"/></svg>';
const calm = matchMedia('(prefers-reduced-motion: reduce)');
// The room fades to dark, and back.
async function lights(off) {
  const box = $('.roombox'); if (!box || box.dataset.busy) return; box.dataset.busy = '1'; const done = async () => { M.r.dark = off; await keep(); box.innerHTML = scene(M.r, 'button'); quiet(box, M.r); };
  try { if (off) { await done(); if (!calm.matches) { box.classList.add('dusk'); await new Promise((ok) => setTimeout(ok, 1500)); box.classList.remove('dusk'); } } else { if (!calm.matches) { box.classList.add('dawn'); await new Promise((ok) => setTimeout(ok, 650)); } await done(); box.classList.remove('dawn'); } } finally { delete box.dataset.busy; }
}
// What a tap on a figure does: it opens, or with the lights off a Smiski flares up and a Sonny Angel stirs.
function quiet(box, r) {
  const dark = r.dark && !view.edit; box.querySelectorAll('.of-fig').forEach((b) => {
    const i = b.dataset.at, v = r.things[i].v; if (!dark) { b.dataset.fig = v; return; }
    b.onclick = () => { const smiski = v.startsWith('sm-'), l = smiski ? [box.querySelector(`[data-lit="${i}"]>i`), box.querySelector(`[data-pool="${i}"]`)] : [b, box.querySelector(`[data-zz="${i}"]`)]; for (const e of l) { if (!e) continue; const c = smiski ? 'flare' : 'stir'; e.classList.remove(c); void e.offsetWidth; e.classList.add(c); setTimeout(() => e.classList.remove(c), 1400); } };
  });
}
const count = (r) => { const n = known(r).filter((t) => t.k === 'fig').length; return `${n} figure${n === 1 ? '' : 's'}`; };
const peek = (key) => { const r = { ...start(key, cleanRoom({ rows: 1 })), rows: 1 }; r.things = r.things.map((t) => ({ ...t, y: settle(t, 1, false) })); return scene(r); };

// A small view of the top shelves for the profile.
export const look = () => (M.r?.updated ? scene(M.r) : peek('cozy'));

/* ---- the page ---- */
export function page(el, who) {
  if (who) return visit(el, who);
  if (!M.r) { el.innerHTML = '<p>Loading…</p>'; load().then(() => { if (location.hash === '#room') app.render(true); }); return; }
  if (view.who) Object.assign(view, { who: '', edit: false, pick: -1, undo: [] });
  const r = M.r; if (!r.updated && !r.things.length) return welcome(el);
  el.innerHTML = `<a class="back" href="#profile">‹ Profile</a><div class="roomhead"><div><h1>${app.esc(r.name || 'My room')}</h1><p class="soft small">${count(r)}${member() ? `. ${r.shown ? 'Friends can visit' : 'Only you can see it'}` : ''}</p></div>${view.edit ? '' : `<button type="button" class="bulb" data-rdark aria-pressed="${r.dark}">${BULB}<span>${r.dark ? 'Lights on' : 'Lights off'}</span></button>`}</div>
    <div class="row roomacts">${view.edit ? '<button type="button" class="btn" data-rdone>Done</button><button type="button" class="btn alt" data-radd>Add</button><button type="button" class="btn alt" data-rstyle>Style</button><button type="button" class="btn alt" data-rundo aria-label="Undo">Undo</button>' : '<button type="button" class="btn" data-redit>Decorate</button><a class="btn alt" href="#share/room">Share picture</a>'}</div>
    ${view.edit ? '<p class="soft small" role="status">Drag anything to move it. Tap it, then pull its corner to resize or turn it.</p>' : ''}<div class="roombox ${view.edit ? 'editing' : ''}">${scene(r, 'button')}</div><div id="rtools" class="holds"></div>
    ${view.edit || !member() || !M.here ? '' : `<label class="tick visit"><input type="checkbox" id="rshown" ${r.shown ? 'checked' : ''}><span><b>Let friends visit</b><small>They see the whole room, with every figure in it.</small></span></label>`}`;
  on(el, '[data-redit]', () => { view.edit = true; view.undo = []; app.render(true); }); on(el, '[data-rdone]', () => { Object.assign(view, { edit: false, pick: -1, undo: [] }); app.render(true); sync(true).catch(() => {}); });
  on(el, '[data-radd]', adding); on(el, '[data-rstyle]', styling);
  const undo = $('[data-rundo]', el); if (undo) { undo.disabled = !view.undo.length; undo.onclick = async () => { M.r = view.undo.pop(); view.pick = -1; await keep(); app.render(true); }; }
  const tick = $('#rshown', el); if (tick) tick.onchange = async () => { r.shown = tick.checked; await keep(); try { await sync(true); app.toast(r.shown ? 'Friends can visit your room' : 'Your room is private'); } catch (e) { app.toast(e.message); } app.render(true); };
  if (view.edit) moving(el); else quiet($('.roombox', el), r); on(el, '[data-rdark]', async (b) => { const off = !M.r.dark; b.setAttribute('aria-pressed', off); $('span', b).textContent = off ? 'Lights on' : 'Lights off'; await lights(off); });
  if (Date.now() - M.at > 3e5) sync().catch(() => {});
}
function welcome(el) {
  el.innerHTML = `<a class="back" href="#profile">‹ Profile</a><h1>My room</h1><p class="soft">Put your figures on a big shelf, then decorate it with wallpaper, lights, plants and stickers. Pick a look to start from. You can change everything later.</p><div class="starts">${Object.entries(STARTS).map(([k, [n]]) => `<button type="button" data-begin="${k}">${peek(k)}<b>${n}</b></button>`).join('')}</div>`;
  on(el, '[data-begin]', async (b, d) => { M.r = start(d.begin, { ...M.r, rows: 3 }); fill(M.r, 10); await keep(); view.edit = true; view.undo = []; app.render(); app.toast('Drag things around to make it yours'); });
}
async function visit(el, who) {
  const p = app.people.get(who), g = guests.get(who), back = `<a class="back" href="#friend/${app.esc(who)}">‹ ${p ? app.esc(first(who)) : 'Back'}</a>`; Object.assign(view, { who, edit: false, pick: -1, undo: [] });
  if (g?.r) { el.innerHTML = `${back}<div class="roomhead"><div><h1>${app.esc(g.r.name || `${first(who)}’s room`)}</h1><p class="soft small">${count(g.r)}</p></div>${p ? app.face(p) : ''}</div><div class="roombox">${scene(g.r, 'button')}</div>`; quiet($('.roombox', el), g.r); } else el.innerHTML = `${back}<p>${g?.no ? 'This room isn’t open for visits.' : 'Loading…'}</p>`;
  if (g && Date.now() - g.t < 6e4 || !uid()) return;
  try { const d = await store(doc(`rooms/${who}`)), f = d && read(d); guests.set(who, f?.shown ? { r: cleanRoom(JSON.parse(f.data)), t: Date.now() } : { no: true, t: Date.now() }); } catch (e) { guests.set(who, { no: true, t: Date.now() }); if (e.status !== 403) app.toast(e.message); }
  if (location.hash === `#room/${who}` && !$('dialog[open]')) app.render(true);
}
// A button on a friend's profile, if their room is open. Only a tiny part of it is asked for.
export const act = (p) => `<a class="btn alt" href="#room/${app.esc(p.uid)}" id="visit" hidden>Visit room</a>`;
export function wire(root, p) {
  const a = p && $('#visit', root); if (!a) return; const g = guests.get(p.uid), show = () => { a.hidden = !guests.get(p.uid)?.on; };
  if (g && 'on' in g && Date.now() - g.asked < 3e5) return show();
  store(`${doc(`rooms/${p.uid}`)}?mask.fieldPaths=shown`).then((d) => !!d && read(d).shown === true, () => false).then((yes) => { guests.set(p.uid, { ...(yes ? guests.get(p.uid) : {}), t: guests.get(p.uid)?.t || 0, on: yes, asked: Date.now() }); show(); });
}

/* ---- changing it ---- */
async function change(f) { view.undo = [...view.undo.slice(-29), copy(M.r)]; f(M.r); await keep(); }
const full = () => M.r.things.length >= THINGS && (app.toast(`A room holds ${THINGS} things`), true);
function fill(r, most = 999) {
  const on2 = new Set(r.things.filter((t) => t.k === 'fig').map((t) => t.v)), ids = [...new Set([...app.items].sort((a, b) => b.added - a.added).map((i) => i.figId))].filter((id) => app.figOf.has(id) && !on2.has(id)).slice(0, most); let n = 0;
  for (const v of ids) { if (r.things.length >= THINGS) break; let at = open(r); if (!at) { if (r.rows >= MOST) break; more(r, 1); at = open(r); } r.things.push({ k: 'fig', v, ...at, turn: 0, size: 100, flip: false, c: 0 }); n++; }
  return n;
}
// Adding or removing a shelf moves what stands on the floor along with it.
function more(r, d) { const old = r.rows, next = whole(old + d, 1, MOST); for (const t of r.things) if (t.y > old * ROW + 110 || !stands(t) && t.y > old * ROW) t.y += (next - old) * ROW; else if (t.y > next * ROW) t.y = settle({ ...t, y: next * ROW - BASE }, next, false); r.rows = next; }
async function add(k, v, more2 = {}) {
  if (full()) return false; if (k === 'pic' && M.r.things.filter((t) => t.k === 'pic').length >= PICS) { app.toast(`A room holds ${PICS} photo stickers`); return false; }
  await change((r) => { const t = { k, v, x: 500, y: 0, turn: 0, size: 100, flip: false, c: 0, ...more2 }; if (stands(t)) { let at = open(r); if (!at && k === 'fig' && r.rows < MOST) { more(r, 1); at = open(r); } Object.assign(t, at || { x: 200 + Math.floor(Math.random() * 600), y: r.rows * ROW + FLOOR + 90 }); } else { const top = Math.max(0, (-$('.scene')?.getBoundingClientRect().top || 0) * (1000 / ($('.scene')?.clientWidth || 360))); t.x = 250 + Math.floor(Math.random() * 500); t.y = Math.min(tall(r.rows) - 200, Math.round(top + 160 + Math.random() * 160)); } r.things.push(t); view.pick = r.things.length - 1; });
  return true;
}
function redraw() { const box = $('.roombox'); if (!box) return; box.innerHTML = scene(M.r, 'button'); const el = $('#view'); moving(el); const u = $('[data-rundo]', el); if (u) u.disabled = !view.undo.length; }

/* ---- dragging ---- */
const RANGE = [40, 300], el2 = () => $(`.scene [data-at="${view.pick}"]`);
// Lamps carry their light along.
function shines() { const box = $('.roombox .scene'), t = document.createElement('div'); if (!box) return; t.innerHTML = scene(M.r); box.querySelectorAll('.shine').forEach((e) => e.remove()); box.append(...t.querySelectorAll('.shine')); }
// What the slider, the corner and two fingers all work on.
function held() {
  const t = view.edit && M.r.things[view.pick]; if (!t) return null;
  return { name: app.esc(t.k === 'fig' && !app.figOf.has(t.v) ? 'Figure' : name(t)), range: RANGE, get: () => t, done: () => { shines(); keep(); },
    set: (v, first) => { if (first) { view.undo = [...view.undo.slice(-29), copy(M.r)]; const u = $('[data-rundo]'); if (u) u.disabled = false; } if (v.size) t.size = whole(v.size, ...RANGE); if (v.turn !== undefined) t.turn = whole(v.turn, -180, 180); const b = el2(); if (b) put2(b, t); } };
}
function moving(el) {
  const box = $('.scene', el), r = M.r; tools(); pinch(box, held, () => dials()); box.addEventListener('click', (e) => { if (!e.target.closest('[data-at]') && view.pick >= 0 && !box.dataset.two) { view.pick = -1; tools(); } });
  box.querySelectorAll('[data-at]').forEach((b) => {
    const t = r.things[b.dataset.at]; let from = null;
    const go = () => { const q = box.getBoundingClientRect(), k = 1000 / q.width; from.nx = whole((from.cx - q.left) * k + from.dx, 0, 1000); from.ny = whole((from.cy - q.top) * k + from.dy, 60, tall(r.rows)); put2(b, { ...t, x: from.nx, y: from.ny }); };
    const roll = () => { if (!from?.far) return; const edge = from.cy < 90 ? from.cy - 90 : from.cy > innerHeight - 130 ? from.cy - innerHeight + 130 : 0; if (edge) { scrollBy(0, edge / 7); go(); } requestAnimationFrame(roll); }; // the page follows when something is held near the edge
    b.addEventListener('pointerdown', (e) => { if (!e.isPrimary || e.button) return; const q = box.getBoundingClientRect(), k = 1000 / q.width; from = { id: e.pointerId, px: e.clientX, py: e.clientY, cx: e.clientX, cy: e.clientY, dx: t.x - (e.clientX - q.left) * k, dy: t.y - (e.clientY - q.top) * k, far: false }; try { b.setPointerCapture(e.pointerId); } catch { /* already let go */ } });
    b.addEventListener('pointermove', (e) => { if (!from || e.pointerId !== from.id) return; if (box.dataset.two) { b.classList.remove('held'); from = null; put2(b, t); return; } from.cx = e.clientX; from.cy = e.clientY; if (!from.far) { if (Math.hypot(e.clientX - from.px, e.clientY - from.py) < 6) return; from.far = true; b.classList.add('held'); requestAnimationFrame(roll); } go(); });
    const end = async (ok) => { if (!from) return; const f = from; from = null; if (!f.far) return; b.classList.remove('held'); b.dataset.moved = '1'; setTimeout(() => delete b.dataset.moved, 80); if (ok) { await change(() => { t.x = f.nx; t.y = settle({ ...t, y: f.ny }, r.rows, r.free); }); const u = $('[data-rundo]'); if (u) u.disabled = false; } put2(b, t); shines(); };
    b.addEventListener('pointerup', () => end(true)); b.addEventListener('pointercancel', () => end(false));
    b.addEventListener('touchmove', (e) => { if (e.cancelable) e.preventDefault(); }, { passive: false }); b.addEventListener('dragstart', (e) => e.preventDefault()); b.addEventListener('contextmenu', (e) => e.preventDefault());
    b.onclick = () => { if (b.dataset.moved || box.dataset.two) return; const i = Number(b.dataset.at); view.pick = view.pick === i ? -1 : i; tools(); if (view.pick >= 0) reveal(b, $('#rtools')); };
  });
}
let dials = () => {};
function tools() {
  const box = $('#rtools'); if (!box) return; const o = held(), t = o?.get(); document.querySelectorAll('.scene [data-at]').forEach((b) => { const on2 = !!t && Number(b.dataset.at) === view.pick; b.classList.toggle('on', on2); if (!on2) ungrip(b); });
  if (!t) { box.innerHTML = ''; dials = () => {}; return; }
  const b = el2(); if (b) grip(b, o, () => { const q = $('.scene').getBoundingClientRect(), k = q.width / 1000; return [q.left + t.x * k, q.top + t.y * k]; }, () => dials());
  dials = controls(box, { ...o, acts: [...(t.k === 'sign' ? [] : ['flip']), 'front', 'back', 'copy', 'off'], act: async (k) => {
    const i = view.pick; if (k === 'done') { view.pick = -1; tools(); return; } if (k === 'copy' && full()) return;
    await change((r) => {
      if (k === 'flip') t.flip = !t.flip; else if (k === 'off') { r.things.splice(i, 1); view.pick = -1; } else if (k === 'copy') { r.things.push({ ...t, x: whole(t.x + (t.x > 800 ? -110 : 110), 0, 1000) }); view.pick = r.things.length - 1; } else { r.things.splice(i, 1); if (k === 'front') r.things.push(t); else r.things.unshift(t); view.pick = r.things.indexOf(t); }
    });
    if (k !== 'flip') redraw(); else { put2(el2(), t); dials(); $('[data-rundo]').disabled = false; }
  } });
}

/* ---- adding ---- */
let side = 'fig', shelf = 'plant';
function adding() {
  const tabs = [['fig', 'Figures'], ['dec', 'Decor'], ['stick', 'Stickers'], ['sign', 'Signs']];
  const draw = () => {
    const box = $('#raddbox'); $('.save', sheet()).hidden = side === 'sign'; const used = (k, v) => M.r.things.filter((t) => t.k === k && t.v === v).length, badge = (n) => (n ? `<span class="tag">${n > 1 ? n : '✓'}</span>` : ''); sheet().querySelectorAll('[data-rtab]').forEach((b) => b.setAttribute('aria-pressed', b.dataset.rtab === side));
    const tap = (sel, f) => on(box, sel, async (b, d) => { if (!await f(d)) return; const n = Number(b.dataset.n || 0) + 1; b.dataset.n = n; $('.tag', b)?.remove(); b.insertAdjacentHTML('afterbegin', badge(n)); b.classList.remove('pop'); void b.offsetWidth; b.classList.add('pop'); redraw(); });
    if (side === 'fig') {
      const ids = [...new Set([...app.items].sort((a, b) => b.added - a.added).map((i) => i.figId))].filter((id) => app.figOf.has(id)), left = ids.filter((id) => !used('fig', id));
      box.innerHTML = ids.length ? `${left.length ? `<button type="button" class="btn alt wide" data-rfill>Put up ${left.length === ids.length ? 'everything' : `the other ${left.length}`}</button>` : ''}<div class="shelf flush pick2">${ids.map((id) => { const f = app.figOf.get(id), n = used('fig', id); return `<button type="button" class="fig" data-rfig="${id}" data-n="${n}">${badge(n)}<span class="pic">${app.pic(f.img)}</span><b>${app.esc(f.name)}</b></button>`; }).join('')}${app.gaps(ids.length)}</div>` : '<p class="soft">Add figures to your collection first, then you can put them up here.</p>';
      tap('[data-rfig]', (d) => add('fig', d.rfig)); on(box, '[data-rfill]', async () => { let n = 0; await change((r) => { n = fill(r); }); redraw(); draw(); app.toast(`${n} figure${n === 1 ? '' : 's'} put up`); });
    }
    if (side === 'dec') {
      box.innerHTML = `<div class="chips">${Object.entries(GROUPS).map(([k, n]) => `<button type="button" data-rgroup="${k}" aria-pressed="${shelf === k}">${n}</button>`).join('')}</div><div class="decor">${Object.entries(DECOR).filter(([, d]) => d[1] === shelf).map(([k, d]) => { const n = used('dec', k); return `<button type="button" data-rdec="${k}" data-n="${n}">${badge(n)}<img src="${img(k)}" alt="" loading="lazy"><small>${d[0]}</small></button>`; }).join('')}</div>`;
      on(box, '[data-rgroup]', (b, d) => { shelf = d.rgroup; draw(); }); tap('[data-rdec]', (d) => add('dec', d.rdec));
    }
    if (side === 'stick') {
      box.innerHTML = `<div class="stickers"><label class="add" aria-label="Make one from a photo"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg><small>Your photo</small><input class="sr" type="file" accept="image/*"></label>${Object.entries(PACK).map(([k, n]) => `<button type="button" data-rpack="${k}" data-n="${used('pack', k)}" aria-label="${n}">${badge(used('pack', k))}<img src="img/stickers/${k}.svg" alt=""></button>`).join('')}</div><div id="smake"></div>`;
      tap('[data-rpack]', (d) => add('pack', d.rpack)); $('input', box).onchange = async (e) => { const f = e.target.files[0]; e.target.value = ''; if (!f) return; const m = $('#smake', box); try { await makeSticker(m, f, async (src) => { if (!await add('pic', src)) return; redraw(); m.innerHTML = ''; app.toast('Sticker added'); }); m.scrollIntoView({ block: 'nearest' }); } catch (x) { app.toast(x.message); } };
    }
    if (side === 'sign') {
      let c = 3; box.innerHTML = `<form id="rsign" novalidate><label>Words<input name="t" maxlength="40" placeholder="Shh, they’re sleeping" autocomplete="off"></label><div class="signs" role="group" aria-label="Style">${SIGNS.map(([n], i) => `<button type="button" data-rsign="${i}" aria-pressed="${i === c}"><span class="sign s${i}">${n}</span></button>`).join('')}</div><p class="err" role="alert"></p><button class="btn wide">Hang it up</button></form>`;
      box.querySelectorAll('[data-rsign]').forEach((b) => { b.onclick = () => { c = Number(b.dataset.rsign); box.querySelectorAll('[data-rsign]').forEach((o) => o.setAttribute('aria-pressed', o === b)); }; });
      $('form', box).onsubmit = async (e) => { e.preventDefault(); const v = e.target.elements.t.value.trim().replace(/\s+/g, ' '); if (!v) { $('.err', box).textContent = 'Type the words first.'; return; } if (await add('sign', v, { c })) { redraw(); app.close(); } };
    }
  };
  app.panel('Add to your room', `<div class="seg four" role="group" aria-label="What to add">${tabs.map(([k, n]) => `<button type="button" data-rtab="${k}">${n}</button>`).join('')}</div><div id="raddbox"></div><div class="save"><button type="button" class="btn wide" data-close>Done</button></div>`);
  sheet().querySelectorAll('[data-rtab]').forEach((b) => { b.onclick = () => { side = b.dataset.rtab; draw(); }; }); draw();
}

/* ---- styling ---- */
function styling() {
  const r = M.r, strip = (title, key, all, art) => `<div class="field"><span>${title}</span><div class="strip looks">${Object.entries(all).map(([k, n]) => `<button type="button" data-rset2="${key}" data-to="${k}" aria-label="${Array.isArray(n) ? n[0] : n}">${art(k, n)}<small>${Array.isArray(n) ? n[0] : n}</small></button>`).join('')}</div></div>`;
  app.panel('Style your room', `<label>Room name<input id="rname" maxlength="30" placeholder="My room" autocomplete="off" value="${app.esc(r.name)}"></label>
    ${strip('Ready-made looks', 'start', STARTS, (k) => peek(k))}
    ${strip('Wallpaper', 'wall', WALLS, (k) => `<i class="swatch" style="background:url(${img(k)}) 0 0/36px"></i>`)}
    ${strip('Floor', 'floor', FLOORS, (k) => `<i class="swatch" style="background:url(${img(k)}) 0 0/72px"></i>`)}
    ${strip('Shelves', 'shelf', SHELVES, (k, [, a, b]) => `<i class="swatch plankish" style="--a:${a};--b:${b};background-image:url(${img(r.wall)});background-size:36px"></i>`)}
    ${strip('Lights along the shelves', 'lights', LIGHTS, (k) => `<i class="swatch" style="background:#6b6480 ${k ? `url(${img(k)}) 0 40%/72px repeat-x` : ''}"></i>`)}
    ${strip('Time of day', 'time', TIMES, (k, [, c, o]) => `<i class="swatch" style="background:linear-gradient(${c || '#0000'}${c ? Math.round(o * 255).toString(16) : ''} 0 0),url(${img(r.wall)}) 0 0/36px"></i>`)}
    <div class="field"><span>Shelves high</span><div class="stepper"><button type="button" class="btn alt" data-rows="-1" aria-label="Remove a shelf">−</button><b id="rrows">${r.rows}</b><button type="button" class="btn alt" data-rows="1" aria-label="Add a shelf">+</button></div></div>
    <label class="tick"><input type="checkbox" id="rfree" ${r.free ? 'checked' : ''}>Let things stand anywhere, not only on shelves</label>
    ${r.things.length ? '<p style="text-align:center"><button type="button" class="link" id="rclear">Clear the room</button></p>' : ''}<div class="save"><button type="button" class="btn wide" data-close>Done</button></div>`);
  const mark = () => { sheet().querySelectorAll('[data-rset2]').forEach((b) => b.setAttribute('aria-pressed', M.r[b.dataset.rset2] === b.dataset.to)); }; mark();
  sheet().querySelectorAll('[data-rset2]').forEach((b) => { b.onclick = async () => { const { rset2: k, to } = b.dataset; await change((x) => { if (k === 'start') Object.assign(x, start(to, x)); else x[k] = to; }); redraw(); mark(); }; });
  sheet().querySelectorAll('[data-rows]').forEach((b) => { b.onclick = async () => {
    const d = Number(b.dataset.rows), old = M.r.rows; if (old + d < 1 || old + d > MOST) return; if (d < 0 && M.r.things.some((t) => stands(t) && Math.abs(t.y - (old * ROW - BASE)) < 60)) { app.toast('Take everything off the lowest shelf first'); return; }
    await change((x) => more(x, d)); $('#rrows').textContent = M.r.rows; redraw();
  }; });
  $('#rfree').onchange = async (e) => { await change((x) => { x.free = e.target.checked; }); };
  $('#rname').onchange = async (e) => { await change((x) => { x.name = e.target.value.trim().replace(/\s+/g, ' ').slice(0, 30); }); const h = $('.roomhead h1'); if (h) h.textContent = M.r.name || 'My room'; };
  const c = $('#rclear'); if (c) c.onclick = async () => { await change((x) => { x.things = []; }); view.pick = -1; redraw(); app.close(); app.toast('Cleared. Undo brings it back.'); };
}
