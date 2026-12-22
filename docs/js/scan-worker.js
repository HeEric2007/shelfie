// Runs picture matching off the main thread, entirely on the device.
import * as ort from '../vendor/ort.wasm.min.mjs';
ort.env.wasm.wasmPaths = new URL('../vendor/', import.meta.url).href;
ort.env.wasm.numThreads = 1;
const N = 224;
let ready;
async function load() {
  const url = new URL('../vendor/dinov2-small-uint8.onnx', import.meta.url);
  const [model, meta, bin] = await Promise.all([
    fetch(url).then(async (r) => {
      if (!r.ok) throw new Error('model download failed');
      const total = 22393453, rd = r.body.getReader(), parts = []; let got = 0;
      for (;;) { const { done, value } = await rd.read(); if (done) break; parts.push(value); got += value.length; postMessage({ progress: Math.min(1, got / total) }); }
      const all = new Uint8Array(got); let o = 0; for (const p of parts) { all.set(p, o); o += p.length; }
      return all;
    }),
    fetch(new URL('../data/fingerprints.json', import.meta.url)).then((r) => r.json()),
    fetch(new URL('../data/fingerprints.bin', import.meta.url)).then((r) => r.arrayBuffer()),
  ]);
  return { session: await ort.InferenceSession.create(model, { executionProviders: ['wasm'] }), meta, bin: new Int8Array(bin) };
}
const norm = (v) => { let s = 0; for (const x of v) s += x * x; s = Math.sqrt(s) || 1; return Float32Array.from(v, (x) => x / s); };
async function embed(session, px) {
  const h = (await session.run({ pixel_values: new ort.Tensor('float32', px, [1, 3, N, N]) })).last_hidden_state;
  const [, T, D] = h.dims, mean = new Float32Array(D), out = new Float32Array(2 * D);
  for (let t = 1; t < T; t++) for (let j = 0; j < D; j++) mean[j] += h.data[t * D + j];
  out.set(norm(h.data.slice(0, D))); out.set(norm(mean), D);
  return norm(out);
}
onmessage = async ({ data }) => {
  try {
    ready ??= load();
    const { session, meta, bin } = await ready;
    if (data.warm) return postMessage({ warm: true });
    const { full, head, prefix } = data;
    const a = await embed(session, full), b = head ? await embed(session, head) : a, D = meta.dim, scores = [];
    meta.items.forEach(([id], i) => {
      if (!id.startsWith(prefix)) return;
      let s = 0;
      for (let k = 0; k < 2; k++) {
        const q = k ? b : a, o = (i * 2 + k) * D; let d = 0, n = 0;
        for (let j = 0; j < D; j++) { const r = bin[o + j]; d += r * q[j]; n += r * r; }
        s += d / Math.sqrt(n);
      }
      scores.push([id, s / 2]);
    });
    postMessage({ job: data.job, scores: scores.sort((x, y) => y[1] - x[1]) });
  } catch (e) { ready = null; postMessage({ job: data.job, error: String(e?.message || e) }); }
};
