// The photo booth: a photo from the camera or the phone, with figures you own standing in it.
// Everything is made on this phone and kept in memory only. A picture leaves it when you share, save or post it.
import { user } from '../sync.js';
import { ask } from '../pop.js';
import { app, on, sharing, uid } from '../friends/core.js';
import { newPhoto } from '../friends/feed.js';
import { PACK, makeSticker } from '../friends/sticker.js';
import { UNDER, WALLS, img } from './look.js';
import { FONTS } from './paint.js';
import { ICON } from './room.js';
import { canShare, keep, ready, send } from './send.js';
import { camera, hasCamera } from './camera.js';
import { FILTERS, FRAMES, INKS, SHAPES, STYLES, compose, dims, plan, prepare } from './shots.js';

const MOST = 24, FRESH = () => ({ o: { shape: 'photo', frame: '', filter: '' }, shots: [], things: [], on: '', tab: 'photo', blob: null, turn: 0, word: { font: 'round', style: 'bubble', ink: '#2b2230' }, mine: [] }), B = FRESH();
const $ = (s, r = document) => r.querySelector(s), clamp = (n, lo, hi) => Math.min(hi, Math.max(lo, n)), member = () => !!(uid() && user()?.member && app.prof.handle);
const spots = () => plan(B.o).cells, taken = () => spots().filter((_, i) => B.shots[i]).length, unit = () => plan(B.o).W / 1000, picked = () => (B.on.startsWith('t') ? B.things[Number(B.on.slice(1))] : null), cell = () => (B.on.startsWith('c') ? Number(B.on.slice(1)) : -1);
const owned = () => [...new Set([...app.items].sort((a, b) => b.added - a.added).map((i) => i.figId))].filter((id) => app.figOf.get(id)?.img);

export function page(el, id) {
  if (id && app.owned(id) && app.figOf.get(id)?.img) { history.replaceState(null, '', '#booth'); if (!B.things.some((t) => t.v === id)) add('fig', id, true); B.on = ''; }
  const cam = hasCamera();
  el.innerHTML = `<a class="back" href="#profile">‹ Profile</a><h1>Photo booth</h1><div class="proof"><div class="paper booth"><canvas role="img" aria-label="Your picture"></canvas><div class="over"></div></div></div><div id="btools"></div>
    <div class="row sharego" id="bmain"></div>
    <div class="chips tabs2" role="group" aria-label="Change">${[['photo', 'Photo'], ['fig', 'Figures'], ['stick', 'Stickers'], ['text', 'Words'], ['frame', 'Frame'], ['filter', 'Filter']].map(([k, n]) => `<button type="button" data-btab="${k}">${n}</button>`).join('')}</div><div id="sopts"></div><input class="sr" type="file" accept="image/*" id="bfile" tabindex="-1" aria-hidden="true">`;
  $('.paper', el).style.setProperty('--ar', plan(B.o).W / plan(B.o).H); $('#sopts', el).dataset.cam = cam ? '1' : '';
  on(el, '[data-btab]', (b, d) => { B.tab = d.btab; options(); }); $('#bfile', el).onchange = files; hands($('.over', el)); options(); refresh();
}
// Leaving the page closes nothing: the picture is still there when they come back.
export const reset = () => Object.assign(B, FRESH());

