// The pet on the page. It is a flat picture, moved like a paper cutout: it breathes, sways, hops when you tap it and sleeps at night.
// Every figure uses the same few motions, so nothing has to be drawn per figure.
import * as db from '../db.js';
import { app } from '../friends/core.js';
import * as pet from './state.js';
import { NOTES, SNACKS, TOYS, clothes, mouth, opens, ready } from './wear.js';
import * as visit from './visit.js';

const calm = matchMedia('(prefers-reduced-motion: reduce)');
export const clock = () => { const d = new Date(), h = d.getHours(); return { h, day: `${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`, month: d.getMonth() + 1, sky: h < 5 || h >= 20 ? 'night' : h < 8 ? 'dawn' : h < 17 ? 'noon' : 'dusk2', asleep: h >= 22 || h < 6 }; };
const peeks = (v) => app.seriesOf.get(v)?.name.toLowerCase().includes('hipper');
// Special days dress it by themselves. In December it only gets the Santa hat if you didn't pick a hat.
const outfit = ([h, f, n], c, mine) => [n, c.asleep ? '' : f, c.asleep ? 'nightcap' : mine && app.prof.bday === c.day ? 'party' : h || (c.month === 12 ? 'santa' : '')];
const cloud = '<svg viewBox="0 -5 60 31" aria-hidden="true"><path d="M12 25a9 9 0 0 1 1-18 13 13 0 0 1 24-2 10 10 0 0 1 12 8 6.5 6.5 0 0 1-1 12z" fill="#fff"/></svg>';

/* ---- drawing ---- */
// One figure: { v, name, look, role: 'me' | 'pal' | 'guest' }.
function body(o, c) {
  const src = app.art(o.v), lit = c.sky === 'night' && o.v.startsWith('sm-'), says = { me: 'your pet. Tap to say hi.', pal: 'its best friend. Tap to say hi.', guest: 'visiting. Tap to say hi.' }[o.role] || '';
  return `<button type="button" class="petfig as-${o.role}${lit ? ' lit' : ''}" data-who="${o.role}" aria-label="${app.esc(o.name)}${says ? `, ${says}` : ''}"><span class="sway"><span class="breathe" data-wear="${app.esc(outfit(o.look, c, o.role === 'me').join(' '))}" data-fig2="${o.v}"><img class="who" src="${app.esc(src)}" alt="" draggable="false">${lit ? `<i class="glows"><i style="--m:url('${app.esc(new URL(src, document.baseURI).href)}')"></i></i>` : ''}${c.asleep ? '<i class="zzz moves">z<b>z</b><b>z</b></i>' : ''}</span></span></button>`;
}
export function draw(who, { place = '', toy = '' } = {}, extra = '') {
  const c = clock(), one = who.length === 1;
  return `<div class="pet sky-${c.sky}${c.asleep ? ' asleep' : ''}${one && peeks(who[0].v) && !place ? ' peeks' : ''} n${who.length}"><div class="sky${place ? ` in-${place}` : ''}" aria-hidden="true"><i class="orb"></i>${c.sky === 'night' ? '<i class="stars"></i>' : `<span class="cl c1a">${cloud}</span><span class="cl c2a">${cloud}</span>`}${place ? `<img class="land" src="img/pet/p-${place}.svg" alt="">` : '<i class="hill"></i>'}</div>
    <div class="petbox">${toy ? `<img class="toy" src="img/room/${toy}.svg" alt="" style="width:${TOYS[toy][2] * 100}%">` : ''}${who.map((o) => body(o, c)).join('')}</div>${extra}<p class="says" role="status" hidden></p></div>`;
}
const self = () => ({ v: pet.is(), name: pet.callName(), look: pet.bond().w, role: 'me' });
export const mine = () => [...(pet.pal() ? [{ v: pet.pal(), name: pet.callName(pet.pal()), look: pet.bond(pet.pal()).w, role: 'pal' }] : []), self()];
// Clothes are put on once it is known where everything goes on each figure.
export async function dress(root) {
  await ready();
  root.querySelectorAll('[data-wear]').forEach((s) => { s.querySelectorAll('.wear').forEach((x) => x.remove()); s.insertAdjacentHTML('beforeend', clothes(s.dataset.fig2, s.dataset.wear.split(' '))); const m = mouth(s.dataset.fig2); s.style.setProperty('--mx', `${m.x * 100}%`); s.style.setProperty('--my', `${m.y * 100}%`); });
}

