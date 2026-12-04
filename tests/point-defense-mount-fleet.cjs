// 2026-11-30 physics review of the point-defence changes (user「射程は点防御の置かれてるその点からで。艦の中心ではなく」,
// 「近接の自動迎撃の範囲を3kmにして。点防御は自動迎撃のみで」, and the hit factor「追尾ノズルはその範囲が広く」): the fleet battle
// (a) holds or strays its fire along the line from the mount that fires, not from the hull's centre;
// (b) gives a fixed gun with a tracking nozzle its wider cone (the nozzle is carried in the surface mount's rule);
// (c) shares its missile interception over the rounds in reach, whatever the tracking channels.
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),zlib=require('node:zlib'),assert=require('node:assert/strict'),{test}=require('node:test');
const root=path.resolve(process.env.KS_TEST_ROOT||path.join(__dirname,'..')),cx=vm.createContext({console:{log(){},warn(){},error:console.error}});
for(const file of ['data/reference.js','data/imperial2.js','data/fleet.js','js/core.js']){let source=fs.readFileSync(path.join(root,file),'utf8');
 if(file==='js/core.js'){const hook='surfaceCopyIdentity, surfaceCaptureConfig,';assert.equal(source.split(hook).length,2);source=source.replace(hook,'surfaceMountArc, '+hook);}
 vm.runInContext(source,cx,{filename:file});}
