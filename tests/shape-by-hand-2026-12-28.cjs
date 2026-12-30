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

// ---- the screen's part: what a finger takes hold of and what is written into the design ----
const app = read('js/app.js'), block = app.slice(app.indexOf('const shp={'), app.indexOf('function bindShape(')), part = (n, e) => app.slice(app.indexOf(n), app.indexOf(e, app.indexOf(n)));
function stage(ship, id) {
  const st = {sel: {list: 'parts', id}, multi: {parts: new Set([id]), fits: new Set()}, mirror: true, vmirror: false, editTool: 'select', xf: {d: [0, 0, 0]}}, log = [], hud = {}, W = 400, H = 400;
  // looked at from above, in front and to starboard, without perspective: 1 px is 0.1 m
  const f = C.norm([-1, -1, -1]), r = C.norm(C.cross(f, [0, 1, 0])), u = C.cross(r, f), k = 10;
  const view = {cam: {ortho: true, r: 100, fov: .7}, off: [0, 0, 0], project: p => [W / 2 + C.dot(p, r) * k, H / 2 - C.dot(p, u) * k, C.dot(p, f) / 1e4], ray: (x, y) => ({o: C.add(C.add(C.mul(r, (x - W / 2) / k), C.mul(u, (H / 2 - y) / k)), C.mul(f, -500)), d: f})};
  const el = () => ({getBoundingClientRect: () => ({left: 0, top: 0, width: W, height: H}), clientHeight: H});
  const g = vm.createContext({console, C, Core: C, structuredClone, Math, ship, st, log, view, DS_ICON: {}, DS_ARROWS: [[0, 1, 'x']], DS_AXES: ['前後', '上下', '左右'], DS_TURNS: [], window: {}, document: {body: {classList: {contains: () => false}}}, live: {}, designUI: {}, dshelf: {}, eng: {gen: 1}, $: s => s === '#cv' ? el() : null, $$: () => [], T: x => x, esc: x => String(x), publicCopy: o => JSON.parse(JSON.stringify(o, (k, v) => k[0] === '_' ? undefined : v)),
    dsItem: () => ({list: 'parts', it: ship.parts.find(p => p.id === st.sel.id)}), dsOn: () => true, selN: () => 1, selSingle: () => true, pick: () => null, dsStep: () => .5, dsPerPx: () => 1 / k, dsRound: v => v, fitLinks: () => [], designEntityEditable: () => true, editorMountShip: () => ship, seatFit() {}, editorRayEnv: () => null,
    mutate(label, fn) { log.push(label); fn(); return true; }, toast: x => log.push('! ' + x), sndUI() {}, renderPanel() {}, refreshOverlay() {}, requestDraw() {}, shelfSync() {}, showPreview() {}, queuePreview: (l, x) => st.shown = x.length, scheduleStats() {}, beginDrag: l => log.push(l), hullEditorProfile: () => ship.parts.find(p => p.id === st.sel.id).hullProfile, touch() {}, clearHover() {}, xfReset() {}, fmtM: v => v + ' m'});
  vm.runInContext(part('function veSymmetryPeers(', 'function veUndoLocal(') + part('function xfFollowers(', 'const xfPos=') + part('const r6=', '// Which parts turn') + part('function xfTurns(', '// Preserve the heading') + "function xfFitOut(f,p){return {...publicCopy(f),p};}" + part('function seatThruster(', '// UI-002/003/004') + "function xfApply(rows){for(const r of rows)Object.assign(r.it,r.out);}" + block, g);
  const run = s => vm.runInContext(s, g), at = (x, y, z) => run(`(s=>[s[0],s[1]])(view.project([${x},${y},${z}]))`), tap = (...p) => run(`shpTap(${at(...p)})`), pull = (from, dx, dy) => { const [x, y] = at(...from); assert.ok(run(`shpDragStart(${x},${y})`), 'the finger is on what is chosen'); for (const t of [.5, 1]) run(`shpDragMove(${x + dx * t},${y + dy * t})`); run('shpDragEnd(false)'); };
  return {run, tap, pull, at, ship, st, log, part: i => ship.parts.find(p => p.id === i)};
}
const solid = (id, c, o = {}) => ({id, k: 'struct', form: 'box', c, s: [20, 10, 10], yaw: 0, taper: 0, ...o});

