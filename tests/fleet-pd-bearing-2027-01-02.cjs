'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const root=path.resolve(process.env.KS_TEST_ROOT||path.join(__dirname,'..'));
const cx=vm.createContext({console,performance});
for(const f of ['data/reference.js','data/imperial2.js','data/fleet.js','js/core.js']){
 vm.runInContext(fs.readFileSync(path.join(root,f),'utf8'),cx,{filename:f});
}
const C=vm.runInContext('Core',cx);
const all=[1,1,1,1,1,1],front=[1,0,0,0,0,0],aft=[0,1,0,0,0,0];
function fixture(guns=[{}]){
 const P=C.TT*1000,zeros=()=>Array(6).fill(0);
 const modules=[{k:'reactor',part:1,port:'p1',domain:'main',size:1,share:1}];
 const mounts=guns.map(({at=.5,arcs=all},i)=>{
  const id=i+2,module=modules.length;
  modules.push({k:'weapon',fit:id,port:'f'+id,domain:'main',size:1,share:1,at,pd:true,weaponPowerW:C.TT,powerConnected:true});
  return {id,module,pd:true,arcs,power:C.TT,capacity:1,gun:1,ion:0,boltTT:.001,band:'close',muzzle:[2000*(at-.5),0,0]};
 });
 const p={profileVersion:C.FLEET_PROFILE_VERSION,name:'PD',len:2000,width:200,height:200,mass:1e9,hp:1e9,acc:1,D:0,shieldBuffer:0,reserve:0,crewNeed:0,crewMax:0,maxSpeed:0,turnRate:0,wCap:guns.length,aa:6,aaArcs:all,gunArcs:zeros(),ionArcs:zeros(),gunBands:{long:zeros(),mid:zeros(),close:zeros()},modules,
  surface:{mounts,patches:[],devices:[]},systems:{laserGasSeconds:100,gasTTs:1},
  grid:{P,Pgen:P,fixed:0,cooling:0,De:0,Ds:0,Dw:C.TT*guns.length,domains:[{id:'main',P,sources:[{moduleIndex:0,P}],modules:modules.map((_,i)=>i)}],powerPaths:mounts.map(m=>({from:'p1',to:'f'+m.id,cap:P,ok:true}))},
  propulsion:{version:C.PROPULSION_MODEL_VERSION,inputModelVersion:C.ENGINE_INPUT_MODEL_VERSION,conversionModelVersion:C.ENGINE_CONVERSION_MODEL_VERSION,massKg:1e12,conversionMassKg:1e12,engines:[],ratedThrustN:0,ratedAccelMps2:0,accelerationLimitMps2:0,structuralAccelerationLimitMps2:0,inertialFactor:1}};
 const u=C.fleetUnit('defender','own',p,0),v=C.fleetUnit('enemy','enemy',p,1);
 u.order.fire=v.order.fire=false;v.manual=true;v.pos=[40000,0,0];C.setAutomaticPointDefense(u,true);
 const b=C.fleetBattle([u,v],true);b.seed=123;
 const fire=(positions,prepare=()=>{})=>{
  const rounds=positions.map((pos,i)=>({id:'m'+i,salvo:'same',team:1,from:v.id,target:u.id,n:1,tt:1,kind:'shipMsl',pos:typeof pos==='number'?[pos,0,0]:pos,vel:[0,0,0],s:0,life:90,range:60000,traveled:0,unguided:true,pdDisabled:true}));
  prepare(rounds);
  b.missiles=rounds.slice();C.fleetTick(b,.25,{collide:false});
  return rounds.map(m=>m.pdShotAt||0);
 };
 return {u,b,fire};
}
test('one mount takes the nearest missile, even within a dispersed salvo',()=>{
 for(const positions of [[9000,4500,6000],[4500,6000,9000]]){
  const {u,fire}=fixture(),shots=fire(positions);
  assert.deepEqual(shots.map(v=>v>0),positions.map(x=>x===4500));
  assert.equal(u.pointDefenseLastFire.cells.length,1);
 }
});
test('the individual gun must face the round and be within 20 km',()=>{
 const {fire}=fixture([{at:1,arcs:front},{at:0,arcs:aft}]);
 assert.deepEqual(fire([21001,21000,-21001,-21000]).map(Boolean),[false,true,false,true]);
 assert.deepEqual(fixture([{at:0,arcs:front},{at:1,arcs:aft}]).fire([19500,-19500]),[0,0]);
});
test('ship bearing follows yaw and elevation, a blind direction costs no shot',()=>{
 const f=fixture([{arcs:front},{arcs:[0,0,0,0,1,0]}]);
 f.u.yaw=Math.PI/2;
 assert.deepEqual(f.fire([[0,0,-2500],[0,-3000,0],[0,0,4000],[0,5000,0]]).map(Boolean),[false,false,true,true]);
});
test('spare guns can concentrate on one round, never more than one assignment per gun',()=>{
 const guns=[{},{},{}],single=fixture(guns),many=fixture(guns);
 const [one]=single.fire([5000]),shots=many.fire(Array(256).fill(5000));
 assert.ok(one>0);
 assert.deepEqual(shots.map(Boolean),shots.map((_,i)=>i<3));
 assert.ok(Math.abs(one-shots.reduce((n,x)=>n+x,0))<1e-12);
 for(const {u} of [single,many]){
  const {cells,spentTT}=u.pointDefenseLastFire;
  assert.equal(cells.length,3);
  assert.equal(new Set(cells.map(c=>c.fit)).size,3);
  assert.ok(Math.abs(spentTT-3*.25*C.POINT_DEFENSE.output)<1e-12);
  assert.ok(Math.abs(u.laserGas-(100-spentTT))<1e-9);
 }
});
test('a damaged gun, a disabled battery, a manual ship and an empty gas store cannot shoot',()=>{
 for(const change of [u=>u.mods[1]=0,u=>C.setAutomaticPointDefense(u,false),u=>u.manual=true,u=>u.laserGas=0]){
  const f=fixture();change(f.u);assert.deepEqual(f.fire([5000]),[0]);
 }
});
test('reassign next step after a change of bearing or loss of a mount',()=>{
 const f=fixture([{arcs:front},{arcs:aft}]);
 assert.deepEqual(f.fire([3500,-4000]).map(Boolean),[true,true]);
 f.u.mods[1]=0;
 assert.deepEqual(f.fire([3500,-4000]).map(Boolean),[false,true]);
 f.u.yaw=Math.PI;
 assert.deepEqual(f.fire([3500,-4000]).map(Boolean),[true,false]);
});
test('a craft and a missile draw from the same per-mount volley',()=>{
 for(const includeRound of [false,true]){
  const {b,u,fire}=fixture();
  Object.assign(u.p.surface.mounts[0],{heat:true,volleyTT:.001});
  const craft=C.fleetUnit('fighter','fighter',{...u.p,cls:{craft:true},len:10,width:6,height:3},1);
  craft.pos=[0,3500,0];craft.manual=true;craft.order.fire=false;b.units.push(craft);
  const shots=fire(includeRound?[5000]:[]);
  if(includeRound)assert.ok(shots[0]>0);
  assert.ok(Math.abs(u.pointDefenseLastFire.spentTT-.001)<1e-12);
 }
});
test('ties go to the round closing faster, ignoring friendlies and launch clearance',()=>{
 const f=fixture();
 const shots=f.fire([2000,2500,5000,5050],rounds=>{
  rounds[0].team=f.u.team;
  rounds[1].launchClearance=1;rounds[1].launchDir=[-1,0,0];
  rounds[3].vel=[-200,0,0];rounds[3].s=200;
 });
 assert.deepEqual(shots.map(Boolean),[false,false,false,true]);
});
test('an unused gun reinforces the nearer target after both receive coverage',()=>{
 const f=fixture([{},{},{}]),g=fixture([{},{}]);
 const [far,near]=f.fire([9000,4500]),[a,b]=g.fire([9000,4500]);
 assert.ok(far>0&&near>0);
 assert.ok(Math.abs((near/far)/(b/a)-2)<1e-10);
});
test('a single round coasts after the first hit and goes away after the second',()=>{
 const {u,b,fire}=fixture();
 // The fixture has no bolt energy. Set its aggregate fallback to one hit a step.
 u.p.aa=1/(C.MISSILE_FLIGHT.pdKill*.25);
 let m;
 fire([9000],rounds=>{
  m=rounds[0];m.pdDisabled=false;m.unguided=false;m.vel=[-200,0,0];m.s=200;
 });
 assert.equal(m.pdDisabled,true);
 assert.equal(m.unguided,true);
 assert.equal(m.n,1);
 const x=m.pos[0];
 C.fleetTick(b,.25,{collide:false});
 assert.ok(m.pos[0]<x);
 assert.equal(m.n,0);
 assert.equal(b.missileLog.pdDisabled,1);
 assert.equal(b.missileLog.downed,1);
});
test('an escort intercepts a round passing it on the way to another ship',()=>{
 const {u,b,fire}=fixture();
 const protectedShip=C.fleetUnit('protected','own',u.p,0);
 protectedShip.pos=[-10000,0,2000];protectedShip.order.fire=false;
 C.setAutomaticPointDefense(protectedShip,false);
 b.units.push(protectedShip);
 u.p.aa=1/(C.MISSILE_FLIGHT.pdKill*.25);
 let m;
 fire([[-1000,0,2000]],rounds=>{
  m=rounds[0];m.target=protectedShip.id;m.pdDisabled=false;m.unguided=false;
  m.vel=[-200,0,0];m.s=200;
 });
 assert.equal(m.pdDisabled,true);
 assert.ok(u.pointDefenseLastFire.spentTT>0);
 C.fleetTick(b,.25,{collide:false});
 assert.equal(m.target,protectedShip.id);
 assert.equal(m.downed,1);
 assert.equal(protectedShip.pointDefenseLastFire?.spentTT||0,0);
});
test('mounted PD takes turbolaser dispersion and bolt speed directly, keeping the 20 km gate',()=>{
 const x={pos:[0,0,0]},aim={...x,p:C.POINT_DEFENSE_AIM.p,aim:1},standard=C.FITS.pd.gunRule;
 assert.equal(standard.kind,'turbolaser');
 assert.ok(standard.rangeM>9100&&standard.rangeM<9200);
 const standardMount={rule:standard,band:'close'};
 for(const mount of [standardMount,{rule:{...standard,rangeM:13500,boltMps:3000},band:'close'},{rule:{...standard,rangeM:7500},band:'close'}]){
  const spread=C.gunSpreadRange(mount.rule.rangeM,mount.band);
  for(const d of [3000,6000,15000,20000,20001]){
   const t={pos:[d,0,0],velocity:[0,0,0],p:{len:24,width:24,height:24}};
   const actual=C.pointDefenseHitChance(x,t,d,C.MISSILE_FLIGHT.pdRange,mount);
   assert.equal(actual,C.gunHitChance(aim,t,d,20000,1,spread,mount.rule.boltMps));
   assert.equal(actual>0,d<=20000);
  }
 }
 const t={pos:[6000,0,0],velocity:[0,0,0],p:{len:24,width:24,height:24},_trackT:10,
  _track:[{t:0,pos:[6000,0,0],vel:[0,10,0]},{t:7.5,pos:[6000,0,0],vel:[0,0,0]}]};
 const hit=v=>C.pointDefenseHitChance(x,t,6000,20000,{...standardMount,rule:{...standard,boltMps:v}});
 assert.equal(hit(standard.boltMps),C.gunHitChance(aim,t,6000,20000,1,standard.rangeM,standard.boltMps));
 assert.ok(hit(3000)>hit(standard.boltMps));
});
test('fleetTick uses the assigned gun rule, including different guns in the same battery',()=>{
 const {u,fire}=fixture([{arcs:front},{arcs:aft}]);
 const [f,a]=u.p.surface.mounts;
 f.rule=C.FITS.pd.gunRule;a.rule={...f.rule,rangeM:13500};
 for(const m of u.p.modules)if(m.pd)m.bolt=.001;
 const [first,second]=fire([8000,-8000]);
 assert.ok(first>0&&second>first);
 const aim={pos:[0,0,0],p:C.POINT_DEFENSE_AIM.p,aim:1},t={pos:[8000,0,0],velocity:[0,0,0],p:{len:24,width:24,height:24}};
 const chance=m=>C.gunHitChance(aim,t,8000,20000,1,C.gunSpreadRange(m.rule.rangeM,m.band),m.rule.boltMps);
 assert.ok(Math.abs(first/second-chance(f)/chance(a))<1e-10);
});

