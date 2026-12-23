// Draws photo booth pictures: photos in their frame, with figures, stickers and words on top. The preview, the camera
// and the finished picture all come from here, so what you see is what you get.
// Places are in thousandths of the picture's width, like in a room.
import { COLORS, FONTS, canvas, font, load, round, tile, wrap } from './paint.js';
import { UNDER, WALLS, img } from './look.js';

export const SHAPES = { photo: ['Photo', 1080, 1440, 1], story: ['Story', 1080, 1920, 1], square: ['Square', 1080, 1080, 1], strip3: ['Strip of 3', 720, 1690, 3], strip4: ['Strip of 4', 720, 2198, 4] };
const PAPERS = { white: ['White', '#fffdf9'], black: ['Black', '#1b1a20'], pink: ['Pink', '#ffb8cb'], mint: ['Mint', '#b4e3c8'], sky: ['Sky', '#b7d6fa'], lilac: ['Lilac', '#d3c1f7'], butter: ['Butter', '#ffe59b'] };
export const FRAMES = { '': ['None'], polaroid: ['Polaroid', '#fffdf9'], film: ['Film', '#15141a'], ...PAPERS, ...Object.fromEntries(['w8', 'w9', 'w10', 'w14', 'w19', 'w11', 'w12', 'w15'].map((k) => [k, [WALLS[k], UNDER[k]]])) };
export const FILTERS = { '': 'None', bright: 'Bright', warm: 'Warm', cool: 'Cool', film: 'Film', dream: 'Dreamy', bw: 'Black & white' };
export const STYLES = { plain: 'Plain', edge: 'Outline', label: 'Label', bubble: 'Bubble' };
export const INKS = { '#ffffff': 'White', '#2b2230': 'Dark', '#c4284f': 'Cherry', '#ff8fb3': 'Pink', '#2f7d4a': 'Green', '#a5e06c': 'Glow green', '#2f6fb8': 'Blue', '#8a5bd1': 'Purple', '#ffcf4d': 'Yellow' };

// Where the photos go for a shape and a frame.
export function plan(o) {
  const [, W, H, n] = SHAPES[o.shape];
  if (n > 1) { const film = o.frame === 'film', x = film ? 78 : 40, w = W - 2 * x, h = 480, gap = 28; return { W, H, cells: Array.from({ length: n }, (_, i) => ({ x, y: 40 + i * (h + gap), w, h, r: film ? 8 : o.frame === 'polaroid' ? 4 : 18 })) }; }
  if (!o.frame) return { W, H, cells: [{ x: 0, y: 0, w: W, h: H, r: 0 }] };
  if (o.frame === 'film') return { W, H, cells: [{ x: 24, y: 104, w: W - 48, h: H - 208, r: 10 }] };
  const e = 48, foot = o.frame === 'polaroid' ? 210 : e; return { W, H, cells: [{ x: e, y: e, w: W - 2 * e, h: H - e - foot, r: o.frame === 'polaroid' ? 6 : 34 }] };
}

// iPhones only allow so much canvas at once and are slow to give it back, so the same few are used again while something is dragged.
const spare = new Map();
function scratch(name, w, h) { let c = spare.get(name); if (!c) spare.set(name, c = document.createElement('canvas')); if (c.width !== w || c.height !== h) { c.width = w; c.height = h; } else { const g = c.getContext('2d'); g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, w, h); } return c; }

