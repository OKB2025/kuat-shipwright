// 2026-12-26 (user「艦隊戦と並行して攻略戦を行う形」「片方の陣営が防御、惑星の要塞を守っていて片方の陣営が攻撃、惑星の攻略を目指す。」; docs/ground-combat.md): a siege. A fleet battle and a ground battle over one planet
// at the same time: the scenario, the world, the garrison, landings under fire, what a lost ship takes with it, how it ends, both AIs. Without a siege everything is what it was.
const {test} = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), onPost = require('./helpers/on-post.cjs'), vm = require('node:vm'), crypto = require('node:crypto');
const root = path.resolve(process.env.KS_TEST_ROOT || path.join(__dirname, '..')), context = vm.createContext({console, structuredClone, performance, navigator: {language: 'en-US'}});
for (const f of ['data/reference.js', 'data/imperial2.js', 'data/fleet.js', 'js/core.js', 'js/lang-en.js', 'js/i18n.js']) vm.runInContext(fs.readFileSync(path.join(root, f), 'utf8'), context, {filename: f});
const {C, R, G, D, T} = vm.runInContext('({C:Core,R:Rts,G:Ground,D:YardFleetData.designs,T:KSI18n.t})', context), plain = v => JSON.parse(JSON.stringify(v)), hyp = Math.hypot;
const design = k => ({key: k, name: k, faction: D[k].faction, p: C.emptyDesignProfile(C.referenceSpeedProfile(D[k].p, k)), info: D[k].info}), of = side => u => u.side === side;
// n companies of a faction's regiment (more than one regiment where one has not so many)
function force(faction, n) { const out = [];while (n > 0) { const r = R.makeRegiment(faction, `第${out.length + 1}連隊`);r.battalions = r.battalions.map(b => ({...b, companies: b.companies.filter(() => n-- > 0)})).filter(b => b.companies.length);out.push(r); }return out; }
const ship = (key, name, o = {}) => ({design: key, name, air: o.air || [], ground: o.ground || [], troops: 0, landers: o.landers || []});
const WLC = require('./helpers/test-lander.cjs')(R)/* 2026-12-29 the game's Walker Landing Craft is gone; the tests keep its figures */, FIGHTER = R.exampleCraftKeys.vulture_droid_remodel, ESCORT = R.exampleCraftKeys.tie_ln_remodel;
const troopShip = (name, companies = 8, craft = 4, more = {}) => ship('procursator', name, {ground: force('empire', companies), air: [{craft: WLC, n: craft}], ...more});
// Two sides with a list of task groups each (a group: its ships).
function world(a, b, o = {}) {
 const fleet = (list, n) => ({ctgs: list.length ? [{name: `${n}艦隊`, tgs: list.map((q, i) => ({name: `${n}${i + 1}群`, ships: q.ships || q, ...(q.deploy ? {deploy: q.deploy} : {})}))}] : []}), keys = new Set([...a, ...b].flatMap(q => q.ships || q).map(s => s.design));
 return R.createWorld({region: 'kuat', seed: o.seed ?? 7, designs: [...keys].map(design), victory: o.victory, siege: 'siege' in o ? o.siege : {attacker: 0, fort: 1}, sides: [{faction: o.fa || 'empire', ai: !!o.aiA, start: o.startA}, {faction: o.fb || 'cis', ai: !!o.aiB, start: o.startB}, ...(o.third ? [{faction: 'rebel', ai: true}] : [])], fleets: [fleet(a, '甲'), fleet(b, '乙'), ...(o.third ? [fleet([], '丙')] : [])]});
}
const units = (w, side) => [...w.units.values()].filter(of(side)), groups = (w, side) => [...w.groups.values()].filter(of(side)), landed = w => { for (const u of w.units.values()) delete u.warp;return w; };
const men = (w, side) => units(w, side).reduce((n, u) => n + (u.ground || []).reduce((m, r) => m + R.regimentTotals(r).troops, 0), 0), texts = w => w.events.map(e => e.text);
// The fleet battle's clock without the fleets: only the landings and the result (R.tick's last lines), dt at a time.
function run(w, seconds, dt = 2) { for (let t = 0; t < seconds && !w.result; t += dt) { w.time += dt;onPost(w);R.groundHooks.landing(w, dt);R.checkResult(w);if (w.result) R.groundHooks.landing(w, Infinity); } }

test('a scenario keeps its siege, cleaned; one without is what it was', () => {
 const n = v => plain(R.normalizeSiege(v));
 assert.equal(n(null), null);assert.equal(n('x'), null);assert.equal(n({}), null);assert.equal(n({attacker: 2}), null);
 assert.deepEqual(n({attacker: 0}), {attacker: 0, sys: null, fort: 2});assert.deepEqual(n({attacker: 1, sys: 4, fort: 9, more: 1}), {attacker: 1, sys: 4, fort: 3});assert.deepEqual(n({attacker: 1, sys: 'a', fort: -1}), {attacker: 1, sys: null, fort: 1});
 const plainOne = R.normalizeScenario({name: 'x', sides: [{}, {}]}), one = R.normalizeScenario({name: 'x', sides: [{}, {}], siege: {attacker: 1, sys: 3, fort: 3}});
 assert.equal('siege' in plainOne, false);assert.equal('siege' in R.normalizeScenario({sides: [{}, {}], siege: {attacker: 5}}), false);assert.deepEqual(plain(one.siege), {attacker: 1, sys: 3, fort: 3});assert.equal(one.version, plainOne.version);
 const {siege, ...rest} = plain(one);assert.deepEqual(rest, plain(plainOne));assert.deepEqual(plain(R.scenarioFromJSON(R.scenarioJSON(one)).siege), siege);
 assert.equal('siege' in R.normalizeScenario({sides: [{}, {}, {}], siege: {attacker: 0}}), false, 'two sides only');
 const w = R.scenarioWorld(one, [], () => null);assert.equal(w.siege.attacker, 1);assert.equal(w.siege.defender, 0);assert.equal('siege' in R.scenarioWorld(plainOne, [], () => null), false);
});

