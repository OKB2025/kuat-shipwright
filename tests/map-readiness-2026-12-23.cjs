// 2026-12-23 (#184). Side effects of 「MGLT値は通常航行の最速」 on the strategic map, found while checking PR #237. Out of hyperspace a group left to itself was
// 84 to 116 km from the middle of the system instead of 450 to 1,400 km (it no longer comes out at 100/140 km/s) and headed in at 18 km/s before its sensors
// had looked round: it stood before the guns of an enemy waiting there after 9 to 26 s, its shields stowed. And the shields are filled from what the engines
// leave (user, 2026-12-07「主機の残り（今のまま）」), so whatever keeps the engines at full power keeps a shield down: a group that had run past its place, or one
// closing in. The readiness for battle starts when the group finds an enemy (user, 2026-12-06「各艦隊が『いまから交戦状態に入る』と判断して各艦が戦闘準備を開始し始める形」;
// 2026-12-18「敵が出てくることがわかってるならシールドを張るべきでは」): it raises its shields, then closes in.
// Run: node --test tests/map-readiness-2026-12-23.cjs
'use strict';
const path=require('node:path'),assert=require('node:assert/strict'),{test}=require('node:test');
const root=path.resolve(process.env.KS_TEST_ROOT||path.join(__dirname,'..')),{C,R,data}=require(path.join(root,'scripts/update-ship-examples.cjs')).loadRuntime(root),plain=x=>JSON.parse(JSON.stringify(x));
const design=k=>({key:k,name:k,p:plain(data.designs[k].p),info:plain(data.designs[k].info||{}),side:data.designs[k].side,cls:data.designs[k].cls});
function world(ours,theirs,seed=13){
 const w=R.createWorld({region:'kuat',seed,sensors:true,designs:[...new Set(ours.concat(theirs))].map(design),sides:[{faction:'empire',ai:false},{faction:'cis',ai:false}],fleets:[ours,theirs].map(L=>L.map(k=>({design:k,air:[],ground:[],troops:0})))});
 const join=side=>{const all=[...w.groups.values()].filter(x=>x.side===side),g=all[0];for(const o of all.slice(1)){for(const id of o.units){g.units.push(id);w.units.get(id).group=g.id;}w.groups.delete(o.id);}return g;};
 const g=join(0),h=join(1),us=g.units.map(i=>w.units.get(i)),en=h.units.map(i=>w.units.get(i));for(const u of us)u.sys=us[0].sys;g.sys=us[0].sys;
 return {w,g,h,us,en,full:u=>u.shield/u.shieldMax,near:()=>Math.min(...us.flatMap(a=>en.map(b=>C.len(C.sub(a.pos,b.pos)))))};
}
function arrive(ours,theirs){
 const x=world(ours,theirs),{w,g,h,us,en}=x,S=w.sector.systems,at=g.sys,to=S[at].links.map(i=>w.sector.edges[i]).map(q=>q.a===at?q.b:q.a)[0];h.sys=to;en.forEach((e,i)=>{e.sys=to;e.pos=[0,300*i,4000*i];});
 for(let i=0;i<120;i++)R.tick(w,.25);for(const u of us)u.hyperE=C.hyperUnitNeedJ(u);assert.ok(R.orderJump(w,g.id,to).ok);for(let i=0;i<4000&&g.sys!==to;i++)R.tick(w,.25);assert.equal(g.sys,to);return x;
}

