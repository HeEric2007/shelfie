// Hold a figure and drag it to a new spot. On an empty spot only that figure moves; on another figure, the figures make room. With a mouse there is no need to hold first.
// Only the figure and its name move. The shelf itself stays put, and nothing in the page changes until you let go.
export function reorder(shelf, tiles, done) {
  const isFig = (t) => 'fig' in t.dataset; if (!tiles.some(isFig) || tiles.length < 2) return;
  // Worked out from where everything started, so passing over other spots on the way changes nothing.
  const moveTo = (el, to) => {
    const order = tiles.slice(), from = tiles.indexOf(el); if (!isFig(tiles[to])) { order[from] = tiles[to]; order[to] = el; return order; }
    const at = tiles.flatMap((t, i) => (isFig(t) ? [i] : [])), figs = at.map((i) => tiles[i]).filter((t) => t !== el); figs.splice(at.indexOf(to), 0, el); at.forEach((i, n) => { order[i] = figs[n]; }); return order;
  };
  // A long press on a picture would otherwise pick up the picture itself.
  shelf.classList.add('movable'); shelf.querySelectorAll('img').forEach((i) => { i.draggable = false; });
  let hold = 0, drag = null, start = null, moved = false;
  const place = (el, x, y) => { el.style.setProperty('--dx', `${x}px`); el.style.setProperty('--dy', `${y}px`); };
  const lift = () => {
    const spots = tiles.map((t) => { const r = t.getBoundingClientRect(); return { x: r.left, y: r.top, w: r.width, h: r.height }; });
    drag = { el: start.el, from: tiles.indexOf(start.el), order: tiles.slice(), spots }; moved = true;
    shelf.classList.add('sorting'); start.el.classList.add('lifted'); if (start.mouse) try { shelf.setPointerCapture(start.id); } catch { /* already let go */ }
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
  const begin = (target, id, x, y, mouse) => {
    const el = tiles.find((t) => isFig(t) && t.contains(target)); if (!el || shelf.classList.contains('sorting')) return;
    moved = false; start = { el, id, x, y, mouse }; clearTimeout(hold); if (!mouse) hold = setTimeout(lift, 280);
  };
  const follow = (px, py) => {
    const x = px - start.x, y = py - start.y;
    if (!drag) { if (Math.hypot(x, y) < (start.mouse ? 8 : 10)) return; if (start.mouse) lift(); else { clearTimeout(hold); start = null; return; } } // moving straight away is a scroll
    place(drag.el, x, y);
    const a = drag.spots[drag.from], cx = a.x + a.w / 2 + x, cy = a.y + a.h / 2 + y, to = drag.spots.findIndex((s) => cx > s.x && cx < s.x + s.w && cy > s.y && cy < s.y + s.h);
    if (to >= 0 && drag.order[to] !== drag.el) { drag.order = moveTo(drag.el, to); settle(); }
  };
  // A mouse uses pointer events. Fingers use touch events: iPhones cancel a finger's pointer events once they think it's scrolling.
  shelf.addEventListener('pointerdown', (e) => { if (e.pointerType !== 'touch' && e.isPrimary && !e.button) begin(e.target, e.pointerId, e.clientX, e.clientY, true); });
  shelf.addEventListener('pointermove', (e) => { if (start?.mouse && e.pointerId === start.id) follow(e.clientX, e.clientY); });
  shelf.addEventListener('pointerup', () => { if (start?.mouse) end(true); }); shelf.addEventListener('pointercancel', () => { if (start?.mouse) end(false); });
  const finger = (e) => [...e.changedTouches].find((t) => start && !start.mouse && t.identifier === start.id);
  shelf.addEventListener('touchstart', (e) => { if (e.touches.length > 1) { if (start) end(false); return; } const f = e.touches[0]; begin(e.target, f.identifier, f.clientX, f.clientY, false); }, { passive: true });
  // The page must not scroll while something is held, and letting go must not open the figure.
  shelf.addEventListener('touchmove', (e) => { const f = finger(e); if (!f) return; if (drag && e.cancelable) e.preventDefault(); follow(f.clientX, f.clientY); }, { passive: false });
  shelf.addEventListener('touchend', (e) => { if (!finger(e)) return; if (drag && e.cancelable) e.preventDefault(); end(true); });
  shelf.addEventListener('touchcancel', (e) => { if (finger(e)) end(false); });
  shelf.addEventListener('contextmenu', (e) => { if (start || drag) e.preventDefault(); });
  shelf.addEventListener('dragstart', (e) => e.preventDefault());
  shelf.addEventListener('click', (e) => { if (moved) { e.stopPropagation(); e.preventDefault(); moved = false; } }, true);
}
