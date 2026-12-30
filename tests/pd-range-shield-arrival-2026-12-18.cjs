// 2026-12-18 #152 (user「航空機の速度がだいぶ上がってるので更に点防御の射程を伸ばして」, asked how far:「20 km」): point defence intercepts
// automatically within 20 km of its mounts, in the fleet battle, on the strategic map and in the trial alike (was 3 km since 2026-11-30).
// Its aim is not changed: the spread is still what it was over the old 3 km reach, so a round at a given distance is hit as before.
// 2026-12-18 #151 (user「防衛状態とか敵が出てくることがわかってるならシールドを張るべきでは」): an enemy still coming out of hyperspace
// counts as known for the shield's 'auto' setting (Core.stowFoeExpected), so the flown ship of the trial meets the arrival deployed.
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict'),{test}=require('node:test');
const root=path.resolve(process.env.KS_TEST_ROOT||path.join(__dirname,'..')),cx=vm.createContext({console:{log(){},warn(){},error(){}},performance});
for(const file of ['data/reference.js','data/imperial2.js','data/fleet.js','js/core.js'])vm.runInContext(fs.readFileSync(path.join(root,file),'utf8'),cx,{filename:file});
const {C,R}=vm.runInContext('({C:Core,R:Rts})',cx),app=fs.readFileSync(path.join(root,'js/app.js'),'utf8');

test('#152 the automatic range is 20 km in every mode',()=>{
 assert.equal(C.MISSILE_FLIGHT.pdRange,20000,'fleet battle');assert.equal(C.ANTI_AIR.close,20000,'the close-in range is the automatic range');
 assert.equal(C.GUN_RULES.pointDefense.minRangeM,20000,'a point-defence laser reaches at least the automatic range');
 assert.equal(R.RULES.pdRange,20000,'strategic map');
 const line=app.split('\n').find(l=>l.startsWith('const TRIAL_PD='));assert.ok(line,'TRIAL_PD in app.js');
 const T=vm.runInContext('('+line.slice('const TRIAL_PD='.length).replace(/;\s*$/,'')+')',vm.createContext({}));assert.equal(T.range,20000,'trial');
});

test('#152 the aim is not changed: the same chance at a given distance, and some chance out to 20 km',()=>{
 const round=pos=>{const L=C.POINT_DEFENSE.roundLen*C.POINT_DEFENSE.barrage;return {pos,velocity:[0,-100,0],p:{len:L,width:L,height:L}};},x={pos:[0,0,0]};
 const old=d=>C.gunHitChance({pos:[0,0,0],p:{acc:C.GUN_ACCURACY.reference.acc,fireControl:true},aim:1},round([0,d,0]),d,3000,1);
 for(const d of [500,1500,2900])assert.equal(C.pointDefenseHitChance(x,round([0,d,0]),d,C.MISSILE_FLIGHT.pdRange),old(d),`${d} m: as over the 3 km reach`);
 const far=C.pointDefenseHitChance(x,round([0,15000,0]),15000,C.MISSILE_FLIGHT.pdRange);assert.ok(far>0&&far<old(1500),'15 km: some chance, less than near in: '+far);
 assert.equal(C.pointDefenseHitChance(x,round([0,20001,0]),20001,C.MISSILE_FLIGHT.pdRange),0,'nothing beyond 20 km');
});

test('#151 stowFoeExpected: an enemy present or arriving counts; one sunk, out of action, gone or on our side does not',()=>{
 const u=(team,o={})=>({team,pos:[0,0,0],...o});
 assert.equal(C.stowFoeExpected([u(0),u(1)],0),true,'an enemy present');
 assert.equal(C.stowFoeExpected([u(0),u(1,{absent:true,warp:{t:0,at:3}})],0),true,'an enemy still in hyperspace, due to arrive');
 assert.equal(C.stowFoeExpected([u(0),u(1,{absent:true})],0),false,'absent with no arrival ahead (gone)');
 assert.equal(C.stowFoeExpected([u(0),u(1,{dead:true,warp:{t:0,at:3}})],0),false,'sunk');
 assert.equal(C.stowFoeExpected([u(0),u(1,{out:'撃沈'})],0),false,'out of action');
 assert.equal(C.stowFoeExpected([u(0),u(0,{absent:true,warp:{t:0,at:3}})],0),false,'only our own');
 assert.equal(C.stowFoeExpected([],0),false);assert.equal(C.stowFoeExpected(null,0),false);
});

