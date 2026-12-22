// Makes the pictures the app shows, for anything in the catalogue that has none yet:
//   docs/img/figs/<figure>.webp  the official picture without its plain background, at the same size and place as the rest
//   docs/img/sets/<set>.webp     Smiski: the official set artwork. Sonny Angel: the box (tools/boxes.json) and some figures, or a line-up.
// Run after build-catalog.mjs (needs `npm install`). Prints the figures whose face it could not find, so they can be looked at.
import { access, mkdir, readFile, writeFile } from 'node:fs/promises';
import sharp from 'sharp';
import * as ort from 'onnxruntime-node';

const catalog = JSON.parse(await readFile('docs/data/catalog.json', 'utf8')), boxes = JSON.parse(await readFile('tools/boxes.json', 'utf8'));
const exists = (f) => access(f).then(() => true, () => false);
async function download(url, tries = 3, wait = 25000) {
  try {
    const r = await fetch(url, { headers: { 'User-Agent': 'Mozilla/5.0' }, signal: AbortSignal.timeout(wait) });
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    return Buffer.from(await r.arrayBuffer());
  } catch (e) { if (tries <= 1) throw new Error(`${url}: ${e.message}`); await new Promise((ok) => setTimeout(ok, 1500)); return download(url, tries - 1, wait); }
}
/* ---- cutting out ----
   ISNet (rembg's isnet-general-use model, Apache 2.0) tells figure from backdrop. It is only used here, never in the app. */
