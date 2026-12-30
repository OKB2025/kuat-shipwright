// 2026-12-26 (user「軽く降下用の輸送艇を生成してみて、艦隊戦から地上戦まで繋げれるようにして」「抽象的な地上作戦を実際の地上での動きに繋げて、AT-ATとAT-STを使い、兵員は軽く描写」; docs/ground-combat.md): the ground battle on the
// real land (cfg.land), landings flown by the craft one by one (lift.craft), who leads which unit (command), and the fleet battle's landings that go on after it is won. The vehicles' figures are fixed here (PROFILE): what a
// type is worth is another matter and has its own tests.
const {test} = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), onPost = require('./helpers/on-post.cjs'), vm = require('node:vm'), crypto = require('node:crypto');
const root = path.resolve(process.env.KS_TEST_ROOT || path.join(__dirname, '..')), context = vm.createContext({console, structuredClone, performance, navigator: {language: 'en-US'}});
for (const f of ['data/reference.js', 'data/imperial2.js', 'data/fleet.js', 'js/core.js', 'js/gfx.js']) vm.runInContext(fs.readFileSync(path.join(root, f), 'utf8'), context, {filename: f});
const {C, R, G, D, X} = vm.runInContext('({C:Core,R:Rts,G:Ground,D:YardFleetData.designs,X:Gfx})', context), plain = v => JSON.parse(JSON.stringify(v)), hyp = Math.hypot, RAD = Math.PI / 180;
const gun = (o) => ({k: 'claser', scale: 1, name: '砲', short: '砲', pen: 60, dmg: 20, range: 1500, rof: .4, ai: 1, ion: false, ammo: 0, mw: 0, mass: 1, cost: 1, count: 2, mount: 'chin', row: {kt: 118, bolts: 1, cycle: 1, range: 1500}/* 2026-12-27 as its design's record has it: what it fires at the sky by (docs/dual-use-guns-2026-12-27.md) */, ...o}), skyGun = kt => gun({range: 1/* nothing on the ground */, mount: 'turret', row: {kt, bolts: 1, cycle: 1, range: kt > 1e6 ? 9000 : 1500}});
const PROFILE = {
 atat: {dims: [27, 10, 22], drive: 'legs4', legs: 4, hp: 850, armor: {front: 70, side: 38, rear: 38}, speedMs: 2.05, turn: 5.3, climb: 17, wade: 6, rough: 1, slope: .9, water: .5, profile: 3, sight: 1600, troops: 40, shield: 0, weapons: [gun({range: 2900}), gun({pen: 20, dmg: 12, range: 1800})]},
 atst: {dims: [6, 5, 9], drive: 'legs2', legs: 2, hp: 100, armor: {front: 12, side: 8, rear: 6}, speedMs: 2.3, turn: 16.6, climb: 20, wade: 2, rough: 1, slope: .95, water: .4, profile: 1.6, sight: 1000, troops: 0, shield: 0, weapons: [gun({pen: 20, dmg: 12})]},
 aat: {dims: [9.75, 6.1, 4.3], drive: 'repulsor', legs: 0, hp: 220, armor: {front: 25, side: 15, rear: 10}, speedMs: 12, turn: 45, climb: 30, wade: 1000, rough: .8, slope: .75, water: .9, profile: 1.6, sight: 800, troops: 0, shield: 0, weapons: [gun({pen: 80, dmg: 30, count: 1, mount: 'turret'})]},
 fort: {weapons: [gun({pen: 80, dmg: 30, range: 2000, count: 1, mount: 'turret'}), gun({pen: 5, dmg: 4, range: 600, count: 2, mount: 'turret'})]}
};
const cellAt = p => Math.min(39, Math.floor(p[1] / 50)) * 60 + Math.min(59, Math.floor(p[0] / 50)), worth = u => u.kind === 'inf' ? u.n0 : u.kind === 'fort' ? 40 : u.n0 * Math.min(80, Math.max(3, u.hpEach / 8));
function battle(cfg, more = {}) {
 const b = G.createBattle(cfg);
 for (const u of b.units) { const p = PROFILE[u.key] || more[u.key];if (!p) continue;u.prof = {...u.prof, ...p, ...more[u.key]};if (p.hp) u.hpEach = u.hp = p.hp;u.sight = u.prof.sight;u.eye = u.prof.dims[2];u.cd = u.prof.weapons.map(() => 0);u.ammo = u.prof.weapons.map(() => Infinity);u.go = null;const o = b.map.objectives[u.home ?? 0];if (b.map.land && u.landed && u.kind === 'veh' && b.map.slope[cellAt(u.pos)] > p.climb) u.pos = [...o.pos]; }
 for (const s of b.sides) s.initial = b.units.filter(u => u.side === s.id).reduce((n, u) => n + worth(u), 0);
 return b;
}
const inf = (n, name = '中隊') => Array.from({length: n}, (_, i) => ({kind: 'inf', name: `${name}${i + 1}`, troops: 144})), veh = (key, n) => ({kind: 'veh', key, n, name: key});
const BARGE = {key: 'c9979', name: '大型艇', n: 4, troops: 100, size: 1.3, box: [12, 30, 24], dims: [34, 20, 14], descent: 150}, SHUTTLE = {key: 'sentinel', name: '小型艇', n: 4, troops: 40, size: .3, box: [6.5, 7, 10], dims: [22, 14, 8], descent: 150};
// The land of js/gfx.js at the places of the vehicle trial (js/app.js TRIAL_SPOTS), as the page gives it to the battle: x east and y south of the middle of the map.
const SPOTS = {2: [17600, 3300], 4: [-5500, -6600], 5: [-6600, 27500], 6: [-28600, 14300], 8: [17600, 3300]}, LANDS = {};
const landOf = kind => { const [u0, v0] = SPOTS[kind], got = LANDS[kind] ||= new Map(), sea = X.LAND.kinds[kind].sea > -5 ? 0 : -1e4, land = {calls: 0, at(x, y) { land.calls++;const k = x * 1e4 + y;if (!got.has(k)) { const h = X.landAt(kind, u0 + x - 1500, v0 + y - 1000, 16), w = Math.max(sea, Math.abs(X.landAt.river) < 1.4 ? X.landAt.water : -1e4);got.set(k, [h, w > h ? w : null]); }return got.get(k); }};return land; };
const flat = {at: () => [100, null]};
// The squares of 50 m of a land, worked out here from the heights alone: how steep, how deep under water.
function squares(land) { const H = [], W = [];for (let j = 0; j <= 40; j++) for (let i = 0; i <= 60; i++) { const q = land.at(i * 50, j * 50);H.push(q[0]);W.push(q[1] ?? -1e9); }
 return Array.from({length: 2400}, (_, c) => { const k = Math.floor(c / 60) * 61 + c % 60, q = [k, k + 1, k + 61, k + 62], [a, b, d, e] = q.map(n => H[n]);return {slope: Math.atan(hyp(Math.max(Math.abs(b - a), Math.abs(e - d)), Math.max(Math.abs(d - a), Math.abs(e - b))) / 50) / RAD, deep: Math.max(0, ...q.map(n => W[n] - H[n]))}; }); }
