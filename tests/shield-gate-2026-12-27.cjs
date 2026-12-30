// 2026-12-27 (docs/shield-gate-2026-12-27.md; user「こっちでステーションとして作らせるのでそこに必要な機能を入れ込んで」「作る装置は渡すものに合わせて」「パラボラ型の地上設置のシールドゲートステーションも作って」「惑星シールドは物理も防ぐ」):
// the devices of a planet's shield gate in any design, the dish, ground facilities, the shield over a planet in the menu's battles. A battle without one is what it was (tests/siege-2026-12-26.cjs keeps those hashes).
const {test} = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
const root = path.resolve(process.env.KS_TEST_ROOT || path.join(__dirname, '..')), context = vm.createContext({console, structuredClone, performance, navigator: {language: 'en-US'}});
for (const f of ['data/reference.js', 'data/imperial2.js', 'data/fleet.js', 'js/core.js', 'js/lang-en.js', 'js/i18n.js']) vm.runInContext(fs.readFileSync(path.join(root, f), 'utf8'), context, {filename: f});
const {Rocks, C, R, G, D, T} = vm.runInContext('({Rocks,C:Core,R:Rts,G:Ground,D:YardFleetData.designs,T:KSI18n.t})', context), plain = v => JSON.parse(JSON.stringify(v)), near = (a, b, e, m) => assert.ok(Math.abs(a - b) <= e, `${m || ''} ${a} ≠ ${b}`);
const device = (s, k, c, o = {}) => s.parts.push({id: s.nextId++, k, c, d: 20, room: [20, 20, 20], corner: 0, crewProfile: 'automated', ...o});
// A round plate with a hole through it (or none).
function plate(hole, {shape = 'cylinder', at = [800, 100, 0], L = 1600} = {}) {
 const s = C.newShip({...C.HULLS.disc, L, W: L, H: 200, sec: 'rect', bowW: 1, bowH: 1}, '門', 'station');
 if (hole) s.solidCuts = [C.normalizeSolidCut({id: s.nextId++, shape, c: at, s: [hole[0], hole[1], 900]})];return s;
}
const gate = s => C.gateFigures(s, null);

test('the mouth is the opening the projectors stand about, whatever their number, size, proportion and direction', () => {
 const one = plate([200, 200]);assert.equal(gate(one), null, 'a design without a device is no gate');device(one, 'gateProj', [930, 100, 0]);const g = gate(one).gate;
 near(g.d, 200, 2);assert.deepEqual([g.ax, g.n], [1, 1]);near(g.at[0], 0, 2);near(g.at[2], 0, 2);assert.ok(g.rim.length === C.GATE.rays && g.rim.every(v => v > 98.5 && v <= 100.1));
 const many = plate([200, 200]);for (let i = 0; i < 7; i++) device(many, 'gateProj', [800 + Math.cos(i * .9) * 140, 100, Math.sin(i * .9) * 140], {room: [4 + i * 5, 30 - i * 3, 9], yaw: i * 20, d: 12});const m = gate(many).gate;near(m.d, g.d, .5);assert.equal(m.n, 7);
 const box = plate([300, 140], {shape: 'box'});device(box, 'gateProj', [800, 100, 90]);const b = gate(box).gate;near(b.d, 140, 1);assert.ok(Math.max(...b.rim) > 150);
 // two holes: the one beside the projector
 const two = plate([200, 200], {at: [1100, 100, 0]});two.solidCuts.push(C.normalizeSolidCut({id: two.nextId++, shape: 'cylinder', c: [500, 100, 0], s: [60, 60, 900]}));device(two, 'gateProj', [550, 100, 0]);near(gate(two).gate.d, 60, 1);two.parts.at(-1).c = [960, 100, 0];near(gate(two).gate.d, 200, 2);
});
test('no opening, no post: what is missing is said, and the gate stays shut', () => {
 const s = plate(null);device(s, 'gateProj', [900, 100, 0]);let q = gate(s);assert.equal(q.gate, null);assert.deepEqual(plain(q.why), ['mouth', 'post']);
 device(s, 'gateControl', [700, 100, 0]);assert.deepEqual(plain(gate(s).why), ['mouth']);const t = plate(null);device(t, 'gateControl', [700, 100, 0]);assert.deepEqual(plain(gate(t).why), ['gate']);
 device(t, 'planetProj', [900, 100, 0]);q = gate(t);assert.equal(q.cover, true);assert.equal(q.powerW, C.GATE.planetW);
 // what they draw does not go by their size or number
 const a = plate([200, 200]);device(a, 'planetProj', [1000, 100, 0], {room: [5, 5, 5], d: 5});device(a, 'gateProj', [930, 100, 0]);const w = gate(a).powerW;assert.equal(w, C.GATE.planetW + C.GATE.gateW);device(a, 'planetProj', [500, 100, 0], {room: [150, 60, 40], d: 70});assert.equal(gate(a).powerW, w);
});
test('the three devices are boxes of any proportion that can be turned, for anyone to place, and survive a save', () => {
 for (const k of C.GATE.kinds) { const p = C.PARTS[k];assert.equal(p.shape, 'cube');assert.ok(!p.catalogHidden && p.min <= 1 && p.max >= 1000, k); }
 const s = plate([200, 200]);device(s, 'gateProj', [930, 100, 0], {room: [8, 50, 31], yaw: 33, pitch: 12, d: 20});const t = C.deserialize(plain(C.serialize(s))), p = t.parts.find(p => p.k === 'gateProj');
 assert.deepEqual(plain(p.room), [8, 50, 31]);near(p.yaw, 33, 1e-9);near(gate(t).gate.d, 200, 2);
});

