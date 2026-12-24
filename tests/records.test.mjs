import test from 'node:test';
import assert from 'node:assert/strict';
import { clean, join } from '../docs/js/records.js';

const F = 'sm-bed-series--reading', now = Date.now(), evil = '"><img src=x onerror=alert(1)>';
test('sold figures and watched prices are cleaned, empty or tampered', () => {
  for (const x of [null, undefined, 5, 'x', {}, { watch: [], sold: 'no' }]) assert.deepEqual(clean(x), { watch: {}, sold: {}, pull: {}, top: {}, show: {} });
  const r = clean(JSON.parse(`{"watch":{"__proto__":{"p":1},"${F}":{"p":12.345,"s":-1,"u":${now},"more":"x"},"sa-a--b":{"p":"12"}},"sold":{"../x":{"k":"sold"},"a":{"k":"stolen"}}}`));
  assert.deepEqual(r, { watch: { [F]: { u: now, p: 12.35, s: null } }, sold: {}, pull: {}, top: {}, show: {} });
  const [s] = Object.values(clean({ sold: { a: { k: 'trade', d: '2026-99-99', q: 1e9, p: Infinity, paid: -3, f: evil, n: evil.repeat(9), b: evil, i: evil, note: 'x'.repeat(999), x: { f: F, i: '__proto__', was: 'x', more: 1 }, u: 1e99 } } }).sold);
  assert.equal(s.d, ''); assert.equal(s.q, 99); assert.equal(s.p, null); assert.equal(s.paid, null); assert.equal(s.f, null); assert.equal(s.n.length, 80); assert.equal(s.b, 'smiski'); assert.equal(s.i, ''); assert.equal(s.note.length, 500); assert.deepEqual(s.x, { f: F, i: '', was: null, more: false }); assert.ok(s.u <= now + 9e7);
  assert.equal(clean({ sold: { a: { k: 'sold', x: { f: F } } } }).sold.a.x, null);
});
test('two devices end up with the same lists, and the newest change wins', () => {
  const a = clean({ watch: { [F]: { p: 10, u: now - 5 }, 'sa-a--b': { p: 4, u: now - 9 } }, sold: { x: { k: 'sold', p: 5, u: now - 3 } } });
  const b = clean({ watch: { [F]: { p: 8, u: now - 2 }, 'sa-a--b': { gone: true, u: now - 1 } }, sold: { y: { k: 'sold', p: 6, u: now - 3 } } });
  assert.deepEqual(join(a, b), join(b, a)); assert.equal(join(a, b).watch[F].p, 8); assert.equal(join(a, b).watch['sa-a--b'].gone, true); assert.deepEqual(Object.keys(join(a, b).sold).sort(), ['x', 'y']);
  assert.deepEqual(join(a, a), a); // nothing new, so nothing to send
  const tie = [clean({ watch: { [F]: { p: 1, u: 5 } } }), clean({ watch: { [F]: { p: 2, u: 5 } } })]; assert.deepEqual(join(...tie), join(...tie.reverse()));
  assert.deepEqual(clean({ sold: { old: { gone: true, u: now - 300 * 864e5 } } }).sold, {}); // a removed entry isn't kept forever
});
test('the ones wanted most only hold a figure', () => { const t = clean({ top: { [F]: { x: evil, u: 5 }, [evil]: {}, nope: {} } }).top; assert.deepEqual(t, { [F]: { u: 5 } }); });
test('opened boxes are cleaned, and add up', async () => {
  const p = clean({ pull: { a: { f: F, d: '2026-12-24', p: 9.999, c: 0.33333, n: true, more: 1 }, b: { f: evil }, c: { f: F, p: 'x', c: 7, n: 'yes', d: evil } } }).pull;
  assert.deepEqual(Object.keys(p).sort(), ['a', 'c']); assert.deepEqual({ ...p.a, u: 0 }, { u: 0, f: F, d: '2026-12-24', p: 10, c: 0.3333, n: true }); assert.deepEqual({ ...p.c, u: 0 }, { u: 0, f: F, d: '', p: null, c: null, n: null });
  const { sums } = await import('../docs/js/pulls.js');
  assert.deepEqual(sums([{ f: 'a', p: 10, c: 1, n: true }, { f: 'b', p: null, c: 0.5, n: false }, { f: 's', p: 5.5, c: 0.5, n: true }, { f: 'a', p: 1, c: null, n: null }], (id) => id === 's'), { boxes: 4, priced: 3, spent: 16.5, dupes: 1, secrets: 1, fair: 3, got: 2, due: 2 });
});