/* ---- the things on top ---- */
const arts = new Map(), BASE = { fig: 0.42, pack: 0.2, pic: 0.24 }, LINE = 110;
// Cuts away the empty space around a picture, so its outline and its shadow sit right where it is.
function tight(i) {
  const k = Math.min(1, 640 / Math.max(i.naturalWidth, i.naturalHeight)), c = canvas(i.naturalWidth * k, i.naturalHeight * k), g = c.getContext('2d', { willReadFrequently: true }); g.imageSmoothingQuality = 'high'; g.drawImage(i, 0, 0, c.width, c.height);
  const w = c.width, h = c.height, d = g.getImageData(0, 0, w, h).data; let a = w, b = h, x1 = -1, y1 = -1; for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (d[(y * w + x) * 4 + 3] > 30) { if (x < a) a = x; if (y < b) b = y; if (x > x1) x1 = x; if (y > y1) y1 = y; }
  if (x1 < a) return c; const out = canvas(x1 - a + 1, y1 - b + 1); out.getContext('2d').drawImage(c, -a, -b); return out;
}
function words(t) {
  const px = 100, c0 = canvas(1, 1).getContext('2d'); c0.font = font(t.font, px); const l = wrap(c0, t.v, 900), wide = Math.max(...l.map((s) => c0.measureText(s).width)), pad = { plain: 24, edge: 24, label: 40, bubble: 56 }[t.style], tail = t.style === 'bubble' ? 46 : 0;
  const c = canvas(wide + 2 * pad, l.length * LINE + 2 * pad * 0.7 + tail), g = c.getContext('2d'), h = c.height - tail, light = ['#ffffff', '#ffcf4d', '#a5e06c', '#ff8fb3'].includes(t.ink), back = light ? '#2b2230' : '#ffffff'; g.font = font(t.font, px); g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round';
  if (t.style === 'label') { g.fillStyle = back; round(g, 0, 0, c.width, h, 26); g.fill(); }
  if (t.style === 'bubble') { g.fillStyle = back; round(g, 0, 0, c.width, h, Math.min(70, h / 2)); g.fill(); const x = c.width * 0.3; g.beginPath(); g.moveTo(x, h - 6); g.quadraticCurveTo(x + 4, h + 26, x - 26, c.height); g.quadraticCurveTo(x + 40, h + 34, x + 62, h - 6); g.fill(); }
  l.forEach((s, i) => { const y = pad * 0.7 + (i + 0.5) * LINE; if (t.style === 'edge') { g.strokeStyle = back; g.lineWidth = 24; g.strokeText(s, c.width / 2, y); } g.fillStyle = t.ink; if (t.style === 'plain') { g.shadowColor = '#0007'; g.shadowBlur = 14; g.shadowOffsetY = 3; } g.fillText(s, c.width / 2, y); }); c.lines = l.length; return c;
}
const keyOf = (t) => (t.k === 'word' ? JSON.stringify([t.v, t.font, t.style, t.ink]) : t.src);
export const artOf = (t) => arts.get(keyOf(t));
export async function prepare(l) { await Promise.all(l.map(async (t) => { const k = keyOf(t); if (arts.has(k)) return; if (t.k === 'word') { arts.set(k, words(t)); return; } const i = await load(t.src); if (i) arts.set(k, tight(i)); })); if (arts.size > 80) { const used = new Set(l.map(keyOf)); for (const k of arts.keys()) if (!used.has(k)) arts.delete(k); } }
// How big something is, in thousandths of the picture's width.
export function dims(t) { const a = artOf(t); if (!a) return [0, 0]; const h = (t.k === 'word' ? 0.085 * (a.height / LINE) : BASE[t.k]) * 10 * t.size; return [(h * a.width) / a.height, h]; }
function thing(g, t, u) {
  const a = artOf(t); if (!a) return; const [w, h] = dims(t).map((n) => n * u); g.save(); g.translate(t.x * u, t.y * u); g.rotate((t.turn * Math.PI) / 180);
  // A soft shadow under its feet, and a little all around, so it looks like it is standing there.
  if (t.k === 'fig' && t.shade) { const s = g.createRadialGradient(0, 0, 0, 0, 0, 1); s.addColorStop(0, '#0000007a'); s.addColorStop(0.55, '#00000038'); s.addColorStop(1, '#0000'); g.save(); g.translate(0, h / 2 - h * 0.018); g.scale(w * 0.56, h * 0.06); g.fillStyle = s; g.beginPath(); g.arc(0, 0, 1, 0, 7); g.fill(); g.restore(); }
  if (t.k !== 'word' && (t.k !== 'fig' || t.shade)) { g.shadowColor = '#0005'; g.shadowBlur = 14 * u; g.shadowOffsetY = 5 * u; } g.scale(t.flip ? -1 : 1, 1); g.drawImage(a, -w / 2, -h / 2, w, h); g.restore();
}

