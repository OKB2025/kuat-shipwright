// 2026-12-27 Asteroid fields (docs/asteroid-field-2026-12-27.md), against the user's decisions (docs/handoff-2026-11-15 §4, §5, §10, §11; docs/handoff-2026-11-18 C):
// the rocks stand in the way of fire; a turbolaser removes the rock it hits; a ship that runs into one is damaged as in a collision of ships; a craft is lost.
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
const root = path.resolve(process.env.KS_TEST_ROOT || path.join(__dirname, '..')), x = vm.createContext({console, performance});
for (const f of ['data/reference.js', 'data/imperial2.js', 'data/fleet.js', 'js/core.js']) vm.runInContext(fs.readFileSync(path.join(root, f), 'utf8'), x, {filename: f});
const {C, R, K, D} = vm.runInContext('({C:Core,R:Rts,K:Rocks,D:YardFleetData.designs})', x), plain = v => JSON.parse(JSON.stringify(v)), len = v => Math.hypot(...v), sub = (a, b) => a.map((v, i) => v - b[i]);

// Two fleets in one system, dist m apart; rocks: a scenario's choice, or a list of rocks [{pos, r}].
function battle({own = ['imperial'], foe = ['venator'], dist = 14000, seed = 5, rocks = null, ai = [false, false], air = [[], []]} = {}) {
  const keys = [...new Set([...own, ...foe])], w = R.createWorld({seed, region: 'kuat', convoyMode: false, designs: keys.map(k => plain(D[k])), ...(rocks && !Array.isArray(rocks) ? {rocks} : {}),
    sides: ['empire', 'republic'].map((faction, i) => ({faction, ai: ai[i], start: 0})), fleets: [own.map((design, i) => ({design, name: 'A' + i, air: air[0]})), foe.map((design, i) => ({design, name: 'B' + i, air: air[1]}))]});
  const us = [...w.units.values()], sys = us[0].sys, n = [0, 0], m = [own.length, foe.length];
  for (const u of us) { u.sys = sys; w.groups.get(u.group).sys = sys; const i = n[u.side]++; u.pos = [(u.side ? 1 : -1) * dist / 2, 0, (i - (m[u.side] - 1) / 2) * 3500]; u.yaw = u.side ? Math.PI : 0; u.velocity = [0, 0, 0]; u.warp = u.jump = null; u.shieldStow = 'open'; }
  for (const g of w.groups.values()) g.tf = null;
  if (Array.isArray(rocks)) { w.rockOpt = {where: 'all', density: 'standard'}; w._rocks = new Map([[sys, K.field({rocks})]]); } else delete w._rocks;
  return {w, sys, us, F: R.rocksOf(w, sys), a: us.find(u => u.side === 0), b: us.find(u => u.side === 1)};
}
const run = (w, s, f) => { for (let i = 0; i < s * 4; i++) { R.tick(w, .25); if (f?.() === false) break; } };

test('a battle has rocks only when its scenario asks for them', () => {
  const {w, F} = battle();
  assert.equal(F, null);
  assert.equal(w.rockOpt, undefined);
  assert.equal('rocks' in R.normalizeScenario({sides: [{}, {}]}), false);
  const sc = R.normalizeScenario({sides: [{}, {}], rocks: {where: 'all', density: 'dense', more: 1}});
  assert.deepEqual(plain(sc.rocks), {where: 'all', density: 'dense'});
  assert.deepEqual(plain(R.normalizeScenario(plain(sc)).rocks), plain(sc.rocks));
  assert.equal('rocks' in R.normalizeScenario({sides: [{}, {}], rocks: {where: 'moon'}}), false);
});

test('"recorded systems only" puts a field in the systems whose record has one, and in no other', () => {
  const w = battle({rocks: {where: 'belt', density: 'sparse'}}).w, systems = w.sector.systems, known = R.rockSystems(w.sector).map(s => s.id);
  for (const s of systems) assert.equal(!!R.rocksOf(w, s.id), known.includes(s.id), s.name);
  const all = R.createWorld({seed: 1, region: 'kuat', designs: [], rocks: {where: 'all'}});
  for (const s of all.sector.systems) assert.ok(R.rocksOf(all, s.id));
});

