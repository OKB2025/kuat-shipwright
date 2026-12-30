'use strict';
/* 2026-12-26 (user「帝国は重厚な縦深作戦完全機械化部隊／分離主義がドロイドを使っているが少し近世的な戦列歩兵の軍団(数は多い)／共和国は2000年代の「テロとの戦い」の特殊部隊やゲリラコマンド…」; docs/three-armies-2026-12-26.md): the battle groups of
   three factions (Ground.ARMIES) and their ways of war (sides[i].way) on the real land. What a way does is measured here in the battle itself; who wins how often is in the document. */
const {test} = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
const root = path.resolve(process.env.KS_TEST_ROOT || path.join(__dirname, '..')), x = vm.createContext({console, structuredClone, performance, navigator: {language: 'en-US'}});
for (const f of ['data/reference.js', 'data/imperial2.js', 'data/user-examples.js', 'data/fleet.js', 'js/core.js', 'js/gfx.js', 'js/lang-en.js', 'js/i18n.js']) vm.runInContext(fs.readFileSync(path.join(root, f), 'utf8'), x, {filename: f});
const {C, R, G, X, I} = vm.runInContext('({C:Core,R:Rts,G:Ground,X:Gfx,I:globalThis.KSI18n})', x), plain = v => JSON.parse(JSON.stringify(v)), hyp = Math.hypot;
const SPOTS = {2: [17600, 3300], 5: [-6600, 27500], 6: [-28600, 14300]}, LANDS = {};
const landOf = kind => { const [u0, v0] = SPOTS[kind], got = LANDS[kind] ||= new Map(), sea = X.LAND.kinds[kind].sea > -5 ? 0 : -1e4;return {at(x, y) { const k = x * 1e4 + y;if (!got.has(k)) { const h = X.landAt(kind, u0 + x - 1500, v0 + y - 1000, 16), w = Math.max(sea, Math.abs(X.landAt.river) < 1.4 ? X.landAt.water : -1e4);got.set(k, [h, w > h ? w : null]); }return got.get(k); }}; };
const clash = (a, d, seed, kind, more = {}) => G.createBattle(G.clashConfig(a, d, {seed, kind, land: landOf(kind), ...more}));
function play(b, see, end = 3700) { G.start(b);while (!b.result && b.time < end) { G.step(b, 1);see?.(b); }return b; }
const mine = (b, s) => b.units.filter(u => u.side === s && u.n > 0 && u.landed);