const MODEL = 'node_modules/.cache/isnet-general-use.onnx', SIDE = 1024; let net;
async function matte(rgb, w, h) {
  if (!net) {
    if (!await exists(MODEL)) { console.log('Downloading the cut-out model (180 MB, once)'); await mkdir('node_modules/.cache', { recursive: true }); await writeFile(MODEL, await download('https://github.com/danielgatis/rembg/releases/download/v0.0.0/isnet-general-use.onnx', 2, 6e5)); }
    net = ort.InferenceSession.create(MODEL, { intraOpNumThreads: 4 });
  }
  const session = await net, pad = Math.round(Math.max(w, h) * 0.06), size = Math.max(w, h) + 2 * pad, left = (size - w) >> 1, top = (size - h) >> 1;
  const px = await sharp(rgb, { raw: { width: w, height: h, channels: 3 } }).extend({ left, right: size - w - left, top, bottom: size - h - top, background: '#fff' }).png().toBuffer().then((b) => sharp(b).resize(SIDE, SIDE).raw().toBuffer());
  const x = new Float32Array(3 * SIDE * SIDE); for (let i = 0; i < SIDE * SIDE; i++) for (let c = 0; c < 3; c++) x[c * SIDE * SIDE + i] = px[i * 3 + c] / 255 - 0.5;
  const out = (await session.run({ [session.inputNames[0]]: new ort.Tensor('float32', x, [1, 3, SIDE, SIDE]) }))[session.outputNames[0]].data; let lo = 1, hi = 0; for (const v of out) { if (v < lo) lo = v; if (v > hi) hi = v; }
  const g = Buffer.from(Uint8Array.from(out, (v) => Math.round((255 * (v - lo)) / (hi - lo)))), big = await sharp(g, { raw: { width: SIDE, height: SIDE, channels: 1 } }).resize(size, size).extractChannel(0).png().toBuffer();
  return sharp(big).extract({ left, top, width: w, height: h }).extractChannel(0).raw().toBuffer();
}
// Marks everything reachable from the edge through pixels where `open` is true.
function flood(open, w, h) {
  const out = new Uint8Array(w * h), todo = [], go = (i) => { if (open(i) && !out[i]) { out[i] = 1; todo.push(i); } };
  for (let x = 0; x < w; x++) { go(x); go((h - 1) * w + x); } for (let y = 0; y < h; y++) { go(y * w); go(y * w + w - 1); }
  while (todo.length) { const i = todo.pop(), x = i % w; if (x > 0) go(i - 1); if (x < w - 1) go(i + 1); if (i >= w) go(i - w); if (i < w * (h - 1)) go(i + w); }
  return out;
}
// The picture with only the figure left. `erase` takes a circle out first.
async function cut(buf, erase) {
  const { data: d, info: { width: w, height: h } } = await sharp(buf).rotate().resize(900, 900, { fit: 'inside', withoutEnlargement: true }).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  if (erase) { const [x0, y0, r] = [erase[0] * w, erase[1] * h, erase[2] * h * 1.07]; for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (Math.hypot(x - x0, y - y0) < r) d[(y * w + x) * 4 + 3] = 0; }
  const rgb = Buffer.alloc(w * h * 3); for (let i = 0; i < w * h; i++) { const a = d[i * 4 + 3] / 255; for (let c = 0; c < 3; c++) rgb[i * 3 + c] = Math.round(d[i * 4 + c] * a + 255 * (1 - a)); }
  const m = await matte(rgb, w, h), white = (i) => Math.min(rgb[i * 3], rgb[i * 3 + 1], rgb[i * 3 + 2]) > 246;
  if (erase) { // these are small and busy, so anything coloured counts too, and only the biggest piece stays
    const back = flood((i) => white(i) || d[i * 4 + 3] < 30, w, h); for (let i = 0; i < w * h; i++) if (!back[i]) m[i] = 255;
    const label = new Int32Array(w * h); let best = 0, most = 0, n = 0;
    for (let s = 0; s < w * h; s++) { if (label[s] || m[s] < 90) continue; const part = [s]; label[s] = ++n; for (let k = 0; k < part.length; k++) { const i = part[k], x = i % w; for (const j of [x > 0 ? i - 1 : -1, x < w - 1 ? i + 1 : -1, i - w, i + w]) if (j >= 0 && j < w * h && !label[j] && m[j] >= 90) { label[j] = n; part.push(j); } } if (part.length > most) { most = part.length; best = n; } }
    for (let i = 0; i < w * h; i++) if (label[i] !== best) m[i] = 0;
  }
  // The model sometimes fades dark or patterned clothes. On a white backdrop, anything clearly coloured or dark is figure.
  const low = (i) => Math.min(rgb[i * 3], rgb[i * 3 + 1], rgb[i * 3 + 2]), high = (i) => Math.max(rgb[i * 3], rgb[i * 3 + 1], rgb[i * 3 + 2]), bold = new Uint8Array(w * h); let rim = 0, plain = 0;
  for (let i = 0; i < w * h; i++) { if (i < w || i >= w * (h - 1) || i % w === 0 || i % w === w - 1) { rim++; plain += low(i) > 236; } bold[i] = high(i) - low(i) > 38 || high(i) < 120; }
  let lost = 0, area = 0;
  if (!erase && plain > rim * 0.94) for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) { const i = y * w + x; if (bold[i] && bold[i - 1] && bold[i + 1] && bold[i - w] && bold[i + w]) { area++; if (m[i] < 128) lost++; m[i] = 255; } }
  // It missed a real part of this one: take everything that isn't the white backdrop, or a grey shadow at the feet.
  if (lost > area * 0.01) {
    const back = flood((i) => low(i) > 243, w, h); let foot = 0; for (let i = 0; i < w * h; i++) if (bold[i]) foot = (i / w) | 0;
    for (let i = 0; i < w * h; i++) if (!back[i] && !(high(i) - low(i) < 18 && high(i) > 120 && (i / w) > foot - h * 0.08)) m[i] = 255;
  }
  // The model sometimes sees coloured insides, like ears, as holes. Only white holes are real ones.
  const out = flood((i) => m[i] < 128, w, h), gap = new Uint8Array(w * h);
  for (let s = 0; s < w * h; s++) { if (out[s] || gap[s] || !white(s) || m[s] > 200) continue; const part = [s]; gap[s] = 2; for (let n = 0; n < part.length; n++) { const i = part[n]; for (const j of [i - 1, i + 1, i - w, i + w]) if (j >= 0 && j < w * h && !gap[j] && !out[j] && white(j) && m[j] <= 200) { gap[j] = 2; part.push(j); } } const seen = part.reduce((a, i) => a + m[i], 0) / part.length; for (const i of part) gap[i] = part.length > 20 && seen < 110 ? 1 : 3; }
  const edge = (i) => { const x = i % w, y = (i / w) | 0; for (let q = -2; q <= 2; q++) for (let p = -2; p <= 2; p++) { const X = x + p, Y = y + q; if (X < 0 || Y < 0 || X >= w || Y >= h || out[Y * w + X] || gap[Y * w + X] === 1) return true; } return false; };
  for (let i = 0; i < w * h; i++) {
    const a = out[i] ? (m[i] < 40 ? 0 : m[i]) : edge(i) ? m[i] : 255, was = d[i * 4 + 3], k = Math.min(a, was) / 255;
    // Edge pixels are part figure, part white. Taking the white back out stops a pale outline on dark pages.
    if (k > 0.05 && k < 0.98) for (let c = 0; c < 3; c++) d[i * 4 + c] = Math.max(0, Math.min(255, Math.round((rgb[i * 3 + c] - 255 * (1 - k)) / k)));
    d[i * 4 + 3] = Math.round(k * 255);
  }
  return sharp(d, { raw: { width: w, height: h, channels: 4 } }).png().toBuffer();
}
const pool = async (list, n, f) => { const q = [...list]; await Promise.all(Array.from({ length: n }, async () => { while (q.length) await f(q.shift()); })); };

