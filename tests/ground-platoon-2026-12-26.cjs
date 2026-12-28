// 2026-12-26 (user「地上戦も艦隊と同様に部隊ごとに指揮グループ化…実際に公試と同じ仕組みで地上車両が進出する」「航空機の編隊をまとめるのと同じ仕組みが車両、ウォーカーの小隊に使えないか」「むしろ交戦もグループ化」; docs/ground-platoon-2026-12-26.md):
// on the real land the vehicles of a regiment form platoons that move in formation, each vehicle by itself. The figures of the vehicles are fixed here (PROFILE), as in tests/ground-land-2026-12-26.cjs.
const {test} = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
const root = path.resolve(process.env.KS_TEST_ROOT || path.join(__dirname, '..')), context = vm.createContext({console, structuredClone, performance, navigator: {language: 'en-US'}});
for (const f of ['data/reference.js', 'data/imperial2.js', 'data/fleet.js', 'js/core.js', 'js/gfx.js']) vm.runInContext(fs.readFileSync(path.join(root, f), 'utf8'), context, {filename: f});
const {R, G, X} = vm.runInContext('({R:Rts,G:Ground,X:Gfx})', context), plain = v => JSON.parse(JSON.stringify(v)), hyp = Math.hypot, RAD = Math.PI / 180, wrap = a => Math.atan2(Math.sin(a), Math.cos(a));
const gun = o => ({k: 'claser', scale: 1, name: '砲', short: '砲', pen: 60, dmg: 20, range: 1500, rof: .4, ai: 1, ion: false, ammo: 0, mw: 0, mass: 1, cost: 1, count: 2, mount: 'chin', row: {kt: 118, bolts: 1, cycle: 1, range: 1500}/* 2026-12-27 as its design's record has it: what it fires at the sky by (docs/dual-use-guns-2026-12-27.md) */, ...o}), skyGun = kt => gun({range: 1/* nothing on the ground */, mount: 'turret', row: {kt, bolts: 1, cycle: 1, range: kt > 1e6 ? 9000 : 1500}});
const PROFILE = {
 atat: {dims: [27, 10, 22], drive: 'legs4', legs: 4, hp: 850, armor: {front: 70, side: 38, rear: 38}, speedMs: 2.05, turn: 5.3, climb: 17, wade: 6, rough: 1, slope: .9, water: .5, profile: 3, sight: 1600, troops: 40, shield: 0, weapons: [gun({range: 2900}), gun({pen: 20, dmg: 12, range: 1800})]},
 atst: {dims: [6, 5, 9], drive: 'legs2', legs: 2, hp: 100, armor: {front: 12, side: 8, rear: 6}, speedMs: 2.3, turn: 16.6, climb: 20, wade: 2, rough: 1, slope: .95, water: .4, profile: 1.6, sight: 1000, troops: 0, shield: 0, weapons: [gun({pen: 20, dmg: 12})]},
 aat: {dims: [9.75, 6.1, 4.3], drive: 'repulsor', legs: 0, hp: 220, armor: {front: 25, side: 15, rear: 10}, speedMs: 12, turn: 45, climb: 30, wade: 1000, rough: .8, slope: .75, water: .9, profile: 1.6, sight: 800, troops: 0, shield: 0, weapons: [gun({pen: 80, dmg: 30, count: 1, mount: 'turret'})]}
};
// A battle whose vehicles have the figures above; the formations are drawn up again by them.
function battle(cfg, more = {}) {
 const b = G.createBattle(cfg);
 for (const u of b.units) { const p = PROFILE[u.key];if (!p) continue;u.prof = {...u.prof, ...p, ...more[u.key]};u.hpEach = u.hp = p.hp;u.sight = u.prof.sight;u.eye = u.prof.dims[2];u.cd = u.prof.weapons.map(() => 0);u.ammo = u.prof.weapons.map(() => Infinity);u.go = null; }
 for (const u of b.units) if (b.map.land && u.landed && u.kind === 'veh' && b.map.slope[cellAt(...u.pos)] > u.prof.climb) u.pos = [...b.map.objectives[u.home ?? 0].pos];
 if (b.map.land) G.lineUp(b, true);return b;
}
const cellAt = (x, y) => Math.min(39, Math.floor(y / 50)) * 60 + Math.min(59, Math.floor(x / 50));
const inf = (n, name = '中隊') => Array.from({length: n}, (_, i) => ({kind: 'inf', name: `${name}${i + 1}`, troops: 144})), veh = (key, n) => ({kind: 'veh', key, n, name: key});
const BARGE = {key: 'c9979', name: '大型艇', n: 4, troops: 100, size: 1.3, box: [12, 30, 24], dims: [34, 20, 14], descent: 150}, SHUTTLE = {key: 'sentinel', name: '小型艇', n: 4, troops: 40, size: .3, box: [6.5, 7, 10], dims: [22, 14, 8], descent: 150};
const SPOTS = {2: [17600, 3300], 4: [-5500, -6600], 5: [-6600, 27500], 6: [-28600, 14300], 8: [17600, 3300]}, LANDS = {};
const landOf = kind => { const [u0, v0] = SPOTS[kind], got = LANDS[kind] ||= new Map(), sea = X.LAND.kinds[kind].sea > -5 ? 0 : -1e4;return {at(x, y) { const k = x * 1e4 + y;if (!got.has(k)) { const h = X.landAt(kind, u0 + x - 1500, v0 + y - 1000, 16), w = Math.max(sea, Math.abs(X.landAt.river) < 1.4 ? X.landAt.water : -1e4);got.set(k, [h, w > h ? w : null]); }return got.get(k); }}; };
const flat = {at: () => [100, null]};
// Nobody to disturb a march: the enemy is ten men in a far corner who see nothing.
const march = (forces, land = flat, more = {}) => { const b = battle({seed: 5, planet: {kind: 2}, land, sides: [{faction: 'empire', role: 'attack', forces, lift: null}, {faction: 'cis', role: 'defend', forces: [{kind: 'inf', name: '守備', troops: 10}]}]}, more), foe = b.units.find(u => u.side === 1);b.step1 = () => { foe.pos = [2995, 5];foe.sight = 1;foe.sup = 1;G.step(b, 1); };return b; };
const put = (b, u, pos, h) => { u.pos = [...pos];u.heading = h;u.path = null;G.lineUp(b, true); };
const cars = b => b.units.flatMap(u => (u.line || []).filter(q => q.x != null).map(q => ({q, u, r: hyp(u.prof.dims[0], u.prof.dims[1]) / 2})));
// No body in another, none where its kind cannot be, none faster or turning more than it can.
function sound(b, was, name) {
 const l = cars(b);
 for (const {q, u} of l) { const c = cellAt(q.x, q.y);assert.ok(b.map.slope[c] <= u.prof.climb && b.map.deep[c] <= u.prof.wade, `${name}: ${q.id} (${u.key}) at ${b.time} s on ground it cannot be on`);const p = was.get(q.id);if (p) { assert.ok(hyp(q.x - p[0], q.y - p[1]) <= u.prof.speedMs * 1.001, `${name}: ${q.id} faster than it can go`);assert.ok(Math.abs(wrap(q.h - p[2])) <= u.prof.turn * RAD * 1.001, `${name}: ${q.id} turns faster than it can`); }was.set(q.id, [q.x, q.y, q.h]); }
 for (let i = 0; i < l.length; i++) for (let j = i + 1; j < l.length; j++) assert.ok(hyp(l[i].q.x - l[j].q.x, l[i].q.y - l[j].q.y) >= l[i].r + l[j].r - .01, `${name}: ${l[i].q.id} and ${l[j].q.id} in one place at ${b.time} s`);
}

