// 2026-12-28 (user「作戦図の着弾に時刻を合わせるのではなく実際にそこに射撃して」「連動させるのではなく実質的に同じ空間で戦わせて」; docs/one-space-2026-12-28.md): the orbital gun of a planet fires from where it stands on the ground at the ships over it (Rts.skyGunTick), and is gone once it is destroyed there.
const {test} = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
const root = path.resolve(process.env.KS_TEST_ROOT || path.join(__dirname, '..')), context = vm.createContext({console, structuredClone, performance, navigator: {language: 'en-US'}});
for (const f of ['data/reference.js', 'data/imperial2.js', 'data/fleet.js', 'js/core.js']) vm.runInContext(fs.readFileSync(path.join(root, f), 'utf8'), context, {filename: f});
const {C, R, G, S, Rocks, D} = vm.runInContext('({C:Core,R:Rts,G:Ground,S:Globe,Rocks,D:YardFleetData.designs})', context), plain = v => JSON.parse(JSON.stringify(v));
const row = k => ({key: k, name: k, faction: D[k].faction, p: C.emptyDesignProfile(C.referenceSpeedProfile(D[k].p, k)), info: D[k].info}), WLC = require('./helpers/test-lander.cjs')(R)/* 2026-12-29 the game's own is gone; the tests keep its figures */;
function force(faction, n) { const out = [];while (n > 0) { const r = R.makeRegiment(faction, `第${out.length + 1}連隊`);r.battalions = r.battalions.map(b => ({...b, companies: b.companies.filter(() => n-- > 0)})).filter(b => b.companies.length);out.push(r); }return out; }
const ship = (design, name, o = {}) => ({design, name, air: o.air || [], ground: o.ground || [], troops: 0, landers: []}), fleet = (l, n) => ({ctgs: l.length ? [{name: n, tgs: [{name: n, ships: l}]}] : []}), troops = name => ship('procursator', name, {ground: force('empire', 8), air: [{craft: WLC, n: 4}]});
const world = (a, b, o = {}) => { const w = R.createWorld({region: 'kuat', seed: o.seed ?? 7, designs: [...new Set([...a, ...b].map(s => s.design))].map(row), siege: o.siege || {attacker: 0, fort: 1}, sides: [{faction: 'empire', ai: false}, {faction: 'cis', ai: false}], fleets: [fleet(a, '甲'), fleet(b, '乙')]});for (const u of w.units.values()) delete u.warp;return w; };
const unit = (w, n) => [...w.units.values()].find(u => u.name === n), under = (w, sys) => { const P = R.sysPlanet(w, sys);return [0, P.center[1] + P.radius + 95, 0]; }, add = (w, o = {}) => R.skyGunAdd(w, {id: 'g', sys: w.siege.sys, side: 1, pos: under(w, w.siege.sys), ...o});

