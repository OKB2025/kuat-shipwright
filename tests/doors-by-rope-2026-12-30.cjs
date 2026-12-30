// 2026-12-30 (user「ロープで降りる」) Men go down ropes from doors that stand high. docs/doors-that-open-2026-12-30.md
// Run: node --test tests/doors-by-rope-2026-12-30.cjs
'use strict';
const {test} = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), vm = require('node:vm'), zlib = require('node:zlib');
const root = path.resolve(process.env.KS_TEST_ROOT || path.join(__dirname, '..')), cx = vm.createContext({console, structuredClone, performance});for (const f of ['data/reference.js', 'data/imperial2.js', 'data/fleet.js', 'js/core.js', 'js/gfx.js']) vm.runInContext(fs.readFileSync(path.join(root, f), 'utf8'), cx, {filename: f});
const {C, G, R, X} = vm.runInContext('({C:Core,G:Ground,R:Rts,X:Gfx})', cx), design = k => C.deserialize(JSON.parse(zlib.gunzipSync(fs.readFileSync(path.join(root, `data/examples/${k}/design.json.gz`))))), plain = v => JSON.parse(JSON.stringify(v)), near = (a, b, e, t) => assert.ok(Math.abs(a - b) <= e, `${t}: ${a}, not ${b}`);
const TALL = {at_at: {crew: 5, seats: 40, m: 17.3, n: 8, doors: 2, shut: 1}, at_te: {crew: 7, seats: 21, m: 3.7, n: 6, doors: 3}, spha_t: {crew: 36, seats: 20, m: 5.9, n: 1, doors: 1}, spha_rail: {seats: 20, m: 5.9, n: 1, doors: 1}, havw_a6: {crew: 11, seats: 303, m: 13, n: 2, doors: 2}};

