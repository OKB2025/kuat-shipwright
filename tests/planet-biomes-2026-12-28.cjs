// 2026-12-28 (user「惑星の外観とバイオームを連動させて」; docs/planet-biomes-2026-12-28.md): one map of a planet (Core World) for its picture from orbit, the ground one flies over, and the land a battle is fought on.
const {test} = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
const root = path.resolve(process.env.KS_TEST_ROOT || path.join(__dirname, '..')), context = vm.createContext({console, structuredClone, performance, navigator: {language: 'en-US'}});
for (const f of ['data/reference.js', 'data/imperial2.js', 'data/fleet.js', 'js/core.js', 'js/gfx.js', 'js/lang-en.js', 'js/i18n.js']) vm.runInContext(fs.readFileSync(path.join(root, f), 'utf8'), context, {filename: f});
const run = code => vm.runInContext(code, context), {G, R, X, World, Galaxy, t} = run('({R:Rts,G:Ground,X:Gfx,World,Galaxy,t:KSI18n.t})'), plain = v => JSON.parse(JSON.stringify(v));
const gfx = fs.readFileSync(path.join(root, 'js/gfx.js'), 'utf8'), app = fs.readFileSync(path.join(root, 'js/app.js'), 'utf8');
const planet = key => { const v = Galaxy.BY[key].v;return World.planetOf({name: key, planet: {gal: key, kind: v.k, look: v.look || null, ring: v.ring || null, radius: v.r}}); }, of = key => World.of(planet(key));
const solid = Object.keys(Galaxy.BY).filter(k => Galaxy.BY[k].v && Galaxy.BY[k].v.k !== 3);

test('every world of the galaxy map with ground has a map, and its countries have the parts its climate says', () => {
 assert.ok(solid.length > 70);for (const k of Object.keys(World.CLIMATES)) assert.ok(Galaxy.BY[k], k + ' is on the galaxy map');
 for (const k of solid) { const W = of(k);assert.ok(W, k);if (W.kind === 0) { assert.deepEqual(plain(W.share), {city: 1});continue; }
  let worst = 0;const land = {};let all = 0;for (const p of World.points()) { const S = World.feel(W, p.n);if (S.e <= 0) continue;const z = W.zones[World.near(W, S)].k;land[z] = (land[z] || 0) + p.a;all += p.a; }
  if (all > 0 && W.share.sea < .9) for (const z of W.zones) worst = Math.max(worst, Math.abs((land[z.k] || 0) / all - z.share));assert.ok(worst < .04, `${k}: ${worst}`);
  const sea = World.CLIMATES[k]?.sea;if (sea > 0) assert.ok(Math.abs(W.share.sea - sea) < .02, `${k}: sea ${W.share.sea}`); }
 assert.equal(World.of({world: 'bespin', kind: 3}), null, 'a gas giant has none');assert.equal(World.of({kind: 2}), null, 'nor a world without a name');
});

test('planets told of as desert, ice, forest, swamp, lava, city are that', () => {
 const main = k => Object.entries(of(k).share).filter(([z]) => z !== 'sea').sort((a, b) => b[1] - a[1])[0][0];
 for (const [k, z] of [['tatooine', 'desert'], ['jakku', 'desert'], ['hoth', 'ice'], ['csilla', 'ice'], ['endor', 'giant'], ['kashyyyk', 'giant'], ['takodana', 'forest'], ['dagobah', 'swamp'], ['mustafar', 'lava'], ['yavin', 'jungle'], ['felucia', 'fungus'], ['christophsis', 'crystal'], ['umbara', 'gloom'], ['crait', 'salt'], ['geonosis', 'rock'], ['coruscant', 'city']]) assert.equal(main(k), z, k);
 for (const k of ['scarif', 'moncala']) assert.ok(of(k).share.sea > .9, k);for (const k of ['tatooine', 'jakku', 'geonosis']) assert.equal(of(k).share.sea, 0, k);
});

test('the same place is the same country each time, and the places to come down at are what they are called', () => {
 for (const k of ['naboo', 'hoth', 'ryloth', 'scarif', 'coruscant', 'moncala']) { const W = of(k), l = World.sites(W);assert.ok(l.length >= 1);assert.equal(new Set(l.map(q => q.key)).size, l.length);
  for (const s of l) if (k !== 'moncala') { const q = World.at(W, s.n);assert.equal(q.biome, s.biome);assert.equal(q.lie, s.lie);assert.equal(q.sea, false);assert.equal(World.at(W, s.n).e, q.e); }
  for (let i = 0; i < 12; i++) { const p = World.pick(W, R.rng(i));if (k !== 'moncala') assert.equal(World.at(W, p.n).sea, false); } }
 const names = World.sites(of('naboo')).map(q => q.biome);for (const b of ['grass', 'forest', 'swamp', 'mount']) assert.ok(names.includes(b), b);
});

