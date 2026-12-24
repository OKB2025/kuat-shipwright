// 2026-12-04 (user「シールドは指向性を持って張られるのでは？まだ完成してない？」「古い判定、誤った判定を全て作り直して」「シールドに限らず全て」):
// the main field is a hemisphere everywhere it is judged (docs/shield-redesign-spec-2026-11-29.md 「実装の範囲と残り」).
// 2026-12-23 #145: the ship of these tests is the bundled Munificent; it was the CR-90, whose design was discarded on 2026-12-05 (user「作例は再生成しない。全て空にする」), and
// the file had not run since. What changed with the ship or with the rules made meanwhile is marked where it stands.
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict'),{test}=require('node:test');
const root=path.resolve(process.env.KS_TEST_ROOT||path.join(__dirname,'..')),cx=vm.createContext({console:{log(){},warn(){},error:console.error}});
for(const f of ['data/reference.js','data/imperial2.js','data/fleet.js','js/core.js'])vm.runInContext(fs.readFileSync(path.join(root,f),'utf8'),cx,{filename:f});
const {C,R}=vm.runInContext('({C:Core,R:Rts})',cx),copy=x=>JSON.parse(JSON.stringify(x)),P=copy(vm.runInContext('YardFleetData.designs.munificent.p',cx)),INFO=copy(vm.runInContext('YardFleetData.designs.munificent.info',cx));
const core=fs.readFileSync(path.join(root,'js/core.js'),'utf8');
function world(){const w=R.createWorld({region:'kuat',seed:5,sensors:false,designs:[{key:'a',name:'A',p:copy(P),info:copy(INFO)}],sides:[{faction:'rebel',ai:false},{faction:'empire',ai:false}],fleets:[[{design:'a',air:[],ground:[],troops:0}],[{design:'a',air:[],ground:[],troops:0}]]});
 const [u,e]=[...w.units.values()],g=[...w.groups.values()].find(q=>q.units.includes(u.id)),h=[...w.groups.values()].find(q=>q.units.includes(e.id)),home=w.sector.systems.findIndex(s=>s.gal==='kuat');
 for(const [G,U,pos] of [[g,u,[0,0,0]],[h,e,[12000,0,0]/* 2026-12-23 was 3,000 m: two Munificents that close, their fields turned away, break each other within half a second */]]){G.sys=home;G.transit=null;G.inbound=null;G.order={type:'hold'};Object.assign(U,{sys:home,pos,velocity:[0,0,0],warp:null,jump:null});}
 return {w,u,e,home};}
