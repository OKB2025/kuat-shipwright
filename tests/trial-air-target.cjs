// 2026-12-18 #128 J12-c-2 (user「自分の設計でつなぐ」; docs/fleet-air-own-design-2026-12-18.md): rewritten. This file tested spaceAirTarget, which
// drew a carrier's counted craft (u.air) as a squadron at the ship Core's craft attack (2026-12-04 C-5). #127 flies the craft as units of the battle
// (fleetAirSetup, u.sortie) and #128 retires the drawn squadron (spaceAirStep, spaceAirType, spaceAirTarget): the trial now shows and shoots the
// battle's own craft units. Was: 2 tests of spaceAirTarget (passing on main c0cafb61); now: the craft units as the trial's threats, the flown
// ship's point defence and missiles landing on them by the fleet's damage rule, and the 発艦 button's craft.
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict'),{test}=require('node:test');
const root=path.resolve(process.env.KS_TEST_ROOT||path.join(__dirname,'..')),app=fs.readFileSync(path.join(root,'js/app.js'),'utf8');
const cut=name=>{const i=app.indexOf('function '+name+'(');assert.ok(i>=0,name);const j=app.indexOf('\nfunction ',i+1);return app.slice(i,j);};
const line=start=>{const i=app.indexOf('\n'+start);assert.ok(i>=0,start);return app.slice(i+1,app.indexOf('\n',i+1));};
const cx=vm.createContext({console:{log(){},warn(){},error:console.error},Math});
for(const file of ['data/reference.js','data/imperial2.js','data/fleet.js','js/core.js'])vm.runInContext(fs.readFileSync(path.join(root,file),'utf8'),cx,{filename:file});
vm.runInContext(`var C=Core;var view=null;var VOY_NEAR=26000;var damage=[];var downs=[];
var trial={P:[0,0,0],V:[0,0,0],fx:[],gun:{hits:0,kills:0},battle:null,asset:null};
function spaceDamage(u,tt,kind,q,t,aimK,shotTT){damage.push({id:u.id,tt,kind,...(shotTT>0?{shot:shotTT}:{})});}
function spaceRoundThreats(){return [];}
function trialRoundStruck(){throw new Error('not a round');}
function trialThreatDown(q){downs.push(q.id);q.alive=false;}
${line('const tv=')}
${line('const trialCol=')}
${line('const trialApply=')}
${line('const trialApplyT=')}
${line('const spaceRot=')}
${line('const spaceAtt=')}
${line('const SPACE_CRAFT_MARK=')}
${line('const TRIAL_PD=')}
${line('const TRIAL_PILOT_HIT=')}
${['spaceWorld','spaceVel','spaceRotU','spaceCraftThreats','trialCraftUnitHit','trialPdBoltHit','trialPilotHit','trialWingRow'].map(cut).join('\n')}
this.api={spaceCraftThreats,trialPdBoltHit,trialPilotHit,trialWingRow};`,cx);
const run=s=>vm.runInContext(s,cx),api=cx.api,PDHIT=run('Core.POINT_DEFENSE.hit');
const craftP={len:12,width:8,height:4,cls:{craft:true}},shipP={len:800,width:300,height:150,cls:{}};
function battle(){
 const me={id:'me',team:0,manual:true,p:shipP,pos:[0,0,0],yaw:0},foe={id:'e0',team:1,p:shipP,pos:[20000,0,0],yaw:0},
  c1={id:'c0',team:1,p:craftP,pos:[1500,0,0],velocity:[-100,0,0],yaw:Math.PI,sortie:{home:'e0'}},c2={id:'c1',team:0,p:craftP,pos:[-900,0,0],velocity:[0,0,0],yaw:0,sortie:{home:'me'}},
  gone={id:'c2',team:1,p:craftP,pos:[1000,0,0],yaw:0,docked:true,sortie:{home:'e0'}},w={id:'w1',team:0,p:craftP,pos:[0,300,0],yaw:0,wing:{home:'me'}};
 run('trial.fx=[];trial.gun={hits:0,kills:0};damage.length=0;downs.length=0;');
 cx.trial.battle={b:{units:[me,foe,c1,c2,gone,w],time:0},me,O:[0,0,0],E:[1,0,0,0,1,0,0,0,1],acc:0,extra:new Map(),result:null};return {me,foe,c1,c2,gone,w};
}

