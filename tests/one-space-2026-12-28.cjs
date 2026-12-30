// 2026-12-28 (user「連動させるのではなく実質的に同じ空間で戦わせて」; docs/one-space-2026-12-28.md): the one space of the fleet battle and the battle on the ground (Core Globe).
const {test} = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
const root = path.resolve(process.env.KS_TEST_ROOT || path.join(__dirname, '..')), context = vm.createContext({console, structuredClone, performance, navigator: {language: 'en-US'}});
for (const f of ['data/reference.js', 'data/imperial2.js', 'data/fleet.js', 'js/core.js', 'js/gfx.js']) vm.runInContext(fs.readFileSync(path.join(root, f), 'utf8'), context, {filename: f});
const run = code => vm.runInContext(code, context), {C, G, R, X, World, S} = run('({C:Core,R:Rts,G:Ground,X:Gfx,World,S:Globe})'), dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], len = v => Math.hypot(...v), gap = (a, b) => Math.hypot(...a.map((x, i) => x - b[i]));
const P = {center: [0, -6.24e6, 0], radius: 6e6}, rnd = R.rng(5), dir = () => World.unit([rnd() * 2 - 1, rnd() * 2 - 1, rnd() * 2 - 1]);

test('a place of the battle map goes to the space and back without loss, anywhere on the ball', () => {
 for (let i = 0; i < 400; i++) { const F = S.field(P, dir(), {T: i % 2 ? S.face(dir()) : null}), x = rnd() * 6000, y = rnd() * 4000, h = i % 3 ? rnd() * 3000 : rnd() * 4e5, p = S.at(F, x, y, h), m = S.on(F, p);
  assert.ok(gap(m, [x, y, h]) < 1e-5, String(gap(m, [x, y, h])));assert.ok(Math.abs(S.height(P, p) - h) < 1e-6); }
 const F = S.field(P, [0, 1, 0]);assert.ok(gap(S.at(F, 1500, 1000, 240000), [0, 0, 0]) < 1e-6, 'straight under the middle of the battle');
 // the whole of a field, its corners and what stands 20 km behind it, keep their distances to a centimetre
 for (const [a, b] of [[[0, 0], [3000, 2000]], [[1500, 1000], [1500, -20000]]]) assert.ok(Math.abs(gap(S.at(F, ...a), S.at(F, ...b)) - gap(a, b)) < .02);
});

test('east, south and up are square to each other, and a speed comes back as it was', () => {
 for (let i = 0; i < 200; i++) { const F = S.field(P, dir()), x = rnd() * 6000 - 20000 * (i % 2), y = rnd() * 4000, B = S.basis(F, x, y);for (const v of [B.e, B.s, B.up]) assert.ok(Math.abs(len(v) - 1) < 1e-12);assert.ok(Math.abs(dot(B.e, B.s)) + Math.abs(dot(B.e, B.up)) + Math.abs(dot(B.s, B.up)) < 1e-12);
  const v = [rnd() - .5, rnd() - .5, rnd() - .5], w = S.turn(F, x, y, v);assert.ok(gap(S.back(F, x, y, w), v) < 1e-12);
  const a = S.at(F, x, y, 10), b = S.at(F, x + v[0], y + v[1], 10 + v[2]);assert.ok(gap(b.map((q, k) => q - a[k]), w) < 1e-5, 'a step on the map is that step in the space'); }
});

test('it is the same land as the picture from orbit has (Gfx.landSite, landDir)', () => {
 for (const key of ['naboo', 'hoth', 'tatooine']) { const v = run('Galaxy').BY[key].v, pl = World.planetOf({name: key, planet: {gal: key, kind: v.k, look: v.look || null, radius: v.r}}), W = World.of(pl), q = World.pick(W, R.rng(3)), site = X.landSite(W, q.n, pl.radius, G.terrainShares(W.kind, q.biome, q.lie));
  const A = site.S.at, F = S.field({center: [0, 0, 0], radius: pl.radius}, A, {o: [1500 - (site.uv[0] - A.u), 1000 - (site.uv[1] - A.v)]});
  for (const [x, y] of [[0, 0], [1500, 1000], [3000, 2000], [5800, 300]]) assert.ok(gap(S.dirAt(F, x, y), X.landDir(site.S, site.uv[0] + x - 1500, site.uv[1] + y - 1000)) * pl.radius < 1e-3, key); }
});

