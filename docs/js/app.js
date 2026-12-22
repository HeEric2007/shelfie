import * as db from './db.js';
import * as account from './sync.js';
import { burst } from './confetti.js';
import { match, warm } from './scan.js';
import { ebayUrl, plain, searchText, costOf, totalOf, valueOf } from './pricing.js';

const $ = (s, r = document) => r.querySelector(s), view = $('#view'), sheet = $('#sheet');
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const usd = (n) => n.toLocaleString('en-US', { style: 'currency', currency: 'USD' });
const today = () => { const d = new Date(); return new Date(d - d.getTimezoneOffset() * 6e4).toISOString().slice(0, 10); };
const BRAND = { smiski: 'Smiski', sonny: 'Sonny Angel' };
const GHOST = '<svg class="ghost" viewBox="0 0 58 92" aria-hidden="true"><circle cx="29" cy="25" r="23"/><path d="M10 92c-4-28 4-46 19-46s23 18 19 46z"/></svg>';

let catalog = [], prices = null, items = [], wish = new Set(), history = [], ui = { brand: 'all', sort: 'new', cat: 'sonny', q: '', tab: 'owned' }, figHist = {};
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
function toast(t) { const e = $('#toast'); e.textContent = t; if (e.showPopover) { if (e.matches(':popover-open')) e.hidePopover(); e.showPopover(); void e.offsetWidth; } e.classList.add('on'); clearTimeout(toastTimer); toastTimer = setTimeout(() => e.classList.remove('on'), 2800); } // a popover, so it is not hidden behind an open figure
const pic = (src, own) => (src ? `<img src="${esc(src)}" alt="" loading="lazy" decoding="async"${own ? ' class="own"' : ''}>` : GHOST);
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
  const p = points.slice(-365); if (!p.length) return '';
  if (p.length < 2) return `<figure class="plot first"><svg viewBox="0 0 600 96" preserveAspectRatio="none" role="img" aria-label="${label}: ${usd(p[0].v)} today"><line x1="0" x2="600" y1="96" y2="96" stroke="var(--line)" vector-effect="non-scaling-stroke"/><line x1="0" x2="600" y1="44" y2="44" stroke="var(--series)" stroke-width="2" stroke-dasharray="2 7" stroke-linecap="round" vector-effect="non-scaling-stroke"/></svg><i></i><figcaption class="small soft">Your graph starts today at ${usd(p[0].v)}. Open the app on other days and the line grows.</figcaption></figure>`;
  const W = 600, H = 96, vs = p.map((x) => x.v), lo = Math.min(...vs), hi = Math.max(...vs), t0 = Date.parse(p[0].d), t1 = Date.parse(p.at(-1).d);
  const xy = p.map((x) => [((Date.parse(x.d) - t0) / (t1 - t0)) * W, hi === lo ? H / 2 : H - 8 - ((x.v - lo) / (hi - lo)) * (H - 24)]);
  return `<figure class="plot" data-points="${esc(JSON.stringify(p))}"><svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" role="img" aria-label="${label}: ${usd(p[0].v)} on ${p[0].d}, ${usd(p.at(-1).v)} on ${p.at(-1).d}">
  <line x1="0" x2="${W}" y1="${H}" y2="${H}" stroke="var(--line)" vector-effect="non-scaling-stroke"/>
  <polyline pathLength="1" points="${xy.map((q) => q.map((n) => n.toFixed(1)).join()).join(' ')}" fill="none" stroke="var(--series)" stroke-width="2" stroke-linejoin="round" stroke-linecap="round" vector-effect="non-scaling-stroke"/>
  <line class="hair" y1="0" y2="${H}" stroke="var(--soft)" vector-effect="non-scaling-stroke" visibility="hidden"/></svg><output hidden></output>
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
let lightsOff = false, no3d = false, figureShown = null;
function setTheme() {
  const dark = lightsOff && ui.cat === 'smiski' && ['', '#home'].includes(location.hash);
  document.body.dataset.theme = ui.cat; dark ? (document.body.dataset.dark = '') : delete document.body.dataset.dark;
  $('meta[name=theme-color]').content = dark ? '#08130c' : ui.cat === 'sonny' ? '#f9b3c0' : '#c5db82';
}
function setCat(c) { ui.cat = c; db.setKV('cat', c).catch(() => {}); setTheme(); }
// Keeps the 3D canvas in place so the figure can animate through the switch.
function flipHome() { const keep = $('#mascot'); home(); inkAlign(); if (keep && !no3d) $('#mascot').replaceWith(keep); entrance(); }
// Letters carry built-in space on their left that grows with size, so big and small lines look
// misaligned. This shifts each line by its own first letter so the ink starts on one edge.
function inkAlign() {
  const c = document.createElement('canvas'), g = c.getContext('2d', { willReadFrequently: true }), k = 4, pad = 20;
  c.width = 400; c.height = 480;
  for (const e of document.querySelectorAll('.logo, #view > h1, .say .line, .say p')) {
    // Draws the first letter and finds its first dark column. Browsers disagree on the built-in measurements.
    const f = getComputedStyle(e); g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, 400, 480); g.setTransform(k, 0, 0, k, pad, 0);
    g.font = `${f.fontWeight} ${f.fontSize} ${f.fontFamily}`; g.fillText(e.textContent[0], 0, 90);
    const d = g.getImageData(0, 0, 400, 480).data; let x = 0;
    scan: for (; x < 400; x++) for (let y = 0; y < 480; y++) if (d[(y * 400 + x) * 4 + 3] > 127) break scan;
    e.style.marginLeft = x < 400 ? `${((pad - x) / k).toFixed(2)}px` : '';
  }
}
addEventListener('resize', inkAlign);
function home() {
  const sonny = ui.cat === 'sonny', mine = items.filter((i) => brandOf(i) === ui.cat), all = catalog.filter((s) => s.brand === ui.cat).flatMap((s) => s.figs);
  const got = all.filter((f) => owned(f.id)).length, { total, count } = totalOf(mine, prices);
  const arrow = (d) => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${d}"/></svg>`;
  view.innerHTML = `${installNote()}<section class="home"><div class="say"><h1><span class="line">Your little</span> <span class="line word">${sonny ? 'angels' : 'hiders'}</span></h1><p>${got ? `${got} of ${all.length} ${BRAND[ui.cat]} figures found` : `${all.length} ${BRAND[ui.cat]} figures to find`}</p></div>
    <div class="stage3d"><div id="mascot" style="position:absolute;inset:0"></div><div class="arrows"><button data-flip aria-label="Show ${sonny ? 'Smiski' : 'Sonny Angel'}">${arrow('M19 12H5M11 6l-6 6 6 6')}</button><button data-flip aria-label="Show ${sonny ? 'Smiski' : 'Sonny Angel'}">${arrow('M5 12h14M13 6l6 6-6 6')}</button></div></div>
    ${count ? `<a class="nums" href="#collection"><b>${usd(total)}</b><span>${count} on your shelf</span><span class="more">See my graph ›</span></a>` : '<div class="nums"><span>Your shelf is empty.<br>Add your first one.</span></div>'}
    <div class="go">${sonny ? `<a class="pill" href="#scan"><i>${arrow('M4 8V6a2 2 0 0 1 2-2h2M16 4h2a2 2 0 0 1 2 2v2M20 16v2a2 2 0 0 1-2 2h-2M8 20H6a2 2 0 0 1-2-2v-2M9 12h6M12 9v6')}</i>Scan one</a>` : `<button class="pill" data-lights aria-pressed="${lightsOff}"><i>${arrow('M9 18h6M10 21h4M12 3a6 6 0 0 0-3.500 10.900c.600.500 1 1.200 1 2.100h5c0-.900.400-1.600 1-2.100A6 6 0 0 0 12 3z')}</i>${lightsOff ? 'Lights on' : 'Lights off'}</button>`}</div></section>`;
  roll($('.nums b'), ui.cat, total);
  if (no3d) $('#mascot').innerHTML = `<div class="hero" style="height:100%">${GHOST}</div>`;
  else figureShown = import('./mascot.js').then((m) => { const el = $('#mascot'); return el && m.show(el, ui.cat, lightsOff && !sonny); }).catch((e) => { console.error(e); no3d = true; const el = $('#mascot'); if (el) el.innerHTML = `<div class="hero" style="height:100%">${GHOST}</div>`; });
}

