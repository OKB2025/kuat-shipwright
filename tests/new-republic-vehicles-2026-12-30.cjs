// 2026-12-30 The New Republic's five ground vehicles, the user's own designs (T2-B, T2, T2C with a laser, T2C with a railgun, B2): bundled as they came, and fought with. docs/new-republic-vehicles-2026-12-30.md
// Run: node --test tests/new-republic-vehicles-2026-12-30.cjs
'use strict';
const {test} = require('node:test'), assert = require('node:assert/strict'), crypto = require('node:crypto'), fs = require('node:fs'), path = require('node:path'), vm = require('node:vm'), zlib = require('node:zlib');
const root = path.resolve(process.env.KS_TEST_ROOT || path.join(__dirname, '..')), read = f => fs.readFileSync(path.join(root, f), 'utf8'), gz = f => zlib.gunzipSync(fs.readFileSync(path.join(root, f))).toString(), plain = v => JSON.parse(JSON.stringify(v));
const cx = vm.createContext({console, structuredClone, performance});for (const f of ['data/reference.js', 'data/imperial2.js', 'data/fleet.js', 'js/core.js', 'js/gfx.js']) vm.runInContext(read(f), cx, {filename: f});
const {C, R, G, D, X} = vm.runInContext('({C:Core,R:Rts,G:Ground,D:YardFleetData,X:Gfx})', cx), FLAT = {at: () => [0, null]}, KEYS = ['t2_b', 't2_apc', 't2c_laser', 't2c_railgun', 'b2_heavy_gun'], DUTY = {t2_b: 'tank', t2_apc: 'trooper', t2c_laser: 'artillery', t2c_railgun: 'artillery', b2_heavy_gun: 'artillery'};
const count = l => { const n = {};for (const q of l) if (q.kind === 'veh') n[q.key] = (n[q.key] || 0) + q.n;return n; }, rec = k => D.blueprints[k].ground;

