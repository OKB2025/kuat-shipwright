'use strict';
/* 2026-12-27 (user「全ての武装は基本的に地上車両も航空目標も両用で狙えるようにして」「艦船のターボレーザーなどと同じ」「AT-HAもあるのに？」; docs/dual-use-guns-2026-12-27.md): every gun of a vehicle or strongpoint fires at vehicles and men and at what flies, by its design's own figures and the
   fleet battle's reckoning of a hit (Core.craftShot); nothing is kept for the one or the other. */
const {test} = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
const root = path.resolve(process.env.KS_TEST_ROOT || path.join(__dirname, '..')), x = vm.createContext({console, structuredClone, performance});
for (const f of ['data/reference.js', 'data/imperial2.js', 'data/fleet.js', 'js/core.js']) vm.runInContext(fs.readFileSync(path.join(root, f), 'utf8'), x, {filename: f});
const {C, G, R, F} = vm.runInContext('({C:Core,G:Ground,R:Rts,F:YardFleetData})', x), RAD = Math.PI / 180, FLAT = {at: () => [0, null]}, HILL = {at: (a, b) => [b > 700 && b < 800 ? 900 : 0, null]};
const craft = (p, D = [17.7, 17, 6.9]) => ({pos: p, velocity: [0, 0, 0], yaw: 0, p: {len: D[0], width: D[1], height: D[2], cls: {craft: true}}});
const clash = (a, d, air = {}, more = {}) => G.createBattle(G.clashConfig(a, d, {seed: 15, kind: 2, land: FLAT, mission: 'assault', air: {flak: 'none', beam: 'none', ...air}, ...more}));
// A field with these on it: the defender's vehicles at a place, and one landing craft that comes down at another; nobody else.
function field(key, {at = [1500, 600], down = [1500, 1300], land = FLAT, n = 1, low = false, foes = false} = {}) {
 const b = clash('republic', 'empire', {}, {land});G.start(b);G.step(b, 1);const D = b.sides[1], A = b.sides[0];const u = b.units.find(q => q.side === 1 && q.kind === 'veh');const prof = G.vehicleProfile(key);
 b.units = b.units.filter(q => q === u || foes && q.side === 0);Object.assign(u, {key, prof, body: null, line: null, wait: null, n, n0: n, hp: prof.hp, hpEach: prof.hp, eye: prof.dims[2], sight: prof.sight, cd: prof.weapons.map(() => 0), ammo: prof.weapons.map(w => w.ammo ? w.ammo * w.count * n : Infinity), pos: at, heading: Math.PI / 2, order: {type: 'hold'}, landed: true, moving: false, sup: 0});
 b.landers = [];D.ai = A.ai = false;D.assist = A.assist = false;b.support = null;b.airs = [];const c = A.lift.craft[0], L = {id: 'x', side: 0, key: c.key, name: c.name, dims: c.dims, at: down, heading: -Math.PI / 2, t0: b.time, t1: b.time + 40, t2: b.time + 48, t3: b.time + 60, t4: b.time + 90, lost: null, cargo: [], wave: 1, lane: 1, craft: 0, ...(low ? {low: true} : {})};b.landers.push(L);return {b, u, L, prof};
}
const shots = (f, T) => { const l = [];for (let t = 0; t < T && f.L.lost == null; t++) { f.b.result = null;G.step(f.b, 1);for (const q of f.b.fx) if (q.k === 'y' && q.t === f.b.time) l.push({...q, d: Math.hypot(q.up[0] - q.a[0], q.up[1] - q.a[1], q.up[2]), h: q.up[2]}); }return l; };

test('a gun strikes as a vehicle in a ship\'s hatch does, and one of longer reach is the truer', () => {
 const q = {kt: 118, bolts: 1, cycle: 1, range: 1500}, t = craft([800, 0, 0]);assert.equal(C.craftHitChance(q, [0, 0, 0], t, 800), C.pointDefenseHitChance({pos: [0, 0, 0]}, t, 800, 1500));assert.equal(C.craftHitChance(q, [0, 0, 0], craft([1600, 0, 0]), 1600), 0);
 const far = {...q, range: 60000};assert.ok(C.craftHitChance(far, [0, 0, 0], craft([1400, 0, 0]), 1400) > 3 * C.craftHitChance(q, [0, 0, 0], craft([1400, 0, 0]), 1400));
});

test('the field of a craft holds as many hits as in the fleet battle (combatResolve on the designs), and without one a few of any gun do', () => {
 // [the field, TT; what strikes, TT; hits until it was lost there], measured 2026-12-27.
 for (const [max, tt, hits] of [[.16885, .0159, 77], [.16885, .01, 120], [.16885, .05, 26.5], [.16885, 1.3, 3], [.014547, .01, 11.5], [0, 1.18e-7, 224]/* 2026-12-31 expectation changed (docs/craft-hull-hits-2026-12-31.md): the fleet battle takes some 200 to 300 of these today, it was 3 */, [0, 1.3, 3]]) { const n = C.craftFieldHits({s: max, max}, tt);assert.ok(n > hits * .6 && n < hits * 1.7, `${max} ${tt}: ${n} for ${hits}`); }
 const f = {s: .00818, max: .00818};for (let i = 0; i < 1000; i++) assert.equal(C.craftFieldHit(f, 1.18e-7), false);assert.ok(f.s > .99 * f.max, 'a thousand bolts of a small gun do nothing');assert.equal(C.craftFieldHit({s: 0, max: 0}, 5e-8), true);
 for (const [k, c] of Object.entries(R.CRAFT)) { const q = G.fieldOf(k, c.dims);assert.ok(q.max >= 0 && (c.role !== 'transport' || q.max > 0 || /^laat_/.test(c.example)/* 2026-12-31 (user「外して測る」, docs/laat-no-shield-2026-12-31.md): the two LAATs hold no generator */), k); }
});

