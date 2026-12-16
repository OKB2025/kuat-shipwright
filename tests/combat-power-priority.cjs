const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict'),{test}=require('node:test');
const root=path.resolve(process.env.KS_TEST_ROOT||path.join(__dirname,'..')),cx=vm.createContext({console});
for(const file of ['data/reference.js','data/imperial2.js','data/fleet.js','js/core.js'])vm.runInContext(fs.readFileSync(path.join(root,file),'utf8'),cx,{filename:file});
const C=vm.runInContext('Core',cx);C.HEAT.qAllowJPerKg=1e20; // Observe allocation without an unrelated one-second thermal shutdown.
const TT=C.TT,near=(a,b,label='value')=>assert.ok(Number.isFinite(a)&&Math.abs(a-b)<=Math.max(1,Math.abs(a),Math.abs(b))*1e-10,`${label}: ${a} != ${b}`);
function unit({efficiency=1,cap=100*TT,surface=false}={}){
 const module=(k,part)=>({k,part,port:'p'+part,domain:'main',size:1,share:1,at:.5,powerConnected:true});
 const modules=[module('reactor',1),module('engine',2),module('shield',3),module('weapon',4),module('other',5),module('dissipator',6)];
 const powerPaths=[{from:'p1',to:'bus',cap,efficiency,ok:true},...modules.slice(1).map(m=>({from:'bus',to:m.port,cap:100*TT,ok:true}))];
 const engine={id:2,machineryId:2,moduleIndex:1,powerNode:'p2',heatNode:'p2',domain:'main',ratedInputW:100*TT,wattsPerNewton:2e9,ratedThrustN:100*TT/2e9,driveProfileId:'standard',effectiveMachineryVolumeM3:1,machineryVolumeM3:1,direction:[1,0,0],pathCapacityW:200*TT,valid:true,available:true,connected:true,outletAvailable:true,integrated:true};
 // 2026-11-19 fixture changed: the stored field and reserve are divided by C.fieldScale for this 100 m hull, so the unit
 // still holds the 300/100 field this priority fixture was written around. User decision 2026-11-18 (7th,
 // docs/damage-penetration.md「シールドは大きさの曲線 1 本」, fieldScale): a hull under 1,000 m keeps only a fraction of the
 // profile's field in battle (1e-6 at 20 m, about 3e-4 at 100 m), and the recharge request is capped by that missing field,
 // so without this the depleted fixture asks 0.088 TT instead of its 30 TT design recharge. No allocation check is changed.
 const FIELD=C.fieldScale({len:100});
 const src=(k,id,m)=>({k,id,n:id,g:'high',sh:1,st:1e30,m,pc:[],sec:-1,sw:-1,gen:-1});
 // 2026-11-12: converter power is reserved for the heat that can reach it (disPowerK × heat). This
 // priority fixture keeps a fixed 5 TT reservation by giving the cooler a 1 TT rating at 5 TT input, so any
 // step with at least 1 TT of heat (the 10 TT services alone) reserves its full 5 TT as before.
 const p={name:'Fixed combat electrical priority',hp:1e9,len:100,width:40,height:20,D:30*C.K.deflect,shieldBuffer:300*C.K.deflect/FIELD,reserve:100*C.K.deflect/FIELD,wCap:1000,crewNeed:0,maxSpeed:100,accel:1,turnRate:.1,gunArcs:Array(6).fill(0),ionArcs:Array(6).fill(0),modules,energyModel:{version:0},propulsion:{version:1,engines:[engine],massKg:1e9,ratedThrustN:engine.ratedThrustN,ratedAccelMps2:engine.ratedThrustN/1e9,accelerationLimitMps2:1e20},grid:{P:100*TT,fixed:15*TT,cooling:5*TT,De:100*TT,Ds:30*TT,Dw:40*TT,domains:[{id:'main',P:100*TT,sources:[{moduleIndex:0,P:100*TT}],modules:modules.map((_,i)=>i)}],trunks:[],fixedLoads:[{id:'p5',port:'p5',domain:'main',weight:10*TT}],coolingLoads:[{id:'p6',port:'p6',domain:'main',weight:5*TT}],powerPaths},heat:{v:1,src:[src('engine','p2',[1]),src('shield','p3',[2]),src('weapon','p4',[3]),src('reactor','p1',[0]),src('hotel','p5',[4])],dis:[{id:'p6',n:'powered cooler',k:'hdis',g:'high',cap:1*TT,power:5*TT,m:5,sec:-1}],ln:[]}};
 if(surface)p.surface={mounts:[{id:4,module:3,power:40*TT,capacity:1000,gun:10,ion:0,boltTT:1,band:'mid',arcs:Array(6).fill(1),muzzle:[0,0,0]}],patches:[],devices:[]};
 const u=C.fleetUnit('priority-test','priority-test',p);u.maneuver=1;u.energy=1000;u.shield=u.shieldMax;u.bank=u.bankMax;C.heatInit(u);if(surface)u.surfaceBanks={4:1000};return u;
}
function allocate(u,want={},mode='propulsion'){
 return C.allocateShipPower(u,C.fleetSystems(u),{throttle:1,shields:30*TT,weapons:40*TT,deferHeat:true,...want},1,mode);
}
function ledger(result){const p=result.propulsion.power;near(p.draw,p.delivered+p.feedLossW,'finite source conservation');assert.ok(p.draw<=p.P+Math.max(1,p.P)*1e-12);near(p.draw,p.sources.reduce((n,s)=>n+s.drawW,0));}

