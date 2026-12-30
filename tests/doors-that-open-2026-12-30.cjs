// 2026-12-30 Doors that were only drawn open, and men get out by them. docs/doors-that-open-2026-12-30.md
// Run: node --test tests/doors-that-open-2026-12-30.cjs
'use strict';
const {test} = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), zlib = require('node:zlib');
const root = path.resolve(process.env.KS_TEST_ROOT || path.join(__dirname, '..')), {C, X} = (() => { const vm = require('node:vm'), cx = vm.createContext({console, structuredClone, performance});for (const f of ['data/reference.js', 'data/imperial2.js', 'data/fleet.js', 'js/core.js', 'js/gfx.js']) vm.runInContext(fs.readFileSync(path.join(root, f), 'utf8'), cx, {filename: f});return vm.runInContext('({C:Core,X:Gfx})', cx); })();
const {DOORS} = require('../scripts/open-drawn-doors.cjs'), design = k => C.deserialize(JSON.parse(zlib.gunzipSync(fs.readFileSync(path.join(root, `data/examples/${k}/design.json.gz`))))), SEATS = {broadsword_mavr: [3, 12], broadsword_mavr_aa: [3, 12], broadsword_mavr_howitzer: [3, 12], broadsword_mavr_missile: [3, 12], broadsword_mavr_rail: [3, 12], chariot_lavr_apc: [3, 11], chariot_lavr_turret: [3, 5], scythe_havr: [5, 30], scythe_havr_rail: [5, 30]};

test('the nine low vehicles land every man they seat by a flap door made of what was drawn there, with the crew and the seats they had', () => {
 assert.deepEqual(Object.keys(DOORS).filter(k => SEATS[k]).sort(), Object.keys(SEATS).sort());
 for (const [k, [crew, seats]] of Object.entries(SEATS)) { const s = design(k), S = C.computeStats(s), h = s.hatches[0];assert.equal(s.hatches.length, 1, k);assert.deepEqual([h.face, h.door, h.leaf], ['aft', 'flap', 'parts'], k);
  assert.deepEqual([S.crew, S.seatTroops, C.designCarry(s, S)?.troops], [crew, seats, seats], k);assert.ok(!S.warnings.some(w => w.code === 'troop-ramp' || w.lv === 'bad'), k + JSON.stringify(S.warnings.map(w => w.code))); }
});
test('the shut door is armour: the leaf the design has there counts, and the room behind it opens nothing of it', () => {
 for (const [k, id] of [['broadsword_mavr', 124]]) { const s = design(k), S = C.computeStats(s), q = C.fleetProfile(S, s.name, s).surface.patches.filter(q => q.host === 'p' + id && q.face === 'aft');assert.equal(q.length, 1);assert.ok(q[0].area > 3.5, `${q[0].area} m2 of it look aft`);assert.ok(!q[0].open, 'nothing stands across it'); }
});
test('what swings is what was drawn, no thicker than the leaf is told to be, and nothing of it stays in the opening', () => {
 for (const k of ['broadsword_mavr', 'chariot_lavr_apc', 'scythe_havr']) { const s = design(k);C.computeStats(s);const h = s.hatches[0], b = C.openingBounds(s, h), geo = X.fleetGeometry(s), g = geo.meshes.struct.geo, door = geo.meshes[geo.doors.find(d => d.flap).name].geo, a = 0;assert.ok(door.n > 50, k);
  for (let i = 0; i < door.n; i++) assert.ok(door.pos[i * 3 + a] < b[a] + h.leafM + .03, `${k}: ${door.pos[i * 3 + a]}`);let left = 0;for (let i = 0; i < g.ni; i += 3) { const q = [0, 1, 2].map(e => [0, 1, 2].reduce((n, j) => n + g.pos[g.idx[i + j] * 3 + e], 0) / 3);if ([0, 1, 2].every(e => q[e] > b[e] + .01 && q[e] < b[e + 3] - .01)) left++; }assert.equal(left, 0, k); }
});
test('a door that parts or slides may be made of what was drawn there as well; the ship\'s own leaf may be chosen for a man\'s door; what stands farther in is opened by the room as ever', () => {
 const s = design('broadsword_mavr'), h = s.hatches[0];for (const door of ['lr', 'ud']) { h.door = door;C.computeStats(s);const L = C.slidingHatchPanels(s, h);assert.equal(L.length, 2, door);for (const q of L) { assert.equal(q.by.reduce((n, r) => n + r[1], 0), q.tris.length / 9);assert.ok(q.by.some(([id, n]) => id === 124 && n > 0), 'half of the drawn door'); }const g = X.fleetGeometry(s);assert.ok(g.doors.length >= 2); }
 const was = C.slidingHatchPanels(s, h)[0].tris.length;h.leafM = .05;assert.notEqual(C.slidingHatchPanels(s, h)[0].tris.length, was, 'a thinner leaf is another leaf');
 assert.equal(C.drawnLeaf({a: [0, 0, 0], b: [1, 0, 0], w: 1}), true);assert.equal(C.drawnLeaf({a: [0, 0, 0], b: [1, 0, 0], w: 1, leaf: 'ship'}), false);
 const t = design('broadsword_mavr'), S = C.computeStats(t), inner = C.fleetProfile(S, t.name, t).surface.patches.filter(q => q.host === 'p2' && q.face === 'aft');assert.ok(inner.some(q => q.open?.length), 'the plate behind the leaf has the way through in it');
});
test('any design may choose it: a door is made of the ship\'s own leaf till it is told otherwise, and the choice is kept with the design', () => {
 const s = design('chariot_lavr_apc'), h = s.hatches[0];assert.equal(C.drawnLeaf(h), true);const q = C.deserialize(JSON.parse(JSON.stringify(C.serialize(s)))).hatches[0];assert.deepEqual([q.leaf, q.leafM], ['parts', h.leafM]);
 delete h.leaf;assert.equal(C.drawnLeaf(h), C.hatchLeafM2(h) <= C.HAND_DOOR_M2 && !h.paint);h.paint = '#ffffff';assert.equal(C.drawnLeaf(h), false, 'a leaf with a colour of its own is a plate of that colour');h.leaf = 'parts';assert.equal(C.drawnLeaf(h), true);
 const o = C.serialize(s);o.hatches[0].leafM = -3;assert.equal(C.deserialize(JSON.parse(JSON.stringify(o))).hatches[0].leafM, undefined);
});
test('on a ground vehicle the door its men use is let down from the driver\'s seat, up to 8 m2; on a ship a door that large has its hands', () => {
 const s = design('broadsword_mavr'), h = s.hatches[0];C.computeStats(s);assert.ok(C.hatchLeafM2(h) > C.HAND_DOOR_M2 && C.hatchLeafM2(h) < C.VEHICLE_DOOR_M2);assert.equal(C.VEHICLE_DOOR_M2, 8);
});
