// The 3D figures on the home page. Shapes are blended spheres and capsules, meshed once at load.
import * as T from '../vendor/three-lite.js';

/* ---- soft sculpting: signed distances blended together, then surface nets ---- */
const ball = (x, y, z, r, sx = 1, sy = 1, sz = 1) => (p, q, s) => (Math.hypot((p - x) / sx, (q - y) / sy, (s - z) / sz) - r) * Math.min(sx, sy, sz);
const limb = (a, b, ra, rb) => {
  const d = b.map((v, i) => v - a[i]), l = d[0] ** 2 + d[1] ** 2 + d[2] ** 2;
  return (x, y, z) => { const p = [x - a[0], y - a[1], z - a[2]], t = Math.min(1, Math.max(0, (p[0] * d[0] + p[1] * d[1] + p[2] * d[2]) / l)); return Math.hypot(p[0] - d[0] * t, p[1] - d[1] * t, p[2] - d[2] * t) - (ra + (rb - ra) * t); };
};
const blend = (parts, k) => (x, y, z) => { let a = 9; for (const f of parts) { const b = f(x, y, z), h = Math.max(k - Math.abs(a - b), 0) / k; a = Math.min(a, b) - (h * h * k) / 4; } return a; };
const cut = (a, b, k = 0.07) => (x, y, z) => { const p = a(x, y, z), q = -b(x, y, z), h = Math.max(k - Math.abs(p - q), 0) / k; return Math.max(p, q) + (h * h * k) / 4; };

function mesh(f, min, max, step) {
  const n = min.map((m, i) => Math.ceil((max[i] - m) / step) + 1), [X, Y, Z] = n, v = new Float32Array(X * Y * Z), at = (i, j, k) => i + X * (j + Y * k);
  for (let k = 0; k < Z; k++) for (let j = 0; j < Y; j++) for (let i = 0; i < X; i++) v[at(i, j, k)] = f(min[0] + i * step, min[1] + j * step, min[2] + k * step);
  const id = new Int32Array(v.length).fill(-1), pos = [], idx = [];
  for (let k = 0; k < Z - 1; k++) for (let j = 0; j < Y - 1; j++) for (let i = 0; i < X - 1; i++) {
    let c = 0, x = 0, y = 0, z = 0;
    const edge = (a, b) => {
      const p = v[at(i + (a & 1), j + ((a >> 1) & 1), k + (a >> 2))], q = v[at(i + (b & 1), j + ((b >> 1) & 1), k + (b >> 2))];
      if (p < 0 === q < 0) return; const t = p / (p - q);
      x += (a & 1) + ((b & 1) - (a & 1)) * t; y += ((a >> 1) & 1) + (((b >> 1) & 1) - ((a >> 1) & 1)) * t; z += (a >> 2) + ((b >> 2) - (a >> 2)) * t; c++;
    };
    for (let a = 0; a < 8; a++) for (const b of [1, 2, 4]) if (!(a & b)) edge(a, a | b);
    if (!c) continue;
    id[at(i, j, k)] = pos.length / 3; pos.push(min[0] + (i + x / c) * step, min[1] + (j + y / c) * step, min[2] + (k + z / c) * step);
  }
  const quad = (a, b, c, d, flip) => { if (a < 0 || b < 0 || c < 0 || d < 0) return; flip ? idx.push(a, c, b, b, c, d) : idx.push(a, b, c, b, d, c); };
  for (let k = 1; k < Z - 1; k++) for (let j = 1; j < Y - 1; j++) for (let i = 1; i < X - 1; i++) {
    const s = v[at(i, j, k)] < 0;
    if (s !== v[at(i + 1, j, k)] < 0) quad(id[at(i, j - 1, k - 1)], id[at(i, j, k - 1)], id[at(i, j - 1, k)], id[at(i, j, k)], !s);
    if (s !== v[at(i, j + 1, k)] < 0) quad(id[at(i - 1, j, k - 1)], id[at(i, j, k - 1)], id[at(i - 1, j, k)], id[at(i, j, k)], s);
    if (s !== v[at(i, j, k + 1)] < 0) quad(id[at(i - 1, j - 1, k)], id[at(i, j - 1, k)], id[at(i - 1, j, k)], id[at(i, j, k)], !s);
  }
  const nor = new Float32Array(pos.length), e = 0.004;
  for (let i = 0; i < pos.length; i += 3) {
    const [x, y, z] = [pos[i], pos[i + 1], pos[i + 2]], a = f(x + e, y, z) - f(x - e, y, z), b = f(x, y + e, z) - f(x, y - e, z), c = f(x, y, z + e) - f(x, y, z - e), l = Math.hypot(a, b, c) || 1;
    nor.set([a / l, b / l, c / l], i);
  }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new T.BufferAttribute(nor, 3)); g.setIndex(idx);
  return g;
}