const installNote = () => (/iPhone|iPad/.test(navigator.userAgent) && !navigator.standalone
  ? `<div class="note"><p><b>Put this on your Home Screen first.</b> Tap Share, then Add to Home Screen, and open it from there. Figures saved here in Safari will not show up in the Home Screen app${account.available ? ' unless you sign in' : ''}.</p></div>` : '');

const ownWish = () => seg('tab', [['owned', 'Owned'], ['wish', 'Wishlist']], ui.tab);
function collection() {
  if (ui.tab === 'wish') return wishlist();
  const { total, priced, count, retail } = totalOf(items, prices), cost = costOf(items, prices);
  let list = items.filter((i) => ui.brand === 'all' || brandOf(i) === ui.brand);
  const worth = (i) => valueOf(i, prices)?.each ?? -1;
  list.sort({ new: (a, b) => b.added - a.added, value: (a, b) => worth(b) - worth(a), name: (a, b) => nameOf(a).localeCompare(nameOf(b)) }[ui.sort]);
  const due = !account.user() && items.length >= 5 && Date.now() - (ui.backup || 0) > 30 * 864e5;
  view.innerHTML = `${installNote()}<h1>My collection</h1>${ownWish()}` + (!items.length
    ? `<div class="empty">${GHOST}<p><b>No figures yet</b></p><p class="soft">Scan one, or tick off the ones you own in Sets.</p><div class="row"><a class="btn" href="#scan">Scan a figure</a><a class="btn alt" href="#sets">Browse sets</a></div></div>`
    : `<div class="chart"><h2>What it’s worth</h2><div class="worth" style="margin:2px 0 0"><div class="big">${usd(total)}</div><div class="small soft">${[priced < count ? `${count - priced} without a price yet` : '', retail ? `${retail === count ? 'Using' : `${retail} using`} store prices for a new box, not resale value` : '', priceNote()].filter(Boolean).join('. ')}</div></div>${plot(history, 'Collection value')}</div>
    <div class="tiles"><div><b>${count}</b><span>Figure${count === 1 ? '' : 's'}</span></div><div><b>${cost.paid == null ? 'Not set' : usd(cost.paid)}</b><span>Paid</span></div><div><b>${cost.gain == null ? 'Not set' : `${cost.gain < 0 ? '−' : '+'}${usd(Math.abs(cost.gain))}`}</b><span>Up or down</span></div></div>
    ${cost.known < count ? `<p class="small soft">${cost.known ? `Paid covers ${cost.known} of ${count} figures.` : 'Open a figure to add what you paid for it.'}</p>` : ''}
    ${due ? '<div class="note"><p>Want a spare copy of your collection? It’s optional. <a href="#settings"><b>See backup</b></a></p></div>' : ''}
    ${seg('brand', [['all', 'All'], ['smiski', 'Smiski'], ['sonny', 'Sonny Angel']], ui.brand)}
    <label><span class="sr">Sort by</span><select id="sort"><option value="new">Newest first</option><option value="value">Highest value</option><option value="name">Name</option></select></label>
    <div class="shelf">${list.map((i) => { const v = valueOf(i, prices), s = seriesOf.get(i.figId); return `<div class="cell"><button class="fig" data-item="${esc(i.id)}"><span class="pic">${cardPic(i)}</span>${i.qty > 1 ? `<span class="tag">×${i.qty}</span>` : ''}<b>${esc(nameOf(i))}</b><small>${v ? usd(v.each) : 'No price yet'}</small></button>${s ? `<a class="inset" href="#sets/${s.id}" aria-label="Open set: ${esc(s.name)}">${esc(s.name)}</a>` : ''}</div>`; }).join('')}${gaps(list.length)}</div>${list.length ? '' : '<p class="soft">None of these yet.</p>'}`);
  roll($('.big', view), 'all', total);
  if ($('#sort')) { $('#sort').value = ui.sort; $('#sort').onchange = (e) => { ui.sort = e.target.value; collection(); }; }
  wirePlots(view);
}