// How far it is to walk from a place to every square, over ground no steeper than `climb` and water no deeper than `wade`.
function walk(sq, from, climb, wade) { const ok = c => sq[c].slope <= climb && sq[c].deep <= wade, d = new Array(2400).fill(Infinity), open = [cellAt(from)];d[cellAt(from)] = 0;
 for (let k = 0; k < open.length; k++) { const c = open[k], x = c % 60, y = (c - x) / 60;for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) { const X = x + i, Y = y + j, z = Y * 60 + X;if (X < 0 || Y < 0 || X > 59 || Y > 39 || !ok(z) || i && j && !(ok(y * 60 + X) && ok(Y * 60 + x))) continue;const n = d[c] + 50 * hyp(i, j);if (n < d[z] - 1e-6) { d[z] = n; open.push(z); } } }
 return d; }

// ---------- without land, landing craft and assist ----------
// The whole course of a battle, second by second (positions to 0.1 mm).
const f4 = v => typeof v === 'number' ? +v.toFixed(4) : Array.isArray(v) ? v.map(f4) : v;
const state = b => JSON.stringify([b.time, b.holdT, b.result && [b.result.winner, b.result.reason], b.log.map(l => l.text.replaceAll('新共和国', '反乱同盟')/* 2026-12-27 the faction's name of that time, which the log lines carry */), b.sides.map(s => [s.lz, s.sorties, s.air.used, s.air.lost, s.vis.size, s.lost]), b.map.objectives.map(o => [o.owner, f4(o.prog)]), b.units.map(u => [u.id, u.n, u.pending, f4(u.hp), f4(u.pos), f4(u.heading), u.order.type, f4(u.cd), f4(u.sup), u.kills, u.landed])]);
const foes = [...inf(3, '守備'), veh('aat', 2), veh('atst', 1), {kind: 'fort', name: '陣地', obj: 1}];
const plans = {
 landed: s => ({seed: s, planet: {kind: 2}, sides: [{faction: 'empire', ai: true, role: 'attack', forces: [...inf(5), veh('atat', 2), veh('atst', 3)], lift: null, air: {sorties: 2}}, {faction: 'cis', ai: true, role: 'defend', forces: foes}]}),
 lift: s => ({seed: s, planet: {kind: 6}, sides: [{faction: 'rebel', ai: true, role: 'attack', forces: inf(6), lift: {troops: 300, size: 3, boxes: [[7.3, 20, 22.5]]}, air: {sorties: 1}}, {faction: 'empire', ai: true, role: 'defend', forces: foes}]}),
 byHand: s => ({seed: s, planet: {kind: 8}, sides: [{faction: 'empire', role: 'attack', forces: [...inf(4), veh('atat', 1)], lift: null}, {faction: 'rebel', ai: true, role: 'defend', forces: foes.slice(0, 5)}]})
};
// Taken from js/core.js as it was before this work (origin/main 332daa7d) with this very test: KS_TEST_ROOT=<that tree> node --test tests/ground-land-2026-12-26.cjs.
// 2026-12-27 (docs/dual-use-guns-2026-12-27.md) The six with aircraft over them taken anew: they are fired at on their way in by every gun that bears, and no longer have one chance in the last second. The three without are what they were.
// 2026-12-30 (docs/ground-fire-order-2026-12-30.md) All nine taken anew: what is fired in one second is fired at one time, and guns keep the part of a second their charge did not need. The same side wins each, within 74 s of when it did.
// 2026-12-31 (docs/craft-hull-hits-2026-12-31.md) Two of the landings taken anew: a hull takes as many hits as in the fleet battle, no longer three of any gun. The same side wins each.
const BEFORE = {
 landed3: '1327 0 annihilation a6525e72f7b23278 0.146643132', landed11: '2744 0 annihilation 971fbbbb6a1864d5 0.84387245', landed24: '2023 0 annihilation 7270bda5b3cec151 0.799894996',
 lift3: '1600 0 annihilation 03126c55d1de146a 0.673332012', lift11: '2206 0 annihilation 236a89377792d6fe 0.249739254', lift24: '2165 0 annihilation e8bae6a3ac062890 0.559580758',
 byHand3: '2132 0 annihilation e0048d0612dbf995 0.862817896', byHand11: '2555 0 annihilation d4e425e6a2351e6d 0.093521566', byHand24: '2121 0 annihilation 25cd1e1367e191d8 0.816125055'
};
test('without land, landing craft and assist a battle is what it was, second by second', () => {
 const out = {};
 for (const [name, plan] of Object.entries(plans)) for (const seed of [3, 11, 24]) {
  const b = battle(plan(seed)), h = crypto.createHash('sha1');h.update(Buffer.from(b.map.t));G.start(b);
  if (name === 'byHand') { const mine = b.units.filter(u => u.side === 0).map(u => u.id);G.order(b, mine, {type: 'capture', obj: 0});G.order(b, [mine[0]], {type: 'move', to: [1400, 1300]});G.order(b, [mine[4]], {type: 'attack', target: b.units.find(u => u.side === 1).id}); }
  while (!b.result && b.time < 3700) { G.step(b, 1);h.update(state(b)); }
  out[name + seed] = [b.time, b.result.winner, b.result.reason, h.digest('hex').slice(0, 16), +b.rand().toFixed(9)].join(' ');
 }
 if (process.env.KS_PRINT) console.log(JSON.stringify(out, null, 1));
 assert.deepEqual(out, BEFORE);
});

