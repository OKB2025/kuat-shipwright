'use strict';
// The rocks of a planet's ring are made where one comes near (docs/ring-near-2026-12-30.md).
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
const root = path.resolve(process.env.KS_TEST_ROOT || path.join(__dirname, '..')), read = f => fs.readFileSync(path.join(root, f), 'utf8'), context = vm.createContext({console, performance, Float32Array, Float64Array, Uint16Array, Uint8Array, Uint32Array, Int32Array});
for (const f of ['data/reference.js', 'data/imperial2.js', 'data/fleet.js', 'js/core.js', 'js/gfx.js']) vm.runInContext(read(f), context, {filename: f});
const run = s => vm.runInContext(s, context), {BELT_ROCKS: B, ringRocks, ringGrow} = run('Gfx'), K = run('Rocks'), gfx = read('js/gfx.js'), app = read('js/app.js');
const W = {in: 1.30 * 5.5e7, out: 1.62 * 5.5e7, hole: [8.03e7, 1000, K.RULES.R]}, rocks = (k, i, j, w = W) => { const D = ringRocks(k, i, j, w), side = B.sorts[k].cell * B.cells, o = []; for (let n = 0; n < D.length; n += 11) o.push({x: i * side + D[n], y: D[n + 1], z: j * side + D[n + 2], r: D[n + 3], D: [...D.slice(n, n + 11)]}); return o; };
const about = (k, far, f, w) => { const S = B.sorts[k], side = S.cell * B.cells, o = []; for (let i = Math.floor((W.hole[0] - far) / side); i <= (W.hole[0] + far) / side; i++) for (let j = Math.floor((W.hole[1] - far) / side); j <= (W.hole[1] + far) / side; j++) o.push(...rocks(k, i, j, w)); return o.filter(f || (() => true)); };

test('a place always has the same rocks, however often it is made', () => {
 for (let k = 0; k < 3; k++) { const side = B.sorts[k].cell * B.cells, i = Math.floor(W.hole[0] / side) + 1, a = rocks(k, i, 0), b = rocks(k, i, 0);assert.ok(a.length > 20);assert.deepEqual(a, b);assert.notDeepEqual(a.map(q => q.r), rocks(k, i, 1).map(q => q.r)); }
});

test('the battle\'s own field stays free, and next to it the ring is as thick as the field', () => {
 const R = K.RULES.R, d = q => Math.hypot(q.x - W.hole[0], q.z - W.hole[1]);let near = 0;
 for (let k = 0; k < 3; k++) { const S = B.sorts[k], l = about(k, 90000);for (const q of l) { assert.ok(d(q) >= R + q.r - 1, 'none in the field');assert.ok(Math.abs(q.y) <= B.half && 2 * q.r >= S.d0 - 1 && 2 * q.r <= S.d1 + 1); }near += l.filter(q => d(q) < 55000).length; }
 const ring = near / (Math.PI * (55 ** 2 - 45 ** 2)), field = K.RULES.count.standard / (Math.PI * 45 ** 2);assert.ok(ring > .7 * field && ring < 1.3 * field, `${ring} ${field} in a square kilometre`);
 assert.equal(B.half, K.RULES.half);assert.equal(B.slope, K.RULES.slope);assert.equal(B.sorts[0].d0, K.RULES.dMin);assert.equal(B.sorts[2].d1, K.RULES.dMax);
});

test('away from a battle it is thinner, and beyond the ring\'s edges there is nothing', () => {
 const S = B.sorts[1], side = S.cell * B.cells, n = (w, R) => { let c = 0;for (let i = 0; i < 6; i++) for (let j = 0; j < 6; j++) c += rocks(1, Math.floor(R / side) + i, j, w).length;return c; };
 const free = {...W, hole: null}, mid = n(free, 8.0e7);assert.ok(mid > 0 && mid < 36 * B.cells ** 2 * S.share * .4);assert.equal(n(free, W.out + 1e5), 0);assert.equal(n(free, W.in - 6 * side - 1e5), 0);
});

test('two rocks of one sort never stand in each other', () => {
 for (let k = 0; k < 3; k++) { const l = about(k, 70000);let worst = Infinity;for (let a = 0; a < l.length; a++) for (let b = a + 1; b < l.length; b++) { const h = Math.hypot(l[a].x - l[b].x, l[a].z - l[b].z);if (h < 9000) worst = Math.min(worst, h - l[a].r - l[b].r); }assert.ok(worst > 0, `${k}: ${worst}`); }
});

test('a rock grows from nothing at the end of its reach, on the card as among the near ones', () => {
 const g = ringGrow, pix = .72 / 804;for (const S of B.sorts) for (const own of [0, .11, .35, .8]) { let last = 2;for (let d = S.near; d < S.reach * 1.01; d += S.reach / 400) { const v = g(S.d1 / 2, d, S.reach, pix, own);assert.ok(v <= last + 1e-9 && last - v < .12 || last === 2, 'no step');last = v; }assert.equal(last, 0);assert.ok(S.near < .75 * .4 * S.reach, 'whole where it changes from the one drawing to the other'); }
 const vs = /const VS_ROCK = `([\s\S]*?)`;/.exec(gfx)[1];assert.match(vs, /reach=uGrow\.y\*\(0\.4\+0\.6\*fract\(aK\.x\*5\.7\)\)/);assert.match(vs, /smoothstep\(0\.75\*reach,reach,far\)\)\*smoothstep\(0\.35,0\.9,/);
});

test('the ring itself is dust alone, and the picture knows of the battle\'s place', () => {
 const fs1 = /const FS_BELT = `([\s\S]*?)`;/.exec(gfx)[1];assert.doesNotMatch(fs1, /stones|uHole/);assert.match(app, /hole:\[tv\.sub\(trial\.battle\.O,trial\.P\),Rocks\.RULES\.R\]/);
 assert.match(gfx, /gl\.uniform1f\(u\.uRim, this\.rocksDrawn \? 1 : 0\)/);assert.match(gfx, /prototype\.dropRocks = function \(\) \{ this\.dropBelt\(\);/);
});