test('the battle groups hold what the organization says, and go through a regiment\'s save, lift and losses', () => {
 const sum = key => { const r = G.makeArmy('empire', key), t = R.regimentTotals(r);return [t.troops, plain(t.vehicles), r.army]; };
 // 統合編制案 page 8: a stormtrooper battalion of 500 men (3 × 120, 100, 40) with 8 AT-ATs, 4 AT-ACTs, 20 AT-STs, 16 AT-SWs and 10 for support; an Army battalion of 500 with 8 Scythes, 12 Sabres, 24 Broadswords, 24 Chariots and 8 for support.
 // 2026-12-27 (docs/army-doctrine-2026-12-27.md) They were one battalion with infantry transports and speeders in the place of vehicles there was no design of.
 assert.deepEqual(sum('empire'), [500, {atat: 8, dv_at_act: 4, atst: 20, dv_at_sw: 16, dv_at_st_a: 10}, 'storm'/* 2026-12-30 (docs/ground-echelons-2026-12-30.md) it was deep */]);
 const army = sum('empireArmy');assert.deepEqual([G.wholeOf('empireArmy'), army[0]], [554, 286], '2026-12-28 five hundred with the crews, and those of the 18 Chariots with turrets that stay besides the carriers of the squads, as page 7 counts them; on foot are the others and the squad leaders (docs/imperial-squads-2026-12-28.md). They were five hundred on foot and the crews besides');assert.equal(army[2], 'deep');assert.deepEqual(['dv_scythe_havr', 'dv_sabre_tank'].map(k => army[1][k]), [8, 12]);assert.equal(army[1].dv_broadsword_mavr + army[1].dv_broadsword_mavr_missile + army[1].dv_broadsword_mavr_aa + army[1].dv_broadsword_mavr_howitzer/* 2026-12-27 four of the eight for support throw their shells (docs/ground-deep-fires-2026-12-27.md) */, 24 + 8);assert.equal(army[1].dv_chariot_lavr + army[1].dv_chariot_lavr_turret + army[1].dv_chariot_lavr_apc, 24 + 18/* 2026-12-28 a carrier to each of the 18 squads (user「3 輸送18と砲塔18」) */);
 const cis = sum('cis'), rep = sum('republic');assert.equal(cis[2], 'line');assert.equal(rep[2], 'raid');assert.ok(cis[0] > 4 * 500 && rep[0] < 500, 'the Separatists are many, the Republic few');
 for (const k of Object.keys(G.ARMIES)) for (const b of G.makeArmy('empire', k).battalions) for (const c of b.companies) for (const v of Object.keys(c.vehicles)) assert.ok(R.VEHICLES[v], v);
 assert.equal(G.armiesOf('cis')[0], 'cis');assert.equal(G.armiesOf('republic')[0], 'republic');assert.equal(G.makeArmy('nobody').army, 'storm'/* 2026-12-30 as the Empire's own, two tests on */, 'a faction nobody knows counts as the Empire (Rts.factionBase)');
 const reg = plain(G.makeArmy('republic')), f = G.forcesFromRegiments([reg], 'republic', 't');assert.equal(f.filter(q => q.kind === 'inf').reduce((n, q) => n + q.troops, 0), rep[0]);assert.equal(f.filter(q => q.men === 'commando').length, 4/* 2026-12-27 a platoon of 48 in the air assault battalion (docs/army-doctrine-2026-12-27.md); it was 96 */, 'teams of twelve');assert.equal(f.filter(q => q.hq).length, 1);
 // The dead are written back to the companies they were of, team by team.
 const cfg = G.clashConfig('republic', 'cis', {seed: 4, kind: 2, land: landOf(2)});cfg.sides[0].forces = f;const b = play(G.createBattle(cfg)), lost = b.result.sides[0].troopsLost;G.applyLosses(b, 0, [reg], 't');assert.ok(lost > 0);assert.equal(R.regimentTotals(reg).troops, rep[0] - lost);
});

test('a side without a way is led as before, whoever its men are', () => {
 const cfg = () => G.drillConfig({faction: 'republic', seed: 9, land: landOf(2)}), b = G.createBattle(cfg());assert.ok(b.sides.every(s => s.way === null));assert.ok(b.units.every(u => !u.in && !u.rank && u.men === undefined));
 assert.equal(G.createBattle({...G.drillConfig({seed: 3}), sides: G.drillConfig({seed: 3}).sides.map(s => ({...s, way: 'deep'}))}).sides[0].way, null, 'only on the real land');
});

