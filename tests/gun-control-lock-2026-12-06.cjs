// 2026-12-06 gun control (user「砲管制も入れて」; the sensing request of 2026-11-25「主砲管制砲撃にはロックが必要」「ロックを行うと『どこから
// ロックされてるか』が敵にバレる」「撃つ砲を種類ごとに選べるように」, and the user's own record docs/handoff-2026-11-25/README.md §1–§2:
// ロック元は必ずマークする、ロックは個別の指定). A directed gun fires past eye range (FIRE_CONTROL.visualM) only at the target its ship holds a
// gun lock on (C.GUN_LOCK, after acquireS); the target is warned from the lock's first moment and, on the strategic map, its side marks the
// locking ship. The turbolasers have a switch of their own (order.laser). The numbers marked ★ in C.GUN_LOCK are this room's, not the user's.
const fs=require('node:fs'),path=require('node:path'),zlib=require('node:zlib'),assert=require('node:assert/strict'),{test}=require('node:test');
const root=path.resolve(process.env.KS_TEST_ROOT||path.join(__dirname,'..')),{C,R}=require(path.join(root,'scripts/update-ship-examples.cjs')).loadRuntime(root);
// A real design (an old saved one; the game has no example ships since 2026-12-05).
let made=null;const design=()=>{if(made)return made;/* 2026-12-08: the Dreadnought-class the user rebuilt (tests/helpers/user-dreadnought.cjs), in place of the old example (user「旧作例を使った試験はやめて」) */const ship=require('./helpers/user-dreadnought.cjs').ship(C),S=C.computeStats(ship),profile=C.fleetProfile(S,'nebulonb',ship);
 /* 2026-12-06 fixture changed (user「ロック可能なのはチャンネル枠数」, docs/gun-control-lock-2026-12-06.md): a gun lock now takes a tracking slot, and this old
    design has no tracking sensor (0 slots), so it could not lock at all. One ISD-72x-sized dome is added to its profile, as tests/fleet-missiles-arrive.cjs does (6 slots). */
 profile.modules=[...profile.modules,{k:'sensor',name:'ISD-72x-sized dome (test fixture)',size:31527,trackVol:30340,share:1,at:.5,domain:'main'}];return made={S,profile};};
const unit=(id,team=0)=>C.fleetUnit(id,'nebulonb',design().profile,team);
/* 2026-12-08 fixture changed (user「旧作例を使った試験はやめて」「旧作例は残さないで」): the old Nebulon-B carried its guns as surface mounts, which Core.mountFireGate reads.
   The Dreadnought-class the user rebuilt carries none (and has too many faces to take the surface mode), so the three tests of the gate itself
   (the lock, the turbolasers' switch, the prospect) are given two mounts by hand on a copy of its profile: one gun directed, one not. The gate reads only these fields of a mount (gun, ion, manualFire, controlled). */
