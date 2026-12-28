'use strict';
/* 2026-12-28 (user「戦闘能力を減らしてMTTを2倍搭載できるタイプとかは作れない？ 今のをルクレハルク・バトルシップとして輸送船タイプで」; docs/lucrehulk-transport-2026-12-28.md): the Lucrehulk of before is the Battleship; the LH-3210 Transport is the same hull with fewer guns and fighters, 3,000 MTT with 336,000 droids in them, and passages from its rear hangars to the two large doors. */
const {test} = require('node:test'), assert = require('node:assert/strict'), path = require('node:path'), fs = require('node:fs'), zlib = require('node:zlib');
const vm = require('node:vm'), root = path.resolve(process.env.KS_TEST_ROOT || path.join(__dirname, '..')), x = vm.createContext({console, structuredClone, performance, navigator: {language: 'ja-JP'}});
for (const f of ['data/reference.js', 'data/imperial2.js', 'data/fleet.js', 'js/core.js']) vm.runInContext(fs.readFileSync(path.join(root, f), 'utf8'), x, {filename: f});
const {C, R, G, D} = vm.runInContext('({C:Core,R:Rts,G:Ground,D:YardFleetData.designs})', x);
const file = k => JSON.parse(zlib.gunzipSync(fs.readFileSync(path.join(root, `data/examples/${k}/design.json.gz`)))), load = (n, mtt) => { const g = R.canonGround([{kind: 'droids', count: mtt * R.VEHICLES.mtt.seats}, {kind: 'vehicle', type: 'mtt', count: mtt}, {kind: 'vehicle', type: 'aat', count: 6250}], 'cis', 0);return {n, g, s: k => R.shipStow(D[k].info, [{craft: 'c9979', n}], [], g)}; };
const guns = (d, k) => d.fits.filter(f => f.k === k).length;