test('an Imperial regiment forms one platoon of four AT-ATs and two of four AT-STs, each vehicle still of its own company; without land its units are what they were', () => {
 const reg = R.makeRegiment('empire', '第1連隊', R.STORM_REGIMENT), specs = G.forcesFromRegiments([reg], 'empire', 'A'), p = G.platoons(specs), of = k => p.filter(q => q.key === k);
 assert.deepEqual(plain(of('atat').map(q => q.n)), [4]);assert.deepEqual(plain(of('atst').map(q => q.n)), [4, 4]);assert.ok(of('speeder').every(q => q.n === 4));
 assert.deepEqual(plain(of('atat')[0].srcs.map(s => [s.bi, s.ci])), [[0, 2], [1, 2], [2, 2], [3, 2]], 'one from the walker company of every battalion');assert.equal(of('atat')[0].bn, null, 'no battalion has half of them: they go with the regiment');
 assert.deepEqual(plain(of('atst').map(q => q.bn)), [0, 2], 'the first battalion that half of them are of');assert.deepEqual(plain(of('atst').map(q => q.srcs.map(s => s.bi))), [[0, 0, 1, 1], [2, 2, 3, 3]]);
 assert.equal(of('atat')[0].name, '第1連隊 · AT-AT小隊');assert.ok(of('atst')[1].name.endsWith('第2小隊'));assert.equal(new Set(p.map(q => q.name)).size, p.length, 'every platoon has a name of its own');
 const count = l => l.reduce((n, q) => { if (q.kind === 'veh') n[q.key] = (n[q.key] || 0) + q.n;return n; }, {});assert.deepEqual(plain(count(p)), plain(count(specs)));assert.deepEqual(plain(p.filter(q => q.kind === 'inf').map(q => q.name)), plain(specs.filter(q => q.kind === 'inf').map(q => q.name)));
 // Two regiments do not mix, nor do types, nor the guards of two objectives.
 const two = G.platoons(G.forcesFromRegiments([R.makeRegiment('empire', '一', R.STORM_REGIMENT), R.makeRegiment('empire', '二', R.STORM_REGIMENT)], 'empire', 'A'));for (const q of two) if (q.srcs) assert.ok(q.srcs.every(s => s.ri === q.srcs[0].ri));assert.equal(two.filter(q => q.key === 'atat').length, 2);
 const own = G.platoons([{kind: 'veh', key: 'aat', n: 2, obj: 0}, {kind: 'veh', key: 'aat', n: 1, obj: 0}, {kind: 'veh', key: 'aat', n: 1, obj: 1}, {kind: 'veh', key: 'aat', n: 7}]);assert.deepEqual(plain(own.map(q => [q.n, q.obj ?? null])), [[3, 0], [1, 1], [4, null], [3, null]]);
 const cfg = land => ({seed: 3, ...(land ? {land} : {}), sides: [{faction: 'empire', role: 'attack', forces: specs, lift: null}, {faction: 'cis', role: 'defend', forces: inf(1)}]}), no = G.createBattle(cfg(null)), yes = G.createBattle(cfg(flat));
 assert.equal(no.units.filter(u => u.key === 'atat').length, 4);assert.ok(no.units.every(u => !u.line));assert.equal(yes.units.filter(u => u.key === 'atat').length, 1);assert.equal(yes.sides[0].initial, no.sides[0].initial, 'and they are worth the same');
 // Before the start a platoon can be given to another battalion of its regiment, or to the regiment itself; not to one that is not there, and not later.
 const w = yes.units.find(u => u.key === 'atat');assert.equal(w.bn, null);assert.equal(G.attach(yes, w.id, 1), true);assert.equal(w.bn, 1);assert.equal(G.attach(yes, w.id, 7), false);assert.equal(w.bn, 1);assert.equal(G.attach(yes, w.id, null), true);assert.equal(G.attach(yes, yes.units.find(u => u.kind === 'inf').id, 1), false);G.start(yes);assert.equal(G.attach(yes, w.id, 1), false);assert.equal(w.bn, null);
});

