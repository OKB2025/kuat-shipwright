'use strict';
// 2026-12-30 (docs/ground-unlimited-2026-12-30.md) A siege and a drive out of a base on the land without an edge: the plan drawn before lies on the ground that is fought on, at every attempt; the base lies farther off; the Army waits as long as the stormtroopers need to get there.
const {test} = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), onPost = require('./helpers/on-post.cjs'), vm = require('node:vm');
const root = path.resolve(process.env.KS_TEST_ROOT || path.join(__dirname, '..')), context = vm.createContext({console, structuredClone, performance, navigator: {language: 'en-US'}});
for (const f of ['data/reference.js', 'data/imperial2.js', 'data/fleet.js', 'js/core.js', 'js/lang-en.js', 'js/i18n.js']) vm.runInContext(fs.readFileSync(path.join(root, f), 'utf8'), context, {filename: f});
const {C, R, G, D, I} = vm.runInContext('({C:Core,R:Rts,G:Ground,D:YardFleetData.designs,I:globalThis.KSI18n})', context), plain = v => JSON.parse(JSON.stringify(v));
const design = k => ({key: k, name: k, faction: D[k].faction, p: C.emptyDesignProfile(C.referenceSpeedProfile(D[k].p, k)), info: D[k].info}), WLC = require('./helpers/test-lander.cjs')(R)/* 2026-12-29 the game's Walker Landing Craft is gone; the tests keep its figures */;
function force(n, from = R.STORM_REGIMENT ? {...R.STORM_REGIMENT} : null) { const r = R.makeRegiment('empire', '第1連隊', from);r.battalions = r.battalions.map(b => ({...b, companies: b.companies.filter(() => n-- > 0)})).filter(b => b.companies.length);return [r]; }
const ship = (key, name, o = {}) => ({design: key, name, air: o.air || [], ground: o.ground || [], troops: 0, landers: []}), troopShip = name => ship('procursator', name, {ground: force(8), air: [{craft: WLC, n: 4}]});
function world(more = [], {siege = {}, st, attacker = 0, come: list, ...o} = {}) {
 const fleet = (l, n) => ({ctgs: [{name: n, tgs: [{name: n + '群', ships: l}]}]}), come = list || [troopShip('P')], hold = [ship('munificent', 'M'), ...more], keys = new Set([...come, ...hold].map(s => s.design)), f = ['empire', o.foe || 'cis'], l = [fleet(come, '甲'), fleet(hold, '乙')];if (attacker) { f.reverse();l.reverse(); }
 const w = R.createWorld({region: 'kuat', seed: 7, designs: [...keys].map(design), siege: {attacker, fort: 1, shield: true, ...siege}, sides: f.map(faction => ({faction, ai: !!o.ai})), fleets: l});for (const u of w.units.values()) delete u.warp;return w;
}
const unit = (w, n) => [...w.units.values()].find(u => u.name === n);const  plan = w => G.planOf(w, 0), stepOf = (w, act, site, obj) => plan(w).steps.find(q => q.act === act && (site == null || q.to?.site === site) && (obj == null || q.to?.obj === obj)), go = (w, n, ok) => { for (let i = 0; i < n && !w.result && !ok(); i++) { w.time += 2;onPost(w);R.skyShieldTick(w, 2);R.groundHooks.plan(w, 2);R.groundHooks.landing(w, 2);R.checkResult(w); }return ok(); }, who = u => ({ship: u.ship, ri: u.ri, bi: u.bi});
const big = name => { const r = R.makeRegiment('empire', '第1連隊', {...R.STORM_REGIMENT});return ship('procursator', name, {ground: [r], air: [{craft: WLC, n: 6}]}); };
const hyp = Math.hypot, FREE = {free: true, at: () => [0, null]}, posts = m => plain([m.objectives.map(o => o.pos), m.lz, m.plan]);R.groundHooks.land = () => ({kind: 2, land: FREE});
const siege = (o = {}) => { const w = world([], {come: [big('P'), ship('imperial2', 'I')], siege: {shield: false, ...o.siege}});unit(w, 'M').sys = null;return w; };

