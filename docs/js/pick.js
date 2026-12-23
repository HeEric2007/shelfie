// Shelfie's own dropdown. The real <select> stays in the page, out of sight, so forms read and save it as before.
import { pop } from './pop.js';
import { dressDay } from './calendar.js';
const nameOf = (s) => s.getAttribute('aria-label') || [...(s.closest('label')?.childNodes || [])].filter((n) => n !== s && !n.matches?.('.drop')).map((n) => n.textContent).join(' ').trim();
const valueSet = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value');

function dress(s) {
  s.dataset.drop = ''; s.classList.add('sr'); s.tabIndex = -1; s.setAttribute('aria-hidden', 'true');
  const b = document.createElement('button'); b.type = 'button'; b.className = 'drop'; b.setAttribute('aria-haspopup', 'listbox'); b.setAttribute('aria-expanded', 'false');
  const show = () => { const t = s.selectedOptions[0]?.textContent || ''; b.textContent = t; b.setAttribute('aria-label', `${nameOf(s)}: ${t}`); };
  // Code that sets the value itself doesn't cause a change event, so the button listens for that too.
  Object.defineProperty(s, 'value', { configurable: true, get() { return valueSet.get.call(s); }, set(v) { valueSet.set.call(s, v); show(); } });
  s.addEventListener('change', show); b.onclick = () => open(s, b); b.onkeydown = (e) => { if (/^Arrow(Up|Down)$/.test(e.key)) { e.preventDefault(); open(s, b); } };
  s.before(b); show();
}

function open(s, b) {
  if (document.querySelector('.menu')) return;
  const list = document.createElement('div'), all = [], { m, shut, show } = pop(b, '', { want: () => Math.min(list.scrollHeight + 14, 420) });
  list.setAttribute('role', 'listbox'); list.setAttribute('aria-label', nameOf(s)); m.append(list);
  const add = (o, to) => { const e = document.createElement('button'); e.type = 'button'; e.setAttribute('role', 'option'); e.setAttribute('aria-selected', o.selected); e.tabIndex = -1; e.textContent = o.textContent; e.onclick = () => done(o); to.append(e); all.push(e); };
  for (const x of s.children) {
    if (x.tagName !== 'OPTGROUP') { add(x, list); continue; }
    if (!x.children.length) continue;
    const g = document.createElement('div'), h = document.createElement('b'); g.setAttribute('role', 'group'); g.setAttribute('aria-label', x.label); h.textContent = x.label; h.setAttribute('aria-hidden', 'true'); g.append(h); for (const o of x.children) add(o, g); list.append(g);
  }
  const done = (o) => {
    const changed = !o.selected; shut(); if (!changed) return;
    o.selected = true; s.dispatchEvent(new Event('input', { bubbles: true })); s.dispatchEvent(new Event('change', { bubbles: true }));
    // Sorting redraws the page, so the button that was tapped may be a new one now.
    if (!b.isConnected && s.id) setTimeout(() => document.getElementById(s.id)?.previousElementSibling?.focus({ preventScroll: true }));
  };
  let typed = '', last = 0;
  m.addEventListener('keydown', (e) => {
    const i = all.indexOf(document.activeElement), to = { ArrowDown: i + 1, ArrowUp: i - 1, Home: 0, End: all.length - 1 }[e.key];
    if (e.key === 'Tab') { e.preventDefault(); shut(); } else if (to !== undefined) { e.preventDefault(); all[Math.max(0, Math.min(all.length - 1, to))].focus(); }
    else if (e.key.length === 1 && e.key !== ' ' && !e.metaKey && !e.ctrlKey) { typed = e.timeStamp - last > 700 ? e.key : typed + e.key; last = e.timeStamp; all.find((x) => x.textContent.toLowerCase().startsWith(typed.toLowerCase()))?.focus(); }
  });
  show();
  const now = all.find((x) => x.getAttribute('aria-selected') === 'true') || all[0]; now?.focus({ preventScroll: true }); if (now) m.scrollTop = now.offsetTop - m.clientHeight / 2 + now.offsetHeight / 2;
}

const all = () => { document.querySelectorAll('select:not([data-drop])').forEach(dress); document.querySelectorAll('input[data-date]:not([data-drop])').forEach(dressDay); };
export const picks = () => { all(); new MutationObserver(all).observe(document.body, { childList: true, subtree: true }); };