// Taken from js/core.js as it was before the siege (0dce7d55) with this very test: KS_PRINT=1 KS_TEST_ROOT=<that tree> node --test tests/siege-2026-12-26.cjs.
const BEFORE = {fleet: '45 fe83310fa114f026 0.062505939'/* 2026-12-29 (user「ゲームの間合いの決め方が古く発揮できてない」: where a ship stops, which way it turns and when it holds its fire are judged anew, docs/fleet-fight-range-2026-12-28.md; the landings are the same) 94997041661a4a83 0.893005171 before; before that, 2026-12-28 (user「発艦速度をもっと上げて」「何故一度発艦してから停止するのか」) 6acc28a83ba3159e 0.329328263 before: the squadrons leave their hatches sooner, side by side and without a stop, so they are elsewhere second by second; the landings are the same (docs/launch-rate-2026-12-28.md); before that, 2026-12-28 (all of it together: cruising with no order, under way while the shields rise, craft that keep moving; docs/idle-cruise-, steady-approach- and craft-keep-moving-2026-12-28.md) 1960370bc4f38a4c before; before that, 2026-12-28 (the reserve and the relief of groups, docs/fleet-roles-relief-2026-12-28.md; the time and the strength left are the same) 70e4d38c6b8ae28e before; before that, 2026-12-28 (user「それ以外の陸上戦闘の主力はリパルサーの陸軍部隊」) a0d6231c5022de45 before: the regiment in quarters is the Army's; with the stormtroopers' it is what it was, and the last number is the same (docs/army-main-force-2026-12-28.md); before that, 2026-12-28 (user「艦内設備に必要な分以外は全て砲撃に突っ込めれれるようにして」) f3ea63bf6a1538d9 before: the reactor's spare power goes to the guns, so they fire harder; the landing and the last number are the same (docs/full-power-guns-2026-12-27.md); before that, 2026-12-27 (user「減らす」) 03964cfc6e885ef0 before: the Recusant's 72 automated anti-air mounts take 5 hands each, so she has 3,336 aboard, not 8,583, and fewer quarters to hit; with her figures from before it is what it was, and the last number is the same (docs/auto-aa-crew-2026-12-27.md); before that, 2026-12-27 (user「加速も変える」, 「世代のまま遅くする」) e37cfcf5acfa5272 0.109505726 before: the example ships carry a generation, so the Recusant is slower; with the designs from before it is what it was (docs/ship-generations-2026-12-27.md); before that, 2026-12-27 (changes taken in together, 「まとめて試験する」) 1e1adc99ce46a108 before: the ships' figures were made again with the solids (#191, alone on main: dc19cf58f48494ce 0.668828628), the planned loads, the hyperdrive baseline (alone: 656c7b26882be6ef) and the crew by share (alone: 4b14c3333ec82c53); the last number is the same; before that, 2026-12-27 (user「またまだ行ってない部分など並列的に実装を進めて」) 80286065669b3e84 0.28707066 before: the computer flies and steers by what its side has found, not from the first second at ships nobody has seen; with the sensor rules off the battle is what it was (docs/sensing-ai-2026-12-27.md); before that, 2026-12-27 (user「直して2つともマージ」) b3b9fcaca7bbb4b6 before: a craft crosses the deck it stands on before it is out, about 2 s later (docs/deck-parking-2026-12-27.md) */, landing: '200 d0ad29d7afa1f20f 0.219663871'/* 2026-12-30 (docs/hyper-charge-weight-2026-12-30.md) a7dbbea9247d2fe9 before: the enemy's Recusant, ordered to jump by the computer, is charged and gone after 76 s; the landing is the same on every second *//* 2026-12-28 (all of it together: cruising with no order, under way while the shields rise, craft that keep moving; docs/idle-cruise-, steady-approach- and craft-keep-moving-2026-12-28.md) c0d76fab92ce7fa8 before; before that, 2026-12-28 4bf59d1a371d0fff before, for the same reason; before that, 2026-12-28 (the generations, #353, and the anti-air crews, #363) 887a416cdb7950e3 before: the defender's Recusant is slower and has fewer aboard; with her figures from before it is what it was, and the last number is the same; before that, 2026-12-27 (user「全ての武装は基本的に地上車両も航空目標も両用で狙えるようにして」) 1d68b81b9938e29b before: the garrison's vehicles fire at the aircraft and the craft too (docs/dual-use-guns-2026-12-27.md) *//* 2026-12-27 (stage C, user「3つともおすすめで」) 3d0340691b4e8411 before: the Separatist garrison has half as many companies again, and its AATs their design (docs/ground-every-vehicle-2026-12-27.md); before that, 2026-12-27 (as above) 58832c218a51c48b before (with the solids alone: 7ab84aec411cb46b): the figures of the ships that land; the last number is the same; before that, 2026-12-27 (user「マージする時ATATはフラクタル版に入れ替えて」) ce29743ab7c00e4a before: the force that lands has 8 AT-ATs, and they are another design now; the same rules with the new designs alone give this too (docs/ground-vehicles-2026-12-27.md) */, place: '200 733b4c18fa89cf25 0.219663871'/* 2026-12-30 (docs/hyper-charge-weight-2026-12-30.md) a0f73324843f5a83 before: the enemy's Recusant, ordered to jump by the computer, is charged and gone after 76 s; the landing is the same on every second *//* 2026-12-28 (all of it together: cruising with no order, under way while the shields rise, craft that keep moving; docs/idle-cruise-, steady-approach- and craft-keep-moving-2026-12-28.md) fb626e5ee720a61a before; before that, 2026-12-28 (user「惑星の外観とバイオームを連動させて」) the same landing in the country of the planet's map it comes down in (docs/planet-biomes-2026-12-28.md); 7fa091c42012eeb5 with the force that landed before the Army was the main one (docs/army-main-force-2026-12-28.md) */};
test('a fleet battle without a siege, and an ordinary landing, are what they were, second by second', () => {
 const f = v => typeof v === 'number' ? +v.toFixed(3) : Array.isArray(v) ? v.map(f) : v, out = {};
 const state = w => JSON.stringify([f(w.time), [...w.units.values()].map(u => [u.id, u.sys, f(u.pos), !!u.dead, f(R.unitStruct(u))]), [...w.squads.values()].map(s => [s.id, s.n, s.state, s.sys, f(s.pos || [])]), [...w.groups.values()].map(g => [g.id, g.sys, !!g.transit]), w.result, texts(w).length, (w.landings || []).map(L => [L.b.time, L.b.units.map(u => [u.n, u.pending, f(u.pos)])])]);
 for (const [name, seconds] of [['fleet', 45], ['landing', 200], ['place', 200]]) {
  const land = name !== 'fleet', had = R.groundHooks.land;if (name === 'landing') R.groundHooks.land = (w, sys) => ({kind: w.sector.systems[sys].planet.kind});/* 2026-12-28 on ground that is no place of the planet's map it is what it was */const w = world([[troopShip('P', 8, 4, {air: [{craft: WLC, n: 4}, {craft: ESCORT, n: 12}]})]], [[ship('recusant', 'R', {air: [{craft: FIGHTER, n: 12}]})]], {siege: undefined, seed: 9, startA: 3, startB: land ? 5 : 3, aiA: !land, aiB: true}), h = crypto.createHash('sha1');
  if (land) { const s = w.sector.systems.find(s => s.pop > 0 && s.planet && s.planet.kind !== 3 && s.id !== 5), g = groups(w, 0)[0];g.sys = s.id;for (const id of g.units) w.units.get(id).sys = s.id;assert.ok(G.orderLanding(w, g.id).ok); }R.groundHooks.land = had;
  for (let t = 0; t < seconds && !w.result; t++) { R.step(w, 1);h.update(state(w)); }out[name] = [f(w.time), h.digest('hex').slice(0, 16), +w.rand().toFixed(9)].join(' ');
 }
 if (process.env.KS_PRINT) console.log(JSON.stringify(out));assert.deepEqual(out, BEFORE);
});

