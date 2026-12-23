// Gift swaps: everyone draws one person and gets them a blind box.
//   swaps/<id>          name, budget, date and who is in it. Being asked isn't being in: that takes the person's own yes.
//   swaps/<id>/cards    what each person shares by joining: a name, a wishlist and what they already have.
//   swaps/<id>/drawn    who gives to whom. The database only opens a match for its giver, until the day itself.
import * as db from '../db.js';
import { store, doc, read, DOCS } from '../sync.js';
import { commit, put, find } from '../social.js';
import { ask } from '../pop.js';
import { nice, shift } from '../calendar.js';
import { app, first, friendList, list, meFirst, on, uid } from './core.js';
import { newPhoto } from './feed.js';

const MAX = 8, SECRET = 3, R = { all: null, at: 0, cards: new Map(), to: new Map(), shown: new Map(), seen: {} };
const isId = (id) => typeof id === 'string' && /^[a-z0-9]{12,24}$/.test(id), num = (v, lo, hi, d) => (Number.isFinite(v) ? Math.round(Math.min(hi, Math.max(lo, v))) : d);
const uids = (d, k) => (d.fields[k]?.arrayValue?.values || []).map((v) => v.stringValue).filter((u) => typeof u === 'string');
// Everything that arrives from another person goes through these.
const clean = (d) => { const f = read(d); return { id: d.name.split('/').pop(), name: String(f.name || 'Gift swap').slice(0, 40), budget: num(f.budget, 1, 500, 12), when: num(f.when, 0, 4e12, 0), by: String(f.by || ''), people: uids(d, 'people'), invited: uids(d, 'invited'), drawn: f.drawn === true, ready: num(f.ready, 0, MAX, 0), round: num(f.round, 0, 1e6, 0) }; };
const figs = (s) => { try { return [...new Set(db.wishes(JSON.parse(s)))].filter((id) => app.figOf.has(id)); } catch { return null; } };
const cleanCard = (d) => { const f = read(d); return { name: String(f.name || 'Someone').slice(0, 30), avatar: db.isAvatar(f.avatar) || app.figOf.has(f.avatar) ? f.avatar : '', wish: f.wish ? figs(f.wish) : null, have: f.have ? figs(f.have) : null }; };
const rows = async (field) => (await find.raw('swaps', field, 'ARRAY_CONTAINS', uid())).map(clean).filter((g) => isId(g.id));
const mineIn = () => (R.all || []).filter((g) => g.people.includes(uid())), asked = () => (R.all || []).filter((g) => g.invited.includes(uid())), get = (id) => mineIn().find((g) => g.id === id);
const day = (t) => { const d = new Date(t); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; }, midnight = (s) => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d).getTime(); };
const past = (g) => Date.now() >= g.when, left = (g) => Math.round((midnight(day(g.when)) - midnight(app.today())) / 864e5), inDays = (g) => { const n = left(g); return n < 0 ? nice(day(g.when)) : n === 0 ? 'today' : n === 1 ? 'tomorrow' : `in ${n} days`; };
// Not everyone in a swap is friends with everyone else, so names come from the cards too.
const byName = (g, u) => (u === uid() ? 'You' : app.esc(app.people.has(u) ? first(u) : R.cards.get(g.id)?.get(u)?.name.split(' ')[0] || 'Someone')), plain = (s) => { const t = document.createElement('i'); t.innerHTML = s; return t.textContent; };
const personOf = (g, u) => (u === uid() ? app.me() : app.people.get(u) || R.cards.get(g.id)?.get(u) || {});