test('#151 the trial keeps the flown ship deployed while the enemy is on its way out of hyperspace',()=>{
 const line=app.split('\n').find(l=>l.startsWith('function trialStowUpdate('));assert.ok(line);
 let shooting=false;const calls=[],ctx=vm.createContext({C:{SHIELD_STOW:C.SHIELD_STOW,shieldStowUpdate:(u,det)=>{calls.push(det);return !det;},stowFoeExpected:C.stowFoeExpected},trial:null,trialSystemsUnit:()=>null,trialShooting:()=>shooting/* 2026-12-22 #184: the trigger pulled is a fight too; not here, but for the last line */});
 vm.runInContext(line,ctx);const me={team:0,manual:true},foe={team:1,absent:true,warp:{t:0,at:3}};
 ctx.trial={targets:[],battle:{b:{units:[me,foe]},me}};vm.runInContext('trialStowUpdate({id:"me"})',ctx);assert.deepEqual(calls,[true],'arriving: detected');
 foe.warp=null;foe.absent=true;vm.runInContext('trialStowUpdate({id:"me"})',ctx);assert.deepEqual(calls,[true,false],'gone: not');
 ctx.trial.battle.result='win';foe.absent=false;vm.runInContext('trialStowUpdate({id:"me"})',ctx);assert.deepEqual(calls,[true,false,false],'battle over: not (as before)');
 ctx.trial={targets:[{ally:false,dead:false}],battle:null};vm.runInContext('trialStowUpdate({id:"me"})',ctx);assert.deepEqual(calls,[true,false,false,true],'no battle: the targets decide, as before');
 ctx.trial={targets:[],battle:null};vm.runInContext('trialStowUpdate({id:"me"})',ctx);shooting=true;vm.runInContext('trialStowUpdate({id:"me"})',ctx);assert.deepEqual(calls.slice(4),[false,true],'2026-12-22 #184: alone, the trigger pulled brings the holding force (and an automatic shield) on');
 // 2026-12-30 (user「星に来たら自動で停止力をオンにしないで」): the practice targets alone do not; one chosen, or a shot, does
 shooting=false;const tg={team:1,trialStatic:true};calls.length=0;ctx.trial={t:5,targets:[{ally:false,dead:false,unit:tg}],battle:{b:{units:[me,tg]},me}};const go=()=>vm.runInContext('trialStowUpdate({id:"me"})',ctx);go();ctx.trial.gunMode='enemy';ctx.trial.gunTarget={};go();ctx.trial.gunMode='free';go();ctx.trial.fire=true;go();ctx.trial.fire=false;ctx.trial.t=20;go();ctx.trial.t=500;go();foe.absent=false;ctx.trial.battle.b.units.push(foe);go();assert.deepEqual(calls,[false,true,false,true,true,false,true]);
 ctx.trial.battle.b.units=[me,tg];go();ctx.trial.battle.b.units.push({team:0});go();assert.deepEqual(calls.slice(7),[false,true],'with an escort at its side, whose force is on in a battle');
});

