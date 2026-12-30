'use strict';
// 2026-12-27 (user「リパルサーの地上部隊は惑星の広域を高速で移動しながら巨大な作戦域で戦う」「射程はそのままでいい、むしろ移動速度の話」; docs/ground-swift-2026-12-27.md) Vehicles that are fast by their design fight on the move: round their target, away from
// what comes close, on to another one after a while. Walkers and slow vehicles do as before.
const {test} = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
const root = path.resolve(process.env.KS_TEST_ROOT || path.join(__dirname, '..'));
const context = vm.createContext({console, structuredClone, performance});for (const f of ['data/reference.js', 'data/imperial2.js', 'data/fleet.js', 'js/core.js']) vm.runInContext(fs.readFileSync(path.join(root, f), 'utf8'), context, {filename: f});
const G = vm.runInContext('Ground', context), FLAT = {at: () => [0, null]}, hyp = Math.hypot;
const veh = (key, n, more = {}) => ({kind: 'veh', key, n, name: key, ...more});
// One platoon of `key` told by hand to attack `foe`, both put down in the open; what it does second by second.
function fight(key, foe, {seed = 5, s = 60, d = 700, ai = false, order = 'attack', n = 4} = {}) {
 const b = G.createBattle({seed, planet: {kind: 6}, land: FLAT, sides: [{faction: 'empire', ai, role: 'attack', forces: [veh(key, n)]}, {faction: 'cis', ai: false, role: 'defend', forces: [{...foe, obj: 0}]}]});G.start(b);
 const u = b.units.find(x => x.side === 0), t = b.units.find(x => x.side === 1);for (let i = 0; i < 400 && !(u.landed && u.line.every(q => q.x != null) && !u.pending); i++) G.step(b, 1);
 t.n = t.n0 = 4;t.hp = t.hpEach = 1e7;t.prof = {...t.prof, weapons: []};t.cd = [];t.ammo = [];t.pos = [1500, 1000];t.heading = Math.PI / 2;t.line?.forEach((q, i) => { q.x = 1500 + i * 25;q.y = 1000; });
 const at = [1500, 1000 + d], dx = at[0] - u.pos[0], dy = at[1] - u.pos[1];u.pos = at;u.line.forEach(q => { q.x += dx;q.y += dy; });u.form.trail = [];u.form.at = null;u.path = null;
 G.order(b, [u.id], order === 'attack' ? {type: 'attack', target: t.id} : {type: 'hold'});
 let top = 0;const v = [], r = [], a = [];let shots = 0, run = 0;for (let i = 0; i < s; i++) { const p = [...u.pos], was = u.line.map(q => [q, q.x, q.y]);G.step(b, 1);for (const [q, x, y] of was) top = Math.max(top, hyp(q.x - x, q.y - y));const w = hyp(u.pos[0] - p[0], u.pos[1] - p[1]), k = b.fx.filter(f => f.u === u.id && f.t === b.time).reduce((q, f) => q + f.n, 0);v.push(w);shots += k;if (w > 1) run += k;r.push(hyp(u.pos[0] - t.pos[0], u.pos[1] - t.pos[1]));a.push(Math.atan2(u.pos[1] - t.pos[1], u.pos[0] - t.pos[0])); }
 return {b, u, t, top, v, r, a, shots, run, mean: v.reduce((x, y) => x + y, 0) / v.length};
}
// 2026-12-30 (docs/new-republic-vehicles-2026-12-30.md) the T2-B has a design now; this is the figure-only one that stood here, as a player's own.
const GENERIC = (d => G.registerVehicleDesign({...d, id: 'generic', example: undefined, name: 'Generic tank', body: {...d.body, L: 7.5, W: 6, H: 2.6}, crew: 2}))(G.exampleDesign('t2b'));
const TANK = veh(GENERIC, 4);

