// Runs when the site is published. Writes a fingerprint of every app file into sw.js, so phones can open
// from their saved copy and still notice each new version. Usage: node tools/stamp.mjs [folder]
import { readFileSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { join } from 'node:path';
const dir = process.argv[2] || 'docs', at = join(dir, 'sw.js'), sha = (b) => createHash('sha256').update(b).digest('hex');
const code = readFileSync(at, 'utf8'), mark = /^const STAMP = .*;$/m, list = code.match(/^const LIST = (.*);$/m)?.[1];
if (!list || !mark.test(code)) throw new Error('sw.js does not look as expected');
const names = new Function(`return ${list}`)(), path = (f) => join(dir, f || 'index.html'), text = (f) => readFileSync(path(f), 'utf8'), bare = (s) => s.replace(/(\.(?:js|css))\?[0-9a-f]{12}(?=['"])/g, '$1');
const id = sha(JSON.stringify(names.map((f) => [f, /\.js$|\.css$/.test(f) || !f ? sha(bare(text(f))) : sha(readFileSync(path(f)))])) + code.replace(mark, '')).slice(0, 12);
// Safari can hand a page the old copy of a script it already has open, even after an update. With the version in every
// address, an old script can never end up next to a new one.
const own = (from, to) => names.includes(new URL(to, `http://x/${from}`).pathname.slice(1)), tag = (f, find) => { const was = text(f), now = bare(was).replace(find, (all, start, to) => (own(f, to) ? `${start}${to}?${id}` : all)); if (now !== was) writeFileSync(path(f), now); };
for (const f of names) if (/^js\/.*\.js$/.test(f)) tag(f, /(\bfrom '|\bimport\('|\bnew URL\(')(\.{1,2}\/[\w./-]+\.js)(?=')/g);
tag('', /(\b(?:src|href)=")([\w./-]+\.(?:js|css))(?=")/g);
const files = Object.fromEntries(names.map((f) => [f, sha(readFileSync(path(f)))]));
writeFileSync(at, code.replace(mark, () => `const STAMP = ${JSON.stringify({ id, files })};`));
console.log(`version ${id}, ${Object.keys(files).length} files`);