/* ---- jelly vinyl: glossy coat, light rim, deeper colour toward the core ---- */
function jelly(color, rim, extra = {}) {
  const m = new T.MeshPhysicalMaterial({ color, roughness: 0.34, clearcoat: 1, clearcoatRoughness: 0.12, envMapIntensity: 0.62, ...extra });
  m.userData.rim = { value: new T.Color(rim) }; m.userData.glow = { value: 0 };
  m.onBeforeCompile = (s) => {
    s.uniforms.rim = m.userData.rim; s.uniforms.glow = m.userData.glow;
    // Keeps outline pixels from facing away from the camera, which would speckle.
    const face = (n) => `\n{ vec3 vd = normalize(vViewPosition); float d = dot(${n}, vd); if (d < 0.12) ${n} = normalize(${n} + vd * (0.12 - d)); }`;
    s.fragmentShader = s.fragmentShader.replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>' + face('normal')).replace('#include <clearcoat_normal_fragment_maps>', '#include <clearcoat_normal_fragment_maps>' + face('clearcoatNormal')).replace('#include <common>', '#include <common>\nuniform vec3 rim; uniform float glow;')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\nfloat fr = pow(1.0 - saturate(dot(normalize(vViewPosition), normal)), 2.2);\ntotalEmissiveRadiance += rim * fr * 0.42 * (1.0 - glow) + vec3(0.42, 0.95, 0.38) * glow * (0.75 - 0.35 * fr);');
  };
  return m;
}
const ink = new T.MeshPhysicalMaterial({ color: 0x1d1418, roughness: 0.2, clearcoat: 1 });
const white = new T.MeshBasicMaterial({ color: 0xffffff });
const add = (to, geo, mat, x = 0, y = 0, z = 0, sx = 1, sy = sx, sz = sx) => { const o = new T.Mesh(geo, mat); o.position.set(x, y, z); o.scale.set(sx, sy, sz); to.add(o); return o; };
const S = new T.SphereGeometry(1, 40, 28);

