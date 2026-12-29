'use strict';
/* 2026-12-28 (user「ベースデルタゼロができるといい」「勝ち、惑星は焦土」; docs/base-delta-zero-2026-12-28.md): the attacker's fleet burns the whole face of the planet: the siege is won, and the planet of no use to anyone. */
const {test} = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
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
function run(w, seconds, dt = 2) { for (let t = 0; t < seconds && !w.result; t += dt) { w.time += dt;R.skyShieldTick(w, dt);R.groundHooks.landing(w, dt);R.checkResult(w);if (w.result) R.groundHooks.landing(w, Infinity); } }
// All the fire it takes to break a whole one, a second at a time.
function breakIt(w, step = GEN.cap / 100) { let n = 0;while (!strike(w, step)) if (++n > 5000) assert.fail('it does not break');return (n + 1) * step; }
const sim = (w, seconds, dt = 2, stop = () => false) => { for (let t = 0; t < seconds && !w.result && !stop(); t += dt) { w.time += dt;R.skyShieldTick(w, dt);if (w.siege.bdz) R.bdzTick(w, dt);R.groundHooks.landing(w, dt);R.checkResult(w); } }, burn = (n = 1) => { const w = world([], {come: [troopShip('P'), ...Array.from({length: n - 1}, (_, i) => ship('imperial2', 'I' + i))], siege: {shield: false}});unit(w, 'M').sys = null;return w; };

