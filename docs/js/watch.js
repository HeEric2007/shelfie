// Watching the price of something on the wishlist. When its estimate drops far enough, the home page says so.
import * as records from './records.js';
import { app, on } from './friends/core.js';
import { ebayUrl, searchText, valueOf } from './pricing.js';

const now = (id) => { const v = valueOf({ figId: id }, app.prices); return v?.from === 'figure' ? v.each : null; };
const active = () => records.list('watch').filter((w) => app.wish.has(w.id) && app.figOf.has(w.id) && !app.owned(w.id));
export const note = (id) => { const w = app.wish.has(id) && records.get('watch', id); return w ? `Watching for ${app.usd(w.p)}` : ''; };
// Taking something off the wishlist, or getting it, stops the watching.
export async function tidy() { for (const w of records.list('watch')) if (app.owned(w.id) || !app.wish.has(w.id)) await records.drop('watch', w.id); }
// Closing the message keeps it closed until the price goes back up and drops again.
export async function check() { for (const w of active()) { const p = now(w.id); if (w.s !== null && p !== null && p > w.p) await records.set('watch', w.id, { p: w.p, s: null }); } }

export const sheet = (id) => (app.wish.has(id) && !app.owned(id) ? `<div id="watch" class="watch">${inner(id)}</div>` : '');
function inner(id) {
  const p = now(id), w = records.get('watch', id);
  if (w) return `<p><b>Watching for ${app.usd(w.p)} or less.</b> ${p === null ? 'There’s no eBay price for it right now.' : `It’s about ${app.usd(p)} now.`} You’ll see it on the home page when it gets there.</p><button type="button" class="btn alt wide" id="unwatch">Stop watching</button>`;
  if (p === null) return '<p class="soft small">Once this figure has an eBay price of its own, you can watch it here.</p>';
  return `<div class="inline"><label>Tell me at or under ($)<input id="target" type="text" inputmode="decimal" autocomplete="off" placeholder="Like ${Math.max(1, Math.floor(p * 0.85))}"></label><button type="button" class="btn" id="dowatch">Watch price</button></div><p class="soft small">Shelfie checks eBay prices every few hours and tells you the next time you open it.</p>`;
}
export function wire(root, id) {
  const box = root.querySelector('#watch'); if (!box) return; const again = () => { box.innerHTML = inner(id); wire(root, id); };
  const input = box.querySelector('#target'); if (input) input.onkeydown = (e) => { if (e.key === 'Enter') { e.preventDefault(); box.querySelector('#dowatch').click(); } };
  on(box, '#dowatch', async () => {
    const p = app.money(input.value), is = now(id); if (!p) throw new Error('Type a price first, like 12.50'); if (p >= is) throw new Error(`It’s already about ${app.usd(is)}. Pick a lower price.`);
    await records.set('watch', id, { p, s: null }); document.activeElement?.blur(); again(); app.toast(`Watching for ${app.usd(p)}`); app.render(true);
  });
  on(box, '#unwatch', async () => { await records.drop('watch', id); again(); app.toast('Not watching anymore'); app.render(true); });
}

const hits = () => active().map((w) => ({ ...w, is: now(w.id) })).filter((w) => w.is !== null && w.is <= w.p && w.s === null).sort((a, b) => a.is / a.p - b.is / b.p);
export function card() {
  const l = hits(); if (!l.length) return '';
  return `<section class="note dropped" aria-label="Price drops"><div class="top2"><h2>${l.length > 1 ? `${l.length} price drops` : 'Price drop'}</h2><button type="button" class="link" id="seendrops">Got it</button></div>${l.slice(0, 3).map((w) => { const f = app.figOf.get(w.id), s = app.seriesOf.get(w.id); return `<div class="row2"><button type="button" data-fig="${w.id}">${app.pic(f.img)}<span><b>${app.esc(f.name)}</b><small>About ${app.usd(w.is)} now. You wanted ${app.usd(w.p)} or less.</small></span></button><a class="btn alt" href="${ebayUrl(searchText(s, f))}" target="_blank" rel="noopener">Look</a></div>`; }).join('')}${l.length > 3 ? `<p class="soft small">And ${l.length - 3} more on your <a href="#collection" id="towish">wishlist</a>.</p>` : ''}</section>`;
}
export function wireCard(root) {
  on(root, '#seendrops', async () => { for (const w of hits()) await records.set('watch', w.id, { p: w.p, s: w.is }); app.render(true); });
  const a = root.querySelector('#towish'); if (a) a.onclick = () => app.tab('wish');
}
