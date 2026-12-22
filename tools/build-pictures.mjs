// Makes the pictures the app shows, for anything in the catalogue that has none yet:
//   docs/img/figs/<figure>.webp  the official picture with its plain background cut away
//   docs/img/sets/<set>.webp     Smiski: the official set artwork. Sonny Angel: the box (tools/boxes.json) and some figures, or a line-up.
// Run after build-catalog.mjs (needs `npm install`). Prints the figures it could not cut cleanly, so they can be looked at.
import { access, mkdir, readFile, writeFile } from 'node:fs/promises';
import sharp from 'sharp';

const catalog = JSON.parse(await readFile('docs/data/catalog.json', 'utf8')), boxes = JSON.parse(await readFile('tools/boxes.json', 'utf8'));
const exists = (f) => access(f).then(() => true, () => false);
async function download(url, tries = 3) {
  try {
    const r = await fetch(url, { headers: { 'User-Agent': 'Mozilla/5.0' }, signal: AbortSignal.timeout(25000) });
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    return Buffer.from(await r.arrayBuffer());
  } catch (e) { if (tries <= 1) throw new Error(`${url}: ${e.message}`); await new Promise((ok) => setTimeout(ok, 1500)); return download(url, tries - 1); }
}
// Grows (or, on the reverse mask, shrinks) a shape by r pixels.
function grow(m, w, h, r) {
  const t = new Uint8Array(m.length), o = new Uint8Array(m.length);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (m[y * w + x]) for (let k = Math.max(0, x - r); k <= Math.min(w - 1, x + r); k++) t[y * w + k] = 1;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (t[y * w + x]) for (let k = Math.max(0, y - r); k <= Math.min(h - 1, y + r); k++) o[k * w + x] = 1;
  return o;
}
// Returns the picture without its plain background, or null when it is already see-through or the background is not plain.
async function cut(buf, reach = 0.4, size = 900) {
  const { data: d, info: { width: w, height: h } } = await sharp(buf).rotate().resize(size, size, { fit: 'inside', withoutEnlargement: true }).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const edge = []; for (let x = 0; x < w; x++) edge.push(x, (h - 1) * w + x); for (let y = 0; y < h; y++) edge.push(y * w, y * w + w - 1);
  const solid = edge.filter((i) => d[i * 4 + 3] > 200); if (solid.length < edge.length * 0.3) return null;
  const bg = [0, 1, 2].map((c) => solid.map((i) => d[i * 4 + c]).sort((a, b) => a - b)[solid.length >> 1]);
  if (Math.min(...bg) < 235) return null; // a scene, not a plain backdrop
  const off = (i) => Math.max(Math.abs(d[i * 4] - bg[0]), Math.abs(d[i * 4 + 1] - bg[1]), Math.abs(d[i * 4 + 2] - bg[2]));
  // White hats are barely darker than a white backdrop, so the limit is as low as this picture's own backdrop allows.
  const noise = solid.map(off).sort((a, b) => a - b)[Math.floor(solid.length * 0.97)], limit = Math.min(7, Math.max(1, noise + 1));
  // Everything the outside can reach is backdrop. Closing small gaps first keeps it from leaking into the figure.
  const R = 3, outside = (over) => {
    const shape = new Uint8Array(w * h); for (let i = 0; i < w * h; i++) shape[i] = d[i * 4 + 3] > 40 && off(i) > over ? 1 : 0;
    const wall = grow(shape, w, h, R), out = new Uint8Array(w * h), todo = edge.filter((i) => !wall[i]); for (const i of todo) out[i] = 1;
    while (todo.length) { const i = todo.pop(), x = i % w; for (const j of [x > 0 ? i - 1 : -1, x < w - 1 ? i + 1 : -1, i - w, i + w]) if (j >= 0 && j < w * h && !out[j] && !wall[j]) { out[j] = 1; todo.push(j); } }
    const near = grow(out, w, h, R); return out.map((v, i) => (v || (near[i] && !shape[i]) ? 1 : 0));
  };
  // A normal limit gives clean edges. The low one also sees white hats, but picks up specks around the edges,
  // so it only adds areas thick enough to be part of the figure.
  const away = outside(7);
  const rows = (m) => { let a = h, b = 0; for (let i = 0; i < w * h; i++) if (!m[i]) { const y = (i / w) | 0; a = Math.min(a, y); b = Math.max(b, y); } return [a, b]; };
  if (limit < 7) {
    const low = outside(limit), T = 4, extra = low.map((v, i) => (!v && away[i] ? 1 : 0)), core = grow(extra.map((v) => 1 - v), w, h, T).map((v) => 1 - v), thick = grow(core, w, h, T + 1);
    const [a, b] = rows(away.map((v, i) => (extra[i] && thick[i] ? 0 : v))), head = (i) => ((i / w) | 0) < a + (b - a) * reach; // hats are at the top
    const whole = away.map((v, i) => (!v || (extra[i] && thick[i] && head(i)) ? 1 : 0));
    const closed = grow(grow(whole, w, h, 16).map((v) => 1 - v), w, h, 16); // bridges the bites that the thickness test leaves in a hat
    for (let i = 0; i < w * h; i++) if (whole[i] || (!closed[i] && !low[i] && head(i))) away[i] = 0;
    // Anything still missing but surrounded by the figure belongs to it.
    const open = new Uint8Array(w * h), todo = edge.filter((i) => away[i]); for (const i of todo) open[i] = 1;
    while (todo.length) { const i = todo.pop(), x = i % w; for (const j of [x > 0 ? i - 1 : -1, x < w - 1 ? i + 1 : -1, i - w, i + w]) if (j >= 0 && j < w * h && !open[j] && away[j]) { open[j] = 1; todo.push(j); } }
    for (let i = 0; i < w * h; i++) if (away[i] && !open[i]) away[i] = 0;
  }
  // The gap between the legs is closed off, so it is found on its own: a tall sliver of backdrop low in the middle.
  let top = h, low = 0, left = w, right = 0; for (let i = 0; i < w * h; i++) if (!away[i]) { const x = i % w, y = (i / w) | 0; top = Math.min(top, y); low = Math.max(low, y); left = Math.min(left, x); right = Math.max(right, x); }
  const seen = new Uint8Array(w * h);
  for (let y = Math.round(top + (low - top) * 0.72); y <= low; y++) for (let x = Math.round(left + (right - left) * 0.3); x < left + (right - left) * 0.7; x++) {
    const start = y * w + x; if (seen[start] || away[start] || off(start) > 7) continue;
    const part = [start]; seen[start] = 1; let a = x, b = x, c = y, e = y;
    for (let n = 0; n < part.length; n++) { const i = part[n], u = i % w, v = (i / w) | 0; a = Math.min(a, u); b = Math.max(b, u); c = Math.min(c, v); e = Math.max(e, v); for (const j of [i - 1, i + 1, i - w, i + w]) if (j >= 0 && j < w * h && !seen[j] && !away[j] && off(j) <= 7) { seen[j] = 1; part.push(j); } }
    if (part.length > 25 && e - c > (b - a) * 1.3 && c > top + (low - top) * 0.6) for (const i of part) away[i] = 1;
  }
  const gone = grow(away, w, h, 1), keep = gone.reduce((a, v) => a + !v, 0) / (w * h); if (keep < 0.04) return null;
  const a = await sharp(Buffer.from(gone.map((v) => (v ? 0 : 255))), { raw: { width: w, height: h, channels: 1 } }).blur(0.7).extractChannel(0).raw().toBuffer();
  for (let i = 0; i < w * h; i++) d[i * 4 + 3] = Math.min(d[i * 4 + 3], a[i]);
  return sharp(await sharp(d, { raw: { width: w, height: h, channels: 4 } }).png().toBuffer()).trim({ background: { r: 0, g: 0, b: 0, alpha: 0 }, threshold: 1 }).png().toBuffer();
}
const pool = async (list, n, f) => { const q = [...list]; await Promise.all(Array.from({ length: n }, async () => { while (q.length) await f(q.shift()); })); };

