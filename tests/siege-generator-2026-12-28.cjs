'use strict';
/* 2026-12-28 (user「先遣隊が生成される仕組みをやめて実際に降下するところから始めるように。シールドが貼られてる惑星は攻撃して破るしかない」, of three strengths「標準」; docs/planet-assault-2026-12-28.md): a siege of a planet with a shield generator on the ground. Nobody is down there when it begins. The fleet
   shoots the shield through, troops come down from the ships before it is up again, and when they have destroyed the generator it does not come back. A station that keeps it up can still be broken, an open gate still be gone through. Without the generator a siege is what it was (siege-2026-12-26). */
const {test} = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), onPost = require('./helpers/on-post.cjs'), vm = require('node:vm');
const root = path.resolve(process.env.KS_TEST_ROOT || path.join(__dirname, '..')), context = vm.createContext({console, structuredClone, performance, navigator: {language: 'en-US'}});
for (const f of ['data/reference.js', 'data/imperial2.js', 'data/fleet.js', 'js/core.js', 'js/lang-en.js', 'js/i18n.js']) vm.runInContext(fs.readFileSync(path.join(root, f), 'utf8'), context, {filename: f});
const {C, R, G, D, I} = vm.runInContext('({C:Core,R:Rts,G:Ground,D:YardFleetData.designs,I:globalThis.KSI18n})', context), plain = v => JSON.parse(JSON.stringify(v)), jp = /[぀-ヿ㐀-鿿]/;
const design = k => ({key: k, name: k, faction: D[k].faction, p: C.emptyDesignProfile(C.referenceSpeedProfile(D[k].p, k)), info: D[k].info}), WLC = require('./helpers/test-lander.cjs')(R)/* 2026-12-29 the game's Walker Landing Craft is gone; the tests keep its figures */, GEN = R.SIEGE.generator, near = (a, b, d) => assert.ok(Math.abs(a - b) <= d, `${a} is not within ${d} of ${b}`);
// A station with the devices of a gate; cover: it keeps a shield up too.
const station = (cover = true) => { const d = design('procursator');return {...d, key: 'gate', name: 'gate', p: {...d.p, maxSpeed: 0, accel: 0, cls: {...d.p.cls, station: true}, skyGate: {gate: {at: [0, 0, 0], ax: 1, d: 200, rim: Array(C.GATE.rays).fill(100), n: 4}, cover, post: true, powerW: 1.1e24, why: []}, modules: [...d.p.modules, ...['gate', 'skyshield', 'gatepost'].map(k => ({k, name: k, w: 0, hits: 9, size: 1}))]}}; };
function force(n, from = R.STORM_REGIMENT ? {...R.STORM_REGIMENT} : null) { const r = R.makeRegiment('empire', '第1連隊', from);r.battalions = r.battalions.map(b => ({...b, companies: b.companies.filter(() => n-- > 0)})).filter(b => b.companies.length);return [r]; }
const ship = (key, name, o = {}) => ({design: key, name, air: o.air || [], ground: o.ground || [], troops: 0, landers: []}), troopShip = name => ship('procursator', name, {ground: force(8), air: [{craft: WLC, n: 4}]});
function world(more = [], {siege = {}, st, attacker = 0, come: list, ...o} = {}) {
 const fleet = (l, n) => ({ctgs: [{name: n, tgs: [{name: n + '群', ships: l}]}]}), come = list || [troopShip('P')], hold = [ship('munificent', 'M'), ...more], keys = new Set([...come, ...hold].map(s => s.design)), f = ['empire', o.foe || 'cis'], l = [fleet(come, '甲'), fleet(hold, '乙')];if (attacker) { f.reverse();l.reverse(); }
 const w = R.createWorld({region: 'kuat', seed: 7, designs: [...keys].map(k => k === 'gate' ? st || station() : design(k)), siege: {attacker, fort: 1, shield: true, ...siege}, sides: f.map(faction => ({faction, ai: !!o.ai})), fleets: l});for (const u of w.units.values()) delete u.warp;return w;
}
const unit = (w, n) => [...w.units.values()].find(u => u.name === n), said = (w, re) => w.events.some(e => re.test(e.text)), info = w => R.skyShieldInfo(w, w.siege.sys), can = (w, goal) => G.landingCheck(w, unit(w, 'P').group, goal), strike = (w, tt) => R.skyShieldStrike(w, w.siege.sys, tt);
// The fleet battle's clock without the fleets: the shield, the landings and the result.
function run(w, seconds, dt = 2) { for (let t = 0; t < seconds && !w.result; t += dt) { w.time += dt;onPost(w);R.skyShieldTick(w, dt);R.groundHooks.landing(w, dt);R.checkResult(w);if (w.result) R.groundHooks.landing(w, Infinity); } }
// All the fire it takes to break a whole one, a second at a time.
function breakIt(w, step = GEN.cap / 100) { let n = 0;while (!strike(w, step)) if (++n > 5000) assert.fail('it does not break');return (n + 1) * step; }