test('the field is the same for the same seed, lies in its ring, and leaves the ships and each other room', () => {
  const free = [{pos: [30000, 0, 0], r: 3000}], one = K.field({seed: 9, key: 'hoth', free}), two = K.field({seed: 9, key: 'hoth', free}), other = K.field({seed: 10, key: 'hoth', free});
  assert.deepEqual(one.list.map(k => [k.pos, k.r]), two.list.map(k => [k.pos, k.r]));
  assert.notDeepEqual(one.list.slice(0, 5).map(k => k.r), other.list.slice(0, 5).map(k => k.r));
  assert.ok(one.list.length > 1500 && one.list.length <= K.RULES.count.standard);
  for (const k of one.list) {
    assert.ok(Math.hypot(k.pos[0], k.pos[2]) <= K.RULES.R && Math.abs(k.pos[1]) <= K.RULES.half);
    assert.ok(k.r * 2 >= K.RULES.dMin - 1e-6 && k.r * 2 <= K.RULES.dMax + 1e-6);
    assert.ok(len(sub(k.pos, free[0].pos)) >= free[0].r + k.r);
    for (const q of K.near(one, k.pos, k.r + 100)) assert.ok(q === k || len(sub(q.pos, k.pos)) >= k.r + q.r + 100);
  }
  assert.ok(K.field({seed: 9, density: 'sparse'}).left < one.left && one.left < K.field({seed: 9, density: 'dense'}).left);
});

test('the first rock on a line is the one a search of all of them finds', () => {
  const F = K.field({seed: 3, key: 'a'}); let a = 12345; const rnd = () => (a = (a * 16807) % 2147483647) / 2147483647, met = [0, 0];
  for (let i = 0; i < 400; i++) {
    const p = [0, 1, 2].map(j => (rnd() - .5) * (j === 1 ? 9000 : 90000)), q = [0, 1, 2].map(j => (rnd() - .5) * (j === 1 ? 9000 : 90000)), pad = i % 2 ? rnd() * 900 : 0, d = sub(q, p), L = len(d), u = d.map(v => v / L); let at = Infinity;
    for (const k of F.list) { const e = sub(k.pos, p), s = e[0] * u[0] + e[1] * u[1] + e[2] * u[2], r = k.r + pad, e2 = len(e) ** 2; if (e2 <= r * r) { if (s > 0) at = 0; continue; } if (s <= 0 || e2 - s * s >= r * r) continue; const t = s - Math.sqrt(r * r - (e2 - s * s)); if (t <= L) at = Math.min(at, t); }
    const h = K.first(F, p, q, pad); met[h ? 1 : 0]++;
    if (at === Infinity) assert.equal(h, null); else assert.ok(Math.abs(h.at - at) < 1e-6 * Math.max(1, at) + 1e-3);
  }
  assert.ok(met[0] > 40 && met[1] > 40);
});

test('a turbolaser shot of 1 TT removes any rock; a weaker one takes what its heat boils off', () => {
  const F = K.field({rocks: [{pos: [0, 0, 0], r: K.RULES.dMax / 2}, {pos: [9000, 0, 0], r: 200}]}), [big, small] = F.list;
  assert.equal(K.shotShare(big, 1), 1);
  assert.equal(K.shotShare(small, 40), 1);
  const E = K.mass(big) * 1000 * K.RULES.vapour / 4.184e21; // TT that boils all of it off
  assert.ok(E < 1);
  assert.ok(Math.abs(K.shotShare(big, E / 10) - .1) < 1e-9);
  assert.equal(K.hurt(F, big, .6), false);
  assert.equal(K.hurt(F, big, .6, {t: 3, why: 'gun'}), true);
  assert.equal(F.left, 1);
  assert.equal(K.first(F, [-9000, 0, 0], [5000, 0, 0]), null);
  assert.equal(F.events[0].rock, big);
});