test('the world: the defender on his planet, the attacker just out of hyperspace over it, its craft kept for the landing', () => {
 const w = world([[troopShip('P1')], [troopShip('P2')]], [[ship('munificent', 'M1')], [ship('munificent', 'M2')]]), Z = w.siege, s = w.sector.systems[Z.sys];
 assert.deepEqual([Z.attacker, Z.defender, Z.fort, Z.landing, Z.tries, Z.state, Z.unfit], [0, 1, 1, null, 0, 'open', false]);assert.ok(s.pop > 0 && s.planet && s.planet.kind !== 3 && s.held === 1);assert.equal(Z.timeLimit, R.SIEGE.timeLimit);
 assert.equal(w.sides[1].start, Z.sys);assert.notEqual(w.sides[0].start, Z.sys);assert.ok(!w.sides[0].home.includes(Z.sys));assert.ok([...w.units.values()].every(u => u.sys === Z.sys));
 const far = (a, b) => hyp(...a.pos.map((v, i) => v - b.pos[i])), [p1, p2] = units(w, 0), [m1, m2] = units(w, 1);assert.ok(far(p1, p2) > 3000 && far(m1, m2) > 3000, 'the groups stand side by side');
 for (const p of [p1, p2]) { assert.ok(hyp(...p.pos) > hyp(...m1.pos) + 2e4 && far(p, m1) > 4e4);assert.ok(p.warp, 'it drops out now'); }
 assert.ok([...w.squads.values()].every(q => q.keep));w.sides[0].ai = true;landed(w);for (let i = 0; i < 20; i++) R.step(w, 1);assert.ok([...w.squads.values()].filter(q => q.n > 0).every(q => q.state === 'docked'), 'they do not fly as a squadron');
 // which planet: the one asked for if one can land there, else the defender's start, else the nearest to it
 const S = w.sector.systems, ok = S.filter(x => x.pop > 0 && x.planet && x.planet.kind !== 3 && !R.sysNoBody(w, x.id)), not = S.find(x => !ok.includes(x)), at = o => world([[troopShip('P')]], [[ship('munificent', 'M')]], o).siege.sys;
 for (const x of ok.slice(0, 3)) assert.equal(at({siege: {attacker: 0, sys: x.id}, startB: ok[3].id}), x.id);assert.equal(at({startB: ok[3].id}), ok[3].id);assert.equal(at({siege: {attacker: 0, sys: 9999}, startB: ok[3].id}), ok[3].id);
 if (not) { const near = ok.map(x => R.routeCost(w.sector, not.id, x.id)), got = at({siege: {attacker: 0, sys: not.id}, startB: not.id});assert.equal(R.routeCost(w.sector, not.id, got), Math.min(...near)); }
 const same = world([[troopShip('P')]], [[ship('munificent', 'M')]], {siege: {attacker: 0, sys: ok[0].id}, startA: ok[0].id});assert.notEqual(same.sides[0].start, ok[0].id);
 // a group the scenario gives a place of its own starts there
 const other = S.find(x => x.id !== Z.sys).id, own = world([[troopShip('P1')], {ships: [troopShip('P2')], deploy: {sys: other}}], [[ship('munificent', 'M')]], {siege: {attacker: 0, sys: Z.sys}});assert.deepEqual(groups(own, 0).map(g => g.sys), [Z.sys, other]);
 // one it gives only a bearing comes from there, as far off as the rest: not in the middle of the defenders
 for (let heading = 10; heading < 360; heading += 60) { const h = world([{ships: [troopShip('P')], deploy: {heading}}], [[ship('munificent', 'M')]]), [p] = units(h, 0);assert.equal(p.sys, h.siege.sys);assert.ok(Math.abs(hyp(...p.pos) - 7e4) < 1000 && far(p, units(h, 1)[0]) > 3.5e4, `${heading}`); }
 assert.equal(world([[troopShip('P')]], [[ship('munificent', 'M')]], {third: true}).siege, undefined, 'three sides: no siege');
});

test('the garrison: a fortress on the middle objective, and more of everything by its level; the ordinary one as before', () => {
 const count = l => ({men: l.filter(q => q.kind === 'inf').reduce((n, q) => n + q.troops, 0), veh: l.filter(q => q.kind === 'veh').reduce((n, q) => n + q.n, 0), guns: l.filter(q => q.kind === 'fort' && q.key !== 'keep').length, keep: l.filter(q => q.key === 'keep').length});
 for (const f of ['empire', 'republic', 'cis', 'rebel']) {
  const [one, two, three] = [1, 2, 3].map(fort => G.garrison(f, 2, {fort})), c = [one, two, three].map(count);assert.ok(c.every(q => q.keep === 1));for (const k of ['men', 'veh', 'guns']) assert.ok(c[0][k] > 0 && c[1][k] > c[0][k] && c[2][k] > c[1][k], `${f} ${k}`);
  const types = new Set(Object.values(R.REGIMENT_TEMPLATES[f].vehicles).flatMap(v => Object.keys(v)));for (const q of three) if (q.kind === 'veh') assert.ok(types.has(q.key));assert.equal(count(G.garrison(f, 2)).keep, 0);
 }
 const b = G.createBattle({seed: 3, planet: {kind: 2}, sides: [{faction: 'empire', ai: true, role: 'attack', forces: [{kind: 'inf', troops: 144}], lift: null}, {faction: 'cis', ai: true, role: 'defend', forces: G.garrison('cis', 2, {fort: 3})}]}), keep = b.units.find(u => u.key === 'keep'), gun = b.units.find(u => u.key === 'fort'), mid = b.map.objectives[1].pos;
 assert.equal(keep.name, '要塞');assert.deepEqual(plain(keep.pos), plain(mid));assert.ok(keep.hpEach > gun.hpEach * 5 && keep.prof.armor.front > gun.prof.armor.front && keep.prof.weapons.every(q => q.dmg > 0));assert.ok(G.unitValue(keep) > G.unitValue(gun));assert.equal(G.order(b, [keep.id], {type: 'move', to: [10, 10]}), 0, 'it does not move');
 const at = keep.pos.slice();G.start(b);G.step(b, 60);assert.deepEqual(plain(keep.pos), plain(at));
 for (const u of b.units) if (u.kind === 'fort') assert.ok(hyp(u.pos[0] - b.map.objectives[u.home].pos[0], u.pos[1] - b.map.objectives[u.home].pos[1]) < 160);
});