// 2026-11-16 (PR #112, user decision「もう少しシールドの回復速度を落としていい」, answered x0.5): shields recharge at
// C.SHIELD_RECHARGE_K of their design rate and draw that share of their power, so a depleted field takes 30*KS of the
// fixture's 100 and navigation the rest. Expected values below follow KS instead of the former 30 / 15.
// (2026-11-19 note: the 2026-11-18 decision「艦艇類はシールドの戻りをもっと増やして」set KS back to 1, docs/damage-penetration.md
// 2nd section of 2026-11-18; the expectations already follow KS, so they are unchanged.)
// 2026-11-29 expectation changed (shield redesign, docs/shield-redesign-spec-2026-11-29.md; user「通常兵装優先時の散逸/回復が2390W」): a field takes no power in
// battle unless it is being refilled (it regains only its dissipation), so the depleted field of this fixture asks for nothing and its 30 TT go to
// navigation (was SH = 30 × KS of the plant to the shield). The refill itself, which takes what the engines leave, is checked in tests/shield-redesign.cjs.
const KS=C.SHIELD_RECHARGE_K,SH=0,NAV=15+30;
test('all live stored modes use services, real shield recharge, weapons, then navigation at finite reactor output',()=>{
 for(const mode of Object.keys(C.POWER_MODES)){
  const u=unit();u.shield=0;u.energy=0;const r=allocate(u,{},mode);
  near(r.propulsion.power.fixed/TT,10);near(r.propulsion.power.cooling/TT,5);near(r.got.shields/TT,SH);near(r.got.weapons/TT,40);near(r.got.engines/TT,NAV);near(r.propulsion.power.draw/TT,100);
  assert.equal(u.mode,C.FLIGHT_POWER_POLICY.id);assert.equal(u.pw.activeCombatPower,true);near(u.pw.requestedShieldRechargeW/TT,SH);near(u.pw.requestedWeaponChargeW/TT,40);ledger(r);
 }
});
test('full idle shields and weapon stores reserve no power and preserve the uncontested healthy terminal reference',()=>{
 const u=unit(),reference=u.p.maxSpeed,drag=C.massDragRate(u),r=allocate(u);
 near(r.got.shields,0);near(r.got.weapons,0);near(r.got.engines/TT,85);assert.equal(u.pw.activeCombatPower,false);near(u.pw.requestedShieldRechargeW,0);near(u.pw.requestedWeaponChargeW,0);near(u.p.maxSpeed,reference);near(C.massDragRate(u),drag);
 const initial=u.shield;u.shF=0;C.combatResolve({time:1,damage:1,rand:()=>1,ev(){},out(){},sunk(){},hit(){}},u,C.combatIncoming(),1,C.fleetSystems(u));near(u.shield,initial,'idle field retains its actual stored energy');ledger(r);
});
test('shield depletion and actual firing reduce navigation acceleration and equilibrium without retuning reference resistance',()=>{
 const u=unit(),idle=allocate(u),reference=u.p.maxSpeed,drag=C.massDragRate(u),idleAccel=idle.propulsion.actualAccelMps2;
 u.shield=0;const shield=allocate(u,{weapons:0});near(shield.got.engines/TT,85-SH);
 u.shield=u.shieldMax;const firing=allocate(u,{weaponFireW:40*TT});near(firing.got.engines/TT,45);assert.equal(u.pw.activeWeaponFire,true);near(u.pw.requestedWeaponFireW/TT,40);
 assert.ok(firing.propulsion.actualAccelMps2<idleAccel);near(C.propulsionTerminalSpeed(u,C.propulsionMotion(u).acc)/C.propulsionTerminalSpeed(u,idleAccel*C.FLEET_RULES.accelScale),45/85);
 near(u.p.maxSpeed,reference);near(C.massDragRate(u),drag);const recovered=allocate(u);near(recovered.got.engines,idle.got.engines);assert.equal(u.pw.activeCombatPower,false);ledger(shield);ledger(firing);
});
test('only the missing shield and capacitor joules are requested near full, including a depleted shield reserve',()=>{
 // 2026-11-19 expectation changed: the shield asks for what its recharge can use of the missing part. The recharge works with
 // D·fieldScale·returnK (shieldRechargeStep), and the request's cap now divides by the same (it divided by D alone, so the
 // request was too large for a big ship and too small for a small one). The missing 3 and 2 units therefore ask for 3/Q and 2/Q, no more than the generators' rated draw SH (on this 100 m hull Q is small, so the rated draw is what binds).
 /* 2026-12-05 expectation changed (parts consolidation phase B, P-10: the 6.5x cap on the shield return is gone): Q is the field scale alone (was x returnK 6.5); on this hull the rated draw still binds */const Q=C.fieldScale({len:100}),u=unit();u.shield-=3*C.K.deflect;u.energy-=2;let r=allocate(u);near(r.got.shields/TT,Math.min(SH,3/Q));near(r.got.weapons/TT,2);near(r.got.engines/TT,83-Math.min(SH,3/Q));
 u.shield=u.shieldMax;u.energy=1000;u.bank-=2*C.K.deflect;r=allocate(u);near(r.got.shields/TT,Math.min(SH,2/Q));near(r.got.engines/TT,85-Math.min(SH,2/Q));ledger(r);
});
test('throttle cannot displace combat consumers and disabling thrust leaves their finite grants unchanged',()=>{
 for(const throttle of [0,.25,1]){const u=unit();u.shield=0;u.energy=0;const r=allocate(u,{throttle});near(r.got.shields/TT,SH);near(r.got.weapons/TT,40);near(r.got.engines/TT,throttle===0?0:Math.min(NAV,throttle*100))/* the throttle is the share of the plant the engines may take */;ledger(r);}
});
test('shared finite path losses fund services and shields before guns and leave no fictitious propulsion grant',()=>{
 const u=unit({efficiency:.8,cap:100*TT});u.shield=0;u.energy=0;const r=allocate(u);near(r.propulsion.power.fixed/TT,10);near(r.propulsion.power.cooling/TT,5);near(r.got.shields/TT,SH);near(r.got.weapons/TT,Math.min(40,65-SH));near(r.got.engines/TT,Math.max(0,65-SH-40))/* 80 received of 100 sent: services 15, shields, guns, then navigation */;near(r.propulsion.power.feedLossW/TT,20);ledger(r);
});
test('zero grants retain current combat demand for readiness while idle requests do not',()=>{
 const u=unit({cap:15*TT});u.shield=0;u.energy=0;const r=allocate(u,{weaponFireW:40*TT});near(r.got.shields,0);near(r.got.weapons,0);assert.equal(u.pw.activeCombatPower,true);assert.equal(u.pw.activeWeaponFire,true);near(u.pw.requestedShieldRechargeW/TT,SH);near(u.pw.requestedWeaponChargeW/TT,40);ledger(r);
});
test('surface bank room is allocated before navigation and a full surface bank has no standby weapon draw',()=>{
 const u=unit({surface:true});let r=allocate(u);near(r.got.weapons,0);near(r.got.engines/TT,85);
 u.surfaceBanks[4]=999;u.energy=999;r=allocate(u);near(r.got.weapons/TT,1);near(r.got.engines/TT,84);near(C.surfaceManualCharge(u,r.got.weapons,1),1);near(u.surfaceBanks[4],1000);ledger(r);
});
test('accepted combat source draw produces actual heat and fuel use, without creating electrical energy',()=>{
 const u=unit();u.maneuver=0;u.energy=0;u.shield=0;const r=allocate(u,{throttle:0});C.heatAccrue(u,r.got,r.cooling.fixed,1);near(u.ht.actualGeneratedElectricalJ/TT,50+SH);near(u.ht.reactorHeatJ/TT,.04*(50+SH));near(u.ht.e.shield||0,0)/* 2026-11-29 expectation changed (shield redesign): a field not being refilled draws no power, so it makes no running heat (was > 0) */;assert.ok(u.ht.e.weapon>0);const fuel=C.shipFuelState(u);assert.ok(fuel.generatedElectricalJ>0);ledger(r);
});

