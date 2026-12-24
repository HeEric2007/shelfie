// The Feed: what friends have been up to, with photos, polls, reactions and comments.
import * as db from '../db.js';
import { ask } from '../pop.js';
import { S, ago, app, first, friendList, list, mini, on, post, send, sharing, uid } from './core.js';
import * as day from './day.js';
import { PACK } from './sticker.js';
import { T, dropPost, load, photo, said, savePhoto, say, tidy, unsay, vote, votes } from './talk.js';

export const REACT = { heart: ['❤️', 'Love it'], star: ['⭐', 'Great find'], jealous: ['😭', 'So jealous'], laugh: ['😂', 'Funny'], wow: ['😮', 'Wow'], fire: ['🔥', 'Amazing'] };
const setName = (id) => app.esc(app.setOf(id).name), figName = (id) => app.esc(app.figOf.get(id).name), figs = (p) => `<div class="minis">${p.f.slice(0, 5).map(mini).join('')}${p.n > 5 ? `<span>+${p.n - 5}</span>` : ''}</div>`;
const setPic = (id) => { const s = app.setOf(id); return s.pic ? `<button type="button" class="setpic wide" data-series="${id}" aria-label="Open ${setName(id)}"><img src="${app.setPic(s)}" alt="" loading="lazy"></button>` : ''; };
function poll(p, who, mine) {
  const v = votes(who, p.id), my = v.find((x) => x.by === uid())?.v, show = mine || my, most = Math.max(1, ...p.f.map((f) => v.filter((x) => x.v === f).length));
  return `<div class="poll">${p.f.map((f) => { const l = v.filter((x) => x.v === f); return `<button type="button" ${mine || T.on !== true ? 'disabled' : ''} data-vote="${f}" data-of="${app.esc(who)}" data-post="${p.id}" aria-pressed="${my === f}">${app.pic(app.figOf.get(f).img)}<b>${figName(f)}</b>${show ? `<small>${l.length} vote${l.length === 1 ? '' : 's'}</small><i style="width:${(l.length / most) * 100}%"></i>` : '<small>Vote</small>'}</button>`; }).join('')}</div>`;
}
// How each kind of post reads. Nothing posts a `box` anymore, but older ones stay readable.
export const kinds = {
  add: (p) => ({ text: p.n > 1 ? `added ${p.n} figures` : `added ${figName(p.f[0])}`, body: figs(p) }),
  set: (p) => ({ text: `finished the ${setName(p.s)} set`, body: setPic(p.s) }),
  box: (p) => ({ text: `unboxed ${figName(p.f[0])} from ${setName(p.s)}`, body: figs(p) }),
  wish: (p, who, mine) => ({ text: `finally got ${p.n > 1 ? `${p.n} wishlist figures` : figName(p.f[0])}`, body: `<p class="soft small">Off ${mine ? 'your' : 'their'} wishlist and onto the shelf!</p>${figs(p)}` }),
  fav: (p) => ({ text: 'picked new favorites', body: figs(p) }),
  look: (p, who, mine) => ({ text: `changed ${mine ? 'your' : 'their'} shelf style to ${app.esc(db.THEMES[p.x] || 'Classic')}`, body: '' }),
  badge: (p) => ({ text: `earned a badge: <b>${app.esc(p.x)}</b>`, body: '' }),
  photo: (p, who) => ({ text: 'shared a photo', body: `${p.x ? `<p class="words2">${app.esc(p.x)}</p>` : ''}<div class="shotbox" data-photo="${p.id}" data-of="${app.esc(who)}"></div>${p.f.length ? figs(p) : ''}` }),
  poll: (p, who, mine) => ({ text: mine ? 'asked your friends' : 'wants your opinion', body: `<p class="words2">${app.esc(p.x)}</p>${poll(p, who, mine)}` }),
};
const SHARE = { add: 'New figures', set: 'Finished sets', wish: 'Wishlist finds', fav: 'New favorites', badge: 'Badges', look: 'Shelf style changes' };
const KNOWN = 2; // raised when badges are added, so having earned one long ago isn't announced as news
let off = new Set(), badges = null, seen = 0, from = '', openTalk = '', drafts = new Map();
export async function start() { off = new Set(await db.getKV('feedOff', [])); seen = await db.getKV('feedSeen', 0); badges = await db.getKV('badgesHad', null); if (await db.getKV('badgesKnown', 0) !== KNOWN) { badges = null; await db.setKV('badgesKnown', KNOWN); } }
export const tell = async (o) => { if (!off.has(o.k)) await post(o); };
export const gotWish = (ids) => tell({ id: `w-${app.today()}-${ids[0].slice(-24).replace(/^-+/, '')}`, k: 'wish', f: ids, n: ids.length });
export async function changed(was, now) {
  if (now.theme !== was.theme) await tell({ id: `l-${app.today()}`, k: 'look', x: now.theme });
  const fresh = now.favs.filter((f) => !was.favs.includes(f)); if (fresh.length) await tell({ id: `f-${app.today()}`, k: 'fav', f: fresh, n: fresh.length });
}
// Badges are worked out from the shelf, so a new one is whatever wasn't there last time.
export async function earned(names) { if (badges) for (const n of names.filter((x) => !badges.includes(x))) await tell({ id: `g-${n.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`, k: 'badge', x: n }); if (JSON.stringify(names) !== JSON.stringify(badges)) { badges = names; await db.setKV('badgesHad', names); } }