test('rocks on the line of fire stop it, and the guns shoot them away', () => {
  const rocks = [-1, 0, 1].flatMap(i => [-1, 0, 1].map(j => ({pos: [0, j * 700, i * 900], r: 620})));
  const {w, a, b, F, us} = battle({rocks}), c = R.rockCover(F, a, b);
  assert.equal(R.rockCover(K.field({rocks: []}), a, b), null);
  assert.equal(c.open, 0);
  let behind = 0, through = 0;
  run(w, 40, () => {
    for (const u of us) { const s = u.lastShot; if (!s || !(s.rounds > 0)) continue; if (s.rock?.share === 1) { behind++; assert.equal(s.gun, 0, 'nothing gets past a covered line'); } else if (s.gun > 0) through++; }
    return !(behind && through);
  });
  assert.ok(behind > 0 && through > 0, JSON.stringify({behind, through}));
  assert.ok(F.left < rocks.length);
  assert.ok(F.events.every(e => e.why === 'gun'));
});

test('a ship chooses a target in the open before one behind rocks', () => {
  const {w, F, us, a} = battle({foe: ['venator', 'venator'], rocks: [{pos: [2500, 0, -1500], r: 1300}]}), [b0, b1] = us.filter(u => u.side === 1);
  b0.pos = [6000, 0, -3300]; b1.pos = [7000, 0, 3300]; a.pos = [-3500, 0, 0]; a.velocity = b0.velocity = b1.velocity = [0, 0, 0];
  assert.ok(R.rockCover(F, a, b0).open < .35); assert.equal(R.rockCover(F, a, b1), null);
  let at = null; run(w, 40, () => { at = a.firingAt; return at == null; });
  assert.equal(at, b1.id);
});

test('a ship chosen for シージ goes for the largest in the open: one behind rocks is shot at only on an order', () => {
  const go = order => { const {w, us, a} = battle({foe: ['venator', 'munificent'], rocks: [{pos: [2500, 0, -1500], r: 1300}]}), foes = us.filter(u => u.side === 1), big = foes.reduce((x, y) => x.p.len > y.p.len ? x : y), small = foes.find(x => x !== big);
    a.info = R.withDoctrine(a.info, {roles: ['siege']}); big.pos = [6000, 0, -3300]; small.pos = [7000, 0, 3300]; a.pos = [-3500, 0, 0]; a.velocity = big.velocity = small.velocity = [0, 0, 0]; if (order) w.groups.get(a.group).order = {type: 'attack', target: big.id};
    let at = null; run(w, 40, () => { at = a.firingAt; return at == null; }); return at === big.id ? 'big' : at === small.id ? 'small' : at; };
  assert.equal(go(false), 'small'); assert.equal(go(true), 'big');
});

test('behind a rock a ship is known only roughly: heat, radio and radar are stopped, neutrinos are not', () => {
  const stage = rocks => { const {w, a, b} = battle({dist: 24000, rocks}); a.order = b.order = {type: 'hold'}; for (const g of w.groups.values()) g.order = {type: 'hold'}; let st = 0; run(w, 25, () => { a.pos = [-12000, 0, 0]; b.pos = [12000, 0, 0]; a.velocity = [0, 0, 0]; b.velocity = [0, 0, 0]; a.order.fire = b.order.fire = false; st = R.contactStage(w, 0, b); }); return st; };
  const open = stage([]), behind = stage([{pos: [6000, 0, 0], r: 2300}]);
  assert.ok(open > 3, 'open ' + open);
  assert.ok(behind <= 3, 'behind ' + behind);
});