/* ---- the preview ---- */
let frame = 0, wait = null, busy = false, again = false;
function draw() { B.blob = null; clearTimeout(wait); wait = setTimeout(bake, 350); if (!frame) frame = requestAnimationFrame(paint); }
async function paint() {
  frame = 0; if (busy) { again = true; return; } const c = $('.booth canvas'); if (!c) return; busy = true;
  try { const w = Math.round(Math.max(200, c.clientWidth) * Math.min(2, devicePixelRatio || 1)); await compose(B.o, B.shots, B.things, w, { out: c }); $('.booth').dataset.drawn = ++B.turn; outlines(); } catch (e) { console.error(e); app.toast('That picture could not be made'); } finally { busy = false; if (again) { again = false; draw(); } }
}
// The full-size picture is made whenever things have been still for a moment.
let baked = 0;
async function bake() { const n = ++baked; if (!taken()) return; try { const c = await compose(B.o, B.shots, B.things, plan(B.o).W); const b = await new Promise((ok) => c.toBlob(ok, 'image/jpeg', 0.92)); if (n === baked) B.blob = b; } catch (e) { console.error(e); } }
const nameOf = (t) => (t.k === 'fig' ? app.figOf.get(t.v).name : t.k === 'pack' ? PACK[t.v] : t.k === 'word' ? t.v : 'Your sticker');
function outlines() {
  const box = $('.over'); if (!box) return; const p = plan(B.o), H = (p.H / p.W) * 1000; box.style.setProperty('--tall', H / 10);
  if (box.childElementCount !== p.cells.length + B.things.length) box.innerHTML = p.cells.map((_, i) => `<button type="button" class="hole" data-b="c${i}"></button>`).join('') + B.things.map((_, i) => `<button type="button" class="item" data-b="t${i}"></button>`).join('');
  p.cells.forEach((q, i) => { const b = $(`[data-b=c${i}]`, box); b.style.cssText = `left:${(q.x / p.W) * 100}%;top:${(q.y / p.H) * 100}%;width:${(q.w / p.W) * 100}%;height:${(q.h / p.H) * 100}%`; b.setAttribute('aria-label', B.shots[i] ? `Photo ${i + 1}` : `Add photo ${i + 1}`); const full = !!B.shots[i]; if (b.dataset.full !== String(full)) { b.dataset.full = full; b.innerHTML = full ? '' : `<span>${CAM}${p.cells.length > 1 ? '' : 'Add a photo'}</span>`; } b.classList.toggle('on', B.on === `c${i}`); });
  B.things.forEach((t, i) => { const b = $(`[data-b=t${i}]`, box), [w, h] = dims(t); b.style.cssText = `--x:${t.x / 10};--y:${t.y / 10};--w:${w / 10};--r:${t.turn}deg;height:${h / 10}cqw`; b.setAttribute('aria-label', nameOf(t)); b.classList.toggle('on', B.on === `t${i}`); });
}
const CAM = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 8h3l2-3h6l2 3h3v11H4z"/><circle cx="12" cy="13" r="3.500"/></svg>';
function refresh() { $('.booth')?.style.setProperty('--ar', plan(B.o).W / plan(B.o).H); draw(); outlines(); tools(); main(); }

