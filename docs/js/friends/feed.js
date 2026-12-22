// What friends have been up to, with one-tap reactions.
import { S, ago, app, first, friendList, list, mini, on, send, sharing, uid } from './core.js';

export const REACT = { heart: ['❤️', 'Love it'], star: ['⭐', 'Great find'], jealous: ['😭', 'So jealous'] };
const setName = (id) => app.esc(app.setOf(id).name), figName = (id) => app.esc(app.figOf.get(id).name);
const setPic = (id) => { const s = app.setOf(id); return s.pic ? `<button type="button" class="setpic wide" data-series="${id}" aria-label="Open ${setName(id)}"><img src="${app.setPic(s)}" alt="" loading="lazy"></button>` : ''; };
// How each kind of post reads. Races and unboxings add their own.
export const kinds = {
  add: (p) => ({ text: p.n > 1 ? `added ${p.n} figures` : `added ${figName(p.f[0])}`, body: `<div class="minis">${p.f.slice(0, 5).map(mini).join('')}${p.n > 5 ? `<span>+${p.n - 5}</span>` : ''}</div>` }),
  set: (p) => ({ text: `finished the ${setName(p.s)} set`, body: setPic(p.s) }),
};
function card({ who, p }) {
  const mine = who === uid(), person = mine ? app.me() : app.people.get(who), { text, body = '', pin } = kinds[p.k](p, who, mine), sent = S.sent.get(who)?.react[p.id];
  const got = mine ? Object.entries(REACT).map(([k, [icon]]) => [icon, [...S.inbox].filter(([, m]) => m.react[p.id] === k).map(([u]) => app.esc(first(u)))]).filter(([, l]) => l.length) : [];
  return `<article class="note post${pin ? ' pin' : ''}"><div class="by">${app.face(person)}<p>${mine ? '<b>You</b>' : `<a href="#friend/${app.esc(who)}"><b>${app.esc(first(who))}</b></a>`} ${text}<small>${ago(p.t)}</small></p></div>${body}${mine ? (got.length ? `<p class="got">${got.map(([icon, l]) => `<span>${icon} ${list(l)}</span>`).join('')}</p>` : '')
    : `<div class="react">${Object.entries(REACT).map(([k, [icon, label]]) => `<button type="button" data-react="${k}" data-to="${app.esc(who)}" data-post="${p.id}" aria-pressed="${sent === k}" aria-label="${label}">${icon}</button>`).join('')}</div>`}</article>`;
}
export function page() {
  const all = [...friendList().flatMap((l) => (S.feeds.get(l.who)?.posts || []).map((p) => ({ who: l.who, p }))), ...S.mine.map((p) => ({ who: uid(), p }))].filter(({ p }) => kinds[p.k]);
  const open = (x) => x.p.k === 'box' && !x.p.f.length; all.sort((a, b) => open(b) - open(a) || b.p.t - a.p.t);
  return `<h2>Activity</h2>${all.length ? all.slice(0, 25).map(card).join('') : `<p class="soft">${friendList().length ? 'Nothing new yet. Figures you and your friends add will show up here.' : 'Add a friend to see what they find.'}</p>`}${sharing() ? '' : '<p class="soft small">Your own activity is off. You can turn it on in Edit profile.</p>'}`;
}
export function wire(root) {
  on(root, '[data-react]', async (b, { react, to, post }) => { await send(to, (m) => { if (m.react[post] === react) delete m.react[post]; else m.react[post] = react; }); b.parentNode.querySelectorAll('button').forEach((x) => x.setAttribute('aria-pressed', S.sent.get(to).react[post] === x.dataset.react)); });
}