test('the attacker lands while the fleets fight; what is left of the garrison waits for the next attempt, the dead stay dead', () => {
 const w = landed(world([[troopShip('P')], [ship('imperial2', 'I')]], [[ship('munificent', 'M')]], {seed: 8/* 2026-12-28 was the usual 7: with the vehicles' generations (user「年代どおり」, docs/no-unset-generation-2026-12-28.md) the garrison loses that one; of the seeds 1 to 40 it holds 38, 39 before */})), Z = w.siege, [g, escort] = groups(w, 0), foe = groups(w, 1)[0], c = G.landingCheck(w, g.id);
 assert.ok(c.ok, c.why);assert.equal(c.contested, true);assert.equal(G.landingCheck(w, escort.id).why, 'troops');assert.equal(G.landingCheck(w, foe.id).why, 'held');
 const calls = [];R.groundHooks.land = (W, sys, seed) => { calls.push(seed);return null; };const r = G.orderLanding(w, g.id), L = r.landing;assert.ok(r.ok && Z.landing === L && Z.tries === 1 && Z.state === 'fight');assert.deepEqual([L.att, L.own], [0, 0]);
 assert.deepEqual(plain(L.b.sides.map(s => [s.role, s.ai, s.assist])), [['attack', false, true], ['defend', false, true]], 'who is no AI in the fleet battle has his orders on the ground');assert.equal(L.b.sides[0].lift.craft.length, 4, 'the craft fly on any land');
 const had = Z.force.reduce((n, q) => n + (q.troops || 0), 0), first = men(w, 0);run(w, 1500);assert.ok(L.done || L.b.time > 1000);if (!L.done) { G.withdraw(L.b, 0);run(w, 4); }
 assert.equal(L.b.result.winner, 1);assert.deepEqual([Z.landing, Z.state, w.sector.systems[Z.sys].held], [null, 'open', 1]);const left = Z.force.reduce((n, q) => n + (q.troops || 0), 0);assert.ok(left < had && left === L.b.units.filter(u => u.side === 1 && u.kind === 'inf').reduce((n, u) => n + u.n, 0));
 assert.equal(first - men(w, 0), L.b.result.sides[0].troopsLost, 'the losses are written back');const keep = L.b.units.find(u => u.key === 'keep'), waits = Z.force.find(q => q.key === 'keep');assert.equal(!!waits, keep.n > 0);if (waits) assert.equal(waits.hp, keep.hp);
 assert.ok(w.events.some(e => /撃退/.test(e.text)));assert.equal(w.result, null, 'a landing thrown back is no end');
 if (G.landingCheck(w, g.id).ok) { const again = G.orderLanding(w, g.id).landing;assert.notEqual(again, L);assert.equal(Z.tries, 2);assert.equal(calls[1], calls[0], 'on the same ground');assert.equal(again.b.units.filter(u => u.side === 1 && u.kind === 'inf').reduce((n, u) => n + u.n0, 0), left); }
 R.groundHooks.land = null;
 // an ordinary battle: no landing under the guns of the enemy, side 0 of the ground battle lands
 const o = landed(world([[troopShip('P')]], [[ship('munificent', 'M')]], {siege: undefined, startA: Z.sys, startB: Z.sys, seed: 8})), og = groups(o, 0)[0];og.sys = Z.sys;for (const id of og.units) o.units.get(id).sys = Z.sys;const e = units(o, 1)[0];e.sys = Z.sys;assert.equal(G.landingCheck(o, og.id).why, 'enemy');e.dead = true;
 const oc = G.landingCheck(o, og.id);assert.ok(oc.ok && !('contested' in oc));const ol = G.orderLanding(o, og.id).landing;assert.deepEqual([ol.att, ol.own], [0, 0]);
});

// Losses of landing craft on their way down and up, out of n landings of ten: only what flies and shoots up there differs (the garrison has no anti-air).
function descent(n, set) {
 let lost = 0, flown = 0, sky = null;
 for (let i = 0; i < n; i++) {
  const w = landed(world([[troopShip('P', 16, 10, {air: [{craft: WLC, n: 10}, ...Array.from({length: set.own || 0}, () => ({craft: ESCORT, n: 12}))]})]], [[ship('munificent', 'M', {air: Array.from({length: set.foe || 0}, () => ({craft: FIGHTER, n: 12}))})]], {seed: 50 + i})), [p] = units(w, 0), [m] = units(w, 1);p.pos = [0, p.pos[1], 0];/* 2026-12-28 over the field already: from there it fires (tests/helpers/on-post.cjs) */
  w.siege.force = [{kind: 'inf', name: '守備隊', troops: 100, obj: 1}];m.pos = [p.pos[0] + (set.near ?? 3e5), 0, p.pos[2]];for (const q of w.squads.values()) if (!q.keep) Object.assign(q, {state: 'out', pos: [p.pos[0] + 5000, 0, p.pos[2]]}, set.busy ? {dogfight: 1e9} : {});
  const L = G.orderLanding(w, p.group).landing, craft = L.b.sides[0].lift.craft;while (L.b.time < 700 && !L.b.result && !(L.b.time > 50 && !L.b.landers.some(q => q.wave === 1 && q.lost == null))) { onPost(w);R.groundHooks.landing(w, 2); }
  flown += craft.filter(c => c.trips).length;lost += craft.filter(c => c.lost != null).length;sky = L.b.sky;
 }
 return {share: lost / flown, sky};
}
test('the way down is what flies and shoots there: safe in a quiet orbit, more is lost under enemy fighters and guns, less with an escort', () => {
 const quiet = descent(3, {}), few = descent(12, {foe: 1}), many = descent(12, {foe: 4}), kept = descent(12, {foe: 1, own: 2}), guns = descent(12, {near: 15000});
 assert.equal(quiet.share, 0);assert.deepEqual([quiet.sky.craft, quiet.sky.guns], [0, 0]);assert.ok(many.share > few.share && few.share > kept.share, `${few.share} ${many.share} ${kept.share}`);assert.ok(many.share > .2 && many.share < .6, `${many.share}`);assert.ok(kept.share < .06, `${kept.share}`);assert.ok(guns.share > .03 && guns.share < .35 && guns.sky.guns > 0 && guns.sky.craft === 0, `${guns.share}`);
 assert.equal(descent(3, {foe: 4, busy: true}).share, 0, 'fighters in a dogfight have no time for them');assert.deepEqual(descent(3, {foe: 4}), descent(3, {foe: 4}), 'the same again with the same seed');
});

test('another group joins the landing under way; nobody comes down twice', () => {
 const w = landed(world([[troopShip('P1')], [troopShip('P2', 8, 3)]], [[ship('munificent', 'M')]])), [g1, g2] = groups(w, 0), L = G.orderLanding(w, g1.id).landing, b = L.b, mine = () => b.units.filter(of(0)), sum = k => mine().reduce((n, u) => n + (u.kind === k ? u.n0 : 0), 0), one = [sum('inf'), sum('veh')], before = b.sides[0].initial;
 assert.equal(G.landingCheck(w, g1.id).why, 'busy', 'the first group has nothing more');assert.ok(G.landNow(b, 0));/* 2026-12-26 user「艦砲射撃と航空機の援護で上陸を始める形に」: else three minutes of it first */run(w, 120);assert.ok(mine().some(u => u.n > 0));const c = G.landingCheck(w, g2.id);assert.ok(c.ok && c.join === L);assert.equal(c.troops, one[0]);
 const r = G.orderLanding(w, g2.id, {live: true});assert.ok(r.ok && r.landing === L && r.joined > 0 && L.live && w.siege.tries === 1 && w.landings.length === 1);assert.deepEqual([sum('inf'), sum('veh')], one.map(n => n * 2));assert.ok(b.sides[0].initial > before * 1.9);assert.equal(b.sides[0].lift.craft.length, 7);assert.equal(L.units.length, 2);
 assert.equal(G.landingCheck(w, g2.id).why, 'busy');assert.equal(G.reinforce(b, 0, {forces: G.forcesFromRegiments(units(w, 0)[1].ground, 'empire', units(w, 0)[1].id)}), 0);assert.deepEqual([sum('inf'), sum('veh')], one.map(n => n * 2));
 assert.ok([...w.squads.values()].every(q => q.landing === L.id));assert.ok(texts(w).some(t => t.includes('揚陸部隊に増援')));
 const total = men(w, 0);G.landingEnd(w, L);assert.equal(total - men(w, 0), b.result.sides[0].troopsLost);assert.ok([...w.squads.values()].every(q => !q.landing));
 // ships whose hangar is not on record land by their seats, and lend them once
 const n = landed(world([[troopShip('P1', 8, 0, {air: []})], [troopShip('P2', 8, 0, {air: []})]], [[ship('munificent', 'M')]])), d = n.designs.get('procursator');d.info = {...d.info, stow: undefined};const [n1, n2] = groups(n, 0), nl = G.orderLanding(n, n1.id).landing;assert.ok(!nl.b.sides[0].lift.craft);const seats = nl.b.sides[0].lift.troops;assert.equal(G.landingCheck(n, n1.id).why, 'hold', 'only the vehicles are left, which no craft takes');
 assert.ok(G.orderLanding(n, n2.id).joined > 0);assert.equal(nl.b.sides[0].lift.troops, seats * 2);assert.equal(G.landingCheck(n, n2.id).why, 'hold');run(n, 60);assert.ok(nl.b.units.some(u => u.side === 0 && u.n > 0));
 // what had no craft to take it comes with a later one
 const veh = {kind: 'veh', key: 'atst', n: 2, name: '車両', src: {tag: 'a', ri: 0, bi: 0, ci: 1}}, inf = {kind: 'inf', troops: 100, name: '兵', src: {tag: 'a', ri: 0, bi: 0, ci: 0}}, q = G.createBattle({seed: 4, planet: {kind: 2}, sides: [{faction: 'empire', role: 'attack', forces: [inf, veh], lift: {craft: [{key: 'sentinel', n: 2, troops: 54, size: 0, box: null}]}}, {faction: 'cis', role: 'defend', forces: G.garrison('cis', 1)}]});
 assert.equal(q.sides[0].stranded.length, 1);assert.equal(G.reinforce(q, 0, {forces: [inf, veh], craft: [{key: WLC, n: 1}]}), 1, 'what had stayed behind comes with a craft that takes it');assert.equal(q.units.filter(u => u.side === 0).length, 2);
});