// ---------- the land ----------
test('the battle takes its ground from the land: heights, water, and places one can walk to', () => {
 for (const kind of Object.keys(SPOTS).map(Number)) {
  const land = landOf(kind), sq = squares(land);land.calls = 0;
  for (const seed of [5, 6]) {
   const b = battle({seed, planet: {kind}, land, sides: [{faction: 'empire', role: 'attack', forces: inf(1)}, {faction: 'cis', role: 'defend', forces: foes}]}), m = b.map, name = `${kind}/${seed}`;
   assert.equal(m.land, true);assert.equal(land.calls, 2501 * (seed - 4), 'the heights are asked for once, every 50 m');
   for (const [x, y] of [[0, 0], [700, 450], [2950, 1950]]) assert.ok(Math.abs(m.height(x, y) - land.at(x, y)[0]) < .01);land.calls = 2501 * (seed - 4);
   assert.ok(Math.abs(m.height(725, 425) - [[700, 400], [750, 400], [700, 450], [750, 450]].reduce((n, p) => n + m.height(...p) / 4, 0)) < .01, 'and run straight between');
   const wet = sq.findIndex(q => q.deep > 1.2);if (wet >= 0) { const k = [0, 1, 60, 61].map(d => wet + d);assert.ok(Array.from(m.t).includes(3), 'deep water is on the map: ' + k); }else assert.ok(!Array.from(m.t).includes(3));
   for (let c = 0; c < 2400; c++) if (sq[c].deep > 0) { const x = (c % 60) * 50, y = Math.floor(c / 60) * 50, q = [[0, 0], [50, 0], [0, 50], [50, 50]].map(d => [x + d[0], y + d[1]]).find(p => land.at(...p)[1] != null);assert.ok(m.water(...q) > m.height(...q), 'the level of the water');break; }land.calls = 2501 * (seed - 4);
   assert.equal(m.water(m.lz[0], m.lz[1]), null);const far = walk(sq, m.lz, 17, 1), top = Math.max(...m.objectives.map(o => o.pos[1]));assert.ok(m.lz[1] >= 1600 && top < 1600, 'the zone lies south of the objectives');
   for (const [k, o] of m.objectives.entries()) { const q = sq[cellAt(o.pos)], d = far[cellAt(o.pos)];assert.ok(q.slope <= 10 && !(q.deep > 0), `${name}: objective ${k} on level dry ground`);assert.ok(d < 3500, `${name}: objective ${k} can be walked to: ${d}`);if (!k && !m.poor) assert.ok(d > 450 && d < 1050, `${name}: the first within a quarter of an hour's walk: ${d}`); }
   for (const u of b.units) { const q = sq[cellAt(u.pos)];assert.ok(q.slope <= (u.prof?.climb ?? 35) && q.deep <= (u.prof?.wade ?? 1) || u.kind === 'fort', name + ': ' + u.id + ' stands where it can'); }
   const again = battle({seed, planet: {kind}, land, sides: [{faction: 'empire', role: 'attack', forces: inf(1)}, {faction: 'cis', role: 'defend', forces: foes}]});land.calls = 2501 * (seed - 4);assert.deepEqual(plain(again.map.objectives), plain(m.objectives));assert.deepEqual(plain(again.units.map(u => u.pos)), plain(b.units.map(u => u.pos)));
  }
 }
 const none = G.createBattle({seed: 1, sides: [{role: 'attack', forces: inf(1)}, {role: 'defend', forces: inf(1)}]}).map;assert.equal(none.land, false);assert.equal(none.height(900, 900), 0);assert.equal(none.water(900, 900), null);
 const wood = G.createBattle({seed: 1, land: {...flat, cover: (x, y) => x < 500 ? 1 : 0}, sides: [{role: 'attack', forces: inf(1)}, {role: 'defend', forces: inf(1)}]}).map;assert.ok(Array.from(wood.t).every((t, i) => t === (i % 30 < 5 ? 1 : 0)), 'woods where the land says so');
 for (const at of [() => [-120, 0], () => null, (x, y) => [((x / 50 + y / 50) % 2) * 300, null]]) { const b = battle({seed: 2, land: {at}, sides: [{faction: 'empire', ai: true, role: 'attack', forces: inf(2), lift: {craft: [SHUTTLE]}}, {faction: 'cis', ai: true, role: 'defend', forces: foes}]});G.start(b);for (let i = 0; i < 200; i++) G.step(b, 1);assert.equal(b.map.poor, at() !== null, 'a sea and a field of spikes are poor ground, and no reason to fail');assert.ok(b.map.objectives.every(o => o.pos.every(Number.isFinite))); }
});
test('what stands between two units hides them, and a tall walker looks over it', () => {
 const ridge = {at: (x, y) => [y === 1000 ? 12 : 0, null], cover: () => 0}, b = battle({seed: 1, land: ridge, sides: [{role: 'attack', forces: inf(1), lift: null}, {role: 'defend', forces: inf(1)}]});
 assert.equal(G.los(b, [1500, 1300], [1500, 700], 2, 2), false);assert.equal(G.los(b, [1500, 1300], [1500, 700], 22, 22), true);assert.equal(G.los(b, [1500, 1300], [1500, 1100], 2, 2), true);assert.equal(G.los(b, [1500, 700], [1500, 1300], 2, 2), false, 'the same both ways');
 const woods = battle({seed: 1, land: {at: () => [0, null], cover: (x, y) => y > 800 && y < 1200 ? 1 : 0}, sides: [{role: 'attack', forces: inf(1), lift: null}, {role: 'defend', forces: inf(1)}]});
 assert.equal(G.los(woods, [1500, 1350], [1500, 650], 2, 2), false, '300 m of woods');assert.equal(G.los(woods, [1500, 1150], [1500, 1350], 2, 2), true, 'out of its edge');
});
test('no unit goes where it cannot, a vehicle turns at its own rate and goes the way it faces, and the stronger side wins', () => {
 let won = 0;
 for (const kind of Object.keys(SPOTS).map(Number)) {
  const land = landOf(kind), sq = squares(land), b = battle({seed: kind * 7, planet: {kind}, land, sides: [{faction: 'empire', ai: true, role: 'attack', forces: [...inf(4), veh('atat', 4), veh('atst', 4), veh('atst', 4)], lift: {craft: [BARGE, SHUTTLE]}}, {faction: 'cis', ai: true, role: 'defend', forces: [...foes, ...inf(3, '予備')]}]}), was = new Map(), all = b.units.filter(u => u.side === 0).reduce((n, u) => n + u.n0, 0);let walked = 0, shots = 0;G.start(b);
  while (!b.result) {
   G.step(b, 1);
   // 2026-12-26 (user「航空機の編隊をまとめるのと同じ仕組みが車両、ウォーカーの小隊に使えないか」, docs/ground-platoon-2026-12-26.md): the vehicles of a platoon go each by itself (u.line), so it is each of them that is held to this,
   // and no longer the platoon's own place (u.pos), which moves to the vehicle that is left when only one is.
   for (const u of b.units) {
    if (!u.landed || !(u.n > 0)) continue;
    if (u.kind !== 'veh') { const q = sq[cellAt(u.pos)];if (u.kind !== 'fort') assert.ok(q.slope <= 35 + 1e-6 && q.deep <= 1 + 1e-6, `${kind}: ${u.id} at ${b.time} s on ${q.slope.toFixed(1)} degrees, ${q.deep.toFixed(1)} m of water`);continue; }
    assert.equal(u.line.length, u.n);
    for (const car of u.line) {
     const q = sq[cellAt([car.x, car.y])], p = was.get(car.id);assert.ok(q.slope <= u.prof.climb + 1e-6 && q.deep <= u.prof.wade + 1e-6, `${kind}: ${car.id} ${u.key} at ${b.time} s on ${q.slope.toFixed(1)} degrees, ${q.deep.toFixed(1)} m of water`);
     if (p) { const d = hyp(car.x - p[0], car.y - p[1]), turn = Math.abs(Math.atan2(Math.sin(car.h - p[2]), Math.cos(car.h - p[2]))) / RAD, way = Math.atan2(car.y - p[1], car.x - p[0]) - car.h;assert.ok(d <= u.prof.speedMs * 1.001, 'no faster than it walks');assert.ok(turn <= u.prof.turn * 1.001, `${u.key} turned ${turn}`);if (d > .3) { walked++;assert.ok(Math.cos(way) > .4, `${kind}: ${u.key} goes ${way / RAD} degrees off its heading`); } }
     was.set(car.id, [car.x, car.y, car.h]);
    }
   }
   for (const f of b.fx) if (f.t === b.time && f.k !== 'air' && f.k !== 'y'/* 2026-12-27 at what flies: it has no unit there */) { shots++;const u = b.units.find(x => x.id === f.u), v = b.units.find(x => x.id === f.v);assert.ok(u && v && u.side === f.side && v.side !== f.side && f.n > 0 && typeof f.hit === 'boolean' && Number.isInteger(f.w) && f.w >= -2, JSON.stringify(f)); }
   for (const f of b.falls) assert.ok(['veh', 'inf', 'fort', 'lander'].includes(f.k) && f.n > 0 && f.pos.length === 2 && f.from.length === 2 && b.time - f.t <= 30);
  }
  const lost = b.sides[0].lost;assert.equal(b.units.filter(u => u.side === 0).reduce((n, u) => n + u.n + u.pending, 0) + lost.troops + Object.values(lost.vehicles).reduce((n, v) => n + v, 0), all, 'nobody is lost sight of');assert.ok(walked > 200 && shots > 100);if (b.result.winner === 0) won++;assert.ok(b.time <= 3600);
 }
 assert.ok(won >= 4, 'won on ' + won + ' of 5 kinds of land');
 // The same force of men alone against far more of them loses.
 const b = battle({seed: 4, planet: {kind: 4}, land: landOf(4), sides: [{faction: 'empire', ai: true, role: 'attack', forces: inf(2), lift: {craft: [SHUTTLE]}}, {faction: 'cis', ai: true, role: 'defend', forces: [...foes, ...inf(5, '予備')]}]});G.autoResolve(b);assert.equal(b.result.winner, 1);
});

