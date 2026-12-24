// Is this blind box worth it? Works out the chance of a new figure from what is on the shelf already.
import { valueOf } from './pricing.js';

const NOT_BLIND = new Set(['sa-new-year-card', 'sa-advent-calendar-2025']), PICKED = ['Artist', 'Gift', 'Master']; // you can see what you buy
export const blind = (s) => !PICKED.includes(s.kind) && !NOT_BLIND.has(s.id) && s.figs.filter((f) => !f.secret).length >= 3;
const cents = (n) => Math.round(n * 100) / 100;
// What they go for one at a time, from eBay only. A store price says nothing about that. Null unless most of the set has one.
export function usual(s, prices) {
  const all = s.figs.filter((f) => !f.secret), l = all.map((f) => valueOf({ figId: f.id }, prices)).filter((v) => v && v.from !== 'retail').map((v) => v.each);
  return l.length * 2 > all.length ? cents(l.reduce((a, b) => a + b, 0) / l.length) : null;
}
// Every regular figure counts as equally likely. A secret is far rarer, so it never makes a box look better than it is.
export function odds(s, { owned, wish, prices, price = null }) {
  const all = s.figs.filter((f) => !f.secret), left = all.filter((f) => !owned(f.id)), wished = left.filter((f) => wish.has(f.id)), n = all.length, chance = left.length / n, usually = usual(s, prices);
  let score = !left.length ? 0 : chance >= 0.5 ? 3 : chance >= 0.25 ? 2 : 1; const deal = price === null || !usually ? 0 : price <= usually * 0.8 ? 1 : price > usually * 1.15 ? -1 : 0;
  if (left.length) score = Math.min(3, Math.max(1, score + deal));
  return { n, left, wished, chance, want: wished.length / n, boxes: left.length ? n / left.length : null, usually, deal, call: ['no', 'no', 'maybe', 'yes'][score], secret: s.figs.some((f) => f.secret && !owned(f.id)) };
}