test('touched where it is: a face, an edge or a corner; a box becomes a free shape only when it is changed', () => {
  const t = stage({parts: [solid(1, [0, 0, 0])], fits: []}, 1);
  t.tap(0, 5, 0); assert.equal(t.run('shp.kind'), 'face'); assert.equal(t.run('shp.ids.length'), 4); t.tap(0, 5, 5); assert.equal(t.run('shp.kind'), 'edge'); t.tap(10, 5, 5); assert.equal(t.run('shp.kind'), 'vert'); assert.equal(t.part(1).form, 'box'); assert.equal(t.log.length, 0);
  t.run("shp.only='face'"); t.tap(10, 4.9, 4.9); assert.equal(t.run('shp.kind'), 'face', 'a face when only faces are asked for'); assert.equal(t.run('shpTap(5,5)'), false, 'beside it, the tap goes on to the ship');
});

test('a face pulled by the finger: the sides grow with it, one step of undo, the number in round steps', () => {
  const t = stage({parts: [solid(1, [0, 0, 0])], fits: []}, 1); t.tap(0, 5, 0); t.pull([0, 5, 0], 0, -41); const p = t.part(1); assert.equal(p.form, 'mesh'); assert.equal(p.mesh.v.length, 8, 'no new corners'); assert.equal(p.s[2] % .5, 0); assert.ok(p.s[2] > 13 && p.s[2] < 16, String(p.s)); assert.ok(Math.abs(p.c[1] - (p.s[2] - 10) / 2) < 1e-6); assert.deepEqual(t.log, ['面を押し引き']); assert.equal(t.run('shp.kind'), 'face', 'it stays in the hand');
  t.run("shp.tool.face='inset'"); t.run('shpCommit("inset",2)'); t.run('shpCommit("ext",3)'); assert.equal(t.part(1).mesh.f.length, 14, 'out of a frame it is pulled with new sides'); assert.ok(closed(t.part(1).mesh));
});

test('a drag that is given up, and one that would break the shape, leave the design as it was', () => {
  const t = stage({parts: [solid(1, [0, 0, 0])], fits: []}, 1), own = () => JSON.stringify(Object.entries(t.part(1)).filter(([k]) => k[0] !== '_').sort()), was = own(); t.tap(0, 5, 0); const [x, y] = t.at(0, 5, 0); t.run(`shpDragStart(${x},${y})`); t.run(`shpDragMove(${x},${y - 60})`); assert.equal(t.part(1).form, 'mesh', 'it is worn while it is pulled'); t.run('shpDragEnd(true)'); assert.equal(own(), was); assert.equal(t.log.length, 0);
  t.run(`shpDragStart(${x},${y})`); t.run(`shpDragMove(${x},${y + 40})`); t.run(`shpDragMove(${x},${y + 160})`); assert.ok(t.run('shp.err')); t.run('shpDragEnd(false)'); assert.ok(t.part(1).s[2] > 0 && t.part(1).s[2] < 10, 'the last shape that holds is kept'); assert.ok(closed(t.part(1).mesh));
});

test('the twin takes the mirrored shape; with symmetry off it is let go', () => {
  const pair = () => ({parts: [solid(1, [0, 0, 20], {tw: 2, form: 'trap', taper: .2}), solid(2, [0, 0, -20], {tw: 1, form: 'trap', taper: .2})], fits: []}), t = stage(pair(), 1); t.run("shpSet('face',[shpModel().N.findIndex(n=>n[2]>.7)])"); t.run('shp.axis=2;shpCommit("move",4)'); const [a, b] = [t.part(1), t.part(2)];
  assert.equal(b.form, 'mesh'); assert.ok(Math.abs(a.c[2] + b.c[2]) < 1e-6); assert.ok(Math.abs(vol(a) - vol(b)) < 1e-6 * vol(a)); const za = Math.max(...C.meshMetres(a).map(q => a.c[2] + q[2])), zb = Math.min(...C.meshMetres(b).map(q => b.c[2] + q[2])); assert.ok(Math.abs(za + zb) < 1e-6);
  const o = stage(pair(), 1); o.st.mirror = false; o.run("shpSet('face',[shpModel().N.findIndex(n=>n[1]>.7)])"); o.run('shpCommit("ext",4)'); assert.equal(o.part(1).tw, undefined); assert.equal(o.part(2).form, 'trap');
});

