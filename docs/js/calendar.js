// Shelfie's own calendar for picking a day. Days are kept as text, like 2026-12-22, the way the app saves them.
import { pop } from './pop.js';
const pad = (n) => String(n).padStart(2, '0'), text = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`, read = (t) => { const [y, m, d] = t.split('-').map(Number); return new Date(y, m - 1, d, 12); };
const say = (d, o) => d.toLocaleDateString('en-US', o), LONG = { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' };
export const nice = (t) => (t ? say(read(t), { month: 'short', day: 'numeric', year: 'numeric' }) : 'Not set');
// The blank squares before the 1st, then each day of the month.
export const month = (y, m) => [...Array(new Date(y, m, 1, 12).getDay()).fill(null), ...Array.from({ length: new Date(y, m + 1, 0, 12).getDate() }, (_, i) => `${y}-${pad(m + 1)}-${pad(i + 1)}`)];
// One month back or forward from the 31st lands on the last day of a shorter month.
export const shift = (t, days, months = 0) => { const d = read(t); if (months) { const day = d.getDate(); d.setDate(1); d.setMonth(d.getMonth() + months); d.setDate(Math.min(day, new Date(d.getFullYear(), d.getMonth() + 1, 0, 12).getDate())); } d.setDate(d.getDate() + days); return text(d); };

export function dressDay(input) {
  input.dataset.drop = ''; const b = document.createElement('button'), label = input.closest('label')?.firstChild?.textContent.trim() || 'Date'; b.type = 'button'; b.className = 'drop'; b.setAttribute('aria-haspopup', 'dialog'); b.setAttribute('aria-expanded', 'false');
  const show = () => { b.textContent = nice(input.value); b.setAttribute('aria-label', `${label}: ${b.textContent}`); };
  b.onclick = () => open(input, b, label, show); input.before(b); show();
}
function open(input, b, label, show) {
  if (document.querySelector('.menu')) return;
  const today = text(new Date()), { m, shut, show: up } = pop(b, 'cal', { wide: 320, want: () => 398 }); let at = input.value || today, years = false;
  m.setAttribute('aria-label', label);
  const pick = (t) => { input.value = t; show(); shut(); input.dispatchEvent(new Event('change', { bubbles: true })); };
  const arrow = (d, l) => `<button type="button" data-step-by="${d}" aria-label="${l}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="${d < 0 ? 'M14.500 6l-6 6 6 6' : 'M9.500 6l6 6-6 6'}"/></svg></button>`;
  const draw = (focus) => {
    const d = read(at), y = d.getFullYear(), mo = d.getMonth();
    m.innerHTML = `<div class="top">${arrow(-1, years ? 'Previous year' : 'Previous month')}<button type="button" data-years aria-expanded="${years}">${years ? y : say(d, { month: 'long', year: 'numeric' })}</button>${arrow(1, years ? 'Next year' : 'Next month')}</div>${years
      ? `<div class="months">${Array.from({ length: 12 }, (_, i) => `<button type="button" data-month="${i}" aria-label="${say(new Date(y, i, 1, 12), { month: 'long', year: 'numeric' })}" aria-pressed="${i === mo}">${say(new Date(y, i, 1, 12), { month: 'short' })}</button>`).join('')}</div>`
      : `<div class="days">${['S', 'M', 'T', 'W', 'T', 'F', 'S'].map((x) => `<i aria-hidden="true">${x}</i>`).join('')}${month(y, mo).map((t) => (t ? `<button type="button" data-day="${t}" tabindex="${t === at ? 0 : -1}" aria-label="${say(read(t), LONG)}" aria-pressed="${t === input.value}"${t === today ? ' aria-current="date"' : ''}>${+t.slice(8)}</button>` : '<span></span>')).join('')}</div>`}<div class="foot"><button type="button" data-put="">Clear</button><button type="button" data-put="${today}">Today</button></div>`;
    m.querySelector(focus || (years ? '[data-month][aria-pressed=true]' : `[data-day="${at}"]`))?.focus({ preventScroll: true });
  };
  m.addEventListener('click', (e) => {
    const x = e.target.closest('button')?.dataset; if (!x) return;
    if (x.stepBy) { at = shift(at, 0, +x.stepBy * (years ? 12 : 1)); draw(`[data-step-by="${x.stepBy}"]`); } else if ('years' in x) { years = !years; draw('[data-years]'); } else if (x.month) { at = shift(at, 0, +x.month - read(at).getMonth()); years = false; draw(); } else if (x.day) pick(x.day); else if ('put' in x) pick(x.put);
  });
  m.addEventListener('keydown', (e) => {
    if (!e.target.dataset.day) return;
    const go = { ArrowLeft: [-1], ArrowRight: [1], ArrowUp: [-7], ArrowDown: [7], PageUp: [0, -1], PageDown: [0, 1] }[e.key]; if (go) { e.preventDefault(); at = shift(at, ...go); draw(); }
  });
  draw(); up(); m.querySelector(`[data-day="${at}"]`)?.focus({ preventScroll: true });
}
