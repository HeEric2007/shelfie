// The 3D figures on the home page. Shapes are blended spheres and capsules, meshed once at load.
import * as T from '../vendor/three-lite.js';

/* ---- soft sculpting: signed distances blended together, then surface nets ---- */
const ball = (x, y, z, r, sx = 1, sy = 1, sz = 1) => (p, q, s) => (Math.hypot((p - x) / sx, (q - y) / sy, (s - z) / sz) - r) * Math.min(sx, sy, sz);
const limb = (a, b, ra, rb) => {
  const d = b.map((v, i) => v - a[i]), l = d[0] ** 2 + d[1] ** 2 + d[2] ** 2;
  const [ax, ay, az] = a, [dx, dy, dz] = d;
  return (x, y, z) => { const p = x - ax, q = y - ay, s = z - az, t = Math.min(1, Math.max(0, (p * dx + q * dy + s * dz) / l)); return Math.hypot(p - dx * t, q - dy * t, s - dz * t) - (ra + (rb - ra) * t); };
};
const blend = (parts, k) => (x, y, z) => { let a = 9; for (const f of parts) { const b = f(x, y, z), h = Math.max(k - Math.abs(a - b), 0) / k; a = Math.min(a, b) - (h * h * k) / 4; } return a; };
const cut = (a, b, k = 0.07) => (x, y, z) => { const p = a(x, y, z), q = -b(x, y, z), h = Math.max(k - Math.abs(p - q), 0) / k; return Math.max(p, q) + (h * h * k) / 4; };