/* ---- loading ---- */
export async function start() { R.seen = await db.getKV('swapSeen', {}); }
export async function sync() {
  if (Date.now() - R.at < 15e3 && R.all) return;
  try { const [a, b] = await Promise.all([rows('people'), rows('invited')]); R.all = [...a, ...b].sort((x, y) => x.when - y.when); R.at = Date.now(); } catch (e) { if (e.status !== 403) throw e; R.all = null; return; } // not switched on in this database yet
  await share().catch(() => {});
}
// My wishlist and shelf, the way my profile already shares them. Kept fresh until the day.
const card = () => { const h = app.have(), p = app.prof; return { name: (p.name || p.handle).slice(0, 30), avatar: p.avatar === 'photo' ? '' : p.avatar || '', wish: p.showWish ? JSON.stringify(h.wish) : '', have: p.showShelf ? JSON.stringify(h.shelf) : '' }; };
async function share() {
  const now = mineIn().filter((g) => left(g) >= 0); if (!now.length) return; const c = card(), key = JSON.stringify(c), sent = await db.getKV('swapCards', {}), next = {};
  for (const g of now) { if (sent[g.id] !== key) await commit([put(`swaps/${g.id}/cards/${uid()}`, c)]); next[g.id] = key; }
  if (JSON.stringify(sent) !== JSON.stringify(next)) await db.setKV('swapCards', next);
}
async function open(g) {
  const names = await store(`${doc(`swaps/${g.id}/cards`)}?pageSize=20&mask.fieldPaths=name&mask.fieldPaths=avatar`), had = R.cards.get(g.id), m = new Map((names?.documents || []).map((d) => { const u = d.name.split('/').pop(); return [u, { ...had?.get(u), ...(({ name, avatar }) => ({ name, avatar }))(cleanCard(d)) }]; })); R.cards.set(g.id, m);
  if (!g.drawn) { R.to.delete(g.id); return; }
  const d = await store(doc(`swaps/${g.id}/drawn/${uid()}`)), f = d && read(d);
  if (!f || f.round !== g.round || !g.people.includes(f.to) || f.to === uid()) { R.to.set(g.id, null); return; }
  const c = await store(doc(`swaps/${g.id}/cards/${f.to}`)); if (c) m.set(f.to, cleanCard(c)); R.to.set(g.id, { to: f.to, got: f.got === true });
}
const fresh = async (g) => { const d = await store(doc(`swaps/${g.id}`)); if (!d) throw new Error('That swap isn’t there anymore.'); return Object.assign(g, clean(d)); }, again = async () => { R.at = 0; await sync(); };
const change = (g, f) => put(`swaps/${g.id}`, f, { updateMask: { fieldPaths: Object.keys(f) }, currentDocument: { exists: true } }), gone = (g, u) => ['cards', 'drawn'].map((k) => ({ delete: doc(`swaps/${g.id}/${k}/${u}`) }));
// If two people answer at the same moment, the second one simply tries again.
const twice = async (g, make) => { for (let i = 0; ; i++) { await fresh(g); try { return await commit(make()); } catch (e) { if (i > 1 || e.status !== 403) throw e; await new Promise((r) => setTimeout(r, 200 + Math.random() * 500)); } } };
const others = (l) => l.filter((u) => u !== uid()), undo = (g) => (g.drawn && !past(g) ? { drawn: false, ready: 0 } : {});