test('a scenario keeps the generator of its siege, and says nothing of it where there is none', () => {
 const n = v => plain(R.normalizeSiege(v));assert.deepEqual(n({attacker: 0, shield: 1}), {attacker: 0, sys: null, fort: 2, shield: true});assert.deepEqual(n({attacker: 0, shield: null}), {attacker: 0, sys: null, fort: 2});
 const one = R.normalizeScenario({name: 'x', sides: [{}, {}], siege: {attacker: 1, shield: true}});assert.equal(plain(R.scenarioFromJSON(R.scenarioJSON(one)).siege).shield, true);
 const w = world([], {siege: {shield: false}});assert.equal(w.skyShields, undefined);assert.equal('gen' in w.siege, false);assert.equal('gen' in R.siegeInfo(w), false);assert.ok(can(w).ok);assert.equal(can(w, 'shield').why, 'gen');
});

test('the shield is up from the beginning, and nobody is under it: no battle begins by itself', () => {
 const w = world(), s = info(w);assert.deepEqual([s.state, s.side, plain(s.sources), s.gates].map(plain), ['up', 1, [{id: GEN.id, kind: 'ground', name: '惑星シールド発生装置', alive: true}], []]);/* 2026-12-30 (expectation changed; user「ゲートは出てこない」): was the gate over its dish */assert.deepEqual([s.cap, s.tt], [50000, 50000]);
 assert.equal(can(w).why, 'shield');assert.equal(can(w, 'shield').why, 'shield');run(w, 1200);assert.equal((w.landings || []).length, 0);assert.equal(w.result, null);assert.deepEqual(plain(R.siegeInfo(w).gen), {alive: true, landing: false});assert.equal(w.siege.tries, 0);
});

test('fire on it: most is turned away while it is whole, it breaks when it is empty, and is up again when its plant has filled it', () => {
 const w = world(), s = w.skyShields[w.siege.sys], K = C.SHIELD_MODEL;assert.equal(strike(w, 1), false);near(s.cap - s.tt, (1 - K.deflectMax) * K.debit, 1e-5);strike(w, 999);
 run(w, 20);near(s.cap - s.tt, 1000 * (1 - K.deflectMax) * K.debit, .1);run(w, 14);assert.ok(s.tt === s.cap, 'left alone it recovers');
 const all = breakIt(w);near(all / GEN.cap, Math.log(1 / (1 - K.deflectMax)) / K.deflectMax / K.debit, .15);assert.equal(info(w).state, 'broken');assert.ok(said(w, /惑星シールドを砲撃で破った/));assert.equal(R.skyShieldWall(w, w.siege.sys), null);assert.equal(strike(w, 1e6), false);
 assert.ok(R.skyShieldPasses(w, w.siege.sys, {side: 0, kind: 'shot'}).ok);const back = info(w).back;near(back, 50000 / 86, 1);run(w, back - 10);assert.equal(info(w).state, 'broken');run(w, 14);assert.deepEqual([info(w).state, info(w).tt], ['up', 50000]);assert.ok(said(w, /張り直された/));assert.equal(can(w).why, 'shield');
});

