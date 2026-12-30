'use strict';
/* 2026-12-27 (user「強襲や斬首作戦では共和国が強く、通常の正面戦闘では帝国が強く／平地での単純な押し込み、物量はCIS」; docs/ground-missions-2026-12-27.md): the kinds of battle (Ground.MISSIONS). What each one is, is measured here; who wins how often is in the document. */
const {test} = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
const root = path.resolve(process.env.KS_TEST_ROOT || path.join(__dirname, '..')), x = vm.createContext({console, structuredClone, performance, navigator: {language: 'en-US'}});
for (const f of ['data/reference.js', 'data/imperial2.js', 'data/user-examples.js', 'data/fleet.js', 'js/core.js', 'js/gfx.js', 'js/lang-en.js', 'js/i18n.js']) vm.runInContext(fs.readFileSync(path.join(root, f), 'utf8'), x, {filename: f});
const {R, G, X, I} = vm.runInContext('({R:Rts,G:Ground,X:Gfx,I:globalThis.KSI18n})', x), plain = v => JSON.parse(JSON.stringify(v)), hyp = Math.hypot;
const app = fs.readFileSync(path.join(root, 'js/app.js'), 'utf8'), FLATS = vm.runInNewContext('(' + /const GS_FLATS = (\{.*?\});/.exec(app)[1] + ')'), SITES = {2: [[17600, 3300]], 5: [[-6600, 27500]], 6: [[-28600, 14300]]}, LANDS = {};
const landOf = (kind, uv = SITES[kind][0]) => { const got = LANDS[kind + '|' + uv] ||= new Map(), sea = X.LAND.kinds[kind].sea > -5 ? 0 : -1e4;return {at(p, q) { const k = p * 1e4 + q;if (!got.has(k)) { const h = X.landAt(kind, uv[0] + p - 1500, uv[1] + q - 1000, 16), w = Math.max(sea, Math.abs(X.landAt.river) < 1.4 ? X.landAt.water : -1e4);got.set(k, [h, w > h ? w : null]); }return got.get(k); }}; };
const clash = (a, d, mission, seed = 15, kind = 2, more = {}) => G.createBattle(G.clashConfig(a, d, {seed, kind, land: landOf(kind, G.MISSIONS[mission]?.flat ? FLATS[kind][0] : undefined), ...(mission ? {mission} : {}), ...more}));
function play(b, see, end = 3700) { G.start(b);while (!b.result && b.time < end) { G.step(b, 1);see?.(b); }return b; }
const men = (b, s) => b.units.filter(u => u.side === s).reduce((n, u) => n + (u.kind === 'inf' ? u.n + u.pending : 0), 0);

test('a clash without a kind is the landing it was', () => {
 const b = clash('republic', 'cis', null);assert.equal(b.mission, null);assert.ok(!b.goal && !b.open && b.sides[0].lift);
 const c = G.createBattle({...G.clashConfig('republic', 'cis', {seed: 15, kind: 2, land: landOf(2)}), mission: 'nothing of the kind'});assert.equal(c.mission, null);
});

test('a frontal battle: both at full strength on the ground, the defender drawn up between his objectives and the enemy', () => {
 for (const [a, d] of [['empire', 'republic'], ['republic', 'cis']]) {
  const b = clash(a, d, 'front');assert.ok(b.open && !b.goal && b.sides.every(s => !s.lift));for (const [i, f] of [[0, a], [1, d]]) { const A = G.ARMIES[G.armyFor('front', f)], all = R.regimentTotals(G.makeArmy(f, G.armyFor('front', f))).troops * (A.groups || 1)/* 2026-12-27 as many of its groups as stand against one battalion of the Empire's */;assert.ok(Math.abs(men(b, i) - all) < all * .16/* whole companies only */, `${f}: ${men(b, i)} of ${all}`); }
  G.start(b);const own = b.units.filter(u => u.side === 1 && u.kind !== 'fort'), O = b.map.objectives, lz = b.map.lz, near = own.filter(u => u.landed && hyp(u.pos[0] - lz[0], u.pos[1] - lz[1]) > 250);assert.equal(near.length, own.length, 'nobody stands in the attacker\'s zone');
  const m = [0, 1].map(k => own.reduce((n, u) => n + u.pos[k], 0) / own.length);assert.ok(O.some(o => hyp(o.pos[0] - m[0], o.pos[1] - m[1]) < 300), 'as one body');
 }
});