/* ---- what people can do ---- */
const say = (g, yes) => twice(g, () => { if (!g.invited.includes(uid())) throw new Error('This invite was taken back.'); return yes ? [change(g, { people: [...g.people, uid()], invited: others(g.invited) }), put(`swaps/${g.id}/cards/${uid()}`, card())] : [change(g, { invited: others(g.invited) })]; });
const leave = (g) => twice(g, () => { const rest = others(g.people); return rest.length ? [change(g, { people: rest, ...(g.by === uid() && { by: rest[0] }), ...undo(g) }), ...gone(g, uid())] : [...gone(g, uid()), { delete: doc(`swaps/${g.id}`) }]; });
const remove = (g, u) => twice(g, () => [change(g, g.people.includes(u) ? { people: g.people.filter((x) => x !== u), ...undo(g) } : { invited: g.invited.filter((x) => x !== u) }), ...(g.people.includes(u) ? gone(g, u) : [])]);
async function callOff(g) { await fresh(g); for (const u of g.people) await commit(gone(g, u)); await commit([{ delete: doc(`swaps/${g.id}`) }]); }
// Everyone in one big circle, in a random order: nobody can get themselves, and everyone gets exactly one gift.
export function circle(people) { const l = [...people]; for (let i = l.length - 1; i > 0; i--) { const j = Math.floor((crypto.getRandomValues(new Uint32Array(1))[0] / 2 ** 32) * (i + 1)); [l[i], l[j]] = [l[j], l[i]]; } return l.map((u, i) => [u, l[(i + 1) % l.length]]); }
async function draw(g) {
  await fresh(g); if (g.drawn) return; if (g.invited.length) throw new Error('Someone hasn’t answered yet.'); if (g.people.length < 2) throw new Error('A swap needs at least two people.'); if (past(g)) throw new Error('That date has passed. Pick a later one first.');
  await commit([change(g, { drawn: true, ready: 0, round: g.round + 1 }), ...circle(g.people).map(([from, to]) => put(`swaps/${g.id}/drawn/${from}`, { to, got: false, round: g.round + 1 }))]);
}
const mark = (g, got) => { const t = R.to.get(g.id); return commit([put(`swaps/${g.id}/drawn/${uid()}`, { got }, { updateMask: { fieldPaths: ['got'] }, currentDocument: { exists: true } }), { transform: { document: doc(`swaps/${g.id}`), fieldTransforms: [{ fieldPath: 'ready', increment: { integerValue: got ? '1' : '-1' } }] }, currentDocument: { exists: true } }]).then(() => { t.got = got; }); };
// For when an account is deleted.
export async function leaveAll() { R.at = 0; await sync(); for (const g of asked()) await say(g, false); for (const g of mineIn()) await leave(g); }
export const reset = () => { Object.assign(R, { all: null, at: 0, seen: {} }); for (const m of [R.cards, R.to, R.shown]) m.clear(); };

/* ---- on the Friends page ---- */
const unseen = (g) => g.drawn && !past(g) && R.seen[g.id] !== g.round;
export const news = () => asked().length + mineIn().filter(unseen).length;
const status = (g) => (past(g) ? (g.drawn ? (left(g) === 0 ? 'It’s swap day!' : 'All done') : 'The date has passed') : g.drawn ? `${unseen(g) ? 'Names are drawn! ' : ''}${g.ready} of ${g.people.length} gifts ready` : g.invited.length ? `Waiting for ${g.invited.length} ${g.invited.length === 1 ? 'answer' : 'answers'}` : g.people.length < 2 ? 'Nobody else is in yet' : 'Ready to draw names');
const faces = (g) => `<span class="faces">${g.people.slice(0, 5).map((u) => app.face(personOf(g, u))).join('')}</span>`;
export function page() {
  if (!R.all || !friendList().length && !R.all.length) return '';
  return `<h2>Gift swaps</h2>${asked().map((g) => `<div class="note"><p><b>${byName(g, g.by)}</b> invited you to <b>${app.esc(g.name)}</b>, a gift swap. Everyone gets one person a blind box for about $${g.budget}. You swap on ${nice(day(g.when))}.</p><p class="soft small">${g.people.length === 1 ? 'One person is' : `${g.people.length} people are`} in so far. If you join, everyone in it sees ${list(['your name', ...(app.prof.showWish ? ['wishlist'] : []), ...(app.prof.showShelf ? ['figures'] : [])])}.</p><div class="row"><button type="button" class="btn" data-swapin="${g.id}">Join</button><button type="button" class="btn alt" data-swapno="${g.id}">No thanks</button></div></div>`).join('')}
    ${mineIn().map((g) => `<a class="note group" href="#friends/swap-${g.id}">${faces(g)}<span><b>${app.esc(g.name)}</b><small>${status(g)} · ${past(g) ? nice(day(g.when)) : inDays(g)}</small></span><i aria-hidden="true">›</i></a>`).join('')}
    <button type="button" class="btn alt wide" data-newswap style="background:var(--card);margin-bottom:14px">${mineIn().length ? 'Start another swap' : 'Start a gift swap'}</button>`;
}
export function wire(root) {
  on(root, '[data-swapin]', async (b, d) => { await say(R.all.find((g) => g.id === d.swapin), true); await again(); app.dot(); app.toast('You’re in!'); location.hash = `#friends/swap-${d.swapin}`; });
  on(root, '[data-swapno]', async (b, d) => { await say(R.all.find((g) => g.id === d.swapno), false); await again(); app.dot(); app.render(true); });
  on(root, '[data-newswap]', () => settings(null));
}