test('who can order it, and when', () => {
 const w = world([], {come: [troopShip('P'), ship('imperial2', 'I')]});assert.equal(R.bdzCheck(w, 1).why, 'siege');assert.equal(R.bdzCheck(w, 0).why, 'shield');breakIt(w);unit(w, 'M').pos = unit(w, 'P').pos.map(v => v + 9000);assert.equal(R.bdzCheck(w, 0).why, 'enemy');unit(w, 'M').sys = null;assert.ok(R.bdzCheck(w, 0).ok);const L = G.orderLanding(w, unit(w, 'P').group);assert.ok(L.ok);assert.equal(R.bdzCheck(w, 0).why, 'landing', 'not on their own troops');
 assert.ok(Object.values(R.BDZ_WHY).every(Boolean));assert.equal(R.orderBdz(w, 0).ok, false);assert.equal(w.siege.bdz, undefined);
});
test('it takes as long as the ships need to pass over the planet: hours for one, less with more', () => {
 const one = R.bdzCheck(burn(1), 0).left, six = R.bdzCheck(burn(6), 0).left;near(one / 6, six, 1);assert.ok(one > 6 * 3600 && one < 14 * 3600, `${one / 3600} h`);const n = R.bdzNeed(burn(1), burn(1).siege.sys);assert.ok(n.tt > 300 && n.tt < 1000, String(n.tt));assert.ok(n.tt / n.soloS < .1, 'the energy is nothing to such ships');
});
test('the fortress goes first; then the whole face; the siege is won however long it takes, and the planet is of no use', () => {
 const w = burn(4), limit = w.siege.timeLimit = 3600;assert.ok(R.orderBdz(w, 0).ok);assert.equal(R.orderBdz(w, 0).why, 'on');assert.equal(G.landingCheck(w, unit(w, 'P').group).why, 'bdz');sim(w, 58);assert.ok(w.siege.force.length > 0);sim(w, 4);assert.equal(w.siege.force.length, 0);assert.equal(w.siege.bdz.done > 0 || w.siege.bdz.first >= R.BDZ.firstS, true);
 /* 2026-12-28 (user「実際にそこに射撃して」) the shots are its guns' own, each from its muzzle to the ground: was a drawn shot (lastShot.bdz) */{ const u = unit(w, 'P'), g = u.groundFire;assert.equal(u.fireMission.kind, 'bdz');assert.ok(g.shots.length && g.at[1] < u.pos[1] - 2e5 && g.shots.every(q => Math.hypot(...q.from.map((v, i) => v - u.pos[i])) < u.p.len), JSON.stringify(g)); }sim(w, 4000);assert.ok(!w.result, 'the clock stands still for it');const S = w.scars[w.siege.sys];assert.equal(S.length, 1);assert.equal(S[0].k, 'bdz');assert.ok(S[0].all > .1 && S[0].all < 1);const I = R.siegeInfo(w).bdz.on;assert.ok(I.left > 0 && I.ships === 4);
 sim(w, 40000, 10);assert.deepEqual([w.result.winner, w.result.reason], [0, 'burnt']);const sy = w.sector.systems[w.siege.sys];assert.ok(sy.burnt && sy.pop === 0 && sy.held == null);assert.equal(S[0].all, 1);assert.ok(said(w, /焦土になった/));assert.ok(!unit(w, 'P').fireMission && unit(w, 'P').order.type === 'group' && unit(w, 'P').order.mission === undefined);assert.ok(w.siege.timeLimit > limit);
});
test('with the shield broken: its generator goes with the fortress, and the shield does not come back', () => {
 const w = world([], {come: [troopShip('P'), ship('imperial2', 'I')]});unit(w, 'M').sys = null;breakIt(w);assert.ok(R.orderBdz(w, 0).ok);sim(w, 64);assert.equal(w.siege.gen.alive, false);assert.equal(info(w).state, 'down');sim(w, 900);assert.ok(w.siege.bdz.done > 0 && w.siege.bdz.why == null);
});
test('an enemy ship near, or no ship left: it stops, the clock runs again, and it goes on from there', () => {
 const w = burn(2), m = unit(w, 'M');assert.ok(R.orderBdz(w, 0).ok);sim(w, 200);const at = w.siege.bdz.done, limit = w.siege.timeLimit;assert.ok(at > 0);m.sys = w.siege.sys;m.pos = unit(w, 'P').pos.map(v => v + 5000);sim(w, 100);assert.equal(w.siege.bdz.done, at);assert.equal(w.siege.bdz.why, 'enemy');assert.equal(w.siege.timeLimit, limit);assert.ok(!unit(w, 'P').fireMission);m.sys = null;sim(w, 100);assert.ok(w.siege.bdz.done > at);
});
test('a fleet with nobody left to land can finish it; without the order a siege is what it was', () => {
 const w = burn(2);assert.ok(R.orderBdz(w, 0).ok);unit(w, 'P').ground = [];sim(w, 400);assert.ok(!w.result);const v = burn(2);unit(v, 'P').ground = [];sim(v, 400);assert.equal(v.result?.reason, 'spent');assert.equal(v.scars, undefined);
});
test('after a real fight the ships that beat the enemy count, and it goes through to the end by the battle’s own clock', () => {
 const w = R.createWorld({region: 'kuat', seed: 7, designs: ['imperial2', 'cr90'].map(design), siege: {attacker: 0, fort: 1}, sides: [{faction: 'empire', ai: false}, {faction: 'republic', ai: true}], fleets: [['imperial2', 'imperial2'], ['cr90']].map((l, i) => ({ctgs: [{name: 'c' + i, tgs: [{name: 't' + i, ships: l.map((k, j) => ship(k, k + j, i ? {} : {ground: force(4), air: [{craft: WLC, n: 2}]}))}]}]}))});const foe = () => [...w.units.values()].some(u => u.side === 1 && R.fighting(u));for (let i = 0; i < 1200 && foe() && !w.result; i++) R.tick(w, 1);assert.ok(!foe() && !w.result, JSON.stringify(w.result));
 for (let i = 0; i < 30; i++) R.tick(w, 1);const c = R.bdzCheck(w, 0);assert.ok(c.ok, c.text);assert.equal(c.ships, 2);assert.ok(R.orderBdz(w, 0).ok);for (let i = 0; i < 400; i++) R.tick(w, 1);assert.equal(w.siege.bdz.ships, 2);assert.ok(w.siege.bdz.done > 0 && !w.result);
});
test('what is burnt goes by the shots that were fired: a ship on the move, without power or told otherwise burns nothing', () => {
 const w = burn(2), I = unit(w, 'I0');assert.ok(R.orderBdz(w, 0).ok);sim(w, 100);assert.equal(w.siege.bdz.ships, 2);const at = w.siege.bdz.done;assert.ok(at > 0);
 for (const u of [unit(w, 'P'), I]) u.cruising = true;sim(w, 40);const still = w.siege.bdz.done;assert.ok(still - at < 40 * 2 / R.bdzNeed(w, w.siege.sys).soloS * .4, 'what had been fired already');assert.equal(w.siege.bdz.why, 'turn');for (const u of [unit(w, 'P'), I]) u.cruising = false;sim(w, 40);assert.ok(w.siege.bdz.done > still);
 R.orderUnit(w, I.id, {type: 'move', point: [5e4, 0, 0]});sim(w, 20);assert.equal(w.siege.bdz.ships, 1);assert.equal(I.order.type, 'move');
});
test('ships ordered away come back to it: left to themselves again, or where they were sent', () => {
 const w = burn(2), P = unit(w, 'P'), I = unit(w, 'I0');assert.ok(R.orderBdz(w, 0).ok);sim(w, 100);R.orderGroup(w, P.group, {type: 'move', point: [5e4, 0, 0]});R.bdzTick(w, 2);assert.ok(!P.fireMission && P.order.type === 'group', 'the order counts at once');sim(w, 60);const at = w.siege.bdz.done;assert.equal(w.siege.bdz.ships, 0);
 R.orderGroup(w, P.group, {type: 'auto'});sim(w, 60);assert.ok(w.siege.bdz.done > at && w.siege.bdz.why == null);R.orderGroup(w, P.group, {type: 'move', point: [5e4, 0, 0]});sim(w, 40);const mid = w.siege.bdz.done;for (const u of [P, I]) u.pos = [5e4, u.pos[1], 0];sim(w, 60);assert.ok(w.siege.bdz.done > mid);
 for (const u of [P, I]) R.orderUnit(w, u.id, {fire: false});sim(w, 40);const still = w.siege.bdz.done;sim(w, 40);assert.equal(w.siege.bdz.done, still);
});
test('the page: the button, the question before it, how far it is; in English too', () => {
 const app = fs.readFileSync(path.join(root, 'js/app.js'), 'utf8'), i = app.indexOf('const voyBdzTime'), j = app.indexOf('// What goes on overhead, for the ground battle', i);assert.ok(i > 0 && j > i);const x = vm.createContext({R, esc: s => String(s), num: (v, d = 0) => (+v).toFixed(d), T: s => s, toast: s => { x.said = s; }, el: {}, $: () => x.el});vm.runInContext(app.slice(i, j) + ';globalThis.html=voyBdzHTML;globalThis.ask=voyBdzAsk;', x);
 const w = burn(2);assert.match(x.html(R.siegeInfo(w)), /data-vgo="bdz"/);x.ask(w);assert.match(x.el.innerHTML, /data-vq="bdz"/);assert.match(x.el.innerHTML, /取り消せません/);R.orderBdz(w, 0);sim(w, 300);const over = R.siegeInfo(w);over.state = 'burnt';assert.equal(x.html(over), '');const h = x.html(R.siegeInfo(w));assert.match(h, /残り/);assert.ok(!/data-vgo/.test(h));x.ask(w);assert.ok(x.said);
 assert.match(app, /d\.vq === 'bdz'/);assert.match(app, /where === 'bdz'/);const t = I?.t || (s => s), text = s => s.replace(/<[^>]+>/g, '\n').split('\n').map(q => q.trim()).filter(q => jp.test(q));
 for (const s of [...text(h), ...text(x.el.innerHTML), ...Object.values(R.BDZ_WHY), G.LANDING_WHY.bdz, 'ベース・デルタ・ゼロを開始しました', 'ウラカントのベース・デルタ・ゼロ']) if (s !== 'ウラカントのベース・デルタ・ゼロ') assert.ok(!jp.test(t(s).replace(w.sector.systems[w.siege.sys].name, '')), t(s));
});
