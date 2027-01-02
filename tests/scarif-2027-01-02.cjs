'use strict';
// Exercise the actual station, the ground chart and the app's two flight starts together.
const {test} = require('node:test'), assert = require('node:assert/strict'), path = require('node:path'), fs = require('node:fs');
const root = path.resolve(process.env.KS_TEST_ROOT || path.join(__dirname, '..'));
const {run} = require('./helpers/trial-page.cjs')(root);
const {R, C, GD, Gfx, World, Globe, P} = run('({R,C,GD,Gfx,World,Globe,P:SYSTEMS.scarif.planet})');
const key = 'golan_m3185', n = World.scarifNormal(), designs = [key, 'munificent'].map(k => JSON.parse(fs.readFileSync(path.join(root, 'data/examples', k, 'combat.json'), 'utf8')));
const fleet = (gate = false) => ({ctgs: [{tgs: [{ships: [{design: 'munificent'}]}, ...(gate ? [{ships: [{design: key, name: '手動'}]}] : [])]}]});
const sides = [{faction: 'rebel'}, {faction: 'empire'}], battle = (opts = {}) => R.createWorld({region: 'th_scarif', seed: 11, designs, sides, fleets: [fleet(), fleet()], field: {dist: 1e5}, ...opts});
const gates = w => [...w.units.values()].filter(u => u.design === key);
const close = (x, y, eps = 1e-4) => assert.ok(Math.abs(x - y) < eps, x + ' vs ' + y);
run('view={gl:{},pland:{},drawLand(){},setFigures(){},canFigures:()=>true,fleetCache:new Map([[World.SCARIF.gate,{}]])}');

test('the theatre has one operating M3185, vertically over the actual dry landing site', () => {
 const w = battle(), [u] = gates(w);
 assert.equal(gates(w).length, 1);
 assert.equal(w.sector.systems[u.sys].gal, 'scarif');
 assert.equal(u.side, 1);
 const sys = u.sys, I = R.skyShieldInfo(w, sys), E = R.sysPlanet(w, sys);
 assert.equal(I.state, 'up');assert.equal(I.gates[0].open, 0);
 close(u.pos[1] - E.center[1] - E.radius, 200000);
 const g = GD.groundOf(w, sys, 27), pt = Globe.at(GD.placeOf(w, sys, g.where.at, g.land), 1500, 1000, 0);
 assert.equal(g.where.place, '帝国安全管理施設');
 assert.equal(g.land.at(1500, 1000)[1], null);
 close(pt[0], u.pos[0]);close(pt[2], u.pos[2]);close(u.pos[1] - pt[1], 200000);
 assert.ok(R.orderGate(w, u.id, 'open'));R.skyShieldTick(w, 15);
 assert.equal(R.skyShieldInfo(w, sys).gates[0].open, 1);
 u.dead = true;R.skyShieldTick(w, 1);
 assert.equal(R.skyShieldWall(w, sys), null);
});

test('reuse a local gate, keep opposing fleets separate and do not spawn a base elsewhere', () => {
 const same = battle({fleets: [fleet(), fleet(true)]});
 assert.equal(gates(same).length, 1);assert.equal(gates(same)[0].name, '手動');
 const both = battle({fleets: [fleet(true), fleet()]}), guard = both.units.get(both.scarifGate);
 assert.equal(gates(both).length, 2);assert.equal(guard.side, 1);
 assert.equal(both.skyShields[guard.sys].side, 1);assert.equal(guard.pos[0], 0);
 assert.equal(gates(battle({region: 'kuat'})).length, 0);
 assert.equal(gates(battle({fleetEncounter: true})).length, 0);
});

test('the scenario loader includes the permanent garrison and auto-selects the Scarif stronghold', () => {
 const w = R.scenarioWorld({region: 'th_scarif', seed: 33, sides, siege: {attacker: 1, fort: 2}}, designs);
 assert.equal(w.sector.systems[w.siege.sys].gal, 'scarif');
 assert.equal(gates(w).length, 1);assert.equal(gates(w)[0].side, 0);
 const f = GD.planField(w), keep = f.forts.find(h => h.key === 'keep');
 assert.equal(f.map.plan.goal, 1);
 assert.ok(Math.hypot(keep.pos[0] - 850, keep.pos[1] - 1000) < 300, 'headquarters on the inland approach');
 const other = w.sector.systems.find(s => s.gal !== 'scarif' && s.planet && !s.belt && !s.berth && !s.noBody);
 if (other) {
  const q = R.scenarioWorld({region: 'th_scarif', seed: 33, sides, siege: {attacker: 1, sys: other.id}}, designs);
  assert.equal(q.siege.sys, other.id);assert.equal(gates(q).length, 0);
 }
});

