'use strict';
/* 2026-12-28 (user「拠点というか惑星間戦闘に使われるシールド装置などの破壊や占拠はストームトルーパー／それ以外の陸上戦闘の主力はリパルサーの陸軍部隊」; docs/army-main-force-2026-12-28.md): who goes where. */
const {test} = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
const root = path.resolve(process.env.KS_TEST_ROOT || path.join(__dirname, '..')), x = vm.createContext({console, structuredClone, performance, navigator: {language: 'en-US'}});
for (const f of ['data/reference.js', 'data/imperial2.js', 'data/user-examples.js', 'data/fleet.js', 'js/core.js', 'js/lang-en.js', 'js/i18n.js']) vm.runInContext(fs.readFileSync(path.join(root, f), 'utf8'), x, {filename: f});
const {R, G, I} = vm.runInContext('({R:Rts,G:Ground,I:globalThis.KSI18n})', x), WALKERS = ['atat', 'atst'], keys = l => new Set(l.filter(q => q.kind === 'veh').map(q => q.key));

test('the walkers storm what is used between planets, the Army fights the rest, and what is chosen by hand stays chosen', () => {
 for (const m of [null, '', 'nothing', ...Object.keys(G.MISSIONS)]) assert.equal(G.armyFor(m, 'empire'), G.MISSIONS[m]?.site ? 'empire' : 'empireArmy', String(m));
 for (const f of ['cis', 'republic']) for (const m of [null, ...Object.keys(G.MISSIONS)]) assert.equal(G.armyFor(m, f), f);
 const of = (o, i = 0) => keys(G.clashConfig(i ? 'republic' : 'empire', i ? 'empire' : 'republic', {seed: 1, kind: 2, ...o}).sides[i].forces);
 for (const i of [0, 1]) { assert.ok(!of({}, i).has('atat') && of({}, i).has('dv_sabre_tank'), 'a landing without a mission');assert.ok(of({armies: i ? [null, 'empire'] : ['empire', null]}, i).has('atat')); }
 for (const site of Object.keys(G.SITES)) assert.ok(of({mission: 'stronghold', site}).has('atat'), site);
});

test('garrisons and the regiments that are raised are the Army\'s; a ship that plans for AT-ATs carries stormtroopers', () => {
 const g = keys(G.garrison('empire', 4)), f = keys(G.garrison('empire', 3, {fort: 2})), r = R.regimentTotals(R.makeRegiment('empire', 'x')).vehicles;
 for (const s of [g, f, new Set(Object.keys(r))]) assert.ok(s.has('dv_scythe_havr') && !WALKERS.some(k => s.has(k)), [...s].join());
 assert.deepEqual(Object.keys(R.regimentTotals(R.makeRegiment('empire', 'x', R.STORM_REGIMENT)).vehicles).sort(), ['atat', 'atst', 'speeder']);
 const isd = R.canonGround([{kind: 'troops', count: 9216}, {kind: 'vehicle', type: 'atat', count: 20}, {kind: 'vehicle', type: 'atst', count: 30}], 'empire'), army = R.canonGround([{kind: 'troops', count: 576}, {kind: 'vehicle', type: 'dv_scythe_havr', count: 2}], 'empire');
 assert.match(isd[0].name, /ストームトルーパー連隊/);assert.match(army[0].name, /帝国陸軍連隊/);assert.deepEqual([R.regimentTotals(isd[0]).troops > 0, isd.reduce((n, q) => n + (R.regimentTotals(q).vehicles.atat || 0), 0)], [true, 20]);
 assert.match(fs.readFileSync(path.join(root, 'js/app.js'), 'utf8'), /function voySiegeLoad[\s\S]{0,400}faction === 'empire' \? R\.STORM_REGIMENT/, 'what is sent against a fortress');
 assert.ok(!/[぀-ヿ㐀-鿿]/.test(I.t('第1帝国陸軍連隊')), I.t('第1帝国陸軍連隊'));
});
