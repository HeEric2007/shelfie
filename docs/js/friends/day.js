// Figure of the day. The date picks it, so everyone sees the same one without anything being stored.
// Each answer is a vote saved under that person's own activity, where their friends can read it.
import { app, first, friendList, list, on, uid } from './core.js';
import { ANSWERS, T, answer, answered } from './talk.js';

const dayOf = (back = 0) => { const d = new Date(`${app.today()}T12:00`); d.setDate(d.getDate() - back); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
const hash = (s) => { let h = 2166136261; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); h = Math.imul(h ^ (h >>> 15), 2246822507); return (h ^ (h >>> 13)) >>> 0; };
// The figure with the lowest number for that date wins, so adding a new set later hardly ever changes a day.
const picked = new Map();
export function figOn(day) { if (!picked.has(day)) { let best = null, low = Infinity; for (const f of app.figOf.values()) if (f.img) { const h = hash(`${day} ${f.id}`); if (h < low) { low = h; best = f; } } picked.set(day, best); } return picked.get(day); }
const people = () => [uid(), ...friendList().map((l) => l.who)], name = (u) => (u === uid() ? 'You' : app.esc(first(u)));
const results = (day) => Object.keys(ANSWERS).map((k) => [k, people().filter((u) => answered(u, day) === k)]);

export function draw() {
  if (T.on !== true) return ''; const day = dayOf(), f = figOn(day); if (!f) return '';
  const my = answered(uid(), day), now = results(day), old = results(dayOf(1)).filter(([, l]) => l.length), was = figOn(dayOf(1)), waiting = now.reduce((n, [, l]) => n + l.length, 0);
  return `<section class="note daily" aria-label="Figure of the day"><button type="button" class="mini" data-fig="${f.id}" aria-label="Open ${app.esc(f.name)}">${app.pic(f.img)}</button><div><small>Figure of the day</small><b>${app.esc(f.name)}</b><small>${app.esc(app.seriesOf.get(f.id).name)}</small></div>
    <div class="answers" role="group" aria-label="What do you think?">${now.map(([k, l]) => `<button type="button" data-answer="${k}" aria-pressed="${my === k}">${ANSWERS[k]}${my ? ` <span>${l.length}</span>` : ''}</button>`).join('')}</div>
    ${my ? now.filter(([, l]) => l.length).map(([k, l]) => `<p class="small"><b>${ANSWERS[k]}:</b> ${list(l.map(name))}</p>`).join('') : `<p class="soft small">${waiting ? `${waiting} ${waiting === 1 ? 'friend has' : 'friends have'} answered. Answer to see what they said.` : 'You’ll see what your friends say once you answer.'}</p>`}
    ${old.length ? `<p class="soft small">Yesterday, ${app.esc(was.name)}: ${old.map(([k, l]) => `${l.length} ${ANSWERS[k].toLowerCase()}`).join(', ')}</p>` : ''}</section>`;
}
export const wire = (root) => on(root, '[data-answer]', async (b, d) => { await answer(dayOf(), d.answer); app.render(true); });
