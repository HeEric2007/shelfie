// Computes the picture fingerprints that scanning compares against, for figures that do not have one yet.
// The existing ones were learned together with the two matchers in docs/vendor and are more accurate, so they are kept as they are.
// Run after build-catalog.mjs (needs `npm install`).
import { readFile, writeFile } from 'node:fs/promises';
import sharp from 'sharp';
import * as ort from 'onnxruntime-node';

const MODELS = [['figures-v3.onnx', 'fingerprints.bin', 168], ['figures-v2.onnx', 'fingerprints-2.bin', 224]];
const DIM = 256, MEAN = [0.485, 0.456, 0.406], STD = [0.229, 0.224, 0.225];
const catalog = JSON.parse(await readFile('docs/data/catalog.json', 'utf8'));
const old = JSON.parse(await readFile('docs/data/fingerprints.json', 'utf8'));
const oldBin = await Promise.all(MODELS.map(async ([, f]) => new Int8Array(await readFile(`docs/data/${f}`))));
const known = new Map(old.items.map(([id, img], i) => [`${id}|${img}`, i]));

const sessions = [];
async function embed(pictures, m) {
  const [model, , N] = MODELS[m], session = sessions[m] ??= await ort.InferenceSession.create(`docs/vendor/${model}`);
  const d = new Float32Array(pictures.length * 3 * N * N);
  for (const [i, b] of pictures.entries()) {
    const px = await sharp(b).resize(N, N, { fit: 'contain', background: '#fff' }).removeAlpha().raw().toBuffer();
    for (let p = 0; p < N * N; p++) for (let c = 0; c < 3; c++) d[(i * 3 + c) * N * N + p] = (px[p * 3 + c] / 255 - MEAN[c]) / STD[c];
  }
  const z = (await session.run({ x: new ort.Tensor('float32', d, [pictures.length, 3, N, N]) })).z.data, sum = new Float32Array(DIM);
  z.forEach((v, i) => { sum[i % DIM] += v; });
  return sum;
}
// The same picture trimmed, framed loosely, darker and warmer, which is closer to a real photo than the original alone.
async function versions(buf, brand) {
  let b = await sharp(buf).flatten({ background: '#fff' }).png().toBuffer();
  try { b = await sharp(b).trim({ background: '#fff', threshold: 12 }).png().toBuffer(); } catch { /* nothing to trim */ }
  const { width: w, height: h, channels } = await sharp(b).metadata();
  const corner = brand === 'smiski' && channels >= 3 && (await sharp(b).extract({ left: Math.round(w * 0.5), top: 2, width: 1, height: 1 }).removeAlpha().raw().toBuffer());
  if (corner && Math.max(...corner) - Math.min(...corner) > 60) b = await sharp(b).extract({ left: Math.round(w * 0.14), top: Math.round(h * 0.084), width: Math.round(w * 0.72), height: Math.round(h * 0.776) }).png().toBuffer(); // inside the badge
  const pad = Math.round(Math.max(w, h) * 0.12);
  return [b, await sharp(b).extend({ top: pad, bottom: pad, left: pad, right: pad, background: '#fff' }).png().toBuffer(), await sharp(b).modulate({ brightness: 0.8 }).png().toBuffer(), await sharp(b).linear([1, 0.95, 0.85], [0, 0, 0]).png().toBuffer()];
}

async function download(f, tries = 3) {
  try {
    const r = await fetch(f.img, { headers: { 'User-Agent': 'Mozilla/5.0' }, signal: AbortSignal.timeout(20000) });
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    return Buffer.from(await r.arrayBuffer());
  } catch (e) {
    if (tries <= 1) throw new Error(`${f.id}: ${e.message}`);
    await new Promise((ok) => setTimeout(ok, 2000));
    return download(f, tries - 1);
  }
}

const figs = catalog.series.flatMap((s) => s.figs.filter((f) => f.img).map((f) => ({ ...f, brand: s.brand })));
const out = MODELS.map(() => new Int8Array(figs.length * DIM)), items = [];
let fresh = 0;
for (const [i, f] of figs.entries()) {
  items.push([f.id, f.img]);
  const k = known.get(`${f.id}|${f.img}`);
  if (k !== undefined) { out.forEach((o, m) => o.set(oldBin[m].subarray(k * DIM, (k + 1) * DIM), i * DIM)); continue; }
  const pictures = await versions(await download(f), f.brand);
  for (const [m, o] of out.entries()) {
    const v = await embed(pictures, m), max = Math.max(...v.map(Math.abs));
    o.set(v.map((x) => Math.round((x / max) * 127)), i * DIM);
  }
  fresh++;
}
await writeFile('docs/data/fingerprints.json', JSON.stringify({ dim: DIM, items }));
for (const [m, [, f]] of MODELS.entries()) await writeFile(`docs/data/${f}`, out[m]);
console.log(`${figs.length} figures, ${fresh} newly processed`);