test('its bolt flies over the real distance: the figures of the 960 TT ball ion gun at 3.5 times its size', () => {
 const q = R.skyGunSpec(), f = C.fitSpec({k: 'ball960Ion', scale: 3.5});assert.equal(q.tt, f.ion);assert.ok(Math.abs(q.mps / f.gunRule.boltMps - 150) < .2/* a fight between ships is run at 1/150 */);
 assert.ok(q.tt * R.RULES.damage * R.skyGunLeft(400e3) > 23855, 'at 400 km more than the field of an Imperial Star Destroyer holds (docs/ball-gun-size-2026-12-27.md)');assert.equal(R.skyGunLeft(q.halfM), .5);
});
test('it takes ships of the other side that stand over its horizon, the best it can stop first', () => {
 const w = world([ship('imperial2', 'I'), ship('imperial2', 'J'), ship('procursator', 'P')], [ship('munificent', 'M')]), g = add(w), [I, J, P, M] = ['I', 'J', 'P', 'M'].map(n => unit(w, n)), E = R.sysPlanet(w, g.sys);
 w.sensors = false;/* all of them found (2026-12-29 it fires at what its side has found: tests/one-space-sight-2026-12-28.cjs) */ I.pos = [0, 0, 0];J.pos = [9000, 0, 0];P.pos = [-9000, 0, 0];M.pos = [0, 500, 0];const names = () => R.skyGunMarks(w, g).map(q => q.u.name);assert.deepEqual(plain(names()).slice().sort(), ['I', 'J', 'P'], 'not its own');assert.notEqual(names()[0], 'P', 'the greater first');
 I.out = '電源喪失';assert.ok(!names().includes('I'), 'one that is stopped is let be');I.out = null;{ const had = [...I.mods];I.p.modules.forEach((m, i) => { if (m.k === 'engine' || m.k === 'weapon' && !m.pd) I.mods[i] = 0; });assert.ok(!names().includes('I'), 'nor one with its power left, but neither drive nor guns');I.mods = had; }
 J.pos = [0, 2 * E.center[1], 0];assert.ok(!names().includes('J'), 'on the other side of the planet');J.pos = [2.2e6, 0, 0];assert.ok(!names().includes('J'), 'too far');
 J.pos = [1.1e6, E.center[1] + Math.sqrt(E.radius * E.radius - 1.1e6 * 1.1e6) + 2000, 0];assert.ok(!names().includes('J'), 'under the horizon');I.shield = 1e6;assert.equal(names()[0], 'P', 'one shot does nothing to a field so thick');
});
test('one shot stops an Imperial Star Destroyer 270 km up, with or without a battle in the sky, and the bolt takes its time', () => {
 for (const foe of [true, false]) {
  const w = world([ship('imperial2', 'I')], [ship('munificent', 'M')]), g = add(w), I = unit(w, 'I'), M = unit(w, 'M');I.pos = [0, 0, 0];I.order = M.order = {type: 'hold', fire: false};M.pos = [90000, 0, 0];if (!foe) M.sys = w.groups.get(M.group).sys = (g.sys + 1) % w.sector.systems.length;
  let shot = null;for (let i = 0; i < 4 * 34 && !I.out; i++) { R.step(w, .25);shot ||= w.skyShots?.[0] && plain(w.skyShots[0]); }assert.ok(shot, 'it fired');assert.ok(shot.at - shot.t > .4 && shot.at - shot.t < .7, String(shot.at - shot.t));assert.deepEqual(shot.from, plain(g.pos));
  const dead = k => I.p.modules.every((m, i) => m.k !== k || k === 'weapon' && m.pd || !(I.mods[i] > 0));assert.ok(shot.hit);assert.ok(I.out || dead('engine') && dead('weapon'), `stopped (${foe})`);assert.ok(w.events.some(e => /軌道砲がIを砲撃/.test(e.text)));
 }
});
test('a rock in the way takes the bolt; a gun that is lost fires no more', () => {
 const w = world([ship('imperial2', 'I')], [ship('munificent', 'M')]), g = add(w), I = unit(w, 'I'), M = unit(w, 'M');for (const u of [I, M]) u.order = {type: 'hold', fire: false};I.pos = [0, 9000, 0];M.pos = [90000, 0, 0];
 w.rockOpt = {where: 'all', density: 'sparse'};w.sensors = false;w._rocks = new Map([[g.sys, Rocks.field({rocks: [{pos: [0, 0, 0], r: 2300}]})]]);g.wait = 0;R.step(w, .25);const q = w.skyShots[0];assert.ok(q.rock && !q.hit);assert.ok(Math.abs(q.end[1] + 2300) < 30, String(q.end));for (let i = 0; i < 8; i++) R.step(w, .25);assert.equal(I.out, null);
 assert.ok(R.skyGunLose(w, 'g'));assert.equal(R.skyGunLose(w, 'g'), false);const n = g.shots;g.wait = 0;R.step(w, 1);assert.equal(g.shots, n);assert.equal(R.skyGunInfo(w, g.sys)[0].wait, null);
});
test('a siege with one: its fortress lies under the fleets, the gun stands beside the keep, fires from there, and falls with its battle on the ground', () => {
 const w = world([troops('A')], [ship('munificent', 'M')], {siege: {attacker: 0, fort: 3}}), Z = w.siege, g = w.skyGuns[0], P = R.sysPlanet(w, Z.sys);assert.equal(g.side, 1);assert.ok(Math.hypot(g.pos[0], g.pos[2]) < 30000 && g.pos[1] > P.center[1], `under them: ${g.pos}`);assert.ok(Z.force.some(q => q.site === 'gun'));
 const M = unit(w, 'M'), A = unit(w, 'A');M.sys = w.groups.get(M.group).sys = (Z.sys + 1) % w.sector.systems.length;g.wait = 1e9;const L = G.orderLanding(w, A.group, {live: true}).landing;assert.ok(L);for (let i = 0; i < 6; i++) { w.time++;R.groundHooks.landing(w, 1); }
 const u = L.b.units.find(u => u.site === 'gun'), keep = L.b.units.find(u => u.key === 'keep');assert.ok(u.landed && u.n === 1);const d = Math.hypot(u.pos[0] - keep.pos[0], u.pos[1] - keep.pos[1]);assert.ok(d > 120 && d < 260, String(d));
 const at = S.at(L.place, u.pos[0], u.pos[1], L.b.map.height(u.pos[0], u.pos[1]) + 95);assert.deepEqual(plain(g.pos), plain(at), 'it fires from where it stands');
 u.n = 0;w.time++;R.groundHooks.landing(w, 1);assert.equal(g.down.why, 'ground');assert.ok(!G.garrisonLeft(L.b, 1).some(q => q.site === 'gun'));
 const none = world([troops('A')], [ship('munificent', 'M')]);assert.equal(none.skyGuns, undefined, 'only the great fortress has one (user「大要塞だけに置く」)');assert.ok(!none.siege.force.some(q => q.key === 'site'));
});
test('the ships of a siege fire at the ground from where they are: every shot of the picture ends on the ground of the battle, at the place the battle has it strike', () => {
 const w = world([troops('A'), ship('imperial2', 'I')], [ship('munificent', 'M')], {siege: {attacker: 0, fort: 1}}), M = unit(w, 'M'), A = unit(w, 'A'), I = unit(w, 'I'), P = R.sysPlanet(w, w.siege.sys);M.sys = w.groups.get(M.group).sys = (w.siege.sys + 1) % w.sector.systems.length;
 const L = G.orderLanding(w, A.group, {live: true}).landing;assert.ok(L);let shots = 0, off = 0, hill = 0;const seen = new Set();
 for (let i = 0; i < 4 * 240 && shots < 60; i++) { R.step(w, .25);for (const u of [A, I]) { const g = u.groundFire;if (!g || seen.has(g)) continue;seen.add(g);
  for (const q of g.shots) { const m = S.on(L.place, q.at);shots++;hill = Math.max(hill, Math.abs(m[2] - L.b.map.height(m[0], m[1])));assert.ok(S.clear(P, q.from, q.at));assert.ok(Math.hypot(...q.from.map((v, j) => v - u.pos[j])) < u.p.len, 'from the ship');assert.ok(q.s > .3 && q.s < 2, 'a flight of the real distance');
   const s = (L.b.shells || []).find(s => Math.hypot(s.from[0] - q.from[0], s.from[1] - q.from[1], s.from[2] - q.from[2]) < 1e-9 && Math.hypot(s.at[0] - m[0], s.at[1] - m[1]) < .01);if (!s) off++; } } }
 assert.ok(shots >= 20, `shots ${shots}`);assert.ok(off < shots * .5, `${off} of ${shots} not among the battle's shells (those that have landed are gone)`);assert.ok(hill < 400, `${hill} m off the ground`);
});
test('the stronghold of the generator is near the fortress, on dry land', () => {
 for (const seed of [7, 8, 9]) { const w = world([troops('A')], [ship('munificent', 'M')], {seed, siege: {attacker: 0, fort: 1, shield: true}}), A = unit(w, 'A'), M = unit(w, 'M');M.sys = w.groups.get(M.group).sys = (w.siege.sys + 1) % w.sector.systems.length;w.skyShields[w.siege.sys].broken = {t: 0};w.skyShields[w.siege.sys].tt = 0;const r = G.orderLanding(w, A.group, {live: true, goal: 'shield'});assert.ok(r.ok, r.why);assert.ok(r.landing.gen);
  const p = S.at(r.landing.place, 1500, 1000, 0);assert.ok(Math.hypot(p[0], p[2]) > 2e4 && Math.hypot(p[0], p[2]) < 1.9e5, String(p)); }
});
test('2026-12-29 a ship that is as good as over the field fires from where it comes to rest, as it lies; one well to the side goes to its place first', () => {
 const run = x => { const w = world([troops('P'), ship('imperial2', 'I')], [ship('munificent', 'M')]), [P, I, M] = ['P', 'I', 'M'].map(n => unit(w, n));M.pos = [9e5, 0, 0];M.out = '電源喪失';I.pos = [x, 0, 6000];I.velocity = [0, 0, 0];I.yaw = 2;const from = I.pos.slice();G.orderLanding(w, P.group);
  for (let i = 0; i < 4 * 8 && !I.fireMission; i++) R.step(w, .25);assert.ok(I.fireMission, 'sent to fire');return {off: Math.hypot(I.fireMission.post[0] - from[0], I.fireMission.post[2] - from[2]), turn: Math.abs(I.fireMission.yaw - 2)}; };
 const near = run(12000), far = run(80000);assert.ok(near.off < 3000 && near.turn < .1, JSON.stringify(near));assert.ok(far.off > 20000, JSON.stringify(far));
});
test('2026-12-29 two ships over the field get places apart from each other, also when both lie close together', () => {
 const w = world([troops('P'), ship('imperial2', 'I'), ship('imperial2', 'J')], [ship('munificent', 'M')]), [P, I, J, M] = ['P', 'I', 'J', 'M'].map(n => unit(w, n));M.pos = [9e5, 0, 0];M.out = '電源喪失';P.pos = [40000, 0, 0];I.pos = [0, 0, 0];J.pos = [300, 0, 0];for (const u of [P, I, J]) u.velocity = [0, 0, 0];
 G.orderLanding(w, P.group);for (let i = 0; i < 4 * 8; i++) R.step(w, .25);const l = [P, I, J].map(u => u.fireMission?.post).filter(Boolean);assert.equal(l.length, 3);for (let i = 0; i < 3; i++) for (let j = 0; j < i; j++) assert.ok(Math.hypot(l[i][0] - l[j][0], l[i][2] - l[j][2]) > 2000, JSON.stringify(l));
});
