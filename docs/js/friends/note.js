// Short ready-made notes. There is no free typing, so nothing unkind or private can be sent.
import { S, ago, app, first, friendList, on, send } from './core.js';

const NOTES = { love: 'Love your shelf!', find: 'What a find!', jealous: 'So jealous 😭', congrats: 'Congrats! 🎉', cute: 'Cutest shelf ever', trade: 'Trade with me?' }, ALL = { ...NOTES, bday: 'Happy birthday! 🎂' }; // sent from a birthday reminder
export function page() {
  const l = friendList().flatMap(({ who }) => (S.inbox.get(who)?.note || []).filter((x) => ALL[x.k] && Date.now() - x.t < 30 * 864e5).map((x) => ({ who, ...x }))).sort((a, b) => b.t - a.t).slice(0, 6);
  return l.length ? `<div class="note"><h2 style="margin-top:0">Notes for you</h2><ul class="codes ppl">${l.map((x) => `<li><a href="#friend/${app.esc(x.who)}">${app.face(app.people.get(x.who))}<span><b>${ALL[x.k]}</b><small>${app.esc(first(x.who))}, ${ago(x.t)}</small></span></a></li>`).join('')}</ul></div>` : '';
}
export const friend = (p) => { const sent = new Set((S.sent.get(p.uid)?.note || []).map((x) => x.k)); return `<h2>Send a quick note</h2><p class="soft small">Only ${app.esc(first(p.uid))} sees these.</p><div class="chips">${Object.entries(NOTES).map(([k, t]) => `<button type="button" data-note="${k}" aria-pressed="${sent.has(k)}">${t}</button>`).join('')}</div>`; };
export function wire(root, p) {
  on(root, '[data-note]', async (b, { note }) => {
    const had = b.getAttribute('aria-pressed') === 'true'; await send(p.uid, (m) => { m.note = m.note.filter((x) => x.k !== note); if (!had) m.note.push({ k: note, t: Date.now() }); });
    root.querySelectorAll('[data-note]').forEach((x) => x.setAttribute('aria-pressed', S.sent.get(p.uid).note.some((y) => y.k === x.dataset.note))); app.toast(had ? 'Note taken back' : `Sent to ${first(p.uid)}`);
  });
}
