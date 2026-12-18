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
 const calls=[],ctx=vm.createContext({C:{shieldStowUpdate:(u,det)=>{calls.push(det);return !det;},stowFoeExpected:C.stowFoeExpected},trial:null,trialSystemsUnit:()=>null});
 vm.runInContext(line,ctx);const me={team:0,manual:true},foe={team:1,absent:true,warp:{t:0,at:3}};
 ctx.trial={targets:[],battle:{b:{units:[me,foe]},me}};vm.runInContext('trialStowUpdate({id:"me"})',ctx);assert.deepEqual(calls,[true],'arriving: detected');
 foe.warp=null;foe.absent=true;vm.runInContext('trialStowUpdate({id:"me"})',ctx);assert.deepEqual(calls,[true,false],'gone: not');
 ctx.trial.battle.result='win';foe.absent=false;vm.runInContext('trialStowUpdate({id:"me"})',ctx);assert.deepEqual(calls,[true,false,false],'battle over: not (as before)');
 ctx.trial={targets:[{ally:false,dead:false}],battle:null};vm.runInContext('trialStowUpdate({id:"me"})',ctx);assert.deepEqual(calls,[true,false,false,true],'no battle: the targets decide, as before');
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
test('#152 the point defence leads a dodging craft by its R24 bolt\'s flight, not the old 4.5 km/s',()=>{
 const t={pos:[0,12000,0],velocity:[0,0,0],p:{len:12,width:10,height:4},_trackT:10,_track:[{t:0,pos:[0,12000,0],vel:[300,0,0]},{t:9.9,pos:[0,12000,0],vel:[0,0,0]}]};
 const now=C.pointDefenseHitChance({pos:[0,0,0]},t,12000,C.MISSILE_FLIGHT.pdRange),slow=C.gunHitChance({pos:[0,0,0],p:{acc:C.GUN_ACCURACY.reference.acc,fireControl:true},aim:1},t,12000,C.MISSILE_FLIGHT.pdRange,1,3000,C.GUN_BOLT_MPS);
 assert.ok(now>slow,`a dodge 2.7 s before (seen by a 4.5 km/s bolt's time of flight) no longer counts at 12 km: ${now} > ${slow}`);
});
