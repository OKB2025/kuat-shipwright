// 2026-12-26 (user「地上戦も艦隊と同様に部隊ごとに指揮グループ化、簡易マップで部隊符号を出しつつ戦闘指示して」; docs/ground-platoon-2026-12-26.md): the battalion as what orders are given to, and the map with its signs.
const {test} = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
const root = path.resolve(process.env.KS_TEST_ROOT || path.join(__dirname, '..')), context = vm.createContext({console, structuredClone, performance, navigator: {language: 'en-US'}});
for (const f of ['data/reference.js', 'data/imperial2.js', 'data/fleet.js', 'js/core.js', 'js/gfx.js', 'js/lang-en.js', 'js/i18n.js']) vm.runInContext(fs.readFileSync(path.join(root, f), 'utf8'), context, {filename: f});
const run = code => vm.runInContext(code, context), {R, G, X, t} = run('({R:Rts,G:Ground,X:Gfx,t:KSI18n.t})'), plain = v => JSON.parse(JSON.stringify(v)), hyp = Math.hypot, app = fs.readFileSync(path.join(root, 'js/app.js'), 'utf8');
// The ground screens' own code, without a page (as in tests/ground-combat-ui.cjs).
const body = new Set();context.BODY = body;
run(`const C=Core,R=Rts,esc=s=>String(s),num=v=>String(v),fCr=v=>v+' cr',T=s=>KSI18n.t(s),I18N=KSI18n,said=[],toast=s=>said.push(s),STORE={},window={addEventListener(){},KSRotate:{update(){}}},document={body:{classList:{toggle(k,on){on?BODY.add(k):BODY.delete(k);},add(k){BODY.add(k);},remove(...l){l.forEach(k=>BODY.delete(k));}}},addEventListener(){},querySelector(){return null},head:{appendChild(){}}},$=()=>null,$$=()=>[],
 LS={get(k){return STORE[k]??null},set(k,v){STORE[k]=v;return true}},Store={init(){},db:null},voyDownload=()=>{},msOwners=()=>({}),voyObTgs=ob=>ob.ctgs.flatMap(c=>c.tgs),msAt=(st,id)=>st.at[id],msReadyShips=t=>t.ships,msSysName=k=>k;`);
const from = app.indexOf('// v26 PLAN-007 ground combat'), to = app.indexOf('// (tests) the ground screens from outside', from);assert.ok(from >= 0 && to > from);run(app.slice(from, to));
const cellAt = (x, y) => Math.min(39, Math.floor(y / 50)) * 60 + Math.min(59, Math.floor(x / 50));
const SPOTS = {4: [-5500, -6600], 8: [17600, 3300]}, LANDS = {};
const landOf = kind => { const [u0, v0] = SPOTS[kind], got = LANDS[kind] ||= new Map(), sea = X.LAND.kinds[kind].sea > -5 ? 0 : -1e4;return {at(x, y) { const k = x * 1e4 + y;if (!got.has(k)) { const h = X.landAt(kind, u0 + x - 1500, v0 + y - 1000, 16), w = Math.max(sea, Math.abs(X.landAt.river) < 1.4 ? X.landAt.water : -1e4);got.set(k, [h, w > h ? w : null]); }return got.get(k); }}; };
const flat = {at: () => [100, null]};
// An Imperial regiment on the ground, and ten men in a corner who see nothing.
function regiment(land = flat, kind = 2, seed = 5) {
 const b = G.createBattle({seed, planet: {kind}, land, sides: [{faction: 'empire', role: 'attack', forces: G.forcesFromRegiments([R.makeRegiment('empire', '第1連隊')], 'empire', 'A'), lift: null}, {faction: 'cis', role: 'defend', forces: [{kind: 'inf', name: '守備', troops: 10}]}]}), foe = b.units.find(u => u.side === 1);
 b.go = n => { for (let i = 0; i < n && !b.result; i++) { foe.pos = [2995, 5];foe.sight = 1;foe.sup = 1;G.step(b, 1); } };return b;
}
const own = b => b.units.filter(u => u.side === 0);

