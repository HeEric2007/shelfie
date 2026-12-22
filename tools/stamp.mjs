// Runs when the site is published. Writes a fingerprint of every app file into sw.js, so phones can open
// from their saved copy and still notice each new version. Usage: node tools/stamp.mjs [folder]
import { readFileSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { join } from 'node:path';
const dir = process.argv[2] || 'docs', at = join(dir, 'sw.js'), sha = (b) => createHash('sha256').update(b).digest('hex');
const code = readFileSync(at, 'utf8'), mark = /^const STAMP = .*;$/m, list = code.match(/^const LIST = (.*);$/m)?.[1];
if (!list || !mark.test(code)) throw new Error('sw.js does not look as expected');
const files = Object.fromEntries(new Function(`return ${list}`)().map((f) => [f, sha(readFileSync(join(dir, f || 'index.html')))]));
const id = sha(JSON.stringify(files) + code.replace(mark, '')).slice(0, 12);
writeFileSync(at, code.replace(mark, () => `const STAMP = ${JSON.stringify({ id, files })};`));
console.log(`version ${id}, ${Object.keys(files).length} files`);
