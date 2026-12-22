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

// Pom, Shelfie's own mascot: a round, droopy-eared creature with a sprout on its head, hugging a star.
async function pom() {
  const g = new T.Group(), head = new T.Group(), eyes = [], looks = [], kicks = [], both = (f) => [f(1), f(-1)];
  const soft = { roughness: 0.42, clearcoat: 0.7, clearcoatRoughness: 0.25, envMapIntensity: 0.55 };
  const coat = jelly(0xf28fb0, 0xffd9e6, soft), face = jelly(0xffffff, 0xffe4ec, { ...soft, vertexColors: true }), tip = jelly(0xb79be8, 0xe6dbff, soft), gold = jelly(0xffc94d, 0xffefb0, { roughness: 0.3 }), leaf = jelly(0x6cc28a, 0xc8f2d2, soft);
  // One bean of a body with stubby feet and a puff of a tail.
  const body = blend([ball(0, -0.52, 0, 0.47, 1.06, 0.94, 0.94), ball(0, -0.18, -0.02, 0.36, 1, 1, 0.92), ...both((s) => ball(s * 0.25, -0.88, 0.2, 0.17, 1, 0.72, 1.45)), ball(0, -0.52, -0.5, 0.15),
    ...both((s) => limb([s * 0.36, -0.2, 0.06], [s * 0.4, -0.42, 0.34], 0.125, 0.12)), ...both((s) => limb([s * 0.4, -0.42, 0.34], [s * 0.2, -0.44, 0.52], 0.12, 0.115))], 0.1);
  add(g, await mesh(body, [-0.75, -1.08, -0.75], [0.75, 0.3, 0.75], 0.034), coat);
  // Distance to a five-pointed star: fold the plane until one edge is left.
  const five = (x, y) => { const fold = (nx, ny) => { const k = 2 * Math.max(x * nx + y * ny, 0); x -= k * nx; y -= k * ny; }; x = Math.abs(x); fold(0.809, -0.588); fold(-0.809, -0.588); x = Math.abs(x); y -= 0.23; const ex = 0.588 * 0.5, ey = 0.809 * 0.5 - 1, h = Math.min(0.23, Math.max(0, (x * ex + y * ey) / (ex * ex + ey * ey))); return Math.hypot(x - ex * h, y - ey * h) * Math.sign(y * ex - x * ey); };
  const star = add(g, await mesh((x, y, z) => { const q = Math.max(0, five(x, y) + 0.03), h = Math.max(0, Math.abs(z) - 0.03); return Math.hypot(q, h) - 0.05; }, [-0.34, -0.34, -0.13], [0.34, 0.34, 0.13], 0.022), gold, 0, -0.38, 0.6); star.rotation.z = 0.16;

  // A wide head, flatter than a ball, with a pale mask over the lower half.
  const skull = blend([ball(0, 0, 0, 0.7, 1.12, 0.92, 0.95), ...both((s) => ball(s * 0.34, -0.2, 0.26, 0.36))], 0.16);
  const fm = await mesh(skull, [-0.95, -0.8, -0.8], [0.95, 0.8, 0.85], 0.034), P = fm.attributes.position, col = new Float32Array(P.count * 3), fur = new T.Color(0xf28fb0), pale = new T.Color(0xfff1ea), blush = new T.Color(0xff8fa3), c = new T.Color();
  for (let i = 0; i < P.count; i++) {
    const x = Math.abs(P.getX(i)), y = P.getY(i), z = P.getZ(i), lobe = Math.min(Math.hypot((x - 0.24) / 0.4, (y + 0.09) / 0.36), Math.hypot(x / 0.5, (y + 0.28) / 0.34)), k = z > 0 ? 1 - Math.min(1, Math.max(0, (lobe - 0.94) / 0.1)) : 0;
    c.copy(fur).lerp(pale, k).lerp(blush, k * Math.exp(-((Math.hypot(x - 0.46, (y + 0.24) * 1.3) / 0.13) ** 2)) * 0.6).toArray(col, i * 3);
  }
  fm.setAttribute('color', new T.BufferAttribute(col, 3)); add(head, fm, face);
  // Ears hang from the sides and swing.
  const ear = await mesh(blend([limb([0, 0, 0], [0.2, -0.2, 0], 0.13, 0.17), ball(0.27, -0.47, 0, 0.2, 0.95, 1.25, 0.6)], 0.14), [-0.2, -0.85, -0.25], [0.55, 0.2, 0.25], 0.03), pad = await mesh(ball(0, 0, 0, 0.15, 0.8, 1.25, 0.3), [-0.16, -0.22, -0.08], [0.16, 0.22, 0.08], 0.022);
  for (const s of [1, -1]) {
    const e = new T.Group(); e.position.set(s * 0.6, 0.36, -0.02); add(e, ear, coat).scale.x = s; add(e, pad, tip, s * 0.27, -0.49, 0.095); head.add(e); kicks.push(e); e.userData.s = s;
    const eye = paint(head, skull, s * 0.25, -0.07); eyes.push(eye); const iris = new T.Group(); eye.add(iris); looks.push(iris);
    add(iris, S, ink, 0, 0, 0.002, 0.068, 0.08, 0.026); add(iris, S, white, 0.02, 0.03, 0.026, 0.02, 0.022, 0.006); add(iris, S, white, -0.018, -0.03, 0.026, 0.009, 0.01, 0.005);
  }
  add(paint(head, skull, 0, -0.18), S, tip, 0, 0, 0.004, 0.05, 0.034, 0.03);
  for (const s of [1, -1]) { const m = add(paint(head, skull, s * 0.045, -0.245, 0.001), new T.TorusGeometry(0.045, 0.0095, 8, 20, 2.5), ink); m.rotation.z = -Math.PI / 2 - 1.25; }
  // A sprout with two leaves.
  add(head, await mesh(blend([limb([0, 0.6, 0], [0.03, 0.8, 0], 0.03, 0.024), ball(0.15, 0.86, 0, 0.11, 1.3, 0.62, 0.7), ball(-0.1, 0.84, 0, 0.085, 1.3, 0.62, 0.7)], 0.05), [-0.3, 0.52, -0.15], [0.36, 1, 0.15], 0.022), leaf);
  head.position.set(0, 0.5, 0.05); g.add(head);
  return { g, head, eyes, looks, ears: kicks, floor: -1.02, wide: 1.9, mats: [coat, face, tip, gold, leaf] };
}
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
  const up = () => { if (down && down.moved < 0.08) hop.v = 3.1; down = null; };
  el.addEventListener('pointerup', up); el.addEventListener('pointercancel', () => { down = null; });
  document.addEventListener('visibilitychange', () => (document.hidden ? stop() : host?.isConnected && go()));
  new ResizeObserver(size).observe(el);
}
let sized = '', skip = false;
function size() {
  const w = host?.clientWidth, h = host?.clientHeight; if (!w || !h) return;
  const key = `${w}x${h}x${devicePixelRatio}`; if (key === sized) return; sized = key; // resizing wipes the picture
  R.setPixelRatio(Math.min(2, devicePixelRatio || 1)); R.setSize(w, h, false); cam.aspect = w / h; cam.position.z = 7.4 * Math.max(1, 0.72 / cam.aspect); cam.updateProjectionMatrix();
}
function frame(t) {
  raf = 0; if (!cur || !host?.isConnected) return;
  // Standing still needs half the frames, which saves battery.
  const busy = down || next || hop.y > 0 || Math.abs(spin.v) > 0.01 || Math.abs(pop.x - 1) > 0.01 || Math.abs(aim.x - now.x) + Math.abs(aim.y - now.y) > 0.02 || Math.abs(dark - darkTo) > 0.01; skip = !busy && !skip; if (skip && t > blinkAt + 170 === t > blinkAt) return go();
  const dt = Math.min(0.04, (t - last) / 1000 || 0.016); last = t;
  const ease = 1 - Math.exp(-dt * 7); now.x += (aim.x - now.x) * ease; now.y += (aim.y - now.y) * ease;
  if (!down) { spin.a += spin.v; spin.v *= Math.exp(-dt * 3); const home = Math.round(spin.a / (Math.PI * 2)) * Math.PI * 2; if (Math.abs(spin.v) < 0.01) spin.a += (home - spin.a) * (1 - Math.exp(-dt * 2.2)); }
  hop.v -= 11 * dt; hop.y += hop.v * dt; if (hop.y < 0) { hop.y = 0; hop.v = hop.v < -1 ? -hop.v * 0.32 : 0; }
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
  for (const e of m.ears || []) { const u = e.userData, swing = calm.matches ? 0 : Math.sin(t / 700) * 0.04 + spin.v * 0.9 + hop.v * 0.09; u.r = (u.r || 0) + (swing - (u.r || 0)) * ease; e.rotation.z = u.s * Math.max(-0.5, Math.min(0.9, u.r)); }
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
function label() { R.domElement.setAttribute('aria-label', cur === 'sonny' ? 'Pom, a round pink creature with droopy ears, hugging a star' : '3D pale green figure hugging its knees'); }
export const cheer = () => { if (R) { hop.v = 3.4; spin.v = 0.32; } };
const making = {}, make = (which) => (making[which] ??= (which === 'sonny' ? pom() : hider()).then((m) => { models[which] = m; }));
let want;
export async function show(el, which, lightsOff) {
  want = which; darkTo = lightsOff ? 1 : 0; host = el;
  if (!R) { await new Promise((r) => requestAnimationFrame(() => setTimeout(r))); if (!R) init(); } // page first, figure second
  if (!models[which]) await make(which);
  if (want !== which || host !== el) return; // switched again meanwhile
  if (!cur) { next = which; swap(); } else if (which !== cur) { next = which; pop.to = 0; spin.v = 0.22; } else { next = null; pop.to = 1; }
  if (R.domElement.parentNode !== el) el.append(R.domElement); size(); cancelAnimationFrame(raf); skip = true; frame(performance.now()); // draws now, so there is never an empty moment
  setTimeout(() => make(which === 'sonny' ? 'smiski' : 'sonny').catch(() => {}), 1500); // so the first switch is instant
}
