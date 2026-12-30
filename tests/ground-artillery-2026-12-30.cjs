'use strict';
// 2026-12-30 (user「砲兵も活かせてない」, answered 「この形で作る」; docs/ground-artillery-2026-12-30.md) The guns behind stand on the ground, fire at what is seen, answer one another, and leave the place they fired from. On a field with an edge all is as before.
const {test} = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
const root = path.resolve(process.env.KS_TEST_ROOT || path.join(__dirname, '..')), context = vm.createContext({console, structuredClone, performance});
for (const f of ['data/reference.js', 'data/imperial2.js', 'data/fleet.js', 'js/core.js', 'js/gfx.js']) vm.runInContext(fs.readFileSync(path.join(root, f), 'utf8'), context, {filename: f});
const {G} = vm.runInContext('({G:Ground})', context), hyp = Math.hypot;
const PLAIN = {free: true, at: () => [0, null]}, BOX = {at: () => [0, null]}, make = (a, d, mission, land = PLAIN, seed = 7, armies) => G.createBattle(G.clashConfig(a, d, {seed, kind: 2, land, mission, ...(armies ? {armies} : {})}));
const guns = (b, i) => (b.sides[i].fires?.guns || []).map(g => ({g, u: b.units.find(u => u.id === g.u)})), far = (p, q) => hyp(p[0] - q[0], p[1] - q[1]);
const HOW = 'dv_broadsword_mavr_howitzer', veh = (key, n, x) => ({kind: 'veh', key, n, ...x}), inf = (troops, x) => ({kind: 'inf', troops, ...x});
// Two sides as given on a plain, nobody led, all where they are put.
const bare = (A, B, fires, land = PLAIN) => { const b = G.createBattle({seed: 5, planet: {kind: 2}, land, mission: 'maneuver', sides: [{faction: 'empire', role: 'attack', ai: true, forces: A, lift: null, ...(fires?.[0] ? {fires: fires[0]} : {})}, {faction: 'cis', role: 'defend', ai: true, forces: B, lift: null, ...(fires?.[1] ? {fires: fires[1], onCall: true} : {})}]});G.start(b);return b; };
const put = (u, p) => { for (const q of u.line || []) if (q.x != null) { q.x += p[0] - u.pos[0];q.y += p[1] - u.pos[1]; }u.pos = [...p]; };

test('the guns of the regiment, the division and the corps are vehicles on the ground, behind the line by a share of their reach, and no part of the battle group', () => {
 const b = make('empire', 'cis', 'maneuver', PLAIN, 7, ['empireArmy', 'cis']), l = guns(b, 0);assert.equal(l.length, 3);assert.equal(guns(b, 1).length, 1);
 for (const {g, u} of [...l, ...guns(b, 1)]) { assert.ok(u && u.guns_ === g.id && u.landed && u.n === g.n && u.kind === 'veh');assert.ok(g.back[0] >= 2 * g.w.lob[1] && g.back[0] <= 17000);assert.ok(G.lobWay(g.w, 2.9 * g.back[0]), 'it reaches far beyond the line'); }
 const mid = b.map.objectives[2].pos, van = b.units.filter(u => u.side === 0 && !u.guns_ && u.landed), m = Math.min(...van.map(u => far(u.pos, mid)));for (const {g, u} of l) assert.ok(far(u.pos, mid) > m + g.back[0] * .7, `${g.name} ${far(u.pos, mid)}`);
 const all = G.strength(b, 0);for (const {u} of l) u.n = 0;assert.equal(G.strength(b, 0), all);
 const names = G.groups(make('empire', 'cis', 'maneuver', PLAIN, 7, ['empireArmy', 'cis']), 0).map(g => g.name);assert.ok(names.includes('後方の砲'));
 assert.ok(!make('empire', 'cis', 'maneuver', BOX, 7, ['empireArmy', 'cis']).units.some(u => u.guns_), 'on a field with an edge they stay off it');
});