// Physics review of the first version (2026-12-18): with the reach at 20 km, an even share of the output over every target in reach
// starved the near ones: a round at 1.5 km beside nine at 15 km (each about a hundredth as likely to be hit) got a tenth of what it had.
// The output is now shared by the chance of hitting each (Core.pdHitShares), in the fleet battle and on the strategic map.
test('#152 pdHitShares: shares follow the chance of hitting, and sum to one',()=>{
 assert.deepEqual(Array.from(C.pdHitShares([3,1])),[.75,.25]);assert.deepEqual(Array.from(C.pdHitShares([0,0])),[.5,.5],'no chance anywhere: evenly');
 assert.deepEqual(Array.from(C.pdHitShares([])),[]);assert.deepEqual(Array.from(C.pdHitShares([2,NaN,-1])),[1,0,0]);
});
test('#152 strategic map: far rounds in the wider reach take little from a near one',()=>{
 const copy=v=>JSON.parse(JSON.stringify(v)),ship=C.newShip({L:500,W:300,H:160,plan:'rect',sec:'rect'},'PD');ship.parts=[{id:1,k:'gen',d:100,c:[250,80,0]},{id:3,k:'fuel',d:40,c:[100,80,0]},{id:4,k:'pump',d:21,c:[250,80,-75]}];
 ship.fits=[{id:2,k:'pd',p:[250,160,0],a:2,ped:0,base:0,low:0,float:false}];ship.nextId=6;require('./helpers/store-gas.cjs').loadGas(C,ship,64000);const pd=C.fleetProfile(C.computeStats(ship),ship.name,ship);
 const tick=rounds=>{const w=R.createWorld({region:'kuat',seed:3,sensors:false,designs:[{key:'own',name:'Own',p:copy(pd),info:{capital:false,sensor:1}},{key:'enemy',name:'Enemy',p:copy(pd),info:{capital:false,sensor:1}}],sides:[{faction:'rebel',ai:false},{faction:'empire',ai:false}],fleets:[[{design:'own',air:[],ground:[],troops:0}],[{design:'enemy',air:[],ground:[],troops:0}]]});
  const [u,e]=[...w.units.values()],sys=u.sys;for(const g of w.groups.values()){g.sys=sys;g.inbound=null;g.order={type:'hold'};}
  for(const x of [u,e])Object.assign(x,{sys,pos:x===u?[0,0,0]:[40000,0,0],yaw:x===u?0:Math.PI,velocity:[0,0,0],warp:null,jump:null,order:{type:'hold',fire:true,power:'balanced',aim:'auto',volley:'stream'}});e.manual=true;
  const ms=rounds.map((pos,k)=>({id:'m'+k,sys,side:1,from:e.id,target:u.id,vel:[-220,0,0],s:220,life:45,n:1,pos}));w.missiles.push(...ms);
  const given=new Map(),draw=C.pointDefenseRoundHits,fund=C.fundAutomaticPointDefense;C.pointDefenseRoundHits=(m,x,r)=>{given.set(m.id,(given.get(m.id)||0)+x);return draw(m,x,r);};C.fundAutomaticPointDefense=(x,pt,dt,st,sh)=>x===u?1:fund(x,pt,dt,st,sh);
  try{R.tick(w,.25);}finally{C.pointDefenseRoundHits=draw;C.fundAutomaticPointDefense=fund;}return ms.map(m=>given.get(m.id)||0);};
 const [alone]=tick([[1500,0,0]]),crowd=tick([[1500,0,0],...Array.from({length:9},(_,i)=>[15000,0,(i-4.5)*300])]);
 assert.ok(alone>0);assert.ok(crowd[0]>=alone*.9,`the near round keeps at least 90 %: ${crowd[0]} of ${alone}`);
 assert.ok(crowd.slice(1).every(v=>v>0&&v<crowd[0]/50),'each far round is engaged, with far less: '+crowd.slice(1,3).join(', '));
});
// 2026-12-22 #169 (expectation changed; user「速度と同じ比率で縮める（推奨）」, then「さらに 1/10（推奨）」; physics review): the point defence's bolts fly at the battle's own scale in the
// hit chance too, as they do in the trial: the R24 sheet's 180 km/s × 20/299.8 × 1/10 = 1.2 km/s. Was: the sheet's 180 km/s, so that a dodge 2.7 s before no longer counted at 12 km.
test('#152 the point defence leads a dodging craft by its own bolt\'s flight at the battle\'s scale',()=>{
 const at=(d,ago)=>({pos:[0,d,0],velocity:[0,0,0],p:{len:12,width:10,height:4},_trackT:10,_track:[{t:0,pos:[0,d,0],vel:[300,0,0]},{t:10-ago,pos:[0,d,0],vel:[0,0,0]}]});
 const mount={pos:[0,0,0],p:{acc:C.GUN_ACCURACY.reference.acc,fireControl:true},aim:1},mps=180000*20/299.792458*.1,by=(t,d,v)=>C.gunHitChance(mount,t,d,C.MISSILE_FLIGHT.pdRange,1,3000,v);
 const t=at(3000,1),now=C.pointDefenseHitChance({pos:[0,0,0]},t,3000,C.MISSILE_FLIGHT.pdRange);assert.ok(now>0);assert.ok(Math.abs(now/by(t,3000,mps)-1)<1e-6,`the bolt flies at ${mps} m/s: ${now} vs ${by(t,3000,mps)}`);
 assert.ok(now<by(t,3000,180000),'a dodge 1 s before counts at 3 km (2.5 s of flight); the sheet\'s 180 km/s bolt would not see it');
 const old=at(3000,5);assert.ok(C.pointDefenseHitChance({pos:[0,0,0]},old,3000,C.MISSILE_FLIGHT.pdRange)>now,'a dodge 5 s before is over');
});