/* ---- photos and filters ---- */
// A shot is { c, w, h, z, px, py }: the picture (or the camera), how far it is zoomed in, and where it was moved to.
export function shot(g, s, { x, y, w, h }) { const k = Math.max(w / s.w, h / s.h) * s.z, a = s.w * k, b = s.h * k, cx = x + w / 2 + (s.px * (a - w)) / 2, cy = y + h / 2 + (s.py * (b - h)) / 2; g.save(); g.translate(cx, cy); if (s.flip) g.scale(-1, 1); g.drawImage(s.c, -a / 2, -b / 2, a, b); g.restore(); }
const wash = (g, mode, color, alpha, W, H) => { g.globalCompositeOperation = mode; g.globalAlpha = alpha; g.fillStyle = color; g.fillRect(0, 0, W, H); };
export function tint(g, key, W, H) {
  if (!key) return; g.save(); g.setTransform(1, 0, 0, 1, 0, 0);
  if (key === 'bright') { wash(g, 'soft-light', '#fff', 0.42, W, H); wash(g, 'screen', '#fff4e8', 0.07, W, H); }
  if (key === 'warm') { wash(g, 'soft-light', '#ff9a3d', 0.42, W, H); wash(g, 'multiply', '#fff0d8', 0.6, W, H); }
  if (key === 'cool') { wash(g, 'soft-light', '#4d8dff', 0.4, W, H); wash(g, 'screen', '#cfe4ff', 0.08, W, H); }
  if (key === 'film') { wash(g, 'multiply', '#ffeccd', 0.75, W, H); wash(g, 'lighten', '#39304a', 0.85, W, H); wash(g, 'saturation', '#a08c78', 0.3, W, H); }
  if (key === 'bw') { wash(g, 'saturation', '#808080', 1, W, H); wash(g, 'soft-light', '#fff', 0.12, W, H); }
  if (key === 'dream') { const s = scratch('soft', Math.max(8, Math.round(W / 18)), Math.max(8, Math.round(H / 18))), q = s.getContext('2d'); q.imageSmoothingQuality = 'high'; q.drawImage(g.canvas, 0, 0, s.width, s.height); g.globalCompositeOperation = 'screen'; g.globalAlpha = 0.36; g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'high'; g.drawImage(s, 0, 0, W, H); wash(g, 'soft-light', '#ff9fd6', 0.4, W, H); }
  g.restore();
}
function paper(g, o, p, i) {
  const f = FRAMES[o.frame] || FRAMES.white, { W, H } = p; g.fillStyle = (o.frame ? f : FRAMES.white)[1]; g.fillRect(0, 0, W, H); if (i) tile(g, i, 0, 0, W, H, W > 900 ? 216 : 180);
  if (o.frame === 'film') { g.fillStyle = '#f3eee6'; const strip = p.cells.length > 1; if (strip) for (let y = 34; y < H - 40; y += 66) for (const x of [22, W - 56]) { round(g, x, y, 34, 40, 8); g.fill(); } else for (let x = 30; x < W - 40; x += 74) for (const y of [32, H - 74]) { round(g, x, y, 42, 42, 9); g.fill(); } }
}
const EMPTY = COLORS.c1;
// The whole picture. `W` is how wide to make it, `shots` has one entry per photo, or nothing where one is missing.
export async function compose(o, shots, things, W, { out = null } = {}) {
  await prepare(things); const p = plan(o), k = W / p.W, w = Math.round(p.W * k), h = Math.round(p.H * k), framed = !!o.frame || p.cells.length > 1, c = out || document.createElement('canvas'), pattern = WALLS[o.frame] ? await load(img(o.frame)) : null;
  // Nothing below waits for anything, so the preview and the finished picture never draw over each other.
  const l = framed ? scratch('layer', w, h) : c; if (c.width !== w || c.height !== h) { c.width = w; c.height = h; } const g = l.getContext('2d'); g.setTransform(1, 0, 0, 1, 0, 0); g.imageSmoothingQuality = 'high'; if (!framed) g.clearRect(0, 0, w, h); g.setTransform(k, 0, 0, k, 0, 0);
  p.cells.forEach((q, i) => { g.save(); round(g, q.x, q.y, q.w, q.h, q.r); g.clip(); if (shots[i]) shot(g, shots[i], q); else { const s = g.createLinearGradient(q.x, q.y, q.x + q.w * 0.5, q.y + q.h); s.addColorStop(0, EMPTY[1]); s.addColorStop(1, EMPTY[2]); g.fillStyle = s; g.fillRect(q.x, q.y, q.w, q.h); } g.restore(); });
  for (const t of things) thing(g, t, p.W / 1000);
  if (!framed) { tint(g, o.filter, w, h); return c; }
  if (o.filter) { const m = scratch('mask', w, h); m.getContext('2d').drawImage(l, 0, 0); tint(g, o.filter, w, h); g.save(); g.setTransform(1, 0, 0, 1, 0, 0); g.globalCompositeOperation = 'destination-in'; g.drawImage(m, 0, 0); g.restore(); }
  const z = c.getContext('2d'); z.setTransform(k, 0, 0, k, 0, 0); z.imageSmoothingQuality = 'high'; paper(z, o, p, pattern); z.setTransform(1, 0, 0, 1, 0, 0); z.drawImage(l, 0, 0); return c;
}
// One photo spot by itself, for the camera: what the lens sees with the figures already in it.
export function live(c, o, s, things, cell) { const p = plan(o), q = p.cells[cell], k = c.width / q.w, g = c.getContext('2d'); g.setTransform(k, 0, 0, k, -q.x * k, -q.y * k); shot(g, s, q); for (const t of things) thing(g, t, p.W / 1000); tint(g, o.filter, c.width, c.height); }
