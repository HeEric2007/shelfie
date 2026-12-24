// Draws share pictures on a canvas: a room, or figures on shelves, cards or as stickers. Everything happens on this phone.
import { BASE, DARK, DECOR, DEEP, NAP, ROW, SHELVES, SIGNS, TIMES, UNDER, high, img, light, napY, shining, stands, tall, wide } from './look.js';

export const SIZES = { story: ['Story', 1080, 1920], post: ['Post', 1080, 1350], square: ['Square', 1080, 1080] };
export const COLORS = { c1: ['Peach', '#ffd9c7', '#ff9fb2'], c2: ['Blush', '#fff0f4', '#ffc2d4'], c3: ['Mint', '#e6f9ec', '#9fdcc0'], c4: ['Sky', '#e4f2ff', '#a5c9ff'], c5: ['Lilac', '#f3eaff', '#c3a8f5'], c6: ['Butter', '#fff8dc', '#ffd97a'], c7: ['Sunset', '#ffb36b', '#e0609a'], c8: ['Dusk', '#6f63c9', '#2b2658'], c9: ['Forest', '#4f8a63', '#17301f'], c10: ['Night', '#232a55', '#0b0d1f'], c11: ['White', '#ffffff', '#f2eee9'], c12: ['Black', '#26242c', '#0d0c10'] };
export const FONTS = { round: ['Rounded', "ui-rounded,'SF Pro Rounded',Nunito,'Arial Rounded MT Bold',sans-serif", 800], bold: ['Bold', "system-ui,-apple-system,'Helvetica Neue',Arial,sans-serif", 850], serif: ['Serif', "ui-serif,'New York',Georgia,serif", 700], hand: ['Handwritten', "'Bradley Hand','Chalkboard SE','Comic Sans MS','Segoe Print',cursive", 700], type: ['Typewriter', "'American Typewriter','Courier New',ui-monospace,monospace", 700] };
const GHOST = 'data:image/svg+xml,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="180" height="240" viewBox="-16.500 -30 91 122"><g fill="#8a8f9c"><circle cx="29" cy="25" r="23"/><path d="M10 92c-4-28 4-46 19-46s23 18 19 46z"/></g></svg>');
const loaded = new Map();
export const load = (src) => { if (!loaded.has(src)) loaded.set(src, new Promise((ok) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => { loaded.delete(src); ok(null); }; i.src = src; })); return loaded.get(src); };
export const forget = (src) => loaded.delete(src); // for a photo that is no longer used, so it doesn't stay in memory
export const canvas = (w, h) => { const c = document.createElement('canvas'); c.width = Math.round(w); c.height = Math.round(h); return c; };
export function tile(g, i, x, y, w, h, size) { g.save(); g.beginPath(); g.rect(x, y, w, h); g.clip(); const th = (size * i.naturalHeight) / i.naturalWidth; for (let b = y; b < y + h; b += th) for (let a = x; a < x + w; a += size) g.drawImage(i, a, b, size + 0.8, th + 0.8); g.restore(); }
export function cover(g, i, x, y, w, h) { const k = Math.max(w / i.naturalWidth, h / i.naturalHeight), a = w / k, b = h / k; g.drawImage(i, (i.naturalWidth - a) / 2, (i.naturalHeight - b) / 2, a, b, x, y, w, h); }
const fit = (g, i, x, y, w, h, low) => { const k = Math.min(w / i.naturalWidth, h / i.naturalHeight), a = i.naturalWidth * k, b = i.naturalHeight * k; g.drawImage(i, x + (w - a) / 2, low ? y + h - b : y + (h - b) / 2, a, b); };
export const round = (g, x, y, w, h, r) => { g.beginPath(); g.roundRect(x, y, w, h, r); };
// Some official pictures come on a round backdrop, which would make a plain disc instead of a shadow.
function disc(c) { const g = c.getContext('2d', { willReadFrequently: true }), w = c.width, h = c.height, d = g.getImageData(0, 0, w, h).data, on = (x, y) => d[(Math.round(y) * w + Math.round(x)) * 4 + 3] > 128; let a = w, b = 0, t = h, e = 0; for (let y = 0; y < h; y += 2) for (let x = 0; x < w; x += 2) if (on(x, y)) { a = Math.min(a, x); b = Math.max(b, x); t = Math.min(t, y); e = Math.max(e, y); } const X = (a + b) / 2, Y = (t + e) / 2, q = ((b - a) / 2) * 0.66; return Math.abs((b - a) / (e - t) - 1) < 0.08 && [[-1, -1], [1, -1], [-1, 1], [1, 1]].every(([i, j]) => on(X + i * q, Y + j * q)); }
export const font = (key, px) => `${FONTS[key][2]} ${px}px ${FONTS[key][1]}`;
// Breaks text over lines, and long words where they must.
export function wrap(g, text, width) {
  const out = []; let line = '';
  for (let w of text.split(' ')) { if (g.measureText(line ? `${line} ${w}` : w).width <= width) { line = line ? `${line} ${w}` : w; continue; } if (line) out.push(line); line = ''; while (g.measureText(w).width > width && w.length > 1) { let n = w.length - 1; while (n > 1 && g.measureText(w.slice(0, n)).width > width) n--; out.push(w.slice(0, n)); w = w.slice(n); } line = w; }
  return line ? [...out, line] : out;
}