test('a planet that is turned brings the chosen place under the battle; one that is not turned is as it was', () => {
 for (let i = 0; i < 50; i++) { const n = dir(), T = S.face(n), F = S.field(P, n, {T});assert.ok(gap(S.toSpace(T, n), [0, 1, 0]) < 1e-12);assert.ok(gap(S.toPlanet(T, S.toSpace(T, n)), n) < 1e-12);assert.ok(gap(S.at(F, 1500, 1000, 240000), [0, 0, 0]) < 1e-6);
  const e = S.basis(F, 1500, 1000);assert.ok(gap(e.e, [1, 0, 0]) + gap(e.s, [0, 0, 1]) < 1e-12, 'the map lies as the chart of the fleet does'); }
 assert.equal(S.face(null), null);const n = dir();assert.deepEqual([...S.toSpace(null, n)], [...n]);
});

test('the planet stands in the way of what lies behind it, and only of that', () => {
 const F = S.field(P, [0, 1, 0]), g = S.at(F, 1500, 1000, 5), over = [0, 0, 0];assert.equal(S.clear(P, over, g), true);assert.equal(S.clear(P, g, over), true);
 const far = a => [Math.sin(a) * (P.radius + 240000), P.center[1] + Math.cos(a) * (P.radius + 240000), 0], edge = Math.acos(P.radius / (P.radius + 240000));
 assert.equal(S.clear(P, far(edge - .002), S.at(F, 1500, 1000, 0)), true, 'over the horizon');assert.equal(S.clear(P, far(edge + .01), g), false, 'under it');assert.equal(S.clear(P, far(Math.PI), over), false);
 const k = S.strike(P, over, g, 20000);assert.ok(Math.abs(S.height(P, over.map((v, i) => v + (g[i] - v) * k)) - 20000) < 1e-3, 'a shield 20 km up is met 20 km up');assert.equal(S.strike(P, over, far(.5), 20000), null);
 const q = S.look(F, 1500, 1000, 0, over);assert.ok(Math.abs(q.d - 240000) < 1e-6 && Math.abs(q.up - Math.PI / 2) < 1e-6);const e = S.look(F, 1500, 1000, 0, S.at(F, 51500, 1000, 40000));assert.ok(Math.abs(e.to) < 1e-6 && e.up > .6 && e.up < .7);
});

test('a landing keeps its place in the space of the fleets, and the planet is turned so that it lies under them', () => {
 const {C, D} = run('({C:Core,D:YardFleetData.designs})'), ship = (k, o = {}) => ({design: k, name: k, air: [], ground: [], troops: 0, landers: [], ...o}), design = k => ({key: k, name: k, faction: D[k].faction, p: C.emptyDesignProfile(C.referenceSpeedProfile(D[k].p, k)), info: D[k].info});
 const make = over => { const w = R.createWorld({region: 'kuat', seed: 7, designs: ['procursator', 'recusant'].map(design), sides: [{faction: 'empire', start: 3}, {faction: 'cis', ai: true, start: 5}], fleets: [[ship('procursator', {ground: [R.makeRegiment('empire', '第1連隊')], air: [{craft: require('./helpers/test-lander.cjs')(R), n: 4}]})], [ship('recusant')]].map((ships, i) => ({ctgs: [{name: String(i), tgs: [{name: i + 'g', ships}]}]}))});
  const g = [...w.groups.values()].find(q => q.side === 0);for (const id of g.units) delete w.units.get(id).warp;if (over) w.over = {[g.sys]: over};const q = G.orderLanding(w, g.id, {live: true});assert.equal(q.ok, true, q.why);return [w, q.landing]; };
 const [w, L] = make(null), P1 = R.sysPlanet(w, L.sys), n = L.b.planet.at.n, F = JSON.parse(JSON.stringify(L.place));assert.deepEqual(F, JSON.parse(JSON.stringify(L.place)), 'plain numbers: it can be saved');
 assert.ok(gap([...w.over[L.sys]], n) < 1e-12);const p = S.at(F, 1500, 1000, 0);assert.ok(Math.abs(S.height(P1, p)) < 1e-6);assert.ok(gap(p, [0, P1.center[1] + P1.radius, 0]) < 1e-6);
 const [w2, L2] = make(n);assert.ok(gap(S.at(L2.place, 1500, 1000, -P1.center[1] - P1.radius), [0, 0, 0]) < 1e-6, 'the fleets are over it');assert.deepEqual(JSON.stringify(L2.b.units.map(u => u.pos)), JSON.stringify(L.b.units.map(u => u.pos)), 'the battle on the ground is the same one');
});

