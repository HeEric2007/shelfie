// Say you're about to open a blind box, let friends guess, then reveal who was inside.
import { S, app, first, list, mini, on, post, send, sharing, uid } from './core.js';
import { kinds } from './feed.js';

const guesses = (id) => [...S.inbox].filter(([, m]) => m.guess[id]).map(([u, m]) => [app.esc(first(u)), m.guess[id]]), nameOf = (id) => app.esc(app.figOf.get(id).name);
const opening = () => S.mine.find((p) => p.k === 'box' && !p.f.length);
kinds.box = (p, who, mine) => {
  const set = `<b>${app.esc(app.setOf(p.s).name)}</b>`, all = mine ? guesses(p.id) : [], my = S.sent.get(who)?.guess[p.id];
  if (!p.f.length) return { pin: true, text: mine ? `are about to open a ${set} box` : `is about to open a ${set} box`, body: mine ? `<p class="soft small">${all.length ? all.map(([n, id]) => `${n} guesses ${nameOf(id)}`).join('. ') : 'Friends can guess who’s inside.'}</p><div class="row"><button type="button" class="btn" data-reveal="${p.id}">Reveal</button><button type="button" class="btn alt" data-nobox="${p.id}">Cancel</button></div>`
    : `<button type="button" class="btn wide" data-guess="${p.id}" data-of="${app.esc(who)}">${my ? `Your guess: ${nameOf(my)}` : 'Guess who’s inside'}</button>` };
  const right = all.filter(([, id]) => id === p.f[0]).map(([n]) => n);
  return { text: `unboxed ${nameOf(p.f[0])} from ${set}`, body: `<div class="minis">${mini(p.f[0])}${right.length ? `<p>${list(right)} guessed it!</p>` : my ? `<p>${my === p.f[0] ? 'You guessed it!' : `You guessed ${nameOf(my)}.`}</p>` : ''}</div>` };
};
export const set = (s) => (uid() && app.prof.handle && sharing() ? `<button type="button" class="btn alt wide" data-unbox="${s.id}" style="margin-top:22px;background:var(--card)">Unbox one with friends</button>` : '');
function pick(title, s, done) {
  app.panel(title, `<div class="shelf flush">${s.figs.map((f) => `<button type="button" class="fig" data-who="${f.id}"><span class="pic">${app.pic(f.img)}</span><b>${app.esc(f.name)}</b></button>`).join('')}${app.gaps(s.figs.length)}</div><div style="height:26px"></div>`);
  on(document.querySelector('#sheet'), '[data-who]', (b, d) => done(d.who));
}
export function wire(root) {
  on(root, '[data-unbox]', async (b, { unbox }) => { const was = opening(); if (was) { app.toast(`You’re still opening a ${app.setOf(was.s).name} box. Reveal or cancel it first.`); location.hash = '#friends'; return; } await post({ id: `b-${crypto.randomUUID().slice(0, 8)}`, k: 'box', s: unbox }); app.toast('Friends can guess now. Reveal it here'); location.hash = '#friends'; });
  on(root, '[data-nobox]', async (b, { nobox }) => { await post({ id: nobox, gone: true }); app.render(true); });
  on(root, '[data-reveal]', (b, { reveal }) => { const p = S.mine.find((x) => x.id === reveal); pick('Who was inside?', app.setOf(p.s), async (id) => {
    const done = await app.quickAdd(id); await post({ id: p.id, k: 'box', s: p.s, f: [id], n: 1 }); if (done) await post({ id: `s-${p.s}`, k: 'set', s: p.s });
    app.close(); app.burst(done || !!app.figOf.get(id).secret); app.toast(done ? `${app.setOf(p.s).name} complete!` : 'Added to your collection'); app.render(true);
  }); });
  on(root, '[data-guess]', (b, { guess, of }) => { const p = S.feeds.get(of)?.posts.find((x) => x.id === guess); if (!p) return; pick('Who’s inside?', app.setOf(p.s), async (id) => { await send(of, (m) => { m.guess[guess] = id; }); app.close(); app.toast('Guess sent'); app.render(true); }); });
}