test('the flight and battle maps share the archive building, landing aprons and approach', () => {
 const W = World.of(P), site = World.sites(W)[0], at = GD.whereOf(P, site);
 assert.equal(site.name, '帝国安全管理施設');assert.equal(site.share, 0);
 assert.equal(World.placed(W, site.n).key, site.key);
 const land = run('gsLand')(7, 314, false, false, at.at, at.biome, at.lie);
 assert.equal(land.stand(1500, 1000).tall, 700);assert.equal(land.cover(1500, 1000), 1);
 assert.equal(land.at(...land.approach)[1], null);
 run('gsTownsClear')(land, {map: {clear: [[1500, 1000, 800]]}});
 const [u, v] = land.site.uv;
 Gfx.landWith(land.site.S, () => {
  assert.ok(Gfx.cityWorld(7));const q = Gfx.citySquare(Math.floor(u / 1024), Math.floor(v / 1024));
  assert.equal(q.towers.filter(t => t.kind === 16).length, 1);
  assert.equal(q.towers.filter(t => t.kind === 17).length, 0);
  assert.equal(Gfx.cityRoof(u, v), 700);
  for (const a of [0, 2 * Math.PI / 3, 4 * Math.PI / 3]) {
   const roof = r => Gfx.cityRoof(u + r * Math.cos(a), v + r * Math.sin(a));
   assert.ok(roof(100) > roof(165) && roof(165) > 60, 'swept abutment');
   assert.ok(roof(288) > 110, 'end aerial');
  }
  assert.ok(Gfx.cityStruck([u - 400, v, 320], [u + 400, v, 320], null));
  assert.equal(Gfx.cityStruck([u - 400, v, 730], [u + 400, v, 730], null), null);
  for (const k of [16, 17, 18, 19, 20, 21]) for (const fine of [false, true]) {
   const mesh = Gfx.cityMesh(k, fine);assert.ok(mesh.length > 0 && mesh.length % 24 === 0 && mesh.every(Number.isFinite));
  }
 });
 const other = World.of({...P, world: 'unrelated'});
 assert.ok(!World.sites(other).some(s => s.key === site.key));
 assert.ok(!Gfx.landOf(other, World.frameAt(n, P.radius)).archive);
});

function visitLagoon(check) {
 const W = World.of(P), S = Gfx.landOf(W, World.frameAt(n, P.radius)), [u, v] = S.archive;
 Gfx.landWith(S, () => {
  Gfx.cityWorld(7);
  const plots = [];
  for (let i = -3; i <= 3; i++) for (let j = -3; j <= 3; j++)
   plots.push(...Gfx.citySquare(Math.floor(u / 1024) + i, Math.floor(v / 1024) + j).towers);
  check(S, u, v, plots);
 });
}

