// 2026-12-27 (docs/golan-gate-2026-12-27.md; user「基地としても機能するように」) Great ships lie at a station's mooring devices: the part for any design, the place found for each hull, the way in and out, mending and supply, the station's stores of craft, and the user's Golan with the devices in it.
const {test} = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), vm = require('node:vm'), zlib = require('node:zlib');
const root = path.resolve(process.env.KS_TEST_ROOT || path.join(__dirname, '..')), context = vm.createContext({console, structuredClone, performance, navigator: {language: 'en-US'}});
for (const f of ['data/reference.js', 'data/imperial2.js', 'data/fleet.js', 'js/core.js', 'js/lang-en.js', 'js/i18n.js']) vm.runInContext(fs.readFileSync(path.join(root, f), 'utf8'), context, {filename: f});
const {C, R, D, T} = vm.runInContext('({C:Core,R:Rts,D:YardFleetData.designs,T:KSI18n.t})', context), plain = v => JSON.parse(JSON.stringify(v)), near = (a, b, e, m) => assert.ok(Math.abs(a - b) <= e, `${m || ''} ${a} ≠ ${b}`);
const TIE = R.exampleCraftKeys.tie_ln_remodel, design = (k, add = {}) => ({key: k, name: k, faction: D[k].faction, p: {...C.emptyDesignProfile(C.referenceSpeedProfile(D[k].p, k)), ...add}, info: D[k].info}), ship = (key, name, o = {}) => ({design: key, name, air: o.air || [], ground: [], troops: 0, landers: []});
function world(a, b, o = {}) { const fleet = (l, n) => ({ctgs: l.length ? [{name: n, tgs: l.map((q, i) => ({name: n + i, ships: q}))}] : []}), keys = new Set([...a, ...b].flat().map(s => s.design));
 return R.createWorld({region: 'kuat', seed: 7, designs: [...keys].map(k => design(k, o.add?.[k])), siege: null, sides: [{faction: 'cis', ai: false}, {faction: 'empire', ai: !!o.ai}], fleets: [fleet(a, '甲'), fleet(b, '乙')]}); }
const unit = (w, n) => [...w.units.values()].find(u => u.name === n), said = (w, re) => w.events.some(e => re.test(e.text)), golan = D.golan_m3185.p;
// The station with ships of its side around it; the other side is in another system.
function base(ships, o = {}) { const w = world([[ship('munificent', '遠く')]], [[ship('golan_m3185', '門', {air: o.air})], ships.map(([k, n]) => ship(k, n))], o), g = unit(w, '門'), far = unit(w, '遠く');far.sys = (g.sys + 1) % w.sector.systems.length;w.groups.get(far.group).sys = far.sys;
 ships.forEach(([, n, pos, left]) => { const u = unit(w, n);delete u.warp;u.sys = g.sys;w.groups.get(u.group).sys = g.sys;u.pos = [pos[0], g.pos[1] + pos[1], pos[2]];if (left != null) for (const s of u.sec) s.s = s.max * left; });delete g.warp;return {w, g, u: ships.map(q => unit(w, q[1]))}; }

