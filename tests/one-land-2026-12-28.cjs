// 2026-12-28 (user「上空からの地形の簡略化は艦の簡略化と同じものと考えて」, 「連動させるのではなく実質的に同じ空間で戦わせて」; docs/one-land-2026-12-28.md): one ground for every place of a planet, whoever asks and from however far.
const {test} = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
const root = path.resolve(process.env.KS_TEST_ROOT || path.join(__dirname, '..')), context = vm.createContext({console, structuredClone, performance, navigator: {language: 'en-US'}});
for (const f of ['data/reference.js', 'data/imperial2.js', 'data/fleet.js', 'js/core.js', 'js/gfx.js']) vm.runInContext(fs.readFileSync(path.join(root, f), 'utf8'), context, {filename: f});
const run = code => vm.runInContext(code, context), {G, R, X, World, Galaxy, Globe} = run('({R:Rts,G:Ground,X:Gfx,World,Galaxy,Globe})'), plain = v => JSON.parse(JSON.stringify(v));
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

test('from above the ground has the colours of its own countries, whatever the tile, and a wood seen from far off its share of trees', () => {
 for (const key of ['endor', 'naboo']) { const P = planet(key), W = World.of(P), s = World.sites(W).find(q => q.key !== 'coast'), S = X.landOf(W, World.frameAt(s.n, P.radius)), [u, v] = World.spotAt(S.at, s.n);
  X.landWith(S, () => { for (const l of [1, 5, 8]) { const Z = 512 * 2 ** l, i = Math.floor(u / Z), j = Math.floor(v / Z), A = X.landTints(S, l, i, j), n = 32, c = Z / n;assert.equal(A.length, (33 * 33 + 4 * 33) * 24);
    for (const [a, b] of [[0, 0], [16, 8], [32, 32]]) { const look = X.landLook(P.kind, i * Z + a * c, j * Z + b * c), o = (b * 33 + a) * 24;for (let k = 0; k < 4; k++) for (let m = 0; m < 3; m++) assert.ok(Math.abs((A[o + k * 4 + m] / 255) ** 2 - look.c[k][m]) < .012, `${key} ${l} ${k}`); } } }); }
 const P = planet('endor'), W = World.of(P), s = World.sites(W).find(q => q.biome === 'giant') || World.sites(W)[0], S = X.landOf(W, World.frameAt(s.n, P.radius)), [u, v] = World.spotAt(S.at, s.n);
 X.landWith(S, () => { let near = 0, n = 0;for (let a = 0; a < 40; a++) for (let b = 0; b < 40; b++) { near += X.landWoods(S, u + a * 211, v + b * 197, 99, 6);n++; }const far = X.landRead(S, u + 4000, v + 4000, 1500)[14];assert.ok(Math.abs(near / n - far) < .15, `${near / n} ${far}`); });
});

test('a brook in a tile of points far apart is as narrow as it is', () => {
 const P = planet('endor'), W = World.of(P), s = World.sites(W).find(q => q.biome === 'giant') || World.sites(W)[0], S = X.landOf(W, World.frameAt(s.n, P.radius)), [u, v] = World.spotAt(S.at, s.n);
 X.landWith(S, () => { const share = l => { const Z = 512 * 2 ** l, m = Math.max(1, 2 / 2 ** l), t = [];for (let a = 0; a < m; a++) for (let b = 0; b < m; b++) t.push(X.landTile(P.kind, l, Math.floor(u / 1024) * 1024 / Z + a, Math.floor(v / 1024) * 1024 / Z + b, null));let wet = 0, n = 0;
   for (const q of t) for (let b = 0; b < 32; b++) for (let a = 0; a < 32; a++) for (let e = 0; e < 5; e++) for (let f = 0; f < 5; f++) { const r = (x, y) => q.F[((b + y) * 33 + a + x) * 8 + 3], p = (e + .5) / 5, z = (f + .5) / 5, w = (r(0, 0) * (1 - p) + r(1, 0) * p) * (1 - z) + (r(0, 1) * (1 - p) + r(1, 1) * p) * z;n++;if (Math.abs(w) < 1) wet++; }return wet / n; }, fine = share(-1), far = share(1);assert.ok(fine > 0);assert.ok(far < fine * 2.2 + .004, `${fine} ${far}`); });
});