test('the plan’s field is the battle’s, whoever comes down first, and the same at the next attempt when many are lost', () => {
 const w = siege(), f = G.planField(w), was = posts(f.map);assert.ok(f.map.free);assert.equal(w.siege.lay, undefined, 'to look changes nothing');const L = G.orderLanding(w, unit(w, 'P').group, {assist: true}).landing;assert.deepEqual(posts(L.b.map), was);assert.equal(f.lz, L.b.sides[0].lz);assert.deepEqual(plain(G.planField(w).map.plan), was[2]);
 w.siege.landing = null;for (const c of unit(w, 'P').ground[0].battalions.flatMap(b => b.companies)) { c.vehicles = {};c.troops = Math.ceil(c.troops / 4); }assert.deepEqual(posts(G.planField(w).map), was);assert.deepEqual(plain(JSON.parse(JSON.stringify(w.siege.lay))), plain(w.siege.lay));
 const g = siege({siege: {shield: true}}), q = G.planField(g, 'generator');assert.ok(q.map.free && q.goal);
});
test('sent to a place far beyond the old field by hand, they go there; the plan goes on after it', () => {
 const w = siege(), p = G.planDraft(w, 0);for (const q of p.steps) if (q.act === 'bombard') q.s = 20;assert.ok(G.planSet(w, 0, p));assert.ok(go(w, 900, () => stepOf(w, 'land', 'fort').state === 'done'), JSON.stringify(plan(w).steps.map(q => q.act + q.state)));
 const b = w.siege.landing.b, one = G.planInfo(w, 0).units[0], of = () => b.units.filter(u => u.side === 0 && u.n > 0 && u.landed && u.src.bi === one.bi && !u.in && !u.join), lz = b.map.lz, to = [lz[0] - 5000, lz[1] + 900];assert.ok(G.armyOrder(w, 0, {who: [who(one)], act: 'goal', to: {at: to}}).ok);go(w, 10, () => false);
 const sent = of().filter(u => u.order.type === 'move');assert.ok(sent.length && sent.every(u => hyp(u.order.to[0] - to[0], u.order.to[1] - to[1]) < 900), sent.map(u => u.order.to.map(Math.round)).join(' '));assert.ok(b.map.objectives.every(o => o.pos.every(Number.isFinite)));
 assert.ok(G.armyOrder(w, 0, {who: [who(one)], act: 'go'}).ok);go(w, 10, () => false);assert.ok(of().some(u => u.order.type === 'capture' || u.order.type === 'attack'));
});
test('from its base an army has half as far again to go, and is there with its trains', () => {
 const make = armies => G.createBattle(G.clashConfig('empire', 'cis', {seed: 5, kind: 2, land: FREE, mission: 'sweep', armies})), a = make(['empireArmy', 'cis']), P = a.map.plan;assert.ok(a.map.out && a.sides[0].depth && !a.sides[0].lift);assert.ok(Math.abs(P.land - (P.raid ? 1.2 : 2.6) * P.R * G.BASE.far) < 1, `${P.land}`);
 const o = a.map.objectives[2].pos, off = hyp(a.map.lz[0] - o[0], a.map.lz[1] - o[1]);assert.ok(off > .7 * P.land && off < 1.4 * P.land, `${off}`);G.start(a);const own = a.units.filter(u => u.side === 0 && !u.guns_/* they stand farther back */);assert.ok(own.some(u => u.train != null) && own.every(u => !(u.pending > 0)));for (const u of own) assert.ok(hyp(u.pos[0] - a.map.lz[0], u.pos[1] - a.map.lz[1]) < P.land, `${u.name} ${u.pos}`);
 assert.ok(!make(['republic', 'cis']).map.out);
});
test('the Army waits until the stormtroopers, who have kilometres to walk, hold a place', () => {
 const inf = {kind: 'inf', troops: 36, n: 1}, run = (foe, t) => { const c = G.clashConfig('empire', 'cis', {seed: 3, kind: 6, land: FREE, mission: 'assault'});c.sides[0].forces = [...Array.from({length: 6}, () => ({...inf})), {...inf, second: true}];if (foe) c.sides[1].forces = foe;delete c.mission;const b = G.createBattle(c);G.start(b);while (b.time < t && !b.result && !b.sides[0].base) G.step(b, 1);return b; };
 const b = run([{kind: 'inf', troops: 10, n: 1, obj: 0}], 9000);assert.equal(b.sides[0].base, 'held', `${b.time}`);assert.ok(b.time > 900, `${b.time} s: they had to walk there`);for (let i = 0; i < 400; i++) G.step(b, 1);assert.ok(b.units.some(u => u.side === 0 && u.second && u.n > 0));
});
