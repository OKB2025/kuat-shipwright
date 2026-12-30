#!/usr/bin/env node
// The site as the player gets it: what the game reads and nothing else (docs/site-only-game-2026-12-31.md).
//   node scripts/build-site.cjs OUT      copies it to OUT (a new or empty folder)
//   node scripts/build-site.cjs --list   what is left out, by kind, with sizes
// Everything under js/ and data/ goes along unless it is named in LEFT: a new file of the game needs no line here.
'use strict';
const fs = require('node:fs'), path = require('node:path'), {execFileSync} = require('node:child_process');
const ROOT = path.resolve(__dirname, '..');
const TAKEN = [/^index\.html$/, /^\.nojekyll$/, /^js\//, /^data\//, /^assets\/licenses\//];
// Files of the tools and the tests among the data: the game reads none of them (its rows are in data/fleet.js).
const LEFT = [/^data\/user-examples\.js$/, /^data\/examples\/[^/]+\.json$/, /^data\/examples\/[^/]+\/(combat|craft|ground)\.json$/];
const MAX_MB = 900; // GitHub Pages: 1 GB at most
const taken = f => TAKEN.some(r => r.test(f)) && !LEFT.some(r => r.test(f));
const files = root => execFileSync('git', ['ls-files', '-z'], {cwd: root, maxBuffer: 1e8}).toString().split('\0').filter(Boolean);
const kind = f => { const p = f.split('/'); return p[0] === 'data' ? p[1] === 'examples' && p.length > 3 ? 'data/examples/*/' + p.at(-1) : p[1] === 'examples' ? 'data/examples/*.json' : f : p.length > 2 && ['docs', 'assets'].includes(p[0]) ? p.slice(0, 2).join('/') : p.length > 1 ? p[0] : f; };
// Every file that the start page and the list of designs name.
function named(root) {
  const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8'), m = JSON.parse(html.match(/window\.KS_FILES=(\{[^\n]*\});/)[1]), out = new Set(Object.keys(m.sizes));
  for (const [, u] of html.matchAll(/\b(?:src|href|poster)="((?:js|data|assets|docs)\/[^"?#]+)/g)) out.add(u);
  for (const [u] of fs.readFileSync(path.join(root, 'data/fleet.js'), 'utf8').matchAll(/(?<=")data\/[^"\\]+\.[a-z0-9]+(?=")/g)) out.add(u);
  return [...out].sort();
}
function build(root, out) {
  if (fs.existsSync(out) && fs.readdirSync(out).length) throw Error(out + ' is not empty');
  const list = files(root).filter(taken), have = new Set(list), lost = named(root).filter(f => !have.has(f));
  if (lost.length) throw Error('The game names files that the site would not have: ' + lost.slice(0, 8).join(', '));
  let size = 0; const dirs = new Set();
  for (const f of list) { const to = path.join(out, f), d = path.dirname(to); if (!dirs.has(d)) { fs.mkdirSync(d, {recursive: true}); dirs.add(d); } fs.copyFileSync(path.join(root, f), to); size += fs.statSync(to).size; }
  if (size > MAX_MB * 1e6) throw Error(`The site is ${Math.round(size / 1e6)} MB, more than ${MAX_MB}`);
  return {files: list.length, size};
}
function leftOut(root) {
  const by = new Map(); let kept = 0, left = 0;
  for (const l of execFileSync('git', ['-c', 'core.quotePath=false', 'ls-tree', '-r', '-l', 'HEAD'], {cwd: root, maxBuffer: 1e8}).toString().split('\n')) {
    const m = l.match(/^\S+ blob \S+ +(\d+)\t(.*)$/); if (!m) continue; const s = +m[1]; if (taken(m[2])) { kept += s; continue; } left += s; const k = kind(m[2]), r = by.get(k) || [0, 0]; r[0] += s; r[1]++; by.set(k, r); }
  return {kept, left, rows: [...by].map(([k, [s, n]]) => ({kind: k, size: s, files: n})).sort((a, b) => b.size - a.size)};
}
module.exports = {taken, files, named, build, leftOut};
if (require.main === module) {
  const a = process.argv[2], mb = n => (n / 1e6).toFixed(1).padStart(7);
  if (a === '--list') { const r = leftOut(ROOT); for (const x of r.rows) console.log(mb(x.size), String(x.files).padStart(5), x.kind); console.log(`left out ${mb(r.left)} MB, published ${mb(r.kept)} MB`); }
  else if (!a || a.startsWith('-')) { console.error('node scripts/build-site.cjs OUT | --list'); process.exit(1); }
  else { const r = build(ROOT, path.resolve(a)); console.log(`${r.files} files, ${mb(r.size).trim()} MB in ${a}`); }
}
