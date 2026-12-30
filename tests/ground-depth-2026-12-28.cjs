'use strict';
// 2026-12-28 docs/ground-roles-logistics-2026-12-28.md. user「艦隊戦も地上戦も全て各軍はしっかり戦闘する部隊と予備と補給線を護衛してる部隊とと実際の戦争のように分けれるように。また長期的な陸上戦の場合は兵站段列や指揮所も作る」「段列がなければ補給がされない。損傷した兵器はそのまま。回収もない／指揮がなければ命令が更新されないので動けない」
const {test} = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
const root = path.resolve(process.env.KS_TEST_ROOT || path.join(__dirname, '..')), context = vm.createContext({console, structuredClone, performance});for (const f of ['data/reference.js', 'data/imperial2.js', 'data/fleet.js', 'js/core.js']) vm.runInContext(fs.readFileSync(path.join(root, f), 'utf8'), context, {filename: f});
const {G} = vm.runInContext('({G:Ground})', context), FLAT = {at: () => [0, null]}, D = G.DEPTH, OWN = {empire: 'empireArmy', cis: 'cis', republic: 'republic'};
const make = (a, d, mission = 'long', edit = null) => { const c = G.clashConfig(a, d, {seed: 7, kind: 6, land: FLAT, mission, armies: [OWN[a], OWN[d]]});edit?.(c);const b = G.createBattle(c);G.start(b);return b; };
const own = (b, s) => b.units.filter(u => u.side === s && u.n > 0), trains = (b, s) => own(b, s).filter(u => u.train != null), fighters = (b, s) => own(b, s).filter(u => u.team && b.sides[s].depth.teams.get(u.team).st === 'fight'), gone = u => { u.n = 0;u.pending = 0;u.landed = true; };
// The other side out of the way: nobody is seen, nothing is shot.
const alone = (b, s = 0) => { b.sides[1 - s].ai = false;for (const u of b.units) if (u.side !== s) { u.pos = [30, s ? 3970 : 30];u.charge = 0;u.order = {type: 'hold'}; }b.sides[1 - s].depth = null; };

