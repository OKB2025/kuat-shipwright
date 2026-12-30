'use strict';
/* 2026-12-28 (user「またターボレーザーで対地軌道爆撃が出来るように」; docs/orbital-bombardment-2026-12-28.md): the ships over a landing fire with the power they are told to, as far as their guns' own bolts go; the harm and the distance kept from one's own men grow by the cube root of it; the landing can be held back while they fire. */
const {test} = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
const root = path.resolve(process.env.KS_TEST_ROOT || path.join(__dirname, '..')), context = vm.createContext({console, structuredClone, performance, navigator: {language: 'en-US'}});
for (const f of ['data/reference.js', 'data/imperial2.js', 'data/fleet.js', 'js/core.js', 'js/lang-en.js', 'js/i18n.js']) vm.runInContext(fs.readFileSync(path.join(root, f), 'utf8'), context, {filename: f});
const {C, R, G, D, I} = vm.runInContext('({C:Core,R:Rts,G:Ground,D:YardFleetData.designs,I:globalThis.KSI18n})', context), jp = /[぀-ヿ㐀-鿿]/, S = G.SUPPORT, BARGE = require('./helpers/test-lander.cjs')(R)/* 2026-12-29 the game's Walker Landing Craft is gone; the tests keep its figures */, plain = v => JSON.parse(JSON.stringify(v));
const land = {at: (x, y) => [60 * Math.sin(x / 500) * Math.cos(y / 640), null]};
function battle(yieldAt = 0, {ships = 3, key = 'imperial2', seed = 5, own = true} = {}) {
 const b = G.createBattle({seed, planet: {kind: 2}, land, sides: [{faction: 'empire', assist: true, role: 'attack', forces: [{kind: 'inf', troops: 144, name: 'A'}, {kind: 'veh', key: 'atat', n: 4, name: 'W'}], lift: {craft: G.liftCraft([[BARGE, 2]])}}, {faction: 'cis', role: 'defend', ai: true, forces: G.garrison('cis', 4)}]});
 b.support = {side: 0, ships: Array.from({length: ships}, (_, i) => G.supportShip({id: 'S' + i, name: 'S' + i, p: C.referenceSpeedProfile(D[key].p, key)})), busy: 0, strike: 0, cover: 0, craft: {}};G.start(b);if (yieldAt) assert.ok(G.setYield(b, 0, yieldAt));return b;
}
const steps = (b, n) => { for (let i = 0; i < n && !b.result; i++) G.step(b, 1); }, left = b => b.units.filter(u => u.side === 1 && u.n > 0), vehicles = b => left(b).filter(u => u.kind !== 'inf').reduce((n, u) => n + u.n, 0), men = b => left(b).filter(u => u.kind === 'inf').reduce((n, u) => n + u.n, 0);

