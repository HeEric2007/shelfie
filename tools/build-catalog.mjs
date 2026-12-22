// Rebuilds docs/data/catalog.json from the official Smiski and Sonny Angel sites.
// Run: node tools/build-catalog.mjs
import { writeFile, mkdir, readFile } from 'node:fs/promises';

const SA = 'https://www.sonnyangel.com';
const SONNY_PAGES = [
  ['Regular', `${SA}/en/products/`],
  ['Gift', `${SA}/renewal/en/products/mini-figure-gift/`],
  ['Hippers', `${SA}/renewal/en/products/mini-figure-hippers/`],
  ['Limited', `${SA}/renewal/en/products/mini-figure-limited/`],
  ['Artist', `${SA}/renewal/en/products/artist-collection/`],
  ['Master', `${SA}/renewal/en/master-collection/`],
];
const SM = 'https://smiski.com/e/products';
// Figure order matches the order on each official page.
const SMISKI = [
  ['Series 1', 'series-1', 'Hugging Knees|Sitting|Looking Back|Lounging|Hiding|Peeking'],
  ['Series 2', 'series-2', 'Kneeling|Climbing|Daydreaming|Pushing|Peeking|Listening'],
  ['Series 3', 'series-3', 'Bridge|Peeking|Climbing|Little|Hiding|Handstand'],
  ['Series 4', 'series-4', 'Sneaking|Scared|Relaxing|Lazy|Stuck|Defeated'],
  ['Toilet Series', 'toilet-series', 'Peek-A-Boo|Little (Smelly)|Squatting|Helping Out|Resting|Holding In'],
  ['Bath Series', 'bath-series', 'Shampooing|Not Looking|Scrubbing|With Duck|Dazed|Looking'],
  ['Living Series', 'living', 'Daydreaming|Playing|Hiding|Nap Time|Thinking|Lifting'],
  ['Bed Series', 'bed-series', 'Before Rest|Sleepy|Co-Sleeping|Reading|At Sleep|Fussing'],
  ['Yoga Series', 'yoga-series', 'Lotus Pose|Triangle Pose|Twist Pose|Tree Pose|Shoulder Stand Pose|Ship Pose'],
  ['Museum Series', 'museumseries', 'The Source|Fujin & Raijin|Bacchus|Velázquez|Dali|Pearl Earring'],
  ['Work Series', 'work-series', 'Approving|Researching|Presenting|Good Idea|On the Road|Group Think'],
  ['Cheer Series', 'cheerseries', 'Marching|On Drums|On Your Side|Dancing|Little Cheerleading|Cheering'],
  ['Dressing Series', 'dressing-series', 'Underpants|Struggling|Loose Pants|Putting On Socks|Sweater|Tight Pants'],
  ['Exercising Series', 'exercising-series', 'Doing Crunches|Aerobics|Little Balance|Dumbbell|Hoop|Stretch'],
  ['Moving Series', 'moving-series', 'Carrying Ladder|Balancing Boxes|Decorating|Little Teamwork|Green Thumb|Falling Down'],
  ['Sunday Series', 'sunday-series', 'Blowing Bubbles|Paper Airplane|Sunbathing|Sing-Along|Skateboarding|Gardening'],
  ['Hippers', 'hippers-series', 'On His Smartphone|Trying to Climb|Looking Out|Sticking|Dozing|Upside Down'],
  ['Birthday Series', 'birthday-series', 'Giving a Bouquet|Wrapped Up|Popping Confetti|Birthday Message|Little Decorating|Tasting'],
  ['Construction Series', 'construction-series', 'Digging a Hole|Crushing Rock|Tightening Bolt|Measuring|Directing Traffic|Loosening Bolt'],
];
// Typos and run-together words on the official pages.
const FIX = {
  GreenPepper: 'Green Pepper', BokChoy: 'Bok Choy', CherryBlossom: 'Cherry Blossom', MorningGlory: 'Morning Glory',
  LilyBell: 'Lily Bell', DragonFruit: 'Dragon Fruit', Koara: 'Koala', Raindeer: 'Reindeer', Rabiit: 'Rabbit',
  'Carico Cat': 'Calico Cat', 'French Bull Dog': 'French Bulldog', Maple_Leaf: 'Maple Leaf', BigApple: 'Big Apple',
  YellowCab: 'Yellow Cab', 'Santa Clause': 'Santa Claus', 'Kockerel 2017 Red': 'Cockerel 2017 Red',
  'Ice Creams': 'Ice Cream', 'Brown＆Black': 'Brown & Black',
};
// The official site leaves these two lineups unnamed, so these describe each picture.
const UNNAMED = {
  'Summer Vacation Series 2017': 'Aqua Swim Cap|Lilac Swim Cap|Yellow Swim Cap|Green Swim Cap|Blue Swim Cap|Coral Goggles|Pink Goggles|Blue Goggles|Green Goggles|Yellow Goggles|Red Goggles|Pink Swim Cap'.split('|'),
  'Summer Series 2018': 'Pink Whale|Blue Whale|Orange Whale|Light Blue Whale|Yellow Whale|Mint Whale|Pink Penguin|White Penguin|Purple Penguin|Green Penguin|Aqua Penguin|Blue Penguin'.split('|'),
};
const slug = (s) => s.normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const decode = (s = '') => s.replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(+n)).replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16)))
  .replace(/&quot;/g, '"').replace(/&#039;|&apos;/g, "'").replace(/&amp;/g, '&').replace(/<[^>]+>/g, '').trim();
const get = async (u) => {
  const r = await fetch(u, { headers: { 'User-Agent': 'Mozilla/5.0' }, signal: AbortSignal.timeout(25000) });
  if (!r.ok) throw new Error(`${u}: HTTP ${r.status}`);
  return r.text();
};
const titleCase = (s) => s.replace(/(^|[\s(-])([a-z])/g, (_, a, b) => a + b.toUpperCase());

function cleanSeries(raw, kind) {
  let s = raw.replace(/^Sonny Angel (in )?(?!Town)/, "").replace(/Harverst/, "Harvest").replace(/Editon/, "Edition").replace(/NewYork/, "New York").replace("Love The music", "Love the Music").replace("I LOVE RAINY DAY", "I Love Rainy Day").replace("HIPPERS", "Hippers")
    .replace(/BIRTHDAY GIFT -Bear-/, 'Birthday Gift: Bear').replace(/\s*-([^-]+)-\s*/g, ' ($1) ').replace(/\s+/g, ' ').trim();
  let year = null;
  const m = s.match(/\(~?(20\d\d)\)/) || s.match(/\b(20\d\d)$/);
  const old = /\(~20\d\d\)/.test(s);
  if (m) { year = +m[1]; s = s.replace(m[0], '').trim(); }
  if (old) s += ` (until ${year})`;
  else if (year && kind !== 'Regular') s += ` ${year}`;
  return { name: s, year };
}

const smiski = Promise.all(SMISKI.map(async ([name, path, names]) => {
  const html = await get(`${SM}/${path}/`);
  const imgs = [...new Set([...html.matchAll(/<img[^>]+?src="([^"]+)"/g)].map((m) => m[1])
    .filter((u) => !/logo|icon|bottom|top_|[-_]top[-.]|secret|blindbox|banner|xmas|loading/i.test(u)))]
    .map((u) => new URL(new URL(u, 'https://smiski.com').pathname, 'https://smiski.com').href); // some pages still link a staging server
  const list = names.split('|');
  if (imgs.length < list.length) console.warn(`! ${name}: ${imgs.length} images for ${list.length} figures`);
  return { id: `sm-${slug(name)}`, brand: 'smiski', kind: name === 'Hippers' ? 'Hippers' : 'Regular', name, url: `${SM}/${path}/`,
    figs: [...list.map((n, i) => ({ name: n, img: imgs[i] || null })), { name: 'Secret', secret: 1, img: null }] };
}));

const sonny = Promise.all(SONNY_PAGES.map(async ([kind, url]) => {
  const html = await get(url);
  const parts = html.split(/<h2 class="tabtitle">(.*?)<\/h2>/);
  const pairs = [];
  if (parts.length < 3) pairs.push(['Master Collection', html]);
  for (let i = 1; i < parts.length; i += 2) pairs.push([decode(parts[i]), parts[i + 1]]);
  return pairs.map(([title, body]) => {
    const { name, year } = cleanSeries(title, kind);
    const figs = [...body.matchAll(/<a [^>]*fg-thumb[^>]*>.*?<\/a>/gs)].map(([a], i) => {
      const raw = decode(a.match(/data-caption-title="([^"]*)"/)?.[1]);
      return { name: titleCase((FIX[raw] || raw || UNNAMED[name]?.[i] || `Design ${i + 1}`).replace(/^-|-$/g, '')), img: a.match(/data-src-fg="([^"]*)"/)?.[1] || null };
    });
    if (kind === 'Regular') figs.push({ name: 'Secret', secret: 1, img: null });
    return { id: `sa-${slug(name)}`, brand: 'sonny', kind, name, year, url, figs };
  });
}));

const series = [...(await smiski), ...(await sonny).flat()];
const ids = new Set();
for (const s of series) {
  if (ids.has(s.id)) s.id += `-${slug(s.kind)}`;
  if (ids.has(s.id)) throw new Error(`duplicate series ${s.id}`);
  ids.add(s.id);
  const seen = {};
  for (const f of s.figs) {
    let id = `${s.id}--${slug(f.name)}`;
    seen[id] = (seen[id] || 0) + 1;
    if (seen[id] > 1) id += `-${seen[id]}`;
    f.id = id;
  }
}
// Oldest release first. A new set goes last until it gets a line in release-order.json. Dates there come from the official
// news pages, or from when the official pictures were posted. An empty date means the order is a best guess.
const order = Object.keys(JSON.parse(await readFile(new URL('release-order.json', import.meta.url)))), place = (s) => { const i = order.indexOf(s.id); return i < 0 ? order.length : i; };
for (const s of series) if (!order.includes(s.id)) console.warn(`! ${s.id} is not in tools/release-order.json yet`);
series.sort((a, b) => place(a) - place(b));
await mkdir('docs/data', { recursive: true });
await writeFile('docs/data/catalog.json', JSON.stringify({ built: new Date().toISOString().slice(0, 10), series }));
const n = (b) => series.filter((s) => s.brand === b).reduce((a, s) => a + s.figs.length, 0);
console.log(`${series.length} series, ${n('smiski')} Smiski, ${n('sonny')} Sonny Angel`);
