// The few wishes someone wants most. They come first on the wishlist, in store mode, and for friends looking for a gift.
import * as records from './records.js';
import { app, on } from './friends/core.js';

export const MOST = 5;
export const is = (id) => !!records.get('top', id) && app.wish.has(id);
export const list = () => records.list('top').map((r) => r.id).filter((id) => app.wish.has(id) && app.figOf.has(id)).sort().slice(0, MOST);
export const first = (ids) => [...ids].sort((a, b) => is(b) - is(a)); // the rest stays in the order it was
export const note = (id) => (is(id) ? '<small class="most">Most wanted</small>' : '');
const label = (id) => (is(id) ? '★ Most wanted' : '☆ Mark as most wanted');
export const sheet = (id) => (app.wish.has(id) ? `<button type="button" class="btn alt wide" id="most" aria-pressed="${is(id)}" style="margin-top:10px">${label(id)}</button>` : '');
export function wire(root, id) {
  on(root, '#most', async (b) => {
    if (!is(id) && list().length >= MOST) throw new Error(`You can mark up to ${MOST}. Take one off first.`);
    if (is(id)) await records.drop('top', id); else await records.set('top', id, {});
    b.textContent = label(id); b.setAttribute('aria-pressed', is(id)); app.push(); app.toast(is(id) ? 'It comes first on your wishlist' : 'No longer most wanted'); app.render(true);
  });
}
// A wish that came true, or was taken off, isn't wanted anymore.
export async function tidy() { for (const { id } of records.list('top')) if (!app.wish.has(id)) await records.drop('top', id); }