const C=vm.runInContext('Core',cx),zeros=()=>Array(6).fill(0);
function shipProfile({at=.5,sensor=0}={}){
 const P=C.TT*1000,rate=Array(6).fill(25);
 const modules=[{k:'reactor',part:1,port:'p1',domain:'main',size:1,share:1},{k:'weapon',fit:2,port:'f2',domain:'main',size:1,share:1,at,pd:true,weaponPowerW:25*C.TT,powerConnected:true}];
 if(sensor)modules.push({k:'sensor',name:'tracking dome (fixture)',size:sensor*1.04,trackVol:sensor,share:1,at:.5,domain:'main'});
 return {profileVersion:C.FLEET_PROFILE_VERSION,name:'Point-defence fixture',len:2000,width:200,height:200,mass:1e9,hp:1e9,acc:1,D:0,shieldBuffer:0,reserve:0,crewNeed:0,crewMax:0,autoCrew:0,maxSpeed:0,turnRate:0,wCap:1000,aa:6,aaArcs:Array(6).fill(6),aaCh:4,gunArcs:zeros(),ionArcs:zeros(),gunBands:{long:zeros(),mid:zeros(),close:zeros()},msl:0,imsl:0,slots:0,launch:0,modules,
  grid:{P,Pgen:P,fixed:0,cooling:0,De:0,Ds:0,Dw:C.TT*100,domains:[{id:'main',P,sources:[{moduleIndex:0,P}],modules:modules.map((_,i)=>i)}],powerPaths:[{from:'p1',to:'f2',cap:P,ok:true}]},
  propulsion:{version:C.PROPULSION_MODEL_VERSION,inputModelVersion:C.ENGINE_INPUT_MODEL_VERSION,conversionModelVersion:C.ENGINE_CONVERSION_MODEL_VERSION,massKg:1e12,conversionMassKg:1e12,engines:[],ratedThrustN:0,ratedAccelMps2:0,accelerationLimitMps2:0,structuralAccelerationLimitMps2:0,inertialFactor:1}};
}
function craftProfile(){
 return {profileVersion:C.FLEET_PROFILE_VERSION,name:'Unarmed stationary craft',cls:{craft:true},hp:1e6,len:5,width:4,height:2,crewNeed:0,crewMax:0,crewCapacity:0,D:0,wCap:0,maxSpeed:0,turnRate:0,gunArcs:zeros(),ionArcs:zeros(),gunBands:{long:zeros(),mid:zeros(),close:zeros()},
  modules:[{k:'reactor',part:1,port:'p1',domain:'main',share:1,size:1}],grid:{P:1e9,Pgen:1e9,fixed:0,cooling:0,De:0,Ds:0,Dw:0,domains:[{id:'main',P:1e9,sources:[{moduleIndex:0,P:1e9}],modules:[0]}]},
  propulsion:{version:C.PROPULSION_MODEL_VERSION,inputModelVersion:C.ENGINE_INPUT_MODEL_VERSION,conversionModelVersion:C.ENGINE_CONVERSION_MODEL_VERSION,massKg:1000,conversionMassKg:1000,engines:[],ratedThrustN:0,ratedAccelMps2:0,accelerationLimitMps2:0,structuralAccelerationLimitMps2:0,inertialFactor:1}};
}
// The mount sits at the hull's end, [-1000,0,0]; the enemy craft is 2 km off it, 2.24 km off the centre.
function friendlyFire(ownAt){
 const u=C.fleetUnit('defender','own',shipProfile({at:0}),0),enemy=C.fleetUnit('bandit','enemy',craftProfile(),1),own=C.fleetUnit('wingman','own',craftProfile(),0);
 u.pos=[0,0,0];u.yaw=0;u.order.fire=false;C.setAutomaticPointDefense(u,true);enemy.pos=[-1000,2000,0];own.pos=ownAt;for(const c of [enemy,own]){c.yaw=0;c.order.fire=false;}
 const b=C.fleetBattle([u,enemy,own],true);b.seed=1;C.fleetTick(b,.25,{collide:false});return {u,enemy,own};
}
test('(a) the fire is held for a craft of its own on the line from the mount, not on the line from the centre',()=>{
 assert.ok(Math.abs(C.pdMountDistance(C.fleetUnit('x','own',shipProfile({at:0}),0),[0,2000,0])-Math.hypot(1000,2000))<1e-6,'the mount at the hull\'s end, [-1000,0,0]');
 const onMountLine=friendlyFire([-1000,1000,0]),onCentreLine=friendlyFire([-500,1000,0]);
 // A stray is only ever drawn by fire that went out, so pdStray tells whether the bandit was fired on.
 assert.equal(onMountLine.u.pdStray||0,0,'masked from the mount (the wingman on its line): the bandit is not fired on');
 assert.ok(onCentreLine.u.pdStray>0,'clear from the mount (the wingman 500 m off its line, on the centre\'s line): the bandit is fired on, and the wingman within ffRisk takes strays');
 assert.ok(onCentreLine.own.ffTaken>0);
});
test('(b) a fixed gun with a tracking nozzle keeps a target 10° off its axis in the fleet battle; without the nozzle it does not',()=>{
 // No example carries a fixed gun on a surface mount (2026-11-30), so a small assembled ship takes a tracking-nozzle craft laser.
 const mountsOf=nozzle=>{const s=C.newShip({L:100,W:40,H:20,plan:'rect',sec:'rect'},'Tracking nozzle surface mount');s.armor={hull:0,cit:0};s.detail=0;assert.ok(C.placePart(s,'struct',[140,10,40],[20,10,10],{form:'box'},false));
  s.fits.push({id:s.nextId++,k:'claser',p:[140,15,40],a:0,ped:0,base:0,low:0,float:false,boreM:.12,barrelM:3.5,...(nozzle?{nozzle}:{})});assert.ok(C.enableSurfaceMode(s).ok);const S=C.computeStats(s),p=C.fleetProfile(S,s.name,s);return {p,mounts:(p.surface?.mounts||[]).filter(m=>m.fixed&&m.gun>0)};};
 const {p,mounts}=mountsOf('track'),bare=mountsOf(null).mounts;
 assert.equal(mounts.length,1,'the fixed gun is a surface mount');const tracked=mounts.filter(m=>m.rule?.nozzle==='track');assert.equal(tracked.length,1,'the nozzle is carried in the mount rule');assert.equal(bare[0]?.rule?.nozzle,undefined);
 const m=tracked[0],u={pos:[0,0,0],yaw:0,p},axis=C.norm(m.dir||[1,0,0]),a=10*Math.PI/180,side=Math.abs(axis[1])<.9?[0,1,0]:[1,0,0],perp=C.norm(C.sub(side,C.mul(axis,C.dot(side,axis)))),dir=C.add(C.mul(axis,Math.cos(a)),C.mul(perp,Math.sin(a))),origin=m.muzzle||m.center||[0,0,0];
 const target={pos:C.add(origin,C.mul(dir,2000)),yaw:0,p:{len:5,width:4,height:2}};
 assert.ok(C.surfaceMountArc(u,target,m,2000)>0,'11° cone with the tracking nozzle');
 const plain={...m,rule:{...m.rule}};delete plain.rule.nozzle;assert.equal(C.surfaceMountArc(u,target,plain,2000),0,'8° cone without it');
});
function missileShots(sensor,rounds){
 const u=C.fleetUnit('defender','own',shipProfile({sensor}),0),q=shipProfile();q.modules=q.modules.slice(0,1);delete q.aa;q.aaArcs=zeros();const enemy=C.fleetUnit('attacker','enemy',q,1);
 u.pos=[0,0,0];enemy.pos=[20000,0,0];u.yaw=0;enemy.yaw=Math.PI;u.order.fire=false;enemy.order.fire=false;C.setAutomaticPointDefense(u,true);
 const b=C.fleetBattle([u,enemy],true);b.seed=1;
 b.missiles=rounds.map((x,k)=>({id:'m'+k,salvo:'s'+k/* each round its own launch group */,team:1,from:'attacker',target:'defender',n:1,tt:1,kind:'cmsl',ion:false,range:400000,traveled:0,pos:[x,0,0],vel:[-1,0,0],s:1,life:60,launchClearance:0,launchDir:[-1,0,0]}));
 for(const m of b.missiles)if(m.pos[0]<0){m.vel=[1,0,0];m.launchDir=[1,0,0];}const ms=b.missiles.slice();C.fleetTick(b,.25,{collide:false});return {slots:C.shipTrackSlots(u),shot:ms.map(m=>m.pdShotAt||0)};
}
test('(c) the interception of rounds in reach is shared by their number, not by the tracking channels',()=>{
 const none=missileShots(0,[1500,2000]),many=missileShots(30340*8,[1500,2000]),one=missileShots(0,[1500]);
 assert.ok(many.slots>none.slots,JSON.stringify([none.slots,many.slots]));
 assert.ok(none.shot.every(v=>v>0),'no channel needed within 3 km: '+JSON.stringify(none.shot));
 for(let i=0;i<2;i++)assert.ok(Math.abs(none.shot[i]-many.shot[i])<1e-9,'the same with any number of channels: '+JSON.stringify([none.shot,many.shot]));
 // Two groups at the same distance from the mount: each takes half of what one alone would (1/order.length).
 const pair=missileShots(0,[1500,-1500]),solo=missileShots(0,[1500]);assert.ok(pair.shot.every(v=>v>0));
 for(const v of pair.shot)assert.ok(Math.abs(v-solo.shot[0]/2)<=solo.shot[0]*1e-6,'each of two groups takes half: '+JSON.stringify([pair.shot,solo.shot]));
});
// 2026-12-04 (user「古い判定、誤った判定を全て作り直して」, docs/judgment-audit-2026-12-04.md C-6): within the automatic range the guns track a
// craft by themselves, as they do a missile there; the sensors' share (antiAirTrack) made a ship without one fire at it and strike nothing.
test('(d) without a working sensor the automatic close-in fire still strikes a craft, as it does a missile',()=>{
 for(const sensor of [0,500]){const u=C.fleetUnit('defender','own',shipProfile({at:0,sensor}),0),enemy=C.fleetUnit('bandit','enemy',craftProfile(),1);
  u.pos=[0,0,0];u.yaw=0;u.order.fire=false;C.setAutomaticPointDefense(u,true);enemy.pos=[-1000,2000,0];enemy.yaw=0;enemy.order.fire=false;
  const b=C.fleetBattle([u,enemy],true),s0=JSON.stringify(enemy.sec);b.seed=1;let t=0;for(;t<200&&!enemy.dead&&JSON.stringify(enemy.sec)===s0;t++)C.fleetTick(b,.25,{collide:false});
  assert.equal(C.antiAirTrack(u),sensor?1:0,'the fixture');assert.ok(enemy.dead||JSON.stringify(enemy.sec)!==s0,'struck (sensor '+sensor+') within '+t+' steps');}
});
