'use strict';
// 2026-12-27 (user, stage C of the ground battle; ★ a record 1 MB, the records of a battle 5 MB, 300 MB of memory a battle; docs/ground-records-2026-12-27.md) The battle records of the vehicles leave out what no strike reads and
// have the faces of a body in one list (Core.vehicleBattleRecord, v 2). What is struck, and what a strike does, stays as the design has it; a record of the form before (v 1) still opens.
const {test} = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), vm = require('node:vm'), zlib = require('node:zlib');
const root = path.resolve(process.env.KS_TEST_ROOT || path.join(__dirname, '..')), file = (k, f) => path.join(root, 'data/examples', k, f), text = (k, f) => zlib.gunzipSync(fs.readFileSync(file(k, f))).toString();
const context = vm.createContext({console, structuredClone, performance});for (const f of ['data/reference.js', 'data/imperial2.js', 'data/fleet.js', 'js/core.js']) vm.runInContext(fs.readFileSync(path.join(root, f), 'utf8'), context, {filename: f});
const {C, G, F} = vm.runInContext('({C:Core,G:Ground,F:YardFleetData})', context), parse = vm.runInContext('JSON.parse', context), KEYS = Object.entries(F.blueprints).filter(([, e]) => e.battle).map(([k]) => k), open = k => C.vehicleBody(parse(text(k, 'battle.json.gz')));
const dice = s => () => { s = s + 0x6D2B79F5 | 0;let t = Math.imul(s ^ s >>> 15, 1 | s);t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;return ((t ^ t >>> 14) >>> 0) / 4294967296; };
const sub = (a, b) => a.map((v, i) => v - b[i]), cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], corner = (T, i) => [T[i], T[i + 1], T[i + 2]], tri = (T, i) => Math.hypot(...cross(sub(corner(T, i + 3), corner(T, i)), sub(corner(T, i + 6), corner(T, i)))) / 2;
// The places that shots from all round strike on it.
const places = (p, n, seed) => { const r = dice(seed), out = [];for (let i = 0; i < n * 2 && out.length < n; i++) { const a = 2 * Math.PI * r(), e = Math.asin(2 * r() - 1), h = C.outlineHit(p, [{pos: [0, 0, 0], yaw: 0, cut: -Infinity}], [900 * Math.cos(a) * Math.cos(e), 900 * Math.sin(e), 900 * Math.sin(a) * Math.cos(e)], null, r);if (h) out.push(h); }assert.equal(out.length, n);return out; };
const none = () => {}, strike = (p, h, kt, seed) => { const u = C.fleetUnit('', 'u', p, 0), q = C.combatIncoming(), tt = kt * 1e-9;C.combatAdd(q, u, null, {direct: tt, shot: tt, hit: {point: h.point, dir: h.dir}}, null, null);C.combatResolve({rand: dice(seed), time: 0, damage: 1, ev: none, sunk: none, out: none}, u, q, 0, C.fleetSystems(u));return u; };
const after = u => JSON.stringify([u.mods, C.legFrames(u).map(l => l.s), u.sec.map(s => s.s), u.surfaceArmor, !!u.dead, !!u.out]);

test('a record weighs a megabyte at most, and those of a battle five', () => {
 const size = Object.fromEntries(KEYS.map(k => [k, fs.statSync(file(k, 'battle.json.gz')).size]));for (const k of KEYS) assert.ok(size[k] <= 1e6, `${k}: ${size[k]} bytes`);
 let n = 0;for (const a of ['empire', 'republic', 'cis']) for (const d of ['empire', 'republic', 'cis']) for (const mission of Object.keys(G.MISSIONS)) {
  if (a === d) continue;const need = G.recordsFor(G.clashConfig(a, d, {seed: 1, mission}).sides.flatMap(s => [...s.forces, ...(s.rear || [])]))/* those that the page fetches (gdNeeds) */, sum = need.reduce((m, k) => m + size[k], 0);assert.ok(need.length > 0);n++;assert.ok(sum <= 5e6, `${a} against ${d}, ${mission}: ${sum} bytes, ${need}`);
 }
 assert.ok(n >= 24);
});

test('all that a shot can strike on the design is in its record, each plate with its volume', () => {
 for (const [k, shells] of [['chariot_lavr_turret', 1], ['at_st', 0]]) {
 const rec = parse(text(k, 'battle.json.gz')), d = C.deserialize(parse(text(k, 'design.json.gz')));C.remount(d, {keepFitPose: true});C.syncCompartments(d);
 const S = C.computeStats(d), p = C.fleetProfile(S, d.name, d), now = C.vehicleBattleRecord(d, S);assert.ok(JSON.stringify(now) === JSON.stringify({profile: rec.profile, V: rec.V}), 'it is of the present design and rules')/* no deepEqual: the picture of so long a difference takes all the memory there is */;
 assert.equal(rec.profile.surface.shells.length > 5, !!shells, 'bodies that are armor themselves');if (shells) assert.ok(rec.profile.surface.skins.length > 5, 'faces without plating');
 const body = C.vehicleBody(rec), area = q => { const m = {};for (const f of q.surface.patches) if (f.exposed && f.triangles) for (let i = 0; i < f.triangles.length; i += 9) m[f.host + ' ' + (f.armor?.thickness || 0).toPrecision(5)] = (m[f.host + ' ' + (f.armor?.thickness || 0).toPrecision(5)] || 0) + tri(f.triangles, i);return m; }/* m2 open to view, by body and thickness */, a = area(p), b = area(body);
 assert.deepEqual(Object.keys(b).sort(), Object.keys(a).sort());for (const h in a) assert.ok(b[h] > a[h] * .9999 - 2e-3/* a face of which another body covers a part is in the record as it was built */, `${h}: ${b[h]} of ${a[h]} m2`);
 const plated = q => [...new Set(q.surface.patches.filter(f => f.armor?.thickness > 0).map(f => f.host))].sort();assert.deepEqual(plated(body), plated(p), 'the bodies that have plating, also those whose plating is all covered');
 const A = C.combatPlates(p).byId, B = C.combatPlates(body).byId;assert.deepEqual([...B.keys()].sort(), [...A.keys()].sort());for (const [id, r] of A) { const q = B.get(id);assert.equal(q.sec, r.sec, id);assert.equal(q.what, r.what);for (const f of ['vol', 'dens']) assert.ok(Math.abs(q[f] - r[f]) <= 1e-5 * r[f], `${id} ${f}: ${q[f]}, ${r[f]}`); }
 }
});