const gunUnit=(id,team=0)=>{const p=JSON.parse(JSON.stringify(design().profile));p.surface={...(p.surface||{}),mounts:[{id:'gate-directed',gun:1,controlled:true},{id:'gate-eye',gun:1,controlled:false,trenchAggregate:true/* 2026-12-25 (user「主砲管制枠の機能を無くす」, docs/main-gun-choice-2026-12-25.md): a gun laid by eye alone is a trench row now */}]};return C.fleetUnit(id,'nebulonb',p,team);};
const mounts=u=>u.p.surface.mounts;
test('a directed gun fires past eye range only with its lock held; within eye range, and an undirected gun within it, without one',()=>{
 const u=gunUnit('a'),t=unit('b',1),dir=mounts(u).find(m=>C.mountDirected(u,m)===true),eye=mounts(u).find(m=>C.mountDirected(u,m)===false);
 assert.ok(dir&&eye,'the design has a directed and an undirected gun');const far=C.FIRE_CONTROL.visualM*5,near=C.FIRE_CONTROL.visualM*.5;
 assert.equal(C.mountFireGate(u,t,dir,far),0,'no lock: the directed gun holds');assert.equal(C.mountFireGate(u,t,dir,near),1,'within eye range it fires without one');
 assert.equal(C.mountFireGate(u,t,eye,far),0,'an undirected gun never fires past eye range');assert.equal(C.mountFireGate(u,t,eye,near),1);
 assert.equal(C.mountFireGate(u,t,dir,far,true),1,'choosing a target: a directed gun counts as able, the lock comes once chosen (without this no target was ever chosen, so none locked)');
 assert.equal(C.gunLockStep(u,t,0),false,'the lock starts');assert.equal(C.mountFireGate(u,t,dir,far),0,'not held yet');
 assert.equal(C.gunLockStep(u,t,C.GUN_LOCK.acquireS*.5),false);assert.equal(C.gunLockStep(u,t,C.GUN_LOCK.acquireS),true,'held after acquireS');
 assert.equal(C.mountFireGate(u,t,dir,far),1,'held: the directed gun fires');assert.equal(C.mountFireGate(u,t,eye,far),0,'the lock does not lift eye range for an undirected gun');
 const other=unit('c',1);assert.equal(C.mountFireGate(u,other,dir,far),0,'a lock is on one target only');
 assert.equal(C.gunLockStep(u,other,C.GUN_LOCK.acquireS+1),false,'a new target: the lock starts again');assert.equal(C.mountFireGate(u,t,dir,far),0,'the old one is let go');
 C.gunLockStep(u,null,10);assert.equal(u.gunLock,undefined,'no target: no lock');
 const m={...u,manual:true};assert.equal(C.mountFireGate(m,t,dir,far),1,'the ship a player flies aims by its own lock');
});
test('the locked target is warned from the lock\'s first moment, by the ship that locks it',()=>{
 const u=unit('a'),t=unit('b',1);t.lockWarn={from:'m',at:4};C.gunLockStep(u,t,5);assert.deepEqual({...t.gunWarn},{from:'a',at:5});
 assert.deepEqual({...t.lockWarn},{from:'m',at:4},'a missile\'s radar lock is not overwritten (physics review 2026-12-06: passive guidance and lockLog read it)');
 assert.equal(C.gunLockStep(u,t,5,false),false,'sensors that may not lock: none');assert.equal(u.gunLock,undefined);
 const craft={...unit('k'),p:{...design().profile,cls:{craft:true}}};assert.equal(C.gunLockStep(craft,t,0),false,'a craft locks by its own rule (craftLockStep)');
});
test('the turbolasers\' switch: off holds them and only them; on and auto fire',()=>{
 const u=gunUnit('a'),t=unit('b',1),gun=mounts(u).find(m=>m.gun>0&&!(m.ion>0)&&!m.manualFire),d=C.FIRE_CONTROL.visualM*.5;assert.ok(gun);
 assert.equal(C.laserSwitchOn(u),true);assert.equal(C.mountFireGate(u,t,gun,d),1);
 u.order={...u.order,laser:'off'};assert.equal(C.laserSwitchOn(u),false);assert.equal(C.mountFireGate(u,t,gun,d),0);
 const ion={...gun,gun:0,ion:1};u.order={...u.order,ion:'on'};assert.equal(C.mountFireGate(u,t,ion,d),1,'an ion gun keeps its own switch');
 u.order={...u.order,laser:'on'};assert.equal(C.mountFireGate(u,t,gun,d),1);
});
test('in a fleet battle the ship locks what it fires at and the target knows who',()=>{
 const a=unit('a'),b=unit('b',1);a.pos=[0,0,0];b.pos=[0,0,12000];a.yaw=Math.PI/2;b.yaw=-Math.PI/2;for(const u of [a,b])u.velocity=[0,0,0];
 a.order={...a.order,type:'hold'};b.order={...b.order,type:'hold',fire:false};const B=C.fleetBattle([a,b],true);B.seed=5;
 C.fleetTick(B,.5);assert.equal(a.engaging,true,'the target is chosen before the lock is held');assert.equal(a.gunLock?.target,'b');assert.ok(B.time-a.gunLock.since<C.GUN_LOCK.acquireS,'and is not held yet');
 for(let i=0;i<20&&!(a.gunLock&&B.time-a.gunLock.since>=C.GUN_LOCK.acquireS);i++)C.fleetTick(B,.5);
 assert.equal(a.gunLock?.target,'b','a locks its target');assert.ok(B.time-a.gunLock.since>=C.GUN_LOCK.acquireS);assert.equal(b.gunWarn?.from,'a','the gun lock\'s own warning (u.gunWarn)');
 assert.equal(b.gunLock,undefined,'a ship holding fire locks nothing');
});
test('on the strategic map: an order may switch the turbolasers; the locked side marks the ship that locks it, where it is',()=>{
 const p=design().profile,w=R.createWorld({region:'kuat',seed:13,designs:[{key:'own',name:'Own',p,info:{capital:false,sensor:1}},{key:'enemy',name:'Enemy',p:JSON.parse(JSON.stringify(p)),info:{capital:false,sensor:1}}],sides:[{faction:'rebel',ai:false},{faction:'empire',ai:false}],fleets:[[{design:'own',air:[],ground:[],troops:0}],[{design:'enemy',air:[],ground:[],troops:0}]]});
 const u=[...w.units.values()].find(x=>x.side===0),f=[...w.units.values()].find(x=>x.side===1);assert.ok(u&&f);
 assert.equal(R.orderUnit(w,u.id,{laser:'bogus'}),false);assert.equal(R.orderUnit(w,u.id,{laser:'off'}),true);assert.equal(u.order.laser,'off');assert.equal(R.orderUnit(w,u.id,{laser:'auto'}),true);
 // regression review 2026-12-06: a task group's order did not reach its ships (orderGroup's list lacked 'laser'); orderCtg goes through orderGroup
 {const gid=u.group;assert.ok(w.groups.has(gid));assert.equal(R.orderGroup(w,gid,{laser:'bogus'}),false);assert.equal(R.orderGroup(w,gid,{laser:'off'}),true);for(const id of w.groups.get(gid).units)assert.equal(w.units.get(id).order.laser,'off','every ship of the group');
  const cid=[...(w.ctgs?.values()||[])].find(c=>c.tgs.includes(gid))?.id;if(cid!=null){assert.equal(R.orderCtg(w,cid,{laser:'auto'}),true);assert.equal(u.order.laser,'auto','through the combined group');}else assert.equal(R.orderGroup(w,gid,{laser:'auto'}),true);
  assert.equal(JSON.parse(JSON.stringify(u.order)).laser,'auto');assert.equal(C.laserSwitchOn({order:{}}),true,'an old order without laser fires');}
 Object.assign(f,{sys:u.sys,pos:[u.pos[0]+8000/* 2026-12-21 #169 (fixture changed; user「さらに 1/10」): the guns reach about 10 km now; was 15 km */,u.pos[1],u.pos[2]],warp:null,jump:null});const g=w.groups.get(f.group);if(g){g.sys=u.sys;g.inbound=null;}
 R.orderUnit(w,f.id,{fire:false});
 /* 2026-12-08 (#92) the scene changed, not the rule under test: both groups start on the order 'auto' and under way to their own goal, and a
    stowed ship now makes its rated acceleration (measured: 3.7 km/s after the first quarter second, 15 km/s when the enemy was seen and the
    ship deployed, then 280 km off — out of gun range — where on the battle's scale it had moved 9 m/s and stayed 15 km off). The lock is
    tested with both groups holding where they are. */
 for(const G of w.groups.values()){G.inbound=null;G.order={type:'hold'};}
 /* 2026-12-10 #102 (expectation changed): the 12-10 test Dreadnought sinks the other at 15 km with its first volley at 5.25 s, at the contact stage 3, before its side tracks it
    (stage 4: no lock yet), which the old test ship's volley did not. u's fire is held until its side tracks f (stage 6 within the minute), then let go: the lock is what is tested */
 R.orderUnit(w,u.id,{fire:false});for(let i=0;i<240&&R.contactStage(w,0,f)<C.GUN_LOCK.stage;i++)R.tick(w,.25);assert.ok(R.contactStage(w,0,f)>=C.GUN_LOCK.stage&&!f.dead,'tracked with u\'s fire held');R.orderUnit(w,u.id,{fire:true});
 let locked=false;for(let i=0;i<240&&!locked;i++){R.tick(w,.25);locked=!!u.gunLock;}
 assert.ok(locked,'u locks f once its side tracks it');assert.ok(R.contactStage(w,0,f)>=C.GUN_LOCK.stage,'a lock needs the track stage');
 const c=R.contactOf(w,1,u.id);assert.ok(c&&Number.isFinite(c.lockMark),'f\'s side marks the locking ship');assert.ok(R.contactStage(w,1,u)>=C.GUN_LOCK.markStage,'at least where it is (概略位置)');
 assert.ok(c.est&&Math.hypot(c.est[0]-u.pos[0],c.est[2]-u.pos[2])<2000,'the mark is where the ship is');
 assert.ok(w.events.some(e=>e.side===1&&/ロックされた/.test(e.text)),'the locked side is told');
});

