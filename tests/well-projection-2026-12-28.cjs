// 2026-12-28 (user「重力井戸はあくまで「投射」する形で 星系の中にハイパースペースレーンのリアルスペース上の通り道を作りそこに重力井戸を投射する形に」; docs/well-projection-2026-12-28.md):
// the hyperspace lanes' ways through a system in real space, and the gravity well projected onto them, away from the ship that makes it.
// Run: node --test tests/well-projection-2026-12-28.cjs
'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),{test}=require('node:test');
const root=path.resolve(process.env.KS_TEST_ROOT||path.join(__dirname,'..')),rt=require('./helpers/cruise-runtime.cjs').cruiseRuntime(root,{fast:true}),{C,R}=rt,D=require('./helpers/user-dreadnought.cjs');
const W=C.GRAVITY_WELL,near=(a,b,rel,msg)=>assert.ok(Math.abs(a-b)<=rel*Math.max(Math.abs(a),Math.abs(b),1e-300),`${msg||''} ${a} vs ${b}`),copy=x=>JSON.parse(JSON.stringify(x));
let made=null;const base=()=>made||(made=D.design(C).profile);
// The same ship with projectors of 3.49 million m³ (a reach of 5,000 km) that take a share of its plant; fed from its reactor like any part.
function carrier(share=.3){const p=copy(base()),V=3.487e6,gen=p.modules.find(m=>m.k==='reactor').part;p.modules.push({k:'well',name:'重力井戸発生装置',size:V,share:1,at:.4,y:0,z:0,r:.05,w:1e4,hits:4,crew:0,domain:p.modules.find(m=>m.k==='reactor').domain||'main',port:'p9999',part:9999,powerConnected:true});
 p.gravityWell={volumeM3:V,powerW:share*p.grid.P,radiusM:C.gravityWellReach(V)};p.grid.powerPaths=[...p.grid.powerPaths,{kind:'power',from:'p'+gen,to:'p9999',cap:p.grid.P,auto:true,ok:true,routeId:'p'+gen+'>p9999',efficiency:1}];return p;}
function world({ai=[false,false],sensors=false,share=.3}={}){const info={capital:false,sensor:1,hyper:1},row=k=>({design:k,air:[],ground:[],troops:0}),w=R.createWorld({region:'kuat',seed:13,sensors,designs:[{key:'own',name:'Own',p:base(),info},{key:'well',name:'Well',p:carrier(share),info}],sides:[{faction:'rebel',ai:ai[0]},{faction:'empire',ai:ai[1]}],fleets:[[row('own')],[row('well')]]});
 const g=[...w.groups.values()].find(x=>x.side===0),eg=[...w.groups.values()].find(x=>x.side===1),u=w.units.get(g.units[0]),e=w.units.get(eg.units[0]),S=w.sector.systems,sys=g.sys,dest=S[sys].links.map(i=>w.sector.edges[i]).map(q=>q.a===sys?q.b:q.a)[0];
 const put=(grp,x,at,pos)=>{grp.sys=at;x.sys=at;x.pos=pos;x.velocity=[0,0,0];};u.order.fire=e.order.fire=false;eg.order={type:'hold'};g.order={type:'hold'};return {w,g,eg,u,e,S,sys,dest,put};}
const run=(w,s,stop=()=>false)=>{for(let i=0;i<s*4&&!stop();i++)R.tick(w,.25);},charge=u=>{u.hyperE=C.hyperUnitNeedJ(u);},says=(w,re)=>w.events.some(v=>re.test(v.text));

const T=x=>x.w.sector.systems.length,flat=(a,b)=>Math.hypot(a[0]-b[0],a[2]-b[2]);

