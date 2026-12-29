'use strict';
/* 2026-12-28 (user「最初に艦隊の動きを含めて大きな作戦図を作る。その後小修正の命令をわかりやすいUIで出来るように」; docs/operation-plan-2026-12-28.md): one plan of ordered steps for the fleet and the troops, both follow it, and small corrections change it while it goes on. */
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
const plan = w => G.planOf(w, 0), stepOf = (w, act, site, obj) => plan(w).steps.find(q => q.act === act && (site == null || q.to?.site === site) && (obj == null || q.to?.obj === obj)), go = (w, n, ok) => { for (let i = 0; i < n && !w.result && !ok(); i++) { w.time += 2;onPost(w);R.skyShieldTick(w, 2);R.groundHooks.plan(w, 2);R.groundHooks.landing(w, 2);R.checkResult(w); }return ok(); }, who = u => ({ship: u.ship, ri: u.ri, bi: u.bi});
const big = name => { const r = R.makeRegiment('empire', '第1連隊', {...R.STORM_REGIMENT});return ship('procursator', name, {ground: [r], air: [{craft: WLC, n: 6}]}); };
// Over the planet with the enemy's ships gone; the fortress alone, as the generator is not the matter here.
function ashore(P = null) { const w = world([], {come: [big('P'), ship('imperial2', 'I')], siege: {shield: false}});unit(w, 'M').sys = null;const p = P ? P(w, G.planDraft(w, 0)) : G.planDraft(w, 0);for (const q of p.steps) if (q.act === 'bombard') q.s = 20;assert.ok(G.planSet(w, 0, p));assert.ok(go(w, 700, () => stepOf(w, 'land', 'fort').state === 'done'), JSON.stringify(plan(w).steps.map(q => q.act + q.state + (q.why || ''))));return w; }

