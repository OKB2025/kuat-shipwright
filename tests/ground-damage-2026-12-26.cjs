'use strict';
// 2026-12-26 (user「段Bを始めて」,「モジュール貫通式は単体で出して撃破させる」, the draft's stage B; docs/ground-damage-2026-12-26.md) On real land a hit on a vehicle that has a design is worked out with the fleet battle's armour and
// modules, on that one vehicle: which of the platoon is struck, and where, goes by what the shooter sees of it; guns and legs that are lost stay lost; one that has lost a leg fights on where it stands. The records it takes
// are made beforehand (Core.vehicleBattleRecord, data/examples/<key>/battle.json.gz) and handed to Ground.body; without them the vehicles have hit points as before.
const {test} = require('node:test'), assert = require('node:assert/strict'), crypto = require('node:crypto'), fs = require('node:fs'), path = require('node:path'), vm = require('node:vm'), zlib = require('node:zlib');
const root = path.resolve(process.env.KS_TEST_ROOT || path.join(__dirname, '..')), KEYS = ['at_at', 'at_st'], gz = f => zlib.gunzipSync(fs.readFileSync(path.join(root, 'data/examples', f))).toString();
function GENERIC(o) { const d = o.G.exampleDesign('t2b');return o.G.registerVehicleDesign({...d, id: 'generic', example: undefined, name: 'Generic tank', body: {...d.body, L: 7.5, W: 6, H: 2.6}, crew: 2}); }/* 2026-12-30 (docs/new-republic-vehicles-2026-12-30.md) the T2-B has a design now; this is the figure-only one that stood here, as a player's own */
function game(records = true) {
 const context = vm.createContext({console, structuredClone, performance});for (const f of ['data/reference.js', 'data/imperial2.js', 'data/fleet.js', 'js/core.js']) vm.runInContext(fs.readFileSync(path.join(root, f), 'utf8'), context, {filename: f});
 const x = vm.runInContext('({C:Core,R:Rts,G:Ground,F:YardFleetData})', context);x.parse = vm.runInContext('JSON.parse', context);x.body = k => x.G.body(k, x.parse(gz(k + '/battle.json.gz')));if (records) x.bodies = Object.fromEntries(KEYS.map(k => [k, x.body(k)]));x.tank = GENERIC(x);return x;
}
const on = game(), {C, G} = on, plain = v => JSON.parse(JSON.stringify(v)), dice = s => () => { s = s + 0x6D2B79F5 | 0;let t = Math.imul(s ^ s >>> 15, 1 | s);t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;return ((t ^ t >>> 14) >>> 0) / 4294967296; };
const FLAT = {at: () => [0, null]}, veh = (key, n, more = {}) => ({kind: 'veh', key, n, name: key + more.name, ...more});
const start = (x, seed, a, d, land = FLAT) => { const b = x.G.createBattle({seed, planet: {kind: 6}, land, sides: [{faction: 'empire', ai: true, role: 'attack', forces: a}, {faction: 'cis', ai: true, role: 'defend', forces: d}]});x.G.start(b);return b; };
const state = b => crypto.createHash('sha256').update(JSON.stringify([G.summary(b), b.falls, b.log, b.units.map(u => [u.id, u.hp, u.n, u.cd, u.ammo, u.pos, !!u.fixed, (u.line || []).map(q => [q.id, q.x, q.y, q.h, q.sore])]), b.rand()])).digest('hex');
const TANKS = [0, 1, 2].map(obj => veh(on.tank, 3, {obj}))/* 2026-12-27 a tank that no design stands for: AATs till then, which go by theirs now (docs/ground-every-vehicle-2026-12-27.md) */, WALKERS = [veh('atat', 4), veh('atst', 4)];

