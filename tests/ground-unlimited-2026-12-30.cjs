'use strict';
// 2026-12-30 (user「地上戦は射程に対して近くに展開しすぎ、もっと広げるべきでは？」「事実上無制限にするべきでは？」, answered 「この形で作る」; docs/ground-unlimited-2026-12-30.md) A battle on the ground without an edge.
const {test} = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
const root = path.resolve(process.env.KS_TEST_ROOT || path.join(__dirname, '..')), context = vm.createContext({console, structuredClone, performance});
for (const f of ['data/reference.js', 'data/imperial2.js', 'data/fleet.js', 'js/core.js', 'js/gfx.js']) vm.runInContext(fs.readFileSync(path.join(root, f), 'utf8'), context, {filename: f});
const {G, X, R} = vm.runInContext('({G:Ground,X:Gfx,R:Rts})', context), app = fs.readFileSync(path.join(root, 'js/app.js'), 'utf8'), hyp = Math.hypot, plain = v => JSON.parse(JSON.stringify(v));
const real = (kind, [u0, v0]) => { const sea = X.LAND.kinds[kind].sea > -5 ? 0 : -1e4, L = {free: true, n: 0, at(x, y) { L.n++;const h = X.landAt(kind, u0 + x - 1500, v0 + y - 1000, 16), w = Math.max(sea, Math.abs(X.landAt.river) < 1.4 ? X.landAt.water : -1e4);return [h, w > h ? w : null]; }};return L; };
const PLAIN = {free: true, at: () => [0, null]}, make = (a, d, mission, land = PLAIN, seed = 7, kind = 2, armies) => G.createBattle(G.clashConfig(a, d, {seed, kind, land, mission, ...(armies ? {armies} : {})}));
const state = b => JSON.stringify([b.time, b.result, b.units.map(u => [u.id, u.n, u.pending, ...u.pos, u.order.type])]), of = (b, i) => b.units.filter(u => u.side === i && u.landed && u.n > 0);
const between = b => { let m = Infinity;for (const p of of(b, 0)) for (const q of of(b, 1)) m = Math.min(m, hyp(p.pos[0] - q.pos[0], p.pos[1] - q.pos[1]));return m; }, sound = b => b.units.every(u => u.pos.every(Number.isFinite) && (u.line || []).every(q => q.x == null || Number.isFinite(q.x) && Number.isFinite(q.y)));

test('how far apart they begin follows from the guns and the pace: an army that rides far out, one that walks nearer, a landing beyond the reach of those that hold', () => {
 const a = make('empire', 'cis', 'maneuver', PLAIN, 7, 2, ['empireArmy', 'cis']), P = a.map.plan;G.start(a);assert.ok(a.map.free);assert.ok(P.R > 1200 && P.R <= 4000);assert.ok(P.apart > 10000 && P.apart < 13000, `apart ${P.apart}`);assert.ok(between(a) > 9000, `first ${between(a)}`);assert.ok(!P.foot);
 const w = make('cis', 'empire', 'front');G.start(w);assert.ok(w.map.plan.foot);assert.ok(w.map.plan.apart >= 2.6 * w.map.plan.R - 1 && w.map.plan.apart < 7000, `on foot ${w.map.plan.apart}`);assert.ok(between(w) > 3500);
 const l = make('empire', 'cis', 'assault', PLAIN, 7, 2, ['empire', 'cis']), g = l.map.objectives[2].pos, off = hyp(l.map.lz[0] - g[0], l.map.lz[1] - g[1]);assert.ok(off > 4000 && off < 6500, `lands ${off}`);
 // The same army with the longest guns there are among its own begins farther out: the distance is the guns', not a number of the field's.
 const only = key => G.createBattle({seed: 7, planet: {kind: 2}, land: PLAIN, mission: 'maneuver', sides: [{faction: 'empire', role: 'attack', forces: [{kind: 'veh', key, n: 8}], lift: null}, {faction: 'empire', role: 'defend', forces: [{kind: 'veh', key, n: 8}]}]}).map.plan, reach = k => Math.max(0, ...(G.vehicleProfile(k)?.weapons || []).map(w => w.range)), keys = Object.keys(R.VEHICLES).filter(k => G.vehicleProfile(k)?.speedMs > 20 && reach(k) > 0).sort((p, q) => reach(p) - reach(q)), near = only(keys[0]), far = only(keys.at(-1));assert.ok(reach(keys.at(-1)) > 1.5 * reach(keys[0]));assert.ok(far.R > near.R && far.apart > near.apart, `${near.R} ${near.apart} ${far.R} ${far.apart}`);
 // The other two lie to its sides, each a march from it.
 for (const [i, j] of [[0, 2], [1, 2], [0, 1]]) { const p = a.map.objectives[i].pos, q = a.map.objectives[j].pos;assert.ok(hyp(p[0] - q[0], p[1] - q[1]) > 4000); }
});