test('only the long war has trains and command posts, of vehicles that anyone can build', () => {
 for (const f of ['empire', 'republic', 'cis']) { const b = make(f, f === 'cis' ? 'empire' : 'cis');assert.ok(b.depth);assert.ok(trains(b, 0).length >= 1, f);assert.equal(own(b, 0).filter(u => u.cp).length, 1);assert.ok(own(b, 0).some(u => u.hq));for (const u of trains(b, 0)) assert.ok(G.vehicleProfile(u.key)); }
 for (const m of ['front', 'maneuver', 'push']) { const b = make('empire', 'cis', m);assert.ok(!b.depth && !b.units.some(u => u.train != null || u.cp || u.charge != null), m); }
});
test('companies fight, wait or guard: by the share of each army, or as the plan says', () => {
 const b = make('empire', 'cis'), T = [...b.sides[0].depth.teams.values()], all = T.reduce((n, t) => n + t.v0, 0), of = k => T.filter(t => (t.task || 'fight') === k).reduce((n, t) => n + t.v0, 0) / all;assert.ok(of('reserve') > .15 && of('reserve') < .55, String(of('reserve')));assert.ok(of('fight') > .4);assert.ok(of('escort') > 0);
 const c = make('empire', 'cis', 'long', c => { for (const q of c.sides[0].forces) if (q.src?.ci === 0 && q.src.bi === 0) q.task = 'escort'; }), S = [...c.sides[0].depth.teams.values()];assert.ok(S.some(t => t.task === 'escort'));assert.ok(!S.some(t => t.task === 'reserve' && !t.when/* the one the army itself names */), 'a plan is not added to');
 const m = l => l.reduce((n, u) => n + u.pos[1], 0) / l.length;assert.ok(m(trains(b, 1)) < m(fighters(b, 1)) - 400, 'the trains stand behind the front');
});
test('trains fill the charge and the rounds of those that stand by them, and mend one vehicle after another; nobody else does', () => {
 for (const have of [true, false]) {
  const b = make('empire', 'cis');alone(b);const tr = trains(b, 0)[0], u = fighters(b, 0).find(u => u.kind === 'veh' && u.prof.weapons.some(w => (w.ammo || w.rounds) > 0));if (!have) for (const x of trains(b, 0)) gone(x);
  b.sides[0].ai = false;for (const x of own(b, 0)) x.order = {type: 'hold'};u.pos = [tr.pos[0] + 60, tr.pos[1]];u.charge = .3;u.ammo = u.ammo.map(a => Number.isFinite(a) ? 0 : a);u.line[0].lost = 1;u.fixed = true;const was = G.depthUnit(b, u).rounds;assert.ok(was < .5);
  G.step(b, 1300);const q = G.depthUnit(b, u);if (have) { assert.ok(q.charge > .8 && q.rounds > .95, JSON.stringify(q));assert.equal(u.line[0].lost, 0);assert.ok(!u.fixed);assert.ok(trains(b, 0).some(x => x.stock < 1)); }else { assert.ok(q.charge < .3 && q.rounds === was);assert.equal(u.line[0].lost, 1);assert.ok(u.fixed); }
 }
});
test('a vehicle without charge neither moves nor fires', () => {
 const b = make('empire', 'cis');b.sides[0].ai = false;const u = fighters(b, 0).find(u => u.kind === 'veh');for (const x of trains(b, 0)) gone(x);u.charge = 0;const p = [...u.pos], a = JSON.stringify(u.ammo);G.order(b, [u.id], {type: 'move', to: [3000, 2000]});G.step(b, 60);assert.deepEqual([...u.pos], p);assert.equal(JSON.stringify(u.ammo), a);
});
test('without its command post a battle group gets no new orders: it finishes the last and stands; the regiment takes it over after a while, or its trains', () => {
 for (const by of ['reg', 'train', null]) {
  const b = make('empire', 'cis');alone(b);b.sides[0].ai = false;const u = fighters(b, 0).find(u => u.kind === 'veh' && !u.in), y = u.pos[1];for (const x of own(b, 0)) if (x.hq || x.cp && by !== 'reg' || x.train != null && !by) gone(x);G.step(b, 6);
  assert.equal(G.depthUnit(b, u).deaf, true);const o = JSON.stringify(u.order);G.order(b, [u.id], {type: 'move', to: [u.pos[0], y - 600]});assert.equal(JSON.stringify(u.order), o, 'the order does not get through');
  G.step(b, D.over + 10);const ok = !G.depthUnit(b, u).deaf;assert.equal(ok, !!by, String(by));G.order(b, [u.id], {type: 'move', to: [u.pos[0], y - 600]});assert.equal(u.order.type === 'move', !!by);
 }
});
test('a company short of charge is relieved by the reserve, is filled up behind and is the reserve then', () => {
 const b = make('empire', 'cis');alone(b);const T = b.sides[0].depth.teams, f = fighters(b, 0).find(u => u.kind === 'veh' && u.prof.speedMs > 5).team, r = [...T.values()].find(t => t.st === 'wait' && !t.when/* the one its army names has another time */);for (const u of own(b, 0)) if (u.team === f && u.kind === 'veh') u.charge = .25;
 G.step(b, 6);assert.ok(['next', 'out'].includes(T.get(f).st), T.get(f).st);assert.equal(r.st, 'fight');
 const c = make('empire', 'cis');alone(c);c.sides[0].ai = false;const us = own(c, 0).filter(u => u.team === f && u.kind === 'veh');for (const u of us) u.charge = .25;assert.ok(G.depthOrder(c, 0, f, 'out'));const t = c.sides[0].depth.teams.get(f);let n = 0;while (t.st !== 'wait' && n++ < 200) G.step(c, 10);assert.equal(t.st, 'wait');assert.ok(us.reduce((n, u) => n + u.charge, 0) / us.length > .8, us.map(u => u.charge.toFixed(2)).join());
});
test('the reserve goes in when those in front have lost, and the player\'s word on a company stands', () => {
 const b = make('empire', 'cis');alone(b);const S = b.sides[0], r = [...S.depth.teams.values()].find(t => t.st === 'wait');for (const u of fighters(b, 0)) if (u.kind === 'veh') u.n = Math.ceil(u.n / 2);G.step(b, 6);assert.equal(r.st, 'fight');
 const c = make('empire', 'cis');alone(c);c.sides[0].ai = false;const t = [...c.sides[0].depth.teams.values()].find(t => t.st === 'fight');assert.ok(G.depthOrder(c, 0, t.k, 'reserve'));assert.equal(G.depthOf(c, 0).teams.find(x => x.k === t.k).st, 'wait');assert.equal(G.depthOrder(c, 0, 'nobody', 'fight'), false);G.step(c, 30);assert.equal(t.st, 'wait');
});
test('outnumbered, the computer gives the field up: one company strikes to cover the others, and what is left gets away', () => {
 const b = make('republic', 'empire'), sd = b.sides[0];for (let i = 0; i < 900 && !b.result && !sd.depth.leaving; i++) G.step(b, 1);
 assert.ok(sd.depth.leaving, 'it leaves');assert.ok(b.log.some(l => /味方の撤退を援護/.test(l.text)));const S = [...sd.depth.teams.values()].map(t => t.st);assert.ok(S.includes('leave'), S.join());for (let i = 0; i < 3000 && !b.result; i++) G.step(b, 1);assert.equal(b.result.reason, 'withdraw');assert.equal(b.result.winner, 1);
});
test('an army may name its reserve and when it goes in: at an objective taken, at the losses in front, at an hour; the others are as they were', () => {
 const A = G.ARMIES.empireArmy, who = A.battalions[0][1][1][0], was = A.reserve, begin = when => { A.reserve = {who: [who], ...(when ? {when} : {})};try { return make('empire', 'cis'); } finally { if (was) A.reserve = was;else delete A.reserve; } }, of = b => [...b.sides[0].depth.teams.values()], R0 = b => of(b).filter(t => t.task === 'reserve' && t.when/* the second echelon waits too, for its turn to relieve the first */);
 const b = begin({taken: 1});assert.ok(R0(b).length >= 1);assert.ok(R0(b).every(t => t.name.includes(who) || b.units.some(u => u.team === t.k && u.name.includes(who))), JSON.stringify(R0(b).map(t => t.name)));assert.ok(R0(b).every(t => t.st === 'wait'));
 alone(b);G.step(b, 60);assert.ok(R0(b).every(t => t.st === 'wait'), 'it stays till then');b.map.objectives[0].owner = 0;G.step(b, 12);assert.ok(R0(b).every(t => t.st === 'fight'), 'through the gap');assert.ok(b.log.some(e => /予備を投入/.test(e.text)));
 const c = begin({after: 90});alone(c);G.step(c, 60);assert.ok(R0(c).every(t => t.st === 'wait'));G.step(c, 45);assert.ok(R0(c).every(t => t.st === 'fight'));
 const d = begin({fell: .6});alone(d);const hit = k => { const F = fighters(d, 0).filter(u => u.line);for (const u of F.slice(0, Math.round(F.length * k))) gone(u); };G.step(d, 30);assert.ok(R0(d).every(t => t.st === 'wait'));hit(.7);G.step(d, 12);assert.ok(R0(d).every(t => t.st === 'fight'));
 // nobody named: not a figure changes
 const bare = () => { delete A.reserve;try { return make('empire', 'cis'); } finally { if (was) A.reserve = was; } }, x = bare(), y = bare();assert.equal(JSON.stringify(R0(x).map(t => t.k)), JSON.stringify(R0(y).map(t => t.k)));assert.ok(of(x).every(t => !t.when));
});
