// 2026-12-28 (user「上空からの地形の簡略化は艦の簡略化と同じものと考えて」, 「連動させるのではなく実質的に同じ空間で戦わせて」; docs/one-land-2026-12-28.md): one ground for every place of a planet, whoever asks and from however far.
const {test} = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
const root = path.resolve(process.env.KS_TEST_ROOT || path.join(__dirname, '..')), context = vm.createContext({console, structuredClone, performance, navigator: {language: 'en-US'}});
for (const f of ['data/reference.js', 'data/imperial2.js', 'data/fleet.js', 'js/core.js', 'js/gfx.js']) vm.runInContext(fs.readFileSync(path.join(root, f), 'utf8'), context, {filename: f});
const run = code => vm.runInContext(code, context), {G, R, X, World, Galaxy} = run('({R:Rts,G:Ground,X:Gfx,World,Galaxy})'), plain = v => JSON.parse(JSON.stringify(v));
const planet = key => { const v = Galaxy.BY[key].v;return World.planetOf({name: key, planet: {gal: key, kind: v.k, look: v.look || null, ring: v.ring || null, radius: v.r}}); };
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], places = (seed, n) => { const r = R.rng(seed);return Array.from({length: n}, () => World.unit([r() - .5, r() - .5, r() - .5])); };

test('the globe is covered by 162 sheets; a place has one sheet, and its numbers there lead back to it', () => {
 const l = World.sheets();assert.equal(l.length, World.SHEETS.n);assert.ok(l.every((s, i) => s.id === i));assert.equal(new Set(l.map(s => s.u + ',' + s.v)).size, l.length);
 for (const s of l) for (const [p, q] of [[s.n, s.n], [s.a, s.a], [s.b, s.b]]) assert.ok(Math.abs(dot(p, q) - 1) < 1e-12);
 for (const n of places(1, 3000)) { const q = World.frameAt(n, 6e6), [u, v] = World.spotAt(q, n), m = World.dirAt(q, u, v);assert.ok(Math.hypot(...m.map((x, i) => x - n[i])) * 6e6 < 1e-3);assert.ok(Math.hypot(u - q.u, v - q.v) < World.SHEETS.step / 2, 'no two sheets share numbers');
  const [a, b] = World.waysAt(q, n), e = World.dirAt(q, u + 1000, v);assert.ok(Math.abs(dot(a, n)) < 1e-9 && Math.abs(dot(a, b)) < 1e-9 && Math.abs(dot(b, b) - 1) < 1e-9);assert.ok(Math.abs(dot(e.map((x, i) => (x - m[i]) * 6e6), a) - 1000) < 8, 'a metre of the sheet is a metre'); }
});

test('the ground, its rivers and woods are the same from whichever sheet they are asked for', () => {
 for (const key of ['naboo', 'endor', 'tatooine', 'kuat']) { const P = planet(key), W = World.of(P);let wet = 0;
  for (const n of places(key.length, 250)) { const o = World.sheetAt(n), at = [o.id, ...o.kin.slice(0, 5)].map(id => { const S = X.landOf(W, World.frameOf(World.sheets()[id], P.radius)), [u, v] = World.spotAt(S.at, n);return X.landWith(S, () => { const h = X.landAt(P.kind, u, v, 16), r = X.landAt.river;return [h, r, X.landWoods(S, u, v, h, 16)]; }); });
   if (Math.abs(at[0][1]) < 1) wet++;for (const q of at) { assert.ok(Math.abs(q[0] - at[0][0]) < .01, `${key}: ${q[0]} ${at[0][0]}`);assert.ok(Math.abs(q[2] - at[0][2]) < .01); } } }
});

test('over the line between two sheets the hills go on without a step', () => {
 for (const key of ['endor', 'kijimi']) { const P = planet(key), W = World.of(P), inside = [], across = [];
  for (const id of [3, 40, 77, 120]) { const S = X.landOf(W, World.frameOf(World.sheets()[id], P.radius)), k = World.sheets()[World.sheets()[id].kin[0]], [ku, kv] = World.spotAt(S.at, k.n), l = Math.hypot(ku - S.at.u, kv - S.at.v), c = (ku - S.at.u) / l, s = (kv - S.at.v) / l;
   X.landWith(S, () => { const go = (from, to, out) => { let was = null;for (let d = from; d < to; d += 100) { const h = X.landAt(P.kind, S.at.u + c * d, S.at.v + s * d, 60);if (was != null) out.push(Math.abs(h - was));was = h; } };go(1e5, 2.2e5, inside);go(l / 2 - 7e4, l / 2 + 7e4, across); }); }
  const top = l => l.sort((a, b) => b - a)[Math.floor(l.length * .002)];assert.ok(top(across) < Math.max(150, top(inside) * 1.6), `${key} ${top(across)} ${top(inside)}`); }
});

test('a battle’s field lies on the sheet of its place: the hills under a flight are those that are fought on', () => {
 const P = planet('naboo'), W = World.of(P);for (const s of World.sites(W).filter(q => q.key !== 'coast').slice(0, 4)) { const q = X.landSite(W, s.n, P.radius, World.terrainFor(s.biome, s.lie), {plain: s.lie === 'flat'});assert.equal(q.S.at.id, World.sheetAt(s.n).id);
  const n = X.landDir(q.S, ...q.uv);assert.ok(Math.acos(dot(n, World.unit(s.n))) * P.radius < 13000, 'near the place that was chosen');
  const F = X.landOf(W, World.frameAt(n, P.radius)), at = World.spotAt(F.at, n), h = (S, u, v) => X.landWith(S, () => X.landAt(P.kind, u, v, 13));for (const [x, y] of [[0, 0], [700, -300], [-1400, 900]]) assert.ok(Math.abs(h(q.S, q.uv[0] + x, q.uv[1] + y) - h(F, at[0] + x, at[1] + y)) < .02); }
});