// ---------- the planet's shield is a ball ----------
test('the shield is a ball about the planet: ways, bodies and a long way that dips', () => {
 const R0 = 6.2e6, W = {y: -6000, R: R0, gates: []}, flat = {y: -6000, gates: []}, c = [0, -6000 - R0, 0], far = p => Math.hypot(p[0] - c[0], p[1] - c[1], p[2] - c[2]) - R0;
 for (const p of [[0, 0, 0], [30000, -7000, -12000], [4e5, -20000, 1e5], [0, -6000, 0]]) assert.ok(Math.abs(C.planetShieldGap(W, p) - far(p)) < 1e-6);
 // near the middle it is where the level one was
 const a = [500, 0, 0], b = [900, -9000, 300], f = C.planetShieldStop(flat, a, b), g = C.planetShieldStop(W, a, b);assert.ok(Math.hypot(...f.map((v, i) => v - g[i])) < .2);
 // 200 km off, a place under the old level is still over the ball: the shield has gone down with the planet's face
 assert.ok(C.planetShieldGap(W, [2e5, -8000, 0]) > 1000);assert.equal(C.planetShieldStop(W, [2e5, 0, 0], [2e5, -8000, 0]), null);assert.ok(C.planetShieldStop(flat, [2e5, 0, 0], [2e5, -8000, 0]));
 // two places over it with the planet's swell between them; both under it, never
 const dip = C.planetShieldStop(W, [-1e6, -50000, 0], [1e6, -50000, 0]);assert.ok(dip && dip[0] < 0);assert.ok(Math.abs(far(dip)) < 1e-3);assert.equal(C.planetShieldStop(W, [-3e5, -20000, 0], [3e5, -20000, 0]), null);
 // up from the ground
 const up = C.planetShieldStop(W, [3e5, -3e5, 0], [3.2e5, 0, 0]);assert.ok(Math.abs(far(up)) < 1e-3);
 // a body is set back along the way up there, and keeps its speed along the shield
 const q = {pos: [3e5, C.planetShieldGap(W, [3e5, -6000, 0]) * -1 - 6100, 0], velocity: [100, -50, 7]};assert.equal(C.planetShieldHold(W, q, 200, 0), true);assert.ok(Math.abs(far(q.pos) - 200) < 1e-3);assert.ok(Math.abs(C.dot(q.velocity, C.planetShieldUp(W, q.pos))) < 1e-9);assert.equal(q.velocity[2], 7);
 // a mouth is over the battle, not on the far side of the planet
 const M = {...W, gates: [{x: 0, z: 0, yaw: 0, rim: Array(48).fill(115), open: 1}]};assert.equal(C.planetShieldStop(M, [0, 0, 0], [0, -9000, 0]), null);assert.ok(C.planetShieldStop(M, [0, -2 * R0 - 9000, 0], [0, -2 * R0 + 9000, 0]));
});
test('what lies on the ball is on it: a craft held there is not taken for one under it', () => {
 const W = {y: -6000, R: 6.2e6, gates: []}, r = R.rng(9);for (let i = 0; i < 3000; i++) { const q = {pos: [(r() - .5) * 1e5, -9000, (r() - .5) * 1e5], vel: [0, -300, 0]};C.planetShieldHold(W, q, 0, 10, q.vel);assert.ok(C.planetShieldGap(W, q.pos) >= 0);assert.equal(C.planetShieldStop(W, q.pos, [q.pos[0], q.pos[1] + 500, q.pos[2]]), null, 'what it sends up goes up'); }
});
