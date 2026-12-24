import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cpSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const list = (sw) => new Function(`return ${sw.match(/^const LIST = (.*);$/m)[1]}`)();
test('every script the app loads is saved on the phone', () => {
  const have = list(readFileSync('docs/sw.js', 'utf8'));
  for (const d of ['js', 'js/friends', 'js/room', 'js/pet']) for (const f of readdirSync(`docs/${d}`).filter((x) => /^[^ ]+\.js$/.test(x))) assert.ok(have.includes(`${d}/${f}`), `${d}/${f} is missing from sw.js`);
});
test('the source copy is not stamped', () => assert.match(readFileSync('docs/sw.js', 'utf8'), /^const STAMP = null;$/m));
test('any change makes a new version, and no change keeps it', () => {
  const dir = mkdtempSync(join(tmpdir(), 'stamp-'));
  try {
    cpSync('docs', dir, { recursive: true, filter: (f) => !/\/img(\/|$)|\.(onnx|wasm)$/.test(f) });
    const run = () => { execFileSync('node', ['tools/stamp.mjs', dir]); return JSON.parse(readFileSync(join(dir, 'sw.js'), 'utf8').match(/^const STAMP = (.*);$/m)[1]).id; };
    const a = run(); assert.match(a, /^[0-9a-f]{12}$/); assert.equal(run(), a);
    writeFileSync(join(dir, 'app.css'), 'body{}'); assert.notEqual(run(), a);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});
// Safari can keep using an old script after an update, unless its address changed.
test('when published, every script is asked for by version', () => {
  const dir = mkdtempSync(join(tmpdir(), 'stamp-'));
  try {
    cpSync('docs', dir, { recursive: true, filter: (f) => !/\/img(\/|$)|\.(onnx|wasm)$/.test(f) }); execFileSync('node', ['tools/stamp.mjs', dir]);
    const own = list(readFileSync('docs/sw.js', 'utf8')).filter((f) => /\.js$/.test(f)); let n = 0;
    for (const f of ['index.html', ...own.filter((x) => /^js\//.test(x))]) for (const [, to, tag] of readFileSync(join(dir, f), 'utf8').matchAll(/(?:\bfrom |\bimport\(|\bnew URL\(|\b(?:src|href)=)['"]([\w./-]+\.js)(\?[0-9a-f]{12})?['"]/g)) {
      if (!own.includes(new URL(to, `http://x/${f}`).pathname.slice(1))) continue; n += 1; assert.ok(tag, `${f} asks for ${to} without a version`);
    }
    assert.ok(n > 100);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});
