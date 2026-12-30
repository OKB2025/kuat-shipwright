'use strict';
// 2026-12-31 (user 「なぜ降下中のシャトルが攻撃を受けても撃墜されないの？」; docs/ground-hits-seen-2026-12-31.md) Fire at a landing craft is seen for what it does: what strikes bursts on its field or on its hull, what misses goes clear past it, and one shot down burns and falls to the ground.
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


run('ellipsoidEntry = typeof ellipsoidEntry === "function" ? ellipsoidEntry : null;hitSize = (E, L) => 1;log = [];for (const n of ["fxGreat", "fxBlast", "fxHit", "fxLight", "fxPuff"]) globalThis[n] = (...p) => { log.push([n, ...p]); }');
if (!run('ellipsoidEntry')) run(/function ellipsoidEntry\(.*\n/.exec(app)[0]);
// A craft on its way down, 20 s before the ground, and a gun 1,500 m off.
const scene = () => { const b = small(), l = {id: 'l9', side: 0, key: 'x', ref: null, dims: [18, 19, 6], at: [1500, 1700], heading: -Math.PI / 2, low: true, t0: b.time - 25, t1: b.time + 15, t2: b.time + 23, t3: b.time + 60, t4: b.time + 90, lost: null, cargo: []};b.landers = [l];const gs = run('gs');gs.speed = 1;gs.time = b.time;run('gsLanders(.05)');x.u9 = b.units.find(u => u.side === 1 && u.kind === 'veh') || b.units.find(u => u.side === 1);return {b, l, gs, L: gs.landers.get('l9')}; };
const mark = (o, n = 4) => { x.f9 = {t: 0, a: [1500, 200], up: [1500, 1900, 60], k: 'y', side: 1, u: x.u9.id, w: 0, n, L: 'l9', ...o};run('trial.bolts=[];gs.pend=[];log.length=0;gsSkyShot(f9)');for (const q of run('gs.pend')) { q.t = 0; }run('for(const q of gs.pend)gsSkyBolt(q);gs.pend=[]');return run('trial.bolts'); };

test('the battle says who was fired at, how much strikes and whether its field stands', () => {
 const b = clash('republic', 'empire', {mission: 'assault'});let held = 0, bare = 0, n = 0;for (let i = 0; i < 260 && !b.result; i++) { G.step(b, 1);for (const f of b.fx) if (f.k === 'y' && f.L) { n++;assert.ok(b.landers.some(L => L.id === f.L));assert.ok(f.hit >= 0);if (f.held) held++;else bare++; } }
 assert.ok(n > 20, String(n));
});

test('what misses goes clear of the craft, what strikes meets it where it will be', () => {
 const {gs, L, l} = scene();
 for (let k = 0; k < 40; k++) for (const q of mark({hit: 0, held: true})) { assert.equal(q.hit, null);const at = run('gsLanderAt')(L, gs.time + C.len(C.sub(L.P, q.pos)) / q.spd).P, d = C.sub(at, q.pos), way = C.norm(q.vel), s = d[0] * way[0] + d[1] * way[1] + d[2] * way[2], off = Math.hypot(...d.map((v, i) => v - way[i] * s));assert.ok(off > l.dims[0] * .6, `${off} m past it`); }
 for (const held of [true, false]) for (let k = 0; k < 20; k++) { const bolts = mark({hit: 4, held});assert.equal(bolts.length, 4);for (const q of bolts) { assert.ok(q.hit && q.hit.L === L);const o = q.hit.off;assert.ok(Math.hypot(...o) < l.dims[0] * .7 && Math.hypot(...o) > 1.5, String(o)); } }
 run('gsClose()');
});

test('on a field it bursts as on a ship\'s and leaves nothing; on the hull it throws sparks and smokes', () => {
 const {gs, L} = scene();
 for (const held of [true, false]) { const [q] = mark({hit: 1, held}, 1);x.q9 = q;run('log.length=0;gsSkyHit(q9)');const h = run('log').find(p => p[0] === 'fxHit')[1];assert.equal(h.look, held ? 'shield' : 'hull');assert.ok(C.len(C.sub(h.pos, L.P)) < 15);assert.equal(L.sore?.length || 0, held ? 0 : 1); }
 run('log.length=0');gs.time += .2;run('gsLanders(.2)');assert.ok(run('log').some(p => p[0] === 'fxPuff'), 'it smokes');run('gsClose()');
});

test('one shot down burns, falls and lies where it came down; it no longer goes in one blast in the air', () => {
 const {gs, l, L} = scene();const drawn = run('gsLanderDown').toString();assert.ok(!/dead: true/.test(drawn) && /char: /.test(drawn), 'a hull that is dead is not drawn (Gfx)');const h0 = C.len(L.P) - flight.RADIUS;l.lost = gs.time;run('log.length=0');const hs = [];
 for (let i = 0; i < 300 && !L.down?.hit; i++) { gs.time += .05;trial.t += .05;run('gsLanders(.05)');hs.push(C.len(L.P) - flight.RADIUS); }
 assert.ok(L.down.hit, 'it reaches the ground');assert.ok(hs.length > 20, `it takes a while: ${hs.length * .05} s from ${h0} m`);assert.ok(hs.at(-1) < h0 - 15);const kinds = run('log').map(p => p[0]);assert.equal(kinds.filter(k => k === 'fxGreat').length, 1);assert.ok(kinds.indexOf('fxGreat') > kinds.indexOf('fxPuff'), 'the great blast is at the ground');assert.ok(kinds.filter(k => k === 'fxPuff').length > 20);
 const P = [...L.P];for (let i = 0; i < 20; i++) { trial.t += 1;gs.time += 1;run('gsLanders(.05)'); }assert.ok(C.len(C.sub(P, L.P)) < .01, 'it lies there');assert.equal(L.gone, undefined);trial.t += 60;run('gsLanders(.05)');assert.equal(L.gone, true);run('gsClose()');
});

test('a great beam bursts on the craft it meets: once a packet, on its field or on its hull', () => {
 const {gs, l, L} = scene(), w = run('GD.craftWay')(l, gs.time, () => 0), z = w.z + 3;gs.sweeps = null;x.s9 = {t: gs.time, k: 'sweep', side: 1, u: x.u9.id, w: 0, a: [1500, 200, 2], s: 2, pts: [null, [w.x, w.y, z, 1], [w.x, w.y, z, 2], [w.x + 90, w.y, z, 0]]};
 run('log.length=0;gsSweepOn(s9)');const looks = [];for (let i = 0; i < 12; i++) { gs.time += .19;run('log.length=0;gsSweeps()');for (const p of run('log')) if (p[0] === 'fxHit') looks.push(p[1].look); }
 assert.deepEqual(looks, ['shield', 'hull']);assert.equal(L.sore?.length, 1);run('gsClose()');
});