test('a part on the middle keeps both its sides the same, and what stands on a face goes with it', () => {
  const ship = {parts: [solid(1, [0, 0, 0]), {...solid(3, [0, 7, 0]), s: [4, 4, 4], placement: {parentStructureId: 1}}], fits: [{id: 9, k: 'g', host: 1, p: [6, 5, 2], n: [0, 1, 0]}, {id: 10, k: 'g', host: 1, p: [6, 0, 5], n: [0, 0, 1]}, {id: 11, k: 'g', host: 3, p: [0, 9, 0], n: [0, 1, 0]}]}, t = stage(ship, 1);
  t.run("shpSet('face',[shpModel().N.findIndex(n=>n[1]>.7)])"); t.run('shpCommit("ext",3)'); assert.equal(t.part(3).c[1], 10); assert.deepEqual([...ship.fits.map(f => f.p[1])], [8, 0, 12]);
  t.run("shpSet('face',[shpModel().N.findIndex(n=>n[2]>.7)])"); t.run('shpCommit("ext",2)'); assert.ok(Math.abs(t.part(1).s[1] - 14) < 1e-6, 'both sides'); assert.ok(Math.abs(t.part(1).c[2]) < 1e-9); assert.equal(ship.fits[1].p[2], 7);
});

test('keys: E, a number and Enter; Esc gives up; a wing keeps its own way', () => {
  const t = stage({parts: [solid(1, [0, 0, 0]), solid(2, [0, 50, 0], {k: 'wing', form: 'airfoil'})], fits: []}, 1), key = (k, o = '{}') => t.run(`shpKey({key:${JSON.stringify(k)},preventDefault(){},...${o}})`); t.run('shp.mouse=[200,200]'); t.tap(0, 5, 0); for (const k of ['e', '1', '2', 'Enter']) key(k); assert.ok(Math.abs(t.part(1).s[2] - 22) < 1e-9); for (const k of ['g', 'x', '5', 'Escape']) key(k); assert.ok(Math.abs(t.part(1).s[0] - 20) < 1e-9); assert.equal(t.log.length, 1);
  assert.equal(t.run('shpWay(ship.parts[1])'), 'no'); assert.equal(t.run("shpWay({k:'struct',form:'hull',hullProfile:{}})"), 'sec'); assert.equal(t.run("shpWay({k:'gen'})"), null);
});

test('one pull at a time: a second press, another choice and whatever else touches the design give it up or set it down', () => {
  const own = t => JSON.stringify(Object.entries(t.part(1)).filter(([k]) => k[0] !== '_').sort()), t = stage({parts: [solid(1, [0, 0, 0])], fits: []}, 1), was = own(t); t.run('shp.mouse=[200,200]'); t.tap(0, 5, 0); const [x, y] = t.at(0, 5, 0);
  t.run("shpKey({key:'e',preventDefault(){}})"); t.run(`shpHand({pointerType:'mouse',clientX:200,clientY:150},'move')`); assert.notEqual(own(t), was);
  assert.equal(t.run(`shpDragStart(${x},${y})`), false, 'a second pull does not begin'); t.run("shpSettle()"); assert.equal(own(t), was); assert.equal(t.run('shp.drag'), null);
  t.run(`shpDragStart(${x},${y})`); t.run(`shpDragMove(${x},${y - 40})`); t.tap(0, 0, 5); assert.equal(t.run('shp.faces.length'), 1); t.run('shpDragEnd(false)'); assert.ok(t.part(1).s[2] > 10 && t.part(1).s[0] === 20, 'the amount goes to the face it was pulled on');
  t.run(`shpDragStart(${x},${y})`); t.run("shpSet('all')"); assert.equal(t.run('shp.drag'), null);
  for (const n of ['function undo() {', 'function redo() {', 'async function saveCurrent() {', 'function setShip(s, opts) {', 'async function trialStart(opts={}){', 'function mutate(label, fn, what, opts) {', 'function designUISavedDesign(ask){']) assert.match(app.slice(app.indexOf(n), app.indexOf(n) + n.length + 90), /shpSettle\(\)/, n);
});

test('symmetry on: what would make the two sides differ is refused, and an edge is removed on both', () => {
  const t = stage({parts: [solid(1, [0, 0, 0])], fits: []}, 1); t.run("shpSet('face',[shpModel().N.findIndex(n=>n[1]>.7)])"); assert.equal(t.run('shp.axis=2;shpCommit("move",2)'), false); assert.match(t.log.at(-1), /対称/); assert.equal(t.run('shp.turn=0;shpCommit("turn",15)'), false); assert.equal(t.run('shpCommit("scale",.5)'), true, 'narrower on both sides'); const z = C.meshMetres(t.part(1)).map(q => q[2]); assert.ok(Math.abs(Math.max(...z) + Math.min(...z)) < 1e-9);
  t.run("shpSet('edge',[(e=>[e.a,e.b])(shpModel().E.find(e=>e.f.every(i=>Math.abs(shpModel().N[i][0])<.1)&&shpModel().V[e.a][1]>4&&shpModel().V[e.a][2]>0))])"); assert.equal(t.run('shpCommit("bev",1)'), true); const n = t.part(1).mesh.f.length; assert.equal(n, 8);
});

