'use strict';
/* 2026-12-27 (user「SPHAはむしろ広域の防空システムとしても使える」; docs/air-assault-2026-12-27.md): a vehicle whose main gun is a beam its own reactors charge can be for the sky (Ground.SKYFIRE). It has nothing but its design's own figures: how far and how fast the gun turns, its reach, its store and the time to fill it. */
const {test} = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
const root = path.resolve(process.env.KS_TEST_ROOT || path.join(__dirname, '..')), x = vm.createContext({console, structuredClone, performance});
for (const f of ['data/reference.js', 'data/imperial2.js', 'data/fleet.js', 'js/core.js']) vm.runInContext(fs.readFileSync(path.join(root, f), 'utf8'), x, {filename: f});
const {G, R, F} = vm.runInContext('({G:Ground,R:Rts,F:YardFleetData})', x), RAD = Math.PI / 180, FLAT = {at: () => [0, null]}, WALL = {at: (a, b) => [b > 1000 && b < 1100 ? 700 : 0, null]};
const clash = (a, d, air, seed = 15, more = {}) => G.createBattle(G.clashConfig(a, d, {seed, kind: 2, land: FLAT, mission: 'assault', air: {flak: 'none', beam: 'one', ...air}, guardKey: 'spha', near: true/* on the field, not with the corps' artillery behind it */, ...more})), gunOf = b => b.units.find(u => u.key === 'spha'), W = u => u.prof.weapons[G.skyGun(u.prof)];
const play = (b, see, end = 1500) => { G.start(b);while (!b.result && b.time < end) { G.step(b, 1);if (see?.(b)) break; }return b; }, burns = (b, end) => { const l = [];play(b, b => { for (const f of b.fx) if (f.k === 'sweep' && f.t === b.time) l.push(f);return false; }, end);return l; };

test('its figures are its design\'s, and it goes by no name: any side can have it, any vehicle with such a gun is one', () => {
 const q = F.blueprints.spha_t.ground.guns[0], g = q.at[0];assert.ok(q.beam.rate > 0 && q.beam.chargeS > 200);
 for (const d of ['empire', 'cis', 'republic']) { const u = gunOf(clash(d === 'republic' ? 'cis' : 'republic', d, {}));assert.ok(u, d);const w = W(u);assert.equal(w.beam.chargeS, q.beam.chargeS);assert.equal(w.range, q.range);assert.deepEqual([...w.arc], [...g]); }
 const key = R.registerDesignVehicle({ref: 't_other', name: 'other', faction: 'cis', ground: JSON.parse(JSON.stringify(F.blueprints.spha_t.ground))});assert.ok(G.skyGun(G.vehicleProfile(key)) >= 0);for (const k of ['atat', 'aat', 'atte', 'av7', 'og9']) assert.equal(G.skyGun(G.vehicleProfile(k)), -1, k);
 assert.equal(gunOf(clash('republic', 'empire', {beam: 'none'})), undefined);assert.equal(gunOf(clash('republic', 'empire', {beam: 'two'})).n0, 2);
});

test('where it bears: not under its own roof, not right overhead, not behind it, not beyond its reach, not through a hill', () => {
 const b = clash('republic', 'empire', {}), u = gunOf(b);u.heading = Math.PI / 2;const w = W(u), M = G.skyMuzzle(b, u, w), g = w.arc, at = (d, up, to = 0) => [M[0] + Math.cos(u.heading + to * RAD) * d * Math.cos(up * RAD), M[1] + Math.sin(u.heading + to * RAD) * d * Math.cos(up * RAD), M[2] + d * Math.sin(up * RAD)], sees = (...q) => !!G.skyLine(b, u, w, M, at(...q));
 const lo = g[8] - g[6], hi = g[8] + g[5];assert.ok(lo > 1 && hi < 45);assert.ok(sees(6000, 20));assert.ok(!sees(6000, lo - .5) && sees(6000, lo + .5));assert.ok(!sees(6000, hi + .5) && sees(6000, hi - .5));
 assert.ok(sees(6000, 20, g[4] - 1) && !sees(6000, 20, g[4] + 1) && sees(6000, 20, 1 - g[3]) && !sees(6000, 20, -g[3] - 1), 'to its right and its left');assert.ok(sees(w.range - 50, 20) && !sees(w.range + 50, 20));
 const h = clash('republic', 'empire', {}, 15, {land: WALL}), v = gunOf(h);v.heading = Math.PI / 2;v.pos = [1500, 500];for (const q of [...v.line || [], ...v.wait || []]) { q.x = 1500;q.y = 500; }const N = G.skyMuzzle(h, v, W(v)), over = (d, up) => !!G.skyLine(h, v, W(v), N, [N[0], N[1] + d * Math.cos(up * RAD), N[2] + d * Math.sin(up * RAD)]);assert.ok(N[1] < 1000);assert.ok(!over(6000, 6), 'the hill hides it');assert.ok(!over(6000, 2));
});

