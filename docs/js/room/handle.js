// The controls for anything you can move: a slider for its size, one for its tilt, and buttons that say what they do.
// The thing itself also gets a corner to pull, which resizes and turns it with one finger.
const draw = (d) => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${d}"/></svg>`;
const ICON = {
  small: draw('M6 12h12'), big: draw('M12 6v12M6 12h12'), left: draw('M5 5v5h5M5.500 10a7 7 0 1 1-.5 5'), right: draw('M19 5v5h-5M18.500 10a7 7 0 1 0 .5 5'),
  flip: draw('M12 4v16M9 8l-5 8h5zM15 8l5 8h-5z'), front: draw('M12 19V7M7 12l5-5 5 5M5 3.500h14'), back: draw('M12 5v12M7 12l5 5 5-5M5 20.500h14'), copy: draw('M9 9h11v11H9zM5 15H4V4h11v1'),
  shade: draw('M12 4a4 4 0 0 1 4 4c0 4-1.500 5-1.500 8h-5C9.500 13 8 12 8 8a4 4 0 0 1 4-4zM5 19.500c2-1 12-1 14 0'), edit: draw('M5 19l1-4L16 5l3 3L9 18zM14 7l3 3'), again: draw('M4 8h3l2-3h6l2 3h3v11H4zM12 10a3.500 3.500 0 1 0 0 7 3.500 3.500 0 0 0 0-7'),
  off: draw('M5 7h14M10 7V4.500h4V7M7 7l1 13h8l1-13M10.500 11v5M13.500 11v5'), done: draw('M5 12.500l4.500 4.500L19 7.500'),
};
const LABEL = { flip: 'Flip', front: 'Front', back: 'Back', copy: 'Copy', shade: 'Shadow', edit: 'Edit', again: 'Replace', off: 'Remove', done: 'Done' }, SAID = { front: 'Bring to front', back: 'Send to back' };
export const clamp = (n, lo, hi) => Math.min(hi, Math.max(lo, n));
export const turned = (n) => ((((n + 180) % 360) + 360) % 360) - 180;
// Straight is easy to find again: close to a quarter turn counts as one.
export const snap = (n) => { n = turned(n); const q = Math.round(n / 90) * 90; return Math.abs(n - q) <= 5 ? turned(q) : Math.round(n); };
// The size slider feels even from small to big.
const place = (v, [lo, hi]) => Math.round((1000 * Math.log(v / lo)) / Math.log(hi / lo)), size = (n, [lo, hi]) => lo * (hi / lo) ** (n / 1000);

// o: name, get() → { size, turn }, range [smallest, biggest], acts (keys of LABEL), on (acts that are switched on),
// set({ size } or { turn }, first) for every change, done() once the finger lifts, act(key) for the buttons.
export function controls(box, o) {
  const dial = (k, word, [a, less], [b, more], lo, hi) => `<div class="dial"><span>${word}</span><button type="button" data-step="${k}:-1" aria-label="${less}">${ICON[a]}</button><input type="range" data-dial="${k}" min="${lo}" max="${hi}" aria-label="${word}"><button type="button" data-step="${k}:1" aria-label="${more}">${ICON[b]}</button></div>`;
  const tilts = o.get().turn !== undefined, acts = [...o.acts, 'done'];
  box.innerHTML = `<div class="dock" role="group" aria-label="${o.name}">${dial('size', 'Size', ['small', 'Smaller'], ['big', 'Bigger'], 0, 1000)}${tilts ? dial('turn', 'Tilt', ['left', 'Tilt left'], ['right', 'Tilt right'], -180, 180) : ''}<div class="acts">${acts.map((k) => `<button type="button" data-do="${k}" ${SAID[k] ? `aria-label="${SAID[k]}"` : ''} ${k === 'shade' ? `aria-pressed="${!!o.on?.includes(k)}"` : ''}>${ICON[k]}<small>${LABEL[k]}</small></button>`).join('')}</div></div>`;
  const now = () => { const v = o.get(); for (const i of box.querySelectorAll('[data-dial]')) { const [n, said] = i.dataset.dial === 'size' ? [place(v.size, o.range), `${Math.round(v.size)}%`] : [v.turn, `${Math.round(v.turn)} degrees`]; i.value = n; i.setAttribute('aria-valuetext', said); i.style.setProperty('--at', `${((n - i.min) / (i.max - i.min)) * 100}%`); } stay(); };
  let first = true;
  box.querySelectorAll('[data-dial]').forEach((i) => {
    i.oninput = () => { o.set(i.dataset.dial === 'size' ? { size: size(+i.value, o.range) } : { turn: snap(+i.value) }, first); first = false; const v = i.value; now(); if (i.dataset.dial === 'turn' && Math.abs(v - o.get().turn) < 6) i.value = o.get().turn; };
    i.onchange = () => { if (first) return; first = true; o.done?.(); };
  });
  box.querySelectorAll('[data-step]').forEach((b) => { b.onclick = () => { const [k, d] = b.dataset.step.split(':'), v = o.get(); o.set(k === 'size' ? { size: clamp(v.size * 1.12 ** d, ...o.range) } : { turn: turned(v.turn + 8 * d) }, true); now(); o.done?.(); }; });
  box.querySelectorAll('[data-do]').forEach((b) => { b.onclick = () => { o.act(b.dataset.do, b); stay(); }; });
  now(); return now;
}

