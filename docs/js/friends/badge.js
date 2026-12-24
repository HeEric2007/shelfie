// Badges are worked out from the shelf each time, so there is nothing extra to store.
import { app } from './core.js';
import { stats } from '../pet/state.js';

const full = (s, has) => { const f = s.figs.filter((x) => !x.secret); return f.length > 0 && f.every((x) => has.has(x.id)); };
function badges(ids, count, p) {
  const has = new Set(ids), figs = [...has].map((id) => app.figOf.get(id)).filter(Boolean), sets = [...has].map((id) => app.seriesOf.get(id)).filter(Boolean), brand = (b) => sets.filter((s) => s.brand === b).length;
  const done = app.catalog.filter((s) => full(s, has)).length, hippers = sets.filter((s) => /hipper/.test(s.id)).length, some = (re) => sets.filter((s) => re.test(s.id)).length, kinds = new Set(sets.map((s) => s.id)).size;
  return [['first', 'First figure', 'Add a figure', count, 1], ['shelf10', 'Growing shelf', 'Have 10 figures', count, 10], ['shelf25', 'Full shelf', 'Have 25 figures', count, 25], ['village', 'Little village', 'Have 50 figures', count, 50], ['city', 'Tiny city', 'Have 100 figures', count, 100],
    ['both', 'Best of both', 'Have a Smiski and a Sonny Angel', !!brand('smiski') + !!brand('sonny'), 2], ['secret', 'Secret keeper', 'Find a secret figure', figs.filter((f) => f.secret).length, 1], ['set1', 'Set finisher', 'Finish a set', done, 1], ['set5', 'Set master', 'Finish 5 sets', done, 5],
    ['hipper', 'Hipper fan', 'Have 5 Hippers', hippers, 5], ['glow', 'Glow squad', 'Have 15 different Smiski', brand('smiski'), 15], ['choir', 'Angel choir', 'Have 15 different Sonny Angels', brand('sonny'), 15],
    ['set10', 'Set legend', 'Finish 10 sets', done, 10], ['tour', 'Explorer', 'Have figures from 15 different sets', kinds, 15], ['animals', 'Animal friends', 'Have 10 animal figures', some(/animal|cat-|dog-|dinosaur|creature|marine|bug-s/), 10], ['holiday', 'Holiday spirit', 'Have a Christmas figure', some(/christmas|santa|advent|winter-wonderland|happiness-snow/), 1],
    // These come from looking after a pet, so they only show on my own profile.
    ...(p ? [['treat', 'Snack time', 'Give your pets 25 snacks', p.treats, 25], ['bestie', 'Best buddies', 'Reach friendship level 5 with a pet', p.level, 5], ['seeker', 'Found you', 'Find your pet 3 times in hide and seek', p.seen, 3], ['host', 'Good host', 'Send 3 visiting pets home with a snack', p.guests, 3], ['month', 'A month together', 'Spend 30 days with a pet', p.days, 30]] : [])]
    .map(([icon, name, how, n, need]) => ({ icon, name, how, n: Math.min(n, need), need, ok: n >= need }));
}
const draw = (b) => `<li class="${b.ok ? 'ok' : ''}"><img src="img/badges/${b.icon}.svg" alt="" loading="lazy"><b>${b.name}</b><small>${b.how}${b.ok || b.need === 1 ? '' : ` (${b.n}&nbsp;of&nbsp;${b.need})`}</small></li>`;
export const all = () => { const { shelf, count } = app.have(); return badges(shelf, count, stats()); };
export const names = () => all().filter((b) => b.ok).map((b) => b.name);
export function mine() { const all2 = all().sort((a, b) => b.ok - a.ok); return `<h2>Badges <small class="soft">${all2.filter((b) => b.ok).length} of ${all2.length}</small></h2><ul class="badges">${all2.map(draw).join('')}</ul>`; }
export function friend(p) { const l = p.shelf ? badges(p.shelf, p.count).filter((b) => b.ok) : []; return l.length ? `<h2>Badges</h2><ul class="badges">${l.map(draw).join('')}</ul>` : ''; }
