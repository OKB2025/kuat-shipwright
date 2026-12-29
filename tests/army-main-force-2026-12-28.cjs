'use strict';
/* 2026-12-28 (user「拠点というか惑星間戦闘に使われるシールド装置などの破壊や占拠はストームトルーパー／それ以外の陸上戦闘の主力はリパルサーの陸軍部隊」; docs/army-main-force-2026-12-28.md): who goes where. */
const {test} = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
const root = path.resolve(process.env.KS_TEST_ROOT || path.join(__dirname, '..')), x = vm.createContext({console, structuredClone, performance, navigator: {language: 'en-US'}});
for (const f of ['data/reference.js', 'data/imperial2.js', 'data/user-examples.js', 'data/fleet.js', 'js/core.js', 'js/lang-en.js', 'js/i18n.js']) vm.runInContext(fs.readFileSync(path.join(root, f), 'utf8'), x, {filename: f});
const {R, G, I} = vm.runInContext('({R:Rts,G:Ground,I:globalThis.KSI18n})', x), WALKERS = ['atat', 'atst'], keys = l => new Set(l.filter(q => q.kind === 'veh').map(q => q.key));

test('the walkers storm what is used between planets, the Army fights the rest, and what is chosen by hand stays chosen', () => {
 for (const m of [null, '', 'nothing', ...Object.keys(G.MISSIONS)]) assert.equal(G.armyFor(m, 'empire'), !G.MISSIONS[m] || G.MISSIONS[m].site || G.MISSIONS[m].storm ? 'empire' : 'empireArmy', String(m)); /* 2026-12-30 expectation changed (user「強襲するのはウォーカー部隊のストームトルーパー兵団では？ 陸軍はすでに上陸して拠点化した状態から進むのでは？」): whoever comes down in the face of the enemy is of the Stormtrooper Corps; the Army was in all but the stronghold. In defence as before */
 for (const m of [null, '', 'nothing', ...Object.keys(G.MISSIONS)]) assert.equal(G.armyFor(m, 'empire', 'defend'), G.MISSIONS[m]?.site ? 'empire' : 'empireArmy', String(m));
 for (const f of ['cis', 'republic']) for (const m of [null, ...Object.keys(G.MISSIONS)]) assert.equal(G.armyFor(m, f), f);
 const of = (o, i = 0) => keys(G.clashConfig(i ? 'republic' : 'empire', i ? 'empire' : 'republic', {seed: 1, kind: 2, ...o}).sides[i].forces);
 assert.ok(of({}, 0).has('atat') && !of({}, 0).has('dv_sabre_tank'), 'a landing without a mission');assert.ok(!of({}, 1).has('atat') && of({}, 1).has('dv_sabre_tank'), 'against one');
 assert.ok(of({armies: ['empireArmy', null]}, 0).has('dv_sabre_tank'));assert.ok(of({armies: [null, 'empire']}, 1).has('atat'));
 for (const site of Object.keys(G.SITES)) assert.ok(of({mission: 'stronghold', site}).has('atat'), site);
});

test('garrisons and the regiments that are raised are the Army\'s; a ship that plans for AT-ATs carries stormtroopers', () => {
 const g = keys(G.garrison('empire', 4)), f = keys(G.garrison('empire', 3, {fort: 2})), r = R.regimentTotals(R.makeRegiment('empire', 'x')).vehicles;
 for (const s of [g, f, new Set(Object.keys(r))]) assert.ok(s.has('dv_scythe_havr') && !WALKERS.some(k => s.has(k)), [...s].join());
 assert.deepEqual(Object.keys(R.regimentTotals(R.makeRegiment('empire', 'x', R.STORM_REGIMENT)).vehicles).sort(), ['atat', 'atst', 'speeder']);
 const isd = R.canonGround([{kind: 'troops', count: 9216}, {kind: 'vehicle', type: 'atat', count: 20}, {kind: 'vehicle', type: 'atst', count: 30}], 'empire'), army = R.canonGround([{kind: 'troops', count: 576}, {kind: 'vehicle', type: 'dv_scythe_havr', count: 2}], 'empire');
 assert.match(isd[0].name, /ストームトルーパー連隊/);assert.match(army[0].name, /帝国陸軍連隊/);assert.deepEqual([R.regimentTotals(isd[0]).troops > 0, isd.reduce((n, q) => n + (R.regimentTotals(q).vehicles.atat || 0), 0)], [true, 20]);
 assert.match(fs.readFileSync(path.join(root, 'js/app.js'), 'utf8'), /function voySiegeLoad[\s\S]{0,400}R\.regimentOf\(faction, R\.plannedGround\(d\)\)/, 'what is sent against a fortress');/* 2026-12-30 expectation changed (user「インペリアル級に陸軍部隊は搭載してないのでは？」): the men the ship is planned for; was STORM_REGIMENT for every ship of the Empire */
 assert.ok(!/[぀-ヿ㐀-鿿]/.test(I.t('第1帝国陸軍連隊')), I.t('第1帝国陸軍連隊'));
});
