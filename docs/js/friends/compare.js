// Two shelves side by side: what you share, what only one of you has, and who is closer on each set.
import { app, first, on } from './core.js';

export const act = (p) => (p.shelf ? '<button type="button" class="btn alt" data-compare>Compare shelves</button>' : '');
function open(p) {
  const theirs = new Set(p.shelf.filter((id) => app.figOf.has(id))), n = app.esc(first(p.uid)), mine = [...new Set(app.items.map((i) => i.figId))].filter((id) => app.figOf.has(id));
  const lists = { both: mine.filter((id) => theirs.has(id)), them: [...theirs].filter((id) => !app.owned(id)), you: mine.filter((id) => !theirs.has(id)) };
  const empty = { both: 'You don’t have any of the same figures yet.', them: `You have everything ${n} has.`, you: `${n} has everything you have.` };
  const sets = app.catalog.map((s) => ({ s, you: s.figs.filter((f) => app.owned(f.id)).length, them: s.figs.filter((f) => theirs.has(f.id)).length })).filter((x) => x.you && x.them).sort((a, b) => Math.max(b.you, b.them) / b.s.figs.length - Math.max(a.you, a.them) / a.s.figs.length).slice(0, 8);
  app.panel(`You and ${n}`, `<div class="seg" role="group" aria-label="Show">${[['both', 'Both'], ['them', `Only ${n}`], ['you', 'Only you']].map(([k, l]) => `<button type="button" data-side="${k}">${l} <small>${lists[k].length}</small></button>`).join('')}</div><div id="side"></div>
    ${sets.length ? `<h2>Sets you’re both collecting</h2>${sets.map(({ s, you, them }) => `<div class="duel"><b>${app.esc(s.name)}</b>${app.meter('You', you, s.figs.length)}${app.meter(n, them, s.figs.length)}</div>`).join('')}` : ''}<div style="height:26px"></div>`);
  const sheet = document.querySelector('#sheet'), show = (k) => {
    sheet.querySelectorAll('[data-side]').forEach((b) => b.setAttribute('aria-pressed', b.dataset.side === k));
    const l = lists[k]; sheet.querySelector('#side').innerHTML = l.length ? `<div class="shelf flush">${l.slice(0, 60).map(app.card).join('')}${app.gaps(Math.min(60, l.length))}</div>${l.length > 60 ? `<p class="soft small">And ${l.length - 60} more.</p>` : ''}` : `<p class="soft">${empty[k]}</p>`;
  };
  sheet.querySelectorAll('[data-side]').forEach((b) => { b.onclick = () => show(b.dataset.side); }); show('both');
}
export const wire = (root, p) => on(root, '[data-compare]', () => open(p));
