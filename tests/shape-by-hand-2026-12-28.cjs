// Shaping parts by hand (2026-12-28, user「3Dモデルを作るのと同じ操作感で作れるようにしたい」): docs/shape-by-hand-2026-12-28.md
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
const root = path.join(__dirname, '..'), read = f => fs.readFileSync(path.join(root, f), 'utf8');
const c = vm.createContext({console, performance, navigator: {language: 'ja'}, window: {}, document: undefined}); for (const f of ['data/reference.js', 'data/imperial2.js', 'data/fleet.js', 'js/core.js']) vm.runInContext(read(f), c, {filename: f}); const C = vm.runInContext('Core', c);
const box = (L = 20, W = 10, H = 10) => ({id: 1, k: 'struct', form: 'mesh', c: [0, 0, 0], s: [L, W, H], yaw: 0, mesh: {v: [[-.5, -.5, -.5], [.5, -.5, -.5], [.5, -.5, .5], [-.5, -.5, .5], [-.5, .5, -.5], [.5, .5, -.5], [.5, .5, .5], [-.5, .5, .5]], f: [[0, 1, 2, 3], [0, 3, 7, 4], [0, 4, 5, 1], [3, 2, 6, 7], [1, 5, 6, 2], [4, 7, 6, 5]]}});
const vol = p => { const v = C.meshMetres(p); let s = 0; for (const t of p.mesh.f) for (let k = 1; k + 1 < t.length; k++) { const [a, b, d] = [v[t[0]], v[t[k]], v[t[k + 1]]]; s += a[0] * (b[1] * d[2] - b[2] * d[1]) + a[1] * (b[2] * d[0] - b[0] * d[2]) + a[2] * (b[0] * d[1] - b[1] * d[0]); } return s / 6; };
const closed = m => { const e = new Map(); for (const t of m.f) t.forEach((x, i) => { const k = x + '_' + t[(i + 1) % t.length]; e.set(k, (e.get(k) || 0) + 1); }); for (const [k, n] of e) { const [a, b] = k.split('_'); if (n !== 1 || e.get(b + '_' + a) !== 1) return false; } return true; };
const good = (r, want) => { assert.ok(!r.error, r.error); const p = {...box(), mesh: r.mesh}; assert.ok(closed(r.mesh)); if (want != null) assert.ok(Math.abs(vol(p) - want) < 1e-6 * Math.abs(want), `${vol(p)} is not ${want}`); return p; };

test('a frame inside a face changes no volume, and what it holds can be pulled up', () => {
  const p = box(), r = C.meshInsetFace(p, 5, 2), q = good(r, 2000); assert.equal(q.mesh.f.length, 10); assert.equal(r.face, 5);
  good(C.meshExtrudeFace(q, r.face, 5), 2000 + 16 * 6 * 5); assert.match(C.meshInsetFace(p, 5, 5.1).error, /枠/); assert.match(C.meshInsetFace(p, 5, 0).error, /幅/);
});

test('a bevelled edge takes off its wedge, on a corner of three faces and beside a face that was divided', () => {
  const p = box(), r = C.meshBevelEdge(p, 5, 6, 1), q = good(r, 2000 - .5 * 10); assert.equal(q.mesh.v.length, 10); assert.equal(q.mesh.f[r.face].length, 4); assert.match(C.meshBevelEdge(p, 5, 6, 10.5).error, /大きすぎ/); assert.match(C.meshBevelEdge(p, 5, 7, 1).error, /辺/);
  good(C.meshBevelEdge(q, ...q.mesh.f[r.face].slice(0, 2), .2));
  const i = C.meshInsetFace(p, 5, 2), s = {...p, mesh: i.mesh}; const w = good(C.meshBevelEdge(s, 5, 6, .5)); assert.ok(vol(w) > 1998.7 && vol(w) < 1998.9, 'the ends run along the frame, so the wedge is a little smaller'); const e = C.meshExtrudeFace(s, i.face, 4), t = {...p, mesh: e.mesh}, top = e.mesh.f.find(f => f.every(k => e.mesh.v[k][1] > .8)); good(C.meshBevelEdge(t, top[0], top[1], .5));
});

test('a cut goes round the shape, stays closed, and its place on the edge is kept', () => {
  const p = box(), r = C.meshLoopCut(p, 0, 1, .25), q = good(r, 2000); assert.equal(r.verts.length, 4); assert.equal(q.mesh.f.length, 10); for (const i of r.verts) assert.ok(Math.abs(q.mesh.v[i][0] + .25) < 1e-9);
  const b = C.meshBevelEdge(p, 5, 6, 1); good(C.meshLoopCut({...p, mesh: b.mesh}, 0, 1, .5), 1995); assert.ok(C.meshLoopCut(p, 0, 1, 0).error);
});