/* ---- a room ---- */
export async function room(r, picOf, W, faceOf = () => null) {
  const u = W / 1000, H = tall(r.rows) * u, c = canvas(W, H), g = c.getContext('2d'), L = 25 * u, wideShelf = W - 2 * L, pics = await Promise.all(r.things.map((t) => (t.k === 'sign' ? null : t.k === 'fig' ? picOf(t.v) ? load(picOf(t.v)).then((i) => i || load(GHOST)) : load(GHOST) : load(t.k === 'dec' ? img(t.v) : t.k === 'pack' ? `img/stickers/${t.v}.svg` : t.v))));
  const [wall, floor, string] = await Promise.all([load(img(r.wall)), load(img(r.floor)), r.lights ? load(img(r.lights)) : null]), [, a, b] = SHELVES[r.shelf], [, shade, deep] = TIMES[r.time];
  g.imageSmoothingQuality = 'high'; g.fillStyle = UNDER[r.wall]; g.fillRect(0, 0, W, H); if (wall) tile(g, wall, 0, 0, W, H, 200 * u);
  const top = H - DEEP * u; g.fillStyle = UNDER[r.floor]; g.fillRect(0, top, W, H - top); if (floor) tile(g, floor, 0, top, W, H - top, 400 * u);
  const fade = g.createLinearGradient(0, top, 0, top + 50 * u); fade.addColorStop(0, '#0002'); fade.addColorStop(1, '#0000'); g.fillStyle = fade; g.fillRect(0, top, W, 50 * u); g.fillStyle = '#ffffffd9'; g.fillRect(0, top - 14 * u, W, 14 * u);
  const strings = () => { if (string) for (let n = 1; n <= r.rows; n++) { g.save(); g.beginPath(); const y = (n * ROW + 7) * u; g.rect(L, y, wideShelf, 108 * u); g.clip(); for (let x = L; x < W - L; x += 360 * u) g.drawImage(string, x, y, 360 * u, 108 * u); g.restore(); } };
  for (let n = 1; n <= r.rows; n++) { const y = (n * ROW - BASE) * u; g.save(); g.shadowColor = '#0004'; g.shadowBlur = 26 * u; g.shadowOffsetY = 14 * u; g.fillStyle = b; round(g, L, y + 4 * u, wideShelf, 29 * u, 5 * u); g.fill(); g.restore(); g.fillStyle = a; round(g, L, y, wideShelf, 22 * u, 5 * u); g.fill(); }
  if (!shade || r.dark) strings();
  r.things.forEach((t, n) => {
    const w = wide(t) * 10 * u, i = pics[n]; if (!i && t.k !== 'sign') return; g.save(); g.translate(t.x * u, t.y * u); g.rotate((t.turn * Math.PI) / 180);
    if (t.k === 'sign') sign(g, t, w); else { const h = t.k === 'fig' ? (w * 4) / 3 : (w * i.naturalHeight) / i.naturalWidth; g.scale(t.flip ? -1 : 1, 1); if (t.k !== 'dec') { g.shadowColor = '#0004'; g.shadowBlur = 8 * u; g.shadowOffsetY = 4 * u; } if (t.k === 'fig') fit(g, i, -w / 2, -h, w, h); else g.drawImage(i, -w / 2, stands(t) ? -h : -h / 2, w, h); }
    g.restore();
  });
  if (r.dark) await night(g, r, W, H, u, pics, strings, faceOf); else if (shade) {
    g.save(); g.globalCompositeOperation = 'multiply'; g.globalAlpha = deep; g.fillStyle = shade; g.fillRect(0, 0, W, H); g.restore(); strings();
    g.save(); g.globalCompositeOperation = 'screen'; for (const t of r.things) { const col = light(t), own = t.k === 'fig'; if (!col || own && r.time !== 'night') continue; const w = wide(t) * 10 * u, q = (own ? w * 1.35 : Math.max(260 * u, w * 2.6)) / 2, x = t.x * u, y = t.y * u - (stands(t) ? w * high(t) * (own ? 0.45 : 0.62) : 0), s = g.createRadialGradient(x, y, 0, x, y, q); s.addColorStop(0, col); s.addColorStop(1, `${col}00`); g.globalAlpha = own ? 0.5 : 0.6; g.fillStyle = s; g.fillRect(x - q, y - q, 2 * q, 2 * q); } g.restore();
  }
  return c;
}
// The same darkness as in the room itself: one layer of it with pools of light, then the Smiski again in green.
const see = (hex, a) => hex + Math.round(a * 255).toString(16).padStart(2, '0');
const mix = (hex, k) => '#' + [1, 3, 5].map((i) => Math.round(parseInt(hex.slice(i, i + 2), 16) * k + 255 * (1 - k)).toString(16).padStart(2, '0')).join('');
async function night(g, r, W, H, u, pics, strings, faceOf) {
  const l = shining(r), dark = canvas(W, H), d = dark.getContext('2d'); d.fillStyle = DARK; d.fillRect(0, 0, W, H);
  const pool = (z, x, y, q, stops, a) => { const s = z.createRadialGradient(x, y, 0, x, y, q); for (const [at, c] of stops) s.addColorStop(at, c); z.globalAlpha = a; z.fillStyle = s; z.fillRect(x - q, y - q, 2 * q, 2 * q); z.globalAlpha = 1; };
  if (r.lights) for (let n = 1; n <= r.rows; n++) { const y = (n * ROW - 70) * u, s = d.createLinearGradient(0, y, 0, y + 260 * u); s.addColorStop(0, '#ffdca000'); s.addColorStop(0.45, '#ffdca0b0'); s.addColorStop(1, '#ffdca000'); d.fillStyle = s; d.fillRect(0, y, W, 260 * u); }
  for (const o of l) pool(d, o.x * u, o.y * u, (o.w * u) / 2, [[0, mix(o.c, 0.7)], [0.45, see(o.c, 0.45)], [1, see(o.c, 0)]], o.a);
  const nap = l.find((o) => o.nap) && await load(img('nightlight')); g.save(); g.globalCompositeOperation = 'multiply'; g.drawImage(dark, 0, 0); g.restore(); strings();
  if (nap) { const w = NAP.w * 10 * u, h = (w * nap.naturalHeight) / nap.naturalWidth; g.drawImage(nap, NAP.x * u - w / 2, napY(r) * u - h / 2, w, h); }
  g.save(); g.globalCompositeOperation = 'screen'; for (const o of l) if (!o.fig) pool(g, o.x * u, o.y * u, o.w * 0.3 * u, [[0, o.c], [1, see(o.c, 0)]], 0.6); g.restore();
  r.things.forEach((t, i) => {
    if (t.k !== 'fig' || !pics[i]) return; const w = wide(t) * 10 * u, h = (w * 4) / 3; g.save(); g.translate(t.x * u, t.y * u);
    if (t.v.startsWith('sm-')) { if (!picOfReal(pics[i])) { g.restore(); return; } g.rotate((t.turn * Math.PI) / 180); g.scale(t.flip ? -1 : 1, 1); const c = canvas(w, h), z = c.getContext('2d'); z.imageSmoothingQuality = 'high'; fit(z, pics[i], 0, 0, c.width, c.height); const s = z.createLinearGradient(0, 0, 0, c.height); s.addColorStop(0, '#b9ff83'); s.addColorStop(1, '#8cf55f'); z.globalCompositeOperation = 'multiply'; z.fillStyle = s; z.fillRect(0, 0, c.width, c.height); z.globalCompositeOperation = 'destination-in'; fit(z, pics[i], 0, 0, c.width, c.height); g.shadowColor = '#63ff4acc'; g.shadowBlur = 34 * u; g.drawImage(c, -w / 2, -h, w, h); g.shadowBlur = 10 * u; g.shadowColor = '#a8ff7d'; g.drawImage(c, -w / 2, -h, w, h); }
    else { const [x, y, q] = faceOf(t.v) || [0.5, 0.3, 0.8]; g.fillStyle = '#cfd6ff'; g.globalAlpha = 0.75; g.textBaseline = 'alphabetic'; g.textAlign = 'left'; let a = (t.flip ? -1 : 1) * w * (x - 0.5 + q * 0.3), b = -h * (1 - y) - w * q * 0.34; for (const k of [1, 0.76, 0.56]) { g.font = `800 ${w * 0.2 * k}px ${FONTS.round[1]}`; g.fillText('z', a, b); a += w * 0.1 * k; b -= w * 0.09; } }
    g.restore();
  });
}
const picOfReal = (i) => !i.src.startsWith('data:image/svg'); // not the outline that stands in for a missing picture
function sign(g, t, w) {
  const px = w * 0.17, [, back, ink] = SIGNS[t.c]; g.font = `750 ${px}px ${FONTS.bold[1]}`; g.textAlign = 'center'; g.textBaseline = 'middle'; const l = wrap(g, t.v, w - px * 1.4), h = l.length * px * 1.15 + px * 1.1;
  if (back) { g.save(); g.shadowColor = '#0003'; g.shadowBlur = px * 0.3; g.shadowOffsetY = px * 0.1; g.fillStyle = back; round(g, -w / 2, -h / 2, w, h, px * (t.c === 1 ? 0.1 : 0.4)); g.fill(); g.restore(); if (t.c !== 1) { g.strokeStyle = t.c ? '#a87848' : '#a87443'; g.lineWidth = px * 0.17; round(g, -w / 2 + px * 0.09, -h / 2 + px * 0.09, w - px * 0.18, h - px * 0.18, px * 0.32); g.stroke(); } }
  l.forEach((s, i) => { const y = (i - (l.length - 1) / 2) * px * 1.15; if (back) { g.fillStyle = ink; g.fillText(s, 0, y); return; } for (const q of [1, 0.6, 0.3]) { g.shadowColor = ink; g.shadowBlur = px * q; g.fillStyle = '#fff'; g.fillText(s, 0, y); } });
}