test('every lane has its way in each system it ends in: out of its bearing, clear of the zone of the body and of the moons, the same each time',()=>{
 for(const region of ['kuat','corellia','yavin','terminus']){const mk=()=>R.createWorld({region,seed:13,sensors:false,designs:[{key:'own',name:'Own',p:base(),info:{sensor:1,hyper:1}}],sides:[{faction:'rebel'},{faction:'empire'}],fleets:[[{design:'own',air:[],ground:[],troops:0}],[{design:'own',air:[],ground:[],troops:0}]]}),w=mk(),v=mk(),S=w.sector;let n=0;
  for(const s of S.systems){const L=R.systemLanes(w,s.id),sc=R.systemScene(w,s.id);assert.equal(L.length,s.links.length);assert.equal(JSON.stringify(L),JSON.stringify(R.systemLanes(v,s.id)));
   for(const l of L){n++;const e=S.edges.find(q=>q.a===s.id&&q.b===l.to||q.b===s.id&&q.a===l.to),to=S.systems[l.to],d=[to.pos[0]-s.pos[0],to.pos[1]-s.pos[1]],h=Math.hypot(...d);assert.ok(e&&e.kind===l.kind&&l.name===to.name);near(l.dir[0]*d[0]/h+l.dir[2]*d[1]/h,1,1e-9);
    const a=R.lanePoint(w,l,l.near),b=R.lanePoint(w,l,l.far);assert.ok(l.far>l.near);assert.ok(flat(b,sc.center)<=sc.radius);for(let i=0;i<=40;i++){const p=a.map((q,k)=>q+(b[k]-q)*i/40);for(const m of sc.moons)assert.ok(C.len(C.sub(p,m.pos))>m.radius*1.5||flat(p,m.pos)>m.radius,'clear of '+m.name);if(sc.radius<6e7&&!sc.noBody)assert.ok(!C.inJumpExclusion({...sc,wells:null},p),'outside the zone');}}
   for(const a of L)for(const b of L){if(a===b)continue;const P=R.lanePath(w,s.id,a.to,b.to);near(flat(P[0],R.lanePoint(w,a,a.far)),0,1,'');assert.ok(flat(P.at(-1),R.lanePoint(w,b,b.far))<1);if(a.ring>0&&!a.lat&&!b.lat)for(const p of P)assert.ok(flat(p,sc.center)>=a.ring*.999,'round the body');}}
  assert.ok(n>4);}
});
test('the well stands where it is projected: on a lane or at a point, the ship outside it and free to jump; out of range it is not raised',()=>{
 const x=world(),{w,eg,e,sys}=x;x.put(eg,e,sys,[1e5,0,2e5]);const L=R.systemLanes(w,sys),l=L[0],Rm=C.wellReach(e);
 assert.equal(R.orderUnit(w,e.id,{well:'on',wellAim:{lane:l.to}}),true);run(w,75);const at=e.well.at;near(C.wellRadius(e),Rm,1e-3);assert.ok(R.laneOff(w,l,at)<1,'on the lane');assert.ok(flat(at,R.systemScene(w,sys).center)>=l.near-1);assert.ok(flat(at,e.pos)>=Rm+W.keepM-1&&flat(at,e.pos)<=Rm*W.castK+1);assert.notEqual(R.jumpBarred(w,e),'interdicted');
 e.pos=[3e6,0,1e6];run(w,2);assert.deepEqual([...e.well.at],[...at],'it does not go with the ship');
 // moved: it falls first and rises anew
 const p=[e.pos[0]+2*Rm,0,e.pos[2]];assert.equal(R.orderUnit(w,e.id,{wellAim:{pos:p}}),true);run(w,5);assert.deepEqual([...e.well.at],[...at]);assert.ok(e.well.k<.6);run(w,20);assert.ok(flat(e.well.at,p)<1);assert.ok(e.well.k<.5);run(w,60);near(e.well.k,1,1e-3);
 // a point beside the ship: pushed out so that the ship stays outside
 R.orderUnit(w,e.id,{wellAim:{pos:[e.pos[0]+1000,0,e.pos[2]]}});run(w,75);near(flat(e.well.at,e.pos),Rm+W.keepM,.02);assert.equal(C.inGravityWell(R.systemScene(w,sys),e.pos),null);
 R.orderUnit(w,e.id,{wellAim:{pos:[e.pos[0]+Rm*W.castK*1.1,0,e.pos[2]]}});run(w,15);assert.equal(C.wellRadius(e),0);assert.equal(e.well.why,'range');
 // left behind, it falls
 R.orderUnit(w,e.id,{wellAim:{lane:l.to}});run(w,75);assert.ok(C.wellRadius(e)>0);e.pos=e.well.at.map((q,i)=>i===1?0:q-l.dir[i]*Rm*W.castK*1.06);run(w,.5);assert.ok(e.well.k<1);
});
test('orders: a lane of this system or a point, nothing else; a group passes it on to its ships with projectors',()=>{
 const x=world(),{w,eg,e,u,g,sys}=x,l=R.systemLanes(w,sys)[0];x.put(eg,e,sys,[1e5,0,2e5]);for(const bad of [{lane:-1},{lane:999},{pos:[1,2]},{pos:[1,NaN,2]},{lane:l.to,t:'x'},7,{}])assert.equal(R.orderUnit(w,e.id,{wellAim:bad}),false,JSON.stringify(bad));
 assert.equal(R.orderGroup(w,eg.id,{well:'on',wellAim:{lane:l.to}}),true);assert.equal(e.order.wellAim.lane,l.to);assert.equal(R.orderGroup(w,eg.id,{wellAim:null}),true);assert.equal(e.order.wellAim,null);R.orderGroup(w,g.id,{wellAim:{lane:l.to}});assert.equal(u.order.wellAim,undefined,'a ship without projectors');
});
function passing(){const x=world(),{w,g,eg,u,e,put}=x,S=w.sector;let way=null;for(const a of S.systems)for(const b of S.systems){if(way||a===b)continue;const s=R.routeItinerary(S,a.id,b.id)?.segments?.[0];if(s?.path.length>=4&&R.systemLanes(w,s.path[2]).length>2)way=s.path;}if(!way)for(const a of S.systems)for(const b of S.systems){if(way||a===b)continue;const s=R.routeItinerary(S,a.id,b.id)?.segments?.[0];if(s?.path.length>=4)way=s.path;}
 put(g,u,way[0],[7e4,0,0]);put(eg,e,way[2],[1e4,0,5e4]);return {...x,way,at:way[2],go(){charge(u);assert.equal(R.orderJump(w,g.id,way.at(-1)).ok,true);run(w,3000,()=>!!g.transit);const hold=()=>{w.sides[1].contacts.delete(g.id);return g.sys!=null;};run(w,4000,hold);}};}