test('the battle\'s own craft units are the trial\'s threats: enemy ones to shoot, own ones held apart; ships and craft aboard are not',()=>{
 const f=battle();api.spaceCraftThreats();
 assert.deepEqual([...cx.trial.foeCraft.map(q=>q.unit.id)],['c0'],'the enemy craft in the air; its carrier is a ship and the one aboard (docked) is not there');
 assert.deepEqual([...cx.trial.ownCraft.map(q=>q.unit.id)],['c1','w1'],'own craft (a sortie and the flown ship\'s launch), not the flown ship');
 const q=cx.trial.foeCraft[0];assert.equal(q.kind,'craft');assert.equal(q.alive,true);assert.equal(q.ally,false);assert.deepEqual([...q.pos],[1500,0,0],'where Core has it');assert.deepEqual([...q.vel],[-100,0,0]);
 assert.ok(cx.trial.ownCraft.every(x=>x.ally),'own craft are allies (no lock, no point defence)');
 assert.equal(q.model,true,'with no view, the model scale is the default screen: a 12 m craft 1.5 km off is drawn as its model');
 f.c1.pos=[2e6,0,0];api.spaceCraftThreats();assert.equal(cx.trial.foeCraft[0],q,'the same threat object is kept from frame to frame (a turret\'s target stays)');assert.equal(q.model,false,'far off, too small to see: a marker');assert.equal(q.far,true);
 f.c1.dead=true;api.spaceCraftThreats();assert.equal(q.alive,false,'a unit Core destroyed is no longer a threat');assert.equal(cx.trial.foeCraft.length,0);
});

test('a point-defence bolt that reaches a craft unit lands its energy on it by the fleet\'s rule (POINT_DEFENSE.hit), not by a chance of a kill',()=>{
 battle();api.spaceCraftThreats();const q=cx.trial.foeCraft[0];run('Math.random=()=>0');
 const b={pos:[1500,5,0],prev:[1400,5,0],life:1,tt:2.5,pd:true,target:q};api.trialPdBoltHit(b);
 assert.equal(b.life,0,'the bolt is spent');assert.equal(cx.damage.length,1);assert.equal(cx.damage[0].id,'c0');assert.equal(cx.damage[0].kind,'bolt');
 assert.ok(Math.abs(cx.damage[0].tt-2.5*PDHIT)<1e-12,'its energy times POINT_DEFENSE.hit');assert.equal(q.alive,true,'whether it goes down is Core\'s');assert.equal(cx.downs.length,0,'no TRIAL_PD.pKill kill');
 // 2026-12-18 #128 physics review FAIL: this expectation was 6×PDHIT (tt × shotMultiplicity × hit) in the first draft of this file. A trench
 // battery's drawn bolt already carries the energy of all the bolts it stands for (b.tt = volley × charge / drawn bolts), so the
 // multiplicity is not applied again; it gives the size of one real bolt (b.tt / shotMultiplicity) for Core's per-shot craft rule.
 const b2={pos:[1500,5,0],prev:[1400,5,0],life:1,tt:2,pd:true,target:q,shotMultiplicity:4};api.trialPdBoltHit(b2);assert.ok(Math.abs(cx.damage[1].tt-2*PDHIT)<1e-12,'a bolt standing for several (a trench battery) brings the energy it carries, once');assert.ok(Math.abs(cx.damage[1].shot-.5)<1e-12,'each real bolt one shot of b.tt / shotMultiplicity');
 const miss={pos:[1500,500,0],prev:[1400,500,0],life:1,tt:2,pd:true,target:q};api.trialPdBoltHit(miss);assert.equal(cx.damage.length,2,'a bolt that passes wide does nothing');assert.equal(miss.life,1);
 // 2026-12-18 #128 a bolt that crosses its whole reach within one step (its life already taken off by the loop) is still tested over
 // the part of the step it was alive for; before, `b.life<=0` turned it away untested and the trial's point defence never struck.
 const fast={pos:[9000,5,0],prev:[0,5,0],life:-.004,tt:1,pd:true,target:q};api.trialPdBoltHit(fast,[3450,5,0],.011);assert.equal(cx.damage.length,3,'a sub-frame bolt strikes on the live part of its step');assert.equal(fast.life,0);
 const late={pos:[9000,5,0],prev:[0,5,0],life:-.004,tt:1,pd:true,target:q};api.trialPdBoltHit(late,[1000,5,0],.003);assert.equal(cx.damage.length,3,'only the live part: a bolt spent before it reached the craft does nothing');
 const dead={pos:[1500,5,0],prev:[1400,5,0],life:-.1,tt:1,pd:true,target:q};api.trialPdBoltHit(dead,[1500,5,0],0);assert.equal(cx.damage.length,3,'a bolt with no live time does nothing');
});

