// Shared by the app and by the scheduled price job.
const BRAND = { smiski: 'Smiski', sonny: 'Sonny Angel' };
export const plain = (s) => s.normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/&/g, ' ').replace(/[^a-z0-9]+/g, ' ').trim();
const stem = (w) => (w.length > 3 ? w.replace(/(es|s)$/, '') : w);
const words = (s) => plain(s).split(' ').filter(Boolean).map(stem);

const GENERIC = new Set(['serie', 'series', 'sonny', 'angel', 'smiski', 'the', 'of', 'in', 'a', 'my', 'from', 'until', 'edition', 'ver', 'special'].map(stem));
const cleanSeries = (s) => s.name.replace(/\s*\(until \d+\)/, '').replace(/\s*\b20\d\d\b/, '').trim();

// Words sellers use for the same thing, and a misprint in the official list.
const SAME = Object.fromEntries(Object.entries({ cockerel: ['rooster', 'chicken'], glaclale: ['glaciale'] }).map(([k, v]) => [stem(k), v.map(stem)]));
const plainWords = (s) => words(s).filter((w) => !['little', 'and'].includes(w));
// "Haisai (Hello)" is sold as either word, so each half counts, unless another figure in the set would fit it too.
function namesOf(series, fig) {
  const full = plainWords(fig.name), m = fig.name.match(/^(.+?)\s*\((.+)\)$/); if (!m) return [full];
  const others = (series.figs || []).filter((f) => f.id !== fig.id).map((f) => new Set(words(f.name)));
  return [full, ...[m[1], m[2]].map(plainWords).filter((l) => l.length && !others.some((o) => l.every((w) => o.has(w))))];
}
// Words that appear in one set's name and nowhere else, like "Okinawa". One of those is enough to know the set.
export function rareWords(all) {
  const sets = new Map(), figs = new Set(all.flatMap((s) => s.figs.flatMap((f) => words(f.name))));
  for (const s of all) for (const w of new Set(words(cleanSeries(s)))) sets.set(w, (sets.get(w) || new Set()).add(s.brand + plain(cleanSeries(s))));
  return new Map(all.map((s) => [s.id, new Set(words(cleanSeries(s)).filter((w) => w.length > 5 && !GENERIC.has(w) && !COMMON.has(w) && !figs.has(w) && sets.get(w).size === 1))]));
}
const COMMON = new Set(['christma', 'birthday', 'collection', 'special', 'color', 'happines', 'joyful', 'everything', 'moment', 'present', 'presents', 'anniversary', 'vacation', 'festival', 'summer', 'winter', 'refreshing', 'painted', 'things', 'looking', 'dreaming', 'exercising', 'dressing', 'moving', 'sunday', 'living', 'charm', 'musicians', 'master', 'version', 'collaboration', 'helper', 'dinner', 'adventure'].map(stem));
// A shorter search for when the full one finds too little, because sellers rarely write the whole set name.
export function shortText(series, fig, rare) {
  const key = cleanSeries(series).split(/[^\p{L}\p{N}']+/u).find((w) => rare?.has(words(w)[0])) || cleanSeries(series).replace(/\b(series|collection|edition|ver\.?\s?\d?)\b/gi, ' ').replace(/[()&]/g, ' ');
  return `${BRAND[series.brand]} ${key} ${fig.name.replace(/\(.*?\)/g, ' ')}`.replace(/\s+/g, ' ').trim();
}

export function searchText(series, fig) {
  const name = fig.name.replace(/[()&]/g, ' ');
  return `${BRAND[series.brand]} ${cleanSeries(series).replace(/[()&]/g, ' ')} ${name}`.replace(/\s+/g, ' ').trim();
}
export const ebayUrl = (q, sold) => `https://www.ebay.com/sch/i.html?_nkw=${encodeURIComponent(q)}${sold ? '&LH_Sold=1&LH_Complete=1' : ''}`;

// Listings that are not one loose/boxed figure.
const NOT_ONE = /\b(lots?|bundle|sets?|cases?|assort(ed|ment)?|display|bulk|choose|pick|you select|u pick|full box|box of|sealed box of|\d+ ?(pcs?|pieces|figures|x)|x ?\d+|key ?(chain|ring)|strap|plush|costume|sticker|stand|holder|clothes|outfit|dress up|custom|handmade|crochet|replica|fake|inspired|poster|print|3d|card|light|empty|box only|bathball|bath ball|magnet|pouch|bag|shirt|zipperbite|charm)\b/;

export function matches(title, series, fig, nameIsUnique, rare) {
  const t = plain(title);
  if (!t.includes(series.brand === 'smiski' ? 'smiski' : 'sonny angel')) return false;
  const own = plain(`${series.name} ${fig.name}`);
  const junk = t.match(new RegExp(NOT_ONE, 'g')) || [];
  if (junk.some((j) => !own.includes(j))) return false;
  const has = new Set(words(title));
  const names = namesOf(series, fig), fits = names.findIndex((l) => l.every((w) => has.has(w) || SAME[w]?.some((x) => has.has(x))));
  if (fits < 0) return false;
  // A "Heart Rabbit" listing is not about the plain Rabbit of the same set.
  const mineOnly = new Set(names[0]);
  if ((series.figs || []).some((f) => { if (f.id === fig.id) return false; const l = plainWords(f.name); return l.length > mineOnly.size && [...mineOnly].every((w) => l.includes(w)) && l.every((w) => has.has(w)); })) return false;
  if (has.has('hipper') !== /hippers/i.test(series.name)) return false;
  if (has.has('secret') !== !!fig.secret) return false;
  const distinct = words(cleanSeries(series)).filter((w) => !GENERIC.has(w));
  const num = series.name.match(/^Series (\d)$/)?.[1];
  if (num) return new RegExp(`\\b(series|vol|ver|v) ?${num}\\b`).test(t);
  // "Series 2" in the title rules out Animal Series 1, and so on.
  const said = t.match(/\b(?:series|ver|version|vol) ?(\d)\b/)?.[1];
  const mine = series.name.match(/Series (\d)\b/)?.[1];
  if (said && mine && said !== mine) return false;
  const texty = distinct.filter((w) => !/^\d$/.test(w));
  const hits = texty.filter((w) => has.has(w)).length;
  return (nameIsUnique && fits === 0) || hits >= Math.min(2, texty.length) || !!rare && [...rare].some((w) => has.has(w));
}

// The value a given share of the way up a sorted list: 0.5 is the middle, 0.25 is a quarter of the way up.
const at = (a, share) => { const s = [...a].sort((x, y) => x - y), i = (s.length - 1) * share, l = Math.floor(i); return s[l] + ((s[l + 1] ?? s[l]) - s[l]) * (i - l); };
export const median = (a) => at(a, 0.5);
const cents = (n) => Math.round(n * 100) / 100;
// Buyers take the cheaper listings first, so the estimate sits a quarter of the way up. The very lowest can be damaged or mislabelled.
export function summarize(prices, min = 3) {
  const ok = prices.filter((p) => p > 0);
  if (ok.length < min) return null;
  const mid = median(ok), kept = ok.filter((p) => p >= mid * 0.4 && p <= mid * 2.5);
  if (kept.length < min) return null;
  return { p: cents(at(kept, 0.25)), n: kept.length, lo: cents(Math.min(...kept)), hi: cents(Math.max(...kept)) };
}

// What one owned entry is worth, and where the number came from.
export function valueOf(item, prices) {
  if (item.value != null) return { each: item.value, from: 'mine' };
  const f = item.figId && prices?.figs?.[item.figId];
  if (f) return { each: f.p, from: 'figure', ...f };
  const s = item.figId && !item.figId.endsWith('--secret') && prices?.series?.[item.figId.split('--')[0]];
  if (s) return { each: s.p, from: 'series', ...s };
  const r = item.figId && !item.figId.endsWith('--secret') && prices?.retail?.[item.figId.split('--')[0]];
  if (r) return { each: r, from: 'retail' };
  return null;
}
export function totalOf(items, prices) {
  let total = 0, priced = 0, count = 0, retail = 0;
  for (const i of items) { const q = i.qty || 1, v = valueOf(i, prices); count += q; if (v) { total += v.each * q; priced += q; if (v.from === 'retail') retail += q; } }
  return { total: cents(total), priced, count, retail };
}
// What she paid, and the gain or loss on figures that have both a cost and a value.
export function costOf(items, prices) {
  let paid = null, gain = null, known = 0;
  for (const i of items) {
    if (i.paid == null) continue;
    const q = i.qty || 1, v = valueOf(i, prices); known += q; paid = (paid || 0) + i.paid * q;
    if (v) gain = (gain || 0) + (v.each - i.paid) * q;
  }
  return { paid: paid == null ? null : cents(paid), gain: gain == null ? null : cents(gain), known };
}
