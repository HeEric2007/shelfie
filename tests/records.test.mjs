import test from 'node:test';
import assert from 'node:assert/strict';
import { clean, join } from '../docs/js/records.js';

const F = 'sm-bed-series--reading', now = Date.now(), evil = '"><img src=x onerror=alert(1)>';
test('sold figures and watched prices are cleaned, empty or tampered', () => {
  for (const x of [null, undefined, 5, 'x', {}, { watch: [], sold: 'no' }]) assert.deepEqual(clean(x), { watch: {}, sold: {} });
  const r = clean(JSON.parse(`{"watch":{"__proto__":{"p":1},"${F}":{"p":12.345,"s":-1,"u":${now},"more":"x"},"sa-a--b":{"p":"12"}},"sold":{"../x":{"k":"sold"},"a":{"k":"stolen"}}}`));
  assert.deepEqual(r, { watch: { [F]: { u: now, p: 12.35, s: null } }, sold: {} });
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