test('no weapon and no position has a figure of its own against aircraft: what the lists show is worked out from its gun', () => {
 for (const k of ['aa', 'aaRange']) { assert.equal(G.FLAK[k], undefined);assert.equal(G.SUPPORT[k], undefined);assert.equal(G.FLIGHT[k], undefined); }
 for (const k of Object.keys(R.VEHICLES)) { const p = G.vehicleProfile(k);if (!p) continue;for (const w of p.weapons) { const torpedo = w.row.ammo && !w.row.fuse;assert.equal(G.skyRow(w) == null, !!torpedo, `${k} ${w.name}`);if (!torpedo && w.range >= 500 && R.VEHICLES[k].side) assert.ok(w.aa > 0, `${k} ${w.name}`); } }
});

test('the record of a gun on an axis that stands on a turntable has the axis\'s way up and down (AT-HA, turrets of the Broadsword, Sabre and Scythe)', () => {
 const up = k => Math.max(...F.blueprints[k].ground.guns.filter(q => q.at && !q.ammo).slice(0, 1).flatMap(q => q.at.map(a => a[5])));assert.ok(up('at_ha') > 40, `${up('at_ha')}`);
 for (const k of ['at_ha', 'broadsword_mavr', 'broadsword_mavr_aa', 'sabre_tank', 'scythe_havr', 'scythe_havr_rail', 'chariot_lavr_turret', 'havw_a6', 'hcvw_a6']) for (const q of F.blueprints[k].ground.guns) if (q.at?.length) assert.ok(q.rate > 0 || q.at.every(a => a[3] <= 8.1 || a[3] === 180), `${k} ${q.name}`);
});

test('any vehicle fires at a craft on its way down as far as its guns reach, rise and turn, and through no hill', () => {
 for (const k of ['atat', 'aat', 'atte', 'dv_at_ha', 'dv_scythe_havr', 'dv_broadsword_mavr_aa']) { const f = field(k), l = shots(f, 95), top = Math.max(...f.prof.weapons.map(w => G.skyRow(w) ? w.range : 0));assert.ok(l.length > 0 || f.L.lost != null, k);for (const q of l) { assert.ok(q.d <= top + 30, `${k} ${q.d}`);const w = f.prof.weapons[q.w], most = Math.max(...(w.row.at || [[0, 0, 0, 0, 0, 85, 8, 0]]).map(a => a[5] + (a[8] || 0)));assert.ok(Math.asin(Math.min(1, q.h / q.d)) / RAD <= most + 1, `${k} ${w.name}`); } }
 const f = field('dv_at_ha', {at: [1500, 300], down: [1500, 1300], land: HILL, low: true}), l = shots(f, 95);assert.equal(l.filter(q => q.up[1] > 800 && q.h < 700).length, 0, 'behind the hill');
});

test('a heavy gun takes craft far off, small ones only near', () => {
 const down = k => { let n = 0;for (let i = 0; i < 12; i++) { const f = field(k, {down: [600 + i * 150, 1900], at: [1500, 200]});shots(f, 95);if (f.L.lost != null) n++; }return n; }, ha = down('dv_at_ha'), st = down('atst');assert.ok(ha >= 6 && ha > st, `${ha} ${st}`);
});

test('it fires where it does most: the men and vehicles in front of it, or the full craft over them; a torpedo never at a craft', () => {
 const seen = new Set();for (const seed of [15, 28, 41]) { const b = clash('republic', 'empire', {beam: 'one'}, {seed, near: true});G.start(b);while (!b.result && b.time < 900) { G.step(b, 1);const u = b.units.find(q => q.key === 'dv_at_ha');if (!u) break;for (const q of b.fx) if (q.t === b.time && q.u === u.id) seen.add(q.k === 'y' ? 'sky' : 'ground');for (const q of b.fx) if (q.k === 'y') { const s = b.units.find(v => v.id === q.u), w = s?.prof.weapons[q.w];if (w) assert.ok(!(w.row.ammo && !w.row.fuse), w.name); } } }
 assert.ok(seen.has('sky') && seen.has('ground'), [...seen].join());
});