test('a group left to itself comes out of hyperspace, looks round, and meets a waiting enemy with its shields up',()=>{
 for(const [ours,theirs] of [[['imperial'],['recusant']],[['munificent','recusant'],['venator']]]){
  const {w,g,us,en,full,near}=arrive(ours,theirs),t0=w.time;let first=null,stood=null;
  while(w.time-t0<150&&first==null){R.tick(w,.25);const t=w.time-t0;if(stood==null&&us.every(u=>!u.warp&&C.len(u.velocity)<.3*u.p.maxSpeed/* 2026-12-28 it stays under way, slowly (docs/steady-approach-2026-12-28.md); it stood */))stood={t,m:Math.hypot(us[0].pos[0],us[0].pos[2])};if(us.concat(en).some(u=>u.firingAt))first=t;}
  assert.ok(stood&&stood.t<15&&Math.abs(stood.m-R.RULES.arrive)<5e3,`${ours}: it runs in to its stop, 70 km from the middle, and goes on slowly while the sensors look round and the shields rise: ${JSON.stringify(stood)}`);assert.ok(first>40&&first<150/* 2026-12-28 the one that waits goes round its post (docs/idle-cruise-2026-12-28.md): it may be on the far side */,`${ours}: the first shots fall after ${first} s`);
  assert.ok(near()>12e3,`at ${(near()/1000).toFixed(1)} km`);for(const u of us.concat(en))assert.ok(full(u)>.9,`${u.p.name}: ${(100*full(u)).toFixed(0)}% shield at the first shots`);
 }
});

test('told to attack an enemy 60 km off, a group raises its shields and then closes in without slowing down',()=>{
 const {w,g,h,us,en,full,near}=world(['imperial','venator'],['munificent']);h.sys=g.sys;us.forEach((u,i)=>{u.pos=[0,0,3000*i];u.yaw=0;});en[0].sys=g.sys;en[0].pos=[60e3,0,0];en[0].yaw=Math.PI;R.orderGroup(w,g.id,{type:'hold'});R.orderGroup(w,h.id,{type:'hold'});
 for(let i=0;i<40&&!(R.contactStage(w,0,en[0])>0);i++)R.tick(w,.25);R.orderGroup(w,g.id,{type:'attack',target:en[0].id});R.tick(w,.25);
 assert.equal(R.groupOrder(w,g).ready,'shield');assert.equal(g.order.type,'attack','the order stands');const t0=w.time;let off=null,first=null,slow=0;
 while(w.time-t0<100&&first==null){R.tick(w,.25);const v=Math.min(...us.map(u=>C.len(u.velocity)));if(off==null&&v>800)off=w.time-t0;if(off!=null&&w.time-t0>off+4&&v<800)slow++;if(us.concat(en).some(u=>u.firingAt))first=w.time-t0;}
 assert.ok(off>8&&off<30,`they set out after ${off} s`);assert.equal(slow,0,'steps below 800 m/s on the way in');assert.ok(first<90,`first shots after ${first} s`);for(const u of us)assert.ok(full(u)>.9,`${u.p.name}: ${(100*full(u)).toFixed(0)}% shield at ${(near()/1000).toFixed(1)} km`);
});

test('under fire, or with the enemy at hand, a group does not wait for its shields; an order to move is carried out at once',()=>{
 const set=(km,order)=>{const x=world(['venator'],['munificent']);x.h.sys=x.g.sys;x.us[0].pos=[0,0,0];x.en[0].sys=x.g.sys;x.en[0].pos=[km*1000,0,0];R.orderGroup(x.w,x.g.id,{type:'hold'});R.orderGroup(x.w,x.h.id,{type:'hold'});x.en[0].order={...x.en[0].order,fire:false};x.us[0].order={...x.us[0].order,fire:false};
  for(let i=0;i<40&&!(R.contactStage(x.w,0,x.en[0])>0);i++)R.tick(x.w,.25);R.orderGroup(x.w,x.g.id,order(x));return x;};
 const far=set(60,x=>({type:'attack',target:x.en[0].id})),near=set(12,x=>({type:'attack',target:x.en[0].id})),go=set(60,()=>({type:'move',point:[0,0,40e3]}));
 for(const x of [far,near,go])R.tick(x.w,.25);assert.equal(R.groupOrder(far.w,far.g).ready,'shield');assert.notEqual(R.groupOrder(near.w,near.g).type,'hold','an enemy within the engagement distance');assert.equal(R.groupOrder(go.w,go.g).type,'move');
 far.us[0].underFire=true;far.w.time+=.25;assert.notEqual(R.groupOrder(far.w,far.g).type,'hold','under fire');
});

