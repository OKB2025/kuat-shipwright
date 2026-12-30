'use strict';
// 2026-12-27 (stage C of the ground battle; user「ここで作る」,「3つともおすすめで」; docs/ground-every-vehicle-2026-12-27.md) The vehicles that go on no legs fight by their designs too: which design stands for which type, how fast one goes that hovers,
// when one stays where it stands (half of its wheels, or its engines), how coarse the record of a finely built one is, and the Separatists' numbers.
const {test} = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), vm = require('node:vm'), zlib = require('node:zlib');
const root = path.resolve(process.env.KS_TEST_ROOT || path.join(__dirname, '..')), gz = f => zlib.gunzipSync(fs.readFileSync(path.join(root, 'data/examples', f))).toString();
const context = vm.createContext({console, structuredClone, performance});for (const f of ['data/reference.js', 'data/imperial2.js', 'data/fleet.js', 'js/core.js']) vm.runInContext(fs.readFileSync(path.join(root, f), 'utf8'), context, {filename: f});
const {C, R, G, F} = vm.runInContext('({C:Core,R:Rts,G:Ground,F:YardFleetData})', context), parse = vm.runInContext('JSON.parse', context), plain = v => JSON.parse(JSON.stringify(v)), size = k => fs.statSync(path.join(root, 'data/examples', k, 'battle.json.gz')).size;
const NEW = {aat: 'aat', mtt: 'mtt', ig227: 'ig_227', tx130: 'tx_130', barc: 'barc_speeder', juggernaut: 'havw_a6', t2b: 't2_b'/* 2026-12-30 (docs/new-republic-vehicles-2026-12-30.md) */}, HOVER = ['aat', 'mtt', 'tx130', 'barc', 't2b'], NONE = ['t47', 'speeder', 'droideka']/* 2026-12-28 expectation changed (user「砲塔無しのシャリオットのAPCタイプを作って」, docs/table-craft-to-designs-2026-12-28.md): the ITT and the APC are the Chariot (was: with them) */;
const FLAT = {at: () => [0, null]}, veh = (key, n, more = {}) => ({kind: 'veh', key, n, name: key, ...more});
const start = (seed, a, d, fa = 'cis', fd = 'republic') => { const b = G.createBattle({seed, planet: {kind: 6}, land: FLAT, sides: [{faction: fa, ai: true, role: 'attack', forces: a}, {faction: fd, ai: true, role: 'defend', forces: d}]});G.start(b);return b; };
for (const k of ['aat', 'tx_130', 'havw_a6', 'ig_227']) G.body(k, parse(gz(k + '/battle.json.gz')));

test('seven types without legs go by the design made as them, and no other design stands for a type without one', () => {
 for (const [type, ref] of Object.entries(NEW)) { const p = G.vehicleProfile(type), g = F.blueprints[ref].ground;assert.equal(p.ref, ref);assert.deepEqual(plain(p.dims), plain(g.dims));assert.equal(p.hp, g.hp);assert.deepEqual(plain(p.armor), plain(g.armor));assert.equal(p.weapons.length, g.guns.length);assert.equal(p.legs, 0); }
 for (const type of NONE) assert.equal(G.vehicleProfile(type).ref, null, type);
});

test('one that hovers goes as fast as its own acceleration still turns it within 100 m, and one on wheels as in the trial', () => {
 for (const type of HOVER) { const ref = NEW[type], p = parse(gz(ref + '/battle.json.gz')).profile, g = F.blueprints[ref].ground, v = Math.min(Math.sqrt(p.accel * 100), p.maxSpeed);assert.ok(Math.abs(g.hover - v) < .006, `${type}: ${g.hover} and ${v}`);assert.equal(G.vehicleProfile(type).speedMs, g.hover); }
 const a6 = F.blueprints.havw_a6.ground;assert.ok(a6.speed > 0 && a6.hover === undefined);assert.equal(G.vehicleProfile('juggernaut').speedMs, a6.speed);
 assert.ok(G.vehicleProfile('mtt').speedMs < G.vehicleProfile('aat').speedMs && G.vehicleProfile('aat').speedMs < G.vehicleProfile('tx130').speedMs && G.vehicleProfile('tx130').speedMs < G.vehicleProfile('barc').speedMs);
 for (const [k, e] of Object.entries(F.blueprints)) if (e.ground?.legs) assert.equal(e.ground.hover, undefined, k);
});

