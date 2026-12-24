// Pets meeting each other. Nothing here happens unless both people want it: friends only see your pet, and can only send theirs over,
// after you turn on Let pets visit. Sending yours is always your own choice.
//   pets/<me>                   the little card friends see: which figure, its name, clothes, place and level
//   pets/<friend>/visits/<me>   my pet, visiting them, with a ready-made note. They can only answer it with a snack.
import * as db from '../db.js';
import { app, first, friendList, on, uid } from '../friends/core.js';
import { user, store, doc, read } from '../sync.js';
import { commit, put } from '../social.js';
import * as pet from './state.js';
import { NOTES, PLACES, SNACKS } from './wear.js';
import { bits, draw, dress, mine, move, speaker } from './scene.js';

const V = { here: true, at: 0, card: null, guests: [], met: [], line: '', cards: new Map() }, WEEK = 7 * pet.DAY;
export const can = () => V.here && !!user()?.member && !!app.prof.handle;
const parse = (s) => { try { const o = JSON.parse(s); return o && typeof o === 'object' ? o : {}; } catch { return {}; } };
// Everything that arrives from another person goes through here.
const clean = (s) => { const o = parse(s); return typeof o.v === 'string' && app.figOf.get(o.v)?.img ? { v: o.v, name: pet.tidyName(o.n) || app.figOf.get(o.v).name, w: pet.cleanLook(o.w), place: Object.hasOwn(PLACES, o.p) ? o.p : '', level: Math.min(10, Math.max(1, Math.round(o.l) || 1)), note: Object.hasOwn(NOTES, o.note) ? o.note : 'n1' } : null; };
const pack = (more) => JSON.stringify({ v: pet.is(), n: pet.bond().n, w: pet.bond().w, p: pet.now().place, l: pet.level(), ...more });
const hers = (e) => { if (e.status === 403) return null; throw e; };

/* ---- guests on my home page ---- */
export const guest = () => (pet.now().open && V.guests[0]) || null;
export const met = (g) => { const id = `${g.from} ${g.t}`; if (V.met.includes(id)) return true; V.met = [...V.met, id].slice(-20); db.setKV('petMet', V.met).catch(() => {}); return false; };
export async function thank(snack) {
  const g = guest(); if (!g) return; V.guests = V.guests.slice(1); await pet.hosted(g.who);
  await commit([put(`pets/${uid()}/visits/${g.from}`, { back: snack }, { updateMask: { fieldPaths: ['back'] }, currentDocument: { exists: true } })]).catch((e) => { if (![403, 404, 409].includes(e.status)) { V.guests.unshift(g); app.toast(e.message); } });
}

/* ---- mine, visiting someone ---- */
export async function send(to, note) {
  if (!pet.is()) throw new Error('Pick a pet first.'); if (pet.away()) throw new Error(`${pet.callName()} is already visiting someone.`);
  const old = pet.now().out; if (old && old.to !== to) await commit([{ delete: doc(`pets/${old.to}/visits/${uid()}`) }]).catch(() => {});
  try { await commit([put(`pets/${to}/visits/${uid()}`, { by: uid(), data: pack({ note }), t: Date.now(), back: '' })]); } catch (e) { if (e.status === 403) { V.cards.delete(to); throw new Error(`${first(to)} isn’t taking visits right now.`); } throw e; }
  await pet.save({ out: { to, name: first(to), t: Date.now(), home: false } });
}
export async function callHome() { const o = pet.now().out; if (!o) return; await pet.save({ out: null }); V.line = 'I’m home!'; await commit([{ delete: doc(`pets/${o.to}/visits/${uid()}`) }]).catch(() => {}); }
// What it says when it is back. A visit ends by itself after a few hours.
export function welcome() {
  const o = pet.now().out; if (o && !o.home && Date.now() - o.t >= pet.AWAY) { V.line ||= `I’m back! I had fun at ${o.name}’s.`; pet.save({ out: { ...o, home: true } }).then(() => pet.cameBack(o.name)).catch(() => {}); }
  const l = V.line; V.line = ''; return l;
}
async function answers() {
  const o = pet.now().out; if (!o) return false; const d = await store(doc(`pets/${o.to}/visits/${uid()}`)).catch(hers), f = d && read(d);
  if (f && !f.back && Date.now() - o.t < WEEK) return false;
  if (f?.back && Object.hasOwn(SNACKS, f.back)) { const s = SNACKS[f.back].toLowerCase(); V.line = o.home ? `${o.name} sent me a ${s}!` : `I’m back! ${o.name} gave me a ${s}!`; await pet.save({ out: null }); if (!o.home) await pet.cameBack(o.name, f.back); } else if (f || o.home || d === null) await pet.save({ out: null });
  if (f) await commit([{ delete: doc(`pets/${o.to}/visits/${uid()}`) }]).catch(() => {});
  return true;
}