test('every vehicle with a ground record has its battle record, of its present design and by the present rules', () => {
 const E = Object.entries(on.F.blueprints).filter(([, e]) => e.ground);assert.deepEqual(E.map(([k]) => k).sort(), ['aat', 'at_act', 'at_ap', 'at_ar', 'at_at', 'at_ha', 'at_pt', 'at_rt', 'at_se', 'at_sp', 'at_st', 'at_st_a', 'at_sw', 'at_te', 'av_7', 'b2_heavy_gun', 'barc_speeder', 'broadsword_mavr', 'broadsword_mavr_aa', 'broadsword_mavr_howitzer', 'broadsword_mavr_missile', 'broadsword_mavr_rail', 'chariot_lavr', 'chariot_lavr_apc', 'chariot_lavr_turret', 'dsd1', 'hag', 'hag_m', 'havw_a6', 'hcvw_a6', 'ig_227', 'j_1', 'lm_432', 'mtt', 'og_9', 'sabre_tank', 'scythe_havr', 'scythe_havr_rail', 'spha_rail', 'spha_t', 't2_apc', 't2_b', 't2c_laser', 't2c_railgun', 'tx_130']);
 for (const [k, e] of E) {
  const raw = fs.readFileSync(path.join(root, 'data/examples', k, 'battle.json.gz')), text = zlib.gunzipSync(raw).toString(), rec = JSON.parse(text), sha = b => crypto.createHash('sha256').update(b).digest('hex');
  assert.equal(e.battle.sha256, sha(raw));assert.equal(e.battle.jsonSha256, sha(text));assert.ok(raw.length <= 1e6/* 2026-12-27 (stage C, ★ a record 1 MB; old: 3e6, then 2e6 with the finely built ones kept coarser): the records leave out what no strike reads, tests/ground-records-2026-12-27.cjs */, `${k}: ${raw.length} bytes`);assert.equal(rec.format + rec.v, 'ks-vehicle-battle2'/* 2026-12-27 (old: 1) the faces of a body in one list */);assert.equal(rec.key, k);
  assert.equal(rec.modelKey, C.profileModelKey(C.storedKinds(rec))/* 2026-12-27 (old: the key over every kind): guns were added to the list since the records were made, and a record stays good over the kinds it names, as in part-kinds-2026-12-23 */);assert.equal(rec.blueprintSha256, JSON.parse(fs.readFileSync(path.join(root, 'data/examples', k, 'ground.json'), 'utf8')).blueprintSha256);
  if (!KEYS.includes(k)) continue;const p = on.bodies[k], own = G.vehicleProfile(k === 'at_at' ? 'atat' : 'atst');assert.equal(own.ref, k);assert.equal(p.legs.length, own.legs);assert.deepEqual(plain(p.guns.map(g => g.length)), plain(own.weapons.map(w => w.count)));
 }
});

test('the record of the small walker is what is worked out of its design now', () => {
 const rec = on.parse(gz('at_st/battle.json.gz')), now = C.vehicleBattleRecord(C.deserialize(on.parse(gz('at_st/design.json.gz'))));assert.deepEqual(plain(now), plain({profile: rec.profile, V: rec.V}));
 // JSON has no infinity: what is endless in it (the hull's hits, which Core.vehicleBody puts back) is that and nothing else.
 const endless = new Set(), look = (o, p) => { if (typeof o === 'number') { if (!Number.isFinite(o)) endless.add(p); } else if (o && typeof o === 'object') for (const k of Object.keys(o)) look(o[k], Array.isArray(o) ? p + '[]' : p ? p + '.' + k : k); };
 look(now, '');assert.deepEqual([...endless], ['profile.modules[].hits']);assert.equal(C.vehicleBody(on.parse(gz('at_st/battle.json.gz'))).modules.find(m => m.k === 'hull').hits, Infinity);
});

test('without the records the vehicles have hit points, and a record that comes during a battle changes nothing in it', () => {
 const off = game(false), b = start(off, 5, WALKERS, TANKS), late = start(off, 5, WALKERS, TANKS);assert.ok(b.units.every(u => !u.body));
 for (let i = 0; i < 12; i++) { off.G.step(b, 1);off.G.step(late, 1); }for (const k of KEYS) off.body(k);assert.equal(state(b), state(late));const twin = start(game(false), 5, WALKERS, TANKS);for (let i = 0; i < 12; i++) G.step(twin, 1);
 for (let i = 0; i < 60; i++) { off.G.step(b, 1);G.step(twin, 1); }assert.equal(off.G.summary(b).units.length, G.summary(twin).units.length);assert.equal(b.units.some(u => u.fixed || u.body), false);assert.ok(b.units.some(u => u.kind === 'veh' && u.n > 0 && u.hp < u.hpEach), 'they wear');
 assert.ok(start(off, 5, WALKERS, TANKS).units.filter(u => u.body).length > 0, 'the next battle has them');
});

