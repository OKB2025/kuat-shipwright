'use strict';
const {test} = require('node:test'), assert = require('node:assert/strict');
const {run} = require('./helpers/trial-page.cjs')();
const {World, Gfx, C, GD, P, trial} = run('({World,Gfx,C,GD,P:SYSTEMS.lothal.planet,trial})');
const W = World.of(P), L = World.LOTHAL, F = L.airfield;
const S = Gfx.landOf(W, World.frameAt(World.lothalNormal(), P.radius));
const [u,v] = S.lothal, x = u + F.x, z = v + F.z, deck = L.level + .24;
const close = (a,b) => assert.ok(Math.abs(a-b) < 1e-5, a + ' vs ' + b);
const visit = f => Gfx.landWith(S, () => { assert.ok(Gfx.cityWorld(P.kind)); f(); });
const square = (a,b) => Gfx.citySquare(Math.floor(a / Gfx.CITY.cell), Math.floor(b / Gfx.CITY.cell));
run('view={city:{},gl:{},pland:{},setFigures(){},drawLand(){}}');
function start(k) {
 Object.assign(trial, {sysKey:'lothal', start:k, p:{len:20,width:12,height:6}, ground:false, low:true,
  V:[0,0,0], chart:null, field:null, ruins:null, asset:null, battlePlan:null});
 run('Object.assign(trial,trialInitialPose(trialSys()))');
}

test('both named places keep their flight coordinates, cover and dry approaches on the battle map', () => {
 const sites = World.sites(W);
 for (const [place,name,dx,dz,h] of [[L.capital,'キャピタル・シティ',0,0,614],[F,'帝国飛行場',105,40,87]]) {
  const site = sites.find(t => t.key === place.key);
  assert.equal(site.name,name); assert.equal(site.share,0);
  assert.equal(World.placed(W,site.n).key,place.key);
  const picker = run("gdPlaceOf")({planet:'lothal',place:place.key,game:'clash',seed:13});
  assert.equal(picker.where.place,name);
  assert.equal(World.lothalSite(W,picker.where.at.n),place);
  const at = GD.whereOf(P,site), land = run('gsLand')(P.kind,314,false,false,at.at,at.biome,at.lie);
  assert.deepEqual([...land.site.uv],[u+place.x,v+place.z]);
  assert.equal(land.at(...land.approach)[1],null);
  assert.equal(land.stand(1500+dx,1000+dz).tall,h);
  assert.equal(land.cover(1500+dx,1000+dz),1);
  run('gsTownsClear')(land,{map:{clear:[[1500,1000,800]]}});
  Gfx.landWith(land.site.S, () => {
   Gfx.cityWorld(P.kind);
   close(Gfx.cityRoof(land.site.uv[0]+dx,land.site.uv[1]+dz,null,trial.ruins),h);
  });
 }
});

test('the central dome, its open gallery and surrounding skyline share collision and damage geometry', () => visit(() => {
 const towers = [];
 for (let i=-2;i<=2;i++) for (let j=-2;j<=2;j++) towers.push(...square(u+i*Gfx.CITY.cell,v+j*Gfx.CITY.cell).towers);
 assert.equal(towers.filter(t => t.kind === 22).length,1);
 assert.ok(towers.length > 150);
 for (const [i,t] of towers.entries()) {
  const a = t.u-u, b = t.v-v, r = Math.hypot(a,b);
  if (t.kind !== 22) assert.ok(Math.min(Math.abs(a),Math.abs(b),Math.abs(r-965),Math.abs(r-1660)) > t.w/2+16);
  for (const x of [a,b]) assert.ok(Math.abs(x-Math.round(x/1024)*1024)+t.w/2 <= 512);
  for (let j=0; j<i; j++) {
   const q = towers[j];
   assert.ok(Math.hypot(t.u-q.u,t.v-q.v) >= (t.w+q.w)/2);
  }
 }
 for (let kind=23;kind<=27;kind++) assert.ok(towers.some(t => t.kind === kind));
 close(Gfx.cityRoof(u-850,v+92),789);
 const roof = r => Gfx.cityRoof(u+r,v);
 close(roof(0),614); assert.ok(roof(0)>roof(240) && roof(240)>roof(400) && roof(400)>roof(450));
 const across = (h,ruins) => Gfx.cityLine([u+380,v-150,L.level+h],[u+380,v+150,L.level+h],null,ruins);
 assert.notEqual(across(425),null); assert.equal(across(335),null); assert.notEqual(across(230),null);
 const ruins = Gfx.cityRuins();
 Gfx.cityHit(ruins,[u,v,300],[0,0,-1],600**3,false);
 assert.equal(across(425,ruins),null); close(Gfx.cityRoof(u,v,null,ruins),0);
 close(Gfx.lothalDeck(x,z,null,ruins),deck); close(roof(0),614);
}));

