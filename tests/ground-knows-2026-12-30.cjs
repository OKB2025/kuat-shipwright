// 2026-12-30 (docs/unseen-enemy-2026-12-28.md) A landing goes by the enemy ships its side has found: one that nobody has found holds nothing back and is told of nowhere.
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), vm = require('node:vm'), onPost = require('./helpers/on-post.cjs');
const root = path.join(__dirname, '..'), x = vm.createContext({console, structuredClone, performance, navigator: {language: 'ja'}});
for (const f of ['data/reference.js', 'data/imperial2.js', 'data/fleet.js', 'js/core.js']) vm.runInContext(fs.readFileSync(path.join(root, f), 'utf8'), x, {filename: f});
const {C, R, G, D} = vm.runInContext('({C:Core,R:Rts,G:Ground,D:YardFleetData.designs})', x), WLC = require('./helpers/test-lander.cjs')(R);
const design = k => ({key: k, name: k, faction: D[k].faction, p: C.emptyDesignProfile(C.referenceSpeedProfile(D[k].p, k)), info: D[k].info}), ship = (key, name, o = {}) => ({design: key, name, air: o.air || [], ground: o.ground || [], troops: 0, landers: []});
function world(siege = {attacker: 0, fort: 1}, ai = false) {
 const r = R.makeRegiment('empire', '第1連隊'), side = l => ({ctgs: [{name: 'f', tgs: [{name: 'g', ships: l}]}]});
 const w = R.createWorld({region: 'kuat', seed: 7, designs: ['procursator', 'munificent'].map(design), siege, sides: [{faction: 'empire', ai}, {faction: 'cis', ai: true}], fleets: [side([ship('procursator', '上陸艦', {ground: [r], air: [{craft: WLC, n: 4}]})]), side([ship('munificent', '敵')])]});
 for (const u of w.units.values()) delete u.warp;const us = [...w.units.values()], own = us.find(u => u.side === 0), foe = us.find(u => u.side === 1);
 const sys = siege ? w.siege.sys : w.sector.systems.find(s => s.pop > 0 && s.held !== 0 && s.planet?.kind !== 3).id;for (const u of us) { u.sys = sys;w.groups.get(u.group).sys = sys; }foe.pos = own.pos.map((v, i) => v + (i ? 0 : 3e5));onPost(w);
 const find = (on, side = 0, u = foe) => { const tc = w.sides[side].tc ||= new Map();if (on) tc.set(u.id, {id: u.id, sys, st: 4, t: w.time, p: u.pos.slice(), pos: u.pos.slice()});else tc.delete(u.id); };find(false);return {w, own, foe, sys, find, gid: own.group};
}
test('the siege says that enemy ships are overhead only once they are found', () => {
 const {w, own, find} = world();assert.equal(R.siegeInfo(w).contested, false);find(true);assert.equal(R.siegeInfo(w).contested, true);find(false);w.sensors = false;assert.equal(R.siegeInfo(w).contested, true, 'with the sensor rules off everybody is found');
 const d = world({attacker: 1, fort: 1});d.find(false);assert.equal(R.siegeInfo(d.w).contested, true, 'our own ships over our own planet are no secret');assert.ok(own);
});
test('a landing is told of the found ones alone, and an ordinary one is not refused for the others', () => {
 const {w, find, gid} = world();assert.equal(G.landingCheck(w, gid).contested, false);find(true);assert.equal(G.landingCheck(w, gid).contested, true);
 const q = world(null);assert.notEqual(G.landingCheck(q.w, q.gid).why, 'enemy');q.find(true);assert.equal(G.landingCheck(q.w, q.gid).why, 'enemy');
});
test('the ships\' guns stay with the landing until an enemy close by is found', () => {
 const {w, own, foe, find, gid} = world();foe.pos = own.pos.map((v, i) => v + (i ? 0 : 2e4));const L = G.orderLanding(w, gid).landing;assert.ok(L);const busy = on => { find(on);w.time += 2;R.groundHooks.landing(w, 2);return R.siegeInfo(w).support.busy || 0; };assert.equal(busy(false), 0);assert.ok(busy(true) > 0);assert.equal(L.b.sides[L.att].shipsDown, false, 'nor does a ship go down under one');busy(false);assert.equal(L.b.sides[L.att].shipsDown, true);
});
test('the plan looks round first, and then waits for no ship that it does not know of', () => {
 const step = (found, after) => { const {w, find} = world();find(found);G.planSet(w, 0, G.planDraft(w, 0));const sky = () => w.plans[0].steps.find(q => q.act === 'sky').state;const at = [sky()];for (let t = 0; t < after; t += 2) { w.time += 2;if (found) find(true);G.planTick(w, 2); }return [...at, sky()]; };
 assert.deepEqual(step(false, 20), ['on', 'on'], 'it looks round');assert.deepEqual(step(false, 40), ['on', 'done']);assert.deepEqual(step(true, 40), ['on', 'on'], 'one that is found is fought first');
});