test('what a platoon loses is taken from the companies its vehicles are of, and the totals agree', () => {
 const reg = R.makeRegiment('empire', '第1連隊', R.STORM_REGIMENT), before = plain(R.regimentTotals(reg).vehicles), b = battle({seed: 11, planet: {kind: 2}, land: landOf(2), sides: [{faction: 'empire', ai: true, role: 'attack', forces: G.forcesFromRegiments([reg], 'empire', 'A').slice(0, 24), lift: {craft: [BARGE, SHUTTLE]}}, {faction: 'cis', ai: true, role: 'defend', forces: [...inf(6, '守備'), veh('aat', 4), {kind: 'fort', name: '陣地', obj: 1}]}]});
 G.autoResolve(b);const lost = plain(b.sides[0].lost.vehicles), gone = b.units.filter(u => u.side === 0 && u.line).flatMap(u => u.gone.map(q => ({key: u.key, ...q.src}))), sum = o => Object.values(o).reduce((n, v) => n + v, 0);
 assert.ok(sum(lost) > 0, 'some were lost');for (const [k, n] of Object.entries(lost)) assert.equal(gone.filter(q => q.key === k).length, n);const out = G.applyLosses(b, 0, [reg], 'A');assert.deepEqual(plain(out.vehicles), lost);
 for (const [bi, bn] of reg.battalions.entries()) for (const [ci, c] of bn.companies.entries()) for (const k of Object.keys(before)) assert.equal(c.vehicles[k] || 0, (R.STORM_REGIMENT.vehicles[c.type]?.[k] || 0) - gone.filter(q => q.key === k && q.bi === bi && q.ci === ci).length, `${bi}/${ci} ${k}`);
 for (const u of b.units) if (u.line) assert.equal(u.line.length + u.wait.length + u.gone.length, u.n0);
});

test('a platoon goes 600 m and more in formation: every vehicle walks the way by itself, within 10 m of its place, clear of the others and of ground it cannot be on', () => {
 for (const kind of [8, 2, 6]) for (const key of ['atat', 'atst']) for (const form of Object.keys(G.FORMS)) {
  const b = march([veh(key, 4)], landOf(kind)), u = b.units[0], name = `${kind} ${key} ${form}`, was = new Map(), went = new Map(), from = [...u.pos];assert.equal(G.formation(b, u.id, form), 1);G.start(b);assert.equal(u.form.kind, form);assert.ok(u.line.every(q => q.off < 1e-6) || kind !== 8);
  assert.equal(G.order(b, u.id, {type: 'move', to: b.map.objectives[2].pos}), 1);let far = 0, still = 0;
  while (b.time < 2000 && !b.result && !(u.order.type === 'hold' && u.line.every(q => q.still))) { const at = new Map(u.line.map(q => [q.id, [q.x, q.y]]));b.step1();sound(b, was, name);for (const q of u.line) { const p = at.get(q.id);went.set(q.id, (went.get(q.id) || 0) + hyp(q.x - p[0], q.y - p[1])); }if (!u.form.busy) { still++;far = Math.max(far, ...u.line.map(q => q.off)); } }
  assert.ok(hyp(u.pos[0] - from[0], u.pos[1] - from[1]) > 600, name);assert.equal(went.size, 4);assert.ok([...went.values()].every(d => d > 600), `${name}: every one has gone ${[...went.values()].map(Math.round)} m`);
  assert.ok(far <= 10, `${name}: ${far.toFixed(1)} m off its place`);assert.ok(still > b.time * .5, `${name}: in formation for ${still} of ${b.time} s`);
 }
});

test('the same orders give the same places and headings, whatever the pictures a second and the speed of the battle', () => {
 const run = steps => { const b = battle({seed: 7, planet: {kind: 8}, land: landOf(8), sides: [{faction: 'empire', role: 'attack', forces: [...inf(3), veh('atat', 4), veh('atst', 8)], lift: {craft: [BARGE, SHUTTLE]}, assist: true}, {faction: 'cis', ai: true, role: 'defend', forces: [...inf(3, '守備'), veh('aat', 4)]}]}), at = [];G.start(b);let i = 0, said = false;
  while (b.time < 900 && !b.result) { G.step(b, steps[i++ % steps.length]);if (!said && b.time >= 400) { said = true;assert.equal(b.time, 400);const l = b.units.filter(u => u.side === 0 && u.line && u.n > 0).map(u => u.id);G.formation(b, l, 'oblique');G.order(b, l, {type: 'move', to: b.map.objectives[0].pos}); }if (b.time % 50 === 0 && b.acc < 1e-9) at.push([b.time, cars(b).map(({q}) => [q.id, q.x, q.y, q.h])]); }return new Map(plain(at)); };
 const a = run([1]), b = run([1 / 60, 1 / 30, 1 / 60, 1 / 20]), c = run([8, 2]);let n = 0;for (const [t, v] of a) { if (b.has(t)) { n++;assert.deepEqual(b.get(t), v, 'at ' + t); }if (c.has(t)) { n++;assert.deepEqual(c.get(t), v, 'at ' + t); } }assert.ok(n > 15, 'compared ' + n);
});

