// What a pet can wear, where it lives and what it eats. Clothes are pictures laid over the figure: data/fit.json says, for every figure,
// where its eyes, the top of its head and its neck are. That file was made from the pictures once and then checked by eye.

// name, where it goes (h head, f face, n neck), width compared to that part, the point in the picture that lands on it, and the badge that unlocks it.
export const WEAR = {
  cap: ['Red cap', 'h', 1.06, 0.47, 0.8, ''], bow: ['Big bow', 'h', 0.78, 0.5, 0.72, 'first'], beanie: ['Beanie', 'h', 1.08, 0.5, 0.84, 'shelf10'], straw: ['Straw hat', 'h', 1.6, 0.5, 0.76, 'village'],
  crown: ['Crown', 'h', 0.8, 0.5, 0.86, 'city'], wizard: ['Wizard hat', 'h', 1.32, 0.5, 0.88, 'secret'], tophat: ['Top hat', 'h', 1.02, 0.5, 0.86, 'set10'], flower: ['Flower crown', 'h', 1.1, 0.5, 0.66, 'hipper'],
  star: ['Star headband', 'h', 0.94, 0.5, 0.84, 'glow'], halo: ['Halo', 'h', 0.76, 0.5, 1.5, 'choir'], safari: ['Safari hat', 'h', 1.52, 0.5, 0.78, 'tour'], ears: ['Cat ears', 'h', 1, 0.5, 0.78, 'animals'],
  santa: ['Santa hat', 'h', 1.04, 0.46, 0.74, 'holiday'], chef: ['Chef hat', 'h', 0.96, 0.5, 0.88, 'treat'],
  round: ['Round glasses', 'f', 2, 0.5, 0.51, ''], stars: ['Star glasses', 'f', 2, 0.5, 0.51, 'set5'], hearts: ['Heart glasses', 'f', 2, 0.5, 0.46, 'bestie'], shades: ['Sunglasses', 'f', 2, 0.5, 0.42, 'seeker'],
  scarf: ['Scarf', 'n', 1.5, 0.5, 0.2, ''], bowtie: ['Bow tie', 'n', 0.86, 0.5, 0.4, 'both'], medal: ['Medal', 'n', 0.8, 0.5, 0.04, 'set1'], bell: ['Bell collar', 'n', 1.2, 0.5, 0.18, 'shelf25'], pearls: ['Pearls', 'n', 1.2, 0.5, 0.1, 'month'], cape: ['Cape', 'n', 3.5, 0.5, 0.03, 'host'],
};
export const SLOTS = { h: 'Hats', f: 'Glasses', n: 'Neck' };
// These come and go by themselves.
const SPECIAL = { nightcap: ['Nightcap', 'h', 1.02, 0.46, 0.74], party: ['Party hat', 'h', 0.52, 0.5, 0.84] };
export const isWear = (k, slot) => typeof k === 'string' && Object.hasOwn(WEAR, k) && (!slot || WEAR[k][1] === slot);
export const PLACES = { '': ['Open sky', 1], meadow: ['Meadow', 1], beach: ['Beach', 2], forest: ['Forest', 3], snow: ['Snowy hill', 4], bedroom: ['Bedroom', 5], city: ['Rooftop', 7], space: ['The moon', 9] };
// Taken from the room decorations: name, level, width compared to the circle.
export const TOYS = { d39: ['Cushion', 1, 0.2], d32: ['Teddy', 1, 0.17], d1: ['Plant', 2, 0.17], d10: ['Mushroom lamp', 3, 0.17], d40: ['Goldfish', 5, 0.18], d33: ['Radio', 6, 0.2], d31: ['Sleeping cat', 8, 0.24], d38: ['Trophy', 10, 0.15] };
export const TRICKS = { wiggle: ['Wiggle', 2], spin: ['Spin', 3], jump: ['Big jump', 4], dance: ['Dance', 5], flip: ['Backflip', 6], moon: ['Moonwalk', 8], shine: ['Sparkle', 10] };
// Anyone can have one of these, also with an empty shelf. The first Smiski or Sonny Angel moves in by itself.
export const STARTERS = { 'sm-series-1--sitting': 'Moss', 'sm-cheer-series--cheering': 'Pip', 'sm-yoga-series--lotus-pose': 'Fern', 'sa-animal-series-1--rabbit': 'Mochi', 'sa-animal-series-1--panda': 'Bao', 'sa-fruit-series--strawberry': 'Berry' };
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
