#!/usr/bin/env node
// The example designs the user builds in the designer and hands over as JSON (assets/source/examples/; 2026-12-05, user
// 「作例は再生成しない。全て空にする。こっちからJSONで渡す」: every earlier example was discarded and the folder starts empty).
// They are taken as they are: Core.buildDesign(key) is the user's file, loaded. Each design is listed in the folder's
// manifest.json (designs: key -> {file, gzip_sha256, source_sha256, source_bytes}).
// This script writes them into data/user-examples.js as USER_EXAMPLES (each design the file's JSON text, parsed only when the
// example is built). That file is for the tools and the tests only: the game never builds an example (it opens
// data/examples/<key>/design.json.gz), so the page and the Workers do not load it and it is not in the asset manifest
// (2026-12-02, user: 外す. In data/imperial2.js the block cost every page load and every Worker 12 MB that nothing read).
// The designs the user handed over on 2026-12-02 are no longer examples, and their files (assets/source/user-examples-2026-12-02/)
// were removed on 2026-12-08 (user「旧作例は残さないで」).
//   node scripts/build-user-examples.cjs          rewrite data/user-examples.js (and take the old block out of data/imperial2.js)
//   node scripts/build-user-examples.cjs --check  exit 1 if the block, the manifest or the sources disagree
//   node scripts/build-user-examples.cjs --add <key> <design.json>
//        take in one design file the user handed over: stored gzipped, byte for byte, as assets/source/examples/<key>.json.gz and
//        listed in the folder's manifest with its hashes. Then run this script without arguments and
//        node scripts/refresh-examples.cjs --keys <key,...> (docs/examples-reset-2026-12-05.md).
//   node scripts/build-user-examples.cjs --carried
//        after a new calculation version (Core.FLEET_PROFILE_VERSION): a ship keeps the figures of the craft it plans to carry, and Core drops
//        figures of an older version. This puts the bundled craft's present figures (data/examples/<ref>/craft.json) in their place. Order:
//        refresh-examples for the craft, --carried, this script without arguments, refresh-examples for the ships it names.
//   node scripts/build-user-examples.cjs --settle <key,...>
//        2026-12-22 #183: the room of the automatic heat converters (deckHeatM3) follows a design's figures; the editor changes it by itself after each
//        recalculation. A new calculation version moves the figures, so a bundled design would be changed, and worked out again, as soon as it is opened. This
//        puts the settled room in the design (Core.settleDeckHeat, the editor's own step; nothing else of it changes). refresh-examples.cjs asks for it by name.
//   --add takes a design file the game exported (design JSON with 3D data and figures) as well: the design is the part that is stored here.
// 2026-12-20 (user「何故ただの設計なのにコアに取り込む必要がある？」): Core keeps no list of the examples; a design is an example
// because its file is here. Its name, faction and length are the file's own (the game's list reads them from data/fleet.js).
const fs = require('node:fs'), path = require('node:path'), zlib = require('node:zlib'), crypto = require('node:crypto');
const root = path.resolve(process.env.KS_TEST_ROOT || path.join(__dirname, '..')), dir = path.join(root, 'assets/source/examples');
const sha = b => crypto.createHash('sha256').update(b).digest('hex');
const writeNew = (file, data) => { fs.writeFileSync(file + '.new', data); fs.renameSync(file + '.new', file); }/* a new file: a hard-linked copy elsewhere keeps its text */;
if (process.argv[2] === '--add') {
  const [key, src] = process.argv.slice(3);
  if (!/^[a-z][a-z0-9_]*$/.test(key || '') || !src) { console.error('usage: build-user-examples.cjs --add <key: a-z, 0-9, _> <design.json>'); process.exit(1); }
  const given = fs.readFileSync(path.resolve(src)), raw = given[0] === 31 && given[1] === 139 ? zlib.gunzipSync(given) : given, d = JSON.parse(raw.toString('utf8'));
  if (d.format !== 'starship-yard' || !Array.isArray(d.parts)) { console.error(src + ': not a design file (format starship-yard, parts)'); process.exit(1); }
  const listFile = path.join(dir, 'manifest.json'), list = JSON.parse(fs.readFileSync(listFile, 'utf8')), rel = 'assets/source/examples/' + key + '.json.gz', gz = zlib.gzipSync(raw, {level: 9});
  if (!zlib.gunzipSync(gz).equals(raw)) throw new Error('the stored file does not give back the design');
  writeNew(path.join(root, rel), gz);
  list.designs[key] = {file: rel, gzip_sha256: sha(gz), source_sha256: sha(raw), source_bytes: raw.length};
  list.designs = Object.fromEntries(Object.entries(list.designs).sort(([a], [b]) => a < b ? -1 : 1));
  writeNew(listFile, JSON.stringify(list, null, 1) + '\n');
  console.log('Took in ' + key + ' (' + raw.length + ' bytes, ' + d.parts.length + ' parts, name "' + (d.name || '') + '", hull length ' + (d.hull?.L ?? '?') + ' m). Next: run this script without arguments, then node scripts/refresh-examples.cjs --keys ' + key + '.');
  process.exit(0);
}
if (process.argv[2] === '--settle') {
  const listFile = path.join(dir, 'manifest.json'), list = JSON.parse(fs.readFileSync(listFile, 'utf8')), keys = String(process.argv[3] || '').split(',').filter(Boolean), {C} = require('./update-ship-examples.cjs').loadRuntime(root), changed = [];
  if (!keys.length || keys.some(k => !Object.hasOwn(list.designs, k))) { console.error('usage: build-user-examples.cjs --settle <key,...> (keys of assets/source/examples/manifest.json)'); process.exit(1); }
  for (const key of keys) {
    const m = list.designs[key], d = JSON.parse(zlib.gunzipSync(fs.readFileSync(path.join(root, m.file))).toString('utf8')), s = C.deserialize(JSON.parse(JSON.stringify(d))), was = d.deckHeatM3;
    C.remount(s, {keepFitPose: true}); C.syncCompartments(s); const S = C.settleDeckHeat(s, 8);
    if (C.deckHeatSettle(s, S) != null) { console.error(key + ': the converter room does not settle'); process.exitCode = 1; continue; }
    if (s.deckHeatM3 === was) { console.log(key + ': settled already'); continue; }
    if (s.deckHeatM3 > 0) d.deckHeatM3 = s.deckHeatM3; else delete d.deckHeatM3;
    const raw = Buffer.from(JSON.stringify(d)), gz = zlib.gzipSync(raw, {level: 9});
    writeNew(path.join(root, m.file), gz); Object.assign(m, {gzip_sha256: sha(gz), source_sha256: sha(raw), source_bytes: raw.length}); changed.push(key);
    writeNew(listFile, JSON.stringify(list, null, 1) + '\n'); console.log(key + ': converter room ' + (was ?? 'none') + ' -> ' + (d.deckHeatM3 ?? 'none') + ' m3');
  }
  console.log(changed.length ? 'Next: run this script without arguments, then node scripts/refresh-examples.cjs --keys ' + changed.join(',') : 'Nothing changed');
  process.exit(process.exitCode || 0);
}
if (process.argv[2] === '--carried') {
  const listFile = path.join(dir, 'manifest.json'), list = JSON.parse(fs.readFileSync(listFile, 'utf8')), figures = {}, changed = [];
  const present = ref => figures[ref] ??= (() => { const f = path.join(root, 'data/examples', ref, 'craft.json'); if (!/^[a-z][a-z0-9_]*$/.test(ref) || !fs.existsSync(f)) return {none: true}; const {blueprintSha256: _own, ...rest} = JSON.parse(fs.readFileSync(f, 'utf8')); return rest; })();
  for (const [key, m] of Object.entries(list.designs)) {
    const before = zlib.gunzipSync(fs.readFileSync(path.join(root, m.file))), d = JSON.parse(before.toString('utf8')); let n = 0;
    for (const row of d.plannedAir || []) {
      if (!row.design?.ref || row.design.blueprint) continue;
      const own = present(row.design.ref); if (own.none) { console.error(key + ': no bundled craft ' + row.design.ref + ' (left as it is)'); continue; }
      const next = {...own, name: row.design.name}; if (JSON.stringify(next) !== JSON.stringify(row.design)) { row.design = next; n++; }
    }
    if (!n) continue;
    const raw = Buffer.from(JSON.stringify(d)), gz = zlib.gzipSync(raw, {level: 9});
    writeNew(path.join(root, m.file), gz); Object.assign(m, {gzip_sha256: sha(gz), source_sha256: sha(raw), source_bytes: raw.length}); changed.push(key);
    console.log(key + ': ' + n + ' carried craft brought up to date');
  }
  if (changed.length) writeNew(listFile, JSON.stringify(list, null, 1) + '\n');
  console.log(changed.length ? 'Next: run this script without arguments, then node scripts/refresh-examples.cjs --keys ' + changed.join(',') : 'Every carried craft is up to date');
  process.exit(0);
}
const manifest = JSON.parse(fs.readFileSync(path.join(dir, 'manifest.json'), 'utf8')), out = {};
for (const [key, m] of Object.entries(manifest.designs)) {
  const gz = fs.readFileSync(path.join(root, m.file)), raw = zlib.gunzipSync(gz);
  if (sha(gz) !== m.gzip_sha256) throw new Error(key + ': the stored file does not match its gzip hash');
  if (sha(raw) !== m.source_sha256 || raw.length !== m.source_bytes) throw new Error(key + ': the design does not match the hash of the user\'s file');
  const d = JSON.parse(raw); if (d.format !== 'starship-yard' || !Array.isArray(d.parts)) throw new Error(key + ': not a design file');
  out[key] = raw.toString('utf8');
}
const keys = Object.keys(out).sort();
const begin = '// <user-examples> generated by scripts/build-user-examples.cjs from assets/source/examples/ (the user\'s designs, handed over as JSON); do not edit by hand\n', end = '// </user-examples>\n';
const block = begin + 'const USER_EXAMPLES=Object.freeze({' + keys.map(k => JSON.stringify(k) + ':' + JSON.stringify(out[k])).join(',\n') + '});\n' + end;
const file = path.join(root, 'data/user-examples.js'), text = fs.existsSync(file) ? fs.readFileSync(file, 'utf8') : '', next = block;
const oldFile = path.join(root, 'data/imperial2.js'), old = fs.readFileSync(oldFile, 'utf8'), i = old.indexOf('// <user-examples>'), j = old.indexOf(end);
const runtimeText = ['index.html', 'js/worker.js', 'js/engine.js', 'js/app.js', 'scripts/update-asset-manifest.cjs'].map(f => fs.readFileSync(path.join(root, f), 'utf8')).join('\n');
if (process.argv.includes('--check')) {
  if (next !== text) { console.error('USER_EXAMPLES in data/user-examples.js is not the user\'s files'); process.exit(1); }
  if (i >= 0 || /USER_EXAMPLES/.test(old)) { console.error('data/imperial2.js still carries USER_EXAMPLES'); process.exit(1); }
  if (/user-examples\.js/.test(runtimeText)) { console.error('the game must not load data/user-examples.js'); process.exit(1); }
  console.log('USER_EXAMPLES matches the user\'s files (' + keys.length + ' designs)');
} else { writeNew(file, next); if (i >= 0 && j > i) fs.writeFileSync(oldFile, old.slice(0, i) + old.slice(j + end.length)); console.log('Wrote USER_EXAMPLES: ' + keys.length + ' designs, ' + block.length + ' bytes'); }