// Playable battles advance through Rts.step, including the 3D view. Use the
// same mounted profiles and real banks as above, without mocking funding.
const R=vm.runInContext('Rts',cx);
function playable(guns=[{}],extra=false){
 const p=fixture(guns).u.p;
 for(const m of p.modules)if(m.pd)m.bolt=.001;
 for(const m of p.surface.mounts)m.rule=C.FITS.pd.gunRule;
 const ship={design:'pd',air:[],ground:[],troops:0};
 const w=R.createWorld({region:'kuat',seed:77,sensors:false,convoyMode:false,
  designs:[{key:'pd',name:'PD',p,info:{capital:false,sensor:1}}],
  sides:[{faction:'empire',ai:false},{faction:'rebel',ai:false}],
  fleets:[extra?[ship,{...ship}]:[ship],[ship]]});
 const ships=[...w.units.values()],u=ships[0],e=ships.at(-1),sys=u.sys;
 for(const g of w.groups.values())Object.assign(g,{sys,inbound:null,order:{type:'hold'}});
 for(const x of ships)Object.assign(x,{sys,pos:[x===u?0:x===e?40000:-12000,0,0],yaw:0,velocity:[0,0,0],warp:null,jump:null,
  order:{...x.order,type:'hold',fire:false,autoPointDefense:true}});
 const fire=rows=>{
  const ms=rows.map(({at,...q},i)=>({id:'m'+i,sys,side:1,from:e.id,target:u.id,n:1,tt:.01,kind:'shipMsl',pos:[at,0,0],
   vel:[-200,0,0],top:200,s:200,life:45,range:60000,traveled:0,unguided:true,...q}));
  w.missiles.push(...ms);
  assert.equal(R.step(w,.25),1);
  return ms;
 };
 return {w,u,e,other:extra?ships[1]:null,fire};
}
test('Rts.step uses both individual turbolaser rules and the same mounted fire as fleetTick',()=>{
 const guns=[{arcs:front},{arcs:aft}],a=playable(guns),b=fixture(guns);
 for(const m of b.u.p.modules)if(m.pd)m.bolt=.001;
 for(const u of [a.u,b.u]){
  const [f,r]=u.p.surface.mounts;
  f.rule=C.FITS.pd.gunRule;r.rule={...f.rule,rangeM:13500,boltMps:3000};
 }
 const ms=a.fire([{at:8050},{at:-7950,torp:true}]),want=b.fire([8000,-8000]);
 assert.ok(ms[1].pdShotAt>ms[0].pdShotAt&&ms[0].pdShotAt>0);
 ms.forEach((m,i)=>assert.ok(Math.abs(m.pdShotAt-want[i])<1e-10,JSON.stringify([m.pdShotAt,want[i]])));
 assert.equal(a.u.pointDefenseLastFire.cells.length,2);
});
test('Rts.step assigns after motion, ignores other systems, friendly, spent and clearing rounds',()=>{
 const {w,u,e,other,fire}=playable([{arcs:front}],true);
 // Give the remote missile a real target so updateBattles keeps it in flight.
 const remote=w.sector.systems.find(s=>s.id!==u.sys).id;
 other.sys=remote;other.pos=[0,0,0];C.setAutomaticPointDefense(other,false);
 const ms=fire([{at:4500},{at:4800,vel:[-2400,0,0],top:2400},{at:2000,sys:remote,target:other.id},{at:2100,side:0,target:e.id},
  {at:2200,range:10},{at:2300,launchClearance:1,launchDir:[-1,0,0]},{at:2400,target:'lost'},{at:-2800}]);
 assert.deepEqual(ms.map(m=>!!m.pdShotAt),[false,true,false,false,false,false,false,false]);
 assert.equal(ms[2].life,44.75);
 assert.equal(u.pointDefenseLastFire.cells.length,1);
});
test('Rts.step protects another ship and bounds the cost of a mass launch by mount count',()=>{
 const {u,other,fire}=playable([{},{},{}],true);
 C.setAutomaticPointDefense(other,false);
 const ms=fire(Array.from({length:256},(_,i)=>({at:9000-i*10,target:other.id,torp:true})));
 assert.equal(ms.filter(m=>m.pdShotAt>0).length,3);
 assert.ok(ms.slice(-3).every(m=>m.pdShotAt>0));
 assert.equal(new Set(u.pointDefenseLastFire.cells.map(c=>c.fit)).size,3);
 assert.equal(u.pointDefenseLastFire.cells.length,3);
 assert.ok(!other.pointDefenseLastFire?.spentTT);
});
test('Rts.step uses mount distance for the limit, and skips disabled or manually controlled defenders',()=>{
 for(const change of [null,u=>C.setAutomaticPointDefense(u,false),u=>u.manual=true,u=>u.mods[1]=0,u=>u.laserGas=0]){
  const {u,fire}=playable([{at:1,arcs:front}]);
  if(change)change(u);
  const ms=fire([{at:21051},{at:21050}]);
  assert.deepEqual(ms.map(m=>!!m.pdShotAt),[false,!change]);
 }
});
test('Rts.step combines escort fire once per round, across both sides of the target',()=>{
 const {u,other,fire}=playable([{}],true);
 const draw=C.pointDefenseRoundHits,calls=[];
 C.pointDefenseRoundHits=(m,hits,rand)=>{calls.push(hits);return draw(m,hits,rand);};
 try{
  const [m]=fire([{at:-5950}]);
  assert.ok(u.pointDefenseLastFire.spentTT>0&&other.pointDefenseLastFire.spentTT>0);
  assert.deepEqual(calls,[m.pdShotAt]);
  const single=playable().fire([{at:6050}])[0];
  assert.ok(Math.abs(m.pdShotAt-2*single.pdShotAt)<1e-10);
 }finally{C.pointDefenseRoundHits=draw;}
});
test('Rts.step resolves interception before an impact in the same tick',()=>{
 const shot={at:1300,top:2400,vel:[-2400,0,0]};
 const control=playable();
 C.setAutomaticPointDefense(control.u,false);
 assert.equal(control.fire([shot])[0].hit,1);
 const {u,fire}=playable();
 const [m]=fire([shot]);
 assert.ok(m.pdShotAt>=2);
 assert.equal(m.downed,1);
 assert.equal(m.hit||0,0);
 assert.ok(u.pointDefenseLastFire.spentTT>0);
});

