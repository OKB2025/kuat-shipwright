'use strict';
/* 2026-12-28 (user「中隊と大隊も作る」; docs/army-company-moves-2026-12-28.md): the Imperial Army is led by its companies. Two go in front and one behind; they go in columns and open into line before the enemy; a worn company is
   relieved; the headquarters' vehicles are the reserve; what the men of a garrison got out of strikes together; the guns keep away from their own men. Who wins how often is in the document. */
const {test} = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
const root = path.resolve(process.env.KS_TEST_ROOT || path.join(__dirname, '..')), x = vm.createContext({console, structuredClone, performance});
for (const f of ['data/reference.js', 'data/imperial2.js', 'data/user-examples.js', 'data/fleet.js', 'js/core.js']) vm.runInContext(fs.readFileSync(path.join(root, f), 'utf8'), x, {filename: f});
const G = vm.runInContext('Ground', x), M = G.MARCH, hyp = Math.hypot, jp = /[぀-ヿ㐀-鿿]/, FLAT = {at: () => [0, null]};
const clash = (a, d, mission, seed, armies) => { const b = G.createBattle(G.clashConfig(a, d, {seed, kind: 2, land: FLAT, mission, armies}));G.start(b);return b; };
const army = (d, mission, seed) => clash('empire', d, mission, seed, ['empireArmy', null]), coNo = u => u.co ? +u.co.split('/').pop() : null, mean = l => [0, 1].map(i => l.reduce((n, u) => n + u.pos[i], 0) / l.length);
const veh = (b, side = 0) => b.units.filter(u => u.side === side && u.kind === 'veh' && u.n > 0 && u.landed);

test('two companies in front, the third behind, the headquarters as the reserve, the missiles against vehicles; other armies have no such companies', () => {
 const b = army('cis', 'front', 4), C = G.companies(b, b.sides[0]);assert.deepEqual([...C].map(c => [c.name, c.e]), [['第1戦闘中隊', 0], ['第2戦闘中隊', 0], ['第3戦闘中隊', 1]]);
 const of = e => veh(b).filter(u => u.ech === e);assert.ok(of('res').length >= 1 && of('res').every(u => /大隊本部|Chariot/.test(u.name)));assert.deepEqual([...new Set(of('at').map(u => u.key))], ['dv_broadsword_mavr_missile']);assert.ok(of('back').every(u => !u.co));
 // Every company has tanks and carriers, and stands for itself where the battle begins.
 const at = [0, 1, 2].map(i => { const l = veh(b).filter(u => coNo(u) === i);assert.ok(l.some(u => u.apc) && l.some(u => !u.apc));return mean(l)[0]; });assert.ok(at[0] < at[2] - 100 && at[2] < at[1] - 100, 'the second echelon between the two: ' + at.map(Math.round).join());
 for (const [f, d, armies] of [['empire', 'cis', ['empire', null]], ['republic', 'cis', null], ['cis', 'republic', null]]) { const q = clash(f, d, 'front', 4, armies);for (const sd of q.sides) assert.equal(G.companies(q, sd).length, 0, f); }
});

test('from far they go in a column to each company, then by platoons, and open into line before they meet the enemy', () => {
 const b = army('republic', 'maneuver', 1), seen = [];let long = 0;while (!b.result && b.time < 700) { G.step(b, 1);const sd = b.sides[0];if (sd.how && sd.how !== seen.at(-1)) seen.push(sd.how);
  if (sd.how === 'file') for (const i of [0, 1]) { const p = veh(b).filter(u => u.ech === 0 && coNo(u) === i && !u.apc && u.order.type !== 'attack');if (p.length < 4) continue;assert.ok(p.every(u => u.form.want === 'column'));for (const a of p) for (const q of p) long = Math.max(long, hyp(a.pos[0] - q.pos[0], a.pos[1] - q.pos[1])); }
  if (sd.how === 'line') for (const u of veh(b)) if (u.ech === 0 && !u.apc && u.order.type === 'capture') assert.equal(u.form.want, 'wedge'); }
 assert.ok(seen.indexOf('file') >= 0 && seen.lastIndexOf('line') > seen.indexOf('file'), seen.join());assert.ok(long > 250, `a column ${Math.round(long)} m long`);
});

test('the second echelon keeps its distance and goes through a worn company, which falls back; the reserve goes in when there is no other', () => {
 const b = army('cis', 'maneuver', 15), sd = b.sides[0];while (!sd.off || b.time < 200) G.step(b, 1);const C = G.companies(b, sd), D = Math.min(M.most, M.deep * 4000);assert.equal(Math.round(D), 760);
 const y = e => mean(veh(b).filter(u => u.ech === e && !u.apc))[1];while (b.time < 300) G.step(b, 1);assert.ok(y(1) - y(0) > 300, `${Math.round(y(1) - y(0))} m behind`);
 // The first company loses most of its vehicles.
 const kill = c => { for (const u of veh(b).filter(u => u.co === c.id && !u.apc).sort((p, q) => p.n * p.hpEach - q.n * q.hpEach)/* 2026-12-30 its lightest platoon is left: the third company has no heavy tanks any more (docs/ground-echelons-2026-12-30.md) */.slice(1)) { u.n = 0;u.line.length = 0;u.wait.length = 0; } };const first = C.find(c => c.e === 0);sd.went = -1e9;kill(first);const t = b.time;while (first.e === 0 && b.time < t + 20 && !b.result) G.step(b, 1);
 assert.equal(first.e, 1, 'it is relieved');assert.equal(C.filter(c => c.e === 0).length, 2);assert.ok(b.log.some(l => /と交代して前へ出る/.test(l.text)));
 // Then the other two as well: the reserve is all there is.
 for (const c of C.filter(c => c.e === 0)) kill(c);sd.went = -1e9;const t2 = b.time;while (!sd.resOut && b.time < t2 + 20 && !b.result) G.step(b, 1);assert.ok(sd.resOut || b.result, 'the reserve goes in');
});