/* ---- on the home page ---- */
export const label = () => pet.callName();
export const key = () => { const v = pet.is(), n = pet.now(), out = pet.away(), g = visit.guest(); return v ? [v, pet.bond().n, pet.bond().w, pet.pal(), n.place, n.toy, new Date().getHours(), !!out, g?.from || '', !!seek.hiding()].join(' ') : ''; };
export function scene() {
  const out = pet.away(), hiding = seek.hiding(), g = visit.guest(), n = pet.now(), who = mine();
  if (out || hiding) who.pop();
  if (g) who.push({ v: g.v, name: g.name, look: g.w, role: 'guest' });
  const sign = out ? `<div class="petsign"><b>${app.esc(pet.callName())} is visiting ${app.esc(out.name)}</b><button type="button" class="link" data-callhome>Call it home</button></div>` : hiding ? `<div class="petsign"><b>${app.esc(pet.callName())} is hiding!</b><small>Look on the other tabs.</small><button type="button" class="link" data-giveup>Come out!</button></div>` : '';
  return draw(who, n, `${sign}${out || hiding ? '' : `<button type="button" class="snackgo" aria-label="Give ${app.esc(pet.callName())} a snack" aria-expanded="false"><img src="img/pet/s2.svg" alt=""></button>`}<div class="tray" role="group" aria-label="Snacks" hidden>${Object.entries(SNACKS).map(([k, t]) => `<button type="button" class="snack" data-snack="${k}" aria-label="${t}"><img src="img/pet/${k}.svg" alt="" draggable="false"></button>`).join('')}<button type="button" class="trayx" aria-label="Close"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 7l10 10M17 7L7 17"/></svg></button></div>`);
}

/* ---- what it says ---- */
function lines(c) {
  const who = (app.prof.name || '').split(' ')[0], hi = who ? `, ${who}` : '', n = pet.days(), have = app.have().count, l = [], p = pet.now().place, pal = pet.pal();
  if (c.asleep) return ['Zzz…', 'Five more minutes…', 'Mmm… cookies…', 'Shh, everyone’s asleep.', `Good night${hi}.`];
  if (app.prof.bday === c.day) l.push(`Happy birthday${hi}!`, 'Is there cake?');
  l.push(`${c.h < 12 ? 'Good morning' : c.h < 17 ? 'Good afternoon' : 'Good evening'}${hi}!`, n === 1 ? 'I like it here!' : n % 100 === 0 ? `${n} days together!` : `We’ve been together ${n} days.`, have === 1 ? 'Just you and me!' : `${have} of us on the shelf!`);
  const close = app.catalog.map((s) => ({ s, left: s.figs.filter((f) => !f.secret && !app.owned(f.id)).length, got: s.figs.some((f) => app.owned(f.id)) })).filter((x) => x.got && x.left > 0 && x.left <= 3).sort((a, b) => a.left - b.left)[0]; if (close) l.push(`Only ${close.left} to go in ${close.s.name}!`);
  if (pal) l.push(`${pet.callName(pal)} is my best friend!`);
  if (p) l.push({ meadow: 'It smells like flowers!', beach: 'I found a shell!', forest: 'I like the mushrooms.', snow: 'Snowball fight?', bedroom: 'So cozy in here.', city: 'What a view!', space: 'I can see your house!' }[p]);
  if (c.month === 12 && !pet.bond().w[0]) l.push('Do you like my hat?'); if (pet.bond().w.some(Boolean)) l.push('How do I look?');
  l.push('Boing!', 'Hi! Hi! Hi!', 'You have good taste.', 'What are we doing today?'); return l;
}
const PALS = ['Hi!', 'We’re a team!', 'Best friends!', 'Tag, you’re it!', 'Got any snacks?'], BACK = ['Hehe!', 'That’s right!', 'Yay!', 'No, you!', 'I’m hungry too!'];

