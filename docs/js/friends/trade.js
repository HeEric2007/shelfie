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
// Asks once each time the number of a figure goes up to two or more. Waits for the open figure to close first.
export function double(i, was) {
  if (!uid() || !app.prof.handle || !app.figOf.has(i.figId) || i.trade || i.qty < 2 || i.qty <= was) return;
  const sheet = document.querySelector('#sheet'), ask = () => {
    const f = app.figOf.get(i.figId), more = i.qty > 2, name = app.esc(f.name);
    app.panel(`You have ${i.qty} of ${name}`, `<div class="hero">${app.pic(f.img)}</div><p>Offer your extra${more ? 's' : ''} for trade? Friends will see ${more ? 'them' : 'it'}, and Shelfie tells you if someone wants ${more ? 'one' : 'it'}.</p><div class="row" style="padding-bottom:26px"><button type="button" class="btn" id="offer">Offer for trade</button><button type="button" class="btn alt" data-close>Not now</button></div>`);
    on(sheet, '#offer', async () => { const now = app.items.find((x) => x.id === i.id); if (now) { now.trade = true; now.updated = Date.now(); await db.put(now); app.push(); } app.close(); app.toast('Friends can see you’d trade this one'); app.render(true); });
  };
  if (sheet.open) sheet.addEventListener('close', ask, { once: true }); else ask();
}
export function wire(root) {
  on(root, '[data-offer]', async (b, { offer }) => { await send(offer, (m) => { m.note = [...m.note.filter((x) => x.k !== 'trade'), { k: 'trade', t: Date.now() }]; }); b.textContent = 'Trade idea sent'; app.toast(`${first(offer)} will see it in Shelfie`); });
}