test('a ship stays on the side of the shield it is on when it comes back', () => {
 const w = world(), a = unit(w, 'P'), b = unit(w, 'M'), y = R.skyShieldWall(w, w.siege.sys).y;b.sys = w.siege.sys;breakIt(w);b.pos = [b.pos[0], y - 3000, b.pos[2]];run(w, 590);assert.equal(info(w).state, 'up');R.skyShieldHold(w, w.siege.sys, R.skyShieldWall(w, w.siege.sys), [a, b]);assert.equal(b.pos[1], y - 3000);assert.deepEqual([a.skySide, b.skySide], [1, -1]);
});

test('through the broken shield troops come down from the ships to the generator; with it gone the shield does not come back, and the fortress is next', () => {
 const w = world(), Z = w.siege;breakIt(w);const c = can(w, 'shield');assert.ok(c.ok, c.why);const r = G.orderLanding(w, unit(w, 'P').group, {goal: 'shield'}), L = r.landing, b = L.b;assert.ok(r.ok && L.gen && Z.landing === L);
 assert.deepEqual([b.mission, b.goal.kind, b.goal.site, L.att, L.own, b.support.side, b.sides[0].mass], ['stronghold', 'raze', 'shield', 0, 0, 0, true]);assert.deepEqual(plain(b.sides.map(q => [q.role, q.ai, q.assist, q.faction])), [['attack', false, true, 'empire'], ['defend', false, true, 'cis']]);
 assert.ok(b.units.filter(u => u.side === 0).every(u => u.n === 0 && u.src?.tag === unit(w, 'P').id), 'all are aboard as it begins, and of the ship');assert.ok(b.sides[0].lift.craft.length > 0);assert.equal(b.units.filter(u => u.key === 'site' && u.sealed).length, 1);
 assert.deepEqual(plain(R.siegeInfo(w).gen), {alive: true, landing: true});run(w, 420);assert.ok(b.units.some(u => u.side === 0 && u.n > 0), 'they have come down');
 for (const u of b.units) if (u.key === 'keep') u.n = 0;G.step(b, 2);const site = b.units.find(u => u.key === 'site');assert.equal(site.sealed, false);site.n = 0;run(w, 6);
 assert.ok(L.done && b.result.winner === 0 && Z.landing === null, b.result?.reason);assert.deepEqual([info(w).state, w.skyShields[Z.sys].down.why, Z.gen.alive, Z.state, w.sector.systems[Z.sys].held, w.result], ['down', 'ground', false, 'open', 1, null]);assert.ok(said(w, /惑星シールド発生装置：揚陸部隊が破壊した/));
 run(w, 900);assert.equal(info(w).state, 'down');assert.equal(can(w, 'shield').why, 'gen');const f = G.orderLanding(w, unit(w, 'P').group);assert.ok(f.ok && !f.landing.gen && Z.landing === f.landing);assert.notEqual(f.landing.b.seed, b.seed, 'another place of the planet');
});

