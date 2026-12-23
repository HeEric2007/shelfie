// Turns a photo into a sticker: a plain background is cut away, a white edge goes around it, and it is made small.
// Drawing it again also drops everything hidden in the photo, like where it was taken.
export const PACK = Object.fromEntries(['Heart', 'Star', 'Sparkles', 'Flower', 'Cloud', 'Moon', 'Bow', 'Strawberry', 'Mushroom', 'Rainbow', 'Crown', 'So cute!', 'Wow!', 'Cat', 'Butterfly', 'Cake'].map((n, i) => [`s${i + 1}`, n]));
const SIDE = 300, EDGE = 7, FIT = 60000;
const canvas = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
const open = (file) => new Promise((ok, no) => { const u = URL.createObjectURL(file), i = new Image(); i.onload = () => { ok(i); URL.revokeObjectURL(u); }; i.onerror = () => { URL.revokeObjectURL(u); no(new Error('That photo could not be opened')); }; i.src = u; });
// Clears everything that can be reached from the edge without crossing a clear change in color. False if the background isn't plain enough.
function cut(c) {
  const w = c.width, h = c.height, g = c.getContext('2d', { willReadFrequently: true }), im = g.getImageData(0, 0, w, h), d = im.data, n = w * h;
  for (let i = 3; i < d.length; i += 4) if (d[i] < 200) return true; // it already has a see-through background
  const rim = []; for (let x = 0; x < w; x++) rim.push(x, (h - 1) * w + x); for (let y = 0; y < h; y++) rim.push(y * w, y * w + w - 1);
  const mid = [0, 1, 2].map((k) => { const v = rim.map((i) => d[i * 4 + k]).sort((a, b) => a - b); return v[v.length >> 1]; }), off = (i, p) => Math.hypot(d[i * 4] - p[0], d[i * 4 + 1] - p[1], d[i * 4 + 2] - p[2]);
  if (rim.filter((i) => off(i, mid) < 60).length < rim.length * 0.7) return false;
  const out = new Uint8Array(n), todo = []; for (const i of rim) if (!out[i] && off(i, mid) < 60) { out[i] = 1; todo.push(i); }
  while (todo.length) { const i = todo.pop(), x = i % w, here = [d[i * 4], d[i * 4 + 1], d[i * 4 + 2]]; for (const j of [x ? i - 1 : -1, x < w - 1 ? i + 1 : -1, i - w, i + w]) if (j >= 0 && j < n && !out[j] && off(j, mid) < 75 && off(j, here) < 22) { out[j] = 1; todo.push(j); } }
  const left = n - out.reduce((a, b) => a + b, 0); if (left < n * 0.04 || left > n * 0.96) return false;
  for (let i = 0; i < n; i++) if (out[i]) d[i * 4 + 3] = 0; g.putImageData(im, 0, 0); return true;
}
function bounds(c) { const w = c.width, h = c.height, d = c.getContext('2d').getImageData(0, 0, w, h).data; let a = w, b = h, x1 = 0, y1 = 0; for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (d[(y * w + x) * 4 + 3] > 40) { a = Math.min(a, x); b = Math.min(b, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); } return x1 >= a ? [a, b, x1 - a + 1, y1 - b + 1] : [0, 0, w, h]; }
function finish(img, shape, side) {
  const k = Math.min(1, 420 / Math.max(img.naturalWidth, img.naturalHeight)); let c = canvas(Math.max(1, Math.round(img.naturalWidth * k)), Math.max(1, Math.round(img.naturalHeight * k))); let g = c.getContext('2d', { willReadFrequently: true }); g.imageSmoothingQuality = 'high'; g.drawImage(img, 0, 0, c.width, c.height);
  let box; if (shape === 'cut') { if (!cut(c)) return null; box = bounds(c); } else { const s = Math.min(c.width, c.height); box = [(c.width - s) / 2, (c.height - s) / 2, s, s]; }
  const room = side - 2 * EDGE, z = room / Math.max(box[2], box[3]), w = Math.round(box[2] * z), h = Math.round(box[3] * z), art = canvas(w, h); g = art.getContext('2d'); g.imageSmoothingQuality = 'high';
  if (shape !== 'cut') { g.beginPath(); if (shape === 'round') g.arc(w / 2, h / 2, w / 2, 0, 7); else g.roundRect(0, 0, w, h, w * 0.14); g.clip(); } g.drawImage(c, ...box, 0, 0, w, h);
  // The white edge is the same shape, drawn all the way around underneath.
  const white = canvas(w, h), q = white.getContext('2d'); q.drawImage(art, 0, 0); q.globalCompositeOperation = 'source-in'; q.fillStyle = '#fff'; q.fillRect(0, 0, w, h);
  const out = canvas(w + 2 * EDGE, h + 2 * EDGE), o = out.getContext('2d'); for (let a = 0; a < 32; a++) o.drawImage(white, EDGE + Math.cos((a * Math.PI) / 16) * (EDGE - 1), EDGE + Math.sin((a * Math.PI) / 16) * (EDGE - 1)); o.drawImage(art, EDGE, EDGE); return out;
}
// iPhones can't write webp, so there it becomes a smaller png.
function pack(img, shape) { for (let side = SIDE; side >= 90; side = Math.round(side * 0.84)) { const c = finish(img, shape, side); if (!c) return null; for (const q of [0.86, 0.7]) { const s = c.toDataURL('image/webp', q); if (s.length <= FIT) return s; if (!s.startsWith('data:image/webp')) break; } } throw new Error('That photo is too detailed for a sticker. Try another one.'); }
export async function makeSticker(box, file, done) {
  const img = await open(file); let src = pack(img, 'cut'), shape = src ? 'cut' : 'round'; const can = !!src; src ??= pack(img, shape);
  box.innerHTML = `<div class="note" style="background:var(--field)"><div class="hero" style="height:170px"><img alt="Your sticker"></div>${can ? '' : '<p class="soft small">The background is too busy to cut out. On an iPhone, hold the subject in Photos, tap Share, save it, and pick that one here.</p>'}<div class="seg" role="group" aria-label="Shape">${[...(can ? [['cut', 'Cut out']] : []), ['round', 'Circle'], ['square', 'Square']].map(([k, n]) => `<button type="button" data-shape="${k}">${n}</button>`).join('')}</div><p class="err" role="alert"></p><button type="button" class="btn wide" data-stick>Stick it on</button></div>`;
  const show = () => { box.querySelector('.hero img').src = src; box.querySelectorAll('[data-shape]').forEach((b) => b.setAttribute('aria-pressed', b.dataset.shape === shape)); }; show();
  box.querySelectorAll('[data-shape]').forEach((b) => { b.onclick = () => { shape = b.dataset.shape; src = pack(img, shape); show(); }; });
  const b = box.querySelector('[data-stick]'); b.onclick = async () => { b.disabled = true; try { await done(src); } catch (e) { box.querySelector('.err').textContent = e.message; b.disabled = false; } };
}