// Fleet battle, the craft path (fleetCraftCasualties; physics review of #152, round 2): one craft 1.5 km off the mount and K craft 15 km off it,
// and a craft of the ship's own side 300 m off the line to the near one. With the output shared evenly (1/engaged) over the 20 km reach, nine
// far craft cut the near one's share to a tenth; shared by the chance of hitting, it keeps most of it, and the strays on the wingman follow it.
const zeros=()=>Array(6).fill(0),grid=(P,Dw,mods)=>({P,Pgen:P,fixed:0,cooling:0,De:0,Ds:0,Dw,domains:[{id:'main',P,sources:[{moduleIndex:0,P}],modules:mods}]}),
 still=massKg=>({version:C.PROPULSION_MODEL_VERSION,inputModelVersion:C.ENGINE_INPUT_MODEL_VERSION,conversionModelVersion:C.ENGINE_CONVERSION_MODEL_VERSION,massKg,conversionMassKg:massKg,engines:[],ratedThrustN:0,ratedAccelMps2:0,accelerationLimitMps2:0,structuralAccelerationLimitMps2:0,inertialFactor:1});
function pdShipProfile(){const P=C.TT*1000,modules=[{k:'reactor',part:1,port:'p1',domain:'main',size:1,share:1},{k:'weapon',fit:2,port:'f2',domain:'main',size:1,share:1,at:.5,pd:true,weaponPowerW:25*C.TT,powerConnected:true}];
 return {profileVersion:C.FLEET_PROFILE_VERSION,name:'Point-defence fixture',len:2000,width:200,height:200,mass:1e9,hp:1e9,acc:1,D:0,shieldBuffer:0,reserve:0,crewNeed:0,crewMax:0,autoCrew:0,maxSpeed:0,turnRate:0,wCap:1000,aa:6,aaArcs:Array(6).fill(6),aaCh:4,gunArcs:zeros(),ionArcs:zeros(),gunBands:{long:zeros(),mid:zeros(),close:zeros()},msl:0,imsl:0,slots:0,launch:0,modules,
  grid:{...grid(P,C.TT*100,[0,1]),powerPaths:[{from:'p1',to:'f2',cap:P,ok:true}]},propulsion:still(1e12)};}
function craftProfile(){return {profileVersion:C.FLEET_PROFILE_VERSION,name:'Unarmed stationary craft',cls:{craft:true},hp:1e6,len:5,width:4,height:2,crewNeed:0,crewMax:0,crewCapacity:0,D:0,wCap:0,maxSpeed:0,turnRate:0,gunArcs:zeros(),ionArcs:zeros(),gunBands:{long:zeros(),mid:zeros(),close:zeros()},
 modules:[{k:'reactor',part:1,port:'p1',domain:'main',share:1,size:1}],grid:grid(1e9,0,[0]),propulsion:still(1000)};}
function craftStep(K){
 const u=C.fleetUnit('defender','own',pdShipProfile(),0);u.pos=[0,0,0];u.yaw=0;u.order.fire=false;C.setAutomaticPointDefense(u,true);
 const craft=[[1500,0,0],...Array.from({length:K},(_,i)=>[0,15000,(i-K/2)*300])].map((p,i)=>{const c=C.fleetUnit('c'+i,'enemy',craftProfile(),1);Object.assign(c,{pos:p,yaw:0});c.order.fire=false;return c;});
 const wing=C.fleetUnit('wing','own',craftProfile(),0);Object.assign(wing,{pos:[750,300,0],yaw:0});wing.order.fire=false;
 const b=C.fleetBattle([u,...craft,wing],true);b.seed=1;C.fleetTick(b,.25,{collide:false});const took=c=>c.shieldLedger?.incomingJ||0;
 return {near:took(craft[0]),far:K?took(craft[1]):0,stray:u.pdStray||0};
}
test('#152 fleet battle: far craft in the wider reach take little of the output from a near one',()=>{
 const alone=craftStep(0);assert.ok(alone.near>0&&alone.stray>0,'the near craft is fired on, and the wingman by its line takes strays');
 for(const K of [1,4,9]){const r=craftStep(K);
  assert.ok(r.near>=.75*alone.near,`K=${K}: the near craft keeps most of what it took alone (${(r.near/alone.near).toFixed(3)}; an even share would leave 1/${K+1})`);
  assert.ok(r.far>0&&r.far<r.near/50,`K=${K}: each far craft is fired on, for little`);
  assert.ok(Math.abs(r.stray/alone.stray-r.near/alone.near)<.02,`K=${K}: the strays follow the share fired down the near craft's line`);}
});