test('aircraft use the firing mount for masking, distance, bolt size and dispersion',()=>{
 const {u,fire}=fixture([{at:1},{at:0}]);fire([]);
 const [bow,stern]=u.p.surface.mounts;
 bow.rule=stern.rule=C.FITS.pd.gunRule;stern.boltTT=.002;
 const t={team:1,pos:[4500,0,0],velocity:[0,0,0],p:{len:10,width:6,height:3,cls:{craft:true}}};
 const rows=[];
 C.fleetPdMounted(u,[t],'team',0,.25,{},null,(...args)=>rows.push(args),true,at=>at[0]<0);
 assert.equal(rows.length,1);
 const [who,energy,hit,at,shot]=rows[0];
 assert.equal(who,t);assert.ok(energy>0);assert.equal(at[0],-1000);
 assert.equal(shot,stern.boltTT/C.POINT_DEFENSE.split);
 const aim={pos:at,p:C.POINT_DEFENSE_AIM.p,aim:1};
 assert.equal(hit,C.POINT_DEFENSE.hit*C.gunHitChance(aim,t,5500,20000,1,C.gunSpreadRange(stern.rule.rangeM,stern.band),stern.rule.boltMps));
});
test('missiles and aircraft draw on one budget even across repeated assignments',()=>{
 const {u,fire}=fixture();fire([]);
 const step={},m={team:1,n:1,pos:[3500,0,0],vel:[0,0,0]};
 const t={team:1,pos:[4500,0,0],velocity:[0,0,0],p:{len:10,width:6,height:3,cls:{craft:true}}};
 let missiles=0,air=0;
 C.fleetPdMounted(u,[m],'team',6,.25,step,null,()=>missiles++);
 for(let i=0;i<50;i++)C.fleetPdMounted(u,[t],'team',0,.25,step,null,()=>air++,true);
 assert.equal(missiles,1);assert.ok(air<50);assert.ok(u.pointDefenseLastFire.spentTT<=.25+1e-12);
});

