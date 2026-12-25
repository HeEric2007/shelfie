import * as db from './db.js';
import * as account from './sync.js';
import * as social from './social.js';
import { burst } from './confetti.js';
import { reorder } from './reorder.js';
import { find, match, warm } from './scan.js';
import * as howto from './howto.js';
import { picks } from './pick.js';
import { ask } from './pop.js';
import { pull } from './pull.js';
import * as several from './several.js';
import * as moves from './movers.js';
import * as records from './records.js';
import * as watch from './watch.js';
import * as sold from './sold.js';
import * as store from './store.js';
import * as pulls from './pulls.js';
import * as tags from './tags.js';
import * as wanted from './wanted.js';
import * as shelves from './shelves.js';
import * as fr from './friends/core.js';
import * as myroom from './room/room.js';
import * as pet from './pet/index.js';
import * as sharing from './room/share.js';
import * as features from './friends/index.js';
import { ebayUrl, plain, searchText, costOf, totalOf, valueOf } from './pricing.js';

const $ = (s, r = document) => r.querySelector(s), view = $('#view'), sheet = $('#sheet');
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const usd = (n) => n.toLocaleString('en-US', { style: 'currency', currency: 'USD' });
const today = () => { const d = new Date(); return new Date(d - d.getTimezoneOffset() * 6e4).toISOString().slice(0, 10); };
const BRAND = { smiski: 'Smiski', sonny: 'Sonny Angel' };
const GHOST = '<svg class="ghost" viewBox="0 0 58 92" aria-hidden="true"><circle cx="29" cy="25" r="23"/><path d="M10 92c-4-28 4-46 19-46s23 18 19 46z"/></svg>';

let catalog = [], prices = null, items = [], wish = new Set(), history = [], ui = { brand: 'all', sort: 'new', cat: 'smiski', q: '', tab: 'owned', find: '', only: '', span: 7 }, figHist = {};
const seriesOf = new Map(), figOf = new Map();
const owned = (figId) => items.find((i) => i.figId === figId);
const nameOf = (i) => figOf.get(i.figId)?.name || i.name || 'Unnamed figure';
const brandOf = (i) => seriesOf.get(i.figId)?.brand || i.brand;
const calm = matchMedia('(prefers-reduced-motion: reduce)');
// Counts from the last number shown to the new one.
const shown = {};
function roll(el, key, to) {
  const from = shown[key] ?? 0; shown[key] = to; if (!el || calm.matches || from === to) return;
  const t0 = performance.now(); el.setAttribute('aria-label', usd(to));
  (function step(t) { const k = Math.min(1, Math.max(0, (t - t0) / 900)), e = 1 - (1 - k) ** 4; el.textContent = usd(from + (to - from) * e); if (k < 1 && el.isConnected) requestAnimationFrame(step); })(t0);
}
// Marks a freshly opened view so its pieces animate in once, not on every small refresh.
function entrance(root = view) { root.classList.remove('enter'); if (calm.matches) return; void root.offsetWidth; root.classList.add('enter'); root.querySelectorAll('.shelf .fig').forEach((e, i) => e.style.setProperty('--i', Math.min(i, 14))); root.querySelectorAll('.series').forEach((e, i) => e.style.setProperty('--i', Math.min(i, 10))); }
let toastTimer;
function toast(t, top) { const e = $('#toast'); e.textContent = t; e.classList.toggle('top', !!top); if (e.showPopover) { if (e.matches(':popover-open')) e.hidePopover(); e.showPopover(); void e.offsetWidth; } e.classList.add('on'); clearTimeout(toastTimer); toastTimer = setTimeout(() => e.classList.remove('on'), top ? 6000 : 2800); } // a popover, so it is not hidden behind an open figure
const pic = (src, own) => (src ? `<img src="${esc(src)}" alt="" loading="lazy" decoding="sync"${own ? ' class="own"' : ''}>` : GHOST);
// Her own photo or the official picture, whichever she picked for that figure.
const usesOwn = (i) => !!i?.thumb && !(i.stock && figOf.get(i.figId)?.img);
const cardPic = (i, f) => pic(usesOwn(i) ? i.thumb : (f || figOf.get(i?.figId))?.img, usesOwn(i));
// Finishes the last row, so the shelf board runs all the way across.
const gaps = (n) => { const c = innerWidth >= 560 ? 5 : 3; return '<span class="gap" aria-hidden="true"></span>'.repeat((c - (n % c)) % c); };
document.addEventListener('error', (e) => { if (e.target.tagName === 'IMG') e.target.outerHTML = GHOST; }, true);
const seg = (name, opts, cur) => `<div class="seg" role="group" aria-label="${name}">${opts.map(([v, l]) => `<button type="button" data-${name}="${v}" aria-pressed="${v === cur}">${l}</button>`).join('')}</div>`;

/* ---------- Shelf ---------- */
const checked = () => priceNote().replace(/^eBay asking prices(, | are )/, '');
const priceNote = () => {
  if (!prices?.updated) return '';
  const h = (Date.now() - Date.parse(prices.updated)) / 36e5;
  return h < 24 ? `eBay asking prices, checked ${h < 1 ? 'within the hour' : `${Math.round(h)}h ago`}` : `eBay asking prices are ${Math.floor(h / 24)} day${h >= 48 ? 's' : ''} old`;
};
const shortDate = (d, y) => new Date(d + 'T12:00').toLocaleDateString('en-US', { month: 'short', day: 'numeric', ...(y && { year: 'numeric' }) });
function plot(points, label) {
  const p = db.daily(points).slice(-365); if (!p.length) return '';
  if (p.length < 2) return `<figure class="plot first"><svg viewBox="0 0 600 96" preserveAspectRatio="none" role="img" aria-label="${label}: ${usd(p[0].v)} today"><line x1="0" x2="600" y1="96" y2="96" stroke="var(--line)" vector-effect="non-scaling-stroke"/><line x1="0" x2="600" y1="44" y2="44" stroke="var(--series)" stroke-width="2" stroke-dasharray="2 7" stroke-linecap="round" vector-effect="non-scaling-stroke"/></svg><i></i><figcaption class="small soft">Tracking started today at ${usd(p[0].v)}. A new point is added each day you open the app.</figcaption></figure>`;
  const W = 600, H = 96, vs = p.map((x) => x.v), lo = Math.min(...vs), hi = Math.max(...vs), t0 = Date.parse(p[0].d), t1 = Date.parse(p.at(-1).d);
  const xy = p.map((x) => [((Date.parse(x.d) - t0) / (t1 - t0)) * W, hi === lo ? H / 2 : H - 8 - ((x.v - lo) / (hi - lo)) * (H - 24)]);
  return `<figure class="plot" data-points="${esc(JSON.stringify(p))}"><svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" role="img" aria-label="${label}: ${usd(p[0].v)} on ${p[0].d}, ${usd(p.at(-1).v)} on ${p.at(-1).d}">
  <line x1="0" x2="${W}" y1="${H}" y2="${H}" stroke="var(--line)" vector-effect="non-scaling-stroke"/>
  <defs><linearGradient id="wash" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="var(--series)" stop-opacity=".34"/><stop offset="1" stop-color="var(--series)" stop-opacity="0"/></linearGradient></defs><path class="wash" d="M0 ${H}L${xy.map((q) => q.map((n) => n.toFixed(1)).join(' ')).join('L')}L${W} ${H}Z" fill="url(#wash)"/>
  <polyline pathLength="1" points="${xy.map((q) => q.map((n) => n.toFixed(1)).join()).join(' ')}" fill="none" stroke="var(--series)" stroke-width="2" stroke-linejoin="round" stroke-linecap="round" vector-effect="non-scaling-stroke"/>
  <line class="hair" y1="0" y2="${H}" stroke="var(--soft)" vector-effect="non-scaling-stroke" visibility="hidden"/></svg><i class="now" style="top:${xy.at(-1)[1].toFixed(1)}px"></i><output hidden></output>
  <figcaption class="small soft" style="display:flex;justify-content:space-between"><span>${shortDate(p[0].d, 1)}</span><span>${shortDate(p.at(-1).d)}</span></figcaption></figure>`;
}
function wirePlots(root) {
  root.querySelectorAll('.plot[data-points]').forEach((f) => {
    const p = JSON.parse(f.dataset.points), t0 = Date.parse(p[0].d), t1 = Date.parse(p.at(-1).d), o = $('output', f), hair = $('.hair', f);
    f.onpointermove = f.onpointerdown = (e) => {
      const r = f.getBoundingClientRect(), k = Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)), t = t0 + k * (t1 - t0);
      const b = p.reduce((a, x) => (Math.abs(Date.parse(x.d) - t) < Math.abs(Date.parse(a.d) - t) ? x : a)), bx = (Date.parse(b.d) - t0) / (t1 - t0);
      o.hidden = false; o.textContent = `${usd(b.v)}, ${shortDate(b.d)}`;
      o.style.left = `${Math.min(r.width - 65, Math.max(65, bx * r.width))}px`;
      hair.setAttribute('x1', bx * 600); hair.setAttribute('x2', bx * 600); hair.setAttribute('visibility', 'visible');
    };
    f.onpointerleave = () => { o.hidden = true; hair.setAttribute('visibility', 'hidden'); };
  });
}
/* ---------- Home ---------- */
let figureShown = null, painted = look.first, repaint;
// Newer iPhones colour the area behind the clock from whatever is fixed to the top of the page, and older ones from the
// theme-color tag. Both hold on to the old colour unless they see a new element, so each change swaps in fresh ones.
function paintTop(page) {
  if (page === painted) return; painted = page;
  const was = $('meta[name=theme-color]'), tag = was.cloneNode(); tag.content = page; was.replaceWith(tag);
  const swap = () => { const old = $('#strip'), now = old.cloneNode(); now.style.backgroundColor = page; old.replaceWith(now); };
  swap(); clearTimeout(repaint); repaint = setTimeout(swap, 800); // once more when the page has finished fading
}
const customize = () => import('./customize.js').then((m) => m.open(paintTop)).catch((e) => toast(`Could not open this. ${e.message}`));
function setCat(c) { ui.cat = c; db.setKV('home', c).catch(() => {}); }
// Keeps the pet in place when nothing about it changed, so it doesn't blink.
const holdStill = (keep) => { const el = $('#mascot'); if (keep && el && keep.dataset.pet === el.dataset.pet) el.replaceWith(keep); };
// Letters carry built-in space on their left that grows with size, so big and small lines look
// misaligned. This shifts each line by its own first letter, so they all look like they start on one edge.
// A thin tip, like the top of a Y, may stick out a little: the edge is where a letter has some body.
function inkAlign() {
  const c = document.createElement('canvas'), g = c.getContext('2d', { willReadFrequently: true }), k = 4, pad = 20;
  c.width = 400; c.height = 480;
  for (const e of document.querySelectorAll('.logo, #view > h1, .say .line, .say p')) {
    if (innerWidth < 860 && e.matches('.word')) { e.style.marginLeft = ''; continue; } // same line as the first word
    // Draws the first letter and finds the first dark column. In big text, a thin tip is let out by up to 4% of the size. Browsers disagree on the built-in measurements.
    const f = getComputedStyle(e), size = parseFloat(f.fontSize); g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, 400, 480); g.setTransform(k, 0, 0, k, pad, 0);
    g.font = `${f.fontWeight} ${f.fontSize} ${f.fontFamily}`; g.fillText(e.textContent[0], 0, 90);
    const d = g.getImageData(0, 0, 400, 480).data, on = (x, y) => d[(y * 400 + x) * 4 + 3] > 127; let tall = 0, tip = -1, x = 0;
    for (let y = 0; y < 480; y++) for (let i = 0; i < 400; i++) if (on(i, y)) { tall++; break; }
    for (; x < 400; x++) { let n = 0; for (let y = 0; y < 480; y++) if (on(x, y)) n++; if (n && tip < 0) tip = x; if (n && (size < 25 || n >= tall / 5 || x - tip >= size * k * 0.04)) break; }
    e.style.marginLeft = x < 400 ? `${((pad - x) / k).toFixed(2)}px` : '';
  }
}
addEventListener('resize', inkAlign);
function home() {
  pet.settle(); const all = catalog.flatMap((x) => x.figs), got = all.filter((f) => owned(f.id)).length, { total, count } = totalOf(items, prices);
  view.innerHTML = `${installNote()}${watch.card()}<section class="home"><div class="say"><h1><span class="line">Your little</span> <span class="line word">shelf</span></h1><p>${got ? `${got} of ${all.length} figures found` : `${all.length} figures to find`}</p><span class="along" aria-hidden="true"><i style="width:${got ? Math.max(2, (got / all.length) * 100) : 0}%"></i></span></div>
    <div class="stage3d"><div id="mascot" data-pet="${esc(pet.key())}" style="position:absolute;inset:0">${pet.scene()}</div><div class="arrows"><button class="petname" data-go="pet" aria-label="${esc(pet.label())}, your pet. Open its page">${esc(pet.label())}</button></div></div>
    ${count ? `<a class="nums" href="#collection"><b>${usd(total)}</b><span>${count} on your shelf</span><span class="more">See my graph ›</span></a>` : '<div class="nums"><span>Your shelf is empty.<br>Add your first one.</span></div>'}
    <div class="go"><button class="pill" data-customize><i><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3.500a8.500 8.500 0 1 0 0 17c1.300 0 1.900-.800 1.900-1.700 0-1.300-1-1.600-1-2.700 0-.900.700-1.600 1.800-1.600h2.100a3.700 3.700 0 0 0 3.700-3.800c0-4.100-3.800-7.200-8.500-7.200zM7.500 12v.010M9.700 8.200v.010M14.300 8.200v.010"/></svg></i>Customize</button></div></section>`;
  watch.wireCard(view); roll($('.nums b'), 'home', total); figureShown = pet.wire($('#mascot'));
}

const installNote = () => (/iPhone|iPad/.test(navigator.userAgent) && !navigator.standalone
  ? `<div class="note"><p><b>Put this on your Home Screen first.</b> Tap Share, then Add to Home Screen, and open it from there. Figures saved here in Safari will not show up in the Home Screen app${account.available ? ' unless you sign in' : ''}.</p></div>` : '');

