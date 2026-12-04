// Build the static page into web/dist: src files, the wasm engine, the seeds, the query files and the picture cards.
// usage: node tools/build.mjs
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

const WEB = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const ROOT = path.dirname(WEB);
const DIST = path.join(WEB, 'dist');
fs.rmSync(DIST, { recursive: true, force: true });
const copy = (from, to) => fs.cpSync(from, path.join(DIST, to), { recursive: true });
copy(path.join(WEB, 'src'), '.');
const wasm = path.join(WEB, 'node_modules', '@relate', 'relate-wasm');
for (const f of ['relate.js', 'relate_bg.wasm', 'snippets', 'trap.js', 'opfs.js']) copy(path.join(wasm, f), path.join('wasm', f));
copy(path.join(WEB, 'public', 'seed.cypher'), 'seed.cypher');
copy(path.join(ROOT, 'pictures'), 'pictures');
const queries = fs.readdirSync(path.join(ROOT, 'queries')).filter(f => f.endsWith('.cypher')).sort();
const bundle = {};
for (const f of queries) bundle[f.replace(/^\d+-|\.cypher$/g, '')] = fs.readFileSync(path.join(ROOT, 'queries', f), 'utf8');
fs.writeFileSync(path.join(DIST, 'queries.json'), JSON.stringify(bundle, null, 1));
// offline: the service worker caches every file of this build
const files = [];
(function walk(d) { for (const e of fs.readdirSync(d, { withFileTypes: true })) {
  const p = path.join(d, e.name); if (e.isDirectory()) walk(p); else files.push(path.relative(DIST, p).split(path.sep).join('/')); } })(DIST);
const hash = crypto.createHash('sha256');
for (const f of files.sort()) hash.update(f).update(fs.readFileSync(path.join(DIST, f)));
const sw = fs.readFileSync(path.join(DIST, 'sw.js'), 'utf8')
  .replace('__FILES__', JSON.stringify(['./', ...files.filter(f => f !== 'sw.js')]))
  .replace('__VERSION__', hash.digest('hex').slice(0, 12));
fs.writeFileSync(path.join(DIST, 'sw.js'), sw);
const ver = JSON.parse(fs.readFileSync(path.join(WEB, 'package.json'), 'utf8')).version;
console.log(`built web/dist: ${files.length} files, ${queries.length} queries, page ${ver}`);
