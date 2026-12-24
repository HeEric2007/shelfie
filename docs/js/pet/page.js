// The pet's own page: friendship, clothes, its place, tricks, visits and its diary. It is only loaded when someone opens it.
import { S, app, first, friendList, on } from '../friends/core.js';
import * as pet from './state.js';
import { PLACES, SLOTS, SNACKS, TOYS, TRICKS, WEAR, fits, opens, ready } from './wear.js';
import { draw as scene, clock, dress, mine, move, speaker } from './scene.js';
import * as visit from './visit.js';
import { all as badges } from '../friends/badge.js';

const TABS = { wear: 'Clothes', place: 'Place', tricks: 'Tricks', visits: 'Visits', diary: 'Diary' };
const lock = '<svg class="lock" viewBox="0 0 24 24" aria-hidden="true"><rect x="5" y="11" width="14" height="9" rx="2.5"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/></svg>';
const pick = (data, on2, art, name, small, open = true) => `<button type="button" class="pickme${open ? '' : ' shut'}" ${data} aria-pressed="${on2}"${open ? '' : ` aria-label="${app.esc(name)}, locked. ${app.esc(small)}"`}><span>${art}${open ? '' : lock}</span><b>${name}</b><small>${small}</small></button>`;
const when = (t) => new Date(t).toLocaleDateString('en-US', { month: 'short', day: 'numeric', ...(new Date(t).getFullYear() !== new Date().getFullYear() && { year: 'numeric' }) });

const PARTS = {
  wear() {
    const w = pet.bond().w, got = new Map(badges().map((b) => [b.icon, b]));
    return `<p class="soft small">Badges unlock new clothes. Tap something again to take it off.</p>${Object.entries(SLOTS).map(([slot, title], i) => `<h3>${title}</h3>${fits(pet.is(), slot) ? '' : `<p class="soft small">These don’t show on ${app.esc(pet.callName())}, because of how it’s posed.</p>`}<div class="picks">${Object.entries(WEAR).filter(([, x]) => x[1] === slot).sort(([, a], [, b]) => (!b[5] || got.get(b[5])?.ok || 0) - (!a[5] || got.get(a[5])?.ok || 0)).map(([k, x]) => { const b = got.get(x[5]), open = !b || b.ok || w[i] === k; return pick(`data-wearit="${k}"`, w[i] === k, `<img src="img/pet/${k}.svg" alt="" loading="lazy">`, x[0], w[i] === k ? 'Wearing it' : open ? b ? b.name : 'Yours' : `${b.how}${b.need > 1 ? ` (${b.n}/${b.need})` : ''}`, open); }).join('')}</div>`).join('')}`;
  },
  place() {
    const n = pet.now(), top = pet.top(), need = (l) => `Level ${l}`;
    return `<h3>Where it lives</h3><div class="picks">${Object.entries(PLACES).map(([k, [name, l]]) => pick(`data-place="${k}"`, n.place === k, `<i class="mini sky-noon">${k ? `<img src="img/pet/p-${k}.svg" alt="" loading="lazy">` : ''}</i>`, name, l > top ? need(l) : n.place === k ? 'Living here' : 'Yours', l <= top)).join('')}</div><h3>Something of its own</h3><div class="picks">${Object.entries(TOYS).map(([k, [name, l]]) => pick(`data-toy="${k}"`, n.toy === k, `<img src="img/room/${k}.svg" alt="" loading="lazy">`, name, l > top ? need(l) : n.toy === k ? 'Out now' : 'Yours', l <= top)).join('')}</div>
      <h3>Best friend</h3><p class="soft small">${pet.pal() ? `${app.esc(pet.callName(pet.pal()))} lives here too. Tap them on Home to hear them talk.` : 'A second figure can move in. They talk, nap and hang out together.'}</p><div class="row"><button type="button" class="btn alt" data-pal>${pet.pal() ? 'Change' : 'Pick a best friend'}</button>${pet.pal() ? '<button type="button" class="btn alt" data-nopal>Move out</button>' : ''}</div>`;
  },
  tricks() { const l = pet.level(); return `<p class="soft small">Tricks come with friendship. Tap one to see it. It also shows them off when you tap it on Home.</p><div class="picks">${Object.entries(TRICKS).map(([k, [name, n]]) => pick(`data-trick="${k}"`, false, `<img src="${app.esc(app.art(pet.is()))}" alt="" class="t-${k}">`, name, n > l ? `Level ${n}` : 'Knows it', n <= l)).join('')}</div>${sheet()}`; },
  visits() {
    if (!visit.can()) return `<p>${app.prof.handle ? 'Visits aren’t available right now.' : 'Pets can visit each other. For that you need an account, a username and a friend on Shelfie.'}</p>${app.prof.handle ? '' : '<a class="btn alt wide" href="#friends">Go to Friends</a>'}`;
    const n = pet.now(), out = pet.away();
    return `<label class="tick note"><input type="checkbox" data-open ${n.open ? 'checked' : ''}><span>Let pets visit<small>Friends can see your pet and send theirs over. You can turn this off anytime.</small></span></label>${out ? `<div class="note"><p><b>${app.esc(pet.callName())} is visiting ${app.esc(out.name)}.</b> It comes home by ${new Date(out.t + pet.AWAY).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })}.</p><button type="button" class="btn alt wide" data-home2>Call it home</button></div>` : ''}<h3>Friends to visit</h3><div id="mates"><p class="soft small">${friendList().length || !S.loadedAt ? 'Looking for open doors…' : 'Add a friend first, on the Friends page.'}</p></div>`;
  },
  diary() {
    const name = (e) => app.esc(pet.callName(e.v)), T = { met: (e) => `${name(e)} moved in.`, lvl: (e) => `${name(e)} and you reached level ${e.x}: ${pet.title(Number(e.x)) || ''}.`, fav: (e) => `Found out ${name(e)}’s favorite snack: ${app.esc(e.x)}.`, set: (e) => `Finished ${app.esc(e.x)} together.`, found: (e) => `Found ${name(e)} hiding.`, visit: (e) => `${name(e)} visited ${app.esc(e.x)}.`, guest: (e) => `${app.esc(e.x)}’s pet came over.`, day: (e) => `${e.x} days with ${name(e)}!` }, l = pet.now().log;
    return `<ul class="diary">${l.map((e) => `<li><b>${T[e.k](e)}</b><small>${when(e.t)}</small></li>`).join('')}</ul>${l.length ? '' : '<p class="soft">Moments you share show up here.</p>'}`;
  },
};
// Every level and what it brings.
const sheet = () => `<h3>What’s next</h3><ul class="diary">${Array.from({ length: 9 }, (_, i) => i + 2).filter((n) => n > pet.level()).slice(0, 3).map((n) => `<li><b>Level ${n}: ${pet.title(n)}</b><small>${opens(n).map((s) => s[0].toUpperCase() + s.slice(1)).join('. ') || 'You’re closer than ever'}</small></li>`).join('') || '<li><b>You’ve reached the top level.</b></li>'}</ul>`;