test('the land is the same whichever part of it is asked for first, and only what is needed is worked out', () => {
 const L = real(2, [16600, -15600]), M = real(2, [16600, -15600]), a = make('empire', 'cis', 'maneuver', L), b = make('empire', 'cis', 'maneuver', M), spots = Array.from({length: 40}, (_, i) => [(i * 7919 % 40000) - 20000, (i * 104729 % 40000) - 20000]);
 const seen = spots.map(p => [a.map.height(...p), G.terrainAt(a.map, ...p)]), back = [...spots].reverse().map(p => [b.map.height(...p), G.terrainAt(b.map, ...p)]).reverse();assert.deepEqual(back, seen);assert.deepEqual(plain(a.map.objectives.map(o => o.pos)), plain(b.map.objectives.map(o => o.pos)));
 const c = make('empire', 'cis', 'maneuver', real(2, [16600, -15600]));assert.ok(c.map.tiles.size < 260, `${c.map.tiles.size} tiles of 1.6 km`);assert.ok(Number.isFinite(a.map.height(3e5, 3e5)), 'also 300 km away');
});

test('one goes where one is sent, beyond what was the edge as well, and comes down wherever one says', () => {
 const b = make('empire', 'cis', 'maneuver', PLAIN, 7, 2, ['empireArmy', 'cis']);b.sides[0].ai = b.sides[1].ai = false;G.start(b);const u = of(b, 0).find(u => u.kind === 'veh' && u.prof.speedMs > 15), to = [u.pos[0] - 21000, u.pos[1] + 9000];for (const e of of(b, 1)) e.sup = 1;
 assert.equal(G.order(b, u.id, {type: 'move', to}), 1);const way = G.wayOn(b, u);assert.ok(way && hyp(way.at(-1)[0] - to[0], way.at(-1)[1] - to[1]) < 60);for (let i = 0; i < 1500 && hyp(u.pos[0] - to[0], u.pos[1] - to[1]) > 80; i++) G.step(b, 1);assert.ok(hyp(u.pos[0] - to[0], u.pos[1] - to[1]) < 120, `${hyp(u.pos[0] - to[0], u.pos[1] - to[1])} m off after ${b.time} s`);
 const l = make('republic', 'cis', 'assault'), at = [-9000, 14000];assert.equal(G.deploy(l, 0, at), true);assert.ok(hyp(l.map.lz[0] - at[0], l.map.lz[1] - at[1]) < 300);assert.equal(G.deploy(l, 0, 1500), false);
 G.start(l);for (let i = 0; i < 700 && !of(l, 0).length; i++) G.step(l, 1);assert.ok(of(l, 0).length, 'they are down');assert.ok(sound(l));
});

