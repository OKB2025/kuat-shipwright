'use strict';
// 2026-12-27 The 13 Separatist and Republic vehicles as examples (docs/cis-republic-vehicles-2026-12-27.md; user「PRを作る」): what stands for which type, and that a ground battle fetches and holds the records of its own vehicles only.
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), vm = require('node:vm'), zlib = require('node:zlib');
const root = path.resolve(process.env.KS_TEST_ROOT || path.join(__dirname, '..')), read = f => fs.readFileSync(path.join(root, f), 'utf8'), plain = x => JSON.parse(JSON.stringify(x));
const cx = vm.createContext({console, structuredClone, performance, navigator: {language: 'ja'}});for (const f of ['data/reference.js', 'data/imperial2.js', 'data/fleet.js', 'js/core.js']) vm.runInContext(read(f), cx, {filename: f});
const {C, R, G, Y} = vm.runInContext('({C:Core,R:Rts,G:Ground,Y:YardFleetData})', cx);
const OWN = {atte: 'at_te', atrt: 'at_rt', atap: 'at_ap', av7: 'av_7', spha: 'spha_t', og9: 'og_9', lm432: 'lm_432', dsd1: 'dsd1'}, NEW = [...Object.values(OWN), 'aat', 'mtt', 'ig_227', 'tx_130', 'barc_speeder'];

test('each walker of the table goes by its own design, and no design by a type that is not its own', () => {
 for (const [type, ref] of Object.entries(OWN)) { const p = G.vehicleProfile(type);assert.equal(p.ref, ref);assert.equal(p.hp, Y.blueprints[ref].ground.hp);assert.equal(R.VEHICLES['dv_' + ref].stands, true, ref + ' is chosen by its type'); }
 for (const k of ['droideka', 't47', 'speeder']/* 2026-12-30 (docs/new-republic-vehicles-2026-12-30.md): the T2-B goes by its own (was: with them) *//* 2026-12-28 expectation changed (user「砲塔無しのシャリオットのAPCタイプを作って」, docs/table-craft-to-designs-2026-12-28.md): the ITT and the APC are the Chariot (was: with them) *//* 2026-12-27 the AAT, the MTT, the Hailfire, the TX-130 and the BARC go by designs of their own now (tests/ground-every-vehicle-2026-12-27.cjs) */) assert.equal(G.vehicleProfile(k).ref, null, k);
 assert.deepEqual([G.vehicleProfile('atat').ref, G.vehicleProfile('atst').ref], ['at_at', 'at_st']);
 const all = Object.keys(R.VEHICLES).filter(k => !R.VEHICLES[k].ground).map(k => G.vehicleProfile(k)?.ref).filter(Boolean);assert.equal(new Set(all).size, all.length, 'one type to a design');
});
test('the designs are whole: vehicles of their side, with no riders in them', () => {
 for (const k of NEW) {
  const e = Y.blueprints[k];assert.equal(e.listing.vehicle, true, k);assert.ok(['cis', 'republic'].includes(e.listing.faction), k);assert.ok(/^[\x20-\x7e]+$/.test(e.listing.name), k);assert.ok(e.ground && e.battle, k);
  const d = JSON.parse(zlib.gunzipSync(fs.readFileSync(path.join(root, e.url))));assert.equal(d.shipClass, 'vehicle', k);assert.ok(!d.parts.some(p => /トルーパー|^砲手・/.test(p.label || '')) && !(d.groups || []).some(g => /トルーパー/.test(g.name)), k);
 }
 const guns = k => JSON.parse(zlib.gunzipSync(fs.readFileSync(path.join(root, Y.blueprints[k].url)))).fits.map(f => f.fire?.mode).filter(Boolean);
 assert.deepEqual([guns('spha_t'), guns('og_9'), guns('at_te'), guns('at_ap')], [['beam'], ['beam'], ['rail'], ['rail']]);
});
test('a battle asks for the records of its own vehicles only', () => {
 const of = (a, d, i) => plain(G.recordsFor(G.clashConfig(a, d, {armies: i || []}).sides.flatMap(s => s.forces))).sort();
 // 2026-12-27 each army's own companies (docs/army-doctrine-2026-12-27.md): the walkers' regiment has AT-ACTs, AT-ST/As and AT-SWs, the Republic's battalion AV-7s, the Separatists' regiment two HAG-Ms
 assert.deepEqual(of('empire', 'cis', ['empire'])/* 2026-12-28 the walkers' battalion; without a choice the Army's stands there (docs/army-main-force-2026-12-28.md) */, ['aat', 'at_act', 'at_at', 'at_st', 'at_st_a', 'at_sw', 'dsd1', 'hag_m', 'ig_227', 'mtt', 'og_9']);assert.deepEqual(of('republic', 'cis'), ['aat', 'at_rt', 'at_te', 'av_7', 'barc_speeder', 'dsd1', 'hag_m', 'ig_227', 'mtt', 'og_9', 'tx_130']);
 assert.deepEqual(plain(G.recordsFor(['t47'/* 2026-12-30 was the T2-B, which has a design now */, 'atst', 'atst', 'none', {kind: 'inf'}])), ['at_st']);assert.deepEqual(plain(G.recordsFor(['dv_aat'])), ['aat']);
});
test('the page fetches what is asked for once, and lets go of what the next battle does not need', async () => {
 const app = read('js/app.js'), i = app.indexOf('const gdBuilt = '), j = app.indexOf('const gdF = ', i);assert.ok(i > 0 && j > i);
 const x = vm.createContext({console: {warn() {}}, URL, setTimeout, Promise, document: {baseURI: 'http://x/'}, Response: class { constructor(q) { this.q = q; } async text() { return JSON.stringify(this.q); } }, DecompressionStream: class {}});
 vm.runInContext(`const asked = [], held = new Set(), T = s => s, toast = () => {}, GD = {body: (k, r) => r ? held.add(k) : held.delete(k)}, YardFleetData = {blueprints: Object.fromEntries(['a', 'b', 'c'].map(k => [k, {blueprintSha256: k, battle: {url: k, sha256: k}}]))},
  KSAssetCache = {getBlob: async url => { const key = url.split('/').pop();asked.push(key);return {stream: () => ({pipeThrough: () => ({format: 'ks-vehicle-battle', v: 1, key, blueprintSha256: key})})}; }};` + app.slice(i, j), x);
 const run = s => vm.runInContext(s, x), now = () => plain(run('[asked, [...held].sort()]'));
 await run("Promise.all([gdBodies(['a', 'b']), gdBodies(['b'])])");assert.deepEqual(now(), [['a', 'b'], ['a', 'b']], 'one request each');
 run("gdLetGo(['b', 'c'])");await run("gdBodies(['b', 'c'])");assert.deepEqual(now(), [['a', 'b', 'c'], ['b', 'c']]);
 await run('gdBodies()');assert.deepEqual(now()[1], ['a', 'b', 'c'], 'with no list, all');
 assert.equal(G.body('at_st', null), null);
});
