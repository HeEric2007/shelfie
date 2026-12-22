// Runs picture matching off the main thread, entirely on the device.
import * as ort from '../vendor/ort.wasm.min.mjs';
ort.env.wasm.wasmPaths = new URL('../vendor/', import.meta.url).href;
ort.env.wasm.numThreads = 1;
const N = 168;
let ready;
async function load() {
  const url = new URL('../vendor/figures-v1.onnx', import.meta.url);
  const [model, meta, bin] = await Promise.all([
    fetch(url).then(async (r) => {
      if (!r.ok) throw new Error('model download failed');
      const total = +r.headers.get('content-length') || 23.4e6, rd = r.body.getReader(), parts = []; let got = 0;
      for (;;) { const { done, value } = await rd.read(); if (done) break; parts.push(value); got += value.length; postMessage({ progress: Math.min(1, got / total) }); }
      const all = new Uint8Array(got); let o = 0; for (const p of parts) { all.set(p, o); o += p.length; }
      return all;
    }),
    fetch(new URL('../data/fingerprints.json', import.meta.url)).then((r) => r.json()),
    fetch(new URL('../data/fingerprints.bin', import.meta.url)).then((r) => r.arrayBuffer()),
  ]);
  return { session: await ort.InferenceSession.create(model, { executionProviders: ['wasm'] }), meta, bin: new Int8Array(bin) };
}
// Several zooms of the photo go through together, one row of numbers comes back for each.
async function embed(session, px) {
  const n = px.length / (3 * N * N), z = (await session.run({ x: new ort.Tensor('float32', px, [n, 3, N, N]) })).z, D = z.dims[1], out = new Float32Array(D);
  for (let i = 0; i < z.data.length; i++) out[i % D] += z.data[i] / n;
  return out;
}
// Some figures were re-released almost unchanged. When both fit, the current one goes first.
const NEWER = 0.03;
onmessage = async ({ data }) => {
  try {
    ready ??= load();
    const { session, meta, bin } = await ready;
    if (data.warm) return postMessage({ warm: true });
    const q = await embed(session, data.views), D = meta.dim;
    const scores = meta.items.map(([id], i) => {
      let d = 0, n = 0;
      for (let j = 0; j < D; j++) { const r = bin[i * D + j]; d += r * q[j]; n += r * r; }
      return [id, d / Math.sqrt(n) + (id.includes('-until-') ? 0 : NEWER)];
    });
    postMessage({ job: data.job, scores: scores.sort((x, y) => y[1] - x[1]) });
  } catch (e) { ready = null; postMessage({ job: data.job, error: String(e?.message || e) }); }
};