test('the record of one on wheels names the wheels that carry it; every gun of the record is a module of it', () => {
 for (const [ref, n] of [['havw_a6', 10], ['ig_227', 2]/* its two hoops carry it since docs/hoop-wheel-2026-12-27.md, 0 before */, ['aat', 0]]) {
  const p = C.vehicleBody(parse(gz(ref + '/battle.json.gz'))), hosts = new Set(p.surface.patches.map(q => q.host));assert.equal(p.legs.length, n, ref);assert.equal(!!p.wheels, n > 0);assert.ok(p.legs.every(l => l.mass > 0 && l.hosts.some(h => hosts.has(h))));
  assert.equal(p.guns.length, F.blueprints[ref].ground.guns.length);p.guns.forEach((l, i) => { assert.equal(l.length, F.blueprints[ref].ground.guns[i].n);assert.ok(l.every(m => m >= 0 && ['weapon', 'launcher'].includes(p.modules[m].k)), ref); });
 }
});

// One vehicle of a platoon that has lost `what`, and what the next hit on it makes of it.
const hurt = (type, what, seed = 21) => {
 const b = start(seed, [veh(type, 2)], [veh('atst', 3, {obj: 0}), veh('atst', 3, {obj: 1})], 'cis', 'empire'), u = b.units.find(u => u.key === type), q = u.line[0], v = q.v = C.fleetUnit(q.id, u.prof.ref, u.body, 0);what(v);const was = u.id;let shots = 0;
 for (let i = 0; i < 700 && !b.result; i++) { G.step(b, 1);const f = b.units.find(x => x.fixed && x.line[0] === q);if (q.gone != null) break;if (f) { shots += b.fx.filter(e => e.u === f.id && e.t === b.time).length;if (shots) break; } }
 return {b, q, v, shots, u: b.units.find(x => x.line?.includes(q)) || null, was};
};
const noGuns = v => { for (const m of v.p.guns.flat()) v.mods[m] = 0; }, noWheels = n => v => C.legFrames(v).slice(0, n).forEach(l => { l.s = 0; }), engines = v => v.p.modules.flatMap((m, i) => m.k === 'engine' ? [i] : []);

test('half of its wheels, or all of its engines: it stays where it stands and fights on; without its guns as well it is lost', () => {
 const four = C.fleetUnit('w', 'havw_a6', G.vehicleProfile('juggernaut') && start(1, [veh('juggernaut', 1)], [veh('aat', 1)], 'republic', 'cis').units.find(u => u.key === 'juggernaut').body, 0);assert.deepEqual(plain(C.runningGearLeft(four)), {kind: 'wheels', all: 10, left: 10});noWheels(4)(four);assert.equal(C.runningGearLeft(four).left, 6);
 const aat = hurt('aat', v => { const e = engines(v);assert.deepEqual(plain(C.runningGearLeft(v)), {kind: 'drive', all: 2, left: 2});v.mods[e[0]] = 0;assert.equal(C.runningGearLeft(v).left, 1);for (const i of e) v.mods[i] = 0;assert.equal(C.runningGearLeft(v).left, 0); }, 24/* 21 till all of one second fire at one time (2026-12-30): both tanks were lost in the first */);
 assert.ok(aat.u?.fixed, 'it stands');assert.notEqual(aat.u.id, aat.was);assert.ok(aat.shots > 0, 'it fires');assert.ok(aat.b.log.some(l => /推進器を失い/.test(JSON.stringify(l))));
 assert.ok(hurt('aat', v => { for (const i of engines(v)) v.mods[i] = 0;noGuns(v); }).q.gone != null, 'nothing left to fight with');
 const six = hurt('juggernaut', noWheels(4));assert.ok(!six.u?.fixed, 'six of ten carry it');const five = hurt('juggernaut', noWheels(5));assert.ok(five.u?.fixed, 'five do not');assert.ok(five.b.log.some(l => /車輪を失い/.test(JSON.stringify(l))));
});