test('of two vehicles the one of which more is seen is struck more often, and one behind a hill is not', () => {
 const p = on.bodies.at_at, S = [1000, 6, 0], N = 1500, rows = cut => [{pos: [0, p.height / 2, -20], yaw: 0, cut: -Infinity}, {pos: [0, p.height / 2, 20], yaw: Math.PI / 2, cut}], share = (r, seed) => { const rand = dice(seed);let k = 0, n = 0;for (let i = 0; i < N; i++) { const h = C.outlineHit(p, r, S, null, rand);if (h) { n++;if (h.row === r[1]) k++; } }return [k / n, n]; };
 // What is seen of each: the share of lines through its outline that strike it, times the outline.
 const seen = r => { let n = 0;const M = 60, y0 = p.height / 2;for (let i = 0; i < M; i++) for (let j = 0; j < M; j++) { const z = r.pos[2] + (i + .5 - M / 2) / M * 30, y = (j + .5) / M * p.height, u = {p, pos: r.pos, yaw: r.yaw, ship: null};if (C.surfaceRayHit(u, [200, y, z], [-200, y, z])) n++; }return n; };
 const r = rows(-Infinity), [front, side] = r.map(seen), [k, n] = share(r, 1);assert.equal(n, N);assert.ok(side > front * 1.5, `${side} against ${front}`);assert.ok(Math.abs(k - side / (side + front)) < .05, `struck ${k.toFixed(3)}, seen ${(side / (side + front)).toFixed(3)}`);
 assert.deepEqual(share(rows(p.height), 2), [0, N]);
 // Behind a rise that hides its legs it is struck over the rise only.
 const rand = dice(3), half = rows(0);for (let i = 0; i < 200; i++) { const h = C.outlineHit(p, [half[1]], S, null, rand);assert.ok(h.point[1] > -1.5, `${h.point[1]}`); }
});

test('what comes from ahead strikes the end the guns are at, what comes from behind the other', () => {
 for (const key of ['at_at', 'at_st']) {
  const p = C.vehicleBody(on.parse(gz(`${key}/battle.json.gz`))), guns = p.modules.filter(m => m.k === 'weapon'), mean = x => { const r = dice(5);let n = 0, sum = 0;for (let i = 0; i < 200; i++) { const h = C.outlineHit(p, [{pos: [0, 0, 0], yaw: 0, cut: -Infinity}], [x, 2, 0], null, r);if (h) { n++;sum += h.point[0]; } }assert.ok(n > 150);return sum / n; };
  assert.ok(guns.length && guns.every(m => m.at > .5), key);const a = mean(800), z = mean(-800);assert.ok(a > z + .1 * p.len, `${key}: ${a} ahead, ${z} behind`);
 }
});
test('guns and legs that are lost stay lost, and one without a leg fights on where it stands', () => {
 let guns = 0, legs = 0, shots = 0, falls = 0;
 for (let seed = 1; seed <= 6; seed++) {
  const b = start(on, seed, WALKERS, TANKS), stands = new Map(), up = new Map(), key = new Map();
  while (!b.result && b.time < 900) {
   G.step(b, 1);const all = [];
   for (const u of b.units) {
    if (!u.body) continue;if (u.n > 0) assert.equal(u.hp, u.hpEach, 'no hit points');assert.equal(u.n, u.line.length);assert.equal(u.join && b.units.find(x => x.id === u.join)?.fixed || false, false, 'nobody follows one that stands');key.set(u.id, u.key);
    for (const q of u.line) {
     if (!q.v) continue;all.push(q);const l = C.legFrames(q.v).filter(l => !(l.s > 0)).length, n = G.gunsOf(u);assert.equal(q.v.dead || q.v.out || false, false, 'what stands is not lost');assert.ok(l * 2 <= u.body.legs.length && !(l && !q.v.p.guns.flat().some(m => q.v.mods[m] > 0)));
     const k = q.v.p.guns.flat().filter(m => q.v.mods[m] > 0).length;assert.ok(k <= (up.get(q.id) ?? k), 'no gun comes back');if (k < (up.get(q.id) ?? q.v.p.guns.flat().length)) guns++;up.set(q.id, k);assert.ok(n.up <= n.all);
     if (l) { assert.ok(u.fixed && u.n === 1, 'it is a unit of its own');if (!stands.has(q.id)) { legs++;stands.set(q.id, [q.x, q.y, q.h]); }assert.deepEqual([q.x, q.y, q.h], stands.get(q.id));assert.equal(G.doing(b, u), 'lame');assert.equal(G.order(b, [u.id], {type: 'move', to: [1500, 1000]}), 0); }
     for (const p of q.sore || []) assert.ok(p.every((v, i) => Math.abs(v) < Math.max(u.prof.dims[0], u.prof.dims[2]) * .75));
    }
   }
   for (const f of b.fx) if (f.on && !f.seen) { f.seen = true;assert.ok(f.on.length > 0);for (const h of f.on) assert.ok(typeof h.c === 'string' && h.p.length === 3 && h.p.every(Number.isFinite)); }
   shots += b.fx.filter(f => b.units.some(u => u.fixed && u.id === f.u && f.t === b.time)).length;
  }
  for (const s of [0, 1]) { const lost = b.sides[s].lost.vehicles, gone = {};for (const u of b.units) if (u.side === s && u.line) for (const q of u.left ? [...u.gone, ...u.line] : u.gone) gone[u.key] = (gone[u.key] || 0) + 1;assert.deepEqual(plain(gone), plain(lost), `seed ${seed}`); }falls += b.falls?.length || 0;
 }
 assert.ok(guns > 2, `guns lost ${guns}`);assert.ok(legs > 2, `legs lost ${legs}`);assert.ok(falls > 6);
});

