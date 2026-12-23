// Pull down from the top of a page to refresh it. Only used in the Home Screen app: browser tabs have their own.
const NEED = 60; // how far the arrow has to come down before letting go refreshes
export function pull({ allowed, refresh }) {
  if (!navigator.standalone && !matchMedia('(display-mode: standalone)').matches) return;
  document.documentElement.classList.add('app');
  const el = document.createElement('div'); el.id = 'pull'; el.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M19 12a7 7 0 1 1-2.300-5.200M17 3v4.200h-4.200"/></svg><span class="sr" role="status"></span>'; document.body.append(el);
  let from = null, down = false, far = 0, busy = false;
  const move = (y) => { far = y; el.style.setProperty('--y', `${y}px`); el.style.setProperty('--turn', `${Math.min(1, y / NEED) * 0.8}turn`); el.classList.toggle('ready', y >= NEED); };
  const stop = () => { from = null; down = false; el.classList.remove('held'); if (!busy) move(0); };
  // These only watch the finger and never hold up scrolling.
  addEventListener('touchstart', (e) => { from = !busy && e.touches.length === 1 && scrollY <= 0 && allowed(e.target) ? e.touches[0] : null; if (from) from = { x: from.clientX, y: from.clientY }; down = false; }, { passive: true });
  addEventListener('touchmove', (e) => {
    if (!from) return; const x = e.touches[0].clientX - from.x, y = e.touches[0].clientY - from.y;
    if (e.touches.length > 1 || scrollY > 1 || !allowed(e.target)) return stop();
    if (!down) { if (Math.hypot(x, y) < 10) return; if (y < Math.abs(x) * 1.3) return stop(); down = true; el.classList.add('held'); }
    move(Math.max(0, Math.min(84, (y - 10) * 0.5)));
  }, { passive: true });
  addEventListener('touchcancel', stop, { passive: true });
  addEventListener('touchend', async () => {
    const go = down && far >= NEED; if (!go) return stop();
    busy = true; stop(); move(NEED); el.classList.add('busy'); el.lastChild.textContent = 'Refreshing';
    await Promise.allSettled([refresh(), new Promise((ok) => setTimeout(ok, 700))]);
    busy = false; el.classList.remove('busy'); el.lastChild.textContent = ''; move(0);
  }, { passive: true });
}
