// A short burst in the current theme's colours.
const calm = matchMedia('(prefers-reduced-motion: reduce)');
export function burst(big) {
  if (calm.matches) return;
  const c = document.createElement('canvas'), g = c.getContext('2d'), k = Math.min(2, devicePixelRatio || 1), W = innerWidth, H = innerHeight;
  c.width = W * k; c.height = H * k; c.className = 'confetti'; c.setAttribute('aria-hidden', 'true'); document.body.append(c); g.scale(k, k);
  const green = document.body.dataset.theme === 'smiski', hues = green ? ['#456f12', '#86a92e', '#d8ee8b', '#ffffff', '#a8e063'] : ['#c4284f', '#ff8fa8', '#ffd0a8', '#ffffff', '#f7638a'];
  const bits = Array.from({ length: big ? 130 : 46 }, (_, i) => { const a = -Math.PI / 2 + (Math.random() - 0.5) * (big ? 2.4 : 1.7), v = (big ? 760 : 560) * (0.45 + Math.random() * 0.75); return { x: W / 2 + (Math.random() - 0.5) * 60, y: H * 0.72, vx: Math.cos(a) * v, vy: Math.sin(a) * v, r: Math.random() * 6, w: (Math.random() - 0.5) * 14, s: 5 + Math.random() * 7, round: i % 3 === 0, c: hues[i % hues.length] }; });
  let last = performance.now(), t = 0; const life = big ? 2.4 : 1.5;
  (function step(now) {
    const dt = Math.min(0.033, (now - last) / 1000); last = now; t += dt; g.clearRect(0, 0, W, H);
    for (const b of bits) {
      b.vy += 1150 * dt; b.vx *= 1 - 1.4 * dt; b.vy *= 1 - 0.7 * dt; b.x += b.vx * dt; b.y += b.vy * dt; b.r += b.w * dt;
      g.save(); g.globalAlpha = Math.max(0, Math.min(1, (life - t) * 2.5)); g.translate(b.x, b.y); g.rotate(b.r); g.fillStyle = b.c;
      if (b.round) { g.beginPath(); g.arc(0, 0, b.s / 2, 0, 7); g.fill(); } else { g.scale(1, Math.cos(b.r * 1.7)); g.fillRect(-b.s / 2, -b.s / 3, b.s, b.s * 0.66); }
      g.restore();
    }
    t < life ? requestAnimationFrame(step) : c.remove();
  })(last);
}
