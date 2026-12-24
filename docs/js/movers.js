// Which figures went up or down in price the most. Works from the price history every figure already keeps.
import { valueOf } from './pricing.js';

const LEAST = 0.5, SHARE = 0.03, WILD = 3;
// Compares today's price with the one from `days` ago, or with the first one noted if the figure is newer than that.
// Only a figure's own eBay price counts. A custom value, a price for the whole set or a store price says nothing about how it moved.
export function movers(items, hist, prices, today, days) {
  const from = new Date(Date.parse(today) - days * 864e5).toISOString().slice(0, 10), out = new Map(); let known = false;
  for (const i of items) {
    const v = valueOf(i, prices), l = hist[i.id] || [], was = l.findLast((h) => h.d <= from) || l[0]; if (v?.from !== 'figure' || !was || was.d >= today || out.has(i.figId)) continue; known = true;
    const diff = Math.round((v.each - was.v) * 100) / 100, set = i.figId.split('--')[0];
    if (Math.abs(diff) < LEAST || Math.abs(diff) < was.v * SHARE || was.v === prices.retail?.[set]) continue;
    if (v.each > was.v * WILD || v.each * WILD < was.v) continue; // that is a price that came from somewhere else before, not one that moved
    out.set(i.figId, { i, was: was.v, now: v.each, diff });
  }
  const all = [...out.values()].sort((a, b) => Math.abs(b.diff) - Math.abs(a.diff));
  return { known, up: all.filter((m) => m.diff > 0).slice(0, 3), down: all.filter((m) => m.diff < 0).slice(0, 3) };
}
export function draw({ known, up, down }, days, { esc, usd, nameOf, picOf, seg }) {
  if (!known) return '';
  const side = (name, l) => (l.length ? `<div><h3>${name}</h3>${l.map(({ i, was, now, diff }) => `<button type="button" data-item="${esc(i.id)}">${picOf(i)}<span><b>${esc(nameOf(i))}</b><small><i class="${diff > 0 ? 'gain' : 'drops'}" aria-hidden="true"></i><span class="sr">${diff > 0 ? 'Up' : 'Down'} </span>${usd(Math.abs(diff))}</small><small>now ${usd(now)}<span class="sr">, was ${usd(was)}</span></small></span></button>`).join('')}</div>` : '');
  return `<section class="note movers"><h2>Biggest movers</h2>${seg('span', [['7', 'This week'], ['30', 'This month']], String(days))}${up.length || down.length ? `<div class="sides">${side('Went up', up)}${side('Went down', down)}</div>` : `<p class="soft small">No big price changes this ${days > 7 ? 'month' : 'week'}.</p>`}<p class="soft small">${up.length || down.length ? `Compared with ${days > 7 ? '30 days' : 'a week'} ago, or the day you added it. ` : ''}Prices are estimates from eBay asking prices.</p></section>`;
}