// ---------- the landing ----------
test('a landing by the clock: in sight, down, the ramp, men and vehicles out one after another, off again, and back for more', () => {
 const b = battle({seed: 3, land: flat, sides: [{faction: 'empire', role: 'attack', forces: [...inf(4), veh('atat', 2), veh('atst', 2)], lift: {craft: [{...BARGE, n: 2, ref: 'x', src: {unit: 'u', lander: 0}}]}}, {faction: 'cis', role: 'defend', forces: [{kind: 'inf', name: '守備', troops: 10}]}]}, {atat: {weapons: []}, atst: {weapons: []}}), S = b.sides[0], seen = new Map(), out = new Map();
 assert.ok(b.units.filter(u => u.side === 0).every(u => !u.landed && u.n === 0 && u.pending === u.n0));assert.equal(S.stranded.length, 0);G.start(b);
 while (!b.result && b.time < 1600 && b.units.some(u => u.side === 0 && u.pending > 0)) {
  G.step(b, 1);
  for (const L of b.landers) { if (!seen.has(L.id)) seen.set(L.id, plain(L));assert.ok(b.time <= L.t4 + 6); }
  for (const u of b.units) if (u.side === 0) { const n = out.get(u.id) || 0;assert.ok(u.n >= n, 'they come out, none goes back');if (u.n > n && !n) { const L = [...seen.values()].find(L => b.time >= L.t2 && b.time <= L.t3 + 1 && L.cargo.some(c => c.u === u.id) && hyp(L.at[0] + Math.cos(L.heading) * (L.dims[0] / 2 + 6) - u.pos[0], L.at[1] + Math.sin(L.heading) * (L.dims[0] / 2 + 6) - u.pos[1]) < (u.key === 'atst' ? 25 : 5)/* 2026-12-26 beside the AT-AT before it, which has not walked its own length yet: no two bodies in one place (docs/ground-platoon-2026-12-26.md) */);assert.ok(L, 'at the foot of a ramp that is down'); }out.set(u.id, u.n); }
 }
 const list = [...seen.values()];assert.ok(list.length >= 4, 'two craft fly more than once: ' + list.length);assert.ok(b.units.every(u => !(u.pending > 0)));
 for (const L of list) { const c = Object.fromEntries(L.cargo.map(q => [b.units.find(u => u.id === q.u).key || 'inf', q.m]));assert.equal(L.side, 0);assert.equal(L.key, 'c9979');assert.equal(L.ref, 'x');assert.equal(L.lost, null);assert.ok(Math.abs(L.t1 - L.t0 - 40) < 1e-9 && Math.abs(L.t2 - L.t1 - 8) < 1e-9 && Math.abs(L.t4 - L.t3 - 30) < 1e-9);assert.ok((c.atat || 0) <= 1 && L.cargo.filter(q => !b.units.find(u => u.id === q.u).key).reduce((n, q) => n + q.m, 0) <= 100 + 40 * (c.atat || 0), 'no more than its deck, its seats and those of the AT-AT hold');
  assert.ok(Math.sin(L.heading) < 0, 'its bow to the enemy');assert.ok(L.at[1] >= 1600 && Math.abs(L.at[0] - S.lz) <= 350); }
 const [a, z] = list;assert.ok(hyp(a.at[0] - z.at[0], a.at[1] - z.at[1]) > hyp(34, 20), 'room between them');const men = q => q.cargo.reduce((n, c) => n + (b.units.find(u => u.id === c.u).key ? 0 : Math.ceil(c.m / 4)), 0);assert.ok(a.t3 - a.t2 >= men(a), 'four men a second');
 const third = list[2], free = Math.min(a.t3, z.t3);assert.ok(third.t1 >= free + 2 * 150 + 60 && third.t1 < Math.max(a.t3, z.t3) + 2 * 150 + 60 + 200, 'up and down again, loading, and a minute');
 assert.ok(b.log.some(l => l.text.includes('第1波が着地')) && b.log.some(l => l.text.includes('第2波が着地')));
});
test('craft land on level dry ground only, and what none of them can carry stays with the ships', () => {
 for (const kind of [2, 6, 8]) { const land = landOf(kind), sq = squares(land), b = battle({seed: 9, planet: {kind}, land, sides: [{faction: 'empire', role: 'attack', forces: [...inf(6), veh('atat', 4)], lift: {craft: [BARGE, SHUTTLE]}}, {faction: 'cis', role: 'defend', forces: [{kind: 'inf', name: '守備', troops: 10}]}]}), got = new Map();G.start(b);for (let i = 0; i < 120; i++) { G.step(b, 1);for (const L of b.landers) got.set(L.id, L); }
  assert.ok(got.size >= 7);for (const L of got.values()) for (const [p, q] of [[0, 0], [-.5, -.5], [.5, -.5], [-.5, .5], [.5, .5]]) { const c = Math.cos(L.heading), s = Math.sin(L.heading), x = L.at[0] + p * L.dims[0] * c - q * L.dims[1] * s, y = L.at[1] + p * L.dims[0] * s + q * L.dims[1] * c, g = sq[cellAt([x, y])];assert.ok(g.slope <= (b.map.poor ? 17 : 10) && !(g.deep > 0), `${kind}: ${g.slope}`); }
  const all = [...got.values()];for (const p of all) for (const q of all) if (p !== q && p.t0 < q.t4 && q.t0 < p.t4) assert.ok(hyp(p.at[0] - q.at[0], p.at[1] - q.at[1]) >= (hyp(p.dims[0], p.dims[1]) + hyp(q.dims[0], q.dims[1])) / 2); }
 const b = battle({seed: 3, land: flat, sides: [{faction: 'empire', role: 'attack', forces: [...inf(1), veh('atat', 1), veh('atst', 1)], lift: {craft: [SHUTTLE]}}, {faction: 'cis', role: 'defend', forces: inf(1)}]});assert.deepEqual(plain(b.sides[0].stranded.map(s => [s.key, s.n])), [['atat', 1]]);assert.deepEqual(plain(b.units.filter(u => u.side === 0).map(u => u.key || 'inf')), ['inf', 'atst']);
});
test('anti-air may bring a craft down, with everybody still aboard; one or two guns seldom do', () => {
 const run = (kt, seed) => { const b = battle({seed, land: flat, sides: [{faction: 'empire', role: 'attack', forces: [...inf(4), veh('atst', 2)], lift: {craft: [{...SHUTTLE, n: 5}]}}, {faction: 'cis', role: 'defend', forces: [veh('aat', 2), ...inf(1, '守備')]}]}, {aat: {weapons: [skyGun(kt)]}});G.start(b);let fell = null;while (!b.result && b.time < 900) { G.step(b, 1);fell ||= b.falls.find(f => f.k === 'lander'); }return {b, fell}; };
 const {b, fell} = run(1e11, 1), S = b.sides[0];assert.ok(fell && fell.n === 1 && fell.pos.length === 2);assert.equal(S.lift.craft.filter(c => c.lost != null).length, 5);assert.equal(S.lost.troops, 576 - b.units.filter(u => u.side === 0 && u.kind === 'inf').reduce((n, u) => n + u.n + u.pending, 0));assert.ok(b.result && b.result.winner === 1 && b.result.sides[0].landersLost === 5, 'without craft nobody else comes');assert.ok(b.log.some(l => l.text.includes('撃墜された')));
 let lost = 0;for (let s = 1; s <= 12; s++) lost += run(118, s).b.sides[0].lift.craft.filter(c => c.lost != null).length;assert.ok(lost <= 6, `of 60 craft on some 150 flights ${lost} were lost to two tanks`);
});

