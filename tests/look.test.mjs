// Every theme, and any theme someone could make, has to stay readable.
import test from 'node:test'; import assert from 'node:assert/strict'; import { readFileSync } from 'node:fs'; import vm from 'node:vm';
const style = {}, box = (saved) => { const ctx = { document: { documentElement: { toggleAttribute() {}, dataset: {}, style: { setProperty: (k, v) => { style[k] = v; } } }, querySelector: () => null }, localStorage: { getItem: (k) => saved[k] ?? null, setItem: (k, v) => { saved[k] = v; } } }; vm.createContext(ctx); vm.runInContext(readFileSync(new URL('../docs/js/look.js', import.meta.url), 'utf8'), ctx); return ctx.look; };
const light = (h) => { const [r, g, b] = [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4)); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
const apart = (a, b) => { const [x, y] = [light(a), light(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
const look = box({});
const NEED = [['ink', 'card', 5.5], ['ink', 'edge', 5.5], ['ink', 'hi', 5], ['ink', 'field', 5.5], ['soft', 'card', 4.5], ['soft', 'edge', 4.5], ['soft', 'field', 4.5], ['on-cherry', 'cherry', 4.5], ['cherry', 'card', 4.5], ['cherry', 'field', 4.5], ['ink', 'tab', 4.5], ['bad', 'card', 4.5]];
const check = (o, name) => { const p = look.palette(o); for (const v of Object.values(p)) assert.match(v, /^(#[0-9a-f]{6}|rgba\(255,255,255,[\d.]+\))$/); for (const [a, b, n] of NEED) assert.ok(apart(p[a], p[b]) >= n, `${name}: ${a} on ${b} is ${apart(p[a], p[b]).toFixed(2)}`); };
test('every theme is readable in every mode', () => { for (const t of Object.keys(look.THEMES)) for (const m of Object.keys(look.MODES)) check({ t, m }, `${t} ${m}`); });
test('any theme someone makes is readable', () => { for (const m of Object.keys(look.MODES)) for (let h = 0; h <= 360; h += 15) for (const c of [0, 0.5, 1, 1.5]) for (let a = 0; a <= 360; a += 30) check({ t: 'own', m, h, c, a }, `own ${m} ${h} ${c} ${a}`); });
test('saved colors are read back, older settings still count, and nonsense does no harm', () => {
  assert.equal(look.now.t, 'forest'); assert.equal(look.now.m, 'dark'); assert.equal(look.fresh, true); assert.equal(box({ 'shelfie-lights': 'on' }).now.m, 'light');
  const saved = {}; box(saved).set({ t: 'ocean', m: 'dim' }); assert.equal(box(saved).now.t, 'ocean'); assert.equal(box(saved).now.m, 'dim'); assert.equal(box(saved).fresh, false);
  for (const bad of ['{', '[]', 'null', '{"t":"constructor","m":"__proto__","h":"red;}","c":1e9,"a":null}']) { const l = box({ 'shelfie-look': bad }); assert.equal(l.now.t, 'forest'); assert.equal(l.now.m, 'dark'); assert.ok(l.now.c <= 1.5); }
});