test('what the shader adds up for sin and cos is right to a metre on the globe', () => {
 const src = fs.readFileSync(path.join(root, 'js/gfx.js'), 'utf8'), vs = src.slice(src.indexOf('const VS_GLOBE'), src.indexOf('const FS_GLOBE'));assert.ok(!/\b(sin|cos)\(/.test(vs));
 const R0 = 6e6, sk = w => (1 - w / 6 * (1 - w / 20 * (1 - w / 42 * (1 - w / 72)))) / R0, ck = w => 1 - w / 2 * (1 - w / 12 * (1 - w / 30 * (1 - w / 56 * (1 - w / 90))));
 for (const text of ['1.0-w/6.0*(1.0-w/20.0*(1.0-w/42.0*(1.0-w/72.0)))', '1.0-w/2.0*(1.0-w/12.0*(1.0-w/30.0*(1.0-w/56.0*(1.0-w/90.0))))']) assert.ok(vs.includes(text));
 for (const l of [1e3, 1e5, 1e6, 3e6]) { const t = l / R0;assert.ok(Math.abs(ck(t * t) - Math.cos(t)) * R0 < 1);assert.ok(Math.abs(sk(t * t) * l - Math.sin(t)) * R0 < 1); }
});

test('a battle’s level scene and the globe are one: the ships over it see its units and shells at their places, and none behind the planet', () => {
 const app = fs.readFileSync(path.join(root, 'js/app.js'), 'utf8'), cut = (a, b) => { const i = app.indexOf(a);assert.ok(i >= 0, a);return app.slice(i, app.indexOf(b, i)); }, P = planet('naboo'), W = World.of(P), s = World.sites(W)[0], q = X.landSite(W, s.n, P.radius, World.terrainFor(s.biome, s.lie), {}), n = World.dirAt(q.S.at, ...q.uv);
 const tv = {add: (a, b, k = 1) => a.map((x, i) => x + b[i] * k), sub: (a, b) => a.map((x, i) => x - b[i]), scale: (a, k) => a.map(x => x * k), dot, len: a => Math.hypot(...a), norm: a => World.unit(a)}, b = {map: {kind: P.kind}, seed: 1, planet: {at: {n: s.n, planet: P}}, time: 100, acc: 0, sides: [{faction: 'empire'}, {faction: 'cis'}], fx: [{t: 99.8, at: [700, 400], k: 'n'}], units: [{kind: 'veh', side: 0, n: 4, landed: true, pos: [1500, 1000]}, {kind: 'inf', side: 1, n: 30, pos: [2500, 300]}, {kind: 'inf', side: 1, n: 0, pos: [0, 0]}]};
 const S = q.S.at, place = T => Globe.field({radius: P.radius, center: [0, -P.radius, 0]}, S, {T, o: [1500 - (q.uv[0] - S.u), 1000 - (q.uv[1] - S.v)]});/* Ground.placeOf */
 const x = vm.createContext({World, Globe, tv, Math, WeakMap, WeakSet, Number, gsLand: () => ({site: {S: q.S, uv: q.uv}}), gsFlat: () => false, gsWide: () => false, gsFloor: () => [12, null], gsFac: f => f, gdUnitVisible: () => true, trialSys: () => ({planet: P}), view: {canvas: {height: 1080}, cam: {fov: .9}, eye: () => [0, 0, 0]}, trial: {rts: {sys: 3, w: {landings: [{sys: 3, b, place: place(null)}, {sys: 4, b, place: place(null)}]}}, P: n.map(v => v * (P.radius + 160000))}});
 vm.runInContext(cut('const GS_SPECK', '\n') + '\n' + cut('const landDust', 'function gsSpeck(') + '\nthis.landView=landView;', x);const o = x.landView();assert.equal(o.specks.length, 10);assert.equal(o.marks.length, 6, 'a flash and its dust');
 const under = tv.add(o.specks[0], x.trial.P);assert.ok(Math.hypot(...tv.sub(under, tv.scale(n, P.radius + 12))) < 1, 'the unit in the middle of the first 3 × 2 km stands where the field was looked for');
 const e = World.waysAt(q.S.at, n), d = tv.sub(tv.add(o.specks[5], x.trial.P), under);assert.ok(Math.abs(dot(d, e[0]) - 1000) < 2 && Math.abs(dot(d, e[1]) + 700) < 2);x.trial.P = tv.scale(x.trial.P, -1);assert.equal(x.landView(), null, 'the planet is in the way');
 x.trial.rts.w.landings[0].place = place(Globe.face(n));x.trial.P = [0, P.radius + 160000, 0];const o2 = x.landView();assert.ok(Math.hypot(...tv.sub(tv.add(o2.specks[0], x.trial.P), [0, P.radius + 12, 0])) < 1, 'a planet turned so that the place lies under the fleets (w.over)');
 const T = [e[0], n, e[1]];for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) assert.ok(Math.abs(dot(T[i], T[j]) - (i === j ? 1 : 0)) < 1e-9);
});

test('the page draws the planet turned as the battle has it: the land under a ship over the field is the field’s, and its ways lie as the map’s do', () => {
 const app = fs.readFileSync(path.join(root, 'js/app.js'), 'utf8'), cut = (a, b) => { const i = app.indexOf(a);assert.ok(i >= 0, a);return app.slice(i, app.indexOf(b, i)); }, P = planet('naboo'), W = World.of(P), s = World.sites(W)[0], w = {over: {3: s.n}};
 const tv = {add: (a, b, k = 1) => a.map((x, i) => x + b[i] * k), sub: (a, b) => a.map((x, i) => x - b[i]), scale: (a, k) => a.map(x => x * k), cross: (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], dot, len: a => Math.hypot(...a), norm: a => World.unit(a)};
 const x = vm.createContext({World, Globe, Gfx: X, C: run('Core'), tv, Math, trial: {rts: {sys: 3, w}, P: [0, P.radius + 2e5, 0]}, trialSys: () => ({key: 'rts', planet: {...P, axis: [0, 0, 1], world: 'naboo'}})});
 vm.runInContext(cut('function trialFace(){', 'function trialLandAt(') + '\nthis.f={trialFace,trialToMap,trialToSky,trialChart};', x);const T = x.f.trialFace(), q = x.f.trialChart(), [u, v] = World.spotAt(q.land.at, s.n), [a, b] = World.waysAt(q.land.at, s.n);
 assert.ok(Math.hypot(q.u - u, q.v - v) < 1, 'straight under it');for (const [p, d] of [[q.a, a], [q.b, b]]) { const e = x.f.trialToSky(T, d);assert.ok(Math.abs(dot(p, e) - 1) < 1e-9);assert.ok(Math.abs(p[1]) < 1e-9, 'level'); }
 const m = [.3, -.5, .8];assert.ok(x.f.trialToMap(T, x.f.trialToSky(T, m)).every((c, i) => Math.abs(c - m[i]) < 1e-9));const was = q;w.over = null;assert.equal(x.f.trialFace(), null);const n = x.f.trialChart();assert.notEqual(n, was, 'another planet under it: begun anew');const [u1, v1] = World.spotAt(n.land.at, [0, 1, 0]);assert.ok(Math.hypot(n.u - u1, n.v - v1) < 1);
});
