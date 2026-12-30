'use strict';
// 2026-12-30 What is fired in one second is fired at one time; guns fire as often as they do; rounds go with the vehicles that have them (docs/ground-fire-order-2026-12-30.md).
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
const root = path.join(__dirname, '..'), context = vm.createContext({console, structuredClone, performance, navigator: {language: 'ja'}});
for (const file of ['data/reference.js', 'data/imperial2.js', 'data/user-examples.js', 'data/fleet.js', 'js/core.js']) vm.runInContext(fs.readFileSync(path.join(root, file), 'utf8'), context, {filename: file});
const {G} = vm.runInContext('({G:Ground})', context), FLAT = {free: true, at: () => [0, null]};
const field = (forces, seed = 5) => { const b = G.createBattle({seed, planet: {kind: 2}, land: FLAT, mission: 'maneuver', sides: [0, 1].map(i => ({faction: i ? 'cis' : 'empire', role: i ? 'defend' : 'attack', ai: false, forces: structuredClone(forces[i]), lift: null}))});G.start(b);return b; };
const put = (u, p, h) => { for (const q of u.line || []) if (q.x != null) { q.x += p[0] - u.pos[0];q.y += p[1] - u.pos[1];q.h = h; }u.pos = [...p];u.heading = h;u.order = {type: 'hold'}; };

test('of two like tanks neither wins for standing first in the list', () => {
 const won = [0, 0, 0];for (let s = 0; s < 40; s++) { const b = field([[{kind: 'veh', key: 'aat', n: 1}], [{kind: 'veh', key: 'aat', n: 1}]], 1000 + s * 7), [p, q] = [0, 1].map(i => b.units.find(u => u.side === i));put(p, [0, 150], -Math.PI / 2);put(q, [0, -150], Math.PI / 2);
  for (let t = 0; t < 200 && p.n && q.n; t++) G.step(b, 1);if (!p.n || !q.n) won[p.n ? 0 : q.n ? 1 : 2]++; }
 assert.ok(won[0] + won[1] + won[2] >= 20, `${won}`);assert.ok(Math.abs(won[0] - won[1]) <= 12, `the first won ${won[0]}, the second ${won[1]}, neither ${won[2]}`);
});

test('two that would destroy each other in the same second both fire', () => {
 let both = 0;for (let s = 0; s < 60 && !both; s++) { const b = field([[{kind: 'veh', key: 'aat', n: 1}], [{kind: 'veh', key: 'aat', n: 1}]], 300 + s), [p, q] = [0, 1].map(i => b.units.find(u => u.side === i));put(p, [0, 150], -Math.PI / 2);put(q, [0, -150], Math.PI / 2);for (let t = 0; t < 300 && p.n && q.n; t++) G.step(b, 1);if (!p.n && !q.n) both++; }
 assert.ok(both > 0);
});

test('a gun fires as often as its charge allows, the slowest too', () => {
 const count = (rof, secs, ready = 0) => { const u = {cd: [ready]};let n = 0;for (let i = 0; i < secs; i++) { u.cd[0] -= 1;if (u.cd[0] <= 0) n += G.volleys(u, 0, rof, 1); }return n; };
 for (const rof of [.01, .1, .3, .37, .4, .43, .5, 1, 1.5, 4]) assert.ok(Math.abs(count(rof, 1000) - rof * 1000) <= 1 + rof, `${rof}: ${count(rof, 1000)}`);
 const u = {cd: [-500]};assert.equal(G.volleys(u, 0, .4, 1), 1);assert.equal(u.cd[0], 2.5);/* a long wait saves nothing up */
});

test('the rounds go with the vehicles: split off, left behind or lost', () => {
 const full = (u, n) => Array.from(u.prof.weapons).map(w => G.magazine(w) * n), guns = key => { const b = field([[{kind: 'veh', key, n: 3}], [{kind: 'veh', key: 'mtt', n: 1}]]);return [b, b.units.find(u => u.side === 0)]; };
 const key = ['hag', 'dv_broadsword_mavr_howitzer', 'atap'].filter(k => { try { return guns(k)[1]?.prof.weapons.some(w => w.rounds >= 0); }catch { return false; } });assert.ok(key.length >= 1, 'a vehicle with shells');
 for (const k of key) {
  { const [b, u] = guns(k);assert.deepEqual([...u.ammo], full(u, 3));u.pending = u.n;u.n = 0;u.aboard = 0;if (u.line) u.wait = u.line.splice(0);const v = G.splitUnit(b, u, 1, u.line ? u.wait.slice(0, 1) : null);assert.deepEqual([...v.ammo], full(v, 1));assert.deepEqual([...u.ammo], full(u, 2)); }
  { const [, u] = guns(k);u.n = 1;G.roundsLost(u, 2);assert.deepEqual([...u.ammo], full(u, 1)); }
  { const [b, u] = guns(k);if (!u.line?.length) continue;const q = u.line[0];G.leaveBehind(b, u, q);const v = b.units.find(x => x.fixed && x.line?.includes(q));assert.deepEqual([...v.ammo], full(v, 1));assert.deepEqual([...u.ammo], full(u, 2)); } }
});