test('the Separatists attack with a tenth less than the group they stand up; who defends, their garrisons and the numbers of a push are as they were', () => {
 // 2026-12-28 (user「攻める数を1割減らす」; docs/ground-deep-fires-2026-12-27.md)
 const A = G.ARMIES.cis, one = R.regimentTotals(G.makeArmy('cis')).troops, full = one * A.groups;assert.equal(A.attack, .9);
 for (const d of ['empire', 'republic']) { const n = men(clash('cis', d, 'front'), 0) / full;assert.ok(Math.abs(n - .9) < .04, `${n.toFixed(3)} of the group`); }
 for (const [m, more] of [['front', {}], ['assault', {}], ['stronghold', {}], [null, {}]]) { const c = G.clashConfig('empire', 'cis', {seed: 3, kind: 6, land: landOf(6), mission: m, ...more}).sides[1].forces, B = {...A}, sum = l => l.reduce((n, q) => n + (q.kind === 'inf' ? q.troops : q.count || 1), 0);assert.ok(sum(c) > 0);const share = m ? Math.min(1, G.MISSIONS[m].guard * B.guard) : .6, got = c.filter(q => q.kind === 'inf').reduce((n, q) => n + q.troops, 0) / full;if (m !== 'assault') assert.ok(Math.abs(got - share) < .06, `${m}: ${got.toFixed(3)} of ${share}`); }
 for (const f of ['empire', 'empireArmy', 'republic']) assert.equal(G.ARMIES[f].attack, undefined, f);
});

test('a push on the plain: level ground, and the Separatists bring more than a regiment', () => {
 const one = R.regimentTotals(G.makeArmy('cis')).troops, b = clash('cis', 'empire', 'push'), more = men(b, 0) / one;assert.ok(Math.abs(more - G.ARMIES.cis.mass) < .06 && more > 1.2, `${more.toFixed(2)} regiments`);assert.equal(men(b, 1), R.regimentTotals(G.makeArmy('empire', 'empireArmy'/* 2026-12-28 the group that fights here; it had as many men on foot as the walkers' until its crews were counted among them (docs/imperial-squads-2026-12-28.md) */)).troops);assert.equal(b.sides[0].stranded.length, 0);
 for (const [k, l] of Object.entries(FLATS)) for (const uv of l) { const c = clash('empire', 'republic', null, 3, +k, {land: landOf(+k, uv)}), s = [...c.map.slope].sort((p, q) => p - q);assert.ok(s[Math.floor(s.length * .9)] < 9, `${k} ${uv}: ${s[Math.floor(s.length * .9)].toFixed(1)}° at nine in ten`);assert.ok(!c.map.poor); }
});

test('an assault is about one objective, and those who stand elsewhere come late', () => {
 let late = 0, seized = 0;
 for (const [s, k] of [[11, 5], [7, 5], [18, 5]]) {
  const b = clash('republic', 'cis', 'assault', s, k, {air: {alert: 'caught', flak: 'none'}/* 2026-12-27 taken by surprise is one of three states now (docs/air-assault-2026-12-27.md) */}), g = b.map.objectives[b.goal.obj], lz = b.map.lz;assert.equal(b.goal.kind, 'seize');assert.ok(b.sides[0].lift);assert.equal(b.timeLimit, 1500);
  const at = new Map();play(b, b => { if (b.sides[0].focus != null) assert.equal(b.sides[0].focus, b.goal.obj);if (b.alarm == null || b.time > b.alarm + b.surprise - 5) return;
   for (const u of b.units) if (u.side === 1 && u.n > 0 && u.landed && u.kind !== 'fort' && hyp(u.pos[0] - g.pos[0], u.pos[1] - g.pos[1]) > 500) { if (!at.has(u.id)) at.set(u.id, [...u.pos]);const p = at.get(u.id);late = Math.max(late, hyp(u.pos[0] - p[0], u.pos[1] - p[1])); } });
  assert.ok(b.alarm > 0);if (b.result.reason === 'seized') { seized++;assert.equal(b.result.winner, 0);assert.equal(g.owner, 0); }
 }
 assert.ok(late < 60, `they stay for a while (${Math.round(late)} m)`);assert.ok(seized >= 1, `${seized} of 3 taken`);
});

