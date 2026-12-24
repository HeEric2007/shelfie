// Ticking off many figures of one set at once, instead of opening them one by one.
import * as db from './db.js';
import { app, on } from './friends/core.js';

const missing = (s) => s.figs.filter((f) => !app.owned(f.id));
export const button = (s) => (missing(s).length > 1 ? `<button type="button" class="btn wide" data-several="${s.id}" style="margin:8px 0 6px">Add several at once</button>` : '');
export function open(s) {
  const left = missing(s), plain = left.filter((f) => !f.secret).map((f) => f.id), sheet = document.querySelector('#sheet'), $ = (q) => sheet.querySelector(q); let sel = [];
  app.panel('Add several', `<p class="soft">Tap every figure you have from ${app.esc(s.name)}.</p>${plain.length > 1 ? '<button type="button" class="btn alt wide" id="sevall"></button>' : ''}
    <div class="shelf pick">${left.map((f) => `<button type="button" class="fig" data-one="${f.id}"><span class="pic">${app.pic(f.img)}</span><span class="tag"></span><b>${app.esc(f.name)}</b></button>`).join('')}${app.gaps(left.length)}</div>
    <div class="row" style="margin-top:18px"><label>Purchase price ($)<input id="sevpaid" type="text" inputmode="decimal" autocomplete="off" placeholder="Per figure"></label><label>Date acquired<input id="sevdate" type="hidden" data-date value="${app.today()}"></label></div><p class="soft small">Both are used for every figure you picked. You can change them later, one by one.</p>
    <div class="save"><button type="button" class="btn wide" id="sevok"></button></div>`);
  const all = () => plain.every((id) => sel.includes(id));
  const draw = () => {
    sheet.querySelectorAll('[data-one]').forEach((b) => { const is = sel.includes(b.dataset.one); b.setAttribute('aria-pressed', is); b.querySelector('.tag').textContent = is ? '✓' : ''; });
    if ($('#sevall')) $('#sevall').textContent = all() ? 'Clear all' : plain.length < left.length ? 'Select all but the secret' : 'Select all';
    $('#sevok').textContent = sel.length ? `Add ${sel.length} figure${sel.length === 1 ? '' : 's'}` : 'Pick the ones you have'; $('#sevok').disabled = !sel.length;
  };
  sheet.querySelectorAll('[data-one]').forEach((b) => { b.onclick = () => { const id = b.dataset.one; sel = sel.includes(id) ? sel.filter((x) => x !== id) : [...sel, id]; draw(); }; });
  if ($('#sevall')) $('#sevall').onclick = () => { sel = all() ? [] : [...new Set([...sel, ...plain])]; draw(); };
  draw();
  on(sheet, '#sevok', async () => {
    const paid = app.money($('#sevpaid').value); if (Number.isNaN(paid)) throw new Error('Prices should be numbers, like 12.50');
    const now = Date.now(), date = $('#sevdate').value || '', ids = left.map((f) => f.id).filter((id) => sel.includes(id) && !app.owned(id)); // one may have arrived from another device meanwhile
    const done = await app.bring(ids.map((id, i) => db.fresh({ figId: id, brand: s.brand, paid, date, added: now + i, updated: now })));
    app.close(); app.burst(!!done.length); app.toast(done.length ? `${s.name} complete!` : `${ids.length} figure${ids.length === 1 ? '' : 's'} added`); app.render(true);
  });
}