const dish = (o = {}) => ({id: 1, k: 'struct', form: 'dish', c: [10, 20, 30], s: [200, 160, 40], shellThick: 3, ...o});
test('a dish: a closed plate bent to a paraboloid', () => {
 for (const p of [dish(), dish({pitch: 30, yaw: 40, shellThick: 8}), dish({s: [6, 6, 1.2], shellThick: .1})]) {
  const T3 = C.structTriangles(p), edges = new Map(), key = i => [T3[i], T3[i + 1], T3[i + 2]].map(v => v.toFixed(3)).join();let v = 0;
  for (let i = 0; i < T3.length; i += 9) { const [a, b, c] = [0, 3, 6].map(k => [T3[i + k] - p.c[0], T3[i + k + 1] - p.c[1], T3[i + k + 2] - p.c[2]]);v += C.dot(a, C.cross(b, c)) / 6;for (const [m, n] of [[0, 3], [3, 6], [6, 0]]) { const e = key(i + m) + '|' + key(i + n);edges.set(e, (edges.get(e) || 0) + 1); } }
  for (const e of edges.keys()) assert.ok(edges.has(e.split('|').reverse().join('|')), 'open edge');
  const [A, B, H] = p.s, k2 = 1 - p.shellThick / H, want = Math.PI * A * B / 4 * (H / 2 - k2 * k2 * H / 2);near(v / want, 1, .02, 'volume, faces outward');
 }
 const p = dish(), at = (r, y) => [10 + r * 100, 20 - 20 + y, 30];assert.ok(C.inStruct(p, at(0, 1)) && !C.inStruct(p, at(0, 4)) && !C.inStruct(p, at(.5, 9)) && C.inStruct(p, at(.5, 11)) && !C.inStruct(p, at(.5, 14)));
 const s = plate(null);s.parts.push({...dish(), id: s.nextId++});const t = C.deserialize(plain(C.serialize(s))).parts.find(p => p.form === 'dish');assert.equal(t.shellThick, 3);assert.deepEqual(plain(t.s), [200, 160, 40]);
});
test('a projector on the axis of a dish throws its gate where the dish looks, as wide as the dish; on the ground there is none', () => {
 const s = plate(null);s.parts.push({...dish({c: [800, 300, 0], s: [200, 200, 40], surfaceNormal: [Math.sin(.4), Math.cos(.4), 0]}), id: s.nextId++});device(s, 'gateProj', [800 + Math.sin(.4) * 42, 300 + Math.cos(.4) * 42, 0], {room: [8, 8, 8], d: 8});device(s, 'gateControl', [700, 100, 0]);
 assert.deepEqual(plain(gate(s).why), ['facing'], 'in orbit it looks away from the planet');const q = gate(s);near(q.gate.d, 200 * Math.sqrt(1 - 3 / 40), .2);near(q.gate.dir[0], Math.sin(.4), 1e-3);near(q.gate.dir[1], Math.cos(.4), 1e-3);
 s.parts.find(p => p.k === 'gateProj').c = [300, 100, 0];assert.equal(gate(s).gate, null, 'beside the dish it throws none');
 s.shipClass = 'facility';const S = C.computeStats(s);assert.deepEqual([S.skyGate.gate, S.skyGate.post], [null, false]);assert.ok(S.skyGate.why.includes('ground') && S.warnings.some(w => w.code === 'sky-gate-ground'));/* 2026-12-30 (expectation changed; user「ゲートは出てこない」) */
});
test('a ground facility: a class of its own that needs no engine and is taken only when asked for', () => {
 const row = C.SHIP_CLASSES.find(c => c.id === 'facility');assert.ok(row.ground && row.station);for (const L of [30, 300, 900, 2000]) assert.notEqual(C.shipClassFor(L).id, 'facility');assert.equal(C.shipClassFor(300, 'facility').id, 'facility');
 const s = C.newShip({...C.HULLS.disc, L: 300, W: 300, H: 80}, '施設', 'facility'), S = C.computeStats(s);assert.deepEqual([S.cls.station, S.cls.ground, S.cls.name], [true, true, '地上施設']);assert.ok(!S.warnings.some(w => /エンジンがありません|ハイパードライブがありません/.test(w.text)));
 const b = C.computeStats(plate(null));assert.deepEqual([b.cls.station, b.cls.ground, b.cls.name], [true, undefined, 'バトルステーション']);
});

