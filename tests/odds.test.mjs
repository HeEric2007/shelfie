import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { blind, odds, usual } from '../docs/js/odds.js';

const set = (n, more) => ({ id: 'sm-a', kind: 'Regular', figs: [...Array.from({ length: n }, (_, i) => ({ id: `sm-a--${i}` })), { id: 'sm-a--secret', secret: 1 }], ...more });
const ask = (s, have, more) => odds(s, { owned: (id) => have.includes(+id.split('--')[1]), wish: new Set(), prices: null, ...more });
const at = (p, n = 6) => ({ figs: Object.fromEntries(Array.from({ length: n }, (_, i) => [`sm-a--${i}`, { p }])) });

test('the chance of a new one', () => {
  const s = set(6);
  assert.deepEqual([[], [0, 1, 2], [0, 1, 2, 3], [0, 1, 2, 3, 4], [0, 1, 2, 3, 4, 5]].map((l) => ask(s, l).call), ['yes', 'yes', 'maybe', 'no', 'no']);
  const o = ask(s, [0, 1, 2, 3], { wish: new Set(['sm-a--4', 'sm-a--0']) });
  assert.equal(o.n, 6); assert.equal(o.chance, 2 / 6); assert.equal(o.boxes, 3); assert.equal(o.want, 1 / 6); assert.equal(o.secret, true);
  assert.equal(ask(s, [0, 1, 2, 3, 4, 5]).boxes, null); // only the secret is left, which doesn't count
});
test('the price can tip it one step, never more', () => {
  const s = set(6), call = (have, price, prices = at(10)) => ask(s, have, { price, prices }).call;
  assert.equal(call([0, 1, 2, 3], 10), 'maybe'); assert.equal(call([0, 1, 2, 3], 7), 'yes'); assert.equal(call([0, 1, 2, 3], 14), 'no');
  assert.equal(call([], 100), 'maybe'); assert.equal(call([0, 1, 2, 3, 4, 5], 1), 'no'); // cheap, but still a duplicate
  assert.equal(call([0, 1, 2, 3], 14, at(10, 3)), 'maybe'); // too few of the set have a price to compare with
  assert.equal(usual(s, { retail: { 'sm-a': 9 } }), null);
});
test('only real blind boxes get odds', () => {
  const all = JSON.parse(fs.readFileSync(new URL('../docs/data/catalog.json', import.meta.url))).series;
  assert.equal(blind(set(6)), true); assert.equal(blind(set(2)), false); assert.equal(blind(set(6, { kind: 'Gift' })), false);
  for (const id of ['sa-new-year-card', 'sa-advent-calendar-2025', 'sa-lucky-galo']) assert.equal(blind(all.find((s) => s.id === id)), false, id);
  for (const id of ['sm-series-1', 'sa-kiss-kiss-2025', 'sm-hippers']) assert.equal(blind(all.find((s) => s.id === id)), true, id);
});
