// 2026-12-06 gun control (user「砲管制も入れて」; the sensing request of 2026-11-25「主砲管制砲撃にはロックが必要」「ロックを行うと『どこから
// ロックされてるか』が敵にバレる」「撃つ砲を種類ごとに選べるように」, and the user's own record docs/handoff-2026-11-25/README.md §1–§2:
// ロック元は必ずマークする、ロックは個別の指定). A directed gun fires past eye range (FIRE_CONTROL.visualM) only at the target its ship holds a
// gun lock on (C.GUN_LOCK, after acquireS); the target is warned from the lock's first moment and, on the strategic map, its side marks the
// locking ship. The turbolasers have a switch of their own (order.laser). The numbers marked ★ in C.GUN_LOCK are this room's, not the user's.
const fs=require('node:fs'),path=require('node:path'),zlib=require('node:zlib'),assert=require('node:assert/strict'),{test}=require('node:test');
const root=path.resolve(process.env.KS_TEST_ROOT||path.join(__dirname,'..')),{C,R}=require(path.join(root,'scripts/update-ship-examples.cjs')).loadRuntime(root);
// A real design (an old saved one; the game has no example ships since 2026-12-05).
let made=null;const design=()=>{if(made)return made;const raw=JSON.parse(zlib.gunzipSync(fs.readFileSync(path.join(root,'assets/source/user-examples-2026-12-02/nebulonb.json.gz')))),ship=C.deserialize(raw.design||raw),S=C.computeStats(ship);return made={S,profile:C.fleetProfile(S,'nebulonb',ship)};};
const unit=(id,team=0)=>C.fleetUnit(id,'nebulonb',design().profile,team);
const mounts=u=>u.p.surface.mounts;
test('a directed gun fires past eye range only with its lock held; within eye range, and an undirected gun within it, without one',()=>{
 const u=unit('a'),t=unit('b',1),dir=mounts(u).find(m=>C.mountDirected(u,m)===true),eye=mounts(u).find(m=>C.mountDirected(u,m)===false);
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
 const u=unit('a'),t=unit('b',1),gun=mounts(u).find(m=>m.gun>0&&!(m.ion>0)&&!m.manualFire),d=C.FIRE_CONTROL.visualM*.5;assert.ok(gun);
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
 Object.assign(f,{sys:u.sys,pos:[u.pos[0]+15000,u.pos[1],u.pos[2]],warp:null,jump:null});const g=w.groups.get(f.group);if(g){g.sys=u.sys;g.inbound=null;}
 R.orderUnit(w,f.id,{fire:false});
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
 const u=unit('a'),t=unit('b',1),dir=mounts(u).find(m=>C.mountDirected(u,m)===true),far=C.FIRE_CONTROL.visualM*5;
 assert.equal(C.mountFireGate(u,t,dir,far,true),1,'no rule: the prospect counts it (the fleet battle)');
 assert.equal(C.withGunProspect(()=>false,()=>C.mountFireGate(u,t,dir,far,true)),0,'a target it may not lock: not counted');
 assert.equal(C.withGunProspect(x=>x===t,()=>C.mountFireGate(u,t,dir,far,true)),1,'one it may lock: counted');
 assert.equal(C.mountFireGate(u,t,dir,far,true),1,'the rule ends with the call');
});