// ---------- who leads ----------
test('assist: the AI leads what the player has not ordered; an order stands until it is given back', () => {
 const b = battle({seed: 6, land: flat, sides: [{faction: 'empire', assist: true, role: 'attack', forces: [...inf(3), veh('atst', 2)], lift: null, air: {sorties: 3}}, {faction: 'cis', ai: true, role: 'defend', forces: inf(3, '守備')}]}), S = b.sides[0], [u, v, w] = b.units;assert.equal(S.ai, false);assert.equal(S.assist, true);G.start(b);
 const to = [u.pos[0] - 120, u.pos[1]];assert.equal(G.order(b, [u.id], {type: 'move', to}), 1);assert.equal(u.byHand, true);for (let i = 0; i < 200/* 2026-12-30 they walk (it was 120) */; i++) G.step(b, 1);assert.equal(u.order.type, 'hold', 'there, it stays');assert.ok(u.byHand && hyp(u.pos[0] - to[0], u.pos[1] - to[1]) < 20);assert.ok(['capture', 'attack'].includes(v.order.type) && !v.byHand && v.pos[1] < 1700, 'the others go on by themselves');assert.equal(S.air.used, 0, 'the air strikes are the player\'s');
 assert.equal(G.order(b, [u.id], {type: 'auto'}), 1);assert.equal(u.byHand, false);G.step(b, 1);assert.notEqual(u.order.type, 'hold');
 const t = b.units.find(x => x.side === 1);G.order(b, [w.id], {type: 'attack', target: t.id});assert.ok(w.byHand);t.n = 0;G.step(b, 2);assert.equal(w.byHand, false, 'its target is gone: back to the AI');
 assert.equal(G.command(b, 0, 'hand'), true);assert.equal(S.ai || S.assist, false);for (const x of b.units) if (x.side === 0) x.order = {type: 'hold'};G.step(b, 20);assert.ok(b.units.every(x => x.side || x.order.type === 'hold'), 'nobody but the player');assert.equal(G.order(b, [v.id], {type: 'auto'}), 0);
 G.order(b, [v.id], {type: 'hold'});G.command(b, 0, 'assist');G.step(b, 2);assert.equal(v.order.type, 'hold');assert.notEqual(u.order.type, 'hold');G.command(b, 0, 'ai');assert.ok(S.ai && !v.byHand);G.step(b, 2);assert.notEqual(v.order.type, 'hold');assert.equal(G.command(b, 0, 'x'), false);assert.equal(G.command(b, 5, 'ai'), false);
 // An order into a place the unit cannot be ends at the nearest one it can.
 const wet = {at: (x, y) => [y < 1000 ? -9 : 5, y < 1000 ? 0 : null]}, c = battle({seed: 6, land: wet, sides: [{faction: 'empire', role: 'attack', forces: inf(1), lift: null}, {faction: 'cis', role: 'defend', forces: inf(1)}]});c.units[1].P = {...c.units[1].P, range: 1};G.order(c, [c.units[0].id], {type: 'move', to: [1500, 400]});assert.ok(c.units[0].order.to[1] >= 1000);G.start(c);for (let i = 0; i < 60; i++) G.step(c, 1);assert.ok(c.units[0].pos[1] < 1800 && c.units[0].pos[1] >= 1000);
});

