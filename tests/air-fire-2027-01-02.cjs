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
  // Force a hit for this damage-path test. The separate dispersion tests use real draws.
  w.rand=()=>.001;
  const hit=C.gunHitChance;let calls=0;
  C.gunHitChance=(...a)=>{calls++;return hit(...a);};
  try{assert.equal(R.step(w,.25),1);assert.equal(!!s.ind,individual);assert.equal(R.step(w,.25),1);}finally{C.gunHitChance=hit;}
  assert.ok(calls>0);assert.equal(s.dfFoe,t.id);
  const victim=t.flightSlots?.[0]?.body;
  assert.ok(t.lostN>0||victim&&victim.shield<victim.shieldMax,'the targeted craft lost shield energy or was shot down');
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

function crossfire(){
 const {w,e,a}=scene(12,true,B.tie_ln),[s]=w.squads.values();
 e.order.fire=true;C.setAutomaticPointDefense(e,false);
 s.pos=[0,0,-1450];a.pos=[0,0,6000];
 return {w,e,a,s};
}
test('spare turbolasers share ship locks, wait even at 1450 m, and do not spend a ship volley twice',()=>{
 const {w,e,a,s}=crossfire();
 const gas=e.p.systems.laserGasSeconds;
 for(let i=0;i<8;i++){
  R.step(w,.25);
  assert.equal(e.gunLock.target,a.id);
  assert.ok(e.gunLocks.some(l=>l.target===s.id));
  assert.ok(1+e.gunLocks.length<=C.shipTrackSlots(e));
  assert.ok(!e.flakLast);assert.equal(s.n,12);
 }
 const before=Array.from(R.squadPlaces(s)),center=before[0].pos;
 const near=before.filter(q=>Math.hypot(...q.pos.map((x,i)=>x-center[i]))<=C.FLAK.radius);
 R.step(w,.25);
 const shot=e.flakLast,main=e.surfaceLastFire;
 assert.equal(shot.at,w.time);assert.equal(e.firingAt,a.id);
 assert.ok(shot.bursts>0&&main.cells.length>0&&shot.cells.length>0);
 const ids=main.cells.map(c=>c.fit).concat(shot.cells.map(c=>c.fit));
 assert.equal(new Set(ids).size,ids.length);
 for(const c of shot.cells){
  const m=e.p.surface.mounts.find(m=>m.id===c.fit);
  assert.equal(c.target,s.id);assert.equal(m.rule.kind,'turbolaser');
  assert.ok(!m.dualPurpose&&!m.pd&&!m.ion&&!m.fixed);
  close(c.energy,m.boltTT*c.count);assert.ok(c.bursts<=c.count);
 }
 close(shot.spent,shot.cells.reduce((a,c)=>a+c.energy,0));
 close(e.gunFiredTT,main.spent+shot.spent);
 close(gas-e.laserGas,e.gunFiredTT/C.laserGasRateTTs(e.p));
 assert.ok(near.length>1&&near.length<12);
 assert.deepEqual(Array.from(s.downs,q=>q.id).sort(),near.map(q=>q.id).sort());
});
test('a full ship channel list or zero slots leaves no visual flak fallback',()=>{
 const {w,e,a,s}=crossfire();
 const held=Array.from({length:C.shipTrackSlots(e)},(_,i)=>({...a,id:'ship'+i}));
 const row={t:s,d:50,clear:()=>true};
 C.gunLockStep(e,held[0],1,true,held,[row]);
 assert.equal(e.gunLocks.length+1,held.length);assert.ok(!C.gunLockOf(e,s));
 const one=held.slice(0,-1);
 C.gunLockStep(e,one[0],2,true,one,[row]);assert.ok(C.gunLockOf(e,s));
 C.gunLockStep(e,one[0],4,true,one,[row]);assert.ok(C.gunLockHeld(e,s));
 C.gunLockStep(e,held[0],4.25,true,held,[row]);assert.ok(!C.gunLockOf(e,s));
 e.p={...e.p,trackModel:true,modules:e.p.modules.map(m=>m.trackVol?{...m,trackVol:0}:m)};
 assert.equal(C.shipTrackSlots(e),0);
 C.gunLockStep(e,null,5,true,[],[row]);assert.ok(!C.gunLockOf(e,s));
 for(let i=0;i<10;i++)R.step(w,.25);
 assert.ok(!e.flakLast&&!e.flakBursts);assert.equal(s.n,12);
});
test('without an enemy ship an aircraft still needs a lock and the guns need gas',()=>{
 const {w,e,a,s}=crossfire();a.pos=[-50000,0,0];e.order.type='hold';
 for(let i=0;i<8;i++)R.step(w,.25);
 e.laserGas=0;R.step(w,.25);
 assert.equal(e.firingAt,null);assert.ok(C.gunLockHeld(e,s));
 assert.ok(!e.flakLast);assert.equal(s.n,12);
 e.laserGas=100;R.step(w,.25);
 assert.ok(e.flakLast?.spent>0);assert.ok(e.laserGas<100);
 assert.equal(e.surfaceLastFire.cells.length,0);
});
test('eyes alone can show the aircraft but cannot acquire a flak lock',()=>{
 const {w,e,a,s}=crossfire();w.sensors=true;e.order.type='hold';e.order.emit='low';a.pos=[-50000,0,0];
 for(let i=0;i<10;i++){
  R.step(w,.25);
  assert.ok(R.squadShown(w,e.side,s)>0);assert.ok(!C.gunLockOf(e,s));
  assert.ok(!e.flakLast);
 }
 e.order.emit='normal';
 for(let i=0;i<14&&!e.flakLast;i++)R.step(w,.25);
 assert.ok(C.gunLockHeld(e,s));assert.ok(e.flakLast?.spent>0);
});
test('a paid turret emits one tracer and only successful bursts flash',()=>{
 const src=fs.readFileSync(path.join(root,'js/app.js'),'utf8');
 const trial={fx:[]},cf={ghosts:[]},fx=vm.runInNewContext('('+src.slice(src.indexOf('function craftFx('),src.indexOf('function voyPilotStep(')).trim()+')',
  {C,trial,tv:{add:C.add,sub:C.sub,scale:C.mul,len:C.len},spaceWorldPos:p=>p,craftOrdStep(){}});
 const jobs={df:[],runs:[],pd:[],flak:[{col:[1,2,3],shot:{cells:[1,0].map(bursts=>({from:[0,0,0],to:[100,0,0],speed:1000,bursts}))}}]};
 fx({},cf,.11,[0,0,0],jobs);
 assert.equal(trial.fx.length,1);assert.equal(trial.fx[0].size,C.FLAK.radius);
 assert.equal(trial.cbolts.length,1);assert.equal(trial.cbolts[0].burst,null);
});
test('losing the last spare slot stops a close engagement immediately',()=>{
 const {w,e,a,s}=crossfire();e.order.type='hold';a.pos=[0,0,16000];
 for(let i=0;i<9;i++)R.step(w,.25);
 assert.ok(e.flakLast?.spent>0);
 const n=C.shipTrackSlots(e),mods=e.p.modules.filter(m=>m.trackVol>0);
 assert.ok(n>1&&mods.length);
 const scale=1.1*C.SHIP_MSL_GUIDE.refVol/C.SHIP_MSL_GUIDE.slotsPerRef/mods.reduce((v,m)=>v+m.trackVol,0);
 e.p={...e.p,modules:e.p.modules.map(m=>m.trackVol?{...m,trackVol:m.trackVol*scale}:m)};
 assert.equal(C.shipTrackSlots(e),1);
 a.pos=[0,0,6000];R.step(w,.25);
 assert.equal(e.gunLock.target,a.id);assert.ok(!C.gunLockOf(e,s));
 assert.ok(!e.flakLast);
});