/* ---- name, budget, date and people ---- */
const $ = (s, r = document) => r.querySelector(s), sheet = () => $('#sheet');
function settings(g) {
  const start = !!g && g.by === uid(), room = MAX - (g ? g.people.length + g.invited.length : 1), free = g?.drawn ? [] : friendList().filter((l) => !g || !g.people.includes(l.who) && !g.invited.includes(l.who)), first = shift(app.today(), 1);
  const who = (u, small, out) => `<li>${app.face(personOf(g, u))}<span><b>${byName(g, u)}</b><small>${small}</small></span>${out ? `<button type="button" class="btn alt" data-kick="${app.esc(u)}" aria-label="Remove ${byName(g, u)}">Remove</button>` : ''}</li>`;
  app.panel(g ? 'Swap settings' : 'Start a gift swap', `<form id="gs" novalidate>${g && !start ? '' : `<label>Name<input name="name" maxlength="40" autocomplete="off" value="${app.esc(g?.name || '')}" placeholder="Holiday swap"></label>
    <div class="two"><label>Budget ($)<input name="budget" inputmode="numeric" maxlength="3" autocomplete="off" value="${g?.budget || 12}" ${g?.drawn ? 'disabled' : ''}></label><label>Swap date<input type="hidden" data-date name="when" value="${g ? day(g.when) : shift(app.today(), 14)}"></label></div>${g?.drawn ? '<p class="soft small">Names are drawn, so the date can only move later.</p>' : ''}`}
    ${g ? `<div class="field"><span>Who’s in</span><ul class="codes ppl">${g.people.map((u) => who(u, u === g.by ? 'Started it' : 'Joined', start && u !== uid())).join('')}${g.invited.map((u) => who(u, 'Invited, hasn’t answered yet', start)).join('')}</ul></div>` : ''}
    ${g && !start || g?.drawn ? '' : `<div class="field"><span>Invite friends</span>${free.length && room > 0 ? `<p class="soft small" style="font-weight:400;margin:4px 0">Up to ${MAX} people. Nobody is in until they tap Join.</p>${free.map((l) => `<label class="tick"><input type="checkbox" name="inv" value="${app.esc(l.who)}">${app.esc(app.people.get(l.who).name || app.people.get(l.who).handle)}</label>`).join('')}` : `<p class="soft small" style="font-weight:400;margin:4px 0">${room > 0 ? 'All your friends are already here.' : `It’s full. A swap holds ${MAX} people.`}</p>`}</div>`}
    <p class="err" role="alert"></p>${g && !start ? '' : `<div class="save"><button class="btn wide">${g ? 'Save' : 'Send invites'}</button></div>`}${g ? `<p style="text-align:center"><button type="button" class="link" id="sleave">Leave this swap</button>${start ? ' <button type="button" class="link" id="soff">Delete it for everyone</button>' : ''}</p>` : ''}</form>`);
  const f = $('#gs'), err = $('.err', f), redraw = g?.drawn && !past(g) ? ' Names will have to be drawn again, so anything already bought may end up with someone else.' : '';
  const finish = async (go) => { await again(); app.close(); app.dot(); if (go) location.hash = go; else app.render(true); };
  on(sheet(), '[data-kick]', async (b, d) => { const isIn = g.people.includes(d.kick); if (!await ask(`Remove ${plain(byName(g, d.kick))}?`, isIn ? `They won’t be part of this swap anymore.${redraw}` : 'Their invite is taken back.', 'Remove')) return; await remove(g, d.kick); await finish(); app.toast('Removed'); });
  if (g) on(sheet(), '#sleave', async () => { if (!await ask('Leave this swap?', others(g.people).length ? `The others carry on without you.${redraw}` : 'You’re the only one here, so the swap will be deleted.', 'Leave')) return; await leave(g); await finish('#friends'); app.toast('You left the swap'); });
  if (start) on(sheet(), '#soff', async () => { if (!await ask('Delete this swap?', 'It disappears for everyone in it.', 'Delete')) return; await callOff(g); await finish('#friends'); app.toast('Swap deleted'); });
  f.onsubmit = async (e) => {
    e.preventDefault(); if (g && !start) return; const b = $('.save button', f), no = (t) => { err.textContent = t; }, x = f.elements, name = x.name.value.trim(), budget = Number(x.budget.value), date = x.when.value, invite = [...f.querySelectorAll('[name=inv]:checked')].map((c) => c.value);
    if (!name) return no('Give the swap a name first.'); if (!/^\d+$/.test(x.budget.value.trim()) || budget < 1 || budget > 500) return no('Set a budget from $1 to $500.');
    const moved = !g || date !== day(g.when); if (!date || moved && date < first) return no('Pick a date from tomorrow on.'); if (g?.drawn && midnight(date) < g.when && moved) return no('Names are drawn, so the date can only move later.');
    if (!g && !invite.length) return no('Invite at least one friend.'); if (invite.length > room) return no(`There’s room for ${room} more.`);
    b.disabled = true; no('');
    try {
      let at = g; const when = moved ? midnight(date) : g.when;
      if (g) await commit([change(g, { name, budget, when })]);
      else { at = { id: crypto.randomUUID().replace(/-/g, '').slice(0, 20), people: [uid()], invited: [] }; await commit([put(`swaps/${at.id}`, { name, budget, when, by: uid(), people: [uid()], invited: [], made: Date.now(), drawn: false, ready: 0, round: 0 }, { currentDocument: { exists: false } })]); }
      for (const u of invite) await twice(at, () => [change(at, { invited: [...at.invited, u] })]);
      await finish(g ? '' : `#friends/swap-${at.id}`); app.toast(invite.length ? (invite.length > 1 ? 'Invites sent' : 'Invite sent') : 'Saved');
    } catch (x2) { if (f.isConnected) { no(x2.message); b.disabled = false; } }
  };
}