test('the shield stops what is solid as it stops bolts; only an open mouth lets through', () => {
 const W = open => ({y: -6000, gates: [{x: 1000, z: 0, yaw: 0, rim: Array(48).fill(100), open}]}), up = [0, 0, 0], shut = W(0), on = W(1), half = W(.5);
 assert.deepEqual(plain(C.planetShieldStop(shut, up, [0, -12000, 0])), [0, -6000, 0]);assert.equal(C.planetShieldStop(shut, up, [5000, -5999, 0]), null);assert.equal(C.planetShieldStop(shut, up, [0, -6000, 0]), null);assert.ok(C.planetShieldStop(shut, [0, -5999.5, 0], [0, -6000.4, 0]), 'however slowly');
 assert.deepEqual(plain(C.planetShieldStop(shut, [0, -200000, 0], [0, 0, 0])), [0, -6000, 0], 'from below too');
 const through = [[1050, 0, 0], [1050, -9000, 0]];assert.ok(C.planetShieldStop(shut, ...through));assert.ok(C.planetShieldStop(half, [1060, 0, 0], [1060, -9000, 0]) && !C.planetShieldStop(half, [1040, 0, 0], [1040, -9000, 0]), 'half open it is half as wide (2026-12-27, the user: what is open shrinks as it shuts)');assert.equal(C.planetShieldStop(on, ...through), null);assert.ok(C.planetShieldStop(on, ...through, 60), 'too wide for the way it takes');assert.ok(C.planetShieldStop(on, [1200, 0, 0], [1200, -9000, 0]));
 const q = {pos: [0, -6400, 0], velocity: [30, -90, 0]};assert.ok(C.planetShieldHold(shut, q, 100, 50));assert.deepEqual(plain(q), {pos: [0, -5900, 0], velocity: [30, 0, 0], skySide: 1});assert.equal(C.planetShieldHold(shut, q, 100, 50), false);
 const r = {pos: [1000, -6040, 0], velocity: [0, -90, 0]};assert.equal(C.planetShieldHold(on, r, 100, 50), false);assert.equal(r.skySide, 1, 'in the mouth');r.pos[1] = -6400;C.planetShieldHold(on, r, 100, 50);assert.equal(r.skySide, -1, 'through it');
 r.pos = [9000, -6400, 0];assert.equal(C.planetShieldHold(on, r, 100, 50), false, 'under it, it flies on');r.pos[1] = -6050;r.velocity = [0, 40, 0];assert.ok(C.planetShieldHold(on, r, 100, 50));assert.deepEqual([r.pos[1], r.velocity[1]], [-6100, 0], 'and is held from below');
 const s = {pos: [1000, -6400, 0], velocity: [0, -90, 0]};assert.ok(C.planetShieldHold(on, s, 100, 150), 'too wide');
 // an oblong mouth: as wide as what goes through on every side of it, wherever it is in it
 const box = {y: 0, gates: [{x: 0, z: 0, yaw: Math.PI / 2, open: 1, rim: Array.from({length: 48}, (_, i) => { const t = i / 48 * 2 * Math.PI;return Math.min(150 / Math.max(1e-9, Math.abs(Math.cos(t))), 70 / Math.max(1e-9, Math.abs(Math.sin(t)))); })}]};
 assert.deepEqual([[0, 0, 60], [0, 0, 100], [0, 80, 60], [80, 0, 60]].map(q => C.planetShieldMouth(box, ...q)), [true, false, true, false]);
});

// ---------- the menu's battles ----------
const design = k => ({key: k, name: k, faction: D[k].faction, p: C.emptyDesignProfile(C.referenceSpeedProfile(D[k].p, k)), info: D[k].info});
// A station: the figures of a ship of the fleet, standing still, with the devices.
const RING = {gate: {at: [0, 0, 0], ax: 1, d: 200, rim: Array(48).fill(100), n: 4}, cover: true, post: true, powerW: 1.1e24, why: []};
const station = (skyGate = RING) => { const d = design('procursator');return {...d, key: 'gate', name: 'gate', p: {...d.p, maxSpeed: 0, accel: 0, cls: {...d.p.cls, station: true}, skyGate, modules: [...d.p.modules, ...['gate', 'skyshield', 'gatepost'].map(k => ({k, name: k, w: 0, hits: 9, size: 1}))]}}; };
function force(faction, n) { const out = [];while (n > 0) { const r = R.makeRegiment(faction, `第${out.length + 1}連隊`);r.battalions = r.battalions.map(b => ({...b, companies: b.companies.filter(() => n-- > 0)})).filter(b => b.companies.length);out.push(r); }return out; }
const ship = (key, name, o = {}) => ({design: key, name, air: o.air || [], ground: o.ground || [], troops: 0, landers: []}), WLC = require('./helpers/test-lander.cjs')(R)/* 2026-12-29 the game's Walker Landing Craft is gone; the tests keep its figures */, troopShip = name => ship('procursator', name, {ground: force('empire', 8), air: [{craft: WLC, n: 4}]});
function world(a, b, {st = station(), siege = {attacker: 0, fort: 1}, ...o} = {}) {
 const fleet = (l, n) => ({ctgs: l.length ? [{name: n, tgs: [{name: n + '群', ships: l}]}] : []}), keys = new Set([...a, ...b].map(s => s.design));
 return R.createWorld({region: 'kuat', seed: 7, ...('sensors' in o ? {sensors: o.sensors} : {}), designs: [...keys].map(k => k === 'gate' ? st : design(k)), siege, sides: [{faction: 'empire', ai: !!o.aiA}, {faction: 'cis', ai: !!o.aiB}], fleets: [fleet(a, '甲'), fleet(b, '乙')]});
}
const unit = (w, n) => [...w.units.values()].find(u => u.name === n), said = (w, re) => w.events.some(e => re.test(e.text)), settle = w => { for (const u of w.units.values()) delete u.warp;return w; };

