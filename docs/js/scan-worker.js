// Runs picture matching off the main thread, entirely on the device.
import * as ort from '../vendor/ort.wasm.min.mjs';
ort.env.wasm.wasmPaths = new URL('../vendor/', import.meta.url).href;
ort.env.wasm.numThreads = 1;
// Two matchers trained differently miss different photos, so together they are right more often than either one.
// The second is slower and only gives its opinion when the first one's best two answers are close.
const MODELS = [['figures-v1.onnx', 'fingerprints.bin'], ['figures-v2.onnx', 'fingerprints-2.bin']];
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
// Several zooms of the photo go through together, one row of numbers comes back for each.
async function embed(session, px, N) {
  const n = px.length / (3 * N * N), z = (await session.run({ x: new ort.Tensor('float32', px, [n, 3, N, N]) })).z, D = z.dims[1], out = new Float32Array(D);
  for (let i = 0; i < z.data.length; i++) out[i % D] += z.data[i] / n;
  return out;
}
// Some figures were re-released almost unchanged. When both fit, the current one goes first.
const NEWER = 0.03, UNSURE = 0.2;
async function compare({ session, bin }, { px, n: N }, items, D) {
  const q = await embed(session, px, N);
  return items.map(([id], i) => {
    let d = 0, n = 0;
    for (let j = 0; j < D; j++) { const r = bin[i * D + j]; d += r * q[j]; n += r * r; }
    return [id, d / Math.sqrt(n) + (id.includes('-until-') ? 0 : NEWER)];
  });
}
const best = (scores) => [...scores].sort((x, y) => y[1] - x[1]);
onmessage = async ({ data }) => {
  try {
    ready ??= load();
    const { meta, first, second } = await ready;
    if (data.warm) return postMessage({ warm: true });
    const one = await compare(first, data.views[0], meta.items, meta.dim); let scores = best(one);
    if (scores[0][1] - scores[1][1] < UNSURE) {
      const other = await second;
      if (other) { const two = await compare(other, data.views[1], meta.items, meta.dim); scores = best(one.map(([id, v], i) => [id, (v + two[i][1]) / 2])); }
    }
    postMessage({ job: data.job, scores });
  } catch (e) { ready = null; postMessage({ job: data.job, error: String(e?.message || e) }); }
};
