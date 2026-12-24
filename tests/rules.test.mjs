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
  const set = (path, fields, exists) => ({ update: { name: `${root}/${path}`, fields }, ...(exists !== undefined && { currentDocument: { exists } }) }), del = (path) => ({ delete: `${root}/${path}` });
  const prof = (handle, more) => ({ name: s('N'), handle: s(handle), avatar: s(''), favs: s('[]'), shelf: s(''), wish: s(''), count: n(1), updated: n(1), ...more });
  const link = (x, y, by, to, ok = false) => ({ people: { arrayValue: { values: [s(x), s(y)] } }, by: s(by), to: s(to), ok: b(ok) });
  const query = async (who, uid) => (await fetch(`http://${host}/v1/${root}:runQuery`, { method: 'POST', headers: { Authorization: `Bearer ${token(who)}` }, body: JSON.stringify({ structuredQuery: { from: [{ collectionId: 'links' }], ...(uid && { where: { fieldFilter: { field: { fieldPath: 'people' }, op: 'ARRAY_CONTAINS', value: s(uid) } } }) } }) })).status;
  const yes = (id) => ({ update: { name: `${root}/links/${id}`, fields: { ok: b(true) } }, updateMask: { fieldPaths: ['ok'] } });
  // Saves a profile the way the app does: the database fills in the date of the username change.
  const keep = (uid, handle, stamp, more) => { const fields = prof(handle, more); return { ...set(`profiles/${uid}`, fields), updateMask: { fieldPaths: Object.keys(fields) }, ...(stamp && { updateTransforms: [{ fieldPath: 'handleAt', setToServerValue: 'REQUEST_TIME' }] }) }; };
  const at = (days) => ({ handleAt: { timestampValue: new Date(Date.now() - days * 864e5).toISOString() } });
  await t.test('usernames belong to one person', async () => {
    assert.notEqual(await commit('eve', [keep('eve', 'eve_1', true), set('handles/eve_1', { uid: s('eve') }, false)]), 200, 'no code, no profile');
    assert.notEqual(await commit('amy', [set('profiles/amy', prof('amy_1', at(30))), set('handles/amy_1', { uid: s('amy') }, false)]), 200, 'making up the date');
    for (const w of ['amy', 'bob', 'dan']) assert.equal(await commit(w, [keep(w, `${w}_1`, true), set(`handles/${w}_1`, { uid: s(w) }, false)]), 200, w);
    assert.equal(await commit('bob', [keep('bob', 'bob_1', false, { name: s('Bob') })]), 200, 'other edits are free');
    await admin('profiles/bob', prof('bob_1', at(8)));
    assert.notEqual(await commit('bob', [keep('bob', 'amy_1', true)]), 200, 'pretending to be amy');
    assert.notEqual(await commit('bob', [keep('bob', 'amy_1', true), set('handles/amy_1', { uid: s('bob') })]), 200, 'taking a username');
    assert.notEqual(await commit('bob', [set('handles/spare', { uid: s('bob') }, false)]), 200, 'hoarding usernames');
    assert.notEqual(await commit('bob', [del('handles/amy_1')]), 200); assert.notEqual(await commit('bob', [del('handles/bob_1')]), 200, 'leaving a profile without a username');
    assert.equal(await call('bob', 'GET', 'handles/amy_1'), 200); for (const w of [null, 'eve']) assert.equal(await call(w, 'GET', 'handles/amy_1'), 403);
    assert.equal(await call('bob', 'GET', 'handles'), 403, 'listing everyone'); assert.equal(await call('boss', 'GET', 'handles'), 200);
    await admin('profiles/amy', prof('amy_1', at(1)));
    const kept = { handleAt: (await (await fetch(`http://${host}/v1/${root}/profiles/amy`, { headers: { Authorization: 'Bearer owner' } })).json()).fields.handleAt };
    assert.equal(await call('amy', 'PATCH', 'profiles/amy', prof('amy_1', kept)), 200, 'a normal save');
    for (const bad of [{ extra: s('x') }, { name: s('x'.repeat(31)) }, { count: s('1') }, { handle: s('<b>') }, at(9)]) assert.equal(await call('amy', 'PATCH', 'profiles/amy', prof('amy_1', { ...kept, ...bad })), 403, JSON.stringify(bad));
  });
  await t.test('a username changes once a week', async () => {
    const move = (from, to) => commit('bob', [keep('bob', to, true), set(`handles/${to}`, { uid: s('bob') }, false), del(`handles/${from}`)]);
    assert.equal(await move('bob_1', 'bobby'), 200, 'after a week');
    assert.notEqual(await move('bobby', 'bob_2'), 200, 'again straight away');
    await admin('profiles/bob', prof('bobby', at(6.9))); assert.notEqual(await move('bobby', 'bob_2'), 200, 'a little early');
    assert.notEqual(await commit('bob', [keep('bob', 'bob_2', false), set('handles/bob_2', { uid: s('bob') }, false), del('handles/bobby')]), 200, 'leaving the date alone');
    assert.notEqual(await commit('bob', [del('profiles/bob'), del('handles/bobby')]), 200, 'starting over to get around it');
  });
  await t.test('profiles are for friends only, and both must agree', async () => {
    const id = 'links/amy_bob';
    for (const w of [null, 'eve', 'bob', 'dan']) assert.equal(await call(w, 'GET', 'profiles/amy'), 403, `${w} is a stranger`);
    assert.equal(await call('bob', 'GET', 'profiles'), 403);
    assert.notEqual(await commit('amy', [set(id, link('amy', 'bob', 'amy', 'bobby', true), false)]), 200, 'friending by force');
    assert.notEqual(await commit('amy', [set(id, link('amy', 'bob', 'bob', 'bobby'), false)]), 200, 'faking a request from bob');
    assert.notEqual(await commit('dan', [set(id, link('amy', 'bob', 'dan', 'bobby'), false)]), 200, 'linking two others');
    assert.notEqual(await commit('amy', [set('links/bob_amy', link('bob', 'amy', 'amy', 'bobby'), false)]), 200, 'second link the other way round');
    assert.notEqual(await commit('eve', [set('links/bob_eve', link('bob', 'eve', 'eve', 'bobby'), false)]), 200, 'no code, no requests');
    assert.equal(await commit('amy', [set(id, link('amy', 'bob', 'amy', 'bobby'), false)]), 200);
    assert.equal(await call('bob', 'GET', 'profiles/amy'), 200, 'bob can see who is asking'); assert.equal(await call('amy', 'GET', 'profiles/bob'), 403, 'asking does not open bob’s profile');
    assert.notEqual(await commit('amy', [yes('amy_bob')]), 200, 'saying yes for bob'); assert.notEqual(await commit('dan', [yes('amy_bob')]), 200);
    assert.equal(await commit('bob', [yes('amy_bob')]), 200); assert.equal(await call('amy', 'GET', 'profiles/bob'), 200);
    for (const p of ['items', 'items/a-1', 'photos/a-1', 'meta/state']) assert.equal(await call('amy', 'GET', `users/bob/${p}`), 403, 'friends never reach the real shelf');
    assert.equal(await call('amy', 'PATCH', 'profiles/bob', prof('bobby')), 403);
    assert.equal(await query('amy', 'amy'), 200); assert.equal(await query('dan', 'amy'), 403, 'seeing who amy knows'); assert.equal(await query('dan'), 403); assert.equal(await call('dan', 'GET', id), 403); assert.equal(await call('dan', 'DELETE', id), 403);
    // Bio, profile picture and banner
    const now2 = (await (await fetch(`http://${host}/v1/${root}/profiles/amy`, { headers: { Authorization: 'Bearer owner' } })).json()).fields, stay = { handleAt: now2.handleAt };
    assert.equal(await call('amy', 'PATCH', 'profiles/amy', prof(now2.handle.stringValue, { ...stay, bio: s('hi'), banner: s('photo'), pics: n(3), feed: b(false), bday: s('04-27'), theme: s('neon') })), 200, 'a bio and banner');
    for (const bad of [{ bio: s('x'.repeat(161)) }, { bio: n(1) }, { banner: s('https://example.com/a.jpg') }, { banner: s('b33') }, { banner: s('b0') }, { pics: s('3') }, { feed: s('yes') }, { bday: s('13-01') }, { bday: s('1999-04-27') }, { bday: s('04-32') }, { theme: s('<b>') }, { theme: n(1) }]) assert.equal(await call('amy', 'PATCH', 'profiles/amy', prof(now2.handle.stringValue, { ...stay, ...bad })), 403, JSON.stringify(bad).slice(0, 60));
    const jpg = (len) => s(`data:image/jpeg;base64,${'A'.repeat(len)}`), pics = (photo, banner = s('')) => ({ photo, banner, v: n(3) });
    assert.equal(await call('amy', 'PATCH', 'pics/amy', pics(jpg(59000), jpg(149000))), 200, 'the largest pictures the app makes');
    for (const bad of [pics(jpg(60000)), pics(s(''), jpg(150000)), pics(s('https://example.com/a.jpg')), pics(s('data:image/svg+xml;base64,AAAA')), pics(s('data:image/jpeg;base64,AA"onerror=')), { photo: s(''), banner: s('') }, { ...pics(s('')), extra: s('') }]) assert.equal(await call('amy', 'PATCH', 'pics/amy', bad), 403);
    assert.equal(await call('bob', 'PATCH', 'pics/amy', pics(s(''))), 403, 'someone else’s picture'); assert.equal(await call('bob', 'GET', 'pics/amy'), 200, 'friends see it');
    for (const w of [null, 'eve', 'dan']) assert.equal(await call(w, 'GET', 'pics/amy'), 403, `${w} is a stranger`); assert.equal(await call('bob', 'GET', 'pics'), 403, 'no listing');
    assert.equal(await call('bob', 'DELETE', id), 200); assert.equal(await call('amy', 'GET', 'profiles/bob'), 403, 'after unfriending'); assert.equal(await call('bob', 'GET', 'pics/amy'), 403, 'pictures too');
  });
  await t.test('friend features only work between friends', async () => {
    const id = 'links/amy_bob', feed = { posts: s('[]'), trade: s('[]'), updated: n(1) }, mail = (to, from, more) => ({ to: s(to), from: s(from), react: s('{}'), guess: s('{}'), note: s('[]'), ...more });
    const FIG = 'sm-bed-series--reading';
    const only = (path, fields, exists = true) => ({ ...set(path, fields, exists), updateMask: { fieldPaths: Object.keys(fields) } });
    const look = async (who, col, field, op, uid) => (await fetch(`http://${host}/v1/${root}:runQuery`, { method: 'POST', headers: { Authorization: `Bearer ${token(who)}` }, body: JSON.stringify({ structuredQuery: { from: [{ collectionId: col }], ...(field && { where: { fieldFilter: { field: { fieldPath: field }, op, value: s(uid) } } }) } }) })).status;
    // Strangers, and people who were only asked
    assert.equal(await commit('amy', [set(id, link('amy', 'bob', 'amy', 'bobby'), false)]), 200); assert.equal(await call('amy', 'PATCH', 'feeds/amy', feed), 200);
    for (const w of [null, 'eve', 'dan', 'bob']) assert.equal(await call(w, 'GET', 'feeds/amy'), 403, `${w} is not a friend yet`);
    assert.equal(await call('amy', 'PATCH', 'mail/bob_amy', mail('bob', 'amy')), 403, 'a note before they said yes'); assert.equal(await call('bob', 'PATCH', `gifts/amy/claims/${FIG}`, { by: s('bob') }), 403);
    assert.equal(await commit('bob', [yes('amy_bob')]), 200);
    // Activity
    assert.equal(await call('bob', 'GET', 'feeds/amy'), 200); assert.equal(await call('amy', 'GET', 'feeds/bob'), 404, 'nothing there yet'); for (const w of [null, 'eve', 'dan']) assert.equal(await call(w, 'GET', 'feeds/amy'), 403); assert.equal(await call('bob', 'GET', 'feeds'), 403, 'no listing');
    assert.equal(await call('bob', 'PATCH', 'feeds/amy', feed), 403); assert.equal(await call('bob', 'DELETE', 'feeds/amy'), 403); assert.equal(await call('eve', 'PATCH', 'feeds/eve', feed), 403, 'no code');
    for (const bad of [{ extra: s('') }, { posts: s('x'.repeat(60001)) }, { trade: n(1) }, { updated: s('1') }]) assert.equal(await call('amy', 'PATCH', 'feeds/amy', { ...feed, ...bad }), 403);
    // Reactions, guesses and notes
    assert.equal(await call('amy', 'GET', 'mail/bob_amy'), 404); assert.equal(await call('amy', 'PATCH', 'mail/bob_amy', mail('bob', 'amy')), 200); assert.equal(await call('amy', 'PATCH', 'mail/bob_amy', mail('bob', 'amy', { note: s('[1]') })), 200, 'changing it');
    assert.equal(await call('bob', 'GET', 'mail/bob_amy'), 200); for (const w of [null, 'eve', 'dan']) { assert.equal(await call(w, 'GET', 'mail/bob_amy'), 403); assert.equal(await call(w, 'DELETE', 'mail/bob_amy'), 403); }
    assert.equal(await call('bob', 'PATCH', 'mail/bob_amy', mail('bob', 'amy')), 403, 'writing as amy'); assert.equal(await call('bob', 'PATCH', 'mail/amy_dan', mail('amy', 'dan')), 403); assert.equal(await call('amy', 'PATCH', 'mail/dan_amy', mail('dan', 'amy')), 403, 'a stranger'); assert.equal(await call('amy', 'PATCH', 'mail/amy_bob', mail('bob', 'amy')), 403, 'wrong place');
    for (const bad of [{ extra: s('') }, { note: s('x'.repeat(1001)) }, { react: s('x'.repeat(4001)) }, { guess: s('x'.repeat(9001)) }, { to: s('dan') }]) assert.equal(await call('amy', 'PATCH', 'mail/bob_amy', mail('bob', 'amy', bad)), 403);
    assert.equal(await look('bob', 'mail', 'to', 'EQUAL', 'bob'), 200); assert.equal(await look('amy', 'mail', 'from', 'EQUAL', 'amy'), 200); assert.equal(await look('dan', 'mail', 'to', 'EQUAL', 'bob'), 403, 'reading bob’s notes'); assert.equal(await look('dan', 'mail'), 403);
    // Gifts stay a surprise
    const g = `gifts/amy/claims/${FIG}`; assert.equal(await commit('bob', [set(g, { by: s('bob') }, false)]), 200); assert.equal(await call('bob', 'GET', 'gifts/amy/claims'), 200);
    for (const p of [g, 'gifts/amy/claims', 'gifts/amy']) for (const w of [null, 'amy', 'dan', 'eve']) assert.equal(await call(w, 'GET', p), 403, `${w} peeking at ${p}`);
    assert.equal(await call('bob', 'PATCH', 'gifts/amy/claims/x', { by: s('bob') }), 403); assert.equal(await call('bob', 'PATCH', 'gifts/amy/claims/sm-a', { by: s('dan') }), 403); assert.equal(await call('amy', 'PATCH', 'gifts/amy/claims/sm-a', { by: s('amy') }), 403); assert.equal(await call('dan', 'DELETE', g), 403); assert.equal(await call('amy', 'DELETE', g), 200, 'no longer wanted');
    // It all ends with the friendship
    assert.equal(await commit('bob', [del('mail/bob_amy'), del('mail/amy_bob'), del(g), del(id)]), 200, 'even when some are already gone');
    assert.equal(await call('bob', 'GET', 'feeds/amy'), 403); assert.equal(await call('bob', 'GET', 'gifts/amy/claims'), 403); assert.equal(await call('amy', 'PATCH', 'mail/bob_amy', mail('bob', 'amy')), 403);
  });
  await t.test('someone can delete everything of theirs, but only for good', async () => {
    await admin('codes/LEAVELVE', code('liz')); await admin('members/liz', { code: s('LEAVELVE') });
    assert.equal(await commit('liz', [keep('liz', 'liz_1', true, { banner: s('b32') }), set('handles/liz_1', { uid: s('liz') }, false)]), 200, 'the newest banner'); assert.equal(await call('liz', 'PATCH', 'users/liz/items/a-1', item), 200);
    assert.notEqual(await commit('liz', [del('profiles/liz'), del('handles/liz_1')]), 200, 'only the profile');
    for (const w of ['amy', 'eve']) assert.notEqual(await commit(w, [del('members/liz')]), 200, `${w} throwing liz out`);
    assert.notEqual(await commit('boss', [del('members/boss')]), 200, 'the owner cannot lock everyone out');
    assert.equal(await call('liz', 'DELETE', 'users/liz/items/a-1'), 200);
    assert.equal(await commit('liz', [del('members/liz'), del('profiles/liz'), del('handles/liz_1')]), 200, 'leaving');
    assert.equal(await call('liz', 'PATCH', 'users/liz/items/a-1', item), 403); assert.notEqual(await commit('liz', [use('LEAVELVE', 'liz'), join('LEAVELVE', 'liz')]), 200, 'the code stays used');
  });
  await t.test('a removed person is cut off', async () => {
    assert.notEqual(await commit('amy', [del('profiles/dan'), del('handles/dan_1')]), 200);
    assert.equal(await commit('boss', [del('members/dan'), del('profiles/dan'), del('handles/dan_1'), del('codes/GQQDCQDE')]), 200, 'and their username is free again');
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
  await t.test('group shelves', async () => {
    const G = 'groupgroup12', arr = (l) => ({ arrayValue: { values: l.map(s) } }), mask = (f) => Object.keys(f).map((k) => `updateMask.fieldPaths=${k}`).join('&');
    const group = (more) => ({ name: s('Us'), look: s(''), banner: s(''), by: s('gia'), people: arr(['gia']), invited: arr([]), made: n(1), ...more });
    const edit = (who, f, id = G) => call(who, 'PATCH', `groups/${id}?${mask(f)}`, f), thing = (by, k, v, more) => ({ by: s(by), k: s(k), v: s(v), x: n(10), y: n(20), turn: n(0), size: n(100), t: n(1), ...more });
    for (const w of ['gia', 'hal', 'ivy', 'jon']) { const c = `${w.toUpperCase().replace(/[IO]/g, 'Q')}${w.toUpperCase().replace(/[IO]/g, 'Q')}22`; await admin(`codes/${c}`, code(w)); await admin(`members/${w}`, { code: s(c) }); }
    await admin('links/gia_hal', link('gia', 'hal', 'gia', 'hal_1', true)); await admin('links/gia_ivy', link('gia', 'ivy', 'gia', 'ivy_1', false)); await admin('links/gia_jon', link('gia', 'jon', 'gia', 'jon_1', true));
    assert.equal(await call('eve', 'PATCH', `groups/${G}`, group({ by: s('eve'), people: arr(['eve']) })), 403, 'no code');
    for (const [why, bad] of [['putting others in', { people: arr(['gia', 'hal']) }], ['invited at once', { invited: arr(['hal']) }], ['for someone else', { by: s('hal') }], ['no name', { name: s('') }], ['long name', { name: s('x'.repeat(41)) }], ['extra', { extra: s('x') }], ['odd look', { look: s('A"') }]]) assert.equal(await call('gia', 'PATCH', `groups/${G}`, group(bad)), 403, why);
    assert.equal(await call('gia', 'PATCH', `groups/${G}`, group()), 200);
    assert.equal(await edit('gia', { invited: arr(['ivy']) }), 403, 'not a friend yet'); assert.equal(await edit('gia', { invited: arr(['hal', 'jon']) }), 403, 'two at once'); assert.equal(await edit('gia', { people: arr(['gia', 'hal']) }), 403, 'adding without asking');
    assert.equal(await edit('gia', { invited: arr(['hal']) }), 200);
    assert.equal(await call('hal', 'GET', `groups/${G}`), 200); assert.equal(await call('jon', 'GET', `groups/${G}`), 403); assert.equal(await call('hal', 'GET', `groups/${G}/things`), 403, 'invited only');
    assert.equal(await edit('hal', { name: s('Mine') }), 403); assert.equal(await edit('jon', { people: arr(['gia', 'jon']) }), 403, 'joining uninvited'); assert.equal(await edit('hal', { people: arr(['hal']), invited: arr([]) }), 403, 'pushing others out');
    assert.equal(await edit('hal', { people: arr(['gia', 'hal']), invited: arr([]) }), 200, 'joins');
    assert.equal(await edit('hal', { name: s('Ours'), look: s('wood') }), 200); assert.equal(await edit('hal', { by: s('hal') }), 403, 'taking over'); assert.equal(await edit('hal', { people: arr(['hal']) }), 403, 'removing the starter'); assert.equal(await call('hal', 'DELETE', `groups/${G}`), 403);
    const P2 = `groups/${G}/things`, fig = 'sm-bed-series--reading';
    assert.equal(await call('hal', 'PATCH', `${P2}/hal_0`, thing('hal', 'fig', fig)), 200); assert.equal(await call('gia', 'PATCH', `${P2}/gia_0`, thing('gia', 'want', fig)), 200); assert.equal(await call('gia', 'PATCH', `${P2}/gia_1`, thing('gia', 'pic', 'data:image/webp;base64,AAAA')), 200);
    for (const [why, id, f] of [['as someone else', 'gia_5', thing('gia', 'fig', fig)], ['wrong name on it', 'hal_5', thing('gia', 'fig', fig)], ['more than 40', 'hal_40', thing('hal', 'fig', fig)], ['script', 'hal_6', thing('hal', 'pic', 'data:text/html;base64,AAAA')], ['link', 'hal_6', thing('hal', 'pic', 'https://x.y/z.png')], ['huge', 'hal_6', thing('hal', 'pic', `data:image/png;base64,${'A'.repeat(60001)}`)], ['long note', 'hal_6', thing('hal', 'note', 'x'.repeat(91))], ['unknown kind', 'hal_6', thing('hal', 'run', 'x')], ['off the shelf', 'hal_6', thing('hal', 'note', 'x', { x: n(5000) })], ['giant', 'hal_6', thing('hal', 'note', 'x', { size: n(9000) })]]) assert.equal(await call('hal', 'PATCH', `${P2}/${id}`, f), 403, why);
    for (const who of [null, 'eve', 'jon', 'ivy']) { assert.equal(await call(who, 'GET', P2), 403, `${who} reads`); assert.equal(await call(who, 'PATCH', `${P2}/${who}_0`, thing(String(who), 'fig', fig)), 403, `${who} writes`); }
    const move = (who, id, f) => call(who, 'PATCH', `${P2}/${id}?${mask(f)}`, f);
    assert.equal(await move('gia', 'hal_0', { x: n(500), y: n(300) }), 200, 'anyone moves'); assert.equal(await move('gia', 'hal_0', { v: s('sm-bed-series--sleepy') }), 403, 'but not changes'); assert.equal(await move('gia', 'hal_0', { by: s('gia') }), 403);
    assert.equal(await call('hal', 'DELETE', `${P2}/gia_1`), 403, 'someone else’s sticker'); assert.equal(await call('hal', 'DELETE', `${P2}/gia_0`), 200, 'filling a wanted spot'); assert.equal(await call('gia', 'DELETE', `${P2}/hal_0`), 200, 'the starter tidies');
    // Finishing a set together: only I can say which of its figures I have.
    const part = (by, v) => thing(by, 'part', v, { x: n(0), y: n(0) });
    for (const [why, id, f] of [['as someone else', 'gia_7', part('gia', 'sm-bed-series:reading')], ['no set', 'hal_7', part('hal', 'reading')], ['odd text', 'hal_7', part('hal', 'sm-bed-series:<b>')], ['too long', 'hal_7', part('hal', `sm-bed-series:${'a'.repeat(3000)}`)]]) assert.equal(await call('hal', 'PATCH', `${P2}/${id}`, f), 403, why);
    assert.equal(await call('hal', 'PATCH', `${P2}/hal_7`, part('hal', 'sm-bed-series:')), 200); assert.equal(await move('hal', 'hal_7', { v: s('sm-bed-series:reading,sleepy') }), 200, 'found more'); assert.equal(await move('gia', 'hal_7', { v: s('sm-bed-series:') }), 403, 'for someone else');
    assert.equal(await move('hal', 'hal_7', { v: s('sm-yoga-series:tree') }), 403, 'another set'); assert.equal(await move('hal', 'hal_7', { k: s('note') }), 403); assert.equal(await move('hal', 'hal_7', { v: s('sm-bed-series:"') }), 403); assert.equal(await call('jon', 'PATCH', `${P2}/jon_7`, part('jon', 'sm-bed-series:')), 403, 'outsider');
    assert.equal(await call('hal', 'PATCH', `${P2}/hal_8`, thing('hal', 'note', 'hi')), 200); assert.equal(await move('hal', 'hal_8', { v: s('sm-bed-series:') }), 403, 'notes stay as written');
    const find = async (who, field) => (await fetch(`http://${host}/v1/${root}:runQuery`, { method: 'POST', headers: { Authorization: `Bearer ${token(who)}` }, body: JSON.stringify({ structuredQuery: { from: [{ collectionId: 'groups' }], ...(field && { where: { fieldFilter: { field: { fieldPath: field }, op: 'ARRAY_CONTAINS', value: s(who) } } }), limit: 20 } }) })).status;
    assert.equal(await find('hal', 'people'), 200); assert.equal(await find('hal', 'invited'), 200); assert.notEqual(await find('hal'), 200, 'listing every group');
    assert.equal(await edit('gia', { invited: arr(['jon']) }), 200); assert.equal(await edit('jon', { invited: arr([]) }), 200, 'says no');
    assert.equal(await edit('gia', { people: arr(['hal']) }), 403, 'leaving without passing it on'); assert.equal(await edit('gia', { people: arr(['hal']), by: s('hal') }), 200); assert.equal(await call('gia', 'GET', P2), 403, 'gone means gone'); assert.equal(await call('hal', 'DELETE', `groups/${G}`), 200);
  });
  await t.test('guestbooks', async () => {
    const W = 'walls/gia', N = `${W}/notes`, x = (by, more) => ({ by: s(by), name: s('N'), k: s('note'), v: s('hi'), c: n(0), t: n(1), ...more });
    await admin('links/gia_hal', link('gia', 'hal', 'gia', 'hal_1', true)); await admin('links/gia_jon', link('gia', 'jon', 'gia', 'jon_1', true)); await admin('links/gia_ivy', link('gia', 'ivy', 'gia', 'ivy_1', false));
    assert.equal(await call('hal', 'PATCH', `${N}/hal_0`, x('hal')), 200); assert.equal(await call('jon', 'PATCH', `${N}/jon_0`, x('jon', { k: s('pack'), v: s('s4') })), 200); assert.equal(await call('hal', 'GET', N), 200);
    for (const who of [null, 'eve', 'ivy']) { assert.equal(await call(who, 'GET', N), 403, `${who} reads`); assert.equal(await call(who, 'GET', W), 403); assert.equal(await call(who, 'PATCH', `${N}/${who}_0`, x(String(who))), 403, `${who} writes`); }
    for (const [why, id, f] of [['as someone else', 'jon_1', x('jon')], ['wrong name on it', 'hal_1', x('jon')], ['more than ten', 'hal_10', x('hal')], ['long', 'hal_1', x('hal', { v: s('x'.repeat(141)) })], ['empty', 'hal_1', x('hal', { v: s('') })], ['script', 'hal_1', x('hal', { k: s('pic'), v: s('data:text/html;base64,AAAA') })], ['link', 'hal_1', x('hal', { k: s('pic'), v: s('https://x.y/z.png') })], ['odd kind', 'hal_1', x('hal', { k: s('html') })], ['odd color', 'hal_1', x('hal', { c: n(9) })], ['extra', 'hal_1', x('hal', { z: s('') })], ['over a friend’s', 'jon_0', x('hal')]]) assert.equal(await call('hal', 'PATCH', `${N}/${id}`, f), 403, why);
    assert.equal(await call('hal', 'DELETE', `${N}/jon_0`), 403, 'someone else’s'); assert.equal(await call('gia', 'DELETE', `${N}/jon_0`), 200, 'anything in mine'); assert.equal(await call('hal', 'PATCH', W, { on: b(true) }), 403); assert.equal(await call('gia', 'PATCH', W, { on: s('no') }), 403);
    assert.equal(await call('gia', 'PATCH', W, { on: b(false) }), 200); assert.equal(await call('hal', 'GET', N), 403, 'off is off'); assert.equal(await call('hal', 'PATCH', `${N}/hal_1`, x('hal')), 403); assert.equal(await call('gia', 'GET', N), 200);
    assert.equal(await call('hal', 'DELETE', `${N}/hal_0`), 200, 'my own, even then'); assert.equal(await call('hal', 'DELETE', `${N}/hal_5`), 200, 'nothing there'); assert.equal(await call('gia', 'PATCH', W, { on: b(true) }), 200); assert.equal(await call('hal', 'GET', N), 200);
    for (const l of ['gia_hal', 'gia_jon', 'gia_ivy']) await admin(`links/${l}`, null).catch(() => {});
  });
  await t.test('rooms', async () => {
    const room = (more) => ({ data: s('{}'), shown: b(false), updated: n(1), ...more });
    await admin('links/gia_hal', link('gia', 'hal', 'gia', 'hal_1', true)); await admin('links/gia_ivy', link('gia', 'ivy', 'gia', 'ivy_1', false));
    assert.equal(await call('gia', 'PATCH', 'rooms/gia', room()), 200); assert.equal(await call('gia', 'GET', 'rooms/gia'), 200); assert.equal(await call('hal', 'GET', 'rooms/gia'), 403, 'not open'); assert.equal(await call('hal', 'GET', 'rooms/jon'), 403, 'none there');
    assert.equal(await call('gia', 'PATCH', 'rooms/gia', room({ shown: b(true) })), 200); assert.equal(await call('hal', 'GET', 'rooms/gia'), 200, 'open'); for (const who of [null, 'eve', 'ivy']) assert.equal(await call(who, 'GET', 'rooms/gia'), 403, `${who} visits`);
    assert.equal(await call('hal', 'PATCH', 'rooms/gia', room()), 403, 'redecorating someone else’s'); assert.equal(await call('hal', 'DELETE', 'rooms/gia'), 403); assert.equal(await call('eve', 'PATCH', 'rooms/eve', room()), 403, 'no code');
    for (const bad of [{ extra: s('x') }, { data: s('x'.repeat(700001)) }, { shown: s('yes') }, { updated: s('1') }]) assert.equal(await call('gia', 'PATCH', 'rooms/gia', room(bad)), 403); assert.notEqual(await call('hal', 'GET', 'rooms'), 200, 'listing every room');
    assert.equal(await call('gia', 'DELETE', 'rooms/gia'), 200);
  });
  await t.test('gift swaps', async () => {
    const G = 'swapswap1234', P = `swaps/${G}`, name = (p) => `${root}/${p}`, arr = (l) => ({ arrayValue: { values: l.map(s) } }), mask = (f) => Object.keys(f).map((k) => `updateMask.fieldPaths=${k}`).join('&'), soon = Date.now() + 864e5;
    const swap = (more) => ({ name: s('Gifts'), budget: n(12), when: n(soon), by: s('gia'), people: arr(['gia']), invited: arr([]), made: n(1), drawn: b(false), ready: n(0), round: n(0), ...more }), edit = (who, f) => call(who, 'PATCH', `${P}?${mask(f)}`, f);
    const card = (more) => ({ name: s('N'), avatar: s('a1'), wish: s('[]'), have: s('[]'), ...more }), give = (to, more) => ({ to: s(to), got: b(false), round: n(1), ...more });
    const change = (f, id = G) => ({ ...set(`swaps/${id}`, f), updateMask: { fieldPaths: Object.keys(f) } }), join = (who, people, invited) => commit(who, [change({ people: arr(people), invited: arr(invited) }), set(`${P}/cards/${who}`, card())]);
    await admin('links/gia_hal', link('gia', 'hal', 'gia', 'hal_1', true)); await admin('links/gia_jon', link('gia', 'jon', 'gia', 'jon_1', true));
    for (const [why, bad] of [['putting others in', { people: arr(['gia', 'hal']) }], ['invited at once', { invited: arr(['hal']) }], ['for someone else', { by: s('hal') }], ['no budget', { budget: n(0) }], ['big budget', { budget: n(501) }], ['already drawn', { drawn: b(true) }], ['extra', { extra: s('x') }]]) assert.equal(await call('gia', 'PATCH', P, swap(bad)), 403, why);
    assert.equal(await call('eve', 'PATCH', P, swap({ by: s('eve'), people: arr(['eve']) })), 403, 'no code'); assert.equal(await call('gia', 'PATCH', P, swap()), 200); assert.equal(await call('gia', 'PATCH', `${P}/cards/gia`, card()), 200);
    assert.equal(await edit('gia', { people: arr(['gia', 'hal']) }), 403, 'adding without asking'); assert.equal(await edit('gia', { invited: arr(['ivy']) }), 403, 'not a friend'); assert.equal(await edit('gia', { invited: arr(['hal']) }), 200); assert.equal(await edit('gia', { invited: arr(['hal', 'jon']) }), 200);
    const draw = (who, m, more, round = 1) => commit(who, [change({ drawn: b(true), ready: n(0), round: n(round), ...more }), ...Object.entries(m).map(([a, z]) => set(`${P}/drawn/${a}`, give(z, { round: n(round) })))]);
    assert.equal(await draw('gia', { gia: 'hal', hal: 'gia' }), 403, 'before everyone answered');
    assert.equal(await call('hal', 'GET', P), 200, 'sees the invite'); assert.equal(await call('hal', 'GET', `${P}/cards/gia`), 403, 'but no wishlists yet'); assert.equal(await call('hal', 'PATCH', `${P}/cards/hal`, card()), 403, 'a card without joining'); assert.equal(await call('ivy', 'GET', P), 403);
    assert.equal(await join('ivy', ['gia', 'ivy'], ['hal', 'jon']), 403, 'joining uninvited'); assert.equal(await commit('hal', [change({ people: arr(['gia', 'hal', 'jon']), invited: arr([]) })]), 403, 'saying yes for someone else');
    assert.equal(await join('hal', ['gia', 'hal'], ['jon']), 200); assert.equal(await join('jon', ['gia', 'hal', 'jon'], []), 200);
    assert.equal(await call('hal', 'GET', `${P}/cards/gia`), 200); assert.equal(await call('hal', 'PATCH', `${P}/cards/gia`, card()), 403, 'someone else’s wishlist'); assert.equal(await call('ivy', 'GET', `${P}/cards/gia`), 403);
    const ring = { gia: 'hal', hal: 'jon', jon: 'gia' };
    assert.equal(await draw('hal', ring), 403, 'only the starter draws'); assert.equal(await draw('gia', { ...ring, gia: 'gia' }), 403, 'drawing yourself'); assert.equal(await draw('gia', { ...ring, ivy: 'gia' }), 403, 'an outsider'); assert.equal(await draw('gia', ring, { round: n(5) }), 403, 'wrong round'); assert.equal(await call('gia', 'PATCH', `${P}/drawn/gia`, give('hal')), 403, 'without drawing');
    assert.equal(await draw('gia', ring), 200); assert.equal(await draw('gia', ring, {}, 2), 403, 'drawing again to get someone else'); assert.equal(await call('gia', 'PATCH', `${P}/drawn/gia`, give('jon')), 403, 'swapping my person');
    for (const w of ['gia', 'hal', 'jon']) for (const o of ['gia', 'hal', 'jon']) assert.equal(await call(w, 'GET', `${P}/drawn/${o}`), w === o ? 200 : 403, `${w} opens ${o}`);
    for (const w of ['gia', 'hal', 'ivy', null]) assert.equal(await call(w, 'GET', `${P}/drawn`), 403, `${w} lists the draw`);
    assert.equal(await edit('gia', { when: n(1) }), 403, 'bringing the reveal forward'); assert.equal(await edit('gia', { when: n(soon + 5) }), 200, 'later is fine'); assert.equal(await edit('hal', { name: s('Mine') }), 403);
    const got = (who, yes, ready, to = ring[who]) => commit(who, [set(`${P}/drawn/${who}`, give(to, { got: b(yes) })), change({ ready: n(ready) })]);
    assert.equal(await edit('hal', { ready: n(1) }), 403, 'counting without a gift'); assert.equal(await call('hal', 'PATCH', `${P}/drawn/hal`, give('jon', { got: b(true) })), 403, 'a gift without counting'); assert.equal(await got('hal', true, 3), 403, 'counting three'); assert.equal(await got('hal', true, 1, 'gia'), 403, 'changing who');
    assert.equal(await got('hal', true, 1), 200); assert.equal(await got('jon', true, 2), 200); assert.equal(await got('jon', false, 1), 200);
    assert.equal(await edit('jon', { people: arr(['gia', 'hal']) }), 403, 'leaving but keeping the draw'); assert.equal(await commit('jon', [change({ people: arr(['gia', 'hal']), by: s('gia'), drawn: b(false), ready: n(0) }), { delete: name(`${P}/cards/jon`) }, { delete: name(`${P}/drawn/jon`) }]), 200, 'drops out'); assert.equal(await call('jon', 'GET', P), 403);
    assert.equal(await draw('gia', { gia: 'hal', hal: 'gia' }, {}, 2), 200, 'drawn again'); await admin(`${P}?updateMask.fieldPaths=when`, { when: n(Date.now() - 1000) }); assert.equal(await call('hal', 'GET', `${P}/drawn/gia`), 200, 'the day itself'); assert.equal(await call('hal', 'GET', `${P}/drawn`), 200); assert.equal(await call('jon', 'GET', `${P}/drawn`), 403);
    const find = async (who, field) => (await fetch(`http://${host}/v1/${root}:runQuery`, { method: 'POST', headers: { Authorization: `Bearer ${token(who)}` }, body: JSON.stringify({ structuredQuery: { from: [{ collectionId: 'swaps' }], ...(field && { where: { fieldFilter: { field: { fieldPath: field }, op: 'ARRAY_CONTAINS', value: s(who) } } }), limit: 20 } }) })).status;
    assert.equal(await find('hal', 'people'), 200); assert.equal(await find('hal', 'invited'), 200); assert.notEqual(await find('hal'), 200, 'listing every swap');
    assert.equal(await call('hal', 'DELETE', P), 403); assert.equal(await commit('gia', [...['gia', 'hal'].flatMap((u) => [{ delete: name(`${P}/cards/${u}`) }, { delete: name(`${P}/drawn/${u}`) }]), { delete: name(P) }]), 200, 'called off');
    // Eight people is the most, and it all has to fit in one go.
    const all = ['gia', 'hal', 'jon', 'ivy', 'p5', 'p6', 'p7', 'p8'], full = 'swapswap8888'; await admin(`swaps/${full}`, swap({ people: arr(all) }));
    assert.equal(await commit('gia', [change({ drawn: b(true), ready: n(0), round: n(1) }, full), ...all.map((a, i) => set(`swaps/${full}/drawn/${a}`, give(all[(i + 1) % 8])))]), 200, 'eight people'); assert.equal(await call('hal', 'GET', `swaps/${full}/drawn/hal`), 200); assert.equal(await call('gia', 'GET', `swaps/${full}/drawn/hal`), 403);
    assert.equal(await commit('gia', [...all.flatMap((u) => [{ delete: name(`swaps/${full}/cards/${u}`) }, { delete: name(`swaps/${full}/drawn/${u}`) }]), { delete: name(`swaps/${full}`) }]), 200, 'calling off a full one');
  });
  await t.test('comments, votes and photos in the feed', async () => {
    const say = (by, k = 'say', v = 'hi', more) => ({ by: s(by), name: s('N'), post: s('a-1'), k: s(k), v: s(v), t: n(5), ...more }), T = 'feeds/hal/talk'; // hal and gia are friends, jon and hal are not
    assert.equal(await call('gia', 'PATCH', `${T}/gia_0`, say('gia')), 200); assert.equal(await call('gia', 'PATCH', `${T}/gia_v-q-1`, say('gia', 'vote', 'x')), 200); assert.equal(await call('hal', 'PATCH', `${T}/hal_0`, say('hal')), 200);
    for (const [why, id, f] of [['as someone else', 'hal_1', say('hal')], ['name mismatch', 'gia_1', say('hal')], ['too many', 'gia_100', say('gia')], ['too long', 'gia_1', say('gia', 'say', 'x'.repeat(201))], ['odd kind', 'gia_1', say('gia', 'run')], ['odd post', 'gia_1', say('gia', 'say', 'x', { post: s('../x') })], ['extra', 'gia_1', say('gia', 'say', 'x', { extra: s('x') })]]) assert.equal(await call('gia', 'PATCH', `${T}/${id}`, f), 403, why);
    for (const who of [null, 'eve', 'jon']) { assert.equal(await call(who, 'GET', T), 403, `${who} reads`); assert.equal(await call(who, 'PATCH', `${T}/${who}_0`, say(String(who))), 403, `${who} writes`); }
    assert.equal(await call('gia', 'GET', T), 200); assert.equal(await call('gia', 'DELETE', `${T}/hal_0`), 403, 'deleting someone else’s'); assert.equal(await call('hal', 'DELETE', `${T}/gia_0`), 200, 'your own post, your call'); assert.equal(await call('gia', 'DELETE', `${T}/gia_v-q-1`), 200);
    const F = 'feeds/hal/photos', img = { data: s('data:image/jpeg;base64,AAAA') };
    assert.equal(await call('hal', 'PATCH', `${F}/p-1`, img), 200); assert.equal(await call('gia', 'GET', `${F}/p-1`), 200); assert.equal(await call('gia', 'GET', F), 403, 'listing'); assert.equal(await call('jon', 'GET', `${F}/p-1`), 403); assert.equal(await call('gia', 'PATCH', `${F}/p-1`, img), 403); assert.equal(await call('gia', 'DELETE', `${F}/p-1`), 403);
    for (const d of ['https://x.y/z.png', 'data:text/html;base64,AAAA', `data:image/png;base64,${'A'.repeat(150001)}`]) assert.equal(await call('hal', 'PATCH', `${F}/p-2`, { data: s(d) }), 403);
  });
  await t.test('pets and their visits', async () => {
    const card = (open, d = '{}', more) => ({ data: s(d), open: b(open), updated: n(1), ...more }), trip = (by, more) => ({ by: s(by), data: s('{}'), t: n(5), back: s(''), ...more }), V = 'pets/hal/visits'; // hal and gia are friends, jon and hal are not
    assert.equal(await call('gia', 'PATCH', 'pets/hal', card(true)), 403, 'someone else’s card'); assert.equal(await call('eve', 'PATCH', 'pets/eve', card(true)), 403, 'without a code');
    assert.equal(await call('gia', 'PATCH', `${V}/gia`, trip('gia')), 403, 'before there is a card'); assert.equal(await call('hal', 'PATCH', 'pets/hal', card(false)), 200);
    assert.equal(await call('gia', 'GET', 'pets/hal'), 403, 'closed'); assert.equal(await call('gia', 'PATCH', `${V}/gia`, trip('gia')), 403, 'visiting while closed'); assert.equal(await call('hal', 'GET', 'pets/hal'), 200);
    for (const [why, f] of [['too long', card(true, 'x'.repeat(2001))], ['extra', card(true, '{}', { x: s('') })], ['no open', { data: s('{}'), updated: n(1) }], ['odd open', card(true, '{}', { open: s('yes') })]]) assert.equal(await call('hal', 'PATCH', 'pets/hal', f), 403, why);
    assert.equal(await call('hal', 'PATCH', 'pets/hal', card(true)), 200); assert.equal(await call('gia', 'GET', 'pets/hal'), 200); for (const w of [null, 'eve', 'jon']) { assert.equal(await call(w, 'GET', 'pets/hal'), 403, `${w} looks`); assert.equal(await call(w, 'PATCH', `${V}/${w}`, trip(String(w))), 403, `${w} visits`); }
    assert.equal(await call('gia', 'GET', 'pets'), 403, 'listing every pet');
    for (const [why, id, f] of [['as someone else', 'jon', trip('gia')], ['signed as someone else', 'gia', trip('hal')], ['too long', 'gia', trip('gia', { data: s('x'.repeat(601)) })], ['with an answer', 'gia', trip('gia', { back: s('s1') })], ['extra', 'gia', trip('gia', { x: s('') })]]) assert.equal(await call('gia', 'PATCH', `${V}/${id}`, f), 403, why);
    assert.equal(await call('gia', 'PATCH', `${V}/gia`, trip('gia')), 200); assert.equal(await call('hal', 'PATCH', `${V}/hal`, trip('hal')), 403, 'visiting myself'); assert.equal(await call('gia', 'GET', V), 403, 'who else is there'); assert.equal(await call('hal', 'GET', V), 200); assert.equal(await call('jon', 'GET', `${V}/gia`), 403);
    const back = (who, v) => call(who, 'PATCH', `${V}/gia?updateMask.fieldPaths=back`, { back: s(v) });
    assert.equal(await back('gia', 's1'), 403, 'answering myself'); assert.equal(await back('jon', 's1'), 403); assert.equal(await back('hal', '<b>'), 403, 'an odd snack'); assert.equal(await back('hal', 's'.repeat(13)), 403); assert.equal(await call('hal', 'PATCH', `${V}/gia`, trip('gia', { data: s('mine'), back: s('s1') })), 403, 'changing what it brought');
    assert.equal(await back('hal', 's1'), 200); assert.equal(await call('gia', 'GET', `${V}/gia`), 200); assert.equal(await call('jon', 'DELETE', `${V}/gia`), 403); assert.equal(await call('gia', 'DELETE', `${V}/gia`), 200);
    assert.equal(await call('gia', 'PATCH', `${V}/gia`, trip('gia')), 200); assert.equal(await call('hal', 'DELETE', `${V}/gia`), 200, 'sent home'); assert.equal(await call('gia', 'DELETE', 'pets/hal'), 403); assert.equal(await call('hal', 'DELETE', 'pets/hal'), 200);
  });
});
