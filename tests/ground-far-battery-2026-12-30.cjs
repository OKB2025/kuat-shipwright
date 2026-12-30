'use strict';
// 2026-12-30 (docs/ground-far-battery-2026-12-30.md) A battery of guns that throw across the planet shells the landings of a siege from hundreds of kilometres off, until troops come down where it stands.
// Run: node --test tests/ground-far-battery-2026-12-30.cjs
const {test} = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
const root = path.resolve(process.env.KS_TEST_ROOT || path.join(__dirname, '..')), context = vm.createContext({console, structuredClone, performance, navigator: {language: 'en-US'}});
for (const f of ['data/reference.js', 'data/imperial2.js', 'data/fleet.js', 'js/core.js', 'js/lang-en.js', 'js/i18n.js']) vm.runInContext(fs.readFileSync(path.join(root, f), 'utf8'), context, {filename: f});
const {C, R, G, D, I, World, Globe} = vm.runInContext('({C:Core,R:Rts,G:Ground,D:YardFleetData.designs,I:globalThis.KSI18n,World,Globe})', context), hyp = Math.hypot, WLC = require('./helpers/test-lander.cjs')(R);
const design = k => ({key: k, name: k, faction: D[k].faction, p: C.emptyDesignProfile(C.referenceSpeedProfile(D[k].p, k)), info: D[k].info});R.groundHooks.land = (w, sys, seed, at) => ({kind: 2, land: {free: true, at: () => [0, null]}, biome: at?.biome || 'plain'});
const big = name => ({design: 'procursator', name, air: [{craft: WLC, n: 6}], ground: [R.makeRegiment('empire', '第1連隊', {...R.STORM_REGIMENT})], troops: 0, landers: []});
function siege(names = ['P', 'Q'], o = {}) {
 const w = R.createWorld({region: 'kuat', seed: 7, designs: ['procursator', 'munificent'].map(design), siege: {attacker: 0, fort: o.fort ?? 2, shield: false}, sides: ['empire', o.foe || 'cis'].map(faction => ({faction, ai: false})), fleets: [{ctgs: names.map((n, i) => ({name: `A${i}`, tgs: [{name: `A${i}`, ships: [big(n)]}]}))}, {ctgs: [{name: 'B', tgs: [{name: 'B', ships: [{design: 'munificent', name: 'M', air: [], ground: [], troops: 0, landers: []}]}]}]}]});
 for (const u of w.units.values()) delete u.warp;for (const g of w.groups.values()) if (g.side === 0) { g.transit = null;g.sys = w.siege.sys;for (const id of g.units) w.units.get(id).sys = w.siege.sys; }unit(w, 'M').sys = null;return w;
}
const unit = (w, n) => [...w.units.values()].find(u => u.name === n), land = (w, n, o = {}) => G.orderLanding(w, unit(w, n).group, {assist: true, ...o}), run = (w, s, ok = () => false) => { for (let i = 0; i < s / 2 && !w.result && !ok(); i++) { w.time += 2;R.groundHooks.landing(w, 2);R.checkResult?.(w); }return ok(); }, shells = L => (L.b.shells || []).filter(s => s.from === 'far');

test('only who has a gun that throws so far has one, and only a fortress of the second size', () => {
 const w = siege(), F = G.farGun(w);assert.ok(F && F.key === 'dv_hag' && F.guns === G.FARGUN.guns);assert.ok(F.d >= 3.4e5 && F.d <= 6.1e5 && F.reach > 1.8e6);assert.ok(World.feel(World.of(World.planetOf(w.sector.systems[w.siege.sys])), F.n).e > 0, 'on land');
 assert.equal(G.farGun(siege(['P'], {fort: 1})), null);assert.equal(G.farGun(siege(['P'], {foe: 'republic'})), null);assert.equal(G.farGun(siege(['P'], {foe: 'rebel'}))?.key, 'dv_b2_heavy_gun');assert.deepEqual([...G.farGun(siege()).n], [...F.n], 'the same each time');
});
test('it fires at who is seen, minutes away, scattered by the distance, not where its own men are; then its place is known', () => {
 const w = siege(), L = land(w, 'P').landing;assert.equal(R.siegeInfo(w).far, undefined);assert.ok(run(w, 3000, () => shells(L).length));const F = w.siege.far, s = shells(L), t = s[0].t - s[0].t0, mid = [0, 1].map(k => s.reduce((n, q) => n + q.at[k], 0) / s.length);assert.equal(s.length, 6);assert.ok(t > 300 && t < 900, `${t} s`);assert.ok(!F.known);
 assert.ok(run(w, 3000, () => F.known));assert.ok(R.siegeInfo(w).far.guns === 6 && w.events.some(q => /位置が分かった/.test(q.text)));const all = shells(L), sigma = .004 * F.d, off = all.map(q => hyp(q.at[0] - mid[0], q.at[1] - mid[1])).sort((a, b) => a - b)[Math.floor(all.length / 2)];assert.ok(off > .5 * sigma && off < 3 * sigma, `${off} ${sigma}`);
 const own = L.b.units.filter(u => u.side === 1 && u.n > 0);for (const q of s) assert.ok(own.filter(u => hyp(u.pos[0] - q.at[0], u.pos[1] - q.at[1]) < 100).length < 3);
});
test('who comes down there fights for it, it is silent meanwhile, and once it is taken for good', () => {
 const w = siege(), F = G.farGun(w), n = F.n.map((v, i) => v + (i ? .0005 : 0)), Q = land(w, 'Q').landing, L = land(w, 'P', {goal: 'front', place: n}).landing;assert.ok(L.front.far);assert.deepEqual([...L.front.n], [...F.n]);const guns = L.b.units.filter(u => u.side === 1 && u.key === 'dv_hag');assert.equal(guns.reduce((k, u) => k + u.n, 0), 6);
 run(w, 1800);assert.equal(F.shots, 0);for (const u of L.b.units) if (u.side === 1 && u.key === 'dv_hag') { u.n = 2;u.line = u.line?.slice(0, 2); }G.withdraw(L.b, 0);run(w, 4);assert.ok(L.done);assert.ok(F.guns >= 2 && F.guns <= 4, String(F.guns));assert.ok(!w.siege.places[0].force.some(q => q.key === 'dv_hag'));assert.ok(run(w, 1500, () => F.shots > 0) || Q.done);
 const again = land(w, 'P', {goal: 'front', place: F.n}).landing;for (const u of again.b.units) if (u.side === 1) { u.n = 0;u.pending = 0;if (u.line) u.line = []; }run(w, 600, () => again.done);assert.equal(again.b.result.winner, 0);assert.equal(F.guns, 0);assert.ok(w.events.some(q => /遠距離砲台を破壊した/.test(q.text)));const k = F.shots;run(w, 300);assert.equal(F.shots, k);
});
test('told in English too', () => {
 for (const t of ['CIS：遠距離砲台が 440 km 先から砲撃を始めた', 'Belos：砲弾の落ち方から、敵の遠距離砲台の位置が分かった', 'Belosの遠距離砲台を破壊した', '遠距離砲台', '440 km 先の遠距離砲台が、降りた部隊を撃っています', '敵の遠距離砲台（6門）がある。ここを取ると、ほかの揚陸地点への砲撃が止まる。']) { const e = I.t(t);assert.ok(!/[ぁ-んァ-ヶ一-龠]/.test(e), `${t} → ${e}`); }
});