test('tanks are lost one by one, and what is left of a platoon goes on with the guns it has', () => {
 let guns = 0, falls = 0;
 for (let seed = 9; seed <= 12; seed++) {/* 1 to 4 before the records of 2026-12-27 were made anew: a platoon goes on with a gun lost in 14 of 24 such battles, not in those four */
  const b = start(seed, [veh('aat', 4, {}), veh('aat', 4, {})], [veh('tx130', 4, {obj: 0}), veh('tx130', 4, {obj: 1})]);assert.ok(b.units.filter(u => u.kind === 'veh').every(u => u.body));
  while (!b.result && b.time < 900) { G.step(b, 1);for (const u of b.units) if (u.body && u.n > 0) { assert.equal(u.hp, u.hpEach);assert.equal(u.n, u.line.length);const g = G.gunsOf(u);guns = Math.max(guns, g.all - g.up); } }falls += b.falls?.length || 0;
 }
 assert.ok(guns > 0 && falls > 6, `${guns} guns, ${falls} lost`);
});

test('the record of a finely built design is light, and a shot meets the same plates', () => {/* 2026-12-28 was: is kept coarser. No design was built finely enough for that, and the lighter form (docs/ground-records-2026-12-27.md) keeps every corner as built */
 for (const [k, e] of Object.entries(F.blueprints)) if (e.ground) assert.ok(size(k) <= 1e6/* 2026-12-28 (old: 2e6) stage C, ★ a record 1 MB */, `${k}: ${size(k)} bytes`);
 const raw = parse(gz('tx_130/battle.json.gz'));{ const s = raw.profile.surface;assert.ok([...s.patches.filter(q => q.T), ...s.shells.filter(q => q.T), ...s.skins].every(q => q.T.length >= 3 && q.T.length % 3 === 0)); }/* 2026-12-28 the form of the records, v 2 */
 // Its plating, measured again on the record as the ground record measured it on the design.
 const p = C.vehicleBody(raw), g = F.blueprints.tx_130.ground, face = (d, a) => { const l = [-30, 0, 30].map(t => { const r = t * Math.PI / 180;return [d[0] * Math.cos(r) - d[2] * Math.sin(r), d[1], d[0] * Math.sin(r) + d[2] * Math.cos(r)]; }), v = C.groundPlating(p, l);assert.ok(Math.abs(v - a) <= Math.max(1, a * .06), `${v} and ${a} cm`); };
 face([-1, 0, 0], g.armor.front);face([1, 0, 0], g.armor.rear);
});

test('the Separatists have half as many companies again, in a regiment and in a garrison; the others as before', () => {
 const men = r => r.battalions.reduce((n, b) => n + b.companies.length, 0);assert.equal(men(R.makeRegiment('cis', 'x')), 24);for (const f of ['empire', 'rebel', 'republic']) assert.equal(men(R.makeRegiment(f, 'x')), 16, f);
 const inf = l => l.filter(q => q.kind === 'inf').length;assert.equal(inf(G.garrison('cis', 3)), 12);assert.equal(inf(G.garrison('empire', 3)), 8);assert.equal(inf(G.garrison('cis', 3, {fort: 2})), Math.round((8 + 3) * 1.5));assert.equal(inf(G.garrison('empire', 3, {fort: 2})), 11);
 const names = R.makeRegiment('cis', 'x').battalions[0].companies.map(c => c.name);assert.equal(new Set(names).size, 6);
 const total = R.canonGround([{kind: 'droids', type: 'b1', count: 144 * 30}], 'cis');assert.equal(total.length, 2);assert.equal(men(total[0]), 24);assert.equal(R.regimentTotals(total[0]).troops + R.regimentTotals(total[1]).troops, 144 * 30);
 const cars = G.makeArmy('cis').battalions.flatMap(b => b.companies).reduce((n, c) => n + (c.vehicles.og9 || 0), 0);assert.equal(cars, 16);
});