test('a battalion is its companies and the platoons that go with it; what goes with none is the regiment’s own', () => {
 const b = regiment(), g = G.groups(b, 0), all = own(b);assert.equal(g.reduce((n, q) => n + q.units.length, 0), all.length);assert.equal(new Set(g.flatMap(q => q.units.map(u => u.id))).size, all.length, 'every unit in one group');
 const bns = g.filter(q => q.bi != null);assert.equal(bns.length, 4);assert.deepEqual(plain(bns.map(q => q.name)), ['第1大隊', '第2大隊', '第3大隊', '第4大隊']);for (const q of g) for (const u of q.units) assert.equal(G.groupOf(u), q.key);
 for (const u of all.filter(u => u.line)) { const q = g.find(q => q.units.includes(u));assert.equal(q.bi, u.bn ?? null);if (u.bn == null) assert.equal(q.name, '連隊直轄'); }
 // Before the start a platoon goes with another battalion, or none; not once its first vehicle is down.
 const u = all.find(u => u.line);assert.equal(G.attach(b, u.id, 2), true);assert.ok(G.groups(b, 0).find(q => q.bi === 2).units.includes(u));assert.equal(G.attach(b, u.id, null), true);assert.ok(G.groups(b, 0).find(q => q.bi == null).units.includes(u));assert.equal(G.attach(b, u.id, 9), false);
 G.attach(b, u.id, 1);G.start(b);assert.equal(G.attach(b, u.id, 0), false);assert.equal(u.bn, 1);
 // Those of no regiment are one group.
 const d = G.createBattle({seed: 3, planet: {kind: 2}, land: flat, sides: [{faction: 'empire', role: 'attack', forces: [{kind: 'inf', name: 'x', troops: 20}], lift: null}, {faction: 'cis', role: 'defend', forces: G.garrison('cis', 2, {fort: 2})}]});assert.deepEqual(plain(G.groups(d, 1).map(q => q.name)), ['守備隊', '防御陣地']);assert.equal(G.groups(d, 0)[0].name, 'その他の部隊');
});
test('a battalion sent to a place keeps its order: nobody in another’s place, nobody where its kind cannot be, twice the same', () => {
 for (const [land, kind] of [[flat, 2], [landOf(8), 8], [landOf(4), 4]]) {
  const go = () => { const b = regiment(land, kind);G.start(b);b.go(5);const g = G.groups(b, 0)[0], ids = g.units.map(u => u.id), was = g.units.map(u => [...u.pos]);G.order(b, ids, {type: 'move', to: [1500, 1000]});return {b, us: g.units, was}; };
  const {b, us, was} = go(), T = us.map(u => u.order.to);assert.ok(us.length >= 4);
  for (const [i, u] of us.entries()) { assert.equal(u.order.type, 'move');const c = cellAt(...T[i]);if (u.prof?.climb) assert.ok(b.map.slope[c] <= u.prof.climb && b.map.deep[c] <= u.prof.wade, `${u.name} on ground of ${b.map.slope[c]}°`);if (!u.order.short) assert.ok(hyp(T[i][0] - 1500, T[i][1] - 1000) < 420, `${u.name} ${T[i]}`); }
  if (land === flat) {
   for (let i = 0; i < us.length; i++) for (let j = i + 1; j < us.length; j++) assert.ok(hyp(T[i][0] - T[j][0], T[i][1] - T[j][1]) >= 65, `${us[i].name} and ${us[j].name} ${hyp(T[i][0] - T[j][0], T[i][1] - T[j][1])} m apart`);
   // The middle of them comes to the place; no two of them that were far apart across the way change sides.
   const mid = l => [0, 1].map(k => l.reduce((n, p) => n + p[k], 0) / l.length);assert.ok(hyp(mid(T)[0] - 1500, mid(T)[1] - 1000) < 1);const m0 = mid(was), a = Math.atan2(1000 - m0[1], 1500 - m0[0]);assert.ok(hyp(m0[0] - 1500, m0[1] - 1000) > 100, `${m0} ${a}`);
  }
  const again = go();assert.deepEqual(plain(again.us.map(u => u.order)), plain(us.map(u => u.order)));
 }
 // The same order again: they stay where they are to go (nobody walks about the place).
 const b = regiment();G.start(b);const ids = G.groups(b, 0)[0].units.map(u => u.id), pick = () => ids.map(i => b.units.find(u => u.id === i));G.order(b, ids, {type: 'move', to: [1500, 1000]});b.go(1500);const at = pick().map(u => [...u.pos]);for (const u of pick()) assert.ok(!u.moving, `${u.name} still ${G.doing(b, u)}`);
 G.order(b, ids, {type: 'move', to: [1500, 1000]});for (const [i, u] of pick().entries()) assert.ok(hyp(u.order.to[0] - at[i][0], u.order.to[1] - at[i][1]) < 60, `${u.name}: ${u.order.to} from ${at[i]}`);
});
test('where there is no way the order goes as near as it can, and the unit says why it stands', () => {
 // A wall of 60° across the field: neither men nor walkers pass it.
 const wall = {at: (x, y) => [x < 1500 ? 100 : x < 1700 ? 100 + (x - 1500) * 1.8 : 460, null]}, b = regiment(wall);G.start(b);const u = own(b).find(u => u.key === 'atat');u.pos = [800, 1000];G.lineUp(b, true);b.go(1);
 const can = G.canGo(b, u);const S = G.LAND.step, sq = (x, y) => can[Math.floor(y / S) * Math.round(3000 / S) + Math.floor(x / S)];assert.equal(can.length, 3000 * 2000 / S / S);assert.deepEqual([sq(1000, 500), sq(1600, 1000), sq(2500, 1000)], [1, 0, 0]);G.order(b, [u.id], {type: 'move', to: [2500, 1000]});assert.equal(u.order.short, true);assert.ok(u.order.to[0] < 1560, `${u.order.to}`);
 G.order(b, [u.id], {type: 'move', to: [1100, 900]});assert.ok(!u.order.short);const w = G.wayOn(b, u);assert.ok(w.length >= 2);assert.deepEqual(plain(w[0]), plain(u.pos));assert.ok(hyp(w.at(-1)[0] - 1100, w.at(-1)[1] - 900) < 60);b.go(3);assert.ok(['move', 'form'].includes(G.doing(b, u)));G.order(b, [u.id], {type: 'hold'});assert.equal(G.wayOn(b, u), null);
});
test('the signs: one for each unit while there is room, one for a battalion where they would lie on one another, none on another', () => {
 const b = regiment();G.start(b);context.B = b;run('GV.b=B;GV.sel=new Set();GV.near=new Map();');
 const marks = k => run(`gdMarks(B,(u,p)=>[p[0]*${k},p[1]*${k}])`), mine = l => l.filter(q => q.side === 0), us = own(b);us.forEach((u, i) => u.pos = [400 + (i % 6) * 300, 300 + Math.floor(i / 6) * 300]);
 let l = mine(marks(1));assert.equal(l.length, us.length);assert.ok(l.every(q => q.us.length === 1 && !q.at));
 // All of the field on 300 pixels: the battalions' signs, every unit in one of them.
 l = mine(marks(.05));const ids = l.flatMap(q => q.us.map(u => u.id));assert.equal(ids.length, us.length);assert.equal(new Set(ids).size, us.length);assert.equal(l.length, G.groups(b, 0).length);for (const q of l) assert.ok(q.us.every(u => G.groupOf(u) === q.key));
 const W = run('GD_SIGN');for (let i = 0; i < l.length; i++) for (let j = i + 1; j < l.length; j++) assert.ok(Math.abs(l[i].x - l[j].x) >= W.w || Math.abs(l[i].y - l[j].y) >= W.h, 'two signs on one another');for (const q of l) if (q.at) assert.ok(hyp(q.x - q.at[0], q.y - q.at[1]) <= W.off + 1e-6);
 // One chosen by itself keeps a sign of its own; drawing nearer they part again, not at the scale at which they came together.
 const one = us[0].id;run(`GV.sel=new Set(['${one}'])`);assert.ok(mine(marks(.05)).some(q => q.us.length === 1 && q.us[0].id === one));run('GV.sel=new Set()');
 const pair = G.groups(b, 0)[0].units.slice(0, 2);for (const u of us) if (!pair.includes(u)) u.pos = [2900, 1900];const near = gap => { pair[0].pos = [500, 500];pair[1].pos = [500 + gap, 500];return mine(marks(1)).some(q => q.us.length === 2 && q.us.includes(pair[0])); };
 assert.equal(near(25), false);assert.equal(near(15), true);assert.equal(near(25), true, 'still one');assert.equal(near(30), false);
});
test('a finger takes the nearest sign within 22 pixels; a second tap takes its whole battalion; an order goes to all of it', () => {
 const b = regiment();G.start(b);b.go(2);context.B = b;run('GV.b=B;GV.mode="battle";GV.sel=new Set();GV.near=new Map();GV.multi=false;GV.cmd="move";GV.spectate=false;GV.v={k:1,p:(x,y)=>[x,y],w:(x,y)=>[x,y]};');
 const us = own(b);us.forEach((u, i) => u.pos = [200 + (i % 8) * 200, 500 + Math.floor(i / 8) * 200]);const draw = () => run('GV.marks=gdMarks(B,(u,p)=>[p[0],p[1]])'), sel = () => [...run('[...GV.sel]')];draw();
 const u = us.find(u => u.kind === 'inf'), [x, y] = u.pos;run(`gdTap(${x + 21},${y - 21})`);assert.deepEqual(sel(), [u.id]);assert.equal(u.order.type, 'hold');run(`gdTap(${x + 3},${y})`);const g = G.groups(b, 0).find(q => q.units.includes(u));assert.deepEqual(sel().sort(), plain(g.units.map(u => u.id)).sort());run(`gdTap(${x},${y})`);assert.deepEqual(sel(), [u.id], 'a third the unit again');run(`gdTap(${x},${y})`);
 run('gdTap(1100,1500)');for (const v of g.units) assert.equal(v.order.type, 'move', v.name);assert.ok(us.filter(v => !g.units.includes(v)).every(v => v.order.type === 'hold'));
 assert.equal(run(`gdPickMark(${x + 23},${y})`), null);
 // Two signs within reach of the finger: the nearer.
 us[1].pos = [x + 40, y];draw();const q = run(`gdPickMark(${x + 24},${y})`);assert.equal(q?.us[0].id, us[1].id);
});
test('a battalion of which only vehicles are here has its name, and a platoon can go with it', () => {
 // The walkers' own regiment, a landing of vehicles alone, and a battalion whose men stayed aboard.
 const all = G.forcesFromRegiments([R.makeRegiment('empire', '第1連隊')], 'empire', 'A'), battle = forces => G.createBattle({seed: 5, planet: {kind: 2}, land: flat, sides: [{faction: 'empire', role: 'attack', forces, lift: null}, {faction: 'cis', role: 'defend', forces: [{kind: 'inf', name: '守備', troops: 10}]}]});
 for (const forces of [all.filter(f => f.kind === 'veh'), all.filter(f => f.kind === 'veh' || f.src.bi !== 0)]) {
  const b = battle(forces), g = G.groups(b, 0), us = own(b);assert.ok(us.some(u => u.line));assert.equal(g.reduce((n, q) => n + q.units.length, 0), us.length);
  for (const q of g) { assert.equal(q.reg, '第1連隊');assert.equal(q.name, q.bi == null ? '連隊直轄' : `第${q.bi + 1}大隊`); }
  const u = us.find(u => u.line);for (const bi of new Set(us.map(x => x.src.bi).filter(x => x != null))) { assert.equal(G.attach(b, u.id, bi), true);assert.equal(G.groups(b, 0).find(q => q.units.includes(u)).name, `第${bi + 1}大隊`); }
 }
});
test('the way to an enemy out of sight leads to where it was last seen; a unit says what it does before its first second and where it fires', () => {
 const b = regiment();G.start(b);const u = own(b).find(u => u.key === 'atat'), foe = b.units.find(u => u.side === 1);u.pos = [800, 1000];G.lineUp(b, true);foe.pos = [2000, 1000];foe.sight = 1;G.step(b, 1);
 assert.ok(b.sides[0].vis.has(foe.id));G.order(b, [u.id], {type: 'attack', target: foe.id});assert.equal(G.doing(b, u), 'move', 'paused, it is about to go');
 // It goes behind a hill nobody sees over: the line on the map does not follow it.
 b.sides[0].vis.delete(foe.id);b.sides[0].seen.set(foe.id, {pos: [2000, 1000], t: b.time});foe.pos = [1000, 1900];for (const again of [0, 1]) { const w = G.wayOn(b, u);assert.ok(hyp(w.at(-1)[0] - 2000, w.at(-1)[1] - 1000) < 60, `${again}: ${w.at(-1)}`);assert.ok(hyp(G.aimOf(b, u)[0] - 2000, G.aimOf(b, u)[1] - 1000) < 1); }
 // In reach and in sight it stands and fires: no way is drawn.
 b.sides[0].vis.add(foe.id);foe.pos = [u.pos[0] + 200, u.pos[1]];u.moving = false;assert.equal(G.doing(b, u), 'fight');assert.equal(G.wayOn(b, u), null);
 // An order to the place it cannot reach, given twice: the same word both times; the order to stand clears it.
 const wall = {at: (x, y) => [x < 1500 ? 100 : x < 1700 ? 100 + (x - 1500) * 1.8 : 460, null]}, c = regiment(wall);G.start(c);const v = own(c).find(u => u.key === 'atat'), e = c.units.find(u => u.side === 1);v.pos = [1300, 1000];G.lineUp(c, true);
 const walk = () => { for (let i = 0; i < 1500; i++) { e.pos = [2900, 1900];e.sight = 1;e.sup = 1;c.sides[0].vis.delete(e.id);c.sides[0].seen.set(e.id, {pos: [2900, 1900], t: c.time});G.step(c, 1); } };
 for (let i = 0; i < 2; i++) { G.order(c, [v.id], {type: 'attack', target: e.id});walk();assert.equal(v.order.type, 'attack');assert.equal(G.doing(c, v), 'noway', `time ${i + 1}`); }G.order(c, [v.id], {type: 'hold'});assert.equal(G.doing(c, v), 'hold');
});
test('an arrangement: units on one spot spread out, at the edge all of it stays inside, and only a place out of reach is told of', () => {
 const b = regiment();G.start(b);const us = own(b);assert.ok(us.length > 20);
 for (const place of [() => [1500, 1000], i => [300 + i * 7, 900], i => [200 + (i % 7) * 60, 300 + Math.floor(i / 7) * 60]]) for (const to of [[1500, 1000], [2990, 10], [10, 1990], [1500, 5]]) {
  us.forEach((u, i) => u.pos = place(i));const P = G.arrange(b, us, to);for (const [i, p] of P.entries()) { assert.ok(p.every(Number.isFinite));assert.ok(p[0] >= 10 && p[0] <= 2990 && p[1] >= 10 && p[1] <= 1990, `${us[i].name} ${p}`);for (let j = 0; j < i; j++) assert.ok(hyp(p[0] - P[j][0], p[1] - P[j][1]) >= 65, `${us[i].name} and ${us[j].name}`); }
  if (to[0] === 1500 && to[1] === 1000) assert.ok(Math.max(...P.map(p => hyp(p[0] - 1500, p[1] - 1000))) < 700);
 }
 // A pond beside the place: the unit whose own place is in it stands on the shore, and no word of it.
 const pond = {at: (x, y) => hyp(x - 1500, y - 700) < 180 ? [60, 100] : [100, null]}, c = regiment(pond);G.start(c);c.go(3);const ids = G.groups(c, 0)[0].units.map(u => u.id), got = () => ids.map(i => c.units.find(u => u.id === i));
 G.order(c, ids, {type: 'move', to: [1500, 1000]});assert.ok(got().every(u => !u.order.short));for (const u of got()) assert.ok(!c.map.deep[cellAt(...u.order.to)] || c.map.deep[cellAt(...u.order.to)] <= (u.prof?.wade ?? 1.2), `${u.name} in the water`);
 G.order(c, ids, {type: 'move', to: [1500, 700]});assert.ok(got().some(u => u.order.short));
});
test('several taps: units one by one, a battalion by its sign, an enemy’s merged sign, those that are gone', () => {
 const b = regiment();G.start(b);b.go(2);context.B = b;run('GV.b=B;GV.mode="battle";GV.sel=new Set();GV.near=new Map();GV.multi=true;GV.cmd="move";GV.spectate=false;GV.v={k:1,p:(x,y)=>[x,y],w:(x,y)=>[x,y]};');
 const us = own(b), sel = () => [...run('[...GV.sel]')], draw = () => run('GV.marks=gdMarks(B,(u,p)=>[p[0],p[1]])');us.forEach((u, i) => u.pos = [200 + (i % 8) * 200, 500 + Math.floor(i / 8) * 200]);draw();
 const tap = u => run(`gdTap(${u.pos[0]},${u.pos[1]})`);tap(us[0]);tap(us[1]);assert.deepEqual(sel(), [us[0].id, us[1].id]);tap(us[0]);assert.deepEqual(sel(), [us[1].id]);tap(us[1]);assert.deepEqual(sel(), []);
 // The list's heading and a merged sign take the battalion, and leave it again.
 const g = G.groups(b, 0)[0], ids = plain(g.units.map(u => u.id)).sort();context.IDS = g.units.map(u => u.id);run(`gdChoose(B,IDS,${JSON.stringify(g.key)})`);assert.deepEqual(sel().sort(), ids);tap(us.find(u => !g.units.includes(u)));assert.equal(sel().length, ids.length + 1);run(`gdChoose(B,IDS,${JSON.stringify(g.key)})`);assert.equal(sel().length, 1);
 // Two of the enemy under one sign: each unit goes for the one nearest to it.
 const f1 = b.units.find(u => u.side === 1), f2 = Object.assign(structuredClone(plain(f1)), {id: 'uX', pos: [2600, 300]});f1.pos = [300, 1800];b.units.push(f2);b.sides[0].vis.add(f1.id);b.sides[0].vis.add('uX');context.F = [f1, f2];us[0].pos = [300, 1500];us[1].pos = [2600, 600];run(`gdAttack(B,['${us[0].id}','${us[1].id}','gone'],F)`);assert.equal(us[0].order.target, f1.id);assert.equal(us[1].order.target, 'uX');b.units.pop();
 // A unit that is gone, or has joined its platoon, while chosen; a battle that is decided; one only watched.
 run('GV.multi=false');us[2].n = 0;us[2].pending = 0;context.GONE = [us[2].id, us[3].id];run('GV.sel=new Set(GONE)');run('gdTap(2000,1500)');assert.equal(us[3].order.type, 'move');assert.notEqual(us[2].order.type, 'move');
 b.merged = {...b.merged, uOld: us[0].id};run("GV.sel=new Set(['uOld']);gdJoined(B)");assert.deepEqual(sel(), [us[0].id]);us[0].order = {type: 'hold'};run('GV.spectate=true;gdTap(2000,1500);GV.spectate=false');assert.equal(us[0].order.type, 'hold');b.result = {winner: 0};run('gdTap(2000,1500)');assert.equal(us[0].order.type, 'hold');b.result = null;
});
test('the ground of the map: contour lines at their heights, water where it is wet, hatching where the chosen cannot go', () => {
 // A slope of one in ten along the map with a lake at its foot; paths and pictures that only write down what is drawn.
 run(`Path2D=class{constructor(){this.p=[]}moveTo(...a){this.p.push(['m',...a])}lineTo(...a){this.p.push(['l',...a])}closePath(){}rect(...a){this.p.push(['r',...a])}arc(...a){this.p.push(['a',...a])}};document.createElement=()=>({getContext:()=>({createImageData:(w,h)=>({data:new Uint8ClampedArray(w*h*4)}),putImageData(im){this.im=im}})});`);
 const land = {at: (x, y) => [x * .1, x < 400 ? 40 : null]}, b = regiment(land);G.start(b);b.go(2);context.B = b;run('GV.relief=null;GV.b=B;R0=gdRelief(B)');const r = run('R0');
 assert.equal(run('gdRelief(B)===R0'), true, 'worked out once');const pts = [...r.line.p, ...r.bold.p];assert.ok(pts.length > 100);for (const [, x] of pts) { const l = x * .1 / r.by;assert.ok(Math.abs(l - Math.round(l)) < 1e-3, `a line at ${x * .1} m, one every ${r.by} m`); }
 assert.ok(r.sea.p.length > 100);for (const [, x] of r.sea.p) assert.ok(x <= 401, `water at ${x}`);const shore = r.shore.p.filter(q => q[1] > 26);assert.ok(shore.length > 20 && shore.every(q => Math.abs(q[1] - 400) < 26), 'the shore');
 // The hatched squares are those Core says this unit cannot get to.
 const u = own(b).find(u => u.kind === 'inf');context.U = u;const h = run('gdHatch(B,R0,[U])'), can = G.canGo(b, u);assert.ok(can.some(v => !v) && can.some(v => v));const hatched = new Set(h.p.filter(q => q[0] === 'm').map(q => cellAt(q[1] - 1, q[2] + 1)));for (let i = 0; i < can.length; i++) assert.equal(hatched.has(i), !can[i], `square ${i}`);assert.equal(run('gdHatch(B,R0,[U])'), h);assert.equal(run('gdHatch(B,R0,[])'), null);
 // Another battle has a map of its own.
 context.B = regiment(flat);run('GV.b=B');assert.notEqual(run('gdRelief(B)'), r);run('GV.relief=null;delete globalThis.Path2D');
});
test('every text of the map and its list reads in English, and every state of a unit has a word', () => {
 const jp = /[぀-ヿ㐀-鿿]/, english = s => { const e = t(s);assert.doesNotMatch(e, jp, `${s} => ${e}`);assert.doesNotMatch(e, /Medium|Squadron/, `${s} => ${e}`);return e; };
 const states = [...new Set([...fs.readFileSync(path.join(root, 'js/core.js'), 'utf8').match(/\nfunction doing\(b, u\) \{[\s\S]*?\n\}/)[0].matchAll(/'(\w+)'/g)].map(m => m[1]))].filter(k => !['attack', 'capture'].includes(k)), words = run('GD_DOING');for (const k of states) assert.ok(words[k], k);
 for (const w of Object.values(words)) for (const n of ['144 名', '4 両', '9 部隊を選択中']) english(`${n} · ${w}`);
 const b = regiment();for (const g of G.groups(b, 0)) { english(g.name);english(`${g.reg} · ${g.units.length} 部隊`);for (const u of g.units) english(run(`gdShortName`)(u)); }
 for (const f of Object.values(G.FORMS)) { english(f);english(`隊形：${f}`); }
 for (const s of ['等高線 25 m', '縦向き', '横向き', '付ける大隊', '隊形', '防御陣地', '守備隊', 'その他の部隊', ...[...app.slice(from, to).matchAll(/T\('([^']*(?:大隊|手前まで)[^']*)'\)/g)].map(m => m[1])]) english(s);
});
test('a phone held upright has the ground battle upright, unless its player turned it', () => {
 run('gdTurn()');assert.ok(body.has('gnd-up'));run('gdTurn(true)');assert.ok(!body.has('gnd-up'));run('gdTurn()');assert.ok(!body.has('gnd-up'), 'kept');run('gdTurn(false)');assert.ok(body.has('gnd-up'));
 assert.match(fs.readFileSync(path.join(root, 'index.html'), 'utf8'), /classList\.contains\('gnd-up'\)/);assert.match(app, /classList\.remove\('gnd-on', 'gnd-up'\)/, 'the rest of the game as it was');
});