test('the Empire: men ride to the fight, the second echelon follows and goes through the first', () => {
 let ridden = 0, foot = 0, gap = [], twice = 0, share = 0, n = 0;
 // 2026-12-27 the first battle was seed 15: with the Fractalsponge AT-AT its second echelon goes in once and is never on the way behind the first; in seed 10 it is, with either AT-AT (docs/ground-vehicles-2026-12-27.md).
 for (const [s, k] of [[10, 2], [18, 5], [32, 6], [15, 2], [41, 5], [7, 6]]/* six since the Empire's men are stormtroopers (docs/ground-missions-2026-12-27.md): the battles are shorter, three gave too few looks */) {
  const b = play(clash('empire', 'republic', s, k, {ways: ['deep', null]/* 2026-12-30 the stormtroopers have no second echelon of their own accord any more; whoever is told to fight so has */, armies: ['empire', null]/* 2026-12-28 the walkers', which came without being asked for until then (docs/army-main-force-2026-12-28.md) */, guard: .5/* 2026-12-27 fewer of them: the Republic's men stop more (docs/jedi-and-clones-2026-12-27.md), and this is about how the Empire goes on */}), b => { if (b.time % 20) return;const men = mine(b, 0).filter(u => u.kind === 'inf');for (const u of men) { if (u.in) { const v = b.units.find(q => q.id === u.in);assert.ok(v && v.n > 0 && v.side === 0 && hyp(v.pos[0] - u.pos[0], v.pos[1] - u.pos[1]) < 60, 'he is where his vehicle is'); } }
   const by = new Map();for (const u of men) if (u.in) by.set(u.in, (by.get(u.in) || 0) + u.n);for (const [id, m] of by) { const v = b.units.find(q => q.id === id);assert.ok(m <= v.n * (v.prof.seats ?? v.prof.troops), 'no more than there are seats'); }
   if (men.some(u => u.in)) ridden += men.filter(u => u.in).length;foot += men.length;const S = b.sides[0], o = b.map.objectives[S.focus];if (!o || !S.off) return;const to = u => hyp(u.pos[0] - o.pos[0], u.pos[1] - o.pos[1]), F = mine(b, 0).filter(u => u.kind === 'veh' && u.ech === S.first).map(to).sort((p, q) => p - q), van = F[Math.floor(F.length / 2)];
   if (van > 0) for (const u of mine(b, 0)) if (u.kind === 'veh' && u.ech === 1 - S.first && u.order.type === 'capture') gap.push(to(u) - van); });
  twice += b.log.filter(l => /第2梯団/.test(l.text) && /：第2梯団/.test(l.text)).length;share += b.result.winner === 0 ? 1 : 0;n++;
 }
 assert.ok(ridden / foot > .15, `men ride (${(ridden / foot).toFixed(2)} of the time)`);assert.ok(twice >= 2, `the second echelon goes in (${twice})`);gap.sort((p, q) => p - q);assert.ok(gap.length > 20 && gap[Math.floor(gap.length / 4)] > 100, `what of it is on the move follows behind (${gap.length} times, ${Math.round(gap[Math.floor(gap.length / 4)])} m for three in four)`);
});

test('men in a vehicle that is lost are lost in part, the others get out', () => {
 const b = clash('empire', 'cis', 3, 2);G.start(b);const on = u => u.in && !(b.units.find(q => q.id === u.in).pending > 0)/* 2026-12-27 all of its platoon is down: it is lost as a whole */;while (b.time < 900 && !b.units.some(on)) G.step(b, 1);const u = b.units.find(on), v = b.units.find(q => q.id === u.in), was = b.units.filter(q => q.in === v.id).reduce((n, q) => n + q.n, 0), men = b.sides[0].lost.troops, all = () => b.units.filter(q => q.side === 0 && q.kind === 'inf').reduce((n, q) => n + q.n + q.pending, 0), had = all();
 assert.ok(was > 0);const riders = b.units.filter(q => q.in === v.id);for (const q of v.line) q.v = null;v.n = 0;v.line = [];G.step(b, 1);assert.ok(riders.every(q => !q.in), 'they are out');assert.ok(riders.reduce((n, q) => n + q.n, 0) <= was + 1e-9);assert.ok(Math.abs(had - all() - (b.sides[0].lost.troops - men)) < 1e-6, 'every man is there or lost'/* 2026-12-27 of the whole side: another company was under fire in the same second */);
});

