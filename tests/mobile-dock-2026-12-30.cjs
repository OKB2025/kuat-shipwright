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
 assert.ok(until(w, 900, () => u.every(x => x.moored?.done)));for (const x of u) { assert.ok(C.dockNeed(x, ALL) <= C.DOCK.full, x.name);assert.ok(said(w, new RegExp(x.name + '：ドックでの補給を終えた'))); }
 u.forEach((x, i) => { assert.deepEqual(x.sec.map(s => s.s), hull[i], 'no hull is mended');x.mods.forEach((v, j) => assert.ok(v <= mods[i][j] + 1e-9)); });assert.ok(g.depotT < store);
 // The group is sent on: the ships are let out first.
 R.orderGroup(w, g.group, {type: 'course', hdg: 1});R.step(w, 1);assert.ok(u.every(x => x.moored), 'not torn out');assert.ok(until(w, 400, () => u.every(x => !x.moored)));assert.ok(until(w, 60, () => Math.hypot(...g.velocity) > 500));assert.ok(!g.order.works);assert.ok(!said(w, /衝突/));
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
 R.orderUnit(w, a.id, {type: 'hold'});assert.ok(until(w, 400, () => !a.moored));R.step(w, 1);assert.equal(g.order.type, 'group', 'the dock is free again');
 assert.ok(R.orderDock(w, a.id, g.id).ok);assert.ok(until(w, 700, () => held(a)));R.orderUnit(w, g.id, {type: 'move', point: [g.pos[0] + 60000, g.pos[1], g.pos[2]]});assert.ok(!g.order.works);assert.ok(until(w, 400, () => !a.moored));assert.equal(a.order.type, 'group');
 g.manual = true;assert.equal(R.orderDock(w, a.id, g.id).ok, false);g.manual = false;assert.ok(R.orderDock(w, a.id, g.id).ok);R.orderUnit(w, a.id, {type: 'hold'});g.p.modules.forEach((m, i) => { if (m.k === 'crane') g.mods[i] = 0; });assert.equal(R.orderDock(w, a.id, g.id).ok, false);
});
test('the computer sends a ship that is out of missiles or men there and not one whose hull alone is hurt; none in a fight', () => {
 const go = (f, hot) => { const b = base([['imperial2', 'A', [9000, 0, 0]]], {ai: true, same: true}), a = b.u[0];f(a);const seen = until(b.w, 60, () => a.order.type === 'dock', () => { b.w.timers.ai = 1e9;if (hot) { b.g.underFire = 5; } });return {...b, a, seen}; };
 const low = a => { a.crew *= .55; }, hurt = a => { for (const s of a.sec) s.s = s.max * .3; };
 assert.equal(go(hurt).seen, false);assert.equal(go(low, true).seen, false);const {w, a, g, seen} = go(low);assert.ok(seen);
 assert.ok(until(w, 1500, () => !a.moored && a.order.type !== 'dock', () => { w.timers.ai = 1e9; }), a.moored?.phase);assert.ok(C.dockNeed(a, ALL) <= C.DOCK.full);assert.ok(!g.order.works);
});
test('ordered on while a ship is still on its way, by itself, by its group or by its fleet, the dock goes', () => {
 for (const how of ['unit', 'group', 'ctg']) { const {w, g, u: [a]} = base([['imperial2', 'A', [9000, 0, 0]]]);assert.ok(R.orderDock(w, a.id, g.id).ok);until(w, 20, () => false);assert.ok(g.order.works && !a.moored);
  const o = {type: 'course', hdg: 2};if (how === 'unit') R.orderUnit(w, g.id, o);else if (how === 'group') R.orderGroup(w, g.group, o);else assert.ok(R.orderCtg(w, w.groups.get(g.group).ctg, o));
  assert.equal(a.order.type, 'group');assert.ok(until(w, 120, () => Math.hypot(...g.velocity) > 500), how);assert.ok(!g.order.works); }
 const {w, g, u: [a]} = base([['imperial2', 'A', [9000, 0, 0]]]);assert.ok(R.orderDock(w, a.id, g.id).ok);assert.ok(until(w, 700, () => held(a)));assert.ok(R.orderCtg(w, w.groups.get(g.group).ctg, {type: 'course', hdg: 2}));assert.ok(until(w, 500, () => !a.moored && Math.hypot(...g.velocity) > 500), 'with a ship in it too');
});
test('nobody is sent for what the dock cannot give, a ship before broken cranes is let out, and one that is served hears of it once', () => {
 const quiet = {ai: true, same: true}, still = b => () => { b.w.timers.ai = 1e9; }, trips = b => b.w.events.filter(e => /補給のため/.test(e.text)).length;
 {const b = base([['victory', 'A', [9000, 0, 0]]], quiet), a = b.u[0];a.p.modules.forEach((m, i) => { if (m.k === 'launcher') { a.mods[i] = 0;a.ammo[i] = 0; } });until(b.w, 60, () => false, still(b));assert.equal(trips(b), 0, 'launchers that are gone');}
 {const b = base([['imperial2', 'A', [9000, 0, 0]]], quiet), a = b.u[0];a.crew *= .55;b.g.depotT = 0;until(b.w, 60, () => false, still(b));assert.equal(trips(b), 0, 'empty stores');}
 {const b = base([['imperial2', 'A', [9000, 0, 0]]], quiet), a = b.u[0];C.shipFuelState(a).fuelEnergyJ = C.shipFuelGauge(a).capacityJ * .6;until(b.w, 60, () => trips(b) > 0, still(b));assert.equal(trips(b), 1, 'short of fuel alone');
  assert.ok(until(b.w, 700, () => held(a), still(b)));const near_ = C.dockReach(dock, C.mooringSeat(dock, dock.berths[a.moored.i], a.p), a.p).map(q => dock.cranes[q.i].id);b.g.p.modules.forEach((m, i) => { if (m.k === 'crane' && near_.includes(m.part)) b.g.mods[i] = 0; });assert.ok(until(b.w, 200, () => !a.moored, still(b)), 'its cranes are broken');}
 {const b = base([['imperial2', 'A', [9000, 0, 0], .5]]), a = b.u[0];R.orderDock(b.w, a.id, b.g.id);until(b.w, 2400, () => false);assert.ok(held(a));assert.equal(b.w.events.filter(e => /補給を終えた/.test(e.text)).length, 1);}
});
// The dock's arms (user「あとアームの動きが若干怪しい」): machines with joints that have limits, that go round what is there, slowly, with a load on the way out and none on the way back.
const SHIPS = ['imperial2', 'victory', 'venator', 'munificent'], ways = k => dock.berths.flatMap((m, i) => { const q = D[k].p, seat = C.mooringSeat(dock, m, q);return seat ? [{q, seat, m, work: C.dockWork(dock, seat, q)}] : []; }), gap = (a, b) => Math.hypot(...a.map((v, i) => v - b[i]));
test('at every place, over their whole way, the arms keep within the limits of their joints and clear of the ship, the dock and one another', () => {
 for (const k of SHIPS) for (const {q, seat, work} of ways(k)) {
  const H = C.hullShape(q), on = work.map((w, i) => w && {w, a: C.dockArm(dock.cranes[i])}), some = on.filter(Boolean);assert.ok(some.length >= 2, `${k}: ${some.length}`);const T = C.ARM_WORK, all = [];
  for (const {w, a} of some) { const S = [];for (let x = 0; x <= 2.0001; x += .025) { const Q = C.dockArmAt(a, w, x), P = C.dockArmPose(a, Q);S.push(C.armPieces(P));
   assert.ok(Math.abs(Q[2]) <= T.fold + 1e-6 && Math.abs(Q[1] + Q[2] / 2) <= T.flat + 1e-6 && Math.cos(Q[3]) * Math.cos(Q[4]) >= Math.cos(T.hand) - 1e-6, `${k} ${x}: ${Q}`);
   for (const [A, B] of C.armPieces(P)) for (let i = 0; i <= 12; i++) { const X = A.map((v, j) => v + (B[j] - v) * i / 12);assert.ok(X.reduce((s, v, j) => s + (v - a.o[j]) * a.n[j], 0) > -1, 'before its wall');const f = seat.f[0], c = [Math.floor(((X[0] - seat.at[0]) * f + H.hx) / (2 * H.hx) * H.nx), Math.floor(((X[2] - seat.at[2]) * f + H.hz) / (2 * H.hz) * H.nz)], y = X[1] - seat.at[1], n = c[0] * H.nz + c[1];
    if (c[0] >= 0 && c[1] >= 0 && c[0] < H.nx && c[1] < H.nz && H.top[n] >= H.bot[n]) assert.ok(y > H.top[n] || y < H.bot[n], `${k}: in the ship at ${x}`);
    const u = dock.under, ui = Math.floor((X[0] - u.x) / u.w), uj = Math.floor((X[2] - u.z) / u.w);if (Math.abs(X[2]) < 590 && ui >= 0 && ui < u.nx) { const l = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/'.indexOf(u.low[ui * u.nz + uj]);if (l > 0) assert.ok(X[1] < u.lo + (l - 1) * u.st + 1, `${k}: in the dock at ${x}`); } }
   }all.push(S);
   // the hand comes straight onto the place it serves, from outside
   const P = C.dockArmPose(a, w.put), Z = C.dockArmPose(a, C.dockArmAt(a, w, 1.9));near(P.hand.reduce((s, v, i) => s + v * w.u[i], 0), 1, 1e-6);near(Z.hand.reduce((s, v, i) => s + v * w.u[i], 0), 1, 1e-6);assert.ok(gap(P.tip, w.at) < .01); }
  for (let i = 0; i < all.length; i++) for (let j = 0; j < i; j++) for (let x = 0; x < all[i].length; x += 4) for (let y = 0; y < all[j].length; y += 4) for (const [A, B] of all[i][x]) for (const [E, F] of all[j][y]) assert.ok(C.pieceGap(A, B, E, F) > 15, `${k}: two arms meet`);
 }
});
test('an arm gathers way and comes to a stand; it carries a container out and nothing back, and called back at any time it goes home', () => {
 const {seat, work} = ways('imperial2')[2], i = work.findIndex(Boolean), w = work[i], c = dock.cranes[i], a = C.dockArm(c), at = (m, t) => C.dockArmTime(m, c.trip, t), pose = s => C.dockArmPose(a, C.dockArmAt(a, w, s.x)), most = Math.sqrt(9.81 * c.L), T = C.ARM_WORK, m = {since: 0};let v0 = [0, 0, 0], p = pose(at(m, 0)).tip, top = 0;
 for (let t = .5; t < c.trip * 4.7; t += .5) { const s = at(m, t), P = pose(s), v = P.tip.map((x, k) => (x - p[k]) / .5);top = Math.max(top, Math.hypot(...v));assert.ok(gap(v, v0) / .5 < 2 * 9.81, `jerks at ${t}: ${gap(v, v0) / .5}`);v0 = v;p = P.tip;
  const q = (t / c.trip - T.lay) % 2;if (t < T.lay * c.trip) assert.equal(s.load, 0);else if (q > .01 && q < .99) assert.equal(s.load, 1);else if (q > 1 + T.dwell + .01 && q < 1.99) assert.equal(s.load, 0); }
 assert.ok(top < most && top > most * .3, `${top} m/s of ${most}`);
 for (const f of [.3, .75, 1.3, 1.75, 1.95, 2.5, 3.1]) { const r = {since: 0, rest: f * c.trip}, home = C.dockArmHome({since: 0}, c.trip, r.rest);assert.ok(home > 0 && home < 2.2 * c.trip, `${home}`);let x = at(r, r.rest).x;for (let t = r.rest; t <= r.rest + home + 1; t += .5) { const y = at(r, t).x;assert.ok(Math.abs(y - x) < 1 / c.trip, `a leap at ${f}`);x = y; }assert.equal(x, 0); }
 assert.equal(C.dockLoads(c.trip, c.trip * (1 + T.lay)), 0);assert.equal(C.dockLoads(c.trip, c.trip * (1.01 + T.lay + T.dwell)), 1);assert.equal(C.dockLoads(c.trip, c.trip * (3.01 + T.lay + T.dwell)), 2);
});
test('no ship is moved in the dock and the dock does not move while an arm that stands in the way is out', () => {
 const {w, g, u} = base([['imperial2', 'A', [9000, 0, 3000], .5], ['victory', 'V', [-15000, 0, -2000], .5]]);for (const x of u) assert.ok(R.orderDock(w, x.id, g.id).ok);const place = x => C.dockWorldToLocal(g, x.pos);let last = u.map(place), out = 0, sent = false;
 until(w, 1500, () => sent && u.every(x => !x.moored), i => { const now = u.map(place), busy = u.filter(x => x.moored?.since < w.time - 1.5 && R.armsHome(w, g, x) > 1.5);if (busy.length) out++;
  u.forEach((x, j) => { if (!x.moored || gap(now[j], last[j]) < .5) return;for (const b of busy) { assert.ok(b !== x, `${x.name} moves with its own arms out`);const s = C.mooringSeat(dock, dock.berths[b.moored.i], b.p), l = C.dockWork(dock, s, b.p), m = dock.berths[x.moored.i];for (const k of b.moored.cranes) assert.ok(C.dockLaneClear(l[k], m, C.mooringSeat(dock, m, x.p), x.p)); } });
  if (busy.length) assert.ok(Math.hypot(...g.velocity) < 3);last = now;if (!sent && u.every(held) && w.time - Math.max(...u.map(x => x.moored.since ?? 1e9)) > 100) { sent = true;R.orderGroup(w, g.group, {type: 'course', hdg: 1}); } });
 assert.ok(sent && out > 60);assert.ok(u.every(x => !x.moored));assert.ok(until(w, 60, () => Math.hypot(...g.velocity) > 500));
});
test('the pieces of the drawn arm hang together in every pose, the container under its hand', () => {
 const d = C.deserialize(JSON.parse(zlib.gunzipSync(fs.readFileSync(path.join(root, 'assets/source/examples/novator.json.gz'))))), at = (T, p) => [0, 1, 2].map(r => T.R[r] * p[0] + T.R[3 + r] * p[1] + T.R[6 + r] * p[2] + T.t[r]), rigs = d.parts.filter(p => p.k === 'crane').map(p => [p.id, C.craneRig(p)]);assert.equal(rigs.length, 6);
 const {work} = ways('victory')[1];for (const [id, q] of rigs) { const i = dock.cranes.findIndex(c => c.id === id), a = C.dockArm(dock.cranes[i]), off = q.joints[0].map((v, j) => v - a.o[j]);near(a.l, q.l, .05);near(a.over, q.over, .05);assert.equal(q.tris.length, 4);
  for (const x of [0, .5, 1, 1.4, 2]) { const Q = work[i] ? C.dockArmAt(a, work[i], x) : C.dockRests(dock)[i], P = C.dockArmPose(a, Q), T = C.cranePose(q, P, off);assert.equal(T.length, 3);
   for (let k = 0; k < 2; k++) { assert.ok(gap(at(T[k], q.joints[k]), P.J[k].map((v, j) => v + off[j])) < .01);assert.ok(gap(at(T[k], q.joints[k + 1]), P.J[k + 1].map((v, j) => v + off[j])) < .1); }assert.ok(gap(at(T[2], q.tip), P.tip.map((v, j) => v + off[j])) < .1);for (const {R: M} of T) near(M[0] * (M[4] * M[8] - M[5] * M[7]) - M[3] * (M[1] * M[8] - M[2] * M[7]) + M[6] * (M[1] * M[5] - M[2] * M[4]), 1, 1e-6);
   const L = C.dockLoadAt(a, P);assert.ok(gap(L.t, P.tip) < a.d); } }
});
test('the words are in English too', () => { for (const s of ['A：ドックに入った。クレーンで補給を受ける', 'A：ドックでの補給を終えた', 'A：補給のためドックへ', '入渠：1 / 2 隻（A） · クレーン 6 基 · 補給物資 100 t']) assert.ok(!/[ぁ-ん一-龠]/.test(T(s).replace(/ドック/g, '')), T(s)); });
