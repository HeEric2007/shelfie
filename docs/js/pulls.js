// Every blind box opened: what was inside, what it cost, and how lucky it was. Only for the person themselves.
import * as records from './records.js';
import { ask } from './pop.js';
import { app, on } from './friends/core.js';

const LEAST = 5, list = () => records.list('pull').filter((r) => app.figOf.has(r.f)).sort((a, b) => (a.d === b.d ? b.u - a.u : a.d < b.d ? 1 : -1));
export const add = (f, d, p, c, fresh) => records.set('pull', crypto.randomUUID(), { f, d, p, c, n: fresh });
// Luck compares the new ones they got with how many the odds promised. Boxes logged later have no odds, so they stay out of it.
export function sums(l, secret) {
  const paid = l.filter((r) => r.p !== null), fair = l.filter((r) => r.c !== null && r.n !== null), due = fair.reduce((a, r) => a + r.c, 0), got = fair.filter((r) => r.n).length;
  return { boxes: l.length, priced: paid.length, spent: Math.round(paid.reduce((a, r) => a + r.p, 0) * 100) / 100, dupes: l.filter((r) => r.n === false).length, secrets: l.filter((r) => secret(r.f)).length, fair: fair.length, got, due: Math.round(due * 10) / 10 };
}
export const link = () => { const n = list().length; return n ? `<a class="btn alt wide" href="#pulls" style="margin-bottom:14px">My pulls (${n})</a>` : ''; };
export function page(view) {
  const l = list(), t = sums(l, (id) => app.figOf.get(id).secret), s = (n) => (n === 1 ? '' : 's'), luck = t.got - t.due;
  view.innerHTML = `<a class="back" href="#store">‹ At the store</a><h1>My pulls</h1>${l.length ? `<div class="tiles"><div><b>${t.boxes}</b><span>Box${t.boxes === 1 ? '' : 'es'}</span></div><div><b>${t.priced ? app.usd(t.spent) : 'Not set'}</b><span>Spent</span></div><div><b>${t.dupes}</b><span>Duplicate${s(t.dupes)}</span></div></div>
    <div class="note"><p><b>${t.fair < LEAST ? 'Your luck' : luck >= 1 ? 'Luckier than average' : luck <= -1 ? 'A bit unlucky' : 'About average luck'}</b></p><p class="soft small">${t.fair < LEAST ? `Shows up once you’ve opened ${LEAST} boxes with <b>I bought one</b>. ${LEAST - t.fair} to go.` : `You got ${t.got} new one${s(t.got)} from ${t.fair} boxes. With average luck it would be about ${t.due}.`}${t.secrets ? ` You pulled ${t.secrets === 1 ? 'a secret' : `${t.secrets} secrets`}!` : ''}</p></div>
    ${t.priced && t.priced < t.boxes ? `<p class="small soft">Spent covers ${t.priced} of ${t.boxes} boxes.</p>` : ''}
    <div class="note parted">${l.map((r) => { const f = app.figOf.get(r.f); return `<div class="row2"><button type="button" data-pulled="${app.esc(r.id)}">${app.pic(f.img)}<span><b>${app.esc(f.name)}</b><small>${app.esc(app.seriesOf.get(r.f).name)}</small><small>${[r.d ? app.shortDate(r.d, 1) : 'No date', r.p === null ? '' : app.usd(r.p)].filter(Boolean).join(', ')}</small></span></button>${f.secret ? '<b class="profit">Secret!</b>' : r.n === null ? '' : `<b class="${r.n ? 'profit' : 'soft'}">${r.n ? 'New' : 'Duplicate'}</b>`}</div>`; }).join('')}</div><p class="soft small">Only you can see this list.</p>` : '<div class="note"><p><b>No boxes yet</b></p><p class="soft small">Pick a set at the store and tap I bought one. Each box you open is saved here.</p></div>'}<a class="btn wide" href="#store">Open a box</a>`;
  on(view, '[data-pulled]', async (b, d) => { const r = list().find((x) => x.id === d.pulled); if (!r || !await ask('Remove from your pulls?', `${app.figOf.get(r.f).name} stays on your shelf. Only this box is removed from the list.`, 'Remove')) return; await records.drop('pull', r.id); app.toast('Removed from your pulls'); app.render(true); });
}