test('a mooring device is a box of any proportion that anyone can place; it works on a station that does not move', () => {
 const q = C.PARTS.mooring;assert.equal(q.shape, 'cube');assert.ok(!q.catalogHidden && q.min <= 1 && q.max >= 1000);assert.equal(q.group, C.PARTS.gateProj.group);
 const make = cls => { const s = C.newShip({...C.HULLS.disc, L: 900, W: 900, H: 160, sec: 'rect'}, '基地', cls);s.parts.push({id: s.nextId++, k: 'mooring', c: [700, 80, 0], d: 20, room: [8, 40, 25], yaw: 30, corner: 0, crewProfile: 'automated'});return s; };
 const t = C.deserialize(plain(C.serialize(make('station')))), p = t.parts.find(p => p.k === 'mooring');assert.deepEqual(plain(p.room), [8, 40, 25]);
 const S = C.computeStats(t);assert.equal(S.berths.length, 1);near(S.berths[0].n[0], Math.cos(Math.PI / 6), 1e-3);near(S.berths[0].n[2], .5, 1e-3);assert.ok(!S.warnings.some(w => w.code === 'mooring-class'));assert.equal(C.fleetProfile(S, 'x', t).berths.length, 1);
 const M = make('cruiser'), Z = C.computeStats(M);assert.ok(Z.warnings.some(w => w.code === 'mooring-class'));assert.equal(C.fleetProfile(Z, 'x', M).berths, undefined);
});
test('the bow of a ship comes to rest over the device, as low as what stands under its way in lets it, whatever its shape; one longer than the station does not', () => {
 assert.equal(golan.berths.length, 2);
 for (const k of ['imperial2', 'victory', 'munificent', 'gozanti', 'providence']) for (const m of golan.berths) {
  const q = D[k].p, s = C.mooringSeat(golan, m, q);assert.ok(s, k);near(s.f[0], -m.n[0], 1e-9);near(s.f[2], -m.n[2], 1e-9);assert.ok(s.out > 600, 'straight out, clear of the station');
  near(s.at[0], m.p[0] + m.n[0] * C.hullShape(q).hx, .1);near(s.at[2], m.p[2], .1);assert.ok(s.at[1] > m.p[1] + 10 && s.at[1] < 300, `${k} ${s.at[1]}`);
 }
 // 2026-12-27 (user「腕を開いて沈める」) the arms opened 5° each and their feet set 24 m further apart: the bow lies between them, over the deck. Was 268, on the ends of the arms
 near(C.mooringSeat(golan, golan.berths[0], D.imperial2.p).at[1], 230, 5);assert.ok(C.mooringSeat(golan, golan.berths[0], D.gozanti.p).at[1] < 120, 'a slender one lies lower still');
 assert.equal(C.mooringSeat(golan, golan.berths[0], D.lucrehulk.p), null);
 const at = golan.berths.map(m => C.mooringSeat(golan, m, D.imperial2.p));assert.ok(C.mooringClear(at[0], D.imperial2.p, at[1], D.imperial2.p));assert.equal(C.mooringClear(at[0], D.imperial2.p, at[0], D.imperial2.p), false);
 // without what stands about the berth (or deep below a tower) it lies with its bow before the wall
 const bare = {...golan.berths[0], id: 'bare', top: undefined}, b = C.mooringSeat(golan, bare, D.imperial2.p);assert.ok(b && Math.hypot(b.at[0], b.at[2]) > golan.len / 2);
});
test('the dock order brings hurt Star Destroyers to its berths without a collision; there they are made whole, and let go they stand clear', () => {
 const {w, g, u} = base([['imperial2', 'A', [8000, 0, 6000], .4], ['victory', 'V', [-9000, 0, 3000], .4]]);
 for (const x of u) assert.ok(R.orderDock(w, x.id, g.id).ok, x.name);assert.equal(new Set(u.map(x => x.order.berth)).size, 2);
 for (let i = 0; i < 560 && !u.every(x => x.moored?.phase === 'held'); i++) R.step(w, 1);
 assert.ok(u.every(x => x.moored?.phase === 'held' && x.order.held), u.map(x => x.moored?.phase).join());assert.ok(!said(w, /衝突/));assert.equal(R.mooringTaken(w, g).length, 2);
 for (const x of u) { const s = C.mooringSeat(g.p, g.p.berths[x.moored.i], x.p), at = C.dockLocalToWorld(g, s.at);near(Math.hypot(...at.map((v, i) => v - x.pos[i])), 0, 1); }
 for (let i = 0; i < 300 && u.some(x => C.dockNeed(x) > C.DOCK.full); i++) R.step(w, 1);assert.ok(u.every(x => C.dockNeed(x) <= C.DOCK.full));
 const at = u[0].moored.i;assert.ok(R.orderDock(w, u[0].id, g.id).ok);assert.equal(u[0].order.berth, at, 'ordered again it keeps its berth');R.step(w, 1);assert.equal(u[0].moored.phase, 'held');
 R.orderUnit(w, u[0].id, {type: 'hold'});assert.equal(u[0].order.berth, undefined);for (let i = 0; i < 80 && u[0].moored; i++) R.step(w, 1);assert.equal(u[0].moored, undefined);assert.ok(Math.hypot(...u[0].pos.map((v, i) => v - g.pos[i])) > 1850);
 // the station lost: the others are adrift, free to move
 g.dead = true;R.step(w, 1);for (const x of u.slice(1)) assert.deepEqual([x.moored, x.order.type], [undefined, 'group']);assert.ok(said(w, /係留が外れた/));
});
test('each berth takes one ship, a broken device none; small ships still go into the hangar', () => {
 const {w, g, u} = base([1, 2, 3].map(i => ['imperial2', 'I' + i, [6000 + i * 3000, 0, i * 2500]])), ok = u.map(x => R.orderDock(w, x.id, g.id));assert.deepEqual(ok.map(r => r.ok), [true, true, false]);assert.match(ok[2].why, /係留場所は空いていません/);
 R.orderUnit(w, u[0].id, {type: 'hold'});assert.ok(R.dockCheck(w, u[2].id, g.id).ok);
 const i = g.p.modules.findIndex(m => m.k === 'mooring' && m.part === g.p.berths[R.dockCheck(w, u[2].id, g.id).berth].id);assert.ok(i >= 0);g.mods[i] = 0;assert.equal(R.dockCheck(w, u[2].id, g.id).ok, false);
 const s = base([['gozanti', 'G', [5000, 0, 0]]]), r = R.dockCheck(s.w, s.u[0].id, s.g.id);assert.deepEqual([r.ok, r.berth], [true, undefined]);
 const big = base([['lucrehulk', 'L', [9000, 0, 0]]]), no = R.dockCheck(big.w, big.u[0].id, big.g.id);assert.equal(no.ok, false);assert.match(no.why, /大きすぎて/);
});
test('from every side and any distance it comes in; one the player flies does not hold up the rest', () => {
 for (const [x, z] of [[2500, 0], [-2500, 0], [2200, 1800], [0, 900], [0, -3500]]) { const {w, g, u} = base([['imperial2', 'A', [x, 400, z]]]);assert.ok(R.orderDock(w, u[0].id, g.id).ok);for (let i = 0; i < 420 && !u[0].moored; i++) R.step(w, 1);assert.ok(u[0].moored, `${x} ${z}`); }
 const {w, g, u} = base([['imperial2', 'A', [8000, 0, 0]], ['imperial2', 'B', [10500, 0, 0]]]);for (const x of u) R.orderDock(w, x.id, g.id);u[0].manual = true;for (let i = 0; i < 500 && !u[1].moored; i++) R.step(w, 1);assert.ok(u[1].moored);
});
test('the computer: a ship short of crew comes by itself (2026-12-30: for supply, its hull is not mended there: docs/ship-repair-2026-12-30.md), goes with its group, is not left at a station out of action', () => {
 const go = () => { const b = base([['imperial2', 'A', [6000, 0, 0], .5]], {ai: true}), low = () => { b.u[0].crew = (b.u[0].p.crewMax ?? b.u[0].p.crewNeed) * .6; };low();for (const x of b.w.groups.values()) if (x.side === b.u[0].side) R.cancelJump(b.w, x.id);b.w.timers.ai = 1e9;for (let i = 0; i < 500 && b.u[0].moored?.phase !== 'held'; i++) { low();R.step(b.w, 1);b.w.timers.ai = 1e9; }assert.equal(b.u[0].moored?.phase, 'held');low();return {...b, low}; };
 {const {w, g, u, low} = go(), A = u[0];g.out = 'x';for (let i = 0; i < 80; i++) { g.out = 'x';w.timers.ai = 1e9;R.step(w, 1); }assert.equal(A.moored, undefined);assert.equal(A.order.type, 'group');assert.equal(A.order.berth, undefined);assert.equal(A.order.held, undefined);assert.ok(said(w, /補給が止まった/)); }
 {const {w, u, low} = go(), A = u[0], G = w.groups.get(A.group), to = (A.sys + 2) % w.sector.systems.length;R.orderJump(w, G.id, to);let gone = false;for (let i = 0; i < 400 && !gone; i++) { low();w.timers.ai = 1e9;R.step(w, 1);gone = !!(G.spool || G.transit || A.jump || A.hyperBurst); }assert.ok(gone, 'its group leaves');assert.equal(A.moored, undefined); }
 // small enough for the hangar: it does not take a berth
 const s = base([['gozanti', 'G', [5000, 0, 0], .3]], {ai: true});s.w.timers.ai = 1e9;for (let i = 0; i < 10; i++) R.mooringTick(s.w, 1);assert.equal(s.u[0].order.berth, undefined);
});
test('let go beside a shield it climbs clear on the way: no leap; at its berth it takes no order to board', () => {
 const {w, g, u} = base([['imperial2', 'A', [6000, 0, 0]]]), A = u[0];R.orderDock(w, A.id, g.id);for (let i = 0; i < 500 && A.moored?.phase !== 'held'; i++) R.step(w, 1);assert.equal(A.moored?.phase, 'held');assert.ok(w.skyShields[g.sys] && !w.skyShields[g.sys].down);
 assert.equal(R.orderTractor(w, A.id, 'tow', unit(w, '遠く').id).ok, false);R.orderUnit(w, A.id, {type: 'hold'});let far = 0;for (let i = 0; i < 400; i++) { const p = [...A.pos];R.step(w, .25);far = Math.max(far, Math.hypot(...p.map((v, k) => v - A.pos[k]))); }assert.equal(A.moored, undefined);assert.ok(far < 40, `${far}`);
});
test('the stores of the station make good the craft it has lost, and run down by their mass', () => {
 const {w, g} = base([], {air: [{craft: TIE, n: 12}]}), q = w.squads.get(g.squads[0]), t0 = R.depotStart(g);assert.equal(q.state, 'docked');assert.ok(t0 > 1000);near(t0, g.info.cargo * .35, 1, 'm³ of stores in t');q.n = 5;R.mooringTick(w, 1)/* alone: no convoy */;assert.equal(q.n, 5, 'not in a moment');let s = 0;for (; s < 1000 && q.n < 12; s++) R.mooringTick(w, 1);assert.equal(q.n, 12);assert.ok(s > 200, `${s}`);assert.ok(t0 - g.depotT > 50);
 const e = base([], {air: [{craft: TIE, n: 12}]}), z = e.w.squads.get(e.g.squads[0]);e.g.depotT = 0;z.n = 5;for (let i = 0; i < 60; i++) R.mooringTick(e.w, 1);assert.equal(z.n, 5);
});
test('the user\'s Golan: its outline as handed over but for the four arms he had opened, the gate through its opening, two berths at its open arms, no warning', () => {
 const raw = JSON.parse(zlib.gunzipSync(fs.readFileSync(path.join(root, 'assets/source/examples/golan_m3185.json.gz')))), n = k => raw.parts.filter(p => p.k === k).length;assert.deepEqual(['gateProj', 'planetProj', 'gateControl', 'mooring'].map(n), [8, 4, 2, 2]);assert.equal(raw.parts.length, 408);
 assert.ok(golan.cls.station && !golan.cls.ground && golan.maxSpeed === 0);assert.deepEqual(plain(golan.skyGate.why), []);near(golan.skyGate.gate.d, 504, 5);assert.equal(golan.berths.length, 2);
 const fits = k => C.gateFits(golan.skyGate.gate, D[k].p.width, D[k].p.height);assert.equal(fits('imperial2'), false);assert.equal(fits('victory'), false);assert.equal(fits('gozanti'), true);
 const b = vm.runInContext('YardFleetData.blueprints', context).golan_m3185;assert.equal(b.listing.facility, undefined);
});
test('the mouth is walls and two straight edges between the ends of the arms; it shuts by the edges coming together, and is as wide to pass as it is at the moment', () => {
 const g = golan.skyGate.gate, l = C.gateLeaves(g);assert.equal(g.edges.length, 2);assert.equal(l.length, 2);for (const q of l) { near(q.D, 294.4, 3);near(Math.abs(q.n[1]), 1, .01); }
 assert.ok(Math.max(...g.rim) < 305, 'no way round the ends of the arms');
 for (const [u, v, o, want] of [[0, 280, 1, true], [0, 300, 1, false], [0, 160, .5, false], [0, 140, .5, true], [245, 0, .5, true], [260, 0, 1, false], [0, 0, 0, false], [0, 20, .05, false]]) assert.equal(C.gateHas(g, u, v, o), want, `${u} ${v} ${o}`);
 assert.equal(C.gateFits(g, 142, 144, 1), true);assert.equal(C.gateFits(g, 142, 144, .2), false);assert.equal(C.gateFits(g, 32, 16, .2), true);
 // a round one draws in on all sides
 const round = {rim: Array(48).fill(100), d: 200};assert.equal(C.gateLeaves(round), null);assert.deepEqual([C.gateHas(round, 60, 0, 1), C.gateHas(round, 60, 0, .5), C.gateHas(round, 40, 0, .5)], [true, false, true]);
 // what is half way through as the edge reaches it is put out on the side its middle is on, a little at a time, and stays out
 const W = {y: 0, gates: [{x: 0, z: 0, yaw: 0, ...g, open: 1}]}, q = {pos: [0, 80, 200], velocity: [0, -30, 0]};assert.equal(C.planetShieldHold(W, q, 70, 40), false);q.pos[1] = -20;assert.equal(C.planetShieldHold(W, q, 70, 40), false);W.gates[0].open = .5;let last = q.pos[1];
 for (let i = 0; i < 12; i++) { C.planetShieldHold(W, q, 70, 40);assert.ok(Math.abs(q.pos[1] - last) <= 15.1);last = q.pos[1]; }near(q.pos[1], -70, 1);assert.equal(q.skySide, -1);assert.equal(q.skyIn, undefined);
});
test('nothing thin, wide of the way in or on one side only goes through the hull of a ship at its berth', () => {
 const q = D.imperial2.p, make = extra => { const s = C.newShip({...C.HULLS.disc, L: 3000, W: 3000, H: 40, sec: 'rect'}, 'b', 'station');s.parts.push({id: s.nextId++, k: 'mooring', c: [1500, 60, 0], d: 20, room: [8, 40, 25], yaw: 90, corner: 0, crewProfile: 'automated'});
  if (extra) s.parts.push({id: s.nextId++, k: 'struct', form: 'box', c: extra.c, s: extra.s, yaw: 0});const t = C.deserialize(JSON.parse(JSON.stringify(C.serialize(s))));return C.fleetProfile(C.computeStats(t), 'b', t); };
 const seat = extra => { const p = make(extra);return C.mooringSeat(p, p.berths[0], q); }, free = seat(null);assert.ok(free);
 const at = [-50, -20, -5].map(v => seat({c: [1500 - v, 100, 1000], s: [4, 4, 130]}));
 for (const s of at) assert.ok(s && (s.at[1] > free.at[1] + 50 || Math.hypot(s.at[0], s.at[2]) > Math.hypot(free.at[0], free.at[2]) + 50), 'a mast 4 m thick is seen wherever it stands: ' + JSON.stringify([free.at, s && s.at]));
 const tower = seat({c: [1850, 150, 1300], s: [60, 60, 260]});assert.ok(tower && (tower.at[1] > free.at[1] + 50 || Math.hypot(tower.at[0], tower.at[2]) > Math.hypot(free.at[0], free.at[2]) + 50), 'one beside the strip, under the wide part of the hull');
});
test('the words are in English too', () => { for (const [ja, en] of [['係留装置', /Mooring/], ['A：Bに係留。補給を受ける', /moored at/], ['A：Bを離れた', /left/], ['係留：2 / 4 隻（A・B） · 予備の艦載機と部品 11,153 t', /Moored: 2 \/ 4/]]) assert.match(T(ja), en, ja);assert.ok(!/[ぁ-んァ-ヶ一-龠]/.test(T(C.PARTS.mooring.desc)), T(C.PARTS.mooring.desc)); });
