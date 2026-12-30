// 2026-12-30 (docs/mobile-dock-2026-12-30.md; user「作って」「せいぜい数日で応急処置ができるくらいが関の山では？」) The Novator-class Mobile Dockyard: ships come in under its cranes, take on supplies and leave before it goes on. No hull is mended in a battle.
const {test} = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), vm = require('node:vm'), zlib = require('node:zlib');
const root = path.resolve(process.env.KS_TEST_ROOT || path.join(__dirname, '..')), context = vm.createContext({console, structuredClone, performance, navigator: {language: 'en-US'}});
for (const f of ['data/reference.js', 'data/imperial2.js', 'data/fleet.js', 'js/core.js', 'js/lang-en.js', 'js/i18n.js']) vm.runInContext(fs.readFileSync(path.join(root, f), 'utf8'), context, {filename: f});
const {C, R, D, T} = vm.runInContext('({C:Core,R:Rts,D:YardFleetData.designs,T:KSI18n.t})', context), dock = D.novator.p;
const design = k => ({key: k, name: k, faction: D[k].faction, p: {...C.emptyDesignProfile(C.referenceSpeedProfile(D[k].p, k))}, info: D[k].info}), ship = (key, name) => ({design: key, name, air: [], ground: [], troops: 0, landers: []});
const unit = (w, n) => [...w.units.values()].find(u => u.name === n), said = (w, re) => w.events.some(e => re.test(e.text)), far = (a, b) => Math.hypot(...a.pos.map((v, i) => v - b.pos[i]));
// The dock with ships of its side round it, in a task group each (same: in the dock's own); the other side is in another system.
function base(ships, o = {}) {
 const tg = (n, l) => ({name: n, ships: l}), fleet = (n, l) => ({ctgs: [{name: n, tgs: l}]}), keys = [...new Set(['munificent', 'novator', ...ships.map(q => q[0])])];
 const w = R.createWorld({region: 'kuat', seed: 7, designs: keys.map(design), siege: null, sides: [{faction: 'cis', ai: false}, {faction: 'empire', ai: !!o.ai}], fleets: [fleet('甲', [tg('甲0', [ship('munificent', '遠く')])]), fleet('乙', [tg('乙0', [ship('novator', 'ドック'), ...ships.filter(q => o.same).map(([k, n]) => ship(k, n))]), ...ships.filter(q => !o.same).map(([k, n]) => tg(n, [ship(k, n)]))])]});
 const g = unit(w, 'ドック'), foe = unit(w, '遠く');foe.sys = (g.sys + 1) % w.sector.systems.length;w.groups.get(foe.group).sys = foe.sys;delete g.warp;
 for (const [, n, pos, left] of ships) { const u = unit(w, n);delete u.warp;u.sys = g.sys;w.groups.get(u.group).sys = g.sys;u.pos = pos.map((v, i) => g.pos[i] + v);if (left != null) { for (const s of u.sec) s.s = s.max * left;u.crew *= .5;(u.p.modules || []).forEach((m, i) => { if (m.k === 'launcher') u.ammo[i] = 0; }); } }
 return {w, g, u: ships.map(q => unit(w, q[1]))};
}
// No supply line of its side reaches it: what a ship takes on is the dock's.
const ALL = {stores: true, fuel: true};
const near = (a, b, e, m) => assert.ok(Math.abs(a - b) <= e, `${m || ''} ${a} ≠ ${b}`);
const until = (w, n, f, each) => { for (let i = 0; i < n; i++) { each?.(i);w.sides[1].supply.lines.clear();w.timers.sup = 1e9;R.step(w, 1);if (f()) return true; }return f(); }, held = u => u.moored?.phase === 'held';

