'use strict';
// 2026-12-30 A headquarters that hides, and the guerrilla's way of war (docs/ground-guerrilla-2026-12-30.md).
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
const root = path.join(__dirname, '..'), context = vm.createContext({console, structuredClone, performance, navigator: {language: 'ja'}});
for (const file of ['data/reference.js', 'data/imperial2.js', 'data/user-examples.js', 'data/fleet.js', 'js/core.js']) vm.runInContext(fs.readFileSync(path.join(root, file), 'utf8'), context, {filename: file});
const {G} = vm.runInContext('({G:Ground})', context), FREE = {free: true, at: () => [0, null]}, BOX = {at: () => [0, null]}, hyp = (p, q) => Math.hypot(p[0] - q[0], p[1] - q[1]);
const battle = (a, d, mission, more = {}, land = FREE) => { const b = G.createBattle(G.clashConfig(a, d, {seed: 7, kind: 2, land, mission, ...more}));G.start(b);return b; }, own = (b, i) => b.units.filter(u => u.side === i && u.n > 0 && u.pos), ARMY = {armies: ['rebel', 'empireArmy']};

test('the headquarters that is looked for lies away from the anti-air guns and from the others, and stays there', () => {
 for (const [d, armies] of [['empire', ['rebel', 'empireArmy']], ['empire', null], ['republic', null], ['cis', null]]) {
  const b = battle('rebel', d, 'behead', armies ? {armies} : {}), hq = own(b, 1).filter(u => u.hq), was = hq.map(u => [...u.pos]), forts = own(b, 1).filter(u => u.kind === 'fort');assert.ok(hq.length, d);
  for (const u of hq) { for (const f of forts) assert.ok(hyp(u.pos, f.pos) > 150, `${d}: ${Math.round(hyp(u.pos, f.pos))} m from ${f.name}`);assert.equal(u.dig, 1); }
  while (!b.result && b.time < 200) G.step(b, 1);hq.forEach((u, i) => { if (u.n > 0) assert.ok(hyp(u.pos, was[i]) < 1, `${d}: it went ${Math.round(hyp(u.pos, was[i]))} m`); });
 }
});

test('the bombs meant for the garrison do not end a beheading before anybody is on the ground', () => {
 const b = battle('rebel', 'empire', 'behead', ARMY);while (!b.result && b.time < 260) G.step(b, 1);assert.equal(b.result, null);assert.ok(own(b, 1).some(u => u.hq));
});

test('a guerrilla lies hidden: the staff on foot and far from the place, the men about it, the vehicles far off, and nobody fires until the enemy is close', () => {
 const b = battle('empire', 'rebel', 'behead', {armies: ['empireArmy', 'rebel']}), goal = b.map.objectives[b.goal.obj].pos, l = own(b, 1).filter(u => u.kind !== 'fort' && !u.guns_), hq = l.filter(u => u.hq);
 assert.ok(hq.length && hq.every(u => u.kind === 'inf' && u.men === 'partisan' && hyp(u.pos, goal) > 1000), 'the staff');
 for (const u of l.filter(u => u.kind === 'inf' && !u.hq)) assert.ok(hyp(u.pos, goal) < 1100, 'the men');for (const u of l.filter(u => u.key === 't2b')) assert.ok(hyp(u.pos, goal) > 4000, 'the vehicles');
 let shots = 0;
 while (!b.result && b.time < 700) { G.step(b, 1);for (const f of b.fx) if (f.t === b.time && f.side === 1 && f.a && f.v && f.u) { const u = b.units.find(u => u.id === f.u);if (u?.kind === 'inf') { shots++;assert.ok(hyp(f.a, f.z) < 520, `${u.name} at ${Math.round(hyp(f.a, f.z))} m`); } } }assert.ok(shots > 0, 'and then they do fire');
});

test('who finds no headquarters looks for it, and the computer goes home in the end', () => {
 const b = battle('empire', 'rebel', 'behead', {armies: ['empireArmy', 'rebel']});while (!b.result && b.time < 1500 && b.sides[0].there == null) G.step(b, 1);assert.ok(b.sides[0].there != null || b.result);
 if (b.result) return;const heads = b.units.filter(u => u.side === 1 && u.hq);for (const u of heads) { u.pos = [u.pos[0] + 60000, u.pos[1]]; }for (let i = 0; i < 60; i++) G.step(b, 1);const T = b.time;b.sides[0].there = T - 4000;b.sides[0].saw = null;while (!b.result && b.time < T + 100) G.step(b, 1);assert.equal(b.result?.reason, 'withdraw');assert.equal(b.result.winner, 1);
});

test('any side may fight as a guerrilla does, and on a field with an edge its men ride and go forward as before', () => {
 const b = battle('rebel', 'empire', 'behead', {armies: ['rebel', 'empireArmy'], ways: [null, 'guerrilla']});assert.equal(b.sides[1].way, 'guerrilla');assert.ok(own(b, 1).some(u => u.hush));
 assert.equal(battle('empire', 'rebel', 'front', {ways: [null, 'nonsense']}).sides[1].way, 'guerrilla', 'its own');
 const c = battle('empire', 'rebel', 'assault', {}, BOX);assert.ok(!own(c, 1).some(u => u.hush));while (!c.result && c.time < 200) G.step(c, 1);
});