test('a decapitation is won when the headquarters is gone, and it stands at the farthest place', () => {
 let won = 0;
 for (const d of ['empire', 'cis', 'republic']) { const b = clash('republic', d, 'behead');assert.equal(b.goal.kind, 'behead');G.start(b);const g = b.map.objectives[b.goal.obj], h = b.units.filter(u => u.side === 1 && u.hq);assert.ok(h.length >= 1, d);for (const u of h) assert.ok(hyp(u.pos[0] - g.pos[0], u.pos[1] - g.pos[1]) < 300, d); }
 for (const s of [15, 28, 41, 54, 67, 80]/* 2026-12-27 was the first three: all three are repulsed now that the railcannons' shells burst, weigh and run out (docs/railcannon-shells-2026-12-27.md); over 38 battles each the attacker wins 30 before and 28 after */) { const b = play(clash('republic', 'cis', 'behead', s, 2)), left = b.units.some(u => u.side === 1 && u.hq && u.n + u.pending > 0);assert.equal(b.result.reason === 'beheaded', !left && b.result.reason !== 'annihilation');if (!left) { won++;assert.equal(b.result.winner, 0); } }
 assert.ok(won >= 1, `${won} of 6`);
});

test('no more than 1,000 come down for an assault or a decapitation, and a smaller group comes whole', () => {
 for (const m of ['assault', 'behead']) for (const f of ['cis', 'empire', 'republic']) { const A = G.ARMIES[G.armyFor(m, f)], all = R.regimentTotals(G.makeArmy(f, G.armyFor(m, f))).troops * (A.flown || A.groups || 1), top = 1000 * (A.wave || 1)/* 2026-12-27 droids fold up; 1,000 (it was 900): two air assault battalions, what the forty LAAT/i of a Venator lift at once */, c = G.clashConfig(f, 'empire', {seed: 15, kind: 2, land: landOf(2), mission: m}).sides[0].forces.reduce((n, q) => n + (q.kind === 'inf' ? q.troops : 0), 0);if (all <= top) assert.ok(Math.abs(c - all) < all * .16, `${f}: ${c} of ${all}`);else assert.ok(c > .78 * top && c <= 1.12 * top, `${f}: ${c}`); }
});

test('nobody hides in an open battle, and a rank is worth less on broken ground', () => {
 const src = fs.readFileSync(path.join(root, 'js/core.js'), 'utf8');assert.match(src, /const hideOf = \(b, e\) => e\.P\?\.hide && !b\.open/);assert.match(src, /const firstOf = \(b, u, t\) => u\.P\?\.first && !b\.open/);
 const even = vm.runInNewContext(`((RANK, clamp, navOf) => ${/const evenAt = (.*);\n/.exec(src)[1]})`)(G.RANK, (v, a, z) => Math.min(z, Math.max(a, v)), p => p), at = s => even({map: {slope: [s]}}, {pos: [0, 0]});
 assert.deepEqual([at(0), at(3), at(6), at(9), at(30)], [1, 1, .5, 0, 0]);assert.equal(even({map: {}}, {pos: [0, 0]}), 1, 'the flat map');
});

test('the choice on the screen: the kinds, their lands, and English', () => {
 const jp = /[぀-ヿ㐀-鿿]/, ok = s => { const o = I.t(s);assert.doesNotMatch(o, jp, s + ' => ' + o); }, told = vm.runInNewContext('(' + /const GD_MISSIONS = (\{.*?\});/.exec(app)[1] + ')');
 assert.deepEqual(Object.keys(told), Object.keys(G.MISSIONS));for (const [k, t] of Object.entries(told)) { ok(t);ok(G.MISSIONS[k].name); }
 for (const t of ['戦い方', '上陸（3つの目標）', '部隊は地上に並んでいます。「作戦開始」を押します。', '司令部を狙う：目標C', '奪う：目標B □', ...Object.values(G.REASONS)]) ok(t);
 for (const [a, d, m] of [['empire', 'republic', 'behead'], ['cis', 'empire', 'push'], ['republic', 'empire', 'assault']]) for (const l of play(clash(a, d, m)).log) ok(l.text);
});