/* ---- fingers: one moves, two resize and tilt ---- */
function hands(box) {
  const down = new Map(); let hold = null;
  const mid = () => { const l = [...down.values()]; return l.length > 1 ? { x: (l[0].x + l[1].x) / 2, y: (l[0].y + l[1].y) / 2, d: Math.hypot(l[1].x - l[0].x, l[1].y - l[0].y) || 1, a: Math.atan2(l[1].y - l[0].y, l[1].x - l[0].x) } : { ...l[0], d: 0, a: 0 }; };
  const grab = () => { const t = picked(), s = B.shots[cell()], q = spots()[cell()]; hold = t ? { m: mid(), t, was: { ...t } } : s ? { m: mid(), s, q, was: { ...s } } : null; };
  box.addEventListener('pointerdown', (e) => {
    if (e.button || down.size > 1) return; const b = e.target.closest('[data-b]'); if (!down.size) { box.dataset.first = b?.dataset.b || ''; box.dataset.was = B.on; box.dataset.far = ''; }
    down.set(e.pointerId, { x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY }); try { box.setPointerCapture(e.pointerId); } catch { /* already let go */ }
    if (down.size === 1 && b && !(b.dataset.b.startsWith('c') && !B.shots[b.dataset.b.slice(1)])) { if (B.on !== b.dataset.b) { B.on = b.dataset.b; outlines(); } } grab();
  });
  box.addEventListener('pointermove', (e) => {
    const f = down.get(e.pointerId); if (!f) return; f.x = e.clientX; f.y = e.clientY; if (!box.dataset.far) { if (down.size < 2 && Math.hypot(f.x - f.x0, f.y - f.y0) < 6) return; box.dataset.far = '1'; } if (!hold) return;
    const m = mid(), k = 1000 / box.clientWidth, dx = (m.x - hold.m.x) * k, dy = (m.y - hold.m.y) * k, big = hold.m.d ? m.d / hold.m.d : 1, H = (plan(B.o).H / plan(B.o).W) * 1000;
    if (hold.t) { const { t, was } = hold; t.x = clamp(was.x + dx, 0, 1000); t.y = clamp(was.y + dy, 0, H); if (hold.m.d) { t.size = clamp(was.size * big, 30, 400); t.turn = turned(was.turn + ((m.a - hold.m.a) * 180) / Math.PI); } }
    else { const { s, q, was } = hold, u = unit(); s.z = clamp(was.z * big, 1, 5); const r = Math.max(q.w / s.w, q.h / s.h) * s.z, ox = s.w * r - q.w, oy = s.h * r - q.h, r0 = Math.max(q.w / s.w, q.h / s.h) * was.z; s.px = ox > 1 ? clamp((was.px * (s.w * r0 - q.w) + 2 * dx * u) / ox, -1, 1) : 0; s.py = oy > 1 ? clamp((was.py * (s.h * r0 - q.h) + 2 * dy * u) / oy, -1, 1) : 0; }
    draw();
  });
  const end = (e) => {
    if (!down.delete(e.pointerId)) return; if (down.size) { grab(); return; } hold = null; if (box.dataset.far) { tools(); return; }
    if (e.type === 'pointercancel') return; tap(box.dataset.first, box.dataset.was);
  };
  box.addEventListener('pointerup', end); box.addEventListener('pointercancel', end);
  // iPhones take the drag away for scrolling unless every move is claimed.
  box.addEventListener('touchmove', (e) => { if (e.cancelable) e.preventDefault(); }, { passive: false }); box.addEventListener('dragstart', (e) => e.preventDefault()); box.addEventListener('contextmenu', (e) => e.preventDefault());
  box.addEventListener('click', (e) => { if (e.detail === 0) { const b = e.target.closest('[data-b]'); if (b) tap(b.dataset.b, B.on); } }); // the keyboard
}
const turned = (n) => ((((n + 180) % 360) + 360) % 360) - 180;
function tap(id, was) {
  if (!id) { B.on = ''; } else if (id.startsWith('c') && !B.shots[id.slice(1)]) { B.on = ''; B.want = Number(id.slice(1)); add1(); } else if (id === was) B.on = ''; else B.on = id;
  outlines(); tools();
}
function tools() {
  const box = $('#btools'); if (!box) return; const t = picked(), c = cell(), s = B.shots[c]; $('#bmain').hidden = !!(t || s); if (!t && !s) { box.innerHTML = ''; B.on = ''; return; }
  const icon = (k, n, more = '') => `<button type="button" data-bt="${k}" aria-label="${n}" ${more}>${k === 'shade' ? SHADE : ICON[k]}</button>`, text = (k, n, w) => `<button type="button" class="say w${w}${k === 'off' ? ' off' : ''}" data-bt="${k}">${n}</button>`, zoom = icon('small', 'Smaller') + icon('big', 'Bigger'), flip = icon('flip', 'Flip'), fig = t?.k === 'fig', end = (w) => text('off', 'Remove', 2) + text('done', 'Done', w);
  box.innerHTML = `<div class="tools two six" role="group" aria-label="${app.esc(t ? nameOf(t) : `Photo ${c + 1}`)}">${t ? `${zoom}${icon('left', 'Tilt left')}${icon('right', 'Tilt right')}${t.k === 'word' ? text('edit', 'Edit', 1) : flip}${fig ? icon('shade', 'Shadow', `aria-pressed="${t.shade}"`) : ''}${icon('copy', 'Copy')}${icon('front', 'Bring to front')}${icon('back', 'Send to back')}${end(fig ? 1 : 2)}` : `${zoom}${flip}${text('again', 'Replace', 3)}${text('off', 'Remove', 3)}${text('done', 'Done', 3)}`}</div>`;
  on(box, '[data-bt]', (b, d) => {
    const k = d.bt, i = Number(B.on.slice(1)); if (k === 'done') { B.on = ''; outlines(); tools(); return; }
    if (s) { if (k === 'small') s.z = Math.max(1, s.z / 1.15); if (k === 'big') s.z = Math.min(5, s.z * 1.15); if (k === 'flip') s.flip = !s.flip; if (k === 'again') { B.want = c; add1(); return; } if (k === 'off') { B.shots[c] = null; B.on = ''; refresh(); return; } draw(); return; }
    if (k === 'small') t.size = Math.max(30, t.size / 1.12); if (k === 'big') t.size = Math.min(400, t.size * 1.12); if (k === 'left') t.turn = turned(t.turn - 8); if (k === 'right') t.turn = turned(t.turn + 8); if (k === 'flip') t.flip = !t.flip; if (k === 'shade') { t.shade = !t.shade; b.setAttribute('aria-pressed', t.shade); }
    if (k === 'off') { B.things.splice(i, 1); B.on = ''; } if (k === 'copy') { if (full()) return; B.things.push({ ...t, x: clamp(t.x + (t.x > 750 ? -120 : 120), 0, 1000) }); B.on = `t${B.things.length - 1}`; }
    if (k === 'front' || k === 'back') { B.things.splice(i, 1); if (k === 'front') B.things.push(t); else B.things.unshift(t); B.on = `t${B.things.indexOf(t)}`; } if (k === 'edit') { B.tab = 'text'; options(); $('#bwords')?.focus(); }
    draw(); if (['off', 'copy', 'front', 'back'].includes(k)) { outlines(); tools(); marks(); }
  });
}
const SHADE = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 4a4 4 0 0 1 4 4c0 4-1.500 5-1.500 8h-5C9.500 13 8 12 8 8a4 4 0 0 1 4-4z"/><path d="M5 19.500c2-1 12-1 14 0"/></svg>';
function main() {
  const box = $('#bmain'); if (!box) return; const got = taken(), cam = hasCamera(), can = canShare();
  box.innerHTML = got ? `${can ? '<button type="button" class="btn" data-bsend>Share</button>' : ''}<button type="button" class="btn ${can ? 'alt' : ''}" data-bkeep>Save</button>${member() ? '<button type="button" class="btn alt" data-bpost>Post</button>' : ''}` : `${cam ? '<button type="button" class="btn" data-bcam>Open camera</button>' : ''}<button type="button" class="btn ${cam ? 'alt' : ''}" data-bpick>Choose a photo</button>`;
  const get = () => B.blob; on(box, '[data-bsend]', () => whole() && send(get, 'photo booth')); on(box, '[data-bkeep]', () => whole() && keep(get, 'photo booth')); on(box, '[data-bcam]', () => shoot()); on(box, '[data-bpick]', () => $('#bfile').click());
  on(box, '[data-bpost]', async () => { if (!whole()) return; if (!sharing()) { app.toast('Turn on “My activity” in Edit profile first.'); return; } try { await newPhoto('', await ready(get, 'photo booth')); } catch (e) { app.toast(e.message); } });
}
const whole = () => { const left = spots().length - taken(); if (left) app.toast(`Add ${left} more photo${left === 1 ? '' : 's'} first`); return !left; };

