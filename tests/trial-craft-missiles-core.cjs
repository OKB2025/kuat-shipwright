// 2026-12-05 M-6 (user「古い判定、誤った判定を全て作り直して」; docs/judgment-audit-2026-12-04.md): in the trial a craft the player flew launched its
// missiles into the trial's own flight (TRIAL_MSL: a 40°/s turn, and sure to down a craft it came near), even in a battle. Locked on a unit of the
// battle, it now puts them into the battle (Core.fleetAirRelease, as the fleet's craft do): guided, met by point defence, striking only what their
// path meets. Drones and the drawn craft of an air group (not units of the battle) keep the trial's flight. Run on app.js's trialMissiles.
// 2026-12-23: the bundled Munificent stands for the discarded CR-90 (user 2026-12-05「作例は再生成しない。全て空にする」); whether a launcher lets its
// rounds go one by one is asked of its own station in the profile (trialStoreLauncher), so the vessel here has one (user 2026-12-22「小型機扱いは無くす」).
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict'),{test}=require('node:test');
const root=path.resolve(process.env.KS_TEST_ROOT||path.join(__dirname,'..')),app=fs.readFileSync(path.join(root,'js/app.js'),'utf8');
const core=vm.createContext({console:{log(){},warn(){},error(){}}});for(const f of ['data/reference.js','data/imperial2.js','data/fleet.js','js/core.js'])vm.runInContext(fs.readFileSync(path.join(root,f),'utf8'),core,{filename:f});
const {C,F}=vm.runInContext('({C:Core,F:YardFleetData})',core),plain=x=>JSON.parse(JSON.stringify(x));
const line=start=>{const l=app.split('\n').find(x=>x.startsWith(start));assert.ok(l,start);return l;};
const cut=name=>{const i=app.indexOf('function '+name+'(');assert.ok(i>=0,name);const j=app.indexOf('\nfunction ',i+1);return app.slice(i,j);};
const I=[1,0,0,0,1,0,0,0,1];
function run(lock,battle){
 const cx=vm.createContext({C,Math,trial:null,sndAt(){},toast(){},spaceSync(){},trialLauncherPowered:()=>true,spaceAmmo:()=>true,trialMissileCells:()=>[],trialLauncherModule:()=>null,trialBattleMissiles(){throw new Error('the ship path');},trialAimPart:()=>null,trialRot:(v)=>v});
 vm.runInContext(line('const tv=')+'\n'+line('const trialApply=')+'\n'+line('const TRIAL_MSL=')+'\n'+line('const TRIAL_STORES=')+'\n'+line('function trialStoreLauncher(')+'\n'+cut('trialMissiles')+'\nthis.f={trialMissiles};',cx);
 const launcher={id:1,kind:'cmsl',ion:false,tt:1,range:10000,axis:[1,0,0],origin:[0,0,0],salvo:1,cycle:1,reload:0,queue:0,next:0,ammo:2,ammo0:2};
 cx.trial={battle,p:{cls:{craft:true},stations:[{fit:'cmsl',mount:'tube',count:1,ids:['f1']}]},launchers:[launcher],missiles:[],fx:[],gun:{missiles:0},mslOrder:true,mslAim:'auto',R:I,P:[0,0,0],V:[0,0,0],asset:{geometry:{center:[0,0,0]}},aim:null};
 cx.f.trialMissiles(.1,lock);return cx.trial;}
function battle(){
 const cp={...plain(F.designs.munificent.p),cls:{craft:true}},me=C.fleetUnit('me','munificent',cp,0),t=C.fleetUnit('t','munificent',plain(F.designs.munificent.p),1);me.pos=[0,0,0];t.pos=[3000,0,0];t.yaw=Math.PI;me.manual=true;
 const b=C.fleetBattle([me,t],true);b.seed=3;return {B:{b,me,O:[0,0,0],E:I},me,t};}

test('locked on a unit of the battle, a flown craft\'s missile goes into the battle\'s rounds, not the trial\'s flight',()=>{
 const {B,me,t}=battle(),tr=run({alive:true,unit:t,pos:[3000,0,0]},B);
 assert.equal(tr.missiles.length,0,'nothing in the trial\'s own flight');assert.equal(B.b.missiles.length,1,'one round in the battle');
 const m=B.b.missiles[0];assert.equal(m.from,'me');assert.equal(m.target,'t');assert.equal(m.kind,'cmsl');assert.equal(m.n,1);assert.equal(tr.gun.missiles,1);
});
test('a drone (not a unit of the battle) keeps the trial\'s flight',()=>{
 const {B}=battle(),tr=run({alive:true,pos:[3000,0,0],vel:[0,0,0],kind:'drone'},B);assert.equal(tr.missiles.length,1);assert.equal((B.b.missiles||[]).length,0);
});
test('without a battle (the drone range) the trial\'s flight as before',()=>{
 const tr=run({alive:true,pos:[3000,0,0],vel:[0,0,0],kind:'drone'},null);assert.equal(tr.missiles.length,1);
});
test('the round flies in the battle and strikes its target when it arrives',()=>{
 const {B,me,t}=battle();run({alive:true,unit:t,pos:[3000,0,0]},B);t.order={...t.order,type:'hold',fire:false,autoPointDefense:false};me.order={...me.order,type:'hold',fire:false};
 for(let s=0;s<8&&B.b.missiles.length;s+=.25)C.fleetTick(B.b,.25,{boltGuns:new Set(['me'])});
 assert.equal(B.b.missiles.length,0,'gone');assert.ok((B.b.missileLog?.hit||0)>0,'it struck: '+JSON.stringify(B.b.missileLog));
});
// regression review 2026-12-05: the lock was taken as a unit of the battle while it was not dead; a unit gone from the field (in hyperspace,
// docked: absent, warp, docked) is no target of the battle's rounds. Its missile keeps the trial's flight. Before the fix, this test fails.
test('locked on a unit gone from the field (absent, in hyperspace or docked), the missile keeps the trial\'s flight',()=>{
 for(const flag of ['absent','warp','docked']){const {B,t}=battle();t[flag]=true;const tr=run({alive:true,unit:t,pos:[3000,0,0],vel:[0,0,0]},B);
  assert.equal((B.b.missiles||[]).length,0,flag+': no round in the battle');assert.equal(tr.missiles.length,1,flag+': the trial\'s flight');}
});