test('the place where one comes down is moved: what stands behind the others goes round with it; none in the sea or beyond all measure', () => {
 const wet = {free: true, at: x => x > 9000 ? [-20, 0] : [5, null]}, b = make('republic', 'empire', 'assault', wet, 7, 2, ['republic', 'empireArmy']), mid = b.map.objectives.reduce((p, o) => { const s = b.map.objectives.reduce((n, q) => n + hyp(q.pos[0] - o.pos[0], q.pos[1] - o.pos[1]), 0);return !p || s < p.s ? {o, s} : p; }, null).o.pos, was = [...b.map.lz];
 for (const at of [[60000, 1000], [mid[0], mid[1] + 200000], [NaN, 0], 1500]) assert.equal(G.deploy(b, 0, at), false);assert.deepEqual(plain(b.map.lz), was, 'and nothing has changed');
 const guns = () => b.units.filter(u => u.side === 1 && u.behind), side = p => (p[0] - mid[0]) * (b.map.lz[0] - mid[0]) + (p[1] - mid[1]) * (b.map.lz[1] - mid[1]), to = [2 * mid[0] - was[0], 2 * mid[1] - was[1]];assert.equal(G.deploy(b, 0, to), true);assert.ok(hyp(b.map.lz[0] - to[0], b.map.lz[1] - to[1]) < 400);
 for (const u of guns()) { const o = b.map.objectives[u.home].pos;assert.ok(hyp(u.pos[0] - b.map.lz[0], u.pos[1] - b.map.lz[1]) > hyp(o[0] - b.map.lz[0], o[1] - b.map.lz[1]), 'a gun stands behind the place it is for'); }for (const g of b.sides[1].fires?.guns || []) assert.ok(side(g.at) < 0, 'the guns farther back too');assert.ok(sound(b));
 assert.ok(b.map.clear.some(z => z[0] === b.map.lz[0] && z[1] === b.map.lz[1]));
});

test('looking at the ways of the units changes nothing', () => {
 const play = look => { const b = make('empire', 'cis', 'maneuver', real(2, [16600, -15600]), 7, 2, ['empireArmy', 'cis']);G.start(b);for (let i = 0; i < 700; i++) { G.step(b, 1);if (look && i % 5 === 0) for (const u of b.units) G.wayOn(b, u); }return state(b); };assert.equal(play(true), play(false));
});

test('a river, a wall of rock and a pit: the way goes round, and there is none where there is none', () => {
 // A wall 30 km long with one gap at x = 9,000, and a basin nobody gets out of.
 const at = (x, y) => [Math.abs(y - 4000) < 60 && Math.abs(x) < 15000 && Math.abs(x - 9000) > 150 ? 300 : hyp(x + 6000, y + 6000) > 900 && hyp(x + 6000, y + 6000) < 1100 ? 400 : 0, null], b = make('empire', 'cis', 'maneuver', {free: true, at}, 7, 2, ['empireArmy', 'cis']);b.sides[0].ai = b.sides[1].ai = false;G.start(b);
 const u = of(b, 0).find(u => u.kind === 'veh');u.pos = [0, 6000];u.path = null;u.pathTo = null;assert.equal(G.order(b, u.id, {type: 'move', to: [0, 2000]}), 1);const way = G.wayOn(b, u);assert.ok(way, 'there is a way');assert.ok(Math.max(...way.map(p => Math.abs(p[0]))) > 8000, 'through the gap or round the end');for (const p of way) assert.ok(!(at(...p)[0] > 0));
 G.order(b, u.id, {type: 'move', to: [-6000, -6000]});const near = G.wayOn(b, u)?.at(-1);assert.ok(!near || hyp(near[0] + 6000, near[1] + 6000) > 800, 'not into the basin');
});

test('the men in a contested ring go for one another, and a battle comes to its end, the same every time', () => {
 const play = (a, d, m, seed, armies, land) => { const b = make(a, d, m, land, seed, 2, armies);G.start(b);let first = null;while (!b.result && b.time < 21000) { G.step(b, 1);if (first == null && b.fx.some(f => f.a && f.z && f.v)) first = b.time;assert.ok(b.time % 200 || sound(b), 'every place is a number'); }return [b, first]; };
 const [b, first] = play('empire', 'cis', 'maneuver', 7, ['empireArmy', 'cis'], real(2, [16600, -15600])), [c] = play('empire', 'cis', 'maneuver', 7, ['empireArmy', 'cis'], real(2, [16600, -15600]));assert.ok(b.result && b.result.reason !== 'time', JSON.stringify(b.result));assert.ok(first > 200, `the first shot after ${first} s: they find one another on the way`);assert.equal(state(b), state(c));
 const [e] = play('empire', 'cis', 'front', 9, ['empire', 'cis'], PLAIN);assert.ok(e.result && e.result.reason !== 'time', JSON.stringify(e.result));
});

