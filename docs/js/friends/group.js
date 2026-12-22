// One big shelf made of everybody's: what the group has together, and what nobody has found yet.
import { app, first, friendList, list, on, uid } from './core.js';

const view = { cat: '', side: 'sets' };
function everyone() {
  const all = friendList().map((l) => app.people.get(l.who)), open = all.filter((p) => p.shelf), who = new Map(), add = (ids, u) => { for (const id of new Set(ids)) if (app.figOf.has(id)) who.set(id, [...(who.get(id) || []), u]); };
  add(app.items.map((i) => i.figId), uid()); for (const p of open) add(p.shelf, p.uid);
  return { who, open, hidden: all.filter((p) => !p.shelf) };
}
const names = (l) => list(l.map((u) => (u === uid() ? 'You' : app.esc(first(u)))));
export function page() {
  if (!friendList().length) return '';
  const { who, open } = everyone();
  return `<a class="note group" href="#friends/group"><span class="faces">${[app.me(), ...open].slice(0, 4).map((p) => app.face(p)).join('')}</span><span><b>Group shelf</b><small>${who.size} different figure${who.size === 1 ? '' : 's'} between you</small></span><i aria-hidden="true">›</i></a>`;
}
export function full(el) {
  const { who, open, hidden } = everyone(), cat = view.cat ||= app.cat, sets = app.catalog.map((s) => ({ s, n: s.figs.filter((f) => who.has(f.id)).length })), done = app.catalog.filter((s) => app.isDone(s, (id) => who.has(id))).length, total = sets.reduce((n, x) => n + x.s.figs.length, 0);
  const mine = sets.filter((x) => x.s.brand === cat), started = mine.filter((x) => x.n).sort((a, b) => b.n / b.s.figs.length - a.n / a.s.figs.length), missing = started.flatMap((x) => x.s.figs.filter((f) => !who.has(f.id)));
  const body = view.side === 'sets'
    ? `<div class="setgrid">${[...started, ...mine.filter((x) => !x.n)].map(({ s, n }) => `<button type="button" class="series" data-gset="${s.id}"><span class="setpic">${s.pic ? `<img src="${app.setPic(s)}" alt="" loading="lazy" decoding="async">` : ''}</span><b>${app.esc(s.name)}</b><small>${n === s.figs.length ? 'Complete' : n ? `${n} of ${s.figs.length} together` : 'Nobody yet'}</small><span class="bar"><i style="width:${(n / s.figs.length) * 100}%"></i></span></button>`).join('')}</div>`
    : missing.length ? `<p class="soft small">From sets at least one of you has started, closest to finished first.</p><div class="shelf">${missing.slice(0, 90).map((f) => `<button type="button" class="fig" data-fig="${f.id}"><span class="pic">${app.pic(f.img)}</span><b>${app.esc(f.name)}</b><small>${app.esc(app.seriesOf.get(f.id).name)}</small></button>`).join('')}${app.gaps(Math.min(90, missing.length))}</div>${missing.length > 90 ? `<p class="soft small" style="margin-top:14px">And ${missing.length - 90} more.</p>` : ''}` : `<p class="soft">${started.length ? 'Nothing. Together you have every figure from these sets!' : 'None of you has started one of these sets yet.'}</p>`;
  el.innerHTML = `<a class="back" href="#friends">‹ Friends</a><h1>Group shelf</h1><p class="soft">${names([uid(), ...open.map((p) => p.uid)])}${open.length ? ', together' : ''}.${hidden.length ? ` ${names(hidden.map((p) => p.uid))} ${hidden.length === 1 ? 'keeps their shelf' : 'keep their shelves'} private, so ${hidden.length === 1 ? 'it isn’t' : 'they aren’t'} counted.` : ''}</p>
    <div class="tiles"><div><b>${who.size}</b><span>Different figures</span></div><div><b>${done}</b><span>Full set${done === 1 ? '' : 's'}</span></div><div><b>${Math.round((who.size / total) * 100)}%</b><span>Of every figure</span></div></div>
    <div class="seg" role="group" aria-label="Type">${[['smiski', 'Smiski'], ['sonny', 'Sonny Angel']].map(([k, l]) => `<button type="button" data-gcat="${k}" aria-pressed="${cat === k}">${l}</button>`).join('')}</div>
    <div class="seg" role="group" aria-label="Show">${[['sets', 'Sets'], ['none', 'Nobody has yet']].map(([k, l]) => `<button type="button" data-gside="${k}" aria-pressed="${view.side === k}">${l}</button>`).join('')}</div>${body}`;
  on(el, '[data-gcat]', (b, d) => { view.cat = d.gcat; full(el); }); on(el, '[data-gside]', (b, d) => { view.side = d.gside; full(el); });
  on(el, '[data-gset]', (b, d) => { const s = app.setOf(d.gset); app.panel(app.esc(s.name), `<div class="shelf flush">${s.figs.map((f) => { const l = who.get(f.id); return `<button type="button" class="fig ${l ? '' : 'missing'}" data-fig="${f.id}"><span class="pic">${app.pic(f.img)}</span><b>${app.esc(f.name)}</b><small>${l ? names(l) : 'Nobody yet'}</small></button>`; }).join('')}${app.gaps(s.figs.length)}</div><div style="height:26px"></div>`); });
}
