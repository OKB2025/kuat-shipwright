'use strict';
// 2026-12-31 (user 「なぜ降下中のシャトルが攻撃を受けても撃墜されないの？」「外して測る」; docs/republic-landing-2026-12-31.md) How an army that fights from the air comes down: farther from those who hold the place, firing at what fires at it, and back the way it came. Nobody else's landing changes.
const {test} = require('node:test'), assert = require('node:assert/strict'), path = require('node:path');
const root = path.resolve(process.env.KS_TEST_ROOT || path.join(__dirname, '..')), {run} = require('./helpers/trial-page.cjs')(root);
run('voyEnsureExamples()');const G = run('Ground'), R = run('R'), G0 = () => 0, L = {at: [1500, 1500], heading: -Math.PI / 2, t0: 0, t1: 40, t3: 80, t4: 110}, low = {...L, low: true};
const hyp = Math.hypot, FLAT = {free: true, at: () => [0, null]};
const clash = (a, d, o = {}) => { const b = G.createBattle(G.clashConfig(a, d, {seed: 4, kind: 6, land: FLAT, mission: 'assault', ...o}));for (const s of b.sides) s.ai = true;G.start(b);return b; };

test('one that comes low goes back the way it came, and turns on the spot first; the others fly on', () => {
 for (const t of [84, 90, 100, 109]) { const p = G.craftWay(low, t, G0), q = G.craftWay(L, t, G0);assert.ok(p.y >= 1500 - 1e-9 && q.y <= 1500 + 1e-9, `${t}: ${p.y} ${q.y}`);assert.equal(q.turn, 0); }
 const far = G.craftWay(low, 109, G0), was = G.craftWay(low, 1, G0);assert.ok(far.y > 3000 && was.y > 3000);assert.equal(G.craftWay(low, 60, G0).turn, 0);assert.equal(G.craftWay(low, 20, G0).turn, 0);assert.ok(Math.abs(far.turn - Math.PI) < 1e-9);
 for (let t = 80; t < 110; t += .25) { const p = G.craftWay(low, t, G0);if (p.far > 1) assert.ok(p.turn > 3, `it is round before it goes: ${t} ${p.turn}`); }
});

test('it comes down farther off, and an army that does not fight so where it did', () => {
 const near = (b, side) => { const g = b.map.objectives[b.goal.obj].pos, l = new Map(), on = new Set();for (let i = 0; i < 260; i++) { G.step(b, 1);for (const q of b.landers) { if (q.via && !q.turned) on.add(q.id);if (q.side === side && !on.has(q.id) && !q.pick && b.time < q.t1) l.set(q.id, hyp(q.at[0] - g[0], q.at[1] - g[1])); } }return [...l.values()].sort((p, q) => p - q); };/* where it comes down from its ship; not those that fly on from there (docs/gunships-care-2026-12-31.md) */
 const r = clash('republic', 'empire'), d = near(r, 0);assert.ok(d.length > 20, String(d.length));assert.ok(d[0] >= r.map.plan.R * .75 * 1.3 - 1, `${d[0]} of ${r.map.plan.R}`);
});

test('a craft with guns fires at what fires at it, once and before it is down, and keeps it down', () => {
 const b = clash('republic', 'empire', {seed: 15, kind: 2}), by = new Map();let held = 0;
 for (let i = 0; i < 700 && !b.result; i++) { G.step(b, 1);for (const f of b.fx) if (f.k === 's' && f.L && f.t === b.time) { const l = b.landers.find(q => q.id === f.L);assert.equal(l.side, 0);assert.ok(l.low && R.CRAFT[l.key].gun > 0);assert.ok(b.time <= l.t1 && b.time >= l.t1 - 15, `${b.time} ${l.t1}`);by.set(f.L, (by.get(f.L) || 0) + 1);const e = b.units.filter(u => u.side === 1 && u.kind !== 'inf').sort((p, q) => hyp(p.pos[0] - f.at[0], p.pos[1] - f.at[1]) - hyp(q.pos[0] - f.at[0], q.pos[1] - f.at[1]))[0];if (e?.sup > .5) held++; } }
 assert.ok(by.size > 3, String(by.size));assert.ok([...by.values()].every(n => n === 1));assert.ok(held >= by.size * .7, `${held} of ${by.size}`);
});

test('the others\' craft fire at nothing on their way', () => {
 const b = clash('empire', 'republic');for (let i = 0; i < 260 && !b.result; i++) { G.step(b, 1);assert.ok(!b.fx.some(f => f.k === 's' && f.L)); }assert.ok(b.landers.length || b.time > 200);
});