test('the ships’ guns keep down what lies open about the stronghold, and nothing of it under the shield of its fortress; the troops set out together', () => {
 const w = world([], {come: [troopShip('P'), ship('imperial2', 'I')]}), Z = w.siege;unit(w, 'M').sys = null;breakIt(w);const L = G.orderLanding(w, unit(w, 'P').group, {goal: 'shield'}).landing, b = L.b, at = b.map.objectives[b.goal.obj].pos, far = u => Math.hypot(u.pos[0] - at[0], u.pos[1] - at[1]), foes = b.units.filter(u => u.side === 1), hp = new Map(foes.filter(u => u.key === 'keep' || u.key === 'site').map(u => [u, u.hp]));
 assert.ok(G.skyThere(b.support) > 0/* 2026-12-28 they are on their way to their places first */ && b.sides[0].hold > 0);/* 2026-12-28 expectation changed (user「実際にそこに射撃して」, docs/orbital-bombardment-2026-12-28.md): what lies open is gone after a minute and a half now, for the shots come down where the guns are laid; was 150 s */run(w, 60);assert.ok(b.units.filter(u => u.side === 0).every(u => !u.n), 'nobody is down yet');for (const [u, was] of hp) assert.equal(u.hp, was, u.key + ' stands under the shield of the fortress');
 assert.ok(b.shells !== undefined, 'the guns have fired');assert.ok(G.bombard(b, 0, at));run(w, 60);for (const [u, was] of hp) if (u.key === 'keep') assert.ok(u.hp === was || b.units.some(q => q.side === 0 && q.n > 0), 'told to, they do no more');
});
test('the strongest shots beside it do not reach into the shield of the fortress either; the landing is not held back past the return of the planet’s', () => {
 const w = world([], {come: [troopShip('P'), ship('imperial2', 'I')]});unit(w, 'M').sys = null;breakIt(w);const b = G.orderLanding(w, unit(w, 'P').group, {goal: 'shield'}).landing.b, at = b.map.objectives[b.goal.obj].pos, inside = b.units.filter(u => u.side === 1 && u.n > 0 && Math.hypot(u.pos[0] - at[0], u.pos[1] - at[1]) < b.ward - 60).map(u => [u, u.n]);assert.ok(inside.length > 3);
 assert.ok(G.setYield(b, 0, 2));const y = at[1] > b.ward + 60 ? at[1] - b.ward - 40 : at[1] + b.ward + 40;assert.ok(G.bombard(b, 0, [at[0], y]));run(w, 56);assert.ok(b.fx.length || b.shells);for (const [u, n] of inside) if (!u.moving) assert.equal(u.n, n, u.key);
 assert.ok(b.support.back > 400 && b.support.back < 600, String(b.support.back));while (G.holdLanding(b, 0));assert.ok(b.sides[0].hold <= b.time + b.support.back - G.SUPPORT.shutS + 1);
});
test('on real land the troops wait for each other where they come down, and set out together', () => {
 const flat = {planet: {kind: 2, radius: 6e6}, at: (x, y) => [8 * Math.sin(x / 700) * Math.cos(y / 900), null]}, w = world([], {come: [troopShip('P'), ship('imperial2', 'I')]});unit(w, 'M').sys = null;breakIt(w);const L = G.orderLanding(w, unit(w, 'P').group, {goal: 'shield', land: flat, kind: 2}).landing, b = L.b, sd = b.sides[0];assert.equal(b.map.land, true);
 let off = null, first = null;for (let t = 0; t < 1600 && off == null && !L.done; t += 2) { run(w, 2);const n = b.units.filter(u => u.side === 0 && u.n > 0).length;if (n && first == null) first = b.time;if (sd.off) off = {t: b.time, n}; }
 assert.ok(off && first != null, 'they set out');assert.ok(off.t - first > 20 && off.n > 2, JSON.stringify([first, off]));assert.ok(off.t <= sd.hold + 902);
});
test('a landing that nobody has come down from is called off when the shield is up again; the next can be ordered', () => {
 const w = world(), Z = w.siege;for (const g of w.skyShields[Z.sys].gates) g.want = 'shut';unit(w, 'M').sys = null;/* 2026-12-28 P goes to its place over the field, and M would be too near there for it to fire */breakIt(w);run(w, 580);/* 2026-12-28 570 and 40 before (docs/one-space-2026-12-28.md): the craft leave their ship sooner now, for they fly all the way; those on their way under the shield go on */const L = G.orderLanding(w, unit(w, 'P').group, {goal: 'shield'}).landing;run(w, 30);assert.equal(info(w).state, 'up');assert.ok(L.done && Z.landing === null, L.b.result?.reason);assert.equal(L.b.result.sides[0].troopsLost, 0);breakIt(w);assert.ok(can(w, 'shield').ok);
});
test('ion bolts wear it as they wear a ship’s field, and one great shot takes as much as many small ones', () => {
 const s = C.planetShieldNew({side: 0, sources: [{id: 'a', kind: 'ground'}]}), full = () => { Object.assign(s, {cap: 5e4, tt: 5e4});delete s.broken; };full();C.planetShieldStrike(s, 0, 0, 1000);near(s.tt, 5e4 - 1000 * C.SHIELD_MODEL.ionShieldCost, 1e-6);
 const after = n => { full();for (let i = 0; i < n; i++) C.planetShieldStrike(s, 3e5 / n);return s.tt; };near(after(1), after(3000), 1e-3);full();assert.equal(C.planetShieldStrike(s, C.planetShieldNeed(5e4) * .999), false);full();assert.equal(C.planetShieldStrike(s, C.planetShieldNeed(5e4) * 1.001), true);
});
test('the shield comes back over a fight for the generator: those that are down go on, nobody follows; thrown back, its garrison stays as weak as it was', () => {
 const w = world(), Z = w.siege;breakIt(w);const L = G.orderLanding(w, unit(w, 'P').group, {goal: 'shield'}).landing, was = L.b.units.filter(u => u.side === 1);run(w, 590);assert.equal(info(w).state, 'up');if (!L.done) { assert.ok(L.b.sides[0].away?.has(unit(w, 'P').id));const one = was.find(u => u.key === 'battery' && u.n > 0);if (one) one.n = 0;assert.ok(G.withdraw(L.b, 0)); }run(w, 4);
 assert.ok(L.done);assert.deepEqual([Z.gen.alive, w.result], [true, null]);breakIt(w);const c = can(w, 'shield');if (c.ok) { const M = G.orderLanding(w, unit(w, 'P').group, {goal: 'shield'}).landing, of = l => l.filter(u => u.key === 'battery').length;assert.equal(of(M.b.units.filter(u => u.side === 1)), of(L.b.units.filter(u => u.side === 1 && u.n > 0)));assert.ok(of(M.b.units) < 4); }
});