test('through a narrow place in column, and into its formation again behind it', () => {
 // A wall across the map with a gap of 100 m.
 const gap = {at: (x, y) => [y > 780 && y < 1020 && !(x > 1440 && x < 1560) ? 400 : 100, null]}, b = march([veh('atat', 4)], gap), u = b.units[0], was = new Map(), kinds = [];put(b, u, [1500, 1700], -Math.PI / 2);G.start(b);G.order(b, u.id, {type: 'move', to: [1500, 300]});
 let first = null, back = null;while (b.time < 2500 && u.order.type === 'move') { b.step1();sound(b, was, 'gap');if (kinds[kinds.length - 1] !== u.form.kind) kinds.push(u.form.kind);if (u.form.kind === 'column') { first ??= u.pos[1];back = null; }else if (first != null) back ??= u.pos[1]; }
 assert.deepEqual(plain(kinds), ['wedge', 'column', 'wedge']);assert.ok(first > 1020 && first < 1020 + 60 + G.FORM.ahead, 'in column before the gap: ' + first);assert.ok(back < 780 - G.FORM.clear + 60 && back > 400, 'in wedge again behind it: ' + back);assert.ok(u.line.every(q => q.y < 700), 'all of them are through');
});

test('a vehicle that is lost is the one nearest the shot, it falls where it stands, and the others close up: the next takes over from the command vehicle', () => {
 // Just come to a stand, and after a minute there (2026-12-26: those that had stood for 25 s did not close up any more).
 for (const stood of [5, 60]) {
 // One tank with a heavy gun, set down where the shot is to come from, and away again.
 const b = battle({seed: 5, land: {...flat, cover: () => 0}, sides: [{faction: 'empire', role: 'attack', forces: [veh('atst', 4), ...inf(8)/* far off: their side is not beaten yet */], lift: null}, {faction: 'cis', role: 'defend', forces: [veh('aat', 1), {kind: 'inf', name: '守備', troops: 10}]}]}, {atst: {weapons: []}, aat: {weapons: [gun({pen: 200, dmg: 60, range: 1200, rof: 1, count: 1, mount: 'turret'})], speedMs: .01, sight: 1200}}), u = b.units[0], foe = b.units.find(x => x.key === 'aat'), men = b.units.find(x => x.side === 1 && x.kind === 'inf'), was = new Map();
 const away = p => { foe.pos = [...p];foe.line[0].x = p[0];foe.line[0].y = p[1];foe.order = {type: 'hold'};men.pos = [5, 5];men.sight = 1;men.order = {type: 'hold'};for (const x of b.units) if (x.side === 0 && x !== u) x.pos = [2990, 1990]; }, step = p => { away(p);G.step(b, 1); };
 const hit = p => { const n = u.n;for (let i = 0; i < 400 && u.n === n; i++) { foe.heading = foe.line[0].h = Math.atan2(u.pos[1] - p[1], u.pos[0] - p[0]);u.hp = Math.min(u.hp, 1);step(p); }return n - u.n; };
 put(b, u, [1500, 1500], -Math.PI / 2);G.start(b);for (let i = 0; i < stood; i++) step([2990, 5]);const [a, second] = u.line, at = [a.x, a.y];
 // From the north it meets the command vehicle at the point of the wedge first.
 assert.equal(hit([1500, 1000]), 1);assert.equal(u.line.length, 3);assert.equal(u.gone[0].id, a.id);assert.equal(u.line[0].id, second.id, 'the next one is the command vehicle now');const f = b.falls.find(f => f.c === a.id);assert.ok(f && f.n === 1 && f.k === 'veh' && f.u === u.id);assert.ok(hyp(f.pos[0] - at[0], f.pos[1] - at[1]) < 3, 'it falls at its own place');
 for (let i = 0; i < 120; i++) { step([2990, 5]);sound({...b, units: [u]}, was, 'closing up'); }assert.ok(u.line.every(q => q.off < 3), 'they have closed up: ' + u.line.map(q => q.off));assert.equal(u.form.offs.length, 3);
 const west = u.line.reduce((p, q) => q.x < p.x ? q : p);assert.equal(hit([west.x - 500, west.y]), 1);assert.equal(u.gone[1].id, west.id);assert.equal(hit([u.line[0].x, u.line[0].y - 500]), 1);assert.equal(u.line.length, 1);assert.deepEqual([u.pos[0], u.pos[1]], [u.line[0].x, u.line[0].y], 'the last one is where the platoon is');
 }
});