test('the five tall vehicles let every man they seat down ropes, with the crew and the seats they had', () => {
 /* the bundled figures (data/examples/<key>/ground.json) are what computeStats gives; it takes minutes for all five, so one of them is worked out here */
 for (const [k, q] of Object.entries(TALL)) { const s = design(k), f = JSON.parse(fs.readFileSync(path.join(root, `data/examples/${k}/ground.json`))), g = f.ground || f, ways = s.hatches.filter(h => h.way === 'rope');assert.equal(ways.length, q.doors, k);assert.equal(s.hatches.length, q.doors + (q.shut || 0), k);assert.ok(s.hatches.every(h => h.leaf === 'parts'));if (q.crew) assert.equal(g.crew, q.crew, k);assert.equal(g.seats, q.seats, k);
  assert.equal(g.drop.n, q.n, k);near(g.drop.m, q.m, .15, k + ' m over the ground');assert.deepEqual(plain(C.ropeDrop(s)), g.drop, k);const v = Object.values(R.VEHICLES).find(v => v.ref === k);if (v) assert.deepEqual(plain(v.ground.drop), g.drop, k + ' in the bundled figures'); }
 const s = design('at_at'), S = C.computeStats(s), D = C.designCarry(s, S);assert.equal(S.crew, 5);assert.equal(S.troopRamp, true);assert.ok(!S.warnings.some(w => w.code === 'troop-ramp' || w.code === 'deck-storage'));assert.deepEqual([S.seatTroops, D.troops, D.size], [40, 40, 0], 'men alone, no vehicle');assert.deepEqual(plain(C.groundRecord(s, S).drop), {m: 17.3, n: 8, a: 2.6});
});
test('the AT-AT\'s men go down by the square doors in the middle of its sides, clear of its feet, not astern where the bikes stand; the AT-TE\'s by its rear door as well', () => {
 const s = design('at_at'), side = s.hatches.filter(h => h.way === 'rope'), aft = s.hatches.find(h => h.way !== 'rope');assert.deepEqual(side.map(h => h.face).sort(), ['port', 'stbd']);assert.equal(aft.face, 'aft');assert.ok(!s.parts.find(p => p.id === aft.bay).troopSeats);
 const R = C.Motion.rig(s), half = C.Motion.walker(R).stride / 2, feet = R.legs.map(l => l.foot.c);for (const h of side) { const q = C.ropeHang(s, h);near((q.lo + q.hi) / 2, 10.55, .3, 'amidships');assert.ok(q.arm > 2 && q.arm <= C.ROPE.long + C.ROPE.clear, q.arm + ' m of arm');for (const f of feet) if (f[2] * q.sg > 0) assert.ok(q.out > Math.abs(f[2]) + 2 || f[0] + half + 3 < q.lo || f[0] - half - 3 > q.hi, 'no foot under the ropes'); }
 assert.deepEqual(design('at_te').hatches.map(h => h.face).sort(), ['aft', 'port', 'stbd']);
});
test('how long it takes goes by the height and by how many there are', () => {
 const q = {m: 17.1, n: 3}, P = C.ROPE;near(C.ropeTime({...q, a: 3}, 3) - C.ropeTime(q, 3), 3 / P.arm, 1e-9, 'the arms run out first');assert.equal(C.ropeTime(q, 3), P.open + 17.1 / P.mps);assert.equal(C.ropeTime(q, 40), P.open + 17.1 / P.mps + 13 * P.gap);assert.ok(C.ropeTime({m: 3.7, n: 3}, 40) < C.ropeTime(q, 40));
 assert.equal(C.ropeDown(q, 40, 1), 0);assert.equal(C.ropeDown(q, 40, C.ropeTime(q, 40) + .01), 40);let was = 0;for (let t = 0; t < 40; t += .5) { const n = C.ropeDown(q, 40, t);assert.ok(n >= was);was = n; }
 assert.equal(C.ropesOf({a: [0, 0, 0], b: [.5, 0, 0]}), 1);assert.equal(C.ropesOf({a: [0, 0, 0], b: [30, 0, 0]}), P.most);
});
test('any design may choose it, and a design with a ramp besides goes down that', () => {
 const s = design('broadsword_mavr'), h = s.hatches[0];C.computeStats(s);assert.equal(C.ropeDrop(s), null);h.way = 'rope';const q = C.ropeDrop(s);near(q.m, .8, .6, 'its low door');const r = C.deserialize(JSON.parse(JSON.stringify(C.serialize(s))));assert.equal(r.hatches[0].way, 'rope');r.hatches.push({...r.hatches[0], id: r.nextId++, way: undefined});assert.equal(C.ropeDrop(r), null);
});
test('in a battle the vehicle stands and its men neither go on nor fire till they are down; those already down fire', () => {
 const b = G.createBattle(G.clashConfig('empire', 'cis', {seed: 3, kind: 2, land: {at: () => [0, null]}, mission: 'front', armies: ['empire', null]}));G.start(b);for (const sd of b.sides) { sd.ai = false;sd.assist = false; }
 const v = b.units.find(u => u.side === 0 && u.prof?.ref === 'at_at' && u.n > 0), men = b.units.find(u => u.side === 0 && u.kind === 'inf' && !u.car && u.n > 10);assert.ok(v.prof.drop.n === 8);for (const u of b.units) if (u.side === 1) u.pos = [u.pos[0], v.pos[1] < 1000 ? 1990 : 10];/* far off: nobody is hit meanwhile */
 men.in = v.id;men.order = {type: 'hold'};men.pos = [...v.pos];b.rides = true;G.order(b, men.id, {type: 'move', to: [v.pos[0] + 400, v.pos[1]]});G.order(b, v.id, {type: 'move', to: [v.pos[0] - 400, v.pos[1]]});assert.equal(men.in, null);assert.ok(men.rope, 'they are on the ropes');
 const T = C.ropeTime(v.prof.drop, Math.ceil(men.n / v.n)), at = [...men.pos], where = [...v.pos], t0 = b.time;near(men.rope.e - t0, T, 1e-6, 'as long as it takes');for (let i = 0; i < 60 && b.time < t0 + T - 1.01; i++) G.step(b, 1);assert.ok(!b.result && b.time > t0 + T - 2.01);assert.deepEqual([...men.pos], at);assert.deepEqual([...v.pos], where);for (let i = 0; i < 12; i++) G.step(b, 1);assert.notDeepEqual([...men.pos], at, 'then they go');assert.notDeepEqual([...v.pos], where);
});
test('those who get out after others follow them down the same ropes; the survivors of a lost vehicle and those who land in one have none; a small craft with ropes alone still lands its men', () => {
 const b = G.createBattle(G.clashConfig('empire', 'cis', {seed: 3, kind: 2, land: {at: () => [0, null]}, mission: 'front', armies: ['empire', null]}));G.start(b);for (const sd of b.sides) { sd.ai = false;sd.assist = false; }
 const v = b.units.find(u => u.side === 0 && u.prof?.ref === 'at_at' && u.n > 0), M = b.units.filter(u => u.side === 0 && u.kind === 'inf' && !u.car && u.n > 10).slice(0, 2), q = v.prof.drop, k = M.map(m => Math.ceil(m.n / v.n)), aboard = m => { m.in = v.id;m.rope = null;m.order = {type: 'hold'};m.pos = [...v.pos];b.rides = true; };
 M.forEach(aboard);for (const m of M) G.order(b, m.id, {type: 'move', to: [v.pos[0] + 400, v.pos[1]]});near(M[0].rope.e - b.time, C.ropeTime(q, k[0]), 1e-6, 'the first');near(M[1].rope.e - b.time, C.ropeTime(q, k[0] + k[1]), 1e-6, 'the second right behind them');assert.equal(M[1].rope.from, k[0]);
 aboard(M[0]);v.n = 0;G.step(b, 1);assert.equal(M[0].in, null);assert.equal(M[0].rope, null);
 const s = design('laat_i_gunship');for (const h of s.hatches) h.way = 'rope';const D = C.designCarry(s, C.computeStats(s));assert.ok(D.troops > 0);assert.equal(D.size, 0);assert.ok(D.box.slice(0, 3).every(x => x > 0));
});
test('there is a bearing for a man on a rope, and a rope', () => { const T = X.soldierPoses().at;assert.ok(T.rope && T.rope.loop);assert.ok(T.rope.row > T.cutC.row, 'the others are where they were'); });