test('the exercise\'s form offers them: no size of the defender with a kind, only level lands for the plain, and the battle is set up as chosen', () => {
 const y = vm.createContext({navigator: {language: 'en-US'}, console});for (const f of ['data/reference.js', 'data/imperial2.js', 'data/fleet.js', 'js/core.js', 'js/lang-en.js', 'js/i18n.js']) vm.runInContext(fs.readFileSync(path.join(root, f), 'utf8'), y, {filename: f});const run = c => vm.runInContext(c, y);
 run(`const C=Core,R=Rts,esc=s=>String(s),num=v=>String(v),fCr=v=>v+' cr',shortName=(k,n)=>String(n||k)/* 2026-12-29 the drill names its landing craft (docs/real-landing-craft-2026-12-29.md) */,T=s=>s,fmIc=()=>'',vprFlag=()=>'',I18N=KSI18n,toast=()=>{},window={addEventListener(){}},document={addEventListener(){},querySelector(){return null},head:{appendChild(){}}},$=()=>null,$$=()=>[],LS={get(){return null},set(){return true}},Store={init(){},db:null},GS_FLATS=${JSON.stringify(FLATS)};`);
 const a = app.indexOf('// v26 PLAN-007 ground combat'), z = app.indexOf('// (tests) the ground screens from outside', a);run(app.slice(a, z).replace('const gdLetGo =', 'let gdLetGo =').replace('const gdBodies =', 'let gdBodies ='));run('gdLetGo=()=>{};gdBodies=()=>{};');
 const show = s => { y.S = {game: 'clash', faction: 'republic', foe: 'cis', army: '', foeArmy: '', guard: 60, lead: 'assist', kind: 4, seed: 24, extra: {}, mission: '', ...s};run('GV.mode="setup";GV.el={innerHTML:""};GV.setup=S;gdSetupRender()');return run('GV.el.innerHTML'); };
 const lands = h => [.../<select data-gds="kind">(.*?)<\/select>/.exec(h)[1].matchAll(/value="(\d+)"/g)].map(m => m[1]).sort();
 const old = show({});assert.match(old, /data-gds="mission"/);assert.match(old, /data-gds="guard"/);assert.equal(lands(old).length, 8);assert.equal(run('gdClashOpt(GV.setup)').mission, undefined);
 for (const k of Object.keys(G.MISSIONS)) { const h = show({mission: k});assert.doesNotMatch(h, /data-gds="guard"/, k);assert.deepEqual(lands(h), G.MISSIONS[k].flat ? ['2', '4', '5', '6', '7', '8', '9']/* 2026-12-28 (docs/planet-biomes-2026-12-28.md, user「平地も生成されるようにして」): every world but the city has plains now; before, only 2 and 6 had places level enough */ : ['0', '2', '4', '5', '6', '7', '8', '9'], k);const o = run('gdClashOpt(GV.setup)');assert.equal(o.mission, k);assert.equal(o.guard, undefined);if (k === 'push') assert.notEqual(o.kind, 0);for (const q of ['sky', 'flak', 'alert']) assert.equal(h.includes(`data-gds="${q}"`), G.byAir(G.MISSIONS[k]), k + q);assert.equal(!!o.air, G.byAir(G.MISSIONS[k]));/* 2026-12-27 docs/air-assault-2026-12-27.md */
 { const h = show({mission: 'assault', faction: 'empire', sky: 'torn', over: 'ship'});for (const q of ['sky', 'over']) assert.equal(h.split(`data-gds="${q}"`).length, 2, q);assert.equal(run('gdClashOpt(GV.setup)').air.sky, 'torn'); }/* 2026-12-28 who has the sky and the ship over the field are two questions */
  for (const t of h.replace(/<[^>]*>/g, '\n').split('\n')) if (t.trim()) assert.doesNotMatch(I.t(t.trim()), /[぀-ヿ㐀-鿿]/, t); }
 assert.doesNotMatch(show({game: 'drill', mission: 'push'}), /data-gds="mission"/);
});