test('the Separatists: ranks that dress, volleys all at once, disorder when the tactical droid is lost', () => {
 const b = clash('cis', 'republic', 11/* 2026-12-27 (15, then 16 before) they come down in three C-9979 all at once: a battle in which the lines reach the enemy */, 2, {guard: 1/* 2026-12-27 all of them: the Separatists come with 2.8 regiments now, and a smaller guard is gone before they have fired often enough to see */});let off = [], shots = new Map(), marched = 0, was = new Set();const at0 = {};
 play(b, b => { const L = b.sides[0].lines?.[0];if (!L) return;const line = mine(b, 0).filter(u => u.rank);if (L.state === 'march' && b.time % 30 === 0 && b.time - L.t > 60) { const c = Math.cos(L.h), s = Math.sin(L.h);for (const u of line.filter(u => u.slot.r === 0)) off.push(hyp(L.at[0] - u.slot.y * c - u.slot.x * s - u.pos[0], L.at[1] - u.slot.y * s + u.slot.x * c - u.pos[1])); }
  for (const f of b.fx) if (f.side === 0 && f.k === 'b' && f.t === b.time && line.some(u => u.id === f.u) && was.has(f.u)/* 2026-12-27 it stood in the line when it fired: one of a later wave falls in at the end of a second in which it still fired by itself */) shots.set(f.t, (shots.get(f.t) || 0) + 1);at0[L.state] = (at0[L.state] || 0) + 1;was = new Set(line.map(u => u.id)); }, 2000);
 off.sort((p, q) => p - q);assert.ok(off.length > 20 && off[Math.floor(off.length / 2)] < 25, `the front rank is dressed (${off[Math.floor(off.length / 2)]?.toFixed(1)} m)`);assert.ok(at0.march > 100 && at0.volley > 20, JSON.stringify(at0));
 assert.ok(shots.size > 3 && [...shots.keys()].every(t => Math.floor(t) % G.RANK.every === 0), 'they fire only on the volley');assert.ok(Math.max(...shots.values()) >= 4, 'several companies at once');
 // The headquarters gone, the fire is worse and the line stands.
 const c = clash('cis', 'republic', 13/* 2026-12-27 (15 before) its headquarters stands when the line is formed */, 2, {guard: 1/* 2026-12-27 .4 of the smaller group (docs/army-doctrine-2026-12-27.md) is beaten before the droids are in order again */});c.units = c.units.filter(u => !(u.side === 1 && u.kind === 'veh'))/* 2026-12-27 nobody who fires at the craft and at what is let out of them for minutes (docs/dual-use-guns-2026-12-27.md) */;G.start(c);while (!(c.sides[0].lines && c.sides[0].hadHq/* it is down */) && c.time < 1500) G.step(c, 1);assert.equal(c.sides[0].fog ?? 1, 1);for (const hq of c.units.filter(u => u.side === 0 && u.hq)/* one to a regiment; 2026-12-27 there are several (docs/ground-every-vehicle-2026-12-27.md) */) { hq.n = 0;hq.pending = 0;hq.line = []; }const L = c.sides[0].lines[0];G.step(c, 10);const p = [...L.at];assert.equal(c.sides[0].fog, G.RANK.fog[0]);G.step(c, 30);assert.deepEqual([...L.at], p, 'it stands');G.step(c, 60);assert.equal(c.sides[0].fog, G.RANK.fog[1]);assert.ok(c.log.some(l => /指揮部隊を失った/.test(l.text)));
});