test('a ship that is lost takes what is aboard with it; one that is away waits', () => {
 const w = landed(world([[troopShip('P1', 24, 2)], [troopShip('P2', 24, 2)]], [[ship('munificent', 'M')]])), [g1, g2] = groups(w, 0), [p1, p2] = units(w, 0);w.siege.force = [{kind: 'inf', name: '守備隊', troops: 4000, obj: 1}];const L = G.orderLanding(w, g1.id).landing;G.orderLanding(w, g2.id);const b = L.b;for (const s of [0, 1]) G.command(b, s, 'hand');/* nobody goes anywhere: only the landing is looked at */const of1 = u => u.src?.tag === p1.id, aboard = f => b.units.filter(f).reduce((n, u) => n + (u.kind === 'inf' ? u.pending : 0), 0), ashore = f => b.units.filter(f).reduce((n, u) => n + (u.kind === 'inf' ? u.n : 0), 0);
 run(w, 150);for (let i = 0; i < 60 && !ashore(of1); i++) run(w, 5);/* 2026-12-27 (stage C) the walkers are shared out by which craft can take them, and the first out may be all vehicles */const down = ashore(of1), up = aboard(of1), had = men(w, 0);assert.ok(down > 0 && up > 0);
 p1.dead = true;run(w, 2);assert.equal(aboard(of1), b.landers.filter(q => q.lost == null).flatMap(q => q.cargo).reduce((n, c) => { const u = b.units.find(x => x.id === c.u);return n + (u.kind === 'inf' && of1(u) ? c.m - c.out : 0); }, 0), 'only those already on their way still come');assert.ok(ashore(of1) >= down);
 { const i = R.siegeInfo(w);assert.equal(i.ashore.troops + i.aboard.troops, ashore(() => true) - ashore(u => u.side === 1) + aboard(() => true), 'the page is told of those on their way too'); }
 assert.ok(b.log.some(l => /母艦とともに/.test(l.text)));for (const c of b.sides[0].lift.craft) if (c.src.unit === p1.id) assert.ok(c.gone || c.lost != null);
 // away: nothing more comes down from it until it is back
 p2.sys = (w.siege.sys + 1) % w.sector.systems.length;run(w, 800);// (the ramps are clear by then; 2026-12-27 450 s until the AT-ATs came along: two of the four craft take one each, the other two all the rest)
 const wait = aboard(u => u.src?.tag === p2.id), trips = b.sides[0].lift.craft.reduce((n, c) => n + c.trips, 0);assert.ok(wait > 0);run(w, 500);assert.ok(aboard(u => u.src?.tag === p2.id) === wait && trips === b.sides[0].lift.craft.reduce((n, c) => n + c.trips, 0));
 p2.sys = w.siege.sys;run(w, 420);assert.ok(b.sides[0].lift.craft.reduce((n, c) => n + c.trips, 0) > trips, 'back again its craft fly');
 G.landingEnd(w, L);assert.equal(had - men(w, 0), b.result.sides[0].troopsLost, 'the regiments of the lost ship too');
});

test('how it ends: taken, broken, spent, held; the defender\'s broken fleet ends nothing', () => {
 const fresh = (o = {}) => landed(world([[troopShip('P')], [ship('imperial2', 'I')]], [[ship('munificent', 'M')]], o)), check = w => { w.time += 6;R.checkResult(w);return w.result && [w.result.winner, w.result.reason]; }, last = w => { const t = texts(w).slice(-1)[0], en = T(t);assert.doesNotMatch(en.replace(/[甲乙]\S*/g, ''), /[\u3040-\u30ff\u3400-\u9fff]/, en);return t; };
 for (const [reason, t] of Object.entries(R.SIEGE_REASONS)) assert.doesNotMatch(T(t), /[\u3040-\u30ff\u3400-\u9fff]/, reason);
 { const w = fresh();for (const u of units(w, 1)) u.dead = true;assert.equal(check(w), null, 'the planet must be taken');w.siege.force = [{kind: 'inf', name: '守備隊', troops: 40, obj: 1}];const L = G.orderLanding(w, groups(w, 0)[0].id).landing;run(w, 3000);assert.equal(L.b.result?.winner, 0);
  assert.deepEqual([w.result.winner, w.result.reason, w.siege.state, w.sector.systems[w.siege.sys].held], [0, 'taken', 'taken', 0]);assert.match(last(w), /攻略した/);assert.equal(G.landingCheck(w, groups(w, 0)[0].id).why, 'held'); }
 { const w = fresh();for (const u of units(w, 0)) u.dead = true;assert.deepEqual(plain(check(w)), [1, 'break']);assert.equal(w.siege.state, 'held');assert.match(last(w), /艦隊が壊滅.*守り抜いた/); }
 { const w = fresh(), L = G.orderLanding(w, groups(w, 0)[0].id).landing;run(w, 100);for (const u of units(w, 0)) u.dead = true;assert.equal(check(w), null, 'those on the ground fight on');run(w, 4000);assert.ok(L.done);assert.ok(['taken', 'break'].includes(w.result.reason)); }
 { const w = fresh(), p = units(w, 0)[0];assert.equal(check(w), null);for (const q of w.squads.values()) if (q.home === p.id) { q.n = 0;q.state = 'lost'; }assert.deepEqual(plain(check(w)), [1, 'spent'], 'no landing craft');assert.match(last(w), /揚陸能力を失った/); }
 { const w = fresh(), p = units(w, 0)[0];p.ground = [];assert.deepEqual(plain(check(w)), [1, 'spent'], 'no troops'); }
 { const w = fresh({victory: {timeLimit: 900}});assert.equal(w.siege.timeLimit, 900);w.time = 890;assert.equal(check(w), null);const L = G.orderLanding(w, groups(w, 0)[0].id, {live: true}).landing;run(w, 30);assert.deepEqual([w.result.winner, w.result.reason, w.siege.state], [1, 'held', 'held']);assert.ok(L.done && L.b.result.winner === 1 && w.siege.landing === null);assert.ok(texts(w).some(t => /制限時間に達しました。.*守り抜いた/.test(t)));assert.equal(G.landingCheck(w, groups(w, 0)[0].id).why, 'over'); }
 { const w = landed(world([[ship('imperial2', 'I')]], [[ship('munificent', 'M')]]));assert.equal(w.siege.unfit, true);w.time = 600;assert.equal(check(w), null, 'without any landing force it is not over at once');for (const u of units(w, 0)) u.dead = true;assert.deepEqual(plain(check(w)), [1, 'break']); }
});

