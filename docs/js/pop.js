// Small boxes that open above the page: menus and the calendar next to a field, and the "are you sure" question.
export function pop(anchor, cls, { wide = 0, want = (m) => m.scrollHeight + 2, onclose } = {}) {
  const m = document.createElement('dialog'); m.className = `menu ${cls}`.trim(); let gone = false;
  // Under the field when it fits, above it when there is more room there.
  const place = () => {
    const r = anchor.getBoundingClientRect(), w = Math.min(innerWidth - 24, Math.max(r.width, wide)), h = want(m), below = innerHeight - r.bottom - 20, above = r.top - 20, up = below < h && above > below, room = up ? above : below;
    m.style.width = `${w}px`; m.style.left = `${Math.max(12, Math.min(r.left, innerWidth - w - 12))}px`; m.style.transformOrigin = up ? '50% 100%' : '50% 0'; m.style.bottom = 'auto';
    // The calendar can't scroll, so on a short screen it covers the field instead.
    if (wide && room < h) { m.style.maxHeight = `${innerHeight - 24}px`; m.style.top = `${Math.max(12, (innerHeight - h) / 2)}px`; return; }
    m.style.maxHeight = `${Math.max(120, Math.min(h, room))}px`; m.style.top = up ? 'auto' : `${r.bottom + 6}px`; if (up) m.style.bottom = `${innerHeight - r.top + 6}px`;
  };
  const shut = () => { if (gone) return; gone = true; removeEventListener('resize', place); removeEventListener('hashchange', shut); anchor.setAttribute('aria-expanded', 'false'); m.close(); m.remove(); onclose?.(); if (anchor.isConnected) anchor.focus({ preventScroll: true }); };
  m.addEventListener('cancel', (e) => { e.preventDefault(); shut(); }); m.addEventListener('click', (e) => { if (e.target === m) shut(); });
  const show = () => { document.body.append(m); m.showModal(); anchor.setAttribute('aria-expanded', 'true'); place(); addEventListener('resize', place); addEventListener('hashchange', shut); };
  return { m, shut, show };
}

// Resolves to true only when the button that says so is tapped.
export const ask = (title, text, yes) => new Promise((done) => {
  const m = document.createElement('dialog'), h = document.createElement('h2'), p = document.createElement('p'), row = document.createElement('div'); let gone = false;
  const shut = (ok) => { if (gone) return; gone = true; removeEventListener('hashchange', no); m.close(); m.remove(); done(ok); }, no = () => shut(false);
  const btn = (t, cls, ok) => { const b = document.createElement('button'); b.type = 'button'; b.className = `btn ${cls}`; b.textContent = t; b.onclick = () => shut(ok); row.append(b); return b; };
  m.className = 'ask'; m.setAttribute('role', 'alertdialog'); m.setAttribute('aria-labelledby', 'askt'); m.setAttribute('aria-describedby', 'askp'); h.id = 'askt'; h.textContent = title; p.id = 'askp'; p.textContent = text; row.className = 'row'; m.append(h, p, row);
  const cancel = btn('Cancel', 'alt', false); btn(yes, 'bad', true).dataset.yes = '';
  m.addEventListener('cancel', (e) => { e.preventDefault(); no(); }); m.addEventListener('click', (e) => { if (e.target === m) no(); }); addEventListener('hashchange', no);
  document.body.append(m); m.showModal(); cancel.focus({ preventScroll: true });
});