test('a body that is armor itself has its plate where hardly a sliver of it is open to view', () => {
 const rec = parse(text('dsd1', 'battle.json.gz')), armor = {material: 'standard', thickness: .1, vol: 2};rec.profile.surface.shells.push(parse(JSON.stringify({host: 'sliver', body: '装甲', at: [0, 0, 0], armor, n: [], T: []})));
 const r = C.combatPlates(C.vehicleBody(rec)).byId.get('sliver:body');assert.equal(r?.vol, 2);
});

test('the face is found at every place that is struck, and it is one of its own plane', () => {
 for (const k of ['at_te', 'og_9', 'spha_t', 'ig_227', 'at_st']) {
  const p = open(k), u = C.fleetUnit('', 'u', p, 0);for (const {point} of places(p, 400, 7)) { const q = C.surfacePatchAt(u, point);assert.ok(q, `${k} at ${point}`);assert.ok(q.exposed && q.triangles.length >= 9); }
  // Each has the way it looks, its area and its part of the one block of triangles.
  const block = p.surface.patches.find(q => q.triangles).triangles.buffer;for (const q of p.surface.patches) if (q.triangles) { assert.equal(q.triangles.buffer, block);if (q.face) continue/* not one of a body's list */;let sum = 0;for (let i = 0; i < q.triangles.length; i += 9) sum += tri(q.triangles, i);assert.ok(Math.abs(sum - q.area) < 1e-4 * sum + 1e-6, `${k}: ${sum}, ${q.area}`);
   const n = q.normal, c = corner(q.triangles, 0);for (let i = 0; i < q.triangles.length; i += 3) assert.ok(Math.abs(sub(corner(q.triangles, i), c).reduce((m, v, j) => m + v * n[j], 0)) < 5e-4, `${k}: off its plane`); }
 }
});

// What a record opens to, written down in the form before (v 1): every face in patches, with the plating of the bodies that are armor themselves too.
const before = p => {
 const V = [], list = T => { for (let i = 0; i < T.length; i += 3) V.push([0, 1, 2].map(k => Math.round(T[i + k] * 1e4)));return Array(T.length / 3).fill(0); }, {patches, solid = [], ...rest} = p.surface;
 const faces = patches.map(({triangles, plated, ...q}) => ({...q, ...(triangles ? {T: list(triangles)} : {}), ...(plated ? {plated: {area: plated.area, xRange: [0, 1], T: list(plated.triangles || triangles || [])}} : {})})), bodies = solid.map(({T, ...q}) => ({...q, T: list(T)}));
 return parse(JSON.stringify({format: 'ks-vehicle-battle', v: 1, profile: {...p, surface: {...rest, patches: faces, solid: bodies}}, V: [0, 1, 2].map(a => V.map((c, i) => c[a] - (i ? V[i - 1][a] : 0)))}));
};
test('a record of the form before opens to the same vehicle', () => {
 for (const k of ['aat', 'at_at', 'sabre_tank']) {
  const p = open(k), old = C.vehicleBody(before(open(k)));assert.equal(old.surface.patches.length, p.surface.patches.length);
  let lost = 0;places(p, 60, 11).forEach((h, i) => { for (const kt of [34, 994]) { const a = strike(p, h, kt, i), b = strike(old, h, kt, i);assert.equal(after(b), after(a), `${k}: ${h.point}, ${kt} kt`);if (a.mods.some(m => m < 1)) lost++; } });assert.ok(lost > 5, `${k}: ${lost} strikes did harm`);
 }
});

test('of two plates that lie on one another a vehicle has both on the way of a shot', () => {
 const p = open('at_st'), u = C.fleetUnit('', 'u', p, 0), plate = q => q && !q.body && q.armor.thickness > .02, h = places(p, 200, 3).find(h => plate(C.surfacePatchAt(u, h.point))), struck = C.surfacePatchAt(u, h.point);
 // Two more of them, of two other bodies, both in one place a hand's breadth behind it.
 const more = open('at_st'), back = Array.from(struck.triangles, (v, i) => v - .1 * struck.normal[i % 3]);for (const host of ['one', 'two']) more.surface.patches.push({host, face: struck.face, center: struck.center, normal: struck.normal, armor: struck.armor, plated: {area: struck.area, triangles: back}});
 const head = {point: h.point, dir: struck.normal.map(v => -v)}, bored = Object.keys(strike(C.vehicleBody(before(more)), head, 994, 5).surfaceArmor || {});for (const host of [struck.host, 'one', 'two']) assert.ok(bored.some(id => id.startsWith(host + ':')), `${host}: ${bored}`);
});