test('a landing force larger than one battle holds: the rest comes as places fall free, and is listed once', () => {
 const w = landed(world([[troopShip('P1', 40, 4), troopShip('P2', 40, 4)], [troopShip('P3', 8, 2)], [ship('procursator', 'P4', {ground: force('empire', 8)})]], [[ship('munificent', 'M')]])), [g, other, bare] = groups(w, 0), L = G.orderLanding(w, g.id).landing, b = L.b, sd = b.sides[0], live = () => b.units.filter(u => u.side === 0 && u.n + u.pending > 0).length, listed = () => sd.stranded.length;
 assert.equal(live(), G.RULES.maxUnits);const left = listed();assert.ok(left > 0);assert.equal(G.landingCheck(w, g.id).why, 'busy', 'no place for more');assert.equal(G.reinforce(b, 0, {forces: units(w, 0).slice(0, 2).flatMap(u => G.forcesFromRegiments(u.ground, 'empire', u.id))}), 0);assert.equal(listed(), left, 'the same ones are not listed again');
 for (const u of b.units.filter(u => u.side === 0).slice(0, 10)) { if (u.kind === 'inf') sd.lost.troops += u.pending;else sd.lost.vehicles[u.key] = (sd.lost.vehicles[u.key] || 0) + u.pending;u.pending = 0; }
 const c = G.landingCheck(w, g.id);assert.ok(c.ok && c.join === L);assert.equal(G.orderLanding(w, g.id).joined, 10);assert.equal(live(), G.RULES.maxUnits);assert.equal(listed(), left - 10);
 // what no craft takes does not stand in the way of those that can come
 const inf = n => ({kind: 'inf', troops: 100, name: '兵', src: {tag: 'a', ri: 0, bi: 0, ci: n}}), veh = n => ({kind: 'veh', key: 'atat', n: 1, name: '車両', src: {tag: 'a', ri: 0, bi: 1, ci: n}}), few = Array.from({length: G.RULES.maxUnits - 2}, (_, i) => inf(i)), q = G.createBattle({seed: 4, planet: {kind: 2}, sides: [{faction: 'empire', role: 'attack', forces: few, lift: {craft: [{key: 'sentinel', n: 2, troops: 54, size: 0, box: null}]}}, {faction: 'cis', role: 'defend', forces: G.garrison('cis', 1)}]});
 assert.equal(G.reinforce(q, 0, {forces: [veh(0), veh(1), veh(2), inf(900), inf(901), inf(902)]}), 2);assert.deepEqual(plain(q.sides[0].stranded.map(x => x.kind)), ['veh', 'veh', 'veh', 'inf']);
 // craft that are lost take nobody: men without any of their own have no way down
 const n = landed(world([[troopShip('P3', 8, 2)], [ship('procursator', 'P4', {ground: force('empire', 8)})]], [[ship('munificent', 'M')]])), [n1, n2] = groups(n, 0), nl = G.orderLanding(n, n1.id).landing;assert.ok(G.landingCheck(n, n2.id).ok);for (const c of nl.b.sides[0].lift.craft) c.lost = 0;assert.equal(G.landingCheck(n, n2.id).why, 'lift');
});

test('nobody lands on two planets at once; a ship that is away sends nobody by the timed sorties either', () => {
 const w = landed(world([[troopShip('P', 8, 4, {landers: [{craft: 'sentinel', n: 3}]})]], [[ship('munificent', 'M')]])), g = groups(w, 0)[0], p = units(w, 0)[0], s = w.sector.systems.find(s => s.pop > 0 && s.planet && s.planet.kind !== 3 && s.id !== w.siege.sys), go = id => { g.sys = p.sys = id;for (const q of p.squads) w.squads.get(q).sys = id; };
 go(s.id);assert.ok(G.orderLanding(w, g.id).ok, 'an ordinary landing elsewhere');go(w.siege.sys);assert.equal(G.landingCheck(w, g.id).why, 'troops', 'its men are down there');
 const n = landed(world([[troopShip('P1', 8, 0, {air: []})]], [[ship('munificent', 'M')]])), d = n.designs.get('procursator'), u = units(n, 0)[0];d.info = {...d.info, stow: undefined};const L = G.orderLanding(n, u.group).landing, down = () => L.b.units.reduce((k, q) => k + (q.side === 0 ? q.n0 - q.pending : 0), 0);assert.ok(!L.b.sides[0].lift.craft);run(n, 20);const first = down();assert.ok(first > 0);
 u.sys = (n.siege.sys + 1) % n.sector.systems.length;run(n, 600);assert.equal(down(), first);u.sys = n.siege.sys;run(n, 300);assert.ok(down() > first, 'back again they come');
});

test('craft that take only vehicles bring no men down, also for a design without a hangar record: no battle without an attacker', () => {
 const men = force('republic', 8);for (const r of men) for (const b of r.battalions) for (const c of b.companies) c.vehicles = {};
 const old = w => { for (const d of w.designs.values()) d.info = {...d.info, stow: undefined};return landed(w); }, one = (ground, craft) => old(world([[ship('venator', 'V', {ground, air: [{craft, n: 6}]})]], [[ship('munificent', 'M')]], {fa: 'republic', aiA: true}));
 assert.ok(C.craftLift('laatc').troops === 0 && C.craftLift('laat').troops > 0);
 const w = one(men, 'laatc'), g = groups(w, 0)[0], c = G.landingCheck(w, g.id);assert.equal(c.ok, false, c.why);assert.equal(R.groundHooks.canLand(w), false);assert.equal(G.orderLanding(w, g.id).ok, false);assert.equal(w.siege.landing, null);w.siege.unfit = false;w.time = 60;R.checkResult(w);assert.equal(w.result?.reason, 'spent');
 const v = one(men, 'laat'), o = G.orderLanding(v, groups(v, 0)[0].id);assert.ok(o.ok);assert.ok(o.landing.b.units.some(u => u.side === 0));
});

test('men in one group, craft in another: an AI is spent, a player can still put them together', () => {
 const empty = force('empire', 1);for (const r of empty) for (const b of r.battalions) for (const c of b.companies) { c.troops = 0;c.vehicles = {}; }
 for (const ai of [true, false]) {
  const w = landed(world([[ship('procursator', 'P1', {ground: force('empire', 8)})], [ship('procursator', 'P2', {ground: plain(empty), air: [{craft: WLC, n: 4}]})]], [[ship('munificent', 'M')]], {aiA: ai})), [a, b] = groups(w, 0);assert.deepEqual([a, b].map(g => G.landingCheck(w, g.id).why), ['lift', 'troops']);assert.equal(R.groundHooks.canLand(w), !ai);assert.equal(w.siege.unfit, ai);
  w.siege.unfit = false;w.time = 60;R.checkResult(w);assert.equal(w.result?.reason, ai ? 'spent' : undefined);if (!ai) { assert.ok(R.mergeGroups(w, a.id, b.id));assert.ok(G.landingCheck(w, a.id).ok); }
 }
});

