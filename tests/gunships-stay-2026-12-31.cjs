'use strict';
// 2026-12-31 (user 「LAATは自分の武装を使わないの？」「LAATやガンシップは残留して参加するべきでは？」; docs/gunships-stay-2026-12-31.md) The armed craft of an army that fights from the air stay over the battle once their load is down, and fire with their own design's guns and launchers.
const {test} = require('node:test'), assert = require('node:assert/strict'), path = require('node:path');
const root = path.resolve(process.env.KS_TEST_ROOT || path.join(__dirname, '..')), {run} = require('./helpers/trial-page.cjs')(root);
run('voyEnsureExamples()');const G = run('Ground'), R = run('R'), hyp = Math.hypot, FLAT = {free: true, at: () => [0, null]}, key = ex => Object.keys(R.CRAFT).find(k => R.CRAFT[k].example === ex);
const clash = (a, d, o = {}) => { const b = G.createBattle(G.clashConfig(a, d, {seed: 4, kind: 6, land: FLAT, mission: 'assault', ...o}));for (const s of b.sides) s.ai = true;G.start(b);return b; };

test('the arms are those of the design', () => {
 const A = G.craftArms(key('laat_i_gunship')), of = k => A.filter(w => w.k === k), n = l => l.reduce((m, w) => m + w.count, 0);assert.equal(n(of('claser')), 3);assert.equal(n(of('beam')), 4);assert.equal(n(of('store')), 10);assert.equal(of('store').reduce((m, w) => m + w.count * w.ammo, 0), 14);
 assert.ok(of('beam')[0].pen > of('claser')[0].pen);assert.ok(of('claser').some(w => w.at.some(a => Math.abs(a[0]) > 3)), 'one looks astern');assert.equal(G.craftArms(key('u_wing')).reduce((m, w) => m + w.count, 0), 2);assert.equal(G.craftArms('chi').length, 0);
});

const b = clash('republic', 'empire'), S = {up: new Set(), fire: {}, at: new Map(), worst: 0, high: 0, far: [], early: 0, kept: 0, begun: [], prev: new Map(), seen: new Map()};
for (let i = 0; i < 620 && !b.result; i++) {
 G.step(b, 1);const T = b.time;for (const f of b.fx) if (f.k === 'craft' && f.t === T) { const L = b.landers.find(l => l.id === f.L) || S.seen.get(f.L);S.fire[f.w] = (S.fire[f.w] || 0) + f.n;if (L && T < L.t1 - 15) S.early++;assert.ok(L && L.side === 0);S.far.push([L.key, f.w, hyp(f.a[0] - f.z[0], f.a[1] - f.z[1])]); }
 for (const L of b.landers) S.seen.set(L.id, L);
 for (const L of b.landers) if (L.lost == null) { const p = G.craftWay(L, T, () => 0), was = S.prev.get(L.id);if (was && L.watch && !was.on) S.begun.push([p.z - was.p.z, hyp(p.x - was.p.x, p.y - was.p.y), Math.abs(p.turn - was.p.turn)]);S.prev.set(L.id, {p, on: !!L.watch}); }
 const now = new Map();for (const L of b.landers) if (L.watch && L.lost == null) { S.up.add(L.id);const p = G.craftWay(L, T, () => 0), was = S.at.get(L.id);if (was) S.worst = Math.max(S.worst, hyp(p.x - was[0], p.y - was[1]));if (T > L.watch.t + 10) S.high = Math.max(S.high, p.z);now.set(L.id, [p.x, p.y]);assert.equal(b.sides[0].lift.craft[L.craft].watch, L.id); }S.at = now;S.kept = Math.max(S.kept, now.size);
}
test('they stay over the battle, low, and fly on without a jump', () => { assert.ok(S.kept >= 15, String(S.kept));assert.ok(S.worst > 20 && S.worst < 260, String(S.worst));assert.ok(S.high <= 45, String(S.high)); });
test('one that has risen already goes on from where it is', () => { assert.ok(S.begun.length >= 15);for (const [z, d, a] of S.begun) assert.ok(z > -1 && z < 45 && d < 60 && a < 1.2, JSON.stringify([z, d, a])); });
test('they fire with all they have, within its reach, and not before they come down', () => { assert.ok(S.fire.claser > 50 && S.fire.beam > 20 && S.fire.store > 5, JSON.stringify(S.fire));assert.equal(S.early, 0);for (const [k, w, d] of S.far) assert.ok(d <= Math.max(...G.craftArms(k).filter(q => q.k === w).map(q => q.range)) + 1, `${k} ${w} ${d}`); });

test('another errand is flown from where they are', () => {
 const L = b.landers.find(l => l.watch && l.lost == null);assert.ok(L);const T = b.time, p = G.craftWay(L, T, () => 0), N = {id: 'x1', side: 0, key: L.key, dims: L.dims, at: [p.x + 5000, p.y], heading: 1, t0: T, t1: T + 40, t2: T + 48, t3: T + 60, t4: T + 90, lost: null, cargo: [], pick: [{u: 0, a: T + 48, e: T + 60}], craft: L.craft, low: true};
 G.sendCraft(b, N);assert.ok(!b.landers.includes(L) && b.landers.includes(N));const q = G.craftWay(N, T, () => 0);assert.ok(hyp(q.x - p.x, q.y - p.y) < 1);assert.ok(N.t1 - N.t0 >= 49, 'as long as the way takes');assert.equal(N.pick[0].e, N.t3);const e = G.craftWay(N, N.t1 - 1e-6, () => 0);assert.ok(hyp(e.x - N.at[0], e.y - N.at[1]) < 1 && e.z < 1 && Math.abs(Math.sin(e.turn)) < 1e-6);b.landers.pop();
});

test('the barges of the others go home as they did', () => { const e = clash('empire', 'republic');for (let i = 0; i < 420 && !e.result; i++) { G.step(e, 1);assert.ok(!e.landers.some(L => L.watch) && !e.fx.some(f => f.k === 'craft')); } });