/* ---- moves ---- */
const HOP = (high) => [{ transform: 'none' }, { transform: 'scale(1.09,.88)', offset: 0.16 }, { transform: `translateY(-${high}%) scale(.95,1.07)`, offset: 0.45 }, { transform: 'translateY(0) scale(1.1,.87)', offset: 0.76 }, { transform: 'scale(.98,1.03)', offset: 0.89 }, { transform: 'none' }];
const MOVES = {
  hop: [HOP(17), 640], cheer: [HOP(22), 640, 2],
  wiggle: [[0, -9, 8, -7, 6, 0].map((r) => ({ transform: `rotate(${r}deg)` })), 800],
  spin: [[{ transform: 'none' }, { transform: 'scaleX(0)', offset: 0.2 }, { transform: 'scaleX(-1)', offset: 0.4 }, { transform: 'scaleX(0)', offset: 0.6 }, { transform: 'scaleX(1)', offset: 0.8 }, { transform: 'none' }], 760, 2],
  jump: [HOP(44), 900],
  dance: [[{ transform: 'none' }, { transform: 'translateX(-9%) rotate(-7deg) scaleY(.95)' }, { transform: 'translate(0,-5%)' }, { transform: 'translateX(9%) rotate(7deg) scaleY(.95)' }, { transform: 'translate(0,-5%)' }, { transform: 'none' }], 760, 3],
  flip: [[[0, 1, 1, 0, 0], [0, 1.08, 0.88, 0, 0.14], [-30, 0.98, 1.03, -180, 0.48], [0, 1, 1, -360, 0.8], [0, 1.08, 0.9, -360, 0.89], [0, 1, 1, -360, 1]].map(([y, a, b, r, offset]) => ({ transform: `translateY(${y}%) scale(${a},${b}) translateY(-50%) rotate(${r}deg) translateY(50%)`, offset })), 1100], // around its middle, so it stays above the ground
  moon: [[{ transform: 'none' }, { transform: 'translateX(20%) rotate(3deg)', offset: 0.25 }, { transform: 'translateX(20%) scaleX(-1) rotate(3deg)', offset: 0.3 }, { transform: 'translateX(-20%) scaleX(-1) rotate(3deg)', offset: 0.75 }, { transform: 'translateX(-20%)', offset: 0.8 }, { transform: 'none' }], 2200],
  shine: [HOP(26), 900],
  chew: [[{ transform: 'none' }, { transform: 'scale(1.04,.95)' }, { transform: 'none' }], 260, 4],
  snore: [[0, -4, 3, 0].map((r) => ({ rotate: `${r}deg` })), 700],
};
let busy = false;
export async function move(fig, name) {
  if (busy || calm.matches || !fig) return; busy = true;
  try { const [frames, duration, times = 1] = MOVES[name], a = fig.animate(frames, { duration, iterations: times, easing: name === 'dance' || name === 'wiggle' ? 'ease-in-out' : 'cubic-bezier(.35,.1,.4,1)' }); if (['shine', 'cheer'].includes(name)) bits(fig, name === 'shine' ? '✦' : '♥'); await a.finished; } catch { /* it left the page */ } finally { busy = false; }
}
// Hearts or sparkles that float up from it.
export function bits(fig, sign, n = 7) {
  if (calm.matches) return; const box = fig.closest('.petbox'), a = box.getBoundingClientRect(), b = fig.getBoundingClientRect();
  for (let i = 0; i < n; i++) { const e = document.createElement('i'); e.className = 'bit'; e.textContent = sign; e.style.left = `${b.left - a.left + b.width * (0.15 + 0.7 * ((i * 0.37 + 0.2) % 1))}px`; e.style.top = `${b.top - a.top + b.height * (0.2 + 0.3 * ((i * 0.53) % 1))}px`; box.append(e); e.animate([{ opacity: 0, transform: 'translateY(20px) scale(.4)' }, { opacity: 1, offset: 0.25 }, { opacity: 0, transform: `translate(${(i % 2 ? 1 : -1) * (6 + i * 3)}px,-${54 + i * 7}px) scale(1.15)` }], { duration: 1100 + i * 60, delay: i * 55, easing: 'ease-out', fill: 'both' }).finished.then(() => e.remove()).catch(() => e.remove()); }
}
export function speaker(box) {
  const says = box.querySelector('.says'); let hush = 0;
  return (t, ms = 3200, from = null) => { if (!says.isConnected) return; says.textContent = t; says.hidden = false; const p = box.getBoundingClientRect(), f = from?.getBoundingClientRect(); says.style.setProperty('--tail', f ? `${Math.max(18, Math.min(82, ((f.left + f.width / 2 - p.left) / p.width) * 100 * 1.25 - 12.5))}%` : '50%'); says.classList.remove('up'); void says.offsetWidth; says.classList.add('up'); clearTimeout(hush); hush = setTimeout(() => { says.hidden = true; }, ms); };
}