test('a platoon that comes down in several flights forms up from those that are there and is complete at last; those lost with a craft are taken from their own companies', () => {
 const reg = R.makeRegiment('empire', '第1連隊', R.STORM_REGIMENT);for (const bn of reg.battalions) bn.companies = bn.companies.filter(c => c.type === 'walker');
 const b = battle({seed: 3, land: flat, sides: [{faction: 'empire', role: 'attack', forces: G.forcesFromRegiments([reg], 'empire', 'A'), lift: {craft: [{...BARGE, n: 1}]}}, {faction: 'cis', role: 'defend', forces: [{kind: 'inf', name: '守備', troops: 10}]}]}, {atat: {weapons: []}, atst: {weapons: []}});
 const u = b.units.find(q => q.key === 'atat'), foe = b.units.find(q => q.side === 1), was = new Map(), seen = [];assert.equal(u.n0, 4);assert.equal(u.wait.length, 4);G.start(b);let last = null;
 while (b.time < 4000 && b.units.some(q => q.side === 0 && q.pending > 0)) { foe.pos = [2995, 5];foe.sight = 1;G.step(b, 1);sound(b, was, 'landing');if (u.line.length !== last) { last = u.line.length;seen.push(last); }}
 assert.deepEqual(seen, [0, 1, 2, 3, 4], 'one after another');for (let i = 0; i < 200; i++) { foe.pos = [2995, 5];G.step(b, 1);sound(b, was, 'formed'); }assert.equal(u.n, 4);assert.ok(u.line.every(q => q.off < 6), 'each in its place: ' + u.line.map(q => q.off));assert.ok(b.units.every(q => !q.join));
 // Shot down on its way in.
 const down = battle({seed: 3, land: flat, sides: [{faction: 'empire', role: 'attack', forces: G.forcesFromRegiments([reg], 'empire', 'A'), lift: {craft: [{...BARGE, n: 4}]}}, {faction: 'cis', role: 'defend', forces: [veh('aat', 4)]}]}, {aat: {weapons: [skyGun(1e11)]}, atat: {weapons: []}, atst: {weapons: []}});
 G.start(down);while (down.time < 900 && !down.falls.some(f => f.k === 'lander')) G.step(down, 1);const p = down.units.find(q => q.key === 'atat'), lost = down.sides[0].lost.vehicles.atat || 0;assert.ok(lost > 0, 'a craft with an AT-AT was shot down');assert.equal(p.gone.length, lost);assert.equal(p.wait.length + p.line.length, 4 - lost);
 const left = plain(reg), out = G.applyLosses(down, 0, left.battalions && [left], 'A');assert.equal(out.vehicles.atat, lost);for (const [bi, bn] of left.battalions.entries()) assert.equal(bn.companies[0].vehicles.atat, 1 - p.gone.filter(q => q.src.bi === bi).length);
});

test('vehicles that come down far from their platoon go after it and are part of it when they reach it', () => {
 const b = battle({seed: 3, land: flat, sides: [{faction: 'empire', role: 'attack', forces: [veh('atst', 4)], lift: {craft: [{...SHUTTLE, n: 1}]}}, {faction: 'cis', role: 'defend', forces: [{kind: 'inf', name: '守備', troops: 10}]}]}, {atst: {weapons: []}}), u = b.units[0], foe = b.units[1], was = new Map();G.start(b);
 while (!(u.n > 0)) { foe.pos = [2995, 5];foe.sight = 1;G.step(b, 1); }G.order(b, u.id, {type: 'move', to: [u.pos[0], u.pos[1] - 700]});let parts = 0;
 while (b.time < 6000 && (b.units.some(q => q.side === 0 && q.pending > 0) || b.units.filter(q => q.side === 0).length > 1)) { foe.pos = [2995, 5];foe.sight = 1;G.step(b, 1);sound(b, was, 'joining');parts = Math.max(parts, b.units.filter(q => q.side === 0 && q.join === u.id).length);assert.equal(b.units.filter(q => q.side === 0).reduce((n, q) => n + q.n0, 0), 4); }
 assert.ok(parts > 0, 'some came down on their own');assert.equal(b.units.filter(q => q.side === 0).length, 1);assert.equal(u.n, 4);assert.equal(u.line.length, 4);assert.equal(Object.keys(b.merged).length > 0, true);assert.ok(Object.values(b.merged).every(id => id === u.id), 'whoever had chosen one of the parts finds the platoon in one step');
});

