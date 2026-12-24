// For standing in front of the shelf in a shop: which of a set you're missing, the chance of a new one, and whether a box is worth it.
import * as db from './db.js';
import { ebayUrl, plain, searchText, valueOf } from './pricing.js';
import { blind, odds } from './odds.js';
import * as pulls from './pulls.js';
import * as wanted from './wanted.js';
import { app, on, first, friendList } from './friends/core.js';

const CALL = { yes: 'Worth it', maybe: 'Toss-up', no: 'Nah' }, prices = new Map(); let brand = '', find = '';
const pct = (x) => `${Math.round(x * 100)}%`, many = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;
export const button = (s) => `<a class="btn alt wide" href="#store/${s.id}" style="margin:0 0 6px">Should I buy a box?</a>`;
export const entry = () => '<a class="btn alt wide" href="#store" style="margin-bottom:14px">I’m at the store</a>';

export function page(view, id) { const s = id && app.catalog.find((x) => x.id === id); if (s) one(view, s); else all(view); }
function all(view) {
  brand ||= app.cat;
  view.innerHTML = `<a class="back" href="#sets">‹ Sets</a><h1>At the store</h1><p class="soft">Pick the set you’re looking at. You’ll see what you’re missing and if a box is worth it.</p>${pulls.link()}<div class="seg" role="group" aria-label="Brand">${[['smiski', 'Smiski'], ['sonny', 'Sonny Angel']].map(([k, n]) => `<button type="button" data-brand="${k}" aria-pressed="${brand === k}">${n}</button>`).join('')}</div>
    <div class="find"><label><span class="sr">Search sets</span><input id="shopq" type="search" placeholder="Name on the box" autocomplete="off" enterkeyhint="search" value="${app.esc(find)}"></label></div><div id="shoplist"></div>`;
  const out = view.querySelector('#shoplist'), q = view.querySelector('#shopq');
  const fill = () => {
    const words = plain(find).split(' ').filter(Boolean), l = app.catalog.filter((s) => s.brand === brand && words.every((w) => plain(`${s.name} ${s.year || ''} ${s.figs.map((f) => f.name).join(' ')}`).includes(w))).reverse(); // what is in shops now is mostly new
    out.innerHTML = l.length ? `<div class="setgrid">${l.map((s) => { const o = odds(s, look(s)); return `<button type="button" class="series" data-shop="${s.id}"><span class="setpic">${s.pic ? `<img src="${app.setPic(s)}" alt="" loading="lazy" decoding="async">` : ''}</span><b>${app.esc(s.name)}</b><small>${o.left.length ? `${o.left.length} of ${o.n} missing` : 'You have them all'}</small></button>`; }).join('')}</div>` : '<p class="soft">No set matches. Try one word from the box, or check the other brand.</p>';
  };
  q.oninput = () => { find = q.value; fill(); }; q.onkeydown = (e) => { if (e.key === 'Enter') q.blur(); };
  on(view, '[data-brand]', (b, d) => { brand = d.brand; view.querySelectorAll('[data-brand]').forEach((x) => x.setAttribute('aria-pressed', x.dataset.brand === brand)); fill(); });
  out.onclick = (e) => { const b = e.target.closest('[data-shop]'); if (b) { e.stopPropagation(); location.hash = `store/${b.dataset.shop}`; } };
  fill();
}
const typed = (s) => { const p = app.money(prices.get(s.id)); return Number.isNaN(p) ? null : p ?? app.prices?.retail?.[s.id] ?? null; };
const look = (s) => ({ owned: app.owned, wish: app.wish, prices: app.prices, price: typed(s) });
function says(s) {
  const o = odds(s, look(s)), p = typed(s), usd = app.usd, l = [];
  if (!blind(s)) return `<div class="note shop"><p><b>${o.left.length ? `You’re missing ${o.left.length} of ${o.n}` : 'You have them all'}</b></p><p class="soft small">This one isn’t a regular blind box, so there are no odds to show. Check the box to see which figure is inside.</p></div>`;
  if (!o.left.length) l.push(`You have all ${o.n} regular figures, so a box would almost surely be a duplicate.${o.secret ? ' Only the secret is left, and it’s very rare.' : ''}`);
  else {
    l.push(`${o.left.length === o.n ? `All ${o.n} regular figures` : `${o.left.length} of the ${o.n} regular figures`} would be new to you.`);
    if (o.wished.length) l.push(`${pct(o.want)} chance of one from your wishlist.`);
    if (o.usually && p !== null) l.push(`${o.deal > 0 ? 'Good price' : o.deal < 0 ? 'Pricey' : 'Fair price'}: these go for about ${usd(o.usually)} each on eBay.`);
    if (o.left.length <= 2 && o.n > 3) { const f = o.left[0], v = valueOf({ figId: f.id }, app.prices), eb = v && v.from === 'figure' ? ` for about ${usd(v.each)}` : ''; l.push(`It takes about ${Math.round(o.boxes)} boxes on average to get a new one${p ? `, or ${usd(o.boxes * p)}` : ''}. You could buy <a href="${ebayUrl(searchText(s, f))}" target="_blank" rel="noopener">${app.esc(f.name)} by itself</a>${eb} instead.`); }
  }
  return `<div class="note shop ${o.call}"><p class="verdict">${CALL[o.call]}</p>${o.left.length ? `<p><b>${pct(o.chance)}</b> chance of a new one</p><span class="along" aria-hidden="true"><i style="width:${o.chance * 100}%"></i></span>` : ''}${l.length > 1 ? `<ul>${l.map((x) => `<li>${x}</li>`).join('')}</ul>` : `<p style="margin-top:8px">${l[0]}</p>`}</div>`;
}
function one(view, s) {
  const { left } = odds(s, look(s)), secret = s.figs.filter((f) => f.secret && !app.owned(f.id)), miss = [...left.filter((f) => wanted.is(f.id)), ...left.filter((f) => app.wish.has(f.id) && !wanted.is(f.id)), ...left.filter((f) => !app.wish.has(f.id)), ...secret], got = s.figs.filter((f) => app.owned(f.id)), retail = app.prices?.retail?.[s.id];
  const pals = friendList().map((l) => ({ u: l.who, f: s.figs.filter((f) => (app.people.get(l.who)?.wish || []).includes(f.id)) })).filter((x) => x.f.length);
  const shelf = (l) => `<div class="shelf">${l.map((f) => `<button type="button" class="fig" data-fig="${f.id}"><span class="pic">${app.pic(f.img)}</span>${app.owned(f.id)?.qty > 1 ? `<span class="tag">×${app.owned(f.id).qty}</span>` : ''}<b>${app.esc(f.name)}</b>${wanted.note(f.id) || (app.wish.has(f.id) ? '<small>On your wishlist</small>' : '')}</button>`).join('')}${app.gaps(l.length)}</div>`;
  view.innerHTML = `<a class="back" href="#store">‹ At the store</a>${s.pic ? `<div class="setpic wide" style="aspect-ratio:16/5"><img src="${app.setPic(s)}" alt=""></div>` : ''}<h1>${app.esc(s.name)}</h1><div id="shopsays" aria-live="polite">${says(s)}</div>
    ${blind(s) ? `<label>Price in the store ($)<input id="shopp" type="text" inputmode="decimal" autocomplete="off" placeholder="${retail ? `Usually ${retail.toFixed(2)}` : 'Per box'}" value="${app.esc(prices.get(s.id) || '')}"></label>` : ''}<button type="button" class="btn wide" id="shopgot">I bought one</button>
    ${pals.length ? `<h2>Friends want these</h2><div class="note">${pals.map((x) => `<p><b>${app.esc(first(x.u))}</b> wants ${x.f.map((f) => `${app.esc(f.name)}${app.people.get(x.u).top?.includes(f.id) ? ' (most wanted)' : ''}`).join(', ')}</p>`).join('')}</div>` : ''}
    ${miss.length ? `<h2>You’re missing</h2>${shelf(miss)}` : ''}${got.length ? `<h2>You have</h2>${shelf(got)}` : ''}
    ${blind(s) ? '<p class="soft small" style="margin-top:22px">Odds count every regular figure as equally likely. Secrets are much rarer, so they aren’t counted.</p>' : ''}`;
  const p = view.querySelector('#shopp'); if (p) p.oninput = () => { prices.set(s.id, p.value); view.querySelector('#shopsays').innerHTML = says(s); };
  on(view, '#shopgot', () => bought(s));
}
// What was inside. A new one joins the shelf, and one you had becomes a duplicate.
export function bought(s) {
  const sheet = document.querySelector('#sheet'), $ = (q) => sheet.querySelector(q); let sel = ''; const p = app.money(prices.get(s.id));
  app.panel('What did you get?', `<p class="soft">Open the box, then tap the one inside.</p><div class="shelf pick">${s.figs.map((f) => `<button type="button" class="fig" data-one="${f.id}"><span class="pic">${app.pic(f.img)}</span><span class="tag"></span><b>${app.esc(f.name)}</b>${app.owned(f.id) ? '<small>You have it</small>' : ''}</button>`).join('')}${app.gaps(s.figs.length)}</div>
    <div class="row" style="margin-top:18px"><label>Purchase price ($)<input id="gotpaid" type="text" inputmode="decimal" autocomplete="off" placeholder="Optional" value="${p === null || Number.isNaN(p) ? '' : p.toFixed(2)}"></label><label>Date<input id="gotdate" type="hidden" data-date value="${app.today()}"></label></div><div class="save"><button type="button" class="btn wide" id="gotok"></button></div>`); const box = blind(s);
  $('.save').insertAdjacentHTML('beforebegin', `${box ? '<p class="soft small">This box is also saved in My pulls.</p><button type="button" class="btn alt wide" id="gotlog" hidden>It’s already on my shelf, just log it</button>' : ''}`);
  const draw = () => { sheet.querySelectorAll('[data-one]').forEach((b) => { const is = sel === b.dataset.one; b.setAttribute('aria-pressed', is); b.querySelector('.tag').textContent = is ? '✓' : ''; }); if (box) $('#gotlog').hidden = !sel || !app.owned(sel); $('#gotok').disabled = !sel; $('#gotok').textContent = !sel ? 'Pick the one you got' : app.owned(sel) ? 'Add as a duplicate' : 'Add to my collection'; };
  sheet.querySelectorAll('[data-one]').forEach((b) => { b.onclick = () => { sel = b.dataset.one; draw(); }; }); draw();
  const said = () => { const paid = app.money($('#gotpaid').value); if (Number.isNaN(paid)) throw new Error('Prices should be numbers, like 12.50'); return [paid, $('#gotdate').value || '']; };
  if (box) on(sheet, '#gotlog', async () => { const [paid, date] = said(); await pulls.add(sel, date, paid, null, null); app.close(); app.toast('Saved in My pulls'); app.render(true); });
  on(sheet, '#gotok', async () => {
    const [paid, date] = said(), id = sel, { chance } = odds(s, look(s)), had = app.owned(id), done = had ? [] : await app.bring([db.fresh({ figId: id, brand: s.brand, paid, date, updated: Date.now() })]); if (had) await app.another(had, paid); if (box) await pulls.add(id, date, paid, chance, !had);
    app.close(); if (!had) app.burst(!!done.length); app.toast(done.length ? `${s.name} complete!` : had ? `Now you have ${app.owned(id).qty}` : `${app.figOf.get(id).name} added`); app.render(true); if (had) app.doubled(app.owned(id), had.qty);
  });
}