test('the Republic: teams that are not seen until they fire, at several places at once, that break off when hurt', () => {
 const b = clash('republic', 'cis', 15, 2, {guard: .4}/* 2026-12-31 .2: with the gunships that stay it was over before the teams were at two places. 2026-12-27 .6 of one regiment as before: the Separatists have 2.9 of them now */);let places = 0, n = 0, away = 0;
 play(b, b => { if (b.time % 20 || b.time < 200) return;const us = mine(b, 0);if (us.length < 6) return;n++;const near = b.map.objectives.filter(o => us.some(u => u.men === 'commando' && hyp(u.pos[0] - o.pos[0], u.pos[1] - o.pos[1]) < 620)).length;if (near >= 2) places++;if (us.some(u => u.rest > b.time)) away++; });
 assert.ok(places / n > .3, `at two objectives or more ${(places / n).toFixed(2)} of the time`);assert.ok(away > 0, 'hurt ones break off');
 // Sight: a commando team in the open that keeps still and quiet is made out from .4 of the distance.
 const c = clash('republic', 'cis', 15, 2);G.start(c);const u = c.units.find(u => u.men === 'commando'), e = c.units.find(q => q.side === 1 && q.kind === 'inf');for (const q of c.units) if (q !== u && q !== e) { q.n = 0;q.pending = 0;if (q.line) q.line = []; }
 let far = null;for (let a = 0; a < 6.28 && !far; a += .1) for (const r of [.55]) { const p = [e.pos[0] + Math.cos(a) * e.sight * r, e.pos[1] + Math.sin(a) * e.sight * r];if (p[0] > 50 && p[1] > 50 && p[0] < 2950 && p[1] < 1950 && G.los(c, e.pos, p, 2, 2)) far = p; }
 assert.ok(far);const seen = shot => { c.result = null;c.over = false;u.landed = true;u.n = 12;u.pos = [...far];u.order = {type: 'hold'};u.shot = shot;c.sides[1].vis = new Set();c.sides[1].spot.clear();c.timers.vis = 0;c.sides[0].ai = false;e.cd = [99, 99];u.cd = [99, 99];G.step(c, 1);return c.sides[1].vis.has(u.id); };
 assert.equal(seen(-1e9), false, 'quiet: not made out');assert.equal(seen(c.time), true, 'after a shot: seen');
});

test('the three ways differ in the same place against the same enemy, and none of them always wins', () => {
 const of = {};for (const a of ['empire', 'cis', 'republic']) { let t = 0, men = 0, cars = 0;for (const [s, k] of [[15, 2], [28, 2], [18, 5]]) { const r = play(clash(a, 'cis', s, k)).result;t += r.time;men += r.sides[0].troopsLost;cars += Object.values(r.sides[0].vehiclesLost).reduce((n, v) => n + v, 0); }of[a] = [t / 3, men / 3, cars / 3]; }
 assert.ok(of.cis[1] > 1.5 * of.empire[1] && of.cis[1] > 1.5 * of.republic[1], 'droids are spent, men are not: ' + JSON.stringify(of));
});

test('what a lead keeps on a unit does not leak into the landings, the later waves or the player\'s orders', () => {
 // A unit that has broken off is not taken for one still to come when more are landed.
 const b = clash('republic', 'cis', 15, 2);G.start(b);while (b.time < 1500 && !b.result && b.units.filter(u => u.rest > b.time).length < 1) G.step(b, 1);assert.ok(b.units.some(u => u.rest > b.time));const was = b.sides[0].initial;
 G.reinforce(b, 0, {forces: [{kind: 'inf', name: 'x', troops: 10}], lift: {craft: [['laat', 1]]}});assert.ok(b.sides[0].initial - was < 60, `${was} => ${b.sides[0].initial}`);
 // A headquarters that never came is not one that was lost.
 const cfg = G.clashConfig('cis', 'republic', {seed: 15, kind: 2, land: landOf(2)});cfg.sides[0].forces = cfg.sides[0].forces.filter(f => !f.hq);const c = G.createBattle(cfg);G.start(c);while (c.time < 400 && !c.result) G.step(c, 1);assert.ok(!c.log.some(l => /指揮部隊を失った/.test(l.text)));assert.equal(c.sides[0].fog ?? 1, 1);
 // No part of a platoon comes down a ramp aboard another vehicle.
 const e = G.clashConfig('empire', 'cis', {seed: 15, kind: 2, land: landOf(2), guard: .4, craft: [['laat', 1], ['barge', 2]]}), d = G.createBattle(e);let ids = new Set(d.units.map(u => u.id));G.start(d);while (d.time < 2400 && !d.result) { G.step(d, 1);for (const u of d.units) if (!ids.has(u.id)) { ids.add(u.id);assert.ok(!u.in, `${u.id} at ${d.time}`); } }
 // A unit the player sends goes the shortest way.
 const p = clash('republic', 'cis', 15, 2, {lead: 'assist'});p.sides[0].ai = false;p.sides[0].assist = true;G.start(p);while (p.time < 1200 && !p.units.some(u => u.side === 0 && u.shade && u.n > 0)) G.step(p, 1);const u = p.units.find(u => u.side === 0 && u.shade && u.n > 0);assert.ok(u);G.order(p, [u.id], {type: 'move', to: [1500, 1000]});assert.equal(u.shade, null);
});