const ownWish = () => seg('tab', [['owned', 'Owned'], ['wish', 'Wishlist'], ...(sold.any() ? [['sold', 'Sold']] : [])], ui.tab);
function collection() {
  if (ui.tab === 'wish') return wishlist();
  if (ui.tab === 'sold') { if (sold.any()) return sold.page(view, `<h1>My collection</h1>${ownWish()}`); ui.tab = 'owned'; }
  const { total, priced, count, retail } = totalOf(items, prices), cost = costOf(items, prices);
  const groups = Object.entries(ONLY).map(([k, [name, is]]) => [k, name, items.filter(is).length]).filter(([, , n]) => n); if (ui.only && !items.some(fits(ui.only))) ui.only = '';
  const due = !account.user() && items.length >= 5 && Date.now() - (ui.backup || 0) > 30 * 864e5;
  view.innerHTML = `${installNote()}<h1>My collection</h1>${ownWish()}` + (!items.length
    ? `<div class="empty">${GHOST}<p><b>No figures yet</b></p><p class="soft">Scan one, or tick off the ones you own in Sets.</p><div class="row"><a class="btn" href="#scan">Scan a figure</a><a class="btn alt" href="#sets">Browse sets</a></div></div>`
    : `<div class="chart"><h2>Collection value</h2><div class="worth" style="margin:2px 0 0"><div class="big">${usd(total)}</div><div class="small soft">${[priced < count ? `${count - priced} without a price yet` : '', retail ? `${retail === count ? 'Using' : `${retail} using`} store prices for a new box, not resale value` : '', priceNote()].filter(Boolean).join('. ')}</div></div>${plot(history, 'Collection value')}</div>
    <div class="tiles"><div><b>${count}</b><span>Figure${count === 1 ? '' : 's'}</span></div><div><b>${cost.paid == null ? 'Not set' : usd(cost.paid)}</b><span>Total cost</span></div><div><b>${cost.gain == null ? 'Not set' : `${cost.gain < 0 ? '−' : '+'}${usd(Math.abs(cost.gain))}`}</b><span>Gain or loss</span></div></div>
    ${cost.known < count ? `<p class="small soft">${cost.known ? `Total cost covers ${cost.known} of ${count} figures.` : 'Open a figure to add its purchase price.'}</p>` : ''}
    ${due ? '<div class="note"><p><b>Time for a backup.</b> You’re not signed in, so your collection is stored only on this device. <a href="#settings"><b>Back up now</b></a></p></div>' : ''}
    ${moves.draw(moves.movers(items, figHist, prices, today(), ui.span), ui.span, { esc, usd, nameOf, picOf: cardPic, seg })}
    ${seg('brand', [['all', 'All'], ['smiski', 'Smiski'], ['sonny', 'Sonny Angel']], ui.brand)}
    <div class="find mine"><label><span class="sr">Search your collection</span><input id="mineq" type="search" placeholder="Search" autocomplete="off" enterkeyhint="search" value="${esc(ui.find)}"></label><label><span class="sr">Sort by</span><select id="sort"><option value="new">Newest first</option><option value="value">Highest value</option><option value="name">Name</option></select></label></div>
    <div class="chips" role="group" aria-label="Show only" style="margin-bottom:12px">${groups.map(([k, name, n]) => `<button type="button" data-only="${k}" aria-pressed="${ui.only === k}">${name} (${n})</button>`).join('')}${tags.chips(items, ui.only)}<button type="button" id="tagmany">+ Tags</button></div><p class="soft small" id="howmany" role="status" hidden></p><div id="mylist"></div>`);
  roll($('.big', view), 'all', total); wirePlots(view); if (!items.length) return;
  $('#sort').value = ui.sort; $('#sort').onchange = (e) => { ui.sort = e.target.value; fillMine(); };
  $('#mineq').oninput = (e) => { ui.find = e.target.value; fillMine(); }; $('#mineq').onkeydown = (e) => { if (e.key === 'Enter') e.target.blur(); };
  view.querySelectorAll('[data-only]').forEach((b) => { b.onclick = () => { ui.only = ui.only === b.dataset.only ? '' : b.dataset.only; view.querySelectorAll('[data-only]').forEach((x) => x.setAttribute('aria-pressed', x.dataset.only === ui.only)); fillMine(); }; });
  $('#tagmany').onclick = () => tags.many(ui.only[0] === '#' ? ui.only.slice(1) : '');
  fillMine();
}
const ONLY = { double: ['Duplicates', (i) => i.qty > 1], trade: ['Up for trade', (i) => !!i.trade] };
const fits = (k) => (k[0] === '#' ? (i) => tags.wears(i, k.slice(1)) : ONLY[k][1]);
// The shelf under the search box. Every word has to be in the figure's name, its set, its brand or its notes.
function fillMine() {
  const words = plain(ui.find).split(' ').filter(Boolean), says = (i) => plain(`${nameOf(i)} ${seriesOf.get(i.figId)?.name || ''} ${BRAND[brandOf(i)]} ${i.note} ${(i.tags || []).join(' ')}`), all = items.filter((i) => ui.brand === 'all' || brandOf(i) === ui.brand);
  const list = all.filter((i) => (!ui.only || fits(ui.only)(i)) && (!words.length || words.every((w) => says(i).includes(w)))), worth = (i) => valueOf(i, prices)?.each ?? -1;
  list.sort({ new: (a, b) => b.added - a.added, value: (a, b) => worth(b) - worth(a), name: (a, b) => nameOf(a).localeCompare(nameOf(b)) }[ui.sort]);
  const n = $('#howmany'); n.hidden = !(words.length && list.length); n.textContent = `${list.length} of ${all.length}`;
  $('#mylist').classList.toggle('few', words.length > 0); // keeps the search box where it is while the shelf gets shorter
  $('#mylist').innerHTML = `<div class="shelf ${themed(prof)}">${list.map((i) => { const v = valueOf(i, prices), s = seriesOf.get(i.figId); return `<div class="cell"><button class="fig" data-item="${esc(i.id)}"><span class="pic">${cardPic(i)}</span>${i.qty > 1 || i.trade ? `<span class="tag">${i.qty > 1 ? `×${i.qty}` : ''}${i.trade ? '<span aria-hidden="true"> ⇄</span><span class="sr"> up for trade</span>' : ''}</span>` : ''}<b>${esc(nameOf(i))}</b><small>${v ? usd(v.each) : 'No price yet'}</small></button>${s ? `<a class="inset" href="#sets/${s.id}" aria-label="Open set: ${esc(s.name)}">${esc(s.name)}</a>` : ''}</div>`; }).join('')}${gaps(list.length)}</div>${list.length ? '' : words.length ? `<p class="soft">Nothing on your shelf matches “${esc(ui.find.trim())}”. To look through every figure there is, use the search in <a href="#sets">Sets</a>.</p>` : '<p class="soft">None of these yet.</p>'}`;
}

/* ---------- Series and wishlist ---------- */
const setPic = (s) => `img/sets/${s.id}.webp${s.pic > 1 ? `?${s.pic}` : ''}`;
const figCard = (f, extra = '') => `<button class="fig ${owned(f.id) ? '' : extra}" data-fig="${f.id}"><span class="pic">${cardPic(owned(f.id), f)}</span>${owned(f.id) ? '<span class="tag">✓<span class="sr"> owned</span></span>' : ''}<b>${esc(f.name)}</b>`;
// Every word must be in the figure's or the set's name. The brand on screen comes first.
function lookup(text) {
  const q = plain(text).split(' '), whole = ([f]) => q.some((w) => plain(f.name).split(' ').includes(w)); // Apple before Pineapple
  return (ui.newest ? [...catalog].reverse() : [...catalog]).sort((a, b) => (b.brand === ui.cat) - (a.brand === ui.cat)).flatMap((s) => s.figs.filter((f) => { const name = plain(`${f.name} ${s.name} ${BRAND[s.brand]}`); return q.every((w) => name.includes(w)); }).map((f) => [f, s])).sort((a, b) => whole(b) - whole(a)).slice(0, 60);
}
const foundCard = ([f, s]) => figCard(f) + `<small>${esc(s.name)}</small></button>`;
// A search box for the scan pages. What was photographed stays with the figure they pick.
const finder = (title, text) => `<section class="finder"><h2>${title}</h2><p class="small soft">${text}</p><label class="byname"><span class="sr">Search by name</span><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="6.5"/><path d="M16 16l4.5 4.5"/></svg><input type="search" placeholder="Search by name" autocomplete="off" enterkeyhint="search"></label><div class="found" aria-live="polite"></div></section>`;
function wireFinder(photo, typed = () => {}) {
  const box = $('.finder', view), input = $('input', box), out = $('.found', box);
  input.oninput = () => {
    const q = plain(input.value), hits = q ? lookup(q) : []; typed(!!q); if (q && !out.innerHTML) box.scrollIntoView({ block: 'start' });
    out.innerHTML = !q ? '' : hits.length ? `<div class="shelf pics">${hits.map(foundCard).join('')}</div>` : `<p class="soft">Nothing matches “${esc(input.value.trim())}”. Try one word, like the animal or fruit, or <button type="button" class="link" data-custom>add it by hand</button>.</p>`;
  };
  input.onkeydown = (e) => { if (e.key === 'Enter') input.blur(); };
  out.onclick = (e) => { const b = e.target.closest('[data-fig],[data-custom]'); if (!b) return; e.stopPropagation(); openSheet(b.dataset.fig ? { figId: b.dataset.fig, photo } : { custom: true, photo }); };
}
function setsSoFar() {
  const all = catalog.filter((s) => s.brand === ui.cat), figs = all.flatMap((s) => s.figs), got = figs.filter((f) => owned(f.id)).length, done = all.filter((s) => isDone(s, owned)).length;
  return `<div class="sofar"><p><b>${got}</b> of ${figs.length} figures<span>${done} full set${done === 1 ? '' : 's'}</span></p><span class="along" aria-hidden="true"><i style="width:${got ? Math.max(2, (got / figs.length) * 100) : 0}%"></i></span></div>`;
}
function setsPage() {
  view.innerHTML = `<h1>Sets</h1>${seg('cat', [['smiski', 'Smiski'], ['sonny', 'Sonny Angel']], ui.cat)}${setsSoFar()}${store.entry()}<div class="find"><label><span class="sr">Search figures</span><input id="q" type="search" placeholder="Search" value="${esc(ui.q)}"></label><button type="button" class="btn alt" id="order"></button></div><div id="list"></div>`;
  $('#q').oninput = (e) => { ui.q = e.target.value; fill(); };
  // The catalog is in release order, oldest first.
  $('#order').onclick = async () => { ui.newest = !ui.newest; fill(); entrance(); await db.setKV('newestSets', ui.newest); };
  function fill() {
    $('#order').innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 4v16M4 8l4-4 4 4M16 20V4M12 16l4 4 4-4"/></svg>${ui.newest ? 'Newest' : 'Oldest'} first`;
    const q = plain(ui.q), mine = catalog.filter((s) => s.brand === ui.cat); if (ui.newest) mine.reverse();
    if (q) {
      const hits = lookup(q);
      $('#list').innerHTML = hits.length ? `<div class="shelf">${hits.map(foundCard).join('')}</div>` : `<p class="soft">Nothing matches. <button class="btn alt" data-custom>Add it by hand</button></p>`;
      return;
    }
    $('#list').innerHTML = `<div class="setgrid">${mine.map((s) => {
      const n = s.figs.filter((f) => owned(f.id)).length, worth = totalOf(items.filter((i) => seriesOf.get(i.figId) === s), prices).total;
      return `<button class="series${n === s.figs.length ? ' done' : ''}" data-series="${s.id}"><span class="setpic">${s.pic ? `<img src="${setPic(s)}" alt="" loading="lazy" decoding="async">` : GHOST}</span><b>${esc(s.name)}</b><small>${n === s.figs.length ? 'Complete' : `${n} of ${s.figs.length}`}${worth ? `, ${usd(worth)}` : ''}</small><span class="bar"><i style="width:${(n / s.figs.length) * 100}%"></i></span></button>`;
    }).join('')}</div>` + '<button class="btn alt wide" data-custom>Add a figure that isn’t listed</button>';
  }
  fill();
}
function seriesPage(id) {
  const s = catalog.find((x) => x.id === id); if (!s) return setsPage();
  view.innerHTML = `<a class="back" href="#sets">‹ All sets</a>${s.pic ? `<div class="setpic wide"><img src="${setPic(s)}" alt=""></div>` : ''}<h1>${esc(s.name)}</h1><p class="soft">${s.figs.filter((f) => owned(f.id)).length} of ${s.figs.length} collected${s.figs.some((f) => !owned(f.id)) ? '. Faded ones are still missing. Tap one to add it.' : '. You have them all!'}</p><span class="along setbar" aria-hidden="true"><i style="width:${(s.figs.filter((f) => owned(f.id)).length / s.figs.length) * 100}%"></i></span>${several.button(s)}${store.button(s)}<div class="shelf">${s.figs.map((f) => figCard(f, 'missing') + '</button>').join('')}${gaps(s.figs.length)}</div><p style="margin-top:26px"><a class="small" href="${esc(s.url)}" target="_blank" rel="noopener">See the official lineup</a></p>`;
  $('.shelf', view).insertAdjacentHTML('afterend', `${s.figs.some((f) => owned(f.id)) ? `<a class="btn alt wide" href="#share/set-${s.id}" style="margin-top:22px">Share this set as a picture</a>` : ''}`); features.wire(view);
}
function wishlist() {
  const l = wanted.first([...wish].filter((id) => figOf.has(id)));
  view.innerHTML = `<h1>My collection</h1>${ownWish()}${l.length ? `<div class="shelf">${l.map((id) => { const v = valueOf({ figId: id }, prices); return figCard(figOf.get(id)) + `${wanted.note(id)}<small>${v ? usd(v.each) : esc(seriesOf.get(id).name)}</small>${watch.note(id) ? `<small>${watch.note(id)}</small>` : ''}</button>`; }).join('')}</div>` : `<div class="empty">${GHOST}<p><b>Nothing wished for</b></p><p class="soft">Open any figure and tap Add to wishlist.</p><a class="btn" href="#sets">Browse sets</a></div>`}`;
}

