// How alike two collections are, worked out on the phone from what each person has, wants and loves.
import { app, first, list, mini } from './core.js';

const cos = (a, b) => { let dot = 0, x = 0, y = 0; for (const k of new Set([...a.keys(), ...b.keys()])) { const p = a.get(k) || 0, q = b.get(k) || 0; dot += p * q; x += p * p; y += q * q; } return x && y ? dot / Math.sqrt(x * y) : 0; };
const tally = (ids, key) => { const m = new Map(); for (const id of ids) { const s = app.seriesOf.get(id), k = key(s); m.set(k, (m.get(k) || 0) + (key(s) === s.id ? 1 / s.figs.length : 1)); } return m; };
export function friend(p) {
  if (!p.shelf) return '';
  const known = (l) => [...new Set(l || [])].filter((id) => app.figOf.has(id)), n = app.esc(first(p.uid)), mine = known(app.items.map((i) => i.figId)), theirs = known(p.shelf), title = `<h2 style="margin-top:0">Taste match</h2>`;
  if (mine.length < 3 || theirs.length < 3) return `<div class="note taste">${title}<p>Once you and ${n} each have 3 figures, you’ll see how alike your taste is.</p></div>`;
  const myWish = [...app.wish], a = new Set([...mine, ...known(myWish)]), b = new Set([...theirs, ...known(p.wish)]), same = [...a].filter((id) => b.has(id));
  // Which sets you go for counts most, then the exact same figures, then the mix of Smiski and Sonny Angel.
  const pct = Math.round(100 * (0.45 * cos(tally(a, (s) => s.id), tally(b, (s) => s.id)) + 0.35 * (same.length / Math.sqrt(a.size * b.size)) + 0.2 * cos(tally(a, (s) => s.brand), tally(b, (s) => s.brand))));
  const love = known(p.favs).filter((id) => app.favs().includes(id)), want = known(p.wish).filter((id) => app.wish.has(id)), sets = [...tally(theirs, (s) => s.id).keys()].filter((id) => mine.some((x) => app.seriesOf.get(x).id === id)).slice(0, 3).map((id) => app.esc(app.setOf(id).name));
  const row = (label, ids) => (ids.length ? `<div class="swap"><small>${label}</small><div class="minis">${ids.slice(0, 5).map(mini).join('')}${ids.length > 5 ? `<span>+${ids.length - 5}</span>` : ''}</div></div>` : '');
  return `<div class="note taste">${title}<div class="alike"><div class="ring" style="--p:${pct}"><b>${pct}%</b></div><p><b>${pct >= 80 ? 'Shelf twins' : pct >= 55 ? 'Lots in common' : pct >= 30 ? 'Some overlap' : 'Opposites attract'}</b>${sets.length ? `<small>You’re both into ${list(sets)}.</small>` : '<small>You don’t collect any of the same sets yet.</small>'}</p></div>${row('You both love', love)}${row('You both want', want)}</div>`;
}