test('a station that keeps the shield up too: it adds what it has, and the shield falls for good with it', () => {
 const w = world([ship('gate', '門')]), Z = w.siege;assert.deepEqual(plain(info(w).sources.map(q => q.kind)).sort(), ['ground', 'station']);assert.deepEqual(plain(info(w).gates.map(g => g.unit)), [unit(w, '門').id], 'the gate is the station’s');/* 2026-12-30 (expectation changed): was 2, one of them over the dish */assert.ok(info(w).cap > 50000);
 breakIt(w);const L = G.orderLanding(w, unit(w, 'P').group, {goal: 'shield'}).landing;assert.ok(R.skyShieldLose(w, Z.sys, unit(w, '門').id));run(w, 4);assert.ok(L.done);assert.deepEqual([L.b.result.winner, L.b.result.reason, Z.gen.alive, info(w).state], [0, 'opened', true, 'down']);assert.equal(can(w, 'shield').why, 'gen');assert.ok(can(w).ok);
 // a station with a gate alone gives it to the generator's shield
 const g = world([ship('gate', '門')], {st: station(false)});assert.deepEqual([info(g).sources.length, info(g).gates.length], [2, 1]);
});

test('the fleet fires on it with its own guns, as ordered: hold (the beginning), auto, on', () => {
 const w = world([], {come: [ship('imperial2', 'I')]}), Z = w.siege, u = unit(w, 'I'), s = w.skyShields[Z.sys], tick = (n, dt = .25) => { for (let i = 0; i < n; i++) R.tick(w, dt); };unit(w, 'M').sys = null;tick(8);assert.equal(s.tt, s.cap);assert.equal(u.firingAt ?? null, null);
 assert.equal(R.orderSky(w, Z.sys, 1, 'on'), false, 'not on one’s own');assert.equal(R.orderSky(w, Z.sys, 0, 'all'), false);assert.ok(R.orderSky(w, Z.sys, 0, 'auto'));tick(4);const gas = u.laserGas;tick(36);assert.equal(u.firingAt, 'sky:' + Z.sys);assert.ok(s.taken > 0 && s.tt < s.cap);assert.ok(u.laserGas < gas, 'its gas goes');assert.ok(u.lastShot?.at && s.hits.length > 0);
 const rate = s.taken / 10;assert.ok(rate > 300 && rate < D.imperial2.p.gunRateBest * 4, `${rate} TT/s`);R.orderSky(w, Z.sys, 0, 'hold');tick(4);const was = s.taken;tick(8);assert.equal(s.taken, was);
});