/* ---------- Series and wishlist ---------- */
const figCard = (f, extra = '') => `<button class="fig ${owned(f.id) ? '' : extra}" data-fig="${f.id}"><span class="pic">${cardPic(owned(f.id), f)}</span>${owned(f.id) ? '<span class="tag">✓<span class="sr"> owned</span></span>' : ''}<b>${esc(f.name)}</b>`;
function setsPage() {
  view.innerHTML = `<h1>Sets</h1>${seg('cat', [['smiski', 'Smiski'], ['sonny', 'Sonny Angel']], ui.cat)}<label><span class="sr">Search figures</span><input id="q" type="search" placeholder="Search figures or sets" value="${esc(ui.q)}"></label><div id="list"></div>`;
  $('#q').oninput = (e) => { ui.q = e.target.value; fill(); };
  function fill() {
    const q = plain(ui.q), mine = catalog.filter((s) => s.brand === ui.cat);
    if (q) {
      const hits = mine.flatMap((s) => s.figs.filter((f) => q.split(' ').every((w) => plain(`${f.name} ${s.name}`).includes(w))).map((f) => [f, s]));
      $('#list').innerHTML = hits.length ? `<div class="shelf">${hits.slice(0, 60).map(([f, s]) => figCard(f) + `<small>${esc(s.name)}</small></button>`).join('')}</div>` : `<p class="soft">Nothing matches. <button class="btn alt" data-custom>Add it by hand</button></p>`;
      return;
    }
    $('#list').innerHTML = `<div class="setgrid">${mine.map((s) => {
      const n = s.figs.filter((f) => owned(f.id)).length, worth = totalOf(items.filter((i) => seriesOf.get(i.figId) === s), prices).total;
      return `<button class="series" data-series="${s.id}"><span class="setpic">${s.pic ? `<img src="img/sets/${s.id}.webp" alt="" loading="lazy" decoding="async">` : GHOST}</span><b>${esc(s.name)}</b><small>${n === s.figs.length ? 'Complete' : `${n} of ${s.figs.length}`}${worth ? `, ${usd(worth)}` : ''}</small><span class="bar"><i style="width:${(n / s.figs.length) * 100}%"></i></span></button>`;
    }).join('')}</div>` + '<button class="btn alt wide" data-custom>Add a figure that isn’t listed</button>';
  }
  fill();
}
function seriesPage(id) {
  const s = catalog.find((x) => x.id === id); if (!s) return setsPage();
  view.innerHTML = `<a class="back" href="#sets">‹ All sets</a>${s.pic ? `<div class="setpic wide"><img src="img/sets/${s.id}.webp" alt=""></div>` : ''}<h1>${esc(s.name)}</h1><p class="soft">${s.figs.filter((f) => owned(f.id)).length} of ${s.figs.length} collected${s.figs.some((f) => !owned(f.id)) ? '. Faded ones are still missing. Tap one to add it.' : '. You have them all!'}</p><div class="shelf">${s.figs.map((f) => figCard(f, 'missing') + '</button>').join('')}${gaps(s.figs.length)}</div><p style="margin-top:26px"><a class="small" href="${esc(s.url)}" target="_blank" rel="noopener">See the official lineup</a></p>`;
}
function wishlist() {
  const l = [...wish].filter((id) => figOf.has(id));
  view.innerHTML = `<h1>My collection</h1>${ownWish()}${l.length ? `<div class="shelf">${l.map((id) => { const v = valueOf({ figId: id }, prices); return figCard(figOf.get(id)) + `<small>${v ? usd(v.each) : esc(seriesOf.get(id).name)}</small></button>`; }).join('')}</div>` : `<div class="empty">${GHOST}<p><b>Nothing wished for</b></p><p class="soft">Open any figure and tap Add to wishlist.</p><a class="btn" href="#sets">Browse sets</a></div>`}`;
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
sheet.addEventListener('cancel', (e) => { e.preventDefault(); close(); });
sheet.addEventListener('click', (e) => { if (e.target === sheet) close(); });
sheet.addEventListener('close', () => { sheet.innerHTML = ''; });
function priceBox(item, fig, s, have) {
  const hist = have ? figHist[item.id] || [] : [];
  const v = valueOf(item, prices), q = fig ? searchText(s, fig) : `${BRAND[item.brand]} ${item.name}`;
  const text = !v ? '<p>No price found yet. Check sold prices on eBay, then type a value below.</p>'
    : `<div class="n">${usd(v.each)}</div><p class="soft small">${{ mine: 'Your own value', figure: `Middle asking price of ${v.n} eBay listings (${usd(v.lo || 0)} to ${usd(v.hi || 0)}), ${checked()}.`, series: `No clear price for this one, so this is typical for its set on eBay, ${checked()}.`, retail: 'What a new blind box from this set costs at the official store. It is not a resale value, so check the listings below for rare ones.' }[v.from]}</p>`;
  return `<div class="price">${text}<a href="${ebayUrl(q, true)}" target="_blank" rel="noopener">eBay sold</a> <a href="${ebayUrl(q)}" target="_blank" rel="noopener">eBay for sale</a> <a href="https://www.mercari.com/search/?keyword=${encodeURIComponent(q)}" target="_blank" rel="noopener">Mercari</a>${have ? plot(hist, 'Price since added') || '<p class="small soft" style="margin:8px 0 0">Its price graph fills in each day you open the app.</p>' : ''}${have && v && item.paid != null ? `<p style="margin:10px 0 0"><b>${v.each < item.paid ? '−' : '+'}${usd(Math.abs(v.each - item.paid))}</b> <span class="soft">against the ${usd(item.paid)} you paid</span></p>` : ''}</div>`;
}
async function openSheet({ item, figId, photo, custom }) {
  item ??= figId && owned(figId);
  const have = !!item, fig = figOf.get(item?.figId || figId), s = fig && seriesOf.get(fig.id);
  const i = item || { id: crypto.randomUUID(), figId: fig?.id || null, name: '', brand: s?.brand || ui.cat, qty: 1, paid: null, value: null, date: today(), note: '', added: Date.now(), thumb: null };
  let shot = photo || null;
  let own = shot?.full || (have && ((await db.photo(i.id)) || i.thumb)) || null, stock = !!i.stock;
  const n = (v) => (v == null ? '' : v);
  sheet.innerHTML = `<div class="grip" id="grip" tabindex="-1"><i></i><button type="button" class="x" data-close aria-label="Close"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 7l10 10M17 7L7 17"/></svg></button></div><form class="in" method="dialog" novalidate>
    <div class="hero" id="hero"></div><div id="which"></div>
    ${fig ? `<h1 style="margin:0">${esc(fig.name)}</h1><p class="soft">${BRAND[s.brand]}, <a href="#sets/${s.id}" id="toset">${esc(s.name)}</a></p>` : `<h1>${have ? esc(i.name) : 'Add a figure'}</h1><label>Name<input name="name" maxlength="80" required value="${esc(i.name)}"></label><label>Type<select name="brand"><option value="smiski">Smiski</option><option value="sonny" ${i.brand === 'sonny' ? 'selected' : ''}>Sonny Angel</option></select></label>`}
    ${fig || have ? priceBox(i, fig, s, have) : ''}
    ${have && photo ? '<p><b>You already have this one.</b> Raise “How many” if this is a duplicate.</p>' : ''}
    <div class="row"><div class="field"><span id="qtyl">How many</span><div class="step"><button type="button" data-step="-1" aria-label="One less">−</button><input name="qty" type="text" inputmode="numeric" maxlength="2" aria-labelledby="qtyl" value="${i.qty}"><button type="button" data-step="1" aria-label="One more">+</button></div></div><label>I paid, each ($)<input name="paid" type="text" inputmode="decimal" placeholder="Optional" value="${n(i.paid)}"></label></div>
    <div class="row"><label>Got it on<input name="date" type="date" value="${esc(i.date)}"></label><label>My own value ($)<input name="value" type="text" inputmode="decimal" placeholder="Automatic" value="${n(i.value)}"></label></div>
    <label>Note<textarea name="note" rows="2" maxlength="500">${esc(i.note)}</textarea></label>
    <label class="btn alt wide" style="margin-bottom:10px"><span id="ownl"></span><input class="sr" type="file" accept="image/*" id="own"></label>
    <div class="row">${fig ? `<button type="button" class="btn alt" id="wish">${wish.has(fig.id) ? 'Remove from wishlist' : 'Add to wishlist'}</button>` : ''}${have ? '<button type="button" class="btn alt" id="del">Remove from shelf</button>' : ''}</div><div class="save"><button class="btn wide" id="save">${have ? 'Save changes' : 'Add to my shelf'}</button></div></form>`;
  wirePlots(sheet);
  sheet.classList.remove('out');
  sheet.style.transform = '';
  if (!sheet.open) sheet.showModal();
  const form = $('form', sheet);
  $('#grip').focus({ preventScroll: true }); sheet.scrollTop = 0; dragClose();
  const face = () => {
    const mine = own && !(stock && fig?.img);
    $('#hero').innerHTML = pic(mine ? own : fig?.img); $('#ownl').textContent = own ? 'Change my photo' : 'Add my own photo';
    $('#which').innerHTML = own && fig?.img ? seg('face', [['own', 'My photo'], ['stock', 'Official picture']], mine ? 'own' : 'stock') : '';
  };
  face();
  $('#which').onclick = (e) => { const b = e.target.closest('[data-face]'); if (b) { stock = b.dataset.face === 'stock'; face(); } };
  form.querySelectorAll('[data-step]').forEach((b) => { b.onclick = () => { const q = form.elements.qty; q.value = Math.min(99, Math.max(1, (parseInt(q.value, 10) || 1) + +b.dataset.step)); }; });
  $('#own').onchange = async (e) => { const f = e.target.files[0]; if (!f) return; try { shot = shrink(await loadImage(f)); own = shot.full; stock = false; face(); } catch { toast('That photo could not be opened'); } };
  form.onsubmit = async (e) => {
    e.preventDefault();
    const d = new FormData(form), bad = [];
    const money = (k) => { const t = String(d.get(k)).replace(/[$,\s]/g, ''); if (!t) return null; const v = +t; if (!Number.isFinite(v) || v < 0) bad.push(k); return Math.round(v * 100) / 100; };
    const next = { ...i, qty: Math.min(99, Math.max(1, Math.round(+d.get('qty')) || 1)), paid: money('paid'), value: money('value'), date: d.get('date') || '', note: d.get('note').trim(), stock };
    if (bad.length) return toast('Prices should be numbers, like 12.50');
    if (!fig) { next.name = d.get('name').trim(); next.brand = d.get('brand'); if (!next.name) return toast('Give it a name first'); }
    next.updated = Date.now();
    if (shot) { next.thumb = shot.thumb; next.photoAt = next.updated; }
    try { await db.put(next, shot?.full); } catch (err) { return toast(`Could not save: ${err.message}`); }
    items = [...items.filter((x) => x.id !== next.id), next];
    if (fig && !have && wish.delete(fig.id)) await saveWish();
    navigator.storage?.persist?.();
    await track(); push(); close(); const done = !have && s && s.figs.filter((f) => !f.secret).every((f) => owned(f.id)); if (!have) burst(done); toast(have ? 'Saved' : done ? `${s.name} complete!` : 'Added to your shelf'); if (location.hash === '#scan') location.hash = '#collection'; else render(true);
  };
  $('#toset')?.addEventListener('click', () => { if (location.hash === $('#toset').hash) close(); });
  $('#wish')?.addEventListener('click', async () => { wish.has(fig.id) ? wish.delete(fig.id) : wish.add(fig.id); await saveWish(); push(); $('#wish').textContent = wish.has(fig.id) ? 'Remove from wishlist' : 'Add to wishlist'; toast(wish.has(fig.id) ? 'Added to wishlist' : 'Removed from wishlist'); render(true); });
  $('#del')?.addEventListener('click', async () => { if (!confirm(`Remove ${nameOf(i)} from your shelf? Its photo and notes are deleted too.`)) return; await db.setKV('gone', { ...(await db.getKV('gone', {})), [i.id]: Date.now() }); await db.del(i.id); items = items.filter((x) => x.id !== i.id); await track(); push(); close(); toast('Removed'); render(true); });
}
const saveWish = async () => { await db.setKV('wishlist', [...wish]); await db.setKV('wishAt', Date.now()); };
let pushTimer, syncError = '';
const push = () => { if (account.user()) { clearTimeout(pushTimer); pushTimer = setTimeout(runSync, 1500); } };
async function runSync() {
  if (!account.user()) return;
  try { const changed = await account.sync(); syncError = ''; if (changed) { await loadMine(); if (items.length) await track(); if (!sheet.open && !$('#stage') && !$('#hits') && !view.contains(document.activeElement)) render(true); } } catch (e) { syncError = e.message; if (e.code === 'NEEDS_CODE' && $('#syncstate')) settings(); }
  const st = $('#syncstate'); if (st) st.textContent = syncText();
}
const syncText = () => syncError || (account.user()?.synced ? `Everything is saved to your account. Last synced ${new Date(account.user().synced).toLocaleString('en-US', { dateStyle: 'medium', timeStyle: 'short' })}.` : 'Saving to your account…');
async function track() {
  const d = today(), v = totalOf(items, prices).total;
  history = [...history.filter((h) => h.d !== d), { d, v }];
  await db.setKV('history', history);
  const next = {};
  for (const i of items) { const w = valueOf(i, prices), old = (figHist[i.id] || []).filter((h) => h.d !== d); next[i.id] = w ? [...old, { d, v: w.each }] : old; }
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
    <div class="note"><p>Smiski or Sonny Angel, it works out which. One figure at a time, facing you, in good light.</p><p class="small soft">Matching happens on your phone. The first scan downloads about 40 MB, so use Wi-Fi.</p></div>
    <div class="row"><label class="btn">Take a photo<input class="sr" type="file" accept="image/*" capture="environment" data-shot></label><label class="btn alt" style="background:var(--card)">Choose a photo<input class="sr" type="file" accept="image/*" data-shot></label></div>
    <p style="margin-top:20px"><a href="#sets">Pick from the list instead</a></p>`;
  view.querySelectorAll('[data-shot]').forEach((el) => { el.onchange = async () => { const f = el.files[0]; if (!f) return; try { crop(await loadImage(f)); } catch { toast('That photo could not be opened'); } }; });
}
function crop(img) {
  const ratio = 0.8;
  view.innerHTML = `<h1>Fit the figure in the frame</h1><div class="stage" id="stage"><canvas></canvas></div>
    <label style="margin-top:12px">Zoom<input type="range" id="zoom" min="0" max="100" value="0"></label>
    <div class="row"><button class="btn alt" style="background:var(--card)" id="back">Different photo</button><button class="btn" id="go">Find it</button></div><p id="stat" class="soft" role="status" style="margin-top:12px"></p>`;
  inkAlign(); warm();
  const stage = $('#stage'), cv = $('canvas', stage), g = cv.getContext('2d'), dpr = Math.min(2, devicePixelRatio || 1);
  const W = stage.clientWidth, H = stage.clientHeight; cv.width = W * dpr; cv.height = H * dpr;
  const fh = Math.min(H - 36, (W - 36) / ratio), fw = fh * ratio, fx = (W - fw) / 2, fy = (H - fh) / 2;
  const iw = img.naturalWidth, ih = img.naturalHeight, min = Math.min(fw / iw, fh / ih), max = min * 12;
  let k = Math.max(fw / iw, fh / ih), x = W / 2 - (iw * k) / 2, y = H / 2 - (ih * k) / 2;
  const zoomTo = (n, cx = W / 2, cy = H / 2) => { n = Math.min(max, Math.max(min, n)); x = cx - ((cx - x) / k) * n; y = cy - ((cy - y) / k) * n; k = n; draw(); };
  function draw() {
    x = Math.min(fx + fw - 30, Math.max(fx + 30 - iw * k, x)); y = Math.min(fy + fh - 30, Math.max(fy + 30 - ih * k, y));
    g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, W, H); g.drawImage(img, x, y, iw * k, ih * k);
    g.fillStyle = 'rgba(11,18,32,.55)'; g.beginPath(); g.rect(0, 0, W, H); g.roundRect(fx, fy, fw, fh, 22); g.fill('evenodd');
    g.strokeStyle = '#fff'; g.lineWidth = 3; g.beginPath(); g.roundRect(fx, fy, fw, fh, 22); g.stroke();
    $('#zoom').value = (Math.log(k / min) / Math.log(max / min)) * 100;
  }
  draw();
  $('#zoom').oninput = (e) => zoomTo(min * (max / min) ** (e.target.value / 100));
  const pts = new Map(); let gap = 0;
  stage.onpointerdown = (e) => { stage.setPointerCapture(e.pointerId); pts.set(e.pointerId, [e.clientX, e.clientY]); gap = 0; };
  stage.onpointerup = stage.onpointercancel = (e) => { pts.delete(e.pointerId); gap = 0; };
  stage.onpointermove = (e) => {
    const o = pts.get(e.pointerId); if (!o) return;
    if (pts.size === 1) { x += e.clientX - o[0]; y += e.clientY - o[1]; }
    pts.set(e.pointerId, [e.clientX, e.clientY]);
    if (pts.size === 2) { const [a, b] = [...pts.values()], r = stage.getBoundingClientRect(), d = Math.hypot(a[0] - b[0], a[1] - b[1]); if (gap) zoomTo(k * (d / gap), (a[0] + b[0]) / 2 - r.left, (a[1] + b[1]) / 2 - r.top); gap = d; }
    draw();
  };
  stage.onwheel = (e) => { e.preventDefault(); const r = stage.getBoundingClientRect(); zoomTo(k * Math.exp(-e.deltaY / 400), e.clientX - r.left, e.clientY - r.top); };
  $('#back').onclick = scan;
  $('#go').onclick = async () => {
    const c = document.createElement('canvas'), out = Math.min(1100, fh / k), q = out / fh; c.width = Math.round(fw * q); c.height = Math.round(out);
    const cg = c.getContext('2d'); cg.fillStyle = '#fff'; cg.fillRect(0, 0, c.width, c.height); cg.drawImage(img, (x - fx) * q, (y - fy) * q, iw * k * q, ih * k * q);
    $('#go').disabled = true; stage.classList.add('looking'); const stat = $('#stat'); stat.textContent = 'Looking for a match…';
    try {
      const scores = await match(c, (p) => { if (stat.isConnected) stat.textContent = p < 1 ? `Getting the scanner ready, ${Math.round(p * 100)}%. This only happens once.` : 'Looking for a match…'; });
      if (stat.isConnected) results(c, scores);
    } catch (e) { console.error(e); if (stat.isConnected) { stat.textContent = 'The scanner could not load. Check your connection and try again, or pick from the Sets list.'; $('#go').disabled = false; stage.classList.remove('looking'); } }
  };
}
function results(canvas, scores) {
  scores = scores.filter(([id]) => figOf.has(id));
  const shot = shrink(canvas), here = [...new Set(scores.map(([id]) => seriesOf.get(id)))].sort((a, b) => a.name.localeCompare(b.name, 'en', { numeric: true }));
  setCat(seriesOf.get(scores[0][0]).brand);
  const group = (b) => `<optgroup label="${BRAND[b]}">${here.filter((s) => s.brand === b).map((s) => `<option value="${s.id}">${esc(s.name)}</option>`).join('')}</optgroup>`;
  view.innerHTML = `<div style="display:flex;gap:14px;align-items:center;margin-bottom:14px"><img src="${shot.thumb}" alt="Your photo" style="height:104px;border-radius:16px"><h1 style="margin:0">Is this it?</h1></div>
    <div id="hits"></div><label style="margin-top:26px">Not here? Pick the set<select id="only"><option value="">Any set</option>${group('smiski')}${group('sonny')}</select></label><p style="margin-top:26px" class="row"><button class="btn alt" style="background:var(--card)" id="again">Scan again</button><a class="btn alt" style="background:var(--card)" href="#sets">Search by name</a></p>`;
  const card = ([id]) => figCard(figOf.get(id)) + `<small>${esc(seriesOf.get(id).name)}</small></button>`;
  const fill = (only) => { const [best, ...rest] = scores.filter(([id]) => !only || id.startsWith(only + '--')).slice(0, 10); $('#hits').innerHTML = `<div class="best">${card(best)}</div>${rest.length ? `<h2>Or one of these</h2><div class="shelf pics">${rest.map(card).join('')}</div>` : ''}`; };
  fill(''); entrance(); $('#only').onchange = (e) => { fill(e.target.value); entrance(); }; $('#again').onclick = scan;
  $('#hits').onclick = (e) => { const b = e.target.closest('[data-fig]'); if (b) { e.stopPropagation(); openSheet({ figId: b.dataset.fig, photo: shot }); } };
  scrollTo(0, 0);
}

/* ---------- Settings ---------- */
let authMode = 'in', codeList = null;
const showCode = (c) => `${c.slice(0, 4)}-${c.slice(4)}`;
const codeField = '<label>Access code<input name="code" autocomplete="off" autocapitalize="characters" autocorrect="off" spellcheck="false" maxlength="12" placeholder="ABCD-2345"></label>';
function accountCard() {
  if (!account.available) return '';
  const u = account.user(), box = (inner) => `<div class="note"><h2 style="margin-top:0">Account${u ? '' : ' (optional)'}</h2>${inner}</div>`;
  if (u && !u.member && u.member !== undefined) return box(`<p><b>${esc(u.email)}</b></p><p>This account needs an access code before it can save online. Ask whoever runs this Shelfie for one. Your collection is still saved on this phone.</p><form id="auth" novalidate>${codeField}<p class="err" id="autherr" role="alert"></p><button class="btn wide">Use code</button></form><button class="btn alt wide" id="leave" style="margin-top:10px">Sign out</button>`);
  if (u) return box(`<p><b>${esc(u.email)}</b></p><p class="soft small" id="syncstate" role="status">${esc(syncText())}</p><div class="row"><button class="btn alt" id="syncnow">Sync now</button><button class="btn alt" id="leave">Sign out</button></div>`) + '<div id="codes"></div>';
  const up = authMode === 'up';
  return box(`<p>${up ? 'New accounts need an access code. Ask whoever runs this Shelfie for one.' : 'You don’t need one. Your collection saves on this phone by itself. With an account it’s also stored online, so you can open it on another device.'}</p>
    <form id="auth" novalidate>${up ? codeField : ''}<label>Email<input name="email" type="email" inputmode="email" autocomplete="username" autocapitalize="none" autocorrect="off" spellcheck="false"></label><label>Password${up ? ' (8 characters or more)' : ''}<input name="password" type="password" autocomplete="${up ? 'new-password' : 'current-password'}"></label><p class="err" id="autherr" role="alert"></p>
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
      if (!u && (!val('email') || !f.elements.password.value)) return say('Type your email and a password first.');
      b.disabled = true; b.classList.add('busy'); b.textContent = u ? 'Checking code…' : up ? 'Creating account…' : 'Signing in…'; say('');
      try {
        await (u ? account.claim(val('code')) : up ? account.signUp(val('email'), f.elements.password.value, val('code')) : account.signIn(val('email'), f.elements.password.value));
        toast(u ? 'You’re in' : up ? 'Account created' : 'Signed in'); authMode = 'in'; document.activeElement?.blur(); syncError = ''; settings(); await runSync(); if (location.hash === '#settings') settings();
      } catch (err) { if (!f.isConnected) return; if (!u && account.user()) { settings(); return say(err.message); } say(err.message); b.disabled = false; b.classList.remove('busy'); b.textContent = label; }
    };
    $('#mode')?.addEventListener('click', () => { const email = f.elements.email.value; authMode = authMode === 'up' ? 'in' : 'up'; settings(); $('#auth').elements.email.value = email; });
    $('#forgot')?.addEventListener('click', async () => { const email = f.elements.email.value.trim(); if (!email) return say('Type your email above first.'); say('Sending…'); try { await account.reset(email); say('If that email has an account, a reset link is on its way.'); } catch (err) { say(err.message); } });
  }
  $('#syncnow')?.addEventListener('click', async () => { $('#syncstate').textContent = 'Syncing…'; await runSync(); });
  $('#leave')?.addEventListener('click', async () => {
    if (!confirm(account.user().member === false ? 'Sign out? Your collection stays on this phone.' : 'Sign out? Your collection stays in your account and is removed from this device.')) return;
    try { await account.signOut(); codeList = null; await loadMine(); toast('Signed out'); settings(); } catch (err) { const e = $('#syncstate') || $('#autherr'); e.textContent = `Not signed out, so nothing is lost. ${err.message}`; }
  });
  if (account.user()?.member) codesCard();
}
// Only shows for the owner's account: the database refuses the list to everyone else.
async function codesCard() {
  const draw = () => {
    const el = $('#codes'); if (!el || !codeList) return;
    el.innerHTML = `<div class="note"><h2 style="margin-top:0">Access codes</h2><p>Only people with a code can make an account. Each code works once.</p>
      <form id="mkcode" class="inline"><label>Who is it for?<input name="name" maxlength="60" autocomplete="off" placeholder="Name"></label><button class="btn">Make code</button></form><p class="err" id="codeerr" role="alert"></p>
      <ul class="codes">${codeList.filter((c) => !c.owner).map((c) => `<li><span><b>${esc(c.name || 'No name')}</b><small>${c.uid ? 'Using it' : showCode(c.code)}</small></span>${c.uid ? '' : `<button class="btn alt" data-share="${esc(c.code)}">Share</button>`}<button class="btn alt" data-revoke="${esc(c.code)}">${c.uid ? 'Remove' : 'Delete'}</button></li>`).join('')}</ul></div>`;
    const oops = (e) => { $('#codeerr').textContent = e.message; };
    $('#mkcode').onsubmit = async (e) => {
      e.preventDefault(); const name = e.target.elements.name.value.trim(), b = $('button', e.target); if (!name) { $('#codeerr').textContent = 'Type a name so you know whose it is.'; return; }
      b.disabled = true; try { await account.newCode(name); document.activeElement?.blur(); codeList = await account.codes(); draw(); toast('Code made'); } catch (err) { b.disabled = false; oops(err); }
    };
    el.querySelectorAll('[data-share]').forEach((b) => { b.onclick = async () => {
      const text = `Your Shelfie access code is ${showCode(b.dataset.share)}. Open ${location.origin}${location.pathname}, then Settings > Create an account with a code.`;
      try { if (navigator.share) await navigator.share({ text }); else { await navigator.clipboard.writeText(text); toast('Copied'); } } catch (e) { if (e.name !== 'AbortError') oops(new Error('Could not share it. Copy the code by hand.')); }
    }; });
    el.querySelectorAll('[data-revoke]').forEach((b) => { b.onclick = async () => {
      const c = codeList.find((x) => x.code === b.dataset.revoke);
      if (!confirm(c.uid ? `Remove ${c.name}? They can’t save online any more. What’s on their phone stays there.` : `Delete the code for ${c.name}?`)) return;
      b.disabled = true; try { await account.revoke(c); codeList = await account.codes(); draw(); toast(c.uid ? 'Removed' : 'Code deleted'); } catch (err) { b.disabled = false; oops(err); }
    }; });
  };
  draw();
  try { codeList = await account.codes(); if (!$('#codes')?.contains(document.activeElement)) draw(); } catch { /* offline: the card shows next time */ }
}
function settings() {
  view.innerHTML = `<h1>Settings</h1>${accountCard()}<div class="note"><h2 style="margin-top:0">Backup (optional)</h2><p>${account.user() ? 'You don’t need this. Your account already keeps a copy online, and this just makes a spare file.' : 'You don’t need this day to day. Everything saves on this phone by itself. A backup is a spare copy you can keep in Files or iCloud Drive, or use to move to a new phone.'}</p><div class="row"><button class="btn" id="out">Back up</button><label class="btn alt">Restore<input class="sr" id="in" type="file" accept=".json,application/json"></label></div><p class="small soft" style="margin-top:10px">${ui.backup ? `Last backup ${new Date(ui.backup).toLocaleDateString()}` : ''}</p></div>
  <div class="note"><h2 style="margin-top:0">Prices</h2><p>${prices?.updated ? `${priceNote()}, for ${Object.keys(prices.figs).length} figures.` : 'Automatic eBay prices are not switched on yet. Until then, sets still sold at the official stores use its price for a new box. For anything else, open the figure to check listings and type in a value.'}</p><p class="small soft">Automatic prices are what sellers are asking on eBay, not what figures sold for, and shipping is not included. Not affiliated with or endorsed by eBay.</p></div>
  <div class="note"><h2 style="margin-top:0">About</h2><p class="small soft">A fan-made tracker. Figure names and pictures come from the official Smiski and Sonny Angel websites and belong to Dreams Inc. ${account.available ? 'Scans never leave your device. Your collection only leaves it if you sign in.' : 'Nothing you save or scan leaves your device.'}</p><p><b>Made for Amanda He</b></p></div>`;
  wireAccount();
  $('#out').onclick = async () => {
    try {
      const file = new File([JSON.stringify(await db.dump())], `shelfie-backup-${today()}.json`, { type: 'application/json' });
      if (/iPhone|iPad|Android/.test(navigator.userAgent) && navigator.canShare?.({ files: [file] })) await navigator.share({ files: [file] });
      else { const a = document.createElement('a'); a.href = URL.createObjectURL(file); a.download = file.name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1e4); }
      ui.backup = Date.now(); await db.setKV('backup', ui.backup); toast('Backup made'); settings();
    } catch (e) { if (e.name !== 'AbortError') toast(`Backup failed: ${e.message}`); }
  };
  $('#in').onchange = async (e) => { const f = e.target.files[0]; if (!f) return; try { const n = await db.restore(JSON.parse(await f.text())); await loadMine(); await track(); push(); toast(`Restored ${n} figure${n === 1 ? '' : 's'}`); settings(); } catch (err) { toast(err instanceof SyntaxError ? 'That file is not a Shelfie backup.' : err.message); } };
}