test('what stands on a face goes along on the twin too, and turns with a face that is tilted', () => {
  const g = (id, host, z) => ({id, k: 'g', host, p: [6, 5, z], n: [0, 1, 0]}), t = stage({parts: [solid(1, [0, 0, 20], {tw: 2}), solid(2, [0, 0, -20], {tw: 1})], fits: [g(9, 1, 21), g(10, 2, -23)]}, 1); t.run("shpSet('face',[shpModel().N.findIndex(n=>n[1]>.7)])"); t.run('shpCommit("ext",4)'); assert.deepEqual([...t.ship.fits.map(f => f.p[1])], [9, 9]); assert.ok(C.meshMetres(t.part(2)).every(q => q[1] + t.part(2).c[1] < 9 + 1e-9));
  const got = t.run("(shp.turn=2,shp.axis=1,shpMake('turn',10).moved.map(w=>w.n2&&w.n2.map(v=>+v.toFixed(3))))"); assert.ok(got.some(n => n && n[1] > .9 && Math.abs(n[0]) > .1)); const rows = t.run("shpRiders(shpPart(),shpMake('turn',10).moved).rows.map(r=>r.out.p[1])"); assert.equal(rows.length, 2); assert.ok(rows.every(y => y > 9.5 || y < 8.5), String(rows));
});

test('a section of the hull follows the finger, and what cannot be changed on it is not', () => {
  const t = stage({parts: [solid(1, [0, 0, 0], {form: 'hull', s: [100, 40, 20], hullProfile: {...C.HULLS.wedge, L: 100, W: 40, H: 20, stations: [[0, 1, 1, 0], [.5, .5, .5, 0], [.8, .3, .3, 0], [1, .1, .1, 0]]}})], fits: []}, 1);
  t.run('shpSecSet(1)'); assert.ok(Math.abs(t.run('shpSecGet()') - 20) < 1e-9); t.run('shpSecPut(26,true)'); assert.ok(Math.abs(t.run('shpSecGet()') - 26) < 1e-9); assert.equal(t.run("shpSecOff('h')"), false); t.run('shpSecSet(3)'); assert.equal(t.run("shpSecOff('x')"), true); assert.equal(t.run("shpSecOff('h')"), true);
});
// 2026-12-30 what the old window's corner editor had, now in 形 (docs/part-settings-2026-12-30.md)
test('a corner is put at a typed place, two corners are joined, a corner is added to an edge, all on both sides', () => {
  const ix = (x, y, z) => `shpModel().V.findIndex(q=>Math.hypot(q[0]-(${x}),q[1]-(${y}),q[2]-(${z}))<1e-6)`, new1 = () => stage({parts: [solid(1, [0, 0, 0])], fits: []}, 1);
  let t = new1(); t.run(`shpSet('vert',[${ix(10, 5, 5)}])`); t.run('shp.axis=0'); assert.equal(t.run("shpCommit('at',12)"), true); assert.ok(closed(t.part(1).mesh)); const far = t.run('shpModel().V.map(q=>q[0])'), top = Math.max(...far); assert.equal(far.filter(x => Math.abs(x - top) < 1e-6).length, 2, 'the corner and its other side'); assert.equal(t.run("shpMake('at',shpModel().V[shp.ids[0]][shp.axis]).same"), true, 'where it is already');
  t = new1(); t.run(`shpSet('edge',[[${ix(-10, 5, 5)},${ix(10, 5, 5)}]])`); assert.equal(t.run("shpCommit('mid',0)"), true); assert.equal(t.part(1).mesh.v.length, 10); assert.ok(closed(t.part(1).mesh)); assert.equal(t.run('shp.kind'), 'vert');
  t = new1(); t.run(`shpSet('vert',[${ix(-10, 5, 5)},${ix(10, 5, -5)}])`); assert.equal(t.run("shpCommit('join',0)"), true); assert.equal(t.part(1).mesh.f.length, 7); assert.ok(closed(t.part(1).mesh)); assert.equal(t.run('shp.kind'), 'edge'); assert.equal(t.run(`(shpSet('vert',[${ix(-10, 5, 5)},${ix(10, 5, 5)}]),shpCommit('join',0))`), false, 'already an edge');
});
test('a corner pulled on the ship moves from where it is, also while its typed place is shown', () => {
  const t = stage({parts: [solid(1, [0, 0, 0])], fits: []}, 1); t.tap(10, 5, 5); t.run("shp.tool.vert='at'"); const [x, y] = t.at(10, 5, 5); assert.equal(t.run(`shpGrab(${x},${y}).tool`), 'move');
});