function angel() {
  const eyes = [];
  const g = new T.Group(), head = new T.Group(), skin = jelly(0xffae95, 0xffd9cc), hood = jelly(0xe8265a, 0xff9ab4), wing = jelly(0xfff3f4, 0xffffff, { side: T.DoubleSide });
  const body = blend([ball(0, 0.06, 0, 0.4, 1, 1.02, 0.86), ball(0, -0.24, 0.05, 0.42, 1, 0.92, 0.94), limb([0.3, 0.2, 0], [0.68, -0.06, 0.1], 0.14, 0.115), limb([-0.3, 0.2, 0], [-0.68, -0.06, 0.1], 0.14, 0.115),
    limb([0.2, -0.45, 0.02], [0.22, -0.88, 0.02], 0.215, 0.18), limb([-0.2, -0.45, 0.02], [-0.22, -0.88, 0.02], 0.215, 0.18), ball(0.23, -0.97, 0.1, 0.18, 1, 0.66, 1.35), ball(-0.23, -0.97, 0.1, 0.18, 1, 0.66, 1.35)], 0.13);
  add(g, mesh(body, [-0.95, -1.25, -0.6], [0.95, 0.6, 0.65], 0.036), skin);
  add(g, S, skin, 0, -0.27, 0.448, 0.022, 0.03, 0.012);
  const face = blend([ball(0, 0, 0, 0.7, 1.06, 0.95, 0.95), ball(0.36, -0.2, 0.3, 0.3), ball(-0.36, -0.2, 0.3, 0.3)], 0.22);
  add(head, mesh(face, [-0.95, -0.85, -0.85], [0.95, 0.85, 0.85], 0.045), skin);
  // Bunny hood, opened at the front so the face shows.
  const cap = cut(blend([ball(0, 0.06, -0.05, 0.79, 1.06, 0.98, 0.97), limb([0.27, 0.66, -0.05], [0.4, 1.36, -0.08], 0.15, 0.175), limb([-0.27, 0.66, -0.05], [-0.4, 1.36, -0.08], 0.15, 0.175)], 0.12), ball(0, -0.27, 0.72, 0.72, 1.02, 0.86, 1));
  add(head, mesh(cap, [-1, -0.85, -0.95], [1, 1.65, 0.9], 0.03), hood);
  const inner = jelly(0xffd0da, 0xffffff);
  for (const s of [1, -1]) {
    const e = add(head, S, inner, s * 0.365, 1.06, 0.1, 0.075, 0.27, 0.035); e.rotation.z = -s * 0.18;
    const eye = new T.Group(); eye.position.set(s * 0.285, -0.08, 0.628); head.add(eye); eyes.push(eye);
    add(eye, S, ink, 0, 0, 0, 0.098, 0.128, 0.05).rotation.y = s * 0.38;
    add(eye, S, white, 0.035, 0.045, 0.054, 0.03, 0.036, 0.014);
    add(head, S, jelly(0xff8f8f, 0xffb0a8), s * 0.46, -0.27, 0.53, 0.1, 0.066, 0.03).rotation.y = s * 0.7;
    const brow = add(head, new T.TorusGeometry(0.07, 0.011, 8, 16, 1.5), ink, s * 0.29, 0.075, 0.632); brow.rotation.set(-0.12, s * 0.4, 0.82);
    const w = add(g, mesh(blend([ball(0.18, 0.1, 0, 0.17, 1.25, 0.85, 0.42), ball(0.32, 0.23, 0, 0.13, 1.1, 0.9, 0.42), ball(0.2, -0.06, 0, 0.12, 1.1, 0.8, 0.42)], 0.09), [-0.15, -0.3, -0.15], [0.6, 0.5, 0.15], 0.034), wing, s * 0.14, 0.12, -0.38);
    w.scale.x = s; w.rotation.y = s * 0.35;
  }
  add(head, S, skin, 0, -0.19, 0.706, 0.05, 0.038, 0.04);
  const mouth = add(head, new T.TorusGeometry(0.075, 0.014, 8, 20, 1.9), ink, 0, -0.285, 0.672); mouth.rotation.z = Math.PI + 0.62; mouth.rotation.x = 0.1;
  head.position.y = 0.93; g.add(head); g.position.y = -0.38; g.scale.setScalar(0.84);
  return { g, head, eyes, floor: -1.31, mats: [skin, hood, wing] };
}
function hider() {
  const eyes = [];
  const g = new T.Group(), head = new T.Group(), skin = jelly(0xc3da76, 0xf0ffb8);
  // Sitting and hugging its knees.
  const body = blend([ball(0, -0.42, -0.08, 0.42, 1, 0.9, 0.9), ball(0, 0, -0.05, 0.34, 1, 1.1, 0.85), limb([0.2, -0.62, 0.02], [0.19, -0.1, 0.5], 0.2, 0.17), limb([-0.2, -0.62, 0.02], [-0.19, -0.1, 0.5], 0.2, 0.17),
    limb([0.19, -0.1, 0.5], [0.18, -0.7, 0.58], 0.165, 0.13), limb([-0.19, -0.1, 0.5], [-0.18, -0.7, 0.58], 0.165, 0.13), ball(0.18, -0.77, 0.68, 0.13, 1, 0.75, 1.5), ball(-0.18, -0.77, 0.68, 0.13, 1, 0.75, 1.5),
    limb([0.32, 0.14, 0], [0.47, -0.18, 0.34], 0.13, 0.11), limb([-0.32, 0.14, 0], [-0.47, -0.18, 0.34], 0.13, 0.11), limb([0.47, -0.18, 0.34], [0.07, -0.26, 0.74], 0.11, 0.105), limb([-0.47, -0.18, 0.34], [-0.07, -0.3, 0.72], 0.11, 0.105)], 0.075);
  add(g, mesh(body, [-0.75, -1.05, -0.65], [0.75, 0.55, 1.05], 0.036), skin);
  add(head, new T.SphereGeometry(0.76, 72, 52), skin, 0, 0, 0, 1.02, 0.96, 0.97);
  for (const s of [1, -1]) eyes.push(add(head, S, ink, s * 0.24, -0.06, 0.69, 0.046, 0.05, 0.026));
  for (const e of eyes) e.userData.h = 0.05;
  add(head, new T.CapsuleGeometry(0.014, 0.09, 6, 10), ink, 0.01, -0.235, 0.697).rotation.z = Math.PI / 2 - 0.12;
  head.position.set(0, 0.84, 0.03); g.add(head); g.position.y = -0.12;
  return { g, head, eyes, floor: -1.02, mats: [skin] };
}