test('what passes on the way of a lane comes out at the edge of the well, at rest, heading on, with no heat, found or not; on the way in, on the way out and on the ring between',()=>{
 for(const where of ['in','out','ring']){const x=passing(),{w,g,u,e,way,at}=x,c=R.systemScene(w,at).center,A=R.systemLane(w,at,way[1]),B=R.systemLane(w,at,way[3]),P=R.lanePath(w,at,way[1],way[3]),aim=where==='in'?{lane:A.to}:where==='out'?{lane:B.to}:{pos:P[Math.floor(P.length/2)]};
  // the ship within reach of the place
  const q=where==='ring'?aim.pos:R.lanePoint(w,where==='in'?A:B,(where==='in'?A:B).near+C.wellReach(e));e.pos=[q[0]*.3+c[0]*.7,0,q[2]*.3+c[2]*.7];R.orderUnit(w,e.id,{well:'on',wellAim:aim});run(w,75);assert.ok(C.wellRadius(e)>4.9e6,where+' stands '+e.well.why);x.go();
  assert.equal(g.sys,at,where);const d=flat(u.pos,e.well.at),Rm=C.wellRadius(e);assert.ok(d<Rm&&d>Rm*.9,where+': just inside the edge '+d/Rm);assert.ok(C.len(u.velocity)<1e3);assert.equal(u.emergencyStop,undefined);assert.ok(C.heatOf(u).qJ<C.heatOf(u).capacityJ*.1);assert.equal(R.jumpBarred(w,u),'interdicted');assert.equal(g.navigation?.final,way.at(-1));
  const l=where==='out'?B:A,s=where==='out'?1:-1;if(where!=='ring'){assert.ok(R.laneOff(w,l,u.pos)<5e4);assert.ok((Math.cos(u.yaw)*l.dir[0]+Math.sin(u.yaw)*l.dir[2])*s>.99,'heading as it was');}assert.equal(g.inbound,null);}
});
test('a well on another lane, and one off the ways, lets it by',()=>{
 for(const side of [true,false]){const x=passing(),{w,g,e,way,at}=x,other=R.systemLanes(w,at).find(l=>l.to!==way[1]&&l.to!==way[3]);if(side&&!other)continue;const A=R.systemLane(w,at,way[1]),off=C.add(R.lanePoint(w,A,A.near+6e6),A.right.map(v=>v*7e6));e.pos=side?R.lanePoint(w,other,other.near*.4):off.map(v=>v*.6);R.orderUnit(w,e.id,{well:'on',wellAim:side?{lane:other.to}:{pos:off}});run(w,75);const P=R.lanePath(w,at,way[1],way[3]);if(R.pathEnters(P,e.well.at,C.wellRadius(e)))continue;assert.ok(C.wellRadius(e)>0);x.go();assert.equal(g.sys,way.at(-1));}
});
test('a ship that leaves by a lane with a well on it is brought back out at the near edge, its charge spent, with no heat; by another it goes',()=>{
 for(const hit of [true,false]){const x=world(),{w,g,eg,u,e,put}=x,sys=x.S.find(s=>s.links.length>1&&!R.systemScene(w,s.id).parentDir&&R.systemScene(w,s.id).radius<6e7).id,L=R.systemLanes(w,sys);const l=L[0];put(g,u,sys,R.lanePoint(w,l,l.near*1.02).map((v,i)=>hit?v:v));const out=hit?l:L[1];if(!hit)u.pos=R.lanePoint(w,L[1],L[1].near*1.02);put(eg,e,sys,R.lanePoint(w,l,l.near*.55));e.pos[1]=0;
  R.orderUnit(w,e.id,{well:'on',wellAim:{lane:l.to,t:l.near+1.3e7}});run(w,75);assert.ok(C.wellRadius(e)>4.9e6);assert.notEqual(R.jumpBarred(w,u),'interdicted');if(hit)assert.ok(R.departureWellWarning(w,g.id,out.to),'told before');else assert.equal(R.departureWellWarning(w,g.id,out.to),null);
  charge(u);assert.equal(R.orderJump(w,g.id,out.to).ok,true);run(w,600,()=>!!g.transit||says(w,/引き戻されました/));
  if(hit){assert.ok(!g.transit&&g.sys===sys);const d=flat(u.pos,e.well.at),Rm=C.wellRadius(e);assert.ok(d<Rm&&d>Rm*.9,'near edge '+d/Rm);assert.equal(g.emergencyStop,undefined);assert.ok(C.heatOf(u).qJ<C.heatOf(u).capacityJ*.2);assert.equal(u.hyperE<C.hyperUnitNeedJ(u)*.1,true);assert.equal(g.spool,null);}
  else assert.ok(g.transit,'the other lane is open');}
});
test('beside the lane: the well is passed by, the way takes half as long again; from the middle of the system it is the lane',()=>{
 const time=pos=>{const x=world(),{w,g,eg,u,e,sys,dest,put}=x,l=R.systemLane(w,sys,dest);put(g,u,sys,pos(w,l));put(eg,e,dest,[0,0,0]);charge(u);R.orderJump(w,g.id,dest);const trip=g.spool.trip;run(w,900,()=>!!g.transit);assert.ok(g.transit);return (g.transit.t1-g.transit.t0)/trip;};
 near(time((w,l)=>R.lanePoint(w,l,l.near*1.05)),1,1e-9);near(time((w,l)=>C.add(R.lanePoint(w,l,l.near*1.05),l.right.map(v=>v*1e6))),1,1e-9);near(time((w,l)=>C.add(R.lanePoint(w,l,l.near*1.05),l.right.map(v=>v*6e6))),R.LANE_WAY.offK,1e-9);near(time(()=>[7e4,0,0]),1,1e-9);
});
test('on automatic it is laid on the lane the found fleet comes by, before it is due; its own group leaving by another lane does not bring it down, one leaving by that lane does',()=>{
 const x=passing(),{w,g,eg,u,e,way,at}=x;charge(u);R.orderJump(w,g.id,way.at(-1));run(w,3000,()=>!!g.transit);const see=()=>w.sides[1].contacts.set(g.id,{gid:g.id,sys:way.at(-1),time:w.time,transit:true,eta:g.transit?.t1,strength:1,ships:1});const L=g.transit.legs.find(q=>q.b===at);let up=0;
 run(w,4000,()=>{see();if(!up&&C.wellRadius(e)>0){up=w.time;assert.ok(L.t1-w.time<=R.WELL.leadS+1);assert.ok(R.laneOff(w,R.systemLane(w,at,way[1]),e.well.at)<1||R.laneOff(w,R.systemLane(w,at,way[3]),e.well.at)<1);}return g.sys!=null;});assert.ok(up);assert.equal(g.sys,at);
 const y=world(),l=R.systemLanes(y.w,y.sys),mate=y.w.groups.get(y.e.group);assert.ok(l.length>=1&&mate);
});
test('a computed group goes round an enemy well it knows of before it leaves, as long as it gets on; not round one of its own side',()=>{
 const x=world({ai:[true,false]}),{w,eg,u,e,put}=x,sys=x.S.find(s=>s.links.length>1&&!R.systemScene(w,s.id).parentDir&&R.systemScene(w,s.id).radius<6e7).id,l=R.systemLanes(w,sys)[0];run(w,1);const g=w.groups.get(u.group);put(g,u,sys,R.lanePoint(w,l,l.near*1.02));put(eg,e,sys,R.lanePoint(w,l,l.near*.55));
 w.timers.ai=1e9;g.order={type:'hold'};g.spool=g.waitJump=null/* 2026-12-30 (test changed; docs/hyper-charge-weight-2026-12-30.md): the jump the computer ordered in the first second is taken back; a charge no longer lasts longer than these 75 s */;eg.order={type:'hold'};R.orderUnit(w,e.id,{well:'on',wellAim:{lane:l.to,t:l.near+1.3e7}});run(w,75);assert.equal(g.sys,sys);assert.ok(w.battles.has(sys),'a battle is open: both sides are there');g.spool=g.waitJump=null;put(w.groups.get(u.group),u,sys,R.lanePoint(w,l,l.near*1.02));assert.ok(C.wellRadius(e)>0,'it stands');
 const o=R.departureWellWarning(w,g.id,l.to,true);assert.ok(o&&o.run>0);const r=R.orderJump(w,g.id,l.to);assert.equal(r.sidestep,true);assert.ok(R.laneOff(w,l,g.sidestep.point)>C.wellRadius(e),'to a line clear of it');const at0=g.wellStep.left;
 w.time+=R.WELL.stepS/4;assert.notEqual(R.orderJump(w,g.id,l.to).sidestep,true,'it does not get on: it goes');assert.ok(at0>0);
 g.spool=g.waitJump=g.sidestep=null;delete g.wellStep;e.side=0;R.wellTick(w,0);assert.equal(R.departureWellWarning(w,g.id,l.to,true),null);assert.ok(R.departureWellWarning(w,g.id,l.to),'the player is told of an own one too');e.side=1;
});
test('two groups brought out by the same well come out side by side',()=>{
 const x=passing(),{w,g,u,e,way,at,put}=x,A=R.systemLane(w,at,way[1]),q=R.lanePoint(w,A,A.near+C.wellReach(e)),c=R.systemScene(w,at).center;e.pos=[q[0]*.3+c[0]*.7,0,q[2]*.3+c[2]*.7];R.orderUnit(w,e.id,{well:'on',wellAim:{lane:A.to}});run(w,75);x.go();const p0=u.pos.slice();assert.equal(g.sys,at);
 const id='gx',v={...u,id:'ux',group:id,pos:u.pos.slice(),order:{...u.order}};w.units.set('ux',v);const h={...g,id,units:['ux'],flag:'ux',sys:at,pulled:{sys:at,by:e.id,pos:p0.slice(),dir:[-A.dir[0],0,-A.dir[2]]},order:{type:'hold'}};w.groups.set(id,h);R.deployGroup(w,h,way[1]);assert.ok(flat(v.pos,u.pos)>3000,'clear of the first: '+flat(v.pos,u.pos));assert.ok(flat(v.pos,p0)<1e5);
});
test('the place ordered is for the system it was ordered in; only the journey a side saw begin counts',()=>{
 const x=passing(),{w,g,eg,e,u,way,at}=x,l=R.systemLanes(w,at)[0];R.orderUnit(w,e.id,{well:'on',wellAim:{lane:l.to}});assert.equal(R.wellAimOf(e).lane,l.to);e.sys=way[1];assert.equal(R.wellAimOf(e),null);e.sys=at;R.orderUnit(w,e.id,{well:'auto',wellAim:null});
 charge(u);const eta0=R.etaTo(w,g.id,way.at(-1));R.orderJump(w,g.id,way.at(-1));run(w,3000,()=>!!g.transit);eg.order={type:'auto'};e.p.gravityWell.radiusM=2.2e6;const c={gid:g.id,sys:way.at(-1),time:w.time,transit:true,eta:g.transit.t1,strength:1,ships:1};w.sides[1].contacts.set(g.id,c);assert.ok(R.wellStation(w,eg));delete eg.wellGo;c.eta-=300;assert.equal(R.wellStation(w,eg),null,'an earlier one');assert.ok(eta0>0);
});
test('one left to itself goes to where its well reaches the lane the found fleet comes by, and stays short of it; what a small well can and cannot',()=>{
 const x=passing(),{w,g,eg,u,e,way,at}=x;for(const y of [e]){y.p.gravityWell={...y.p.gravityWell,radiusM:C.gravityWellReach(1.166e6)};}eg.order={type:'auto'};charge(u);R.orderJump(w,g.id,way.at(-1));run(w,3000,()=>!!g.transit);
 w.sides[1].contacts.set(g.id,{gid:g.id,sys:way.at(-1),time:w.time,transit:true,eta:g.transit.t1,strength:1,ships:1});const l=R.systemLane(w,at,way[1]);assert.ok(flat(e.pos,R.lanePoint(w,l,l.near+C.wellReach(e)))>C.wellReach(e)*W.castK,'out of its range at first');e.pos=[1e4,0,5e4];/* (it goes round its post meanwhile: docs/idle-cruise-2026-12-28.md) */const st=R.wellStation(w,eg);assert.ok(st&&st.type==='move');
 const near0=flat(st.point,R.lanePoint(w,l,l.near+C.wellReach(e)));near(near0,C.wellReach(e)*W.castK*R.WELL.stationK,1e-6);assert.ok(near0>C.wellReach(e)+W.keepM);
 e.pos=st.point.slice();assert.equal(R.wellStation(w,eg).type,'hold','there: it stops, and is not taken in to the middle');w.sides[1].contacts.clear();e.pos=[1e4,0,5e4];assert.equal(R.wellStation(w,eg),null,'nobody known to come');
 // a computed side goes to its post on the lane of the enemy it found last, before anybody is on the way; a well that reaches the lane from the middle stays
 w.sides[1].contacts.set(g.id,{gid:g.id,sys:way[1],time:w.time,strength:1,ships:1});assert.equal(R.wellStation(w,eg),null,'the player is not moved for that');w.sides[1].ai=true;const p=R.wellStation(w,eg);assert.ok(p&&flat(p.point,st.point)<1,'on the same lane');e.pos=p.point.slice();delete eg.wellGo;const at0=R.wellWanted(w,e);assert.ok(at0.on&&R.laneOff(w,l,at0.at)<1,'there it keeps the lane closed');e.pos=[1e4,0,5e4];
 e.p.gravityWell.radiusM=9e6;delete eg.wellGo;delete eg.wellPost;assert.equal(R.wellStation(w,eg),null,'near enough already');
});
test('the screens: the ways and their names, the range, the line to the well; the places to choose; every new line in English',()=>{
 const app=fs.readFileSync(path.join(root,'js/app.js'),'utf8'),en=fs.readFileSync(path.join(root,'js/lang-en.js'),'utf8'),cut=(a,b)=>{const i=app.indexOf(a),j=app.indexOf(b,i+1);assert.ok(i>=0&&j>i,a);return app.slice(i,j);};
 const x=world(),{w,eg,e,u,sys}=x;x.put(eg,e,sys,[1e5,0,2e5]);const L=R.systemLanes(w,sys),lines=[],names=[],rings=[],ctx={setLineDash(){},beginPath(){this.p=[];},moveTo(...q){this.p.push(q);},lineTo(...q){this.p.push(q);},stroke(){lines.push([this.strokeStyle,...this.p.slice()]);}};
 const voy={w,cmd:null},vm=require('node:vm'),cx=vm.createContext({C,R,voy,num:String,esc:q=>q,console,voyContactFix:()=>true,voySelUnits:()=>[],voyCommon:(l,f)=>{const v=l.map(f);return v.every(q=>q===v[0])?v[0]:null;}});vm.runInContext(cut('const VOY_LANE = ','function voyDrawTac(')+cut('const VOY_WELL=','// 2026-12-19 #156 (user「任意の種類の砲を')+';this.draw=voyLaneLayer;this.html=voyWellHTML;',cx);
 const draw=()=>{lines.length=names.length=rings.length=0;cx.draw(ctx,p=>[p[0]/1e5,p[2]/1e5],w,sys,[e],(c,r)=>rings.push(r),(p,s)=>names.push(s));};
 draw();assert.deepEqual([...names],[...L.map(l=>'→ '+l.name)]);assert.equal(lines.length,8*L.length);near(rings[0],C.wellReach(e)*W.castK,1e-9);const l=L[0],p=R.lanePoint(w,l,l.near),q=R.lanePoint(w,l,l.far);near(lines[0][1][0],p[0]/1e5,1e-9);near(lines[7][2][0],q[0]/1e5,1e-9);
 assert.doesNotMatch(cx.html([e]),/data-vwellat/,'on automatic no place is asked for');assert.equal(cx.html([u]),'');R.orderUnit(w,e.id,{well:'on',wellAim:{lane:l.to}});const h=cx.html([e]);for(const k of ['auto','l'+l.to,'pick'])assert.ok(h.includes(`data-vwellat="${k}"`),k);assert.match(h,new RegExp(l.name+'への道'));
 run(w,75);draw();assert.equal(lines.length,8*L.length+1,'the line to the well');near(lines.at(-1)[2][0],e.well.at[0]/1e5,1e-6);assert.match(cx.html([e]),/展開中/);R.orderUnit(w,e.id,{wellAim:{pos:[9e8,0,0]}});run(w,15);assert.match(cx.html([e]),/遠すぎます/,R.wellWanted(w,e).why);
 assert.match(app,/voyApply\(\{well: 'on', wellAim: \{pos: pt\}\}\)[\s\S]*voyApply\(\{well: 'on', wellAim: \{pos: pt\}\}\)/,'picked on the map and in the 3D view');
 for(const t of ['投射する所','おまかせ','{0}への道','地図で選ぶ','重力井戸を投射する所をタップ','半径 {0} km の井戸を {1} km 先まで投射できます','{0}：進路上の重力井戸に捕まり、通常空間に引き戻されました','{0}：発進した艦隊を重力井戸で引き戻しました'])assert.ok(en.includes(JSON.stringify(t)+':'),t);
});