test('a battle is the same twice and at every step size', () => {
 const run = size => { const b = start(on, 11, WALKERS, TANKS);while (!b.result && b.time < 600) G.step(b, size);return state(b); }, a = run(1);assert.equal(run(1), a);assert.equal(run(60), a);
});

// A battle in which a walker comes under light fire, and of which the test takes a part away; the next hit makes the count.
const hurt = (what, n = 2) => {
 const b = start(on, 21, [veh('atat', n)], [veh('ig227', 2, {obj: 0}), veh('ig227', 2, {obj: 1})]), u = b.units.find(u => u.key === 'atat' && u.n === n), q = u.line[0], v = q.v = C.fleetUnit(q.id, u.prof.ref, u.body, 0);what(v, u);const was = u.id;
 for (let i = 0; i < 400 && !b.result; i++) { G.step(b, 1);if (b.units.some(x => x.fixed && x.line[0] === q) || q.gone != null || q.hurt) break; }return {b, q, v, u: b.units.find(x => x.line?.includes(q)) || null, home: b.units.find(x => x.id === was)};
};
const noGuns = v => { for (const m of v.p.guns.flat()) v.mods[m] = 0; }, noLegs = (v, l) => { const f = C.legFrames(v);for (const i of l) f[i].s = 0; };

test('what a loss leaves: a leg, a leg and the guns, the guns, more than half of the legs', () => {
 const one = hurt(v => noLegs(v, [1]));assert.equal(one.u.fixed, true);assert.notEqual(one.u.id, one.home.id);assert.equal(one.u.n, 1);
 const two = hurt(v => noLegs(v, [0, 3]));assert.equal(two.u?.fixed, true, 'half of them');assert.ok(hurt(v => noLegs(v, [0, 1, 2])).q.gone != null, 'three of four');assert.ok(hurt(v => { noGuns(v);noLegs(v, [2]); }).q.gone != null, 'nothing left to fight with');
 const bare = hurt(noGuns);if (bare.q.gone == null) { assert.ok(!bare.u.fixed);const left = q => q.v ? bare.u.body.guns.flat().filter(m => q.v.mods[m] > 0).length : 4;assert.equal(left(bare.q), 0);assert.deepEqual(plain(G.gunsOf(bare.u)), {up: bare.u.line.filter(q => q.gone == null).reduce((n, q) => n + left(q), 0), all: 4 * bare.u.n}); }/* 2026-12-30 (docs/doors-that-open-2026-12-30.md) counted on the vehicles: was 4 × (n − 1), and with the AT-AT's side doors the same shots take one gun of the other as well */
});