test('the draft: the way in, the enemy’s ships, the shield, its generator and then the fortress, one after another; the last of four battalions is kept back; plain data', () => {
 const w = world([], {come: [big('P'), ship('imperial2', 'I')]}), p = G.planDraft(w, 0), acts = p.steps.map(q => q.act + (q.to?.site?.[0] || ''));assert.deepEqual(plain(acts), ['sky', 'shield', 'bombardg', 'landg', 'advanceg', 'bombardf', 'landf', 'advancef', 'advancef', 'advancef']);
 assert.deepEqual(plain(p), JSON.parse(JSON.stringify(p)));assert.ok(p.steps.every((q, i) => q.state === 'wait' && q.after.length === (i ? 1 : 0)));assert.deepEqual(plain(new Set(p.steps.filter(q => q.to?.site === 'fort' && q.act === 'advance').map(q => q.to.obj)).size), 3);
 const army = G.planArmy(w, 0);assert.equal(army.length, 4);assert.deepEqual(plain(p.roles), [{who: [{ship: army[3].ship, ri: 0, bi: 3}], role: 'reserve'}]);assert.equal(p.steps.at(-1).who.length, 3);assert.equal(G.planDraft(w, 1), null, 'not for the defender');assert.equal(w.siege.landing, null);
});
test('the ground of the plan is the ground of the battle', () => {
 const w = world([], {come: [big('P'), ship('imperial2', 'I')], siege: {shield: false}}), f = G.planField(w), at = plain(f.map.objectives.map(o => o.pos));unit(w, 'M').sys = null;const b = G.orderLanding(w, unit(w, 'P').group, {assist: true}).landing.b;assert.deepEqual(plain(b.map.objectives.map(o => o.pos)), at);assert.equal(f.lz, b.sides[0].lz);assert.ok(f.forts.length > 0);
});
// (docs/planet-biomes-2026-12-28.md) a place on the planet chosen in the plan: to.place, the direction from its middle
test('the landing goes to the place the plan names', () => {
 const go = place => { const w = world([], {come: [big('P'), ship('imperial2', 'I')], siege: {shield: false}}), p = plain(G.planDraft(w, 0));unit(w, 'M').sys = null;for (const q of p.steps) if (q.act === 'land') q.to = {...q.to, place};G.planSet(w, 0, p);for (let i = 0; i < 400 && !w.siege.landing; i++) R.step(w, 1);return {w, b: w.siege.landing.b}; };
 const n = [0, .2, 1], {w, b} = go(n), f = G.planField(w, 'fort', n);assert.equal(b.planet.place, G.groundOf(w, w.siege.sys, 1, n).where.place);assert.deepEqual(plain(f.map.objectives.map(o => o.pos)), plain(b.map.objectives.map(o => o.pos)));assert.ok(go([0, 0, 0]).b, 'nowhere: by chance');
});
test('what cannot be is left out, what nobody here knows is kept, and a ring of steps is opened', () => {
 const w = world([], {come: [big('P')]});assert.equal(G.planSet(w, 0, {steps: [{id: 'a', act: 'dance'}]}), false);assert.equal(G.planSet(w, 1, G.planDraft(w, 0)), false);
 assert.ok(G.planSet(w, 0, {steps: [{id: 'a', act: 'land', to: {site: 'fort'}, after: ['c', 'zz'], relay: 7}, {id: 'b', act: 'advance', to: {obj: 1}, after: ['a']}, {id: 'c', act: 'advance', to: {obj: 2}, after: ['b']}, {id: 'c', act: 'sky'}], places: [{id: 'q', kind: 'train', at: [1, 2]}], relief: [{id: 'r', order: []}]}));
 const p = plan(w);assert.equal(p.steps.length, 3);assert.equal(p.steps[0].relay, 7);assert.ok(p.steps.some(q => !q.after.length));assert.equal(p.places[0].kind, 'train');assert.equal(p.relief.length, 1);assert.ok(G.planSet(w, 0, null));assert.equal(plan(w), null);
});
test('the steps begin in turn: nobody lands before the shield is broken, and the guns fire before the troops come down', () => {
 const w = world([], {come: [big('P'), ship('imperial2', 'I')]}), said = [];assert.ok(G.planSet(w, 0, G.planDraft(w, 0)));go(w, 20, () => false);assert.equal(stepOf(w, 'sky').state, 'on', 'the enemy’s ship is there');assert.equal(stepOf(w, 'shield').state, 'wait');unit(w, 'M').sys = null;go(w, 2, () => false);assert.equal(stepOf(w, 'shield').state, 'on');assert.equal(R.skyShieldInfo(w, w.siege.sys).fire[0], 'on', 'all the guns');assert.equal(w.siege.landing, null);
 breakIt(w);go(w, 2, () => false);const L = w.siege.landing, g = stepOf(w, 'bombard', 'generator');assert.ok(L?.gen && g.state === 'on');const until = g.until;assert.ok(go(w, 200, () => g.state === 'done' || stepOf(w, 'bombard', 'generator').state === 'done'));assert.ok(L.b.time >= until && !L.b.units.some(u => u.side === 0 && u.n > 0));assert.equal(stepOf(w, 'land', 'generator').state, 'on');
 assert.ok(go(w, 1200, () => stepOf(w, 'land', 'generator').state === 'done'));assert.equal(stepOf(w, 'advance', 'generator').state, 'on');
});
test('each battalion goes for its own objective, those without a turn wait, and the reserve stays back', () => {
 const w = ashore((w, p) => { const adv = p.steps.filter(q => q.act === 'advance'), land = p.steps.find(q => q.act === 'land'), all = adv[0].who;adv.forEach((q, i) => { q.who = [all[i]];if (i < 2) q.after = [land.id]; });return p; }), b = w.siege.landing.b, adv = plan(w).steps.filter(q => q.act === 'advance');go(w, 30, () => false);
 const at = i => b.units.filter(u => u.side === 0 && u.n > 0 && u.landed && u.src.bi === (i === 3 ? 3 : adv[i].who[0].bi)), force = i => [...new Set(at(i).map(u => u.force))], goal = us => us.filter(u => u.order.type === 'capture').map(u => u.order.obj);for (const i of [0, 1]) { assert.deepEqual(force(i), ['o' + adv[i].to.obj]);assert.ok(goal(at(i)).every(o => o === adv[i].to.obj)); }assert.ok(goal([...at(0), ...at(1)]).length > 0);assert.equal(adv[2].state, 'wait');for (const i of [2, 3]) { assert.ok(at(i).length > 0);assert.deepEqual(force(i), [undefined], 'its turn has not come; the reserve');assert.ok(at(i).every(u => u.order.type === 'hold')); }
 const I = G.planInfo(w, 0);assert.equal(I.units.length, 4);assert.equal(I.units.find(u => u.bi === 3).role, 'reserve');assert.ok(I.units.every(u => u.name && u.left > 0));assert.deepEqual(plain(I), JSON.parse(JSON.stringify(I)));assert.ok(I.steps.find(q => q.id === adv[0].id).name.endsWith('を取る'));
});
test('small corrections: another goal, stop, hurry, the reserve, fire from a ship, and back to the plan', () => {
 const w = ashore(), b = w.siege.landing.b, I = () => G.planInfo(w, 0).units, [one, , , last] = I(), of = q => b.units.filter(u => u.side === 0 && u.n > 0 && u.landed && u.src.bi === q.bi && !u.in && !u.join), first = plan(w).steps.find(q => q.act === 'advance' && q.state === 'on').to.obj, other = (first + 1) % 3;go(w, 10, () => false);assert.ok(of(one).length > 0);
 assert.ok(G.armyOrder(w, 0, {who: [who(one)], act: 'goal', to: {obj: other}}).ok);go(w, 10, () => false);assert.ok(of(one).filter(u => u.order.type === 'capture').every(u => u.order.obj === other) && of(one).some(u => u.order.type === 'capture'));assert.ok(I()[0].corrected);
 assert.ok(G.armyOrder(w, 0, {who: [who(one)], act: 'stop'}).ok);go(w, 10, () => false);assert.ok(of(one).every(u => u.order.type === 'hold'), of(one).map(u => u.order.type).join());
 assert.ok(G.armyOrder(w, 0, {who: [who(one)], act: 'goal', to: {at: [1500, 1500]}}).ok);go(w, 10, () => false);assert.ok(of(one).some(u => u.order.type === 'move'));
 assert.ok(G.armyOrder(w, 0, {who: [who(one)], act: 'go'}).ok);go(w, 10, () => false);assert.ok(!I()[0].corrected);assert.ok(of(one).filter(u => u.order.type === 'capture').every(u => u.order.obj === first));
 assert.ok(G.armyOrder(w, 0, {who: [who(one)], act: 'rush'}).ok);go(w, 5, () => false);assert.ok(of(one).every(u => u.hurry));
 assert.ok(G.armyOrder(w, 0, {who: [who(one)], act: 'reserve'}).ok);go(w, 10, () => false);assert.equal(I().find(u => u.bi === last.bi).obj, first);const no = G.armyOrder(w, 0, {who: [who(one)], act: 'reserve'});assert.ok(!no.ok && no.why);
 const s = G.planInfo(w, 0).ships.find(q => q.ready);assert.ok(s);assert.ok(G.armyOrder(w, 0, {who: [who(one)], act: 'support', ship: s.id}).ok);b.shells = [];go(w, 15, () => b.shells?.length);const q = b.map.objectives[first].pos, at = b.shells.filter(x => x.ship === s.id);assert.ok(at.length && Math.hypot(at.reduce((n, x) => n + x.at[0], 0) / at.length - q[0], at.reduce((n, x) => n + x.at[1], 0) / at.length - q[1]) < 200);
 for (const o of [{who: [], act: 'stop'}, {who: [who(one)], act: 'goal', to: {obj: 9}}, {who: [who(one)], act: 'support', ship: 'nobody'}]) { const r = G.armyOrder(w, 0, o);assert.ok(!r.ok && r.why, JSON.stringify(o)); }
});
test('a step changed while the plan goes on; one that is over stays as it was', () => {
 const w = ashore(), adv = () => plan(w).steps.filter(q => q.act === 'advance'), [a, c] = adv(), was = a.to.obj;assert.equal(a.state, 'on');assert.ok(G.planEdit(w, 0, a.id, {to: {site: 'fort', obj: c.to.obj}}));assert.equal(adv()[0].to.obj, c.to.obj);assert.equal(adv()[0].state, 'on');assert.notEqual(was, c.to.obj);assert.equal(G.planEdit(w, 0, stepOf(w, 'land', 'fort').id, {after: []}), false);assert.equal(G.planEdit(w, 0, 'none', {}), false);
});
test('a force that is destroyed fails its step; when nothing more can come of the plan, the rest goes on as the AI leads it', () => {
 const w = ashore((w, p) => { const adv = p.steps.filter(q => q.act === 'advance');adv.forEach(q => { q.who = [adv[0].who[0]]; });return p; }), b = w.siege.landing.b;for (const u of b.units) if (u.side === 0 && u.src?.bi === 0) { u.n = 0;u.pending = 0; }go(w, 3, () => false);assert.equal(plan(w).steps.find(q => q.act === 'advance').state, 'stuck');assert.ok(plan(w).over);go(w, 10, () => false);assert.ok(b.units.some(u => u.side === 0 && u.n > 0 && u.order.type === 'capture'), 'they go on');assert.equal(Object.keys(b.sides[0].tasks).length, 0);
});
test('without a plan nothing is different, and one can be waited for by a condition of somebody else’s', () => {
 const w = world([], {come: [big('P'), ship('imperial2', 'I')], siege: {shield: false}});assert.equal(w.plans, undefined);assert.equal(G.planInfo(w, 0).over, null);const p = G.planDraft(w, 0);let open = false;G.PLAN_WHEN.testFuel = () => open;p.steps[0].when = [{k: 'testFuel', v: .3}];assert.ok(G.planSet(w, 0, p));go(w, 3, () => false);assert.equal(plan(w).steps[0].state, 'wait');open = true;go(w, 3, () => false);assert.equal(plan(w).steps[0].state, 'on');delete G.PLAN_WHEN.testFuel;
});
test('a correction to an objective is over when it is taken: they go on with the plan; and after a stop they can be sent to the same place again', () => {
 const w = ashore(), b = w.siege.landing.b, one = G.planInfo(w, 0).units[0], adv = () => plan(w).steps.filter(q => q.act === 'advance'), a = adv()[0].to.obj, next = adv()[1].to.obj, of = () => b.units.filter(u => u.side === 0 && u.n > 0 && u.landed && u.src.bi === one.bi && !u.in && !u.join);assert.ok(G.armyOrder(w, 0, {who: [who(one)], act: 'rush'}).ok);b.map.objectives[a].owner = 0;go(w, 10, () => false);assert.equal(adv()[1].state, 'on');assert.equal(b.sides[0].tasks[one.key].obj, next);assert.ok(!G.planInfo(w, 0).units[0].corrected);
 for (let i = 0; i < 2; i++) { assert.ok(G.armyOrder(w, 0, {who: [who(one)], act: 'goal', to: {at: [1500, 1500]}}).ok);go(w, 6, () => false);assert.ok(of().some(u => u.order.type === 'move'), 'time ' + i);assert.ok(G.armyOrder(w, 0, {who: [who(one)], act: 'stop'}).ok);go(w, 6, () => false);assert.ok(of().every(u => u.order.type === 'hold')); }
 assert.ok(G.armyOrder(w, 0, {who: [who(one)], act: 'support'}).near >= 0, 'where the plan has them go');assert.ok(G.planSet(w, 0, null));assert.equal(b.sides[0].byPlan, undefined);
});
test('landed by hand, or a plan made when they are down: what was to come before is passed over, and they go for their objectives', () => {
 for (const late of [false, true]) {
  const w = world([], {come: [big('P'), ship('imperial2', 'I')]}), p = G.planDraft(w, 0);if (!late) assert.ok(G.planSet(w, 0, p));breakIt(w);const L = G.orderLanding(w, unit(w, 'P').group, {assist: true}).landing;assert.ok(L && !L.gen);if (late) { for (let i = 0; i < 900 && !L.b.units.some(u => u.side === 0 && u.n > 0 && u.landed); i++) G.step(L.b, 1);assert.ok(G.planSet(w, 0, p)); }
  assert.ok(go(w, 700, () => plan(w).steps.some(q => q.act === 'advance' && q.to.site === 'fort' && q.state === 'on')), JSON.stringify(plan(w).steps.map(q => q.act + q.state)));assert.equal(stepOf(w, 'advance', 'generator').skip, true);go(w, 10, () => false);assert.ok(L.b.units.some(u => u.side === 0 && u.n > 0 && ['capture', 'attack'].includes(u.order.type)));
 }
});
test('whatever a page sends, nothing throws and the battle goes on', () => {
 const w = ashore(), P = G.planDraft(w, 0), key = who(G.planInfo(w, 0).units[0]);
 const odd = [{who: 'g1'}, {who: {role: 'x'}}, {who: [null]}, {who: [{ship: 1}]}, {to: null}, {to: {at: 5}}, {to: {obj: 9}}, {to: {obj: 'length'}}, {when: [{k: '__proto__'}, null, {k: 'time', v: 'x'}]}, {after: 'a'}, {s: NaN, yield: 77}, {f: () => 1}];
 for (const o of odd) { const p = plain(P);p.steps = p.steps.map(q => ({...q, ...o}));p.roles = [null, {role: 'reserve', who: {role: 'reserve'}}, {role: 'reserve', who: [null]}];G.planSet(w, 0, p);go(w, 3, () => false);G.planInfo(w, 0); }
 for (const p of [undefined, 5, 'x', [], {steps: [null, 5]}]) assert.equal(p === undefined ? G.planSet(w, 0, {}) : G.planSet(w, 0, p), false);assert.ok(G.planSet(w, 0, P));for (const o of [null, undefined, 5, {who: [null], act: 'stop'}, {who: [key], act: '__proto__'}, {who: [key], act: 'goal', to: {obj: 'length'}}, {who: [key], act: 'goal'}, {who: [key], act: 'reserve', to: [null]}, {who: [key]}]) assert.equal(G.armyOrder(w, 0, o).ok, false, JSON.stringify(o));
 for (const c of [null, 5, {to: 5}, {who: 7}]) G.planEdit(w, 0, 's9', c);go(w, 5, () => false);assert.ok(!w.siege.landing.b.result);
});
test('troops whose ship comes later go down to the battle under way', () => {
 const w = world([], {come: [big('P'), ship('imperial2', 'I'), big('Q')], siege: {shield: false}}), q = unit(w, 'Q'), g = R.splitGroup?.(w, q.group, [q.id]);unit(w, 'M').sys = null;const was = q.ground;q.ground = [];assert.ok(G.planSet(w, 0, G.planDraft(w, 0)));go(w, 30, () => false);const L = w.siege.landing;assert.ok(L && !L.units.includes(q.id));q.ground = was;go(w, 20, () => false);assert.ok(L.units.includes(q.id));assert.ok(L.b.units.some(u => u.src?.tag === q.id));
});
test('the Separatists’ line: the largest force draws up in it, and falls out when it is stopped', () => {
 R.groundHooks.land = () => ({kind: 2, land: {at: (x, y) => [20 * Math.sin(x / 500) * Math.cos(y / 640), null]}});let w;try { w = ashore(); } finally { R.groundHooks.land = null; }const b = w.siege.landing.b, sd = b.sides[0];sd.way = 'line';assert.ok(go(w, 600, () => b.units.some(u => u.side === 0 && u.rank)));const all = G.planInfo(w, 0).units.map(who);assert.ok(G.armyOrder(w, 0, {who: all, act: 'stop'}).ok);go(w, 6, () => false);assert.ok(!b.units.some(u => u.side === 0 && u.n > 0 && u.rank));
});
test('its texts in English', () => {
 const t = I?.t || (x => x);for (const s of [...Object.values(G.PLAN_ACTS), ...Object.values(G.PLAN_WHY), 'Aを取る', 'Bを取る', 'Cを取る', '発生装置を壊す', '部隊が壊滅', '艦が敵と交戦中で、地上を撃てません', '惑星シールドに阻まれています', '敵艦と交戦中']) assert.ok(!jp.test(t(s)), s);
});
test('found in review: what the plan points out is not the player’s word, and it does not wait for ever for a ship that never gets there', () => {
 const begin = () => { const w = world([], {come: [big('P'), ship('imperial2', 'I')]}), p = G.planDraft(w, 0);p.steps.find(q => q.act === 'bombard').to.at = [1500, 700];assert.ok(G.planSet(w, 0, p));breakIt(w);unit(w, 'M').sys = null;assert.ok(go(w, 20, () => stepOf(w, 'bombard', 'generator').state === 'on'));return w; };
 const w = begin(), b = w.siege.landing.b;assert.ok(go(w, 60, () => b.sides[0].mark));assert.equal(b.sides[0].mark.plan, true);assert.ok(G.bombard(b, 0, [1500, 700]));assert.equal(b.sides[0].mark.plan, undefined);
 const v = begin(), I = unit(v, 'I'), at = [I.pos[0] + 6e5, I.pos[1], 0], g = () => stepOf(v, 'bombard', 'generator');let t = 0;for (;t < 3000 && g().state === 'on' && !v.result; t += 2) { v.time += 2;I.pos = at.slice();R.skyShieldTick(v, 2);R.groundHooks.plan(v, 2);R.groundHooks.landing(v, 2); }
 assert.ok(g().state !== 'on', 'it goes on without them');assert.ok(t > G.PLAN.bombard, `${t}`);
});
