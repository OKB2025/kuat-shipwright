// 2026-12-30 The drawn doors of eight small ships and of the shield station's gates open, with the holds and passages behind them. docs/doors-that-open-2026-12-30.md
// Run: node --test tests/doors-on-ships-2026-12-30.cjs
'use strict';
const {test} = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), zlib = require('node:zlib');
const root = path.resolve(process.env.KS_TEST_ROOT || path.join(__dirname, '..')), {C, X} = (() => { const vm = require('node:vm'), cx = vm.createContext({console, structuredClone, performance});for (const f of ['data/reference.js', 'data/imperial2.js', 'data/fleet.js', 'js/core.js', 'js/gfx.js']) vm.runInContext(fs.readFileSync(path.join(root, f), 'utf8'), cx, {filename: f});return vm.runInContext('({C:Core,X:Gfx})', cx); })();
const {DOORS} = require('../scripts/open-drawn-doors.cjs'), file = (k, n) => fs.readFileSync(path.join(root, `data/examples/${k}/${n}`)), design = k => C.deserialize(JSON.parse(zlib.gunzipSync(file(k, 'design.json.gz')))), J = v => JSON.parse(JSON.stringify(v));
/* the men each seats, all of whom go out by its doors, and the faces its doors are on */
const SHIPS = {st70: [6, ['aft', 'port', 'stbd']], yt1300: [9, ['bottom']], yt2400: [9, ['fore']], vcx100: [13, ['bottom']], hwk290: [5, ['bottom']], interior_shuttle: [60, ['aft']], starspeeder_1000: [41, Array(5).fill('port').concat(Array(5).fill('stbd'))], starspeeder_3000: [41, Array(5).fill('port').concat(Array(5).fill('stbd'))]};
const box = p => [0, 1, 2].map(i => p.c[i] - p.room[[0, 2, 1][i]] / 2).concat([0, 1, 2].map(i => p.c[i] + p.room[[0, 2, 1][i]] / 2));

