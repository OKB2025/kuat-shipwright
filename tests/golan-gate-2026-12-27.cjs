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
test('a ship lies bow in, as near as the two hulls let it, whatever its shape; one longer than the station does not', () => {
 for (const k of ['imperial2', 'victory', 'munificent', 'gozanti', 'providence']) for (const m of golan.berths) {
  const s = C.mooringSeat(golan, m, D[k].p);assert.ok(s, k);near(s.f[0], -m.n[0], 1e-9);near(s.f[2], -m.n[2], 1e-9);assert.ok(s.out >= 200);
  // its bow is outside the middle of the device and no farther from it than half the station
  const bow = [0, 2].map(i => s.at[i] + s.f[i] * D[k].p.len / 2 - m.p[i]), d = bow[0] * m.n[0] + bow[1] * m.n[2];assert.ok(d > 0 && d < golan.len / 2, `${k} ${d}`);
 }
 assert.equal(C.mooringSeat(golan, golan.berths[0], D.lucrehulk.p), null);
 const at = golan.berths.map(m => C.mooringSeat(golan, m, D.imperial2.p));for (let i = 0; i < 4; i++) for (let j = 0; j < i; j++) assert.ok(C.mooringClear(at[i], D.imperial2.p, at[j], D.imperial2.p), `${i} ${j}`);assert.equal(C.mooringClear(at[0], D.imperial2.p, at[0], D.imperial2.p), false);
});
test('the dock order brings hurt Star Destroyers to its berths without a collision; there they are made whole, and let go they stand clear', () => {
 const {w, g, u} = base([['imperial2', 'A', [8000, 0, 6000], .4], ['imperial2', 'B', [10500, 0, 3000], .4], ['victory', 'V', [13000, 0, 0], .4]]);
 for (const x of u) assert.ok(R.orderDock(w, x.id, g.id).ok, x.name);assert.equal(new Set(u.map(x => x.order.berth)).size, 3);
 for (let i = 0; i < 560 && !u.every(x => x.moored?.phase === 'held'); i++) R.step(w, 1);
 assert.ok(u.every(x => x.moored?.phase === 'held' && x.order.held), u.map(x => x.moored?.phase).join());assert.ok(!said(w, /衝突/));assert.equal(R.mooringTaken(w, g).length, 3);
 for (const x of u) { const s = C.mooringSeat(g.p, g.p.berths[x.moored.i], x.p), at = C.dockLocalToWorld(g, s.at);near(Math.hypot(...at.map((v, i) => v - x.pos[i])), 0, 1); }
 for (let i = 0; i < 300 && u.some(x => C.dockNeed(x) > C.DOCK.full); i++) R.step(w, 1);assert.ok(u.every(x => C.dockNeed(x) <= C.DOCK.full));
 const at = u[0].moored.i;assert.ok(R.orderDock(w, u[0].id, g.id).ok);assert.equal(u[0].order.berth, at, 'ordered again it keeps its berth');R.step(w, 1);assert.equal(u[0].moored.phase, 'held');
 R.orderUnit(w, u[0].id, {type: 'hold'});assert.equal(u[0].order.berth, undefined);for (let i = 0; i < 80 && u[0].moored; i++) R.step(w, 1);assert.equal(u[0].moored, undefined);assert.ok(Math.hypot(...u[0].pos.map((v, i) => v - g.pos[i])) > 2000);
 // the station lost: the others are adrift, free to move
 g.dead = true;R.step(w, 1);assert.ok(u.slice(1).every(x => !x.moored && x.order.type === 'group'));assert.ok(said(w, /係留が外れた/));
});
test('each berth takes one ship, a broken device none; small ships still go into the hangar', () => {
 const {w, g, u} = base([1, 2, 3, 4, 5].map(i => ['imperial2', 'I' + i, [6000 + i * 3000, 0, i * 2500]])), ok = u.map(x => R.orderDock(w, x.id, g.id));assert.deepEqual(ok.map(r => r.ok), [true, true, true, true, false]);assert.match(ok[4].why, /係留場所は空いていません/);
 R.orderUnit(w, u[0].id, {type: 'hold'});assert.ok(R.dockCheck(w, u[4].id, g.id).ok);
 const i = g.p.modules.findIndex(m => m.k === 'mooring' && m.part === g.p.berths[R.dockCheck(w, u[4].id, g.id).berth].id);assert.ok(i >= 0);g.mods[i] = 0;assert.equal(R.dockCheck(w, u[4].id, g.id).ok, false);
 const s = base([['gozanti', 'G', [5000, 0, 0]]]), r = R.dockCheck(s.w, s.u[0].id, s.g.id);assert.deepEqual([r.ok, r.berth], [true, undefined]);
 const big = base([['lucrehulk', 'L', [9000, 0, 0]]]), no = R.dockCheck(big.w, big.u[0].id, big.g.id);assert.equal(no.ok, false);assert.match(no.why, /大きすぎて/);
});
test('the stores of the station make good the craft it has lost, and run down by their mass', () => {
 const {w, g} = base([], {air: [{craft: TIE, n: 12}]}), q = w.squads.get(g.squads[0]), t0 = R.depotStart(g);assert.equal(q.state, 'docked');assert.ok(t0 > 1000);q.n = 5;for (let i = 0; i < 600 && q.n < 12; i++) R.mooringTick(w, 1)/* alone: no convoy */;assert.equal(q.n, 12);assert.ok(g.depotT < t0);
 const e = base([], {air: [{craft: TIE, n: 12}]}), z = e.w.squads.get(e.g.squads[0]);e.g.depotT = 0;z.n = 5;for (let i = 0; i < 60; i++) R.mooringTick(e.w, 1);assert.equal(z.n, 5);
});
test('the user\'s Golan: its outline as handed over, the gate through its opening, four berths, no warning', () => {
 const raw = JSON.parse(zlib.gunzipSync(fs.readFileSync(path.join(root, 'assets/source/examples/golan_m3185.json.gz')))), n = k => raw.parts.filter(p => p.k === k).length;assert.deepEqual(['gateProj', 'planetProj', 'gateControl', 'mooring'].map(n), [8, 4, 2, 4]);assert.equal(raw.parts.length, 410);
 assert.ok(golan.cls.station && !golan.cls.ground && golan.maxSpeed === 0);assert.deepEqual(plain(golan.skyGate.why), []);near(golan.skyGate.gate.d, 504, 5);assert.equal(golan.berths.length, 4);
 const fits = k => C.gateFits(golan.skyGate.gate, D[k].p.width, D[k].p.height);assert.equal(fits('imperial2'), false);assert.equal(fits('victory'), false);assert.equal(fits('gozanti'), true);
 const b = vm.runInContext('YardFleetData.blueprints', context).golan_m3185;assert.equal(b.listing.facility, undefined);
});
test('the words are in English too', () => { for (const [ja, en] of [['係留装置', /Mooring/], ['A：Bに係留。修理と補給を受ける', /moored at/], ['A：Bを離れた', /left/], ['係留：2 / 4 隻（A・B） · 予備の艦載機と部品 11,153 t', /Moored: 2 \/ 4/]]) assert.match(T(ja), en, ja);assert.ok(!/[ぁ-んァ-ヶ一-龠]/.test(T(C.PARTS.mooring.desc)), T(C.PARTS.mooring.desc)); });