test('a gun gives what its own bolt can: a power that no gun which can be laid on the ground has is refused; no figure says what a ship is worth', () => {
 assert.deepEqual(plain(S.yields.map(y => y.k)), [1, 8, 64]);const q = G.supportShip({id: 'a', name: 'a', p: D.imperial2.p});assert.deepEqual(Object.keys(q), ['id', 'name', 'sigma', 'fall']/* 2026-12-28 expectation changed (user「上についてる砲は下向きには撃てなくない？」, 「地上支援力として数値を出さなくていい」): no count of guns any more, only whether one can be laid on the ground; was guns and heavy, the numbers for each power */);const may = p => { const b = battle(1);b.support.ships = [G.supportShip({id: 'b', name: 'b', p})];return [1, 2].map(i => G.setYield(b, 0, i)); };assert.deepEqual(may(D.imperial2.p), [true, true], 'bolts of 40 TT');
 const weak = {...D.imperial2.p, modules: D.imperial2.p.modules.map((m, i) => m.k === 'weapon' && !m.pd ? {...m, bolt: S.shotTT * (i % 2 ? 1 : 8)} : m)}, none = {...D.imperial2.p, modules: D.imperial2.p.modules.map(m => m.k === 'weapon' && !m.pd ? {...m, bolt: S.shotTT / 2} : m)};assert.deepEqual(may(weak), [true, false]);assert.equal(G.supportShip({id: 'c', name: 'c', p: none}), null);
});
test('support is what it was: the same battle, shot by shot', () => {
 const a = battle(), b = battle();steps(a, 200);steps(b, 200);assert.equal(JSON.stringify(G.summary(a)), JSON.stringify(G.summary(b)));assert.ok(battle().shells === undefined);const c = battle();steps(c, 3);assert.ok(c.shells.length && c.shells.every(s => s.wide === 1 && s.shot === undefined));/* 2026-12-28 each comes from a gun (from, module), one after another (user「実際にそこに射撃して」) */assert.ok(c.shells.every(s => s.from[1] > 2e5 && Number.isInteger(s.module) && s.t - s.t0 > .5 && s.t - s.t0 < 1.5));
});
test('the more power the wider the harm: more of the men about the place are hit, many of them hold out; what is laid on is hit at any power', () => {
 const got = [0, 1, 2].map(i => { const b = battle(i, {ships: 1}), was = [vehicles(b), men(b)];steps(b, 46);return {veh: vehicles(b) / was[0], men: men(b) / was[1]}; });/* 2026-12-28 expectation changed: with a spread of some 10 m and not 140 the weakest shot too hits the gun position it is laid on (was: fewer vehicles left with more power) */assert.ok(got.every(q => q.veh < .1) && got[0].men > got[1].men && got[1].men > got[2].men, JSON.stringify(got));assert.ok(got[2].men > .15, 'ground troops are still needed: ' + JSON.stringify(got));
});
test('by themselves the guns keep the farther from their own men the stronger they fire', () => {
 for (const i of [0, 1, 2]) {
  const b = battle(i), z = Math.cbrt(S.yields[i].k), q = b.support.ships[0], u = b.units.find(u => u.side === 0 && u.kind === 'inf');Object.assign(u, {landed: true, n: 40, hp: 1, pos: [1500, 1500]});b.shells = [];steps(b, 1);assert.ok(u.n > 0);
  for (const id of new Set(b.shells.map(s => s.ship))) { const l = b.shells.filter(s => s.ship === id), m = [0, 1].map(k => l.reduce((n, s) => n + s.at[k], 0) / l.length);assert.ok(Math.hypot(m[0] - u.pos[0], m[1] - u.pos[1]) > Math.max(S.safeM, S.safe * q.sigma) * z - 2 * q.sigma, `${i}: ${m}`); }
 }
});
test('the landing can be held back while the guns fire, to a limit, and the battle has as much longer', () => {
 const b = battle(), at = b.sides[0].hold, limit = b.timeLimit;assert.ok(G.holdLanding(b, 0));assert.equal(b.sides[0].hold, at + S.holdMore);assert.equal(b.timeLimit, limit + S.holdMore);while (G.holdLanding(b, 0));assert.equal(b.sides[0].hold, S.holdMost);assert.ok(G.landNow(b, 0));assert.equal(G.holdLanding(b, 0), false, 'they are on their way');
 assert.equal(G.setYield(b, 1, 1), false);assert.equal(G.setYield(b, 0, 7), false);b.support = null;assert.equal(G.setYield(b, 0, 1), false);
});
test('what the player holds back waits, guns going on, with no gun position left; time he does not use goes back; the shield’s return is the end of it', () => {
 const run = late => { const b = battle(1), limit = b.timeLimit;if (late) while (G.holdLanding(b, 0));for (let i = 0; i < 300 && b.units.some(u => u.side === 1 && u.kind === 'fort' && u.n > 0); i++) G.step(b, 1);steps(b, 10);return {b, limit}; };
 const x = run(false), {b, limit} = run(true);assert.ok(x.b.sides[0].hold < x.b.time + 60, 'by themselves they come down when nothing is left to do');assert.equal(b.sides[0].hold, S.holdMost);b.shells = [];steps(b, 20);assert.ok(b.sides[0].hold === S.holdMost && b.shells.some(s => s.ship), 'he said: go on');assert.ok(G.landNow(b, 0));assert.ok(b.timeLimit === limit, String(b.timeLimit - limit));
 const a = battle();steps(a, 1);a.support.back = 400;while (G.holdLanding(a, 0));assert.ok(Math.abs(a.sides[0].hold - (a.time + 400 - S.shutS)) < 1, String(a.sides[0].hold));
 
});
test('its texts in English', () => {
 const t = I?.t || (x => x);for (const s of [...S.yields.map(y => y.name), ...S.yields.map(y => '威力：' + y.name), '艦砲の威力', '砲撃を続ける', '砲撃を続けます。降下を遅らせました', 'これ以上は遅らせられません', 'その威力で撃てる砲を積んだ艦が上空にいません', 'シールドが戻る前に降ろす必要があり、これ以上は遅らせられません', '威力：重砲撃。被害の及ぶ半径は「支援」の約2倍です。自動では味方の近くを避けますが、指定した地点は味方がいても撃ちます', '威力：殲滅。被害の及ぶ半径は「支援」の約4倍です。自動では味方の近くを避けますが、指定した地点は味方がいても撃ちます', '威力：支援。味方の近くも撃てます']) assert.ok(!jp.test(t(s)), s);
});