// Something good happened: it celebrates the next time it is seen.
let news = null;
export const cheer = (n) => { news = n; pet.added(n.set, n.n)?.catch?.(() => {}); };
pet.ongrow((n) => { const open = opens(n); app.toast(`You and ${pet.callName()} are now level ${n}: ${pet.title(n)}!${open.length ? ` You unlocked ${open[0]}.` : ''}`); app.burst?.(); });
export const forget = () => { news = null; };

// A snack in someone's hand. The page can be redrawn halfway, which takes the button away from under the finger for a moment. So the whole
// window is watched and not only the button, and every way a drag can end puts the snack away.
let letGo = null;
function carry(b, { pointerId: id, clientX: x0, clientY: y0 }, started, drop) {
  letGo?.(); const off = new AbortController(), on = (who, type, f) => who.addEventListener(type, f, { signal: off.signal, capture: true }); let ghost = null;
  const end = (x, y) => {
    off.abort(); letGo = null; b.classList.remove('gone'); if (!ghost) return; const g = ghost, from = g.getBoundingClientRect();
    if (x !== undefined && drop(x, y, from)) g.remove(); else { g.animate([{ opacity: 1 }, { opacity: 0 }], 180); setTimeout(() => g.remove(), 170); }
  };
  letGo = () => end(); try { b.setPointerCapture(id); } catch { /* already let go */ }
  on(window, 'pointermove', (e) => {
    if (e.pointerId !== id || !ghost && Math.hypot(e.clientX - x0, e.clientY - y0) < 6) return;
    if (!ghost) { started(); ghost = b.firstElementChild.cloneNode(); ghost.className = 'flying'; document.body.append(ghost); b.classList.add('gone'); }
    ghost.style.transform = `translate(${e.clientX}px,${e.clientY}px) translate(-50%,-70%)`;
  });
  on(window, 'pointerup', (e) => { if (e.pointerId === id) end(e.clientX, e.clientY); }); on(window, 'pointercancel', (e) => { if (e.pointerId === id) end(); });
  // A finger's touch always reports back to where it started, even when its pointer got lost.
  on(b, 'touchend', (e) => { if (!e.targetTouches.length) end(e.changedTouches[0].clientX, e.changedTouches[0].clientY); }); on(b, 'touchcancel', () => end());
  on(document, 'visibilitychange', () => { if (document.hidden) end(); }); on(window, 'hashchange', () => end());
}
const FULL = ['I’m full! No more snacks today.', 'So full… maybe tomorrow!', 'Too full! Not another bite.'];