test('a group under way that is told to stand stays where its flagship comes to rest, its engines idle',()=>{
 const {w,g,h,us}=world(['munificent'],['recusant']);const u=us[0];u.pos=[0,0,0];u.yaw=0;h.sys=h.units.map(i=>w.units.get(i))[0].sys;assert.notEqual(h.sys,g.sys);
 R.orderGroup(w,g.id,{type:'move',point:[5e6,0,0]});for(let i=0;i<240;i++)R.tick(w,.25);assert.ok(C.len(u.velocity)>15e3/* 2026-12-27 (expectation changed, user「加速も変える」, 「世代のまま遅くする」, docs/ship-generations-2026-12-27.md): was 20e3; the Munificent is generation 1 and gains 1,921 G, not 3,018 */,'normal travel: '+C.len(u.velocity));R.orderGroup(w,g.id,{type:'hold'});
 let asked=0,n=0;for(let i=0;i<160;i++){R.tick(w,.25);if(i>=40){asked+=u.maneuver||0;n++;}}
 assert.ok(C.len(u.velocity)<1);assert.ok(C.len(C.sub(u.pos,g.tf.dest[u.id]))<100,'metres off its place: '+C.len(C.sub(u.pos,g.tf.dest[u.id])));assert.ok(asked/n<.05,'mean throttle at rest '+asked/n);
});

test('a group that has stood still sets out when it is told to attack',()=>{
 // The pace took the throttle in use for what the engines can sustain: standing, that fell to nothing, and the group never moved again.
 const {w,g,h,us,en}=world(['imperial'],['munificent']);h.sys=g.sys;us[0].pos=[0,0,0];us[0].yaw=0;en[0].sys=g.sys;en[0].pos=[100e3,0,0];R.orderGroup(w,g.id,{type:'hold'});R.orderGroup(w,h.id,{type:'hold'});for(let i=0;i<480;i++)R.tick(w,.25);
 assert.ok(us[0].engS>.9,'its engines can give all of what is asked: '+us[0].engS);R.orderGroup(w,g.id,{type:'attack',target:en[0].id});for(let i=0;i<80;i++)R.tick(w,.25);assert.ok(C.len(us[0].velocity)>800,C.len(us[0].velocity)+' m/s after 20 s');
});

test('a saved squadron of a craft bundled with the game flies as the bundled craft after a change of the figures\' version',()=>{
 const key=R.exampleCraftKeys.x_wing_remodel,rec=plain(R.CRAFT[key].snapshot);assert.ok(key);rec.craft.powerProfile.profileVersion=C.FLEET_PROFILE_VERSION-1;delete rec.blueprint;
 assert.equal(R.registerDesignCraft(rec),key);assert.ok(R.CRAFT[key].powerProfile);
 const w=R.createWorld({region:'kuat',seed:13,sensors:false,designs:['dreadnaught','munificent'].map(design),sides:[{faction:'empire',ai:false},{faction:'cis',ai:false}],fleets:[[{design:'dreadnaught',air:[{craft:'dsnold',n:12,design:rec}],ground:[],troops:0}],[{design:'munificent',air:[],ground:[],troops:0}]]});
 const squads=[...w.squads.values()].filter(q=>q.side===0);assert.ok(squads.length);assert.ok(squads.every(q=>q.craft===key),'the squadron on the map: '+squads.map(q=>q.craft));
 const own=plain(rec);own.ref='save:1';const other=R.registerDesignCraft(own);assert.notEqual(other,key,'a design of the player\'s own is not taken for a bundled one');assert.ok(R.CRAFT[other].snapshot.requiresBlueprint);
});
