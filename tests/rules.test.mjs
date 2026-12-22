// Attacks the database rules. Needs the Firebase emulator, so it is skipped by `npm test`: use `npm run test:rules`.
import test from 'node:test';
import assert from 'node:assert/strict';

const host = process.env.FIRESTORE_EMULATOR_HOST, P = process.env.GCLOUD_PROJECT || 'demo-shelfie';
const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url'), now = Math.floor(Date.now() / 1000);
const token = (uid) => `${b64({ alg: 'none' })}.${b64({ sub: uid, user_id: uid, aud: P, iss: `https://securetoken.google.com/${P}`, iat: now, exp: now + 3600 })}.`;
const call = async (uid, method, path, fields) => (await fetch(`http://${host}/v1/projects/${P}/databases/(default)/documents/${path}`, { method, headers: uid ? { Authorization: `Bearer ${token(uid)}` } : {}, body: fields && JSON.stringify({ fields }) })).status;
const s = (stringValue) => ({ stringValue }), n = (v) => ({ integerValue: String(v) }), b = (booleanValue) => ({ booleanValue });
const item = { data: s('{}'), hist: s('[]'), updated: n(1), deleted: b(false) }, pic = { data: s('data:image/jpeg;base64,AAAA') }, state = { wishlist: s('[]'), history: s('[]'), wishAt: n(0), rev: s('a') };

test('database rules', { skip: !host && 'needs the Firebase emulator' }, async (t) => {
  await t.test('the owner can use their own shelf', async () => {
    for (const [p, f] of [['items/a-1', item], ['photos/a-1', pic], ['meta/state', state]]) { assert.equal(await call('amy', 'PATCH', `users/amy/${p}`, f), 200, p); assert.equal(await call('amy', 'GET', `users/amy/${p}`), 200, p); }
    assert.equal(await call('amy', 'GET', 'users/amy/items'), 200);
  });
  await t.test('nobody else can read, change or delete it', async () => {
    for (const who of [null, 'bob']) for (const [p, f] of [['items/a-1', item], ['photos/a-1', pic], ['meta/state', state]]) for (const m of ['GET', 'PATCH', 'DELETE']) assert.equal(await call(who, m, `users/amy/${p}`, m === 'PATCH' ? f : undefined), 403, `${who} ${m} ${p}`);
    for (const p of ['users', 'users/amy', 'users/amy/items', 'users/amy/photos']) assert.equal(await call('bob', 'GET', p), 403, p);
  });
  await t.test('the owner cannot store anything the app does not use', async () => {
    const bad = [['items/x', { ...item, extra: s('x') }], ['items/x', { data: s('{}') }], ['items/x', { ...item, updated: s('1') }], ['items/x', { ...item, data: s('x'.repeat(500001)) }], ['items/a.b', item], ['photos/x', { data: s('data:text/html;base64,AAAA') }], ['photos/x', { data: s('hello') }], ['meta/state', { ...state, rev: s('x'.repeat(65)) }], ['meta/other', state], ['files/x', item]];
    for (const [p, f] of bad) assert.equal(await call('amy', 'PATCH', `users/amy/${p}`, f), 403, `${p} ${JSON.stringify(f).slice(0, 80)}`);
    for (const p of ['users/amy', 'public/x']) assert.equal(await call('amy', 'PATCH', p, item), 403, p);
  });
});