test('a PD allocation reconciles damaged banks, charges only paid mounts and preserves the ship salvo',()=>{
 const {u}=fixture([{}, {}, {}, {}]),step={},main={spent:12,cells:[{fit:91,energy:12}]};
 u.surfaceLastFire=main;
 u.surfaceBanks={2:.25,3:.25,4:.25,5:3};
 u.p.surface.mounts[3].housingCapacity=1;u.mods[4]=0;u.laserGas=.025;
 const before=u.surfaceReleasedTT||0;
 C.fundAutomaticPointDefense(u,[1000,0,0],.25,step,C.POINT_DEFENSE.output);
 const paid=u.pointDefenseLastFire;
 assert.equal(u.surfaceLastFire,main);
 assert.deepEqual(Array.from(paid.cells,c=>c.fit),[2,3]);
 assert.equal(paid.spentTT,.025);
 assert.equal(u.surfaceBanks[4],.25);
 assert.equal(u.surfaceBanks[5],0);
 assert.equal(u.surfaceReleasedTT-before,3);
 assert.equal(u.laserGas,0);
 assert.equal(u.energy,u.surfaceBanks[2]+u.surfaceBanks[3]+u.surfaceBanks[4]);
 const banks={...u.surfaceBanks};
 C.fundAutomaticPointDefense(u,[1000,0,0],.25,step,C.POINT_DEFENSE.output);
 assert.deepEqual({...u.surfaceBanks},banks);
});
