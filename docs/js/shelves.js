// Tags someone chose to show on their profile, each as a shelf of its own. Every other tag stays private.
import * as db from './db.js';
import * as records from './records.js';
import { known, many } from './tags.js';
import { app, on, uid } from './friends/core.js';

export const SHELVES = 3;
const FIT = 60, low = (t) => t.toLowerCase();
// Newest first. Only figures from the catalog, because a friend's phone has no picture of any other.
const figs = (t) => [...new Set([...app.items].sort((a, b) => b.added - a.added).filter((i) => app.figOf.has(i.figId) && (i.tags || []).some((x) => low(x) === low(t))).map((i) => i.figId))].slice(0, FIT);
const rows = () => { const seen = new Set(); return records.list('show').sort((a, b) => a.o - b.o || (a.id < b.id ? -1 : 1)).filter((r) => !seen.has(low(r.t)) && seen.add(low(r.t))); };
export const list = () => rows().map(({ t }) => ({ t, f: figs(t) })).filter((x) => x.f.length).slice(0, SHELVES);

const shelf = (t, ids, card, look) => `<h2>${app.esc(t)}</h2><div class="shelf ${look}">${ids.map(card).join('')}${app.gaps(ids.length)}</div>`;
const own = (id) => `<button type="button" class="fig" data-fig="${id}"><span class="pic">${app.cardPic(app.owned(id), app.figOf.get(id))}</span><b>${app.esc(app.figOf.get(id).name)}</b></button>`;
export const mine = (look) => { const l = list(); return `${l.map((x) => shelf(x.t, x.f, own, look)).join('')}<p style="margin:16px 0 0"><button type="button" class="link" data-shelves>${l.length ? 'Change tag shelves' : 'Show a tag as its own shelf'}</button></p>`; };
export const theirs = (p, look) => (p.shelves || []).map((x) => ({ t: x.t, f: x.f.filter((id) => app.figOf.has(id)) })).filter((x) => x.f.length).map((x) => shelf(x.t, x.f, app.card, look)).join('');

export function wire(root) { on(root, '[data-shelves]', () => open()); }
function open() {
  const sheet = document.querySelector('#sheet'), $ = (q) => sheet.querySelector(q), all = known(app.items).map(({ t }) => ({ t, n: figs(t).length })).filter((x) => x.n);
  if (!all.length) { app.panel('Tag shelves', '<p>A tag can be its own shelf on your profile, like “my desk”. Make one first and pick the figures that go on it.</p><button type="button" class="btn wide" id="maketag" style="margin-bottom:26px">Make a tag</button>'); $('#maketag').onclick = () => many(); return; }
  const who = !uid() || !app.prof.handle ? 'Only you can see your profile right now.' : app.prof.showShelf ? '<b>Friends will see the tag’s name and its figures,</b> including ones you tag later. Your other tags stay private.' : 'Your shelf is hidden from friends, so they won’t see these either. You can change that in Edit profile.';
  app.panel('Tag shelves', `<p class="soft">Pick up to ${SHELVES} tags to show as shelves on your profile.</p><div class="chips" id="showbox" role="group" aria-label="Tags to show"></div><p class="small" style="margin:16px 0 26px">${who}</p>`);
  const draw = () => { const is = new Set(rows().map((r) => low(r.t))); $('#showbox').innerHTML = all.map(({ t, n }) => `<button type="button" data-show="${app.esc(t)}" aria-pressed="${is.has(low(t))}">${app.esc(t)} (${n})</button>`).join(''); }; draw();
  $('#showbox').onclick = async (e) => {
    const b = e.target.closest('[data-show]'); if (!b) return; const t = b.dataset.show, had = records.list('show').filter((r) => low(r.t) === low(t));
    if (!had.length && list().length >= SHELVES) return app.toast(`You can show up to ${SHELVES}. Take one off first.`);
    if (had.length) for (const r of had) await records.drop('show', r.id); else await records.set('show', crypto.randomUUID(), { t, o: Date.now() });
    draw(); app.push(); app.toast(had.length ? 'No longer on your profile' : 'Now on your profile'); app.render(true);
  };
}
