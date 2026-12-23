// Sets that the people on a shared shelf finish together.
// Each person who joins a goal keeps one note on the shelf: the set, and which of its figures they have. Nobody's collection counts until they join.
import { ask } from '../pop.js';
import { app, list, meFirst, on, uid } from './core.js';
import { pickSet } from './pickset.js';

const MANY = 5; // goals one person can be in at a time, per shelf
export const text = (s) => `${s.id}:${s.figs.filter((f) => app.owned(f.id)).map((f) => f.id.slice(s.id.length + 2)).join(',')}`;
const split = (v) => { const i = v.indexOf(':'), s = app.setOf(v.slice(0, i)); return s && { s, ids: v.slice(i + 1).split(',').map((x) => `${s.id}--${x}`).filter((id) => s.figs.some((f) => f.id === id)) }; };
export const okPart = (v) => v.length <= 3000 && !!split(v);
// Mine that no longer match what I own.
export const stale = (l) => l.filter((x) => x.k === 'part' && x.by === uid()).map((x) => ({ x, v: text(split(x.v).s) })).filter(({ x, v }) => x.v !== v);
function goals(g, l) {
  const by = new Map();
  for (const x of [...l].sort((a, b) => a.t - b.t)) { if (x.k !== 'part' || !g.people.includes(x.by)) continue; const { s, ids } = split(x.v); if (!by.has(s.id)) by.set(s.id, { s, parts: new Map(), who: new Map() }); const o = by.get(s.id); if (o.parts.has(x.by)) continue; o.parts.set(x.by, x); for (const id of ids) o.who.set(id, [...(o.who.get(id) || []), x.by]); }
  return [...by.values()].map((o) => ({ ...o, left: o.s.figs.filter((f) => !o.who.has(f.id)), won: app.isDone(o.s, (id) => o.who.has(id)) }));
}
const and = (l, name) => list(meFirst(l).map(name));
const lacking = (l) => { const n = l.slice(0, l.length > 5 ? 4 : 5).map((f) => app.esc(f.name)); return list(l.length > 5 ? [...n, `${l.length - 4} more`] : n); };

export function section(g, l, { name, faces }) {
  const all = goals(g, l);
  return `<h2>Finish a set together</h2>${all.map(({ s, parts, who, left, won }) => { const n = s.figs.length, have = n - left.length, me = parts.has(uid()); return `<div class="note goal ${won ? 'won' : ''}"><button type="button" class="goaltop" data-goal="${s.id}">${s.pic ? `<img src="${app.setPic(s)}" alt="" loading="lazy" decoding="async">` : ''}<span><b>${app.esc(s.name)}</b><small>${won ? 'You finished it together!' : `${have} of ${n} together`}</small><span class="bar"><i style="width:${(have / n) * 100}%"></i></span></span></button>
    <p class="small">${won && left.length ? 'Only the secret one is still out there.' : left.length ? `<b>Still missing:</b> ${lacking(left)}` : `All ${n} figures, thanks to ${and([...new Set([...who.values()].flat())], (u) => (u === uid() ? 'you' : name(u)))}.`}</p>
    <div class="goalend">${faces([...parts.keys()])}<small class="soft">${and([...parts.keys()], name)}</small>${me ? '' : `<button type="button" class="btn" data-goaljoin="${s.id}">Join in</button>`}</div></div>`; }).join('')}
    ${all.length ? '' : '<p class="soft">Pick a set, and see who has which figure and what’s still missing.</p>'}<button type="button" class="btn alt wide" data-goalnew style="background:var(--card);margin-bottom:14px">${all.length ? 'Pick another set' : 'Pick a set'}</button>`;
}
export function wire(el, g, l, { name, place, drop, again }) {
  const all = goals(g, l), mine = all.filter((o) => o.parts.has(uid())).length;
  const join = async (s) => {
    if (mine >= MANY) throw new Error(`You can work on ${MANY} sets per shelf. Stop one first.`);
    await place(g, 'part', text(s), { x: 0, y: 0, size: 100 }); app.close(); again();
  };
  const tell = (s) => { const n = s.figs.filter((f) => app.owned(f.id)).length; return `Everyone on this shelf will see which figures you have from this set (${n} of ${s.figs.length}), and it updates as you find more. The rest of your collection isn’t shared.`; };
  on(el, '[data-goalnew]', () => pickSet('Pick a set', 'Everyone on this shelf will see which figures you have from it. The others choose whether to join in.', async (s) => {
    if (all.some((o) => o.s === s && o.parts.has(uid()))) { app.toast('You’re already working on that one'); return; }
    await join(s); app.toast('Set picked');
  }));
  on(el, '[data-goaljoin]', async (b, d) => { const s = app.setOf(d.goaljoin); if (!await ask('Join in?', tell(s), 'Join in')) return; const before = all.find((o) => o.s === s); await join(s); if (!before.won && app.isDone(s, (id) => before.who.has(id) || app.owned(id))) app.burst(true); app.toast('You’re in!'); });
  on(el, '[data-goal]', (b, d) => {
    const o = all.find((x) => x.s.id === d.goal), me = o.parts.get(uid()), s = o.s;
    app.panel(app.esc(s.name), `<p class="soft">${o.won ? 'You finished it together!' : `${s.figs.length - o.left.length} of ${s.figs.length} together.`}${o.left.length ? ' Faded ones are still missing.' : ''}</p><div class="shelf flush">${[...s.figs].sort((a, b2) => o.who.has(a.id) - o.who.has(b2.id)).map((f) => { const w = o.who.get(f.id); return `<button type="button" class="fig ${w ? '' : 'missing'}" data-fig="${f.id}"><span class="pic">${app.pic(f.img)}</span><b>${app.esc(f.name)}</b><small>${w ? and(w, name) : 'Still missing'}</small></button>`; }).join('')}${app.gaps(s.figs.length)}</div>
      <p style="text-align:center;margin:20px 0 26px">${me ? '<button type="button" class="link" data-goalstop>Stop sharing mine</button>' : '<button type="button" class="btn wide" data-goaljoin2>Join in</button>'}</p>`);
    const sheet = document.querySelector('#sheet');
    on(sheet, '[data-goalstop]', async () => { if (!await ask('Stop sharing mine?', o.parts.size > 1 ? 'Your figures won’t count toward this set anymore. The others can carry on.' : 'Nobody else has joined, so this set comes off the shelf.', 'Stop')) return; await drop(g.id, [me]); app.close(); again(); });
    on(sheet, '[data-goaljoin2]', async () => { if (!await ask('Join in?', tell(s), 'Join in')) return; await join(s); app.toast('You’re in!'); });
  });
}
