// Finds friends who have a spare of something you want, and the other way round.
import * as db from '../db.js';
import { S, app, first, friendList, mini, on, send, uid } from './core.js';

const spares = () => new Set(app.items.filter((i) => i.trade && app.figOf.has(i.figId)).map((i) => i.figId));
export function matches() {
  const spare = spares();
  return friendList().map((l) => { const theirs = S.feeds.get(l.who)?.trade || [], wants = app.people.get(l.who).wish || []; return { who: l.who, get: theirs.filter((id) => app.wish.has(id) && !app.owned(id)), give: wants.filter((id) => spare.has(id)) }; })
    .filter((m) => m.get.length || m.give.length).sort((a, b) => !!(b.get.length && b.give.length) - !!(a.get.length && a.give.length));
}
const row = (label, ids) => (ids.length ? `<div class="swap"><small>${label}</small><div class="minis">${ids.slice(0, 5).map(mini).join('')}${ids.length > 5 ? `<span>+${ids.length - 5}</span>` : ''}</div></div>` : '');
export function page() {
  return matches().map(({ who, get, give }) => { const n = app.esc(first(who)); return `<div class="note match"><h2 style="margin-top:0">${get.length && give.length ? `You and ${n} can trade` : get.length ? `${n} has a spare you want` : `${n} wants your spare`}</h2>${row(`${n} has`, get)}${row('You have', give)}<button type="button" class="btn wide" data-offer="${app.esc(who)}">${S.sent.get(who)?.note.some((x) => x.k === 'trade') ? 'Trade idea sent' : 'Ask to trade'}</button></div>`; }).join('');
}
export const friend = (p) => { const l = S.feeds.get(p.uid)?.trade || []; return l.length ? `<h2>Up for trade</h2><p class="soft small">Spares ${app.esc(first(p.uid))} would swap.</p><div class="shelf">${l.map(app.card).join('')}${app.gaps(l.length)}</div>` : ''; };
// My own offers, on my profile. Tapping one opens it, which is where an offer can be taken back.
export function mine() {
  if (!uid() || !app.prof.handle) return '';
  const l = app.items.filter((i) => i.trade && app.figOf.has(i.figId));
  return `<h2>Up for trade</h2>${l.length ? `<p class="soft small">Friends can see these. Tap one to take it back.</p><div class="shelf">${l.map((i) => app.card(i.figId).replace(/<span class="tag">.*?<\/span><\/span>/, i.qty > 1 ? `<span class="tag">×${i.qty}</span>` : '')).join('')}${app.gaps(l.length)}</div>` : '<p class="soft">Nothing yet. Open a figure you own and tap Offer for trade.</p>'}`;
}
const label = (i) => (i.trade ? 'Up for trade ✓' : 'Offer for trade');
export const sheet = (i) => (uid() && app.prof.handle ? `<button type="button" class="btn alt wide" id="trade" aria-pressed="${!!i.trade}" style="margin-bottom:10px">${label(i)}</button>` : '');
export function wireSheet(root, i) {
  on(root, '#trade', async (b) => { i.trade = !i.trade; i.updated = Date.now(); await db.put(i); b.textContent = label(i); b.setAttribute('aria-pressed', i.trade); app.push(); app.toast(i.trade ? 'Friends can see you’d trade this one' : 'No longer up for trade'); });
}
export function wire(root) {
  on(root, '[data-offer]', async (b, { offer }) => { await send(offer, (m) => { m.note = [...m.note.filter((x) => x.k !== 'trade'), { k: 'trade', t: Date.now() }]; }); b.textContent = 'Trade idea sent'; app.toast(`${first(offer)} will see it in Shelfie`); });
}
