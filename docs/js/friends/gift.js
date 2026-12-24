// Friends can call dibs on a wish, so nobody buys the same gift. The database never shows this to the person it is for.
import * as db from '../db.js';
import { S, app, claims, first, on, uid } from './core.js';
import { commit, put } from '../social.js';
import { doc } from '../sync.js';

const LABEL = { free: 'I’m getting this', mine: 'You’re on it', taken: 'Taken' };
const state = (who, id) => { const by = S.claims.get(who)?.get(id); return !by ? 'free' : by === uid() ? 'mine' : 'taken'; };
const button = (who, id) => { const s = state(who, id); return `<button type="button" class="claim" data-claim="${id}" data-for="${app.esc(who)}" data-is="${s}" aria-pressed="${s === 'mine'}">${LABEL[s]}</button>`; };
export const friend = (p, { want }) => (want.length ? `<h2>On their wishlist</h2><p class="soft small">Buying one as a gift? Claim it so other friends don’t get the same. ${app.esc(first(p.uid))} can’t see this.</p><div class="shelf gifts">${want.map((id) => `<div class="cell">${app.card(id)}${(p.top || []).includes(id) ? '<small class="most">Most wanted</small>' : ''}${button(p.uid, id)}</div>`).join('')}${app.gaps(want.length)}</div>` : '');
// Changes the buttons in place, so a tap is never lost while the list loads.
const draw = (root, who) => root.querySelectorAll('[data-claim]').forEach((b) => { if (b.dataset.for !== who) return; const s = state(who, b.dataset.claim); b.dataset.is = s; b.textContent = LABEL[s]; b.setAttribute('aria-pressed', s === 'mine'); });
function hook(root) {
  on(root, '[data-claim]', async (b, d) => {
    const who = d.for, fig = d.claim, path = `gifts/${who}/claims/${fig}`, is = state(who, fig), had = is === 'mine'; if (is === 'taken') return app.toast('Another friend is getting this one');
    try { await commit([had ? { delete: doc(path) } : put(path, { by: uid() }, { currentDocument: { exists: false } })]); } catch (e) { await claims(who); draw(root, who); throw S.claims.get(who)?.get(fig) && !had ? new Error('Someone else just claimed it.') : e; }
    await db.setKV('claimed', [...(await db.getKV('claimed', [])).filter((p) => p !== path), ...(had ? [] : [path])]);
    await claims(who); draw(root, who); app.toast(had ? 'No longer claimed' : 'Claimed. Your secret’s safe');
  });
}
export function wire(root) {
  const who = root.querySelector('[data-claim]')?.dataset.for; if (!who) return;
  hook(root); claims(who).then(() => { if (root.querySelector(`[data-for="${CSS.escape(who)}"]`)) draw(root, who); }).catch(() => {});
}
// Once a wish is gone, so is any claim on it. This phone can't see whether there was one, so it just clears the spot.
export async function sync() {
  const now = [...app.wish], was = await db.getKV('wishSent', []), gone = was.filter((id) => !app.wish.has(id)).slice(0, 100);
  if (gone.length) await commit(gone.map((id) => ({ delete: doc(`gifts/${uid()}/claims/${id}`) })));
  if (gone.length || now.length !== was.length) await db.setKV('wishSent', [...now, ...was.filter((id) => !app.wish.has(id) && !gone.includes(id))]);
  // Someone who is no longer a friend shouldn't stay marked as being bought for.
  const mine = await db.getKV('claimed', []), over = mine.filter((p) => !(app.friends || []).some((l) => p.startsWith(`gifts/${l.who}/`)));
  if (over.length && app.friends) { await commit(over.map((p) => ({ delete: doc(p) }))); await db.setKV('claimed', mine.filter((p) => !over.includes(p))); }
}
