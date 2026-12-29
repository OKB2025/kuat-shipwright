'use strict';
/* 2026-12-28 (user「惑星シールドゲートステーションも進んでる？」「パラボラ型の地上設置のシールドゲートステーションも作って」, 2026-12-27「ウォーカーのストームトルーパー部隊は強力な要塞などに守られた宇宙港インフラや惑星シールド発生装置、軌道砲を撃破する強襲部隊」; docs/shield-gate-2026-12-27.md):
   a siege of a planet with a shield generator on the ground. The attacker's vanguard storms its stronghold while the fleets fight; the shield falls with the generator or with a station that keeps it up, whichever is lost first. Without the generator a siege is what it was (siege-2026-12-26). */
const {test} = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
const root = path.resolve(process.env.KS_TEST_ROOT || path.join(__dirname, '..')), context = vm.createContext({console, structuredClone, performance, navigator: {language: 'en-US'}});
for (const f of ['data/reference.js', 'data/imperial2.js', 'data/fleet.js', 'js/core.js', 'js/lang-en.js', 'js/i18n.js']) vm.runInContext(fs.readFileSync(path.join(root, f), 'utf8'), context, {filename: f});
const {C, R, G, D, I} = vm.runInContext('({C:Core,R:Rts,G:Ground,D:YardFleetData.designs,I:globalThis.KSI18n})', context), plain = v => JSON.parse(JSON.stringify(v)), jp = /[぀-ヿ㐀-鿿]/;
const design = k => ({key: k, name: k, faction: D[k].faction, p: C.emptyDesignProfile(C.referenceSpeedProfile(D[k].p, k)), info: D[k].info}), WLC = require('./helpers/test-lander.cjs')(R)/* 2026-12-29 the game's Walker Landing Craft is gone; the tests keep its figures */, GEN = R.SIEGE.generator.id;
// A station with the devices of a gate; cover: it keeps a shield up too.
const station = (cover = true) => { const d = design('procursator');return {...d, key: 'gate', name: 'gate', p: {...d.p, maxSpeed: 0, accel: 0, cls: {...d.p.cls, station: true}, skyGate: {gate: {at: [0, 0, 0], ax: 1, d: 200, rim: Array(C.GATE.rays).fill(100), n: 4}, cover, post: true, powerW: 1.1e24, why: []}, modules: [...d.p.modules, ...['gate', 'skyshield', 'gatepost'].map(k => ({k, name: k, w: 0, hits: 9, size: 1}))]}}; };
function force(n) { const r = R.makeRegiment('empire', '第1連隊');r.battalions = r.battalions.map(b => ({...b, companies: b.companies.filter(() => n-- > 0)})).filter(b => b.companies.length);return [r]; }
const ship = (key, name, o = {}) => ({design: key, name, air: o.air || [], ground: o.ground || [], troops: 0, landers: []}), troopShip = name => ship('procursator', name, {ground: force(8), air: [{craft: WLC, n: 4}]});
function world(more = [], {siege = {}, st, attacker = 0, ...o} = {}) {
 const fleet = (l, n) => ({ctgs: [{name: n, tgs: [{name: n + '群', ships: l}]}]}), come = [troopShip('P')], hold = [ship('munificent', 'M'), ...more], keys = new Set([...come, ...hold].map(s => s.design)), f = ['empire', o.foe || 'cis'], l = [fleet(come, '甲'), fleet(hold, '乙')];if (attacker) { f.reverse();l.reverse(); }
 const w = R.createWorld({region: 'kuat', seed: 7, designs: [...keys].map(k => k === 'gate' ? st || station() : design(k)), siege: {attacker, fort: 1, shield: true, ...siege}, sides: f.map(faction => ({faction, ai: !!o.ai})), fleets: l});for (const u of w.units.values()) delete u.warp;return w;
}
const unit = (w, n) => [...w.units.values()].find(u => u.name === n), said = (w, re) => w.events.some(e => re.test(e.text)), info = w => R.skyShieldInfo(w, w.siege.sys), can = w => G.landingCheck(w, unit(w, 'P').group);
// The fleet battle's clock without the fleets: the landings and the result.
function run(w, seconds, dt = 2) { for (let t = 0; t < seconds && !w.result; t += dt) { w.time += dt;R.groundHooks.landing(w, dt);R.checkResult(w);if (w.result) R.groundHooks.landing(w, Infinity); } }
const begin = w => { run(w, R.SIEGE.van.first + 2);return w.siege.van.landing; };

