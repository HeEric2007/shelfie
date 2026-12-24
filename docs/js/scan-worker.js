// Runs picture matching off the main thread, entirely on the device.
import * as ort from '../vendor/ort.wasm.min.mjs';
ort.env.wasm.wasmPaths = new URL('../vendor/', import.meta.url).href;
ort.env.wasm.numThreads = 1;
// Two matchers trained differently miss different photos, so together they are right more often than either one.
// The second is slower and only gives its opinion when the first one's best two answers are close.
const MODELS = [['figures-v3.onnx', 'fingerprints.bin'], ['figures-v2.onnx', 'fingerprints-2.bin']];
let ready;
const file = async (path) => { const r = await fetch(new URL(path, import.meta.url)); if (!r.ok) throw new Error('scanner download failed'); return r; };
async function load() {
  const got = MODELS.map(() => 0), size = MODELS.map(() => 23.4e6);
  const model = async ([name], k) => {
    const r = await file(`../vendor/${name}`), rd = r.body.getReader(), parts = [];
    size[k] = +r.headers.get('content-length') || size[k];
    for (;;) { const { done, value } = await rd.read(); if (done) break; parts.push(value); got[k] += value.length; postMessage({ progress: Math.min(1, (got[0] + got[1]) / (size[0] + size[1])) }); }
    const all = new Uint8Array(got[k]); let o = 0; for (const p of parts) { all.set(p, o); o += p.length; }
    return all;
  };
  const one = async (m, k) => {
    const [bytes, bin] = await Promise.all([model(m, k), file(`../data/${m[1]}`).then((r) => r.arrayBuffer())]);
    return { session: await ort.InferenceSession.create(bytes, { executionProviders: ['wasm'] }), bin: new Int8Array(bin) };
  };
  // One at a time: sharing the connection would make the first scan wait for both.
  const [meta, first] = await Promise.all([file('../data/fingerprints.json').then((r) => r.json()), one(MODELS[0], 0)]);
  const second = one(MODELS[1], 1).catch(() => null); // without it, the first still works alone
  return { meta, first, second };
}
// Several zooms of the photo go through together, one row of numbers comes back for each. The first matcher also says where it sees figures.
async function embed(session, { px, n: N }) {
  const n = px.length / (3 * N * N), { z, b } = await session.run({ x: new ort.Tensor('float32', px, [n, 3, N, N]) }), D = z.dims[1], out = new Float32Array(D);
  for (let i = 0; i < z.data.length; i++) out[i % D] += z.data[i] / n;
  return { q: out, map: b?.data };
}
// The matcher sees the picture as 12 by 12 squares. Each one says how sure it is that a figure is there, and how far away
// that figure's four sides are. This picks the figure nearest a point and averages every square that agrees on it.
// Sizes and places are fractions of the photo, which is w by h.
const G = 12, SEEN = 0.5;
function pick(map, w, h, [ax, ay], reach) {
  const k = 1 / Math.max(w, h), W = w * k, H = h * k, px = (1 - W) / 2, py = (1 - H) / 2, all = []; let top = null;
  for (let i = 0; i < G * G; i++) {
    const at = (c) => map[c * G * G + i], u = (i % G + 0.5) / G, v = (Math.floor(i / G) + 0.5) / G;
    const s = { p: 1 / (1 + Math.exp(-at(0))), b: [u - at(1), v - at(2), u + at(3), v + at(4)] }, [x0, y0, x1, y1] = s.b;
    s.area = (x1 - x0) * (y1 - y0); s.v = s.p * Math.exp(-(((x0 + x1) / 2 - px - ax * W) ** 2 + ((y0 + y1) / 2 - py - ay * H) ** 2) / (2 * reach * reach)) * Math.min(1, Math.max(1e-4, s.area)) ** 0.25;
    all.push(s); if (!top || s.v > top.v) top = s;
  }
  if (top.p < SEEN) return null;
  const sum = [0, 0, 0, 0]; let n = 0;
  for (const s of all) {
    const both = Math.max(0, Math.min(s.b[2], top.b[2]) - Math.max(s.b[0], top.b[0])) * Math.max(0, Math.min(s.b[3], top.b[3]) - Math.max(s.b[1], top.b[1]));
    if (s === top || s.p > 0.3 && both / (s.area + top.area - both) > 0.5) { n += s.p; s.b.forEach((x, j) => { sum[j] += x * s.p; }); }
  }
  const [x0, y0, x1, y1] = sum.map((x) => x / n); return [(x0 - px) / W, (y0 - py) / H, (x1 - px) / W, (y1 - py) / H];
}
// Some figures were re-released almost unchanged. When both fit, the current one goes first.
const NEWER = 0.03, UNSURE = 0.2;
function compare({ bin }, q, items, D) {
  return items.map(([id], i) => {
    let d = 0, n = 0;
    for (let j = 0; j < D; j++) { const r = bin[i * D + j]; d += r * q[j]; n += r * r; }
    return [id, d / Math.sqrt(n) + (id.includes('-until-') ? 0 : NEWER)];
  });
}
const mean = (a, b) => (b ? a.map((x, i) => (x + b[i]) / 2) : a);
const best = (scores) => [...scores].sort((x, y) => y[1] - x[1]);
// A figure that fills less than this much of the frame gets a second, tighter look.
const LOOSE = 0.72, closer = new Map(); let line = Promise.resolve();
// One job at a time, because a matcher can only look at one thing at once.
onmessage = ({ data }) => { if ('closer' in data) return closer.get(data.job)?.(data.closer); line = line.then(() => work(data)); };
async function work(data) {
  try {
    ready ??= load();
    const { meta, first, second } = await ready;
    if (data.warm) return postMessage({ warm: true });
    if (data.find) { const { map } = await embed(first.session, data.find); return postMessage({ job: data.job, box: pick(map, data.w, data.h, data.at, data.reach) }); }
    let views = null; const seen = await embed(first.session, data.views[0]), box = pick(seen.map, data.w, data.h, [0.5, 0.5], 0.2);
    if (box && Math.max(box[3] - box[1], (box[2] - box[0]) * data.w / data.h / 0.8) * 1.2 < LOOSE) { const wait = new Promise((ok) => closer.set(data.job, ok)); postMessage({ job: data.job, tighter: box }); views = await wait; closer.delete(data.job); }
    const look = async (m, i, q) => compare(m, mean(q || (await embed(m.session, data.views[i])).q, views && (await embed(m.session, views[i])).q), meta.items, meta.dim);
    const one = await look(first, 0, seen.q); let scores = best(one);
    if (scores[0][1] - scores[1][1] < UNSURE) {
      const other = await second;
      if (other) { const two = await look(other, 1); scores = best(one.map(([id, v], i) => [id, (v + two[i][1]) / 2])); }
    }
    postMessage({ job: data.job, scores });
  } catch (e) { ready = null; postMessage({ job: data.job, error: String(e?.message || e) }); }
}
