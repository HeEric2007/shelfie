// A style name that starts over in a second place changes both, which has squashed things on other pages before.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

test('no style name is defined from scratch in two places', () => {
  const css = readFileSync(new URL('../docs/app.css', import.meta.url), 'utf8').replace(/\/\*[^]*?\*\//g, (c) => c.replace(/[^\n]/g, '')), seen = new Map(), twice = [];
  let depth = 0;
  css.split('\n').forEach((line, i) => {
    for (const m of line.matchAll(/(?:(^|[}{])\.([a-z][\w-]*)(?=\{[^}]*(?:display|position|height)\s*:))|[{}]/g)) {
      if (m[2] && depth === 0 && m[1] !== '{') { if (seen.has(m[2]) && i - seen.get(m[2]) > 1) twice.push(`${m[2]} on lines ${seen.get(m[2]) + 1} and ${i + 1}`); else seen.set(m[2], i); }
      if (m[0].startsWith('{')) depth++; if (m[0].startsWith('}')) depth--;
    }
  });
  assert.deepEqual(twice, []);
});
