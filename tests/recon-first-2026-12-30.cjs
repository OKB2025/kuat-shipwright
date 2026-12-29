'use strict';
// 2026-12-30 (user「そもそも探すのに主力艦を仕向けるのは軍事運用上間違ってる」「そのために任務群の変更が必要」; docs/recon-first-2026-12-30.md): scouting groups and craft with a hyperdrive find the enemy, tell of him and go;
// the main body waits, moves up only where somebody has looked, and strikes when it is known where he is.
const path=require('node:path'),assert=require('node:assert/strict'),{test}=require('node:test');
const root=path.resolve(process.env.KS_TEST_ROOT||path.join(__dirname,'..')),{C,R,data}=require(path.join(root,'scripts/update-ship-examples.cjs')).loadRuntime(root),J=v=>JSON.parse(JSON.stringify(v));
const designs=['venator','arquitens_republic','munificent','recusant','cr90'].map(k=>({...J(data.designs[k]),key:k}));
const tg=(n,l,role,f,sys)=>({name:n,role,...(sys!=null?{deploy:{sys}}:{}),ships:l.map((x,i)=>({design:x,name:n+i,air:R.defaultAir(data.designs[x].info,f)}))}),force=(f,...t)=>({ctgs:[{name:f,tgs:t}]});
const world=(a,b,o={})=>R.createWorld({seed:2,region:'kuat',designs,convoyMode:false,sensors:o.sensors,sides:[{faction:'republic',ai:!!o.ai},{faction:'cis',ai:!!o.foeAi}],fleets:[a,b]});
const near=(w,sys)=>w.sector.systems[sys].links.map(i=>w.sector.edges[i]).map(e=>e.a===sys?e.b:e.a),texts=(w,k)=>w.events.filter(e=>!e.combat&&e.side===k).map(e=>e.text),units=(w,k)=>[...w.units.values()].filter(u=>u.side===k),groups=(w,k)=>[...w.groups.values()].filter(g=>g.side===k);
function put(w,g,sys,pos=[0,0,0]){g.sys=sys;let i=0;for(const id of g.units){const u=w.units.get(id);u.sys=sys;delete u.warp;u.pos=[pos[0],pos[1],pos[2]+3000*i++];}}
const run=(w,s,f)=>{const end=w.time+s;while(w.time<end){R.tick(w,R.TICK);if(f?.())return true;}return false;};
const flight=(w,k=0)=>[...w.wings.values()].find(x=>x.side===k&&x.squads.some(i=>R.CRAFT[w.squads.get(i).craft].hyper>0));

