'use strict';
/* 2026-12-28 (user「支援を始めてるのに艦が実際に動いてないのはなぜ？」「作戦図の着弾に時刻を合わせるのではなく実際にそこに射撃して」「連動させるのではなく実質的に同じ空間で戦わせて」; docs/orbital-bombardment-2026-12-28.md): a ship that supports a landing is sent to a place over the field, flies there on the
   fleet battle's own clock, comes to rest under the holding force, turns the side with the most guns to the ground and fires them one after another at the place told; what leaves a muzzle is what comes down. It pays from its own stores, and whatever stops it up there stops the fire down here. */
const {test} = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), vm = require('node:vm'), zlib = require('node:zlib');
const root = path.resolve(process.env.KS_TEST_ROOT || path.join(__dirname, '..')), context = vm.createContext({console, structuredClone, performance, navigator: {language: 'en-US'}});
for (const f of ['data/reference.js', 'data/imperial2.js', 'data/fleet.js', 'js/core.js', 'js/lang-en.js', 'js/i18n.js']) vm.runInContext(fs.readFileSync(path.join(root, f), 'utf8'), context, {filename: f});
const {C, R, G, D} = vm.runInContext('({C:Core,R:Rts,G:Ground,D:YardFleetData.designs})', context), plain = v => JSON.parse(JSON.stringify(v)), hyp = Math.hypot, K = G.SUPPORT, WLC = require('./helpers/test-lander.cjs')(R)/* 2026-12-29 the game's Walker Landing Craft is gone; the tests keep its figures */;
// The ships with their guns as built, as the page has them in a battle (the rows of data/fleet.js have no mounts).
const built = k => JSON.parse(zlib.gunzipSync(fs.readFileSync(path.join(root, 'data/examples', k, 'prepared.json.gz')))).profile;
const design = k => ({key: k, name: k, faction: D[k].faction, p: C.emptyDesignProfile(built(k)), info: D[k].info});
function force(n) { const r = R.makeRegiment('empire', '第1連隊');r.battalions = r.battalions.map(b => ({...b, companies: b.companies.filter(() => n-- > 0)})).filter(b => b.companies.length);return [r]; }
const ship = (key, name, o = {}) => ({design: key, name, air: o.air || [], ground: o.ground || [], troops: 0, landers: []});
// An Imperial II with troops, x m from the middle of the field, and an enemy frigate far away: the landing has just been ordered.
// found: 2026-12-30 (docs/unseen-enemy-2026-12-28.md) the enemy ship is known from the start: a landing's ships keep clear of those they have found, and the clock here does not always run the sensors.
function begin({x = -60000, key = 'imperial2', foe = 6e5, more = [], found = false} = {}) {
 const w = R.createWorld({region: 'kuat', seed: 7, designs: [...new Set([key, 'munificent', ...more.map(m => m.design)])].map(design), siege: {attacker: 0, fort: 1}, sides: [{faction: 'empire', ai: false}, {faction: 'cis', ai: false}], fleets: [{ctgs: [{name: '甲', tgs: [{name: '甲群', ships: [ship(key, 'I', {ground: force(8), air: [{craft: WLC, n: 4}]}), ...more]}]}]}, {ctgs: [{name: '乙', tgs: [{name: '乙群', ships: [ship('munificent', 'M')]}]}]}]});if (found) w.sensors = false;
 for (const u of w.units.values()) { delete u.warp;u.velocity = [0, 0, 0]; }const [u] = [...w.units.values()].filter(u => u.name === 'I'), m = [...w.units.values()].find(u => u.name === 'M');u.pos = [x, u.pos[1], 0];m.pos = [foe, m.pos[1], 0];m.order = {type: 'hold'};
 const r = G.orderLanding(w, u.group);assert.ok(r.ok, r.why);return {w, u, m, L: r.landing, b: r.landing.b};
}
// The fleet battle itself, s seconds of it; see: called each half second.
const fly = (q, s, see) => { for (let t = 0; t < s && !q.w.result; t += .5) { R.step(q.w, .5);see?.(); } };
const place = q => { q.u.pos = [...q.u.fireMission.post];q.u.yaw = q.u.fireMission.yaw;q.u.velocity = [0, 0, 0];q.u.speed = 0;q.u.cruising = false; }, shots = (q, s) => { const all = new Set();fly(q, s, () => (q.b.shells || []).filter(z => z.ship).forEach(z => all.add(z)));return [...all]; };

