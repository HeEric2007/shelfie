// Price of one new blind box at the official stores, per set. Public data, no key needed.
// A stand-in value for sets eBay has not priced: it is a shop price, not a resale value.
const HANDLES = {
  'smiski-series-01': 'sm-series-1', 'smiski-mini-figure-series-2': 'sm-series-2', smiski_toilet: 'sm-toilet-series', smiski_bath: 'sm-bath-series',
  smiski_living: 'sm-living-series', smiski_bed: 'sm-bed-series', smiski_yoga: 'sm-yoga-series', 'smiski-museum-series': 'sm-museum-series',
  'smiski-at-work': 'sm-work-series', 'smiski-dressing-series': 'sm-dressing-series', 'smiski-exercising': 'sm-exercising-series', 'smiski-moving-series': 'sm-moving-series',
  'smiski-sunday-series': 'sm-sunday-series', 'smiski-hippers': 'sm-hippers', 'smiski-birthday-series': 'sm-birthday-series', smiski_construction: 'sm-construction-series',
  'snack-series': 'sa-snack-series', 'minifigure-vegetable-series-2019': 'sa-vegetable-series', 'minifigure-marine-series-2019': 'sa-marine-series', 'minifigure-fruit-series-2019': 'sa-fruit-series',
  'minifigure-sweets-series-2019': 'sa-sweets-series', 'minifigure-flower-series-2019': 'sa-flower-series', 'animal-series-ver-1': 'sa-animal-series-1', 'animal-series-ver-2': 'sa-animal-series-2',
  'animal-series-ver-3': 'sa-animal-series-3', 'animal-series-ver-4': 'sa-animal-series-4', 'flower-gift-series': 'sa-flower-gift-2023', birthdaygift2: 'sa-birthday-gift-bear-2021', birthdaygift: 'sa-birthday-gift-2017',
  'hippers-dreaming': 'sa-hippers-dreaming-series-2022', 'hippers-looking-back': 'sa-hippers-looking-back-series-2024', 'hippers-harvest-series': 'sa-hippers-harvest-series-2022', 'sonny-angel-hippers': 'sa-hippers-2021',
};
// Sets only the official Japanese store carries. Priced in yen, so converted at the day's rate.
const JAPAN = {
  smiski_cheer: 'sm-cheer-series', cat_christmas: 'sa-cat-christmas-series', shuuemura_makeupangel: 'sa-makeup-angel-series', summer_sunkissed: 'sa-summer-vacation-series-sun-kissed-style',
  'santas-little-helper': 'sa-santa-s-little-helper-series', kisskiss: 'sa-kiss-kiss-2025', 'hippers-cherryblossom': 'sa-hippers-cherry-blossom-series',
};
export const knownSets = [...Object.values(HANDLES), ...Object.values(JAPAN)];
export async function fetchJapanPrices(base = 'https://www.sonnyangelstore.com', rateUrl = 'https://api.frankfurter.dev/v1/latest?base=USD&symbols=JPY') {
  const [store, fx] = await Promise.all([`${base}/products.json?limit=250`, rateUrl].map(async (u) => { const r = await fetch(u, { signal: AbortSignal.timeout(20000) }); if (!r.ok) throw new Error(`HTTP ${r.status} from ${new URL(u).host}`); return r.json(); }));
  const rate = fx.rates?.JPY, out = {};
  if (!(rate > 50 && rate < 400)) throw new Error('no usable yen rate');
  for (const p of store.products || []) {
    const low = Math.min(...(p.variants || []).map((v) => +v.price).filter((n) => n > 0));
    if (JAPAN[p.handle] && Number.isFinite(low)) out[JAPAN[p.handle]] = Math.round((low / rate) * 100) / 100;
  }
  return out;
}
export function storePrices(products) {
  const out = {};
  for (const p of products) {
    const id = HANDLES[p.handle], low = Math.min(...(p.variants || []).map((v) => +v.price).filter((n) => n > 0));
    if (!id || !Number.isFinite(low)) continue;
    out[id] = Math.round((low > 40 ? low / 12 : low) * 100) / 100; // some sets are only sold as a box of 12
  }
  return out;
}
export async function fetchStorePrices(base = 'https://sonnyangelusa.com') {
  const r = await fetch(`${base}/products.json?limit=250`, { signal: AbortSignal.timeout(20000) });
  if (!r.ok) throw new Error(`store returned HTTP ${r.status}`);
  return storePrices((await r.json()).products || []);
}
