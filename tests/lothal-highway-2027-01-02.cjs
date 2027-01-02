'use strict';
const {test} = require('node:test'), assert = require('node:assert/strict');
const {run} = require('./helpers/trial-page.cjs')();
const {World,Gfx,GD,C,P,trial} = run('({World,Gfx,GD,C,P:SYSTEMS.lothal.planet,trial})');
const W = World.of(P), L = World.LOTHAL, B = L.base, F = L.airfield;
const S = Gfx.landOf(W,World.frameAt(World.lothalNormal(),P.radius)), [u,v] = S.lothal;
const visit = f => Gfx.landWith(S, () => { assert.ok(Gfx.cityWorld(P.kind)); f(); });
const square = (x,z) => Gfx.citySquare(Math.floor((u+x)/Gfx.CITY.cell),Math.floor((v+z)/Gfx.CITY.cell));
const close = (x,y) => assert.ok(Math.abs(x-y)<1e-5, x+' vs '+y);
run('view={city:{},gl:{},pland:{},setFigures(){},drawLand(){}}');

test('the Imperial base keeps its own position on the flight chart and the ground map', () => {
 assert.deepEqual([B.x,B.z],[-4096,3072]);
 const site = World.sites(W).find(q => q.key === B.key);
 assert.equal(site.name,'帝国基地'); assert.equal(site.share,0);
 assert.equal(World.placed(W,site.n).key,B.key);
 assert.equal(run('gdLevel')(site),true);
 const q = run('gdPlaceOf')({planet:'lothal',place:B.key,game:'clash',seed:14});
 assert.equal(World.lothalSite(W,q.where.at.n),B);
 const at = GD.whereOf(P,site), land = run('gsLand')(P.kind,14,false,false,at.at,at.biome,at.lie);
 assert.deepEqual([...land.site.uv],[u+B.x,v+B.z]);
 const [x,z] = land.approach;
 close(x,1500); assert.ok(z<840,'approach is outside the north wall');
 const [floor,water] = land.at(x,z);
 close(floor,L.level); assert.equal(water,null);
 assert.equal(land.stand(1500,1104).tall,82);
 const relay = [1500+Gfx.lothalRoads(S).jx-B.x,1000-B.z];
 assert.equal(land.stand(...relay).tall,60);
 assert.equal(land.cover(...relay),1);
 run('gsTownsClear')(land,{map:{clear:[[1500,1000,500]]}});
 visit(() => close(Gfx.cityRoof(u+B.x,v+B.z+104,null,trial.ruins),82));
});

test('the base has a clear north gate, a continuous parade road and independently solid defences', () => visit(() => {
 const [X,Z] = [u+B.x,v+B.z], roof = (x,z) => Gfx.cityRoof(X+x,Z+z);
 const plots = square(B.x,B.z).towers, count = k => plots.filter(t => t.kind===k).length;
 assert.ok(count(30)>=6 && count(33)>=4 && count(32)>=8);
 for (const t of plots) {
  const c = Math.abs(Math.cos(t.a)), s = Math.abs(Math.sin(t.a));
  assert.ok(Math.abs(t.u-X)+(t.w*c+t.d*s)/2<=Gfx.CITY.cell/2);
  assert.ok(Math.abs(t.v-Z)+(t.d*c+t.w*s)/2<=Gfx.CITY.cell/2);
 }
 for (const side of [-1,1]) {
  close(roof(side*28,-160),27); close(roof(side*72,-160),11);
  close(roof(side*200,0),21); close(roof(side*67,114),67);
  assert.notEqual(Gfx.cityStruck([X+side*28,Z-200,2],[X+side*28,Z-130,2]),null);
 }
 for (const x of [-18,-16,0,16,18]) assert.equal(Gfx.cityStruck([X+x,Z-200,1],[X+x,Z-140,1]),null);
 for (const x of [-16,0,16]) assert.equal(Gfx.cityStruck([X+x,Z-230,1],[X+x,Z+64,1]),null);
 close(roof(0,104),82);
 assert.notEqual(Gfx.cityStruck([X,Z+64,3],[X,Z+104,3]),null);
}));

