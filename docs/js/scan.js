let worker, job = 0;
const waiting = new Map(); let onProgress = () => {};
function start() {
  if (worker) return worker;
  worker = new Worker(new URL('./scan-worker.js', import.meta.url), { type: 'module' });
  const failAll = (e) => { waiting.forEach((w) => w[1](new Error(e))); waiting.clear(); worker?.terminate(); worker = null; };
  worker.onmessage = ({ data }) => {
    if (data.progress != null) return onProgress(data.progress);
    const w = waiting.get(data.job); if (!w) return;
    // If the phone can't make the closer view, the scanner still gets an answer. It would wait for it forever.
    if (data.tighter) { let v = null; try { v = w[2](data.tighter); } catch { /* it goes on without */ } return worker.postMessage({ job: data.job, closer: v }, v ? v.map((x) => x.px.buffer) : []); }
    waiting.delete(data.job);
    data.error ? w[1](new Error(data.error)) : w[0](data.box !== undefined ? data.box : data.scores);
  };
  worker.onerror = (e) => failAll(e.message || 'scanner could not start');
  return worker;
}
export const warm = (progress) => { if (progress) onProgress = progress; start().postMessage({ warm: true }); };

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

// A piece of a picture on its own canvas. What lies outside the picture is white.
function cut(src, x, y, w, h, most = 1e4) {
  const k = Math.min(1, most / Math.max(w, h)), c = new OffscreenCanvasOr(Math.max(1, Math.round(w * k)), Math.max(1, Math.round(h * k))), g = c.getContext('2d');
  g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.imageSmoothingQuality = 'high'; g.setTransform(k, 0, 0, k, -x * k, -y * k); g.drawImage(src, 0, 0); return c;
}
// The upright frame that holds a figure with some room around it.
const around = ([x0, y0, x1, y1], room) => { const h = Math.max(y1 - y0, (x1 - x0) / 0.8, 8) * room, w = h * 0.8; return [(x0 + x1) / 2 - w / 2, (y0 + y1) / 2 - h / 2, w, h]; };
// Finds the figure nearest a point: one look at that part of the photo, then one from closer by. Everything is in the photo's own pixels.
export async function find(src, [x, y, w, h], at = [w / 2 + x, h / 2 + y], reach = 0.2) {
  const look = ([x, y, w, h], [ax, ay], reach) => {
    const c = cut(src, x, y, w, h, 900), id = ++job, px = pixels(c, c.width, c.height, SIZES[0]);
    return new Promise((ok, no) => { waiting.set(id, [ok, no]); start().postMessage({ job: id, find: { px, n: SIZES[0] }, w: c.width, h: c.height, at: [(ax - x) / w, (ay - y) / h], reach }, [px.buffer]); }).then((b) => b && [x + b[0] * w, y + b[1] * h, x + b[2] * w, y + b[3] * h]);
  };
  const far = await look([x, y, w, h], at, reach); if (!far) return null;
  const near = around(far, 1.9), b = await look(near, [near[0] + near[2] / 2, near[1] + near[3] / 2], 0.2);
  return around(b || far, 1.25);
}

// Looks at the whole frame and two closer views, so a loosely framed figure still matches.
export function match(canvas, progress) {
  onProgress = progress || (() => {});
  const id = ++job, closer = ([x0, y0, x1, y1]) => { const { width: w, height: h } = canvas; return views(cut(canvas, ...around([x0 * w, y0 * h, x1 * w, y1 * h], 1.2))); }, all = views(canvas);
  return new Promise((ok, no) => { waiting.set(id, [ok, no, closer]); start().postMessage({ job: id, views: all, w: canvas.width, h: canvas.height }, all.map((v) => v.px.buffer)); });
}
function views(canvas) {
  const zooms = [1, 0.86, 0.72], views = SIZES.map((n) => ({ n, px: new Float32Array(zooms.length * 3 * n * n) }));
  zooms.forEach((z, i) => {
    const w = Math.round(canvas.width * z), h = Math.round(canvas.height * z), c = new OffscreenCanvasOr(w, h);
    c.getContext('2d').drawImage(canvas, (w - canvas.width) / 2, (h - canvas.height) / 2);
    for (const v of views) v.px.set(pixels(c, w, h, v.n), i * 3 * v.n * v.n);
  });
  return views;
}
