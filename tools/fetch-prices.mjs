// Looks up store prices and current eBay asking prices, and writes docs/data/prices.json.
// Keeps only an estimate and a range per figure: no listings, sellers or buyers are stored.
// Needs EBAY_CLIENT_ID and EBAY_CLIENT_SECRET. Optional: LIVE_URL, FORCE=1, LIMIT=n.
import { readFile, writeFile } from 'node:fs/promises';
import { fetchJapanPrices, fetchStorePrices } from './store-prices.mjs';
import { matches, median, plain, rareWords, searchText, shortText, summarize } from '../docs/js/pricing.js';

const { EBAY_CLIENT_ID: id, EBAY_CLIENT_SECRET: secret, LIVE_URL, FORCE, LIMIT } = process.env;
const API = process.env.EBAY_API || 'https://api.ebay.com';
const OUT = process.env.OUT || 'docs/data/prices.json';
let retail = {};
const save = (o) => writeFile(OUT, JSON.stringify({ ...o, retail }));
const none = { updated: null, figs: {}, series: {} };
const hours = (p) => (Date.now() - Date.parse(p.updated)) / 36e5;

let live = null;
if (LIVE_URL) try {
  const r = await fetch(`${LIVE_URL}?t=${Date.now()}`, { signal: AbortSignal.timeout(15000) });
  if (r.ok) { const p = await r.json(); retail = p.retail || {}; if (p.updated && hours(p) < 24) live = p; }
} catch { /* first deploy: nothing live yet */ }

for (const look of [() => fetchJapanPrices(process.env.JAPAN_URL, process.env.RATE_URL), () => fetchStorePrices(process.env.STORE_URL)]) {
  try { retail = { ...retail, ...(await look()) }; } catch (e) { console.log(`::warning::Some store prices not refreshed: ${e.message}`); }
}
console.log(`Store prices for ${Object.keys(retail).length} sets.`);

if (!id || !secret) {
  console.log('No eBay keys set, so publishing with store prices only.');
  await save(none);
  process.exit(0);
}
if (live && hours(live) < 5 && !FORCE) {
  console.log(`Live prices are only ${hours(live).toFixed(1)}h old, reusing them.`);
  await save(live);
  process.exit(0);
}

try {
  const tr = await fetch(`${API}/identity/v1/oauth2/token`, {
    method: 'POST', signal: AbortSignal.timeout(20000),
    headers: { Authorization: 'Basic ' + Buffer.from(`${id}:${secret}`).toString('base64'), 'Content-Type': 'application/x-www-form-urlencoded' },
    body: 'grant_type=client_credentials&scope=' + encodeURIComponent('https://api.ebay.com/oauth/api_scope'),
  });
  if (!tr.ok) throw new Error(`eBay sign-in failed (HTTP ${tr.status}). Check the two secrets are the Production keys.`);
  const { access_token: token } = await tr.json();

  const { series } = JSON.parse(await readFile('docs/data/catalog.json', 'utf8'));
  const nameCount = {};
  for (const s of series) for (const n of new Set(s.figs.map((f) => plain(f.name)))) nameCount[s.brand + n] = (nameCount[s.brand + n] || 0) + 1;
  let jobs = series.flatMap((s) => s.figs.map((f) => ({ s, f })));
  if (LIMIT) jobs = jobs.slice(0, +LIMIT);
  const queue = [...jobs], figs = {}, bySeries = {};
  const rare = rareWords(series);
  let failed = 0, stop = null, again = 0;

  async function search(q) {
    const u = `${API}/buy/browse/v1/item_summary/search?` + new URLSearchParams({ q, limit: '50', filter: 'buyingOptions:{FIXED_PRICE},price:[3..600],priceCurrency:USD' });
    for (let a = 0; ; a++) {
      const r = await fetch(u, { headers: { Authorization: `Bearer ${token}`, 'X-EBAY-C-MARKETPLACE-ID': 'EBAY_US' }, signal: AbortSignal.timeout(20000) });
      if (r.ok) return (await r.json()).itemSummaries || [];
      if (r.status === 429 || r.status === 401 || r.status === 403) { stop = `HTTP ${r.status}`; throw new Error(stop); }
      if (a >= 2) throw new Error(`HTTP ${r.status}`);
      await new Promise((ok) => setTimeout(ok, 800 * (a + 1)));
    }
  }
  await Promise.all(Array.from({ length: 5 }, async () => {
    while (queue.length && !stop) {
      const { s, f } = queue.shift();
      try {
        const found = new Map(), look = async (q) => { for (const i of await search(q)) if (i.price?.currency === 'USD' && matches(i.title, s, f, nameCount[s.brand + plain(f.name)] === 1, rare.get(s.id))) found.set(i.itemId, i); };
        const q = searchText(s, f), q2 = shortText(s, f, rare.get(s.id));
        await look(q);
        if (found.size < 3 && q2 !== q) { again++; await look(q2); }
        const hits = [...found.values()], p = summarize(hits.map((i) => +i.price.value));
        if (p) figs[f.id] = p;
        if (!f.secret) for (const i of hits) ((bySeries[s.id] ??= new Map())).set(i.itemId, +i.price.value);
      } catch (e) { failed++; if (failed <= 5) console.warn(`${f.id}: ${e.message}`); }
    }
  }));
  if (stop || failed > jobs.length * 0.3) throw new Error(`too many failed lookups (${failed} of ${jobs.length}${stop ? `, stopped at ${stop}` : ''})`);
  const seriesOut = {};
  for (const [k, m] of Object.entries(bySeries)) { const p = summarize([...m.values()], 4); if (!p) continue;
    // A set's price is its typical figure, not its cheapest one, so use the middle of the figures' own estimates.
    const own = series.find((s) => s.id === k).figs.filter((f) => !f.secret && figs[f.id]).map((f) => figs[f.id].p);
    seriesOut[k] = own.length > 2 ? { ...p, p: Math.round(median(own) * 100) / 100 } : p;
  }
  await save({ updated: new Date().toISOString(), figs, series: seriesOut });
  console.log(`Priced ${Object.keys(figs).length} of ${jobs.length} figures and ${Object.keys(seriesOut).length} series. ${again} searched twice, ${failed} lookups failed.`);
} catch (e) {
  // Still publish the site. Older prices are kept only while under 24 hours old.
  console.log(`::warning::Prices not refreshed: ${e.message}`);
  await save(live || none);
}