// ---------- the fleet battle ----------
const ven = D.venator, designs = [{key: 'venator', name: 'V', faction: 'republic', p: C.emptyDesignProfile(C.referenceSpeedProfile(ven.p, 'venator')), info: ven.info}];
function world(ship, seed = 13) {
 const fleet = (id, name, s) => ({ctgs: [{id, name, tgs: [{id: id + 't', name, ships: [{design: 'venator', name, ...s}]}]}]}), w = R.createWorld({mode: 'test', sensors: false, region: 'kuat', seed, designs, sides: [{faction: 'republic', ai: false}, {faction: 'cis', ai: true}], fleets: [fleet('a', 'A', ship), fleet('b', 'B', {})]});
 const g = [...w.groups.values()].find(g => g.side === 0), sys = w.sector.systems.find(s => s.pop === 1 && s.planet?.kind !== 3), own = w.units.get(g.units[0]), foe = [...w.units.values()].find(u => u.side === 1);g.sys = own.sys = sys.id;for (const q of w.squads.values()) if (q.side === 0) q.sys = sys.id;return {w, g, sys, own, foe};
}
const regiment = n => { const r = R.makeRegiment('republic', 'R');r.battalions = r.battalions.slice(0, n);return r; };
test('after a won fleet battle the landing goes on: flown on the land, step by step for the page, ended at once when asked, its losses written back', () => {
 const is = (key, old) => R.craftKeyNow(key) === R.craftKeyNow(old)/* 2026-12-28 expectation changed (user「設計のないLAAT/iはあるものに統合して」「4つもまとめて」, docs/table-craft-to-designs-2026-12-28.md): the squadrons fly by the designs' keys (was: the types' own) */;
 const reg = regiment(1), {w, g, sys, own, foe} = world({ground: [reg], air: [{craft: 'laat', n: 20}], landers: [{craft: 'laatc', n: 4}]}), had = R.regimentTotals(reg);foe.sys = sys.id;assert.equal(G.landingCheck(w, g.id).why, 'enemy');
 w.result = {winner: 1, time: 1, reason: 'break'};assert.equal(G.landingCheck(w, g.id).why, 'enemy', 'not for the beaten side');w.result = {winner: 0, time: 1, reason: 'break'};const c = G.landingCheck(w, g.id);assert.ok(c.ok, c.why);assert.equal(c.troops, had.troops);assert.ok(c.vehicles > 0);
 let asked = null;R.groundHooks.land = (W, s, seed) => { asked = [W === w, s, Number.isFinite(seed)];return {kind: 4, land: flat}; };
 const L = G.orderLanding(w, g.id, {live: true, assist: true}).landing;R.groundHooks.land = null;assert.deepEqual(asked, [true, sys.id, true]);const b = L.b, craft = b.sides[0].lift.craft;assert.ok(L.live && !L.done && b.map.land && b.sides[0].assist && !b.sides[0].ai && b.sides[1].ai);
 assert.equal(craft.length, 24);assert.deepEqual(plain(craft[0].dims), plain(R.CRAFT.laat.dims)/* 2026-12-28 expectation changed (user「設計のないLAAT/iはあるものに統合して」「4つもまとめて」, docs/table-craft-to-designs-2026-12-28.md): the LAAT/i is its design now; was the box of the type */);assert.equal(craft[0].troops, C.craftLift('laat').troops);assert.ok(craft.every(q => q.src.unit === own.id && q.descent > 0));const sq = [...w.squads.values()].find(q => q.side === 0 && is(q.craft, 'laat'));assert.equal(sq.landing, L.id, 'they do not fly sorties meanwhile');
 G.landingTick(w, Infinity);assert.equal(b.time, 0, 'the end of the fleet battle does not fight it out');/* 2026-12-28 (user「実際にそこに射撃して」, docs/orbital-bombardment-2026-12-28.md) the ship that fires for them has to be at its place over the field first */for (let i = 0; i < 300; i++) { onPost(w);G.landingTick(w, .2); }assert.ok(Math.abs(b.time - 60) <= 1 && b.landers.length > 3 && !L.done, 'the page goes on with it: ' + b.time);assert.equal(G.landingCheck(w, g.id).why, 'busy');
 // One gunship and one carrier shot down on the way.
 craft.find(q => is(q.key, 'laat')).lost = craft.find(q => is(q.key, 'laatc')).lost = b.time;const n = sq.n, r = G.landingEnd(w, L);assert.ok(L.done && r === b.result);const gone = k => craft.filter(q => is(q.key, k) && q.lost != null).length;
 assert.equal(sq.n, n - gone('laat'));assert.equal(R.squadSlots(sq).length, sq.n);assert.equal(own.landers[0].n, 4 - gone('laatc'));assert.equal('landing' in sq, false);assert.equal(had.troops - R.regimentTotals(reg).troops, r.sides[0].troopsLost);assert.equal(r.sides[0].landersLost, gone('laat') + gone('laatc'));if (r.winner === 0) assert.equal(sys.held, 0);assert.ok(w.events.some(e => e.landing && e.sys === sys.id));assert.equal(G.landingEnd(w, L), r, 'ended once');
});
test('a landing nobody watches is fought out with the fleet battle, as before; vehicles alone can land; the reasons are the right ones', () => {
 const {w, g} = world({ground: [regiment(1)], air: [{craft: 'laat', n: 20}]}), L = G.orderLanding(w, g.id).landing;assert.ok(!L.live && !L.b.map.land && !L.b.sides[0].lift.craft && L.b.sides[0].ai);G.landingTick(w, 30);assert.ok(L.b.time >= 28);w.result = {winner: 0, time: 1, reason: 'break'};G.landingTick(w, Infinity);assert.ok(L.done && L.b.result);
 const late = world({ground: [regiment(1)], air: [{craft: 'laat', n: 20}]});late.w.result = {winner: 0, time: 1, reason: 'break'};const done = G.orderLanding(late.w, late.g.id, {kind: 4, land: flat});assert.ok(done.ok && done.landing.done && done.landing.b.result, 'ordered after the end and not live: fought out at once');
 const tanks = () => { const r = regiment(1);for (const x of r.battalions) for (const c of x.companies) c.troops = 0;return r; }, only = world({ground: [tanks()], landers: [{craft: 'laatc', n: 4}]}), c = G.landingCheck(only.w, only.g.id);assert.ok(c.ok, 'vehicles alone: ' + c.why);assert.equal(c.troops, 0);const V = G.orderLanding(only.w, only.g.id, {land: flat, live: true}).landing;assert.ok(V.b.units.filter(u => u.side === 0).every(u => u.kind === 'veh'));G.landingEnd(only.w, V);assert.ok(V.b.sides[0].waves > 0);
 const why = ship => { const q = world(ship);return G.landingCheck(q.w, q.g.id).why; };assert.equal(why({ground: [regiment(1)]}), 'lift', 'no landing craft');assert.equal(why({ground: [tanks()], air: [{craft: 'lambda', n: 4}]}), 'hold', 'none that takes a vehicle');assert.equal(why({air: [{craft: 'laat', n: 4}]}), 'troops');for (const k of ['lift', 'hold', 'troops']) assert.ok(G.LANDING_WHY[k]);
});
test('the way down is by the craft\'s own engine and the air; a type without one takes four minutes', () => {
 /* 2026-12-28 expectation changed (user「設計のないLAAT/iはあるものに統合して」「4つもまとめて」, docs/table-craft-to-designs-2026-12-28.md): the LAAT/i comes down as its design flies; the C-9979 is the type without an engine of its own here (was: laat, 240 s) */assert.equal(G.craftDescent('c9979'), 240);const own = Object.values(R.exampleCraftKeys).filter(k => R.CRAFT[k] && !R.craftPowerOf(R.CRAFT[k]).estimated);assert.ok(own.length > 0);for (const k of own) { const t = G.craftDescent(k);assert.ok(t > 60 && t < 600, `${k}: ${t} s`); }
 const list = G.liftCraft([['laat', 3], ['no such craft', 2], ['sentinel', 0]]);assert.equal(list.length, 1);assert.deepEqual([list[0].key, list[0].n, list[0].descent, list[0].ref], ['laat', 3, G.craftDescent('laat'), 'laat_i_gunship']/* was 240 and null: a type without a design */);
 const cfg = G.drillConfig({seed: 5, land: flat, craft: [['laat', 6], ['barge', 1]]});assert.equal(cfg.land, flat);assert.equal(cfg.sides[0].lift.craft.length, 2);assert.equal('land' in G.drillConfig({seed: 5}), false);const big = G.createBattle(G.drillConfig({seed: 5, land: flat, faction: 'empire', extra: {atat: 3}}));assert.equal(big.sides[0].stranded.length, 0, 'an exercise on real land brings craft for all it lands');assert.ok(big.sides[0].lift.craft.length < 45, String(big.sides[0].lift.craft.length))/* 2026-12-30 expectation changed (user「ATATはシータ級を使えばいい」): 42, four Theta barges with an AT-AT each, two Zetas for the rest, 36 shuttles for the men; was < 40, 39 */;const b = G.createBattle(cfg);for (const s of b.sides) s.ai = true;G.start(b);for (let i = 0; i < 90; i++) G.step(b, 1);assert.ok(b.units.some(u => u.side === 0 && u.n > 0));
 // What the log and the page say of it is known in English.
 for (const f of ['js/lang-en.js', 'js/i18n.js']) vm.runInContext(fs.readFileSync(path.join(root, f), 'utf8'), context, {filename: f});const I = vm.runInContext('globalThis.KSI18n', context);for (const t of ['銀河帝国：揚陸艇が対空砲火で撃墜された', '銀河帝国：揚陸艇 第2波が着地', ...Object.values(G.LANDING_WHY)]) assert.doesNotMatch(I.t(t), /[぀-ヿ㐀-鿿]/, t);
});