export function draw(view, tab) {
  if (!pet.is()) { view.innerHTML = '<a class="back" href="#home">‹ Home</a><h1>Your pet</h1><p>One of your figures can live on your home page. Give it snacks, dress it up and become friends.</p><button type="button" class="btn wide" data-petpick>Pick a pet</button>'; return; }
  const now = Object.hasOwn(TABS, tab) ? tab : 'wear', s = pet.steps(), n = pet.now(), fav = pet.bond().k ? SNACKS[pet.favorite()] : '';
  view.innerHTML = `<a class="back" href="#home">‹ Home</a><div class="pethead"><h1>${app.esc(pet.callName())}</h1><button type="button" class="btn alt" data-petpick>Change</button></div><div class="petstage"${['wear', 'place', 'tricks'].includes(now) ? ' data-stays' : ''}><div>${scene(mine(), n)}</div></div>
    <div class="note bondcard"><p><b>Level ${s.n}, ${s.title}</b><span>${s.left ? `${s.left} to go` : 'Top level'}</span></p><span class="along"><i style="width:${Math.max(3, s.part * 100)}%"></i></span><small class="soft">${pet.days()} day${pet.days() === 1 ? '' : 's'} together. ${fav ? `Loves ${fav.toLowerCase()}.` : 'You haven’t found its favorite snack yet.'} Say hi and give it snacks to grow closer.</small></div>
    <div class="seg ptabs" role="group" aria-label="Pet">${Object.entries(TABS).map(([k, t]) => `<button type="button" data-ptab="${k}" aria-pressed="${k === now}">${t}</button>`).join('')}</div><div id="petpart">${PARTS[now]()}</div>
    ${now === 'diary' ? '' : `<label class="tick note" style="margin-top:22px"><input type="checkbox" data-hide ${n.hide ? 'checked' : ''}><span>Hide and seek<small>Some days it hides on another tab for you to find.</small></span></label>`}`;
  const box = view.querySelector('.pet'), fig = box.querySelector('.as-me'), say = speaker(box), again = () => { const y = scrollY, t = view.querySelector('.ptabs').scrollLeft; draw(view, now); view.querySelector('.ptabs').scrollLeft = t; scrollTo(0, y); stay(); }; dress(box); stay();
  box.querySelectorAll('.petfig').forEach((b) => { b.onclick = () => { move(b, clock().asleep ? 'snore' : 'hop'); if (b === fig) pet.hello()?.then?.(again).catch(() => {}); }; });
  view.querySelectorAll('[data-ptab]').forEach((b) => { b.onclick = () => { history.replaceState(null, '', `#pet/${b.dataset.ptab}`); const y = scrollY, t = view.querySelector('.ptabs').scrollLeft; draw(view, b.dataset.ptab); view.querySelector('.ptabs').scrollLeft = t; scrollTo(0, y); stay(); view.querySelector(`[data-ptab=${b.dataset.ptab}]`).focus({ preventScroll: true }); }; });
  // Puts the change on right away, and keeps the keyboard where it was.
  const act = (sel, key, f) => on(view, sel, async (b, d) => { if (b.classList.contains('shut')) { app.toast(b.querySelector('small').textContent.startsWith('Level') ? `Opens at friendship ${b.querySelector('small').textContent.toLowerCase()}` : `To unlock it: ${b.querySelector('small').textContent}`); return; } await f(d[key]); again(); view.querySelector(`[data-${key}="${d[key]}"]`)?.focus({ preventScroll: true }); });
  act('[data-wearit]', 'wearit', async (k) => { await pet.wear(WEAR[k][1], k); });
  act('[data-place]', 'place', (k) => pet.save({ place: k })); act('[data-toy]', 'toy', (k) => pet.save({ toy: n.toy === k ? '' : k }));
  view.querySelectorAll('[data-trick]').forEach((b) => { b.onclick = () => { const k = b.dataset.trick; if (b.classList.contains('shut')) return app.toast(`Opens at friendship ${b.querySelector('small').textContent.toLowerCase()}`); move(fig, k); say({ wiggle: 'Wiggle wiggle!', spin: 'Wheee!', jump: 'So high!', dance: 'Dance with me!', flip: 'Ta-da!', moon: 'Smooth…', shine: 'Shiny!' }[k], 2200, fig); }; });
  on(view, '[data-hide]', async () => { await pet.save({ hide: !n.hide }); again(); });
  on(view, '[data-open]', async () => { try { await visit.setOpen(!n.open); } catch (e) { await pet.save({ open: n.open }); throw e.status === 403 ? new Error('Visits aren’t available right now.') : e; } again(); });
  on(view, '[data-home2]', async () => { await visit.callHome(); again(); });
  on(view, '[data-nopal]', async () => { await pet.save({ pal: '' }); again(); });
  on(view, '[data-pal]', () => palPicker(again));
  if (now === 'wear' && !fitted) ready().then(() => { fitted = true; if (view.contains(box) && !fits(pet.is(), 'h')) again(); });
  if (now === 'visits' && visit.can() && (friendList().length || !S.loadedAt)) friendsReady(view).then(visit.cards).then((l) => {
    const el = view.querySelector('#mates'); if (!el) return; if (!friendList().length) { el.innerHTML = '<p class="soft small">Add a friend first, on the Friends page.</p>'; return; } const free = !pet.away();
    el.innerHTML = l.length ? `<ul class="mates">${l.map(({ who, card }) => `<li><span class="pic">${app.pic(app.art(card.v))}</span><span><b>${app.esc(card.name)}</b><small>${app.esc(first(who))}, level ${card.level}</small></span><button type="button" class="btn alt" data-go2="${app.esc(who)}" ${free ? '' : 'disabled'}>Visit</button></li>`).join('')}</ul>` : '<p class="soft small">None of your friends let pets visit yet. They can turn it on here, on their own pet’s page.</p>';
    el.querySelectorAll('[data-go2]').forEach((b) => { b.onclick = () => visit.notePicker(b.dataset.go2, again); });
  }).catch(() => { const el = view.querySelector('#mates'); if (el) el.innerHTML = '<p class="soft small">Could not look right now. Try again in a moment.</p>'; });
}
let fitted = false;
// While you scroll through clothes, places or tricks, a small copy of the picture stays in the corner, so you see every change.
function stay(e) {
  const s = document.querySelector('#view > [data-stays]'); if (!s) return; const was = s.classList.contains('mini'), mini = s.getBoundingClientRect().bottom < 280; s.classList.toggle('mini', mini);
  if (e && mini && !was && !matchMedia('(prefers-reduced-motion: reduce)').matches) s.firstElementChild.animate([{ scale: 0.6, opacity: 0 }, { scale: 1, opacity: 1 }], { duration: 220, easing: 'cubic-bezier(.2,.8,.3,1)' });
}
addEventListener('scroll', stay, { passive: true });
// Right after the app opens, friends may still be on their way.
async function friendsReady(view) { for (let i = 0; !S.loadedAt && i < 50 && view.querySelector('#mates'); i++) await new Promise((ok) => setTimeout(ok, 300)); if (!S.loadedAt) throw new Error('No friends yet'); }
function palPicker(done) {
  const have = [...new Set([...app.items].sort((a, b) => b.added - a.added).map((i) => i.figId))].filter((id) => app.figOf.get(id)?.img && id !== pet.is());
  app.panel('Pick a best friend', have.length ? `<p class="soft">It moves in with ${app.esc(pet.callName())}.</p><div class="shelf flush pick2">${have.map((id) => `<button type="button" class="fig" data-palpick="${id}"><span class="pic">${app.pic(app.art(id))}</span><b>${app.esc(app.figOf.get(id).name)}</b></button>`).join('')}${app.gaps(have.length)}</div>` : '<p>Add another figure to your collection first.</p>');
  on(document.querySelector('#sheet .in'), '[data-palpick]', async (b, d) => { await pet.save({ pal: d.palpick }); app.close(); app.toast(`${pet.callName(d.palpick)} moved in too`); done(); });
}
