import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { clean, cleanPics, cleanProfile, daily, fromSpots, joinHistory, isPic, layOut, meet, noted, spotText, wishes } from '../docs/js/db.js';
import { valueOf } from '../docs/js/pricing.js';

const html = readFileSync('docs/index.html', 'utf8');
const csp = Object.fromEntries(html.match(/Content-Security-Policy" content="([^"]+)"/)[1].split(';').map((d) => { const [k, ...v] = d.trim().split(/\s+/); return [k, v]; }));

test('the page only runs its own code and only talks to the account service', () => {
  assert.deepEqual(csp['script-src'], ["'self'", "'wasm-unsafe-eval'"]);
  assert.deepEqual(csp['connect-src'], ["'self'", 'https://identitytoolkit.googleapis.com', 'https://securetoken.googleapis.com', 'https://firestore.googleapis.com']);
  for (const d of ['object-src', 'frame-src', 'base-uri', 'form-action']) assert.deepEqual(csp[d], ["'none'"], d);
  assert.doesNotMatch(html, /<script(?![^>]*\ssrc=)|\son\w+=/i, 'no inline scripts');
  assert.doesNotMatch(html, /(src|href)="(https?:)?\/\//, 'nothing loaded from another site');
});

test('tampered backups are cleaned before they are saved', () => {
  const evil = '"><img src=x onerror=alert(1)>', id = 'ok-1';
  const [i] = clean([{ id, figId: 'constructor', name: evil.repeat(20), brand: evil, qty: 1e9, paid: -5, value: '12', date: '2026-99-99', note: 'x'.repeat(9999), added: 'never', thumb: 'javascript:alert(1)' }]);
  assert.equal(i.figId, null); assert.equal(i.brand, 'smiski'); assert.equal(i.qty, 99); assert.equal(i.paid, null); assert.equal(i.value, null);
  assert.equal(i.date, ''); assert.equal(i.note.length, 500); assert.equal(i.name.length, 80); assert.equal(i.thumb, null); assert.ok(Number.isFinite(i.added));
  assert.deepEqual(clean([null, 5, {}, { id: '../x' }, { id: evil }, { id: '__proto__' }, { id: ['a'] }]), []);
  assert.deepEqual(wishes(['sm-bed-series--reading', '__proto__', evil, 7, null]), ['sm-bed-series--reading']);
  assert.deepEqual(wishes('nope'), []);
});

test('profiles are cleaned, empty or tampered', () => {
  for (const p of [null, undefined, {}, 5]) assert.deepEqual(cleanProfile(p), { name: '', handle: '', avatar: '', favs: [], slots: [], showShelf: true, showWish: true, showFeed: true, bday: '', theme: '', updated: 0, bio: '', banner: '', pics: 0, extras: false });
  const p = cleanProfile({ name: 'x'.repeat(99), handle: '<b>', avatar: 'javascript:1', favs: ['__proto__', 'sm-a--b', 'sm-a--b', ...Array.from({ length: 9 }, (_, i) => `sa-a--${i}`)], showShelf: false });
  assert.equal(p.name.length, 30); assert.equal(p.handle, ''); assert.equal(p.avatar, ''); assert.equal(p.favs.length, 6); assert.deepEqual(p.slots, [0, 1, 2, 3, 4, 5]); assert.equal(p.showShelf, false);
  for (const [a, b] of [['a1', 'a1'], ['a12', 'a12'], ['a0', ''], ['a25', ''], ['a1/../x', '']]) assert.equal(cleanProfile({ avatar: a }).avatar, b);
  const q = cleanProfile({ avatar: 'photo', bio: 'a\n'.repeat(200), banner: 'url(https://x)', pics: 'x' });
  for (const bad of ['02-30', '13-01', '1999-04-27', '4-27', 5, '__proto__']) assert.equal(cleanProfile({ bday: bad, theme: bad }).bday + cleanProfile({ bday: bad, theme: bad }).theme, '', String(bad));
  assert.equal(cleanProfile({ bday: '02-29' }).bday, '02-29'); assert.equal(cleanProfile({ theme: 'neon' }).theme, 'neon'); assert.equal(cleanProfile({ theme: 'constructor' }).theme, '');
  assert.equal(q.avatar, 'photo'); assert.equal(q.bio.length, 160); assert.equal(q.banner, ''); assert.equal(q.pics, 0);
});

test('profile photos and banners must be small, real pictures', () => {
  const ok = 'data:image/jpeg;base64,/9j/4AAQ', big = `data:image/jpeg;base64,${'A'.repeat(200000)}`;
  assert.deepEqual(cleanPics({ v: 5, photo: ok, banner: ok }), { v: 5, photo: ok, banner: ok });
  for (const bad of [big, 'https://example.com/a.jpg', 'data:image/svg+xml;base64,PHN2Zz4=', '"><script>', 7, null]) assert.deepEqual(cleanPics({ photo: bad, banner: bad }), { v: 0, photo: '', banner: '' });
  assert.deepEqual(cleanPics(null), { v: 0, photo: '', banner: '' });
});

test('names built into JavaScript never pass for a figure', () => {
  for (const figId of ['constructor', '__proto__', 'toString']) assert.equal(valueOf(clean([{ id: 'a', figId }])[0], { figs: {}, series: {}, retail: {} }), null);
});

test('only real pictures and real days are accepted', () => {
  assert.ok(isPic('data:image/jpeg;base64,/9j/4AAQ'));
  for (const s of ['data:image/svg+xml;base64,PHN2Zz4=', 'data:text/html;base64,AAAA', 'https://example.com/a.png', 'data:image/png;base64,AA" onerror="x']) assert.equal(isPic(s), false, s);
  assert.deepEqual(joinHistory([{ d: '2026-01-02', v: 3 }, { d: '<b>', v: 1 }, { d: '2026-13-40', v: 1 }, { d: '2026-01-03', v: 'x' }, null]), [{ d: '2026-01-02', v: 3 }]);
});

test('no private keys are published', () => {
  const files = ['docs/js', 'docs/data', 'tools', '.github/workflows'].flatMap((d) => readdirSync(d).filter((f) => /\.(m?js|json|yml)$/.test(f)).map((f) => `${d}/${f}`));
  for (const f of files) assert.doesNotMatch(readFileSync(f, 'utf8'), /PRD-[0-9a-f]{8,}|SBX-[0-9a-f]{8,}|BEGIN [A-Z ]*PRIVATE KEY|"private_key"|gh[pousr]_\w{30,}|ya29\./, f);
});
test('new passwords need 8 characters, a capital letter and a symbol', async () => {
  const { weak } = await import('../docs/js/sync.js');
  for (const p of ['Secret12!', 'ÉCOLE été?', 'Correct horse-battery']) assert.deepEqual(weak(p), [], p);
  for (const p of ['', 'Short1!', 'secret12!', 'Secret123', 'Secret 123']) assert.ok(weak(p).length, p);
});

test('favorites keep their spots, and odd ones fall back to the start', () => {
  const [a, b] = ['sm-a--b', 'sa-c--d'], p = cleanProfile({ favs: [a, b], slots: [1, 4] });
  assert.deepEqual(layOut(p), ['', a, '', '', b, '']); assert.equal(spotText(layOut(p)), JSON.stringify(['', a, '', '', b])); assert.deepEqual(fromSpots(JSON.parse(spotText(layOut(p)))), { favs: [a, b], slots: [1, 4] });
  for (const slots of [undefined, 'x', [4, 1], [1, 1], [0], [0, 6], [-1, 2], [0.5, 1], ['0', '1']]) assert.deepEqual(cleanProfile({ favs: [a, b], slots }).slots, [0, 1], JSON.stringify(slots));
  assert.equal(spotText(layOut(cleanProfile({ favs: [a, b] }))), JSON.stringify([a, b])); assert.equal(spotText(layOut(cleanProfile({}))), '[]'); // the same text as before
  assert.deepEqual(fromSpots(['<b>', a, a, null, {}, '', b]), { favs: [a], slots: [1] }); assert.deepEqual(fromSpots(null), { favs: [], slots: [] }); assert.deepEqual(layOut(p, (id) => id !== a), ['', '', '', '', b, '']);
});

test('a price history only grows when the price changes, and the graph still has every day', () => {
  let l = []; for (const [d, v] of [['2026-01-01', 5], ['2026-01-02', 5], ['2026-01-03', 5], ['2026-01-06', 7], ['2026-01-06', 8], ['2026-01-07', 8]]) l = noted(l, d, v);
  assert.deepEqual(l, [{ d: '2026-01-01', v: 5 }, { d: '2026-01-05', v: 5 }, { d: '2026-01-06', v: 8 }]); // six visits, three points
  assert.deepEqual(noted(l, '2026-01-07', 8), l); assert.deepEqual(noted([], '2026-01-01', 5), [{ d: '2026-01-01', v: 5 }]);
  assert.deepEqual(daily(l, '2026-01-08', 8).map((h) => `${h.d.slice(8)}:${h.v}`), ['01:5', '02:5', '03:5', '04:5', '05:5', '06:8', '07:8', '08:8']);
  assert.deepEqual(daily([], '2026-01-01', 5), [{ d: '2026-01-01', v: 5 }]); assert.deepEqual(daily(l, '2026-01-08', null).at(-1), { d: '2026-01-06', v: 8 });
  // Two devices that noted different prices end up the same, and stay that way.
  const day = '2026-01-12', a = noted(l, '2026-01-09', 9), b = noted(l, '2026-01-10', 9.5); let saved = meet(a, l, day); const phone = saved; saved = meet(b, saved, day); const tablet = saved;
  assert.deepEqual(meet(phone, saved, day), saved); assert.deepEqual(meet(tablet, saved, day), saved); assert.equal(meet([{ d: day, v: 4 }], [{ d: day, v: 3 }], day)[0].v, 4); assert.deepEqual(meet(undefined, l), l); assert.deepEqual(meet(l, 'x'), l);
  assert.deepEqual(joinHistory([1, 2, 3, 4].map((n) => ({ d: `2026-02-0${n}`, v: 3 }))), [{ d: '2026-02-01', v: 3 }, { d: '2026-02-04', v: 3 }]);
  assert.equal(daily([{ d: '1990-01-01', v: 1 }, { d: '2026-01-01', v: 1 }]).length, 366); // a date far back can't fill up the page
});