test('a gun that is lost does not fire: the platoon\'s fire and its strength go by the guns it has', () => {
 const b = start(on, 31, [veh('atat', 2)], [veh('aat', 1, {obj: 0})]), u = b.units.find(u => u.body), full = G.strengthOf(u);assert.deepEqual(plain(G.gunsOf(u)), {up: 8, all: 8});
 for (const q of u.line) q.v = C.fleetUnit(q.id, u.prof.ref, u.body, 0);const G0 = u.body.guns[0];for (const m of G0) u.line[0].v.mods[m] = 0;const half = G.strengthOf(u);assert.equal(G.gunsOf(u).up, 8 - G0.length);assert.ok(half < full && half > 0, `${half} of ${full}`);for (const q of u.line) noGuns(q.v);assert.equal(G.gunsOf(u).up, 0);assert.equal(G.strengthOf(u), 0);
 const n = b.fx.filter(f => f.u === u.id).length;for (let i = 0; i < 60 && !b.result; i++) G.step(b, 1);assert.equal(b.fx.filter(f => f.u === u.id).length, n, 'it does not fire');
});

test('who gives up the field leaves behind on it what cannot walk; the winner brings it home', () => {
 for (const loser of [0, 1]) {
  const {b, u} = hurt(v => noLegs(v, [1])), before = b.sides[0].lost.vehicles.atat || 0;assert.ok(u.fixed && !b.result);G.withdraw(b, loser);const now = b.sides[0].lost.vehicles.atat || 0, stood = b.units.filter(x => x.fixed && x.side === 0 && x.n > 0 && x.key === 'atat').length;
  assert.equal(now - before, loser === 0 ? stood : 0);assert.equal(b.result.sides[0].vehiclesLost.atat || 0, now);
 }
});

test('the losses go to the companies the vehicles came from', () => {
 const reg = on.R.makeRegiment('empire', '第1連隊', on.R.STORM_REGIMENT);reg.battalions = reg.battalions.slice(0, 1);const b = start(on, 41, G.forcesFromRegiments([reg], 'empire', 'A'), TANKS);
 while (!b.result && b.time < 1200) G.step(b, 60);G.withdraw(b, 0);const all = k => reg.battalions.flatMap(q => q.companies).reduce((n, c) => n + (c.vehicles?.[k] || 0), 0), had = {atat: all('atat'), atst: all('atst')}, lost = plain(b.sides[0].lost.vehicles), out = G.applyLosses(b, 0, [reg], 'A');assert.ok(lost.atat || lost.atst);assert.deepEqual(plain(out.vehicles), lost);for (const k of ['atat', 'atst']) assert.equal(all(k), had[k] - (lost[k] || 0));
});

