// Figures that left the shelf: sold for money, or traded for another one. Only a record, nothing here reaches anyone else.
import * as db from './db.js';
import * as records from './records.js';
import { ask } from './pop.js';
import { app, on } from './friends/core.js';

const cents = (n) => Math.round(n * 100) / 100, plus = (n) => `${n < 0 ? '−' : '+'}${app.usd(Math.abs(n))}`, day = (d) => (d ? app.shortDate(d, 1) : 'No date');
const list = () => records.list('sold').sort((a, b) => (a.d === b.d ? b.u - a.u : a.d < b.d ? 1 : -1));
export const any = () => records.list('sold').length > 0;
const nameOf = (r) => app.figOf.get(r.f)?.name || r.n || 'Unnamed figure', picOf = (r) => app.pic(app.figOf.get(r.f)?.img), other = (r) => app.figOf.get(r.x?.f)?.name || 'another figure';
const made = (r) => (r.k === 'sold' && r.p !== null && r.paid !== null ? cents((r.p - r.paid) * r.q) : null);
const stash = (id) => `left-${id}`;

/* ---- letting one go ---- */
export function open(i) {
  const sheet = document.querySelector('#sheet'), $ = (q) => sheet.querySelector(q), name = app.nameOf(i); let kind = 'sold', got = '', shot = null;
  const search = '<label class="byname"><span class="sr">Search by name</span><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="6.5"/><path d="M16 16l4.5 4.5"/></svg><input id="tq" type="search" placeholder="Search by name" autocomplete="off" enterkeyhint="search"></label><label class="btn alt wide" style="margin:10px 0"><span id="tscan">Scan it with a photo</span><input class="sr" id="tphoto" type="file" accept="image/*"></label><p class="soft small" id="tsay" role="status"></p><div class="found" id="tfound" style="margin-bottom:16px"></div>';
  app.panel(app.esc(name), `<div class="seg" role="group" aria-label="What happened"><button type="button" data-kind="sold">Sold</button><button type="button" data-kind="trade">Traded</button></div>
    <div id="forsold"><div class="row">${i.qty > 1 ? `<div class="field"><span id="hml">How many</span><div class="step"><button type="button" data-by="-1" aria-label="One less">−</button><input id="hm" type="text" inputmode="numeric" maxlength="2" aria-labelledby="hml" value="1"><button type="button" data-by="1" aria-label="One more">+</button></div></div>` : ''}<label>Price you got ($)<input id="sp" type="text" inputmode="decimal" autocomplete="off" placeholder="${i.qty > 1 ? 'Per figure' : 'Optional'}"></label></div></div>
    <div id="fortrade"><h2 style="margin-top:4px">What did you get?</h2><div id="tpick"></div><label>Cash you added ($)<input id="tc" type="text" inputmode="decimal" autocomplete="off" placeholder="Only if you paid extra"></label></div>
    <label>Date<input id="sd" type="hidden" data-date value="${app.today()}"></label><p id="sum" role="status"></p><p class="soft small">Only you can see this.</p>
    <div class="save"><button type="button" class="btn wide" id="letgo"></button></div>`);
  const count = () => Math.min(i.qty, Math.max(1, parseInt($('#hm')?.value, 10) || 1));
  const draw = () => {
    sheet.querySelectorAll('[data-kind]').forEach((b) => b.setAttribute('aria-pressed', b.dataset.kind === kind)); $('#forsold').hidden = kind !== 'sold'; $('#fortrade').hidden = kind !== 'trade';
    const p = app.money($('#sp').value), c = app.money($('#tc').value), ok = kind === 'sold' || !!got; $('#letgo').disabled = !ok; $('#letgo').textContent = kind === 'sold' ? `Mark ${i.qty > 1 ? count() : 'it'} as sold` : got ? 'Save this trade' : 'Pick what you got first';
    if (kind === 'sold') { const m = p === null || Number.isNaN(p) || i.paid == null ? null : cents((p - i.paid) * count()); $('#sum').textContent = m === null ? '' : m < 0 ? `That’s ${app.usd(-m)} less than you paid.` : `You made ${app.usd(m)}.`; }
    else $('#sum').textContent = !got ? '' : i.paid == null ? `You never saved what ${name} cost, so ${app.figOf.get(got).name} won’t get a purchase price.` : `${app.figOf.get(got).name} gets a purchase price of ${app.usd(cents(i.paid + (c || 0)))}, so your total cost stays right.`;
  };
  const cards = (ids) => `<div class="shelf">${ids.map((id) => app.card(id)).join('')}${app.gaps(ids.length)}</div>`;
  const pickup = () => {
    if (got) { const f = app.figOf.get(got); $('#tpick').innerHTML = `<div class="row2 gotit"><span class="pic">${app.pic(f.img)}</span><span><b>${app.esc(f.name)}</b><small>${app.esc(app.seriesOf.get(got).name)}${app.owned(got) ? '. You already have one, so this makes a duplicate.' : ''}</small></span><button type="button" class="btn alt" id="tother">Change</button></div>`; $('#tother').onclick = () => { got = ''; shot = null; pickup(); }; return draw(); }
    $('#tpick').innerHTML = search; const out = $('#tfound'), say = (t) => { if ($('#tsay')) $('#tsay').textContent = t; };
    $('#tq').oninput = () => { const q = $('#tq').value.trim(), l = q ? app.lookup(q).map(([f]) => f.id).filter((id) => id !== i.figId).slice(0, 30) : []; shot = null; say(q && !l.length ? 'Nothing matches. Try one word, like the animal or fruit.' : ''); out.innerHTML = l.length ? cards(l) : ''; };
    $('#tq').onkeydown = (e) => { if (e.key === 'Enter') e.target.blur(); };
    $('#tphoto').onchange = async (e) => {
      const file = e.target.files[0]; e.target.value = ''; if (!file) return; const b = $('#tscan'); b.textContent = 'Looking…'; out.innerHTML = ''; let busy = true;
      try { const r = await app.spotted(file, (t) => { if (busy) say(t); }); busy = false; if (!out.isConnected) return; const l = r.ids.filter((id) => id !== i.figId).slice(0, 6); shot = r.shot; say(r.sure ? 'Tap the one you got.' : 'The scanner isn’t sure. Tap the right one, or search by name.'); out.innerHTML = cards(l); } catch (err) { busy = false; say(err.message); }
      if (b.isConnected) b.textContent = 'Scan it with a photo';
    };
    out.onclick = (e) => { const b = e.target.closest('[data-fig]'); if (!b) return; e.stopPropagation(); got = b.dataset.fig; pickup(); };
    draw();
  };
  sheet.querySelectorAll('[data-kind]').forEach((b) => { b.onclick = () => { kind = b.dataset.kind; draw(); }; });
  sheet.querySelectorAll('[data-by]').forEach((b) => { b.onclick = () => { $('#hm').value = Math.min(i.qty, Math.max(1, count() + Number(b.dataset.by))); draw(); }; });
  for (const q of ['#sp', '#tc', '#hm']) if ($(q)) $(q).oninput = draw;
  pickup();
  on(sheet, '#letgo', async () => {
    const p = app.money($(kind === 'sold' ? '#sp' : '#tc').value), d = $('#sd').value || ''; if (Number.isNaN(p)) throw new Error('Prices should be numbers, like 12.50');
    const mine = app.items.find((x) => x.id === i.id); if (!mine) throw new Error('This one isn’t on your shelf anymore.');
    const text = kind === 'sold' ? await sell(mine, Math.min(mine.qty, count()), p, d) : await trade(mine, got, p, d, shot);
    app.close(); app.toast(text); app.render(true);
  });
}
// Written down first and taken off the shelf second, so closing the app in between can't lose it.
async function leave(i, q, more) {
  const all = q >= i.qty, id = all ? i.id : crypto.randomUUID();
  if (all) await db.setKV(stash(id), { photo: await db.photo(i.id), thumb: i.thumb, hist: app.histOf(i.id) }); // its photo stays on this device, in case it comes back
  await records.set('sold', id, { q, paid: i.paid, f: i.figId, n: i.name, b: i.brand, i: i.id, all, note: i.note, got: i.date, at: i.added, v: i.value, ...more });
  await app.take(i, q);
}
async function sell(i, q, p, d) {
  await leave(i, q, { k: 'sold', p, d }); const m = p === null || i.paid == null ? null : cents((p - i.paid) * q);
  return m === null || m < 0 ? 'Saved under Sold' : `Sold! You made ${app.usd(m)}`;
}
async function trade(i, id, extra, d, shot) {
  const have = app.owned(id), cost = i.paid == null ? null : cents(i.paid + (extra || 0)), now = Date.now(), entry = db.fresh({ figId: id, brand: app.seriesOf.get(id).brand, paid: cost, date: d, updated: now, ...(shot && { thumb: shot.thumb, photoAt: now }) });
  await leave(i, 1, { k: 'trade', p: extra, d, x: { f: id, i: have ? have.id : entry.id, was: have ? have.paid : null, more: !!have } });
  if (have) await app.change({ ...have, qty: Math.min(99, have.qty + 1), paid: have.paid == null || cost === null ? have.paid : cents((have.paid * have.qty + cost) / (have.qty + 1)), updated: now }); // the two together cost what they cost
  else app.burst((await app.bring([entry], shot?.full)).length > 0);
  return `Traded for ${app.figOf.get(id).name}`;
}

