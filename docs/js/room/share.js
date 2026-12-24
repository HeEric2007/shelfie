// The share card: turns a room, favorites, a set or any figures into a picture to post or send.
// The picture is made on this phone and only leaves it when you share it. Prices and notes are never on it.
import * as db from '../db.js';
import { app, on } from '../friends/core.js';
import { PACK } from '../friends/sticker.js';
import { pickSet } from '../friends/pickset.js';
import { SHELVES, WALLS, img } from './look.js';
import { mine, load as loadRoom } from './room.js';
import { controls, grip, ungrip } from './handle.js';
import { COLORS, FONTS, SIZES, card, forget, room, stick } from './paint.js';
import { canShare, keep, saveWord, send } from './send.js';

const LAYOUTS = { shelf: 'Shelf', cards: 'Cards', cut: 'Stickers' }, FRAMES = { '': 'None', white: 'Border', polaroid: 'Polaroid' }, INKS = { '': 'Auto', '#ffffff': 'White', '#3a2430': 'Dark', '#c4284f': 'Cherry', '#e8638c': 'Pink', '#2f7d4a': 'Green', '#2f6fb8': 'Blue', '#8a5bd1': 'Purple', '#e0912f': 'Amber' };
const PLAIN = { size: 'story', back: 'c1', layout: 'shelf', shelf: 'white', frame: '', font: 'round', ink: '', names: false, mark: true, who: false, count: true, gone: true, many: 9 }, MOST = 24, STUCK = 12;
const has = (o, k) => typeof k === 'string' && Object.hasOwn(o, k), C = { o: null, what: '', title: null, sub: null, picks: [], stuck: [], on: -1, tab: 'what', photo: '', blob: null, turn: 0, name: '' };
const $ = (s, r = document) => r.querySelector(s);
const clean = (s) => { const o = { ...PLAIN }; for (const [k, all] of [['size', SIZES], ['layout', LAYOUTS], ['shelf', SHELVES], ['frame', FRAMES], ['font', FONTS], ['ink', INKS]]) if (has(all, s?.[k])) o[k] = s[k]; if (has(COLORS, s?.back) || has(WALLS, s?.back) || db.isBanner(s?.back)) o.back = s.back; for (const k of ['names', 'mark', 'who', 'count', 'gone']) if (typeof s?.[k] === 'boolean') o[k] = s[k]; if ([6, 9, 12, 20].includes(s?.many)) o.many = s.many; return o; };
const figs = (ids) => ids.filter((id) => app.figOf.has(id)).map((id) => ({ src: app.art(id), name: app.figOf.get(id).name }));
const newest = () => [...new Set([...app.items].sort((a, b) => b.added - a.added).map((i) => i.figId))].filter((id) => app.figOf.has(id));
const whose = () => { const n = (app.prof.name || '').split(' ')[0]; return n ? `${n}’s` : 'My'; };
// What goes on the picture, and the words that fit it until someone types their own.
function subject() {
  const w = C.what, all = newest();
  if (w === 'room') return { title: mine()?.name || `${whose()} room`, sub: '', room: true };
  if (w === 'favs') return { title: `${whose()} favorites`, sub: '', list: figs(app.favs()) };
  if (w === 'new') { const l = all.slice(0, C.o.many); return { title: 'New on my shelf', sub: `${l.length} newest find${l.length === 1 ? '' : 's'}`, list: figs(l) }; }
  if (w === 'pick') return { title: `${whose()} collection`, sub: `${C.picks.length} of ${all.length} figures`, list: figs(C.picks) };
  const s = app.setOf(w.slice(4)), n = s.figs.filter((f) => app.owned(f.id)).length, done = app.isDone(s, app.owned);
  return { title: s.name, sub: done ? 'Set complete!' : `${n} of ${s.figs.length} found`, list: s.figs.filter((f) => C.o.gone || app.owned(f.id)).map((f) => ({ src: app.art(f.id), name: f.name, gone: !app.owned(f.id) })), set: s };
}
const real = (w) => (['room', 'favs', 'new', 'pick'].includes(w) || w.startsWith('set-') && app.setOf(w.slice(4)) ? w : '');
export async function page(el, id = '') {
  if (!C.o || !mine()) { el.innerHTML = '<p>Loading…</p>'; C.o = clean(await db.getKV('cardStyle', null)); await loadRoom(); if (location.hash.startsWith('#share')) app.render(true); return; }
  if (!app.items.length) { el.innerHTML = '<a class="back" href="#profile">‹ Profile</a><h1>Share card</h1><p class="soft">Add a figure to your collection first, then you can turn it into a picture to share.</p><a class="btn wide" href="#sets">Browse sets</a>'; return; }
  const w = real(id) || (app.favs().length ? 'favs' : 'new'); if (w !== C.what) { Object.assign(C, { what: w, title: null, sub: null, on: -1 }); if (w === 'pick' && !C.picks.length) C.picks = newest().slice(0, 6); }
  el.innerHTML = `<a class="back" href="#profile">‹ Profile</a><h1>Share card</h1><div class="proof"><div class="paper"><canvas role="img" aria-label="Preview of your picture"></canvas><div class="over"></div></div></div><div id="stools" class="holds"></div>
    <div class="row sharego"><button type="button" class="btn" data-send>Share</button><button type="button" class="btn alt" data-keep>${saveWord()}</button></div>
    <div class="chips tabs2" role="group" aria-label="Change">${[['what', 'Show'], ['size', 'Size'], ['back', 'Background'], ['look', 'Style'], ['text', 'Words'], ['stick', 'Stickers']].map(([k, n]) => `<button type="button" data-stab="${k}">${n}</button>`).join('')}</div><div id="sopts"></div>`;
  const can = canShare(), blob = () => C.blob; $('[data-send]', el).hidden = !can; $('[data-keep]', el).classList.toggle('alt', can);
  on(el, '[data-stab]', (b, d) => { C.tab = d.stab; options(); }); $('[data-send]', el).onclick = () => send(blob, C.name); $('[data-keep]', el).onclick = () => keep(blob, C.name); options(); draw();
}
/* ---- the preview ---- */
let wait = null;
const style = async () => { await db.setKV('cardStyle', C.o); draw(); };
function draw() { clearTimeout(wait); wait = setTimeout(() => paint().catch((e) => { console.error(e); app.toast('That picture could not be made'); }), 60); C.blob = null; }
async function paint() {
  const turn = ++C.turn, x = subject(), o = { ...C.o, title: C.title ?? x.title, sub: C.o.count ? C.sub ?? x.sub : '', foot: C.o.who && app.prof.handle ? `@${app.prof.handle}` : '' };
  const scene = x.room ? await room(mine(), app.art, 1000, app.faceOf) : null, c = await card(o, { list: x.list, scene, photo: C.photo }); if (turn !== C.turn) return;
  const show = $('.proof canvas'); if (!show) return; show.width = c.width / 2; show.height = c.height / 2; const g = show.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(c, 0, 0, show.width, show.height); $('.paper').style.setProperty('--ar', c.width / c.height); $('.paper').dataset.drawn = turn; C.name = o.title;
  if ($('.over')?.childElementCount !== C.stuck.length) over(); await stick(c.getContext('2d'), C.stuck, c.width); const blob = await new Promise((ok) => c.toBlob(ok, 'image/jpeg', 0.92)); if (turn === C.turn) C.blob = blob;
}
/* ---- stickers on top ---- */
const spot = (s) => `--x:${s.x / 10};--y:${s.y / 10};--w:${17 * s.size / 100};--r:${s.turn}deg`;
function over() {
  const box = $('.over'); if (!box) return; box.innerHTML = C.stuck.map((s, i) => `<button type="button" class="item" data-on="${i}" style="${spot(s)}" aria-label="${PACK[s.v]}"><img src="img/stickers/${s.v}.svg" alt="" draggable="false"></button>`).join(''); stools();
  box.querySelectorAll('[data-on]').forEach((b) => {
    const s = C.stuck[b.dataset.on]; let from = null, moved = false;
    b.addEventListener('pointerdown', (e) => { if (!e.isPrimary || e.button) return; const q = box.getBoundingClientRect(); moved = false; from = { id: e.pointerId, px: e.clientX, py: e.clientY, x: s.x, y: s.y, k: 1000 / q.width, max: (q.height * 1000) / q.width }; try { b.setPointerCapture(e.pointerId); } catch { /* already let go */ } });
    b.addEventListener('pointermove', (e) => { if (!from || e.pointerId !== from.id) return; const a = e.clientX - from.px, c = e.clientY - from.py; if (!moved && Math.hypot(a, c) < 5) return; moved = true; s.x = Math.round(Math.min(1000, Math.max(0, from.x + a * from.k))); s.y = Math.round(Math.min(from.max, Math.max(0, from.y + c * from.k))); b.style.cssText = spot(s); });
    const end = () => { if (!from) return; from = null; if (moved) draw(); }; b.addEventListener('pointerup', end); b.addEventListener('pointercancel', end);
    b.addEventListener('touchmove', (e) => { if (e.cancelable) e.preventDefault(); }, { passive: false }); b.addEventListener('dragstart', (e) => e.preventDefault()); b.addEventListener('contextmenu', (e) => e.preventDefault());
    b.onclick = () => { if (moved) return; C.on = C.on === Number(b.dataset.on) ? -1 : Number(b.dataset.on); stools(); };
  });
}
function stools() {
  const box = $('#stools'), s = C.stuck[C.on]; document.querySelectorAll('.over [data-on]').forEach((b) => { b.classList.toggle('on', Number(b.dataset.on) === C.on); if (Number(b.dataset.on) !== C.on) ungrip(b); }); if (!s) { box.innerHTML = ''; return; }
  const b = $(`.over [data-on="${C.on}"]`), o = { name: 'Sticker', range: [40, 320], get: () => s, set: (v) => { if (v.size) s.size = Math.round(v.size); if (v.turn !== undefined) s.turn = Math.round(v.turn); b.style.cssText = spot(s); }, done: draw };
  const dials = controls(box, { ...o, acts: ['copy', 'off'], act: (k) => { if (k === 'done') { C.on = -1; stools(); return; } if (k === 'copy') { if (C.stuck.length >= STUCK) { app.toast(`A picture holds ${STUCK} stickers`); return; } C.stuck.push({ ...s, x: s.x + (s.x > 750 ? -120 : 120) }); C.on = C.stuck.length - 1; } else { C.stuck.splice(C.on, 1); C.on = -1; } over(); draw(); } });
  grip(b, o, () => { const q = $('.over').getBoundingClientRect(), k = q.width / 1000; return [q.left + s.x * k, q.top + s.y * k]; }, dials);
}

