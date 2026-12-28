// 2026-12-28 round shapes shaped by hand (docs/curves-by-hand-2026-12-28.md)
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
const root = path.join(__dirname, '..'), read = f => fs.readFileSync(path.join(root, f), 'utf8');
const c = vm.createContext({console, performance, navigator: {language: 'ja'}, window: {}, document: undefined}); for (const f of ['data/reference.js', 'data/imperial2.js', 'data/fleet.js', 'js/core.js']) vm.runInContext(read(f), c, {filename: f}); const C = vm.runInContext('Core', c);
const box = (L = 20, W = 10, H = 10) => ({id: 1, k: 'struct', form: 'mesh', c: [0, 0, 0], s: [L, W, H], yaw: 0, mesh: {v: [[-.5, -.5, -.5], [.5, -.5, -.5], [.5, -.5, .5], [-.5, -.5, .5], [-.5, .5, -.5], [.5, .5, -.5], [.5, .5, .5], [-.5, .5, .5]], f: [[0, 1, 2, 3], [0, 3, 7, 4], [0, 4, 5, 1], [3, 2, 6, 7], [1, 5, 6, 2], [4, 7, 6, 5]]}});
const vol = p => { const v = C.meshMetres(p); let s = 0; for (const t of p.mesh.f) for (let k = 1; k + 1 < t.length; k++) { const [a, b, d] = [v[t[0]], v[t[k]], v[t[k + 1]]]; s += a[0] * (b[1] * d[2] - b[2] * d[1]) + a[1] * (b[2] * d[0] - b[0] * d[2]) + a[2] * (b[0] * d[1] - b[1] * d[0]); } return s / 6; };
const closed = m => { const e = new Map(); for (const t of m.f) t.forEach((x, i) => { const k = x + '_' + t[(i + 1) % t.length]; e.set(k, (e.get(k) || 0) + 1); }); for (const [k, n] of e) { const [a, b] = k.split('_'); if (n !== 1 || e.get(b + '_' + a) !== 1) return false; } return true; };
const good = (r, want) => { assert.ok(!r.error, r.error); const p = {...box(), mesh: r.mesh}; assert.ok(closed(r.mesh)); if (want != null) assert.ok(Math.abs(vol(p) - want) < 1e-6 * Math.abs(want), `${vol(p)} is not ${want}`); return p; };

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
    mutate(label, fn) { log.push(label); fn(); return true; }, toast: x => log.push('! ' + x), sndUI() {}, renderPanel() {}, refreshOverlay() {}, requestDraw() {}, shelfSync() {}, showPreview() {}, queuePreview() {}, touch() {}, clearHover() {}, xfReset() {}, fmtM: v => v + ' m'});
  vm.runInContext(part('function veSymmetryPeers(', 'function veUndoLocal(') + part('function xfFollowers(', 'const xfPos=') + part('const r6=', '// Which parts turn') + part('function xfTurns(', '// Preserve the heading') + "function xfFitOut(f,p){return {...publicCopy(f),p};}" + part('function seatThruster(', '// UI-002/003/004') + "function xfApply(rows){for(const r of rows)Object.assign(r.it,r.out);}" + block, g);
  const run = s => vm.runInContext(s, g), at = (x, y, z) => run(`(s=>[s[0],s[1]])(view.project([${x},${y},${z}]))`), tap = (...p) => run(`shpTap(${at(...p)})`), pull = (from, dx, dy) => { const [x, y] = at(...from); assert.ok(run(`shpDragStart(${x},${y})`), 'the finger is on what is chosen'); for (const t of [.5, 1]) run(`shpDragMove(${x + dx * t},${y + dy * t})`); run('shpDragEnd(false)'); };
  return {run, tap, pull, at, ship, st, log, part: i => ship.parts.find(p => p.id === i)};
}
const solid = (id, c, o = {}) => ({id, k: 'struct', form: 'box', c, s: [20, 10, 10], yaw: 0, taper: 0, ...o});

const round = () => { const t = stage({parts: [solid(1, [0, 0, 0], {s: [60, 20, 20]})], fits: []}, 1); t.run("shpSet('all')"); t.run("shpPress('round')"); return t; };
const ends = p => [0, 1, 2].map(a => { const v = C.meshMetres(p).map(q => q[a]); return [Math.min(...v), Math.max(...v)]; });

test('a box made round: as large as it was, smooth, closed, and back again', () => {
  const t = round(), p = t.part(1); assert.equal(p.form, 'mesh'); assert.ok(p.round); assert.deepEqual([...p.s].map(v => +v.toFixed(6)), [60, 20, 20]); assert.ok(p.mesh.f.length >= 384 && p.mesh.f.length <= 1600); assert.ok(closed(p.mesh)); const v = vol(p); assert.ok(v > 60 * 20 * 20 * .45 && v < 60 * 20 * 20 * .8, String(v));
  t.run("shpPress('round')"); assert.equal(t.part(1).round, undefined); assert.equal(t.part(1).mesh.f.length, 6); assert.ok(Math.abs(vol(t.part(1)) - 24000) < 1e-3, 'the box it was');
});