// A siege: the vehicles come down from the ships a few at a time. Whenever one stands there alone and the rest of its platoon is still to come, the test takes a leg of it away.
test('in a siege one that loses a leg before its platoon is down stays behind, the rest comes after it, and every vehicle is accounted for', () => {
 const {R} = on, D = on.F.designs, cars = regs => { const n = {};for (const r of regs) for (const B of r.battalions) for (const c of B.companies) for (const [k, v] of Object.entries(c.vehicles || {})) if (v) n[k] = (n[k] || 0) + v;return n; }, sum = (a, b) => { const o = {...a};for (const [k, v] of Object.entries(b)) o[k] = (o[k] || 0) + v;for (const k of Object.keys(o)) if (!o[k]) delete o[k];return o; };
 const design = k => ({key: k, name: k, faction: D[k].faction, p: C.emptyDesignProfile(C.referenceSpeedProfile(D[k].p, k)), info: D[k].info}), had = R.groundHooks.land;let alone = 0, stood = 0, after = 0, rounds = 0;
 try {
  R.groundHooks.land = () => ({kind: 6, land: FLAT});
  for (let seed = 3; seed <= 5 || seed <= 20 && !(alone > 0 && stood > 0 && after > 0 && rounds > 0); seed++) {/* 2026-12-27 was the first three: a walker with rounds is seldom among those that stand there now (docs/ground-every-vehicle-2026-12-27.md), so it goes on until one is */
   const ground = [R.makeRegiment('empire', '第1連隊', R.STORM_REGIMENT)], fleet = l => ({ctgs: l.length ? [{name: '艦隊', tgs: [{name: '群', ships: l}]}] : []}), w = R.createWorld({region: 'kuat', seed, designs: [design('procursator')], siege: {attacker: 0, fort: 3}, sides: [{faction: 'empire'}, {faction: 'cis'}], fleets: [fleet([{design: 'procursator', name: '甲', air: [{craft: require('./helpers/test-lander.cjs')(R)/* 2026-12-29 the game's Walker Landing Craft is gone; the tests keep its figures */, n: 4}/* 2026-12-27 (6 before) an AT-AT has its craft to itself: with four craft the AT-STs come in the next wave, when the way is clear, and not one by one before the guns */], ground, troops: 0, landers: []}]), fleet([])]});
   for (const u of w.units.values()) delete u.warp;const g = [...w.groups.values()].find(g => g.side === 0), of = () => cars([...w.units.values()].filter(u => u.side === 0).flatMap(u => u.ground || [])), before = of(), r = G.orderLanding(w, g.id);assert.ok(r.ok, r.why);const b = r.landing.b, marked = new Map();assert.ok(b.built.size === 2 && b.units.some(u => u.body && u.pending > 0));
   for (let t = 0; t < 4500 && !b.result; t++) {
    w.time += 1;R.groundHooks.landing(w, 1);
    for (const u of b.units) if (u.side === 0 && u.body && u.landed && u.n === 1 && u.pending > 0 && !u.fixed && !marked.has(u.line[0].id) && [...marked.values()].filter(id => b.units.find(x => x.id === id).key === u.key).length < 2) { const q = u.line[0];q.v ||= C.fleetUnit(q.id, u.prof.ref, u.body, 0);C.legFrames(q.v)[0].s = 0;marked.set(q.id, u.id);alone++; }
    // It keeps the rounds of one, no more: those of the others, still to come, are theirs.
    for (const u of b.units) if (u.fixed && u.line.length && marked.has(u.line[0].id) && marked.get(u.line[0].id) !== u.id) u.prof.weapons.forEach((w, i) => { if (w.ammo) { rounds++;assert.ok(u.ammo[i] <= w.ammo * w.count, `${u.ammo[i]} of ${w.ammo * w.count}`); } });
    for (const u of b.units) if (u.line) { assert.equal(u.n, u.line.length);assert.ok(!(u.fixed && (u.pending > 0 || u.n > 1)), 'nobody is still to come to one that stands');if (u.fixed && marked.has(u.line[0]?.id)) { stood++;const p = b.units.find(x => x.id === marked.get(u.line[0].id));assert.notEqual(p, u);if (p.n > 0) after++; } }
   }
   assert.ok(b.result, 'it ends');while (w.landings?.some(l => !l.done)) { w.time += 1;R.groundHooks.landing(w, 1); }
   assert.deepEqual(sum(plain(of()), plain(b.sides[0].lost.vehicles)), plain(before), `seed ${seed}: what is left and what is lost are what there was`);
  }
 } finally { R.groundHooks.land = had; }
 assert.ok(alone > 0 && stood > 0 && after > 0 && rounds > 0, `alone ${alone}, stood ${stood}, the rest came ${after}, rounds ${rounds}`);
});

