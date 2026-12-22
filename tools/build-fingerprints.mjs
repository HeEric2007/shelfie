// Computes the picture fingerprints that scanning compares against.
// Only new or changed pictures are processed. Run after build-catalog.mjs (needs `npm install`).
import { readFile, writeFile } from 'node:fs/promises';
import sharp from 'sharp';
import * as ort from 'onnxruntime-node';

const N = 224, MEAN = [0.485, 0.456, 0.406], STD = [0.229, 0.224, 0.225], DIM = 768;
const catalog = JSON.parse(await readFile('docs/data/catalog.json', 'utf8'));
let old = { items: [] }, oldBin = new Int8Array();
try {
  old = JSON.parse(await readFile('docs/data/fingerprints.json', 'utf8'));
  const b = await readFile('docs/data/fingerprints.bin');
  oldBin = new Int8Array(b.buffer, b.byteOffset, b.length);
} catch { /* first run */ }
const cached = new Map(old.items.map(([id, img], i) => [id + '|' + img, i]));

let session;
const norm = (v) => { const s = Math.hypot(...v) || 1; return Float32Array.from(v, (x) => x / s); };
async function embed(buf) {
  session ??= await ort.InferenceSession.create('docs/vendor/dinov2-small-uint8.onnx');
  const px = await sharp(buf).resize(N, N, { fit: 'contain', background: '#fff' }).removeAlpha().raw().toBuffer();
  const d = new Float32Array(3 * N * N);
  for (let p = 0; p < N * N; p++) for (let c = 0; c < 3; c++) d[c * N * N + p] = (px[p * 3 + c] / 255 - MEAN[c]) / STD[c];
  const h = (await session.run({ pixel_values: new ort.Tensor('float32', d, [1, 3, N, N]) })).last_hidden_state;
  const D = h.dims[2], T = h.dims[1], mean = new Float32Array(D);
  for (let t = 1; t < T; t++) for (let j = 0; j < D; j++) mean[j] += h.data[t * D + j];
  return norm([...norm(h.data.slice(0, D)), ...norm(mean)]);
}
async function crops(buf, brand) {
  let b = await sharp(buf).flatten({ background: '#fff' }).png().toBuffer();
  try { b = await sharp(b).trim({ background: '#fff', threshold: 12 }).png().toBuffer(); } catch { /* nothing to trim */ }
  const { width: w, height: h } = await sharp(b).metadata();
  const box = brand === 'sonny'
    ? { left: 0, top: 0, width: w, height: Math.round(h * 0.5) } // headgear
    : { left: Math.round(w * 0.14), top: Math.round(h * 0.084), width: Math.round(w * 0.72), height: Math.round(h * 0.776) }; // inside the badge
  return [b, await sharp(b).extract(box).png().toBuffer()];
}

const figs = catalog.series.flatMap((s) => s.figs.filter((f) => f.img).map((f) => ({ ...f, brand: s.brand })));
const out = new Int8Array(figs.length * 2 * DIM), items = [];
let fresh = 0;
for (const [i, f] of figs.entries()) {
  items.push([f.id, f.img]);
  const hit = cached.get(f.id + '|' + f.img);
  if (hit !== undefined) { out.set(oldBin.subarray(hit * 2 * DIM, (hit + 1) * 2 * DIM), i * 2 * DIM); continue; }
  const r = await fetch(f.img, { headers: { 'User-Agent': 'Mozilla/5.0' }, signal: AbortSignal.timeout(20000) });
  if (!r.ok) throw new Error(`${f.id}: HTTP ${r.status}`);
  for (const [k, c] of (await crops(Buffer.from(await r.arrayBuffer()), f.brand)).entries()) {
    const v = await embed(c), max = Math.max(...v.map(Math.abs));
    out.set(v.map((x) => Math.round((x / max) * 127)), (i * 2 + k) * DIM);
  }
  fresh++;
}
await writeFile('docs/data/fingerprints.json', JSON.stringify({ dim: DIM, items }));
await writeFile('docs/data/fingerprints.bin', out);
console.log(`${figs.length} figures, ${fresh} newly processed`);
