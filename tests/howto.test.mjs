// The videos: captions are drawn by the app, because a <track> stops the video on iPhones with iOS 27.
import test from 'node:test'; import assert from 'node:assert/strict'; import { existsSync, readFileSync } from 'node:fs';
globalThis.location ??= { host: 'x', pathname: '/' };
const { cues, page } = await import('../docs/js/howto.js');
for (const which of ['how', 'new']) test(`the ${which} video has no track element, and its files are there`, () => {
  const view = { set innerHTML(h) { this.h = h; }, querySelector() { throw new Error('stop'); } };
  assert.throws(() => page(view, which), /stop/); assert.match(view.h, /<video/); assert.doesNotMatch(view.h, /<track/);
  for (const [, f] of view.h.matchAll(/(?:src|poster)="([^"?]+)/g)) assert.ok(existsSync(new URL(`../docs/${f}`, import.meta.url)), f);
});
for (const f of ['how-to', 'whats-new']) test(`every caption line of ${f} is read, in order`, () => {
  const vtt = readFileSync(new URL(`../docs/video/${f}.vtt`, import.meta.url), 'utf8'), c = cues(vtt);
  assert.equal(c.length, vtt.match(/-->/g).length); assert.ok(c.every(([a, b, t], i) => a < b && t && !/-->/.test(t) && (!i || a >= c[i - 1][0])));
});