test('the ship flies to its place over the field, stops, turns, and only then fires; the way takes its time', () => {
 const q = begin(), {w, u, L, b} = q, from = [...u.pos];assert.deepEqual([u.fireMission.kind, u.fireMission.landing, u.order.type, u.order.mission], ['ground', L.id, 'move', 'ground']);assert.deepEqual([b.support.ships.length, b.support.coming.length, b.support.coming[0].state], [0, 1, 'way']);
 let first = null, fast = 0;fly(q, 400, () => { fast = Math.max(fast, hyp(...u.velocity));if (first == null && b.shells?.some(s => s.ship)) { first = {t: w.time - L.t0, state: R.missionState(u), v: hyp(...u.velocity), away: hyp(u.pos[0] - u.fireMission.post[0], u.pos[2] - u.fireMission.post[2])};q.w.stop = true; } });
 assert.ok(first && first.t > 30 && first.t < 300, JSON.stringify(first));assert.ok(fast > 200, `${fast} m/s on the way`);assert.ok(first.v < 60 && first.away < 3500, JSON.stringify(first));assert.ok(hyp(u.pos[0] - from[0], u.pos[2] - from[2]) > 40000);
 assert.ok(Math.abs((w.time - L.t0) - b.time) <= 3, 'the ground and the fleet have one clock');
});
test('every shell leaves a gun of the ship as it stands, one after another, and lands where that gun was laid', () => {
 const q = begin(), {u, b} = q;place(q);fly(q, 6);G.bombard(b, 0, [1500, 700]);const l = shots(q, 30);assert.ok(l.length >= 12, String(l.length));
 for (const s of l) { assert.ok(u.p.modules[s.module].k === 'weapon' && !u.p.modules[s.module].pd);assert.ok(hyp(s.from[0] - u.pos[0], s.from[1] - u.pos[1], s.from[2] - u.pos[2]) < u.p.len, 'out of the hull');assert.ok(s.t - s.t0 > .5 && s.t - s.t0 < 1.5); }
 const mine = l.filter(s => hyp(s.at[0] - 1500, s.at[1] - 700) < 150);assert.ok(mine.length >= 10, `${mine.length} of ${l.length} where it was told to`);
 const bear = C.skyShotGuns(u, [0, R.sysPlanet(q.w, q.w.siege.sys).center[1] + R.sysPlanet(q.w, q.w.siege.sys).radius, 0], K.shotTT).map(g => g.module);assert.ok(bear.length >= 5 && bear.length < 15, `${bear.length} of its guns can be laid on the ground below`);assert.ok(l.every(s => bear.includes(s.module)), 'only those that bear fire');
 for (const m of bear) { const t = l.filter(s => s.module === m).map(s => s.t0).sort((a, b) => a - b);for (let i = 1; i < t.length; i++) assert.ok(t[i] - t[i - 1] > K.every - K.spread - 1, `gun ${m} once in a salvo: ${t}`); }assert.ok(new Set(mine.map(s => s.t0)).size > 5, 'one after another');
 const P = q.w.siege && R.sysPlanet(q.w, q.w.siege.sys);assert.ok(u.pos[1] - (P.center[1] + P.radius) > 2e5, 'it is really up there');
});
test('the fire is paid from the ship’s own gas and energy; without the holding force, gas or power, or with its guns shot away, nothing leaves', () => {
 const q = begin(), {u} = q, at = [0, R.sysPlanet(q.w, q.w.siege.sys).center[1] + R.sysPlanet(q.w, q.w.siege.sys).radius, 0];place(q);u.aim = 1;const rand = C.mulberry32 ? C.mulberry32(5) : (() => { let s = 5;return () => (s = s * 16807 % 2147483647) / 2147483647; })();
 const n = C.skyShotGuns(u, at, K.shotTT).length;assert.ok(n >= 5);const E0 = JSON.stringify([u.laserGas, u.surfaceBanks]);const a = C.skyShotFire(u, at, K.shotTT, 4, rand);assert.equal(a.shots.length, 4);assert.notEqual(JSON.stringify([u.laserGas, u.surfaceBanks]), E0, 'it has cost something');
 u.cruising = true;assert.deepEqual(plain(C.skyShotFire(u, at, K.shotTT, 4, rand)), {shots: [], why: 'force'});u.cruising = false;
 u.p.modules.forEach((m, i) => { if (m.k === 'weapon') u.mods[i] = 0; });const none = C.skyShotFire(u, at, K.shotTT, 4, rand);assert.equal(none.shots.length, 0);assert.ok(none.why);
});
test('what stops the ship stops the fire: an enemy near, another order, its loss; the order it had comes back', () => {
 const near = begin();place(near);fly(near, 6);assert.equal(near.b.support.ships.length, 1);near.m.pos = [near.u.pos[0] + 2e4, near.u.pos[1], 0];fly(near, 4);assert.equal(near.b.support.ships.length, 0);assert.ok(!near.u.fireMission && near.u.order.mission === undefined && near.u.order.type === 'group', JSON.stringify(near.u.order));assert.ok(near.b.support.busy > 0);
 const own = begin();place(own);fly(own, 6);R.orderUnit(own.w, own.u.id, {type: 'move', point: [5e4, 0, 5e4]});assert.ok(!own.u.fireMission || own.u.order.mission !== 'ground', 'the player’s order goes first');fly(own, 4);assert.equal(own.b.support.ships.length, 0);assert.ok(own.u.order.type === 'move' && own.u.order.mission === undefined);
 const dead = begin();place(dead);fly(dead, 6);assert.equal(dead.b.support.ships.length, 1);dead.u.dead = true;const t = dead.b.time, l = shots(dead, 20).filter(s => s.t0 > t + 2);assert.equal(l.length, 0);
});
test('no place is chosen near an enemy, and a friend on the line keeps the shot back', () => {
 const q = begin({x: -2e5, foe: 0, found: true});assert.ok(q.u.fireMission, 'it stands off to its own side');assert.ok(hyp(q.u.fireMission.post[0] - q.m.pos[0], q.u.fireMission.post[2] - q.m.pos[2]) > K.clearM);
 const two = begin({more: [ship('imperial2', 'J')]}), j = [...two.w.units.values()].find(x => x.name === 'J');place(two);fly(two, 3);const before = shots(two, 30).filter(s => s.ship === two.u.id).length;assert.ok(before > 5);
 R.orderUnit(two.w, j.id, {type: 'hold'});let hit = 0;const t = two.b.time;for (let i = 0; i < 40; i++) { j.pos = [two.u.pos[0], two.u.pos[1] - 3000, two.u.pos[2]];j.velocity = [0, 0, 0];R.step(two.w, .5);hit += (two.b.shells || []).filter(s => s.ship === two.u.id && s.t0 > t + 2).length; }assert.equal(hit, 0, 'nothing goes through the ship below');
});
test('after the fleet battle is won the ships still go to their places and fire for the landing', () => {
 const q = begin(), {w, u, b} = q, x = u.pos[0];w.result = {winner: 0, time: w.time, reason: 'break'};q.L.live = true;for (let i = 0; i < 60; i++) G.landingTick(w, .5);assert.ok(u.pos[0] > x + 3000, `${x} → ${u.pos[0]}`);assert.ok(Math.abs(b.time - 30) <= 2);
});
test('an exercise on the ground has a ship as built standing over it, and its guns fire the same way', () => {
 const q = G.supportShip({id: 'a', name: 'a', p: D.imperial2.p});assert.ok(q.unit && q.unit.pos[1] === K.orbitM && !JSON.stringify(q).includes('unit'));assert.ok(C.skyShotGuns(q.unit, [0, 0, 0], K.shotTT).length > 8);assert.ok(q.sigma < 30);
});
test('a landing that is settled at once has the same ships firing for it', () => {
 const q = begin({x: -20000}), {w, b, L} = q;fly(q, 4);assert.ok(b.world);const left = () => b.units.filter(u => u.side === 1 && u.kind === 'fort' && u.n > 0).length, had = left();assert.ok(had > 0);let n = 0;const at = b.time;G.autoResolve(b, at + 120);assert.equal(b.world, false);assert.ok(!(b.asks || []).length || b.asks.length < 3);assert.ok(left() < had, `${left()} of ${had} gun positions left`);assert.ok(q.u.pos[0] < -100, 'the ship itself is where it was');
});
test('a ship that cannot move holds nobody up: it fires from where it is, if its guns bear', () => {
 const q = begin({x: -60000}), {w, u, L} = q;R.missionEnd(w, u);u.p.modules.forEach((m, i) => { if (m.k === 'engine') u.mods[i] = 0; });if (C.powerFactor(u, 'engine') > 0) u.p = {...u.p, maxSpeed: 0};fly(q, 4);assert.ok(u.fireMission && hyp(u.fireMission.post[0] - u.pos[0], u.fireMission.post[2] - u.pos[2]) < 1000);
});
test('an order that came in between stands when the mission ends; a jump ends it, shield or no shield', () => {
 const q = begin(), {w, u, L} = q;u.order = {...u.order, type: 'dock', target: 'x'};R.missionEnd(w, u);assert.deepEqual([u.order.type, u.order.target, u.order.mission, u.fireMission], ['dock', 'x', undefined, undefined]);
 const j = begin();assert.ok(j.u.fireMission);j.w.skyShields = {...j.w.skyShields};const over = G.supportOver(j.w, j.L);j.u.sys = (j.w.siege.sys + 1) % j.w.sector.systems.length;G.skyDuty(j.w, j.L, {...over, ships: [], shield: true});assert.ok(!j.u.fireMission && j.u.order.mission === undefined);
 const g = begin();R.orderGroup(g.w, g.u.group, {type: 'hold'});fly(g, 40);assert.ok(!g.u.fireMission, 'told to stand by, it does');
});
test('a design none of whose guns can be laid on the ground is said to be one, and a power none can give is refused on the way too', () => {
 assert.equal(G.supportShip({id: 'a', name: 'a', p: built('providence')}), null/* 2026-12-28 expectation changed (user「上についてる砲は下向きには撃てなくない？」, 「地上支援力として数値を出さなくていい」): no count of guns any more, only whether one can be laid on the ground; was a ship with guns that did not bear */);{ const {w, u, L} = begin();u.p = built('providence');u.mods = u.p.modules.map(() => 1);const F = G.supportOver(w, L);assert.deepEqual([F.ships.length, F.blind], [0, 1]); }
 // Guns on the deck alone do not fire down through the hull: straight below only those of the belly bear, and with these shot away the ship has to lie off to the side.
 { const p = built('imperial2'), z = G.supportShip({id: 'i', name: 'i', p}).unit, main = p.modules.filter(m => m.k === 'weapon' && !m.pd).length, low = C.skyShotGuns({...z, pos: [0, K.orbitM, 0]}, [0, 0, 0], K.shotTT);assert.ok(low.length > 0 && low.length < main / 2, `${low.length} of ${main}`);assert.ok(low.every(g => g.from[1] < K.orbitM), 'those of the belly'); }
 const {b} = begin();b.support = {...b.support, ships: [], coming: [Object.assign(G.supportShip({id: 'n', name: 'n', p: built('nebulon_b_imperial')}), {state: 'way', m: 5e4})]};assert.equal(G.setYield(b, 0, 2), false);
});
test('found in review: engines lost on the way, a place pointed out before they are there, the AI with an enemy coming, a landing settled at once', () => {
 const q = begin(), {w, u, b} = q;fly(q, 4);assert.equal(R.missionState(u), 'way');u.p = {...u.p, maxSpeed: 0};fly(q, 4);assert.ok(hyp(u.fireMission.post[0] - u.pos[0], u.fireMission.post[2] - u.pos[2]) < 20000 && b.support.coming.every(z => z.state !== 'way'), 'it does not go on for ever');
 const p = begin();G.bombard(p.b, 0, [1500, 700]);p.b.timeLimit += 500;fly(p, 100);const l = shots(p, 40);assert.ok(l.some(s => hyp(s.at[0] - 1500, s.at[1] - 700) < 100), 'the minute runs from when they can fire');fly(p, 80);assert.equal(p.b.sides[0].mark, null);
 const a = begin({found: true});a.w.sides[0].ai = true;R.missionEnd(a.w, a.u);a.m.pos = [a.u.pos[0] + 8e4, a.u.pos[1], 0];const F = G.supportOver(a.w, a.L);assert.deepEqual([F.ships.length, F.busy], [0, 1]);
 const s = begin({x: -20000});fly(s, 4);const had = JSON.stringify([s.u.ht, s.u.fuelState, s.u.surfaceBanks]);G.autoResolve(s.b, s.b.time + 60);assert.equal(JSON.stringify([s.u.ht, s.u.fuelState, s.u.surfaceBanks]), had, 'the ship up there is as it was');
});
