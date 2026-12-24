// What a pet can wear, where it lives and what it eats. Clothes are pictures laid over the figure: data/fit.json says, for every figure,
// where its eyes, the top of its head and its neck are. That file was made from the pictures once and then checked by eye.

// name, where it goes (h head, f face, n neck), width compared to that part, the point in the picture that lands on it, and the badge that unlocks it.
export const WEAR = {
  santa: ['Santa hat', 'h', 1.04, 0.46, 0.74, ''],
};
export const SLOTS = { h: 'Hats', f: 'Glasses', n: 'Neck' };
// These come and go by themselves.
const SPECIAL = { nightcap: ['Nightcap', 'h', 1.02, 0.46, 0.74], party: ['Party hat', 'h', 0.52, 0.5, 0.84] };
export const isWear = (k, slot) => typeof k === 'string' && Object.hasOwn(WEAR, k) && (!slot || WEAR[k][1] === slot);
export const PLACES = { '': ['Open sky', 1] };
// Taken from the room decorations: name, level, width compared to the circle.
export const TOYS = {};
export const TRICKS = {};
export const SNACKS = { s1: 'Strawberry', s2: 'Cookie', s3: 'Donut', s4: 'Rice ball', s5: 'Boba', s6: 'Carrot' };
// What a pet can bring to a friend.
export const NOTES = { n1: 'Hi from us!', n2: 'We miss you!', n3: 'Nice new figure!', n4: 'Happy birthday!', n5: 'Let’s hang out soon!', n6: 'Good luck today!' };
// What reaching a level opens up.
export const opens = (n) => [...Object.values(TRICKS).filter((x) => x[1] === n).map((x) => `a new trick: ${x[0]}`), ...Object.values(PLACES).filter((x) => x[1] === n && n > 1).map((x) => `a new place: ${x[0]}`), ...Object.values(TOYS).filter((x) => x[1] === n && n > 1).map((x) => `a new thing: ${x[0]}`)];

/* ---- dressing it ---- */
let fit = null, asked = null;
export const ready = () => (asked ??= fetch('data/fit.json').then((r) => r.json()).then((j) => { fit = j; }).catch(() => { asked = null; }));
const part = (v, slot) => { const l = fit && Object.hasOwn(fit, v) && fit[v]; if (!l) return null; const [x, y, w] = slot === 'f' ? l.slice(0, 3) : slot === 'h' ? l.slice(4, 7) : l.slice(7, 10); return w ? { x: x / 1000, y: y / 1000, w: w / 1000, turn: l[3] } : null; };
export const fits = (v, slot) => !fit || !!part(v, slot);
// Where the mouth is, as a part of the picture.
export const mouth = (v) => { const p = part(v, 'f') || part(v, 'h'); return p ? { x: p.x, y: Math.min(0.95, p.y + p.w * 0.45) } : { x: 0.5, y: 0.4 }; };
export function clothes(v, keys) {
  return keys.filter(Boolean).map((k) => {
    const [, slot, wide, ax, ay] = WEAR[k] || SPECIAL[k], p = part(v, slot); if (!p) return ''; let w = p.w * wide;
    if (k === 'cape') w = Math.min(w, (1 - p.y) * (4 / 3) * (340 / 250) * 0.94); // never below the feet. Pictures are 3 by 4, the cape is 340 by 250
    return `<img class="wear on-${k === 'cape' ? 'back' : slot}" src="img/pet/${k}.svg" alt="" draggable="false" style="left:${(p.x * 100).toFixed(1)}%;top:${(p.y * 100).toFixed(1)}%;width:${(w * 100).toFixed(1)}%;transform:translate(${-ax * 100}%,${-ay * 100}%) rotate(${p.turn}deg);transform-origin:${ax * 100}% ${ay * 100}%">`;
  }).join('');
}