const everyone = () => [...friendList().flatMap((l) => (S.feeds.get(l.who)?.posts || []).map((p) => ({ who: l.who, p }))), ...S.mine.map((p) => ({ who: uid(), p }))].filter(({ p }) => kinds[p.k]);
export const unread = () => everyone().filter(({ who, p }) => who !== uid() && p.t > seen).length + (T.on ? [...(T.all.get(uid())?.values() || [])].filter((x) => x.by !== uid() && x.t > seen).length : 0);
export async function read() { const at = Date.now(); if (unread()) { seen = at; await db.setKV('feedSeen', at); } }
export async function sync() { if (T.on === null) await load().catch(() => {}); else if (T.on && Date.now() - T.at > 5 * 6e4) await load().catch(() => {}); await tidy().catch(() => {}); }

const personOf = (u, name) => (u === uid() ? app.me() : app.people.get(u) || { name });
function talk(who, p) {
  if (T.on !== true) return ''; const l = said(who, p.id), key = `${who}/${p.id}`, open = openTalk === key, part = open ? l : l.slice(-2);
  if (!open && !l.length && !['photo', 'poll'].includes(p.k)) return '';
  return `<div class="talk">${l.length > part.length ? `<button type="button" class="link" data-more="${app.esc(key)}">See all ${l.length} comments</button>` : ''}${part.map((x) => `<div class="say">${app.face(personOf(x.by, x.name))}<div><b>${x.by === uid() ? 'You' : app.named(x.by, app.esc(app.people.has(x.by) ? first(x.by) : x.name.split(' ')[0]))}</b> <small>${ago(x.t)}</small>${x.k === 'stick' ? `<img src="img/stickers/${x.v}.svg" alt="${PACK[x.v]} sticker">` : `<p>${app.esc(x.v)}</p>`}</div>${x.by === uid() || who === uid() ? `<button type="button" class="rid2" data-unsay="${app.esc(x.id)}" data-of="${app.esc(who)}" aria-label="Delete comment">×</button>` : ''}</div>`).join('')}
    <form class="inline" data-talk="${p.id}" data-of="${app.esc(who)}"><button type="button" class="btn alt" data-sticks aria-label="Send a sticker"><img src="img/stickers/s1.svg" alt=""></button><label><span class="sr">Comment</span><input name="t" maxlength="200" placeholder="Say something" autocomplete="off" enterkeyhint="send" value="${app.esc(drafts.get(key) || '')}"></label><button class="btn">Send</button></form></div>`;
}
function card({ who, p }) {
  const mine = who === uid(), person = mine ? app.me() : app.people.get(who), { text, body = '' } = kinds[p.k](p, who, mine), sent = S.sent.get(who)?.react[p.id];
  const quiet = T.on === true && !said(who, p.id).length && openTalk !== `${who}/${p.id}` && !['photo', 'poll'].includes(p.k), add = quiet ? `<button type="button" class="addsay" data-more="${app.esc(who)}/${p.id}" aria-label="Comment"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 5h14a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2h-8l-5 4v-4H5a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2z"/></svg></button>` : '';
  const got = mine ? Object.entries(REACT).map(([k, [icon]]) => [icon, [...S.inbox].filter(([, m]) => m.react[p.id] === k).map(([u]) => app.esc(first(u)))]).filter(([, l]) => l.length) : [];
  return `<article class="note post"><div class="by">${app.face(person)}<p>${mine ? '<b>You</b>' : `<a href="#friend/${app.esc(who)}"><b>${app.named(who, app.esc(first(who)))}</b></a>`} ${text}<small>${ago(p.t)}</small></p>${mine ? `<button type="button" class="rid2" data-unpost="${p.id}" aria-label="Delete this post">×</button>` : ''}</div>${body}${mine ? (got.length ? `<p class="got">${got.map(([icon, l]) => `<span>${icon} ${list(l)}</span>`).join('')}</p>` : '') + (add && `<div class="react">${add}</div>`)
    : `<div class="react">${Object.entries(REACT).map(([k, [icon, label]]) => `<button type="button" data-react="${k}" data-to="${app.esc(who)}" data-post="${p.id}" aria-pressed="${sent === k}" aria-label="${label}">${icon}</button>`).join('')}${add}</div>`}${talk(who, p)}</article>`;
}
export function full() {
  const people = friendList(); if (from && from !== uid() && !people.some((l) => l.who === from)) from = '';
  const all = everyone().filter((x) => !from || x.who === from); all.sort((a, b) => b.p.t - a.p.t);
  return `<div class="row feedacts">${T.on ? '<button type="button" class="btn" data-newphoto>Share a photo</button><button type="button" class="btn alt" data-newpoll>Ask friends</button>' : ''}<button type="button" class="btn alt" data-shares>What I share</button></div>
    ${from ? '' : day.draw()}
    ${people.length ? `<div class="chips from" role="group" aria-label="Whose posts">${[['', 'Everyone'], ...people.map((l) => [l.who, app.esc(first(l.who))]), [uid(), 'You']].map(([u, n]) => `<button type="button" data-from="${app.esc(u)}" aria-pressed="${from === u}">${n}</button>`).join('')}</div>` : ''}
    ${all.length ? all.slice(0, 40).map(card).join('') : `<p class="soft">${people.length ? 'Nothing here yet. Figures you and your friends add will show up here.' : 'Add a friend to see what they find.'}</p>`}${sharing() ? '' : '<p class="soft small">Your own activity is off. You can turn it on in Edit profile.</p>'}`;
}
export function wire(root) {
  day.wire(root);
  on(root, '[data-react]', async (b, { react, to, post }) => { await send(to, (m) => { if (m.react[post] === react) delete m.react[post]; else m.react[post] = react; }); b.parentNode.querySelectorAll('button').forEach((x) => x.setAttribute('aria-pressed', S.sent.get(to).react[post] === x.dataset.react)); });
  on(root, '[data-from]', (b, d) => { from = d.from; app.render(true); }); on(root, '[data-more]', (b, d) => { openTalk = d.more; app.render(true); document.querySelector(`[data-talk="${CSS.escape(d.more.split('/')[1])}"][data-of="${CSS.escape(d.more.split('/')[0])}"] input`)?.focus({ preventScroll: true }); });
  on(root, '[data-vote]', async (b, d) => { await vote(d.of, d.post, d.vote); app.render(true); });
  on(root, '[data-unsay]', async (b, d) => { if (!await ask('Delete this comment?', 'It disappears for everyone.', 'Delete')) return; await unsay(d.of, d.unsay); app.render(true); });
  on(root, '[data-unpost]', async (b, d) => { if (!await ask('Delete this post?', 'Its comments and reactions go too. Your collection stays the same.', 'Delete')) return; await post({ id: d.unpost, gone: true }); if (T.on) await dropPost(d.unpost); app.render(true); });
  root.querySelectorAll('[data-photo]').forEach(async (box) => { const src = await photo(box.dataset.of, box.dataset.photo); if (box.isConnected) box.innerHTML = src ? `<img src="${app.esc(src)}" alt="Photo">` : '<p class="soft small">This photo couldn’t load.</p>'; });
  root.querySelectorAll('[data-talk]').forEach((f) => {
    const { talk: id, of } = f.dataset, key = `${of}/${id}`, i = f.elements.t, go = async (k, v) => { const b = f.querySelector('.btn:last-child'); b.disabled = true; try { await say(of, id, k, v); drafts.delete(key); openTalk = key; i.blur(); app.render(true); } catch (e) { app.toast(e.message); b.disabled = false; } };
    i.oninput = () => drafts.set(key, i.value); f.onsubmit = (e) => { e.preventDefault(); if (i.value.trim()) go('say', i.value); };
    f.querySelector('[data-sticks]').onclick = () => { app.panel('Send a sticker', `<div class="stickers">${Object.entries(PACK).map(([k, n]) => `<button type="button" data-sendst="${k}" aria-label="${n}"><img src="img/stickers/${k}.svg" alt=""></button>`).join('')}</div>`); on(document.querySelector('#sheet'), '[data-sendst]', async (b, d) => { await go('stick', d.sendst); app.close(); }); };
  });
  on(root, '[data-newphoto]', () => newPhoto()); on(root, '[data-newpoll]', newPoll); on(root, '[data-shares]', shares);
}
const sheet = () => document.querySelector('#sheet'), fresh = (c) => `${c}-${crypto.randomUUID().slice(0, 12)}`, needOn = () => { if (sharing()) return false; app.toast('Turn on “My activity” in Edit profile first.'); return true; };
const shelfIds = () => [...new Set([...app.items].sort((a, b) => b.added - a.added).map((i) => i.figId))].filter((id) => app.figOf.has(id));
// `ready` is a picture that was already made, by the photo booth.
export function newPhoto(caption = '', ready = null) {
  if (needOn()) return; let data = '';
  app.panel('Share a photo', `<form id="pp" novalidate><div class="shotbox" id="prev" hidden></div><label class="btn alt wide" style="margin-bottom:12px"><span>Choose a photo</span><input class="sr" type="file" accept="image/*"></label><label>Caption<textarea name="x" rows="2" maxlength="200" placeholder="Look who I found!">${app.esc(caption)}</textarea></label><p class="soft small">All your friends can see it. Hidden details, like where it was taken, are removed.</p><p class="err" role="alert"></p><div class="save"><button class="btn wide">Share</button></div></form>`);
  const f = document.querySelector('#pp'), err = f.querySelector('.err');
  f.querySelector('[type=file]').onchange = (e) => { const file = e.target.files[0]; e.target.value = ''; if (file) use(file); };
  const use = async (file) => { try { data = await smaller(file); const p = f.querySelector('#prev'); p.hidden = false; p.innerHTML = `<img src="${data}" alt="Your photo">`; f.querySelector('label span').textContent = 'Choose another'; err.textContent = ''; } catch (x) { err.textContent = x.message; } }; if (ready) { f.querySelector('label.btn').hidden = true; use(ready); }
  f.onsubmit = async (e) => { e.preventDefault(); if (!data) { err.textContent = 'Choose a photo first.'; return; } const b = f.querySelector('.save button'), id = fresh('p'); b.disabled = true; try { await savePhoto(id, data); await post({ id, k: 'photo', x: f.elements.x.value.trim() }); app.close(); app.toast('Shared'); app.render(true); } catch (x) { err.textContent = x.message; b.disabled = false; } };
}
async function smaller(file) {
  const u = URL.createObjectURL(file), i = new Image(); i.src = u; try { await i.decode(); } catch { throw new Error('That photo could not be opened.'); } finally { URL.revokeObjectURL(u); }
  for (const max of [1000, 800, 640, 480]) { const k = Math.min(1, max / Math.max(i.naturalWidth, i.naturalHeight)), c = document.createElement('canvas'); c.width = Math.round(i.naturalWidth * k); c.height = Math.round(i.naturalHeight * k); const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.imageSmoothingQuality = 'high'; g.drawImage(i, 0, 0, c.width, c.height); for (const q of [0.82, 0.68, 0.55]) { const s = c.toDataURL('image/jpeg', q); if (s.length <= 150000) return s; } }
  throw new Error('That photo is too detailed to share. Try another one.');
}
function newPoll() {
  if (needOn()) return; const all = app.catalog.flatMap((s) => s.figs); let sel = [];
  app.panel('Ask friends', '<form id="pq" novalidate><label>Question<input name="x" maxlength="120" autocomplete="off" value="Which one should I get?"></label><div class="minis" id="psel"></div><p class="soft small" id="pn" role="status"></p><label>Find figures<input type="search" name="q" placeholder="rabbit, apple…" autocomplete="off"></label><div id="pl"></div><p class="err" role="alert"></p><div class="save"><button class="btn wide">Ask</button></div></form>');
  const f = document.querySelector('#pq'), err = f.querySelector('.err'), $ = (s) => f.querySelector(s);
  const draw = () => {
    const q = f.elements.q.value.toLowerCase().trim().split(/\s+/).filter(Boolean), l = q.length ? all.filter((x) => q.every((w) => `${x.name} ${app.seriesOf.get(x.id).name}`.toLowerCase().includes(w))).slice(0, 30) : [...app.wish].filter((id) => app.figOf.has(id)).slice(0, 30).map((id) => app.figOf.get(id));
    $('#pn').textContent = `Pick 2 to 4. ${sel.length} picked.`; $('#psel').innerHTML = sel.map((id) => `<button type="button" class="mini" data-opt="${id}" aria-label="Take ${figName(id)} off">${app.pic(app.figOf.get(id).img)}</button>`).join('');
    $('#pl').innerHTML = `${!q.length && l.length ? '<p class="soft small">From your wishlist:</p>' : ''}<div class="shelf flush">${l.map((x) => `<button type="button" class="fig" data-opt="${x.id}" aria-pressed="${sel.includes(x.id)}"><span class="pic">${app.pic(x.img)}</span>${sel.includes(x.id) ? '<span class="tag">✓</span>' : ''}<b>${app.esc(x.name)}</b><small>${app.esc(app.seriesOf.get(x.id).name)}</small></button>`).join('')}${app.gaps(l.length)}</div>`;
    f.querySelectorAll('[data-opt]').forEach((b) => { b.onclick = () => { const id = b.dataset.opt; if (sel.includes(id)) sel = sel.filter((x) => x !== id); else if (sel.length < 4) sel.push(id); else { app.toast('That’s 4 already.'); return; } err.textContent = ''; draw(); }; });
  }; draw(); f.elements.q.oninput = draw;
  f.onsubmit = async (e) => { e.preventDefault(); const x = f.elements.x.value.trim(); if (!x) { err.textContent = 'Type a question first.'; return; } if (sel.length < 2) { err.textContent = 'Pick at least two figures.'; return; } await post({ id: fresh('q'), k: 'poll', x, f: sel, n: sel.length }); app.close(); app.toast('Asked'); app.render(true); };
}
function shares() {
  app.panel('What I share', `<p class="soft">Friends see these in their Feed. Photos and questions are only shared when you post them. Prices and notes never are.</p><form id="sh">${Object.entries(SHARE).map(([k, n]) => `<label class="tick"><input type="checkbox" name="${k}" ${off.has(k) ? '' : 'checked'}>${n}</label>`).join('')}<p class="soft small">This is saved on this phone and counts from now on. To take down something older, delete it in your Feed.</p><div class="save"><button class="btn wide">Save</button></div></form>`);
  document.querySelector('#sh').onsubmit = async (e) => { e.preventDefault(); off = new Set(Object.keys(SHARE).filter((k) => !e.target.elements[k].checked)); await db.setKV('feedOff', [...off]); app.close(); app.toast('Saved'); };
}
let last = 0;
// While the Feed is open, new comments and votes show up by themselves.
export async function watch(whole) {
  if (!whole && Date.now() - last < 55e3) return; last = Date.now(); const now = () => JSON.stringify([...T.all].map(([u, m]) => [u, [...m.keys()], [...m.values()].map((x) => x.v)])), before = now() + T.on; await load(whole);
  if (before !== now() + T.on && location.hash === '#feed' && !document.querySelector('dialog[open]') && !(document.activeElement?.matches('#view input'))) app.render(true);
}
export const reset = () => { off = new Set(); badges = null; seen = 0; from = ''; openTalk = ''; drafts.clear(); };