/* ---- photos ---- */
function add1() {
  if (!hasCamera()) { $('#bfile').click(); return; }
  app.panel('Add a photo', '<button type="button" class="btn wide" data-one="cam" style="margin-bottom:10px">Open camera</button><button type="button" class="btn alt wide" data-one="file">Choose a photo</button><div style="height:22px"></div>');
  on($('#sheet'), '[data-one]', (b, d) => { const n = B.want; app.close(); if (d.one === 'cam') shoot([n]); else $('#bfile').click(); });
}
function shoot(cells) {
  const all = spots().map((_, i) => i), open = all.filter((i) => !B.shots[i]); B.want = undefined; B.on = '';
  camera(B.o, B.things, cells || (open.length ? open : all), (i, s) => { B.shots[i] = s; refresh(); if (B.tab === 'photo') options(); });
}
async function open(file) {
  const u = URL.createObjectURL(file), i = new Image(); i.src = u; try { await i.decode(); } catch { throw new Error('That photo could not be opened'); } finally { setTimeout(() => URL.revokeObjectURL(u), 1000); }
  // Drawn again and made smaller, which also drops hidden details like where it was taken.
  const k = Math.min(1, 1800 / Math.max(i.naturalWidth, i.naturalHeight)), c = document.createElement('canvas'); c.width = Math.round(i.naturalWidth * k); c.height = Math.round(i.naturalHeight * k); const g = c.getContext('2d'); g.imageSmoothingQuality = 'high'; g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(i, 0, 0, c.width, c.height); return { c, w: c.width, h: c.height, z: 1, px: 0, py: 0, flip: false };
}
async function files(e) {
  const l = [...e.target.files]; e.target.value = ''; if (!l.length) return; const all = spots().map((_, i) => i), open2 = all.filter((i) => !B.shots[i]), into = B.want !== undefined ? [B.want] : open2.length ? open2 : all; B.want = undefined; B.on = '';
  try { for (const [n, f] of l.slice(0, into.length).entries()) B.shots[into[n]] = await open(f); } catch (x) { app.toast(x.message); } refresh(); if (B.tab === 'photo') options();
}