// 2026-12-26 (physics review) a craft with a hold and no deck for men: they ride in the vehicles' seats. Those who find none stay aboard the ship and do not count as still to come, so the battle ends.
test('men without a deck of their own come down in the seats of the vehicles, the others stay aboard and nobody waits for them', () => {
 const run = (inf0, vehs, craft, seed = 3) => { const b = G.createBattle({seed, planet: {kind: 2}, land: flat, sides: [{faction: 'empire', ai: true, role: 'attack', forces: [...inf(inf0), ...vehs], lift: {craft: G.liftCraft(craft)}}, {faction: 'cis', ai: true, role: 'defend', forces: foes}]});return b; };
 const own = (b, k) => b.units.filter(u => u.side === 0 && u.kind === k), sum = (l, f) => l.reduce((n, u) => n + f(u), 0), seats = G.vehicleProfile('atat').seats ?? G.vehicleProfile('atat').troops;
 assert.ok(G.liftCraft([['barge', 1]])[0].troops === 0 && seats > 0 && seats < 144, 'the case itself');
 const a = run(1, [veh('atat', 1)], [['barge', 1]]);assert.equal(sum(own(a, 'inf'), u => u.back || 0), 144 - seats);assert.equal(a.sides[0].stranded.length, 0);
 const c = run(3, [veh('atat', 2)], [['barge', 1]]);assert.deepEqual([own(c, 'inf').length, sum(own(c, 'inf'), u => u.pending - (u.back || 0)), c.sides[0].stranded.reduce((n, s) => n + s.troops, 0)], [1, 2 * seats, 288]);
 // more kinds of vehicles than companies: their seats are used as well
 const d = run(1, [veh('atat', 1), veh('atat', 1), veh('atat', 1)], [['barge', 3]]);G.start(d);for (let i = 0; i < 5; i++) G.step(d, 1);assert.equal(sum(own(d, 'inf'), u => u.aboard || 0), Math.min(144, 3 * seats));
 for (const b of [a, c, d]) { G.start(b);for (let i = 0; i < 3700 && !b.result; i++) G.step(b, 1);assert.ok(b.result);assert.notEqual(b.result.reason, 'time', 'it ends when those who came are beaten, or have won');assert.equal(sum(own(b, 'inf'), u => u.pending - (u.back || 0)), 0); }
});

