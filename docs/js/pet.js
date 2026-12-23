// The pet: one of your own figures, living on the home page. It is a flat picture, moved like a paper cutout: it breathes, sways,
// hops when you tap it and sleeps at night. Every figure uses the same few motions.
import * as db from './db.js';
import { app, on } from './friends/core.js';

const NAME = 16, DAY = 864e5, isFig = (v) => typeof v === 'string' && /^s[am]-[a-z0-9-]{1,120}$/.test(v);
export const clean = (p) => ({ v: isFig(p?.v) ? p.v : '', name: String(p?.name || '').replace(/\s+/g, ' ').trim().slice(0, NAME), since: Number.isFinite(p?.since) ? Math.min(p.since, Date.now()) : 0, at: Number.isFinite(p?.at) ? p.at : 0 });
let me = clean(null), news = null, saved = () => {};
export const load = async () => { me = clean(await db.getKV('pet', null)); };
export const onsave = (f) => { saved = f; };
export const now = () => me;
// The newest choice wins, whichever device it was made on.
export async function meet(p) { const other = clean(p); if (other.at <= me.at) return false; me = other; await db.setKV('pet', me); return true; }
async function choose(o) { me = clean({ ...me, ...o, at: Date.now() }); await db.setKV('pet', me); saved(); }
// Only a figure that is still on the shelf.
export const is = () => (me.v && app.figOf.get(me.v)?.img && app.owned(me.v) ? me.v : '');
const callName = () => me.name || app.figOf.get(me.v).name, days = () => { const a = new Date(me.since), b = new Date(); return Math.max(1, Math.round((new Date(b.getFullYear(), b.getMonth(), b.getDate()) - new Date(a.getFullYear(), a.getMonth(), a.getDate())) / DAY) + 1); };
// Something good happened: it celebrates the next time it is seen.
export const cheer = (n) => { news = n; };

/* ---- what it is like right now ---- */
const clock = () => { const d = new Date(), h = d.getHours(); return { h, day: `${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`, month: d.getMonth() + 1, sky: h < 5 || h >= 20 ? 'night' : h < 8 ? 'dawn' : h < 17 ? 'noon' : 'dusk2', asleep: h >= 22 || h < 6 }; };
const hat = (c) => (c.asleep ? 'nightcap' : app.prof.bday === c.day ? 'party' : c.month === 12 ? 'santa' : '');
const peeks = (v) => app.seriesOf.get(v).name.toLowerCase().includes('hipper');
function lines(c) {
  const who = (app.prof.name || '').split(' ')[0], hi = who ? `, ${who}` : '', n = days(), have = app.have().count, l = [];
  if (c.asleep) return ['Zzz…', 'Five more minutes…', 'Mmm… cookies…', 'Shh, everyone’s asleep.', `Good night${hi}.`];
  if (app.prof.bday === c.day) l.push(`Happy birthday${hi}!`, 'Is there cake?');
  l.push(`${c.h < 12 ? 'Good morning' : c.h < 17 ? 'Good afternoon' : 'Good evening'}${hi}!`, n === 1 ? 'I like it here!' : n % 100 === 0 ? `${n} days together!` : `We’ve been together ${n} days.`, have === 1 ? 'Just you and me!' : `${have} of us on the shelf!`);
  const close = app.catalog.map((s) => ({ s, left: s.figs.filter((f) => !f.secret && !app.owned(f.id)).length, got: s.figs.some((f) => app.owned(f.id)) })).filter((x) => x.got && x.left > 0 && x.left <= 3).sort((a, b) => a.left - b.left)[0]; if (close) l.push(`Only ${close.left} to go in ${close.s.name}!`);
  if (c.month === 12) l.push('Do you like my hat?'); l.push('Boing!', 'Hi! Hi! Hi!', 'You have good taste.', 'What are we doing today?'); return l;
}

