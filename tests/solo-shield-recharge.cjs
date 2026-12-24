// 2026-11-19 fixture and expectations changed, for two decided reworks of the ships' fields (docs/damage-penetration.md):
// - fixture len 100 -> 1000: user decision 2026-11-18 (7th)「小型艦は航空機のシールド低下曲線に併せてシールドを弱くして」made one
//   size curve, C.fieldScale (1e-6 at 20 m up to 1 at 1,000 m), applied to the field, its reserve and its rate in battle. At
//   100 m the fixture's 200 TT field would be about 0.06 TT; at 1,000 m the scale is exactly 1, so the field this file was
//   written around is unchanged and nothing below has to carry the curve.
// (2026-12-05 phase B: SHIELD_MODEL.returnK is removed; the lines below describe the mechanism of 2026-11-18, kept as history.)
// - stored gain, decay and reserve spending per unit of the design rate D are times C.SHIELD_MODEL.returnK (RK): user decision
//   2026-11-18 (2nd)「艦艇類はシールドの戻りをもっと増やして」, "同じ電力での回復を 3 倍（returnK）", later 6.5 (3rd section). In
//   shieldRechargeStep the field's rate is D*fieldScale*returnK for ships, for the gain and the decay alike, so every
//   expectation written as D or as paid joules is now that times RK; the one-third top-up deficits are D*RK*dt/3 so they
//   remain one third of a fully paid step. Test 2 reads the field against the design field because the hit's wear
//   (SHIELD_MODEL.wear, same 3rd section) lowers u.shieldMax.
// The power-ledger checks (paid watts, fuel, heat, the return of idle power to navigation) are unchanged.
// 2026-11-24 fixture changed again, for the same reason as the length above (user「シールドはヴェネターとXウイングをつなぐ曲線で決まるはずだ」):
// C.fieldScale now reads the volume of the unit's shield generators on one curve for ships and craft (C.SHIELD_CURVE: 1 at the Venator's
// 61,561 m3 generator), whatever the hull length. The fixture's generator module was 1 m3 (scale 1.8e-5, a 200 TT field of 0.004 TT); it is
// now the Venator generator's volume, where the scale is exactly 1, so the field this file was written around is unchanged.
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict'),{test}=require('node:test');
const root=path.resolve(process.env.KS_TEST_ROOT||path.join(__dirname,'..')),cx=vm.createContext({console,Math});
for(const f of ['data/reference.js','data/imperial2.js','data/fleet.js','js/core.js'])vm.runInContext(fs.readFileSync(path.join(root,f),'utf8'),cx,{filename:f});
const C=vm.runInContext('Core',cx),TT=C.TT,run=s=>vm.runInContext(s,cx),near=(a,b,label='value')=>assert.ok(Number.isFinite(a)&&Math.abs(a-b)<=Math.max(1,Math.abs(a),Math.abs(b))*1e-10,`${label}: ${a} != ${b}`);C.HEAT.qAllowJPerKg=1e25;
run('const C=Core,TT_J=C.TT,trial={},toast=()=>{};');
const app=fs.readFileSync(path.join(root,'js/app.js'),'utf8');
for(const name of ['trialSystemsUnit','trialPropulsionMotion','trialMainOutput','trialPowerStep']){const start=app.indexOf('function '+name+'('),end=app.indexOf('\n}',start)+2;assert.ok(start>=0&&end>start);run(app.slice(start,end));}
function fixture(battle=false){
 const module=(k,part)=>({k,part,port:'p'+part,domain:'main',size:1,share:1,at:.5,powerConnected:true}),modules=[module('reactor',1),module('engine',2),{...module('shield',3),size:C.SHIELD_CURVE.fullGenV/* 2026-11-24 fixture changed, see the head of this file */},module('other',4)],P=100*TT;
 const engine={id:2,machineryId:2,moduleIndex:1,powerNode:'p2',heatNode:'p2',domain:'main',ratedInputW:P,wattsPerNewton:2e9,ratedThrustN:P/2e9,driveProfileId:'standard',effectiveMachineryVolumeM3:1,machineryVolumeM3:1,direction:[1,0,0],pathCapacityW:P,valid:true,available:true,connected:true,outletAvailable:true};
 const src=(k,id,m)=>({k,id,n:id,g:'high',sh:1,st:1e40,m,pc:[],sec:-1,sw:-1,gen:-1});
 const p={profileVersion:C.FLEET_PROFILE_VERSION,name:'Actual solo shield regeneration',hp:1e12,len:1000/* 2026-11-19 fixture changed, see the head of this file */,width:40,height:20,D:20*C.K.deflect,shieldBuffer:200*C.K.deflect,reserve:0,wCap:0,crewNeed:0,crewMax:0,maxSpeed:1000,turnRate:.1,gunArcs:Array(6).fill(0),ionArcs:Array(6).fill(0),modules,energyModel:{version:0},propulsion:{version:1,engines:[engine],massKg:1e9,ratedThrustN:engine.ratedThrustN,ratedAccelMps2:engine.ratedThrustN/1e9,accelerationLimitMps2:1e20},grid:{P,Pgen:P,fixed:5*TT,cooling:0,De:P,Ds:20*TT,Dw:0,domains:[{id:'main',P,sources:[{moduleIndex:0,P}],modules:[0,1,2,3]}],fixedLoads:[{id:'p4',port:'p4',domain:'main',weight:5*TT}],powerPaths:[{from:'p1',to:'p2',cap:P,ok:true},{from:'p1',to:'p3',cap:20*TT,ok:true},{from:'p1',to:'p4',cap:5*TT,ok:true}]},heat:{v:3,mode:'strict',src:[src('reactor','p1',[0]),src('engine','p2',[1]),src('shield','p3',[2]),src('hotel','p4',[3])],dis:[],ln:[]},fuel:{version:1,capacityKnown:true,capacityJ:1e40,specificEnergyJPerKg:C.fuelSpecificEnergyJPerKg()}};
 const u=C.fleetUnit('solo-shield-test','solo-shield',p);C.heatInit(u);cx.fixtureP=p;cx.fixtureUnit=u;cx.fixtureBattle=battle;
 run('Object.assign(trial,{p:fixtureP,battle:fixtureBattle?{me:fixtureUnit}:null,systemsUnit:fixtureBattle?null:fixtureUnit,energy:{E:0,cap:0},thrustWant:1,mainThrustShare:1,t:0});trial.systemsUnit&&(trial.systemsUnit._profile=fixtureP);');
 return u;
}
function tick(dt=.1){cx.step=dt;run('trialPowerStep(step,0);trial.t+=step;');}
/* 2026-12-05 parts consolidation phase B (P-10): SHIELD_MODEL.returnK (the 6.5x cap on the return, unused by these tests since the 2026-11-29 redesign) is removed */
// The most the generators hold a step dt after a hit of E TT that the field took whole: the design field less the wear, plus what came back in the step.
const wornMax=(u,E,dt)=>u.p.shieldBuffer-C.SHIELD_MODEL.wear*E+u.p.shieldBuffer*dt/C.SHIELD_MODEL.wearRecoverS;
const ctx={time:1,damage:1,rand:()=>1,ev(){},out(){},sunk(){},hit(){}};

