// 2026-12-05 C-4, rounds (user「古い判定、誤った判定を全て作り直して」; docs/judgment-audit-2026-12-04.md): in the trial a bolt that reached a round
// of the battle in flight took a whole round off by one fixed chance (TRIAL_PD.pKill .5 for point defence, TRIAL_PILOT_HIT.pKill .7 for a
// pilot's guns). It now strikes the round as the fleet's point defence does (app.js trialRoundStruck): POINT_DEFENSE.hit of the bolts it stands
// for are hits, a single round takes them as Core.pointDefenseRoundHits draws them (the first leaves it unguided and coasting, the second
// destroys it), and a packet of several rounds loses that many rounds (the fleet's fraction model). Run on app.js's own functions.
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict'),{test}=require('node:test');
const root=path.resolve(process.env.KS_TEST_ROOT||path.join(__dirname,'..')),app=fs.readFileSync(path.join(root,'js/app.js'),'utf8');
const core=vm.createContext({console:{log(){},warn(){},error(){}}});for(const f of ['data/reference.js','data/imperial2.js','data/fleet.js','js/core.js'])vm.runInContext(fs.readFileSync(path.join(root,f),'utf8'),core,{filename:f});
const C=vm.runInContext('Core',core);
const line=start=>{const l=app.split('\n').find(x=>x.startsWith(start));assert.ok(l,start);return l;};
const cut=name=>{const i=app.indexOf('function '+name+'(');assert.ok(i>=0,name);const j=app.indexOf('\nfunction ',i+1);return app.slice(i,j);};
function make(rand){
 const cx=vm.createContext({C,Math:Object.create(Math,{random:{value:rand}}),trial:null,sndAt(){},sndPick:x=>x});
 vm.runInContext(line('const tv=')+'\n'+line('const TRIAL_PD=')+'\n'+line('const TRIAL_PILOT_HIT=')+'\n'+cut('trialRoundStruck')+'\n'+cut('trialThreatDown')+'\n'+cut('trialPdBoltHit')+'\n'+cut('trialPilotHit')+'\nthis.f={trialRoundStruck,trialPdBoltHit,trialPilotHit};',cx);
 cx.trial={fx:[],gun:{kills:0,hits:0,pdKills:0}};return cx;}
const round=(o={})=>({id:'m1',n:1,range:10000,traveled:2000,s:1500,life:5,...o});
const pseudo=m=>({kind:'missile',pos:[100,0,0],vel:[0,0,0],alive:true,round:m});
const bolt=(q,mult=1)=>({target:q,prev:[0,0,0],pos:[200,0,0],life:1,shotMultiplicity:mult});

test('a point-defence bolt that reaches a single round: the first hit leaves it unguided and coasting, the second destroys it',()=>{
 const cx=make(()=>.5),m=round(),q=pseudo(m);cx.f.trialPdBoltHit(bolt(q,1/C.POINT_DEFENSE.hit));
 assert.equal(m.n,1,'one hit does not destroy it');assert.equal(m.pdDisabled,true);assert.equal(m.unguided,true);assert.ok(m.life>=(m.range-m.traveled)/m.s-1e-9,'it coasts to the end of its reach');assert.equal(q.alive,true);
 cx.f.trialPdBoltHit(bolt(q,1/C.POINT_DEFENSE.hit));assert.equal(m.n,0,'the second destroys it');assert.equal(q.alive,false);assert.equal(cx.trial.gun.pdKills,1);assert.equal(m.downed,1);
});
test('a bolt standing for one gun bolt hits with POINT_DEFENSE.hit: drawn as Core draws it',()=>{
 const hit=C.POINT_DEFENSE.hit;
 const a=make(()=>hit-.01),m1=round();a.f.trialPdBoltHit(bolt(pseudo(m1),1));assert.equal(m1.pdDisabled,true,'below the chance: a hit');
 const b=make(()=>hit+.01),m2=round();b.f.trialPdBoltHit(bolt(pseudo(m2),1));assert.equal(m2.pdDisabled,undefined,'above it: no hit');assert.equal(m2.n,1);
});
test('a packet of several rounds loses POINT_DEFENSE.hit of a round for each bolt (the fleet\'s fraction model)',()=>{
 const cx=make(()=>.99),m=round({n:6}),q=pseudo(m);cx.f.trialPdBoltHit(bolt(q,2));
 assert.ok(Math.abs(m.n-(6-2*C.POINT_DEFENSE.hit))<1e-12,String(m.n));assert.equal(m.pdDisabled,undefined);
});
test('a pilot\'s bolt on a round takes the same rule (it was a fixed 0.7 to take the round off)',()=>{
 const cx=make(()=>.5),m=round(),q=pseudo(m);assert.equal(cx.f.trialPilotHit([0,0,0],[200,0,0],[q],1,1,1/C.POINT_DEFENSE.hit),true);
 assert.equal(m.n,1);assert.equal(m.pdDisabled,true);assert.equal(cx.trial.gun.hits,1);
});
test('a drone or a craft keeps the trial\'s own chance (its rule waits on how craft are lost, M-4)',()=>{
 const cx=make(()=>0),q={kind:'craft',pos:[100,0,0],vel:[0,0,0],alive:true};cx.f.trialPdBoltHit(bolt(q,1));assert.equal(q.alive,false);
});
// regression review 2026-12-05: a missile of the trial (trialPilotHit with k > 1, homing on what it is locked on) bursting on a round of the
// battle took the drawn threat down while the round itself flew on (m.n unchanged). It now takes that round off (★ one round: the fleet
// battle has no rule of missiles striking missiles). Before the fix, this test fails.
test('a trial missile bursting on a round of the battle takes that round off it',()=>{
 const cx=make(()=>.99),m=round(),q=pseudo(m);assert.equal(cx.f.trialPilotHit([0,0,0],[200,0,0],[q],1,1.5),true);
 assert.equal(m.n,0,'the single round is gone');assert.equal(m.downed,1);assert.equal(q.alive,false);
 const p=round({n:6}),qp=pseudo(p);cx.f.trialPilotHit([0,0,0],[200,0,0],[qp],1,1.5);assert.equal(p.n,5,'one of a packet');assert.equal(p.downed,1);
});
// regression review 2026-12-05 (the Opus check of the two sides writing one round): the battle ends a round that struck or ran out of reach
// with life 0, its n kept; a trial bolt still on its way to the drawn threat counted it downed (m.downed, the kills). Before the fix, this fails.
test('a round the battle has ended (life 0) is not downed again',()=>{
 const cx=make(()=>0),m=round({life:0}),q=pseudo(m);cx.f.trialPdBoltHit(bolt(q,10/C.POINT_DEFENSE.hit));
 assert.equal(m.n,1);assert.equal(m.downed,undefined);assert.equal(cx.trial.gun.pdKills,0);assert.equal(q.alive,false);
 const p=round({n:6,life:0}),qp=pseudo(p);cx.f.trialPilotHit([0,0,0],[200,0,0],[qp],1,1.5);assert.equal(p.n,6);assert.equal(p.downed,undefined);
});