test('aircraft shot down on their way in drop nothing, and the fighters\' passes are met like them', () => {
 const b = clash('republic', 'empire', {beam: 'one'}, {near: true});G.start(b);G.step(b, 1);const u = b.units.find(q => q.key === 'dv_at_ha');u.heading = Math.PI / 2;let lost = 0;for (let i = 0; i < 25; i++) { const s = b.sides[0];s.air.ready = 0;s.air.used = 0;s.air.sorties = 99;const n = s.air.lost;b.airs.push({side: 0, at: [...u.pos], t: b.time + 20});for (let t = 0; t < 22 && u.n > 0; t++) { b.result = null;G.step(b, 1); }lost += s.air.lost - n; }assert.ok(lost > 0);
});

test('the same seed is the same battle', () => { const one = () => { const b = clash('cis', 'republic', {beam: 'one', flak: 'some'});G.start(b);while (!b.result && b.time < 1200) G.step(b, 1);return JSON.stringify(G.summary(b)); };assert.equal(one(), one()); });

// user「どの程度の陣地なのかによるのでは？ 陣地を防衛してる部隊に軍団砲兵が含まれてれば居るはず」
const corpsAt = (a, d, air, land = FLAT, seed = 15, more = {}) => G.createBattle(G.clashConfig(a, d, {seed, kind: 2, land, mission: 'assault', air: {post: 'corps', ...air}, ...more}));
test('what defends the sky goes by who holds the place: nothing of the higher formations up to a regiment, the division\'s positions, and the corps\' heavy guns only where a corps is', () => {
 const of = (d, air) => { const c = G.clashConfig('republic', d, {seed: 3, mission: 'assault', air}).sides[1];return JSON.parse(JSON.stringify([c.forces.filter(q => q.key === 'flak').length, (c.rear || []).map(q => [q.key, q.n]).flat()])); };
 assert.deepEqual(of('empire', {post: 'regiment', flak: 'full'}), [0, []]);assert.deepEqual(of('empire', {post: 'division', flak: 'full'}), [3, []]);assert.deepEqual(of('empire', {flak: 'full'}), [3, []]);
 assert.deepEqual(of('empire', {post: 'corps', flak: 'full'}), [4, ['dv_at_ha', 1]]);assert.deepEqual(of('republic', {post: 'corps'})[1], ['spha', 1]);assert.deepEqual(of('empire', {post: 'corps', beam: 'none'})[1], []);assert.deepEqual(of('empire', {post: 'regiment', beam: 'two'})[1], ['dv_at_ha', 2]);
 assert.equal(of('empire', {post: 'corps', alert: 'ready', flak: 'full'})[0], 6);
});

test('the corps\' guns stand far behind the field, as far as their reach lets them fire over all of it, and take no part on it', () => {
 for (const [d, key] of [['empire', 'dv_at_ha'], ['republic', 'spha']]) { const b = corpsAt('republic', d, {}), u = b.rear[0], range = Math.max(...u.prof.weapons.map(w => Math.min(w.range, w.row?.fade || Infinity)));assert.equal(u.key, key);const far = Math.min(G.CORPS.behind, range - G.MAP.H / 2);assert.ok(-u.pos[1] <= far && -u.pos[1] >= far - 1000, `${-u.pos[1]}`);assert.ok(!b.units.includes(u)); }
});

test('it sees what flies over the field where the land leaves the way free, and not what comes low behind a ridge', () => {
 const b = corpsAt('republic', 'empire', {}), sees = (b, P) => { const u = b.rear[0], M = [...u.pos, G.groundAt(b, ...u.pos) + 16];return G.skyFree(b, M, P, Math.hypot(P[0] - M[0], P[1] - M[1], P[2] - M[2]), u); };assert.ok(sees(b, [1500, 1500, 300]));
 // From 20 km behind the field the ground on it is under the horizon of a gun 16 m high.
 assert.ok(sees(b, [1500, 1500, 0]));Object.assign(b.rear[0], {pos: [1500, -20000], skyline: null});assert.equal(sees(b, [1500, 1500, 0]), false);assert.ok(sees(b, [1500, 1500, 60]));const w = corpsAt('republic', 'empire', {}, HILL);assert.equal(sees(w, [1500, 1500, 300]), false);assert.ok(sees(w, [1500, 1500, 3000]));
});

test('it fires at the craft, and the aircraft go for it once nothing against them is left on the field', () => {
 let fired = 0, hit = 0;for (const seed of [3, 7, 11]) { const b = corpsAt('republic', 'empire', {flak: 'none'}, FLAT, seed, {armies: [null, 'empire']}/* 2026-12-28 the walkers' battalion: the Army's squads count on their carriers, so without its vehicles it is beaten at once (docs/imperial-squads-2026-12-28.md) */), u = b.rear[0], hp = u.hp;b.units = b.units.filter(q => q.side === 0 || q.kind !== 'veh');G.start(b);
  G.step(b, 2);assert.equal(b.airs[0].rear, u.id);while (!b.result && b.time < 700) { G.step(b, 1);if (b.fx.some(f => f.u === u.id && f.t === b.time)) fired++; }if (!(u.n > 0) || u.hp < hp) hit++; }
 assert.ok(fired > 0, 'it fires');assert.ok(hit > 0, 'and it is hit');
 const b = corpsAt('republic', 'empire', {flak: 'full'});G.start(b);G.step(b, 2);assert.ok(b.airs.length && !b.airs[0].rear);
});