test('all cargo aprons have dry foundations, unobstructed touchdown areas and a station at the rail end', () => {
 visitLagoon((S, u, v, plots) => {
  const pads = plots.filter(q => q.kind === 17);
  assert.equal(pads.length, 24);
  assert.deepEqual(pads.map(t => t.number).sort((a,b) => a-b), Array.from({length: 24}, (_,i) => i+1));
  for (const t of pads) {
   const c = Math.cos(t.a), s = Math.sin(t.a), point = (x, z) => [t.u + c*x + s*z, t.v + c*z - s*x];
   assert.ok(Math.hypot(t.u - u, t.v - v) > 1100);
   const target = Gfx.archiveLanding(t.u, t.v);
   close(target.u, point(7.42, 0)[0]);close(target.v, point(7.42, 0)[1]);
   for (let i = -5; i <= 5; i++) for (let j = -5; j <= 5; j++) {
    if (i*i + j*j > 25) continue;
    const [x, z] = point(7.42 + 6*i, 6*j);
    close(Gfx.landAt(7, x, z), 3); close(Gfx.archiveDeck(x, z), 3.9);
    assert.equal(Gfx.landWoods(S, x, z, 3), 0);
   }
   close(Gfx.cityRoof(...point(-43, 0)), 12);
   assert.equal(Gfx.archiveDeck(...point(-43, 0)), null);
   close(Gfx.cityRoof(...point(-56, 0)), 10);
   assert.ok(Gfx.cityLine([...point(7,0), 15], [...point(7,0), 3], null) > .9);
  }
  const nine = pads.find(t => t.number === 9), south = pads.find(t => t.number === 13);
  assert.ok(nine.u > south.u && nine.v > v && south.v > nine.v);
  const ruins = Gfx.cityRuins();
  ruins.bare.add(Math.floor(nine.u/1024)*1048576 + Math.floor(nine.v/1024));
  assert.equal(Gfx.archiveDeck(nine.u, nine.v, null, ruins), null);
  close(Gfx.archiveDeck(south.u, south.v, null, ruins), 3.9);
 });
});

test('the flight landing solver accepts the Pad 9 deck and rejects the building, crates and lagoon', () => {
 visitLagoon((S, u, v, plots) => {
  const t = plots.find(q => q.number===9), c = Math.cos(t.a), s = Math.sin(t.a);
  const at = (x,z) => [t.u + c*x + s*z, t.v + c*z - s*x];
  const feel = run('trialLandFeel');
  const restore = run(`(()=>{const old = [trial.sysKey,trial.low,view.city,trial.ruins,trial.field];
    trial.sysKey='scarif';trial.low=true;view.city={};trial.ruins=trial.field=null;
    return ()=>{[trial.sysKey,trial.low,view.city,trial.ruins,trial.field]=old;};})()`);
  try {
   for (const fine of [false, true]) {
    close(feel(...at(7,0), fine), 3.9);
    assert.equal(feel(...at(-43,0), fine), null);
    assert.equal(feel(...at(29.78,34.66), fine), null);
    assert.equal(feel(u+20,v+340,fine), null);
   }
   const legs = [[12,8],[12,-8],[-12,8],[-12,-8]].map(([x,z])=>({x,z,low:-.6,reach:8,down:1}));
   const fit = C.landingFit({legs,under:[[0,0,0],[16,0,0],[-16,0,0]],clear:1},(x,z)=>feel(...at(7+x,z),true));
   close(fit.h,3.9);close(fit.sx,0);close(fit.sz,0);
  } finally { restore(); }
 });
});

test('moat, outer cays and shallow channels persist at flight and battle sampling steps', () => {
 visitLagoon((S, u, v, plots) => {
  const h = (x, z, step) => Gfx.landAt(7, u+x, v+z, step);
  for (const step of [4, 16, 32, 128]) {
   assert.ok(h(0, 0, step)>0 && h(-650, 0, step)>0);
   for (let i = 0; i < 16; i++) {
    const a = i * Math.PI / 8;
    assert.ok(h(333*Math.cos(a), 333*Math.sin(a), step) < 0, 'open water around the central quay');
   }
   assert.ok(h(1320, 1370, step)>0 && h(626, 1760, step)>0);
   close(h(6800, 0, step), Gfx.landAt(7, u+6800, v, step, true));
  }
  // Walkable shore, water, and an actual elevated span over the water.
  const rail = plots.find(t => t.kind === 19 && Math.abs(t.v-v)<1 && t.u>u+250 && t.u<u+430);
  assert.ok(rail && Gfx.landAt(7, rail.u, rail.v)<0);
  close(Gfx.cityRoof(rail.u, rail.v), 10);
  const x = rail.u + rail.w * .22;
  assert.equal(Gfx.cityLine([x, v-8, 5], [x, v+8, 5]), null);
  assert.ok(Gfx.cityLine([x, v-8, 12], [x, v+8, 12])>0);
  const outer = plots.filter(t => t.kind === 18 && t.u < u - 1600);
  assert.ok(outer.length > 8 && outer.some(t => t.v < v) && outer.some(t => t.v > v));
 });
});

