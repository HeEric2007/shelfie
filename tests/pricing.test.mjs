import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { storePrices, knownSets } from '../tools/store-prices.mjs';
import { matches, summarize, valueOf, totalOf, costOf, searchText, rareWords, shortText } from '../docs/js/pricing.js';
const { series } = JSON.parse(readFileSync('docs/data/catalog.json'));
const S = (id) => series.find((s) => s.id === id);
const F = (s, n) => S(s).figs.find((f) => f.name === n);
const m = (t, s, n, u = false) => matches(t, S(s), F(s, n), u);

test('catalogue ids are unique and every figure has a name', () => {
  const ids = series.flatMap((s) => s.figs.map((f) => f.id));
  assert.equal(new Set(ids).size, ids.length);
  assert.ok(series.every((s) => s.figs.every((f) => f.name && !/^Design/.test(f.name))));
});
test('fingerprints line up with the catalogue', () => {
  const fp = JSON.parse(readFileSync('docs/data/fingerprints.json'));
  const want = series.flatMap((s) => s.figs.filter((f) => f.img).map((f) => f.id));
  // Scanning matches by id, so only the figures have to agree, not the order the sets are shown in.
  assert.deepEqual(fp.items.map((i) => i[0]).sort(), want.slice().sort()); assert.equal(new Set(want).size, want.length);
  for (const f of ['fingerprints.bin', 'fingerprints-2.bin']) assert.equal(readFileSync(`docs/data/${f}`).length, want.length * fp.dim);
});
test('every set has a place in the release order', () => {
  const order = Object.keys(JSON.parse(readFileSync('tools/release-order.json')));
  assert.deepEqual(series.map((s) => s.id), order);
});
test('accepts normal single-figure listings', () => {
  assert.ok(m('Smiski Bed Series - Sleepy Glow in the Dark Figure', 'sm-bed-series', 'Sleepy'));
  assert.ok(m('Dreams SMISKI Series 1 Hugging Knees', 'sm-series-1', 'Hugging Knees'));
  assert.ok(m('Sonny Angel Marine Series Jellyfish Mini Figure NEW', 'sa-marine-series', 'Jellyfish'));
  assert.ok(m('Sonny Angel Strawberry Shortcake Sweets Series', 'sa-sweets-series', 'Strawberry Shortcake'));
  assert.ok(m('Sonny Angel HIPPERS Looking Back Rabbit', 'sa-hippers-looking-back-series-2024', 'Rabbit'));
});
test('rejects lots, accessories, and the wrong series', () => {
  assert.ok(!m('Smiski Bed Series Lot of 6 Sleepy Reading', 'sm-bed-series', 'Sleepy'));
  assert.ok(!m('Smiski Bed Series full set Sleepy', 'sm-bed-series', 'Sleepy'));
  assert.ok(!m('Smiski keychain Series 1 Hugging Knees', 'sm-series-1', 'Hugging Knees'));
  assert.ok(!m('SMISKI Series 3 Peeking', 'sm-series-1', 'Peeking'));
  assert.ok(!m('Sonny Angel Hippers Rabbit', 'sa-animal-series-1', 'Rabbit'));
  assert.ok(!m('Sonny Angel Animal Series 2 Rabbit', 'sa-animal-series-1', 'Rabbit'));
  assert.ok(!m('Labubu Bed Sleepy', 'sm-bed-series', 'Sleepy'));
  assert.ok(!m('Smiski Bed Series Secret', 'sm-bed-series', 'Sleepy'));
  assert.ok(m('Smiski Bed Series Secret figure', 'sm-bed-series', 'Secret'));
});
test('middle price ignores outliers and needs 3 listings', () => {
  assert.equal(summarize([10, 12]), null);
  assert.deepEqual(summarize([10, 12, 14, 500]), { p: 11, n: 3, lo: 10, hi: 14 });
  // Eleven listings: a quarter of the way up is halfway between the third and fourth cheapest.
  assert.equal(summarize([25, 28, 30, 34, 40, 45, 50, 55, 60, 70, 80]).p, 32);
});
test('value order: own value, figure, series, none', () => {
  const p = { figs: { 'a--x': { p: 10 } }, series: { a: { p: 7 } } };
  assert.equal(valueOf({ figId: 'a--x', value: 0 }, p).each, 0);
  assert.equal(valueOf({ figId: 'a--x' }, p).each, 10);
  assert.equal(valueOf({ figId: 'a--y' }, p).each, 7);
  assert.equal(valueOf({ figId: 'a--secret' }, p), null);
  assert.deepEqual(totalOf([{ figId: 'a--x', qty: 2 }, { figId: 'b--z' }], p), { total: 20, priced: 2, count: 3, retail: 0 });
  assert.equal(totalOf([], null).total, 0);
});
test('search text is readable', () => assert.equal(searchText(S('sa-animal-series-1-until-2018'), { name: 'Lion' }), 'Sonny Angel Animal Series 1 Lion'));
test('cost and gain only count what is known', () => {
  const p = { figs: { 'a--x': { p: 10 } }, series: {} };
  assert.deepEqual(costOf([{ figId: 'a--x', qty: 2, paid: 12.5 }, { figId: 'a--x', paid: null }, { figId: 'b--z', paid: 5 }], p), { paid: 30, gain: -5, known: 3 });
  assert.deepEqual(costOf([{ figId: 'a--x' }], p), { paid: null, gain: null, known: 0 });
});
test('store price is the last resort, never for secrets', () => {
  const p = { figs: { 'a--x': { p: 10 } }, series: {}, retail: { a: 12.25 } };
  assert.equal(valueOf({ figId: 'a--x' }, p).from, 'figure');
  assert.deepEqual(valueOf({ figId: 'a--y' }, p), { each: 12.25, from: 'retail' });
  assert.equal(valueOf({ figId: 'a--secret' }, p), null);
});
test('store prices map to real sets, and a box of 12 becomes one figure', () => {
  for (const id of knownSets) assert.ok(S(id), id);
  assert.deepEqual(storePrices([{ handle: 'minifigure-flower-series-2019', variants: [{ price: '147.00' }] }, { handle: 'smiski_bed', variants: [{ price: '12.25' }, { price: '147.00' }] }, { handle: 'other', variants: [{ price: '5' }] }]), { 'sa-flower-series': 12.25, 'sm-bed-series': 12.25 });
});
test('every cut-out and set picture the app asks for is there', () => {
  for (const s of series) {
    if (s.pic) assert.ok(existsSync(`docs/img/sets/${s.id}.webp`), s.id);
    for (const f of s.figs) if (f.img) assert.ok(existsSync(`docs/img/figs/${f.id}.webp`), f.id);
  }
});

test('names sellers shorten still match, without letting in a neighbour', () => {
  const rare = rareWords(series), go = (title, sid, name) => { const s = series.find((x) => x.id === sid), f = s.figs.find((x) => x.name === name); return matches(title, s, f, false, rare.get(sid)); };
  assert.ok(go('Sonny Angel Okinawa Haisai figure', 'sa-okinawa-series', 'Haisai (Hello)'));
  assert.ok(go('Sonny Angel Laduree Macaron Citron', 'sa-laduree-patisserie-collection', 'Macaron Citron'));
  assert.ok(!go('Sonny Angel Laduree Macaron Rose', 'sa-laduree-patisserie-collection', 'Macaron Citron'));
  assert.ok(!go('Sonny Angel Haisai figure', 'sa-okinawa-series', 'Haisai (Hello)'), 'half a name needs the set too');
  assert.ok(!go('Sonny Angel Master Collection Heart Rabbit', 'sa-master-collection', 'Rabbit'), 'a longer name in the same set is another figure');
  assert.equal(shortText(series.find((s) => s.id === 'sa-okinawa-series'), { name: 'Haisai (Hello)' }, rare.get('sa-okinawa-series')), 'Sonny Angel Okinawa Haisai');
});
