'use strict';
// 2026-12-27 (user「リパルサーの地上部隊は惑星の広域を高速で移動しながら巨大な作戦域で戦う」; docs/ground-wide-2026-12-27.md) A battle may have a larger field than 3 × 2 km: the war of maneuver has 6 × 4 km. Battles on fields of two sizes go on side by side.
const {test} = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
const root = path.resolve(process.env.KS_TEST_ROOT || path.join(__dirname, '..')), read = f => fs.readFileSync(path.join(root, f), 'utf8');
const context = vm.createContext({console, structuredClone, performance});for (const f of ['data/reference.js', 'data/imperial2.js', 'data/fleet.js', 'js/core.js', 'js/gfx.js']) vm.runInContext(read(f), context, {filename: f});
const {G, X} = vm.runInContext('({G:Ground,X:Gfx})', context), app = read('js/app.js'), FLAT = {at: () => [0, null]}, WIDE = vm.runInNewContext('(' + /const GS_WIDE = (\{.*?\});/.exec(app)[1] + ')');
const make = (a, d, mission, seed = 7, land = FLAT) => G.createBattle(G.clashConfig(a, d, {seed, kind: 6, land, mission})), state = b => JSON.stringify([b.time, b.result, b.units.map(u => [u.id, u.n, u.pending, ...u.pos, u.order.type])]);

test('the war of maneuver is fought on 6 × 4 km, every other kind on 3 × 2 km; its places lie farther apart', () => {
 const b = make('empire', 'cis', 'maneuver'), f = make('empire', 'cis', 'front');assert.deepEqual([b.map.W, b.map.H, f.map.W, f.map.H], [6000, 4000, 3000, 2000]);assert.equal(b.map.slope.length, 4 * f.map.slope.length);
 for (const m of [b.map, f.map]) for (const o of m.objectives) assert.ok(o.pos[0] > 0 && o.pos[0] < m.W && o.pos[1] > 0 && o.pos[1] < m.H);
 const apart = m => { const p = m.objectives.map(o => o.pos);return Math.min(...[[0, 1], [0, 2], [1, 2]].map(([i, j]) => Math.hypot(p[i][0] - p[j][0], p[i][1] - p[j][1]))); };assert.ok(apart(b.map) > 1.6 * apart(f.map), `${apart(b.map)} ${apart(f.map)}`);assert.ok(b.map.lz[1] > 3500);
});

test('only what goes on no legs comes to it, and men', () => {
 for (const a of ['empire', 'republic', 'cis']) { const b = make(a, a === 'cis' ? 'empire' : 'cis', 'maneuver'), v = b.units.filter(u => u.kind === 'veh');assert.ok(v.length > 0 && b.units.some(u => u.kind === 'inf'), a);assert.ok(v.every(u => !(u.prof.legs > 0)), a); }
 const w = G.createBattle(G.clashConfig('empire', 'cis', {seed: 7, kind: 6, land: FLAT, mission: 'maneuver', armies: ['empire', 'cis']})).units.filter(u => u.side === 0 && u.kind === 'veh');assert.ok(w.length > 0, 'a group of walkers alone, chosen by hand, comes as it is');
});

test('two battles on fields of different size that go on in turns come out as each does alone', () => {
 const alone = [['empire', 'cis', 'maneuver'], ['republic', 'empire', 'front']].map(q => { const b = make(...q);G.start(b);G.step(b, 260);return state(b); });
 const p = make('empire', 'cis', 'maneuver'), q = make('republic', 'empire', 'front');G.start(p);G.start(q);for (let i = 0; i < 260; i++) { G.step(p, 1);G.step(q, 1);if (i % 50 === 0) { G.los(q, [100, 100], [2900, 1900], 2, 2);p.map.height(5900, 3900);q.map.height(2900, 1900); } }
 const step = b => { const c = make(b.sides[0].faction, b.sides[1].faction, b.mission);G.start(c);for (let i = 0; i < 260; i++) G.step(c, 1);return state(c); };assert.equal(state(p), step(p));assert.equal(state(q), step(q));assert.equal(alone.length, 2);
});

test('its units use the whole of it, keep within it, and orders reach its far corner', () => {
 const b = make('empire', 'cis', 'maneuver');G.start(b);let far = 0;for (let i = 0; i < 500 && !b.result; i++) { G.step(b, 1);for (const u of b.units) if (u.landed && u.n > 0) { assert.ok(u.pos[0] >= 0 && u.pos[0] <= 6000 && u.pos[1] >= 0 && u.pos[1] <= 4000);far = Math.max(far, u.pos[0]); } }assert.ok(far > 3100, String(far));
 const c = make('empire', 'cis', 'maneuver');c.sides[0].ai = false;G.start(c);const u = c.units.find(q => q.side === 0 && q.kind === 'veh');G.order(c, [u.id], {type: 'move', to: [5600, 400]});assert.ok(u.order.to[0] > 5400 && u.order.to[1] < 600, String(u.order.to));
});

test('the wide places are dry and nearly level, and all of one country', () => {
 for (const [k, l] of Object.entries(WIDE)) for (const uv of l) { const K = X.LAND.kinds[k], at = (x, y) => { const h = X.landAt(+k, uv[0] + x - 1500, uv[1] + y - 1000, 16), w = Math.max(K.sea > -5 ? 0 : -1e4, Math.abs(X.landAt.river) < 1.4 ? X.landAt.water : -1e4);return [h, w > h ? w : null]; };
  const m = G.createBattle({seed: 5, planet: {kind: +k}, field: [6000, 4000], land: {at}, sides: [{faction: 'empire', role: 'attack', forces: []}, {faction: 'cis', role: 'defend', forces: []}]}).map, n = m.slope.length;
  assert.ok(m.slope.filter(s => s < 12).length > .85 * n, `${k} ${uv}: level`);assert.ok(m.deep.filter(d => d > 1).length < .08 * n, `${k} ${uv}: dry`);assert.equal(m.poor, false, `${k} ${uv}`); }
});

test('a field is no smaller than the usual one and no larger than 8 × 6 km', () => {
 const f = field => { const m = G.createBattle({seed: 5, planet: {kind: 6}, field, land: FLAT, sides: [{faction: 'empire', role: 'attack', forces: []}, {faction: 'cis', role: 'defend', forces: []}]}).map;return [m.W, m.H]; };
 assert.deepEqual(f([100, 100]), [3000, 2000]);assert.deepEqual(f([1e9, 1e9]), [8000, 6000]);assert.deepEqual(f('x'), [3000, 2000]);assert.deepEqual(f([4520, 3010]), [4500, 3000]);
});