test('a station with the devices puts the shield up over the planet it stands at; alone in its group, it stays there', () => {
 const w = settle(world([troopShip('P')], [ship('gate', '門'), ship('munificent', 'M')])), u = unit(w, '門'), sys = w.siege.sys, s = w.skyShields[sys];
 assert.deepEqual(plain([s.side, s.sources, s.gates.length, s.gates[0].unit, s.down]), [1, [{id: u.id, kind: 'station', name: '門', alive: true}], 1, u.id, null]);assert.equal(C.planetShieldState(s), 'up');assert.ok(said(w, /惑星シールドを展開（門）/));
 assert.deepEqual([...u.pos], [0, -C.GATE.below, 0]);assert.deepEqual([...w.groups.get(u.group).units], [u.id]);const g = w.groups.get(unit(w, 'P').group);
 // shut: no landing, no fire from the ships; and why is said
 const no = G.landingCheck(w, g.id);assert.deepEqual([no.ok, no.why], [false, 'shield']);assert.match(G.LANDING_WHY.shield, /シールド/);
 for (let i = 0; i < 5; i++) R.step(w, 1);assert.ok(Math.hypot(u.pos[0], u.pos[1] + C.GATE.below, u.pos[2]) < 1);
 assert.deepEqual(plain(JSON.parse(JSON.stringify(w.skyShields))), plain(w.skyShields), 'plain data, for the save');
});
test('the gate: shut as it appears, open while no enemy is known once a ship of its side has come to it, shut when one is; by order too; an open one lets landing craft through and no great ship', () => {
 const w = settle(world([ship('munificent', '遠く')], [ship('gate', '門')], {siege: null})), u = unit(w, '門'), sys = u.sys, far = unit(w, '遠く'), away = s => { far.sys = s;w.groups.get(far.group).sys = s; }, pass = q => R.skyShieldPasses(w, sys, q);
 away((sys + 1) % w.sector.systems.length);for (let i = 0; i < 14; i++) R.step(w, 1);/* 2026-12-30 (expectation changed; user「シールドを張ってる状態で出るように」): was open by itself after 12 s */assert.deepEqual([R.skyShieldInfo(w, sys).state, R.skyShieldInfo(w, sys).gates[0].open], ['up', 0]);
 const W = R.skyShieldWall(w, sys).gates[0], P = {id: 'sq', sys, side: 1, home: null, n: 1, state: 'out', pos: [W.x + 50, -C.GATE.below + 3000, W.z], vel: [0, 0, 0]};w.squads.set('sq', P);R.skyShieldTick(w, 1);w.squads.delete('sq');for (let i = 0; i < 13; i++) R.step(w, 1);assert.equal(R.skyShieldInfo(w, sys).state, 'gate', 'for one of its own');assert.ok(said(w, /シールドゲートを開いた/));
 away(sys);far.pos = [40000, 0, 0];for (let i = 0; i < 20; i++) R.step(w, 1);assert.equal(R.skyShieldInfo(w, sys).state, 'up', 'an enemy is known');assert.ok(said(w, /シールドゲートを閉じた/));R.orderGate(w, u.id, 'open');for (let i = 0; i < 13; i++) R.step(w, 1);assert.equal(R.skyShieldInfo(w, sys).state, 'gate', 'by order');
 assert.ok(pass({side: 0, kind: 'craft', dims: [40, 32, 16]}).ok);assert.equal(pass({side: 1, kind: 'ship', dims: [1600, 975, 481]}).why, 'size');assert.equal(pass({side: 0, kind: 'shot'}).ok, false);assert.equal(pass({side: 1, kind: 'groundGun'}).ok, true);assert.equal(pass({side: 0, kind: 'groundGun'}).ok, false);
 assert.ok(R.orderGate(w, u.id, 'shut'));for (let i = 0; i < 13; i++) R.step(w, 1);assert.equal(R.skyShieldInfo(w, sys).state, 'up');assert.equal(pass({side: 1, kind: 'craft'}).why, 'shield');assert.equal(R.orderGate(w, u.id, 'x'), false);assert.equal(R.orderGate(w, 'nobody', 'open'), false);
 u.mods[u.p.modules.findIndex(m => m.k === 'gatepost')] = 0;R.orderGate(w, u.id, 'open');for (let i = 0; i < 13; i++) R.step(w, 1);assert.equal(R.skyShieldInfo(w, sys).state, 'up', 'without its control room it stays shut');
});
test('the shield falls with its station, and then the landing goes ahead', () => {
 for (const lose of [u => { u.dead = true; }, u => { u.mods[u.p.modules.findIndex(m => m.k === 'skyshield')] = 0; }]) {
  const w = settle(world([troopShip('P')], [ship('gate', '門')])), u = unit(w, '門'), sys = w.siege.sys, g = w.groups.get(unit(w, 'P').group);assert.equal(G.landingCheck(w, g.id).why, 'shield');
  lose(u);R.step(w, 1);assert.equal(R.skyShieldInfo(w, sys).state, 'down');assert.equal(w.skyShields[sys].down.why, 'station');assert.equal(w.events.filter(e => /惑星シールドが消滅/.test(e.text)).length, 1);assert.notEqual(G.landingCheck(w, g.id).why, 'shield');assert.ok(R.skyShieldPasses(w, sys, {side: 0, kind: 'shot'}).ok);
 }
});
test('a generator on the ground: it puts a shield up, without a gate, joins the one there is, and either loss brings it down', () => {
 const w = settle(world([troopShip('P')], [ship('munificent', 'M')])), sys = w.siege.sys, g = w.groups.get(unit(w, 'P').group), src = {id: 'ground:1', name: '地上装置', gate: {d: 230, rim: Array(48).fill(115)}};/* 2026-12-30 (expectations changed; user「地上はシールドゲートステーションではなくシールド装置」「ゲートは出てこない」): was a gate over its dish */
 assert.equal(w.skyShields, undefined);assert.ok(R.skyShieldGround(w, sys, 1, src));assert.equal(R.skyShieldGround(w, sys, 1, src), false, 'once');assert.equal(R.skyShieldGround(w, sys, 0, {id: 'x'}), false, 'not the other side\'s');
 assert.deepEqual(plain(R.skyShieldInfo(w, sys).gates), []);assert.equal(G.landingCheck(w, g.id).why, 'shield');
 assert.equal(R.orderGate(w, 'ground:1', 'open'), false);for (let i = 0; i < 13; i++) R.step(w, 1);assert.equal(R.skyShieldInfo(w, sys).state, 'up');assert.equal(R.skyShieldPasses(w, sys, {side: 1, kind: 'craft', dims: [9, 6, 3]}).why, 'shield', 'nor does it let the holder’s own through');
 assert.ok(R.skyShieldLose(w, sys, 'ground:1'));assert.equal(R.skyShieldLose(w, sys, 'ground:1'), false);assert.equal(w.skyShields[sys].down.why, 'ground');
 const both = settle(world([ship('munificent', '遠く')], [ship('gate', '門')], {siege: null})), at = unit(both, '門').sys;assert.ok(R.skyShieldGround(both, at, 1, src));assert.equal(both.skyShields[at].sources.length, 2);assert.equal(both.skyShields[at].gates.length, 1);assert.ok(R.skyShieldLose(both, at, 'ground:1'));assert.equal(R.skyShieldInfo(both, at).state, 'down');
 // a gate alone, without a projector of its own, waits for one
 const lone = settle(world([ship('munificent', '遠く')], [ship('gate', '門')], {siege: null, st: station({...RING, cover: false})})), z = unit(lone, '門').sys;assert.equal(lone.skyShields, undefined);assert.ok(R.skyShieldGround(lone, z, 1, {id: 'ground:1'}));assert.equal(lone.skyShields[z].gates.length, 1);
});
test('in the battle nothing goes through it: ships and craft are held on it, rounds burst on it', () => {
 const w = settle(world([ship('imperial2', 'I')], [ship('gate', '門')])), I = unit(w, 'I'), sys = w.siege.sys, H = (I.p.height || I.p.len * .2) / 2;I.pos = [9000, -5000, 0];I.velocity = [0, -300, 0];for (let i = 0; i < 8; i++) { R.step(w, 1);if (I.dead) break;assert.ok(I.pos[1] >= -C.GATE.below + H - 1e-6, `${I.pos[1]}`); }
 const fly = shield => { const w = settle(world([ship('imperial2', 'I')], [ship('gate', '門'), ship('munificent', 'M')])), M = unit(w, 'M'), I = unit(w, 'I');R.step(w, 1);if (!shield) { w.skyShields[sys].down = {t: 0, why: 'station', id: '門'}; }I.order = {type: 'hold', fire: false};M.order = {type: 'hold', fire: false};I.pos = [6e4, 0, 0];
  M.pos = [30000, -90000, 0];M.velocity = [0, 0, 0];w.missiles = [{id: 'm1', sys, side: 0, from: I.id, target: M.id, n: 4, tt: 10, pos: [30000/* out of the station's own reach */, -5400, 0], vel: [0, -2600, 0], s: 2600, launchDir: [0, -1, 0], life: 60, traveled: 0, range: 1e6}];if (shield) { R.step(w, 1);return w.missiles.filter(m => m.id === 'm1').length; }R.step(w, 1);return w.missiles.filter(m => m.id === 'm1').length; };
 assert.equal(fly(true), 0);assert.equal(fly(false), 1);
});
test('the roles chosen for ships go for nothing that the shield keeps from them', () => {
 const w = settle(world([ship('imperial2', 'I'), ship('imperial2', 'J')], [ship('gate', '門'), ship('munificent', 'M'), ship('munificent', 'N')], {sensors: false})), [I, J, M, N, G0] = ['I', 'J', 'M', 'N', '門'].map(n => unit(w, n)), sys = I.sys;
 J.pos = [0, 0, 60000];I.pos = [40000, 0, 0];G0.p = {...G0.p, len: 100};M.pos = [40000, -9000, 0];M.hull = 1;M.shield = 0;N.pos = [60000, 0, 0];const us = R.systemUnits(w, sys);
 assert.equal(R.huntTarget(w, us, I, J)?.id, N.id, 'the weak one is under the shield');w.skyShields[sys].down = {t: 0, why: 'station', id: G0.id};assert.equal(R.huntTarget(w, us, I, J)?.id, M.id);delete w.skyShields[sys].down;
 // シージ takes the largest that it can fire at: not the greatest of all, under the shield, nor simply the one near by
 const q = settle(world([ship('imperial2', 'I')], [ship('gate', '門'), ship('recusant', 'M'), ship('munificent', 'N'), ship('recusant', 'O')], {sensors: false})), at = {I: [40000, 0, 0], M: [40000, -8500, 0], N: [42000, 0, -1000], O: [47000, 0, 3500]}, a = unit(q, 'I');q.sides.forEach(s => { s.ai = false; });a.info = R.withDoctrine(a.info, {roles: ['siege']});unit(q, 'M').p = {...unit(q, 'M').p, len: 5000};
 let aim = null;for (let i = 0; i < 40 && aim == null; i++) { for (const [n, p] of Object.entries(at)) { const u = unit(q, n);u.pos = p.slice();u.velocity = [0, 0, 0];if (n !== 'I') u.order = {type: 'hold', fire: false}; }R.step(q, .25);aim = a.firingAt; }
 assert.equal(q.units.get(aim)?.name, 'O');
});
test('a ship that would come down itself does so only through a mouth it fits', () => {
 const legs = {...plain(D.acclamator.p.landing)}, make = d => { const st = station({...RING, gate: {...RING.gate, d, rim: Array(48).fill(d / 2)}}), w = settle(world([ship('acclamator', 'A', {ground: force('republic', 6)})], [ship('gate', '門')], {st})), A = unit(w, 'A'), G0 = unit(w, '門');assert.ok(A.p.landing?.ok && legs.ok);
  A.landers = [];A.sys = w.groups.get(A.group).sys = w.siege.sys;R.orderGate(w, G0.id, 'open');const s = w.skyShields[w.siege.sys];for (const g of s.gates) { g.ok = true;g.open = 1; }return {w, A, g: w.groups.get(A.group)}; };
 const wide = make(900);assert.equal(R.skyShieldPasses(wide.w, wide.A.sys, {side: 0, kind: 'craft'}).ok, true);assert.equal(G.landingCheck(wide.w, wide.g.id).ok, true);const L = G.orderLanding(wide.w, wide.g.id, {live: true});assert.equal(L.ok, true, L.why);assert.ok(L.landing.b.sides[0].lift.craft.some(c => c.stand));
 const small = make(200), c = G.landingCheck(small.w, small.g.id);assert.ok(!c.ok && c.why !== 'shield', c.why);
});
// ---------- the ground station among the examples ----------
test('the station stays in the shield, is hit there, and its own missiles go out; before a battle too nothing goes through', () => {
 // pushed down, it comes back to its height, and is fired at all the same
 const hit = y => { const w = settle(world([ship('imperial2', 'I')], [ship('gate', '門')])), u = unit(w, '門'), I = unit(w, 'I');I.pos = [6000, -4500, 0];I.velocity = [0, 0, 0];u.pos = [0, y, 0];for (let i = 0; i < 40 && !u.dead; i++) R.step(w, 1);if (!u.dead) assert.equal(u.pos[1], -C.GATE.below);return u.dead || u.hull < u.p.hull || (u.shield ?? 1) < (u.p.shield ?? 1) || I.dmgDone > 0; };
 assert.ok(hit(-C.GATE.below));assert.ok(hit(-C.GATE.below - 280));
 const w = settle(world([ship('imperial2', 'I')], [ship('gate', '門')])), u = unit(w, '門'), I = unit(w, 'I');R.step(w, 1);I.order = {type: 'hold', fire: false};I.pos = [60000, 0, 0];
 const m = (id, from, pos, vel) => ({id, sys: u.sys, side: 1, from, target: I.id, n: 4, tt: 10, pos, vel, s: 2600, launchDir: [0, 1, 0], life: 60, traveled: 0, range: 1e6});w.missiles = [m('own', u.id, [0, -C.GATE.below - 60, 0], [0, 2600, 0]), m('other', 'x', [20000, -C.GATE.below - 60, 0], [0, 2600, 0])];R.step(w, 1);
 assert.deepEqual(w.missiles.filter(q => ['own', 'other'].includes(q.id)).map(q => q.id), ['own']);
 // no enemy there: a ship sent below stops at it all the same
 const p = settle(world([ship('munificent', '遠く')], [ship('gate', '門'), ship('munificent', 'M')], {siege: null})), M = unit(p, 'M'), far = unit(p, '遠く');far.sys = (M.sys + 1) % p.sector.systems.length;p.groups.get(far.group).sys = far.sys;R.orderGate(p, unit(p, '門').id, 'shut');
 for (let i = 0; i < 15; i++) R.step(p, 1);M.pos = [9000, -5000, 0];M.velocity = [0, -200, 0];for (let i = 0; i < 20; i++) { R.step(p, 1);assert.ok(M.pos[1] >= -C.GATE.below, `${M.pos[1]}`); }
});
test('the devices have generations as other parts have: a projector of the first takes more power, costs less and needs more hands, one with none is as before', () => {
 const make = g => { const s = plate([150]);device(s, 'planetProj', [900, 100, 300]);if (g) s.parts[s.parts.length - 1].techGen = g;return s; }, W = g => { const s = make(g);return gate(s).powerW; };
 assert.equal(W(1) / W(0), 1.35);assert.equal(W(4), W(0));assert.equal(W(0), C.GATE.planetW);const p = {k: 'planetProj', techGen: 1};assert.deepEqual([C.techGenK(p, 'cost'), C.techGenK(p, 'crew') === C.techGenK({...p, k: 'shield'}, 'crew')], [.6, true]);assert.deepEqual(plain(C.techGenUses({k: 'gateProj'})), {crew: true, power: true});
});
test('the rocks of an asteroid field lie on it or above it, a shoved one is held by it, and without a shield they stay where they were', () => {
 const make = (st, rocks = {where: 'all', density: 'dense'}) => R.createWorld({region: 'kuat', seed: 7, designs: [design('procursator'), st], rocks, siege: {attacker: 0, fort: 1}, sides: [{faction: 'empire', ai: false}, {faction: 'cis', ai: false}], fleets: [{ctgs: [{name: '甲', tgs: [{name: '甲群', ships: [ship('procursator', 'A')]}]}]}, {ctgs: [{name: '乙', tgs: [{name: '乙群', ships: [ship('gate', 'G')]}]}]}]});
 // put out with the ships: all of it above
 const w = make(station()), g = unit(w, 'G'), F = R.rocksOf(w, g.sys), wall = R.skyShieldWall(w, g.sys);assert.ok(F.left > 1000);assert.ok(wall);assert.ok(F.list.every(k => C.planetShieldGap(wall, k.pos) - k.r >= -1e-6));
 // one goes up among rocks that are there: those that reach through it are lifted onto it, the others stay where they were
 const v = make(station({...RING, cover: false})), n = unit(v, 'G').sys;assert.equal(R.skyShieldWall(v, n), null);v._rocks = new Map([[n, Rocks.field({rocks: [{pos: [20000, -4500, 0], r: 2000}, {pos: [0, -1000, 20000], r: 900}, {pos: [-20000, -8000, 0], r: 300}]})]]);
 assert.ok(R.skyShieldGround(v, n, 1, {id: 'x', name: '発生装置'}));{ const W = R.skyShieldWall(v, n), l = R.rocksOf(v, n).list, y = W.y;assert.deepEqual(plain(l[1].pos), [0, -1000, 20000]);/* 2026-12-28: onto the ball the shield is, some 30 m lower at 20 km than over the middle, and along its own way up */near(C.planetShieldGap(W, l[0].pos), 2000, 1e-3);near(C.planetShieldGap(W, l[2].pos), 300, 1e-3);[[20000, y + 2000, 0], null, [-20000, y + 300, 0]].forEach((p, i) => { if (p) assert.ok(C.len(C.sub(l[i].pos, p)) < 60); }); }
 // a rock lying on it, struck from behind and above: it is shoved on along the shield, and not through it
 settle(w);const a = unit(w, 'A'), h = C.hullHalf(a.p), k = Rocks.unit({id: 'x', r: 200, pos: [9000, wall.y + 200, 0]}).rock;w.rockOpt = {where: 'all', density: 'sparse'};w._rocks = new Map([[g.sys, Rocks.field({rocks: [{pos: k.pos, r: k.r}, {pos: [-40000, 0, 0], r: 2300}/* (a field looks for its rocks as low as its largest reaches) */]})]]);const one = R.rocksOf(w, g.sys).list[0];
 a.sys = g.sys;w.groups.get(a.group).sys = g.sys;a.manual = false;a.pos = [8900 - h[0], wall.y + 250 + h[1], 0]/* its lower fore edge, above the rock's middle and behind it */;a.velocity = [8, 0, 0];let least = Infinity, moved = false;const was = one.pos.slice();
 for (let i = 0; i < 12; i++) { R.tick(w, .25);least = Math.min(least, C.planetShieldGap(wall, one.pos) - one.r);moved ||= one.pos[0] > was[0] + .5; }
 assert.ok(moved, 'it was shoved');assert.ok(least >= -1e-6, String(least));
});
test('craft are held on it, and the mouth is where the design has it', () => {
 const w = settle(world([ship('venator', 'V', {air: [{craft: 'arc170', n: 12}]})], [ship('gate', '門')])), sys = w.siege.sys, V = unit(w, 'V');R.step(w, 1);
 const wall = R.skyShieldWall(w, sys), s = {id: 'sq', sys, side: 0, home: V.id, n: 3, state: 'out', pos: [30000, -6500, 0], vel: [0, -300, 0], ind: [{pos: [30000, -7000, 0], vel: [0, -300, 0]}]};w.squads.set('sq', s);R.skyShieldHold(w, sys, wall, []);
 for (const p of [s.pos, s.ind[0].pos]) { near(C.planetShieldGap(wall, p), 0, 1e-6);assert.ok(p[1] < -C.GATE.below && p[1] > -C.GATE.below - 120, '30 km off, the ball lies some 70 m lower'); }near(C.dot(s.vel, C.planetShieldUp(wall, s.pos)), 0, 1e-9);assert.ok(Math.hypot(...s.vel) < 3, 'what went into it is gone');
 const off = settle(world([ship('munificent', 'M')], [ship('gate', '門')], {st: station({...RING, gate: {...RING.gate, at: [300, 0, 120]}})})), u = unit(off, '門');u.yaw = Math.PI / 2;const g = R.skyShieldWall(off, u.sys).gates[0];near(g.x, -120, 1e-6);near(g.z, 300, 1e-6);
 // a mouth that looks aside, or no power for it: none
 for (const st of [{...RING, gate: {...RING.gate, ax: 0}}, {...RING, why: ['power']}]) { const z = settle(world([ship('munificent', 'M')], [ship('gate', '門')], {st: station(st)}));assert.equal(z.skyShields?.[z.siege.sys].gates.length ?? 0, 0); }
 // the attacker's own station puts up none over the planet he attacks: 2026-12-30 (expectation changed) it stands over the planet of his base
 const at = settle(world([ship('gate', '門')], [ship('munificent', 'M')]));assert.equal(at.skyShields[at.siege.sys], undefined);assert.equal(unit(at, '門').sys, at.sides[0].start);assert.deepEqual(Object.keys(at.skyShields), [String(at.sides[0].start)]);
});
test('without the power it is down', () => {
 const w = settle(world([ship('munificent', '遠く')], [ship('gate', '門')], {siege: null})), u = unit(w, '門');for (let i = 0; i < 3; i++) R.step(w, 1);assert.notEqual(R.skyShieldInfo(w, u.sys).state, 'down');
 for (let i = 0; i < 40; i++) { u.pw = {...u.pw, fixedFed: .3};R.skyShieldTick(w, .25); }assert.equal(R.skyShieldInfo(w, u.sys).state, 'down');
});
test('a small opening in a great station is found; what cannot work is said', () => {
 const big = plate([200, 200], {at: [9000, 100, 0], L: 20000});device(big, 'gateProj', [9130, 100, 0]);const g = gate(big).gate;near(g.d, 200, 8);assert.equal(g.ax, 1);
 const s = plate([200, 200]);s.shipClass = 'cruiser';for (const [k, c] of [['gateProj', [930, 100, 0]], ['planetProj', [1000, 100, 0]], ['gateControl', [700, 100, 0]]]) device(s, k, c);const S = C.computeStats(s);assert.ok(S.skyGate.why.includes('power'));assert.ok(S.warnings.some(w => w.code === 'sky-gate-power'));
});
test('the ground shield generator: an example of its own heading, its shield fed and cooled, and no gate', () => {
 const b = vm.runInContext('YardFleetData.blueprints', context).ground_shield_gate, raw = JSON.parse(require('node:zlib').gunzipSync(fs.readFileSync(path.join(root, b.url))));
 assert.deepEqual([b.listing.facility, b.listing.vehicle, b.listing.craft, b.listing.cls], [true, undefined, false, '地上施設']);assert.equal(D.ground_shield_gate, undefined, 'no fleet is offered it');assert.equal(b.ground, undefined);
 const s = C.deserialize(raw);C.remount(s, {keepFitPose: true});C.syncCompartments(s);const S = C.computeStats(s), g = S.skyGate;assert.deepEqual([S.cls.station, S.cls.ground], [true, true]);assert.deepEqual([s.name, g.cover, g.post, g.gate, g.why.length], ['地上シールド装置', true, false, null, 0]);assert.ok(!s.parts.some(p => ['gateProj', 'gateControl'].includes(p.k) || /門の|投射器・/.test(p.label || '')));/* 2026-12-30 (expectation changed; user「ゲートは出てこない」): was a gate 234.6 m wide over its dish */assert.ok(s.parts.some(p => p.form === 'dish'));
 assert.deepEqual(plain(S.warnings.filter(w => w.lv !== 'info').map(w => w.text.replace(/[\d.]+ 秒分.*/, ''))), ['レーザーガスは全砲の連続射撃 ']);/* 2026-12-28 (expectation changed; user「砲はただの蛇口のようなもの」, docs/full-power-guns-2026-12-27.md): was none; its eight small twins pour out the plant of the shield and empty its gas in about 5 s */const r = S.heat.presets.reactor;assert.ok(r.supplyW > r.drawW && r.drawW > g.powerW, `${r.supplyW} ${r.drawW}`);assert.ok(r.cap >= r.gen);
});
test('every new word has its English', () => {
 for (const k of ['ゲート投射器', '惑星シールド投射器', '通行管制室', 'パラボラ（皿）', '地上施設', 'ノズルはありません。ステーションとして軌道に留まります。', '門の口が上下に通っていません。シールドに届かないため門は開きません。', '地上施設に門はありません。ゲート投射器と通行管制室は働きません。門は軌道のステーションに付けてください。', '地上シールド装置', '甲：味方を通すため惑星シールドを下ろした', '甲：この戦場には惑星がないため、ステーションは出せません', '甲：乙の低軌道に配置', '惑星シールドを張れるのは「バトルステーション」と「地上施設」だけです。この種別では投射器は働きません。', '電力が足りず、惑星シールドと門を保てません。反応炉を増やしてください。', '展開中 · 門は作動中', 'シールドゲート 作動中', G.LANDING_WHY.shield, '甲：惑星シールドを展開（乙）', '甲：惑星シールドが消滅（乙の機能喪失）。降下と艦砲の道が開いた']) assert.doesNotMatch(T(k).replace(/[甲乙]/g, ''), /[ぁ-んァ-ヶ一-龠]/, k);
});
