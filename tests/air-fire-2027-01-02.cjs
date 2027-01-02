'use strict';
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),zlib=require('node:zlib');
const assert=require('node:assert/strict'),{test}=require('node:test'),B=require('./helpers/bundled-craft.cjs');
const root=path.resolve(process.env.KS_TEST_ROOT||path.join(__dirname,'..'));
const cx=vm.createContext({console,performance});
for(const f of ['data/reference.js','data/imperial2.js','data/fleet.js','js/core.js'])
 vm.runInContext(fs.readFileSync(path.join(root,f),'utf8'),cx,{filename:f});
const {C,R,D}=vm.runInContext('({C:Core,R:Rts,D:YardFleetData.designs})',cx);
const close=(a,b)=>assert.ok(Math.abs(a-b)<1e-10,'actual '+a+' expected '+b);
const squad=(craft,x=0)=>({craft,pos:[x,0,0],h:[1,0,0],vel:[0,0,0],n:1,side:0});
test('installed fighter lasers use ship dispersion, barrel rate, target dimensions and actual reach',()=>{
 const s=squad(B.tie_ln),victim=squad(B.xwing,400),t=R.airTarget(victim,null,.25,0);
 const c=R.CRAFT[s.craft],arcs=R.craftLaserArcs(c);
 assert.ok(arcs.length&&arcs.every(a=>a.k==='claser'));
 const shooter={pos:s.pos,p:{fireControl:false,systems:c.systems},aim:C.AIM_MODEL.start};
 const expected=arcs.reduce((sum,a)=>{
  const rule=C.craftLaserRule(a);
  return sum+C.craftLaserHz(a)*Math.max(1,C.FITS[a.k].barrels||1)*C.gunHitChance(shooter,t,400,rule.rangeM,1,C.gunSpreadRange(rule.rangeM,'close'),rule.boltMps);
 },0)/C.CRAFT_FIELD.hits;
 assert.ok(expected>0);close(R.squadAirRate(s,t,1),expected);
 const range=Math.max(...arcs.map(a=>C.craftLaserRule(a).rangeM));
 t.pos=[range+1,0,0];assert.equal(R.squadAirRate(s,t,1),0);
 t.pos=[-100,0,0];assert.equal(R.squadAirRate(s,t,1),0);
 t.pos=[400,0,0];s.laserGas=0;assert.equal(R.squadAirRate(s,t,1),0);
});
test('a change in cross-track velocity affects both a fighter and a ship; observing twice is idempotent',()=>{
 const s=squad(B.tie_ln),victim=squad(B.xwing,400),seq=()=>R.airTarget(victim,null,.25,.25);
 victim.vel=[0,0,1500];R.airTarget(victim,null,.25,0);
 victim.vel=[0,0,0];const t=seq(),still=R.airTarget(squad(B.xwing,400),null,.25,.25);
 assert.equal(seq()._track.length,2);
 const pd=v=>C.pointDefenseHitChance(s,v,400,20000,{rule:C.FITS.pd.gunRule,band:'close'});
 assert.ok(pd(t)<pd(still));assert.ok(R.squadAirRate(s,t,1)<R.squadAirRate(s,still,1));
 assert.ok(!Object.keys(victim).some(k=>k.startsWith('_track')));
 assert.equal(R.airTarget(victim,null,.25,5)._track.length,1);
});
function scene(n=1,def=false,kind=B.tie_ln,d=400){
 const design=k=>{const m=JSON.parse(JSON.stringify(D[k]));m.key=k;return m;};
 const A=design('dreadnaught'),E=design('imperial');
 if(def)E.p=C.emptyDesignProfile(JSON.parse(zlib.gunzipSync(fs.readFileSync(path.join(root,'data/examples/imperial/prepared.json.gz'))),(_,x)=>x?.$num?Number(x.$num):x).profile);
 const w=R.createWorld({region:'kuat',mode:'test',sensors:false,seed:7,convoyMode:false,designs:[A,E],sides:[{faction:'rebel',ai:false},{faction:'empire',ai:false}],fleets:[[{design:A.key,air:[{craft:kind,n,wingNo:1}]}],[{design:E.key,air:def?[]:[{craft:B.xwing,n,wingNo:1}]}]]});
 const [a,e]=[...w.units.values()];
 for(const x of [a,e]){
 x.sys=a.sys;w.groups.get(x.group).sys=x.sys;x.pos=[x===a?-40000:def?0:40000,0,0];x.warp=x.jump=null;x.velocity=[0,0,0];x.yaw=0;x.order.fire=false;C.setAutomaticPointDefense(x,def&&x===e);
 }
 for(const x of w.wings.values()){
 R.orderWing(w,x.id,{type:'cap',point:[0,0,0],radius:2000});x.phase='go';
 for(const id of x.squads){
  const s=w.squads.get(id),k=s.side?1:-1;
  Object.assign(s,{sys:a.sys,state:'out',ops:null,n:s.n0,slots:Array.from({length:s.n0},(_,i)=>i),t:0,runs:0,ran:false,fired:false,laserGas:null,lifeSupport:null,pos:[k*d/2,0,0],h:[-k,0,0],vel:[-k*200,0,0],launched:w.time});
 }
 }
 return {w,e,a};
}
test('playable dogfights and formation fire both call gunHitChance, with one target per firing unit',()=>{
 for(const [kind,d,individual] of [[B.tie_ln,400,true],[B.ywing,550,false]]){
  const {w}=scene(1,false,kind,d),[s,t]=[...w.squads.values()];
  const hit=C.gunHitChance;let calls=0;
  C.gunHitChance=(...a)=>{calls++;return hit(...a);};
  try{for(let i=0;i<2;i++)assert.equal(R.step(w,.25),1);}finally{C.gunHitChance=hit;}
  assert.equal(!!s.ind,individual);assert.ok(calls>0);assert.equal(s.dfFoe,t.id);assert.ok(t.hurt>0||t.lostN>0);
 }
});
test('the menu fleet battle pays each mounted gun once for aircraft and honours PD OFF and range',()=>{
 for(const [enabled,d] of [[true,8000],[false,8000],[true,50000]]){
  const {w,e}=scene(4,true,B.tie_ln,d),[s]=[...w.squads.values()];
  C.setAutomaticPointDefense(e,enabled);assert.equal(R.step(w,.25),1);
  const cells=e.pointDefenseLastFire?.cells||[];
  assert.equal(cells.length,new Set(cells.map(c=>c.fit)).size);
  if(enabled&&d===8000){
   assert.equal(cells.length,20);assert.equal(e.pdOn,s.id);
   assert.ok(s.hurt>0||s.lostN>0);
  }else{assert.equal(cells.length,0);assert.equal(s.hurt||0,0);}
 }
});
test('neither passing formations nor landing craft lose motion history when their pose is rebuilt',()=>{
 const s=squad(B.xwing,400),make=id=>({id,pos:s.pos.slice(),vel:s.vel.slice(),f:s.h});
 const a=R.airTarget(s,make(5),.25,0);
 assert.equal(R.airTarget(s,make(5),.25,.25),a);
 assert.notEqual(R.airTarget(s,make(6),.25,.25),a);
 const l={},land=()=>({...s,lander:true,l});
 R.airTarget(land(),null,.25,0);
 assert.equal(R.airTarget(land(),null,.25,.25)._track.length,2);
});
test('a barrage cannot turn one full bolt into fifty full hits on an aircraft',()=>{
 const {w,e}=scene(4,true,B.tie_ln,8000),[s]=[...w.squads.values()];
 const mounted=C.fleetPdMounted;let expected=0;
 C.fleetPdMounted=(...a)=>{
  if(a[0]===e&&a[8]){
   const cb=a[7];
   a[7]=(t,energy,hit,at,shot)=>{
    expected+=energy*hit/(shot*C.POINT_DEFENSE.split*R.CRAFT[s.craft].armor*C.CRAFT_FIELD.hits);
    cb(t,energy,hit,at,shot);
   };
  }
  return mounted(...a);
 };
 try{R.step(w,.25);}finally{C.fleetPdMounted=mounted;}
 assert.ok(expected>0);const loss=(s.lostN||0)+(s.hurt||0);
 assert.ok(loss>=.75*expected&&loss<=1.25*expected);
});