test('the other side follows: faces and vertices have their mirror across the middle', () => {
  const p = box(), side = 3; assert.equal(C.meshMirrorFace(p.mesh, side), 2); assert.equal(C.meshMirrorFace(p.mesh, 5), -1);
  const v = C.meshMetres(p), ids = p.mesh.f[side], r = C.meshPlaceVertices(p, new Map(ids.map(i => [i, [v[i][0], v[i][1], v[i][2] + 2]])), {mirror: true}); good(r, 20 * 14 * 10);
  assert.match(C.meshPlaceVertices(p, new Map(ids.map(i => [i, [v[i][0], v[i][1], v[i][2] - 11]]))).error, /裏返|つぶれ|交差/);
});

test('moving very many vertices is answered at once', () => {
  const n = 30, v = [], f = [], at = (i, j, top) => (top ? (n + 1) * (n + 1) : 0) + i * (n + 1) + j; for (const y of [-.5, .5]) for (let i = 0; i <= n; i++) for (let j = 0; j <= n; j++) v.push([i / n - .5, y, j / n - .5]);
  for (let i = 0; i < n; i++) { for (let j = 0; j < n; j++) { f.push([at(i, j), at(i + 1, j), at(i + 1, j + 1), at(i, j + 1)]); f.push([at(i, j, 1), at(i, j + 1, 1), at(i + 1, j + 1, 1), at(i + 1, j, 1)]); } f.push([at(i, 0), at(i, 0, 1), at(i + 1, 0, 1), at(i + 1, 0)], [at(i, n), at(i + 1, n), at(i + 1, n, 1), at(i, n, 1)], [at(0, i), at(0, i + 1), at(0, i + 1, 1), at(0, i, 1)], [at(n, i), at(n, i, 1), at(n, i + 1, 1), at(n, i + 1)]); }
  const p = {...box(), mesh: {v, f}}; assert.ok(closed(p.mesh)); const ids = v.flatMap((q, i) => q[1] > 0 ? [i] : []), t = performance.now(), r = C.meshMoveVertices(p, ids, [0, 1, 0]), ms = performance.now() - t; assert.ok(!r.error, r.error); assert.ok(ms < 4000, `${ms} ms for ${ids.length} vertices`); console.log(`# ${ids.length} vertices: ${ms.toFixed(0)} ms`);
});

test('a face passing through another is still refused', () => {
  const p = box(), e = C.meshInsetFace(p, 5, 2), q = {...p, mesh: C.meshExtrudeFace({...p, mesh: e.mesh}, e.face, 5).mesh}, v = C.meshMetres(q), top = q.mesh.f.find(f => f.every(i => q.mesh.v[i][1] > .8)); assert.match(C.meshPlaceVertices(q, new Map(top.map(i => [i, [v[i][0] + 40, v[i][1] - 12, v[i][2]]]))).error, /交差|つぶれ|裏返/);
});

test('a box of six faces rounded: closed, inside its cage, smooth, and a sharp edge stays where it was', () => {
  const p = box(), r = C.meshRounded(p.mesh, 2), q = {...p, mesh: r}; assert.equal(r.f.length, 96); assert.ok(closed(r)); const v = vol(q); assert.ok(v > 600 && v < 1200, String(v)); assert.ok(r.v.every(x => x.every(n => Math.abs(n) <= .5 + 1e-9)));
  const ring = [[4, 5], [5, 6], [6, 7], [7, 4]], s = C.meshRounded(p.mesh, 3, ring); assert.ok(closed(s)); assert.ok(Math.max(...s.v.map(x => x[1])) > .499, 'the flat top keeps its height'); assert.ok(vol({...p, mesh: s}) > v);
  assert.equal(JSON.stringify(C.meshRounded(p.mesh, 0)), JSON.stringify({v: p.mesh.v, f: p.mesh.f}));
});

test('a soft pull bends a flat face: closed, highest in the middle, still at the edge of the range, the other side the same', () => {
  const p = box(40, 40, 10), r = C.meshSoftMove(p, [0, 5, 0], [0, 6, 0], 12, {}); assert.ok(!r.error, r.error); const q = {...p, mesh: r.mesh}, V = C.meshMetres(q); assert.ok(closed(r.mesh)); assert.ok(Math.abs(Math.max(...V.map(x => x[1])) - 11) < .7); assert.ok(vol(q) > 16000 + 500 && vol(q) < 16000 + 1300, String(vol(q))); assert.ok(r.mesh.f.length < 1500, String(r.mesh.f.length));
  for (const x of V) if (Math.hypot(x[0], x[2]) > 12.01 && x[1] > 0) assert.ok(Math.abs(x[1] - 5) < 1e-9);
  const m = C.meshSoftMove(p, [0, 5, 10], [0, 4, 0], 8, {mirror: true}); assert.ok(!m.error, m.error); const W = C.meshMetres({...p, mesh: m.mesh}); assert.ok(closed(m.mesh)); const h = z => Math.max(...W.filter(x => Math.abs(x[0]) < 3 && Math.abs(x[2] - z) < 3).map(x => x[1])); assert.ok(Math.abs(h(10) - h(-10)) < .8, `${h(10)} ${h(-10)}`);
  const t = performance.now(); C.meshSoftMove({...p, mesh: C.meshRounded(p.mesh, 4)}, [0, 4, 0], [0, 3, 0], 10, {}); console.log('# soft pull on 1536 faces: ' + (performance.now() - t).toFixed(0) + ' ms');
});