// The page's own functions, on a clock and a store of the test's: the records are on their way when a landing or an exercise is asked for.
function waiting(reply) {
 const app = fs.readFileSync(path.join(root, 'js/app.js'), 'utf8'), cut = (a, z) => { const i = app.indexOf(a), j = app.indexOf(z, i);assert.ok(i >= 0 && j > i, a);return app.slice(i, j); }, F = {at_at: 'A', at_st: 'B'};
 const x = vm.createContext({console: {warn() {}}, URL, Response: class { constructor(q) { this.q = q; } async text() { return JSON.stringify(this.q); } }, DecompressionStream: class {}, document: {baseURI: 'http://x/'}, clock: [], reply: (url, sha) => reply(url, sha), designs: F});
 vm.runInContext(`let now = 0;const setTimeout = (f, ms = 0) => { clock.push({at: now + ms, f}); }, T = s => s, said = [], made = [], asked = [], toast = s => said.push(s), GV = {mode: null, setup: null}, titleState = {panel: 'msn'}, page = {title: true}, titleVisible = () => page.title, voy = {screen: null, w: null}, bodies = [], GD = {body: k => bodies.push(k)}, loadWait = () => false, loadWaitEnd = () => {}/* 2026-12-30 the loading screen (docs/loading-screen-2026-12-30.md) has its own test */;let MS = {};
 const KSAssetCache = {getBlob: async (url, sha) => { asked.push(url);const q = await reply(url, sha);return {stream: () => ({pipeThrough: () => q})}; }}, YardFleetData = {blueprints: Object.fromEntries(Object.entries(designs).map(([k, v]) => [k, {blueprintSha256: v, battle: {url: k, sha256: k}}]))}, msLandingGo = (...a) => made.push(a);
 const go = async ms => { const end = now + ms;for (;;) { for (let i = 0; i < 20; i++) await null;clock.sort((a, b) => a.at - b.at);if (!clock.length || clock[0].at > end) break;const q = clock.shift();now = q.at;q.f(); }now = end; };`, x);
 vm.runInContext(cut('const gdBuilt = ', 'const gdF = ') + cut('function msLandingStart(', 'function msLandingGo('), x);return s => vm.runInContext(s, x);
}
const record = url => { const key = url.split('/').pop();return {format: 'ks-vehicle-battle', v: key === 'at_at' ? 1 : 2/* 2026-12-27 the page takes both forms */, key, blueprintSha256: {at_at: 'A', at_st: 'B'}[key]}; };
test('a landing that waits for the records does not break into what the player has gone on to', async () => {
 let run = waiting(() => new Promise(() => {}));run("msLandingStart('x', false)");run("msLandingStart('x', false)");await run('go(600)');assert.deepEqual(plain(run('said')), ['車両の設計を読み込んでいます', '車両の設計を読み込んでいます']);assert.equal(run('made.length'), 0);
 run('page.title = false');await run('go(9000)');assert.equal(run('made.length'), 0, 'a fleet battle has begun: the title is hidden, its panel is what it was');
 for (const gone of ["voy.screen = 'ops'", 'voy.w = {}', "titleState.panel = 'home'", 'MS = {}', "GV.mode = 'battle'"]) { run = waiting(() => new Promise(() => {}));run("msLandingStart('x', false)");await run('go(100)');run(gone);await run('go(9000)');assert.deepEqual(plain(run('[made.length, said.length]')), [0, 0], gone); }
 run = waiting(() => new Promise(() => {}));run("msLandingStart('x', true)");await run('go(3900)');assert.equal(run('made.length'), 0);await run('go(200)');assert.deepEqual(plain(run('made')), [['x', true]], 'after four seconds without them');
 run = waiting(async url => record(url));run("msLandingStart('x', false)");await run('go(50)');assert.deepEqual(plain(run('[made, bodies, said]')), [[['x', false]], ['at_at', 'at_st'], []]);run("msLandingStart('y', false)");assert.equal(run('made.length'), 2, 'at once when they are there');
});
test('records that do not come, or are of another design, are asked for again', async () => {
 let dead = true, run = waiting(url => dead ? new Promise(() => {}) : Promise.resolve(record(url)));run('gdBodies()');await run('go(29000)');run('gdBodies()');assert.equal(run('asked.length'), 2);await run('go(2000)');dead = false;run('gdBodies()');await run('go(50)');assert.deepEqual(plain(run('[asked.length, bodies]')), [4, ['at_at', 'at_st']]);
 let old = true;run = waiting(async url => old && /at_st/.test(url) ? {...record(url), blueprintSha256: 'old'} : record(url));run('gdBodies()');await run('go(50)');assert.deepEqual(plain(run('bodies')), ['at_at']);old = false;run('gdBodies()');await run('go(50)');assert.deepEqual(plain(run('bodies')), ['at_at', 'at_st']);
 // 2026-12-27 A record of a form that this page does not know (the files are of a later version than the page): the battle begins without it, by hit points.
 run = waiting(async url => ({...record(url), v: 3}));run("msLandingStart('x', false)");await run('go(50)');assert.deepEqual(plain(run('[made, bodies]')), [[['x', false]], []]);
});