test('the actual fleet clock pays the same recharge and firing demand as direct control',()=>{
 // 2026-11-15: full heat running (order.heat 'full'). Balanced running, the default, holds this converter-less
 // fixture's weapons to what it can reject; this case is about what the fleet clock pays.
 const u=unit();u.order={...u.order,heat:'full',shield:'hold'/* 2026-11-29 fixture changed: the quiet ship with an emptied field would start the automatic refill (shield redesign), which takes the power this case checks */};C.fleetPowerStep(u,C.fleetSystems(u),null,0,1);near(u.pw.sh,0);near(u.pw.wpn,0);near(u.propulsion.actualInputW/TT,85);
 u.shield=0;u.energy=0;C.fleetPowerStep(u,C.fleetSystems(u),null,0,1);near(u.pw.sh/TT,SH);near(u.pw.wpn/TT,40);near(u.propulsion.actualInputW/TT,NAV);near(u.energy,40);
 C.combatResolve({time:1,damage:1,rand:()=>1,ev(){},out(){},sunk(){},hit(){}},u,C.combatIncoming(),1,C.fleetSystems(u));assert.ok(u.shield<=u.shieldMax*C.SHIELD_FIELD.dissipationPerJ*1.01,'only the dissipation comes back in battle')/* 2026-11-29 expectation changed (shield redesign): no paid generation and no cell reserve refill the field in battle (was: they did, up to 30 + 100) */;
 u.shield=u.shieldMax;u.bank=u.bankMax;u.energy=1000;C.fleetPowerStep(u,C.fleetSystems(u),null,10,1);near(u.pw.wpn/TT,10);near(u.propulsion.actualInputW/TT,75);assert.equal(u.pw.activeWeaponFire,true);near(u.energy,1000);
 C.fleetPowerStep(u,C.fleetSystems(u),null,0,1);near(u.propulsion.actualInputW/TT,85);assert.equal(u.pw.activeCombatPower,false);
});