// Sample both endpoints of each straight or quarter turn, including the joins.
function point([x,z,dx,dz],i,t) {
 return i<5 ? [x+(2*t-1)*dx,z+(2*t-1)*dz] :
  [x+dx*Math.cos(t*Math.PI/2),z+dz*Math.sin(t*Math.PI/2)];
}
test('all three branches, curved ramps and the full roundabout are level, paved and unobstructed', () => visit(() => {
 const {routes,jx,ring} = Gfx.lothalRoads(S);
 assert.ok(jx>F.x && jx<-2200); close(ring,112);
 assert.ok(routes.length>=10);
 const paved = (x,z) => {
  const gap = Gfx.lothalRoadGap(S,x,z);
  assert.ok(gap<=0,'unconnected pavement at '+[x,z]+' gap '+gap);
  close(Gfx.landAt(P.kind,u+x,v+z,16),L.level);
  assert.ok(Gfx.cityRoof(u+x,v+z)<1,'blocked at '+[x,z]);
 };
 for (let i=0;i<10;i++) {
  const [, ,dx,dz] = routes[i];
  if (i<5) assert.ok((dx===0)!==(dz===0));
  else close(Math.abs(dx),Math.abs(dz));
  const n = Math.max(8,Math.ceil(Math.hypot(dx,dz)/8));
  for (let k=0;k<=n;k++) paved(...point(routes[i],i,k/n));
 }
 for (let k=0;k<64;k++) {
  const a = k*Math.PI/32;
  paved(jx+ring*Math.cos(a),ring*Math.sin(a));
 }
 // Connections to real gates and to the existing westbound city boulevard.
 const end = (i,t) => point(routes[i],i,t);
 const joins = (a,b) => { close(a[0],b[0]); close(a[1],b[1]); };
 joins(end(0,0),[jx+ring,0]); joins(end(1,1),[jx-ring,0]); joins(end(3,0),[jx,ring]);
 joins(end(1,0),end(5,1)); joins(end(5,0),end(2,1));
 joins(end(3,1),end(6,0)); joins(end(6,1),end(7,1)); joins(end(7,0),end(4,0));
 assert.ok(end(0,1)[0]>=-2200);
 paved(F.x,F.z+60); paved(B.x,B.z-160); paved(B.x,B.z+50);
 close(Gfx.lothalRoadGap(S,F.x,F.z+60),-4);
 close(Gfx.lothalRoadGap(S,B.x,B.z-160),-16);
 for (const dx of [-4,0,4]) assert.equal(Gfx.cityStruck([u+F.x+dx,v+F.z+100,1],[u+F.x+dx,v+F.z,1]),null);
 assert.ok(Gfx.lothalRoadGap(S,jx+600,-400)>0,'open grass beside the road');
}));

test('guard posts and relay stay on the island and roadside lights clear the pavement', () => visit(() => {
 const {jx,ring} = Gfx.lothalRoads(S), plots = [];
 for (let i=-5;i<=-3;i++) for (let j=-1;j<=3;j++) plots.push(...square(i*Gfx.CITY.cell,j*Gfx.CITY.cell).towers);
 const island = plots.filter(t => Math.hypot(t.u-u-jx,t.v-v)<ring-17);
 assert.equal(island.filter(t => t.kind===20).length,1);
 assert.equal(island.filter(t => t.kind===32).length,4);
 close(Gfx.cityRoof(u+jx,v),60);
 const markers = plots.filter(t => t.kind===34 && t.h>4);
 assert.ok(markers.length>100);
 for (const light of markers) {
  const x = light.u-u, z = light.v-v;
  assert.ok(Gfx.lothalRoadGap(S,x,z)>Math.hypot(light.w,light.d)/2);
  close(Gfx.cityRoof(light.u,light.v),light.h);
 }
}));

test('base and junction flight starts look towards their destinations and stay local to Lothal', () => {
 const {jx} = Gfx.lothalRoads(S);
 for (const [start,x,z,h] of [['lothalHighway',jx,0,0],['lothalBase',B.x,B.z,20]]) {
  Object.assign(trial,{sysKey:'lothal',start,p:{len:20,width:12,height:6},ground:false,low:true,
   V:[0,0,0],chart:null,field:null,ruins:null,asset:null,battlePlan:null});
  run('Object.assign(trial,trialInitialPose(trialSys()))');
  assert.equal(run('trialStartOpt().k'),start);
  const n = World.dirAt(S.at,u+x,v+z), aim = n.map((q,i)=>q*(P.radius+L.level+h)-trial.P[i]);
  assert.ok(C.dot(C.norm(aim),run('trialCol(trial.R,0)'))>.95);
 }
 trial.sysKey = 'scarif';
 assert.equal(run("trialStarts().some(t=>['lothalBase','lothalHighway'].includes(t.k))"),false);
 const other = World.of({...P,world:'other'}), outside = Gfx.landOf(other,S.at);
 assert.equal(Gfx.lothalRoadGap(outside,jx,0),Infinity);
 assert.ok(!World.sites(other).some(t=>t.key===B.key));
});

test('coarse tiles keep the runway visible before the fine terrain has loaded', () => visit(() => {
 const x = u+F.x, z = v+F.z;
 for (let l=0;l<Gfx.LAND.levels;l++) {
  const size = Gfx.LAND.tile*2**l, leaf = new Map();
  for (const dx of [-155,155]) for(const dz of [-55,55]) {
   const i = Math.floor((x+dx)/size), j = Math.floor((z+dz)/size), key = Gfx.landKey(l,i,j);
   if (!leaf.has(key)) leaf.set(key,Gfx.landTile(P.kind,l,i,j));
   for(const h of [0,size*5]) close(Gfx.landGround(P.kind,x+dx,z+dz,{kind:P.kind,leaf,eye:[x,z,h]}),L.level);
  }
 }
}));
