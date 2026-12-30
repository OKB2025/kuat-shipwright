#!/usr/bin/env node
// What the planet picker says of each world's ground (js/app.js, PP_LAND): its kind and the three biomes that take up most of it. Working them out for every world takes some four seconds on a computer
// (World.sites), too long for a phone to wait for, so they are kept as a table. Run this after the worlds or their biomes were changed; tests/planet-picker-2026-12-30.cjs says when it is out of date.
//   node scripts/build-planet-picker.cjs [--check]
const fs = require('node:fs'), path = require('node:path'), vm = require('node:vm'), root = path.join(__dirname, '..'), file = path.join(root, 'js/app.js');
function table() {
  const c = vm.createContext({console, performance});for (const f of ['data/reference.js', 'data/imperial2.js', 'data/fleet.js', 'js/core.js', 'js/gfx.js']) vm.runInContext(fs.readFileSync(path.join(root, f), 'utf8'), c, {filename: f});
  const {Galaxy: G, World: W} = vm.runInContext('({Galaxy, World})', c), out = {};
  for (const s of G.SYSTEMS) {
    const v = s.v, w = v.k === 3 ? null : W.of(W.planetOf({name: s.key, planet: {gal: s.key, kind: v.k, look: v.look || null, ring: v.ring || null, radius: v.r}}));if (!w) { out[s.key] = '';continue; }
    const m = {};for (const q of W.sites(w)) m[q.biome] = (m[q.biome] || 0) + q.share;const b = (...l) => l.reduce((a, k) => a + (m[k] || 0), 0), sea = w.share?.sea || 0;
    const kind = b('city') > .5 ? 'c' : sea >= .7 ? 's' : b('ice', 'tundra') > .5 ? 'i' : b('desert', 'rock', 'barren') > .6 ? 'd' : b('forest', 'giant', 'jungle', 'swamp', 'gloom', 'fungus') > .5 ? 'f' : '-';
    out[s.key] = [kind, ...Object.entries(m).filter(x => x[1] >= .1).sort((a, b) => b[1] - a[1]).slice(0, 3).map(x => x[0])].join(' ');
  }
  return `const PP_LAND={${Object.entries(out).map(([k, v]) => `${k}:'${v}'`).join(',')}};`;
}
if (require.main === module) {
  const app = fs.readFileSync(file, 'utf8'), re = /const PP_LAND=\{[^}]*\};/, next = table();if (!re.test(app)) throw Error('PP_LAND is not in js/app.js');
  if (process.argv.includes('--check')) { if (!app.includes(next)) { console.error('PP_LAND is out of date: node scripts/build-planet-picker.cjs');process.exitCode = 1; } } else { fs.writeFileSync(file, app.replace(re, () => next));console.log(next.length + " characters"); }
}
module.exports = {table};
