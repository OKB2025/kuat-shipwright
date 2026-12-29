// 2026-12-30 The New Republic's five ground vehicles, the user's own designs (T2-B, T2, T2C with a laser, T2C with a railgun, B2): bundled as they came, and fought with. docs/new-republic-vehicles-2026-12-30.md
// Run: node --test tests/new-republic-vehicles-2026-12-30.cjs
'use strict';
const {test} = require('node:test'), assert = require('node:assert/strict'), crypto = require('node:crypto'), fs = require('node:fs'), path = require('node:path'), vm = require('node:vm'), zlib = require('node:zlib');
const root = path.resolve(process.env.KS_TEST_ROOT || path.join(__dirname, '..')), read = f => fs.readFileSync(path.join(root, f), 'utf8'), gz = f => zlib.gunzipSync(fs.readFileSync(path.join(root, f))).toString(), plain = v => JSON.parse(JSON.stringify(v));
const cx = vm.createContext({console, structuredClone, performance});for (const f of ['data/reference.js', 'data/imperial2.js', 'data/fleet.js', 'js/core.js']) vm.runInContext(read(f), cx, {filename: f});
const {C, R, G, D} = vm.runInContext('({C:Core,R:Rts,G:Ground,D:YardFleetData})', cx), FLAT = {at: () => [0, null]}, KEYS = ['t2_b', 't2_apc', 't2c_laser', 't2c_railgun', 'b2_heavy_gun'], DUTY = {t2_b: 'tank', t2_apc: 'trooper', t2c_laser: 'artillery', t2c_railgun: 'artillery', b2_heavy_gun: 'artillery'};
const count = l => { const n = {};for (const q of l) if (q.kind === 'veh') n[q.key] = (n[q.key] || 0) + q.n;return n; }, rec = k => D.blueprints[k].ground;