// Physics review 2026-12-06: a lock's mark on a ship its target's side had never seen was dropped by the next sensor step, and the log said
// 「ロックされた」 every step while the lock lasted.
test('on the strategic map: a lock from a ship never seen is marked where it is for GUN_LOCK.markS, told once',()=>{
 const p=design().profile,w=R.createWorld({region:'kuat',seed:13,designs:[{key:'own',name:'Own',p,info:{capital:false,sensor:1}},{key:'enemy',name:'Enemy',p:JSON.parse(JSON.stringify(p)),info:{capital:false,sensor:1}}],sides:[{faction:'rebel',ai:false},{faction:'empire',ai:false}],fleets:[[{design:'own',air:[],ground:[],troops:0}],[{design:'enemy',air:[],ground:[],troops:0}]]});
 const u=[...w.units.values()].find(x=>x.side===0),f=[...w.units.values()].find(x=>x.side===1);
 Object.assign(f,{sys:u.sys,pos:[u.pos[0]+3e6,u.pos[1],u.pos[2]],warp:null,jump:null});/* far beyond what f's sensors find */
 const us=[...w.units.values()].filter(x=>x.sys===u.sys);w.sides[1].tc?.delete(u.id);
 const at=u.pos.slice(),t0=w.time;u.gunLock={target:f.id,since:t0,at:t0};
 for(let i=0;i<4;i++){R.gunLockMark(w,u,f);w.time+=1;R.sensorTick(w,u.sys,us);const c=R.contactOf(w,1,u.id);assert.ok(c,'the mark stays while the lock lasts ('+i+')');assert.ok(R.contactStage(w,1,u)>=C.GUN_LOCK.markStage);assert.deepEqual(c.est,at,'where the lock showed it');}
 assert.equal(w.events.filter(e=>/ロックされた/.test(e.text)).length,1,'told once');
 // Opus review 2026-12-06: the readers of a contact's stage count the mark: an attack on it moves to where it is (not a search that holds still),
 // and the locked side counts the system as one it has seen (the shield deploys, sideSeenSystems).
 {const q=R.perceivedOrder(w,1,u.sys,{type:'attack',target:u.id});assert.equal(q.type,'move','an attack on the mark goes where it is');assert.deepEqual(q.point,at);
  w._stowSeen=null;assert.ok(R.sideSeenSystems(w,1).has(u.sys),'the locked side has seen the system');}
 delete u.gunLock;const last=w.time-1;
 while(w.time<last+C.GUN_LOCK.markS-.5){w.time+=1;R.sensorTick(w,u.sys,us);assert.ok(R.contactStage(w,1,u)>=C.GUN_LOCK.markStage,'kept GUN_LOCK.markS after the lock at '+(w.time-last));}
 w.time=last+C.GUN_LOCK.markS+1;R.sensorTick(w,u.sys,us);assert.ok(R.contactStage(w,1,u)<C.GUN_LOCK.markStage,'then let go');
});
// Physics review 2026-12-06: on the strategic map a target the side knows only at 概略位置 was chosen for the directed guns' prospect though no
// lock could come (the lock needs 追跡), and the ship held fire on it. While Core.withGunProspect is set, the prospect counts only what it allows.
test('the prospect counts a directed gun only at a target the ship may lock, while a prospect rule is set',()=>{
 const u=gunUnit('a'),t=unit('b',1),dir=mounts(u).find(m=>C.mountDirected(u,m)===true),far=C.FIRE_CONTROL.visualM*5;
 assert.equal(C.mountFireGate(u,t,dir,far,true),1,'no rule: the prospect counts it (the fleet battle)');
 assert.equal(C.withGunProspect(()=>false,()=>C.mountFireGate(u,t,dir,far,true)),0,'a target it may not lock: not counted');
 assert.equal(C.withGunProspect(x=>x===t,()=>C.mountFireGate(u,t,dir,far,true)),1,'one it may lock: counted');
 assert.equal(C.mountFireGate(u,t,dir,far,true),1,'the rule ends with the call');
});