/* ---- stage ---- */
let R, scene, cam, stand, models = {}, cur, host, raf = 0, dark = 0, darkTo = 0;
const aim = { x: 0, y: 0 }, now = { x: 0, y: 0 }, spin = { a: 0, v: 0 }, hop = { y: 0, v: 0 }, calm = matchMedia('(prefers-reduced-motion: reduce)');
let last = 0, down = null, keyLight, fill, shadow, flies = [], next = null, blinkAt = 1500;
const pop = { x: 0, v: 0, to: 1 };
function init() {
  R = new T.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'low-power' });
  R.toneMapping = T.NeutralToneMapping; R.toneMappingExposure = 0.92;
  scene = new T.Scene(); const pm = new T.PMREMGenerator(R); scene.environment = pm.fromScene(new T.RoomEnvironment(), 0.03).texture;
  cam = new T.PerspectiveCamera(28, 1, 0.1, 30); cam.position.set(0, 0.25, 7.4); cam.lookAt(0, 0.12, 0);
  keyLight = new T.DirectionalLight(0xffffff, 1.5); keyLight.position.set(-2.5, 4, 4); fill = new T.DirectionalLight(0xffffff, 0.8); fill.position.set(3, 1, 3); scene.add(keyLight, fill);
  stand = new T.Group(); scene.add(stand);
  const sc = document.createElement('canvas'); sc.width = sc.height = 128; const sg = sc.getContext('2d'), gr = sg.createRadialGradient(64, 64, 4, 64, 64, 64);
  gr.addColorStop(0, 'rgba(60,20,30,.42)'); gr.addColorStop(1, 'rgba(60,20,30,0)'); sg.fillStyle = gr; sg.fillRect(0, 0, 128, 128);
  shadow = new T.Mesh(new T.PlaneGeometry(1, 1), new T.MeshBasicMaterial({ map: new T.CanvasTexture(sc), transparent: true, depthWrite: false, toneMapped: false })); shadow.rotation.x = -1.35; scene.add(shadow);
  flies = Array.from({ length: 16 }, (_, i) => { const m = new T.Mesh(S, new T.MeshBasicMaterial({ color: 0xc9ff8a, transparent: true, opacity: 0 })); m.scale.setScalar(0.012 + (i % 4) * 0.006); m.userData = { a: i * 2.4, r: 1.15 + (i % 5) * 0.2, y: ((i * 0.37) % 2.4) - 1.1, s: 0.12 + (i % 3) * 0.07 }; scene.add(m); return m; });
  const el = R.domElement; el.setAttribute('role', 'img');
  addEventListener('pointermove', (e) => {
    if (!host?.isConnected) return; const r = host.getBoundingClientRect();
    aim.x = Math.max(-1, Math.min(1, (e.clientX - r.left - r.width / 2) / (innerWidth / 2))); aim.y = Math.max(-1, Math.min(1, (e.clientY - r.top - r.height * 0.4) / (innerHeight / 2)));
    if (down) { spin.v = (e.clientX - down.x) * 0.012; spin.a += spin.v; down.x = e.clientX; down.moved += Math.abs(spin.v); }
  }, { passive: true });
  el.addEventListener('pointerdown', (e) => { down = { x: e.clientX, moved: 0 }; el.setPointerCapture(e.pointerId); });
  const up = () => { if (down && down.moved < 0.08) hop.v = 3.1; down = null; };
  el.addEventListener('pointerup', up); el.addEventListener('pointercancel', () => { down = null; });
  document.addEventListener('visibilitychange', () => (document.hidden ? stop() : host?.isConnected && go()));
  new ResizeObserver(size).observe(el);
}
function size() {
  const w = host?.clientWidth, h = host?.clientHeight; if (!w || !h) return;
  R.setPixelRatio(Math.min(2, devicePixelRatio || 1)); R.setSize(w, h, false); cam.aspect = w / h; cam.position.z = 7.4 * Math.max(1, 0.72 / cam.aspect); cam.updateProjectionMatrix();
}
function frame(t) {
  raf = 0; if (!host?.isConnected) return;
  const dt = Math.min(0.04, (t - last) / 1000 || 0.016); last = t;
  const ease = 1 - Math.exp(-dt * 7); now.x += (aim.x - now.x) * ease; now.y += (aim.y - now.y) * ease;
  if (!down) { spin.a += spin.v; spin.v *= Math.exp(-dt * 3); const home = Math.round(spin.a / (Math.PI * 2)) * Math.PI * 2; if (Math.abs(spin.v) < 0.01) spin.a += (home - spin.a) * (1 - Math.exp(-dt * 2.2)); }
  hop.v -= 11 * dt; hop.y += hop.v * dt; if (hop.y < 0) { hop.y = 0; hop.v = hop.v < -1 ? -hop.v * 0.32 : 0; }
  // Switching figures: shrink away with a twist, then spring back in as the other one.
  if (calm.matches) { pop.x = 1; if (next) swap(); }
  else { if (next && pop.x < 0.14) { swap(); pop.x = 0.14; pop.v = 5; pop.to = 1; spin.a = -2.4; } pop.v += ((pop.to - pop.x) * (pop.to ? 150 : 420) - pop.v * (pop.to ? 13 : 30)) * dt; pop.x = Math.max(0.02, pop.x + pop.v * dt); }
  const m = models[cur], idle = calm.matches ? 0 : Math.sin(t / 900);
  m.head.rotation.set(now.y * 0.34, now.x * 0.75, -now.x * 0.06 + idle * 0.015);
  stand.rotation.set(now.y * 0.08, spin.a + now.x * 0.3, 0);
  const sq = 1 + Math.max(-0.08, Math.min(0.08, hop.v * 0.02)) * (hop.y > 0 ? 1 : 0) + idle * 0.006; stand.scale.set(pop.x / Math.sqrt(sq), pop.x * sq, pop.x / Math.sqrt(sq)); stand.position.y = hop.y;
  dark += (darkTo - dark) * (1 - Math.exp(-dt * 5)); keyLight.intensity = 1.5 * (1 - dark * 0.97); fill.intensity = 0.8 * (1 - dark * 0.97); scene.environmentIntensity = 1 - dark * 0.95;
  if (t > blinkAt + 170) blinkAt = t + 1800 + Math.random() * 3200;
  const lid = calm.matches || t < blinkAt ? 1 : Math.max(0.08, Math.abs((t - blinkAt - 85) / 85)); for (const e of m.eyes) e.scale.y = (e.userData.h || 1) * lid;
  const w = (2.1 - hop.y * 0.9) * pop.x; shadow.position.y = m.floor * pop.x - 0.02; shadow.scale.set(Math.max(0.2, w), Math.max(0.2, w), 1); shadow.material.opacity = Math.max(0, 1 - hop.y * 0.8) * (1 - dark);
  for (const f of flies) { const u = f.userData, k = calm.matches ? u.a : u.a + (t / 1000) * u.s; f.position.set(Math.cos(k) * u.r, u.y + Math.sin(k * 2.3) * 0.22, Math.sin(k) * 0.8); f.material.opacity = cur === 'smiski' ? dark * (0.35 + 0.65 * Math.abs(Math.sin(k * 5))) : 0; }
  for (const x of m.mats) x.userData.glow.value = cur === 'smiski' ? dark : 0;
  R.render(scene, cam); go();
}
const go = () => { if (!raf) raf = requestAnimationFrame(frame); };
const stop = () => { cancelAnimationFrame(raf); raf = 0; };
function swap() { stand.clear(); stand.add(models[next].g); cur = next; next = null; label(); }
function label() { R.domElement.setAttribute('aria-label', cur === 'sonny' ? '3D cherub figure in a pink bunny hood' : '3D pale green figure hugging its knees'); }
export const cheer = () => { if (R) { hop.v = 3.4; spin.v = 0.32; } };
export function show(el, which, lightsOff) {
  if (!R) init();
  models[which] ??= which === 'sonny' ? angel() : hider();
  if (!cur) { next = which; swap(); } else if (which !== cur) { next = which; pop.to = 0; spin.v = 0.22; } else { next = null; pop.to = 1; }
  darkTo = lightsOff ? 1 : 0; host = el; if (R.domElement.parentNode !== el) el.append(R.domElement); size(); go();
}