test('the files are the user\'s, byte for byte, and every piece of them is in the bundled design', () => {
 const list = JSON.parse(read('assets/source/examples/manifest.json')).designs, sha = {t2_b: 169, t2_apc: 162, t2c_laser: 197, t2c_railgun: 206, b2_heavy_gun: 250};
 for (const k of KEYS) { const raw = zlib.gunzipSync(fs.readFileSync(path.join(root, list[k].file)));assert.equal(crypto.createHash('sha256').update(raw).digest('hex'), list[k].source_sha256, k);
  const src = JSON.parse(raw), out = JSON.parse(gz(`data/examples/${k}/design.json.gz`));assert.equal(src.parts.length, sha[k]);assert.deepEqual(out.parts.map(p => p.id), src.parts.map(p => p.id), k);
  for (const [i, p] of src.parts.entries()) for (const [j, v] of (p.c || []).entries()) assert.ok(Math.abs(v - out.parts[i].c[j]) < 1e-6, `${k} ${p.id} stands where it stood`);
  assert.equal(out.fits.length, src.fits.length);const b = D.blueprints[k].listing;assert.deepEqual([b.faction, b.vehicle, b.name], ['rebel', true, src.name]); }
});
test('they are what the user\'s sheet says: guns, bores, ranges, seats and speed', () => {
 const kmh = k => rec(k).hover * 3.6, main = k => rec(k).guns[0];
 assert.deepEqual([main('t2_b').n, Math.round(kmh('t2_b') / 10) * 10], [4, 80]);assert.deepEqual([rec('t2_apc').seats, main('t2_apc').n], [10, 2]);
 assert.ok(Math.abs(main('t2c_laser').range - 6000) < 100, `${main('t2c_laser').range} m`);
 assert.equal(main('t2c_railgun').size[0], .25);assert.equal(main('b2_heavy_gun').size[0], .42);for (const k of ['t2c_railgun', 'b2_heavy_gun']) assert.ok(main(k).lob?.[0] > 5e4, k + ' throws its shells');/* how far goes by the railguns' own rules, which are not settled here */
 for (const k of KEYS) { assert.equal(rec(k).legs, 0);assert.ok(rec(k).hover > 10, k + ' hovers and drives');assert.equal(C.EXAMPLE_DOCTRINES[k].duty, DUTY[k]); }
});
test('the T2-B of the table is the design, in its own size; the T-47 is in no regiment, and stays for whoever has saved one', () => {
 assert.equal(G.vehicleProfile('t2b').ref, 't2_b');const t = C.VEHICLE_TYPES.t2b;assert.deepEqual(plain(t.dims), plain(rec('t2_b').dims));assert.equal(t.crew, rec('t2_b').crew);assert.equal(t.approx, undefined);assert.equal(R.vehicleServes('dv_t2_b', 'rebel'), false, 'it is chosen by its type');
 assert.equal(C.vehicleLoad({type: 't2b', name: 'x', dims: [1, 1, 1]}).ref, 't2_b');assert.equal(C.vehicleLoad({name: 'T2 Armored Personnel Carrier', dims: [9, 4, 3]}).ref, 't2_apc');assert.equal(C.vehicleLoad({name: 'T2-B リパルサー・タンク', dims: [9, 4, 3]}).ref, 't2_b');
 const all = Object.values(R.REGIMENT_TEMPLATES.rebel.vehicles).flatMap(Object.keys);assert.ok(all.includes('t2b') && all.includes('dv_t2_apc') && !all.includes('t47'));assert.ok(R.VEHICLES.t47 && R.vehicleServes('t47', 'rebel'));
});
test('its battle group: squads of ten that ride in their own T2s, T2-Bs beside them, T2Cs with lasers behind, railguns and B2s with the higher formations', () => {
 const A = G.ARMIES.rebel, r = G.makeArmy('rebel'), n = R.regimentTotals(r), f = G.forcesFromRegiments([r], 'rebel', 'x'), sq = f.filter(q => q.sq);
 assert.deepEqual(plain(n.vehicles), {dv_t2_apc: 30, t2b: 24, dv_t2c_laser: 4});assert.equal(n.troops, 300);assert.equal(sq.length, 27);assert.ok(sq.every(q => q.sq === 'dv_t2_apc' && q.troops === rec('t2_apc').seats), 'the crew of three is not part of the squad');
 assert.deepEqual(plain(A.fires), [['regiment', 'dv_t2c_railgun', 4, 10], ['division', 'dv_t2c_railgun', 6, 10], ['corps', 'dv_b2_heavy_gun', 2, 12]]);
 // The Empire's squads are as they were: eight get out of a carrier, two stay.
 assert.ok(G.forcesFromRegiments([G.makeArmy('empire', 'empireArmy')], 'empire', 'x').filter(q => q.sq).every(q => q.troops === 8));
 for (const role of [0, 1]) { const c = G.clashConfig(role ? 'cis' : 'rebel', role ? 'rebel' : 'cis', {seed: 3, kind: 6, land: FLAT, mission: 'front'}), s = c.sides[role], b = G.createBattle(c);assert.deepEqual(count(s.forces), {dv_t2_apc: 60, t2b: 48, dv_t2c_laser: 8}, 'two battalions');assert.deepEqual(plain(b.sides[role].fires.guns.map(g => g.key)), ['dv_t2c_railgun', 'dv_t2c_railgun', 'dv_b2_heavy_gun']); }
 const long = G.clashConfig('rebel', 'cis', {seed: 3, kind: 6, land: FLAT, mission: 'long'}).sides[0].forces;assert.ok(long.some(q => q.train != null && q.key === 'dv_t2_apc') && long.some(q => q.cp && q.key === 'dv_t2_apc'), 'its trains and its post');
 assert.ok(!G.clashConfig('rebel', 'cis', {seed: 3, kind: 6, land: FLAT, mission: 'long', armies: ['rebelFoot', null]}).sides[0].forces.some(q => q.kind === 'veh'), 'men on foot have none');
});
test('they come down in an Acclamator with their squads aboard, and nothing is left behind', () => {
 const c = G.clashConfig('rebel', 'cis', {seed: 5, kind: 6, land: FLAT, mission: 'assault'}), refs = c.sides[0].lift.craft.map(q => q.ref);assert.equal(refs.filter(k => k === 'acclamator').length, 1);assert.ok(refs.filter(k => k !== 'acclamator').every(k => k === 'u_wing'));
 const b = G.createBattle(c);G.start(b);assert.equal(b.sides[0].stranded.length, 0);let most = 0, rode = 0;
 for (let i = 0; i < 400 && !b.result; i++) { G.step(b, 1);most = Math.max(most, b.units.filter(u => u.side === 0 && u.kind === 'veh' && u.landed).reduce((n, u) => n + u.n, 0));rode = Math.max(rode, b.units.filter(u => u.side === 0 && u.sq && u.in).length); }
 assert.ok(most > 60, `${most} vehicles on the ground`);assert.ok(rode > 20, `${rode} squads in their carriers`);
});
test('in a battle the T2Cs with lasers are the reserve against tanks, the T2-Bs stay with their companies, and a squad of ten may ride in the empty T2 of another', () => {
 const b = G.createBattle(G.clashConfig('rebel', 'empire', {seed: 3, kind: 6, land: FLAT, mission: 'front'}));G.start(b);for (let i = 0; i < 20; i++) G.step(b, 1);
 const own = b.units.filter(u => u.side === 0 && u.kind === 'veh'), ech = k => [...new Set(own.filter(u => u.key === k && !u.hq).map(u => u.ech))];assert.deepEqual(ech('dv_t2c_laser'), ['at']);assert.ok(own.some(u => u.key === 't2b') && !ech('t2b').some(e => e === 'at' || e === 'back'));
 assert.ok(own.filter(u => u.apc).every(u => u.squad === 10));assert.ok(b.units.filter(u => u.side === 1 && u.apc).every(u => u.squad === undefined), 'the Empire counts eight, as ever');
});