test('fields with an edge are as they were, and the two go on side by side', () => {
 const f = make('empire', 'cis', 'front', {at: () => [0, null]}), g = make('empire', 'cis', 'front');assert.ok(!f.map.free);assert.deepEqual([f.map.W, f.map.H], [3000, 2000]);const alone = make('empire', 'cis', 'front', {at: () => [0, null]});G.start(alone);for (let i = 0; i < 90; i++) G.step(alone, 1);G.start(f);G.start(g);for (let i = 0; i < 90; i++) { G.step(f, 1);G.step(g, 1); }assert.equal(state(f), state(alone));
});

test('on the map a river lies where the ground has it and is as wide as it is, however coarse the sheet', () => {
 const src = app.slice(app.indexOf('const GD_BANK = 1.03'), app.indexOf('function gdLines(')), river = vm.runInNewContext(`(()=>{${src};return gdRiver;})()`), [u0, v0] = [8800, 20300], at = (x, y, fine) => { X.landAt(4, u0 + x, v0 + y, fine);return X.landAt.way; }, cover = S => { const n = 6400 / S + 1, way = new Float32Array(n * n), polys = [];for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) way[j * n + i] = at(i * S - 3200, j * S - 3200, S * .8);river(way, n, n, S, {moveTo(x, y) { polys.push([[x, y]]); }, lineTo(x, y) { polys.at(-1).push([x, y]); }, closePath() {}});return polys; };
 const area = l => l.reduce((n, p) => n + Math.abs(p.reduce((m, q, i) => { const z = p[(i + 1) % p.length];return m + q[0] * z[1] - z[0] * q[1]; }, 0)) / 2, 0), fine = area(cover(25));let wet = 0, n = 0;for (let x = -3200; x < 3200; x += 40) for (let y = -3200; y < 3200; y += 40) { n++;const h = X.landAt(4, u0 + x, v0 + y, 12);if (Math.abs(X.landAt.way) < 2 && X.landAt.water > h) wet++; }assert.ok(wet > 100);assert.ok(Math.abs(fine / (wet / n * 6400 ** 2) - 1) < .1, `drawn ${fine} m², water ${wet / n * 6400 ** 2}`);
 for (const S of [50, 200, 400]) assert.ok(Math.abs(area(cover(S)) / fine - 1) < .15, `squares of ${S} m: ${area(cover(S)) / fine}`);
});

test('the screen: the land has no edge, nothing holds the eye to the old field, the map takes in all that is there', () => {
 assert.match(app, /free: true, bare: \[\], at: \(x, y, fine = GS\.step \* \.8\)/);assert.doesNotMatch(app, /C\.clamp\(gs\.focus\[0\], -300, 3300\)/);assert.doesNotMatch(app, /C\.clamp\(m\[0\], 0, 3000\)/);
 const src = app.slice(app.indexOf('const GD_ROOM = 1200'), app.indexOf('// As near as the map may be drawn')), frame = vm.runInNewContext(`(GV,gdUnitVisible)=>{${src};return gdFrame;}`), b = make('empire', 'cis', 'maneuver', PLAIN, 7, 2, ['empireArmy', 'cis']);G.start(b);const GV = {b, z: 1}, at = frame(GV, () => true), F = at(b.map);
 for (const u of of(b, 0).concat(of(b, 1))) if (!u.guns_/* the guns far behind: one draws the map smaller for them */) assert.ok(u.pos[0] > F.x && u.pos[0] < F.x + F.w && u.pos[1] > F.y && u.pos[1] < F.y + F.h);for (const o of b.map.objectives) assert.ok(o.pos[0] > F.x && o.pos[1] > F.y);assert.deepEqual(plain(at({W: 3000, H: 2000})), {x: 0, y: 0, w: 3000, h: 2000});
 const u = of(b, 0)[0];u.pos = [F.x - 9000, u.pos[1]];b.time += 6;assert.ok(at(b.map).x < u.pos[0], 'it grows with one that leaves it');GV.z = 3;const held = at(b.map);u.pos[0] -= 5000;b.time += 60;assert.equal(at(b.map), held, 'not while one looks more closely');
});