test('the dock has engines, six cranes and three places before them; a ship lies under the dock in the reach of cranes, from a corvette to a Star Destroyer, and one that has no room below the dock', () => {
 assert.ok(dock.maxSpeed > 0 && dock.cranes.length === 6);assert.equal(dock.berths.filter(b => b.k === 'crane').length, 3);assert.ok(D.novator.info.hyper > 0);
 for (const k of ['cr90', 'arquitens_546', 'victory', 'venator', 'imperial2', 'lucrehulk']) {
  const l = dock.berths.map(m => C.mooringSeat(dock, m, D[k].p));assert.ok(l.some(Boolean), k);
  l.forEach((s, i) => { if (!s) return;assert.ok(C.dockReach(dock, s, D[k].p).length > 0, k);assert.equal(s.f[0], -dock.berths[i].n[0]);
   // nothing of the ship is above the dock's underside anywhere it lies or passes
   const Q = C.hullShape(D[k].p), u = dock.under;assert.ok(s.at[1] + Math.max(...[...Q.bot].filter(v => Math.abs(v) < 1e8)) < u.lo + 62 * u.st, k); });
 }
});
test('ships come in from both ends, the dock stops for them, its cranes hand over crew and missiles and mend no hull, and it goes on when they have left', () => {
 const {w, g, u} = base([['imperial2', 'A', [9000, 0, 3000], .5], ['victory', 'V', [-8000, 0, -2000], .5]]);
 R.orderGroup(w, g.group, {type: 'course', hdg: 0});until(w, 40, () => false);assert.ok(Math.hypot(...g.velocity) > 500, 'under way');
 for (const x of u) assert.ok(R.orderDock(w, x.id, g.id).ok, x.name);assert.equal(new Set(u.map(x => dock.berths[x.order.berth].n[0])).size, 2, 'an end each');
 const store = R.depotStart(g), hull = u.map(x => x.sec.map(s => s.s)), mods = u.map(x => [...x.mods]);assert.ok(until(w, 700, () => u.every(held)), u.map(x => x.moored?.phase || x.order.type).join());
 assert.ok(Math.hypot(...g.velocity) < 1);assert.ok(g.order.works && g.order.type === 'hold');assert.ok(!said(w, /衝突/));assert.ok(u.every(x => x.moored.cranes.length > 0));
 assert.equal(new Set(u.flatMap(x => x.moored.cranes)).size, u.flatMap(x => x.moored.cranes).length, 'a crane serves one ship');
 assert.ok(until(w, 300, () => u.every(x => x.moored?.done)));for (const x of u) { assert.ok(C.dockNeed(x, ALL) <= C.DOCK.full, x.name);assert.ok(said(w, new RegExp(x.name + '：ドックでの補給を終えた'))); }
 u.forEach((x, i) => { assert.deepEqual(x.sec.map(s => s.s), hull[i], 'no hull is mended');x.mods.forEach((v, j) => assert.ok(v <= mods[i][j] + 1e-9)); });assert.ok(g.depotT < store);
 // The group is sent on: the ships are let out first.
 R.orderGroup(w, g.group, {type: 'course', hdg: 1});R.step(w, 1);assert.ok(u.every(x => x.moored), 'not torn out');assert.ok(until(w, 200, () => u.every(x => !x.moored)));assert.ok(until(w, 60, () => Math.hypot(...g.velocity) > 500));assert.ok(!g.order.works);assert.ok(!said(w, /衝突/));
});
test('fuel and gas come through hoses, out of the dock and into the ship, no faster than the tankers give them; the dock keeps what it needs for its own way', () => {
 const {w, g, u: [a]} = base([['imperial2', 'A', [9000, 0, 0]]]), gauge = x => C.shipFuelGauge(x), cap = gauge(a).capacityJ, f = C.shipFuelState(a), s = a.p.systems.laserGasSeconds;f.fuelEnergyJ = cap * .5;a.laserGas = s * .7;
 assert.ok(R.orderDock(w, a.id, g.id).ok);assert.ok(until(w, 700, () => held(a)));const had = gauge(a).leftJ, own = gauge(g).leftJ, gas = a.laserGas, store = R.depotStart(g);until(w, 60, () => false);
 const got = gauge(a).leftJ - had, gave = own - gauge(g).leftJ;assert.ok(got > cap * .04 && got < cap * .06, `${got / cap}`);assert.ok(gave >= got * .999, `${gave / got}`);near(a.laserGas - gas, s * 60 / 1200, s * .01);assert.ok(store - g.depotT > 1e6);assert.ok(!a.moored.done);
 C.shipFuelState(g).fuelEnergyJ = gauge(g).capacityJ * .7;const left = gauge(a).share;until(w, 5, () => false);assert.ok(gauge(a).share <= left, 'nothing more from a dock that is low itself');
});
test('a jump waits until the ship has left; with a ship of its own group the group leaves together', () => {
 for (const same of [false, true]) { const {w, g, u: [a]} = base([['imperial2', 'A', [9000, 0, 0], .5]], {same});assert.ok(R.orderDock(w, a.id, g.id).ok);assert.ok(until(w, 700, () => held(a)));const G = w.groups.get(g.group);
  assert.ok(R.orderJump(w, G.id, (g.sys + 2) % w.sector.systems.length).ok);assert.ok(until(w, 900, () => !!(G.spool || G.transit || g.jump || g.hyperBurst)), 'leaves');assert.equal(a.moored, undefined);assert.ok(!said(w, /係留が外れた/)); }
});
test('an order to the ship or to the dock lets the ship out; a dock flown by the player, or out of its cranes, takes nobody', () => {
 const {w, g, u: [a]} = base([['imperial2', 'A', [9000, 0, 0], .5]]);assert.ok(R.orderDock(w, a.id, g.id).ok);assert.ok(until(w, 700, () => held(a)));
 R.orderUnit(w, a.id, {type: 'hold'});assert.ok(until(w, 200, () => !a.moored));R.step(w, 1);assert.equal(g.order.type, 'group', 'the dock is free again');
 assert.ok(R.orderDock(w, a.id, g.id).ok);assert.ok(until(w, 700, () => held(a)));R.orderUnit(w, g.id, {type: 'move', point: [g.pos[0] + 60000, g.pos[1], g.pos[2]]});assert.ok(!g.order.works);assert.ok(until(w, 200, () => !a.moored));assert.equal(a.order.type, 'group');
 g.manual = true;assert.equal(R.orderDock(w, a.id, g.id).ok, false);g.manual = false;assert.ok(R.orderDock(w, a.id, g.id).ok);R.orderUnit(w, a.id, {type: 'hold'});g.p.modules.forEach((m, i) => { if (m.k === 'crane') g.mods[i] = 0; });assert.equal(R.orderDock(w, a.id, g.id).ok, false);
});
test('the computer sends a ship that is out of missiles or men there and not one whose hull alone is hurt; none in a fight', () => {
 const go = (f, hot) => { const b = base([['imperial2', 'A', [9000, 0, 0]]], {ai: true, same: true}), a = b.u[0];f(a);const seen = until(b.w, 60, () => a.order.type === 'dock', () => { b.w.timers.ai = 1e9;if (hot) { b.g.underFire = 5; } });return {...b, a, seen}; };
 const low = a => { a.crew *= .55; }, hurt = a => { for (const s of a.sec) s.s = s.max * .3; };
 assert.equal(go(hurt).seen, false);assert.equal(go(low, true).seen, false);const {w, a, g, seen} = go(low);assert.ok(seen);
 assert.ok(until(w, 900, () => !a.moored && a.order.type !== 'dock', () => { w.timers.ai = 1e9; }), a.moored?.phase);assert.ok(C.dockNeed(a, ALL) <= C.DOCK.full);assert.ok(!g.order.works);
});
test('ordered on while a ship is still on its way, by itself, by its group or by its fleet, the dock goes', () => {
 for (const how of ['unit', 'group', 'ctg']) { const {w, g, u: [a]} = base([['imperial2', 'A', [9000, 0, 0]]]);assert.ok(R.orderDock(w, a.id, g.id).ok);until(w, 20, () => false);assert.ok(g.order.works && !a.moored);
  const o = {type: 'course', hdg: 2};if (how === 'unit') R.orderUnit(w, g.id, o);else if (how === 'group') R.orderGroup(w, g.group, o);else assert.ok(R.orderCtg(w, w.groups.get(g.group).ctg, o));
  assert.equal(a.order.type, 'group');assert.ok(until(w, 120, () => Math.hypot(...g.velocity) > 500), how);assert.ok(!g.order.works); }
 const {w, g, u: [a]} = base([['imperial2', 'A', [9000, 0, 0]]]);assert.ok(R.orderDock(w, a.id, g.id).ok);assert.ok(until(w, 700, () => held(a)));assert.ok(R.orderCtg(w, w.groups.get(g.group).ctg, {type: 'course', hdg: 2}));assert.ok(until(w, 260, () => !a.moored && Math.hypot(...g.velocity) > 500), 'with a ship in it too');
});
test('nobody is sent for what the dock cannot give, a ship before broken cranes is let out, and one that is served hears of it once', () => {
 const quiet = {ai: true, same: true}, still = b => () => { b.w.timers.ai = 1e9; }, trips = b => b.w.events.filter(e => /補給のため/.test(e.text)).length;
 {const b = base([['victory', 'A', [9000, 0, 0]]], quiet), a = b.u[0];a.p.modules.forEach((m, i) => { if (m.k === 'launcher') { a.mods[i] = 0;a.ammo[i] = 0; } });until(b.w, 60, () => false, still(b));assert.equal(trips(b), 0, 'launchers that are gone');}
 {const b = base([['imperial2', 'A', [9000, 0, 0]]], quiet), a = b.u[0];a.crew *= .55;b.g.depotT = 0;until(b.w, 60, () => false, still(b));assert.equal(trips(b), 0, 'empty stores');}
 {const b = base([['imperial2', 'A', [9000, 0, 0]]], quiet), a = b.u[0];C.shipFuelState(a).fuelEnergyJ = C.shipFuelGauge(a).capacityJ * .6;until(b.w, 60, () => trips(b) > 0, still(b));assert.equal(trips(b), 1, 'short of fuel alone');
  assert.ok(until(b.w, 700, () => held(a), still(b)));const near_ = C.dockReach(dock, C.mooringSeat(dock, dock.berths[a.moored.i], a.p), a.p).map(q => dock.cranes[q.i].id);b.g.p.modules.forEach((m, i) => { if (m.k === 'crane' && near_.includes(m.part)) b.g.mods[i] = 0; });assert.ok(until(b.w, 200, () => !a.moored, still(b)), 'its cranes are broken');}
 {const b = base([['imperial2', 'A', [9000, 0, 0], .5]]), a = b.u[0];R.orderDock(b.w, a.id, b.g.id);until(b.w, 2400, () => false);assert.ok(held(a));assert.equal(b.w.events.filter(e => /補給を終えた/.test(e.text)).length, 1);}
});
test('an arm reaches a point with its claws, stands as built when they are where they were, and keeps its joints on its side of the wall', () => {
 const d = C.deserialize(JSON.parse(zlib.gunzipSync(fs.readFileSync(path.join(root, 'assets/source/examples/novator.json.gz'))))), at = (T, p) => [0, 1, 2].map(r => T.R[r] * p[0] + T.R[3 + r] * p[1] + T.R[6 + r] * p[2] + T.t[r]), off = (a, b) => Math.hypot(...a.map((v, i) => v - b[i]));
 const arms = d.parts.filter(p => p.k === 'crane').map(p => C.craneRig(p));assert.equal(arms.length, 6);
 for (const q of arms) { const long = q.l * (q.joints.length - 1) + q.over;for (const T of C.cranePose(q, q.tip)) assert.ok(off(T.R, [1, 0, 0, 0, 1, 0, 0, 0, 1]) < 1e-6 && off(T.t, [0, 0, 0]) < 1e-3);
  for (const [x, y, k] of [[.3, -.2, .2], [-.6, .1, .25], [.95, -.05, .01], [0, 0, .5], [.1, .4, .4]]) { const to = q.joints[0].map((v, i) => v + long * (i === 0 ? x : i === 1 ? y : 0) + q.n[i] * long * k), T = C.cranePose(q, to);assert.ok(off(at(T.at(-1), q.tip), to) < 1, `${off(at(T.at(-1), q.tip), to)}`);
   for (let i = 1; i < T.length; i++) { const a = at(T[i - 1], q.joints[i]), b = at(T[i], q.joints[i]);assert.ok(off(a, b) < 1e-3, 'the pieces hang together');assert.ok(a.reduce((s, v, j) => s + (v - q.joints[0][j]) * q.n[j], 0) > -1, 'not through the wall'); } } }
});
test('the words are in English too', () => { for (const s of ['A：ドックに入った。クレーンで補給を受ける', 'A：ドックでの補給を終えた', 'A：補給のためドックへ', '入渠：1 / 2 隻（A） · クレーン 6 基 · 補給物資 100 t']) assert.ok(!/[ぁ-ん一-龠]/.test(T(s).replace(/ドック/g, '')), T(s)); });