test('one Core step per system, one world clock and no per-slot flight on distant patrol',()=>{
 const {w,a}=scene(12,false,B.tie_in,42000);
 const tick=C.fleetTick,seen=[];
 C.fleetTick=(b,dt,opts)=>{
  seen.push([b.time,dt,b.units.length]);
  assert.ok(opts.sector);
  assert.equal(b.units.find(x=>x.id===a.id),a);
  const time=b.time;
  const result=tick(b,dt,opts);
  assert.equal(b.time,time);
  return result;
 };
 try{
  for(let i=0;i<8;i++)assert.equal(R.step(w,.25),1);
 }finally{C.fleetTick=tick;}
 assert.equal(w.time,2);assert.equal(seen.length,8);
 for(const q of w.squads.values()){
  assert.ok(!q.ind&&!q.flightSlots);assert.equal(q.n,12);
 }
 assert.equal(w.missiles.length,0);
});
function intercept(){
 const {w,a}=scene(1,false,B.tie_in,3500);
 const [f,t]=[...w.squads.values()];
 assert.equal(f.ldg[0].kind,'cmsl');assert.equal(f.ammo[0],2);
 for(let i=0;i<6&&!w.missiles.length;i++)R.step(w,.25);
 const m=w.missiles.find(m=>m.airTarget);
 assert.ok(m);assert.equal(m.sq,f.id);assert.equal(m.target,t.id+'#0');
 assert.equal(m.kind,'cmsl');assert.equal(m.n,1);assert.equal(m.team,f.side);
 assert.equal(f.ammo[0],1);assert.equal(f.flightSlots[0].ammo[0],1);
 assert.equal(t.ammo[0],6,'the X-wing keeps its anti-ship torpedoes');
 return {w,a,f,t,m};
}
test('fighter launch survives the world sweep, advances only in its own system and respects reload',()=>{
 const {w,f,t,m}=intercept();
 const other={...m,sys:m.sys+1,id:'other',pos:m.pos.slice()};
 w.missiles.push(other);
 R.battleTick(w,m.sys,.25);
 assert.equal(other.traveled,0);assert.ok(m.traveled>0);
 const first=m.traveled;
 R.step(w,.25);
 assert.ok(m.traveled>first);assert.equal(f.ammo[0],1);
 assert.ok(t.ind.some(q=>q.evading),'the threatened fighter takes evasive action');
 assert.ok(!w.units.has(m.target));
});
test('a fused round crosses the actual airframe slot, even after re-forming',()=>{
 const {w,f,t,m}=intercept();
 // Freeze guidance to isolate the swept fuse and Core warhead.
 t.ind=null;t.indJoin=null;
 const q=R.squadPlaces(t)[0];
 Object.assign(m,{pos:[q.pos[0]-100,q.pos[1],q.pos[2]],targetWas:q.pos.slice(),
  vel:[1000,0,0],s:1000,pdDisabled:true,unguided:true,heatP:1,tt:1,n:1});
 w.rand=()=>.01;
 R.step(w,.25);
 assert.equal(m.hit,1);assert.ok(!w.missiles.includes(m));
 assert.equal(t.n,0);assert.equal(f.kills,1);assert.equal(t.downs.at(-1).id,0);
 assert.equal(t.downs.at(-1).by,f.id);
});
test('a lost target is never remapped to a replacement slot',()=>{
 const {w,t,m}=intercept();
 t.slots=[7];t.ind=null;t.indJoin=null;
 R.step(w,.25);
 assert.equal(m.lost,'target');assert.equal(m.n,0);assert.equal(t.n,1);
 assert.ok(!w.missiles.includes(m));assert.equal(t.slots[0],7);
});
test('a loaded interceptor cannot shoot through its tail or spend torpedoes on aircraft',()=>{
 const u={id:'a',team:0,pos:[0,0,0],velocity:[0,0,0],att:{f:[1,0,0]},p:{cls:{craft:true},modules:[]}};
 const v={...u,id:'b',team:1,pos:[-500,0,0]};
 const b=C.fleetBattle([u,v]);
 assert.equal(C.fleetAirShot(b,u,v,['cmsl'],.25),null);
 v.pos=[1000,0,0];
 assert.equal(C.fleetAirShot(b,u,v,['ptorp'],.25),null);
 const m=C.fleetAirShot(b,u,v,['cmsl'],.25);assert.equal(m.target,v.id);
 assert.equal(C.fleetAirShot(b,u,v,['cmsl'],.25),null);assert.equal(b.missiles.length,1);
});
test('dogfighting craft share the drive checks only for one step and keep their own motion',()=>{
 const {w}=scene(3),[s]=w.squads.values();
 R.step(w,.25);
 const drive=s.drive,p={...drive.p,cls:{...drive.p.cls,craft:true}};
 const views=[30,-70].map(v=>Object.assign(Object.create(drive),{
  p,pos:[0,0,0],velocity:[250,0,v],att:{f:[1,0,0],up:[0,1,0]},yaw:0
 }));
 const motion={acc:50,acc0:50,turn:1,nominalTurn:.5};
 const fly=(u,m)=>C.craftFightStep(u,null,{},.25,m,null,null,{point:[500,0,500],speed:300});
 for(const online of [true,false,true]){
  drive.ht={...drive.ht,online};
  const squadControls=C.craftFightControls(views[0]);
  assert.equal(squadControls.inertiaLive,online);
  for(const u of views)assert.deepEqual(fly(u,{...motion,squadControls}),fly(u,motion));
 }
});