test('strategic map: a ship\'s field turns towards its commanded target at 30°/s (it had no bearing there)',()=>{
 const {w,u,e,home}=world();u.shieldFace=[-1,0,0];u.order={...u.order,type:'attack',target:e.id};
 for(let i=0;i<8;i++)R.tick(w,.25);assert.ok(w.battles.has(home),'a battle');
 const ang=Math.acos(Math.max(-1,Math.min(1,-u.shieldFace[0])))*180/Math.PI;assert.ok(Math.abs(ang-60)<2,'turned '+ang+'° from its start in 2 s');
 for(let i=0;i<20;i++)R.tick(w,.25);const d=C.norm(C.sub(e.pos,u.pos));assert.ok(C.dot(u.shieldFace,d)>.999,'faces its target: '+u.shieldFace+' / '+d);
 assert.ok(C.shieldFaceK(u,e.pos)>3.99&&C.shieldFaceK(u,[-3000,0,0])===0,'strong towards the target, none behind');
});
test('fleet battle: the field turns before the step\'s fire is binned by its bearing (it turned after, a step late)',()=>{
 const i=core.indexOf('function fleetTick('),j=core.indexOf('\nfunction ',i+20),body=core.slice(i,j),turn=body.indexOf('for(const u of alive)shieldFaceStep(b,u,dt)'),merge=body.indexOf('combatMerge(inc,t,x)'),resolve=body.indexOf('for(const u of alive)combatResolve(');
 assert.ok(turn>0&&merge>0&&turn<merge&&turn<resolve,'turn '+turn+' merge '+merge);assert.equal(body.split('shieldFaceStep(').length-1,1,'once a step');
});
// 2026-12-04 (docs/judgment-audit-2026-12-04.md S-10): the hemisphere stands on the side it faces only, so a shot from behind meets no field.
// 2026-12-23 expectation changed (user「cで」): a craft lost the section such a shot struck, whole and at any size (the rule of 2026-11-23 for craft alone);
// it is now bored as every hull is (PEN.inner), so this small shot from behind reaches the hull and does its own share of damage, and one from ahead reaches nothing.
test('a craft struck from behind, its field up and facing ahead, is hit as with no field; from ahead the field keeps it',()=>{
 const craft=()=>{const p=JSON.parse(JSON.stringify(vm.runInContext('YardFleetData.designs.munificent.p',cx)));p.cls={craft:true};const u=C.fleetUnit('c','c',p,1);u.pos=[0,0,0];u.yaw=0;u.shield=u.shieldMax;u.shieldFace=[1,0,0];return u;};
 const ctx={time:200,rand:()=>.5,ev:()=>{},sunk:()=>{},out:()=>{},hit:()=>{},damage:1};
 const E=1e-9*craft().shieldMax/* far too small to bring a section down */,harm=u=>u.sec.reduce((n,x)=>n+x.max-x.s,0)+u.zi.reduce((n,x)=>n+1-x,0);
 const hit=(from,shield)=>{const u=craft(),fire=C.combatIncoming();if(!shield){u.shield=0;}C.combatAdd(fire,u,from,{sf:E,hull:E,shot:E},null,'x');C.combatResolve(ctx,u,fire,.25,C.fleetSystems(u));assert.deepEqual(copy(u.secLost),[],'a shot this small takes no section');assert.ok(!u.dead);return harm(u);};
 const behind=hit([-9000,0,0],true),bare=hit([-9000,0,0],false),ahead=hit([9000,0,0],true);
 assert.ok(behind>0,'from behind it reaches the hull');assert.equal(behind,bare,'as with no field at all');assert.equal(ahead,0,'from ahead the field keeps it');
});
// 2026-12-04 (docs/judgment-audit-2026-12-04.md S-14): a hyper-ion pulse meets the hemisphere by the line it came along, not by where its
// firer is now, and the AI's plan (ionPlan) counts the hemisphere as the strike does.
test('a hyper-ion pulse meets the field by its line of flight; the plan counts the hemisphere',()=>{
 const t=()=>{const u=C.fleetUnit('t','t',JSON.parse(JSON.stringify(vm.runInContext('YardFleetData.designs.munificent.p',cx))),1);u.pos=[0,0,0];u.yaw=0;u.shield=u.shieldMax;u.shieldFace=[1,0,0];return u;};
 const ctx={time:0,rand:()=>.5,ev(){},sunk(){},out(){},hit(){},damage:1},E=t().shieldMax*.5;
 const moved={pos:[5000,0,0]}/* its firer, now ahead of the ship */,behind=C.ionStrike(ctx,t(),E,moved,{point:[0,0,0]},[-1,0,0]),ahead=C.ionStrike(ctx,t(),E,moved,{point:[0,0,0]},[1,0,0]);
 assert.equal(behind.blocked,0,'from behind it meets no field');assert.ok(ahead.blocked>0,'from ahead the field takes it');
 const d=C.SUPERWEAPONS.hion.d,W=C.swEnergyTT({k:'hion'})/* a cannon's pulse */,rear=C.ionPlan([-600,0,0],[1,0,0],W,d,[t()],null)[0],front=C.ionPlan([600,0,0],[-1,0,0],W,d,[t()],null)[0];
 assert.ok(rear&&front);assert.equal(rear.shieldDebitJ,0,'the plan: nothing to the field from behind');assert.ok(front.shieldDebitJ>0,'the plan: the field from ahead');
});
// 2026-12-04 (docs/judgment-audit-2026-12-04.md S-8; docs/shield-redesign-spec-2026-11-29.md: energy fire past the main field meets a local
// one): a craft's lasers from inside the ISD's main field meet the local field under its dome; a round passes it.
test('energy fire from inside the main field meets a local field; a round passes it',()=>{
 const isd=()=>{const u=C.fleetUnit('i','i',JSON.parse(JSON.stringify(vm.runInContext('YardFleetData.designs.imperial.p',cx))),1);u.pos=[0,0,0];u.yaw=0;u.shield=u.shieldMax;C.localFieldState(u);return u;};
 const ctx={time:0,rand:()=>.5,ev(){},sunk(){},out(){},hit(){},damage:1},f=isd().p.localFields[1],E=1e-6;
 for(const [amt,met] of [[{direct:E,beamIn:E,shot:E},true],[{direct:E,shot:E},false]]){const u=isd(),inc=C.combatIncoming();C.combatAdd(inc,u,[0,0,0],{...amt,hit:{point:f.center.slice()}},null,'x');
  C.combatResolve(ctx,u,inc,.25,C.fleetSystems(u));assert.equal(u.localFieldTT[1]<30,met,(met?'lasers':'a round')+': '+u.localFieldTT[1]);}
});
// 2026-12-04 (docs/judgment-audit-2026-12-04.md S-11): the flown ship's field turns towards the target its player has locked.
test('a flown ship\'s field turns towards its locked target (trackId); never a friend',()=>{
 const mk=(id,team,pos)=>({id,team,pos,yaw:0,shield:1,p:{}}),u={...mk('me',0,[0,0,0]),manual:true,shieldFace:[1,0,0],order:{type:'hold'}},e=mk('e',1,[0,0,3000]),f=mk('f',0,[0,0,-3000]),b={units:[u,e,f],missiles:[],time:0};
 u.trackId='f';C.shieldFaceStep(b,u,10);assert.deepEqual(u.shieldFace,[1,0,0],'a friend locked: the field holds');
 u.trackId='e';C.shieldFaceStep(b,u,10);assert.ok(u.shieldFace[2]>.999,'faces the locked foe: '+u.shieldFace);
 const app=fs.readFileSync(path.join(root,'js/app.js'),'utf8');assert.match(app,/trial\.battle\.me\.trackId=a\.lock\?\.alive&&a\.lock\.unit\?\.id!=null\?a\.lock\.unit\.id:null/,'the trial sets it each step');
 assert.ok(/const ct = u\.order && !u\.manual/.test(core),'on the strategic map a flown ship faces what its player tracks, not its order');
 // regression review 2026-12-04: a ship handed back to the AI keeps no lock: its field follows the foe it fires at, not the player's old lock
 const g={...mk('g',1,[3000,0,0])};b.units.push(g);u.manual=false;u.shieldFace=[0,0,1];u.firingAt='g';u.trackId='e';C.shieldFaceStep(b,u,10);assert.ok(u.shieldFace[0]>.999,'the AI\'s own target, not the old lock: '+u.shieldFace);
 assert.match(app,/u\.manual = false; u\.extra = null; delete u\.trackId;/,'the strategic map\'s flown ship drops the lock when flying ends');assert.match(app,/function trialStop\(\)\{\n if\(!trial\.on\)return;if\(trial\.battle\?\.me\)delete trial\.battle\.me\.trackId;/,'and the trial\'s');
});
// 2026-12-04 (docs/judgment-audit-2026-12-04.md S-9): what came through the field was spread over the faces, aims and shot energy of all
// the fire, the fire the field kept included. A held salvo on the bow then decided where a stern hit landed (with the bow's weight and
// its shot energy, a stern hit that went through marked no plate and no section). Fire the field kept no longer counts there.
test('fire the field kept does not decide where the fire that came through lands',()=>{
 const D=vm.runInContext('YardFleetData.designs',cx);
 for(const key of ['munificent','imperial']){
  const run=withBow=>{const u=C.fleetUnit('t','t',copy(D[key].p),1);u.pos=[0,0,0];u.yaw=0;u.shield=u.shieldMax;u.shieldFace=[1,0,0];
   const ctx={time:200,rand:()=>.5,ev(){},sunk(){},out(){},hit(){},damage:1},bow=u.shieldMax*.2,stern=C.hullBreakTT(u.p)*.05,fire=C.combatIncoming();
   if(withBow)C.combatAdd(fire,u,[9000,0,0],{sf:bow,hull:bow,shot:bow/50},null,'a');C.combatAdd(fire,u,[-9000,0,0],{sf:stern,hull:stern,shot:stern/50},null,'b');
   C.combatResolve(ctx,u,fire,.25,C.fleetSystems(u));return {zi:u.zi.slice(),sec:copy(u.sec),lost:u.secLost.slice(),fire};};
  const alone=run(false),both=run(true);
  const sternLoss=alone.zi.reduce((n,v,z)=>n+(z%6===1?1-v:0),0);assert.ok(sternLoss>0,key+': the stern hit marks the stern plates');
  for(let z=0;z<alone.zi.length;z++)assert.ok(Math.abs(alone.zi[z]-both.zi[z])<1e-9,key+' zone '+z+': '+alone.zi[z]+' vs '+both.zi[z]+' (a held bow salvo moved the stern hit)');
  assert.equal(both.sec.length,alone.sec.length);both.sec.forEach((x,i)=>{for(const k of Object.keys(alone.sec[i]))if(typeof alone.sec[i][k]==='number')assert.ok(Math.abs(x[k]-alone.sec[i][k])<=1e-9*Math.max(1e-30,Math.abs(alone.sec[i][k])),key+' section '+i+' '+k+': '+x[k]+' vs '+alone.sec[i][k]);});assert.deepEqual(both.lost,alone.lost,key);
  // the weights themselves: the bow's share leaves with what the field kept of it
  const R=both.fire,leak={};for(const k of Object.keys(R.fieldW))leak[k]=k==='4'?0:1;const W=C.combatFieldWeights(R,leak);
  assert.ok(R.face[0]>R.face[1]&&W.face[0]<1e-9*R.face[0]&&Math.abs(W.face[1]-R.face[1])<1e-12*R.face[1],key+': faces '+R.face+' → '+W.face);
 }
});
// physics review 2026-12-04 (S-8): the embarked craft's lasers fired from inside the field (fleetTick books them with the guns as direct fire)
// are energy fire a local field meets; only the guns' share carried beamIn. Checked on the ISD's whole profile (its prepared figures carry the
// outer surface, which gives the hits their points).
test('the embarked craft\'s lasers from inside the field reach the local fields as the guns\' do',async()=>{
 const f=await require('./helpers/engine-inline.cjs').bundled(root,'imperial');/* 2026-12-22 #183: prepared.json.gz became the worked-out part of the design's own file */
 const t=C.fleetUnit('t','t',f.profile,1);Object.assign(t,{pos:[0,0,0],yaw:0});t.shield=t.shieldMax;assert.ok(t.p.surface&&t.p.localFields?.length,'the whole profile');
 const semi=C.shieldShellSemi(t.p),a=C.fleetUnit('a','a',copy(P),0);a.pos=[semi[0]*.6,semi[1]*.6,0];
 const inc=C.combatIncoming();C.combatAddWeapons(inc,t,a,{direct:17+2+2,ionDirect:3,beamIn:17+2}/* guns 17, craft lasers 2, missiles 2 */,17,3,1,null);
 assert.ok(Math.abs(inc.hits.reduce((n,h)=>n+(h.beamIn||0),0)-19)<1e-9,'beamIn '+inc.hits.map(h=>h.beamIn));assert.ok(Math.abs(inc.direct-21)<1e-9);
 assert.match(core,/direct:\(gun\+msl\+fd\)\*hd,beamIn:\(gun\+fd\)\*hd/,'fleetTick books the craft lasers inside as energy fire');
});

// physics re-review 2026-12-04: a craft that loses a section to a shot that came through lost the section of the step's first hit, also of a hit
// the field kept (from ahead), not of the one that came through (from behind).
// 2026-12-23 expectation changed (user「cで」): the shot no longer takes its section whole; what is checked is that the plating worn is that of the faces
// astern, where the shot from behind struck, and none of the faces ahead, where the field kept the other one.
test('a craft is damaged where the shot that came through struck, not where the field kept one',()=>{
 const craft=()=>{const p=JSON.parse(JSON.stringify(vm.runInContext('YardFleetData.designs.munificent.p',cx)));p.cls={craft:true};const u=C.fleetUnit('c','c',p,1);u.pos=[0,0,0];u.yaw=0;u.shield=u.shieldMax;u.shieldFace=[1,0,0];return u;};
 const ctx={time:200,rand:()=>.1,ev:()=>{},sunk:()=>{},out:()=>{},hit:()=>{},damage:1},u=craft(),h=C.hullHalf(u.p),E=1e-9*u.shieldMax,fire=C.combatIncoming();
 C.combatAdd(fire,u,[9000,0,0],{sf:E,hull:E,shot:E,hit:{point:[h[0]*.8,0,0]}},null,'x');C.combatAdd(fire,u,[-9000,0,0],{sf:E,hull:E,shot:E,hit:{point:[-h[0]*.8,0,0]}},null,'x');
 assert.equal(fire.hits.length,2);assert.notEqual(fire.hits[0].shieldKey,fire.hits[1].shieldKey,'two bearings');
 C.combatResolve(ctx,u,fire,.25,C.fleetSystems(u));const worn=f=>u.sec.reduce((a,_,i)=>a+(1-u.zi[i*6+f]),0);
 assert.ok(worn(1)>0,'the faces astern, where the shot from behind struck');assert.equal(worn(0),0,'the faces ahead, where the field kept the other one, are whole');
 // and the fleet battle's screen keeps the craft's lasers from inside as energy fire (beamIn) on both sides of it
 assert.ok(/direct:amt\.direct\*f,\.\.\.\(amt\.beamIn>0\?\{beamIn:amt\.beamIn\*f\}:\{\}\)/.test(core),'the screen\'s split carries beamIn');
});
// 2026-12-04 S-15 (docs/shield-redesign-spec-2026-11-29.md「誰が始めるか」「向き」): the automatic refill waits for a ship within an enemy's reach
// and for a craft a missile comes for; a craft's field faces the nearer of the craft locking it and the missile coming for it.
test('the automatic refill waits while the ship stands within an enemy\'s reach, or a missile comes for a craft',()=>{
 const unit=(id,team,pos,p=copy(P))=>{const u=C.fleetUnit(id,'munificent',p,team);u.pos=pos;u.yaw=0;return u;};
 const u=unit('u',0,[0,0,0]),near=unit('n',1,[500,0,0]),far=unit('f',1,[500000,0,0]),friend=unit('k',0,[500,0,0]);
 assert.ok(C.bandFireAt(near.p,500)>0,'a Munificent reaches 500 m');assert.equal(C.bandFireAt(far.p,500000),0,'and not 500 km');
 assert.equal(C.shieldRefillThreat(u,{units:[u,near],missiles:[]}),true,'an enemy within reach');
 assert.equal(C.shieldRefillThreat(u,{units:[u,far,friend],missiles:[]}),false,'one out of reach, a friend near');
 assert.equal(C.shieldRefillThreat(u,{units:[u,{...near,out:'電源喪失'}],missiles:[]}),false,'one out of the fight');
 assert.equal(C.shieldRefillThreat(u,null),false,'nothing known round it (the trial on its own)');
 const dry=unit('d',1,[500,0,0]);dry.p.modules.forEach((m,i)=>{if(m.k==='weapon')dry.mods[i]=0;});assert.equal(C.fleetSystems(dry).weapon,0);
 assert.equal(C.shieldRefillThreat(u,{units:[u,dry],missiles:[]}),false,'one whose weapons are all broken (physics review round 5)');
 Object.assign(u,{shield:u.shieldMax*.5,shieldQuietS:60,firingAt:null});
 assert.equal(C.shieldRefillWanted(u,100,{units:[u,near],missiles:[]}),false,'waits: within reach');assert.equal(C.shieldRefillWanted(u,100,{units:[u,far],missiles:[]}),true,'starts out of reach');
 const c=unit('c',0,[0,0,0],{...copy(P),craftShield:true});Object.assign(c,{shield:c.shieldMax*.4,shieldQuietS:60});
 const msl={target:'c',n:2,pos:[4000,0,0]};
 assert.equal(C.shieldRefillWanted(c,100,{units:[c,near],missiles:[msl]}),false,'a craft waits while a missile comes for it');
 assert.equal(C.shieldRefillWanted(c,100,{units:[c,near],missiles:[{...msl,target:'x'}]}),true,'one for another, and a craft does not wait for ships\' reach');
 assert.ok(/scene:\(\)=>\(\{units:b\.units\|\|\[\],missiles:b\.missiles\|\|\[\]\}\)/.test(core),'the fleet battle gives its scene');
 // Regression review round 5: the look round is the costly part (the strategic map lists the system's units), so it is asked for only once
 // every other condition holds, and the map lists a system once a step for all its ships (sceneOf).
 let calls=0;const lazy=()=>{calls++;return {units:[u,near],missiles:[]};};
 u.shield=u.shieldMax;assert.equal(C.shieldRefillWanted(u,100,lazy),false,'full');u.shield=u.shieldMax*.5;u.order={shield:'hold'};assert.equal(C.shieldRefillWanted(u,100,lazy),false,'held');u.order=null;
 u.shieldQuietS=5;assert.equal(C.shieldRefillWanted(u,100,lazy),false,'fired on 5 s ago');u.shieldQuietS=60;assert.equal(calls,0,'not looked round while anything else says no');
 assert.equal(C.shieldRefillWanted(u,100,lazy),false,'waits: within reach (asked when the rest holds)');assert.equal(calls,1,'looked round once');
 assert.ok(/scene: \(\) => sceneOf\(w, sys\)/.test(core),'the strategic map gives its scene');
 assert.ok(/function sceneOf\(w, sys\) \{\n const c = w\._scene, key = w\.time \+ '\|' \+ w\.units\.size \+ '\|' \+ w\.missiles\.length;/.test(core),'listed once a step');
 assert.ok(/units: systemUnits\(w, sys\), missiles: w\.missiles\.filter\(x => x\.sys === sys\)/.test(core),'the system\'s units and missiles');
 assert.ok(/shieldRefillWanted\(u,ctx\?\.time,typeof ctx\?\.scene==='function'\?ctx\.scene:null/.test(core),'combatResolve passes the function, not its list');
 assert.ok(/scene:\(\)=>\(\{units:B\.b\.units\|\|\[\],missiles:B\.b\.missiles\|\|\[\]\}\)/.test(fs.readFileSync(path.join(root,'js/app.js'),'utf8')),'the trial\'s space battle gives its scene');
});
test('a craft\'s field faces the nearer of the craft locking it and the missile coming for it (a missile always came first)',()=>{
 const p={...copy(P),cls:{...(P.cls||{}),craft:true}},u=C.fleetUnit('c',"x",p,0),x=C.fleetUnit('x','munificent',copy(P),1);u.pos=[0,0,0];u.yaw=0;x.pos=[0,0,800];u.shieldFace=[0,1,0];
 assert.equal(C.craftUnit(u),true);u.lockWarn={at:9.5,from:'x'};const m={target:'c',pos:[5000,0,0]},b={units:[u,x],byId:new Map([['c',u],['x',x]]),missiles:[m],time:10};
 C.shieldFaceStep(b,u,100);assert.ok(C.dot(u.shieldFace,[0,0,1])>.999,'the locking craft, 800 m, before the missile 5 km off: '+u.shieldFace);
 m.pos=[300,0,0];C.shieldFaceStep(b,u,100);assert.ok(C.dot(u.shieldFace,[1,0,0])>.999,'the missile, now 300 m: '+u.shieldFace);
 u.lockWarn={at:1,from:'x'};m.pos=[0,-5000,0];C.shieldFaceStep(b,u,100);assert.ok(C.dot(u.shieldFace,[0,-1,0])>.999,'an old lock warning is not a threat');
});
// 2026-12-04 (physics review round 4): fire binned by the field's strength towards it kept that strength rounded to tenths, so a field facing
// the fire by a hair (0 < k < .05, about 89° off) met it as its open side and let it all through (strategic-ram-pass: both ships broke up at
// k = .018). A bin now keeps the fire-weighted mean of its strengths, and a strength above 0 never falls in the 0 bin.
test('fire just ahead of the field\'s edge is met by the field; only fire behind the edge goes through',()=>{
 const u=C.fleetUnit('u','munificent',copy(P),0);u.pos=[0,0,0];u.yaw=0;u.shieldFace=[1,0,0];const th=Math.acos(.018/4),edge=[Math.cos(th)*1000,Math.sin(th)*1000,0],behind=[-.001*1000,Math.sqrt(1-1e-6)*1000,0];
 const inc=C.combatIncoming();C.combatShieldBin(inc,u,edge,{sf:1e-6,hull:1e-6});C.combatShieldBin(inc,u,[0,1000,0].map((v,i)=>i===0?Math.cos(Math.acos(.03/4))*1000:i===1?Math.sin(Math.acos(.03/4))*1000:0),{sf:1e-6,hull:1e-6});
 const keys=Object.keys(inc.shieldBins);assert.deepEqual(keys,['0+'],'one bin for both, not the open side: '+keys);const r=inc.shieldBins['0+'];assert.ok(Math.abs(r.k-.024)<1e-9,'the mean of .018 and .03: '+r.k);
 C.combatShieldBin(inc,u,behind,{sf:2e-6,hull:2e-6});assert.equal(inc.shieldBins['0'].k,0,'behind the edge: the open side');
 const merged=C.combatMerge(C.combatIncoming(),u,inc);assert.ok(Math.abs(merged.shieldBins['0+'].k-.024)<1e-9&&merged.shieldBins['0'].k===0,'merging keeps them');
 const s0=u.shield,rec=C.combatShieldReceive({time:1,rand:()=>.5},u,{sf:4e-6,ion:0,shieldBins:inc.shieldBins});
 assert.ok(rec.leakByKey['0+']<1,'the field met what came in ahead of its edge: '+rec.leakByKey['0+'])/* 2026-12-23 expectation changed: was 0. Since 2026-12-21 (#170, user「漏れを戻し装甲で受ける」) a standing field lets (1 − f)² of the fire by, and at this hair's breadth of its edge that is most of it */;assert.equal(rec.leakByKey['0'],1,'and let through what came in behind it');assert.ok(u.shield<=s0);
});
// Physics review round 5: the rule in the battle itself, not only its function. Both ships hold their fire (the map's order.fire false; in the
// fleet battle, ships flown by hand), so no fire comes in and only what stands round the ship decides.
test('in the fleet battle and on the strategic map the refill waits for an armed enemy within reach, not for one out of reach or disarmed',()=>{
 const fleet=(dist,broken)=>{const u=C.fleetUnit('u','munificent',copy(P),0),e=C.fleetUnit('e','munificent',copy(P),1);u.pos=[0,0,0];e.pos=[dist,0,0];u.yaw=0;e.yaw=Math.PI;
  for(const x of [u,e]){x.manual=true;x.order={...(x.order||{}),type:'hold',fire:false};}if(broken)e.p.modules.forEach((m,i)=>{if(m.k==='weapon')e.mods[i]=0;});
  u.shield=u.shieldMax*.4;u.shieldQuietS=60;const b=C.fleetBattle([u,e],true);for(let i=0;i<8;i++)C.fleetTick(b,.25,{collide:false});return u;};
 assert.ok(C.bandFireAt(P,800)>0,'a Munificent reaches 800 m');
 assert.ok(!fleet(800,false).shieldRefill,'fleet battle: an armed enemy at 800 m, it waits');assert.ok(fleet(800,true).shieldRefill,'its weapons all broken: it starts');assert.ok(fleet(500000,false).shieldRefill,'500 km off: it starts');
 const map=dist=>{const {w,u,e}=world();e.pos=[dist,0,0];for(const x of [u,e])x.order={...x.order,type:'hold',fire:false};for(const g of w.groups.values())g.order={...g.order,fire:false};
  u.shield=u.shieldMax*.4;u.shieldQuietS=60;for(let i=0;i<8;i++)R.tick(w,.25);return u;};
 assert.ok(!map(800).shieldRefill,'strategic map: an armed enemy at 800 m, it waits');assert.ok(map(500000).shieldRefill,'500 km off: it starts');
});