test('a player who defends is side 0 of the ground battle and leads his garrison', () => {
 const w = landed(world([[ship('imperial2', 'I')]], [[ship('venator', 'V', {ground: force('republic', 8), air: [{craft: 'laat', n: 24}], landers: [{craft: 'laatc', n: 4}]})]], {fb: 'republic', siege: {attacker: 1, fort: 2}, aiB: true})), g = groups(w, 1)[0], r = G.orderLanding(w, g.id);assert.ok(r.ok, r.why);const L = r.landing, b = L.b;
 assert.deepEqual([L.att, L.own, R.siegeInfo(w).own], [1, 0, 'defend']);assert.deepEqual(plain(b.sides.map(s => [s.role, s.faction, s.ai, s.assist])), [['defend', 'empire', false, true], ['attack', 'republic', true, false]]);
 const u = b.units.find(u => u.side === 0 && u.kind === 'inf'), to = [u.pos[0] < 1500 ? u.pos[0] + 300 : u.pos[0] - 300, u.pos[1]], home = b.map.objectives[u.home].pos, from = u.pos.slice();run(w, 10);assert.equal(G.order(b, [u.id], {type: 'move', to}), 1);run(w, 120);assert.ok(hyp(u.pos[0] - from[0], u.pos[1] - from[1]) > 100 && u.byHand, 'he goes where he is told');
 assert.equal(G.order(b, [u.id], {type: 'auto'}), 1);assert.equal(u.byHand, false);run(w, 200);assert.ok(!u.n || hyp(u.pos[0] - home[0], u.pos[1] - home[1]) < 260 || u.order.type === 'attack', 'and back to his place');
 assert.ok(b.units.some(q => q.side === 1 && q.n > 0), 'the AI has landed');G.landingEnd(w, L);assert.equal(b.sides[1].role, 'attack');assert.equal(w.sector.systems[w.siege.sys].held, b.result.winner === 1 ? 1 : 0);
});

test('the attacking AI comes from afar, stays, lands, and takes a lightly held planet; the defending AI goes back to it', () => {
 const probe = world([[troopShip('P')]], [[ship('munificent', 'M')]]), sys = probe.siege.sys, near = probe.sector.systems.map(s => s.id).filter(id => id !== sys).sort((a, b) => R.routeCost(probe.sector, a, sys) - R.routeCost(probe.sector, b, sys));
 const w = world([{ships: [troopShip('P', 16, 6)], deploy: {sys: near[0]}}], [{ships: [ship('munificent', 'M')], deploy: {sys: near[1]}}], {siege: {attacker: 0, sys, fort: 1}, aiA: true, aiB: true});w.siege.force = w.siege.force.filter(q => q.kind === 'inf').slice(0, 1);const p = units(w, 0)[0];
 const g = groups(w, 0)[0], e = groups(w, 1)[0];assert.deepEqual([g.sys, e.sys], [near[0], near[1]]);for (let t = 0; t < 40; t += 4) R.step(w, 4);for (const x of [g, e]) assert.equal((x.spool || x.transit || x.waitJump)?.dest, sys, 'both make for the planet');
 for (const u of units(w, 1)) u.dead = true; Object.assign(g, {spool: null, waitJump: null, sys, arrivedAt: w.time});p.sys = sys;delete p.jump;for (const q of w.squads.values()) if (q.home === p.id) q.sys = sys;/* (charging the drive takes this ship 40 minutes) */for (let t = 0; !w.siege.landing && t < 120; t += 4) R.step(w, 4);assert.ok(w.siege.landing && w.siege.landing.b.sides[0].ai, 'and lands');run(w, 3400);assert.deepEqual([w.result?.winner, w.result?.reason], [0, 'taken']);
 // against odds it waits a while with its landing; the defender does not go after an enemy elsewhere
 const o = landed(world([[troopShip('P')]], [[ship('invisible_hand', 'H')]], {aiA: true, aiB: true})), c = () => { o.sides[0].tc = new Map();for (const u of units(o, 1)) o.sides[0].tc.set(u.id, {st: 5, cap: 5, sys: o.siege.sys, pos: u.pos, t: 0, time: 0}); };o.time = 100;c();R.groundHooks.siege(o);const first = !!o.siege.landing;o.time = R.SIEGE.ai.wait + 100;c();R.groundHooks.siege(o);assert.ok(!first && o.siege.landing);
});

test('what the page is told of a siege', () => {
 const w = landed(world([[troopShip('P')]], [[ship('munificent', 'M')]])), i = R.siegeInfo(w), g = groups(w, 0)[0];assert.equal(R.siegeInfo(world([[troopShip('P')]], [[ship('munificent', 'M')]], {siege: undefined})), null);
 assert.deepEqual([i.sys, i.name, i.attacker, i.defender, i.own, i.state, i.fort, i.landing, i.objectives, i.contested, i.unfit], [w.siege.sys, w.sector.systems[w.siege.sys].name, 0, 1, 'attack', 'open', 1, null, null, true, false]);assert.equal(i.aboard.troops, men(w, 0));assert.deepEqual(plain(i.ashore), {troops: 0, vehicles: 0});assert.ok(i.garrison.troops > 0 && i.garrison.vehicles > 0 && i.garrison.forts === 3 && i.garrison.keep);
 const L = G.orderLanding(w, g.id).landing;assert.ok(G.landNow(L.b, 0));/* 2026-12-26 as above */run(w, 200);const k = R.siegeInfo(w), lost = L.b.sides[0].lost;assert.equal(k.landing, L);assert.equal(k.state, 'fight');assert.deepEqual(plain(k.objectives), [1, 1, 1]);assert.ok(k.ashore.troops > 0);assert.equal(k.ashore.troops + k.aboard.troops + lost.troops, i.aboard.troops);assert.equal(k.ashore.vehicles + k.aboard.vehicles + Object.values(lost.vehicles).reduce((n, v) => n + v, 0), i.aboard.vehicles);
 for (const u of units(w, 1)) u.dead = true;assert.equal(R.siegeInfo(w).contested, false);const t = performance.now();for (let n = 0; n < 200; n++) R.siegeInfo(w);assert.ok((performance.now() - t) / 200 < 5);
});

