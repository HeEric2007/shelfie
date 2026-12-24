// Everything a room can be made of, and the check that every saved or received room goes through.
// Places are in thousandths of the room's width, so a room looks the same on every screen. A row of shelf is 400 high.
export const WALLS = Object.fromEntries(['Cream', 'Blush', 'Sage', 'Sky', 'Midnight', 'Peach stripes', 'Green stripes', 'Polka dots', 'Gingham', 'Flowers', 'Clouds', 'Starry night', 'Brick', 'Hearts', 'Leaves', 'Waves', 'Wood panels', 'Emerald', 'Strawberries', 'Tiles'].map((n, i) => [`w${i + 1}`, n]));
export const FLOORS = Object.fromEntries(['Oak', 'Walnut', 'Checkers', 'Pink checkers', 'Pink carpet', 'Grass', 'Sand', 'Snow', 'Marble', 'Night sky'].map((n, i) => [`f${i + 1}`, n]));
// The main color of each, shown underneath so no seams show between the tiles.
export const UNDER = { w1: '#f6e7d6', w2: '#ffdfe6', w3: '#dcefd4', w4: '#d9e8fb', w5: '#2b2a4a', w6: '#fff3ea', w7: '#e9f4e3', w8: '#ffe9ef', w9: '#fffaf3', w10: '#fff6dc', w11: '#cfe8ff', w12: '#262a52', w13: '#c9765a', w14: '#ffeef4', w15: '#eaf6f0', w16: '#f3ecff', w17: '#d8b48c', w18: '#3d5a45', w19: '#fff0f0', w20: '#cfeef0', f1: '#d0a070', f2: '#744b34', f3: '#8f8f95', f4: '#ffdfe8', f5: '#f3a9bd', f6: '#8cc46f', f7: '#f2dcae', f8: '#eef4fb', f9: '#e9e6f2', f10: '#3a3563' };
export const LIGHTS = { '': 'None', l1: 'Warm lights', l2: 'Rainbow lights', l3: 'Stars', l4: 'Hearts', l5: 'Paper lanterns', l6: 'Ivy' };
export const SHELVES = { white: ['White', '#fffdf9', '#d9cfc6'], oak: ['Oak', '#d8a873', '#a87848'], walnut: ['Walnut', '#8a5d3f', '#5b3a25'], pink: ['Pink', '#ffb3c6', '#e0819a'], mint: ['Mint', '#a8dcc0', '#74b394'], sky: ['Sky', '#a9cdf5', '#7aa3d4'], lilac: ['Lilac', '#cdb9f3', '#9f87d0'], butter: ['Butter', '#ffe193', '#dcb558'], red: ['Cherry', '#e4687a', '#b03f53'], black: ['Black', '#3a3743', '#1f1d26'], gold: ['Gold', '#e9c46a', '#b58a2e'], glass: ['Glass', '#ffffff99', '#ffffff55'], birch: ['Birch', '#f0dcbc', '#cfb088'], honey: ['Honey', '#f2b25c', '#c47f2c'], rose: ['Rose gold', '#eab6a6', '#bd8070'], peach: ['Peach', '#ffc9a3', '#e39a6c'], matcha: ['Matcha', '#b9cf85', '#87a052'], teal: ['Teal', '#5fb3b0', '#38817f'], navy: ['Navy', '#4a5a8f', '#2f3a63'], plum: ['Plum', '#8f5b86', '#633a5c'], silver: ['Silver', '#d5dae0', '#9aa3ae'], brick: ['Brick', '#c8694f', '#8f4431'] };
export const TIMES = { day: ['Day', '', 0], gold: ['Golden hour', '#ff9d52', 0.36], dream: ['Dreamy', '#c77dff', 0.34], night: ['Night', '#2f3575', 0.58] };
export const SIGNS = [['Wood', '#c68f5c', '#fff8ec'], ['Paper', '#fff6cf', '#4a3b05'], ['Chalkboard', '#34443c', '#f4fbf3'], ['Neon pink', '', '#ff5fa2'], ['Neon blue', '', '#4db8ff'], ['Neon yellow', '', '#ffd23f']];
// name, group, width in hundredths of the room, height for its width, light it gives, 1 if it hangs or floats instead of standing
export const DECOR = {
  d1: ['Potted plant', 'plant', 17, 1.2, ''],
  d2: ['Cactus', 'plant', 14, 1.333, ''],
  d3: ['Monstera', 'plant', 24, 1.167, ''],
  d4: ['Hanging ivy', 'plant', 22, 1.083, '', 1],
  d5: ['Tulips', 'plant', 15, 1.444, ''],
  d6: ['Bonsai', 'plant', 20, 0.917, ''],
  d7: ['Sprout', 'plant', 11, 1.125, ''],
  d8: ['Sunflower', 'plant', 16, 1.556, ''],
  d9: ['Table lamp', 'light', 17, 1.2, '#ffd98a'],
  d10: ['Mushroom lamp', 'light', 16, 1.1, '#ffb3a0'],
  d11: ['Lantern', 'light', 13, 1.5, '#ffc46b'],
  d12: ['Candle', 'light', 10, 1.429, '#ffcf7d'],
  d13: ['Lava lamp', 'light', 12, 1.75, '#e08bff'],
  d14: ['Neon heart', 'light', 22, 0.917, '#ff6fa6', 1],
  d15: ['Neon star', 'light', 20, 1, '#ffe06b', 1],
  d16: ['Neon moon', 'light', 18, 1.091, '#8fd0ff', 1],
  d17: ['Firefly jar', 'light', 13, 1.375, '#d8f07a'],
  d18: ['Floor lamp', 'light', 17, 2.6, '#ffdf9a'],
  d19: ['Disco ball', 'light', 17, 1.2, '#cfe0ff', 1],
  d20: ['Window, day', 'wall', 30, 1.071, '', 1],
  d21: ['Window, night', 'wall', 30, 1.071, '#9fb4ff', 1],
  d22: ['Round mirror', 'wall', 20, 1.091, '', 1],
  d23: ['Framed heart', 'wall', 17, 1.2, '', 1],
  d24: ['Framed mountain', 'wall', 22, 0.769, '', 1],
  d25: ['Clock', 'wall', 15, 1, '', 1],
  d26: ['Bunting', 'wall', 44, 0.318, '', 1],
  d27: ['Rainbow', 'wall', 24, 0.643, '', 1],
  d28: ['Wall clouds', 'wall', 28, 0.5, '', 1],
  d29: ['Books', 'thing', 17, 0.818, ''],
  d30: ['Book stack', 'thing', 18, 0.583, ''],
  d31: ['Sleeping cat', 'thing', 21, 0.615, ''],
  d32: ['Teddy', 'thing', 17, 1.2, ''],
  d33: ['Radio', 'thing', 20, 0.692, ''],
  d34: ['Record player', 'thing', 22, 0.571, ''],
  d35: ['Teapot', 'thing', 18, 0.75, ''],
  d36: ['Gift', 'thing', 14, 1.056, ''],
  d37: ['Cake', 'thing', 16, 1, ''],
  d38: ['Trophy', 'thing', 14, 1.222, ''],
  d39: ['Cushion', 'thing', 18, 0.727, ''],
  d40: ['Goldfish bowl', 'thing', 17, 0.909, ''],
  d41: ['Round rug', 'thing', 58, 0.25, ''],
  d42: ['Armchair', 'thing', 30, 0.933, ''],
};
export const GROUPS = { plant: 'Plants', light: 'Lights', wall: 'Wall', thing: 'Things' };
export const ROW = 400, MOST = 20, THINGS = 200, PICS = 10, BASE = 23, FLOOR = 240, DEEP = 230;
export const tall = (rows) => rows * ROW + FLOOR + DEEP;
// Looks to start from: wallpaper, floor, shelves, lights, time, and a few decorations as [what, x, y, size]. A y below 20 means that row of shelf, F is the floor.
const F = 'F';
export const STARTS = {
  cozy: ['Cozy corner', 'w1', 'f1', 'oak', 'l1', 'gold', [['d9', 890, 1], ['d1', 110, 3], ['d41', 500, F, 100], ['d32', 330, F], ['d29', 880, 2], ['d42', 800, F]]],
  garden: ['Plant shop', 'w15', 'f6', 'white', 'l6', 'day', [['d3', 120, F, 130], ['d2', 880, 1], ['d7', 110, 2], ['d8', 890, 3], ['d5', 640, F], ['d6', 880, F, 110]]],
  candy: ['Candy shop', 'w9', 'f4', 'pink', 'l4', 'day', [['d37', 890, 1], ['d36', 110, 2], ['d26', 500, 100], ['d33', 820, F, 130], ['d39', 200, F]]],
  night: ['Night light', 'w12', 'f10', 'lilac', 'l3', 'night', [['d16', 860, 180], ['d10', 110, 2], ['d17', 890, 3], ['d13', 150, F], ['d42', 780, F]]],
  sky: ['Cloud nine', 'w11', 'f8', 'sky', 'l1', 'day', [['d27', 500, 130], ['d28', 840, 620], ['d7', 110, 1], ['d39', 500, F, 130]]],
  library: ['Little library', 'w18', 'f2', 'walnut', 'l1', 'gold', [['d29', 110, 1, 130], ['d30', 880, 2, 120], ['d9', 110, 3], ['d31', 300, F, 120], ['d42', 780, F, 110]]],
  berry: ['Strawberry', 'w19', 'f5', 'mint', 'l4', 'day', [['d35', 890, 1], ['d5', 110, 2], ['d41', 500, F, 110], ['d32', 500, F]]],
  party: ['Disco', 'w5', 'f3', 'gold', 'l2', 'dream', [['d19', 500, 150], ['d15', 160, 620], ['d34', 860, F, 130], ['d13', 110, F, 130], ['d33', 890, 2]]],
};