test('a ship that runs into a rock takes the damage of a collision; the blow breaks a small rock and not a great one', () => {
  for (const r of [160, 2200]) {
    const {w, a, b, F} = battle({own: ['imperial', 'imperial'], dist: 60000, rocks: [{pos: [0, 0, 0], r}]}); b.pos = [0, 0, 45000];w.sides[0].fights = new Map([[a.sys, {sys: a.sys, t0: 0, at: Infinity, ids: new Set()}]]);/* 2026-12-28 in a fight, so that the port it lies off does not mend it at once: two fleets that have not found each other are in none (docs/unseen-enemy-2026-12-28.md) */
    a.pos = [-r - 1100, 0, 0]; a.velocity = [400, 0, 0]; a.p.modules.forEach((m, i) => { if (m.k === 'engine') a.mods[i] = 0; });/* a ship without engines drifts into it */ const k = F.list[0];
    let hit = null; run(w, 8, () => { if (a.lastBump?.rock) { hit = a.lastBump; return false; } });
    assert.ok(hit && hit.vn > 100, 'met ' + r);
    assert.equal(k.gone, r === 160);
    if (r !== 160) { assert.ok(Math.min(...a.zi) < 1, 'its plating is damaged'); assert.ok(a.velocity[0] < 100); assert.ok(a.pos[0] + C.hullHalf(a.p)[0] <= -r + 5 + (k.pos[0] - 0), 'outside the rock'); }
  }
});

test('a ship that touches a rock may leave it, and is struck once until it has', () => {
  for (const r of [300, 2200]) {
    const {w, a, F} = battle({own: ['imperial', 'imperial'], dist: 60000, rocks: [{pos: [0, 0, 0], r}]}), k = F.list[0], half = C.hullHalf(a.p)[0], start = u => new Map([[u.id, {pos: u.pos.slice(), velocity: u.velocity.slice()}]]), step = (v, was) => { a.velocity = v; const q = start(a); if (!was) a.pos = a.pos.map((x, i) => x + v[i] * .25); w.time += .25; const inc = new Map([[a.id, C.combatIncoming()]]); return [R.rockCollide(w, a.sys, F, [a], q, inc, .25).length, inc.get(a.id)]; };
    a.pos = [k.pos[0] - r - half - 5, 0, 0]; const [met, blow] = step([40, 0, 0]); assert.equal(met, 1); assert.ok(blow.direct > 0 || blow.crush, 'struck');
    const x0 = a.pos[0]; let sum = 0; for (let i = 0; i < 8; i++) { const v = a.velocity.slice(); step([-60, 0, 0]); assert.ok(v.every(Number.isFinite)); sum++; } assert.ok(a.pos[0] < x0 - 100, 'it got away ' + (a.pos[0] - x0));
    // drawn on into it by a tow: one blow
    a.towedBy = 'x'; w.time += 5; let blows = 0; for (let i = 0; i < 20; i++) { a.pos = [k.pos[0] - r - half + 10, 0, 0]; const [, q] = step([40, 0, 0], true); if (q.direct > 0 || q.crush) blows++; } assert.equal(blows, 1);
  }
});

test('a ship drawn on between two rocks is struck once by each', () => {
  const {w, a, F} = battle({own: ['imperial', 'imperial'], dist: 60000, rocks: [{pos: [0, 0, 700], r: 900}, {pos: [0, 0, -700], r: 900}]}), half = C.hullHalf(a.p)[0]; a.towedBy = 'x'; let blows = 0, x = 0, both = 0;
  for (x = -900 - half - 50; x < 0 && !both; x += 5) { a.pos = [x, 0, 0]; a.velocity = [40, 0, 0]; F.list.forEach(k => { k.gone = false; }); const t = F.list.filter(k => K.near({...F}, a.pos, half).includes(k)); const inc = new Map([[a.id, C.combatIncoming()]]), was = {pos: a.pos.slice(), velocity: a.velocity.slice()}; w.time += 5; a.rockAt = null; const q = plain(F.list.map(k => k.pos)); R.rockCollide(w, a.sys, F, [a], new Map([[a.id, was]]), inc, .25); if (Object.keys(a.rockAt || {}).length === 2) both = x; F.list.forEach((k, i) => { k.pos = q[i]; }); }
  assert.ok(both, 'a place where it touches both'); a.rockAt = null; w.time += 5;
  for (let i = 0; i < 20; i++) { w.time += .25; a.pos = [both, 0, 0]; a.velocity = [40, 0, 0]; const inc = new Map([[a.id, C.combatIncoming()]]); R.rockCollide(w, a.sys, F, [a], new Map([[a.id, {pos: a.pos.slice(), velocity: [40, 0, 0]}]]), inc, .25); const q = inc.get(a.id); if (q.direct > 0 || q.crush) blows++; }
  assert.equal(blows, 1);
});

