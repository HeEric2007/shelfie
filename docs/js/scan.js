let worker, job = 0;
const waiting = new Map(); let onProgress = () => {};
function start() {
  if (worker) return worker;
  worker = new Worker(new URL('./scan-worker.js', import.meta.url), { type: 'module' });
  const failAll = (e) => { waiting.forEach((w) => w[1](new Error(e))); waiting.clear(); worker?.terminate(); worker = null; };
  worker.onmessage = ({ data }) => {
    if (data.progress != null) return onProgress(data.progress);
    const w = waiting.get(data.job); if (!w) return;
    waiting.delete(data.job);
    data.error ? w[1](new Error(data.error)) : w[0](data.scores);
  };
  worker.onerror = (e) => failAll(e.message || 'scanner could not start');
  return worker;
}
export const warm = () => start().postMessage({ warm: true });

const MEAN = [0.485, 0.456, 0.406], STD = [0.229, 0.224, 0.225], SIZES = [168, 224]; // the picture size each matcher was trained on
function pixels(src, sw, sh, N) {
  // Halve repeatedly first: one big downscale looks jagged and hurts matching.
  let c = src, w = sw, h = sh, srcH = sh;
  while (Math.max(w, srcH) > N * 2) {
    const n = new OffscreenCanvasOr(Math.ceil(w / 2), Math.ceil(srcH / 2));
    n.getContext('2d').drawImage(c, 0, 0, w, srcH, 0, 0, n.width, n.height);
    c = n; w = n.width; srcH = n.height;
  }
  h = srcH;
  const k = N / Math.max(w, h), o = new OffscreenCanvasOr(N, N), g = o.getContext('2d', { willReadFrequently: true });
  g.fillStyle = '#fff'; g.fillRect(0, 0, N, N); g.imageSmoothingQuality = 'high';
  g.drawImage(c, 0, 0, w, h, (N - w * k) / 2, (N - h * k) / 2, w * k, h * k);
  const d = g.getImageData(0, 0, N, N).data, f = new Float32Array(3 * N * N);
  for (let p = 0; p < N * N; p++) for (let i = 0; i < 3; i++) f[i * N * N + p] = (d[p * 4 + i] / 255 - MEAN[i]) / STD[i];
  return f;
}
function OffscreenCanvasOr(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; }

// Looks at the whole frame and two closer views, so a loosely framed figure still matches.
export function match(canvas, progress) {
  onProgress = progress || (() => {});
  const zooms = [1, 0.86, 0.72], views = SIZES.map((n) => ({ n, px: new Float32Array(zooms.length * 3 * n * n) }));
  zooms.forEach((z, i) => {
    const w = Math.round(canvas.width * z), h = Math.round(canvas.height * z), c = new OffscreenCanvasOr(w, h);
    c.getContext('2d').drawImage(canvas, (w - canvas.width) / 2, (h - canvas.height) / 2);
    for (const v of views) v.px.set(pixels(c, w, h, v.n), i * 3 * v.n * v.n);
  });
  const id = ++job;
  return new Promise((ok, no) => { waiting.set(id, [ok, no]); start().postMessage({ job: id, views }, views.map((v) => v.px.buffer)); });
}