/* ---- one swap ---- */
const minis = (l, n = 60) => `<div class="shelf">${l.slice(0, n).map(app.card).join('')}${app.gaps(Math.min(n, l.length))}</div>${l.length > n ? `<p class="soft small">And ${l.length - n} more.</p>` : ''}`;
function forThem(g, t) {
  const c = R.cards.get(g.id)?.get(t.to), n = byName(g, t.to), have = new Set(c?.have || []), want = (c?.wish || []).filter((id) => !have.has(id));
  const near = c?.have ? app.catalog.map((s) => ({ s, need: s.figs.filter((f) => !have.has(f.id)) })).filter((x) => x.need.length && x.need.length <= x.s.figs.length / 2).sort((a, b) => a.need.length - b.need.length).slice(0, 3) : [];
  return `<div class="note pickd">${app.face(personOf(g, t.to), 'big')}<div><small>${g.people.length < SECRET ? 'You’re getting a gift for' : 'You drew'}</small><h2>${n}</h2><small>About $${g.budget}, ${past(g) ? nice(day(g.when)) : `${nice(day(g.when))} (${inDays(g)})`}</small></div></div>
    <button type="button" class="btn wide ${t.got ? 'alt' : ''}" data-gotit aria-pressed="${t.got}">${t.got ? '✓ You have their gift' : 'I have their gift'}</button><p class="soft small" style="text-align:center">${g.ready} of ${g.people.length} gifts are ready${g.people.length < SECRET ? '.' : `. ${t.got ? 'The others only see the number.' : 'Nobody sees whose.'}`}</p>
    <h2>${n}’s wishlist</h2>${want.length ? minis(want) : `<p class="soft">${c?.wish === null ? `${n} keeps their wishlist private.` : `${n} hasn’t wished for anything yet.`}</p>`}
    ${near.length ? `<h2>Close to finishing</h2>${near.map(({ s, need }) => `<div class="note"><p><b>${app.esc(s.name)}</b><br><span class="soft small">Missing ${need.length} of ${s.figs.length}</span></p><div class="minis">${need.slice(0, 5).map((f) => `<button type="button" class="mini" data-fig="${f.id}" aria-label="${app.esc(f.name)}">${app.pic(f.img)}</button>`).join('')}${need.length > 5 ? `<span>+${need.length - 5}</span>` : ''}</div></div>`).join('')}` : ''}
    <h2>What ${n} already has</h2>${c?.have ? (c.have.length ? `<label class="sr" for="hasq">Search what ${n} has</label><input id="hasq" type="search" placeholder="Check a figure or set" autocomplete="off"><div id="hasl">${minis(c.have, 15)}</div>` : '<p class="soft">Nothing yet, so anything works.</p>') : `<p class="soft">${n} keeps their shelf private.</p>`}`;
}
function reveal(g) {
  const l = R.shown.get(g.id); if (!l) return `<div class="note" style="text-align:center"><h2 style="margin-top:0">${left(g) === 0 ? 'It’s swap day!' : 'The swap is over'}</h2><p class="soft">Swapped your gifts? See who had who.</p><button type="button" class="btn wide" data-reveal>Show who had who</button></div>`;
  return `<h2>Who had who</h2>${l.map(([a, z]) => `<div class="note pair">${app.face(personOf(g, a))}<b>${byName(g, a)}</b><i aria-label="gave to">→</i><b>${z === uid() ? 'you' : byName(g, z)}</b>${app.face(personOf(g, z))}</div>`).join('')}<button type="button" class="btn alt wide" data-swapphoto style="background:var(--card)">Share a photo in the Feed</button>`;
}
function waiting(g) {
  const n = g.people.length, start = g.by === uid();
  if (past(g)) return `<p class="soft">The date passed before names were drawn. ${start ? 'Pick a later one in the settings.' : `${byName(g, g.by)} can pick a later one.`}</p>`;
  return `<ul class="codes ppl">${g.people.map((u) => `<li>${app.face(personOf(g, u))}<span><b>${byName(g, u)}</b><small>In</small></span></li>`).join('')}${g.invited.map((u) => `<li>${app.face(personOf(g, u))}<span><b>${byName(g, u)}</b><small>Hasn’t answered yet</small></span></li>`).join('')}</ul>
    ${g.invited.length ? '<p class="soft">Names can be drawn once everyone has answered.</p>' : n < 2 ? '<p class="soft">Nobody else is in yet. Invite someone in the settings.</p>' : `<p class="soft">${n < SECRET ? 'With two people it isn’t a secret: you each get the other a gift. Add a third person to draw names.' : 'Everyone’s in. Each person gets one name, and only they can see it. Whoever starts the draw can’t see the others either.'}</p>${start ? `<button type="button" class="btn wide" data-draw>${n < SECRET ? 'Start the swap' : 'Draw names'}</button>` : `<p class="soft small">${byName(g, g.by)} starts it.</p>`}`}`;
}
export function full(el, id) {
  const g = get(id), here = () => location.hash === `#friends/swap-${id}`;
  if (!g) { el.innerHTML = `<a class="back" href="#friends">‹ Friends</a><p>${R.all ? 'This swap isn’t available. You may need to accept the invite first.' : 'Loading…'}</p>`; if (!R.all) sync().then(() => { R.all ??= []; if (here()) app.render(true); }).catch((e) => { const p = $('p', el); if (p) p.textContent = e.message; }); return; }
  const ready = R.cards.has(id) && (!g.drawn || R.to.has(id)), t = R.to.get(id);
  el.innerHTML = `<a class="back" href="#friends">‹ Friends</a><div class="roomhead"><div><h1>${app.esc(g.name)}</h1><p class="soft small">${list(meFirst(g.people).map((u) => byName(g, u)))}. About $${g.budget} each, ${nice(day(g.when))}.</p></div>${faces(g)}</div><div class="row"><button type="button" class="btn alt" data-swapset>${g.by === uid() ? 'Settings and people' : 'Who’s in'}</button></div>
    ${!ready ? '<p class="soft" role="status">Loading…</p>' : g.drawn ? `${past(g) ? reveal(g) : ''}${t ? forThem(g, t) : past(g) ? '' : '<p class="soft">Your match didn’t come through. Ask whoever started the swap to remove someone and draw again.</p>'}` : waiting(g)}
    <p class="soft small" style="margin-top:26px">Shelfie doesn’t handle money or addresses. Work out together how to hand over or send the gifts.</p>`;
  if (!ready) open(g).then(() => { if (here()) app.render(true); }).catch((e) => { const p = $('[role=status]', el); if (p) p.textContent = e.message; });
  else if (unseen(g) && t) { R.seen = { ...Object.fromEntries(Object.entries(R.seen).filter(([k]) => get(k))), [g.id]: g.round }; db.setKV('swapSeen', R.seen).then(app.dot); }
  on(el, '[data-swapset]', () => settings(g)); on(el, '[data-swapphoto]', () => newPhoto(`${g.name}: look what I got!`));
  on(el, '[data-draw]', async () => { if (g.people.length >= SECRET && !await ask('Draw names now?', 'After this, nobody else can join unless names are drawn again.', 'Draw names')) return; await draw(g); await again(); await open(get(id)); if (here()) app.render(true); app.burst?.(); });
  on(el, '[data-gotit]', async () => { await mark(g, !t.got); await fresh(g); if (here()) app.render(true); });
  on(el, '[data-reveal]', async () => { const r = await store(`${doc(`swaps/${id}/drawn`)}?pageSize=20`); R.shown.set(id, (r?.documents || []).map((d) => [d.name.split('/').pop(), read(d)]).filter(([u, f]) => f.round === g.round && g.people.includes(u) && g.people.includes(f.to)).map(([u, f]) => [u, f.to])); if (here()) app.render(true); });
  const q = $('#hasq', el); if (q) q.oninput = () => { const w = q.value.toLowerCase().trim().split(/\s+/).filter(Boolean), l = R.cards.get(id).get(t.to).have, hit = w.length ? l.filter((x) => w.every((y) => `${app.figOf.get(x).name} ${app.seriesOf.get(x).name}`.toLowerCase().includes(y))) : l; $('#hasl').innerHTML = hit.length ? minis(hit, 15) : '<p class="soft">They don’t have that one.</p>'; };
}
let last = 0;
// While a swap is open, new answers and finished gifts show up by themselves.
export async function watch(id) {
  if (Date.now() - last < 25e3 || !get(id)) return; last = Date.now(); const pic = () => JSON.stringify([get(id), R.to.get(id)]), before = pic(); await again(); const g = get(id); if (g && pic() !== before) await open(g);
  if (pic() !== before && location.hash === `#friends/swap-${id}` && !$('dialog[open]') && !$('#hasq')?.value) app.render(true);
}
