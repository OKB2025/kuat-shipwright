#!/usr/bin/env node
// The example designs the user builds in the designer and hands over as JSON (assets/source/examples/; 2026-12-05, user
// 「作例は再生成しない。全て空にする。こっちからJSONで渡す」: every earlier example was discarded and the folder starts empty).
// They are taken as they are: Core.buildDesign(key) is the user's file, loaded. Each design is listed in the folder's
// manifest.json (designs: key -> {file, gzip_sha256, source_sha256, source_bytes}).
// This script writes them into data/user-examples.js as USER_EXAMPLES (each design the file's JSON text, parsed only when the
// example is built). 2026-12-28: the texts had come to 74 MB for 125 designs, and GitHub takes no file of 100 MB or more, so the file holds each design as its
// gzipped source, in base64, and unpacks one when it is asked for (docs/small-user-examples-2026-12-28.md). Whoever loads the file sees the same USER_EXAMPLES as before. That file is for the tools and the tests only: the game never builds an example (it opens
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
// 2026-12-20 (user「何故ただの設計なのにコアに取り込む必要がある？」): Core keeps no list of the examples; a design is an example
// because its file is here. Its name, faction and length are the file's own (the game's list reads them from data/fleet.js).
const fs = require('node:fs'), path = require('node:path'), zlib = require('node:zlib'), crypto = require('node:crypto');
const root = path.resolve(process.env.KS_TEST_ROOT || path.join(__dirname, '..')), dir = path.join(root, 'assets/source/examples');
const sha = b => crypto.createHash('sha256').update(b).digest('hex');
const writeNew = (file, data) => { fs.writeFileSync(file + '.new', data); fs.renameSync(file + '.new', file); }/* a new file: a hard-linked copy elsewhere keeps its text */;
if (process.argv[2] === '--add') {
  const [key, src] = process.argv.slice(3);
  if (!/^[a-z][a-z0-9_]*$/.test(key || '') || !src) { console.error('usage: build-user-examples.cjs --add <key: a-z, 0-9, _> <design.json>'); process.exit(1); }
  const raw = fs.readFileSync(path.resolve(src)), d = JSON.parse(raw.toString('utf8'));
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
if (process.argv[2] === '--carried') {
  const listFile = path.join(dir, 'manifest.json'), list = JSON.parse(fs.readFileSync(listFile, 'utf8')), figures = {}, changed = [];
  const present = ref => figures[ref] ??= (() => { const f = path.join(root, 'data/examples', ref, 'craft.json'); if (!/^[a-z][a-z0-9_]*$/.test(ref) || !fs.existsSync(f)) return {none: true}; const {blueprintSha256: _own, ...rest} = JSON.parse(fs.readFileSync(f, 'utf8')); return rest; })();
  // Every file is checked against the list first and written only when all are ready, the list right after them: a run that broke off half way left files the next
  // run took for up to date, with a list that no longer matched (additional review 2026-12-23).
  const files = [];
  for (const [key, m] of Object.entries(list.designs)) {
    const stored = fs.readFileSync(path.join(root, m.file)); if (sha(stored) !== m.gzip_sha256) { console.error(key + ': the stored file does not match assets/source/examples/manifest.json (a run that broke off?). Nothing was written; take the files and the list from one state first.'); process.exit(1); }
    const before = zlib.gunzipSync(stored), d = JSON.parse(before.toString('utf8')); let n = 0;
    for (const row of d.plannedAir || []) {
      if (!row.design?.ref || row.design.blueprint) continue;
      const own = present(row.design.ref); if (own.none) { console.error(key + ': no bundled craft ' + row.design.ref + ' (left as it is)'); continue; }
      const next = {...own, name: row.design.name}; if (JSON.stringify(next) !== JSON.stringify(row.design)) { row.design = next; n++; }
    }
    if (!n) continue;
    const raw = Buffer.from(JSON.stringify(d)), gz = zlib.gzipSync(raw, {level: 9});
    files.push([path.join(root, m.file), gz]); Object.assign(m, {gzip_sha256: sha(gz), source_sha256: sha(raw), source_bytes: raw.length}); changed.push(key);
    console.log(key + ': ' + n + ' carried craft brought up to date');
  }
  for (const [file, gz] of files) writeNew(file, gz);
  if (changed.length) writeNew(listFile, JSON.stringify(list, null, 1) + '\n');
  console.log(changed.length ? 'Next: run this script without arguments, then node scripts/refresh-examples.cjs --keys ' + changed.join(',') : 'Every carried craft is up to date');
  process.exit(0);
}
const manifest = JSON.parse(fs.readFileSync(path.join(dir, 'manifest.json'), 'utf8')), out = {}, packed = {};
for (const [key, m] of Object.entries(manifest.designs)) {
  const gz = fs.readFileSync(path.join(root, m.file)), raw = zlib.gunzipSync(gz);
  if (sha(gz) !== m.gzip_sha256) throw new Error(key + ': the stored file does not match its gzip hash');
  if (sha(raw) !== m.source_sha256 || raw.length !== m.source_bytes) throw new Error(key + ': the design does not match the hash of the user\'s file');
  const d = JSON.parse(raw); if (d.format !== 'starship-yard' || !Array.isArray(d.parts)) throw new Error(key + ': not a design file');
  out[key] = raw.toString('utf8'); packed[key] = gz.toString('base64');
}
const keys = Object.keys(out).sort();
// How the file unpacks a design. It runs in the bare contexts of the tools and tests (no atob, TextDecoder or zlib), so the base64, the inflate (RFC 1951) and the UTF-8 are its own. The text unpacked last is
// kept (Core asks twice for one), and no more: all of them take 80 MB and more. --check and tests/user-examples-packed-2026-12-28.cjs compare every design with what zlib gives.
const unpack = function (text) {
  const code = new Uint8Array(128); for (let i = 0; i < 64; i++) code['ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/'.charCodeAt(i)] = i;
  let end = text.length; while (text[end - 1] === '=') end--;
  const z = new Uint8Array(end * 3 >> 2); for (let i = 0, n = 0, v = 0, b = 0; i < end; i++) { v = v << 6 | code[text.charCodeAt(i)]; b += 6; if (b >= 8) { b -= 8; z[n++] = v >> b; v &= (1 << b) - 1; } }
  if (z[0] !== 31 || z[1] !== 139 || z[2] !== 8 || z[3] !== 0) throw new Error('USER_EXAMPLES: not a plain gzip file');
  const size = new DataView(z.buffer).getUint32(z.length - 4, true), o = new Uint8Array(size); let at = 10, bits = 0, held = 0, n = 0;
  const more = () => { if (at >= z.length) throw new Error('USER_EXAMPLES: a damaged design'); bits |= z[at++] << held; held += 8; }; // (the eight bytes after the codes are more than any look ahead)
  const take = k => { while (held < k) more(); const v = bits & (1 << k) - 1; bits >>>= k; held -= k; return v; };
  // A table of the codes of up to 15 bits: symbol << 4 | length, found by the next 15 bits.
  const table = lengths => { const count = new Uint16Array(16), next = new Uint16Array(16), t = new Uint16Array(32768); for (const l of lengths) if (l) count[l]++; for (let l = 1, c = 0; l < 16; l++) { next[l] = c; c = c + count[l] << 1; }
    lengths.forEach((l, symbol) => { if (!l) return; let c = next[l]++, r = 0; for (let i = 0; i < l; i++) { r = r << 1 | c & 1; c >>= 1; } for (; r < 32768; r += 1 << l) t[r] = symbol << 4 | l; }); return t; };
  const symbol = t => { while (held < 15) more(); const e = t[bits & 32767]; if (!e) throw new Error('USER_EXAMPLES: a damaged design'); bits >>>= e & 15; held -= e & 15; return e >> 4; };
  const LB = [3, 4, 5, 6, 7, 8, 9, 10, 11, 13, 15, 17, 19, 23, 27, 31, 35, 43, 51, 59, 67, 83, 99, 115, 131, 163, 195, 227, 258], LX = [0, 0, 0, 0, 0, 0, 0, 0, 1, 1, 1, 1, 2, 2, 2, 2, 3, 3, 3, 3, 4, 4, 4, 4, 5, 5, 5, 5, 0];
  const DB = [1, 2, 3, 4, 5, 7, 9, 13, 17, 25, 33, 49, 65, 97, 129, 193, 257, 385, 513, 769, 1025, 1537, 2049, 3073, 4097, 6145, 8193, 12289, 16385, 24577];
  for (let last = 0; !last;) {
    last = take(1); const kind = take(2);
    if (kind === 0) { at -= held >> 3; bits = held = 0; const len = z[at] | z[at + 1] << 8; at += 4; if (at + len > z.length || n + len > size) throw new Error('USER_EXAMPLES: a damaged design'); o.set(z.subarray(at, at + len), n); at += len; n += len; continue; }
    if (kind === 3) throw new Error('USER_EXAMPLES: a damaged design');
    let lit, dist;
    if (kind === 1) { lit = table(Array.from({length: 288}, (_, i) => i < 144 ? 8 : i < 256 ? 9 : i < 280 ? 7 : 8)); dist = table(Array(30).fill(5)); }
    else {
      const nl = take(5) + 257, nd = take(5) + 1, nc = take(4) + 4, cl = Array(19).fill(0); for (let i = 0; i < nc; i++) cl[[16, 17, 18, 0, 8, 7, 9, 6, 10, 5, 11, 4, 12, 3, 13, 2, 14, 1, 15][i]] = take(3);
      const t = table(cl), all = []; while (all.length < nl + nd) { const s = symbol(t); if (s < 16) all.push(s); else { const v = s === 16 ? all[all.length - 1] : 0; for (let k = s === 16 ? 3 + take(2) : s === 17 ? 3 + take(3) : 11 + take(7); k--;) all.push(v); } }
      lit = table(all.slice(0, nl)); dist = table(all.slice(nl));
    }
    for (;;) { const s = symbol(lit); if (s < 256) { o[n++] = s; continue; } if (s === 256) break; const len = LB[s - 257] + take(LX[s - 257]), d = symbol(dist), back = DB[d] + take(d < 4 ? 0 : (d >> 1) - 1); for (let k = 0; k < len; k++, n++) o[n] = o[n - back]; }
  }
  if (n !== size) throw new Error('USER_EXAMPLES: a damaged design');
  let s = ''; const units = new Uint16Array(8192); let u = 0;
  for (let i = 0; i < n;) { if (u > 8190) { s += String.fromCharCode.apply(null, units.subarray(0, u)); u = 0; }
    const c = o[i++]; if (c < 128) units[u++] = c; else if (c < 224) units[u++] = (c & 31) << 6 | o[i++] & 63; else if (c < 240) { units[u++] = (c & 15) << 12 | (o[i++] & 63) << 6 | o[i++] & 63; }
    else { const p = ((c & 7) << 18 | (o[i++] & 63) << 12 | (o[i++] & 63) << 6 | o[i++] & 63) - 65536; units[u++] = 55296 + (p >> 10); units[u++] = 56320 + (p & 1023); } }
  return s + String.fromCharCode.apply(null, units.subarray(0, u));
};
const begin = '// <user-examples> generated by scripts/build-user-examples.cjs from assets/source/examples/ (the user\'s designs, handed over as JSON); do not edit by hand\n', end = '// </user-examples>\n';
const block = begin + 'const USER_EXAMPLES=(()=>{const unpack=' + unpack + ',packed={' + keys.map(k => JSON.stringify(k) + ':' + JSON.stringify(packed[k])).join(',\n') + '};\nconst out={};let key=null,text=null;for(const k of Object.keys(packed))Object.defineProperty(out,k,{enumerable:true,get(){if(key!==k){text=unpack(packed[k]);key=k;}return text;}});return Object.freeze(out);})();\n' + end;
// GitHub refuses a push with a file of 100 MB or more: say so here, well before it stops every merge.
if (Buffer.byteLength(block) > 80e6) { console.error('data/user-examples.js would be ' + Math.round(block.length / 1e6) + ' MB; GitHub takes no file of 100 MB. Split it before adding more designs (docs/small-user-examples-2026-12-28.md).'); process.exit(1); }
// What the file gives is what zlib gives, design by design.
{ const given = require('node:vm').runInNewContext(block + 'USER_EXAMPLES'); for (const k of keys) if (given[k] !== out[k]) throw new Error(k + ': data/user-examples.js does not give back the design'); }
const file = path.join(root, 'data/user-examples.js'), text = fs.existsSync(file) ? fs.readFileSync(file, 'utf8') : '', next = block;
const oldFile = path.join(root, 'data/imperial2.js'), old = fs.readFileSync(oldFile, 'utf8'), i = old.indexOf('// <user-examples>'), j = old.indexOf(end);
const runtimeText = ['index.html', 'js/worker.js', 'js/engine.js', 'js/app.js', 'scripts/update-asset-manifest.cjs'].map(f => fs.readFileSync(path.join(root, f), 'utf8')).join('\n');
if (process.argv.includes('--check')) {
  if (next !== text) { console.error('USER_EXAMPLES in data/user-examples.js is not the user\'s files'); process.exit(1); }
  if (i >= 0 || /USER_EXAMPLES/.test(old)) { console.error('data/imperial2.js still carries USER_EXAMPLES'); process.exit(1); }
  if (/user-examples\.js/.test(runtimeText)) { console.error('the game must not load data/user-examples.js'); process.exit(1); }
  console.log('USER_EXAMPLES matches the user\'s files (' + keys.length + ' designs)');
} else { writeNew(file, next); if (i >= 0 && j > i) fs.writeFileSync(oldFile, old.slice(0, i) + old.slice(j + end.length)); console.log('Wrote USER_EXAMPLES: ' + keys.length + ' designs, ' + block.length + ' bytes'); }