test('an actual fleet shot from a full bank remains active even when its charger has no input request',()=>{
 const u=unit({surface:true}),target={p:{len:10,width:10},pos:[100,0,0],yaw:0};u.p.grid.Dw=0;
 C.fleetPowerStep(u,C.fleetSystems(u),target,10,1);assert.ok(u.surfaceLastFire.spent>0);near(u.pw.requestedWeaponChargeW,0);near(u.pw.requestedWeaponFireW,u.surfaceLastFire.spent*TT);assert.equal(u.pw.activeWeaponFire,true);assert.equal(u.pw.activeCombatPower,true);
 C.fleetPowerStep(u,C.fleetSystems(u),null,0,1);assert.equal(u.pw.activeWeaponFire,false);assert.equal(u.pw.activeCombatPower,false);
});

test('continuous squad firing remains a real weapon demand with full compatibility banks',()=>{
 const R=vm.runInContext('Rts',cx),key='continuous-priority-test',p=unit().p;p.profileVersion=C.FLEET_PROFILE_VERSION;
 R.CRAFT[key]={name:key,design:true,mass:p.propulsion.massKg/1000,speed:p.maxSpeed,powerProfile:p};
 const s={id:key,craft:key,side:0,pos:[0,0,0],h:[1,0,0],vel:[0,0,0],n:1,ammo:[],ldg:[],weaponDemand:true};
 try{
  // 2026-11-29 expectation changed (user「スロットルを戻さないと航空機のレーザーに電力が動かない」, CRAFT_FLIGHT_POWER_POLICY): a squad feeds its engines before its
  // lasers, so the lasers are paid at throttle 0 (was: at full throttle, the engines taking what the weapons left). At full throttle the engines take the 85.
  // 2026-12-16 expectation changed back (J12-c-0 第2弾, user asked which order for every design:「全部「兵装が先」」): a squad draws in the ships'
  // order, its lasers before its engines, at any throttle: at full throttle the lasers take their 40 and the engines the 45 left (was 0 and 85).
  R.squadPropulsion(s,1,.01);near(s.drive.energy,p.wCap,'compatibility bank starts full');near(s.drive.pw.wpn/TT,40,'full throttle: the lasers are paid first');near(s.drive.propulsion.actualInputW/TT,45,'the engines take what the lasers leave');
  R.squadPropulsion(s,0,.01);near(s.drive.pw.wpn/TT,40,'continuous shots are paid directly');near(s.weaponPowerK,1);near(s.drive.propulsion.actualInputW,0);assert.equal(s.drive.pw.activeWeaponFire,true);
  s.weaponDemand=false;R.squadPropulsion(s,1,.01);near(s.drive.pw.wpn,0);near(s.drive.propulsion.actualInputW/TT,85);assert.equal(s.drive.pw.activeCombatPower,false);
  s.weaponDemand=true;s.drive.p.grid.P=30*TT;s.drive.p.grid.domains[0].P=30*TT;s.drive.p.grid.domains[0].sources[0].P=30*TT;R.squadPropulsion(s,0,.01)/* throttle 0, as above */;near(s.drive.pw.wpn/TT,15);near(s.weaponPowerK,15/40);near(s.drive.propulsion.actualInputW,0);
 }finally{delete R.CRAFT[key];}
});

test('numerically full aggregate and surface banks create no unaccepted charge or persistent combat demand',()=>{
 for(const surface of [false,true]){
  const u=unit({surface});u.energy=1000-1e-10;if(surface)u.surfaceBanks[4]=u.energy;
  let r=allocate(u);near(r.got.weapons,0);near(u.pw.requestedWeaponChargeW,0);assert.equal(u.pw.activeCombatPower,false);near(r.got.engines/TT,85);
  // This deficit exceeds the same existing relative bank epsilon used by the
  // actual surface charger, so it must still request and consume real input.
  u.energy=1000-1e-6;if(surface)u.surfaceBanks[4]=u.energy;r=allocate(u);assert.ok(r.got.weapons>0);assert.ok(u.pw.requestedWeaponChargeW>0);assert.equal(u.pw.activeCombatPower,true);
  if(surface){const before=u.surfaceBanks[4],charged=C.surfaceManualCharge(u,r.got.weapons,1);assert.ok(charged>0);near(u.surfaceBanks[4]-before,charged);}
 }
});