test('every man the eight ships seat goes out by a ramp made of the plates drawn there', () => {
 for (const [k, [seats, faces]] of Object.entries(SHIPS)) { const s = design(k), made = s.hatches.filter(h => h.leaf === 'parts');assert.deepEqual(J(made.map(h => h.face)).sort(), faces, k);for (const h of made) { assert.equal(h.door, 'flap', k);assert.ok(h.leafM > 0 && C.openingBounds(s, h), k); }
  const {craft} = JSON.parse(file(k, 'craft.json'));assert.equal(craft.carry?.troops, seats, k + ': all of them by its ramp');for (const p of s.parts.filter(p => p.seatMax != null)) assert.equal(p.seatMax, 0, k + ' ' + p.label); }
});
test('a deck with a limit of its own seats no more than that, a passage none; without one it is filled as ever; the limit is kept with the design', () => {
 const room = (x, V, m) => ({k: 'hangar', c: [x, 0, 0], room: [V, 1, 1], d: Math.cbrt(V), troopSeats: true, ...(m == null ? {} : {seatMax: m})}), of = (...p) => C.deckSeats(p);
 assert.equal(of(room(0, 12)), 10);assert.equal(of(room(0, 12, 0)), 0);assert.equal(of(room(0, 12, 4)), 4);assert.equal(of(room(0, 12, 40)), 10, 'no more than there is room for');assert.equal(of(room(0, 1), room(0, 1)), 1, 'rooms without a limit are counted together, as before');assert.equal(of(room(0, 12), room(0, 12, 3)), 13);
 const s = design('yt1300'), hall = s.parts.find(p => p.seatMax === 0), q = v => { const o = C.serialize(s);o.parts.find(p => p.id === hall.id).seatMax = v;return C.deserialize(J(o)).parts.find(p => p.id === hall.id).seatMax; };assert.equal(q(3), 3);assert.equal(q(-1), undefined);assert.equal(q(2.5), undefined);assert.equal(q('4'), undefined);
});
test('the plates that stand on the hull open with the hull: nothing of them stays in the opening, and all of them is in the leaf', () => {
 for (const [k, id, last] of [['yt1300', 24], ['st70', 7], ['starspeeder_3000', 8, true]]) { const s = design(k), geo = X.fleetGeometry(s), made = s.hatches.filter(h => h.leaf === 'parts'), h = last ? made.filter(h => h.face === 'stbd').at(-1) : made[0], b = C.openingBounds(s, h);let left = 0;assert.ok(h.hullOwner, 'an opening of the hull itself');
  for (const g of ['hull', 'struct', 'plate'].map(n => geo.meshes[n]?.geo).filter(Boolean)) for (let i = 0; i < g.ni; i += 3) { const q = [0, 1, 2].map(e => [0, 1, 2].reduce((n, j) => n + g.pos[g.idx[i + j] * 3 + e], 0) / 3), a = [0, 1, 2].reduce((m, e) => Math.abs(h.n[e]) > Math.abs(h.n[m]) ? e : m, 0);if ([0, 1, 2].every(e => q[e] > b[e] + .02 && q[e] < b[e + 3] - .02) && (h.n[a] < 0 ? q[a] < b[a] + h.leafM : q[a] > b[a + 3] - h.leafM)) left++; }assert.equal(left, 0, k);
  const leaf = C.slidingHatchPanels(s, h);assert.equal(leaf.length, 1, k);assert.ok(leaf[0].by.some(([q, n]) => q === id && n > 0), k + ': the drawn door is the leaf'); }
});
test('on a small craft such a ramp is let down from the pilot\'s seat, up to 24 m2; a ship\'s own armoured leaf keeps its hands', () => {
 assert.equal(C.CRAFT_RAMP_M2, 24);for (const k of Object.keys(SHIPS)) for (const h of design(k).hatches) assert.ok(C.hatchLeafM2(h) <= C.CRAFT_RAMP_M2, k);
 const s = design('yt1300'), h = s.hatches[0], crew = C.computeStats(s).crew;assert.equal(crew, 7);const o = C.serialize(s);delete o.hatches[0].leaf;delete o.hatches[0].leafM;o.hatches[0].paint = '#888888';for (const p of o.parts) for (const q of p.hullData?.hatches || []) { delete q.leaf;delete q.leafM;q.paint = '#888888'; }assert.ok(C.computeStats(C.deserialize(J(o))).crew > crew);assert.ok(C.hatchLeafM2(h) > C.HAND_DOOR_M2);
});
test('the halls and passages stand clear of each other and of the seats, and lead from each door to them', () => {
 for (const k of Object.keys(SHIPS)) { const s = design(k), rooms = s.parts.filter(p => p.k === 'hangar' && p.troopSeats), B = rooms.map(box), near = (a, b) => [0, 1, 2].every(i => a[i] < b[i + 3] + .25 && b[i] < a[i + 3] + .25);
  for (let i = 0; i < B.length; i++) for (let j = 0; j < i; j++) assert.ok([0, 1, 2].some(e => B[i][e] > B[j][e + 3] - 1e-6 || B[j][e] > B[i][e + 3] - 1e-6), `${k}: ${rooms[i].label} / ${rooms[j].label}`);
  const at = [0];for (const i of at) for (let j = 0; j < B.length; j++) if (!at.includes(j) && near(B[i], B[j])) at.push(j);assert.equal(at.length, B.length, k); }
});
test('the shield station\'s two gates part, with a hall behind each', () => {
 const s = design('ground_shield_gate'), made = s.hatches.filter(h => h.leaf === 'parts');assert.deepEqual(J(made.map(h => [h.face, h.door])).sort(), [['aft', 'lr'], ['fore', 'lr']]);for (const h of made) { const b = C.openingBounds(s, h);assert.ok(b[3] - b[0] > 15 && b[4] - b[1] > 26 && b[5] - b[2] > 26, 'the size of the drawn gate'); }
 assert.deepEqual(s.parts.filter(p => p.seatMax === 0).map(p => p.label).length, 2);
});
test('the tool leaves a ship that has its doors alone, and knows all nine', () => {
 for (const k of [...Object.keys(SHIPS), 'ground_shield_gate']) assert.ok(DOORS[k].halls.length, k);
});
