'use strict';
// 2026-12-30: docs/golan-stands-2026-12-30.md. A battle station cannot leave: it is no reserve, is relieved by nobody and never breaks off with the fleet, its guns silent and its shields stowed.
const path = require('node:path'), assert = require('node:assert/strict'), {test} = require('node:test');
const root = path.resolve(process.env.KS_TEST_ROOT || path.join(__dirname, '..')), {C, R, data} = require(path.join(root, 'scripts/update-ship-examples.cjs')).loadRuntime(root), J = v => JSON.parse(JSON.stringify(v));
const designs = ks => [...new Set(ks)].map(k => { const d = J(data.designs[k]);d.key = k;return d; }), S = 'munificent', Z = 'golan_m3185';
// The first side: a group of one ship for each of `own`, and the station; the second, `foe` groups of three, `gap` m off.
function field({own = ['line'], foe = 2, gap = 75000, ai = true, role} = {}) {
 const g = (n, l, o = {}) => ({name: n, ships: l.map(design => ({design})), ...o}), w = R.createWorld({region: 'kuat', seed: 5, designs: designs([S, Z]), sides: [{faction: 'cis', ai, start: 0}, {faction: 'cis', ai: true, start: 14}], fleets: [
  {ctgs: [{name: 'a', tgs: [...own.map((r, i) => g('甲' + i, [S], {role: r, deploy: {sys: 8}})), g('門', [Z], {deploy: {sys: 8}, ...(role ? {role} : {})})]}]}, {ctgs: [{name: 'b', tgs: Array.from({length: foe}, (_, i) => g('乙' + i, [S, S, S], {deploy: {sys: 8}}))}]}]});
 const z = [...w.units.values()].find(u => u.key === Z), sys = z.sys, st = w.groups.get(z.group), G = s => [...w.groups.values()].filter(q => q.side === s && q !== st);
 for (const s of [0, 1]) G(s).forEach((q, i) => { q.sys = sys;q.units.forEach((id, k) => { const u = w.units.get(id);u.sys = sys;u.pos = [s ? gap : 0, 0, i * 12000 + k * 3000];u.yaw = s ? Math.PI : 0;u.velocity = [0, 0, 0];C.laserGasStart(u); }); });
 for (const q of w.groups.values()) { q.tf = null;q.inbound = null; }for (const u of w.units.values()) delete u.warp;w.sensors = false;w.timers.ai = 1e9;R.tick(w, .25);return {w, z, st, sys, G, us: q => q.units.map(id => w.units.get(id)), tick: () => R.reliefTick(w, sys, R.systemUnits(w, sys))};
}
const think = w => { w.timers.ai = 0;R.tick(w, .25);w.timers.ai = 1e9; }, said = (w, re) => w.events.filter(e => re.test(e.text)).map(e => e.text);

test('the fleet breaks off and the station does not: it is told neither to leave nor to cover, and keeps its shields and its guns', () => {
 const {w, z, st, sys, G, tick} = field();assert.equal(R.holdsPlace(w, st), true);assert.equal(R.holdsPlace(w, G(0)[0]), false);think(w);tick();assert.equal(w.battles.get(sys).force[0].st, 'weak');assert.equal(R.reliefOn(w, G(0)[0])?.st, 'leave');assert.equal(R.reliefOn(w, st), null);
 assert.equal(said(w, /門.*(撤退|援護|離脱|後方)/).length, 0);for (let i = 0; i < 40; i++) R.tick(w, .25);assert.ok(!z.runOff && !z.stowed && z.shield > 0);assert.notEqual(R.effectiveOrder(z, w).type, 'move');
 const e = G(1)[0].units.map(id => w.units.get(id))[0];e.pos = [z.pos[0] + 6000, z.pos[1] + 1500, z.pos[2]];e.velocity = [0, 0, 0];for (let i = 0; i < 24 && !z.firingAt; i++) R.tick(w, .25);assert.equal(z.firingAt, e.id, 'it fires at the one that comes to it');
});
test('one that is told to leave by whatever way stays: withdraw, the reserve, the order of the player', () => {
 const {w, st, sys, G, tick} = field({own: ['line', 'line'], foe: 1, role: 'reserve'});tick();assert.equal(R.reliefOn(w, st), null, 'it is no reserve');R.withdraw(w, sys, 0, [...G(0), st]);assert.equal(st.relief, undefined);assert.ok(G(0).some(g => R.reliefOn(w, g)));
 st.relief = {sys, b: w.battles.get(sys).t0, st: 'leave', t: w.time};assert.equal(R.reliefOn(w, st), null);tick();assert.equal(st.relief, undefined, 'an old one is dropped');
 const p = field({own: ['line', 'line'], foe: 1, gap: 12000, ai: false});for (const k of ['in', 'out', 'cover', 'leave']) assert.equal(R.orderRelief(p.w, p.st.id, k), false, k);assert.ok(!(R.advise(p.w, 0, p.sys)?.moves || []).some(m => m.group === p.st.id));
});
test('worn down it is not sent to the rear, nor is it one of the ships that fall back', () => {
 const {w, z, st, us, G, tick} = field({own: ['line', 'line', 'line'], foe: 1, gap: 12000});for (const u of [z, ...G(0).flatMap(us)]) { u.shield = u.shieldMax;delete u.stowed;u.firingAt = us(G(1)[0])[0].id; }tick();z.shield = z.shieldMax * .02;tick();tick();assert.ok(!z.drawn);assert.equal(R.reliefOn(w, st), null);assert.equal(said(w, /門.*後方/).length, 0);
});