/* ---- same size, same place ----
   Every figure goes on a 360x480 canvas with its feet at the bottom and its eyes EYE above them, so shelves line up
   and a profile picture is the same crop for everyone. tools/faces.json says where the eyes are in each picture.
   New figures are measured here and added to it. */
const CW = 360, CH = 480, EYE = 258, APART = EYE / 5.31; // on a standing figure the eyes are 5.31 eye-distances above the feet
const faces = JSON.parse(await readFile('tools/faces.json', 'utf8'));
const trimmed = async (buf) => sharp(await sharp(buf).ensureAlpha().png().toBuffer()).trim({ background: { r: 0, g: 0, b: 0, alpha: 0 }, threshold: 30 }).raw().toBuffer({ resolveWithObject: true });
// Two dark ovals side by side with skin around them.
function findEyes(d, w, h) {
  const dark = new Uint8Array(w * h), skin = new Uint8Array(w * h);
  for (let i = 0; i < w * h; i++) { const [r, g, b, a] = d.subarray(i * 4, i * 4 + 4); if (a < 200) continue; dark[i] = Math.max(r, g, b) < 95 ? 1 : 0; skin[i] = r > 165 && r > g + 8 && g > b - 6 && g > 110 && r - b < 120 ? 1 : 0; }
  const seen = new Uint8Array(w * h), spots = [];
  for (let s = 0; s < w * h; s++) {
    if (!dark[s] || seen[s]) continue; const part = [s]; seen[s] = 1; let x0 = w, x1 = 0, y0 = h, y1 = 0, sx = 0, sy = 0;
    for (let n = 0; n < part.length; n++) { const i = part[n], x = i % w, y = (i / w) | 0; x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); sx += x; sy += y; for (const j of [x > 0 ? i - 1 : -1, x < w - 1 ? i + 1 : -1, i - w, i + w]) if (j >= 0 && j < w * h && dark[j] && !seen[j]) { seen[j] = 1; part.push(j); } }
    const A = part.length, bw = x1 - x0 + 1, bh = y1 - y0 + 1; if (A < 0.00012 * h * h || A > 0.012 * h * h || bh / bw < 0.6 || bh / bw > 3 || A / (bw * bh) < 0.45) continue;
    const p = Math.ceil(Math.max(bw, bh) * 0.45); let near = 0, ok = 0;
    for (let y = Math.max(0, y0 - p); y <= Math.min(h - 1, y1 + p); y++) for (let x = Math.max(0, x0 - p); x <= Math.min(w - 1, x1 + p); x++) if (x < x0 || x > x1 || y < y0 || y > y1) { near++; ok += skin[y * w + x]; }
    if (ok / near > 0.45) spots.push({ x: sx / A, y: sy / A, A, h: bh, s: ok / near });
  }
  let best = null;
  for (const p of spots) for (const q of spots) {
    if (p.x >= q.x) continue; const dist = Math.hypot(q.x - p.x, q.y - p.y), ratio = Math.max(p.A, q.A) / Math.min(p.A, q.A), tall = Math.max(p.h, q.h);
    if (Math.abs(q.y - p.y) > 0.45 * dist || ratio > 4 || dist < 1.4 * tall || dist > 7 * tall) continue;
    const score = p.s + q.s - 0.12 * ratio - (0.6 * Math.abs(q.y - p.y)) / dist; if (!best || score > best.score) best = { score, eyes: [p.x / w, p.y / h, q.x / w, q.y / h] };
  }
  return best?.eyes;
}
const blank = () => sharp({ create: { width: CW, height: CH, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } });
const save = (layers, file) => blank().composite(layers).webp({ quality: 84, alphaQuality: 90, effort: 6 }).toFile(file);
const near = (v) => Math.round(v * 1000) / 1000;
async function place(f, brand, file) {
  const src = await download(f.img);
  if (brand === 'smiski') { // a round badge, already the same shape for all of them
    const { data, info: { width: w, height: h } } = await trimmed(src), full = data.reduce((n, v, i) => n + (i % 4 === 3 && v > 128 ? 1 : 0), 0) / (w * h), k = Math.min(340 / w, 340 / h), b = await sharp(data, { raw: { width: w, height: h, channels: 4 } }).resize(Math.round(w * k), Math.round(h * k)).png().toBuffer();
    await save([{ input: b, left: Math.round((CW - w * k) / 2), top: CH - Math.round(h * k) }], file); f.face = [0.5, near(1 - (h * k) / 2 / CH), near((full > 0.65 ? Math.min(w, h) : Math.max(w, h) * 1.1) * k / CW)]; return true;
  }
  const bubble = faces[f.id]?.bubble;
  if (bubble) { // seen from behind, with the face in a bubble: figure on the left, bubble bigger on the right
    const { data: png, info: { width: w, height: h } } = await sharp(await sharp(src).flatten({ background: '#fff' }).png().toBuffer()).trim({ background: '#fff', threshold: 7 }).png().toBuffer({ resolveWithObject: true }), [bx, by, br] = [bubble[0] * w, bubble[1] * h, bubble[2] * h * 0.95], R = 88;
    const t = await trimmed(await cut(png, bubble)), k = Math.min(400 / t.info.height, 240 / t.info.width), bw = Math.round(t.info.width * k), bh = Math.round(t.info.height * k), round = Buffer.from(`<svg width="${2 * R}" height="${2 * R}"><circle cx="${R}" cy="${R}" r="${R - 1}" fill="#fff"/></svg>`);
    const x0 = Math.max(0, Math.round(bx - br)), y0 = Math.max(0, Math.round(by - br)), side = Math.min(Math.round(2 * br), w - x0, h - y0);
    const face = await sharp(await sharp(png).extract({ left: x0, top: y0, width: side, height: side }).png().toBuffer()).resize(2 * R, 2 * R).flatten({ background: '#fff' }).ensureAlpha().composite([{ input: round, blend: 'dest-in' }]).png().toBuffer();
    await save([{ input: await sharp(t.data, { raw: { width: t.info.width, height: t.info.height, channels: 4 } }).resize(bw, bh).png().toBuffer(), left: Math.max(0, Math.round(128 - bw / 2)), top: CH - bh }, { input: face, left: CW - 2 * R - 2, top: 2 }], file);
    f.face = [near((CW - R - 2) / CW), near((R + 2) / CH), near((2 * R) / CW)]; return true;
  }
  const { data: d, info: { width: w, height: h } } = await trimmed(await cut(src));
  const eyes = findEyes(d, w, h) || faces[f.id]?.eyes, at = faces[f.id] = { eyes }, whole = () => sharp(d, { raw: { width: w, height: h, channels: 4 } });
  let k = Math.min(300 / w, 400 / h), cx = w / 2, eye = null; // not measured: just fits
  if (at.eyes) {
    const [ax, ay, bx, by] = [at.eyes[0] * w, at.eyes[1] * h, at.eyes[2] * w, at.eyes[3] * h], apart = Math.hypot(bx - ax, by - ay), feet = h - (ay + by) / 2, stands = feet / apart > 4.5 && feet / apart < 6.4;
    eye = [(ax + bx) / 2, (ay + by) / 2, stands ? feet / 5.31 : apart]; k = stands ? EYE / feet : APART / apart; cx = stands ? eye[0] : w / 2;
  }
  k = Math.min(k, CW / w, CH / h); const W = Math.round(w * k), H = Math.round(h * k), left = Math.max(0, Math.min(CW - W, Math.round(CW / 2 - cx * k)));
  await save([{ input: await whole().resize(W, H).png().toBuffer(), left, top: CH - H }], file);
  f.face = eye ? [near((left + eye[0] * k) / CW), near((CH - H + eye[1] * k) / CH - (eye[2] * k * 0.28) / CH), near((eye[2] * k * 3.9) / CW)] : [0.5, 0.35, 0.6];
  return !!eye;
}
await mkdir('docs/img/figs', { recursive: true }); await mkdir('docs/img/sets', { recursive: true });
const figs = catalog.series.flatMap((s) => s.figs.filter((f) => f.img).map((f) => [f, s.brand])), before = new Map(JSON.parse(await readFile('tools/placed.json', 'utf8').catch(() => '[]'))); let made = 0; const odd = [];
await pool(figs.filter(([f]) => !process.env.ONLY || new RegExp(process.env.ONLY).test(f.id)), 1, async ([f, brand]) => {
  const file = `docs/img/figs/${f.id}.webp`; delete f.cut; delete f.plain;
  if (before.has(f.id) && !process.env.ONLY && await exists(file)) { f.face = before.get(f.id); return; }
  if (!await place(f, brand, file)) odd.push(f.id); made++;
});
await writeFile('tools/placed.json', JSON.stringify(figs.map(([f]) => [f.id, f.face]))); await writeFile('tools/faces.json', JSON.stringify(faces));