test('those without a seat count once when room comes for them: not again for the part of a company that came down elsewhere, not at all when they went down with their ship', () => {
 const src = ci => ({tag: 's1', ri: 0, bi: 0, ci}), mk = craft => G.createBattle({seed: 3, planet: {kind: 2}, land: flat, sides: [{faction: 'empire', ai: false, role: 'attack', forces: [{...inf(1)[0], src: src(0)}, {...veh('atat', 2), src: src(1)}], lift: {craft: G.liftCraft(craft)}}, {faction: 'cis', ai: true, role: 'defend', forces: foes.filter(q => q.kind === 'inf')/* 2026-12-27 nobody who fires at craft: guns of vehicles and positions do now (docs/dual-use-guns-2026-12-27.md) */}]});
 const men = b => b.units.filter(u => u.side === 0 && u.kind === 'inf'), all = mk([['barge', 2], ['lambda', 10]]).sides[0].initial;
 const down = b => { G.start(b);let sent = false;for (let i = 0; i < 1500 && men(b).length < 2; i++) { G.step(b, 1);const u = men(b)[0];if (!sent && u.landed && u.n > 0) { sent = true;G.order(b, [u.id], {type: 'move', to: [u.pos[0] + 350, u.pos[1]]}); } }return b; };
 const a = down(mk([['barge', 1]])), off = all - a.sides[0].initial;assert.equal(men(a).length, 2, 'the second flight comes down away from the first');assert.ok(off > 0);
 G.reinforce(a, 0, {craft: G.liftCraft([['lambda', 10]]), forces: []});assert.equal(a.sides[0].initial, all);
 const c = down(mk([['barge', 1]]));G.shipGone(c, 0, 's1');G.reinforce(c, 0, {craft: G.liftCraft([['lambda', 10]]), forces: []});assert.equal(c.sides[0].initial, all - off);
});

test('guns and aircraft alone take no planet: a garrison broken from above is beaten only when somebody has come down', () => {
 const b = G.createBattle({seed: 4, planet: {kind: 2}, land: flat, sides: [{faction: 'empire', ai: true, role: 'attack', forces: inf(2), lift: {craft: G.liftCraft([['lambda', 6]])}}, {faction: 'cis', ai: true, role: 'defend', forces: foes}]});
 b.support = {side: 0, ships: [{id: 'a', name: 'A', guns: 10, sigma: 140, fall: 19}], busy: 0, strike: 0, cover: 0, craft: {}};G.start(b);for (let i = 0; i < 5; i++) G.step(b, 1);assert.ok(b.sides[0].hold > 60);
 for (const u of b.units) if (u.side === 1) u.n = 0;G.step(b, 1);assert.equal(b.result, null);assert.ok(b.sides[0].hold <= b.time + 41, 'nothing is left to fire at: the craft are sent down at once');
 for (let i = 0; i < 120 && !b.result; i++) G.step(b, 1);assert.deepEqual([b.result?.winner, b.result?.reason], [0, 'annihilation']);assert.ok(b.units.some(u => u.side === 0 && u.n > 0));
});
