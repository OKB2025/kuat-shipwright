'use strict';
// 2026-12-28 (found while measuring the records of docs/ground-records-2026-12-27.md) A thrown shell that is shot down in its fall left a mark (k: 'x') which neither the picture nor the map knew: both threw and the ground battle stood still.
// And a wave of fifty craft of a raid was given its places in 0.5 to 3 s at one go. docs/ground-deep-fires-2026-12-27.md
const {test} = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), vm = require('node:vm'), trialOf = require('./helpers/walker-trial.cjs');
const root = path.resolve(process.env.KS_TEST_ROOT || path.join(__dirname, '..')), read = f => fs.readFileSync(path.join(root, f), 'utf8'), app = read('js/app.js');
const context = vm.createContext({console, structuredClone, performance});for (const f of ['data/reference.js', 'data/imperial2.js', 'data/user-examples.js', 'data/fleet.js', 'js/core.js']) vm.runInContext(read(f), context, {filename: f});
const {G} = vm.runInContext('({G:Ground})', context), FLAT = {at: () => [0, null]};
const clash = (a, d, o = {}) => { const b = G.createBattle(G.clashConfig(a, d, {seed: 4, kind: 6, land: FLAT, mission: 'front', ...o}));for (const s of b.sides) s.ai = true;G.start(b);return b; };
const cut = (a, b) => { const i = app.indexOf(a), j = app.indexOf(b, i + a.length);assert.ok(i >= 0 && j > i, a);return app.slice(i, j) + '\n'; };
// The scene without a page, as in ground-battle-3d-2026-12-26.cjs: what draws and sounds only keeps count.
const flight = trialOf(root), {C, run, x, trial, view} = flight;
run(`var R=Rts,GD=Ground,gdUnitVisible=()=>true,fxCount={},voy={w:null},GV={sel:new Set(),speed:1,paused:false},innerWidth=1200,innerHeight=800,renderHealth={lost:false},renderRetryTimer=0;for(const [k,v] of Object.entries({DEATH:{most:10},VOY_BOLT:{empire:[1,2,3],rebel:[3,2,1],cis:[2,2,2],republic:[1,1,1],neutral:[0,0,0]},wreckForget(){},deathStep(){}}))globalThis[k]??=v;
 for(const n of ['fxGreat','fxBlast','fxHit','fxLight','fxPuff'])globalThis[n]=p=>{fxCount[n]=(fxCount[n]||0)+1;fxCount.at=p;};`);
run(cut('// The ground battle in 3D (2026-12-26', '// v26 PLAN-007 ground combat').replace(/\/\/ =+\s*$/, ''));
Object.assign(view, {gl: {}, drawLand() {}, land: null, setFigures() {}, dropWorld() {}, setPuffs() {}, setShocks() {}, renderScale: .8, fleetCache: new Map(), pruneFleet() {}});view.canvas.getBoundingClientRect = () => ({left: 0, top: 0, width: 900, height: 600});view.cam = {target: [1, 2, 3], th: .4, ph: 1.2, r: 500, fov: .7};
Object.assign(run('SYSTEMS'), {endor: {key: 'endor', planet: {kind: 8, radius: flight.RADIUS}, sun: [.8, .4, .4], floor: 0}});
const small = () => { x.b = run(`(()=>{const land=gsLand(8,24);return GD.createBattle({seed:24,planet:{kind:8,name:'試験'},land,sides:[{faction:'empire',ai:false,role:'attack',forces:[{kind:'veh',key:'atst',n:2}],air:{sorties:0},lift:null},{faction:'rebel',ai:true,role:'defend',forces:GD.garrison('rebel',2)}]});})()`);run('GD.start(b);gsOpen(b);gsCount();fxCount.fxBlast=fxCount.fxHit=0');return x.b; };

test('the picture and the map know every mark a battle of guns leaves, a shell shot down among them', () => {
 const kinds = new Map();for (const [a, d, o] of [['cis', 'empire', {}], ['empire', 'cis', {}], ['cis', 'empire', {mission: 'push'}]]) { const b = clash(a, d, o);for (let i = 0; i < 90 && !b.result; i++) { G.step(b, 1);for (const f of b.fx) if (!kinds.has(f.k)) kinds.set(f.k, f); } }
 assert.ok(kinds.has('x'), 'a shell was shot down');assert.equal(kinds.get('x').a, undefined);assert.ok(['h', 'l', 'm', 'n', 'air'].every(k => kinds.has(k)), [...kinds.keys()].join());
 const b = small();for (const [k, f] of kinds) { x.f = JSON.parse(JSON.stringify(f));b.fx = [x.f];assert.doesNotThrow(() => run('gsFire(.01)'), 'picture: ' + k);trial.bolts = [];run('gs.pend=[]'); }
 // The map's own loop over the marks, with a pen that takes everything.
 const calls = [], ctx = new Proxy({}, {get: (o, p) => p in o ? o[p] : (...q) => { calls.push([p, ...q]); }, set: (o, p, v) => { o[p] = v;return true; }});x.ctx = ctx;x.V = {p: (p, q) => [p, q], k: 1};
 for (const [k, f] of kinds) { x.f = JSON.parse(JSON.stringify(f));b.fx = [x.f];b.time = f.t;calls.length = 0;assert.doesNotThrow(() => run(`{const b=x_b(),V=globalThis.V,ctx=globalThis.ctx;${cut(' for (const f of b.fx) { const age', ' // 2026-12-27 shells thrown over')}}`.replace('x_b()', 'globalThis.b')), 'map: ' + k);assert.ok(calls.length, 'something is drawn for ' + k); }
 run('gsClose()');
});