test('free flight has a solid ring around a working aperture and separate approaches to the tower and Pad 9', () => {
 const t = run("Object.assign(trial,{sysKey:'scarif',ground:false,p:{len:20,width:16,height:6},start:'gate',returnTo:null,t:0,battlePlan:null,rts:null,sky:null});Object.assign(trial,trialInitialPose(trialSys()))");
 const sky = run('trialSky()');
 assert.equal(run('scarifDraw()')[0].key, key);assert.equal(sky.own, false);
 assert.equal(run('trialSkyMouth(trialSky(),trialSky().o,10)'), false);
 assert.match(run('trialGateButtonHTML()'), /閉/);
 run('trialGateTap();C.planetShieldStep(trial.sky,15);trial.t++');
 assert.equal(run('trialSkyMouth(trialSky(),trialSky().o,10)'), true);
 const hit = run('x=>{const {O,R}=trial.scarif.portAt,p=y=>tv.add(O,trialApply(R,[x,y,0]));return trialPortStruck(p(2000),p(-2000));}');
 assert.equal(hit(0), null);assert.ok(hit(300));
 const station = t.scarif;
 t.pat = {civ: [], port: station.port, portAt: {O: [0,0,0], R: station.portAt.R}};
 assert.equal(run('patrolSolids(trialPortOf()).length'), 2);
 assert.equal(hit(300).word, 'ゴラン・シールドゲート');
 t.pat = null;
 run("trial.start='archive'; Object.assign(trial,trialInitialPose(trialSys()))");
 assert.ok(Math.hypot(...t.P) - P.radius < 1000);assert.equal(run('scarifDraw().length'), 0);
 const ray = run('trialCol(trial.R,0)'), target = n.map((v,i) => v * (P.radius + 305) - t.P[i]);
 close(C.dot(ray, target), Math.hypot(...target));
 run("trial.start='pad9';Object.assign(trial,trialInitialPose(trialSys()))");
 const approach = run('trialCol(trial.R,0)'), [x,z] = World.SCARIF.pad9;
 const pad = n.map((v,i) => v * (P.radius + 3.9) + x*station.portAt.R[i] + z*station.portAt.R[i+6] - t.P[i]);
 assert.ok(C.dot(approach,pad)/Math.hypot(...pad) > .98);
 assert.ok(Math.hypot(...t.P)-P.radius > 80 && Math.hypot(...t.P)-P.radius < 110);
 assert.equal(run("trial.p=fleetExampleData(World.SCARIF.gate).p;scarifDraw().length"), 0);
 assert.equal(run("trial.p={len:20};trial.rts={};scarifDraw().length"), 0);
 assert.equal(run("trial.rts=null;trial.sysKey='kuat';trialStarts().some(x=>x.scarif)"), false);
});

test('a patrol arrives outside the shield and jumping away clears the local station', () => {
 const t = run(`(()=>{const prev=patrolArrive;try{
  patrolArrive=()=>{};
  Object.assign(trial,{sysKey:'kuat',p:{len:20,maxSpeed:1500},pat:{},returnTo:'title',jump:{from:'kuat'},ground:false});
  trialArrive('scarif');trial.jump=null;trialSky();return trial;
 }finally{patrolArrive=prev;}})()`);
 assert.ok(t.scarif && Math.hypot(...t.P) - P.radius > 200000);
 close(C.dot(t.V, t.R.slice(0,3)), 450);
 run("trial.pat=null;trial.mode='flight';trialArrive('kuat')");
 assert.equal(t.scarif, null);assert.equal(t.sky, null);
});

test('a mission assault puts the gate on the defending side and the drill picker finds its facility', () => {
 run('voyEnsureExamples()');
 const {w, keys} = run("msAssaultWorld({faction:'republic'},'scarif',{ctgs:[]},[],'empire',5)");
 assert.ok(keys.includes(key));assert.equal(gates(w).length, 1);
 const u = gates(w)[0];assert.equal(u.side, w.siege.defender);assert.equal(u.sys, w.siege.sys);
 assert.equal(R.skyShieldInfo(w, u.sys).state, 'up');
 const setup = run("gdPlaceOf({planet:'scarif',place:World.SCARIF.key,game:'clash',seed:13})");
 assert.equal(setup.where.place, '帝国安全管理施設');
 assert.equal(setup.kind, 7);
 assert.equal(World.atArchive(World.of(P), setup.where.at.n), true);
});