const W = 480, H = 270, SM = 'https://smiski.com/e/products/'; let art = null, sets = 0;
const figure = async (f) => sharp(await sharp(await readFile(`docs/img/figs/${f.id}.webp`)).png().toBuffer()).trim({ background: { r: 0, g: 0, b: 0, alpha: 0 }, threshold: 1 }).png().toBuffer();
for (const s of catalog.series) {
  const file = `docs/img/sets/${s.id}.webp`; if (await exists(file)) { s.pic = 1; continue; }
  if (s.brand === 'smiski') {
    // The product page links each set's page around its artwork.
    art ??= [...(await download(SM)).toString().matchAll(/<a[^>]+href="([^"]+)"[^>]*>\s*(?:<[^a][^>]*>\s*)*<img[^>]+src="([^"]+)"/g)].map((m) => [m[1].replace(/\/$/, ''), new URL(m[2], SM).href]);
    const hit = art.find(([page]) => page.endsWith(new URL(s.url).pathname.replace(/^\/e|\/$/g, ''))); if (!hit) { console.warn(`! no artwork for ${s.name}`); continue; }
    await sharp(await download(hit[1])).resize(W, H, { fit: 'inside', withoutEnlargement: true }).webp({ quality: 86 }).toFile(file);
  } else {
    const box = boxes[s.id] && await cut(await download(`${boxes[s.id]}?width=900`)), show = s.figs.filter((f) => f.img), n = Math.min(show.length, box ? 2 : 4), parts = [];
    for (let i = 0; i < n; i++) parts.push(await sharp(await figure(show[Math.floor((i * show.length) / n)])).resize(box ? 135 : Math.min(130, Math.floor(440 / n)), box ? 185 : 215, { fit: 'inside' }).png().toBuffer());
    if (box) parts.splice(1, 0, await sharp(box).resize(190, 250, { fit: 'inside' }).png().toBuffer());
    const sizes = await Promise.all(parts.map((p) => sharp(p).metadata())), gap = 12; let x = Math.round((W - sizes.reduce((a, m) => a + m.width, gap * (sizes.length - 1))) / 2);
    const place = parts.map((input, i) => { const left = x; x += sizes[i].width + gap; return { input, left: Math.max(0, left), top: H - 8 - sizes[i].height }; });
    await sharp({ create: { width: W, height: H, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } }).composite(place).webp({ quality: 84, alphaQuality: 90 }).toFile(file);
  }
  s.pic = 1; sets++;
}
await writeFile('docs/data/catalog.json', JSON.stringify(catalog));
console.log(`${made} figures placed, ${sets} set pictures made. ${odd.length ? `No face found, look at: ${odd.join(', ')}` : ''}`);
