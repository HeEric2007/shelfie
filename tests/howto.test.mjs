// The tutorial: captions are drawn by the app, because a <track> stops the video on iPhones with iOS 27.
import test from 'node:test'; import assert from 'node:assert/strict'; import { readFileSync } from 'node:fs';
globalThis.location ??= { host: 'x', pathname: '/' };
const { cues, page } = await import('../docs/js/howto.js');
test('the video has no track element', () => {
  const view = { set innerHTML(h) { this.h = h; }, querySelector() { throw new Error('stop'); } };
  assert.throws(() => page(view), /stop/); assert.match(view.h, /<video/); assert.doesNotMatch(view.h, /<track/);
});
test('every caption line is read, in order', () => {
  const vtt = readFileSync(new URL('../docs/video/how-to.vtt', import.meta.url), 'utf8'), c = cues(vtt);
  assert.equal(c.length, vtt.match(/-->/g).length); assert.ok(c.every(([a, b, t], i) => a < b && t && !/-->/.test(t) && (!i || a >= c[i - 1][0])));
});