let said = 0;
export function wire(root) {
  const box = root?.querySelector('.pet'); if (!box) return Promise.resolve(); const fig = box.querySelector('.as-me'), pal = box.querySelector('.as-pal'), guest = box.querySelector('.as-guest'), c = clock(), l = lines(c), say = speaker(box), g = visit.guest(); said = 0;
  if (fig) fig.onclick = () => { if (busy) return; pet.hello()?.catch(() => {}); const own = pet.tricks(); move(fig, c.asleep ? 'snore' : said % 3 === 2 && own.length ? own[(said / 3 | 0) % own.length] : 'hop'); say(l[said++ % l.length], 3200, fig); };
  let chat = 0; if (pal) pal.onclick = () => { if (busy) return; const i = chat++ % PALS.length; move(pal, c.asleep ? 'snore' : 'hop'); say(c.asleep ? 'Zzz…' : PALS[i], 1700, pal); if (!c.asleep && fig) setTimeout(() => { if (fig.isConnected && !busy) { move(fig, 'wiggle'); say(BACK[i], 2200, fig); } }, 1750); };
  if (guest) guest.onclick = () => { if (busy) return; move(guest, c.asleep ? 'snore' : 'hop'); say(`${g.name}: ${NOTES[g.note]}`, 4200, guest); if (!tray.hidden) return; open(true, guest); };
  // Snacks: drag one to the pet, or just tap it.
  const go = box.querySelector('.snackgo'), tray = box.querySelector('.tray'); let target = fig || guest;
  let feeding = false;
  const open = (on, who = fig || guest) => { target = who; tray.hidden = !on; go?.setAttribute('aria-expanded', on); root.closest('.stage3d')?.classList.toggle('snacking', on); };
  if (go) go.onclick = () => { open(tray.hidden); if (!tray.hidden) say(pet.full() ? 'I’m full! More snacks tomorrow?' : 'Snack time?', 2200, fig); };
  box.querySelector('.trayx').onclick = () => { open(false); go?.focus({ preventScroll: true }); };
  tray.querySelectorAll('[data-snack]').forEach((b) => {
    let moved = false;
    b.onpointerdown = (e) => { if (e.button) return; e.preventDefault(); moved = false; carry(b, e, () => { moved = true; }, (x, y, from) => {
      const over = [fig, guest].filter(Boolean).find((f) => { const r = f.getBoundingClientRect(); return f.isConnected && x > r.left - 14 && x < r.right + 14 && y > r.top - 20 && y < r.bottom + 20; });
      if (over) feed(b.dataset.snack, over, from); return !!over;
    }); };
    b.onclick = () => { if (moved) { moved = false; return; } feed(b.dataset.snack, target, b.getBoundingClientRect()); };
  });
  async function feed(k, who, from) {
    if (feeding || !who?.isConnected) return; feeding = true; try { while (busy) await new Promise((ok) => setTimeout(ok, 60)); if (who.isConnected) await eat(k, who, from); } finally { feeding = false; }
  }
  async function eat(k, who, from) {
    const span = who.querySelector('.breathe'), r = span.getBoundingClientRect(), css = getComputedStyle(span), x = r.left + (r.width * (parseFloat(css.getPropertyValue('--mx')) || 50)) / 100, y = r.top + (r.height * (parseFloat(css.getPropertyValue('--my')) || 40)) / 100;
    if (!calm.matches) { const s = document.createElement('img'); s.src = `img/pet/${k}.svg`; s.className = 'flying'; s.alt = ''; document.body.append(s); const go = (a, b2, z) => `translate(${a}px,${b2}px) translate(-50%,-50%) scale(${z})`; await s.animate([{ transform: go(from.left + from.width / 2, from.top + from.height / 2, 1) }, { transform: go(x, y, 0.8), offset: 0.45 }, { transform: go(x, y + 2, 0.55), offset: 0.7 }, { transform: go(x, y, 0.1) }], { duration: 760, easing: 'ease-in-out' }).finished.catch(() => {}); s.remove(); if (!who.isConnected) return; await move(who, 'chew'); }
    if (who === guest) { say('Thank you! Time to go home. Bye!', 2600, guest); bits(guest, '♥'); await visit.thank(k); await new Promise((ok) => setTimeout(ok, 1900)); if (box.isConnected && ['', '#', '#home'].includes(location.hash)) app.render(true); return; }
    const was = pet.full(), { loved, news: first } = await pet.treat(k), full = pet.full(), n = pet.now().treats, happy = first || loved && !was;
    say(was && !first ? FULL[n % FULL.length] : `${first ? `My favorite! I love ${SNACKS[k].toLowerCase()}!` : loved ? 'My favorite!' : full ? 'Yum!' : ['Yum!', 'Crunch crunch!', 'Tasty!', 'More, please!'][n % 4]}${full ? ' Now I’m full.' : ''}`, 2600, who); if (happy) bits(who, '♥'); move(who, happy ? 'cheer' : was ? 'wiggle' : 'hop');
  }
  box.querySelector('[data-callhome]')?.addEventListener('click', () => visit.callHome().then(() => app.render(true)).catch((e) => app.toast(e.message)));
  box.querySelector('[data-giveup]')?.addEventListener('click', () => seek.end(false).then(() => app.render(true)));
  return Promise.all([...box.querySelectorAll('.who')].map((i) => i.decode().catch(() => {}))).then(() => dress(box)).then(() => {
    const back = visit.welcome(); if (back && fig) { say(back, 5000, fig); move(fig, 'cheer'); return; }
    if (guest && !visit.met(g)) { say(`${g.name} came to visit!`, 4200, guest); move(guest, 'hop'); return; }
    if (!news || !fig) return; const n = news; news = null; setTimeout(() => { if (!box.isConnected) return; say(n.set ? `We finished ${n.set}!` : n.fig === pet.is() ? 'That’s me!' : n.n > 1 ? `Welcome home, all ${n.n} of you!` : `Welcome home, ${n.fig2}!`, 5000, fig); move(fig, 'cheer'); if (n.set) app.burst(true); }, 700);
  });
}