// 2026-12-29 The limit is 4 ms, as before, on a machine that does the yardstick in YARD ms: the same code took 3.2 ms on one machine and 4.1 to 5.4 on GitHub's, where four files run at a time, so it passed or failed by the machine
// (c5db9713, 48edd75f and later alike). Both are the processor's own time, not the clock's, and the lightest of eight battles counts: the first two hold the engine's compiling too.
const YARD = 135, cpu = t => { const u = process.cpuUsage(t);return (u.user + u.system) / 1000; };
const yardstick = () => { const l = Array.from({length: 400}, (_, i) => ({pos: [i * 7 % 311, i * 13 % 173], n: i % 9, t: i % 5 ? 'a' : 'b'})), t0 = process.cpuUsage();let s = 0;for (let k = 0; k < 20; k++) for (const a of l) { let best = Infinity;for (const b of l) { const d = Math.hypot(a.pos[0] - b.pos[0], a.pos[1] - b.pos[1]);if (b.t === a.t && d > 0 && d < best) best = d; }s += best;a.pos[0] += best % 1; }assert.ok(s > 0);return cpu(t0); };
test('a big clash stays light', () => { let ms = Infinity;yardstick();for (let k = 0; k < 8; k++) { const b = clash('cis', 'empire', 28, 2, {guard: 1}), y0 = yardstick();G.start(b);const t0 = process.cpuUsage();let s = 0;while (!b.result && b.time < 900) { G.step(b, 1);s++; }const own = cpu(t0) / s, y = (y0 + yardstick()) / 2;if (process.env.KS_PRINT) console.log('YARD', y.toFixed(1), 'ms', own.toFixed(2));ms = Math.min(ms, own * YARD / y);assert.ok(b.units.length > 50); }assert.ok(ms < 4, `${ms.toFixed(2)} ms a second of battle`); });

test('every new text reads in English', () => {
 const jp = /[぀-ヿ㐀-鿿]/, ok = s => { const o = I.t(s);assert.doesNotMatch(o, jp, s + ' => ' + o); };
 for (const k of Object.keys(G.ARMIES)) { const r = G.makeArmy('empire', k);ok(r.name);ok(`${r.name}（${G.wayName(r.army)}）`);ok(`戦闘団を追加（${r.name}）`);for (const f of G.forcesFromRegiments([r], 'empire', 't')) ok(f.name); }
 for (const [a, d] of [['empire', 'republic'], ['cis', 'empire'], ['republic', 'cis']]) { const b = play(clash(a, d, 15, 2));for (const l of b.log) ok(l.text);for (const u of b.units) ok(u.name);for (const s of b.sides) ok(s.name); }
 for (const k of Object.keys(G.ARMIES)) ok('兵員 1,234 名 · 車両 · ' + Object.entries(R.regimentTotals(G.makeArmy('empire', k)).vehicles).map(([v, n]) => `${R.VEHICLES[v].name} ${n}`).join(' · '));
 const app = fs.readFileSync(path.join(root, 'js/app.js'), 'utf8'), ways = vm.runInNewContext('(' + /const GD_WAYS = (\{.*?\});/.exec(app)[1] + ')');for (const w of Object.values(ways)) ok(w);for (const t of ['演習の種類', '基本の演習', '戦闘団どうしの戦い', '攻撃側の陣営', '攻撃側の戦闘団', '防御側の陣営', '防御側の戦闘団', '防御側の規模', '4割', '6割', '全部', '自軍の指揮', '命令のない部隊はAIが指揮', '全部隊をAIが指揮', '全部隊を自分で指揮', '戦闘団どうしの戦い。攻撃側が揚陸艇で降り、3つの目標を奪う', '乗車中', '戦列で前進中', '一斉射撃中']) ok(t);
});
