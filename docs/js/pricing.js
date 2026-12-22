// Shared by the app and by the scheduled price job.
const BRAND = { smiski: 'Smiski', sonny: 'Sonny Angel' };
export const plain = (s) => s.normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/&/g, ' ').replace(/[^a-z0-9]+/g, ' ').trim();
const stem = (w) => (w.length > 3 ? w.replace(/(es|s)$/, '') : w);
const words = (s) => plain(s).split(' ').filter(Boolean).map(stem);

const GENERIC = new Set(['serie', 'series', 'sonny', 'angel', 'smiski', 'the', 'of', 'in', 'a', 'my', 'from', 'until', 'edition', 'ver', 'special'].map(stem));
const cleanSeries = (s) => s.name.replace(/\s*\(until \d+\)/, '').replace(/\s*\b20\d\d\b/, '').trim();

export function searchText(series, fig) {
  const name = fig.name.replace(/[()&]/g, ' ');
  return `${BRAND[series.brand]} ${cleanSeries(series).replace(/[()&]/g, ' ')} ${name}`.replace(/\s+/g, ' ').trim();
}
export const ebayUrl = (q, sold) => `https://www.ebay.com/sch/i.html?_nkw=${encodeURIComponent(q)}${sold ? '&LH_Sold=1&LH_Complete=1' : ''}`;

// Listings that are not one loose/boxed figure.
const NOT_ONE = /\b(lots?|bundle|sets?|cases?|assort(ed|ment)?|display|bulk|choose|pick|you select|u pick|full box|box of|sealed box of|\d+ ?(pcs?|pieces|figures|x)|x ?\d+|key ?(chain|ring)|strap|plush|costume|sticker|stand|holder|clothes|outfit|dress up|custom|handmade|crochet|replica|fake|inspired|poster|print|3d|card|light|empty|box only|bathball|bath ball|magnet|pouch|bag|shirt|zipperbite|charm)\b/;

export function matches(title, series, fig, nameIsUnique) {
  const t = plain(title);
  if (!t.includes(series.brand === 'smiski' ? 'smiski' : 'sonny angel')) return false;
  const own = plain(`${series.name} ${fig.name}`);
  const junk = t.match(new RegExp(NOT_ONE, 'g')) || [];
  if (junk.some((j) => !own.includes(j))) return false;
  const has = new Set(words(title));
  if (!words(fig.name).filter((w) => !['little', 'and'].includes(w)).every((w) => has.has(w))) return false;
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
  return nameIsUnique || hits >= Math.min(2, texty.length);
}

const median = (a) => { const s = [...a].sort((x, y) => x - y), m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };
const cents = (n) => Math.round(n * 100) / 100;
export function summarize(prices, min = 3) {
  const ok = prices.filter((p) => p > 0);
  if (ok.length < min) return null;
  const mid = median(ok), kept = ok.filter((p) => p >= mid * 0.4 && p <= mid * 2.5);
  if (kept.length < min) return null;
  return { p: cents(median(kept)), n: kept.length, lo: cents(Math.min(...kept)), hi: cents(Math.max(...kept)) };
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