// ---------- 2026-12-26 user「艦砲射撃と航空機の援護で上陸を始める形に」 ----------
const FOE = [[ship('munificent', 'M', {air: []})]], BOMBER = Object.keys(R.CRAFT).find(k => R.CRAFT[k].role === 'bomber' && /TIE/.test(R.CRAFT[k].name)), forts = b => b.units.filter(u => u.side === 1 && u.kind === 'fort'), hpOf = b => forts(b).reduce((n, u) => n + (u.n > 0 ? u.hp : 0), 0);
test('a landing starts with the guns of the ships overhead and the aircraft; the craft come down when they have done their work', () => {
 const w = landed(world([[troopShip('P', 16, 6, {air: [{craft: WLC, n: 6}, {craft: ESCORT, n: 24}, {craft: BOMBER, n: 12}]}), ship('imperial2', 'I', {air: []})]], FOE)), L = G.orderLanding(w, groups(w, 0)[0].id).landing, b = L.b, sd = b.sides[0], K = G.SUPPORT, before = hpOf(b), men0 = b.units.filter(u => u.side === 1 && u.kind === 'inf').reduce((n, u) => n + u.n, 0);
 /* 2026-12-28 expectation changed (user「実際にそこに射撃して」, docs/orbital-bombardment-2026-12-28.md): the ships go to their places first; the spread is that of their own guns over the 240 km down, metres and not 100 to 250 m; was: K.altM (40 km) and the reach of the fleet battle's shortened space */assert.equal(b.support.ships.length, 0);assert.equal(b.support.coming.length, 2);for (const u of units(w, 0)) assert.deepEqual([u.fireMission.kind, u.fireMission.landing, u.order.type, u.order.mission], ['ground', L.id, 'move', 'ground']);onPost(w);R.groundHooks.landing(w, 2);assert.equal(b.support.ships.length, 2);assert.ok(b.support.ships.every(q => q.guns === undefined/* 2026-12-28 expectation changed (user「地上支援力として数値を出さなくていい」): no count of guns; was q.guns > 5 */ && q.sigma > 2 && q.sigma < 30 && q.fall > .5 && q.fall < 1.5), JSON.stringify(b.support.ships));assert.equal(b.support.cover, 24);assert.equal(b.support.craft.strike, BOMBER);assert.equal(sd.hold, K.prep);assert.equal(b.timeLimit, G.RULES.timeLimit + K.prep, 'the battle is longer by it');
 assert.equal(R.siegeInfo(w).support.hold, K.prep - b.time);assert.match(b.log.map(l => l.text).join(), /艦砲射撃（2 隻）と航空攻撃を開始/);
 run(w, 20);/* 2026-12-28 100 s before: the gun positions are gone sooner now that the shots go where the guns are laid, and then the craft need not wait */assert.equal(b.landers.length, 0, 'nobody is on the way yet');assert.ok(hpOf(b) < before * .97, `${hpOf(b)} of ${before}`);assert.ok(sd.air.used > 0 && sd.air.used <= Math.ceil(sd.air.sorties / 2), 'half of the sorties are kept');assert.ok(forts(b).some(u => u.sup > .2), 'they keep their heads down');assert.equal(sd.lost.troops, 0);
 run(w, 190);assert.ok(sd.hold <= K.prep && b.landers.some(q => q.t1 >= sd.hold && q.t1 < sd.hold + 70) || sd.sorties > 0);assert.ok(b.units.some(u => u.side === 0 && u.n > 0), 'and down they come');
 const men1 = b.units.filter(u => u.side === 1 && u.kind === 'inf').reduce((n, u) => n + u.n, 0);assert.ok(men1 > men0 * .6, 'the garrison is not wiped out from orbit');
 // the same again, to the digit
 const twice = () => { const w = landed(world([[troopShip('P', 16, 6), ship('imperial2', 'I')]], FOE)), b = G.orderLanding(w, groups(w, 0)[0].id).landing.b;run(w, 300);return JSON.stringify(b.units.map(u => [u.key, u.n, u.hp, u.pos])); };assert.equal(twice(), twice());
});

test('no guns for the ground while an enemy ship is near; without anything to prepare it with the landing starts at once', () => {
 const w = landed(world([[troopShip('P', 16, 6, {air: [{craft: WLC, n: 6}]})]], FOE)), [p] = units(w, 0), [m] = units(w, 1), g = groups(w, 0)[0], look = id => G.supportOver(w, {id, sys: w.siege.sys, side: 0, att: 0});
 m.pos = [p.pos[0] + 2e4, p.pos[1], p.pos[2]];assert.deepEqual([look().ships.length, look().busy], [0, 1]);assert.equal(R.siegeInfo(w).support.busy, 1);const L = G.orderLanding(w, g.id).landing;assert.equal(L.b.sides[0].hold, undefined);assert.equal(L.b.timeLimit, G.RULES.timeLimit);R.groundHooks.landing(w, 2);assert.ok(L.b.landers.length > 0, 'they go at once');
 assert.equal(G.bombard(L.b, 0, [1500, 700]), false, 'no ship has the time');m.pos = [p.pos[0] + 2e5, 0, 0];R.groundHooks.landing(w, 2);assert.equal(L.b.support.coming.length, 1, 'the sky is clear again');onPost(w);R.groundHooks.landing(w, 2);assert.equal(L.b.support.ships.length, 1, 'and at its place it is ready');assert.equal(G.bombard(L.b, 1, [1500, 700]), false);assert.ok(G.bombard(L.b, 0, [1500, 700]));
 const shells = [];for (let i = 0; i < 10; i++) { run(w, 2);shells.push(...L.b.shells); }assert.ok(shells.length > 5, 'under fire');/* 2026-12-28 they are down within a second: seen as they fly */const mid = shells.reduce((n, s) => [n[0] + s.at[0] / shells.length, n[1] + s.at[1] / shells.length], [0, 0]);assert.ok(hyp(mid[0] - 1500, mid[1] - 700) < 250, 'where it was told to');
 // a ship whose guns are gone gives none, and one whose fire control is gone scatters its shots
 const sigma = look(L.id).ships[0].sigma;p.p.modules.forEach((x, i) => { if (x.k === 'fire') p.mods[i] = 0; });assert.ok(look(L.id).ships[0].sigma > sigma * 1.2);p.p.modules.forEach((x, i) => { if (x.k === 'weapon') p.mods[i] = 0; });assert.equal(look(L.id).ships.length, 0);
});

test('the shots fall among friend and foe; by itself the fire keeps away from the own men', () => {
 const b = G.createBattle({seed: 6, planet: {kind: 2}, sides: [{faction: 'empire', role: 'attack', ai: true, forces: [{kind: 'inf', troops: 144, name: '歩兵'}], lift: null}, {faction: 'cis', role: 'defend', ai: true, forces: [{kind: 'fort', name: '陣地', obj: 0}, {kind: 'inf', troops: 144, name: '守備', obj: 0}]}]}), [own, fort] = b.units;
 G.start(b);b.support = {side: 0, ships: [G.supportShip({id: 's', name: '甲', p: D.imperial2.p})]/* 2026-12-28 the shots leave a ship's own guns: was {guns: 20, sigma: 60, fall: 6} */, busy: 0, cover: 0, craft: {}};for (const u of b.units) u.order = {type: 'hold'};own.pos = [fort.pos[0], fort.pos[1] + 60];
 G.command(b, 0, 'hand');b.sides[0].ai = false;b.sides[0].assist = true;for (let i = 0; i < 30; i++) G.step(b, 1);assert.ok(!b.shells?.length, 'too near to its own men');assert.ok(G.bombard(b, 0, fort.pos));const n = own.n, hp = fort.hp;for (let i = 0; i < 40; i++) G.step(b, 1);assert.ok(own.n < n && (fort.n === 0 || fort.hp < hp), 'told to, it fires all the same, and hits both');
});

test('an aircraft shot down over the ground is one less in its squadron', () => {
 const w = landed(world([[troopShip('P', 16, 6, {air: [{craft: WLC, n: 6}, {craft: ESCORT, n: 24}, {craft: BOMBER, n: 12}]})]], FOE)), count = k => [...w.squads.values()].filter(q => q.craft === k).reduce((n, q) => n + q.n, 0), had = [count(ESCORT), count(BOMBER)], L = G.orderLanding(w, groups(w, 0)[0].id).landing, sd = L.b.sides[0];sd.air.lost = 2;sd.coverLost = 3;G.landingEnd(w, L);
 assert.deepEqual([count(ESCORT), count(BOMBER)], [had[0] - sd.coverLost, had[1] - sd.air.lost]);assert.ok(sd.coverLost >= 3 && sd.air.lost >= 2);
});