/* ---------- Figure sheet ---------- */
// Pull the top of the sheet down to close it.
function dragClose() {
  const g = $('#grip'); let y0 = null, t0 = 0, dy = 0;
  g.onpointerdown = (e) => { if (e.target.closest('button') || innerWidth >= 640) return; y0 = e.clientY; t0 = performance.now(); dy = 0; g.setPointerCapture(e.pointerId); sheet.style.animation = 'none'; sheet.style.transition = 'none'; };
  g.onpointermove = (e) => { if (y0 === null) return; dy = Math.max(0, e.clientY - y0); sheet.style.transform = `translateY(${dy}px)`; };
  g.onpointerup = g.onpointercancel = () => {
    if (y0 === null) return; y0 = null; sheet.style.animation = ''; sheet.style.transition = '';
    if (dy > 110 || dy / (performance.now() - t0) > 0.6) close(); else { sheet.style.animation = 'none'; sheet.style.transition = 'transform .3s var(--out)'; sheet.style.transform = ''; }
  };
}
function close() {
  if (!sheet.open || sheet.classList.contains('out')) return;
  sheet.style.animation = ''; const done = () => { if (sheet.open) sheet.close(); sheet.classList.remove('out'); sheet.style.transform = sheet.style.transition = ''; };
  if (calm.matches) return done();
  sheet.classList.add('out'); setTimeout(done, 210);
}
picks();
sheet.addEventListener('cancel', (e) => { e.preventDefault(); close(); });
sheet.addEventListener('click', (e) => { if (e.target === sheet) close(); });
sheet.addEventListener('close', () => { sheet.innerHTML = ''; });
function priceBox(item, fig, s, have) {
  const v = valueOf(item, prices), hist = have ? db.daily(figHist[item.id] || [], today(), v?.each) : [], q = fig ? searchText(s, fig) : `${BRAND[item.brand]} ${item.name}`;
  const text = !v ? '<p>No automatic price yet. Check the sold listings below, then enter a custom value.</p>'
    : `<div class="n">${usd(v.each)}</div><p class="soft small">${{ mine: 'Custom value set by you.', figure: `Estimated from the lower end of ${v.n} eBay asking prices (${usd(v.lo || 0)} to ${usd(v.hi || 0)}), ${checked()}.`, series: `Too few listings for this figure, so this is an estimate for its set from eBay asking prices, ${checked()}.`, retail: 'What a new blind box from this set costs at the official store. It is not a resale value, so check the listings below for rare ones.' }[v.from]}</p>`;
  return `<div class="price">${text}<a href="${ebayUrl(q, true)}" target="_blank" rel="noopener">Sold listings on eBay ›</a> <a href="${ebayUrl(q)}" target="_blank" rel="noopener">For sale on eBay ›</a><a class="other" href="https://www.mercari.com/search/?keyword=${encodeURIComponent(q)}" target="_blank" rel="noopener">Search Mercari ›</a>${have ? plot(hist, 'Price since added') || '<p class="small soft" style="margin:8px 0 0">A price history builds up each day you open the app.</p>' : ''}${have && v && item.paid != null ? `<p style="margin:10px 0 0"><b>${v.each < item.paid ? '−' : '+'}${usd(Math.abs(v.each - item.paid))}</b> <span class="soft">against your purchase price of ${usd(item.paid)}</span></p>` : ''}</div>`;
}
async function openSheet({ item, figId, photo, custom }) {
  item ??= figId && owned(figId);
  const have = !!item, fig = figOf.get(item?.figId || figId), s = fig && seriesOf.get(fig.id);
  const i = item || db.fresh({ figId: fig?.id || null, brand: s?.brand || ui.cat, date: today() });
  let shot = photo || null;
  let own = shot?.full || (have && ((await db.photo(i.id)) || i.thumb)) || null, stock = !!i.stock;
  const n = (v) => (v == null ? '' : v);
  sheet.innerHTML = `<div class="grip" id="grip" tabindex="-1"><i></i><button type="button" class="x" data-close aria-label="Close"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 7l10 10M17 7L7 17"/></svg></button></div><form class="in" method="dialog" novalidate>
    <div class="hero" id="hero"></div><div id="which"></div>
    ${fig ? `<h1 style="margin:0">${esc(fig.name)}</h1><p class="soft">${BRAND[s.brand]}, <a href="#sets/${s.id}" id="toset">${esc(s.name)}</a></p>` : `<h1>${have ? esc(i.name) : 'Add a figure'}</h1><label>Name<input name="name" maxlength="80" required value="${esc(i.name)}"></label><label>Type<select name="brand"><option value="smiski">Smiski</option><option value="sonny" ${i.brand === 'sonny' ? 'selected' : ''}>Sonny Angel</option></select></label>`}
    ${fig || have ? priceBox(i, fig, s, have) : ''}
    ${have && photo ? '<p><b>You already have this one.</b> Increase the quantity if this is a duplicate.</p>' : ''}
    <div class="row"><div class="field"><span id="qtyl">Quantity</span><div class="step"><button type="button" data-step="-1" aria-label="One less">−</button><input name="qty" type="text" inputmode="numeric" maxlength="2" aria-labelledby="qtyl" value="${i.qty}"><button type="button" data-step="1" aria-label="One more">+</button></div></div><label>Purchase price ($)<input name="paid" type="text" inputmode="decimal" placeholder="Per figure" value="${n(i.paid)}"></label></div>
    <div class="row"><label>Date acquired<input name="date" type="hidden" data-date value="${esc(i.date)}"></label><label>Custom value ($)<input name="value" type="text" inputmode="decimal" placeholder="Automatic" value="${n(i.value)}"></label></div>
    <label>Notes<textarea name="note" rows="2" maxlength="500">${esc(i.note)}</textarea></label>
    ${tags.field()}
    <label class="btn alt wide" style="margin-bottom:10px"><span id="ownl"></span><input class="sr" type="file" accept="image/*" id="own"></label>
    ${fig && have ? `<button type="button" class="btn alt wide" id="fav" style="margin-bottom:10px">${favLabel(fig.id)}</button>${fig.img ? `<div class="row" style="margin-bottom:10px"><a class="btn alt" href="#booth/${fig.id}">Take a photo</a><button type="button" class="btn alt" data-petpick="${fig.id}">${pet.is() === fig.id ? 'Your pet' : 'Make it my pet'}</button></div>` : ''}${features.draw('sheet', i)}` : ''}${fig ? `<button type="button" class="btn alt wide" id="wish">${wish.has(fig.id) ? 'Remove from wishlist' : 'Add to wishlist'}</button>` : ''}${have ? '<div class="row" style="margin-top:10px"><button type="button" class="btn alt" id="leftit">Sold or traded</button><button type="button" class="btn alt" id="del">Remove</button></div>' : ''}${fig ? `<div id="watchbox">${wanted.sheet(fig.id)}${watch.sheet(fig.id)}</div>` : ''}<div class="save"><button class="btn wide" id="save">${have ? 'Save changes' : 'Add to collection'}</button></div></form>`;
  wirePlots(sheet); if (fig && have) features.wireSheet(sheet, i); if (fig) { wanted.wire(sheet, fig.id); watch.wire(sheet, fig.id); }
  sheet.classList.remove('out');
  sheet.style.transform = '';
  if (!sheet.open) sheet.showModal();
  const form = $('form', sheet), tagged = tags.wire(sheet, i);
  $('#grip').focus({ preventScroll: true }); sheet.scrollTop = 0; dragClose();
  const face = () => {
    const mine = own && !(stock && fig?.img);
    $('#hero').innerHTML = pic(mine ? own : fig?.img); $('#ownl').textContent = own ? 'Replace photo' : 'Add a photo';
    $('#which').innerHTML = own && fig?.img ? seg('face', [['own', 'My photo'], ['stock', 'Official picture']], mine ? 'own' : 'stock') : '';
  };
  face();
  $('#which').onclick = (e) => { const b = e.target.closest('[data-face]'); if (b) { stock = b.dataset.face === 'stock'; face(); } };
  form.querySelectorAll('[data-step]').forEach((b) => { b.onclick = () => { const q = form.elements.qty; q.value = Math.min(99, Math.max(1, (parseInt(q.value, 10) || 1) + +b.dataset.step)); }; });
  $('#own').onchange = async (e) => { const f = e.target.files[0]; if (!f) return; try { shot = shrink(await loadImage(f)); own = shot.full; stock = false; face(); } catch { toast('That photo could not be opened'); } };
  form.onsubmit = async (e) => {
    e.preventDefault();
    const d = new FormData(form), bad = [];
    const money = (k) => { const v = price(d.get(k)); if (Number.isNaN(v)) bad.push(k); return v; };
    const next = { ...i, qty: Math.min(99, Math.max(1, Math.round(+d.get('qty')) || 1)), paid: money('paid'), value: money('value'), date: d.get('date') || '', note: d.get('note').trim(), stock };
    if (bad.length) return toast('Prices should be numbers, like 12.50');
    if (!fig) { next.name = d.get('name').trim(); next.brand = d.get('brand'); if (!next.name) return toast('Give it a name first'); }
    const labels = tagged(); if (!labels) return; next.tags = labels;
    next.updated = Date.now();
    if (shot) { next.thumb = shot.thumb; next.photoAt = next.updated; }
    let done = false;
    try { if (have) await change(next, shot?.full); else done = (await bring([next], shot?.full)).length > 0; } catch (err) { return toast(`Could not save: ${err.message}`); }
    features.double(next, have ? i.qty : 0);
    close(); if (!have) burst(done); toast(have ? 'Saved' : done ? `${s.name} complete!` : 'Added to your collection'); if (location.hash === '#scan') location.hash = '#collection'; else render(true);
  };
  $('#toset')?.addEventListener('click', () => { if (location.hash === $('#toset').hash) close(); });
  $('#fav')?.addEventListener('click', async () => { if (await toggleFav(fig.id)) { $('#fav').textContent = favLabel(fig.id); render(true); } });
  $('#wish')?.addEventListener('click', async () => { wish.has(fig.id) ? wish.delete(fig.id) : wish.add(fig.id); await saveWish(); push(); $('#wish').textContent = wish.has(fig.id) ? 'Remove from wishlist' : 'Add to wishlist'; toast(wish.has(fig.id) ? 'Added to wishlist' : 'Removed from wishlist'); $('#watchbox').innerHTML = wanted.sheet(fig.id) + watch.sheet(fig.id); wanted.wire(sheet, fig.id); watch.wire(sheet, fig.id); render(true); });
  $('#del')?.addEventListener('click', async () => { if (!await ask(`Remove ${nameOf(i)}?`, 'It leaves your collection, and its photo and notes are deleted too.', 'Remove')) return; await take(i); close(); toast('Removed'); render(true); });
  $('#leftit')?.addEventListener('click', () => sold.open(i));
}
// An amount someone typed. Empty is null, and anything that isn't a price is NaN.
const price = (text) => { const t = String(text ?? '').replace(/[$,\s]/g, ''), v = +t; return !t ? null : Number.isFinite(v) && v >= 0 ? Math.round(v * 100) / 100 : NaN; };
// Saves one entry that is already on the shelf.
async function change(next, photo) { await db.put(next, photo); items = [...items.filter((x) => x.id !== next.id), next]; await track(); push(); }
async function changeAll(list) { if (!list.length) return; await db.putAll(list); const by = new Map(list.map((x) => [x.id, x])); items = items.map((x) => by.get(x.id) || x); push(); }
// One more of something already on the shelf. The two together cost what they cost.
const another = (i, paid) => change({ ...i, qty: Math.min(99, i.qty + 1), paid: i.paid == null || paid === null ? i.paid : Math.round(((i.paid * i.qty + paid) / (i.qty + 1)) * 100) / 100, updated: Date.now() });
// Takes figures off the shelf. When none of an entry is left, its photo and notes go too.
async function take(i, q = i.qty) {
  if (q < i.qty) { const left = i.qty - q; return change({ ...i, qty: left, trade: !!i.trade && left > 1, updated: Date.now() }); } // the extra is gone, so it isn't offered anymore
  await db.setKV('gone', { ...(await db.getKV('gone', {})), [i.id]: Date.now() }); await db.del(i.id); items = items.filter((x) => x.id !== i.id); await track(); await myroom.left(i.figId); push();
}
// Puts an entry back the way it was. Unlike a new one, nobody is told.
async function back(i, photo, hist) { const { [i.id]: _, ...gone } = await db.getKV('gone', {}); await db.setKV('gone', gone); if (hist?.length) figHist[i.id] = db.joinHistory(hist, figHist[i.id]); await change(i, photo); }
// New entries join the shelf: the wishlist, the feed and the pet hear about it. Gives back the sets this finished.
async function bring(list, photo) {
  const ids = [...new Set(list.map((i) => i.figId))].filter((id) => figOf.has(id) && !owned(id));
  if (photo) await db.put(list[0], photo); else await db.putAll(list);
  items = [...items, ...list]; navigator.storage?.persist?.();
  const wished = ids.filter((id) => wish.delete(id)); if (wished.length) await saveWish();
  const done = [...new Set(ids.filter((id) => !figOf.get(id).secret).map((id) => seriesOf.get(id)))].filter((s) => isDone(s, owned));
  if (ids.length) { await fr.added(ids.filter((id) => !wished.includes(id)), done.map((s) => s.id)); if (wished.length) await features.gotWish(wished); pet.cheer({ fig: ids.includes(pet.is()) ? pet.is() : ids[0], fig2: figOf.get(ids[0]).name, set: done[0]?.name || '', n: ids.length }); }
  await track(); push(); return done;
}
const saveWish = async () => { await db.setKV('wishlist', [...wish]); await db.setKV('wishAt', Date.now()); await watch.tidy(); await wanted.tidy(); };
let pushTimer, syncError = '';
const push = () => { if (account.user()) { clearTimeout(pushTimer); pushTimer = setTimeout(sendNow, 1500); } };
const sendNow = (now) => { clearTimeout(pushTimer); pushTimer = null; return runSync(now); };
// The small note at the top. It waits a moment, so a quick sync shows nothing. Once up, it stays long enough to read,
// and a problem stays until it is solved.
let syncs = 0, slow = 0, since = 0, needsCode = false;
function showSync() {
  const b = $('#sync'), say = (text, busy) => { b.innerHTML = `<i aria-hidden="true"></i>${text}`; b.disabled = busy; b.hidden = false; };
  if (syncs) { slow ||= setTimeout(() => { since = Date.now(); say('Syncing…', true); }, 1500); return; }
  clearTimeout(slow); slow = 0;
  const left = since + 900 - Date.now(); if (left > 0) { slow = setTimeout(() => { slow = since = 0; showSync(); }, left); return; }
  if (syncError && !needsCode && account.user()) { say('Not synced', false); b.setAttribute('aria-label', 'Not synced. Try again'); } else { b.hidden = true; b.removeAttribute('aria-label'); }
}
$('#sync').onclick = async () => { $('#sync').disabled = true; await runSync(true); toast(syncError || 'Everything is synced'); };
async function runSync(now) {
  if (!account.user()) return; let changed = false;
  syncs++; showSync();
  try { changed = await account.sync(); syncError = ''; if (changed) { await loadMine(); if (items.length) await track(); if (quiet() && !view.contains(document.activeElement)) render(true); } } catch (e) { syncError = e.message; needsCode = e.code === 'NEEDS_CODE'; if (!account.user()) syncError = ''; if (needsCode && $('#syncstate')) settings(); }
  syncs--; showSync();
  if (!syncError) { if (await records.sync(now === true || changed).catch(() => false) && quiet() && /^#?(home|collection)?$/.test(location.hash)) render(true); await myroom.tidy(); if (await pet.sync().catch(() => false) && ['', '#', '#home'].includes(location.hash) && quiet()) render(true); await runSocial(); }
  const st = $('#syncstate'); if (st) st.textContent = syncText();
}
const syncText = () => syncError || (account.user()?.synced ? `Everything is saved to your account. Last synced ${new Date(account.user().synced).toLocaleString('en-US', { dateStyle: 'medium', timeStyle: 'short' })}.` : 'Saving to your account…');
// Pages that can be pulled down to refresh. The others have a form, the camera or a video on them.
const PULLS = ['home', 'collection', 'sets', 'profile', 'feed', 'friends', 'friend'];
// The page may only redraw by itself when nobody is in the middle of something, such as a form with text that isn't sent yet.
const typed = () => [...view.querySelectorAll('form input:not([type=checkbox], [type=radio], [type=file]), form textarea')].some((e) => e.value !== e.defaultValue);
const quiet = () => !$('dialog[open]') && !$('.sorting') && !$('.flying') && !$('#stage') && !$('#hits') && !typed() && !(view.contains(document.activeElement) && document.activeElement.matches('input, textarea, select, .drop'));
// Draws the page again where it is. The 3D figure stays, so it doesn't blink.
function redraw() { const keep = $('.home') && $('#mascot'); render(true); holdStill(keep); }
let pricedAt = Date.now();
async function freshPrices() {
  const r = await fetch('data/prices.json', { cache: 'no-cache' }); if (!r.ok) throw new Error('No prices');
  const p = await r.json(), is = p.updated !== prices?.updated; pricedAt = Date.now(); if (is) { prices = p; if (items.length) await track(); await watch.check(); } return is;
}
async function refresh() {
  fr.S.loadedAt = 0; navigator.serviceWorker?.getRegistration().then((r) => r?.update()).catch(() => {});
  const [, got] = await Promise.allSettled([sendNow(true), freshPrices()]);
  if (!navigator.onLine || got.status === 'rejected' || (syncError && !needsCode)) return toast('Could not refresh. Check your connection, then try again.');
  if (quiet()) redraw(); toast('Up to date');
}
async function track() {
  const d = today(), v = totalOf(items, prices).total;
  history = db.joinHistory(history, [{ d, v }]);
  await db.setKV('history', history);
  const next = {};
  for (const i of items) { const w = valueOf(i, prices), old = figHist[i.id] || []; next[i.id] = w ? db.noted(old, d, w.each) : old.filter((h) => h.d !== d); }
  await db.setKV('figHist', (figHist = next));
}

/* ---------- Scan ---------- */
const loadImage = (file) => new Promise((ok, no) => { const u = URL.createObjectURL(file), im = new Image(); im.onload = () => ok(im); im.onerror = () => { URL.revokeObjectURL(u); no(new Error('bad image')); }; im.src = u; });
function shrink(src) {
  const w = src.naturalWidth || src.width, h = src.naturalHeight || src.height;
  const to = (max, q) => { const k = Math.min(1, max / Math.max(w, h)), c = document.createElement('canvas'); c.width = Math.max(1, Math.round(w * k)); c.height = Math.max(1, Math.round(h * k)); const g = c.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(src, 0, 0, c.width, c.height); return c.toDataURL('image/jpeg', q); };
  return { full: to(900, 0.82), thumb: to(260, 0.8) };
}
function scan() {
  view.innerHTML = `<h1>Scan a figure</h1>
    <div class="finderview" aria-hidden="true"><i></i><i></i><i></i><i></i>${pic(catalog.find((s) => s.id === (ui.cat === 'sonny' ? 'sa-animal-series-1' : 'sm-yoga-series'))?.figs[0].img)}<b></b></div>
    <p>Smiski or Sonny Angel, it works out which. Get it facing you, in good light. The frame finds it for you.</p>
    <div class="row"><label class="btn">Take a photo<input class="sr" type="file" accept="image/*" capture="environment" data-shot></label><label class="btn alt" style="background:var(--card)">Choose a photo<input class="sr" type="file" accept="image/*" data-shot></label></div>
    <p class="small soft tip">Matching happens on your phone. The first scan downloads about 60 MB, so use Wi-Fi.</p>
    ${finder('No photo? Search by name', 'Type what it is, like “rabbit” or “apple”, or the name of its set.')}<p class="small"><a href="#sets">Or browse all the sets</a></p>`;
  wireFinder();
  view.querySelectorAll('[data-shot]').forEach((el) => { el.onchange = async () => { const f = el.files[0]; if (!f) return; try { crop(await loadImage(f)); } catch { toast('That photo could not be opened'); } }; });
}
function crop(img) {
  const ratio = 0.8;
  view.innerHTML = `<h1>Fit the figure in the frame</h1><div class="stage" id="stage"><canvas></canvas></div>
    <label style="margin-top:12px">Zoom<input type="range" id="zoom" min="0" max="100" value="0"></label>
    <div class="row"><button class="btn alt" style="background:var(--card)" id="back">Different photo</button><button class="btn" id="go">Find it</button></div><p id="stat" class="soft" role="status" style="margin-top:12px"></p>`;
  inkAlign();
  const stage = $('#stage'), cv = $('canvas', stage), g = cv.getContext('2d'), dpr = Math.min(2, devicePixelRatio || 1);
  const W = stage.clientWidth, H = stage.clientHeight; cv.width = W * dpr; cv.height = H * dpr;
  const fh = Math.min(H - 36, (W - 36) / ratio), fw = fh * ratio, fx = (W - fw) / 2, fy = (H - fh) / 2;
  const iw = img.naturalWidth, ih = img.naturalHeight, min = Math.min(fw / iw, fh / ih), max = min * 12;
  let touched = false, moving = 0, k = Math.max(fw / iw, fh / ih), x = W / 2 - (iw * k) / 2, y = H / 2 - (ih * k) / 2;
  const zoomTo = (n, cx = W / 2, cy = H / 2) => { n = Math.min(max, Math.max(min, n)); x = cx - ((cx - x) / k) * n; y = cy - ((cy - y) / k) * n; k = n; draw(); };
  function draw() {
    x = Math.min(fx + fw - 30, Math.max(fx + 30 - iw * k, x)); y = Math.min(fy + fh - 30, Math.max(fy + 30 - ih * k, y));
    g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, W, H); g.drawImage(img, x, y, iw * k, ih * k);
    g.fillStyle = 'rgba(11,18,32,.55)'; g.beginPath(); g.rect(0, 0, W, H); g.roundRect(fx, fy, fw, fh, 22); g.fill('evenodd');
    g.strokeStyle = '#fff'; g.lineWidth = 3; g.beginPath(); g.roundRect(fx, fy, fw, fh, 22); g.stroke();
    $('#zoom').value = (Math.log(k / min) / Math.log(max / min)) * 100;
  }
  draw();
  // Puts a piece of the photo in the frame, in one smooth move.
  const show = ([bx, by, bw, bh]) => {
    const to = Math.min(max, Math.max(min, fh / bh)), from = k, sx = (W / 2 - x) / k, sy = (H / 2 - y) / k, tx = bx + bw / 2, ty = by + bh / 2, t0 = performance.now(), run = ++moving;
    (function step() { if (run !== moving || !stage.isConnected) return; const t = calm.matches ? 1 : Math.min(1, (performance.now() - t0) / 420), e = 1 - (1 - t) ** 3; k = from * (to / from) ** e; x = W / 2 - (sx + (tx - sx) * e) * k; y = H / 2 - (sy + (ty - sy) * e) * k; draw(); if (t < 1) requestAnimationFrame(step); })();
  };
  // The scanner frames the figure by itself, unless a hand got there first. It is a help, so nothing happens if it can't.
  const say = (t) => { const s = $('#stat'); if (s && !$('#go').disabled) s.textContent = t; }, HINT = 'Not this one? Tap the right figure, or move the photo yourself.';
  let framed = false; say('Finding the figure…'); warm((p) => { if (!framed && stage.isConnected) $('#stat').textContent = (p < 1 ? `Getting the scanner ready, ${Math.round(p * 100)}%. This only happens once.` : 'Finding the figure…'); });
  const framing = find(img, [0, 0, iw, ih]).then((b) => { framed = true; if (!stage.isConnected) return; if (b && !touched) { show(b); say(HINT); } else say(''); }).catch(() => { framed = true; say(''); });
  const tapped = async (cx, cy) => {
    const r = stage.getBoundingClientRect(), x0 = Math.max(0, -x / k), y0 = Math.max(0, -y / k), x1 = Math.min(iw, (W - x) / k), y1 = Math.min(ih, (H - y) / k), px = (cx - r.left - x) / k, py = (cy - r.top - y) / k, run = moving;
    if (px < x0 || px > x1 || py < y0 || py > y1) return;
    try { const b = await find(img, [x0, y0, x1 - x0, y1 - y0], [px, py], 0.07); if (stage.isConnected && run === moving && b && px > b[0] && px < b[0] + b[2] && py > b[1] && py < b[1] + b[3]) { show(b); say(HINT); } } catch { /* the photo stays where it is */ }
  };
  $('#zoom').oninput = (e) => (touched = true, moving++, zoomTo(min * (max / min) ** (e.target.value / 100)));
  const pts = new Map(); let gap = 0, tap = null;
  stage.onpointerdown = (e) => { touched = true; moving++; tap = pts.size ? null : [e.clientX, e.clientY, performance.now()]; stage.setPointerCapture(e.pointerId); pts.set(e.pointerId, [e.clientX, e.clientY]); gap = 0; };
  stage.onpointerup = stage.onpointercancel = (e) => { pts.delete(e.pointerId); gap = 0; if (tap && e.type === 'pointerup' && Math.hypot(e.clientX - tap[0], e.clientY - tap[1]) < 8 && performance.now() - tap[2] < 500) tapped(e.clientX, e.clientY); tap = null; };
  stage.onpointermove = (e) => {
    const o = pts.get(e.pointerId); if (!o) return;
    if (pts.size === 1) { x += e.clientX - o[0]; y += e.clientY - o[1]; }
    pts.set(e.pointerId, [e.clientX, e.clientY]);
    if (pts.size === 2) { const [a, b] = [...pts.values()], r = stage.getBoundingClientRect(), d = Math.hypot(a[0] - b[0], a[1] - b[1]); if (gap) zoomTo(k * (d / gap), (a[0] + b[0]) / 2 - r.left, (a[1] + b[1]) / 2 - r.top); gap = d; }
    draw();
  };
  stage.onwheel = (e) => { e.preventDefault(); touched = true; moving++; const r = stage.getBoundingClientRect(); zoomTo(k * Math.exp(-e.deltaY / 400), e.clientX - r.left, e.clientY - r.top); };
  $('#back').onclick = scan;
  $('#go').onclick = async () => {
    $('#go').disabled = true; stage.classList.add('looking'); if (!touched && !framed) { await framing; await new Promise((ok) => setTimeout(ok, 440)); if (!stage.isConnected) return; }
    const c = document.createElement('canvas'), out = Math.min(1100, fh / k), q = out / fh; c.width = Math.round(fw * q); c.height = Math.round(out);
    const cg = c.getContext('2d'); cg.fillStyle = '#fff'; cg.fillRect(0, 0, c.width, c.height); cg.drawImage(img, (x - fx) * q, (y - fy) * q, iw * k * q, ih * k * q);
    moving++; const stat = $('#stat'); stat.textContent = 'Looking for a match…';
    try {
      const scores = await match(c, (p) => { if (stat.isConnected) stat.textContent = p < 1 ? `Getting the scanner ready, ${Math.round(p * 100)}%. This only happens once.` : 'Looking for a match…'; });
      if (stat.isConnected) results(c, scores);
    } catch (e) { console.error(e); if (stat.isConnected) { stat.textContent = ''; $('#go').disabled = false; stage.classList.remove('looking'); $('.finder', view)?.remove(); stat.insertAdjacentHTML('afterend', finder('The scanner could not load', 'Check your connection and tap Find it again, or search by name here. Your photo stays with it.')); wireFinder(shrink(c)); $('.finder', view).scrollIntoView({ block: 'center', behavior: calm.matches ? 'auto' : 'smooth' }); } }
  };
}
// A scan in one go, for places without room to line the photo up: it finds the figure by itself and gives back the best matches.
async function spotted(file, say) {
  let img; try { img = await loadImage(file); } catch { throw new Error('That photo could not be opened'); }
  const iw = img.naturalWidth, ih = img.naturalHeight, tell = (p) => say(p < 1 ? `Getting the scanner ready, ${Math.round(p * 100)}%. This only happens once.` : ''); warm(tell);
  try {
    const [x, y, w, h] = (await find(img, [0, 0, iw, ih]).catch(() => null)) || [0, 0, iw, ih], c = document.createElement('canvas'), H = Math.min(1100, h), k = H / h, g = c.getContext('2d'); c.height = Math.round(H); c.width = Math.round(H * 0.8);
    g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(img, c.width / 2 - (x + w / 2) * k, -y * k, iw * k, ih * k);
    const scores = (await match(c, tell)).filter(([id]) => figOf.has(id)); return { ids: scores.map(([id]) => id), sure: scores[0][1] >= SURE, shot: shrink(c) };
  } catch (e) { console.error(e); throw new Error('The scanner could not load. Search by name instead.'); }
}
// Photos of a real figure score 0.74 or more, photos without one stay under 0.52.
const SURE = 0.58;
function results(canvas, scores) {
  scores = scores.filter(([id]) => figOf.has(id));
  const sure = scores[0][1] >= SURE, shot = shrink(canvas), here = [...new Set(scores.map(([id]) => seriesOf.get(id)))].sort((a, b) => a.name.localeCompare(b.name, 'en', { numeric: true }));
  setCat(seriesOf.get(scores[0][0]).brand);
  const group = (b) => `<optgroup label="${BRAND[b]}">${here.filter((s) => s.brand === b).map((s) => `<option value="${s.id}">${esc(s.name)}</option>`).join('')}</optgroup>`;
  view.innerHTML = `<div style="display:flex;gap:14px;align-items:center;margin-bottom:14px"><img src="${shot.thumb}" alt="Your photo" style="height:104px;border-radius:16px"><h1 style="margin:0">${sure ? 'Is this it?' : 'No clear match'}</h1></div>
    ${sure ? `<div id="hits"></div>${finder('Not the right one?', 'Search for it by name. Your photo stays with it.')}` : `${finder('Search for it by name', 'The scanner could not tell from this photo. Your photo stays with the one you pick.')}<h2 id="guess">Closest guess</h2><div id="hits"></div>`}<div id="more"></div><label id="bySet" style="margin-top:26px">Or pick the set<select id="only"><option value="">Any set</option>${group('smiski')}${group('sonny')}</select></label><p style="margin-top:26px"><button class="btn alt wide" style="background:var(--card)" id="again">Scan again</button></p>`;
  wireFinder(shot, (on) => { for (const el of view.querySelectorAll('#more,#bySet,#guess')) el.hidden = on; if (!sure) $('#hits').hidden = on; });
  const card = ([id]) => figCard(figOf.get(id)) + `<small>${esc(seriesOf.get(id).name)}</small></button>`;
  // Some figures came out twice and look almost the same. No photo can tell those apart, so both are shown.
  const plainId = (id) => id.replace(/-until-\d+(?=--)/, '');
  const CLOSE = 0.04; // two matches this near each other are shown side by side
  const fill = (only) => { const [best, ...more] = scores.filter(([id]) => !only || id.startsWith(only + '--')), again = more.find(([id]) => plainId(id) === plainId(best[0])), twin = again || (sure && more[0] && best[1] - more[0][1] < CLOSE ? more[0] : null), rest = more.filter((x) => x !== twin).slice(0, 9);
    $('#hits').innerHTML = `${twin ? `<div class="best two"><p>${again ? 'This one was released twice and looks almost the same. Which do you have?' : 'These two are a very close match. Which is yours?'}</p>${card(best)}${card(twin)}</div>` : `<div class="best">${card(best)}</div>`}`; $('#more').innerHTML = `${rest.length ? `<h2>It could also be one of these</h2><div class="shelf pics">${rest.map(card).join('')}</div>` : ''}`; };
  fill(''); entrance(); $('#only').onchange = (e) => { fill(e.target.value); entrance(); }; $('#again').onclick = scan;
  $('#hits').onclick = $('#more').onclick = (e) => { const b = e.target.closest('[data-fig]'); if (b) { e.stopPropagation(); openSheet({ figId: b.dataset.fig, photo: shot }); } };
  scrollTo(0, 0);
}

/* ---------- Profile and friends ---------- */
let prof = db.cleanProfile(null), friends = null, asks = [], socialError = '';
const people = new Map();
let myPics = db.cleanPics(null);
const isDone = (s, has) => { const f = s.figs.filter((x) => !x.secret); return f.length > 0 && f.every((x) => has(x.id)); };
// What friends may see: which catalog figures are on the shelf and wishlist. Nothing about prices, notes or photos.
const have = () => ({ shelf: [...new Set(items.map((i) => i.figId).filter((id) => figOf.has(id)))].sort(), wish: wanted.first([...wish].filter((id) => figOf.has(id)).sort()), top: wanted.list().length, shelves: shelves.list(), count: items.reduce((n, i) => n + i.qty, 0) });
const favs = () => prof.favs.filter((id) => owned(id));
const favSpots = () => db.layOut(prof, (id) => owned(id));
// Whatever stays keeps its spot. New ones go on the spot that was tapped, or the first free one.
const withFavs = (ids, at) => { const l = favSpots().map((id) => (ids.includes(id) ? id : '')); for (const id of ids) if (!l.includes(id)) l[at >= 0 && !l[at] ? at : l.indexOf('')] = id; return db.fromSpots(l); };
const favLabel = (id) => (prof.favs.includes(id) ? '★ In your favorites' : '☆ Add to favorites');
async function keepProfile(next) { const was = prof; prof = { ...prof, ...next, updated: Date.now() }; await features.changed(was, prof); await db.setKV('profile', prof); push(); }
async function toggleFav(id) {
  const now = favs(), on = now.includes(id);
  if (!on && now.length >= social.FAVS) { toast(`You can have ${social.FAVS} favorites. Remove one first.`); return false; }
  await keepProfile(withFavs(on ? now.filter((x) => x !== id) : [...now, id])); toast(on ? 'Removed from favorites' : 'Added to favorites'); return true;
}
// Zooms the picture so the face fills the circle. Every picture says where its face is and how wide the view should be.
const faceStyle = ([x, y, size]) => `width:${(100 / size).toFixed(1)}%;left:${(50 - (100 * x) / size).toFixed(1)}%;top:${(50 - (100 * y * 4) / 3 / size).toFixed(1)}%`;
const face = (p, cls = '') => { if (p.avatar === 'photo' && p.photo) return `<span class="face ${cls}"><img class="mine" src="${esc(p.photo)}" alt=""></span>`; if (db.isAvatar(p.avatar)) return `<span class="face ${cls}"><img class="mine" src="img/avatars/${p.avatar}.svg" alt="" decoding="async"></span>`; const f = figOf.get(p.avatar) || figOf.get(p.favs?.[0]); return `<span class="face ${cls}">${f?.img ? `<img src="${esc(f.img)}" alt="" decoding="async" style="${faceStyle(f.face || [0.5, 0.4, 0.6])}">` : `<b>${esc((p.name || '?')[0].toUpperCase())}</b>`}</span>`; };
const me = () => ({ ...prof, favs: favs(), photo: myPics.photo, cover: myPics.banner });
const themed = (p) => `look${p.theme ? ` look-${p.theme}` : ''}`; // how someone's shelf looks
const cover = (p) => `<div class="cover ${p.banner && p.banner !== 'photo' ? p.banner : 'b1'}">${p.banner === 'photo' && p.cover ? `<img src="${esc(p.cover)}" alt="">` : ''}</div>`;
const canSocial = () => !!account.user()?.member && !!prof.handle;
async function runSocial() {
  if (!account.user()?.member) return;
  const now = () => JSON.stringify([prof, friends, asks, socialError, fr.S.mine, ...[fr.S.feeds, fr.S.inbox, fr.S.sent].map((m) => [...m])]), before = now();
  try {
    const p = db.cleanProfile(await social.syncProfile(prof, have()));
    if (p.updated >= prof.updated || !prof.handle) { prof = p; await db.setKV('profile', prof); }
    await sharePics();
    if (prof.handle) { await loadFriends(); await fr.syncMine(); if (Date.now() - fr.S.loadedAt > 15e3) await fr.load(friends); await features.sync(); }
    else if (!nudged && !sheet.open && !$('#stage') && !$('#hits') && !view.contains(document.activeElement)) { nudged = true; editProfile('Accounts now have a username, so friends can find you.'); }
    socialError = '';
  } catch (e) { socialError = e.message; }
  dot();
  if (before !== now() && /^#(profile|friend|feed)/.test(location.hash) && quiet()) render(true);
}
// Keeps the picture and banner the same on every device signed in to the account.
async function sharePics() {
  if (!prof.handle || !prof.pics) return;
  if (myPics.v < prof.pics) { const p = await social.pictures(account.user().uid); if (p.v >= prof.pics) { myPics = p; await db.setKV('pics', p); await db.setKV('picsSent', p.v); } }
  else if (await db.getKV('picsSent', 0) !== myPics.v) { await social.savePictures(myPics); await db.setKV('picsSent', myPics.v); }
}
async function person(uid) {
  const p = await social.profile(uid), was = people.get(uid);
  if (p?.pics) { const q = was?.seen >= p.pics ? { v: was.seen, photo: was.photo, banner: was.cover } : await social.pictures(uid).catch(() => null); p.photo = q?.photo; p.cover = q?.banner; p.seen = q?.v || 0; }
  return p;
}
// While a friend's page is open, it follows what they add and remove.
async function checkFriend(uid) {
  if (document.hidden || !canSocial() || !friends?.some((x) => x.who === uid)) return;
  const now = () => JSON.stringify([people.get(uid), fr.S.feeds.get(uid)]), before = now(), [p] = await Promise.all([person(uid), fr.one(uid)]);
  if (!p || !friends?.some((x) => x.who === uid)) return;
  people.set(uid, p); if (before !== now() && location.hash === `#friend/${uid}` && quiet()) render(true);
}
let ticks = 0;
function watchFriends() {
  const [tab, id] = location.hash.slice(1).split('/'); ticks++; if (document.hidden) return;
  if (tab === 'feed') { if (canSocial() && friends) { features.watchFeed().catch(() => {}); if (ticks % 3 === 0) runSocial(); } } else if (tab === 'friend') checkFriend(id).catch(() => {}); else if (tab === 'friends' && id && id !== 'group' && canSocial()) features.watchRoom(id).catch(() => {}); else if (tab === 'friends' && canSocial() && ticks % 3 === 0) runSocial();
}
// The creator's name, wherever it shows.
const named = (uid, html) => (social.isCreator(uid) ? `<span class="maker">${html}</span>` : html), badge = (uid) => (social.isCreator(uid) ? '<span class="madeit">Creator</span>' : '');
async function loadFriends() {
  let l = await social.links();
  // The list can load twice at once, and then only one of them gets to write. Reading it again shows both the result.
  const met = await social.meetCreator(l).catch(() => null); if (met !== false) l = await social.links();
  if (met) toast(`You’re now friends with @${social.creator.handle}, who made Shelfie`);
  // On the creator's own phone, everyone who asks is let in.
  const waiting = social.isCreator(account.user().uid) ? l.filter((x) => !x.ok && !x.mine) : [];
  if (waiting.length) { await Promise.all(waiting.map((x) => social.accept(x).catch(() => {}))); l = await social.links(); }
  await Promise.all(l.filter((x) => x.ok || !x.mine).map(async (x) => { const p = await person(x.who).catch(() => null); if (p) people.set(x.who, p); else people.delete(x.who); }));
  const name = (x) => people.get(x.who)?.name || '';
  asks = l.filter((x) => !x.ok); friends = l.filter((x) => x.ok).sort((a, b) => name(a).localeCompare(name(b)));
}
const news = () => asks.filter((x) => !x.mine).length + fr.news() + features.news(), feedNews = () => (canSocial() && friends ? features.feedNew() : 0), guests = () => (canSocial() && friends ? features.guestNew() : 0);
const dot = () => { const n = news() + feedNews() + guests(), a = $('#tabs a[href="#profile"]'); a.classList.toggle('news', n > 0); a.setAttribute('aria-label', n ? `Profile, ${n} new from friends` : 'Profile'); };
const GEAR = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h9M17 7h3M4 17h3M11 17h9"/><circle cx="15" cy="7" r="2.200"/><circle cx="9" cy="17" r="2.200"/></svg>';
const tabsFor = (cur) => { const c = (n) => (n ? ` <span class="count">${n > 99 ? '99+' : n}<span class="sr"> new</span></span>` : ''); return seg('go', [['profile', `Profile${c(cur === 'profile' ? 0 : guests())}`], ['feed', `Feed${c(cur === 'feed' ? 0 : feedNews())}`], ['friends', `Friends${c(cur === 'profile' || cur === 'feed' ? news() : 0)}`]], cur); };
function feedPage(stay) {
  if (!canSocial()) return friendsPage();
  view.innerHTML = tabsFor('feed') + (friends ? features.feedPage() : `<p class="soft">${esc(socialError || 'Loading…')}</p>`); if (!friends) return;
  features.wire(view); features.feedRead().then(dot).catch(() => {}); if (stay !== true) features.watchFeed(true).catch(() => {});
}
const meter = (label, n, of) => `<div class="meter"><span>${label}</span><span class="bar"><i style="width:${of ? (n / of) * 100 : 0}%"></i></span><span>${n} of ${of}</span></div>`;
const signUpButtons = () => (account.user() ? '<a class="btn wide" href="#settings">Enter access code</a>' : '<div class="row"><button type="button" class="btn" data-auth="up">Create account</button><button type="button" class="btn alt" data-auth="in">Sign in</button></div>');
// Three of their own figures on little cards, or three from the catalog while the shelf is empty.
function shareArt() {
  const mine = [...favs(), ...items.map((i) => i.figId)].filter((id, i, l) => figOf.get(id)?.img && l.indexOf(id) === i).slice(0, 3), l = mine.length === 3 ? mine : catalog.filter((s) => s.brand === ui.cat).slice(0, 3).map((s) => s.figs[0].id);
  return l.map((id) => `<i>${pic(figOf.get(id).img)}</i>`).join('');
}
// The photo booth is only loaded when someone opens it.
let booth = null;
const boothArt = () => { const l = [...new Set([...favs(), ...items.map((i) => i.figId)])].filter((id) => figOf.get(id)?.img); return `<span class="ministrip">${[1, 7, 2].map((n, i) => `<i>${l[i] ? pic(fr.app.art(l[i])) : `<img src="img/stickers/s${n}.svg" alt="">`}</i>`).join('')}</span>`; };
function openBooth(id) {
  if (booth) return booth.page(view, id);
  view.innerHTML = '<p>Loading…</p>'; import('./room/booth.js').then((m) => { booth = m; if (location.hash.startsWith('#booth')) render(true); }, () => { view.innerHTML = '<a class="back" href="#profile">‹ Profile</a><h1>Photo booth</h1><p class="soft">It could not be loaded. Check your connection, then try again.</p>'; });
}
function profilePage() {
  const mine = favs(), got = have(), done = catalog.filter((s) => isDone(s, owned)).length, on = canSocial();
  view.innerHTML = `${account.available ? tabsFor('profile') : ''}<div class="top">${cover(me())}<a class="gear" href="#settings" aria-label="Settings">${GEAR}</a></div><div class="me">${face(me(), 'big')}<div><h1>${named(account.user()?.uid, esc(prof.name || 'My profile'))}</h1><p class="soft">${on ? `@${esc(prof.handle)}` : 'Saved on this phone only'}${badge(account.user()?.uid)}</p></div></div>${prof.bio ? `<p class="bio">${esc(prof.bio)}</p>` : ''}
    <div class="tiles"><div><b>${got.count}</b><span>Figure${got.count === 1 ? '' : 's'}</span></div><div><b>${done}</b><span>Full set${done === 1 ? '' : 's'}</span></div><${account.available ? 'a href="#friends"' : 'div'}><b>${on ? friends?.length ?? '…' : 0}</b><span>Friend${friends?.length === 1 ? '' : 's'}${account.available ? ' <i aria-hidden="true">›</i>' : ''}</span></${account.available ? 'a' : 'div'}></div>
    <button class="btn wide editme" data-edit><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 19l1-4L16 5l3 3L9 18zM14 7l3 3"/></svg>Edit profile</button>
    <div class="doors"><a class="roomlink" href="#room"><span class="view" aria-hidden="true">${myroom.look()}</span><b>My room</b><small>${myroom.about()}</small></a><a href="#share"><span class="view cards" aria-hidden="true">${shareArt()}</span><b>Share card</b><small>Make a picture to post or send</small></a><a class="long" href="#booth"><span class="view" aria-hidden="true">${boothArt()}</span><span><b>Photo booth</b><small>Take a photo with your figures in it, or a strip of four with friends</small></span></a></div>
    <h2>Favorites</h2>${mine.length ? `<p class="soft small">${matchMedia('(pointer:coarse)').matches ? 'Hold one and drag it' : 'Drag one'} to any spot.</p>` : ''}<div class="shelf ${themed(prof)}" id="favs">${favSpots().map((id, i) => (id ? figCard(figOf.get(id)).replace(/<span class="tag">.*?<\/span><\/span>/, '') + '</button>' : `<button class="fig slot" data-pick="${i}"><span class="pic"><i aria-hidden="true">+</i></span><b>Pick one</b></button>`)).join('')}</div>
    ${mine.length ? '<p style="margin:16px 0 0"><button class="link" data-pick>Change favorites</button></p>' : ''}${shelves.mine(themed(prof))}${features.draw('mine')}${account.available && !account.user()?.member ? `<p class="soft small quiet">Only you can see this profile. Have an access code? ${account.user() ? '<a class="link" href="#settings">Enter it</a>' : '<button type="button" class="link" data-auth="up">Create an account</button> or <button type="button" class="link" data-auth="in">sign in</button>'}</p>` : ''}`;
  wireFriends(); features.wire(view); shelves.wire(view);
  const tiles = [...$('#favs').querySelectorAll('.fig')]; reorder($('#favs'), tiles, async (order) => { await keepProfile(db.fromSpots(order.map((i) => tiles[i].dataset.fig || ''))); if (location.hash === '#profile') render(true); });
}
function friendsPage() {
  if (!account.available) return profilePage();
  const row = (x, right) => { const p = people.get(x.who); return `<li>${face(p || {})}<span><b>${named(x.who, esc(p?.name || (x.to && x.mine ? `@${x.to}` : 'Someone')))}${badge(x.who)}</b><small>${p ? `${p.handle ? `@${esc(p.handle)}` : ''}${x.ok ? `, ${p.count} figure${p.count === 1 ? '' : 's'}` : ''}` : x.mine ? (social.isCreator(x.who) ? 'Adds you back automatically' : 'Waiting for them to say yes') : 'Profile not available'}</small></span>${right}</li>`; };
  const inbox = asks.filter((x) => !x.mine), out = asks.filter((x) => x.mine), on = canSocial();
  view.innerHTML = tabsFor('friends') + (on ? `<div class="note"><h2 style="margin-top:0">Friends</h2>
      ${inbox.length ? `<ul class="codes ppl">${inbox.map((x) => row(x, `<button class="btn" data-yes="${esc(x.id)}">Accept</button><button class="btn alt" data-no="${esc(x.id)}">Ignore</button>`)).join('')}</ul>` : ''}
      ${friends === null ? `<p class="soft">${esc(socialError || 'Loading your friends…')}</p>` : friends.length ? `<ul class="codes ppl">${friends.map((x) => `<li><a href="#friend/${esc(x.who)}">${row(x, '<i aria-hidden="true">›</i>').slice(4, -5)}</a></li>`).join('')}</ul>` : '<p>No friends yet. Add one with their username, or send them yours.</p>'}
      <form id="addf" class="inline" style="margin-top:14px"><label>Add a friend<input name="handle" placeholder="@username" maxlength="21" autocapitalize="none" autocorrect="off" autocomplete="off" spellcheck="false"></label><button class="btn">Ask</button></form><p class="err" id="ferr" role="alert"></p>
      ${out.length ? `<ul class="codes ppl">${out.map((x) => row(x, `<button class="btn alt" data-no="${esc(x.id)}">Cancel</button>`)).join('')}</ul>` : ''}
      <button class="btn alt wide" id="tell" style="margin-top:12px">Share my username</button></div>${friends ? features.draw('page') : ''}`
    : account.user()?.member ? '<div class="note"><h2 style="margin-top:0">Friends</h2><p>Pick a username and your friends can find you.</p><button class="btn wide" data-edit>Set up my profile</button></div>'
      : '<div class="note"><h2 style="margin-top:0">Friends need an account</h2><p>Once you have one, you can see what friends find, trade spares and plan gifts without spoiling them.</p><p>' + (account.user() ? 'You’re signed in, but your account still needs an access code.' : 'To create an account, you need an access code.') + ' Ask whoever runs this Shelfie for one.</p>' + signUpButtons() + '<p class="soft small" style="margin-top:14px">Everything else works without an account. Your collection and profile stay on this phone.</p></div>');
  wireFriends(); features.wire(view);
  if (on && friends) fr.look().then(dot).catch(() => {});
}
function wireFriends() {
  view.querySelectorAll('[data-edit]').forEach((b) => { b.onclick = () => editProfile(); });
  view.querySelectorAll('[data-pick]').forEach((b) => { b.onclick = () => pickFavs(b.dataset.pick === '' ? -1 : Number(b.dataset.pick)); });
  const act = (sel, f) => view.querySelectorAll(sel).forEach((b) => { b.onclick = async () => { const l = asks.find((x) => x.id === (b.dataset.yes || b.dataset.no)); if (!l) return; b.disabled = true; try { const t = await f(l); await loadFriends(); await fr.load(friends); dot(); toast(t); render(true); } catch (e) { b.disabled = false; $('#ferr').textContent = e.message; } }; });
  act('[data-yes]', async (l) => { await social.accept(l); return 'You’re friends now'; });
  act('[data-no]', async (l) => { await social.unlink(l); return l.mine ? 'Request cancelled' : 'Request ignored'; });
  const f = $('#addf'); if (!f) return;
  f.onsubmit = async (e) => {
    e.preventDefault(); const b = $('button', f), say = (t) => { $('#ferr').textContent = t; }; if (!f.elements.handle.value.trim()) return say('Type their username first.');
    b.disabled = true; b.textContent = 'Asking…'; say('');
    try { await loadFriends(); const t = await social.ask(f.elements.handle.value, [...(friends || []), ...asks]); await loadFriends(); dot(); document.activeElement?.blur(); toast(t); render(true); } catch (err) { if (!f.isConnected) return; say(err.message); b.disabled = false; b.textContent = 'Ask'; }
  };
  $('#tell').onclick = async () => { const text = `I’m @${prof.handle} on Shelfie. In the app, open Profile, then Friends, and add me.`; try { if (navigator.share) await navigator.share({ text }); else { await navigator.clipboard.writeText(text); toast('Copied'); } } catch (e) { if (e.name !== 'AbortError') toast(`Your username is @${prof.handle}`); } };
}
// Always the official pictures here: your own photo would be of your figure, not theirs.
const friendCard = (id) => { const f = figOf.get(id); return `<button class="fig" data-fig="${f.id}"><span class="pic">${pic(f.img)}</span>${owned(id) ? '<span class="tag">✓<span class="sr"> you have it too</span></span>' : ''}<b>${esc(f.name)}</b></button>`; };
function friendPage(uid) {
  const l = friends?.find((x) => x.who === uid), p = people.get(uid);
  if (!l || !p) { view.innerHTML = `<a class="back" href="#friends">‹ Friends</a><p>${friends === null && account.user() ? 'Loading…' : 'This profile isn’t available.'}</p>`; if (friends === null && account.user()?.member) loadFriends().then(() => fr.load(friends)).then(() => { if (location.hash === `#friend/${uid}`) { friends ??= []; render(true); } }).catch((e) => { if (location.hash === `#friend/${uid}`) $('p', view).textContent = e.message; }); return; }
  const known = (a) => (a || []).filter((id) => figOf.has(id)), shelf = known(p.shelf), want = known(p.wish), both = shelf.filter((id) => owned(id)).length, has = new Set(shelf), done = catalog.filter((s) => isDone(s, (id) => has.has(id))).length;
  const placed = db.layOut(p, (id) => figOf.has(id)), standing = placed.slice(0, placed.reduce((n, id, i) => (id ? i + 1 : n), 0));
  // Always the official pictures here: your own photo would be of your figure, not theirs.
  const card = friendCard;
  const part = (title, l2, note, look = '') => `<h2>${title}</h2>${note ? `<p class="soft small">${note}</p>` : ''}<div class="shelf ${look}">${l2.map(card).join('')}${gaps(l2.length)}</div>`, first = esc(p.name.split(' ')[0]);
  view.innerHTML = `<a class="back" href="#friends">‹ Friends</a><div class="top">${cover(p)}</div><div class="me">${face(p, 'big')}<div><h1>${named(uid, esc(p.name))}</h1><p class="soft">@${esc(p.handle)}${p.bday ? `, birthday ${shortDate(`2024-${p.bday}`)}` : ''}${badge(uid)}</p></div></div>${p.bio ? `<p class="bio">${esc(p.bio)}</p>` : ''}
    <div class="tiles"><div><b>${p.count}</b><span>Figure${p.count === 1 ? '' : 's'}</span></div><div><b>${p.shelf ? done : 'Hidden'}</b><span>Full set${done === 1 ? '' : 's'}</span></div><div><b>${p.shelf ? both : 'Hidden'}</b><span>You both have</span></div></div>
    <div class="row acts">${features.draw('act', p)}</div>
    ${known(p.favs).length ? `<h2>Favorites</h2><div class="shelf ${themed(p)}" id="theirfavs">${standing.map((id) => (id ? card(id) : '<span class="gap" aria-hidden="true"></span>')).join('')}${gaps(standing.length)}</div>` : '<p class="soft">No favorites picked yet.</p>'}
    ${shelves.theirs(p, themed(p))}
    ${features.draw('friend', p, { shelf, want })}
    ${p.shelf === null ? `<p class="soft" style="margin-top:22px">${first} keeps their full shelf private.</p>` : shelf.length ? part('Their shelf', shelf, 'A check mark means you have it too.', themed(p)) : ''}
    <button class="btn alt wide" id="bye" style="margin-top:28px;background:var(--card)">Remove friend</button>`;
  features.wire(view, p);
  $('#bye').onclick = async () => { if (!await ask(`Remove ${p.name}?`, 'You won’t see each other’s profiles anymore.', 'Remove friend')) return; try { await social.unlink(l, [...await fr.traces(uid), ...await features.talkTraces(uid)]); people.delete(uid); await loadFriends(); await fr.load(friends); dot(); toast('Friend removed'); location.hash = '#friends'; } catch (e) { toast(e.message); } };
}
// Opens anything in the pull-down sheet.
function panel(title, html) {
  sheet.innerHTML = `<div class="grip" id="grip" tabindex="-1"><i></i><button type="button" class="x" data-close aria-label="Close"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 7l10 10M17 7L7 17"/></svg></button></div><div class="in"><h1>${title}</h1>${html}</div>`;
  sheet.classList.remove('out'); sheet.style.transform = ''; if (!sheet.open) sheet.showModal(); $('#grip').focus({ preventScroll: true }); sheet.scrollTop = 0; dragClose();
}
const mineToPick = () => [...new Set([...items].sort((a, b) => b.added - a.added).map((i) => i.figId))].filter((id) => figOf.has(id));
const NONE = '<p>Add a figure to your shelf first, then you can pick it here.</p><a class="btn wide" href="#scan" style="margin-bottom:24px">Scan a figure</a>';
function pickFavs(at) {
  const all = mineToPick(); let sel = favs();
  panel('Pick favorites', all.length ? `<p class="soft" id="left" role="status"></p><div class="shelf pick">${all.map((id) => `<button type="button" class="fig" data-choose="${id}">${`<span class="pic">${cardPic(owned(id), figOf.get(id))}</span>`}<span class="tag"></span><b>${esc(figOf.get(id).name)}</b></button>`).join('')}${gaps(all.length)}</div><div class="save"><button class="btn wide" id="okfav">Save favorites</button></div>` : NONE);
  if (!all.length) return;
  const draw = () => { $('#left').textContent = `${sel.length} of ${social.FAVS} picked`; sheet.querySelectorAll('[data-choose]').forEach((b) => { const on = sel.includes(b.dataset.choose); b.setAttribute('aria-pressed', on); $('.tag', b).textContent = on ? '✓' : ''; }); };
  sheet.querySelectorAll('[data-choose]').forEach((b) => { b.onclick = () => { const id = b.dataset.choose; if (sel.includes(id)) sel = sel.filter((x) => x !== id); else if (sel.length < social.FAVS) sel = [...sel, id]; else return toast(`That’s ${social.FAVS} already. Tap one to take it off.`); draw(); }; });
  $('#okfav').onclick = async () => { await keepProfile(withFavs(sel, at)); close(); toast('Favorites saved'); render(true); };
  draw();
}
const PLUS = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>';
// Drag to move, slide to zoom. Gives back a function that makes the finished picture, small enough to store.
function framePhoto(box, img, w, h, max) {
  box.innerHTML = `<div class="frame ${w === h ? 'round' : ''}"><canvas width="${w}" height="${h}"></canvas></div><label>Zoom<input type="range" min="0" max="100" value="0"></label><p class="soft small">Drag the photo to move it.</p>`;
  const cv = $('canvas', box), g = cv.getContext('2d'), iw = img.naturalWidth, ih = img.naturalHeight, fit = Math.max(w / iw, h / ih); let k = fit, x = (w - iw * k) / 2, y = (h - ih * k) / 2, last = null;
  const draw = () => { x = Math.min(0, Math.max(w - iw * k, x)); y = Math.min(0, Math.max(h - ih * k, y)); g.fillStyle = '#fff'; g.fillRect(0, 0, w, h); g.imageSmoothingQuality = 'high'; g.drawImage(img, x, y, iw * k, ih * k); }; draw();
  $('input', box).oninput = (e) => { const n = fit * 5 ** (e.target.value / 100); x = w / 2 - ((w / 2 - x) / k) * n; y = h / 2 - ((h / 2 - y) / k) * n; k = n; draw(); };
  cv.onpointerdown = (e) => { cv.setPointerCapture(e.pointerId); last = [e.clientX, e.clientY]; }; cv.onpointerup = cv.onpointercancel = () => { last = null; };
  cv.onpointermove = (e) => { if (!last) return; const z = w / cv.getBoundingClientRect().width; x += (e.clientX - last[0]) * z; y += (e.clientY - last[1]) * z; last = [e.clientX, e.clientY]; draw(); };
  return () => { let q = 0.84, out; do { out = cv.toDataURL('image/jpeg', q); q -= 0.12; } while (out.length > max && q > 0.1); return out; };
}
const AVATARS = ['Peekaboo', 'Sleepyhead', 'Bunny', 'Strawberry', 'Frog', 'Bear', 'Kitty', 'Ghost', 'Mushroom', 'Moon', 'Cloud', 'Star', 'Lion', 'Elephant', 'Chick', 'Apple', 'Grapes', 'Flower', 'Witch', 'Winter hat', 'Bookworm', 'Puppy', 'Panda', 'Ice cream']; // img/avatars/a1 to a24
let nudged = false; // asked for a username this visit
function editProfile(note = '') {
  const member = !!account.user()?.member, all = mineToPick().filter((id) => figOf.get(id).img); let avatar = prof.avatar, banner = prof.banner || 'b1', theme = prof.theme; const fresh = {}, gone = {}; // pictures chosen or removed but not saved yet
  const mineAs = { photo: (src) => face({ avatar: 'photo', photo: src }), banner: (src) => cover({ banner: 'photo', cover: src }) };
  const own = (kind, attr, word) => `<span class="own" data-mine="${kind}" ${myPics[kind] ? '' : 'hidden'}><button type="button" ${attr}="photo" aria-label="Your ${word}">${myPics[kind] ? mineAs[kind](myPics[kind]) : ''}</button><button type="button" class="rid" data-rid="${kind}" aria-label="Remove your ${word}"><i aria-hidden="true">×</i></button></span>`;
  panel(member && !prof.handle ? 'Choose a username' : 'Edit profile', `${typeof note === 'string' && note ? `<p role="alert"><b>${esc(note)}</b></p>` : ''}<form id="pf" novalidate>
    <label>Name<input name="name" maxlength="30" autocomplete="off" value="${esc(prof.name)}"></label>
    ${member ? `${handleField(prof.handle)}<p class="soft small" style="margin-top:-6px">${prof.handle ? 'You can change it once a week.' : 'Friends use it to find you. Each one belongs to one person.'}</p>` : ''}
    <label>Bio<textarea name="bio" rows="2" maxlength="160" placeholder="A line or two about you">${esc(prof.bio)}</textarea></label>
    <div class="field"><span>Profile picture</span><div class="strip"><label class="add" aria-label="Use your own photo">${PLUS}<input class="sr" type="file" accept="image/*" data-own="photo"></label>${own('photo', 'data-av', 'photo')}${AVATARS.map((n, i) => `<button type="button" data-av="a${i + 1}" aria-label="${n}">${face({ avatar: `a${i + 1}` })}</button>`).join('')}</div><div data-crop="photo"></div>${all.length ? `<span class="sub">Your figures</span><div class="strip">` : '<div hidden>'}${all.slice(0, 60).map((id) => `<button type="button" data-av="${id}" aria-label="${esc(figOf.get(id).name)}">${face({ avatar: id })}</button>`).join('')}</div></div>
    <div class="field"><span>Banner</span><div class="strip wide"><label class="add" aria-label="Use your own banner photo">${PLUS}<input class="sr" type="file" accept="image/*" data-own="banner"></label>${own('banner', 'data-ban', 'banner')}${Object.entries(db.BANNERS).map(([k, n]) => `<button type="button" data-ban="${k}" aria-label="${n}">${cover({ banner: k })}</button>`).join('')}</div><div data-crop="banner"></div></div>
    <div class="field"><span>Shelf style</span><div class="strip wide">${Object.entries(db.THEMES).map(([k, n]) => `<button type="button" data-theme-pick="${k}" aria-label="${n}"><span class="sample shelf ${themed({ theme: k })}"><span class="fig"><span class="pic">${pic(figOf.get(all[0] || 'sm-bed-series--reading')?.img)}</span></span></span><small>${n}</small></button>`).join('')}</div></div>
    <div class="field"><span>Birthday (optional)</span><div class="row" style="margin-top:4px"><select name="bmonth" aria-label="Birthday month"><option value="">Month</option>${Array.from({ length: 12 }, (_, i) => `<option value="${String(i + 1).padStart(2, '0')}">${new Date(2024, i, 1).toLocaleDateString('en-US', { month: 'long' })}</option>`).join('')}</select><select name="bday" aria-label="Birthday day"><option value="">Day</option>${Array.from({ length: 31 }, (_, i) => `<option value="${String(i + 1).padStart(2, '0')}">${i + 1}</option>`).join('')}</select></div><p class="soft small" style="font-weight:400;margin:6px 0 0">${member ? 'Friends get a reminder.' : 'Friends get a reminder once you have an account.'} There’s no year, so nobody sees your age.</p></div>
    ${member ? `<div class="field"><span>Friends can see</span><p class="soft small" style="font-weight:400;margin:4px 0">Your name, bio, picture, banner, shelf style, birthday (no year), favorites and how many figures you have. Never prices, notes or photos of your figures.</p>
    <label class="tick"><input type="checkbox" name="showShelf" ${prof.showShelf ? 'checked' : ''}>Which figures I have</label><label class="tick"><input type="checkbox" name="showWish" ${prof.showWish ? 'checked' : ''}>My wishlist</label><label class="tick"><input type="checkbox" name="showFeed" ${prof.showFeed ? 'checked' : ''}>My activity, like new figures</label><p class="soft small" style="font-weight:400;margin:4px 0">Activity is also hidden while your figures are. Anything you offer for trade always shows.</p></div>` : ''}
    <p class="err" id="perr" role="alert"></p><div class="save"><button class="btn wide">Save profile</button></div></form>`);
  const f = $('#pf'), mark = () => { sheet.querySelectorAll('[data-av]').forEach((b) => b.setAttribute('aria-pressed', b.dataset.av === avatar)); sheet.querySelectorAll('[data-ban]').forEach((b) => b.setAttribute('aria-pressed', b.dataset.ban === banner)); sheet.querySelectorAll('[data-theme-pick]').forEach((b) => b.setAttribute('aria-pressed', b.dataset.themePick === theme)); for (const [k, v] of [['photo', avatar], ['banner', banner]]) $(`[data-crop=${k}]`, sheet).hidden = v !== 'photo'; }; mark();
  sheet.querySelectorAll('[data-av]').forEach((b) => { b.onclick = () => { avatar = b.dataset.av; mark(); }; });
  sheet.querySelectorAll('[data-ban]').forEach((b) => { b.onclick = () => { banner = b.dataset.ban; mark(); }; });
  sheet.querySelectorAll('[data-theme-pick]').forEach((b) => { b.onclick = () => { theme = b.dataset.themePick; mark(); }; });
  sheet.querySelectorAll('[data-rid]').forEach((b) => { b.onclick = () => {
    const kind = b.dataset.rid; delete fresh[kind]; gone[kind] = !!myPics[kind]; $(`[data-mine=${kind}]`, sheet).hidden = true; $(`[data-crop=${kind}]`, sheet).innerHTML = '';
    if (kind === 'photo' && avatar === 'photo') avatar = 'a1'; if (kind === 'banner' && banner === 'photo') banner = 'b1'; mark();
    if (gone[kind]) toast('Save your profile to remove it');
  }; });
  [f.elements.bmonth.value, f.elements.bday.value] = prof.bday ? prof.bday.split('-') : ['', ''];
  sheet.querySelectorAll('[data-own]').forEach((el) => { el.onchange = async () => {
    const file = el.files[0], kind = el.dataset.own; el.value = ''; if (!file) return;
    let img; try { img = await loadImage(file); } catch { return toast('That photo could not be opened'); }
    fresh[kind] = framePhoto($(`[data-crop=${kind}]`, sheet), img, ...(kind === 'photo' ? [320, 320, 60000] : [1080, 360, 150000]));
    const tile = $(`[data-mine=${kind}]`, sheet); tile.firstElementChild.innerHTML = mineAs[kind](fresh[kind]()); tile.hidden = false; gone[kind] = false;
    if (kind === 'photo') avatar = 'photo'; else banner = 'photo'; mark();
  }; });
  f.onsubmit = async (e) => {
    e.preventDefault(); const say = (t) => { $('#perr').textContent = t; $('#perr').scrollIntoView({ block: 'center' }); }, b = $('.save button', f), name = f.elements.name.value.trim(), old = prof.handle;
    if (!name && !member) return say('Type a name first.');
    const born = [f.elements.bmonth.value, f.elements.bday.value].filter(Boolean).join('-'); if (born && !db.isBday(born)) return say(born.length < 5 ? 'Pick both a month and a day for your birthday.' : 'That birthday doesn’t exist. Check the day.');
    const next = { ...prof, name, avatar, banner, theme, bday: born, bio: f.elements.bio.value.trim(), updated: Date.now() }; let pics = myPics;
    if (fresh.photo || fresh.banner || gone.photo || gone.banner) { pics = db.cleanPics({ v: next.updated, photo: fresh.photo?.() || (gone.photo ? '' : myPics.photo), banner: fresh.banner?.() || (gone.banner ? '' : myPics.banner) }); next.pics = pics.v; }
    next.extras = prof.extras || !!(next.bio || next.pics || next.banner !== 'b1');
    if (member) {
      next.handle = social.handleOf(f.elements.handle.value); next.showShelf = f.elements.showShelf.checked; next.showWish = f.elements.showWish.checked; next.showFeed = f.elements.showFeed.checked;
      next.name ||= next.handle;
      if (!social.okHandle(next.handle)) return say('A username is 3 to 20 letters, numbers or _.');
      b.disabled = true; b.textContent = 'Saving…'; say('');
      try { await social.save(next, have(), old); } catch (err) { if (!f.isConnected) return; b.disabled = false; b.textContent = 'Save profile'; return say(err.message); }
    }
    const before = prof; prof = db.cleanProfile(next); await features.changed(before, prof); if (pics !== myPics) { myPics = pics; await db.setKV('pics', pics); } await db.setKV('profile', prof); close(); toast('Profile saved'); render(true); if (member) runSocial();
  };
}

// What the friend features may use from here.
const setOf = new Map();
// Standing on its own, without the colored circle some official pictures come on.
const art = (id) => { const f = figOf.get(id); return f?.cut ? `img/cut/${id}.webp?${f.cut}` : f?.img || ''; };
const faceOf = (id) => { const f = figOf.get(id); return f?.cut && f.spot || f?.face || [0.5, 0.3, 0.8]; };
Object.assign(fr.app, { usd, tab: (t) => { ui.tab = t; }, money: price, bring, change, changeAll, cardPic, another, doubled: features.double, take, back, lookup, spotted, nameOf, shortDate, histOf: (id) => figHist[id] || [], editProfile: () => editProfile(), art, faceOf, figOf, seriesOf, people, esc, named, pic, face, gaps, panel, close, toast, burst, render, push, owned, today, have, me, dot, setPic, meter, isDone, favs, card: friendCard, setOf: (id) => setOf.get(id), setDone: (id) => isDone(setOf.get(id), owned) });
Object.defineProperties(fr.app, Object.fromEntries(Object.entries({ items: () => items, wish: () => wish, prof: () => prof, friends: () => friends, catalog: () => catalog, prices: () => prices, cat: () => ui.cat }).map(([k, get]) => [k, { get }])));

/* ---------- Settings ---------- */
const handleField = (v) => `<label>Username<input name="handle" maxlength="21" autocapitalize="none" autocorrect="off" autocomplete="off" spellcheck="false" placeholder="like amanda_22" value="${esc(v)}"></label>`;
let authMode = 'in', codeList = null;
const showCode = (c) => `${c.slice(0, 4)}-${c.slice(4)}`;
const codeField = '<label>Access code<input name="code" autocomplete="off" autocapitalize="characters" autocorrect="off" spellcheck="false" maxlength="12" placeholder="ABCD-2345"></label>';
const hello = social.creator ? `<p class="small soft">You’ll start as friends with @${social.creator.handle}, who made Shelfie, so they can see your profile. You can remove them anytime.</p>` : '';
function accountCard() {
  if (!account.available) return '';
  const u = account.user(), box = (inner) => `<div class="note"><h2 style="margin-top:0">Account${u ? '' : ' (optional)'}</h2>${inner}</div>`;
  if (u && !u.member && u.member !== undefined) return box(`<p><b>${esc(u.email)}</b></p><p>This account needs an access code before it can save online. Ask whoever runs this Shelfie for one. Your collection is still saved on this phone.</p><form id="auth" novalidate>${codeField}${hello}<p class="err" id="autherr" role="alert"></p><button class="btn wide">Use code</button></form><button class="btn alt wide" id="leave" style="margin-top:10px">Sign out</button>`);
  if (u) return box(`<p><b>${esc(u.email)}</b></p><p class="soft small" id="syncstate" role="status">${esc(syncText())}</p><div class="row"><button class="btn alt" id="syncnow">Sync now</button><button class="btn alt" id="leave">Sign out</button></div><p style="margin:12px 0 0;text-align:center"><button class="link" id="erase">Delete account</button></p>`) + '<div id="codes"></div>';
  const up = authMode === 'up';
  return box(`<p>${up ? 'New accounts require an access code. Ask whoever runs this Shelfie for one.' : 'With an account, your collection is also stored online, so it’s safe if you lose this phone and available on your other devices. Creating one requires an access code.'}</p>
    <form id="auth" novalidate>${up ? `${codeField}${handleField('')}` : ''}<label>Email<input name="email" type="email" inputmode="email" autocomplete="username" autocapitalize="none" autocorrect="off" spellcheck="false"></label><label>Password<input name="password" type="password" autocomplete="${up ? 'new-password' : 'current-password'}"></label>${up ? '<ul class="needs" id="needs"></ul><p class="small soft">By creating an account, you confirm you’re 13 or older, or have a parent’s permission, and that you’ve read the <a href="privacy.html">privacy notice</a>.</p>' + hello : ''}<p class="err" id="autherr" role="alert"></p>
    <button class="btn wide">${up ? 'Create account' : 'Sign in'}</button></form>
    <button class="btn alt wide" id="mode" style="margin-top:10px">${up ? 'I already have an account' : 'Create an account with a code'}</button>${up ? '' : '<p style="margin:12px 0 0;text-align:center"><button class="link" id="forgot">Forgot password</button></p>'}`);
}
function wireAccount() {
  const f = $('#auth'), say = (t) => { const e = $('#autherr'); if (!e) return; e.textContent = t; if (t) e.scrollIntoView({ block: 'center', behavior: calm.matches ? 'auto' : 'smooth' }); };
  if (f) {
    f.onsubmit = async (e) => {
      e.preventDefault();
      const u = account.user(), up = authMode === 'up', b = $('button', f), label = b.textContent, val = (n) => f.elements[n]?.value.trim() ?? '';
      if (f.elements.code && !val('code')) return say('Type your access code first.');
      const handle = up && !u ? social.handleOf(val('handle')) : '';
      if (up && !u && !social.okHandle(handle)) return say('Pick a username: 3 to 20 letters, numbers or _.');
      if (!u && (!val('email') || !f.elements.password.value)) return say('Type your email and a password first.');
      if (up && !u) { const miss = account.weak(f.elements.password.value); if (miss.length) return say(`Your password needs ${miss.join(' and ')}.`); }
      b.disabled = true; b.classList.add('busy'); b.textContent = u ? 'Checking code…' : up ? 'Creating account…' : 'Signing in…'; say('');
      try {
        await (u ? account.claim(val('code')) : up ? account.signUp(val('email'), f.elements.password.value, val('code')) : account.signIn(val('email'), f.elements.password.value));
        toast(u ? 'You’re in' : up ? 'Account created' : 'Signed in'); authMode = 'in'; document.activeElement?.blur(); syncError = ''; settings();
        let taken = ''; if (handle) { const next = { ...prof, name: prof.name || handle, handle, updated: Date.now() }; try { await social.save(next, have(), ''); prof = next; await db.setKV('profile', prof); } catch (err) { taken = err.message; } nudged = true; }
        await runSync(); if (location.hash === '#settings') settings(); if (taken) editProfile(`Your account is ready. ${taken}`);
      } catch (err) { if (!f.isConnected) return; if (!u && account.user()) { settings(); return say(err.message); } say(err.message); b.disabled = false; b.classList.remove('busy'); b.textContent = label; }
    };
    if ($('#needs')) { const draw = () => { const miss = account.weak(f.elements.password.value); $('#needs').innerHTML = account.NEEDS.map(([t]) => `<li class="${miss.includes(t) ? '' : 'ok'}">${t}</li>`).join(''); }; f.elements.password.oninput = draw; draw(); }
    $('#mode')?.addEventListener('click', () => { const email = f.elements.email.value; authMode = authMode === 'up' ? 'in' : 'up'; settings(); $('#auth').elements.email.value = email; });
    $('#forgot')?.addEventListener('click', async () => { const email = f.elements.email.value.trim(); if (!email) return say('Type your email above first.'); say('Sending…'); try { await account.reset(email); say('If that email has an account, a reset link is on its way.'); } catch (err) { say(err.message); } });
  }
  $('#syncnow')?.addEventListener('click', async () => { $('#syncstate').textContent = 'Syncing…'; await runSync(true); });
  $('#leave')?.addEventListener('click', async () => {
    if (!await ask('Sign out?', account.user().member === false ? 'Your collection stays on this phone.' : 'Your collection stays in your account and is removed from this device.', 'Sign out')) return;
    try { if (account.user()?.member) { await pet.sync(true); await myroom.sync(true); await records.sync(true); } await account.signOut(); codeList = null; friends = null; asks = []; people.clear(); fr.reset(); features.reset(); pet.reset(); records.reset(); booth?.reset(); nudged = false; syncError = ''; showSync(); dot(); await loadMine(); toast('Signed out'); settings(); } catch (err) { const e = $('#syncstate') || $('#autherr'); e.textContent = `Not signed out, so nothing is lost. ${err.message}`; }
  });
  if ($('#erase')) $('#erase').onclick = eraseAccount;
  if (account.user()?.member) codesCard();
}
function eraseAccount() {
  panel('Delete account', `<p>This permanently deletes your account and everything stored online: your collection, photos, notes, profile, username and friends. It can’t be undone, and your access code can’t be used again.</p><p>The collection on this device stays. Your other devices keep what’s already on them.</p><form id="gone" novalidate><label>Password<input name="password" type="password" autocomplete="current-password"></label><p class="err" id="goneerr" role="alert"></p><div class="save"><button class="btn wide">Permanently delete account</button></div></form>`);
  $('#gone').onsubmit = async (e) => {
    e.preventDefault(); const f = e.target, b = $('button', f), say = (t) => { $('#goneerr').textContent = t; }; if (!f.elements.password.value) return say('Enter your password to confirm.');
    b.disabled = true; b.textContent = 'Deleting…'; say(''); clearTimeout(pushTimer);
    try {
      const l = prof.handle ? await social.links() : [], more = l.map((x) => `links/${x.id}`);
      if (prof.handle) { await fr.load(l.filter((x) => x.ok)); for (const x of l) more.push(...(await fr.traces(x.who)), ...(await features.talkTraces(x.who))); more.push(...await features.talkTraces(account.user().uid)); }
      more.push(`feeds/${account.user().uid}`, `rooms/${account.user().uid}`, ...[...wish].map((id) => `gifts/${account.user().uid}/claims/${id}`));
      if (prof.handle) await features.leaveRooms();
      await account.remove(f.elements.password.value, prof.handle, [...new Set(more)]);
      prof = { ...prof, handle: '' }; await db.setKV('profile', prof); await db.setKV('picsSent', 0); codeList = null; friends = null; asks = []; people.clear(); fr.reset(); features.reset(); booth?.reset(); nudged = false; syncError = ''; showSync(); dot(); close(); toast('Account deleted'); settings();
    } catch (err) { if (!f.isConnected) return; b.disabled = false; b.textContent = 'Permanently delete account'; say(err.message); }
  };
}
const listCodes = async () => { const l = await account.codes(); if (l) { const names = await social.handles().catch(() => new Map()); for (const c of l) c.handle = names.get(c.uid) || ''; } return l; };
// Only shows for the owner's account: the database refuses the list to everyone else.
async function codesCard() {
  const draw = () => {
    const el = $('#codes'); if (!el || !codeList) return;
    el.innerHTML = `<div class="note"><h2 style="margin-top:0">Access codes</h2><p>Only people with a code can make an account. Each code works once.</p>
      <form id="mkcode" class="inline"><label>Who is it for?<input name="name" maxlength="60" autocomplete="off" placeholder="Name"></label><button class="btn">Make code</button></form><p class="err" id="codeerr" role="alert"></p>
      <ul class="codes">${codeList.filter((c) => !c.owner).map((c) => `<li><span><b>${esc(c.name || 'No name')}</b><small>${c.uid ? (c.handle ? `Using it as @${esc(c.handle)}` : 'Using it') : showCode(c.code)}</small></span>${c.uid ? '' : `<button class="btn alt" data-share="${esc(c.code)}">Share</button>`}<button class="btn alt" data-revoke="${esc(c.code)}">${c.uid ? 'Remove' : 'Delete'}</button></li>`).join('')}</ul></div>`;
    const oops = (e) => { $('#codeerr').textContent = e.message; };
    $('#mkcode').onsubmit = async (e) => {
      e.preventDefault(); const name = e.target.elements.name.value.trim(), b = $('button', e.target); if (!name) { $('#codeerr').textContent = 'Type a name so you know whose it is.'; return; }
      b.disabled = true; try { await account.newCode(name); document.activeElement?.blur(); codeList = await listCodes(); draw(); toast('Code made'); } catch (err) { b.disabled = false; oops(err); }
    };
    el.querySelectorAll('[data-share]').forEach((b) => { b.onclick = async () => {
      const text = `Your Shelfie access code is ${showCode(b.dataset.share)}. Open ${location.origin}${location.pathname}, then Settings > Create an account with a code.`;
      try { if (navigator.share) await navigator.share({ text }); else { await navigator.clipboard.writeText(text); toast('Copied'); } } catch (e) { if (e.name !== 'AbortError') oops(new Error('Could not share it. Copy the code by hand.')); }
    }; });
    el.querySelectorAll('[data-revoke]').forEach((b) => { b.onclick = async () => {
      const c = codeList.find((x) => x.code === b.dataset.revoke);
      if (!await ask(c.uid ? `Remove ${c.name}?` : `Delete the code for ${c.name}?`, c.uid ? 'They can’t save online anymore. What’s on their phone stays there.' : 'Nobody can make an account with it after this.', c.uid ? 'Remove' : 'Delete code')) return;
      b.disabled = true; try { await account.revoke(c); codeList = await listCodes(); draw(); toast(c.uid ? 'Removed' : 'Code deleted'); } catch (err) { b.disabled = false; oops(err); }
    }; });
  };
  draw();
  try { codeList = await listCodes(); if (!$('#codes')?.contains(document.activeElement)) draw(); } catch { /* offline: the card shows next time */ }
}
function settings() {
  view.innerHTML = `<a class="back" href="#profile">‹ Profile</a><h1>Settings</h1><a class="note group how-card" href="#help"><span class="play" aria-hidden="true"></span><span><b>How to</b><small>Watch the tutorial</small></span><i aria-hidden="true">›</i></a><a class="note group how-card" href="#versions"><span class="play num" aria-hidden="true">${howto.VERSIONS[0].name}</span><span><b>Version history</b><small>What’s new in ${howto.VERSIONS[0].name}, and past updates</small></span><i aria-hidden="true">›</i></a>${accountCard()}<div class="note"><h2 style="margin-top:0">Look</h2><button class="btn alt wide" data-customize>Customize colors and more</button></div><div class="note"><h2 style="margin-top:0">Backup</h2><p>${account.user()?.member ? 'Your collection is saved to your account automatically. A backup file is optional.' : 'You’re not signed in, so your collection is stored only on this device. If you don’t have an account, back up regularly. It’s the only way to recover your collection if this phone is lost or replaced, or the app is removed.'}</p><div class="row"><button class="btn" id="out">Back up</button><label class="btn alt">Restore<input class="sr" id="in" type="file" accept=".json,application/json"></label></div><p class="small soft" style="margin-top:10px">${ui.backup ? `Last backup ${new Date(ui.backup).toLocaleDateString()}` : ''}</p></div>
  <div class="note"><h2 style="margin-top:0">Prices</h2><p>${prices?.updated ? `${priceNote()}, for ${Object.keys(prices.figs).length} figures.` : 'Automatic eBay prices are not switched on yet. Until then, sets still sold at the official stores use its price for a new box. For anything else, open the figure to check listings and type in a value.'}</p><p class="small soft">Automatic prices are estimates from the lower end of current eBay asking prices, because cheaper listings tend to sell first. They are not sold prices, exclude shipping, and are not advice on what to buy or sell for. Shelfie is not affiliated with or endorsed by eBay.</p></div>
  <div class="note"><h2 style="margin-top:0">About</h2><p class="small soft">A fan-made tracker. Figure names and pictures come from the official Smiski and Sonny Angel websites and belong to Dreams Inc. ${account.available ? 'Scans never leave your device. Your collection only leaves it if you sign in.' : 'Nothing you save or scan leaves your device.'} <a href="privacy.html">Privacy notice</a></p><p><b>Made for Amanda He</b></p></div>`;
  wireAccount();
  $('#out').onclick = async () => {
    try {
      const file = new File([JSON.stringify(await db.dump())], `shelfie-backup-${today()}.json`, { type: 'application/json' });
      if (/iPhone|iPad|Android/.test(navigator.userAgent) && navigator.canShare?.({ files: [file] })) await navigator.share({ files: [file] });
      else { const a = document.createElement('a'); a.href = URL.createObjectURL(file); a.download = file.name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1e4); }
      ui.backup = Date.now(); await db.setKV('backup', ui.backup); toast('Backup made'); settings();
    } catch (e) { if (e.name !== 'AbortError') toast(`Backup failed: ${e.message}`); }
  };
  $('#in').onchange = async (e) => { const f = e.target.files[0]; if (!f) return; try { const b = JSON.parse(await f.text()), n = await db.restore(b); await records.restore(b.records); await loadMine(); await track(); push(); myroom.reset(); await myroom.load(); toast(`Restored ${n} figure${n === 1 ? '' : 's'}`); settings(); } catch (err) { toast(err instanceof SyntaxError ? 'That file is not a Shelfie backup.' : err.message); } };
}

/* ---------- Start ---------- */
document.addEventListener('click', (e) => {
  const b = e.target.closest('button'); if (!b) return; const d = b.dataset;
  if ('close' in d) close();
  else if (d.item) openSheet({ item: items.find((i) => i.id === d.item) });
  else if (d.fig) openSheet({ figId: d.fig });
  else if (d.series) location.hash = `#sets/${d.series}`;
  else if ('custom' in d) openSheet({ custom: true });
  else if (d.several) several.open(setOf.get(d.several));
  else if (d.brand) { ui.brand = d.brand; collection(); }
  else if (d.tab) { ui.tab = d.tab; collection(); }
  else if (d.span) { ui.span = Number(d.span); collection(); }
  else if (d.auth) { authMode = d.auth; location.hash = '#settings'; }
  else if (d.go) location.hash = `#${d.go}`;
  else if (d.cat) { setCat(d.cat); render(true); }
  else if ('petpick' in d) pet.panel(d.petpick);
  else if ('customize' in d) customize();
});
function render(stay) {
  const [tab, id] = (location.hash.slice(1) || 'home').split('/');
  const pages = { home, collection, profile: () => profilePage(), friends: () => { if (id && canSocial() && friends) (id === 'group' ? features.groupPage(view) : features.roomPage(view, id, stay)); else friendsPage(); if (stay !== true && account.user() && Date.now() - fr.S.loadedAt > 15e3) runSync(); }, feed: () => feedPage(stay), friend: () => { friendPage(id); if (stay !== true) checkFriend(id).catch(() => {}); }, sets: () => (id ? seriesPage(id) : setsPage()), store: () => store.page(view, id), pulls: () => pulls.page(view), scan, settings, help: () => howto.page(view), versions: () => howto.versions(view, id), pet: () => { pet.page(view, id).catch((e) => toast(`Could not open this page. ${e.message}`)); }, room: () => { if (!id || canSocial()) myroom.page(view, id); else friendsPage(); }, share: () => { sharing.page(view, id).catch((e) => toast(e.message)); }, booth: () => openBooth(id) }; (Object.hasOwn(pages, tab) ? pages[tab] : home)();
  document.querySelectorAll('#tabs a').forEach((a) => { a.getAttribute('href') === `#${tab === 'pet' ? 'home' : ['store', 'pulls'].includes(tab) ? 'sets' : ['settings', 'help', 'versions', 'friend', 'friends', 'feed', 'room', 'share', 'booth'].includes(tab) ? 'profile' : tab}` ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current'); });
  inkAlign(); pet.peek(view, id ? '' : tab);
  if (stay !== true) { scrollTo(0, 0); if (met.has(tab)) view.classList.remove('enter'); else entrance(); met.add(tab); } else view.classList.remove('enter');
}
const ORDER = ['home', 'pet', 'collection', 'scan', 'sets', 'store', 'pulls', 'profile', 'feed', 'friends', 'friend', 'room', 'share', 'booth', 'settings', 'help', 'versions']; let at = 0;
// The new page slides in a little from the side it lives on. The background and tab bar stay put.
function go() {
  const [tab, id] = (location.hash.slice(1) || 'home').split('/'), n = ORDER.indexOf(tab) + (id ? 0.5 : 0), back = n < at; at = n;
  render();
  if (!calm.matches) view.animate([{ transform: `translateX(${back ? -14 : 14}px)`, opacity: 0.35 }, { transform: 'none', opacity: 1 }], { duration: 200, easing: 'cubic-bezier(.2,.8,.3,1)' });
}
const met = new Set(); // pages opened since the app started
async function loadMine() {
  items = await db.all(); wish = new Set(await db.getKV('wishlist', [])); history = await db.getKV('history', []); ui.backup = await db.getKV('backup', 0); ui.newest = await db.getKV('newestSets', false); prof = db.cleanProfile(await db.getKV('profile', null)); myPics = db.cleanPics(await db.getKV('pics', null)); figHist = await db.getKV('figHist', {}); ui.cat = (await db.getKV('home', 'smiski')) === 'sonny' ? 'sonny' : 'smiski'; // Smiski first, then whichever was open last
  await pet.load(); await records.load();
  if (look.fresh) paintTop(look.set(ui.cat === 'sonny' ? { t: 'rose', m: look.now.m === 'light' ? 'light' : 'dim' } : {})); // from when the colors followed the figure on the home page
}
// The opening animation stays up for at least 3 seconds, and until the home figure is ready.
const updated = (() => { try { return !!sessionStorage.getItem('updated'); } catch { return false; } finally { try { sessionStorage.removeItem('updated'); } catch { /* fine */ } } })(); // reopened by itself for a new version
async function curtain() {
  const wait = (ms) => new Promise((ok) => setTimeout(ok, Math.max(0, ms))), el = $('#splash'); if (!el) return;
  await Promise.all([wait((updated ? 0 : 3000) - performance.now()), Promise.race([figureShown, wait(5000)])]);
  el.classList.add('off'); entrance(); setTimeout(() => el.remove(), 500);
}
// While typing, the tab bar would sit on top of the form, so it steps aside.
if (matchMedia('(pointer:coarse)').matches) {
  const types = (e) => e.target.matches?.('textarea, input:not([type=file]):not([type=range]):not([type=date]):not([type=checkbox])');
  document.addEventListener('focusin', (e) => { if (types(e)) document.body.classList.add('typing'); });
  document.addEventListener('focusout', (e) => { if (types(e)) document.body.classList.remove('typing'); });
}
// Offers the tutorial once to someone who has just arrived, and each new version once to everyone else. If something else is
// going on, it waits for the next tab or the next time Shelfie is opened. It counts as seen when it's closed, not before.
let greeting = 0, greeted = false;
function greet() {
  clearTimeout(greeting); if (greeted) return;
  greeting = setTimeout(async () => {
    const calmNow = () => !greeted && catalog.length && !document.hidden && quiet() && !$('#splash') && PULLS.includes((location.hash.slice(1) || 'home').split('/')[0]); if (!calmNow()) return;
    const first = !items.length && !account.user() && !await db.getKV('metHowTo', false); if (!first && await db.getKV('metNews', 0) >= howto.NEWS) { greeted = true; return; }
    if (!calmNow() || (first && !['', '#home'].includes(location.hash))) return;
    greeted = true; howto[first ? 'welcome' : 'news'](panel, sheet);
    sheet.addEventListener('close', () => { db.setKV('metNews', howto.NEWS); if (first) db.setKV('metHowTo', true); }, { once: true });
  }, 900);
}
async function boot() {
  // Another site showing Shelfie inside its own page could trick someone into tapping things.
  if (window.top !== window.self) { document.body.innerHTML = '<main><h1>Open Shelfie on its own page</h1></main>'; return; }
  try {
    [catalog, prices] = await Promise.all([fetch('data/catalog.json').then((r) => r.json()).then((c) => c.series), fetch('data/prices.json').then((r) => (r.ok ? r.json() : null)).catch(() => null)]);
    for (const s of catalog) setOf.set(s.id, s);
    for (const s of catalog) for (const f of s.figs) { if (f.img) f.img = `img/figs/${f.id}.webp${f.v ? `?${f.v}` : ''}`; seriesOf.set(f.id, s); figOf.set(f.id, f); }
    await account.load(); await loadMine(); await fr.start(); await features.start(); await myroom.load();
    if (items.length) await track(); await watch.check();
    render(); runSync();
    // Leaving the app right after a change sends it straight away, instead of the next time it's opened.
    document.addEventListener('visibilitychange', () => { if (!document.hidden) { runSync(); greet(); if (Date.now() - pricedAt > 36e5) freshPrices().then((is) => { if (is && quiet()) redraw(); }).catch(() => {}); } else if (pushTimer) sendNow(); }); addEventListener('online', runSync);
    setInterval(watchFriends, 20e3); pull({ allowed: (e) => quiet() && PULLS.includes((location.hash.slice(1) || 'home').split('/')[0]) && !e.closest?.('#tabs'), refresh });
    at = Math.max(0, ORDER.indexOf((location.hash.slice(1) || 'home').split('/')[0]));
    addEventListener('hashchange', () => { close(); go(); greet(); });
  } catch (e) { console.error(e); view.innerHTML = `<h1>Shelfie could not open</h1><p>${esc(e.message)}. Check your connection, then reopen the app. If you are in a private tab, use a normal one.</p>`; }
  curtain().then(greet);
  const sw = navigator.serviceWorker; if (!sw) return;
  // When a new version takes over, reload once, but never in the middle of a scan or an edit.
  if (sw.controller) sw.addEventListener('controllerchange', () => { const t = setInterval(() => { if (sheet.open || $('#stage') || $('#hits') || view.contains(document.activeElement)) return; clearInterval(t); try { sessionStorage.setItem('updated', '1'); } catch { /* fine */ } location.reload(); }, 400); }, { once: true });
  const reg = await sw.register('sw.js', { updateViaCache: 'none' }).catch(() => null);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) reg?.update().catch(() => {}); });
}
boot();