// 2026-11-29 tests replaced (shield redesign, docs/shield-redesign-spec-2026-11-29.md; user「通常兵装優先時の散逸/回復が2390W」「シールド回復の時は一度シールドを
// 消してから10秒かけて再充填する」): a field no longer recharges from paid power in battle or in solo flight. The eight cases written for the paid recharge
// (the paid joules × returnK, the headroom trim, decay, battery top-up, under-fire generation) checked a mechanism that is gone; they are replaced by the
// cases below, on the same fixture and the same solo power step (trialPowerStep): the field stays after a hit and the power goes to navigation; a refill
// ordered in solo flight is paid once, fills the field and hands the power back; a battle-owned pilot is advanced by its battle only; an unfunded refill fills nothing.
test('after a solo hit the field stays where it is, and the plant goes on to navigation',()=>{
 const u=fixture();u.order={...u.order,shield:'hold'};tick();near(u.pw.sh,0);near(u.propulsion.actualInputW/TT,95);const healthyInput=u.propulsion.actualInputW;
 C.shieldReceive(u,{energy:u.shieldMax*.3/(1-C.SHIELD_MODEL.deflectMax)/C.SHIELD_MODEL.debit});near(u.shield/u.shieldMax,.7);const damaged=u.shield;
 for(let i=0;i<50;i++)tick();near(u.shield,damaged+u.shieldMax*C.SHIELD_FIELD.dissipationPerJ*5,1e-9);near(u.pw.sh,0);near(u.propulsion.actualInputW,healthyInput);assert.equal(u.pw.activeCombatPower,false);
});
test('a solo refill drops the field, is paid once from what the engines leave, fills it and hands the power back',()=>{
 const u=fixture();C.shieldReceive(u,{energy:u.shieldMax*.3/(1-C.SHIELD_MODEL.deflectMax)/C.SHIELD_MODEL.debit});/* 2026-12-22 #185 (user「シールド収納、展開ボタンがあるので再展開ボタンは要らない」): started here as the automatic rule does; the order to refill is gone */assert.equal(C.shieldRefillStart(u,null),true);tick();assert.ok(u.shieldRefill,'it runs');near(u.shield,0);
 cx.thrust=0;run('trial.thrustWant=thrust;');let paidJ=0,sourceJ=0,steps=0;const fuel0=C.shipFuelState(u).generatedElectricalJ;
 while(u.shieldRefill&&steps++<400){tick();paidJ+=u.pw.sh*.1;sourceJ+=u.propulsion.power.draw*.1;}
 assert.ok(steps<400);near(u.shield,u.shieldMax);near(paidJ,u.shieldMax*TT,1e-6,'the field is the joules paid into it');assert.ok(C.shipFuelState(u).generatedElectricalJ-fuel0>=sourceJ*(1-1e-9),'the source generation is the fuel');
 tick();near(u.pw.sh,0);assert.equal(u.pw.activeCombatPower,false);
});
test('a battle-owned pilot is advanced by its battle only',()=>{
 const u=fixture(true);C.shieldReceive(u,{energy:u.shieldMax*.3/(1-C.SHIELD_MODEL.deflectMax)/C.SHIELD_MODEL.debit});const before=u.shield;tick();near(u.shield,before,'the trial step leaves the battle-owned field');
 u.order={...u.order,shield:'hold'};C.combatResolve(ctx,u,C.combatIncoming(),.1,C.fleetSystems(u));near(u.shield,before+u.shieldMax*C.SHIELD_FIELD.dissipationPerJ*.1,1e-9,'the battle advances it once, by its dissipation');
});
test('an unfunded solo refill fills nothing and burns no fuel',()=>{
 const u=fixture();C.shieldRefillStart(u,null);u.mods[0]=0;const fuel=C.shipFuelState(u).generatedElectricalJ;tick();near(u.pw.sh,0);near(u.shield,0);near(C.shipFuelState(u).generatedElectricalJ,fuel);assert.ok(u.out);
});
