// First to finish a set wins. One race at a time between two friends.
import { S, app, first, friendList, load, on, post, uid } from './core.js';
import { kinds } from './feed.js';
import { commit, pair, put } from '../social.js';
import { doc } from '../sync.js';

const name = (id) => app.esc(app.setOf(id).name), pathOf = (who) => `races/${pair(uid(), who).join('_')}`, again = () => load(app.friends || []);
const got = (who, set) => { const s = app.setOf(set), has = who === uid() ? (id) => app.owned(id) : (id) => app.people.get(who)?.shelf?.includes(id), f = s.figs.filter((x) => !x.secret); return [f.filter((x) => has(x.id)).length, f.length]; };
kinds.win = (p) => ({ text: `won a race to finish ${name(p.s)} 🏆` });
function card(r) {
  const n = app.esc(first(r.who)), hidden = !app.people.get(r.who)?.shelf, act = (k, label, alt) => `<button type="button" class="btn${alt ? ' alt' : ''}" data-race="${k}" data-with="${app.esc(r.who)}">${label}</button>`;
  const bars = `${app.meter('You', ...got(uid(), r.set))}${hidden ? `<p class="soft small">${n} keeps their shelf private, so their progress is hidden.</p>` : app.meter(n, ...got(r.who, r.set))}`;
  if (!r.ok) return `<div class="note race"><h2 style="margin-top:0">${r.mine ? `Waiting for ${n}` : `${n} wants to race`}</h2><p>First to finish <a href="#sets/${r.set}">${name(r.set)}</a> wins. Secrets don’t count.</p><div class="row">${r.mine ? act('end', 'Cancel', 1) : act('yes', 'Accept') + act('end', 'No thanks', 1)}</div></div>`;
  return `<div class="note race"><h2 style="margin-top:0">${r.won ? (r.won === uid() ? 'You won! 🏆' : `${n} won this one`) : `Racing ${n}`}</h2><p><a href="#sets/${r.set}">${name(r.set)}</a></p>${bars}<p style="margin:12px 0 0">${act('end', r.won ? 'Clear' : 'End race', 1)}</p></div>`;
}
const live = () => S.races.filter((r) => friendList().some((l) => l.who === r.who));
export const page = () => live().map(card).join('');
export const friend = (p) => live().filter((r) => r.who === p.uid).map(card).join('');
export const act = (p) => (S.races.some((r) => r.who === p.uid) ? '' : '<button type="button" class="btn alt" data-newrace>Start a set race</button>');
function start(p) {
  const theirs = (s) => got(p.uid, s.id)[0], open = app.catalog.filter((s) => { const [n, all] = got(uid(), s.id); return all > 1 && n < all && theirs(s) < all; });
  const near = open.map((s) => [s, got(uid(), s.id)[0] + theirs(s)]).filter(([, n]) => n).sort((a, b) => b[1] - a[1]).slice(0, 12).map(([s]) => s), opts = (l) => l.map((s) => `<option value="${s.id}">${app.esc(s.name)}</option>`).join('');
  app.panel('Start a set race', `<p>Pick a set. The first of you to finish it wins. Secrets don’t count.</p><label>Set<select id="raceset">${near.length ? `<optgroup label="Already started">${opts(near)}</optgroup>` : ''}<optgroup label="Smiski">${opts(open.filter((s) => s.brand === 'smiski'))}</optgroup><optgroup label="Sonny Angel">${opts(open.filter((s) => s.brand === 'sonny'))}</optgroup></select></label><div class="save"><button type="button" class="btn wide" id="gorace">Challenge ${app.esc(first(p.uid))}</button></div>`);
  on(document.querySelector('#sheet'), '#gorace', async () => {
    const people = pair(uid(), p.uid);
    await commit([put(pathOf(p.uid), { people, by: uid(), set: document.querySelector('#raceset').value, ok: false, won: '', at: Date.now() }, { currentDocument: { exists: false } })]).catch(async (e) => { await again(); throw S.races.some((r) => r.who === p.uid) ? new Error('You two already have a race. End it first.') : e; });
    await again(); app.close(); app.toast('Challenge sent'); app.render(true);
  });
}
export function wire(root, p) {
  on(root, '[data-newrace]', () => start(p));
  on(root, '[data-race]', async (b, d) => {
    const r = S.races.find((x) => x.who === d.with); if (!r) return; if (d.race === 'end' && r.ok && !r.won && !confirm('End this race for both of you?')) return;
    try { await commit([d.race === 'yes' ? put(pathOf(d.with), { ok: true, at: Date.now() }, { updateMask: { fieldPaths: ['ok', 'at'] }, currentDocument: { exists: true } }) : { delete: doc(pathOf(d.with)) }]); } finally { await again().catch(() => {}); }
    if (d.race === 'yes') app.toast('The race is on'); app.dot(); app.render(true);
  });
}
// Runs after every sync. Whoever's finished set gets there first is the winner.
export async function sync() {
  for (const r of S.races.filter((x) => x.ok && !x.won && app.setDone(x.set))) {
    try { await commit([put(pathOf(r.who), { won: uid() }, { updateMask: { fieldPaths: ['won'] }, currentDocument: { exists: true } })]); r.won = uid(); } catch (e) { if (e.status !== 403) throw e; await again(); continue; } // they were first
    await post({ id: `w-${r.set}`, k: 'win', s: r.set }); app.burst(true); app.toast(`You won the race against ${first(r.who)}!`);
  }
}