test('a battery leaves the place it has fired from, is silent while it drives, and gives itself away by its fire', () => {
 const b = make('empire', 'cis', 'maneuver', PLAIN, 7, ['empireArmy', 'cis']);G.start(b);const {g, u} = guns(b, 0)[1], from = [...u.pos];let shots = 0, drove = 0, told = false, left = g.left;
 for (let i = 0; i < 900 && !drove; i++) { G.step(b, 1);if (g.left < left) { shots++;assert.ok(!u.moving, 'it stands to fire'); }left = g.left;told ||= b.sides[1].fires.plan.some(q => q.id === u.id) || !!b.sides[1].heard?.has(u.id);if (far(u.pos, from) > 60) drove = b.time; }
 assert.ok(shots >= 1 && drove, `${shots} volleys, off at ${drove}`);assert.ok(told, 'the enemy knows where it was');let quiet = 0;while (u.order.type === 'move' && quiet < 300) { left = g.left;G.step(b, 1);quiet++;assert.ok(g.left >= left, 'no shot on the way'); }assert.ok(far(u.pos, from) > 250, `${far(u.pos, from)} m away`);
});

test('the guns of the other side go for them, and a battery that is gone fires no more', () => {
 const b = bare([veh('dv_sabre_tank', 4)], [veh('aat', 4), veh('mtt', 4), veh('og9', 4), inf(100, {droid: true})], [[{level: 'division', key: HOW, n: 4}], [{level: 'division', key: HOW, n: 4}]]);for (const sd of b.sides) sd.ai = true;const {g, u} = guns(b, 0)[0], H = guns(b, 1)[0], e = b.units.find(u => u.key === 'aat');let hit = false;b.sides[0].fires.plan.push({id: e.id, kind: 'veh', at: [...e.pos], shot: 0});
 for (let i = 0; i < 1500 && !hit; i++) { G.step(b, 1);if (H.g.lay?.id === u.id) hit = true; }assert.ok(hit, 'they are laid on where it fired from');
 u.n = 0;u.line = [];const left = b.sides[0].fires.shots || 0;for (let i = 0; i < 200; i++) G.step(b, 1);assert.equal(b.sides[0].fires.shots || 0, left);assert.equal(g.left, 0);
});

test('how far one sees follows from the size of the thing, whether it lies low, and the land between', () => {
 // From a rise of 60 m; there are woods on the plain, so it is looked for in six places at that distance.
 const HILL = {free: true, at: x => [Math.abs(x) < 35 ? 60 : 0, null]}, see = (target, d, land = HILL, still = false) => [0, 700, 1500, 2300, 3100, 3900].some(y => seeAt(target, d, land, still, y));
 const seeAt = (target, d, land, still, y) => { const b = bare([veh('dv_sabre_tank', 1)], [target, veh('mtt', 1)], null, land);for (const sd of b.sides) sd.ai = false;const [u] = b.units.filter(u => u.side === 0), x = b.units.find(u => u.key === 'mtt'), e = b.units.find(u => u.side === 1 && u !== x);put(u, [0, y]);put(e, [d, y]);put(x, [90000, 0]);e.dig = still ? 1 : 0;e.moving = !still;for (let i = 0; i < 12; i++) { e.dig = still ? 1 : 0;G.step(b, 1); }return b.sides[0].vis.has(e.id); };
 assert.ok(see(veh('atat', 1), 9000));assert.ok(!see(veh('barc', 1), 3500));assert.ok(see(veh('aat', 1), 3500));assert.ok(!see(veh('aat', 1), 9000));assert.ok(!see(inf(20), 1500));assert.ok(see(inf(20), 350, HILL, true));
 const ridge = {free: true, at: x => [x > 4000 && x < 4400 ? 200 : Math.abs(x) < 35 ? 60 : 0, null]};assert.ok(!see(veh('atat', 1), 9000, ridge), 'not through a hill');
});

test('who is shelled and has nobody to fight steps aside; men in their holes stay, and lose fewer than men in the open', () => {
 const lost = dig => { let n = 0;for (let s = 0; s < 12; s++) { const b = bare([veh('dv_sabre_tank', 1)], [inf(100, {droid: true})]);for (const sd of b.sides) sd.ai = false;const e = b.units.find(u => u.side === 1);put(b.units[0], [60000, 0]);e.dig = dig;e.order = {type: 'hold'};const w = G.vehicleProfile(HOW).weapons.find(w => w.lob);(b.shells ||= []).push({side: 0, from: 'division', dir: 0, at: [e.pos[0] + 5 + s, e.pos[1]], t0: b.time, t: b.time + 1, shot: G.lobShot ? G.lobShot(w, G.lobWay(w, 8000)) : null, wide: 1.5, way: [0, -1, 0]});G.step(b, 1);G.step(b, 1);n += 100 - e.n; }return n; };
 assert.ok(lost(1) < lost(0) * .6, `${lost(1)} in holes, ${lost(0)} in the open`);
 const b = bare([veh('dv_sabre_tank', 1)], [veh('aat', 4, {obj: 2})]), e = b.units.find(u => u.side === 1);b.sides[0].ai = false;put(b.units[0], [60000, 0]);for (let i = 0; i < 120; i++) G.step(b, 1);const at = [...e.pos];e.under = b.time;let off = 0;for (let i = 0; i < 60; i++) { G.step(b, 1);off = Math.max(off, far(e.pos, at)); }assert.ok(off > 120, `${off} m aside`);
});