/* ---- taking it back ---- */
async function undo(r) {
  if (r.x) { const g = app.items.find((x) => x.id === r.x.i); if (g) { if (g.qty > 1) await app.change({ ...g, qty: g.qty - 1, paid: r.x.more ? r.x.was : g.paid, updated: Date.now() }); else await app.take(g, 1); } }
  const now = Date.now(), here = app.items.find((x) => x.id === r.i) || (r.f && app.owned(r.f));
  if (here) await app.change({ ...here, qty: Math.min(99, here.qty + r.q), updated: now });
  else { const s = (await db.getKV(stash(r.id), null)) || {}; await app.back(db.clean([{ id: r.i || crypto.randomUUID(), figId: r.f, name: r.n, brand: r.b, qty: r.q, paid: r.paid, value: r.v, date: r.got, note: r.note, added: r.at || now, thumb: s.thumb, photoAt: s.thumb ? now : 0 }]).map((x) => ({ ...x, updated: now }))[0], db.isPic(s.photo) ? s.photo : null, s.hist); }
  await gone(r);
}
const gone = async (r) => { await records.drop('sold', r.id); await db.setKV(stash(r.id), null); };

/* ---- the list ---- */
export function page(view, head) {
  const l = list(), sold = l.filter((r) => r.k === 'sold'), n = l.reduce((a, r) => a + r.q, 0), priced = sold.filter((r) => r.p !== null), known = sold.filter((r) => made(r) !== null), sum = (rows, f) => cents(rows.reduce((a, r) => a + f(r), 0)), out = sum(sold, (r) => r.q), sure = sum(known, (r) => r.q);
  view.innerHTML = `${head}<div class="tiles"><div><b>${n}</b><span>Figure${n === 1 ? '' : 's'}</span></div><div><b>${priced.length ? app.usd(sum(priced, (r) => r.p * r.q)) : 'Not set'}</b><span>From sales</span></div><div><b>${known.length ? plus(sum(known, made)) : 'Not set'}</b><span>Made or lost</span></div></div>
    ${sold.length && sure < out ? `<p class="small soft">Made or lost covers ${sure} of ${out} sold figure${out === 1 ? '' : 's'}. It needs a purchase price and a selling price.</p>` : ''}
    <div class="note parted">${l.map((r) => { const m = made(r); return `<div class="row2"><button type="button" data-parted="${app.esc(r.id)}">${picOf(r)}<span><b>${app.esc(nameOf(r))}${r.q > 1 ? ` ×${r.q}` : ''}</b><small>${r.k === 'sold' ? `Sold${r.p === null ? '' : ` for ${app.usd(r.p)}${r.q > 1 ? ' each' : ''}`}` : `Traded for ${app.esc(other(r))}`}</small><small>${day(r.d)}</small></span></button>${m === null ? '' : `<b class="${m < 0 ? 'soft' : 'profit'}">${plus(m)}</b>`}</div>`; }).join('')}</div><p class="soft small">Only you can see this list.</p>`;
  on(view, '[data-parted]', (b, d) => { const r = list().find((x) => x.id === d.parted); if (r) card(r); });
}
function card(r) {
  const m = made(r), line = (k, v) => `<li><span>${k}</span><b>${v}</b></li>`, sheet = document.querySelector('#sheet');
  app.panel(app.esc(nameOf(r)), `<div class="hero">${picOf(r)}</div><ul class="facts">${line(r.k === 'sold' ? 'Sold' : 'Traded', day(r.d))}${r.q > 1 ? line('How many', r.q) : ''}${r.x ? line('You got', app.esc(other(r))) : ''}${r.p !== null ? line(r.k === 'sold' ? `Price you got${r.q > 1 ? ', each' : ''}` : 'Cash you added', app.usd(r.p)) : ''}${r.paid !== null ? line(`You paid${r.q > 1 ? ', each' : ''}`, app.usd(r.paid)) : ''}${m !== null ? line(m < 0 ? 'You lost' : 'You made', app.usd(Math.abs(m))) : ''}</ul>${r.note ? `<p class="soft">${app.esc(r.note)}</p>` : ''}
    <div class="row" style="padding-bottom:26px"><button type="button" class="btn" id="putback">Put it back</button><button type="button" class="btn alt" id="forget">Delete record</button></div>`);
  const last = () => { app.close(); app.render(true); };
  on(sheet, '#putback', async () => { const g = r.x && app.items.some((x) => x.id === r.x.i); if (!await ask(`Put ${nameOf(r)} back?`, g ? `It goes back on your shelf, and ${other(r)} comes off.` : 'It goes back on your shelf, and this record is deleted.', 'Put it back')) return; await undo(r); app.toast(`${nameOf(r)} is back`); last(); });
  on(sheet, '#forget', async () => { if (!await ask('Delete this record?', `${nameOf(r)} stays off your shelf, and this sale or trade no longer counts in your totals.`, 'Delete')) return; await gone(r); app.toast('Record deleted'); last(); });
}