test('a gun bolt passes a craft unit to the hull test of the battle\'s ships; a missile bursting on it brings its warhead to the unit',()=>{
 const f0=battle();api.spaceCraftThreats();const q=cx.trial.foeCraft[0];
 assert.equal(api.trialPilotHit([1400,0,0],[1600,0,0],[q],1),false,'a bolt: not inside the pilot radius (it meets the unit\'s hull as a target of the battle)');assert.equal(cx.damage.length,0);
 // 2026-12-18 #128 physics review FAIL: a missile on a craft whose fuse reaches past its body is a proximity burst in Core
 // (craftRoundProx/craftProxBlastAdd: the craft's shield meets it); one that does not strikes the craft directly. Both cases are forced.
 cx.Cstub={...run('Core'),craftRoundProx:()=>false};run('C=Cstub');
 assert.equal(api.trialPilotHit([1400,0,0],[1600,0,0],[q],1,1.5,1,{tt:40,kind:'missile'}),true,'a missile homing on it bursts');
 assert.deepEqual({...cx.damage[0]},{id:'c0',tt:40,kind:'missile'},'no proximity fuse past the body: a direct hit');assert.equal(cx.downs.length,0);
 cx.Cstub.craftRoundProx=()=>true;
 assert.equal(api.trialPilotHit([1400,0,0],[1600,0,0],[q],1,1.5,1,{tt:25,kind:'missile'}),true);assert.equal(cx.damage.length,1,'a proximity burst does not go through spaceDamage (not a direct hit)');
 const pb=cx.trial.battle.extra.get('c0')?.proxBlasts;assert.equal(pb?.length,1,'it is Core\'s proximity burst on that craft');assert.equal(pb[0].n,1);assert.equal(pb[0].tt,25);assert.equal(pb[0].src,'me');
 // the burst point goes to Core in the battle's own frame: with the trial frame moved and turned (O, E), Core is handed the burst's
 // offset from the craft turned back into the battle's frame (proxBurstPoint/shieldFaceK measure from u.pos)
 {let seen=null;cx.Cstub.craftProxBlastAdd=(inc,t,m,from)=>{seen=[...from];};const B=cx.trial.battle;B.O=[500,-200,40];B.E=[0,1,0,-1,0,0,0,0,1];B.extra=new Map();
  api.spaceCraftThreats();const q2=cx.trial.foeCraft[0],w=[...q2.pos];
  assert.equal(api.trialPilotHit([w[0]-100,w[1]+20,w[2]],[w[0]+100,w[1]+20,w[2]],[q2],1,1.5,1,{tt:25,kind:'missile'}),true);
  const local=[...run('trialApplyT')(B.E,[0,20,0])].map((v,i)=>v+f0.c1.pos[i]);assert.ok(seen&&seen.every((v,i)=>Math.abs(v-local[i])<1e-6),'burst 20 m off the craft in the trial frame = the same offset turned back, from u.pos: '+JSON.stringify(seen)+' vs '+JSON.stringify(local));B.O=[0,0,0];B.E=[1,0,0,0,1,0,0,0,1];api.spaceCraftThreats();}
 run('C=Core');
 // the Core side: combatMerge now carries a proximity burst from the trial's extra into the step's incoming
 {const inc=run('Core.combatIncoming()');run('Core').combatMerge(inc,f0.c1,{sf:0,hull:0,direct:0,ion:0,ionDirect:0,aim:{},proxBlasts:[{n:1,tt:25,src:'me',inShield:false}]});assert.equal(inc.proxBlasts.length,1,'combatMerge carries proxBlasts');}
 assert.equal(api.trialPilotHit([1400,0,0],[1600,0,0],[q],1,1.5,1,{tt:30,kind:'iontorp'}),true);assert.equal(cx.damage[1].kind,'iontorp','an ion warhead strikes the craft itself, as in Core');
 const drone={id:'d',kind:'craft',alive:true,pos:[1500,0,0],vel:[0,0,0]};run('Math.random=()=>0');assert.equal(api.trialPilotHit([1400,0,0],[1600,0,0],[drone],1),true,'a target drone keeps the trial\'s own rule');assert.deepEqual([...cx.downs],['d']);
});

test('the 発艦 button\'s craft is the ship\'s own planned craft with the most it can launch, none when it plans none of its own',()=>{
 const rows=[{row:{id:'a',design:{craft:true}},count:4},{row:{id:'b',design:{craft:true}},count:9},{row:{id:'c',type:'tie_ln'},count:30}];
 cx.Cstub={...run('Core'),plannedAirSorties:()=>rows};run('C=Cstub;var regReal=Rts.registerPlannedCraft;Rts.registerPlannedCraft=r=>r.design?"design-"+r.id:null;trial.asset={design:{},stats:{}};');
 assert.deepEqual({...api.trialWingRow()},{key:'design-b',count:9},'the larger row of its own designs; a catalogue row (no design) is not one');
 rows.length=0;rows.push({row:{id:'c',type:'tie_ln'},count:30});assert.equal(api.trialWingRow(),null,'no row of its own design: nothing (the X-wing fallback is gone)');
 run('C=Core;Rts.registerPlannedCraft=regReal;');
});

test('the drawn squadron and the catalogue fallback are gone from the trial',()=>{
 for(const name of ['spaceAirStep','spaceAirType','spaceAirTarget','trialWingKey'])assert.equal(app.includes('function '+name+'('),false,name);
 assert.equal(/fallback:'craft_xwing'/.test(app),false);
 assert.match(cut('spaceStep'),/spaceCraftThreats\(\)/);
 assert.match(cut('trialWingLaunch'),/const row=trialWingRow\(\);if\(!row\)/,'the button takes the ship\'s own planned craft');
 assert.match(cut('trialWingLaunch'),/\(W\.made\|\|0\)>=row\.count/,'no more than its hangar can launch');
});