test('the files are the user\'s, byte for byte (the T2\'s but for its door), and every piece of them is in the bundled design', () => {
 const list = JSON.parse(read('assets/source/examples/manifest.json')).designs, sha = {t2_b: 169, t2_apc: 163/* 162 of the user's, and the room behind its rear door (2026-12-30, the user: 「フラップドアで降りれるように修正すればいいのでは？」) */, t2c_laser: 197, t2c_railgun: 206, b2_heavy_gun: 250};
 for (const k of KEYS) { const raw = zlib.gunzipSync(fs.readFileSync(path.join(root, list[k].file)));assert.equal(crypto.createHash('sha256').update(raw).digest('hex'), list[k].source_sha256, k);
  const src = JSON.parse(raw), out = JSON.parse(gz(`data/examples/${k}/design.json.gz`));assert.equal(src.parts.length, sha[k]);assert.deepEqual(out.parts.map(p => p.id), src.parts.map(p => p.id), k);
  for (const [i, p] of src.parts.entries()) for (const [j, v] of (p.c || []).entries()) assert.ok(Math.abs(v - out.parts[i].c[j]) < 1e-6, `${k} ${p.id} stands where it stood`);
  assert.equal(out.fits.length, src.fits.length);const b = D.blueprints[k].listing;assert.deepEqual([b.faction, b.vehicle, b.name], ['rebel', true, src.name.replace('(Railgun)', '(Railcannon)')/* 2026-12-30 the list names it as the other railcannon vehicles (data/examples/names.json) */]); }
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
test('the T2\'s rear door is a flap door: its men can get out by it, nobody more is needed to work it, and what swings is the door as it was drawn', () => {
 const s = C.deserialize(JSON.parse(gz('data/examples/t2_apc/design.json.gz'))), S = C.computeStats(s), h = s.hatches[0], b = C.openingBounds(s, h);assert.equal(s.hatches.length, 1);assert.deepEqual([h.face, h.door], ['aft', 'flap']);
 assert.equal(S.troopRamp, true);assert.ok(!S.warnings.some(w => w.code === 'troop-ramp' || w.lv !== 'info'), JSON.stringify(S.warnings.map(w => w.code)));assert.deepEqual([S.crew, S.seatTroops], [3, 10]);
 assert.ok(b[4] - b[1] > .9 && b[5] - b[2] > 1.3 && C.hatchLeafM2(h) < C.HAND_DOOR_M2, `${b}`);
 const leaf = C.slidingHatchPanels(s, h)[0], of = new Map(leaf.by), id = t => s.parts.find(p => p.label === t).id;assert.equal(leaf.by.reduce((n, q) => n + q[1], 0), leaf.tris.length / 9);for (const t of ['乗降扉・扉板', '乗降扉・板の押し筋', '乗降扉・窓と取っ手']) assert.ok(of.get(id(t)) > 0, t + ' swings with it');
 const geo = X.fleetGeometry(s), g = geo.meshes.struct.geo, door = geo.meshes[geo.doors.find(d => d.flap).name].geo, inside = q => [0, 1, 2].every(a => q[a] > b[a] + .01 && q[a] < b[a + 3] - .01);let left = 0, dark = 0;
 for (let i = 0;i < g.ni;i += 3) if (inside([0, 1, 2].map(a => [0, 1, 2].reduce((n, j) => n + g.pos[g.idx[i + j] * 3 + a], 0) / 3))) left++;assert.equal(left, 0, 'nothing of the door stays in its opening');
 for (let i = 0;i < door.n;i++) if (door.col[i * 4] === 0x13 && door.col[i * 4 + 1] === 0x14) dark++;assert.ok(dark > 0, 'its windows are as dark as they were');for (let i = 0;i < door.n;i++) assert.ok(door.pos[i * 3] > b[0] - .02 && door.pos[i * 3] < b[3] + .02, 'and it is no thicker than it is built');
 // A ship's hatch and a larger one keep their hands.
 assert.ok(C.hatchLeafM2({a: [0, 0, 0], b: [2, 0, 0], w: 1}) > C.HAND_DOOR_M2);
});
test('in the picture of the battle the door swings down before the men are seen, they go out over it to the ground, and it shuts behind them', () => {
 const flight = require('./helpers/walker-trial.cjs')(root), {run, x, trial} = flight, app = read('js/app.js'), cut = (a, b) => { const i = app.indexOf(a), j = app.indexOf(b, i + a.length);assert.ok(i >= 0 && j > i, a);return app.slice(i, j) + '\n'; };
 x.J = gz('data/examples/t2_apc/design.json.gz');run(`var gs={assets:new Map(),cars:new Map(),b:{units:[]}},GS={},gsWalkers=0;` + cut('// 2026-12-30 (user「フラップドアで降りれるように修正すればいいのでは？」, docs/new-republic', '// The landing craft a unit comes out of just now:') + `var design=Core.deserialize(JSON.parse(J));gs.assets.set('t2_apc',{design,geometry:Gfx.fleetGeometry(design)});var own={x:100,y:50,h:0,car:{id:'c1'},g:{u:{apc:true,prof:{ref:'t2_apc'}},dims:[9.42,4.04,3.16]}};gs.cars.set('c1',own);`);
 trial.t = 10;run('var men=[0,1,2,3].map(i=>({man:"line",wait:Math.floor(i/2)*.6}));men.forEach((f,i)=>gsByDoor(own,f,i))');const men = run('men'), own = run('own');
 for (const f of men) { assert.equal(f.inside, true);assert.ok(f.wait >= 1.2, 'after the door');assert.ok(f.x < 100 - 3 && f.x > 100 - 6 && Math.abs(f.y - 50) < .7, `at the back of it: ${f.x}, ${f.y}`);assert.ok(Math.abs(Math.cos(f.h) + 1) < 1e-9);assert.ok(f.from.high > .8 && f.from.high < 1.5 && f.from.foot > f.from.sill, 'over the leaf, then down'); }
 const step = dt => { trial.t += dt;x.dt = dt;run('gsDoors(dt)');return own.door; };let t = 0;while (step(.1) < 1 && t < 5) t += .1;assert.ok(t > .9 && t < 1.4, `open in ${t} s`);for (let i = 0;i < 80;i++) step(.1);assert.equal(own.door, 0, 'and shut again');
 run(`gs.b.units.push({car:'c1',in:null,n:10,order:{type:'mount'},pos:[92,50]})`);for (let i = 0;i < 20;i++) step(.1);assert.equal(own.door, 1, 'it is open for those who come back');
});
test('the men who ride in carriers are drawn as their own side\'s: the New Republic\'s partisans, the Imperial Army\'s line', () => {
 const app = read('js/app.js'), i = app.indexOf('const gsArmy = '), run = side => vm.runInNewContext(`const GS_ARMY={},gs={b:{sides:[{faction:side,role:'attack'}]}},gsFac=f=>f;${app.slice(i, app.indexOf('\n', i))};gsArmy({side:0,sq:'x'})`, {side});
 assert.equal(run('rebel'), 'partisan');assert.equal(run('empire'), 'line');assert.equal(run('republic'), 'ranger');
});
