'use strict';
/* 2026-12-28 (user, asked whether the Lucrehulk should get room for droids: 「車両に詰め込めばいいのでは？」; docs/droids-in-vehicles-2026-12-28.md): the Separatists' droids travel folded up in the seats of the vehicles aboard, come down with them in the C-9979 and draw up in lines. The ship's design and the vehicles stay as they are. */
const {test} = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
const root = path.resolve(process.env.KS_TEST_ROOT || path.join(__dirname, '..')), read = f => fs.readFileSync(path.join(root, f), 'utf8'), x = vm.createContext({console, structuredClone, performance, navigator: {language: 'ja-JP'}});
for (const f of ['data/reference.js', 'data/imperial2.js', 'data/fleet.js', 'js/core.js']) vm.runInContext(read(f), x, {filename: f});
const {C, R, G, D} = vm.runInContext('({C:Core,R:Rts,G:Ground,D:YardFleetData.designs})', x), L = D.lucrehulk.info, MTT = R.VEHICLES.mtt, app = read('js/app.js'), cut = (a, b) => { const i = app.indexOf(a), j = app.indexOf(b, i + a.length);assert.ok(i >= 0 && j > i, a);return app.slice(i, j); };
vm.runInContext(`var C=Core,R=Rts,GD=Ground;${cut('const voyLanderRows', 'function voySiegeForce')}${cut('function voySiegeLoad(', '// Loads ships that bring no ground force yet')}`, x);
const load = (k, f) => { x.d = {info: D[k].info, p: D[k].p};x.f = f;return vm.runInContext('voySiegeLoad(d,f)', x); }, sum = g => g.reduce((t, r) => { const q = R.regimentTotals(r);t.troops += q.troops;for (const [k, n] of Object.entries(q.vehicles)) t[k] = (t[k] || 0) + n;return t; }, {troops: 0});

test('the Separatists’ carrier is the MTT; only droids travel so', () => {
 assert.equal(R.troopCarrier('cis'), 'mtt');assert.equal(MTT.seats, 112);const n = v => JSON.parse(JSON.stringify(v));assert.deepEqual(n(R.carrierRows(1120, 'cis', 0)), [{kind: 'vehicle', type: 'mtt', count: 10}]);assert.deepEqual(n(R.carrierRows(1120, 'cis', 1120)), [], 'a ship with room for them needs none');
 assert.deepEqual(n(R.carrierRows(1120, 'cis', 0, [{kind: 'vehicle', type: 'mtt', count: 4}])), [{kind: 'vehicle', type: 'mtt', count: 6}]);for (const f of ['empire', 'republic', 'rebel']) assert.deepEqual(n(R.carrierRows(1120, f, 0)), [], f);
});
test('the Lucrehulk, which has no room for droids, brings a landing force with them in its vehicles, and all of it is aboard', () => {
 assert.equal(R.troopRoom(L, 'cis'), 0);const q = load('lucrehulk', 'cis'), t = sum(q.ground);assert.ok(t.troops === 3456 && t.troops <= t.mtt * MTT.seats && t.aat === 48, JSON.stringify(t));assert.ok(q.landers.every(r => r.craft === 'c9979'), JSON.stringify(q.landers.map(r => r.craft)));
 const s = R.shipStow(L, q.landers, [], q.ground);assert.ok(s.wings.every(w => w.unembarked === 0 && w.deployable > 0));assert.ok(s.vehicles.every(v => v.embarked === v.count));assert.equal(sum(load('providence', 'cis').ground).mtt, undefined, 'one with quarters for them is as it was');assert.equal(sum(load('imperial2', 'empire').ground).itt, undefined);
});
test('the films’ load fits: 50 C-9979, of which 28 get out at once, 1,500 MTT and 6,250 AAT; the MTT take 168,000 droids', () => {
 const g = R.canonGround([{kind: 'droids', count: 329600}, {kind: 'vehicle', type: 'mtt', count: 1500}, {kind: 'vehicle', type: 'aat', count: 6250}], 'cis', 0), s = R.shipStow(L, [{craft: 'c9979', n: 50}], [], g);assert.equal(sum(g).troops, 168000);assert.deepEqual([s.wings[0].embarked, s.wings[0].deployable], [50, 28]);assert.deepEqual(s.vehicles.map(v => v.embarked).join(), '1500,6250');
 const l = C.craftLift('c9979');assert.ok(11 * MTT.size + 103 * R.VEHICLES.aat.size <= l.size + 1e-6, '11 MTT and 103 AAT go into one');
});
test('the C-9979 has its design’s size, and costs what it did, as its design', () => {
 const c = R.CRAFT.c9979, cost = R.craftCost('c9979');assert.deepEqual([...c.dims], [177.1, 375.7, 56]);const n = cost?.total ?? cost?.price ?? cost?.credits ?? cost;assert.ok(Math.abs(n / D.c9979_lander.info.cost - 1) < .02, JSON.stringify(cost).slice(0, 200));
});
test('they come down in the C-9979 with their vehicles and draw up in lines', () => {
 const q = load('lucrehulk', 'cis'), design = k => ({key: k, name: k, faction: D[k].faction, p: C.emptyDesignProfile(C.referenceSpeedProfile(D[k].p, k)), info: D[k].info}), ship = (k, o = {}) => ({design: k, name: k, air: o.air || [], ground: o.ground || [], troops: 0, landers: []}), side = l => ({ctgs: [{name: 'a', tgs: [{name: 'b', ships: l}]}]});
 const w = R.createWorld({region: 'kuat', seed: 7, designs: ['lucrehulk', 'venator'].map(design), siege: {attacker: 0, fort: 1}, sides: [{faction: 'cis', ai: true}, {faction: 'republic', ai: true}], fleets: [side([ship('lucrehulk', {air: q.landers, ground: q.ground})]), side([ship('venator')])]});
 for (const u of w.units.values()) { delete u.warp;if (u.side === 1) u.sys = null; }const land = {at: (a, b) => [20 * Math.sin(a / 500) * Math.cos(b / 640), null]}, u = [...w.units.values()].find(u => u.side === 0), r = G.orderLanding(w, u.group, {land, kind: 2});assert.ok(r.ok, r.why);const b = r.landing.b;assert.equal(b.sides[0].way, 'line');assert.ok(b.sides[0].lift.craft.every(c => c.key === 'c9979'));
 let most = 0, down = 0;for (let i = 0; i < 700 && !b.result; i++) { for (const x of w.units.values()) if (x.fireMission) Object.assign(x, {pos: [...x.fireMission.post], yaw: x.fireMission.yaw, velocity: [0, 0, 0], cruising: false});/* a ship that fires for them is at its place (docs/orbital-bombardment-2026-12-28.md) */w.time++;R.groundHooks.landing(w, 1);const men = b.units.filter(u => u.side === 0 && u.kind === 'inf' && u.n > 0);down = Math.max(down, men.reduce((n, u) => n + u.n, 0));most = Math.max(most, men.filter(u => u.rank).reduce((n, u) => n + u.n, 0)); }assert.ok(down > 3000 && most > down * .8, `${most} of ${down} in line`);assert.ok(b.units.some(u => u.side === 0 && u.key === 'mtt' && u.n > 0));
});
