'use strict';
// 2026-12-27 (stage C-2 of the ground battle; user「3つともおすすめで」,「C-9979の車両も揚陸に数える」; docs/ground-slings-2026-12-27.md) Vehicles come down under the clamps of the craft made for it, and the C-9979 lands by its design: what hangs is counted by the jaws, men have
// doors of their own where the design has them, each kind of vehicle goes by the craft that does it best.
const {test} = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), vm = require('node:vm'), zlib = require('node:zlib');
const root = path.resolve(process.env.KS_TEST_ROOT || path.join(__dirname, '..'));
const context = vm.createContext({console, structuredClone, performance});for (const f of ['data/reference.js', 'data/imperial2.js', 'data/fleet.js', 'js/core.js']) vm.runInContext(fs.readFileSync(path.join(root, f), 'utf8'), context, {filename: f});
const {C, R, G} = vm.runInContext('({C:Core,R:Rts,G:Ground})', context), parse = vm.runInContext('JSON.parse', context), plain = v => JSON.parse(JSON.stringify(v));
const design = k => { const j = parse(zlib.gunzipSync(fs.readFileSync(path.join(root, 'data/examples', k, 'design.json.gz'))).toString());return j.blueprint || j.ship || j; };
const keyOf = name => Object.keys(R.CRAFT).find(k => R.CRAFT[k].name === name), FLAT = {at: () => [0, null]};
const landing = (a, d, more = {}) => { const b = G.createBattle(G.clashConfig(a, d, {seed: 3, kind: 6, land: FLAT, ...more}));G.start(b);return b; };

test('what hangs under a craft is counted by its clamps, and the craft of the examples carry it on record', () => {
 for (const k of ['theta_barge', 'zeta_carryall', 'laat_c_carrier']) { const q = C.designSlings(design(k)), on = JSON.parse(fs.readFileSync(path.join(root, 'data/examples', k, 'craft.json'), 'utf8'));assert.ok(q.hung >= 1, k);const c = (on.craft || on).carry;assert.equal(c.hung, q.hung, k);assert.deepEqual(c.box, plain(q.box), k); }
 assert.equal(C.designSlings({parts: [], hatches: []}), null);
});

test('men have doors of their own only where the design has seat rooms with hatches beside the vehicles’ door: the C-9979 has ten files, and its row says the same', () => {
 assert.equal(C.troopDoors(design('c9979_lander'), null), 10);assert.equal(C.craftLift('c9979').doors, 10);for (const k of ['walker_landing_craft', 'theta_barge', 'aat']) assert.equal(C.troopDoors(design(k), null), 0, k);
});

test('each kind of vehicle goes by the craft that does it best: walkers of the Empire and the Republic under their own craft, the Separatists by the C-9979', () => {
 const names = f => landing(f, f === 'cis' ? 'empire' : 'cis').sides[0].lift.craft;const E = names('empire'), P = names('republic'), S = names('cis');
 assert.ok(E.filter(c => c.hung > 0).length >= 2 && E.every(c => !/C-9979/.test(c.name)));assert.ok(P.length && P.every(c => /LAAT/.test(c.name)), 'by its own gunships (docs/army-doctrine-2026-12-27.md)');assert.ok(R.landingCraftFor({}, 'republic', [{battalions: [{companies: [{troops: 0, vehicles: {atte: 2}}]}]}], 1e4).some(q => C.craftLift(q.craft).hung > 0), 'an AT-TE under a LAAT/c');assert.ok(S.every(c => c.key === 'c9979' && c.doors === 10));
 for (const b of [landing('empire', 'cis'), landing('republic', 'cis'), landing('cis', 'empire')]) assert.ok((b.sides[0].stranded || []).every(q => q.key === 'dv_at_act')/* 25.8 m tall: under none of them (docs/ground-wide-2026-12-27.md) */, 'every other vehicle has a craft that takes it');
});

test('what hangs is set down where it hung; no craft brings more than its clamps hold; a walker is never lost on the way for want of room', () => {
 const b = landing('empire', 'cis');let hung = 0;for (let i = 0; i < 260 && !b.result; i++) { G.step(b, 1);for (const L of b.landers) if (L.hung) { hung++;const c = b.sides[0].lift.craft[L.craft], n = L.cargo.reduce((n, q) => n + (b.units.find(u => u.id === q.u)?.kind === 'veh' ? q.m : 0), 0);assert.ok(n <= c.hung, `${n} of ${c.hung}`); } }
 assert.ok(hung > 0);assert.ok(b.units.some(u => u.side === 0 && u.key === 'atat' && u.landed));
});

test('from a craft with doors for its men they come out beside the vehicles, not after them', () => {
 const f = doors => { const forces = [{kind: 'veh', key: 'aat', n: 4, name: 'v'}, {kind: 'veh', key: 'aat', n: 4, name: 'w'}, ...Array.from({length: 8}, (_, i) => ({kind: 'inf', troops: 144, name: 'i' + i}))], b = G.createBattle({seed: 4, planet: {kind: 6}, land: FLAT, sides: [{faction: 'cis', role: 'attack', forces, lift: {craft: [{key: 'c9979', n: 1, troops: 2500, size: 31, box: C.craftLift('c9979').box, dims: [60, 40, 20], doors}]}}, {faction: 'empire', role: 'defend', forces: [{kind: 'inf', troops: 10, name: 'd', obj: 0}]}]});G.start(b);
  let L = null;for (let i = 0; i < 80 && !L; i++) { G.step(b, 1);L = b.landers[0]; }const inf = L.cargo.filter(c => b.units.find(u => u.id === c.u).kind === 'inf'), veh = L.cargo.filter(c => !inf.includes(c));return {L, inf, veh}; };
 const one = f(1), ten = f(10);assert.ok(Math.min(...one.inf.map(c => c.a)) >= Math.max(...one.veh.map(c => c.e)) - 1e-9);assert.ok(Math.min(...ten.inf.map(c => c.a)) === ten.L.t2);
 assert.ok(Math.abs((one.L.t3 - one.L.t2) - (one.veh.reduce((n, c) => n + c.e - c.a, 0) + 288)) < 1);assert.ok(ten.L.t3 - ten.L.t2 < (one.L.t3 - one.L.t2) / 4);
});