test('a shell shot down bursts in the air and not on the ground; one that comes through strikes at the second the battle says', () => {
 for (const down of [false, true]) {
  const b = small(), T0 = b.time;x.sh = {side: 0, by: 'u1', dir: 0, at: [2400, 700], t0: T0, t: T0 + 19.4, wide: 1.5, lob: {a: [600, 700], th: 1, v: 120}};b.shells = [x.sh];b.fx = [];trial.bolts = [];run('gs.time=sh.t0;gsShells()');assert.equal(trial.bolts.length, 1);
  // The battle goes by whole seconds: until the one after s.t nobody knows how the shell ends, and it is still on its way.
  b.time = T0 + 19;run('gs.time=sh.t0+19.9');assert.equal(run('gsShell(trial.bolts[0])'), true);assert.equal(run('fxCount.fxBlast'), 0);run('gs.time=sh.t0+20.01');assert.equal(run('gsShell(trial.bolts[0])'), true, 'a frame ahead of the battle');
  b.time = T0 + 20;if (down) x.sh.down = true;assert.equal(run('gsShell(trial.bolts[0])'), false);assert.equal(run('fxCount.fxBlast'), 1);const p = run('fxCount.at'), high = C.len(p) - C.len(run('gsAt(2400,700,gsGround(2400,700))'));
  assert.equal(run('fxCount.fxHit'), down ? 0 : 1, 'the ground is hit only by the one that came through');if (down) assert.ok(high > 5 && high < 200, 'over the ground: ' + high);else assert.ok(Math.abs(high) < 1, 'on it: ' + high);trial.bolts = [];b.shells = [];run('gsClose()');
 }
});

test('a shell whose end the battle never tells comes down by itself, and one of a ship goes by its own time', () => {
 // The battle was decided while it was on its way: the battle's clock stands still, the picture's goes on.
 const b = small(), T0 = b.time;x.sh = {side: 0, by: 'u1', dir: 0, at: [2400, 700], t0: T0, t: T0 + 19.4, wide: 1.5, lob: {a: [600, 700], th: 1, v: 120}};b.shells = [x.sh];b.fx = [];trial.bolts = [];run('gs.time=sh.t0;gsShells()');b.time = T0 + 10;b.result = {winner: 0};
 run('gs.time=sh.t0+20.1');assert.equal(run('gsShell(trial.bolts[0])'), false);assert.equal(run('fxCount.fxBlast'), 1);assert.equal(run('fxCount.fxHit'), 1);
 // A bolt of a ship overhead (no lob) strikes at s.t itself, as before.
 trial.bolts = [];x.sh = {side: 0, ship: 's', dir: 1, at: [1400, 700], t0: T0, t: T0 + 6.4};b.shells = [x.sh];run('gs.time=sh.t0;gsShells();gs.time=sh.t-.01');assert.equal(run('gsShell(trial.bolts[0])'), true);run('gs.time=sh.t+.01');assert.equal(run('gsShell(trial.bolts[0])'), false);assert.equal(run('fxCount.fxBlast'), 2);trial.bolts = [];b.shells = [];run('gsClose()');
});

test('the battle says of a thrown shell that it was shot down, and it does no harm', () => {
 const b = clash('empire', 'cis', {seed: 4}/* 2026-12-30 6 till all of one second fire at one time; 2026-12-28 no vehicle throws at another here, whose shots the battle counts too, in parts (docs/army-company-moves-2026-12-28.md) */), all = new Set();let marks = 0;for (let i = 0; i < 60; i++) { G.step(b, 1);for (const s of b.shells || []) all.add(s);marks += b.fx.filter(f => f.k === 'x' && f.t === b.time).length; }
 const down = [...all].filter(s => s.down);assert.ok(marks > 0);assert.equal(down.length, marks);assert.equal(down.length, b.shotDown[0][1] + b.shotDown[1][1]);
});

test('a wave of fifty craft gets the same places as before, and each place is judged once for the whole wave', () => {
 // The first places, as they were given before 2026-12-28 (main c8ab4484, the same seed).
 const was = {behead: [[1240, 340], [1190, 215], [1215, 265], [1165, 165], [1115, 90], [1265, 390], [1090, 40], [1315, 415], [1315, 265], [1215, 65], [1365, 440], [1290, 190]]/* against the walkers' battalion, as main 7a8163df gives them: the Army's own has a carrier for every squad now, and a wave goes round its defenders (docs/imperial-squads-2026-12-28.md) */, assault: [[1240, 340], [1190, 215], [1215, 265], [1165, 165], [1115, 90], [1265, 390], [1090, 40], [1315, 415], [1315, 265], [1215, 65], [1365, 440], [1290, 190]]};
 for (const [a, d, mission] of [['republic', 'empire', 'behead'], ['republic', 'cis', 'assault']]) {
  const b = clash(a, d, {mission, armies: [null, d]}), o = b.map.objectives;let looks = 0;while (b.time < 200 && !b.landers.length) { looks = 0;o.some = function (...q) { looks++;return Array.prototype.some.apply(this, q); };G.step(b, 1); }
  assert.equal(b.landers.length, 50, mission);assert.deepEqual(JSON.parse(JSON.stringify(b.landers.slice(0, 12).map(l => l.at))), was[mission]);
  assert.ok(looks < 10000, `${looks} places were looked at (148,486 when every craft looked at all of them)`);
 }
});