test("the division's guns answer a landing, once they have been called", () => {
 const cfg = G.clashConfig('empire', 'cis', {seed: 7, kind: 2, land: PLAIN, mission: 'assault', armies: ['empire', 'cis']});assert.deepEqual([...cfg.sides[1].fires].map(q => q.level), ['division']);assert.ok(cfg.sides[1].onCall);assert.ok(!cfg.sides[0].fires);
 assert.ok(!G.clashConfig('empire', 'cis', {seed: 7, kind: 2, land: BOX, mission: 'assault', armies: ['empire', 'cis']}).sides[1].fires, 'not on a field with an edge');
 const b = G.createBattle(cfg);G.start(b);let seen = null, first = null;for (let i = 0; i < 3900 && first == null && !b.result; i++) { G.step(b, 1);if (seen == null && b.sides[1].vis.size) seen = b.time;if (b.sides[1].fires.shots) first = b.time; }assert.ok(seen != null);assert.ok(first == null || first - seen >= 590, `${seen} ${first}`);
 const known = b.sides[1].fires.known;assert.equal(b.sides[1].fires.guns.length, 1 + Math.min(3, Math.max(0, Math.floor((b.time - known - 600 - .5) / 600))));
 // The longer it goes on the more of them there are, up to four batteries, each on the ground.
 const c = G.createBattle(cfg);G.start(c);const F = c.sides[1].fires;F.known = 0;F.after = 0;F.open = true;c.sides[0].ai = false;while (c.time < 2500 && !c.result) G.step(c, 1);if (!c.result) { assert.equal(F.guns.length, 4);for (const g of F.guns) assert.ok(c.units.some(u => u.id === g.u && u.guns_ === g.id)); }
});

test('those who fight by raids fly their special forces to a battery that has given itself away', () => {
 const fly = (a, z) => { const b = make(a, z, 'sweep', PLAIN, 7);G.start(b);let went = null, near = Infinity;for (let i = 0; i < 3600 && !b.result; i++) { G.step(b, 1);const u = b.units.find(u => u.side === 0 && u.raid);if (!u) continue;went ??= {t: b.time, heard: b.sides[0].heard.has(u.raid), men: u.men};
   const e = b.units.find(q => q.id === u.raid);for (const u of b.units) if (u.raid === e?.id && u.landed && u.n > 0 && !u.lift) near = Math.min(near, far(u.pos, e.pos)); }return {went, near}; };
 const r = fly('republic', 'cis');assert.ok(r.went, 'nobody flew');assert.ok(r.went.heard && r.went.men === 'commando');assert.ok(r.near < 900, `set down ${r.near} from it`);assert.equal(fly('empire', 'cis').went, null);
});

test('told to attack or to take an objective, the guns behind fire at the place and stay where they are', () => {
 const b = make('empire', 'cis', 'maneuver', PLAIN, 7, ['empireArmy', 'cis']);b.sides[0].ai = false;G.start(b);const u = guns(b, 0)[1].u;assert.equal(G.order(b, [u.id], {type: 'capture', obj: 2}), 1);assert.notEqual(u.order.type, 'capture');
 assert.ok(b.sides[0].fires.mark && far(b.sides[0].fires.mark.at, b.map.objectives[2].pos) < 1);assert.equal(G.order(b, [u.id], {type: 'move', to: [u.pos[0] + 900, u.pos[1]]}), 1);const x = u.pos[0];for (let i = 0; i < 90; i++) G.step(b, 1);assert.ok(u.pos[0] > x + 300, 'they can be moved by hand');
});

test('a battle with the guns on the ground comes out the same every time', () => {
 const run = () => { const b = make('empire', 'cis', 'maneuver', PLAIN, 3, ['empireArmy', 'cis']);G.start(b);for (let i = 0; i < 900; i++) G.step(b, 1);return JSON.stringify([b.time, b.units.map(u => [u.id, u.n, ...u.pos, u.order.type])]); };assert.equal(run(), run());
});