test('the picture from orbit does the same sums: the shader’s noise worked out here in 32-bit floats', () => {
 // The shader's w3 step by step with every value rounded to a 32-bit float, against World.noise; and the numbers of the sums that both files write down.
 assert.match(gfx, /vec4 pm\(vec4 x\)\{x-=289\.0\*step\(288\.5,x\);/);const f = Math.fround, floor = Math.floor, m = x => f(x - f(floor(f(f(x + f(.5)) / f(289))) * 289)), pms = slip => x => { if (x >= 288.5) x -= 289;x = f(f(f(34 * x) + 1) * x);x = f(x - f(floor(f(f(x / 289) * (1 + slip))) * 289));if (x >= 288.5) x -= 289;return x <= -.5 ? x + 289 : x; };let pm = pms(0);
 const w3 = p => { const i = p.map(x => floor(f(x))), u = p.map((x, k) => { const q = f(f(x) - i[k]);return f(f(q * q) * f(3 - f(2 * q))); }), I = i.map(m), a = [0, 1].map(k => pm(I[0] + k)), v = (x, y, z) => pm(f(pm(f(a[x] + I[1] + y)) + I[2] + z)), mix = (a, b, t) => f(f(a * f(1 - t)) + f(b * t));
  return f(mix(mix(mix(v(0, 0, 0), v(0, 0, 1), u[2]), mix(v(0, 1, 0), v(0, 1, 1), u[2]), u[1]), mix(mix(v(1, 0, 0), v(1, 0, 1), u[2]), mix(v(1, 1, 0), v(1, 1, 1), u[2]), u[1]), u[0]) / 288); };
/* also on a chip whose division is off by three of the last places */ const r = R.rng(3);let off = 0;for (const slip of [0, 1.8e-7, -1.8e-7]) for (let i = 0; i < 4000; i++) { pm = pms(slip);const p = [0, 1, 2].map(() => (r() - .3) * 420);off = Math.max(off, Math.abs(w3(p) - World.noise(...p.map(f)))); }assert.ok(off < 2e-3, String(off));
 const glsl = gfx.slice(gfx.indexOf('vec3 world(vec3 n'), gfx.indexOf('return lit;}')), js = String(World.feel);
 for (const [a, b] of [['0.4375)*0.45-up*0.4+e1*2.0', '.4375) * .45 - up * .4 + e1 * 2'], ['0.46875)*2.2+e1*5.0', '.46875) * 2.2 + e1 * 5'], ['0.46875)*2.4-e1*5.0', '.46875) * 2.4 - e1 * 5'], ['vec3(1.6,1.0,0.8)', null], ['/0.10', null]]) { assert.ok(glsl.includes(a), a);if (b) assert.ok(js.includes(b), b); }
 assert.deepEqual(plain(World.NEAR), [1.6, 1, .8]);assert.equal(World.BLEND, .1);assert.match(glsl, /for\(int i=0;i<9;i\+\+\)/);assert.equal(World.OCT.e, 9);assert.match(glsl, /if\(i<5\)/);assert.equal(World.OCT.fine, 5);
});

test('without a place a battle has the land its kind had, step for step', () => {
 const was = {0: [.3, .05, 0], 2: [.2, .12, .05], 4: [.03, .15, .02], 6: [0, .14, 0], 8: [.36, .08, .06]};for (const k of Object.keys(was)) { assert.deepEqual(plain(G.PLANET_TERRAIN[k]).slice(0, 3), was[k]);const m = G.makeMap(5, +k);assert.equal('biome' in m, false); }
 const a = G.createBattle(G.drillConfig({seed: 7})), b = G.createBattle(G.drillConfig({seed: 7, ground: {}}));assert.deepEqual([...a.map.t], [...b.map.t]);assert.deepEqual(Object.keys(plain(a.planet)), ['kind', 'name']);
});

test('a battle in a country has its shares of woods, hills and water', () => {
 for (const k of World.KEYS) { const T = World.BIOMES[k].terrain;let n = [0, 0, 0, 0];for (let s = 1; s <= 6; s++) { const m = G.makeMap(s, 2, k);assert.equal(m.biome, k);assert.equal(m.urban, !!T[3]);m.t.forEach(x => n[x]++); }/* the squares by the landing zone and the objectives are clear of woods */
  const all = n.reduce((p, q) => p + q);assert.ok(Math.abs(n[2] / all - T[1]) < .02, k);assert.ok(n[1] / all <= T[0] + .01 && n[1] / all >= T[0] * .5 - .01, `${k} ${n[1] / all}`);assert.ok(n[3] / all <= T[2] + .01, k); }
 const b = G.createBattle(G.drillConfig({seed: 7, kind: 2, ground: {biome: 'desert', place: '赤道付近の砂漠', at: {planet: planet('tatooine'), n: [1, 0, 0]}}}));assert.equal(b.map.biome, 'desert');assert.equal(b.planet.place, '赤道付近の砂漠');assert.ok(!b.map.t.includes(1), 'no woods in the desert');
 assert.equal(G.createBattle(G.drillConfig({seed: 7, ground: {biome: 'constructor'}})).map.biome, undefined, 'a name that is no country is none');
});

test('plains are as usual as the climate says: flat grassland, desert, ice and forest, and the heights in the mountains', () => {
 let flat = 0, high = 0;for (const k of solid) { const l = World.liesOf(of(k));assert.ok(Math.abs(l.flat + l.hills + l.high - 1) < 1e-9);flat += l.flat / solid.length;high += l.high / solid.length; }
 assert.ok(flat > .45 && flat < .75, `a plain every other time: ${flat}`);assert.ok(high > .05 && high < .25, String(high));
 const lies = k => World.liesOf(of(k));assert.ok(lies('tatooine').flat > .45);assert.ok(lies('kijimi').high > .4, 'a world of mountains stays one');assert.ok(lies('alderaan').high > .25);
 const slope = (k, key) => { const P = planet(k), W = World.of(P), s = World.sites(W).find(q => q.key === key);assert.ok(s, `${k} ${key}`);return X.landSite(W, s.n, P.radius, World.terrainFor(s.biome, s.lie), {plain: s.lie === 'flat'}); };
 for (const [k, key] of [['naboo', 'grass'], ['tatooine', 'desert'], ['hoth', 'ice'], ['endor', 'forest']]) { const a = slope(k, key), b = slope(k, key + ':hills');assert.ok(a.slope < 2 && a.steep < .02, `${k} ${key} ${a.slope}`);assert.ok(b.slope > a.slope * 1.5, `${k} ${key}: ${b.slope}`); }
 assert.ok(slope('naboo', 'mount').slope > 5);assert.equal(G.terrainShares(2, 'grass', 'flat')[1] < .01, true);
});

test('a forest is trees as far as one sees, on the field and round it, with room to land and about the objectives', () => {
 const P = planet('endor'), W = World.of(P), s = World.sites(W).find(q => q.key === 'forest'), q = X.landSite(W, s.n, P.radius, World.terrainFor('forest', 'flat'), {plain: true}), S = q.S, [u, v] = q.uv;
 const share = (x0, y0, w, d) => { let n = 0, all = 0;for (let y = y0; y < y0 + d; y += 90) for (let x = x0; x < x0 + w; x += 90) { all++;n += X.woodsAt(S, u + x, v + y) > .5; }return n / all; };
 S.clear = [];const near = share(-1500, -1000, 3000, 2000), far = share(-6000, -6000, 12000, 12000);assert.ok(near > .6 && far > .6, `${near} ${far}`);
 S.clear = [{u, v: v + 820, w: 3200, d: 440}];assert.ok(share(-1500, 660, 3000, 320) < .02, 'the landing zone is clear');assert.ok(share(-1500, -1000, 3000, 1500) > .55);
 const T = World.BIOMES.forest.terrain;assert.ok(T[0] > .7);const m = G.makeMap(3, 2, 'forest', 'flat');for (const o of m.objectives) assert.notEqual(m.t[Math.floor(o.pos[1] / 100) * m.cols + Math.floor(o.pos[0] / 100)], 1);
 // None in the desert, on an ice world, in the water; and a tile that is drawn has them at its points.
 for (const [k, key] of [['tatooine', 'desert'], ['hoth', 'mount']]) { const Q = planet(k), w = World.of(Q);assert.equal(X.landOf(w, S.at).woods, false, k); }
 const t2 = X.landWith(S, () => X.landTile(P.kind, 1, Math.floor(u / 1024), Math.floor(v / 1024), null));assert.ok(t2.wooded && t2.D.length === (33 * 33 + 4 * 33));assert.equal(X.landTile(2, 1, 3, 3, null).D, null, 'the land by kind has none');
 for (const T of Object.values(X.TREES)) for (const k of ['near', 'simple']) { const V = X.treeMesh(T[k]);assert.equal(V.length % 21, 0);assert.ok(V.length / 21 <= (k === 'simple' ? 26 : 70), 'light ones'); }
});

test('among giant trees the broad vehicles have to go round the dense stands, and one sees less far; nowhere else', () => {
 const lie = 'flat', on = (key, biome) => { const P = planet(key), W = World.of(P), s = World.sites(W).find(q => q.key === biome), q = X.landSite(W, s.n, P.radius, World.terrainFor(biome, lie), {plain: true}), S = q.S, [u, v] = q.uv;S.clear = [{u, v: v + 820, w: 3200, d: 440}];
  const land = {at: (x, y) => X.landWith(S, () => { const h = X.landAt(P.kind, u + x - 1500, v + y - 1000, 3.2), w = Math.abs(X.landAt.river) < 1.4 ? Math.max(0, X.landAt.water) : 0;return [h, w > h ? w : null]; }), cover: (x, y) => X.woodsAt(S, u + x - 1500, v + y - 1000) > .5 ? 1 : 0, stand: (x, y) => X.groveAt(S, u + x - 1500, v + y - 1000)};
  return {S, m: G.createBattle(G.clashConfig('republic', 'empire', {seed: 3, kind: P.kind, land, ground: G.whereOf(P, s), guard: .5})).map}; };
 const {S, m} = on('endor', 'giant'), cells = m.gap.length, tight = m.gap.filter(x => x < 13).length / cells, narrow = m.gap.filter(x => x < 10).length;assert.ok(tight > .05 && tight < .35, 'dense stands: ' + tight);assert.equal(narrow, 0, 'a tank, a speeder and men get through everywhere');assert.ok(m.woodM > 50);
 for (const o of m.objectives) assert.equal(m.gap[Math.floor(o.pos[1] / 50) * 60 + Math.floor(o.pos[0] / 50)], 99, 'an objective lies free');
 const wet = m.deep.filter(x => x > .1);assert.ok(wet.length / cells > .01 && wet.length / cells < .3, 'brooks');assert.ok(Math.max(...wet) < 6);assert.ok(X.GROVES.giant.gap[1] < X.GROVES.giant.gap[0]);
 assert.equal(on('naboo', 'forest').m.gap, undefined, 'the trees of other forests are pushed over');assert.ok(S.groves && S.brooks);
 for (const name of ['giant', 'pine', 'broad', 'thin', 'fern', 'bush', 'log', 'stone']) for (const l of [0, 1, 2, 3]) { const V = X.groveMeshes.make(name, l);assert.equal(V.length % 27, 0, name);assert.ok(V.every(Number.isFinite), name + l);assert.ok(V.length / 27 < [80, 150, 860, 60][l] || l !== 3 && !['giant', 'pine', 'broad', 'thin'].includes(name), `${name} ${l}: ${V.length / 27} triangles`); }
});

test('the planet a moon goes round stands in its sky, over a battle on the ground too', () => {
 for (const [k, kind] of [['endor', 3], ['yavin', 3], ['ajankloss', 3], ['rishi', 2]]) assert.equal(R.sceneParent(k)?.kind, kind, k);for (const k of ['naboo', 'coruscant', 'bespin', null]) assert.equal(R.sceneParent(k), null, String(k));
 const s = R.sceneForKey('endor', 6e6);assert.deepEqual(plain(s.parentDir), plain(R.sceneParent('endor').dir), 'where the space battle has it');assert.ok(app.includes('parent: groundParent(') && app.includes('{bodies:gs.parent}'));assert.ok(gfx.includes('for (const q of ground.bodies || []) this.drawPlanet('));
});

test('a landing in the fleet battle is fought in a country of the planet it is on, a siege always in the same', () => {
 const had = R.groundHooks.land, w = {seed: 4, sector: {systems: [{name: 'タトゥイーン', planet: {gal: 'tatooine', kind: 6, radius: 5.2e6, look: null}}, {name: '名のない星', planet: {kind: 2, radius: 5e6}}, {name: 'ガス', planet: {kind: 3, radius: 4e7}}]}};
 try { R.groundHooks.land = null;const seen = new Set();for (let s = 0; s < 40; s++) seen.add(G.groundOf(w, 0, s * 977).where.biome);assert.ok(seen.has('desert') && seen.has('rock'));for (const b of seen) assert.ok(['desert', 'rock', 'salt'].includes(b), b);
  assert.deepEqual(plain(G.groundOf(w, 0, 99)), plain(G.groundOf(w, 0, 99)));const own = G.groundOf(w, 1, 5);assert.ok(own.where.biome, 'a world the map does not name has one too');assert.deepEqual(plain(G.groundOf(w, 2, 5).where), {}, 'a gas giant has none');
  // The place that was chosen; and a page's own land, that says nothing of a country, is taken as it is.
  const W = of('tatooine'), rock = World.sites(W).find(q => q.biome === 'rock');assert.equal(G.groundOf(w, 0, 1, rock.n).where.biome, 'rock');
  let asked;R.groundHooks.land = (...a) => { asked = a;return {kind: 6, land: {at: () => [100, null]}}; };const g = G.groundOf(w, 0, 1, rock.n);assert.equal(asked[3].biome, 'rock');assert.deepEqual(plain(g.where), {});assert.equal(g.kind, 6);
  // Where the ships have burnt it, it is burnt ground, without woods.
  R.groundHooks.land = null;w.scars = {0: [{n: rock.n, r: 2e5, deep: 1, k: 'shot', t: 0}]};const burnt = G.groundOf(w, 0, 1, rock.n).where;assert.equal(burnt.biome, 'burnt');assert.equal(World.BIOMES.burnt.terrain[0], 0);
  w.scars = {0: [{k: 'bdz', all: 1, t: 0}]};for (let s = 0; s < 10; s++) assert.equal(G.groundOf(w, 0, s).where.biome, 'burnt'); } finally { R.groundHooks.land = had; }
});

test('the land one stands on follows the map: its relief, its colours, its water', () => {
 const site = (k, biome) => { const P = planet(k), W = World.of(P), s = World.sites(W).find(q => q.biome === biome) || World.sites(W)[0];return {P, W, s, q: X.landSite(W, s.n, P.radius, World.terrainFor(s.biome, s.lie), {plain: s.lie === 'flat'})}; };
 const look = o => X.landWith(o.q.S, () => X.landLook(o.P.kind, o.q.uv[0], o.q.uv[1]));const a = look(site('tatooine', 'desert')), b = look(site('endor', 'forest')), c = look(site('hoth', 'ice'));
 assert.ok(a.c[0][0] > a.c[0][2] * 1.5, 'sand');assert.ok(b.c[0][1] > b.c[0][0] * 1.3 && b.wood > .5, 'green, wooded');assert.ok(c.c[0][2] > .7, 'white');
 for (const [k, z] of [['naboo', 'grass'], ['naboo', 'mount'], ['endor', 'forest'], ['tatooine', 'desert'], ['hoth', 'ice'], ['mustafar', 'lava']]) { const o = site(k, z);assert.ok(o.q.wet < .2 && o.q.steep < .4, `${k} ${z} ${o.q.wet} ${o.q.steep}`); }
 const o = site('naboo', 'grass'), m = site('naboo', 'mount');assert.ok(m.q.slope > o.q.slope, 'the mountains are steeper');assert.notDeepEqual(plain(o.q.uv), plain(m.q.uv), 'each place has its own ground');
 // The direction of a place of the plane and back.
 const S = o.q.S, p = X.landPlace(S, X.landDir(S, S.at.u + 5300, S.at.v - 8100));assert.ok(Math.hypot(p[0] - S.at.u - 5300, p[1] - S.at.v + 8100) < .5);
 const was = X.landAt(2, 1000, 2000, 16);X.landWith(S, () => X.landAt(2, 1000, 2000, 16));assert.equal(X.landAt(2, 1000, 2000, 16), was, 'the land by kind is as before afterwards');
});

test('the page: drills choose a planet and a place; every new word is in English too', () => {
 assert.match(app, /sel\('planet', '惑星'/);assert.match(app, /data-gdset="place:/)/* 2026-12-31 the places are pins on the map now (docs/results-and-drill-2026-12-31.md) */;assert.match(app, /World\.lookOf\(sy\)/);const kana = /[ぁ-んァ-ヶ一-龠]/;
 for (const k of World.KEYS) assert.ok(!kana.test(t(World.BIOMES[k].name)), World.BIOMES[k].name);
 for (const p of ['naboo', 'hoth', 'tatooine', 'scarif', 'mustafar']) for (const s of World.sites(of(p))) assert.ok(!kana.test(t(s.name)), t(s.name));
 for (const s of ['惑星', '降下地点', '指定しない（演習場）', '乱数で決める']) assert.ok(!kana.test(t(s)), s);
});