test('a scenario keeps the generator of its siege, and says nothing of it where there is none', () => {
 const n = v => plain(R.normalizeSiege(v));assert.deepEqual(n({attacker: 0, shield: 1}), {attacker: 0, sys: null, fort: 2, shield: true});assert.deepEqual(n({attacker: 0, shield: null}), {attacker: 0, sys: null, fort: 2});
 const one = R.normalizeScenario({name: 'x', sides: [{}, {}], siege: {attacker: 1, shield: true}});assert.equal(plain(R.scenarioFromJSON(R.scenarioJSON(one)).siege).shield, true);
 const w = world([], {siege: {shield: false}});assert.equal(w.skyShields, undefined);assert.equal('van' in w.siege, false);assert.equal('van' in R.siegeInfo(w), false);assert.ok(can(w).ok);
});

test('the shield is up from the beginning, with the mouth of the dish; the vanguard comes to the generator, and its fall opens the way down', () => {
 const w = world(), Z = w.siege, s = info(w);assert.deepEqual([s.state, s.side, plain(s.sources), s.gates.map(g => [g.unit, g.d, g.open])].map(plain), ['up', 1, [{id: GEN, kind: 'ground', name: '惑星シールド発生装置', alive: true}], [[GEN, 234.6, 0]]]);
 assert.equal(can(w).why, 'shield');assert.equal(Z.van.landing, null);assert.equal(plain(R.siegeInfo(w).van).wait, R.SIEGE.van.first);
 const L = begin(w), b = L.b;assert.ok(L && L.van && w.landings.includes(L) && Z.landing === null);assert.deepEqual([b.mission, b.goal.kind, b.goal.site, L.att, L.own], ['stronghold', 'raze', 'shield', 0, 0]);
 assert.deepEqual(plain(b.sides.map(q => [q.role, q.ai, q.assist, q.faction])), [['attack', false, true, 'empire'], ['defend', false, true, 'cis']]);assert.ok(b.units.some(u => u.key === 'atat' && u.side === 0), 'the walkers storm it');assert.ok(said(w, /先遣隊が惑星シールド発生装置への攻撃を開始/));
 assert.equal(can(w).why, 'shield', 'the fight for it keeps nobody from landing, the shield does');assert.equal(G.landingAt(w, Z.sys), L);
 for (const u of b.units) if (u.key === 'keep') u.n = 0;G.step(b, 2);const site = b.units.find(u => u.key === 'site');assert.equal(site.sealed, false);site.n = 0;run(w, 6);
 assert.ok(L.done && b.result.winner === 0 && Z.van.won && Z.van.landing === null, b.result?.reason);assert.equal(info(w).state, 'down');assert.equal(w.skyShields[Z.sys].down.why, 'ground');assert.ok(said(w, /惑星シールドが消滅（惑星シールド発生装置の破壊）/));
 assert.deepEqual([Z.state, w.sector.systems[Z.sys].held, w.result], ['open', 1, null], 'the planet itself is still to be taken');const c = can(w);assert.ok(c.ok, c.why);const r = G.orderLanding(w, unit(w, 'P').group);assert.ok(r.ok && Z.landing === r.landing && !r.landing.van);assert.equal(G.landingAt(w, Z.sys), r.landing);
 run(w, 700);assert.equal(Z.van.tries, 1, 'nobody attacks it again');
});

test('a station that keeps the shield up too: whichever is lost first opens the way, and the vanguard stops there', () => {
 const w = world([ship('gate', '門')]), Z = w.siege, L = begin(w);assert.deepEqual(plain(info(w).sources.map(q => q.kind)).sort(), ['ground', 'station']);assert.equal(info(w).gates.length, 2);const W = R.skyShieldWall(w, Z.sys);assert.ok(Math.hypot(W.gates[0].x - W.gates[1].x, W.gates[0].z - W.gates[1].z) > 5000, 'the two mouths lie apart');
 assert.ok(R.skyShieldLose(w, Z.sys, unit(w, '門').id));run(w, 4);assert.ok(L.done);assert.deepEqual([L.b.result.winner, L.b.result.reason, Z.van.landing, Z.van.won], [0, 'opened', null, true]);assert.ok(can(w).ok);run(w, 700);assert.equal(Z.van.tries, 1);
 // a station with a gate alone gives it to the generator's shield
 const g = world([ship('gate', '門')], {st: station(false)});assert.deepEqual([info(g).sources.length, info(g).gates.length], [2, 2]);
});