const whole = (n, lo, hi, d) => (Number.isFinite(n) ? Math.round(Math.min(hi, Math.max(lo, n))) : d), has = (o, k) => typeof k === 'string' && Object.hasOwn(o, k);
const okThing = { fig: (v) => /^s[am]-[a-z0-9-]{1,120}$/.test(v), dec: (v) => has(DECOR, v), pack: (v) => /^s([1-9]|1[0-6])$/.test(v), pic: (v) => v.length <= 60000 && /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(v), sign: (v) => !!v.trim() && v.length <= 40 };
export function cleanRoom(r) {
  const rows = whole(r?.rows, 1, MOST, 3); let pics = 0;
  const things = (Array.isArray(r?.things) ? r.things : []).filter((t) => t && has(okThing, t.k) && typeof t.v === 'string' && okThing[t.k](t.v) && (t.k !== 'pic' || ++pics <= PICS)).slice(0, THINGS)
    .map((t) => ({ k: t.k, v: t.v, x: whole(t.x, 0, 1000, 500), y: whole(t.y, 0, tall(rows), ROW - BASE), turn: whole(t.turn, -180, 180, 0), size: whole(t.size, 40, 300, 100), flip: t.flip === true, c: Number.isInteger(t.c) && SIGNS[t.c] ? t.c : 0 }));
  return { name: String(r?.name || '').replace(/\s+/g, ' ').slice(0, 30), wall: has(WALLS, r?.wall) ? r.wall : 'w1', floor: has(FLOORS, r?.floor) ? r.floor : 'f1', shelf: has(SHELVES, r?.shelf) ? r.shelf : 'white', lights: has(LIGHTS, r?.lights) ? r.lights : '', time: has(TIMES, r?.time) ? r.time : 'day', rows, free: r?.free === true, dark: r?.dark === true, shown: r?.shown === true, things, updated: whole(r?.updated, 0, 9e15, 0) };
}
// What stands on a shelf or the floor. Everything else can go anywhere.
export const stands = (t) => t.k === 'fig' || t.k === 'dec' && !DECOR[t.v][5];
export const wide = (t) => (({ fig: 18, dec: DECOR[t.v]?.[2], pack: 14, pic: 20, sign: 34 })[t.k] * t.size) / 100;
export const high = (t) => (t.k === 'fig' ? 4 / 3 : t.k === 'dec' ? DECOR[t.v][3] : 1); // for its width; a sign and a photo decide for themselves
export const light = (t) => (t.k === 'fig' ? (t.v.startsWith('sm-') ? '#c6ee7e' : '') : t.k === 'dec' ? DECOR[t.v][4] : t.k === 'sign' && !SIGNS[t.c][1] ? SIGNS[t.c][2] : '');
// With the lights off, everything is nearly black except where something shines. Smiski glow like the real ones, and lamps, neon and
// string lights stay on. A room of only Sonny Angels gets a small night light on the wall. Each is { x, y, w, c, a }: where, how wide, color, strength.
export const DARK = '#2b3060', GLOW = '#8dff6a', NAP = { x: 500, w: 11 };
export const napY = (r) => r.rows * ROW + FLOOR - 105;
export function shining(r, known = () => true) {
  const l = r.things.map((t, i) => ({ t, i, c: light(t) })).filter(({ t, c }) => c && (t.k !== 'fig' || known(t.v))).map(({ t, i, c }) => { const w = wide(t) * 10, fig = t.k === 'fig'; return { x: t.x, y: t.y - (stands(t) ? w * high(t) * (fig ? 0.42 : 0.62) : 0), w: fig ? w * 3 : Math.max(420, w * 3.6), c: fig ? GLOW : c, a: fig ? 0.62 : 0.95, i, fig }; });
  if (!r.things.some((t) => t.k === 'fig' && t.v.startsWith('sm-') && known(t.v))) l.push({ x: NAP.x, y: napY(r) - 20, w: 1250, c: '#ffbf73', a: 0.9, nap: true }); return l;
}
// Where something lands when it is let go: the nearest shelf, or the spot on the floor.
export function settle(t, rows, free) {
  const top = rows * ROW + FLOOR, end = tall(rows); if (!stands(t) || free) return Math.min(end, t.y);
  return t.y > rows * ROW + 110 ? Math.min(end - 12, Math.max(top + 34, t.y)) : Math.min(rows, Math.max(1, Math.round((t.y + BASE - 30) / ROW))) * ROW - BASE;
}
export const SPOTS = [110, 305, 500, 695, 890];
// The next open place on a shelf, or null when every shelf is full.
export function open(r) { for (let n = 1; n <= r.rows; n++) for (const x of SPOTS) { const y = n * ROW - BASE; if (!r.things.some((t) => stands(t) && Math.abs(t.y - y) < 60 && Math.abs(t.x - x) < 95)) return { x, y }; } return null; }
export function start(key, r) {
  const [, wall, floor, shelf, lights, time, decor] = STARTS[key], next = { ...r, wall, floor, shelf, lights, time };
  if (!r.things.some((t) => t.k === 'dec')) next.things = [...r.things, ...decor.map(([v, x, y, size = 100]) => ({ k: 'dec', v, x, y: y === F ? next.rows * ROW + FLOOR + (v === 'd41' ? 165 : 95) : y < 20 ? Math.min(y, next.rows) * ROW - BASE : y, turn: 0, size, flip: false, c: 0 }))];
  return next;
}
export const img = (n) => `img/room/${n}.svg`;