await mkdir('docs/img/figs', { recursive: true }); await mkdir('docs/img/sets', { recursive: true });
const figs = catalog.series.flatMap((s) => s.figs.filter((f) => f.img)); let made = 0; const odd = [];
await pool(figs, 4, async (f) => {
  const file = `docs/img/figs/${f.id}.webp`; if (await exists(file)) { f.cut = 1; return; }
  if (f.plain) return; // checked before: already see-through
  // Hippers show the face above and the back of the hat below
  const c = await cut(await download(f.img), f.id.startsWith('sa-hippers') ? 0.72 : 0.4); if (!c) { f.plain = 1; return; }
  await sharp(c).resize(480, 480, { fit: 'inside', withoutEnlargement: true }).webp({ quality: 82, alphaQuality: 90 }).toFile(file); f.cut = 1; made++;
  const { width: w, height: h } = await sharp(c).metadata(), { channels } = await sharp(c).stats(); if (channels[3].mean / 255 > 0.93 || w * h < 9000) odd.push(f.id);
});

const W = 480, H = 270, SM = 'https://smiski.com/e/products/'; let art = null, sets = 0;
const figure = async (f) => (f.cut ? readFile(`docs/img/figs/${f.id}.webp`) : sharp(await download(f.img)).trim().png().toBuffer());
for (const s of catalog.series) {
  const file = `docs/img/sets/${s.id}.webp`; if (await exists(file)) { s.pic = 1; continue; }
  if (s.brand === 'smiski') {
    // The product page links each set's page around its artwork.
    art ??= [...(await download(SM)).toString().matchAll(/<a[^>]+href="([^"]+)"[^>]*>\s*(?:<[^a][^>]*>\s*)*<img[^>]+src="([^"]+)"/g)].map((m) => [m[1].replace(/\/$/, ''), new URL(m[2], SM).href]);
    const hit = art.find(([page]) => page.endsWith(new URL(s.url).pathname.replace(/^\/e|\/$/g, ''))); if (!hit) { console.warn(`! no artwork for ${s.name}`); continue; }
    await sharp(await download(hit[1])).resize(W, H, { fit: 'inside', withoutEnlargement: true }).webp({ quality: 86 }).toFile(file);
  } else {
    const box = boxes[s.id] && await cut(await download(`${boxes[s.id]}?width=900`)), show = s.figs.filter((f) => f.img), n = Math.min(show.length, box ? 2 : 4), parts = [];
    for (let i = 0; i < n; i++) parts.push(await sharp(await figure(show[Math.floor((i * show.length) / n)])).resize(box ? 135 : Math.floor(440 / n), box ? 185 : 215, { fit: 'inside' }).png().toBuffer());
    if (box) parts.splice(1, 0, await sharp(box).resize(190, 250, { fit: 'inside' }).png().toBuffer());
    const sizes = await Promise.all(parts.map((p) => sharp(p).metadata())), gap = 12; let x = Math.round((W - sizes.reduce((a, m) => a + m.width, gap * (sizes.length - 1))) / 2);
    const place = parts.map((input, i) => { const left = x; x += sizes[i].width + gap; return { input, left: Math.max(0, left), top: H - 8 - sizes[i].height }; });
    await sharp({ create: { width: W, height: H, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } }).composite(place).webp({ quality: 84, alphaQuality: 90 }).toFile(file);
  }
  s.pic = 1; sets++;
}
await writeFile('docs/data/catalog.json', JSON.stringify(catalog));
console.log(`${made} figures cut out, ${sets} set pictures made. ${odd.length ? `Look at: ${odd.join(', ')}` : ''}`);