/* ---------- Start ---------- */
document.addEventListener('click', (e) => {
  const b = e.target.closest('button'); if (!b) return; const d = b.dataset;
  if ('close' in d) close();
  else if (d.item) openSheet({ item: items.find((i) => i.id === d.item) });
  else if (d.fig) openSheet({ figId: d.fig });
  else if (d.series) location.hash = `#sets/${d.series}`;
  else if ('custom' in d) openSheet({ custom: true });
  else if (d.brand) { ui.brand = d.brand; collection(); }
  else if (d.tab) { ui.tab = d.tab; collection(); }
  else if (d.cat) { setCat(d.cat); render(true); }
  else if ('flip' in d) { lightsOff = false; setCat(ui.cat === 'sonny' ? 'smiski' : 'sonny'); flipHome(); }
  else if ('lights' in d) { lightsOff = !lightsOff; setTheme(); const keep = $('#mascot'); home(); inkAlign(); if (keep && !no3d) $('#mascot').replaceWith(keep); $('[data-lights]').focus(); }
});
function render(stay) {
  const [tab, id] = (location.hash.slice(1) || 'home').split('/');
  setTheme();
  ({ home, collection, sets: () => (id ? seriesPage(id) : setsPage()), scan, settings }[tab] || home)();
  document.querySelectorAll('#tabs a').forEach((a) => { a.getAttribute('href') === `#${tab}` ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current'); });
  inkAlign();
  if (stay !== true) { scrollTo(0, 0); entrance(); } else view.classList.remove('enter');
}
const ORDER = ['home', 'collection', 'scan', 'sets', 'settings']; let at = 0;
function go() {
  const [tab, id] = (location.hash.slice(1) || 'home').split('/'), n = ORDER.indexOf(tab) + (id ? 0.5 : 0), back = n < at; at = n;
  if (!document.startViewTransition || calm.matches) return render();
  document.documentElement.dataset.dir = back ? 'back' : 'on';
  const v = document.startViewTransition(() => render());
  v.ready.catch(() => {}); v.finished.catch(() => {}); // a quick second tap skips the first animation
}
async function loadMine() {
  items = await db.all(); wish = new Set(await db.getKV('wishlist', [])); history = await db.getKV('history', []); ui.backup = await db.getKV('backup', 0); figHist = await db.getKV('figHist', {}); ui.cat = (await db.getKV('cat', ui.cat)) === 'smiski' ? 'smiski' : 'sonny';
}
// The opening animation stays up for a moment, then until the home figure is ready, but never long.
async function curtain() {
  const wait = (ms) => new Promise((ok) => setTimeout(ok, Math.max(0, ms))), el = $('#splash'); if (!el) return;
  await Promise.all([wait((calm.matches ? 300 : 1500) - performance.now()), Promise.race([figureShown, wait(2500)])]);
  el.classList.add('off'); entrance(); setTimeout(() => el.remove(), 500);
}
// While typing, the tab bar would sit on top of the form, so it steps aside.
if (matchMedia('(pointer:coarse)').matches) {
  const types = (e) => e.target.matches?.('textarea, input:not([type=file]):not([type=range]):not([type=date])');
  document.addEventListener('focusin', (e) => { if (types(e)) document.body.classList.add('typing'); });
  document.addEventListener('focusout', (e) => { if (types(e)) document.body.classList.remove('typing'); });
}
async function boot() {
  // Another site showing Shelfie inside its own page could trick someone into tapping things.
  if (window.top !== window.self) { document.body.innerHTML = '<main><h1>Open Shelfie on its own page</h1></main>'; return; }
  try {
    [catalog, prices] = await Promise.all([fetch('data/catalog.json').then((r) => r.json()).then((c) => c.series), fetch('data/prices.json').then((r) => (r.ok ? r.json() : null)).catch(() => null)]);
    for (const s of catalog) for (const f of s.figs) { if (f.cut) f.img = `img/figs/${f.id}.webp`; seriesOf.set(f.id, s); figOf.set(f.id, f); }
    await account.load(); await loadMine();
    if (items.length) await track();
    render(); runSync();
    document.addEventListener('visibilitychange', () => { if (!document.hidden) runSync(); }); addEventListener('online', runSync);
    at = Math.max(0, ORDER.indexOf((location.hash.slice(1) || 'home').split('/')[0]));
    addEventListener('hashchange', () => { close(); go(); });
  } catch (e) { console.error(e); view.innerHTML = `<h1>Shelfie could not open</h1><p>${esc(e.message)}. Check your connection, then reopen the app. If you are in a private tab, use a normal one.</p>`; }
  curtain();
  const sw = navigator.serviceWorker; if (!sw) return;
  // When a new version takes over, reload once, but never in the middle of a scan or an edit.
  if (sw.controller) sw.addEventListener('controllerchange', () => { const t = setInterval(() => { if (sheet.open || $('#stage') || $('#hits') || view.contains(document.activeElement)) return; clearInterval(t); location.reload(); }, 400); }, { once: true });
  const reg = await sw.register('sw.js', { updateViaCache: 'none' }).catch(() => null);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) reg?.update().catch(() => {}); });
}
boot();
