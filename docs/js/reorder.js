// Hold a figure and drag it to a new spot. With a mouse there is no need to hold first.
// Only the figure and its name move. The shelf itself stays put, and nothing in the page changes until you let go.
export function reorder(shelf, tiles, done) {
  if (tiles.length < 2) return;
  let hold = 0, drag = null, start = null, moved = false;
  const place = (el, x, y) => { el.style.setProperty('--dx', `${x}px`); el.style.setProperty('--dy', `${y}px`); };
  const lift = () => {
    const spots = tiles.map((t) => { const r = t.getBoundingClientRect(); return { x: r.left, y: r.top, w: r.width, h: r.height }; });
    drag = { el: start.el, from: tiles.indexOf(start.el), order: tiles.slice(), spots }; moved = true;
    shelf.classList.add('sorting'); start.el.classList.add('lifted'); try { shelf.setPointerCapture(start.id); } catch { /* already let go */ }
  };
  const settle = () => drag.order.forEach((t, i) => { if (t === drag.el) return; const a = drag.spots[tiles.indexOf(t)], b = drag.spots[i]; place(t, b.x - a.x, b.y - a.y); });
  const end = async (keep) => {
    clearTimeout(hold); start = null; if (!drag) return;
    const d = drag, a = d.spots[d.from], b = d.spots[keep ? d.order.indexOf(d.el) : d.from]; if (!keep) { d.order = tiles.slice(); settle(); }
    drag = null; d.el.classList.remove('lifted'); place(d.el, b.x - a.x, b.y - a.y);
    await new Promise((ok) => setTimeout(ok, 220)); // glides into its spot
    if (keep && d.order.some((t, i) => t !== tiles[i])) await done(d.order.map((t) => tiles.indexOf(t)));
    else { shelf.classList.remove('sorting'); tiles.forEach((t) => { t.style.removeProperty('--dx'); t.style.removeProperty('--dy'); }); }
  };
  shelf.addEventListener('pointerdown', (e) => {
    const el = tiles.find((t) => t.contains(e.target)); if (!el || !e.isPrimary || e.button || shelf.classList.contains('sorting')) return;
    moved = false; start = { el, id: e.pointerId, x: e.clientX, y: e.clientY, mouse: e.pointerType === 'mouse' }; if (!start.mouse) hold = setTimeout(lift, 280);
  });
  shelf.addEventListener('pointermove', (e) => {
    if (!start || e.pointerId !== start.id) return; const x = e.clientX - start.x, y = e.clientY - start.y;
    if (!drag) { if (Math.hypot(x, y) < 8) return; if (start.mouse) lift(); else { clearTimeout(hold); start = null; return; } } // moving straight away is a scroll
    place(drag.el, x, y);
    const a = drag.spots[drag.from], cx = a.x + a.w / 2 + x, cy = a.y + a.h / 2 + y, to = drag.spots.findIndex((s) => cx > s.x && cx < s.x + s.w && cy > s.y && cy < s.y + s.h);
    if (to >= 0 && drag.order[to] !== drag.el) { drag.order = drag.order.filter((t) => t !== drag.el); drag.order.splice(to, 0, drag.el); settle(); }
  });
  shelf.addEventListener('pointerup', () => end(true)); shelf.addEventListener('pointercancel', () => end(false));
  // The page must not scroll while something is held, and letting go must not open the figure.
  shelf.addEventListener('touchmove', (e) => { if (drag) e.preventDefault(); }, { passive: false });
  shelf.addEventListener('contextmenu', (e) => { if (start || drag) e.preventDefault(); });
  shelf.addEventListener('dragstart', (e) => e.preventDefault());
  shelf.addEventListener('click', (e) => { if (moved) { e.stopPropagation(); e.preventDefault(); moved = false; } }, true);
}
