// 2026-12-07 Q-5 (docs/judgment-audit-2026-12-04.md; user: 着艦を待ってから跳ぶ): on the strategic map a jump order used to take a
// carrier's small ships within RULES.carryRange aboard at once, without the docking procedure (recoverCarried). Now they are called
// back through the docking procedure (a mouth they fit, hangar room, one ship per mouth) and the jump waits until none is still docking.
// tests/strategic-dock-order.cjs covers docking on the venator/cr90 examples and cannot run while there are no examples (since
// 2026-12-05); this file uses the user's Dreadnought-class (see below) as the carrier and as the carried ship, with the hangar mouth
// fixture of tests/ship-dock.cjs.
const fs=require('node:fs'),path=require('node:path'),zlib=require('node:zlib'),assert=require('node:assert/strict'),{test}=require('node:test');
const root=path.resolve(process.env.KS_TEST_ROOT||path.join(__dirname,'..')),{C,R}=require(path.join(root,'scripts/update-ship-examples.cjs')).loadRuntime(root);
const plain=v=>JSON.parse(JSON.stringify(v));
// 2026-12-09: both ships are the Dreadnought-class the user rebuilt (tests/helpers/user-dreadnought.cjs), in place of the old examples (user 2026-12-08「旧作例を使った試験はやめて」).
const profile=()=>require('./helpers/user-dreadnought.cjs').design(C).profile;
const MOUTH={hatchId:99,p:[3000,0,0],n:[1,0,0],ax:[0,0,1],o:[1500,800],r:1,in:[1750,0,0],d:1250,sl:0,bs:[2500,1000,1600]};
// One group: the carrier at the origin and one ship of its own (launched: carrier set, not aboard) `dist` metres ahead of its bow.
// (Written for the archived Nebulon-B, which lost power after about 250 s; kept for the Dreadnought-class:) the fixture keeps
// the run short: the carried ship starts 1.6 km out from the mouth.
/* 2026-12-17 R24 turret swap (user「R まで」: guns engage out to the R24 half-energy distance R, e.g. 175TT 1,518 km): old the enemy 200 km off was out of reach of every gun; now 200 km is inside R (in losing() the guest was sunk in the first tick and the host at 117 s), so 'far off, out of reach' is placed beyond the largest R of the fixture's guns */
const FAR=5e6;
function world({dist=4600,slots=4000,battle=false,extra=false}={}){
 const hp=plain(profile());hp.mouths=[plain(MOUTH)];
 const host={key:'host',name:'Host',p:hp,info:{capital:true,sensor:1,hyper:1,hangarCap:slots}},small={key:'guest',name:'Guest',p:plain(profile()),info:{capital:false,sensor:1,hyper:1}};
 const w=R.createWorld({region:'kuat',seed:5,sensors:false,designs:[host,small],sides:[{faction:'rebel',ai:false},{faction:'empire',ai:false}],fleets:[[{design:'host',air:[],ground:[],troops:0},{design:'guest',air:[],ground:[],troops:0},...(extra?[{design:'guest',air:[],ground:[],troops:0}]:[])],[{design:'guest',air:[],ground:[],troops:0}]]})/* an enemy ship somewhere, so the game is not over at once (w.result stops the clock) */;
 const us=[...w.units.values()].filter(u=>u.side===0),h=us.find(u=>u.key==='host'),x=us.find(u=>u.key==='guest'),g=w.groups.get(h.group);
 if(x.group!==g.id){const o=w.groups.get(x.group);o.units=o.units.filter(i=>i!==x.id);g.units.push(x.id);x.group=g.id;}
 Object.assign(h,{pos:[0,0,0],yaw:0,velocity:[0,0,0]});Object.assign(x,{pos:[dist,0,0]/* ahead of the bow mouth (the fixture's mouth is 3 km off the bow, opening forward): it flies in along the mouth's axis */,yaw:Math.PI,velocity:[0,0,0],sys:h.sys,carrier:h.id,status:'ready'});
 for(const u of [h,x])R.orderUnit(w,u.id,{type:'hold'});
 const home=g.sys,foe=[...w.units.values()].find(u=>u.side===1),dest=w.sector.systems[home].links.map(i=>w.sector.edges[i]).map(q=>q.a===home?q.b:q.a).find(s=>s!==foe.sys);
 assert.notEqual(foe.sys,home,'the enemy is elsewhere');assert.ok(!w.result);assert.ok(dest!=null);
 if(battle){/* the enemy ship in the same system, far off (out of reach of every gun): a battle is open there (w.battles) */const fg=w.groups.get(foe.group);foe.sys=fg.sys=home;Object.assign(foe,{pos:[FAR,0,0],velocity:[0,0,0]});R.orderUnit(w,foe.id,{type:'hold'});R.tick(w,.25);assert.ok(w.battles.has(home),'a battle in the system');}
 let y=null;if(extra){/* (regression review) one more ship of ours, nothing carried, in a task group of its own 5 km astern */y=us.find(u=>u.key==='guest'&&u!==x);if(y.group===g.id){const k=R.splitGroup(w,g.id,[y.id]);assert.ok(k);}Object.assign(y,{pos:[-5000,0,0],yaw:0,velocity:[0,0,0],sys:h.sys,carrier:null,status:'ready'});R.orderUnit(w,y.id,{type:'hold'});assert.notEqual(y.group,g.id);}
 return {w,h,x,g,dest,home,y};
}
const run=(w,seconds,until)=>{for(let t=0;t<seconds;t+=.25){R.tick(w,.25);if(until?.())return t;}return null;};
test('a jump order calls a carried ship within reach back through the docking procedure and waits for it (Q-5)',()=>{
 const {w,h,x,g,dest}=world();assert.equal(R.dockCheck(w,x.id,h.id).ok,true,'the fixture ship can dock');
 const r=R.orderJump(w,g.id,dest);assert.equal(r.ok,true);assert.equal(r.deferred,true,'the jump waits');assert.deepEqual(plain(r.docking),[x.id]);
 assert.notEqual(x.status,'carried','not aboard at once');assert.equal(x.order.type,'dock');assert.equal(x.order.target,h.id);assert.equal(g.spool,null,'no spool yet');
 assert.ok(w.events.some(e=>/着艦を待って出発/.test(e.text)));
 // The run stops when the jump's spool begins (the jump itself is not run to the end here).
 let aboardAt=null;const t=run(w,600,()=>{if(aboardAt==null&&x.status==='carried')aboardAt=w.time;return g.spool!=null;});
 assert.ok(t!=null,'the spool began');assert.ok(aboardAt!=null,'it went aboard by docking first: '+aboardAt+' s, spool at '+w.time+' s');assert.ok(aboardAt>=2,'it flew in: '+aboardAt+' s')/* 2026-12-09: was > 5 s for the old GR-75 example; the Dreadnought-class of the fixture flies the 1.6 km to the mouth and is aboard at 2.75 s (measured), still by the docking procedure (the event below) and not at the order */;
 assert.ok(w.events.some(e=>/格納庫に入渠/.test(e.text)),'the docking event');assert.equal(x.status,'carried');assert.equal(x.carrier,h.id);assert.ok(!g.units.includes(x.id),'aboard, not a ship of the group');
 assert.equal(g.waitJump,null);assert.equal(g.dockWait,null);assert.equal(h.jump?.phase,'spool');
});
test('a carried ship beyond RULES.carryRange is not waited for (unchanged: it jumps with the group on its own drive)',()=>{
 const {w,x,g,dest}=world({dist:R.RULES.carryRange+4000});const r=R.orderJump(w,g.id,dest);assert.equal(r.ok,true);assert.ok(!r.deferred,'no wait');assert.ok(g.spool,'spooling');assert.notEqual(x.order.type,'dock');assert.notEqual(x.status,'carried');
});
test('a carried ship that cannot dock (no hangar room) is not waited for and is not taken aboard (it used to go aboard at once)',()=>{
 const {w,h,x,g,dest}=world({slots:0});assert.equal(R.dockCheck(w,x.id,h.id).ok,false);const r=R.orderJump(w,g.id,dest);
 assert.equal(r.ok,true);assert.ok(!r.deferred);assert.notEqual(x.status,'carried');assert.ok(g.units.includes(x.id),'it stays in the group');
});
test('cancelling the waiting jump clears the wait, so a later order waits its own full time',()=>{
 const {w,g,dest}=world();assert.equal(R.orderJump(w,g.id,dest).deferred,true);assert.ok(g.dockWait);assert.equal(R.cancelJump(w,g.id),true);assert.equal(g.dockWait,null);
});
test('in a system with a battle the docked ship is not launched again while the jump waits (physics review 2026-12-07)',()=>{
 const {w,h,x,g,dest}=world({battle:true});assert.equal(R.dockCheck(w,x.id,h.id).ok,true);const r=R.orderJump(w,g.id,dest);assert.equal(r.deferred,true);
 const launched=()=>w.events.filter(e=>/から搭載艦 .*が発進/.test(e.text)).length,before=launched();let aboardAt=null,left=0,was=x.status;
 const t=run(w,600,()=>{if(aboardAt==null&&x.status==='carried')aboardAt=w.time;if(was==='carried'&&x.status!=='carried')left++;was=x.status;return g.spool!=null;});
 assert.ok(aboardAt!=null,'it docked');assert.equal(left,0,'it stayed aboard once docked');assert.equal(launched(),before,'no launch while the jump waits');
 assert.ok(t!=null&&w.time-aboardAt<=R.RULES.dockWaitStep*2+1,'the spool began within a retry step of the docking: aboard '+aboardAt+' s, spool '+w.time+' s');assert.equal(g.dockWait,null);assert.equal(x.status,'carried');
});
test('a waiting jump whose retry fails ends the docking wait; a later order waits its own full time (physics review 2026-12-07)',()=>{
 const {w,h,x,g,dest}=world();assert.equal(R.orderJump(w,g.id,dest).deferred,true);const t0=g.dockWait.t0,at=x.pos.slice();
 h.manual=true/* the player takes the helm: the retry is refused */;run(w,R.RULES.dockWaitStep+.5);assert.equal(g.waitJump,null);assert.equal(g.dockWait,null,'the wait is over');
 delete h.manual;x.pos=at;x.velocity=[0,0,0];x.status='ready'/* 2026-12-21 #170 (fixture changed): at the new thrust it was aboard within the retry step; it is put back where it was */;w.time+=1000/* well past DOCK_GIVE_UP_S from the first wait */;const r=R.orderJump(w,g.id,dest);assert.equal(r.deferred,true,'it waits again');assert.ok(g.dockWait.t0>t0+999,'its own start');
});
test('a carried ship on its own jump, warp or flown by the player is not called back (physics review 2026-12-07)',()=>{
 // The carried ship is taken out of the carrier's group (as one moved to another task group): a ship of the group itself that is flown
 // makes the order fail before the docking wait ("操艦中の艦があります"), which would not test the exclusion.
 const apart=()=>{const f=world();f.g.units=f.g.units.filter(i=>i!==f.x.id);f.x.group=null;return f;};
 {const {w,x,g,dest}=apart();const r=R.orderJump(w,g.id,dest);assert.equal(r.deferred,true,'control: out of the group, it is still called back');assert.equal(x.order.type,'dock');}
 for(const flag of ['manual','warp','jump']){const {w,x,g,dest}=apart();x[flag]=flag==='manual'?true:{};const r=R.orderJump(w,g.id,dest);assert.equal(r.ok,true,flag);assert.ok(!r.deferred,flag+': no wait');assert.notEqual(x.order?.type,'dock',flag);}
});
// Regression review 2026-12-07 (J12-b): the wait (g.dockWait) through a task group split or merge while it lasts. The strategic map's
// world is not saved anywhere (only designs are; no world serializer in js/core.js or js/app.js), so a reload cannot carry a wait.
test('a split while the jump waits: the docking ship split off still docks and the carrier\'s group jumps after it (regression review)',()=>{
 const {w,h,x,g,dest}=world();assert.equal(R.orderJump(w,g.id,dest).deferred,true);
 const k=R.splitGroup(w,g.id,[x.id]);assert.ok(k,'split off');assert.ok(!k.dockWait&&!k.waitJump,'the new group carries no wait');assert.ok(g.dockWait&&g.waitJump,'the carrier\'s group still waits');
 let aboardAt=null;const t=run(w,600,()=>{if(aboardAt==null&&x.status==='carried')aboardAt=w.time;return g.spool!=null;});
 assert.ok(aboardAt!=null,'it docked');assert.ok(t!=null,'the carrier\'s group spooled');assert.equal(g.dockWait,null);assert.equal(x.status,'carried');
});
test('a split taking the carrier away: the ship left behind stops waiting at the next retry and jumps on its own drive (regression review)',()=>{
 const {w,h,x,g,dest}=world();assert.equal(R.orderJump(w,g.id,dest).deferred,true);
 const k=R.splitGroup(w,g.id,[h.id]);assert.ok(k);assert.deepEqual(plain(g.units),[x.id]);
 run(w,R.RULES.dockWaitStep*2+1);assert.equal(g.waitJump,null,'the retry ran');assert.equal(g.dockWait,null,'no wait left: its carrier is no longer in the group');
 assert.ok(g.spool,'it spools on its own drive');assert.notEqual(x.order?.type,'dock','the call back ended');assert.ok(!k.dockWait&&!k.waitJump&&!k.spool,'the carrier\'s new group was never ordered');
});
test('merges while the jump waits: absorbing another group keeps the wait; being absorbed drops the order with the group, as a waitJump always went (regression review)',()=>{
 {const {w,h,x,g,dest,y}=world({extra:true}),k=w.groups.get(y.group);assert.equal(R.orderJump(w,g.id,dest).deferred,true);const before=JSON.stringify(g.dockWait);
  assert.equal(R.mergeGroups(w,g.id,k.id),true);assert.ok(g.units.includes(y.id));assert.equal(JSON.stringify(g.dockWait),before,'the wait stays with the group that absorbs');
  let aboardAt=null;const t=run(w,600,()=>{if(aboardAt==null&&x.status==='carried')aboardAt=w.time;return g.spool!=null;});assert.ok(aboardAt!=null&&t!=null,'it docks, then the merged group spools');assert.equal(g.dockWait,null);assert.equal(y.jump?.phase,'spool','the ship merged in jumps with it');}
 {const {w,h,x,g,dest,y}=world({extra:true}),k=w.groups.get(y.group);assert.equal(R.orderJump(w,g.id,dest).deferred,true);
  assert.equal(R.mergeGroups(w,k.id,g.id),true);assert.ok(!w.groups.has(g.id),'merged away');assert.ok(!k.dockWait&&!k.waitJump,'the order went with the group');
  run(w,600,()=>x.status==='carried');assert.equal(x.status,'carried','the docking order still ends aboard');run(w,R.RULES.dockWaitStep*3+1);assert.equal(k.spool??null,null,'no jump');assert.ok(!h.jump,'the carrier stays');}
});
// Opus review of J12-b (F2): a wait goes on through a deferral of another kind. A side-step (AI_SIDESTEP.retry, 30 s) or a craft wait (10 s)
// sets the retry further off than 3 dock-wait steps without touching the wait; the retry then took the wait for one that had ended and
// counted DOCK_GIVE_UP_S again from there (and announced the departure again).
test('a wait keeps its start through a longer deferral of another kind (a craft wait\'s or a side-step\'s retry), and does not announce itself again',()=>{
 const {w,x,g,dest}=world();assert.equal(R.orderJump(w,g.id,dest).deferred,true);const t0=g.dockWait.t0,said=()=>w.events.filter(e=>/着艦を待って出発/.test(e.text)).length,n0=said();
 g.waitJump={dest,at:w.time+10}/* as a craft wait sets it (orderJump; a side-step: 30 s) */;const far=[...x.pos];run(w,10.5,()=>{Object.assign(x,{pos:[...far],velocity:[0,0,0]});return false;})/* 2026-12-09: the fixture's Dreadnought-class would be aboard in under 3 s (the old GR-75 took longer than this wait); it is held where it started so that it is still docking when the longer retry comes */;
 assert.ok(g.dockWait,'still waiting: '+x.status+' '+x.order?.type);assert.equal(g.dockWait.t0,t0,'its start is kept (was counted again from the retry)');assert.equal(said(),n0,'not announced again');
 assert.ok(g.waitJump&&g.waitJump.at<=w.time+R.RULES.dockWaitStep+1e-9,'retried every step again');
});
test('an AI group\'s count of side-steps is kept while it waits for its docking ships, and starts again once it goes on',()=>{
 const {w,h,x,g,dest}=world();const S=w.sector.systems,next=R.routeItinerary?.(w.sector,g.sys,dest)?.segments?.[0]?.path?.[1]??dest,a=S[g.sys].pos,b=S[next].pos,L=Math.hypot(b[0]-a[0],b[1]-a[1]),v=[(b[0]-a[0])/L,0,(b[1]-a[1])/L];
 const foe=[...w.units.values()].find(u=>u.side===1),fg=w.groups.get(foe.group);foe.sys=fg.sys=g.sys;Object.assign(foe,{pos:h.pos.map((q,i)=>q+v[i]*9e4)/* 90 km out on the departure line */,velocity:[0,0,0]});R.orderUnit(w,foe.id,{type:'hold'});
 w.sides[0].ai=true;assert.ok(R.departureWarning(w,g.id,dest),'a fleet it knows of on its departure line');
 g.sidestepTries=3/* its side-steps used up (AI_SIDESTEP.tries) */;const r=R.orderJump(w,g.id,dest);assert.equal(r.deferred,true);assert.deepEqual(plain(r.docking),[x.id],'it waits for the docking ship');
 assert.equal(g.sidestepTries,3,'the count is kept (was reset to 0 here: three more side-steps on every retry)');assert.equal(g.sidestep,null,'it stands while it waits');
 // Once nothing is docking any more it goes on, and the count starts again for the next system.
 x.status='carried';x.order={type:'hold'};const r2=R.orderJump(w,g.id,dest);w.sides[0].ai=false;assert.equal(r2.ok,true);assert.ok(!r2.deferred,'it goes on');assert.equal(g.sidestepTries,0);assert.ok(g.spool);
});
// Opus review of J12-b (F3): an AI group losing a battle was ordered to retreat (and the flight announced and counted) again at every
// decision while it waited for its docking ships: two flights counted for one (P.stand 2), and no other flight that hour.
// An AI carrier group (side 1: the carrier and one ship of its own 1.6 km off the mouth) in a battle against four ships far off.
function losing(){
 const hp=plain(profile());hp.mouths=[plain(MOUTH)];
 const host={key:'host',name:'Host',p:hp,info:{capital:true,sensor:1,hyper:1,hangarCap:4000}},small={key:'guest',name:'Guest',p:plain(profile()),info:{capital:false,sensor:1,hyper:1}},big={key:'big',name:'Big',p:plain(profile()),info:{capital:true,sensor:1,hyper:1}};
 const w=R.createWorld({region:'kuat',seed:5,sensors:false,designs:[host,small,big],sides:[{faction:'rebel',ai:false},{faction:'empire',ai:true}],fleets:[Array.from({length:4},()=>({design:'big',air:[],ground:[],troops:0})),[{design:'host',air:[],ground:[],troops:0},{design:'guest',air:[],ground:[],troops:0}]]});
 const them=[...w.units.values()].filter(u=>u.side===1),h=them.find(u=>u.key==='host'),x=them.find(u=>u.key==='guest'),g=w.groups.get(h.group);
 if(x.group!==g.id){const o=w.groups.get(x.group);o.units=o.units.filter(i=>i!==x.id);g.units.push(x.id);x.group=g.id;}
 Object.assign(h,{pos:[0,0,0],yaw:0,velocity:[0,0,0]});Object.assign(x,{pos:[4600,0,0],yaw:Math.PI,velocity:[0,0,0],sys:h.sys,carrier:h.id,status:'ready'});
 for(const [i,u] of [...w.units.values()].filter(u=>u.side===0).entries()){const ug=w.groups.get(u.group);u.sys=ug.sys=h.sys;Object.assign(u,{pos:[FAR,0,i*3000],velocity:[0,0,0]});R.orderUnit(w,u.id,{type:'hold'});}
 w.sides[1].home=w.sides[1].home.filter(i=>i!==h.sys)/* 2026-12-28 (expectation changed): at a home system the computer stands till half of its strength is lost (docs/fleet-roles-relief-2026-12-28.md, guards); these battles are about a retreat, so they are fought elsewhere */;
 for(const u of [h,x])R.orderUnit(w,u.id,{type:'hold'});
 return {w,h,x,g};
}
test('an AI carrier group losing a battle is ordered to retreat once while it waits for its docking ship',()=>{
 const {w,h,x,g}=losing();
 // 2026-12-09 (reviews): the fixture's Dreadnought-class would be aboard in under 3 s and the test passed without the fix; the carried ship is
 // held where it started, and the run covers the decision that orders the retreat (after P.minFight) and at least two more.
 const off=x.pos.map((v,i)=>v-h.pos[i]);run(w,155,()=>{if(x.status!=='carried')Object.assign(x,{pos:h.pos.map((v,i)=>v+off[i]),velocity:[...(h.velocity||[0,0,0])]});return false;})/* 2026-12-10 #102 (expectation changed): the carried ship is held where it started from its carrier, not in space — the carrier closes on it (1.86 km in the 155 s with the 12-10 test ship) and it went aboard at 106.75 s, so the group no longer waited *//* five decisions of the AI (every RULES.aiStrategic s) */;assert.ok(w.battles.has(h.sys)&&!w.result,'the battle goes on');
 const fled=w.events.filter(e=>e.text===`${g.name} が撤退を開始`).length,first=w.events.find(e=>e.text===`${g.name} が撤退を開始`);assert.ok(g.dockWait&&!g.spool,'it still waits for the docking ship');assert.ok(first&&w.time-first.t>=2*R.RULES.aiStrategic,'at least two decisions after the retreat order: '+first?.t+' / '+w.time);
 assert.equal(fled,1,'one retreat order (was one at every decision while it waited)');assert.equal((w.sides[1].brain.fled.get(g.id)||[]).length,1,'counted once');
});
// Review 2026-12-09: only a group whose own jump order is put off is left out of the retreat. One merely held back to arrive together with
// others (bodyJump, orderCtgJump: a waitJump and nothing else) is still ordered to retreat from a losing battle, as before J12-b.
test('an AI group held back only to arrive together with others is still ordered to retreat from a losing battle',()=>{
 const {w,h,x,g}=losing();x.status='carried';x.sys=null;g.units=g.units.filter(i=>i!==x.id)/* its ship aboard: nothing to dock */;
 const far=w.sector.systems.findIndex((s,i)=>i!==g.sys);g.waitJump={dest:far,at:w.time+1e5};
 run(w,155);const fled=w.events.filter(e=>e.text===`${g.name} が撤退を開始`).length;assert.ok(fled>=1,'the retreat is ordered: '+fled);
});
// Review 2026-12-09: a direct order given while a retry is pending goes on at once; the pending retry must not send the group to the
// earlier destination after it arrives.
test('a jump that goes on drops a retry left pending by an earlier order',()=>{
 const {w,x,g,dest,home}=world();assert.equal(R.orderJump(w,g.id,dest).deferred,true);x.status='carried';x.order={type:'hold'}/* aboard before the retry comes */;
 const other=w.sector.systems[home].links.map(i=>w.sector.edges[i]).map(q=>q.a===home?q.b:q.a).find(s=>s!==dest)??dest;
 const r=R.orderJump(w,g.id,other);assert.equal(r.ok,true);assert.ok(!r.deferred);assert.ok(g.spool);assert.equal(g.waitJump,null,'no retry left for '+dest);assert.equal(g.dockWait,null);
});
// Review 2026-12-09: a ship called back for the jump that gives the docking up (here: its carrier is taken out of the group and jumps)
// follows its group again instead of standing still.
test('a ship called back for the jump goes back to following its group when the docking is given up',()=>{
 const {w,h,x,g,dest}=world();R.orderUnit(w,x.id,{type:'group'});assert.equal(x.order.type,'group');
 assert.equal(R.orderJump(w,g.id,dest).deferred,true);assert.equal(x.order.type,'dock');assert.equal(x.order.resume,'group');
 const far=[...x.pos];h.jump={phase:'spool',t:0,dest}/* the docking's host is leaving: dockTick gives the docking up */;run(w,.5,()=>{Object.assign(x,{pos:[...far],velocity:[0,0,0]});return false;});
 assert.equal(x.order.type,'group','it follows the group again (was left on hold)');assert.equal(x.order.resume,undefined);assert.equal(x.order.recall,undefined);
});
// Review 2026-12-09: another order given to a ship being called back drops the order it was to go back to.
test('a new order to a ship being called back forgets the order it would have resumed',()=>{
 const {w,x,g,dest}=world();R.orderUnit(w,x.id,{type:'group'});assert.equal(R.orderJump(w,g.id,dest).deferred,true);assert.equal(x.order.resume,'group');
 R.orderUnit(w,x.id,{type:'hold'});assert.equal(x.order.type,'hold');assert.equal(x.order.resume,undefined);assert.equal(x.order.recall,undefined);
});
// Opus review of J12-b (F1): the jump button's toast read the order's next stop (r.next), which a waiting order does not have, and threw
// (TypeError) before it closed the destination choice; the withdraw button said 「準備 0 秒」. Run here on the page's own handlers.
test('the jump and withdraw buttons say what a waiting order waits for, and close the destination choice',()=>{
 const vm=require('node:vm'),app=fs.readFileSync(path.join(root,'js/app.js'),'utf8'),cut=(a,b)=>{const i=app.indexOf(a),j=app.indexOf(b,i+1);assert.ok(i>=0&&j>i,a);return app.slice(i,j);};
 const code=cut('function voyJumpWaitText(','\nfunction voyWithdraw(')+cut('\nfunction voyWithdraw(','\nfunction voySidebarClick(')+cut('\nfunction voyThrough(','\nfunction voyCtgOpsCard(')/* 2026-12-31 「それでも跳ぶ」 (docs/jump-blocked-2026-12-30.md) */+cut('\nfunction voySidebarClick(','\nfunction voyCenterOps(');
 for(const how of ['jump','withdraw']){
  const {w,x,g,dest}=world(),toasts=[],button={dataset:how==='jump'?{vact:'jump'}:{}};let rendered=0;
  const X=vm.createContext({R,C,toasts,voy:{w,sel:{group:g.id,dest},cmd:{type:'jump'},screen:'tac',tac:{sys:g.sys}},toast:t=>toasts.push(String(t)),esc:s=>String(s),voyClock:s=>Math.round(s)+' s',trialDurText:s=>Math.round(s)+' s',
   voyRenderSide(){rendered++;},voySelGroup:()=>g,voySelCtg:()=>null,voyTacSel:()=>({kind:'tg',g}),voySafe:()=>dest,voyCtgGroups:()=>[],voyGroupIn:()=>true,voySelect(){}});
  vm.runInContext(code,X);
  if(how==='jump')vm.runInContext('voySidebarClick({target:{closest:()=>b}})',Object.assign(X,{b:button}));else vm.runInContext('voyWithdraw()',X);
  assert.equal(toasts.length,1,how+': one toast');assert.match(toasts[0],/搭載艦 1 隻の着艦を待って出発/,how+': '+toasts[0]);assert.doesNotMatch(toasts[0],/準備 0/,how);
  assert.match(toasts[0],new RegExp(w.sector.systems[dest].name),how+': the destination');assert.equal(g.dockWait?.dest,dest,how+': the wait is on');assert.equal(x.order.type,'dock');assert.ok(rendered>=1,how+': the side panel is drawn again');
  if(how==='jump'){assert.equal(X.voy.sel.dest,null,'the destination choice is closed');assert.equal(X.voy.cmd,null);}
 }
});