// The corner. anchor() is the point on the screen that stays put. The corner never leaves the picture,
// and never sits so close to the middle of a small thing that dragging it would pull the corner instead.
const FREE = 54; let stay = () => {}; for (const t of ['pointermove', 'pointerup']) addEventListener(t, () => stay()); // it follows while the thing is dragged
export function grip(b, o, anchor, after = () => {}) {
  if (b.querySelector('.tug')) return; const g = document.createElement('i'); g.className = 'tug'; g.setAttribute('aria-hidden', 'true'); g.innerHTML = draw('M14 5h5v5M19 5L5 19M10 19H5v-5'); b.append(g); let f = null;
  stay = () => {
    if (!g.isConnected) return; g.style.translate = 'none'; const q = b.parentElement.getBoundingClientRect(), r = b.getBoundingClientRect(), e = g.getBoundingClientRect(), a = ((o.get().turn || 0) * Math.PI) / 180, mid = (n) => [(n.left + n.right) / 2, (n.top + n.bottom) / 2], [cx, cy] = mid(r), [ex, ey] = mid(e);
    const turn = (x, y, t) => [x * Math.cos(t) - y * Math.sin(t), x * Math.sin(t) + y * Math.cos(t)], w = b.offsetWidth / 2, h = b.offsetHeight / 2, far = Math.max(1, FREE / Math.hypot(w, h));
    const spots = [[1, -1], [-1, -1], [1, 1], [-1, 1]].map(([x, y]) => { const [dx, dy] = turn(x * w * far, y * h * far, a), p = [clamp(cx + dx, q.left + 20, q.right - 20), clamp(cy + dy, q.top + 20, q.bottom - 20)]; return { p, d: Math.hypot(p[0] - cx, p[1] - cy) }; });
    const [x, y] = (spots.find((s) => s.d >= FREE - 4) || spots.sort((c, z) => z.d - c.d)[0]).p, m = new DOMMatrix(getComputedStyle(b).transform); m.e = m.f = 0; const n = m.inverse().transformPoint(new DOMPoint(x - ex, y - ey)); g.style.translate = `${n.x}px ${n.y}px`;
  };
  const look = (e) => { const [x, y] = f?.c || anchor(); return { d: Math.hypot(e.clientX - x, e.clientY - y) || 1, a: (Math.atan2(e.clientY - y, e.clientX - x) * 180) / Math.PI }; };
  g.addEventListener('pointerdown', (e) => { if (!e.isPrimary || e.button) return; e.stopPropagation(); f = { c: anchor(), was: { ...o.get() }, first: true }; f.m = look(e); try { g.setPointerCapture(e.pointerId); } catch { /* already let go */ } });
  g.addEventListener('pointermove', (e) => { if (!f) return; e.stopPropagation(); const n = look(e), v = { size: clamp((f.was.size * n.d) / f.m.d, ...o.range) }; if (f.was.turn !== undefined) v.turn = snap(f.was.turn + n.a - f.m.a); o.set(v, f.first); f.first = false; after(); stay(); });
  const end = (e) => { if (!f) return; e.stopPropagation(); const { first } = f; f = null; if (!first) o.done?.(); }; g.addEventListener('pointerup', end); g.addEventListener('pointercancel', end);
  g.addEventListener('touchmove', (e) => { if (e.cancelable) e.preventDefault(); }, { passive: false }); g.addEventListener('click', (e) => e.stopPropagation()); stay();
}
export const ungrip = (b) => b.querySelector('.tug')?.remove();

// Two fingers anywhere on the picture resize and turn what is picked. pick() gives the same o as above, or nothing.
export function pinch(box, pick, after = () => {}) {
  const down = new Map(); let f = null;
  const look = () => { const [a, b] = [...down.values()]; return { d: Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, a: (Math.atan2(b[1] - a[1], b[0] - a[0]) * 180) / Math.PI }; };
  box.addEventListener('pointerdown', (e) => { down.set(e.pointerId, [e.clientX, e.clientY]); if (down.size !== 2) return; const o = pick(); if (o) { f = { o, m: look(), was: { ...o.get() }, first: true }; box.dataset.two = '1'; } }, true);
  box.addEventListener('pointermove', (e) => { if (!down.has(e.pointerId)) return; down.set(e.pointerId, [e.clientX, e.clientY]); if (!f) return; const n = look(); f.o.set({ size: clamp((f.was.size * n.d) / f.m.d, ...f.o.range), turn: snap(f.was.turn + n.a - f.m.a) }, f.first); f.first = false; after(); }, true);
  const end = (e) => { if (!down.delete(e.pointerId)) return; if (f) { if (!f.first) f.o.done?.(); f = null; } if (!down.size) setTimeout(() => delete box.dataset.two, 80); };
  for (const t of ['pointerup', 'pointercancel']) box.addEventListener(t, end, true);
  box.addEventListener('touchmove', (e) => { if (e.touches.length > 1 && e.cancelable) e.preventDefault(); }, { passive: false });
}
// Keeps what is picked above the controls.
export function reveal(b, box) { const d = box.firstElementChild; if (!b || !d) return; const over = b.getBoundingClientRect().bottom - d.getBoundingClientRect().top + 14; if (over > 0) scrollBy({ top: over, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }); }
