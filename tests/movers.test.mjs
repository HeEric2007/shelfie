import test from 'node:test';
import assert from 'node:assert/strict';
import { movers } from '../docs/js/movers.js';

const fig = (id, more) => ({ id, figId: `sm-a--${id}`, qty: 1, value: null, ...more }), at = (d, v) => ({ d, v });
const prices = { figs: Object.fromEntries(Object.entries({ up: 20, down: 8, flat: 10.2, wild: 40, store: 12, mine: 30, fresh: 9 }).map(([k, p]) => [`sm-a--${k}`, { p }])), series: { 'sm-b': { p: 9 } }, retail: { 'sm-a': 7 } };

test('the biggest price moves, up and down', () => {
  const items = [fig('up'), fig('up2', { figId: 'sm-a--up' }), fig('down'), fig('flat'), fig('wild'), fig('store'), fig('mine', { value: 30 }), fig('fresh'), fig('set', { figId: 'sm-b--x' }), fig('gone')];
  const hist = { up: [at('2026-06-01', 15), at('2026-06-20', 16), at('2026-06-29', 19)], up2: [at('2026-06-01', 1)], down: [at('2026-06-28', 11)], flat: [at('2026-06-01', 10)], wild: [at('2026-06-01', 7.5)], store: [at('2026-06-01', 7)], mine: [at('2026-06-01', 10)], fresh: [at('2026-06-30', 9)], set: [at('2026-06-01', 4)], gone: [at('2026-06-01', 4)] };
  const week = movers(items, hist, prices, '2026-06-30', 7);
  assert.deepEqual(week.up.map((m) => [m.i.id, m.was, m.now, m.diff]), [['up', 16, 20, 4]]); // each figure once, and a custom value, store price or set price is no move
  assert.deepEqual(week.down.map((m) => [m.i.id, m.diff]), [['down', -3]]); // newer than a week, so since it was added
  assert.equal(movers(items, hist, prices, '2026-06-30', 30).up[0].diff, 5);
  assert.deepEqual(movers([fig('fresh')], hist, prices, '2026-06-30', 7), { known: false, up: [], down: [] }); // nothing to compare with yet
  assert.equal(movers([fig('flat')], hist, prices, '2026-06-30', 7).known, true);
  assert.equal(movers([fig('up')], {}, null, '2026-06-30', 7).known, false);
});