test('stormtroopers go for the generator, and the Army stays aboard for the planet', () => {
 const army = R.makeRegiment('empire', '陸軍第1連隊'), both = [...force(8), army], w = world([], {come: [ship('procursator', 'P', {ground: both, air: [{craft: WLC, n: 4}]})]});breakIt(w);const gen = can(w, 'shield'), all = can(w);assert.ok(gen.ok && all.ok);assert.ok(gen.troops < all.troops, `${gen.troops} of ${all.troops}`);
 const L = G.orderLanding(w, unit(w, 'P').group, {goal: 'shield'}).landing;assert.ok([...L.b.units.filter(u => u.side === 0), ...L.b.sides[0].stranded].every(u => (u.src?.ri ?? u.line?.[0]?.src?.ri ?? u.wait?.[0]?.src?.ri ?? 0) === 0));
});

test('the computer attacks: it shoots the shield through when it can land, and goes for the generator first; the same seed fights the same', () => {
 const w = world([], {attacker: 1, ai: true}), Z = w.siege;R.groundHooks.siege(w);assert.equal(info(w).fire[1], undefined, 'not before it has arrived');w.time = 700;unit(w, 'M').sys = null;R.groundHooks.siege(w);assert.equal(info(w).fire[1], 'auto');assert.equal(Z.landing, null);breakIt(w);R.groundHooks.siege(w);const L = Z.landing;assert.ok(L?.gen);assert.deepEqual([L.att, L.own, L.side], [1, 0, 1]);assert.deepEqual(plain(L.b.sides.map(s => s.role)), ['defend', 'attack']);assert.equal(R.siegeInfo(w).own, 'defend');
 w.siege.timeLimit = w.time;run(w, 4);assert.equal(w.result.reason, 'held');assert.ok(L.done && L.b.result.winner === 0);
 const one = () => { const w = world([], {ai: true});w.time = 700;unit(w, 'M').sys = null;breakIt(w);R.groundHooks.siege(w);run(w, 300);return JSON.stringify([G.summary(w.siege.landing.b), w.siege.tries]); };assert.equal(one(), one());
});

test('all of it is said in English too', () => {
 const w = world(), t = I?.t || (x => x);breakIt(w);G.orderLanding(w, unit(w, 'P').group, {goal: 'shield'});run(w, 600);for (const e of w.events) { const s = t(e.text);assert.ok(!jp.test(s.replace(/甲群|乙群|第1連隊/g, '')), s); }for (const k of ['gen', 'shield']) assert.ok(!jp.test(t(G.LANDING_WHY[k])), k);
});

// 2026-12-28 (docs/planet-biomes-2026-12-28.md) The battle for the generator is fought on the planet's own land, by chance or at the place that was chosen, as the landing is.
test('the generator stands on the planet\'s own land', () => {
 const w = world(), sys = w.siege.sys;breakIt(w);const L = G.orderLanding(w, unit(w, 'P').group, {goal: 'shield'}).landing, seed = ((w.seed || 1) * 131 + sys * 17 + 7) >>> 0, at = G.groundOf(w, sys, seed).where;assert.ok(at.biome);assert.deepEqual([L.b.planet.biome, L.b.planet.lie], [at.biome, at.lie]);
 const v = world(), n = [0, .2, 1];breakIt(v);const M = G.orderLanding(v, unit(v, 'P').group, {goal: 'shield', place: n}).landing, to = G.groundOf(v, sys, seed, n).where;assert.deepEqual([M.b.planet.biome, M.b.planet.place], [to.biome, to.place]);assert.ok(M.b.ward);
});