// A siege on the real land: the ships' own companies, their craft, what comes after them, and what is left behind.
test('a mother ship that is lost or goes, and more that comes, keep every vehicle with its own company; each platoon has a name of its own', () => {
 const only = (name, n) => { const r = R.makeRegiment('empire', name, R.STORM_REGIMENT);r.battalions = r.battalions.slice(0, n);for (const bn of r.battalions) bn.companies = bn.companies.filter(c => c.type === 'walker');return r; }, reg = {S1: only('第1連隊', 4), S2: only('第2連隊', 4)}, was = plain(reg);
 const of = tag => G.forcesFromRegiments([reg[tag]], 'empire', tag), craft = (tag, n = 1) => [{...BARGE, n, src: {unit: tag}}, {...SHUTTLE, n, src: {unit: tag}}], start = (forces, lift) => { const b = battle({seed: 4, planet: {kind: 8}, land: landOf(8), sides: [{faction: 'empire', role: 'attack', forces, lift: {craft: lift}}, {faction: 'cis', role: 'defend', forces: [{kind: 'inf', name: '守備', troops: 10}]}]}, {atat: {weapons: []}, atst: {weapons: []}}), foe = b.units.find(u => u.side === 1);b.go = t => { while (b.time < t && !b.result) { foe.pos = [2995, 5];foe.sight = 1;foe.sup = 1;G.step(b, 1); } };G.start(b);return b; };
 const all = (b, tag) => b.units.filter(u => u.side === 0 && u.line && u.src?.tag === tag), sum = (b, tag, k) => all(b, tag).reduce((n, u) => n + (k === 'n' ? u.n : u[k].length), 0), whole = b => { for (const u of b.units) if (u.line) { assert.equal(u.line.length, u.n);assert.equal(u.wait.length, u.pending);assert.equal(u.line.length + u.wait.length + u.gone.length, u.n0); } };
 const each = (b, tag) => { const r = plain(was[tag]), out = G.applyLosses(b, 0, [r], tag), gone = all(b, tag).flatMap(u => u.gone.map(q => [u.key, q.src.bi, q.src.ci].join('/')));for (const [bi, bn] of r.battalions.entries()) for (const [ci, c] of bn.companies.entries()) for (const k of ['atat', 'atst']) assert.equal(c.vehicles[k] || 0, (was[tag].battalions[bi].companies[ci].vehicles[k] || 0) - gone.filter(x => x === [k, bi, ci].join('/')).length, `${tag} ${bi}/${ci} ${k}`);return Object.values(out.vehicles).reduce((n, v) => n + v, 0); };
 const count = of('S1').reduce((n, q) => n + (q.n || 0), 0);assert.equal(count, 8);
 // One of two ships is lost while half is still up there: what is down stays, what is on its way comes, the rest is gone from its own companies; the other ship's are untouched.
 const b = start([...of('S1'), ...of('S2')], [...craft('S1'), ...craft('S2')]);b.go(260);whole(b);const down = sum(b, 'S1', 'n'), up = b.landers.filter(L => L.lost == null && b.time < L.t3).flatMap(L => L.cargo).filter(c => b.units.find(u => u.id === c.u)?.src?.tag === 'S1').reduce((n, c) => n + c.m - c.out, 0), other = sum(b, 'S2', 'gone'), lost = G.shipGone(b, 0, 'S1');whole(b);
 assert.ok(lost.vehicles > 0 && down > 0, `${down} down, ${lost.vehicles} lost`);assert.equal(sum(b, 'S1', 'gone'), lost.vehicles);assert.equal(each(b, 'S1'), lost.vehicles);assert.equal(sum(b, 'S2', 'gone'), other);assert.equal(each(b, 'S2'), 0);b.go(3000);whole(b);assert.equal(sum(b, 'S1', 'wait'), 0);assert.ok(sum(b, 'S1', 'n') >= down && sum(b, 'S1', 'n') <= down + up);assert.equal(sum(b, 'S2', 'n'), count, 'all of the other ship’s are down');
 // A ship that only goes away loses none.
 const c = start(of('S1'), craft('S1'));c.go(100);G.shipAway(c, 0, 'S1');whole(c);assert.equal(sum(c, 'S1', 'gone'), 0);assert.equal(sum(c, 'S1', 'n') + sum(c, 'S1', 'wait'), count);assert.equal(each(c, 'S1'), 0);
 // More of the same regiment comes later: none of it twice, and no two platoons of one name.
 const half = of('S1').filter(q => q.src.bi < 1), d = start(half, craft('S1'));d.go(60);const n0 = d.units.filter(u => u.side === 0).length, had = d.sides[0].initial;assert.ok(G.reinforce(d, 0, {forces: of('S1'), craft: []}) > 0);whole(d);assert.equal(sum(d, 'S1', 'n') + sum(d, 'S1', 'wait'), count, 'every one once');assert.ok(d.units.filter(u => u.side === 0).length > n0 && d.sides[0].initial > had);const names = all(d, 'S1').map(u => u.name);assert.equal(new Set(names).size, names.length, names.join(' | '));
 const src = all(d, 'S1').flatMap(u => [...u.line, ...u.wait].map(q => [u.key, q.src.bi, q.src.ci].join('/'))).sort(), want = of('S1').filter(q => q.kind === 'veh').flatMap(q => Array(q.n).fill([q.key, q.src.bi, q.src.ci].join('/'))).sort();assert.deepEqual(plain(src), plain(want), 'of the companies they are of');
 // What no craft takes stays behind by its companies, not as a platoon; it comes with a craft that takes it.
 const e = start(of('S1'), [{...SHUTTLE, n: 2, src: {unit: 'S1'}}]), left = e.sides[0].stranded.filter(q => q.key === 'atat');assert.equal(left.reduce((n, q) => n + q.n, 0), 4);assert.equal(left.length, 4);assert.deepEqual(plain(left.map(q => q.src.bi).sort()), [0, 1, 2, 3]);e.go(50);G.reinforce(e, 0, {forces: of('S1'), craft: G.liftCraft ? [{...BARGE, n: 1}] : []});assert.equal(e.sides[0].stranded.length, 0);assert.equal(all(e, 'S1').filter(u => u.key === 'atat').reduce((n, u) => n + u.n0, 0), 4);
});
test('what is left of a garrison stands in the next battle with the vehicles it has, under the same names', () => {
 const mk = forces => battle({seed: 6, planet: {kind: 8}, land: landOf(8), sides: [{faction: 'empire', ai: true, role: 'attack', forces: [...inf(4), veh('atat', 4)], lift: null}, {faction: 'cis', ai: true, role: 'defend', forces}]}), b = mk([...inf(3, '守備'), {...veh('aat', 6), obj: 1, name: '第1守備隊 · 機甲'}, {...veh('aat', 2), obj: 2, name: '第2守備隊 · 機甲'}]);G.start(b);
 const tanks = () => b.units.filter(u => u.side === 1 && u.key === 'aat');for (let i = 0; i < 2500 && !b.result && tanks().reduce((n, u) => n + u.gone.length, 0) < 2; i++) G.step(b, 1);const lost = tanks().reduce((n, u) => n + u.gone.length, 0);assert.ok(lost >= 2, 'some are lost');const left = plain(G.garrisonLeft(b, 1)), n = tanks().reduce((k, u) => k + u.n, 0);assert.equal(n, 8 - lost);assert.equal(left.filter(q => q.key === 'aat').reduce((k, q) => k + q.n, 0), n);
 const next = mk(left), got = next.units.filter(u => u.side === 1 && u.key === 'aat');assert.equal(got.reduce((k, u) => k + u.n, 0), n);assert.ok(got.every(u => u.line.length === u.n && u.n <= 4));for (const o of [1, 2]) assert.equal(got.filter(u => u.home === o).reduce((k, u) => k + u.n, 0), tanks().filter(u => u.home === o).reduce((k, u) => k + u.n, 0), 'at its own objective');assert.equal(new Set(got.map(u => u.name)).size, got.length);
});