/* ---- hide and seek ---- */
// On some days it hides on another tab. It never hides at night, on the first day or while it is away, and it comes back when called.
export const seek = {
  s: { d: '', tab: '', done: false }, tabs: ['collection', 'sets', 'profile'],
  hiding() { const v = pet.is(), t = app.today(); if (!v || !pet.now().hide || pet.away() || clock().asleep || clock().h < 8 || pet.days() < 2) return ''; if (this.s.d !== t) { let h = 0; for (const c of t + v) h = (h * 33 + c.charCodeAt(0)) >>> 0; h ^= h >>> 13; this.s = { d: t, tab: h % 4 === 0 ? this.tabs[(h >>> 8) % 3] : '', done: false }; } return this.s.done ? '' : this.s.tab; },
  async start() { const s = await db.getKV('petSeek', null); if (typeof s?.d === 'string' && (s.tab === '' || this.tabs.includes(s.tab))) this.s = { d: s.d, tab: s.tab, done: s.done === true }; },
  async end(won) { this.s = { ...this.s, done: true }; await db.setKV('petSeek', this.s); if (won) await pet.found(); },
  // Peeks in from the side of the page it is hiding on.
  peek(view, tab) {
    if (!tab || this.hiding() !== tab) return; const b = document.createElement('button'), v = pet.is(); b.type = 'button'; b.className = 'peekaboo'; b.setAttribute('aria-label', `You found ${pet.callName()}! Tap to bring it home`); b.innerHTML = `<img src="${app.esc(app.art(v))}" alt="" draggable="false">`; view.append(b);
    b.onclick = async () => { b.disabled = true; await this.end(true); app.toast(`You found ${pet.callName()}!`); app.burst?.(); if (!calm.matches) await b.animate([{ transform: 'none' }, { transform: 'translate(-90px,-30px) rotate(-14deg) scale(1.15)', offset: 0.4 }, { transform: 'translate(-90px,60px) scale(.4)', opacity: 0 }], { duration: 900, easing: 'ease-in-out' }).finished.catch(() => {}); b.remove(); };
  },
};
