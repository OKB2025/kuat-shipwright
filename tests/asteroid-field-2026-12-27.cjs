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

test('behind a rock a ship is known only roughly: heat, radio and radar are stopped, neutrinos are not', () => {
  const stage = rocks => { const {w, a, b} = battle({dist: 24000, rocks}); a.order = b.order = {type: 'hold'}; for (const g of w.groups.values()) g.order = {type: 'hold'}; let st = 0; run(w, 25, () => { a.pos = [-12000, 0, 0]; b.pos = [12000, 0, 0]; a.velocity = [0, 0, 0]; b.velocity = [0, 0, 0]; a.order.fire = b.order.fire = false; st = R.contactStage(w, 0, b); }); return st; };
  const open = stage([]), behind = stage([{pos: [6000, 0, 0], r: 2300}]);
  assert.ok(open > 3, 'open ' + open);
  assert.ok(behind <= 3, 'behind ' + behind);
});

test('a ship that runs into a rock takes the damage of a collision; the blow breaks a small rock and not a great one', () => {
  for (const r of [160, 2200]) {
    const {w, a, b, F} = battle({own: ['imperial', 'imperial'], dist: 60000, rocks: [{pos: [0, 0, 0], r}]}); b.pos = [0, 0, 45000];
    a.pos = [-r - 1100, 0, 0]; a.velocity = [400, 0, 0]; a.p.modules.forEach((m, i) => { if (m.k === 'engine') a.mods[i] = 0; });/* a ship without engines drifts into it */ const k = F.list[0];
    let hit = null; run(w, 8, () => { if (a.lastBump?.rock) { hit = a.lastBump; return false; } });
    assert.ok(hit && hit.vn > 100, 'met ' + r);
    assert.equal(k.gone, r === 160);
    if (r !== 160) { assert.ok(Math.min(...a.zi) < 1, 'its plating is damaged'); assert.ok(a.velocity[0] < 100); assert.ok(a.pos[0] + C.hullHalf(a.p)[0] <= -r + 5 + (k.pos[0] - 0), 'outside the rock'); }
  }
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
  assert.match(out.none, /data-voyrocks="where"/); assert.doesNotMatch(out.none, /data-voyrocks="density"/); assert.match(out.all, /data-voyrocks="density"/);
  assert.deepEqual(out.sc, {where: 'all', density: 'dense'}); assert.deepEqual(out.back, out.sc); assert.equal(out.off, null); assert.equal(out.first, null);
});
