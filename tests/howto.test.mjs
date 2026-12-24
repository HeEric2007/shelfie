// The videos: captions are drawn by the app, because a <track> stops the video on iPhones with iOS 27.
import test from 'node:test'; import assert from 'node:assert/strict'; import { existsSync, readFileSync } from 'node:fs';
globalThis.location ??= { host: 'x', pathname: '/' };
const { cues, page, versions, news, VERSIONS } = await import('../docs/js/howto.js');
for (const [which, show] of [['tutorial', page], ['what’s new', versions], ['1.1', (v) => versions(v, '1.1')], ['1.0', (v) => versions(v, '1.0')], ['newest, for an odd link', (v) => versions(v, '<b>')]]) test(`the ${which} video has no track element, and its files are there`, () => {
  const view = { set innerHTML(h) { this.h = h; }, querySelector() { throw new Error('stop'); } };
  assert.throws(() => show(view), /stop/); assert.match(view.h, /<video/); assert.doesNotMatch(view.h, /<track/);
  for (const [, f] of view.h.matchAll(/(?:src|poster)="([^"?]+)/g)) assert.ok(existsSync(new URL(`../docs/${f}`, import.meta.url)), f);
});
for (const f of ['how-to', 'whats-new', 'whats-new-1-1', 'whats-new-1-2']) test(`every caption line of ${f} is read, in order`, () => {
  const vtt = readFileSync(new URL(`../docs/video/${f}.vtt`, import.meta.url), 'utf8'), c = cues(vtt);
  assert.equal(c.length, vtt.match(/-->/g).length); assert.ok(c.every(([a, b, t], i) => a < b && t && !/-->/.test(t) && (!i || a >= c[i - 1][0])));
});
test('the newest version is first, and it is the one people are told about', () => {
  assert.ok(VERSIONS.every((v, i) => v.also.length && (!i || Date.parse(v.date) <= Date.parse(VERSIONS[i - 1].date))));
  let title; assert.throws(() => news((t) => { title = t; }, { querySelector() { throw new Error('stop'); } }), /stop/); assert.match(title, new RegExp(VERSIONS[0].name.replace('.', '\\.')));
});
