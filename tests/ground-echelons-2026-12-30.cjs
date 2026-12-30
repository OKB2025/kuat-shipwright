'use strict';
/* 2026-12-30 (user「帝国陸軍の地上戦の予備はどっちかというと快速の戦車部隊などで、歩兵には戦車を増強させて梯団に分けるのでは？ ストームトルーパーはウォーカーの重装甲でゴリ押す」; docs/ground-echelons-2026-12-30.md) */
const {test} = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
const root = path.resolve(process.env.KS_TEST_ROOT || path.join(__dirname, '..')), x = vm.createContext({console, structuredClone, performance});
for (const f of ['data/reference.js', 'data/imperial2.js', 'data/user-examples.js', 'data/fleet.js', 'js/core.js']) vm.runInContext(fs.readFileSync(path.join(root, f), 'utf8'), x, {filename: f});
const G = vm.runInContext('Ground', x), hyp = Math.hypot, plain = v => JSON.parse(JSON.stringify(v)), OPEN = {free: true, at: () => [0, null]};
const clash = (a, d, mission, seed, armies) => { const b = G.createBattle(G.clashConfig(a, d, {seed, kind: 2, land: OPEN, mission, armies}));G.start(b);return b; };
const own = (b, side) => b.units.filter(u => u.side === side && u.n > 0 && u.landed && u.kind === 'veh' && !u.guns_), mid = l => [0, 1].map(i => l.reduce((n, u) => n + u.pos[i], 0) / l.length), off = (p, q) => hyp(p[0] - q[0], p[1] - q[1]);

test('the battalion has the vehicles and men it had: two companies of infantry with the heavy tanks, a third that follows, and the fast tanks by themselves', () => {
 const r = G.makeArmy('empire', 'empireArmy'), C = r.battalions.flatMap(b => b.companies), n = {};for (const c of C) for (const [k, m] of Object.entries(c.vehicles)) n[k] = (n[k] || 0) + m;
 assert.equal(G.wholeOf('empireArmy'), 554);assert.deepEqual([n.dv_scythe_havr, n.dv_sabre_tank, n.dv_broadsword_mavr, n.dv_chariot_lavr_turret, n.dv_chariot_lavr_apc], [8, 12, 24, 18, 18]);
 const by = k => C.find(c => c.name === k);assert.deepEqual(plain(by('第1戦闘中隊').vehicles), plain(by('第2戦闘中隊').vehicles));assert.ok(by('第1戦闘中隊').vehicles.dv_scythe_havr === 4 && by('第1戦闘中隊').squads && !by('第3戦闘中隊').vehicles.dv_scythe_havr && by('第3戦闘中隊').squads);
 const q = by('快速戦車中隊');assert.deepEqual(plain(q.vehicles), {dv_sabre_tank: 12, dv_chariot_lavr_turret: 6});assert.equal(q.troops, 0);assert.equal(q.task, 'reserve');assert.ok(C.every(c => c === q || !c.task));
});
test('the fast tanks wait behind those in front until an objective is taken, then go through the gap at what lies behind', () => {
 const b = clash('empire', 'cis', 'front', 4, ['empireArmy', null]), sd = b.sides[0], res = () => own(b, 0).filter(u => u.task === 'reserve'), front = () => own(b, 0).filter(u => u.ech === 0 && !u.apc);let behind = 0, looked = 0;
 while (!b.result && sd.res?.at == null && b.time < 6000) { G.step(b, 1);if (b.time % 60 || !sd.off || !front().length || !res().length) continue;const o = b.map.objectives[sd.focus].pos;looked++;behind += off(mid(res()), o) > off(mid(front()), o); }
 assert.ok(sd.res?.at != null, 'it goes in');assert.ok(looked > 3 && behind / looked > .8, `${behind} of ${looked} times behind them`);assert.ok(b.map.objectives.some(o => o.owner === 0) || b.time - sd.res.t0 > 1800 || G.strength(b, 0) < sd.initial * .8/* 2026-12-31 (was .75) the rule is .7 of those in front, this is all of them */, 'not before there is a gap');assert.ok(b.log.some(l => /快速戦車の予備を突破口へ投入/.test(l.text)));
 const t = b.time;while (!b.result && b.time < t + 240) G.step(b, 1);if (!b.result) assert.ok(sd.res.prey, 'and has something to go for');
});
test('in defence they strike back at whoever has come in', () => {
 let went = 0;for (const seed of [2, 3, 5]) { const b = clash('empire', 'empire', 'front', seed, ['empire', 'empireArmy']), sd = b.sides[1];while (!b.result && sd.res?.at == null && b.time < 5000) { G.step(b, 1);if (sd.res?.at == null) for (const u of own(b, 1)) if (u.task === 'reserve') assert.notEqual(u.order.type, 'capture'); }
  if (sd.res?.at != null) { went++;assert.ok(b.log.some(l => /快速戦車の予備を逆襲に投入/.test(l.text)));break; } }assert.ok(went, 'at least once');
});
test('the stormtroopers have no second echelon: the heaviest walkers go first and the thin ones keep in their lee', () => {
 assert.equal(G.ARMIES.empire.way, 'storm');assert.ok(G.WAYS.storm);const b = clash('empire', 'republic', 'assault', 1, ['empire', null]), sd = b.sides[0], o = () => b.map.objectives[b.goal.obj].pos;let n = 0, bad = 0;
 while (!b.result && b.time < 3000) { G.step(b, 1);const l = own(b, 0);assert.ok(!sd.off || l.every(u => u.ech !== 1), 'one echelon');if (b.time % 60 || !sd.off) continue;const at = l.filter(u => u.key === 'at_at' || u.prof.armor.front > 120), thin = l.filter(u => u.prof.armor.front < 60 && u.order.type === 'capture');if (!at.length || !thin.length) continue;const van = Math.min(...at.map(u => off(u.pos, o())));for (const u of thin) { n++;bad += off(u.pos, o()) < van - 60; } }
 assert.ok(n > 20, n + ' looks');assert.ok(bad / n < .1, `${bad} of ${n} times before them`);
});
test('any side may be told to fight so, and the words are there in English', () => {
 const b = G.createBattle(G.clashConfig('republic', 'cis', {seed: 1, kind: 2, land: OPEN, mission: 'front', ways: ['storm', '']}));assert.equal(b.sides[0].way, 'storm');
 const en = fs.readFileSync(path.join(root, 'js/lang-en.js'), 'utf8');for (const k of ['重装甲の突破', '快速戦車中隊', '{0}：快速戦車の予備を突破口へ投入', '{0}：快速戦車の予備を逆襲に投入']) assert.ok(en.includes(`"${k}":`), k);
});
