// Reminders for friends' birthdays. Only a month and day are ever stored, never a year.
import * as db from '../db.js';
import { S, app, first, friendList, on, send } from './core.js';

const DAY = 864e5, midnight = () => { const d = new Date(); return new Date(d.getFullYear(), d.getMonth(), d.getDate()); };
// The next time this birthday comes around, and how many days away it is.
function next(b) { if (!b) return null; const [m, d] = b.split('-').map(Number), t = midnight(); let when = new Date(t.getFullYear(), m - 1, d); if (when < t) when = new Date(t.getFullYear() + 1, m - 1, d); return { when, days: Math.round((when - t) / DAY) }; }
export const dayOf = (b) => { const [m, d] = b.split('-').map(Number); return new Date(2024, m - 1, d).toLocaleDateString('en-US', { month: 'long', day: 'numeric' }); };
const soon = () => friendList().map((l) => ({ who: l.who, ...next(app.people.get(l.who).bday) })).filter((x) => x.days <= 14).sort((a, b) => a.days - b.days), key = (x) => `${x.who}-${x.when.getFullYear()}`;
export const news = () => soon().filter((x) => x.days <= 7 && !S.wished.includes(key(x))).length;
const greeted = (who) => S.sent.get(who)?.note.some((x) => x.k === 'bday' && Date.now() - x.t < 30 * DAY);
const greet = (who) => `<button type="button" class="btn" data-greet="${app.esc(who)}" ${greeted(who) ? 'disabled' : ''}>${greeted(who) ? 'Wished' : 'Say happy birthday'}</button>`;
function card({ who, days }, there) {
  const n = app.esc(first(who)), wish = app.people.get(who).wish?.length;
  return `<div class="note bday"><h2 style="margin-top:0">${days ? `${n}’s birthday is ${days === 1 ? 'tomorrow' : `in ${days} days`}` : `It’s ${n}’s birthday! 🎂`}</h2><p>${dayOf(app.people.get(who).bday)}${days && wish ? '. Their wishlist has gift ideas.' : ''}</p>${there ? (days ? '' : greet(who)) : `<div class="row">${days ? '' : greet(who)}<a class="btn${days ? '' : ' alt'}" href="#friend/${app.esc(who)}">${wish ? 'See wishlist' : 'See profile'}</a></div>`}</div>`;
}
export const page = () => `${next(app.prof.bday)?.days === 0 ? `<div class="note bday"><h2 style="margin:0">Happy birthday${app.prof.name ? `, ${app.esc(app.prof.name.split(' ')[0])}` : ''}! 🎂</h2></div>` : ''}${soon().map((x) => card(x)).join('')}`;
export const friend = (p) => soon().filter((x) => x.who === p.uid).map((x) => card(x, true)).join('');
export function wire(root, p) {
  on(root, '[data-greet]', async (b, { greet: who }) => { await send(who, (m) => { m.note = [...m.note.filter((x) => x.k !== 'bday'), { k: 'bday', t: Date.now() }]; }); app.toast(`${first(who)} will see it in Shelfie`); app.render(true); });
  if (!p && location.hash === '#friends') { const l = soon().filter((x) => x.days <= 7).map(key); if (l.some((k) => !S.wished.includes(k))) { S.wished = [...S.wished, ...l].slice(-60); db.setKV('birthdaysSeen', S.wished).catch(() => {}); } }
}