/* ---- on the home page ---- */
// Where the head is in the picture: the middle of its top, and how wide it is. It is read from the picture itself, starting at the face.
// Tall ears stick out behind a hat instead of carrying it, and wide ears don't make it bigger.
export function headOf(img, [fx, fy, fs]) {
  if (!fs) return null; // upside down, so no hat
  const w = 120, h = Math.round((w * img.naturalHeight) / img.naturalWidth), c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(img, 0, 0, w, h); const d = g.getImageData(0, 0, w, h).data, solid = (x, y) => x >= 0 && x < w && y >= 0 && y < h && d[(Math.round(y) * w + Math.round(x)) * 4 + 3] > 120;
  const cx = fx * w, cy = fy * h, tops = []; for (let x = cx - fs * w * 0.1; x <= cx + fs * w * 0.1; x += 1) { let y = cy; if (!solid(x, y)) continue; while (solid(x, y - 1)) y--; tops.push(y); } if (!tops.length) return null; tops.sort((a, b) => a - b); const y = Math.max(tops[tops.length >> 1], cy - fs * w * 0.58), row = y + fs * w * 0.17; let a = cx, b = cx; const far = fs * w * 0.42; while (cx - a < far && solid(a - 1, row)) a--; while (b - cx < far && solid(b + 1, row)) b++;
  return { x: (a + b) / 2 / w, y: y / h, w: Math.min(fs * 0.74, Math.max(fs * 0.5, (b - a) / w)) };
}
const cloud = '<svg viewBox="0 0 60 26" aria-hidden="true"><path d="M12 25a9 9 0 0 1 1-18 13 13 0 0 1 24-2 10 10 0 0 1 12 8 6.500 6.500 0 0 1-1 12z" fill="#fff"/></svg>'.replace(/6\.500/g, '6.5');
export function scene() {
  const v = is(), c = clock(), f = app.figOf.get(v), src = app.art(v), h = hat(c);
  return `<div class="pet sky-${c.sky}${c.asleep ? ' asleep' : ''}${peeks(v) ? ' peeks' : ''}${c.sky === 'night' && v.startsWith('sm-') ? ' lit' : ''}"><div class="sky" aria-hidden="true"><i class="orb"></i>${c.sky === 'night' ? '<i class="stars"></i>' : `<span class="cl c1a">${cloud}</span><span class="cl c2a">${cloud}</span>`}<i class="hill"></i></div>
    <div class="petbox"><button type="button" class="petfig" aria-label="${app.esc(callName())}, your pet. Tap to say hi."><span class="sway"><span class="breathe"><img class="who" src="${app.esc(src)}" alt="" draggable="false">${c.sky === 'night' && v.startsWith('sm-') ? `<i class="glows"><i style="--m:url('${app.esc(new URL(src, document.baseURI).href)}')"></i></i>` : ''}${h ? `<img class="hat h-${h}" src="img/pet/${h}.svg" alt="" hidden>` : ''}${c.asleep ? '<i class="zzz moves">z<b>z</b><b>z</b></i>' : ''}</span></span></button></div><p class="says" role="status" hidden></p></div>`;
}
export const label = () => (is() ? callName() : 'Pick a pet');
const calm = matchMedia('(prefers-reduced-motion: reduce)');
let hush = null, said = 0, busy = false;
export function wire(root) {
  const box = root?.querySelector('.pet'); if (!box) return Promise.resolve(); const v = is(), f = app.figOf.get(v), i = box.querySelector('.who'), fig = box.querySelector('.petfig'), says = box.querySelector('.says'), c = clock(), l = lines(c); said = 0;
  const say = (t, ms = 3200) => { says.textContent = t; says.hidden = false; says.classList.remove('up'); void says.offsetWidth; says.classList.add('up'); clearTimeout(hush); hush = setTimeout(() => { says.hidden = true; }, ms); };
  const hop = async (n = 1, high = 17) => { if (busy || calm.matches) return; busy = true; try { for (let k = 0; k < n; k++) await fig.animate([{ transform: 'none' }, { transform: 'scale(1.09,.88)', offset: 0.16 }, { transform: `translateY(-${high}%) scale(.95,1.07)`, offset: 0.45 }, { transform: 'translateY(0) scale(1.1,.87)', offset: 0.76 }, { transform: 'scale(.98,1.03)', offset: 0.89 }, { transform: 'none' }], { duration: 640, easing: 'cubic-bezier(.35,.1,.4,1)' }).finished; } catch { /* it left the page */ } finally { busy = false; } };
  fig.onclick = () => { if (busy) return; if (c.asleep) { if (!calm.matches) fig.animate([{ rotate: '0deg' }, { rotate: '-4deg' }, { rotate: '3deg' }, { rotate: '0deg' }], { duration: 700, easing: 'ease-in-out' }); } else hop(); say(l[said++ % l.length]); };
  return i.decode().catch(() => {}).then(() => {
    const at = f && i.naturalWidth && headOf(i, app.faceOf(v)); const s = box.querySelector('.breathe'); if (at) for (const [k, n] of Object.entries(at)) s.style.setProperty(`--h${k}`, k === 'w' ? n : n * 100); s.style.setProperty('--ratio', i.naturalWidth / i.naturalHeight); const h = box.querySelector('.hat'); if (h && at) h.hidden = false;
    if (!news) return; const n = news; news = null; setTimeout(() => { if (!box.isConnected) return; say(n.set ? `We finished ${n.set}!` : n.fig === v ? 'That’s me!' : `Welcome home, ${n.fig2}!`, 5000); hop(n.set ? 4 : 2, 22); if (n.set) app.burst(true); }, 700);
  });
}