test('thrown back, the vanguard comes once more against what is left; beaten twice with no other way, the planet is held', () => {
 const w = world(), Z = w.siege, L = begin(w), was = L.b.units.filter(u => u.side === 1), one = was.filter(u => u.key === 'battery')[0], keep = was.find(u => u.key === 'keep');one.n = 0;keep.hp -= 500;const hp = keep.hp;assert.ok(G.withdraw(L.b, 0));run(w, 4);
 assert.ok(L.done && !Z.van.won && !Z.van.lost && info(w).state === 'up');assert.equal(w.result, null);assert.ok(R.siegeInfo(w).van.wait > 200);run(w, R.SIEGE.van.rest + 4);const M = Z.van.landing, now = M.b.units.filter(u => u.side === 1), of = (l, k) => l.filter(u => u.key === k).length;assert.equal(Z.van.tries, 2);
 assert.deepEqual([of(now, 'site'), of(now, 'keep'), of(now, 'battery')], [1, 1, of(was, 'battery') - 1]);const k2 = now.find(u => u.key === 'keep');assert.ok(k2.hp <= hp);assert.equal(k2.prof.weapons.length, keep.prof.weapons.length, 'its guns are there');assert.ok(now.find(u => u.key === 'site').sealed);
 assert.ok(G.withdraw(M.b, 0));run(w, 4);assert.deepEqual([Z.van.lost, w.result?.winner, w.result?.reason], [true, 1, 'sealed']);assert.ok(said(w, /惑星シールドを破れなかった/));assert.ok(R.SIEGE_REASONS.sealed);
 // with a station up there the fleet can still break it
 const v = world([ship('gate', '門')]);for (let i = 0; i < 2; i++) { const L = i ? (run(v, R.SIEGE.van.rest + 4), v.siege.van.landing) : begin(v);assert.ok(G.withdraw(L.b, 0));run(v, 4); }assert.equal(v.siege.van.lost, true);assert.equal(v.result, null);assert.equal(info(v).state, 'up');
 R.skyShieldLose(v, v.siege.sys, unit(v, '門').id);run(v, 4);assert.equal(v.result, null);assert.ok(can(v).ok);
});

test('the player defends as side 0, the computer attacks; the end of the fleet battle ends it; the same seed fights the same', () => {
 const w = world([], {attacker: 1, ai: true}), L = begin(w);assert.deepEqual([L.att, L.own, L.side], [1, 0, 1]);assert.deepEqual(plain(L.b.sides.map(s => s.role)), ['defend', 'attack']);assert.equal(R.siegeInfo(w).own, 'defend');
 w.siege.timeLimit = w.time;run(w, 4);assert.equal(w.result.reason, 'held');assert.ok(L.done && L.b.result.winner === 0);assert.equal(info(w).state, 'up');
 const one = () => { const w = world([], {ai: true}), L = begin(w);run(w, 300);return JSON.stringify([G.summary(L.b), w.siege.van.tries, w.siege.van.won]); };assert.equal(one(), one());
 assert.ok(world([], {foe: 'republic'}).skyShields);const rep = G.clashConfig('republic', 'empire', {mission: 'stronghold', site: 'shield', mass: [3, null]}), alone = G.clashConfig('republic', 'empire', {mission: 'stronghold', site: 'shield'}), men = q => q.sides[0].forces.reduce((n, f) => n + (f.troops || 0), 0);assert.ok(men(rep) > men(alone) * 2.9);
});

test('every sentence of it reads in English', () => {
 const w = world(), L = begin(w);G.withdraw(L.b, 0);run(w, R.SIEGE.van.rest + 8);G.withdraw(w.siege.van.landing.b, 0);run(w, 4);const v = world([ship('gate', '門')]);begin(v);R.skyShieldLose(v, v.siege.sys, GEN);run(v, 4);
 I.setLanguage?.('en');const T = s => I.t(s);for (const e of [...w.events, ...v.events]) if (/先遣隊|シールド/.test(e.text)) assert.doesNotMatch(T(e.text).replace(/門|甲|乙/g, ''), jp, e.text);for (const s of [R.SIEGE_REASONS.sealed, G.REASONS.opened]) assert.doesNotMatch(T(s), jp, s);
});