test('twice the MTTs, and every C-9979 aboard gets out: 88 of 88, against 28 of 50 on the Battleship', () => {
 const s = load(88, 3000).s('lucrehulk_transport'), b = load(50, 1500).s('lucrehulk');
 assert.deepEqual([s.wings[0].embarked, s.wings[0].deployable], [88, 88]);assert.equal(s.vehicles.map(v => v.embarked).join(), '3000,6250');assert.deepEqual([b.wings[0].embarked, b.wings[0].deployable], [50, 28]);
});
test('the same hull: only guns with their seats go, only decks inside come', () => {
 const a = file('lucrehulk'), b = file('lucrehulk_transport'), ids = new Map(a.parts.map(p => [p.id, p])), was = new Set(b.parts.map(p => p.id)), added = b.parts.filter(p => !ids.has(p.id)), gone = a.parts.filter(p => !was.has(p.id));
 assert.equal(a.name, 'Lucrehulk-class Battleship');assert.equal(b.name, 'Lucrehulk-class LH-3210 Transport');assert.equal(guns(a, 'quad1Rapid'), 42);assert.equal(guns(b, 'quad1Rapid'), 14);assert.equal(guns(a, 'pdQuad40'), guns(b, 'pdQuad40'));
 assert.equal(added.length, 4);for (const p of added) { assert.equal(p.k, 'hangar');assert.equal(p.airRole, 'storage');assert.ok(!Object.values(p.aviationSurfaces || {}).length, 'no door of its own');assert.equal(p.techGen, 1); }assert.equal(gone.length, 28);for (const p of gone) assert.equal(p.k, 'struct');
 const m = k => D[k].p.mouths.map(m => [m.n, m.o].join()).join(';');assert.equal(m('lucrehulk'), m('lucrehulk_transport'), 'the doors are the same');
});
test('the droids ride in the MTTs and ask no room of the ship; the landers weigh what they do empty', () => {
 const d = file('lucrehulk_transport'), g = d.plannedGround[0], a = (d.plannedAir || []).find(r => r.id === 'landers');assert.equal(g.count, 336000);assert.equal(g.folded, true);assert.equal(D.lucrehulk_transport.info.droidCap, D.lucrehulk.info.droidCap);assert.equal(R.troopRoom(D.lucrehulk_transport.info, 'cis'), 0);
 assert.ok(Math.abs(a.spec.massT - (D.c9979_lander.info.mass - D.c9979_lander.p.plannedLoadT)) < 1, 'its cargo is counted with the vehicles');
 const n = rows => C.normalizeGroundForces(rows)[0];assert.equal(n([{...g, folded: undefined}]).folded, undefined);assert.equal(n([{...g, kind: 'troops'}]).folded, undefined, 'living men need quarters');
});
test('it leads no fleet, though it is as long as any, and turns away from the enemy when it is left to itself', () => {
 const own = ['providence', 'lucrehulk_transport', 'recusant', 'munificent'], foe = ['venator', 'venator', 'victory'], ship = k => ({design: k, name: k, air: [], ground: [], troops: 0, landers: []}), side = l => ({ctgs: [{name: 'a', tgs: [{name: 'b', ships: l.map(ship)}]}]});
 const make = (role, own) => { const design = k => ({key: k, name: k, faction: D[k].faction, p: C.referenceSpeedProfile(D[k].p, k), info: C.EXAMPLE_DOCTRINES[k] ? R.withDoctrine(D[k].info, k === 'lucrehulk_transport' && role || C.EXAMPLE_DOCTRINES[k]) : D[k].info}), w = R.createWorld({mode: 'test', region: 'kuat', seed: 7, designs: [...new Set([...own, ...foe])].map(design), sides: [{faction: 'cis', ai: true}, {faction: 'republic', ai: true}], fleets: [side(own), side(foe)]});const U = [...w.units.values()], a = U.find(u => u.side === 0);for (const g of w.groups.values()) g.sys = a.sys;U.filter(u => u.side === 1).forEach((u, i) => { u.pos = C.add(a.pos, [200000, 0, i * 6000]);u.yaw = Math.PI; });for (const u of U) { delete u.warp;u.sys = a.sys;if (u.side === 0) u.yaw = 0; }return w; };
 const w = make(null, own), U = [...w.units.values()], t = U.find(u => u.design === 'lucrehulk_transport'), g = w.groups.get(t.group);assert.notEqual(g.flag, t.id);assert.equal(w.units.get(g.flag).design, 'recusant', 'the longest of the others leads');
 const x0 = t.pos[0], yaw0 = t.yaw;let on = 0;for (let i = 0; i < 640; i++) { R.tick(w, .25);on = Math.max(on, t.pos[0] - x0); }assert.equal(t.fleeing, true);assert.ok(on < 1000, `it goes no nearer to the enemy: ${on | 0} m`);assert.ok(Math.abs(t.yaw - yaw0) > 1.2, 'and comes about, as slowly as so large a ship does');
 const alone = make(null, ['lucrehulk_transport']), q = [...alone.units.values()].find(u => u.side === 0);assert.equal(alone.groups.get(q.group).flag, q.id, 'with no other it has to');
});
test('more landers than the ground has places for: those that have one come down full, not all of them nearly empty', () => {
 const {n, g} = load(88, 3000), design = k => ({key: k, name: k, faction: D[k].faction, p: C.emptyDesignProfile(C.referenceSpeedProfile(D[k].p, k)), info: D[k].info}), ship = (k, o = {}) => ({design: k, name: k, air: o.air || [], ground: o.ground || [], troops: 0, landers: []}), side = l => ({ctgs: [{name: 'a', tgs: [{name: 'b', ships: l}]}]});
 const w = R.createWorld({region: 'kuat', seed: 7, designs: ['lucrehulk_transport', 'venator'].map(design), siege: {attacker: 0, fort: 3}, sides: [{faction: 'cis', ai: true}, {faction: 'republic', ai: true}], fleets: [side([ship('lucrehulk_transport', {air: Array.from({length: 8}, (_, i) => ({craft: 'c9979', n: i < 7 ? 12 : 4}))/* a row holds 36 at most */, ground: g})]), side([ship('venator')])]});for (const u of w.units.values()) { delete u.warp;if (u.side === 1) u.sys = null; }
 const land = {at: (a, b) => [20 * Math.sin(a / 500) * Math.cos(b / 640), null]}, u = [...w.units.values()].find(u => u.side === 0), r = G.orderLanding(w, u.group, {land, kind: 2});assert.ok(r.ok, r.why);const b = r.landing.b;while (b.time < 300 && !b.result) G.step(b, 1);
 const first = b.landers.filter(L => L.side === 0 && L.wave === 1), men = L => L.cargo.reduce((k, c) => k + c.m, 0);assert.ok(first.length >= 15 && first.length < 60, `${first.length} places`);assert.ok(Math.min(...first.map(men)) > 100, `${first.map(men)}`);
 assert.ok(b.units.filter(u => u.side === 0 && u.kind === 'inf').reduce((k, u) => k + u.n, 0) > 6000, 'the droids are down at 300 s');for (const u of b.units) assert.ok((u.aboard || 0) >= 0 && (u.aboard || 0) <= u.pending, u.id);assert.equal(n, 88);
});
