// The pet, as the rest of the app sees it.
import { app, on } from '../friends/core.js';
import * as state from './state.js';
import * as scenery from './scene.js';
import * as visit from './visit.js';

export { is, now, sync } from './state.js';
export { cheer, key, label, scene, wire } from './scene.js';
export const load = async () => { await state.load(); await scenery.seek.start(); await visit.start(); };
export const reset = () => { state.reset(); scenery.forget(); visit.reset(); };
export const peek = (view, tab) => scenery.seek.peek(view, tab);
let pages = null;
export async function page(view, tab) { const m = await (pages ??= import('./page.js').catch((e) => { pages = null; throw e; })); if (location.hash.startsWith('#pet')) m.draw(view, tab); }

/* ---- choosing ---- */
export function panel(first = '') {
  const have = [...new Set([...app.items].sort((a, b) => b.added - a.added).map((i) => i.figId))].filter((id) => app.figOf.get(id)?.img), was = state.is(); let v = first || was;
  if (!have.length) { app.panel('Pick a pet', '<p>Add a figure to your collection first. Then it can live on your home page.</p><a class="btn wide" href="#sets" style="margin-bottom:24px">Browse sets</a>'); return; }
  app.panel(was ? 'Your pet' : 'Pick a pet', `<p class="soft">One of your figures lives on your home page. Give it snacks, dress it up and become friends.${was ? ' Each pet keeps its own clothes and friendship, so you can always switch back.' : ''}</p><label>Name<input id="petname" maxlength="${state.NAME}" autocomplete="off" value="${app.esc(v ? state.bond(v).n : '')}"></label><div class="shelf flush pick2">${have.map((id) => { const l = state.bond(id).s ? state.level(id) : 0; return `<button type="button" class="fig" data-pet="${id}"><span class="pic">${app.pic(app.art(id))}</span>${l > 1 ? `<span class="tag">Lv ${l}</span>` : ''}<b>${app.esc(app.figOf.get(id).name)}</b></button>`; }).join('')}${app.gaps(have.length)}</div>${was ? '<p class="center"><button type="button" class="link" data-nopet>Show the 3D figure instead</button></p>' : ''}<div class="save"><button type="button" class="btn wide" id="petok"></button></div>`);
  const $ = (s) => document.querySelector(`#sheet ${s}`), mark = () => { document.querySelectorAll('#sheet [data-pet]').forEach((b) => b.setAttribute('aria-pressed', b.dataset.pet === v)); $('#petok').disabled = !v; $('#petok').textContent = was === v && v ? 'Save' : 'Bring it home'; $('#petname').placeholder = v ? app.figOf.get(v).name.slice(0, state.NAME) : 'Mochi'; }; mark();
  on($('.in'), '[data-pet]', (b, d) => { if (v !== d.pet) $('#petname').value = state.bond(d.pet).n; v = d.pet; mark(); });
  on($('.in'), '[data-nopet]', async () => { await state.none(); app.close(); if (location.hash.startsWith('#pet')) location.hash = '#home'; else app.render(true); });
  $('#petok').onclick = async () => { const same = v === state.now().v && !!was; if (!same && state.away()) await visit.callHome(); await state.choose(v, $('#petname').value); app.close(); if (!same) app.toast(`${state.callName()} moved in`); if (same && location.hash.startsWith('#pet')) app.render(true); else if (['', '#', '#home'].includes(location.hash)) app.render(); else location.hash = '#home'; };
}
