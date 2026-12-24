// Someone's own labels, like "desk" or "gift from Mia". They live on each figure, so a tag nobody uses anymore is simply gone.
import * as db from './db.js';
import { app, on } from './friends/core.js';

const low = (t) => t.toLowerCase(), has = (i, t) => (i.tags || []).some((x) => low(x) === low(t));
export const known = (items) => { const m = new Map(); for (const i of items) for (const t of i.tags || []) { const k = low(t), was = m.get(k); m.set(k, { t: was?.t || t, n: (was?.n || 0) + 1 }); } return [...m.values()].sort((a, b) => a.t.localeCompare(b.t)); };
// Typing "Desk" when there is a "desk" already means that one.
const spell = (text) => { const [t] = db.cleanTags([text]); return t && (known(app.items).find((x) => low(x.t) === low(t))?.t || t); };
export const wears = has;
export const chips = (items, only) => known(items).map(({ t, n }) => `<button type="button" data-only="#${app.esc(t)}" aria-pressed="${only === `#${t}`}">${app.esc(t)} (${n})</button>`).join('');

const box = '<div class="tagrow"><input id="tagin" maxlength="24" autocomplete="off" autocapitalize="none" enterkeyhint="done" placeholder="New tag, like desk" aria-label="New tag"><button type="button" class="btn alt" id="tagadd">Add</button></div>';
/* ---- on one figure ---- */
export const field = () => `<div class="field"><span>Tags</span><div class="chips" id="tagbox" role="group" aria-label="Tags"></div>${box}</div>`;
// Gives back a function that says which tags are on. A name still in the box counts too, so it isn't lost by saving first.
export function wire(sheet, i) {
  const $ = (q) => sheet.querySelector(q); let mine = [...(i.tags || [])], all = [...new Set([...known(app.items).map((x) => x.t), ...mine])];
  const draw = () => { $('#tagbox').innerHTML = all.map((t) => `<button type="button" data-tag="${app.esc(t)}" aria-pressed="${mine.includes(t)}">${app.esc(t)}</button>`).join(''); $('#tagbox').hidden = !all.length; };
  const take = () => {
    const t = spell($('#tagin').value); if (!t) return true; const is = all.find((x) => low(x) === low(t)) || t; if (!mine.includes(is) && mine.length >= db.TAGS) { app.toast(`A figure can have up to ${db.TAGS} tags`); return false; }
    if (!all.includes(is)) all.push(is); if (!mine.includes(is)) mine.push(is); $('#tagin').value = ''; draw(); return true;
  };
  $('#tagbox').onclick = (e) => { const b = e.target.closest('[data-tag]'); if (!b) return; const t = b.dataset.tag; if (mine.includes(t)) mine = mine.filter((x) => x !== t); else if (mine.length >= db.TAGS) return app.toast(`A figure can have up to ${db.TAGS} tags`); else mine.push(t); draw(); };
  $('#tagadd').onclick = take; $('#tagin').onkeydown = (e) => { if (e.key === 'Enter') { e.preventDefault(); take(); } }; draw();
  return () => (take() ? db.cleanTags(mine) : null);
}
/* ---- on many at once ---- */
export function many(start = '') {
  const sheet = document.querySelector('#sheet'), $ = (q) => sheet.querySelector(q), items = [...app.items].sort((a, b) => b.added - a.added); let tag = '', on1 = new Set();
  app.panel('Tag figures', `<p class="soft">Pick a tag or make a new one, then tap the figures it belongs to.</p><div class="chips" id="tagbox" role="group" aria-label="Tags"></div>${box}<div id="tagfigs"></div><div class="save"><button type="button" class="btn wide" id="tagok"></button></div>`);
  const draw = () => {
    const all = known(app.items).map((x) => x.t); if (tag && !all.includes(tag)) all.push(tag);
    $('#tagbox').innerHTML = all.map((t) => `<button type="button" data-tag="${app.esc(t)}" aria-pressed="${t === tag}">${app.esc(t)}</button>`).join(''); $('#tagbox').hidden = !all.length;
    $('#tagfigs').innerHTML = tag ? `<div class="shelf pick">${items.map((i) => `<button type="button" class="fig" data-one="${app.esc(i.id)}"><span class="pic">${app.cardPic(i)}</span><span class="tag"></span><b>${app.esc(app.nameOf(i))}</b></button>`).join('')}${app.gaps(items.length)}</div>` : ''; marks();
  };
  const marks = () => { sheet.querySelectorAll('[data-one]').forEach((b) => { const is = on1.has(b.dataset.one); b.setAttribute('aria-pressed', is); b.querySelector('.tag').textContent = is ? '✓' : ''; }); const n = on1.size; $('#tagok').disabled = !tag; $('#tagok').textContent = !tag ? 'Pick a tag first' : n ? `Save “${tag}” on ${n} figure${n === 1 ? '' : 's'}` : `Take “${tag}” off all of them`; if (tag && !n && !items.some((i) => has(i, tag))) { $('#tagok').disabled = true; $('#tagok').textContent = 'Pick the figures'; } };
  const pick = (t) => { tag = t; on1 = new Set(items.filter((i) => has(i, t)).map((i) => i.id)); draw(); };
  $('#tagbox').onclick = (e) => { const b = e.target.closest('[data-tag]'); if (b) pick(b.dataset.tag); };
  const fresh = () => { const t = spell($('#tagin').value); if (t) { $('#tagin').value = ''; $('#tagin').blur(); pick(t); } }; $('#tagadd').onclick = fresh; $('#tagin').onkeydown = (e) => { if (e.key === 'Enter') { e.preventDefault(); fresh(); } };
  $('#tagfigs').onclick = (e) => { const b = e.target.closest('[data-one]'); if (!b) return; const id = b.dataset.one; if (!on1.delete(id)) on1.add(id); marks(); };
  if (start) pick(start); else draw();
  on(sheet, '#tagok', async () => {
    const now = Date.now(), want = app.items.filter((i) => on1.has(i.id) !== has(i, tag)), full = want.filter((i) => on1.has(i.id) && (i.tags || []).length >= db.TAGS);
    if (full.length) throw new Error(`${app.nameOf(full[0])} already has ${db.TAGS} tags`);
    await app.changeAll(want.map((i) => ({ ...i, tags: on1.has(i.id) ? [...(i.tags || []), tag] : i.tags.filter((t) => low(t) !== low(tag)), updated: now })));
    app.close(); app.toast('Tags saved'); app.render(true);
  });
}
