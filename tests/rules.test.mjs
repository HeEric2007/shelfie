// Attacks the database rules. Needs the Firebase emulator, so it is skipped by `npm test`: use `npm run test:rules`.
import test from 'node:test';
import assert from 'node:assert/strict';

const host = process.env.FIRESTORE_EMULATOR_HOST, P = process.env.GCLOUD_PROJECT || 'demo-shelfie';
const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url'), now = Math.floor(Date.now() / 1000);
const token = (uid) => `${b64({ alg: 'none' })}.${b64({ sub: uid, user_id: uid, aud: P, iss: `https://securetoken.google.com/${P}`, iat: now, exp: now + 3600 })}.`;
const call = async (uid, method, path, fields) => (await fetch(`http://${host}/v1/projects/${P}/databases/(default)/documents/${path}`, { method, headers: uid ? { Authorization: `Bearer ${token(uid)}` } : {}, body: fields && JSON.stringify({ fields }) })).status;
const s = (stringValue) => ({ stringValue }), n = (v) => ({ integerValue: String(v) }), b = (booleanValue) => ({ booleanValue });
const item = { data: s('{}'), hist: s('[]'), updated: n(1), deleted: b(false) }, pic = { data: s('data:image/jpeg;base64,AAAA') }, state = { wishlist: s('[]'), history: s('[]'), wishAt: n(0), rev: s('a') };

// The emulator's admin login skips the rules, which is how the first owner code gets made.
const admin = (path, fields) => fetch(`http://${host}/v1/projects/${P}/databases/(default)/documents/${path}`, { method: 'PATCH', headers: { Authorization: 'Bearer owner' }, body: JSON.stringify({ fields }) });
const code = (uid = '', owner = false) => ({ name: s('x'), uid: s(uid), owner: b(owner), made: n(1) });
const root = `projects/${P}/databases/(default)/documents`;
const commit = async (who, writes) => (await fetch(`http://${host}/v1/${root}:commit`, { method: 'POST', headers: { Authorization: `Bearer ${token(who)}` }, body: JSON.stringify({ writes }) })).status;
const use = (c, uid) => ({ update: { name: `${root}/codes/${c}`, fields: { uid: s(uid) } }, updateMask: { fieldPaths: ['uid'] }, currentDocument: { exists: true } });
const join = (c, uid) => ({ update: { name: `${root}/members/${uid}`, fields: { code: s(c) } }, currentDocument: { exists: false } });

test('database rules', { skip: !host && 'needs the Firebase emulator' }, async (t) => {
  await admin('codes/WNERWNER', code('boss', true)); await admin('members/boss', { code: s('WNERWNER') });
  for (const w of ['amy', 'bob']) { await admin(`codes/${w === 'amy' ? 'AMYAMY22' : 'BQBBQB22'}`, code(w)); await admin(`members/${w}`, { code: s(w === 'amy' ? 'AMYAMY22' : 'BQBBQB22') }); }
  await t.test('no code, no storage', async () => {
    for (const [p, f] of [['items/a-1', item], ['photos/a-1', pic], ['meta/state', state]]) { assert.equal(await call('eve', 'PATCH', `users/eve/${p}`, f), 403, p); assert.equal(await call('eve', 'GET', `users/eve/${p}`), 403, p); }
  });
  await t.test('a code works once, for one person', async () => {
    assert.equal(await call('boss', 'PATCH', 'codes/GQQDCQDE', code()), 200);
    assert.notEqual(await commit('eve', [use('GQQDCQDE', 'eve')]), 200, 'using a code without joining');
    assert.notEqual(await commit('eve', [join('GQQDCQDE', 'eve')]), 200, 'joining without using the code up');
    assert.notEqual(await commit('eve', [use('GQQDCQDE', 'dan'), join('GQQDCQDE', 'dan')]), 200, 'joining someone else');
    assert.notEqual(await commit('eve', [use('WRQNGWRQ', 'eve'), join('WRQNGWRQ', 'eve')]), 200, 'made-up code');
    assert.equal(await commit('dan', [use('GQQDCQDE', 'dan'), join('GQQDCQDE', 'dan')]), 200);
    assert.equal(await call('dan', 'PATCH', 'users/dan/items/a-1', item), 200);
    assert.notEqual(await commit('eve', [use('GQQDCQDE', 'eve'), join('GQQDCQDE', 'eve')]), 200, 'second use');
    assert.notEqual(await commit('eve', [use('WNERWNER', 'eve'), join('WNERWNER', 'eve')]), 200, 'taking the owner code');
    assert.equal(await call('eve', 'PATCH', 'users/eve/items/a-1', item), 403);
  });
  await t.test('only the owner can see, make or remove codes', async () => {
    assert.equal(await call('boss', 'GET', 'codes'), 200);
    for (const who of [null, 'eve', 'amy']) {
      for (const p of ['codes', 'codes/AMYAMY22', 'members', 'members/boss']) assert.equal(await call(who, 'GET', p), 403, `${who} ${p}`);
      assert.equal(await call(who, 'PATCH', 'codes/NEWNEW22', code()), 403, `${who} makes a code`);
      for (const p of ['codes/AMYAMY22', 'codes/WNERWNER', 'members/bob', 'members/boss']) assert.equal(await call(who, 'DELETE', p), 403, `${who} deletes ${p}`);
    }
    assert.equal(await call('amy', 'PATCH', 'members/amy', { code: s('WNERWNER') }), 403, 'pointing at the owner code');
    assert.equal(await call('amy', 'PATCH', 'codes/AMYAMY22', code('amy', true)), 403, 'turning into the owner');
    for (const bad of [code('', true), code('eve'), { ...code(), extra: s('x') }, { ...code(), name: s('x'.repeat(61)) }]) assert.equal(await call('boss', 'PATCH', 'codes/BADBAD22', bad), 403);
    assert.equal(await call('boss', 'DELETE', 'codes/WNERWNER'), 403, 'owner cannot lock themselves out');
  });
  await t.test('a removed person is cut off', async () => {
    assert.equal(await call('boss', 'DELETE', 'members/dan'), 200); assert.equal(await call('boss', 'DELETE', 'codes/GQQDCQDE'), 200);
    for (const m of ['GET', 'PATCH']) assert.equal(await call('dan', m, 'users/dan/items/a-1', m === 'PATCH' ? item : undefined), 403);
  });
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