test('a place pushed out of the rocks lies clear of all of them, whichever side they stand on', () => {
  const two = K.field({rocks: [{pos: [0, 0, 0], r: 600}, {pos: [0, 1500, 0], r: 600}]}), q = R.rockClear(two, [0, 100, 0], 300); assert.equal(K.near(two, q, 299).length, 0);
  const F = K.field({seed: 4, key: 'a'}); let a = 99, moved = 0; const rnd = () => (a = (a * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < 1500; i++) { const p = [(rnd() - .5) * 80000, (rnd() - .5) * 8000, (rnd() - .5) * 80000], c = R.rockClear(F, p, 600); if (c !== p) moved++; assert.equal(K.near(F, c, 599).length, 0); } assert.ok(moved > 50);
});

test('the rocks lie where they lie whoever looks first', () => {
  const make = () => battle({rocks: {where: 'all', density: 'sparse'}}).w.sector, w = R.createWorld({seed: 5, region: 'kuat', designs: [plain(D.imperial)], rocks: {where: 'all'}, fleets: [[{design: 'imperial', name: 'A'}], []]}); assert.ok(make());
  assert.equal(w._rocks.size, w.sector.systems.length);
});

test('a ship that stands between takes its share of the fire, whatever rock lies behind it', () => {
  const fight = rocks => { const {w, a, us} = battle({foe: ['venator', 'venator'], rocks}), [b, c] = us.filter(u => u.side === 1); c.pos = [2500, 0, b.pos[2]]; a.pos = [-7000, 0, b.pos[2]]; R.orderGroup(w, a.group, {type: 'attack', target: b.id}); let on = 0; F = R.rocksOf(w, a.sys); const up = () => { for (const u of [a, b, c]) { u.stowed = false; u.shieldRefill = null; u.shield = u.shieldMax; } };/* 2026-12-28 (fixture changed; docs/full-power-guns-2026-12-27.md): every field is up from the start and held, the firing ship's too; put 10 km apart with their fields still down, ships that fire the whole plant sank each other in the first volley */ up(); run(w, 25, () => { up(); b.pos = [7000, 0, a.pos[2]]; c.pos = [2500, 0, a.pos[2]]; on = c.dmgTaken ?? on; const s = a.lastShot; if (s?.rounds > 0 && s.rock) blocked++; }); return on; };
  let F, blocked = 0; fight([{pos: [5000, 0, -1750], r: 900}]); const z = blocked, gone = F.left === 0; blocked = 0; fight([{pos: [-3000, 0, -1750], r: 900}]);
  assert.equal(z, 0, 'the rock behind the screening ship stops nothing it takes'); assert.ok(gone, 'what goes on past the ship shoots that rock away'); assert.ok(blocked > 0, 'the rock before it does');
});

test('guns at a hatch do not fire through a rock', () => {
  const make = rocks => { const e = plain(D.procursator), t = plain(D.imperial); e.key = 'A'; t.key = 'B'; const w = R.createWorld({mode: 'test', region: 'kuat', seed: 13, sensors: false, designs: [e, t], sides: [{faction: 'empire', ai: false}, {faction: 'rebel', ai: false}], fleets: [[{design: 'A', air: [], ground: R.canonGround([{kind: 'vehicle', type: 'atat', count: 20}], 'empire')}], [{design: 'B', air: []}]]}), [u, b] = [...w.units.values()].sort((x, y) => x.side - y.side);
    w.groups.get(b.group).sys = u.sys; b.sys = u.sys; for (const x of [u, b]) { R.orderGroup(w, x.group, {type: 'hold'}); x.velocity = [0, 0, 0]; } b.pos = C.add(u.pos, [400000, 0, 0]); R.orderHatch(w, u.id, 0, 'atat', 3); run(w, 45);
    w.rockOpt = {where: 'all', density: 'standard'};
    for (let i = 0; i < 80; i++) { w._rocks = new Map([[u.sys, K.field({rocks: rocks ? Array.from({length: 200}, () => ({pos: C.add(u.pos, R.shipToWorld(u, [1250, 0, 0])), r: 380})) : []})]])/* many at one place, new each step: the ship's own guns shoot them away */; b.pos = C.add(u.pos, R.shipToWorld(u, [2600, 0, 0])); b.velocity = [0, 0, 0]; R.tick(w, .25); } return u.hatchGuns[0].tt || 0; };
  assert.ok(make(false) > 0); assert.equal(make(true), 0);
});

test('squadrons fight among the rocks of a dense field and hardly any craft is lost to them', () => {
  const key = re => Object.keys(R.CRAFT).find(k => re.test(R.CRAFT[k].name)), wing = c => Array.from({length: 2}, () => ({craft: c, n: 12}));
  const {w} = battle({own: ['venator'], foe: ['venator'], dist: 40000, seed: 4, rocks: {where: 'all', density: 'dense'}, air: [wing(key(/^TIE\/ln/)), wing(key(/^T-65B/))]}); let lost = 0, flown = 0;
  run(w, 60, () => { for (const q of w.squads.values()) { if (q.state === 'out') flown++; for (const d of q.downs || []) if (d.t === w.time && d.why === 'hull') lost++; } });
  assert.ok(flown > 100, 'in the air ' + flown); assert.ok(lost <= 5, lost + ' of 48');
});

test('ships that can move find their way through a dense field without running into it', () => {
  let fast = 0, ticks = 0;
  for (const seed of [2, 6]) { const {w} = battle({own: ['imperial', 'imperial'], foe: ['venator', 'venator'], dist: 60000, seed, ai: [true, true], rocks: {where: 'all', density: 'dense'}}); run(w, 45, () => { for (const u of w.units.values()) { ticks++; if (!u.dead && !u.out && u.lastBump?.rock && u.lastBump.t === w.time && u.lastBump.vn > 50) fast++; } }); const [a] = w.units.values(); assert.ok(Math.abs(a.pos[0]) < 26000, 'it got on its way ' + a.pos); }
  assert.ok(ticks > 500); assert.ok(fast <= 1, 'fast contacts ' + fast);
});

test('craft fly round a rock, and one that is in it is lost', () => {
  const craft = Object.keys(R.CRAFT).find(k => R.CRAFT[k].role === 'fighter'), {w, sys, F, a} = battle({air: [[{craft, n: 6}], []], dist: 60000, rocks: [{pos: [-20000, 0, 0], r: 1500}]}), s = [...w.squads.values()][0];
  a.pos = [-40000, 0, 0]; Object.assign(s, {state: 'out', sys, pos: [-23500, 0, 0], h: [1, 0, 0], vel: [900, 0, 0], ops: null}); w.wings.get(s.wing).phase = 'out';
  const n = s.n, way = R.rockSteer(F, s, [1, 0, 0], 1500, 12000);
  assert.ok(K.clear(F, s.pos, way, 3500, 100) >= 3499, 'a clear way'); assert.ok(way[0] > 0, 'on its way');
  s.pos = [-21600, 0, 0]; s.vel = [2000, 0, 0]; s.goal = null; R.craftSteer(w, sys, s, [-19000, 0, 0], 2000, .25);
  assert.ok(s.n < n, 'lost'); assert.ok(s.downs.every(d => d.why === 'hull'));
});

test('a missile bursts on the rock in its way and removes it', () => {
  const {w, sys, a, b, F} = battle({rocks: [{pos: [0, 0, 0], r: 600}]}); a.order = b.order = {type: 'hold', fire: false};
  R.tick(w, .25); w.missiles.push({id: 'm', sys, side: 0, from: a.id, target: b.id, n: 1, tt: 10, pos: [-900, 0, 0], vel: [2600, 0, 0], s: 2600, life: 30, range: 60000, traveled: 0, launchDir: [1, 0, 0], unguided: true});
  const shield = b.shield; run(w, 1); assert.equal(F.left, 0); assert.equal(F.events[0].why, 'missile'); assert.ok(!w.missiles.some(m => m.id === 'm')); assert.ok(b.shield >= shield * .99);
});

test('the shapes: closed at every fineness, their slopes outward, no further out than they say', () => {
  const g = vm.createContext({console, Core: C, performance}); vm.runInContext(fs.readFileSync(path.join(root, 'js/gfx.js'), 'utf8'), g, {filename: 'js/gfx.js'}); const src = fs.readFileSync(path.join(root, 'js/gfx.js'), 'utf8');
  assert.match(src, /rockMesh/); const {rockMesh, ROCK_LOOK} = vm.runInContext('Gfx', g);
  for (let s = 0; s < ROCK_LOOK.shapes; s++) for (const [, cuts] of ROCK_LOOK.px) {
    const {D: V, I} = rockMesh(s, cuts), edges = new Map(); assert.equal(I.length, 60 * 4 ** cuts);
    for (let i = 0; i < I.length; i += 3) for (let j = 0; j < 3; j++) { const p = I[i + j], q = I[i + (j + 1) % 3], k = Math.min(p, q) + ',' + Math.max(p, q); edges.set(k, (edges.get(k) || 0) + 1); }
    assert.ok([...edges.values()].every(n => n === 2));
    for (let i = 0; i < V.length; i += 6) { const r = Math.hypot(V[i], V[i + 1], V[i + 2]); assert.ok(r >= .5 - 1e-6 && r <= ROCK_LOOK.out + 1e-6); assert.ok(V[i] * V[i + 3] + V[i + 1] * V[i + 4] + V[i + 2] * V[i + 5] > 0); }
  }
});

test('the setup screen offers the field, and the choice goes into the scenario and back', () => {
  const p = require('./helpers/trial-page.cjs')(root);
  const out = JSON.parse(p.run(`(()=>{voyEnsureExamples();const s=voyNewSetup();voy.setup=s;const none=voyRocksHTML(s);voyRenderSetup=()=>{};voyDraftSave=()=>{};voyRocksSet(s,'where','all');const all=voyRocksHTML(s);voyRocksSet(s,'density','dense');const sc=voyScenarioOf(s),t=voyNewSetup();voyApplyScenario(sc,t,false);voyRocksSet(s,'where','');return JSON.stringify({none,all,sc:sc.rocks,back:t.rocks,off:s.rocks,first:voyNewSetup().rocks||null});})()`));
  /* 2026-12-30 buttons in place of lists (docs/battle-prep-2026-12-30.md) */assert.match(out.none, /data-vpr="rocks:" aria-pressed="true"/); assert.doesNotMatch(out.none, /data-vpr="rocksat:/); assert.match(out.all, /data-vpr="rocks:standard" aria-pressed="true"/); assert.match(out.all, /data-vpr="rocksat:all" aria-pressed="true"/);
  assert.deepEqual(out.sc, {where: 'all', density: 'dense'}); assert.deepEqual(out.back, out.sc); assert.equal(out.off, null); assert.equal(out.first, null);
});

test('every line of the setup screen has its English', () => {
  for (const f of ['js/lang-en.js', 'js/i18n.js']) vm.runInContext(fs.readFileSync(path.join(root, f), 'utf8'), x, {filename: f});
  const app = fs.readFileSync(path.join(root, 'js/app.js'), 'utf8'), a = app.indexOf('function voyRocksHTML('), line = [...app.slice(a, app.indexOf('\n}', a)).matchAll(/[>'`]([^<>'`$]*[\u3040-\u30ff\u4e00-\u9fff][^<>'`$]*)/g)].map(q => q[1]), M = vm.runInContext('KS_EN.messages', x);
  assert.ok(line.length >= 4); for (const q of line) assert.ok(Object.keys(M).some(k => k === q || k.startsWith(q)), q);
});