/* ---- choosing ---- */
export function panel(first = '') {
  const have = [...new Set([...app.items].sort((a, b) => b.added - a.added).map((i) => i.figId))].filter((id) => app.figOf.get(id)?.img); let v = first || is();
  if (!have.length) { app.panel('Pick a pet', '<p>Add a figure to your collection first. Then it can live on your home page.</p><a class="btn wide" href="#sets" style="margin-bottom:24px">Browse sets</a>'); return; }
  app.panel(is() ? 'Your pet' : 'Pick a pet', `<p class="soft">One of your figures lives on your home page. It says hi when you tap it, sleeps at night and dresses up on special days.</p><label>Name<input id="petname" maxlength="${NAME}" autocomplete="off" value="${app.esc(is() && v === me.v ? me.name : '')}"></label><div class="shelf flush pick2">${have.map((id) => `<button type="button" class="fig" data-pet="${id}"><span class="pic">${app.pic(app.art(id))}</span><b>${app.esc(app.figOf.get(id).name)}</b></button>`).join('')}${app.gaps(have.length)}</div>${is() ? '<p class="center"><button type="button" class="link" data-nopet>Show the 3D figure instead</button></p>' : ''}<div class="save"><button type="button" class="btn wide" id="petok"></button></div>`);
  const $ = (s) => document.querySelector(`#sheet ${s}`), mark = () => { document.querySelectorAll('#sheet [data-pet]').forEach((b) => b.setAttribute('aria-pressed', b.dataset.pet === v)); $('#petok').disabled = !v; $('#petok').textContent = is() ? 'Save' : 'Bring it home'; $('#petname').placeholder = v ? app.figOf.get(v).name.slice(0, NAME) : 'Mochi'; }; mark();
  on($('.in'), '[data-pet]', (b, d) => { v = d.pet; mark(); });
  on($('.in'), '[data-nopet]', async () => { await choose({ v: '', name: '', since: 0 }); app.close(); app.render(true); });
  $('#petok').onclick = async () => { const same = v === me.v && me.since; await choose({ v, name: $('#petname').value, since: same ? me.since : Date.now() }); app.close(); if (!same) app.toast(`${callName()} moved in`); if (['', '#', '#home'].includes(location.hash)) app.render(); else location.hash = '#home'; };
}
export const reset = () => { me = clean(null); news = null; };