test('the walled airfield has two rows of parked fighters, a shuttle, hangars and a clear runway', () => visit(() => {
 const plots = square(x,z).towers, of = k => plots.filter(t => t.kind === k);
 assert.equal(of(37).length,7); assert.equal(of(30).length,7); assert.equal(of(36).length,1);
 assert.equal(of(35).filter(t=>t.v>z).length,8); assert.equal(of(35).filter(t=>t.v<z).length,4);
 close(Gfx.cityRoof(x+105,z+40),87); close(Gfx.cityRoof(x-117,z+33.15),.24+8.82); close(Gfx.cityRoof(x+64,z+33),.24+22.29);
 assert.equal(Gfx.cityStruck([x-180,z,1],[x+180,z,1]),null);
 assert.notEqual(Gfx.cityStruck([x,z-80,2],[x,z-50,2]),null);
 for (const a of [-151,-75,0,75,151]) for (const b of [-21,0,21]) {
  close(Gfx.landAt(P.kind,x+a,z+b,32),L.level);
  close(Gfx.lothalDeck(x+a,z+b),deck);
 }
 assert.equal(Gfx.lothalDeck(x+152,z),null); assert.equal(Gfx.lothalDeck(x,z-22),null);
 assert.equal(Gfx.lothalLanding(u,v),null);
 const ruins = Gfx.cityRuins();
 Gfx.cityHit(ruins,[x,z,.24],[0,0,-1],600**3,false);
 assert.equal(Gfx.lothalDeck(x,z,null,ruins),null); close(Gfx.cityRoof(u,v,null,ruins),614);
 for (let k=22;k<=39;k++) for (const fine of [false,true]) {
  const mesh=Gfx.cityMesh(k,fine);
  assert.ok(mesh.length>0 && mesh.length%24===0 && mesh.every(Number.isFinite),'mesh '+k);
 }
}));

test('landing search from the approach aligns a three-legged ship with the strip and checks the entire foot', () => {
 start('lothalField');
 const legs = [[-9,6],[-9,-6],[10,0]].map(([x,z])=>({x,z,low:0,reach:3,down:1,rim:[[x,z+1],[x,z-1]]}));
 const G = {legs,low:0};
 trial.asset = {geometry:{center:[0,0,0],rig:{gear:G}},_gear:{G,at:[0,0],legs,under:[[0,0,0]],f:{clearM:1}}};
 const {feel,fit,seek} = run('({feel:trialLandFeel,fit:trialLandFit,seek:trialLandSeek})');
 const p = seek({});
 assert.deepEqual([p.u,p.v,p.a],[x,z,0]); close(p.h,deck); close(Math.hypot(...p.P)-P.radius,deck+1);
 for (const fine of [false,true]) {
  close(feel(x,z,fine),deck);
  for (const [a,b] of [[105,40],[-117,30],[58,33],[-62,-45]]) assert.equal(feel(x+a,z+b,fine),null);
 }
 assert.ok(fit(x,z+15,0,false)); assert.equal(fit(x,z+15,0,true),null);
});

test('the three free flight views face their own landmarks and night leaves the shared sun unchanged', () => {
 const day = run('SYSTEMS.lothal'), sun = [...day.sun];
 for (const k of ['lothalField','lothalCity','lothalNight']) {
  start(k);
  assert.equal(run('trialStartOpt().k'),k);
  const field = k === 'lothalField', n = World.lothalNormal(field?F:L.capital);
  const target = n.map((d,i)=>d*(P.radius+L.level+(field?22:255))-trial.P[i]);
  assert.ok(C.dot(C.norm(target),run('trialCol(trial.R,0)'))>.995);
  assert.equal(C.dot(n,run('trialSys().sun'))<0,k==='lothalNight');
 }
 assert.deepEqual([...day.sun],sun);
 trial.battlePlan = {sandbox:false}; assert.equal(run('trialSys()'),day);
});

test('other grass worlds have neither Lothal sites nor a runway at these coordinates', () => {
 const other = World.of({...P,world:'unrelated'}), map = Gfx.landOf(other,S.at);
 assert.ok(!World.sites(other).some(t=>t.key===F.key || t.key===L.capital.key));
 Gfx.landWith(map, () => {
  Gfx.cityWorld(P.kind);
  assert.equal(Gfx.lothalLanding(x,z),null); assert.equal(Gfx.lothalDeck(x,z),null);
 });
 trial.sysKey='scarif';
 assert.equal(run('trialStarts().some(t=>t.lothal)'),false);
});