test('those who fight by raids come in low, and pass under it for most of their way; the others come down before it', () => {
 const G0 = () => 0, L = {at: [1500, 1500], heading: -Math.PI / 2, t0: 0, t1: 40, t3: 80, t4: 110}, far = G.craftWay(L, 2, G0), low = G.craftWay({...L, low: true}, 2, G0);
 assert.ok(far.z > 2500 && low.z < 60, `${far.z} ${low.z}`);assert.equal(far.y, low.y);for (const l of [L, {...L, low: true}]) { assert.equal(G.craftWay(l, 40, G0).z, 0);assert.equal(G.craftWay(l, 60, G0).kin, 0);assert.ok(G.craftWay(l, 109, G0).kin > .9); }
 const hill = (x, y) => y > 3000 && y < 4000 ? 300 : 0;for (let t = 1; t < 34; t++) { const p = G.craftWay({...L, low: true}, t, hill);assert.ok(p.z >= hill(p.x, p.y) + 20, `over the hill at ${t}`); }
 for (const [a, way] of [['republic', true], ['cis', false]]) { const b = clash(a, 'empire', {});play(b, b => b.landers.length > 0);assert.equal(!!b.landers[0].low, way, a); }
});

test('a burn takes craft out of the sky, one after another; then the store has to be filled', () => {
 const b = clash('republic', 'empire', {}, 7/* 2026-12-31 those of 15 come in from the side to which it does not turn */);b.sides[0].air.sorties = 0/* no aircraft that draw its fire */;const l = burns(b, 1200), u = gunOf(b), w = W(u);assert.ok(l.length >= 1);const down = l.reduce((n, f) => n + f.pts.filter(p => p?.[3]).length, 0);/* 2026-12-27 those it struck itself: every gun there fires at them now */assert.ok(down >= 1, `${down} craft`);assert.ok(down < b.sides[0].lift.craft.length / 2, 'most of a wave gets through');
 for (let i = 1; i < l.length; i++) assert.ok(l[i].t - l[i - 1].t >= w.beam.chargeS - 1, `${l[i - 1].t} ${l[i].t}`);for (const f of l) { assert.equal(f.pts.length, w.beam.n); }
 assert.ok(b.log.some(q => /が空を照射/.test(q.text)));assert.equal(burns(clash('republic', 'empire', {beam: 'none'}), 600).length, 0);
});

test('it is told what it is for; for the ground its gun is a gun like others, out of the same store', () => {
 const b = clash('republic', 'empire', {}, 15, {role: 'ground'}), u = gunOf(b);G.start(b);G.step(b, 5);assert.ok(!u.sky);{ const g = clash('republic', 'empire', {}, 15, {role: 'ground'});let turned = 0, both = 0;play(g, b => { const v = gunOf(b);if (v?.sky) turned++;const k = b.fx.filter(f => f.t === b.time && f.u === v?.id && f.w === 0).map(f => f.k);if (k.includes('sweep') && k.length > 1) both++; }, 400);assert.equal(turned, 0);assert.equal(both, 0); }/* 2026-12-27 a preference: with nothing on the ground it takes what flies */
 assert.equal(G.order(b, [u.id], {type: 'role', role: 'sky'}), 1);G.step(b, 1);assert.ok(u.sky);assert.equal(u.order.type, 'hold');G.order(b, [u.id], {type: 'role', role: null});assert.equal(u.role, undefined);G.step(b, 1);assert.ok(u.sky, 'they still come');
 const inf = b.units.find(q => q.kind === 'inf' && q.side === 1);assert.equal(G.order(b, [inf.id], {type: 'role', role: 'sky'}), 0);
});

test('nobody has told them: a garrison taken by surprise does not fire at the first of them', () => {
 const b = clash('republic', 'empire', {alert: 'caught'});let first = null;play(b, b => { if (b.fx.some(f => f.k === 'sweep')) { first = b.time;return true; }return false; }, 900);if (first != null) assert.ok(b.alarm != null && b.alarm <= first, `${b.alarm} ${first}`);
});

test('the aircraft go for it before the craft come down, and draw its burn; the same seed is the same battle', () => {
 const b = clash('republic', 'empire', {}, 28), u = gunOf(b);b.units = b.units.filter(v => v === u || v.side === 0 || v.kind !== 'veh')/* 2026-12-27 nobody else whom the aircraft go for or who fires at them */;let near = 0, at = null;play(b, b => { for (const a of b.airs) if (Math.hypot(a.at[0] - u.pos[0], a.at[1] - u.pos[1]) < 30) near++;if (at == null && b.fx.some(f => f.k === 'sweep')) at = b.time;return b.landers.length > 0; });assert.ok(near > 0 && at != null);assert.ok(b.sides[0].air.lost > 0 && b.sides[0].lift.craft.every(c => c.lost == null));
 const one = () => JSON.stringify(G.summary(play(clash('cis', 'republic', {beam: 'two'}, 28))));assert.equal(one(), one());
});
