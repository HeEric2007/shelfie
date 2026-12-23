// Badges are worked out from the shelf each time, so there is nothing extra to store.
import { app } from './core.js';

const full = (s, has) => { const f = s.figs.filter((x) => !x.secret); return f.length > 0 && f.every((x) => has.has(x.id)); };
function badges(ids, count) {
  const has = new Set(ids), figs = [...has].map((id) => app.figOf.get(id)).filter(Boolean), sets = [...has].map((id) => app.seriesOf.get(id)).filter(Boolean), brand = (b) => sets.filter((s) => s.brand === b).length;
  const done = app.catalog.filter((s) => full(s, has)).length, hippers = sets.filter((s) => /hipper/.test(s.id)).length;
  return [['first', 'First figure', 'Add a figure', count, 1], ['shelf10', 'Growing shelf', 'Have 10 figures', count, 10], ['shelf25', 'Full shelf', 'Have 25 figures', count, 25], ['village', 'Little village', 'Have 50 figures', count, 50], ['city', 'Tiny city', 'Have 100 figures', count, 100],
    ['both', 'Best of both', 'Have a Smiski and a Sonny Angel', !!brand('smiski') + !!brand('sonny'), 2], ['secret', 'Secret keeper', 'Find a secret figure', figs.filter((f) => f.secret).length, 1], ['set1', 'Set finisher', 'Finish a set', done, 1], ['set5', 'Set master', 'Finish 5 sets', done, 5],
    ['hipper', 'Hipper fan', 'Have 5 Hippers', hippers, 5], ['glow', 'Glow squad', 'Have 15 different Smiski', brand('smiski'), 15], ['choir', 'Angel choir', 'Have 15 different Sonny Angels', brand('sonny'), 15]]
    .map(([icon, name, how, n, need]) => ({ icon, name, how, n: Math.min(n, need), need, ok: n >= need }));
}
const draw = (b) => `<li class="${b.ok ? 'ok' : ''}"><img src="img/badges/${b.icon}.svg" alt="" loading="lazy"><b>${b.name}</b><small>${b.how}${b.ok || b.need === 1 ? '' : ` (${b.n}&nbsp;of&nbsp;${b.need})`}</small></li>`;
export const names = () => { const { shelf, count } = app.have(); return badges(shelf, count).filter((b) => b.ok).map((b) => b.name); };
export function mine() { const { shelf, count } = app.have(), all = badges(shelf, count).sort((a, b) => b.ok - a.ok); return `<h2>Badges <small class="soft">${all.filter((b) => b.ok).length} of ${all.length}</small></h2><ul class="badges">${all.map(draw).join('')}</ul>`; }
export function friend(p) { const l = p.shelf ? badges(p.shelf, p.count).filter((b) => b.ok) : []; return l.length ? `<h2>Badges</h2><ul class="badges">${l.map(draw).join('')}</ul>` : ''; }