test('a cut round a round shape changes nothing but what can be taken hold of; the ring then makes it wider', () => {
  const t = round(), v = vol(t.part(1)), s = [...t.part(1).s]; t.run("shpSet('edge',[(e=>[e.a,e.b])(shpModel().E.find(e=>Math.abs(shpModel().V[e.a][0]-shpModel().V[e.b][0])>20))])"); assert.equal(t.run("shpCommit('cut',.5)"), true); const p = t.part(1); assert.ok(Math.abs(vol(p) / v - 1) < .02, String(vol(p) / v)); assert.deepEqual([...p.s].map(x => +x.toFixed(4)), s.map(x => +x.toFixed(4))); assert.equal(t.run('shp.edges.length'), 4, 'the ring is in the hand');
  assert.equal(t.run("shpCommit('scale',1.3)"), true); const b = ends(t.part(1)); assert.ok(b[1][1] > 11.5 && b[1][1] < 14.5, 'about as much as was asked for: ' + b[1][1]); assert.ok(Math.abs(b[2][0] + b[2][1]) < 1e-6, 'both sides alike'); assert.ok(closed(t.part(1).mesh));
});

test('a face of a round shape swells by what the finger asks; a gun on it goes along; what is saved comes back the same', () => {
  const t = round(); t.ship.fits.push({id: 9, k: 'g', host: 1, p: [0, 10, 0], n: [0, 1, 0]}); const top = ends(t.part(1))[1][1]; t.run("shpSet('face',[shpModel().N.findIndex(n=>n[1]>.7)])"); assert.equal(t.run('shpTool()'), 'puff'); assert.equal(t.run("shpCommit('puff',4)"), true); const p = t.part(1), b = ends(p)[1][1] + p.c[1]; assert.ok(b > top + 2.5 && b < top + 7, String(b)); assert.ok(t.ship.fits[0].p[1] > 12, String(t.ship.fits[0].p[1]));
  const keep = JSON.parse(JSON.stringify(p, (k, v) => k[0] === '_' ? undefined : v)); assert.ok(C.cleanRound(keep.round, keep.mesh)); keep.mesh.v[7] = [0, 0, 0]; assert.equal(C.cleanRound(keep.round, keep.mesh), null, 'a surface that is not the one of its cage is a plain mesh');
});

test('sharp edges stay sharp', () => {
  const t = round(); t.run("shpSet('edge',[(e=>[e.a,e.b])(shpModel().E.find(e=>Math.abs(shpModel().V[e.a][0]-shpModel().V[e.b][0])>20))])"); const v = vol(t.part(1)); assert.equal(t.run("shpCommit('sharp',0)"), true); assert.ok(t.part(1).round.sharp.length); assert.ok(vol(t.part(1)) > v); assert.ok(closed(t.part(1).mesh));
});

test('the whole ring from one of its edges; along the hull there is none', () => {
  const t = round(), long = "(e=>[e.a,e.b])(shpModel().E.find(e=>Math.abs(shpModel().V[e.a][0]-shpModel().V[e.b][0])>20))"; t.run(`shpSet('edge',[${long}])`); t.run("shpCommit('cut',.5)"); t.run('shpSet("edge",[shp.edges[0]])'); t.run("shpPress('ring')"); assert.equal(t.run('shp.edges.length'), 4); assert.equal(t.run('shpTool()'), 'scale');
});

test('twins: both have the cage, each its own side; loaded, copied and cut they stay whole', () => {
  const t = stage({parts: [solid(1, [0, 0, 40], {s: [60, 20, 20], tw: 2}), solid(2, [0, 0, -40], {s: [60, 20, 20], tw: 1})], fits: []}, 1); t.run("shpSet('all')"); t.run("shpPress('round')"); t.run("shpSet('face',[shpModel().N.findIndex(n=>n[2]>.7)])"); assert.equal(t.run("shpCommit('puff',5)"), true);
  const [a, b] = [t.part(1), t.part(2)]; assert.ok(a.round && b.round); for (const p of [a, b]) assert.ok(C.cleanRound(p.round, p.mesh), 'the surface is the one of its cage'); assert.ok(Math.abs(vol(a) - vol(b)) < 1e-6 * vol(a)); assert.ok(Math.abs(ends(a)[2][1] + a.c[2] + ends(b)[2][0] + b.c[2]) < 1e-6);
  const s = C.newShip({...C.HULLS.wedge}, 'r'); s.parts.push(JSON.parse(JSON.stringify(a, (k, v) => k[0] === '_' || k === 'tw' ? undefined : v))); s.nextId = 50; const back = C.deserialize(JSON.parse(JSON.stringify(C.serialize(s)))), p = back.parts.find(q => q.id === 1); assert.ok(p.round, 'read back'); assert.deepEqual(JSON.parse(JSON.stringify(p.round.f)), JSON.parse(JSON.stringify(a.round.f)));
});

test('changed corner by corner elsewhere, a round part is a plain one', () => {
  const t = round(), p = t.part(1); p.mesh = {v: p.mesh.v.map((q, i) => i === 7 ? [q[0] * 1.05, q[1], q[2]] : q), f: p.mesh.f}; t.run('shp.cache=null'); assert.equal(t.run('!!shpModel().S'), false); assert.equal(p.round, undefined);
});

test('in or out of a round part: the quick answer is the slow one', () => {
  const p = {...round().part(1)}, q = {...p, mesh: {v: p.mesh.v, f: p.mesh.f}}; delete q.round; let r = 7; const n = () => (r = r * 16807 % 2147483647) / 2147483647 - .5; for (let i = 0; i < 4000; i++) { const x = [n() * 62, n() * 21, n() * 21]; assert.equal(C.inStruct(p, x), C.inStruct(q, x)); }
});