/* ---- things on top ---- */
const full = () => B.things.length >= MOST && (app.toast(`A picture holds ${MOST} things`), true);
function add(k, v, quiet, more = {}) {
  if (!quiet && full()) return false; const p = plan(B.o), q = p.cells[Math.max(0, p.cells.findIndex((_, i) => !B.things.some((t) => t.cell === i)))], n = B.things.length, u = p.W / 1000, side = [0.5, 0.26, 0.74, 0.38, 0.62][n % 5];
  B.things.push({ k, v, x: (q.x + q.w * (p.cells.length > 1 ? [0.72, 0.28, 0.5][n % 3] : side)) / u, y: (q.y + q.h * (k === 'fig' ? (p.cells.length > 1 ? 0.62 : 0.72) : 0.3)) / u, size: 100, turn: 0, flip: false, shade: true, cell: p.cells.indexOf(q), src: k === 'fig' ? app.art(v) : k === 'pack' ? `img/stickers/${v}.svg` : k === 'pic' ? v : '', ...more });
  if (!quiet) { const t = B.things.at(-1), top = $('.booth')?.getBoundingClientRect().top; if (top < 0) scrollBy({ top: top - 70, behavior: 'smooth' }); B.on = `t${B.things.length - 1}`; prepare([t]).then(() => { if (!B.things.includes(t)) return; outlines(); tools(); }); draw(); marks(); } return true;
}
function marks() { document.querySelectorAll('#sopts [data-bfig],#sopts [data-bpack]').forEach((b) => { const v = b.dataset.bfig || b.dataset.bpack, n = B.things.filter((t) => t.v === v).length; $('.tag', b)?.remove(); if (n) b.insertAdjacentHTML('afterbegin', `<span class="tag">${n > 1 ? n : '✓'}</span>`); }); }