test('a garrison stands clear of its guns and of one another when the battle begins', () => {
 for (const kind of [4, 6]) for (let s = 1; s <= 12; s++) for (const f of ['empire', 'rebel']) {
  const b = G.createBattle({seed: s * 17 + kind, planet: {kind}, land: landOf(kind), sides: [{faction: 'empire', ai: true, role: 'attack', forces: inf(1), lift: null}, {faction: f, ai: true, role: 'defend', forces: G.garrison(f, 2, {fort: 3})}]}), l = [];G.start(b);
  for (const u of b.units) { if (!u.landed || !u.prof) continue;for (const p of u.line ? u.line.map(q => [q.x, q.y]) : [u.pos]) { if (u.line) { const c = cellAt(...p);assert.ok(b.map.slope[c] <= u.prof.climb && b.map.deep[c] <= u.prof.wade, u.name); }l.push([p, hyp(u.prof.dims[0], u.prof.dims[1]) / 2, u]); } }assert.ok(l.length > 10);
  for (let i = 0; i < l.length; i++) for (let j = i + 1; j < l.length; j++) if (l[i][2].line || l[j][2].line) assert.ok(hyp(l[i][0][0] - l[j][0][0], l[i][0][1] - l[j][0][1]) >= l[i][1] + l[j][1] - .01, `${kind}/${s} ${f}: ${l[i][2].name}, ${l[j][2].name}`);
 }
});
test('the damage of those that join is neither lost nor made: a platoon bears as much in all as its vehicles did', () => {
 // Two that are all but lost join, and two whole ones: what the four can still bear is the sum, and the first blow takes one of the two and most of the other.
 const mk = hp => { const b = battle({seed: 5, land: flat, sides: [{faction: 'empire', role: 'attack', forces: [veh('atst', 4)], lift: {craft: [{...SHUTTLE, n: 1}]}}, {faction: 'cis', role: 'defend', forces: [{kind: 'inf', name: '守備', troops: 10}]}]}, {atst: {weapons: []}}), u = b.units[0], foe = b.units[1];u.hpEach = u.hp = 1000;G.start(b);
  const still = () => { foe.pos = [2995, 5];foe.sight = 1;foe.sup = 1;G.step(b, 1); };while (!(u.n > 0)) still();G.order(b, u.id, {type: 'move', to: [u.pos[0], u.pos[1] - 700]});const seen = new Set();let k = 0;
  while (b.time < 8000 && (b.units.some(q => q.side === 0 && q.pending > 0) || b.units.filter(q => q.side === 0).length > 1)) { still();for (const q of b.units) if (q.side === 0 && q.n > 0 && !seen.has(q.id)) { seen.add(q.id);if (k < hp.length && q.n === 1) q.hp = hp[k++]; } }assert.equal(u.n, 4);assert.ok(seen.size > 1);return {b, u, k, foe}; };
 const hps = [20, 20, 400, 1000], {b, u, k, foe} = mk(hps), each = 1000, all = () => u.n ? u.hp + (u.n - 1) * each - (u.worn || 0) : 0, had = all();assert.ok(k >= 2);assert.equal(had, 4000 - hps.slice(0, k).reduce((n, v) => n + each - v, 0));
 // Bombs of 50 each: what is left goes down by fifties, whoever is lost on the way.
 u.prof = {...u.prof, armor: {front: 0, side: 0, rear: 0}};const bomb = n => { for (let i = 0; i < n && u.n; i++) { b.airs = [{side: 1, at: [...u.pos], t: b.time}];foe.pos = [2995, 5];foe.sight = 1;foe.sup = 1;G.step(b, 1); } };let left = had, lost = 0, n = u.n;
 for (let i = 0; i < 400 && u.n; i++) { bomb(1);if (!u.n) break;const now = all();assert.ok(now <= left && Math.abs((had - now) / 50 % 1) < 1e-9, `${now} of ${had} left`);assert.ok(u.hp >= 1 && u.hp + (u.n - 1) * each >= u.worn);if (u.n < n) { lost++;n = u.n; }left = now; }assert.ok(lost >= 2 && left <= 200, `${left} before the last blow`);assert.equal(u.worn || 0, 0, 'those that come after them bring no damage of theirs');
});
test('bombs and shells find the vehicles where they stand, as often as they did when every company’s were a unit of their own', () => {
 const reg = R.makeRegiment('empire', '第1連隊', R.STORM_REGIMENT);for (const bn of reg.battalions) bn.companies = bn.companies.filter(c => c.type === 'walker');const specs = G.forcesFromRegiments([reg], 'empire', 'A').filter(q => q.key === 'atat');assert.equal(specs.length, 4);
 const mk = one => { const b = battle({seed: 8, land: flat, sides: [{faction: 'empire', role: 'attack', forces: one ? specs.slice(0, 1) : specs, lift: null}, {faction: 'cis', role: 'defend', forces: [{kind: 'inf', name: '守備', troops: 10}], air: {sorties: 999}}]}, {atat: {weapons: [], hp: 1e6}}), u = b.units[0];u.hpEach = u.hp = 1e6;put(b, u, [1500, 1000], 0);G.start(b);b.units[1].pos = [2995, 5];return {b, u}; };
 const drop = (at, one, n = 400) => { const {b, u} = mk(one);for (let i = 0; i < n; i++) { b.airs = [{side: 1, at, t: b.time}];b.units[1].sup = 1;G.step(b, 1); }return (1e6 - u.hp) / n; }, shell = (at, one) => { const {b, u} = mk(one);b.shells = [{side: 1, ship: 's', dir: 1, at, t0: b.time - 5, t: b.time}];G.step(b, 1);return 1e6 - u.hp; };
 const {u} = mk(false), mid = [0, 1].map(k => u.line.reduce((n, q) => n + (k ? q.y : q.x), 0) / 4);const reach = u.line.filter(q => hyp(q.x - mid[0], q.y - mid[1]) <= G.RULES.airRadius).length;assert.ok(reach >= 2);
 const four = drop(mid, false), single = drop([1500, 1000], true);assert.ok(Math.abs(four / single / reach - 1) < .08, `${reach} companies' vehicles ${four}, one ${single}`);
 // A shell on the last vehicle, away from where the platoon is said to be, and one between them all.
 const last = u.line.reduce((p, q) => hyp(q.x - u.pos[0], q.y - u.pos[1]) > hyp(p.x - u.pos[0], p.y - u.pos[1]) ? q : p), full = shell([1500, 1000], true);assert.ok(shell([last.x, last.y], false) >= full * .999, 'the one it falls on');assert.equal(shell([1500, 1400], false), 0);
 const at = [u.line[0].x + 25, u.line[0].y], want = u.line.reduce((n, q) => n + Math.max(0, 1 - Math.max(0, hyp(q.x - at[0], q.y - at[1]) - 13.5) / G.SUPPORT.blast), 0);assert.ok(Math.abs(shell(at, false) / full - want) < 1e-6);
});
test('without a regiment the vehicles count as they were entered; without land what falls to a bomb is noted as it was', () => {
 // Entries of 2, 1 and 1 AATs form one platoon: what falls on it strikes once for each entry, by its nearest vehicle.
 const b = battle({seed: 8, land: flat, sides: [{faction: 'cis', role: 'attack', forces: [veh('aat', 2), veh('aat', 1), veh('aat', 1)], lift: null}, {faction: 'empire', role: 'defend', forces: inf(1, '守備')}]}, {aat: {weapons: [], hp: 1e6}}), u = b.units[0];
 assert.equal(b.units.filter(u => u.side === 0).length, 1);assert.equal(u.n0, 4);u.hpEach = u.hp = 1e6;put(b, u, [1500, 1000], 0);G.start(b);b.units[1].pos = [2995, 5];
 const mid = [0, 1].map(k => u.line.reduce((n, q) => n + (k ? q.y : q.x), 0) / 4), entries = new Set(u.line.map(q => q.e));assert.equal(entries.size, 3);
 const at = [mid[0] + 20, mid[1]], far = e => Math.min(...u.line.filter(q => q.e === e).map(q => hyp(q.x - at[0], q.y - at[1]))), half = Math.max(u.prof.dims[0], u.prof.dims[1]) / 2, one = v => Math.max(0, 1 - Math.max(0, v - half) / G.SUPPORT.blast);
 const shell = at => { const was = u.hp;b.units[1].sup = 1;b.shells = [{side: 1, ship: 's', dir: 1, at, t0: b.time - 5, t: b.time}];const line = u.line.map(q => ({...q}));G.step(b, 1);return {lost: was - u.hp, line}; };
 const full = shell([u.line[0].x, u.line[0].y]).lost;assert.ok(full > 0);const want = [...entries].reduce((n, e) => n + one(far(e)), 0), got = shell(at).lost;
 const first = [...entries].reduce((n, e) => n + one(Math.min(...u.line.filter(q => q.e === e).map(q => hyp(q.x - u.line[0].x, q.y - u.line[0].y)))), 0);assert.ok(Math.abs(got / full - want / first) < .02, `${got / full} against ${want / first}`);
 // Without land: from just before it, as before platoons (the place of the bomb only says which vehicle of a platoon is lost).
 const f = battle({seed: 5, sides: [{faction: 'empire', role: 'attack', forces: [veh('atst', 2)], lift: null}, {faction: 'cis', role: 'defend', forces: inf(1, '守備'), air: {sorties: 99}}]}), v = f.units[0];G.start(f);v.pos = [1500, 1000];
 for (let i = 0; i < 200 && !f.falls.length; i++) { f.airs = [{side: 1, at: [1530, 1010], t: f.time}];f.units[1].sup = 1;G.step(f, 1); }
 const q = f.falls.find(q => q.k === 'veh');assert.ok(q);assert.equal(v.line, undefined);assert.deepEqual([...q.from], [q.pos[0], q.pos[1] - 1]);
});
test('sixty vehicles cost less than a millisecond for each second of the battle', () => {
 const b = battle({seed: 9, planet: {kind: 8}, land: landOf(8), sides: [{faction: 'empire', ai: true, role: 'attack', forces: [...inf(6), veh('atat', 8), veh('atst', 24)], lift: null}, {faction: 'cis', ai: true, role: 'defend', forces: [...inf(6, '守備'), veh('aat', 28)]}]});assert.equal(cars(b).length, 60);G.start(b);
 for (let i = 0; i < 30; i++) G.step(b, 1);const t = performance.now(), from = b.time;while (!b.result && b.time < from + 600) G.step(b, 1);const ms = (performance.now() - t) / (b.time - from);console.log('ms a second:', ms.toFixed(3), 'over', b.time - from);assert.ok(ms < 1 || process.env.CI/* a shared machine is no measure */ && ms < 4, ms + ' ms');
});