// Lets the page draw and respond between pieces of work.
const rest = () => new Promise((r) => setTimeout(r));
const mesh = async (...a) => { await rest(); return sculpt(...a); };
function sculpt(f, min, max, step) {
  const n = min.map((m, i) => Math.ceil((max[i] - m) / step) + 1), [X, Y, Z] = n, v = new Float32Array(X * Y * Z), at = (i, j, k) => i + X * (j + Y * k);
  // Distances say how far the surface is, so blocks of 4x4x4 points that cannot touch it are filled in one go.
  const far = step * (1.5 * Math.sqrt(3) + 1) * 1.15;
  for (let K = 0; K < Z; K += 4) for (let J = 0; J < Y; J += 4) for (let I = 0; I < X; I += 4) {
    const mid = f(min[0] + (I + 1.5) * step, min[1] + (J + 1.5) * step, min[2] + (K + 1.5) * step), skip = Math.abs(mid) > far;
    for (let k = K; k < Math.min(Z, K + 4); k++) for (let j = J; j < Math.min(Y, J + 4); j++) for (let i = I; i < Math.min(X, I + 4); i++) v[at(i, j, k)] = skip ? mid : f(min[0] + i * step, min[1] + j * step, min[2] + k * step);
  }
  const id = new Int32Array(v.length).fill(-1), pos = [], idx = [];
  for (let k = 0; k < Z - 1; k++) for (let j = 0; j < Y - 1; j++) for (let i = 0; i < X - 1; i++) {
    const o = at(i, j, k), s0 = v[o] < 0, W = X * Y;
    if (s0 === v[o + 1] < 0 && s0 === v[o + X] < 0 && s0 === v[o + X + 1] < 0 && s0 === v[o + W] < 0 && s0 === v[o + W + 1] < 0 && s0 === v[o + W + X] < 0 && s0 === v[o + W + X + 1] < 0) continue;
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

// Finds the surface in front of (x, y) so painted details sit exactly on it.
const UP = new T.Vector3(0, 0, 1);
function paint(to, f, x, y, lift = 0) {
  let z = 1.4; while (z > -1 && f(x, y, z) > 0.0005) z -= Math.max(0.0008, f(x, y, z) * 0.7);
  const e = 0.01, n = new T.Vector3(f(x + e, y, z) - f(x - e, y, z), f(x, y + e, z) - f(x, y - e, z), f(x, y, z + e) - f(x, y, z - e)).normalize();
  const g = new T.Group(); g.position.set(x, y, z).addScaledVector(n, lift); g.quaternion.setFromUnitVectors(UP, n); to.add(g); return g;
}
const line = (to, len, r, mat, x, y, turn) => { const m = add(to, new T.CapsuleGeometry(r, len, 5, 10), mat, x, y, 0.004); m.rotation.z = turn; return m; };

// A little vinyl angel in a bunny cap, sculpted here for Shelfie: big head, sideways glance, open arms, tiny wings.
async function angel() {
  const g = new T.Group(), head = new T.Group(), eyes = [], looks = [], ears = [], both = (f) => [f(1), f(-1)];
  const vinyl = { roughness: 0.5, clearcoat: 0.35, clearcoatRoughness: 0.4, envMapIntensity: 0.55 };
  const skin = jelly(0xffd6bd, 0xffe9dc, vinyl), face = jelly(0xffffff, 0xffe9dc, { ...vinyl, vertexColors: true }), cap = jelly(0xf590b4, 0xffd3e2, vinyl), inner = jelly(0xfff4f6, 0xffffff, vinyl), wing = jelly(0xffffff, 0xffffff, vinyl);
  const flat = (color) => new T.MeshPhysicalMaterial({ color, roughness: 0.35, clearcoat: 0.6 }), brown = flat(0x8a5236), lash = flat(0x3a2622), lip = flat(0xee8f97), sclera = flat(0xffffff), iris = flat(0x161a2c);
  const body = cut(blend([ball(0, -0.12, 0, 0.25, 1, 1.1, 0.84), ball(0, -0.5, 0.02, 0.33, 1, 1.08, 0.78),
    ...both((s) => limb([s * 0.17, -0.72, 0.01], [s * 0.196, -1.2, 0.01], 0.16, 0.122)), ...both((s) => ball(s * 0.2, -1.24, 0.07, 0.124, 1, 0.7, 1.4)),
    ...both((s) => limb([s * 0.2, 0.0, 0], [s * 0.4, -0.3, 0.04], 0.1, 0.082)), ...both((s) => limb([s * 0.4, -0.3, 0.04], [s * 0.56, -0.42, 0.1], 0.08, 0.052)), ...both((s) => ball(s * 0.61, -0.435, 0.12, 0.06, 1.35, 0.62, 1.1))], 0.07), (x, y) => y + 1.29, 0.04);
  add(g, await mesh(body, [-0.8, -1.4, -0.45], [0.8, 0.26, 0.45], 0.027), skin);
  for (const s of [1, -1]) {
    const w = add(g, wings.g ??= await mesh(blend([ball(0.12, 0.05, 0, 0.1, 1.2, 0.9, 0.42), ball(0.22, 0.13, 0, 0.085, 1.15, 0.9, 0.42), ball(0.15, -0.05, 0, 0.07, 1.2, 0.8, 0.42)], 0.05), [-0.08, -0.2, -0.1], [0.4, 0.3, 0.1], 0.02), wing, s * 0.07, -0.1, -0.21);
    w.scale.x = s; w.rotation.y = s * 0.45;
  }
  // An egg of a head: round on top, soft cheeks, small chin.
  const parts = (o) => [ball(0, 0.07, -0.02, 0.4 + o, 1, 1.03, 0.97), ball(0, -0.2, 0.05, 0.3 + o, 1.02, 0.92, 0.98), ...both((s) => ball(s * 0.13, -0.24, 0.13, 0.2 + o))];
  const skull = blend(parts(0), 0.14), fm = await mesh(skull, [-0.5, -0.6, -0.5], [0.5, 0.56, 0.5], 0.026);
  const P = fm.attributes.position, col = new Float32Array(P.count * 3), tone = new T.Color(0xffd6bd), blush = new T.Color(0xff9fa6), c = new T.Color();
  for (let i = 0; i < P.count; i++) { const x = Math.abs(P.getX(i)), y = P.getY(i); c.copy(tone).lerp(blush, P.getZ(i) > 0 ? 0.55 * Math.exp(-((Math.hypot(x - 0.24, (y + 0.27) * 1.25) / 0.085) ** 2)) : 0).toArray(col, i * 3); }
  fm.setAttribute('color', new T.BufferAttribute(col, 3)); add(head, fm, face);
  // The cap is the same head a little bigger, opened in front in an arch.
  add(head, await mesh(cut(blend(parts(0.022), 0.14), ball(0, -0.3, 0.42, 1, 0.375, 0.42, 0.52), 0.032), [-0.52, -0.62, -0.52], [0.52, 0.58, 0.52], 0.0175), cap);
  // A leaf shape: narrow at the bottom, widest a little below the middle, ending in a soft point.
  const petal = (w, h, d) => (x, y, z) => { const t = Math.min(1, Math.max(0, y / h)), k = 0.16 + 0.84 * Math.sin(Math.PI * t ** 0.85) ** 0.8 * (1 - 0.18 * t) - 0.13 * t ** 10, a = w * k, b = d * (0.35 + 0.65 * k), q = Math.hypot(x / a, z / b); return Math.max((q - 1) * b * 0.8, Math.max(-y, y - h) * 0.8); };
  const ear = await mesh(petal(0.135, 0.84, 0.062), [-0.17, -0.04, -0.1], [0.17, 0.9, 0.1], 0.019), lining = await mesh(petal(0.075, 0.6, 0.03), [-0.1, -0.03, -0.05], [0.1, 0.64, 0.05], 0.014);
  for (const s of [1, -1]) {
    const e = new T.Group(); e.position.set(s * 0.165, 0.37, -0.03); add(e, ear, cap); add(e, lining, inner, 0, 0.14, 0.042); head.add(e); ears.push(e); Object.assign(e.userData, { s, max: 0.18 });
    const eye = paint(head, skull, s * 0.165, -0.13); eyes.push(eye);
    add(eye, S, sclera, 0, 0, 0, 0.079, 0.063, 0.011); const ball2 = new T.Group(); eye.add(ball2); looks.push(ball2);
    add(ball2, S, iris, 0.01, 0, 0.004, 0.051, 0.056, 0.013); add(ball2, S, white, 0.028, 0.022, 0.0165, 0.012, 0.013, 0.003);
    const lid = add(eye, new T.TorusGeometry(0.075, 0.0065, 6, 24, 2.3), lash, 0, -0.012, 0.008); lid.rotation.z = Math.PI / 2 - 1.15;
    for (const [a, r] of [[0.95, 0.1], [0.62, 0.105], [0.3, 0.1]]) line(eye, 0.024, 0.0042, lash, s * Math.cos(a) * r, Math.sin(a) * r * 0.85, s * (a - Math.PI / 2));
    line(paint(head, skull, s * 0.195, 0.035), 0.022, 0.0085, brown, 0, 0, s * 1.25);
  }
  add(paint(head, skull, 0, -0.245), S, skin, 0, 0, 0, 0.03, 0.022, 0.022);
  const mouth = paint(head, skull, 0, -0.335, -0.004), m = add(mouth, new T.TorusGeometry(0.13, 0.0095, 8, 24, 1.0), lip, 0, 0.128, 0.004); m.rotation.z = -Math.PI / 2 - 0.5; m.scale.z = 0.7;
  head.position.set(0, 0.57, 0.02); g.add(head); g.scale.setScalar(0.94); g.position.y = 0.03;
  return { g, head, eyes, looks, ears, floor: -1.18, wide: 1.5, mats: [skin, face, cap, inner, wing] };
}
const wings = {};
async function hider() {
  const eyes = [];
  const g = new T.Group(), head = new T.Group(), skin = jelly(0xc3da76, 0xf0ffb8);
  // Sitting and hugging its knees.
  const body = blend([ball(0, -0.42, -0.08, 0.42, 1, 0.9, 0.9), ball(0, 0, -0.05, 0.34, 1, 1.1, 0.85), limb([0.2, -0.62, 0.02], [0.19, -0.1, 0.5], 0.2, 0.17), limb([-0.2, -0.62, 0.02], [-0.19, -0.1, 0.5], 0.2, 0.17),
    limb([0.19, -0.1, 0.5], [0.18, -0.7, 0.58], 0.165, 0.13), limb([-0.19, -0.1, 0.5], [-0.18, -0.7, 0.58], 0.165, 0.13), ball(0.18, -0.77, 0.68, 0.13, 1, 0.75, 1.5), ball(-0.18, -0.77, 0.68, 0.13, 1, 0.75, 1.5),
    limb([0.32, 0.14, 0], [0.47, -0.18, 0.34], 0.13, 0.11), limb([-0.32, 0.14, 0], [-0.47, -0.18, 0.34], 0.13, 0.11), limb([0.47, -0.18, 0.34], [0.07, -0.26, 0.74], 0.11, 0.105), limb([-0.47, -0.18, 0.34], [-0.07, -0.3, 0.72], 0.11, 0.105)], 0.075);
  add(g, await mesh(body, [-0.75, -1.05, -0.65], [0.75, 0.55, 1.05], 0.036), skin);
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
  gr.addColorStop(0, 'rgba(20,4,12,.5)'); gr.addColorStop(1, 'rgba(20,4,12,0)'); sg.fillStyle = gr; sg.fillRect(0, 0, 128, 128);
  shadow = new T.Mesh(new T.PlaneGeometry(1, 1), new T.MeshBasicMaterial({ map: new T.CanvasTexture(sc), transparent: true, depthWrite: false, toneMapped: false })); shadow.rotation.x = -1.35; scene.add(shadow);
  flies = Array.from({ length: 16 }, (_, i) => { const m = new T.Mesh(S, new T.MeshBasicMaterial({ color: 0xc9ff8a, transparent: true, opacity: 0 })); m.scale.setScalar(0.012 + (i % 4) * 0.006); m.userData = { a: i * 2.4, r: 1.15 + (i % 5) * 0.2, y: ((i * 0.37) % 2.4) - 1.1, s: 0.12 + (i % 3) * 0.07 }; scene.add(m); return m; });
  const el = R.domElement; el.setAttribute('role', 'img');
  addEventListener('pointermove', (e) => {
    if (!host?.isConnected) return; const r = host.getBoundingClientRect();
    aim.x = Math.max(-1, Math.min(1, (e.clientX - r.left - r.width / 2) / (innerWidth / 2))); aim.y = Math.max(-1, Math.min(1, (e.clientY - r.top - r.height * 0.4) / (innerHeight / 2)));
    if (down) { spin.v = (e.clientX - down.x) * 0.012; spin.a += spin.v; down.x = e.clientX; down.moved += Math.abs(spin.v); }
  }, { passive: true });
  el.addEventListener('pointerdown', (e) => { down = { x: e.clientX, moved: 0 }; el.setPointerCapture(e.pointerId); });
  // One hop at a time, with a short rest in between.
  let rest = 0; const up = () => { const t = performance.now(); if (down && down.moved < 0.08 && !hop.y && t > rest) { hop.v = 3.1; rest = t + 1500; } down = null; };
  el.addEventListener('pointerup', up); el.addEventListener('pointercancel', () => { down = null; });
  document.addEventListener('visibilitychange', () => (document.hidden ? stop() : host?.isConnected && go()));
  new ResizeObserver(size).observe(el);
  // Scrolled out of sight, it rests.
  new IntersectionObserver((l) => { seen = l.at(-1).isIntersecting; if (seen && host?.isConnected) go(); }).observe(el);
}
let sized = '', skip = false, seen = true;
function size() {
  const w = host?.clientWidth, h = host?.clientHeight; if (!w || !h) return;
  const key = `${w}x${h}x${devicePixelRatio}`; if (key === sized) return; sized = key; // resizing wipes the picture
  R.setPixelRatio(Math.min(2, devicePixelRatio || 1)); R.setSize(w, h, false); cam.aspect = w / h; cam.position.z = 7.4 * Math.max(1, 0.72 / cam.aspect); cam.updateProjectionMatrix();
}
function frame(t) {
  raf = 0; if (!cur || !seen || !host?.isConnected) return;
  // Standing still needs half the frames, which saves battery.
  const busy = down || next || hop.y > 0 || Math.abs(spin.v) > 0.01 || Math.abs(pop.x - 1) > 0.01 || Math.abs(aim.x - now.x) + Math.abs(aim.y - now.y) > 0.02 || Math.abs(dark - darkTo) > 0.01; skip = !busy && !skip; if (skip && t > blinkAt + 170 === t > blinkAt) return go();
  const dt = Math.min(0.04, (t - last) / 1000 || 0.016); last = t;
  const ease = 1 - Math.exp(-dt * 7); now.x += (aim.x - now.x) * ease; now.y += (aim.y - now.y) * ease;
  if (!down) { spin.a += spin.v; spin.v *= Math.exp(-dt * 3); const home = Math.round(spin.a / (Math.PI * 2)) * Math.PI * 2; if (Math.abs(spin.v) < 0.01) spin.a += (home - spin.a) * (1 - Math.exp(-dt * 2.2)); }
  hop.v -= 11 * dt; hop.y += hop.v * dt; if (hop.y < 0) { hop.y = 0; hop.v = 0; }
  // Switching figures: shrink away with a twist, then spring back in as the other one.
  if (calm.matches) { pop.x = 1; if (next) swap(); }
  else { if (next && pop.x < 0.14) { swap(); pop.x = 0.14; pop.v = 5; pop.to = 1; spin.a = -2.4; } pop.v += ((pop.to - pop.x) * (pop.to ? 150 : 420) - pop.v * (pop.to ? 13 : 30)) * dt; pop.x = Math.max(0.02, pop.x + pop.v * dt); }
  const m = models[cur], idle = calm.matches ? 0 : Math.sin(t / 900);
  const yaw = m.yaw || 0, tip = m.pitch || 0;
  m.head.rotation.set(now.y * (yaw ? 0.2 : 0.34) - tip * 0.7, now.x * (yaw ? 0.55 : 0.75) - yaw * 0.85, -now.x * 0.06 + (yaw ? 0.07 : 0) + idle * 0.02);
  stand.rotation.set(now.y * 0.08 + tip, spin.a + now.x * 0.3 + yaw, 0);
  // Never quite straight ahead: that sideways glance is the charm.
  for (const l of m.looks || []) l.position.set(Math.max(-0.02, Math.min(0.02, 0.012 + now.x * 0.03)), -now.y * 0.014, 0);
  // Ears trail behind whatever the body does.
  for (const e of m.ears || []) { const u = e.userData, swing = calm.matches ? 0 : Math.sin(t / 700) * 0.04 + spin.v * 0.9 + hop.v * 0.09; u.r = (u.r || 0) + (swing - (u.r || 0)) * ease; e.rotation.z = u.s * Math.max(-(u.max || 0.5), Math.min(u.max || 0.9, u.r)); }
  const sq = 1 + Math.max(-0.08, Math.min(0.08, hop.v * 0.02)) * (hop.y > 0 ? 1 : 0) + idle * 0.006; stand.scale.set(pop.x / Math.sqrt(sq), pop.x * sq, pop.x / Math.sqrt(sq)); stand.position.y = hop.y;
  dark += (darkTo - dark) * (1 - Math.exp(-dt * 5)); keyLight.intensity = 1.5 * (1 - dark * 0.97); fill.intensity = 0.8 * (1 - dark * 0.97); scene.environmentIntensity = 1 - dark * 0.95;
  if (t > blinkAt + 170) blinkAt = t + 1800 + Math.random() * 3200;
  const lid = calm.matches || t < blinkAt ? 1 : Math.max(0.08, Math.abs((t - blinkAt - 85) / 85)); for (const e of m.eyes) e.scale.y = (e.userData.h || 1) * lid;
  const w = ((m.wide || 2.1) - hop.y * 0.9) * pop.x; shadow.position.y = m.floor * pop.x - 0.02; shadow.scale.set(Math.max(0.2, w), Math.max(0.2, w), 1); shadow.material.opacity = Math.max(0, 1 - hop.y * 0.8) * (1 - dark);
  for (const f of flies) { const u = f.userData, k = calm.matches ? u.a : u.a + (t / 1000) * u.s; f.position.set(Math.cos(k) * u.r, u.y + Math.sin(k * 2.3) * 0.22, Math.sin(k) * 0.8); f.material.opacity = cur === 'smiski' ? dark * (0.35 + 0.65 * Math.abs(Math.sin(k * 5))) : 0; }
  for (const x of m.mats) x.userData.glow.value = cur === 'smiski' ? dark : 0;
  R.render(scene, cam); go();
}
const go = () => { if (!raf) raf = requestAnimationFrame(frame); };
const stop = () => { cancelAnimationFrame(raf); raf = 0; };
function swap() { stand.clear(); stand.add(models[next].g); cur = next; next = null; label(); }
function label() { R.domElement.setAttribute('aria-label', cur === 'sonny' ? '3D baby angel figure in a pink bunny cap' : '3D pale green figure hugging its knees'); }
export const cheer = () => { if (R) { hop.v = 3.4; spin.v = 0.32; } };
const making = {}, make = (which) => (making[which] ??= (which === 'sonny' ? angel() : hider()).then((m) => { models[which] = m; }));
let want;
export async function show(el, which, lightsOff) {
  want = which; darkTo = lightsOff ? 1 : 0; host = el;
  if (!R) { await new Promise((r) => requestAnimationFrame(() => setTimeout(r))); if (!R) init(); } // page first, figure second
  if (!models[which]) await make(which);
  if (want !== which || host !== el) return; // switched again meanwhile
  if (!cur) { next = which; swap(); } else if (which !== cur) { next = which; pop.to = 0; spin.v = 0.22; } else { next = null; pop.to = 1; }
  if (R.domElement.parentNode !== el) el.append(R.domElement); size(); cancelAnimationFrame(raf); skip = seen = true; frame(performance.now()); // draws now, so there is never an empty moment
  setTimeout(() => make(which === 'sonny' ? 'smiski' : 'sonny').catch(() => {}), 1500); // so the first switch is instant
}
