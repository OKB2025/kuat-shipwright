// 2026-12-04 C-5 (docs/judgment-audit-2026-12-04.md; user「古い判定、誤った判定を全て作り直して」「シールドに限らず全て」): in the trial's
// fleet battle the flown ship's point-defence turrets shoot the enemy craft the trial draws (js/app.js trialPdPick, trialThreatDown:
// each kill takes one craft from the squadron's carrier, u.air). Core fleetTick also took craft from a carrier whose craft attack a
// ship, by that ship's abstract point defence. For the flown ship (opts.boltGuns) both ran, so a pure (not dual-purpose) point defence
// counted each attacking squadron twice (and spent its banks twice). Now the abstract loss is left out for the flown ship; every other
// ship keeps it. The catalogue's point-defence guns (pd, monCalPD) are all dual-purpose, which a flown ship already left out of the
// abstract defence (defenseAA = aa - dualPurpose.aa), so no example ship was counted twice: this guards a pure point defence.
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict'),{test}=require('node:test');
const root=path.resolve(process.env.KS_TEST_ROOT||path.join(__dirname,'..')),cx=vm.createContext({console:{log(){},warn(){},error:console.error}});
for(const file of ['data/reference.js','data/imperial2.js','data/fleet.js','js/core.js'])vm.runInContext(fs.readFileSync(path.join(root,file),'utf8'),cx,{filename:file});
const C=vm.runInContext('Core',cx);
// A pure point-defence battery (the fixture of tests/point-defense-toggle-aircraft.cjs without its dual-purpose share, so a flown
// ship keeps its point defence: a flown ship's dual-purpose guns are the player's) and an attacker with eight craft aloft.
function battery(){
 const zeros=()=>Array(6).fill(0),P=C.TT*1000;
 return {profileVersion:C.FLEET_PROFILE_VERSION,name:'Pure point-defence battery (test fixture)',len:100,width:40,height:30,mass:1e9,hp:1e9,acc:1,D:0,shieldBuffer:0,reserve:0,crewNeed:0,crewMax:0,autoCrew:0,maxSpeed:0,turnRate:0,wCap:1000,aa:6,aaArcs:Array(6).fill(6),aaCh:4,gunArcs:zeros(),ionArcs:zeros(),gunBands:{long:zeros(),mid:zeros(),close:zeros()},msl:0,imsl:0,slots:0,launch:0,
  modules:[{k:'reactor',part:1,port:'p1',domain:'main',size:1,share:1},{k:'weapon',fit:2,port:'f2',domain:'main',size:1,share:1,pd:true,weaponPowerW:25*C.TT,powerConnected:true}],grid:{P,Pgen:P,fixed:0,cooling:0,De:0,Ds:0,Dw:C.TT*100,domains:[{id:'main',P,sources:[{moduleIndex:0,P}],modules:[0,1]}],powerPaths:[{from:'p1',to:'f2',cap:P,ok:true}]},propulsion:{version:C.PROPULSION_MODEL_VERSION,inputModelVersion:C.ENGINE_INPUT_MODEL_VERSION,conversionModelVersion:C.ENGINE_CONVERSION_MODEL_VERSION,massKg:1e12,conversionMassKg:1e12,engines:[],ratedThrustN:0,ratedAccelMps2:0,accelerationLimitMps2:0,structuralAccelerationLimitMps2:0,inertialFactor:1}};
}
function fixture({manual}){
 const p=battery(),q=JSON.parse(JSON.stringify(p));q.aa=0;q.aaArcs=Array(6).fill(0);
 const u=C.fleetUnit('defender','own',p,0),enemy=C.fleetUnit('attacker','enemy',q,1);u.pos=[0,0,0];enemy.pos=[12000,0,0];u.yaw=0;enemy.yaw=Math.PI;u.order.fire=false;C.setAutomaticPointDefense(u,true);
 if(manual)u.manual=true;enemy.air=8;return {u,enemy,battle:C.fleetBattle([u,enemy],true)};
}

test('the flown ship\'s point defence takes no abstract craft in the trial: the trial shoots them itself',()=>{
 const f=fixture({manual:true});C.fleetTick(f.battle,.25,{collide:false,boltGuns:new Set([f.u.id])});
 assert.equal(f.enemy.air,8,'no craft taken by the flown ship\'s abstract point defence');
 assert.equal(f.u.pointDefenseLastFire?.spentTT||0,0,'and its point-defence banks are not spent for them');
});

test('a ship the trial does not fly keeps its abstract point defence against craft',()=>{
 const ai=fixture({manual:false});C.fleetTick(ai.battle,.25,{collide:false,boltGuns:new Set(['someone-else'])});
 assert.ok(ai.enemy.air<8,'an AI ship\'s point defence still takes craft: '+ai.enemy.air);
 // control: the same flown ship without the trial's bolt record (nothing flies its turrets) keeps the abstract loss too
 const flown=fixture({manual:true});C.fleetTick(flown.battle,.25,{collide:false});
 assert.ok(flown.enemy.air<8,'without the trial the flown ship\'s point defence is the abstract one: '+flown.enemy.air);
});
