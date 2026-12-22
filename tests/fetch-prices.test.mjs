import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { readFile, mkdtemp } from 'node:fs/promises';
import { tmpdir } from 'node:os';
const run = promisify(execFile);

async function withEbay(handler, env = {}) {
  const srv = createServer((q, s) => (q.url.startsWith('/rate') ? s.end('{"rates":{"JPY":150}}') : q.url.startsWith('/japan') ? s.end('{"products":[{"handle":"smiski_cheer","variants":[{"price":"1100"},{"price":"13200"}]}]}') : q.url.startsWith('/store') ? s.end('{"products":[{"handle":"smiski_bed","variants":[{"price":"12.25"}]}]}') : handler(q, s))).listen(0); await new Promise((r) => srv.once('listening', r));
  const OUT = (await mkdtemp(tmpdir() + '/px-')) + '/p.json', base = `http://127.0.0.1:${srv.address().port}`;
  const { stdout } = await run('node', ['tools/fetch-prices.mjs'], { env: { ...process.env, EBAY_API: base, STORE_URL: base + '/store', JAPAN_URL: base + '/japan', RATE_URL: base + '/rate', OUT, EBAY_CLIENT_ID: 'a', EBAY_CLIENT_SECRET: 'b', LIMIT: '7', ...env(base) } });
  srv.close(); return { stdout, out: JSON.parse(await readFile(OUT, 'utf8')) };
}
const token = (q, s) => q.url.startsWith('/identity') && s.end('{"access_token":"t"}');
test('writes estimates from search results', async () => {
  const { out } = await withEbay((q, s) => { if (token(q, s)) return; if (q.url.startsWith('/identity')) return;
    s.end(JSON.stringify({ itemSummaries: [9, 11, 13].map((v, i) => ({ itemId: q.url + i, title: 'Smiski Series 1 Hugging Knees', price: { value: String(v), currency: 'USD' } })) })); }, () => ({}));
  assert.equal(out.figs['sm-series-1--hugging-knees'].p, 10); assert.equal(Object.keys(out.figs).length, 1); assert.ok(out.updated);
});
test("a set's price is the middle of its figures' estimates", async () => {
  const cost = { 'Hugging Knees': 10, Sitting: 20, 'Looking Back': 60 };
  const { out } = await withEbay((q, s) => { if (token(q, s)) return; if (q.url.startsWith('/identity')) return;
    const text = new URL(q.url, 'http://x').searchParams.get('q'), [name, v] = Object.entries(cost).find(([n]) => text.includes(n)) || [];
    s.end(JSON.stringify({ itemSummaries: name ? [0, 0, 0].map((_, i) => ({ itemId: name + i, title: `Smiski Series 1 ${name}`, price: { value: String(v), currency: 'USD' } })) : [] })); }, () => ({}));
  assert.equal(out.series['sm-series-1'].p, 20);
});
test('bad keys still publish, with a warning', async () => {
  const { out, stdout } = await withEbay((q, s) => { s.statusCode = 401; s.end('{}'); }, () => ({}));
  assert.deepEqual(out, { updated: null, figs: {}, series: {}, retail: { 'sm-cheer-series': 7.33, 'sm-bed-series': 12.25 } }); assert.match(stdout, /::warning::/);
});
test('rate limited: keeps recent live prices', async () => {
  const live = { updated: new Date(Date.now() - 10 * 36e5).toISOString(), figs: { x: { p: 5 } }, series: {} };
  const { out } = await withEbay((q, s) => { if (q.url.startsWith('/live')) return s.end(JSON.stringify(live)); if (q.url.startsWith('/identity')) return s.end('{"access_token":"t"}'); s.statusCode = 429; s.end('{}'); }, (b) => ({ LIVE_URL: b + '/live' }));
  assert.deepEqual(out, { ...live, retail: { 'sm-cheer-series': 7.33, 'sm-bed-series': 12.25 } });
});
test('no keys: publishes empty prices', async () => {
  const { out } = await withEbay((q, s) => s.end(), () => ({ EBAY_CLIENT_ID: '', EBAY_CLIENT_SECRET: '' }));
  assert.equal(out.updated, null);
});