// 2026-12-06 user「ロック可能なのはチャンネル枠数、敵として識別可能なのは枠数の2倍」「（ロックされた側は）艦、艦隊の戦力と規模、任務による」.
const dome=v=>({k:'sensor',name:'dome (test fixture)',size:v*1.04,trackVol:v,share:1,at:.5,domain:'main'});
const bare=()=>{const p=JSON.parse(JSON.stringify(design().profile));p.modules=p.modules.filter(m=>!(m.trackVol>0));return p;};
/* 2026-12-25 expectation changed (user「主砲管制枠の機能を無くす。今実装されてる「兵装を選べる」機能により同じTTごとに選んで射撃をする(それ以外は自動射撃)」, docs/main-gun-choice-2026-12-25.md):
   a gun lock needs and takes no tracking slot. Before, a ship with no slot, or with every slot on anti-air work, could lock nothing and never fired past its sight. */
// 2026-12-25 (user「チャンネル枠数の敵を検出してロックする。砲門数に制限は無くす」): the number of enemies locked at once now follows the slots (tests/gun-lock-slots-2026-12-25.cjs), but the locks are counted apart from the anti-air's and the radar missiles', and a ship without a slot still locks the one it fires at: what is asserted here holds.
test('a gun lock needs no tracking slot and takes none: a ship without an outside sensor locks, and the radar missiles keep every slot',()=>{
 const t=unit('b',1),u0=C.fleetUnit('z','nebulonb',bare(),0);assert.equal(C.shipTrackSlots(u0),0);assert.equal(C.gunLockStep(u0,t,0),false,'the lock starts');assert.equal(u0.gunLock.target,'b');assert.equal(C.gunLockStep(u0,t,C.GUN_LOCK.acquireS),true,'held with no slot at all');
 const u=unit('a'),n=C.shipTrackSlots(u);assert.ok(n>=1);u.aaUsed=n;assert.equal(C.gunLockStep(u,t,0),false);assert.equal(C.gunLockStep(u,t,C.GUN_LOCK.acquireS),true,'held with every slot on anti-air work');
 u.aaUsed=n-1;const b={time:C.GUN_LOCK.acquireS,missiles:[{from:'a',shipGuide:'radar',n:1,target:'c'}]};assert.deepEqual([...C.shipTrackKeep(b,u)],['c'],'the last slot guides the missile');
 assert.deepEqual([...C.shipTracked(b,u)],['c'],'the slots in use do not count the lock');
 assert.equal(C.identifyCapacity(u),2*C.shipTrackSlots(u),'it can identify twice its slots');assert.equal(C.identifyCapacity(u0),0);
});
test('2026-12-25: a lock from before the player took the ship over is let go of; back with its crew it locks anew',()=>{
 const imperial=JSON.parse(zlib.gunzipSync(fs.readFileSync(path.join(root,'data/examples/imperial/prepared.json.gz')))).profile/* a ship of guns that reach 8 km */,u=C.fleetUnit('a','imperial',imperial,0),t=C.fleetUnit('b','imperial',imperial,1);u.pos=[0,0,0];t.pos=[8000,0,0];for(const x of [u,t])x.order={...x.order,type:'hold',fire:x===u};const w=C.fleetBattle([u,t]);w.phase='run';const A=w.units[0],B=w.units[1];
 for(let i=0;i<2;i++)C.fleetTick(w,.5);assert.equal(A.gunLock?.target,'b');A.manual=true;for(let i=0;i<8;i++)C.fleetTick(w,.5);assert.equal(A.gunLock,undefined);
 A.manual=false;C.fleetTick(w,.5);assert.equal(A.gunLock?.target,'b');assert.equal(C.gunLockHeld(A,B),false,'not at once');for(let i=0;i<4;i++)C.fleetTick(w,.5);assert.equal(C.gunLockHeld(A,B),true);
});
test('on the strategic map a side identifies at most twice its ships\' slots; the rest stay at 追跡',()=>{
 const run=v=>{const p1={...bare(),modules:[...bare().modules,dome(v)]};
  const w=R.createWorld({region:'kuat',seed:13,designs:[{key:'own',name:'Own',p:p1,info:{capital:false,sensor:1}},{key:'enemy',name:'Enemy',p:bare(),info:{capital:false,sensor:1}}],sides:[{faction:'rebel',ai:false},{faction:'empire',ai:false}],fleets:[[{design:'own',air:[],ground:[],troops:0}],[1,2,3,4].map(()=>({design:'enemy',air:[],ground:[],troops:0}))]});
  const u=[...w.units.values()].find(x=>x.side===0),F=[...w.units.values()].filter(x=>x.side===1);
  F.forEach((f,i)=>{Object.assign(f,{sys:u.sys,pos:[u.pos[0]+8000+i*1500,u.pos[1],u.pos[2]+i*2000],warp:null,jump:null});const g=w.groups.get(f.group);if(g){g.sys=u.sys;g.inbound=null;}R.orderUnit(w,f.id,{fire:false});});
  R.orderUnit(w,u.id,{fire:false});for(let i=0;i<240;i++)R.tick(w,.25);
  return {cap:C.identifyCapacity(u),st:F.map(f=>R.contactOf(w,0,f.id)?.st||0)};};
 const one=run(5000);assert.equal(one.cap,2);assert.equal(one.st.filter(s=>s>=5).length,2,'1 slot: two identified '+one.st);assert.ok(one.st.every(s=>s>=4),'the others held at 追跡 '+one.st);
 const two=run(10000);assert.equal(two.cap,4);assert.equal(two.st.filter(s=>s>=5).length,4,'2 slots: all four '+two.st);
});
test('a locked AI task group fights or leaves by its odds (the ship, the fleet) and its mission',()=>{
 const mk=(n,ai=true)=>{const p=design().profile,w=R.createWorld({region:'kuat',seed:13,sensors:false,designs:[{key:'own',name:'Own',p,info:{capital:false,sensor:1}},{key:'enemy',name:'Enemy',p:JSON.parse(JSON.stringify(p)),info:{capital:false,sensor:1}}],sides:[{faction:'rebel',ai:false},{faction:'empire',ai}],fleets:[Array.from({length:n},()=>({design:'own',air:[],ground:[],troops:0})),[{design:'enemy',air:[],ground:[],troops:0}]]});
  const A=[...w.units.values()].filter(x=>x.side===0),f=[...w.units.values()].find(x=>x.side===1),g=w.groups.get(f.group);
  A.forEach((a,i)=>Object.assign(a,{sys:A[0].sys,pos:[A[0].pos[0]+i*600,A[0].pos[1],A[0].pos[2]],warp:null,jump:null}));Object.assign(f,{sys:A[0].sys,pos:[A[0].pos[0]+15000,A[0].pos[1],A[0].pos[2]],warp:null,jump:null});g.sys=f.sys;g.inbound=null;g.order={type:'auto'};
  f.gunWarn={from:A[0].id,at:w.time};const us=[...w.units.values()].filter(x=>x.sys===f.sys);return {w,g,f,L:A[0],us,act:()=>R.lockResponse(w,f.sys,us,g,[f])};};
 {const s=mk(1);assert.equal(s.act(),'fight','one against one (odds 1, a battle group needs 0.8): it turns on the ship that locks it');assert.deepEqual({...s.g.auto},{type:'attack',target:s.L.id});
  assert.equal(s.act(),'fight','answered once per locking ship');}
 {const s=mk(3);assert.equal(s.act(),'leave','one against three: it leaves');assert.ok(s.w.events.some(e=>/ロックされ(離脱|退避)/.test(e.text)),'and says so');assert.ok(s.g.lockAnswer.odds<.8);}
 {const s=mk(1);s.g.convoy=true;assert.equal(R.lockMission(s.w,s.g),'convoy');assert.equal(s.act(),'leave','a convoy does not take the fight');}
 {const s=mk(1);s.g.role='recon';assert.equal(s.act(),'leave','scouts slip away unless overwhelming (3)');}
 {const s=mk(3,false);assert.equal(s.act(),'fight','a player\'s group left to itself answers the lock, it does not run on its own');}
 {const s=mk(1);s.f.gunWarn={from:s.L.id,at:s.w.time-C.GUN_LOCK.markS-1};assert.equal(s.act(),null,'an old lock: no answer');}
 // physics review 2026-12-06: a group that left did not hold it (back after GUN_LOCK.markS, locked again, away again, for ever)
 {const s=mk(3);s.f.p={...s.f.p,hyper:null};s.f.info={...s.f.info,hyper:null};s.w.sides[1].brain={fled:new Map()};assert.equal(s.act(),'leave');const away=s.g.lockAnswer.away;
  assert.ok(away,'no hyperdrive: it moves off');{delete s.f.gunWarn;s.w.time+=C.GUN_LOCK.markS*3;s.g.auto={type:'attack',target:s.L.id};assert.equal(s.act(),'leave','held past the lock');assert.equal(s.g.auto,away,'still on the way off');}
  assert.equal(s.w.sides[1].brain.fled.get(s.g.id).length,1,'counted as a break-off');
  s.w.time+=R.LOCK_ANSWER.holdS+1;delete s.f.gunWarn;assert.equal(s.act(),null,'then let go');
  s.w.sides[1].brain.fled.set(s.g.id,[s.w.time,s.w.time]);s.f.gunWarn={from:s.L.id,at:s.w.time};assert.equal(s.act(),'fight','after enough break-offs this hour it stands');
  const t=mk(1);t.g.lockAnswer={from:t.L.id,sys:'elsewhere',at:t.w.time,act:'leave',away:{type:'move'}};delete t.f.gunWarn;assert.equal(t.act(),null,'an answer made in another system is dropped');}
});