test('a flight that looks finds the enemy next door, tells of him, attacks nobody and comes home aboard',()=>{
 const w=world(force('republic',tg('a',['venator'],'line','republic')),force('cis',tg('b',['munificent','recusant'],'line','cis'))),[a,b]=[...w.groups.values()],to=near(w,a.sys)[0];put(w,b,to);
 const x=flight(w),s=x.squads.map(i=>w.squads.get(i)).find(s=>R.CRAFT[s.craft].hyper>0),r=R.orderRaid(w,x.id,to,null,true,[s.id]);assert.equal(r.ok,true);assert.ok(run(w,330,()=>!x.raid),'it is back');
 const c=[...w.sides[0].contacts.values()];assert.deepEqual(c.map(c=>c.sys),[to]);assert.equal(s.sys,a.sys);assert.ok(run(w,240,()=>s.state==='docked'),'aboard');assert.ok(s.n>0);assert.equal(texts(w,0).some(t=>/に出現/.test(t)),false,'it strikes at nobody');assert.ok(texts(w,0).some(t=>/偵察機が .* に到着/.test(t)));
 assert.ok(units(w,1).every(u=>!u.underFire));
});
test('with nobody there it says so and comes home',()=>{
 const w=world(force('republic',tg('a',['venator'],'line','republic')),force('cis',tg('b',['munificent'],'line','cis'))),[a]=[...w.groups.values()],to=near(w,a.sys)[0],x=flight(w),s=x.squads.map(i=>w.squads.get(i)).find(s=>R.CRAFT[s.craft].hyper>0);
 assert.equal(R.orderRaid(w,x.id,to,null,true,[s.id]).ok,true);assert.ok(run(w,330,()=>!x.raid));assert.equal(w.sides[0].contacts.size,0);assert.ok(texts(w,0).some(t=>/に敵影なし/.test(t)));assert.ok(run(w,240,()=>s.state==='docked'),'aboard');
});
test('nobody found: the scouts go, the main body stays, and it moves up only into a system somebody has looked into',()=>{
 const w=world(force('republic',tg('a',['venator'],'line','republic'),tg('r',['arquitens_republic'],'recon','republic')),force('cis',tg('b',['munificent','recusant'],'line','cis')),{ai:true}),[a,r]=groups(w,0),at=a.sys;w.time=1000;a.arrivedAt=r.arrivedAt=0;w.sides[0].seen.set(at,1000);
 w.timers.ai=0;R.tick(w,R.TICK);assert.ok(r.spool||r.waitJump||r.transit,'the scouting group goes');assert.ok(!a.spool&&!a.waitJump&&!a.transit,'the main body does not');assert.equal(R.stagingFor(w,0,at,new Set()),null);
 assert.ok([...w.wings.values()].some(x=>x.side===0&&x.raid?.recon),'craft are off too');
 const fwd=near(w,at);for(const y of fwd)w.sides[0].seen.set(y,w.time);const nx=R.stagingFor(w,0,at,new Set());assert.ok(nx!=null&&fwd.includes(nx));w.sides[0].contacts.set(99,{id:99,sys:nx,time:w.time,ships:1,strength:1});assert.notEqual(R.stagingFor(w,0,at,new Set()),nx,'not where somebody is known to be');
});
test('it is known where he is: the main body goes, and has its shields up as it comes out',()=>{
 const w=world(force('republic',tg('a',['venator'],'line','republic'),tg('r',['arquitens_republic'],'recon','republic')),force('cis',tg('b',['munificent'],'line','cis')),{ai:true}),[a]=groups(w,0),to=near(w,a.sys)[0];run(w,1);w.sides[0].contacts.set(99,{id:99,sys:to,time:w.time,ships:1,strength:1});w.timers.ai=0;R.tick(w,R.TICK);
 assert.equal((a.spool?.dest??a.waitJump?.dest),to);run(w,2);assert.equal(!!a.combat,true,'shields up while it charges');
});
test('a scout that has found the enemy is in no fight, keeps away from him, and goes on; hit, it is in one',()=>{
 const w=world(force('republic',tg('a',['venator'],'line','republic'),tg('r',['arquitens_republic'],'recon','republic')),force('cis',tg('b',['munificent'],'line','cis')),{ai:true}),[a,r]=groups(w,0),[b]=groups(w,1),to=near(w,a.sys)[0];run(w,1);put(w,b,to,[6e4,0,0]);put(w,r,to);b.order={type:'hold'};for(const g of [r,b])R.cancelJump(w,g.id);for(const x of w.units.values())x.jump=null;const u=w.units.get(r.units[0]),e=w.units.get(b.units[0]);
 for(let i=0;i<120;i++)R.step(w,1);/* it has way on, and turns about */const d0=Math.hypot(...e.pos.map((v,i)=>v-u.pos[i]));for(let i=0;i<30;i++)R.step(w,1);assert.ok(w.sides[0].contacts.size,'it tells of him');assert.equal(R.engaged(w,0,to),false);assert.ok(Math.hypot(...e.pos.map((v,i)=>v-u.pos[i]))>d0,'it opens the range');
 u.underFire=true;w.time+=2;R.engageTick(w);assert.equal(R.engaged(w,0,to),true);
});
test('a computer without a scouting group tells off a small ship, never a ship of the line or the only one',()=>{
 const w=world(force('republic',tg('a',['venator','cr90'],'line','republic')),force('cis',tg('b',['munificent'],'line','cis')),{ai:true});const u=R.scoutToSpare(w,0);assert.ok(u&&u.p.len<600);run(w,1);w.timers.ai=0;R.tick(w,R.TICK);const g=groups(w,0).filter(g=>g.role==='recon'||w.sides[0].brain?.scouts?.includes(g.id));assert.equal(g.length,1);assert.ok(g[0].units.every(id=>w.units.get(id).p.len<600));
 const q=world(force('republic',tg('a',['venator'],'line','republic')),force('cis',tg('b',['munificent'],'line','cis')));assert.equal(R.scoutToSpare(q,0),null);
});
test('the player gives one order; his main body stays, his own orders to a group stand, and one order calls it off',()=>{
 const w=world(force('republic',tg('a',['venator'],'line','republic'),tg('r',['arquitens_republic'],'recon','republic')),force('cis',tg('b',['munificent'],'line','cis'))),[a,r]=groups(w,0);run(w,60);assert.ok(![...w.wings.values()].some(x=>x.raid)&&!r.spool,'nothing goes by itself');
 r.arrivedAt=-1e3;const o=R.orderRecon(w,0,true);assert.equal(o.ok,true);assert.ok(o.flights>0);assert.ok(r.spool||r.waitJump);assert.ok(!a.spool&&!a.waitJump);assert.ok(texts(w,0).some(t=>/^偵察を開始/.test(t)));
 assert.equal(R.orderRecon(w,0,false).ok,true);assert.ok([...w.wings.values()].filter(x=>x.raid?.recon).every(x=>x.raid.recall));assert.equal(!!w.sides[0].recon,false);
 const q=world(force('republic',tg('a',['munificent'],'line','cis')),force('cis',tg('b',['munificent'],'line','cis')));assert.equal(R.orderRecon(q,0,true).ok,false,'nothing to look with');
});
test('without the long-range sensing of the rules (sensors off) nothing of this happens',()=>{
 const w=world(force('republic',tg('a',['venator','cr90'],'line','republic')),force('cis',tg('b',['munificent'],'line','cis')),{ai:true,sensors:false});run(w,60);assert.equal(groups(w,0).some(g=>g.role==='recon'),false);assert.equal([...w.wings.values()].some(x=>x.raid?.recon),false);
});
// The enemy on the flight's line home, 12 km beside the place it comes out at: d metres down the lane.
function lane(w,from,to){const A=w.sector.systems[from].pos,B=w.sector.systems[to].pos,l=Math.hypot(A[0]-B[0],A[1]-B[1]);return [(A[0]-B[0])/l,0,(A[1]-B[1])/l];}
test('its way home barred by a ship, a flight breaks off, keeps its charge and gets home; the carrier lost, it is written off',()=>{
 for(const dead of [false,true]){const w=world(force('republic',tg('a',['venator'],'line','republic'),tg('c',['venator'],'line','republic')),force('cis',tg('b',['munificent','recusant'],'line','cis'))),[a,,b]=[...w.groups.values()],to=near(w,a.sys)[0],v=lane(w,a.sys,to);put(w,b,to,v.map(x=>-x*12e4));b.order={type:'hold'};
  const x=flight(w),s=x.squads.map(i=>w.squads.get(i)).find(s=>R.CRAFT[s.craft].hyper>0);assert.equal(R.orderRaid(w,x.id,to,null,true,[s.id]).ok,true);assert.ok(run(w,200,()=>x.raid?.phase==='strike'));assert.equal(x.raid.order,null);R.tick(w,R.TICK);R.tick(w,R.TICK);assert.equal(x.raid.order??null,null,'no order to attack');
  if(dead)w.units.get(x.home).dead=true;assert.ok(run(w,400,()=>!x.raid),'it is over');assert.equal(s.state==='lost',dead);}
});
test('a group whose flights are out waits for them before it jumps',()=>{
 const w=world(force('republic',tg('a',['venator'],'line','republic')),force('cis',tg('b',['munificent'],'line','cis'))),[a]=[...w.groups.values()],to=near(w,a.sys)[0],x=flight(w),s=x.squads.map(i=>w.squads.get(i)).find(s=>R.CRAFT[s.craft].hyper>0);
 for(const id of a.units)w.units.get(id).hyperE=C.hyperUnitNeedJ(w.units.get(id));R.orderRaid(w,x.id,to,null,true,[s.id]);assert.ok(run(w,60,()=>x.raid?.phase==='out'));const r=R.orderJump(w,a.id,to);assert.equal(r.deferred,true);assert.ok(!a.spool);assert.ok(run(w,330,()=>!x.raid));assert.ok(run(w,60,()=>a.spool||a.transit));assert.ok(s.n>0&&s.state!=='lost');
});
test('calling it off stops a scouting group that charges, but no jump the player ordered; a group he has given an order lends no ship',()=>{
 const w=world(force('republic',tg('a',['venator'],'line','republic'),tg('r',['arquitens_republic'],'recon','republic')),force('cis',tg('b',['munificent'],'line','cis'))),[,r]=groups(w,0);run(w,1);r.arrivedAt=-1e3;R.orderRecon(w,0,true);assert.ok(r.spool);R.orderRecon(w,0,false);assert.ok(!r.spool&&!r.waitJump);
 const to=near(w,r.sys).find(y=>y!==r.scouting);R.orderJump(w,r.id,to);R.orderRecon(w,0,false);assert.equal(r.spool?.dest,to);
 const q=world(force('cis',tg('a',['munificent','cr90','cr90'],'line','cis')),force('cis',tg('b',['munificent'],'line','cis'))),[g]=groups(q,0);for(const s of q.squads.values())s.n=0;R.orderGroup(q,g.id,{type:'hold'});assert.equal(R.orderRecon(q,0,true).ok,false);assert.equal(g.units.length,3);g.order={type:'auto'};assert.equal(R.orderRecon(q,0,true).ok,true);assert.equal(g.units.length,2);
});