/* ---- the card ---- */
// o: size, back, layout, shelf, frame, title, sub, foot, font, ink, names, mark. list: [{ src, name, gone }] or a finished room picture.
export async function card(o, { list = [], scene = null, photo = '' }) {
  const [, W, H] = SIZES[o.size], c = canvas(W, H), g = c.getContext('2d', { willReadFrequently: true }); g.imageSmoothingQuality = 'high';
  const polaroid = o.frame === 'polaroid', edge = o.frame ? 44 : 0, foot = polaroid ? 190 : edge, X = edge, Y = edge, BW = W - 2 * edge, BH = H - edge - foot;
  if (o.frame) { g.fillStyle = '#fffdf9'; g.fillRect(0, 0, W, H); }
  g.save(); if (o.frame) { round(g, X, Y, BW, BH, polaroid ? 6 : 34); g.clip(); }
  if (o.back === 'photo' && photo) { const i = await load(photo); if (i) cover(g, i, X, Y, BW, BH); g.fillStyle = '#0002'; g.fillRect(X, Y, BW, BH); } else if (COLORS[o.back]) { const [, a, b] = COLORS[o.back], s = g.createLinearGradient(X, Y, X + BW * 0.5, Y + BH); s.addColorStop(0, a); s.addColorStop(1, b); g.fillStyle = s; g.fillRect(X, Y, BW, BH); } else if (o.back.startsWith('w')) { g.fillStyle = UNDER[o.back]; g.fillRect(X, Y, BW, BH); const i = await load(img(o.back)); if (i) tile(g, i, X, Y, BW, BH, 216); } else { const i = await load(`img/banners/${o.back}.svg`); g.fillStyle = '#ccc'; g.fillRect(X, Y, BW, BH); if (i) cover(g, i, X, Y, BW, BH); }
  // Dark letters on a light background, and the other way around.
  let ink = o.ink; const d = g.getImageData(X + 40, Y + 40, BW - 80, 220).data; let sum = 0, n = 0; for (let i = 0; i < d.length; i += 4 * 97) { sum += 0.3 * d[i] + 0.59 * d[i + 1] + 0.11 * d[i + 2]; n++; } const dark = sum / n < 150; if (!ink) ink = dark ? '#ffffff' : '#3a2430';
  const write = (text, x, y, px, max, key = o.font, tone = ink, lines = 2) => { if (!text) return 0; let l; do { g.font = font(key, px); l = wrap(g, text, max); px -= 4; } while (l.length > lines && px > 26); px += 4; g.textAlign = 'center'; g.textBaseline = 'top'; g.fillStyle = tone; g.save(); if (tone.toLowerCase() === '#ffffff') { g.shadowColor = '#0006'; g.shadowBlur = 14; } l.slice(0, lines).forEach((s, i) => g.fillText(s, x, y + i * px * 1.12)); g.restore(); return Math.min(lines, l.length) * px * 1.12; };
  const pad = 64, tight = o.size === 'square'; let y = Y + (o.size === 'story' ? 150 : tight ? 52 : 74); // stories keep the very top free for Instagram's own buttons
  const under = polaroid; if (!under) { const h = write(o.title, W / 2, y, tight ? 78 : 92, BW - 2 * pad); y += h ? h + 10 : 0; } const s = write(o.sub, W / 2, y, 40, BW - 2 * pad, o.font, ink, 1); y += s ? s + (tight ? 22 : 34) : 14;
  const end = Y + BH - (o.size === 'story' ? 150 : 40) - (o.foot || o.mark ? 62 : 0), area = [X + pad, y, BW - 2 * pad, end - y];
  if (scene) { const k = Math.min(area[2] / scene.width, area[3] / scene.height), w = scene.width * k, h = scene.height * k, x = W / 2 - w / 2, t = area[1] + (area[3] - h) / 2; g.save(); g.shadowColor = '#0005'; g.shadowBlur = 40; g.shadowOffsetY = 14; g.fillStyle = '#fff'; round(g, x, t, w, h, 34); g.fill(); g.restore(); g.save(); round(g, x, t, w, h, 34); g.clip(); g.drawImage(scene, x, t, w, h); g.restore(); }
  else await figures(g, o, list, area, ink);
  const line = [o.foot, o.mark ? 'Made with Shelfie' : ''].filter(Boolean).join('  ·  '); if (line) write(line, W / 2, end + 18, 32, BW - 2 * pad, 'round', ink, 1);
  g.restore(); if (under) write(o.title, W / 2, H - foot + 44, 76, W - 160, o.font, o.ink && o.ink !== '#ffffff' ? o.ink : '#3a2430', 1);
  return c;
}
async function figures(g, o, list, [X, Y, W, H], ink) {
  if (!list.length) return; const n = list.length, text = o.names ? 0.24 : 0, ratio = { shelf: 1.36, cards: 1.34, cut: 1.36 }[o.layout] + text; let best = [0, 1];
  for (let c = 1; c <= Math.min(7, n); c++) { const cell = Math.min(W / c, H / Math.ceil(n / c) / ratio); if (cell > best[0] + 1) best = [cell, c]; }
  const ghost = await load(GHOST), [cell, cols] = best, rows = Math.ceil(n / cols), tall2 = cell * ratio, y0 = Y + Math.max(0, (H - rows * tall2) / 2), pics = await Promise.all(list.map((f) => (f.src ? load(f.src).then((i) => i || load(GHOST)) : load(GHOST)))), [, a, b] = SHELVES[o.shelf];
  for (let r = 0; r < rows; r++) {
    const row = list.slice(r * cols, r * cols + cols), x0 = X + (W - row.length * cell) / 2, y = y0 + r * tall2, bottom = y + tall2 - text * cell - cell * 0.07;
    if (o.layout === 'shelf') { const w = Math.min(W, cols * cell + 20), x = X + (W - w) / 2; g.save(); g.shadowColor = '#0004'; g.shadowBlur = 18; g.shadowOffsetY = 10; g.fillStyle = b; round(g, x, bottom + cell * 0.012, w, cell * 0.066, 5); g.fill(); g.restore(); g.fillStyle = a; round(g, x, bottom, w, cell * 0.05, 5); g.fill(); }
    row.forEach((f, k) => {
      const i = pics[r * cols + k], x = x0 + k * cell; if (!i) return; let art = i; const w = cell * 0.86, h = (w * 4) / 3;
      if (f.gone || o.layout === 'cut') { const q = canvas(w, h), z = q.getContext('2d'); z.imageSmoothingQuality = 'high'; fit(z, i, 0, 0, q.width, q.height); if (f.gone && ghost && disc(q)) { z.clearRect(0, 0, q.width, q.height); fit(z, ghost, 0, 0, q.width, q.height); } if (f.gone) { z.globalCompositeOperation = 'source-in'; z.fillStyle = o.layout === 'cards' ? '#d8d3dc' : '#0000003d'; z.fillRect(0, 0, q.width, q.height); } art = q; art.naturalWidth = q.width; art.naturalHeight = q.height; }
      if (o.layout === 'cards') { g.save(); g.shadowColor = '#0003'; g.shadowBlur = 18; g.shadowOffsetY = 6; g.fillStyle = '#fffdf9'; round(g, x + cell * 0.04, y + cell * 0.04, cell * 0.92, tall2 - cell * 0.08, cell * 0.1); g.fill(); g.restore(); fit(g, art, x + cell * 0.12, y + cell * 0.1, cell * 0.76, cell * 1.1); }
      else if (o.layout === 'cut') {
        g.save(); g.translate(x + cell / 2, y + cell * 0.66); g.rotate((((r * 7 + k * 5) % 5) - 2) * 0.035);
        if (!f.gone) { const q = canvas(w + 24, h + 24), z = q.getContext('2d'), m = canvas(w, h), p = m.getContext('2d'); p.drawImage(art, 0, 0); p.globalCompositeOperation = 'source-in'; p.fillStyle = '#fff'; p.fillRect(0, 0, m.width, m.height); for (let e = 0; e < 24; e++) z.drawImage(m, 12 + Math.cos((e * Math.PI) / 12) * 9, 12 + Math.sin((e * Math.PI) / 12) * 9); g.shadowColor = '#0005'; g.shadowBlur = 14; g.shadowOffsetY = 5; g.drawImage(q, -w / 2 - 12, -h / 2 - 12); g.shadowColor = '#0000'; }
        g.drawImage(art, -w / 2, -h / 2); g.restore();
      } else { g.save(); if (!f.gone) { g.shadowColor = '#0003'; g.shadowBlur = 10; g.shadowOffsetY = 4; } fit(g, art, x + cell * 0.07, bottom - h, w, h); g.restore(); }
      if (o.names) { const px = Math.max(17, cell * 0.088); g.font = `650 ${px}px ${FONTS.round[1]}`; g.textAlign = 'center'; g.textBaseline = 'top'; g.fillStyle = o.layout === 'cards' ? '#3a2430' : ink; wrap(g, f.name, cell * 0.86).slice(0, 2).forEach((s, q) => g.fillText(s, x + cell / 2, y + tall2 - text * cell + cell * (o.layout === 'cards' ? -0.09 : 0.035) + q * px * 1.08)); }
    });
  }
}
export async function stick(g, l, W) { for (const s of l) { const i = await load(`img/stickers/${s.v}.svg`); if (!i) continue; const w = (W * 0.17 * s.size) / 100; g.save(); g.translate((s.x * W) / 1000, (s.y * W) / 1000); g.rotate((s.turn * Math.PI) / 180); g.shadowColor = '#0004'; g.shadowBlur = 10; g.shadowOffsetY = 4; g.drawImage(i, -w / 2, -w / 2, w, w); g.restore(); } }
