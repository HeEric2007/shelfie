// The pet, as the rest of the app sees it.
import { app, on } from '../friends/core.js';
import * as state from './state.js';
import * as scenery from './scene.js';
import * as visit from './visit.js';
import { STARTERS } from './wear.js';

export { is, now, settle, sync } from './state.js';
export { cheer, key, label, scene, wire } from './scene.js';
export const load = async () => { await state.load(); await scenery.seek.start(); await visit.start(); };
export const reset = () => { state.reset(); scenery.forget(); visit.reset(); };
export const peek = (view, tab) => scenery.seek.peek(view, tab);
let pages = null;
export async function page(view, tab) { const m = await (pages ??= import('./page.js').catch((e) => { pages = null; throw e; })); if (location.hash.startsWith('#pet')) m.draw(view, tab); }

/* ---- choosing ---- */
export function panel(first = '') {
  const own = [...new Set([...app.items].sort((a, b) => b.added - a.added).map((i) => i.figId))].filter((id) => app.figOf.get(id)?.img), extra = Object.keys(STARTERS).filter((id) => app.figOf.get(id)?.img && !own.includes(id)), was = state.is(); let v = first || was;
  const shelf = (l) => `<div class="shelf flush pick2">${l.map((id) => { const n = state.bond(id).s ? state.level(id) : 0; return `<button type="button" class="fig" data-pet="${id}"><span class="pic">${app.pic(app.art(id))}</span>${n > 1 ? `<span class="tag">Lv ${n}</span>` : ''}<b>${app.esc(app.figOf.get(id).name)}</b></button>`; }).join('')}${app.gaps(l.length)}</div>`;
  app.panel('Your pet', `<p class="soft">Pick who lives on your home page. Each pet keeps its own clothes and friendship, so you can always switch back.</p><label>Name<input id="petname" maxlength="${state.NAME}" autocomplete="off" value="${app.esc(v ? state.bond(v).n : '')}"></label>${own.length ? `<h2>From your collection</h2>${shelf(own)}` : ''}<h2>Starter pets</h2><p class="soft small">Anyone can have these.${own.length ? '' : ' Every figure you add to your collection can be a pet too.'}</p>${shelf(extra)}<div class="save"><button type="button" class="btn wide" id="petok"></button></div>`);
  const $ = (s) => document.querySelector(`#sheet ${s}`), mark = () => { document.querySelectorAll('#sheet [data-pet]').forEach((b) => b.setAttribute('aria-pressed', b.dataset.pet === v)); $('#petok').disabled = !v; $('#petok').textContent = was === v ? 'Save' : 'Bring it home'; $('#petname').placeholder = v ? app.figOf.get(v).name.slice(0, state.NAME) : 'Mochi'; }; mark();
  on($('.in'), '[data-pet]', (b, d) => { if (v !== d.pet) $('#petname').value = state.bond(d.pet).n || STARTERS[d.pet] || ''; v = d.pet; mark(); });
  $('#petok').onclick = async () => { const same = v === state.now().v && !!was; if (!same && state.away()) await visit.callHome(); await state.choose(v, $('#petname').value); app.close(); if (!same) app.toast(`${state.callName()} moved in`); if (same && location.hash.startsWith('#pet')) app.render(true); else if (['', '#', '#home'].includes(location.hash)) app.render(); else location.hash = '#home'; };
}