/* ---- the options ---- */
const seg = (key, all) => `<div class="seg" role="group">${Object.entries(all).map(([k, n]) => `<button type="button" data-opt="${key}" data-to="${k}">${Array.isArray(n) ? n[0] : n}</button>`).join('')}</div>`, tick = (key, text) => `<label class="tick"><input type="checkbox" data-flag="${key}" ${C.o[key] ? 'checked' : ''}>${text}</label>`;
const strip = (key, all, art) => `<div class="strip looks">${Object.entries(all).map(([k, n]) => `<button type="button" data-opt="${key}" data-to="${k}" aria-label="${Array.isArray(n) ? n[0] : n}">${art(k, n)}<small>${Array.isArray(n) ? n[0] : n}</small></button>`).join('')}</div>`;
function options() {
  const box = $('#sopts'), x = subject(), t = C.tab; document.querySelectorAll('[data-stab]').forEach((b) => b.setAttribute('aria-pressed', b.dataset.stab === t));
  if (t === 'what') {
    const l = [['room', 'My room'], ['favs', 'Favorites'], ['set', x.set ? app.esc(x.set.name) : 'A set'], ['new', 'Newest'], ['pick', 'Pick figures']].filter(([k]) => (k !== 'room' || mine().things.length) && (k !== 'favs' || app.favs().length));
    box.innerHTML = `<div class="chips">${l.map(([k, n]) => `<button type="button" data-what="${k}" aria-pressed="${C.what === k || k === 'set' && !!x.set}">${n}</button>`).join('')}</div>${x.set ? `<button type="button" class="link" data-other>Choose another set</button>${app.isDone(x.set, app.owned) ? '' : tick('gone', 'Show the missing ones as shadows')}` : ''}${C.what === 'new' ? `<div class="seg" role="group" aria-label="How many">${[6, 9, 12, 20].map((n) => `<button type="button" data-many="${n}" aria-pressed="${C.o.many === n}">${n}</button>`).join('')}</div>` : ''}${C.what === 'pick' ? `<p class="soft small">Up to ${MOST}. They go on in the order you tap them.</p><div class="shelf flush pick2 spick">${newest().map((id) => { const f = app.figOf.get(id), n = C.picks.indexOf(id) + 1; return `<button type="button" class="fig" data-choose="${id}" aria-pressed="${n > 0}">${n ? `<span class="tag">${n}</span>` : ''}<span class="pic">${app.pic(f.img)}</span><b>${app.esc(f.name)}</b></button>`; }).join('')}${app.gaps(newest().length)}</div>` : ''}`;
    const choose = () => pickSet('Which set?', '', (s) => { app.close(); location.hash = `#share/set-${s.id}`; });
    on(box, '[data-what]', (b, d) => { if (d.what === 'set') choose(); else location.hash = `#share/${d.what}`; }); on(box, '[data-other]', choose); on(box, '[data-many]', async (b, d) => { C.o.many = Number(d.many); await style(); options(); });
    on(box, '[data-choose]', (b, d) => { const i = C.picks.indexOf(d.choose); if (i >= 0) C.picks.splice(i, 1); else if (C.picks.length >= MOST) { app.toast(`A picture holds ${MOST}`); return; } else C.picks.push(d.choose); box.querySelectorAll('[data-choose]').forEach((o) => { const n = C.picks.indexOf(o.dataset.choose) + 1; o.setAttribute('aria-pressed', n > 0); $('.tag', o)?.remove(); if (n) o.insertAdjacentHTML('afterbegin', `<span class="tag">${n}</span>`); }); draw(); });
  }
  if (t === 'size') box.innerHTML = `${seg('size', SIZES)}<p class="soft small">${{ story: 'Fits Instagram stories and phone screens.', post: 'Fits an Instagram post.', square: 'Good for texting and profile grids.' }[C.o.size]}</p><h3>Frame</h3>${seg('frame', FRAMES)}`;
  if (t === 'back') { box.innerHTML = `<h3>Colors</h3>${strip('back', COLORS, (k, [, a, b]) => `<i class="swatch" style="background:linear-gradient(160deg,${a},${b})"></i>`)}<h3>Patterns</h3>${strip('back', WALLS, (k) => `<i class="swatch" style="background:url(${img(k)}) 0 0/36px"></i>`)}<h3>Scenes</h3>${strip('back', db.BANNERS, (k) => `<i class="swatch" style="background:url(img/banners/${k}.svg) center/cover"></i>`)}<label class="btn alt wide" style="margin-top:14px">${C.photo ? 'Change your photo' : 'Use your own photo'}<input class="sr" type="file" accept="image/*" id="sphoto"></label>`; $('#sphoto').onchange = async (e) => { const f = e.target.files[0]; e.target.value = ''; if (!f) return; drop(); C.photo = URL.createObjectURL(f); C.o.back = 'photo'; options(); draw(); }; }
  if (t === 'look') box.innerHTML = x.room ? '<p class="soft">Your room is shown the way you decorated it.</p><a class="btn alt wide" href="#room">Decorate my room</a>' : `${seg('layout', LAYOUTS)}${C.o.layout === 'shelf' ? strip('shelf', SHELVES, (k, [, a, b]) => `<i class="swatch plankish" style="--a:${a};--b:${b};background:#b9b2c4"></i>`) : ''}${tick('names', 'Show each figure’s name')}`;
  if (t === 'text') { box.innerHTML = `<label>Title<input id="stitle" maxlength="40" autocomplete="off" value="${app.esc(C.title ?? x.title)}"></label>${x.sub || C.sub ? `<label>Second line<input id="ssub" maxlength="50" autocomplete="off" value="${app.esc(C.sub ?? x.sub)}" ${C.o.count ? '' : 'disabled'}></label>` : ''}<h3>Lettering</h3><div class="chips fonts">${Object.entries(FONTS).map(([k, [n, f, w]]) => `<button type="button" data-opt="font" data-to="${k}" style="font-family:${app.esc(f)};font-weight:${w}">${n}</button>`).join('')}</div><h3>Letter color</h3><div class="dots inks">${Object.entries(INKS).map(([k, n]) => `<button type="button" data-opt="ink" data-to="${k}" aria-label="${n}" style="background:${k || 'linear-gradient(135deg,#fff 50%,#3a2430 50%)'}"></button>`).join('')}</div>${x.sub ? tick('count', 'Show the second line') : ''}${app.prof.handle ? tick('who', `Show my username, @${app.esc(app.prof.handle)}`) : ''}${tick('mark', 'Show “Made with Shelfie”')}`; $('#stitle').oninput = (e) => { C.title = e.target.value; draw(); }; const s = $('#ssub'); if (s) s.oninput = (e) => { C.sub = e.target.value; draw(); }; }
  if (t === 'stick') { box.innerHTML = `<p class="soft small">Tap to add one, then drag it on the picture. Tap it there to resize, tilt or remove it.</p><div class="stickers">${Object.entries(PACK).map(([k, n]) => `<button type="button" data-spack="${k}" aria-label="${n}"><img src="img/stickers/${k}.svg" alt=""></button>`).join('')}</div>`; on(box, '[data-spack]', (b, d) => { if (C.stuck.length >= STUCK) { app.toast(`A picture holds ${STUCK} stickers`); return; } const [, W, H] = SIZES[C.o.size]; C.stuck.push({ v: d.spack, x: 150 + Math.floor(Math.random() * 700), y: Math.round((H / W) * (150 + Math.random() * 700)), size: 100, turn: Math.floor(Math.random() * 31) - 15 }); C.on = -1; over(); stools(); draw(); app.toast('Added to your picture'); }); }
  const mark = () => box.querySelectorAll('[data-opt]').forEach((b) => b.setAttribute('aria-pressed', C.o[b.dataset.opt] === b.dataset.to)); mark();
  box.querySelectorAll('[data-opt]').forEach((b) => { b.onclick = async () => { const { opt, to } = b.dataset, was = C.o.size; C.o[opt] = to; if (opt === 'size') { const k = SIZES[to][2] / SIZES[was][2]; for (const s of C.stuck) s.y = Math.round(s.y * k); } mark(); if (['size', 'layout'].includes(opt)) options(); await style(); }; });
  box.querySelectorAll('[data-flag]').forEach((c) => { c.onchange = async () => { C.o[c.dataset.flag] = c.checked; await style(); if (c.dataset.flag === 'count') options(); }; });
}
const drop = () => { if (C.photo) { URL.revokeObjectURL(C.photo); forget(C.photo); } };
export const reset = () => { drop(); Object.assign(C, { o: null, what: '', title: null, sub: null, picks: [], stuck: [], on: -1, photo: '', blob: null }); };
