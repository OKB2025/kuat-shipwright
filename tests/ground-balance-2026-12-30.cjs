'use strict';
// 2026-12-30 The Republic, holding a place on a field without an edge, has its brigade's AT-APs there (docs/ground-balance-2026-12-30.md).
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
const root = path.join(__dirname, '..'), context = vm.createContext({console, structuredClone, performance, navigator: {language: 'ja'}});
for (const file of ['data/reference.js', 'data/imperial2.js', 'data/user-examples.js', 'data/fleet.js', 'js/core.js']) vm.runInContext(fs.readFileSync(path.join(root, file), 'utf8'), context, {filename: file});
const {G} = vm.runInContext('({G:Ground})', context), FREE = {free: true, at: () => [0, null]}, BOX = {at: () => [0, null]};
const cfg = (a, d, mission, land = FREE, more = {}) => G.clashConfig(a, d, {seed: 7, kind: 2, land, mission, ...more}), heavy = c => c.forces.filter(q => q.key === 'atap').reduce((n, q) => n + q.n, 0);

test('two platoons of AT-APs stand at the place the Republic holds against a landing, and nowhere else', () => {
 for (const m of ['assault', 'behead', 'sweep', undefined]) { const [a, d] = cfg('empire', 'republic', m).sides;assert.equal(heavy(d), 8, String(m));assert.equal(heavy(a), 0); }
 assert.equal(heavy(cfg('empire', 'republic', 'front').sides[1]), 0, 'in the open battle it is what it was');assert.equal(heavy(cfg('empire', 'republic', 'assault', BOX).sides[1]), 0, 'on a field with an edge too');
 assert.equal(heavy(cfg('republic', 'cis', 'assault').sides[0]), 0, 'nor does it fly them in');assert.equal(heavy(cfg('republic', 'cis', 'assault').sides[1]), 0);
 const b = G.createBattle(cfg('empire', 'republic', 'assault')), goal = b.map.objectives[b.goal.obj].pos, l = b.units.filter(u => u.key === 'atap');assert.equal(l.length, 2);for (const u of l) assert.ok(Math.hypot(u.pos[0] - goal[0], u.pos[1] - goal[1]) < 1500 && u.landed && u.n === 4);
});

test('they get through the armour of a walker', () => {
 const at = G.vehicleProfile('atap').weapons[0], armour = G.vehicleProfile('atat').armor;assert.ok(at.pen > armour.front, `${at.pen} against ${armour.front}`);
});

test('a line of droids goes on without those who can get no nearer to their places (2026-12-31)', () => {
 const b = G.createBattle(cfg('cis', 'empire', undefined));b.sides[0].ai = true;G.start(b);while (b.time < 700) G.step(b, 1);
 const lines = b.sides[0].lines, own = i => b.units.filter(u => u.side === 0 && u.n > 0 && u.rank && u.slot?.l === i), i = lines.findIndex((l, i) => l.state === 'march' && l.path && own(i).length > 3), L = lines[i];assert.ok(L);
 const held = own(i).map(u => [u, [...u.pos]]), from = [...L.at];for (let k = 0; k < 200; k++) { G.step(b, 1);for (const [u, p] of held) { u.pos[0] = p[0];u.pos[1] = p[1];u.moving = false;u.path = null; } }
 assert.ok(Math.hypot(L.at[0] - from[0], L.at[1] - from[1]) > 150, 'before, it stood at 42 m');
});