test('the guns fire no nearer to the men than 400 m, to carriers 300 and to tanks 200', () => {
 let n = 0, near = 1e9;for (const seed of [4, 6]) { const b = army('cis', 'front', seed), F = b.sides[0].fires, left = new Map(F.guns.map(g => [g.id, g.left]));
  while (!b.result && b.time < 300) { const own = b.units.filter(u => u.side === 0 && u.n > 0 && u.landed && !u.in).map(u => [[...u.pos], M.safe[u.kind !== 'veh' ? 0 : u.apc ? 1 : 2]]);G.step(b, 1);
   for (const g of F.guns) { if (g.left === left.get(g.id)) continue;left.set(g.id, g.left);const q = F.plan.find(q => q.id === g.lay?.id);if (!q) continue;n++;for (const [p, m] of own) near = Math.min(near, hyp(p[0] - q.at[0], p[1] - q.at[1]) - m); } } }
 assert.ok(n >= 10, n + ' volleys');assert.ok(near > -40/* what they went in that second */, `${Math.round(near)} m within it`);assert.deepEqual([...M.safe], [400, 300, 200]);
});

test('a garrison has a company at each objective, and what its men got out of strikes together where the enemy is nearest', () => {
 let together = 0;for (const seed of [3, 5]) { const b = clash('cis', 'empire', 'sweep', seed, [null, 'empireArmy']), C = G.companies(b, b.sides[1]);const home = C.map(c => new Set(veh(b, 1).filter(u => u.co === c.id).map(u => u.home)));assert.ok(home.every(h => h.size === 1), 'one objective to a company');assert.equal(new Set(home.map(h => [...h][0])).size, C.length);
  while (!b.result && b.time < 900) { G.step(b, 1);const cars = veh(b, 1).filter(u => u.apc && u.order.type === 'attack');if (cars.length > 1 && new Set(cars.map(u => u.order.target)).size === 1) together++; } }
 assert.ok(together > 10, `${together} s`);
});

test('what it says has English words', () => {
 const lang = fs.readFileSync(path.join(root, 'js/lang-en.js'), 'utf8'), core = fs.readFileSync(path.join(root, 'js/core.js'), 'utf8');for (const w of ['中隊ごとの縦隊で進む', '小隊ごとの縦隊に開く', '横に開く', 'と交代して前へ出る', '予備を前へ出す']) { assert.ok(core.includes(w), w);const l = lang.split('\n').find(l => l.includes(w + '":'));assert.ok(l && !jp.test(l.split('": "')[1]), w); }
});

test('a landing keeps its fighter cover, and its headquarters stays the reserve after the last wave', () => {
/* 2026-12-30 expectation changed (user「強襲するのはウォーカー部隊のストームトルーパー兵団では？ 陸軍はすでに上陸して拠点化した状態から進むのでは？」):in the sweep the Army drives out from its base, no craft; was sweep. Chosen by hand it still comes down by craft */
 const b = army('cis', 'assault', 1), sd = b.sides[0], seen = new Set();b.support = {side: 0, ships: [], busy: 0, strike: 4, cover: 8, craft: {strike: null, cover: null}};
 while (!b.result && b.time < 420) { G.step(b, 1);for (const a of b.airs) if (a.pass) seen.add(a); }
 assert.ok(seen.size >= 1, 'fighters pass over the craft');assert.ok(sd.sent > 0, 'waves have flown');const hq = b.units.filter(u => u.side === 0 && u.kind === 'veh' && /大隊本部/.test(u.name));assert.ok(hq.length && (sd.resOut || hq.every(u => u.ech === 'res')), hq.map(u => u.ech).join());
});

test('what the player orders by hand stands: the order of a platoon in a company that relieves another, and the formation', () => {
 const b = army('cis', 'maneuver', 15), sd = b.sides[0];G.command(b, 0, 'assist');while (b.time < 60) G.step(b, 1);const C = G.companies(b, sd), l = veh(b).filter(u => !u.apc), first = l.filter(u => u.co === C[0].id), one = l.find(u => u.co === C[2].id);
 G.formation(b, first.map(u => u.id), 'abreast');G.order(b, [one.id], {type: 'move', to: [300, 3500]});for (let i = 0; i < 20; i++) G.step(b, 1);assert.ok(first.every(u => u.form.want === 'abreast'));
 for (const u of first.slice(1)) { u.n = 0;u.line.length = 0;u.wait.length = 0; }
 sd.went = -1e9;while (!b.log.some(e => /交代/.test(e.text)) && b.time < 200) { G.step(b, 1);if (b.time < 130) assert.equal(one.order.type, 'move'); }
 assert.ok(one.byHand);assert.notEqual(one.order.type, 'hold');
});

test('a regiment without such companies beside the Army keeps its own two echelons', () => {
 const cfg = G.clashConfig('empire', 'cis', {seed: 1, kind: 2, land: FLAT, mission: 'front', armies: ['empireArmy', null], mass: [1, 2]});cfg.sides[0].forces = G.forcesFromRegiments([G.makeArmy('empire', 'empire'), G.makeArmy('empire', 'empireArmy')], 'empire', 'x');
 const b = G.createBattle(cfg);G.start(b);for (let i = 0; i < 40; i++) G.step(b, 1);const w = veh(b).filter(u => /^(atat|atst|dv_at_)/.test(u.key));assert.ok(w.length > 8 && w.every(u => u.ech === 0 || u.ech === 1), [...new Set(w.map(u => u.ech))].join());
});