test('a fast vehicle goes on round its target and fires as it goes, at a good part of its design speed', () => {
 for (const key of ['tx130', 'aat', 'itt']) { const f = fight(key, TANK), V = f.u.prof.speedMs;
  assert.ok(f.mean > .35 * V, `${key}: ${f.mean.toFixed(1)} of ${V} m/s`);assert.ok(f.shots > 0 && f.run > .8 * f.shots, `${key}: ${f.run} of ${f.shots} shots on the move`);
  let way = 0;for (let i = 1; i < f.a.length; i++) way += Math.abs(Math.atan2(Math.sin(f.a[i] - f.a[i - 1]), Math.cos(f.a[i] - f.a[i - 1])));assert.ok(way > 1.2, `${key}: ${way.toFixed(2)} rad round it`);
  assert.ok(f.top <= V * 1.02, key + ' goes no faster than its design'); }
});

test('one with its guns fixed ahead runs at its target, past it and back, and fires on the way in', () => {
 const f = fight('speeder', TANK, {s: 90}), V = f.u.prof.speedMs;assert.ok(f.mean > .35 * V, `${f.mean.toFixed(1)} of ${V} m/s`);assert.ok(f.shots > 0 && f.run > .8 * f.shots, `${f.run} of ${f.shots}`);
 let turns = 0;for (let i = 2; i < f.r.length; i++) if (f.r[i] > f.r[i - 1] && f.r[i - 1] <= f.r[i - 2]) turns++;assert.ok(turns >= 2, `${turns} runs`);
});

test('its range is as before: it goes round within what it stood at before', () => {
 const f = fight('tx130', TANK, {s: 120}), far = Math.max(...f.r.slice(40));assert.ok(far < 900 * 1.15, `${far.toFixed(0)} m`);
});

test('walkers go straight for the enemy and stand to fire, and a vehicle told to hold holds', () => {
 const w = fight('atst', TANK, {d: 500});assert.equal(w.u.run, undefined);assert.ok(w.mean < 1, `${w.mean}`);assert.ok(w.shots > 0);
 const h = fight('tx130', TANK, {order: 'hold'});assert.ok(h.mean < .5);assert.ok(h.shots > 0);
});

test('it makes off when the enemy is close', () => {
 const f = fight('tx130', TANK, {d: 150, s: 30});assert.ok(f.r[29] > 350, `${f.r[29].toFixed(0)} m`);
});

test('a target that crosses the line of fire is hit less often than one that stands, one that comes straight on is not', () => {
 const t = ran => ({kind: 'veh', pos: [0, 0], ran}), a = v => G.aside(t(v), [0, 600], 600);
 assert.equal(a(null), 1);assert.equal(a([0, 40]), 1);assert.equal(a([4, 0]), 1);assert.ok(a([30, 0]) < .6 && a([30, 0]) > .3);assert.ok(a([40, 0]) < a([20, 0]));assert.equal(G.aside({kind: 'inf', pos: [0, 0], ran: [40, 0]}, [0, 600], 600), 1);
});

test('under the AI it goes on to another target after a while, and the same battle comes out the same', () => {
 const run = () => { const b = G.createBattle({seed: 9, planet: {kind: 6}, land: FLAT, sides: [{faction: 'republic', ai: true, role: 'attack', forces: [veh('tx130', 4), veh('barc', 4)]}, {faction: 'cis', ai: true, role: 'defend', forces: [veh(GENERIC, 4, {obj: 0}), veh(GENERIC, 4, {obj: 0}), veh(GENERIC, 4, {obj: 1})]}]});G.start(b);
  const seen = new Set();for (let i = 0; i < 900 && !b.result; i++) { G.step(b, 1);for (const u of b.units) if (u.side === 0 && u.order.type === 'attack') seen.add(u.id + '>' + u.order.target); }return {n: seen.size, s: JSON.stringify([b.time, b.result, b.units.map(u => [u.id, u.n, ...u.pos])])}; };
 const p = run(), q = run();assert.equal(p.s, q.s);assert.ok(p.n >= 3, `${p.n} pairs`);
});
