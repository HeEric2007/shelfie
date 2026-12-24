// The app's colors. This runs before anything is drawn, so the app never flashes the wrong ones.
// A theme is only a few numbers: the hue and strength of the background, and the hue and strength of the buttons. Every color on
// the screen is worked out from those at a fixed lightness, so text stays easy to read in all of them, also in the ones people make.
globalThis.look = (() => {
  const THEMES = { // name, background hue and strength, button hue and strength
    forest: ['Forest', 151, 1, 135, 0.166], rose: ['Rose', 2, 1, 4, 0.095], sakura: ['Sakura', 350, 0.18, 358, 0.11], berry: ['Strawberry', 18, 1.2, 25, 0.12],
    peach: ['Peach', 42, 0.9, 58, 0.11], honey: ['Honey', 78, 0.85, 88, 0.15], matcha: ['Matcha latte', 70, 0.5, 125, 0.14], mint: ['Mint', 178, 0.9, 170, 0.12],
    ocean: ['Ocean', 236, 1, 225, 0.1], blue: ['Blueberry', 268, 1.15, 272, 0.085], lilac: ['Lavender', 300, 1, 306, 0.11], grape: ['Grape', 326, 1.15, 330, 0.13],
    candy: ['Cotton candy', 246, 0.9, 352, 0.11], sunset: ['Sunset', 315, 0.95, 55, 0.12], melon: ['Watermelon', 152, 0.9, 14, 0.12], starry: ['Starry night', 276, 1, 92, 0.15],
    cocoa: ['Cocoa', 48, 0.6, 62, 0.075], moon: ['Moon', 260, 0.1, 260, 0.015],
  };
  const MODES = { light: 'Light', dim: 'Dim', dark: 'Dark' };
  // How light each part is and how strong its color, in every mode.
  const PARTS = {
    dark: { card: [0.257, 0.034], hi: [0.339, 0.056], edge: [0.164, 0.01], ink: [0.967, 0.03], soft: [0.8, 0.055], line: [0.406, 0.05], ledge: [0.485, 0.061], ledge2: [0.322, 0.045], glow: [0.495, 0.09], field: [0.315, 0.044], tab: [0.378, 0.053] },
    dim: { card: [0.428, 0.073], hi: [0.485, 0.084], edge: [0.381, 0.066], ink: [0.974, 0.013], soft: [0.885, 0.047], line: [0.567, 0.074], ledge: [0.689, 0.077], ledge2: [0.482, 0.077], glow: [0.554, 0.106], field: [0.395, 0.068], tab: [0.512, 0.088] },
    light: { card: [1, 0], hi: [0.98, 0.024], edge: [0.83, 0.108], ink: [0.26, 0.06], soft: [0.408, 0.086], line: [0.87, 0.06], ledge: [1, 0], ledge2: [0.733, 0.127], glow: [0.93, 0.06], field: [0.97, 0.026], tab: [1, 0] },
  };
  const channels = (l, c, h) => {
    const a = c * Math.cos(h * Math.PI / 180), b = c * Math.sin(h * Math.PI / 180), x = (l + 0.3963377774 * a + 0.2158037573 * b) ** 3, y = (l - 0.1055613458 * a - 0.0638541728 * b) ** 3, z = (l - 0.0894841775 * a - 1.291485548 * b) ** 3;
    return [4.0767416621 * x - 3.3077115913 * y + 0.2309699292 * z, -1.2684380046 * x + 2.6097574011 * y - 0.3413193965 * z, -0.0041960863 * x - 0.7034186147 * y + 1.707614701 * z];
  };
  // The strongest version of the color a screen can show.
  const color = (l, c, h) => {
    const fits = (k) => channels(l, k, h).every((v) => v > -0.0005 && v < 1.0005); let k = c;
    if (!fits(k)) { let low = 0, high = k; for (let i = 0; i < 12; i++) { k = (low + high) / 2; if (fits(k)) low = k; else high = k; } k = low; }
    return `#${channels(l, k, h).map((v) => { const u = Math.min(1, Math.max(0, v)); return Math.round(255 * (u <= 0.0031308 ? 12.92 * u : 1.055 * u ** (1 / 2.4) - 0.055)).toString(16).padStart(2, '0'); }).join('')}`;
  };
  const num = (n, low, high, or) => (Number.isFinite(n) ? Math.min(high, Math.max(low, n)) : or);
  const clean = (o) => ({ t: o?.t === 'own' || Object.hasOwn(THEMES, o?.t) ? o.t : 'forest', m: Object.hasOwn(MODES, o?.m) ? o.m : 'dark', h: num(o?.h, 0, 360, 200), c: num(o?.c, 0, 1.5, 1), a: num(o?.a, 0, 360, 330) });
  function palette(o) {
    const { t, m, h, c, a } = clean(o), [, bh, bc, ah, ac] = t === 'own' ? ['', h, c, a, 0.12] : THEMES[t], p = {}, lit = m === 'light';
    for (const [k, [l, s]] of Object.entries(PARTS[m])) p[k] = color(l, s * bc, bh);
    p.cherry = color(lit ? 0.5 : 0.843, lit ? Math.min(0.19, ac * 1.4) : ac, ah); p['on-cherry'] = lit ? '#ffffff' : color(m === 'dim' ? 0.268 : 0.2, 0.05, ah);
    p.series = lit ? p.cherry : color(0.862, ac * 0.9, ah); p.fill = lit ? color(0.67, ac * 1.4, ah) : p.cherry; p.bar = p.card;
    p.bad = { light: '#a3123a', dim: '#ffd0c4', dark: '#ff9d9d' }[m]; p.glass = `rgba(255,255,255,${{ light: 0.5, dim: 0.12, dark: 0.09 }[m]})`;
    return p;
  }
  let now = clean(null), fresh = true;
  try { const s = JSON.parse(localStorage.getItem('shelfie-look')); fresh = !s; now = clean(s || { m: localStorage.getItem('shelfie-lights') === 'on' ? 'light' : 'dark' }); } catch { /* private tab, or unreadable: the usual colors */ }
  function paint() {
    const root = document.documentElement, p = palette(now); root.toggleAttribute('data-dark', now.m !== 'light'); root.dataset.mode = now.m;
    for (const [k, v] of Object.entries(p)) root.style.setProperty(`--${k}`, v);
    root.style.setProperty('--page', p.edge); return p.edge;
  }
  const first = paint(), tag = document.querySelector('meta[name=theme-color]'); if (tag) tag.content = first;
  return { THEMES, MODES, palette, clean, first, get now() { return now; }, get fresh() { return fresh; },
    set(o) { now = clean({ ...now, ...o }); fresh = false; try { localStorage.setItem('shelfie-look', JSON.stringify(now)); } catch { /* lasts until it closes */ } return paint(); } };
})();