/* ---- the options ---- */
function shape(to) {
  const a = plan(B.o), z = plan({ ...B.o, ...to }), ka = (a.H / a.W) * 1000, kz = (z.H / z.W) * 1000; for (const t of B.things) { t.y = (t.y * kz) / ka; } Object.assign(B.o, to); if (a.cells.length !== z.cells.length) { B.shots = [...B.shots.filter(Boolean), ...B.spare || []]; B.spare = B.shots.slice(z.cells.length); B.shots.length = Math.min(B.shots.length, z.cells.length); }
  B.on = ''; const box = $('.over'); if (box) box.innerHTML = ''; refresh();
}
function options() {
  const box = $('#sopts'), t = B.tab, cam = box.dataset.cam; document.querySelectorAll('[data-btab]').forEach((b) => b.setAttribute('aria-pressed', b.dataset.btab === t));
  if (t === 'photo') {
    const got = taken(), many = spots().length > 1;
    box.innerHTML = `<div class="chips shapes">${Object.entries(SHAPES).map(([k, [n]]) => `<button type="button" data-bshape="${k}" aria-pressed="${B.o.shape === k}">${n}</button>`).join('')}</div>${got ? `<div class="row" style="margin-top:12px">${cam ? `<button type="button" class="btn alt" data-bcam>${got < spots().length ? 'Open camera' : many ? 'Retake all' : 'Retake'}</button>` : ''}<button type="button" class="btn alt" data-bpick>${got < spots().length ? 'Choose a photo' : 'Choose another'}</button></div><p class="center"><button type="button" class="link" data-bclear>Start over</button></p>` : ''}<p class="soft small">${many ? 'The camera counts down and takes them one after another. Tap a photo to move, zoom or replace it.' : 'Add figures first and you’ll see them in the camera while you line it up.'} Photos stay on your phone unless you share or post them.</p>`;
    on(box, '[data-bshape]', (b, d) => { shape({ shape: d.bshape }); options(); }); on(box, '[data-bcam]', () => shoot()); on(box, '[data-bpick]', () => $('#bfile').click()); on(box, '[data-bclear]', async () => { if (!await ask('Start over?', 'This clears the photos, figures and words in this picture.', 'Start over')) return; reset(); app.render(true); });
  }
  if (t === 'fig') {
    const l = owned(); box.innerHTML = l.length ? `<div class="sideways">${l.map((id) => `<button type="button" class="fig" data-bfig="${id}"><span class="pic">${app.pic(app.art(id))}</span><b>${app.esc(app.figOf.get(id).name)}</b></button>`).join('')}</div>` : '<p class="soft">Add a figure to your collection first, then it can be in your photos.</p><a class="btn alt wide" href="#sets">Browse sets</a>'; on(box, '[data-bfig]', (b, d) => add('fig', d.bfig)); marks();
  }
  if (t === 'stick') {
    box.innerHTML = `<div class="stickers"><label class="add" aria-label="Make one from a photo"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg><small>Your photo</small><input class="sr" type="file" accept="image/*"></label>${B.mine.map((s, i) => `<button type="button" data-bmine="${i}" aria-label="Your sticker"><img src="${s}" alt=""></button>`).join('')}${Object.entries(PACK).map(([k, n]) => `<button type="button" data-bpack="${k}" aria-label="${n}"><img src="img/stickers/${k}.svg" alt=""></button>`).join('')}</div><div id="smake"></div>`;
    on(box, '[data-bpack]', (b, d) => add('pack', d.bpack)); on(box, '[data-bmine]', (b, d) => add('pic', B.mine[d.bmine])); marks(); $('input', box).onchange = async (e) => { const f = e.target.files[0]; e.target.value = ''; if (!f) return; const m = $('#smake', box); try { await makeSticker(m, f, async (src) => { if (!B.mine.includes(src)) B.mine.unshift(src); if (add('pic', src)) options(); }); m.scrollIntoView({ block: 'nearest' }); } catch (x) { app.toast(x.message); } };
  }
  if (t === 'text') {
    const w = () => (picked()?.k === 'word' ? picked() : null), s = w() || B.word, day = new Date().toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }), set = (k, v) => { B.word[k] = v; const x = w(); if (x) { x[k] = v; draw(); } marks2(); };
    box.innerHTML = `<form id="bform" novalidate><label>Words<input id="bwords" maxlength="60" autocomplete="off" placeholder="Best day ever" value="${app.esc(w()?.v || '')}"></label><div class="row"><button class="btn">${w() ? 'Done' : 'Add words'}</button>${w() ? '' : `<button type="button" class="btn alt" data-bday>${day}</button>`}</div></form><h3>Style</h3><div class="seg" role="group">${Object.entries(STYLES).map(([k, n]) => `<button type="button" data-bw="style" data-to="${k}">${n}</button>`).join('')}</div><h3>Lettering</h3><div class="chips fonts">${Object.entries(FONTS).map(([k, [n, f, b]]) => `<button type="button" data-bw="font" data-to="${k}" style="font-family:${app.esc(f)};font-weight:${b}">${n}</button>`).join('')}</div><h3>Color</h3><div class="dots inks">${Object.entries(INKS).map(([k, n]) => `<button type="button" data-bw="ink" data-to="${k}" aria-label="${n}" style="background:${k}"></button>`).join('')}</div>`;
    const marks2 = () => box.querySelectorAll('[data-bw]').forEach((b) => b.setAttribute('aria-pressed', (w() || B.word)[b.dataset.bw] === b.dataset.to)); if (w()) for (const k of ['style', 'font', 'ink']) B.word[k] = s[k]; marks2();
    on(box, '[data-bw]', (b, d) => set(d.bw, d.to)); on(box, '[data-bday]', () => { add('word', day, false, { ...B.word }); options(); });
    $('#bwords').oninput = (e) => { const x = w(), v = e.target.value.replace(/\s+/g, ' '); if (x && v.trim()) { x.v = v; draw(); } }; $('#bform').onsubmit = (e) => { e.preventDefault(); const v = $('#bwords').value.trim().replace(/\s+/g, ' '); document.activeElement?.blur(); if (w()) { B.on = ''; outlines(); tools(); options(); return; } if (!v) { app.toast('Type the words first'); return; } if (add('word', v, false, { ...B.word })) options(); };
  }
  const strip = (key, all, art) => `<div class="strip looks">${Object.entries(all).map(([k, n]) => `<button type="button" data-bo="${key}" data-to="${k}" aria-pressed="${B.o[key] === k}">${art(k)}<small>${Array.isArray(n) ? n[0] : n}</small></button>`).join('')}</div>`;
  if (t === 'frame') { const all = spots().length > 1 ? Object.fromEntries(Object.entries(FRAMES).filter(([k]) => k && k !== 'polaroid')) : FRAMES; box.innerHTML = strip('frame', all, (k) => `<i class="swatch framed" style="background:${WALLS[k] ? `url(${img(k)}) 0 0/36px ${UNDER[k]}` : k ? FRAMES[k][1] : '#0000'}"><i></i></i>`); }
  if (t === 'filter') box.innerHTML = strip('filter', FILTERS, (k) => `<canvas class="swatch" data-look="${k}" width="156" height="128"></canvas>`);
  on(box, '[data-bo]', (b, d) => { if (d.bo === 'frame') shape({ frame: d.to }); else { B.o.filter = d.to; draw(); } box.querySelectorAll('[data-bo]').forEach((o) => o.setAttribute('aria-pressed', o === b)); }); if (t === 'filter') tries(box);
}
// Every filter, shown on their own photo.
async function tries(box) { for (const c of box.querySelectorAll('[data-look]')) { const p = await compose({ shape: 'square', frame: '', filter: c.dataset.look }, [B.shots.find(Boolean)], B.shots.some(Boolean) ? [] : B.things.filter((t) => t.k === 'fig').slice(0, 1).map((t) => ({ ...t, x: 500, y: 520, size: 190 })), 200); const g = c.getContext('2d'); g.drawImage(p, 0, 18, 200, 164, 0, 0, 156, 128); } }