/* ---- my card, and looking around ---- */
export async function setOpen(open) {
  await pet.save({ open }); await share(true); if (!open) V.guests = [];
}
async function share(now) {
  if (V.card === null) { const d = await store(doc(`pets/${uid()}`)), f = d && read(d); V.card = f ? `${f.open} ${f.data}` : ''; }
  const open = pet.now().open && !!pet.is(), data = open ? pack() : '{}', next = `${open} ${data}`; if (next === V.card || !open && (!V.card || V.card.startsWith('false'))) return;
  await commit([put(`pets/${uid()}`, { data, open, updated: Date.now() })]); V.card = next; if (now) V.at = 0;
}
export async function sync(now) {
  if (!V.here || !can()) return; const before = JSON.stringify([V.guests, pet.now().out]);
  if (!now && Date.now() - V.at < 3e5) return; V.at = Date.now();
  try {
    await share(); await answers();
    if (pet.now().open) { const r = await store(`${doc(`pets/${uid()}/visits`)}?pageSize=30`), mates = new Set(friendList().map((l) => l.who)); V.guests = (r?.documents || []).map((d) => ({ from: d.name.split('/').pop(), ...read(d) })).filter((g) => mates.has(g.from) && !g.back && Date.now() - g.t < WEEK).map((g) => { const p = clean(g.data); return p && { ...p, from: g.from, t: Math.min(Number(g.t) || 0, Date.now()), who: first(g.from) }; }).filter(Boolean).sort((a, b) => a.t - b.t); }
  } catch (e) { if (e.status !== 403) throw e; V.here = false; V.guests = []; } // the database doesn't have visits yet
  if (before !== JSON.stringify([V.guests, pet.now().out])) redraw();
}
const redraw = () => { if (['', '#', '#home'].includes(location.hash) && !document.querySelector('dialog[open], .tray:not([hidden])')) app.render(true); };
export async function card(who) {
  const c = V.cards.get(who); if (c && Date.now() - c.at < 3e5) return c.card;
  const d = await store(doc(`pets/${who}`)).catch(hers), f = d && read(d), got = f?.open === true ? clean(f.data) : null; V.cards.set(who, { at: Date.now(), card: got }); return got;
}
export const cards = async () => { const l = friendList(), got = await Promise.all(l.map((x) => card(x.who).catch(() => null))); return l.map((x, i) => ({ who: x.who, card: got[i] })).filter((x) => x.card); };
export async function start() { const m = await db.getKV('petMet', []); V.met = Array.isArray(m) ? m.filter((x) => typeof x === 'string').slice(-20) : []; }
export const reset = () => { Object.assign(V, { here: true, at: 0, card: null, guests: [], met: [], line: '' }); V.cards.clear(); };
// What is stored between me and one friend, for when the friendship ends.
export async function traces(who) {
  if (!can()) return []; const out = [], o = pet.now().out; if (V.card === null) await share().catch((e) => { if (e.status === 403) V.here = false; else throw e; }); if (!V.here) return [];
  if (who === uid()) { const r = V.card !== '' && await store(`${doc(`pets/${uid()}/visits`)}?pageSize=300`); return [...(r?.documents || []).map((d) => `pets/${uid()}/visits/${d.name.split('/').pop()}`), ...(V.card !== '' ? [`pets/${uid()}`] : [])]; }
  if (o?.to === who) { out.push(`pets/${who}/visits/${uid()}`); await pet.save({ out: null }); } if (V.card !== '') out.push(`pets/${uid()}/visits/${who}`); V.guests = V.guests.filter((g) => g.from !== who); V.cards.delete(who); return out;
}

/* ---- on a friend's profile: a playdate ---- */
export const friend = (p) => (can() ? `<div class="playdate" data-play="${app.esc(p.uid)}" hidden></div>` : '');
export function notePicker(to, done) {
  const n = pet.callName(); app.panel(`Send ${app.esc(n)} to ${app.esc(first(to))}`, `<p>${app.esc(n)} visits for up to 4 hours, and comes home sooner if ${app.esc(first(to))} gives it a snack. Pick a note to bring.</p><div class="notes2">${Object.entries(NOTES).map(([k, t]) => `<button type="button" class="btn alt wide" data-send="${k}">${t}</button>`).join('')}</div>`);
  on(document.querySelector('#sheet .in'), '[data-send]', async (b, d) => { await send(to, d.send); app.close(); app.toast(`${n} is on the way`); done?.(); });
}
export function wire(root, p) {
  const el = p && root.querySelector('[data-play]'); if (!el) return;
  card(p.uid).then(async (c) => {
    if (!c || !el.isConnected) return; const me = pet.is() && !pet.away() ? mine().filter((x) => x.role === 'me') : [], f = first(p.uid), home = pet.now().out?.to === p.uid && pet.away();
    el.innerHTML = `<h2>${me.length ? 'Playdate' : `${app.esc(f)}’s pet`}</h2><div class="petstage">${draw([...me, { v: c.v, name: c.name, look: c.w, role: 'guest' }], { place: c.place })}</div><p class="soft small center">${app.esc(c.name)} lives with ${app.esc(f)}, level ${c.level}.${home ? ` ${app.esc(pet.callName())} is visiting right now.` : ''}</p>${me.length ? `<button type="button" class="btn alt wide" data-visit>Send ${app.esc(pet.callName())} to visit</button>` : pet.is() ? '' : '<a class="btn alt wide" href="#pet">Pick a pet of your own</a>'}`; el.hidden = false;
    const box = el.querySelector('.pet'), a = box.querySelector('.as-me'), b = box.querySelector('.as-guest'), say = speaker(box); let n = 0; dress(box);
    const T = [['Hi!', 'Hello!'], ['Want to play?', 'Yes!'], ['I like your look!', 'I like yours too!'], ['Race you!', 'Wait for me!'], ['Friends?', 'Friends!']];
    box.querySelectorAll('.petfig').forEach((x) => { x.onclick = async () => { const y = x === a ? b : a, [q, r] = T[n++ % T.length]; say(q, 1700, x); await move(x, 'hop'); if (!y) return; setTimeout(() => { if (!y.isConnected) return; say(r, 2200, y); move(y, n % 2 ? 'wiggle' : 'hop'); if (n % 5 === 0) bits(y, '♥'); }, 900); }; });
    const go = el.querySelector('[data-visit]'); if (go) go.onclick = () => notePicker(p.uid, () => app.render(true));
  }).catch(() => {});
}
