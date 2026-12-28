// 2026-12-28 (user「タップしないと動かないのではなく基本的には巡航速度で動いて」「公試などで操作してるのと同じ動きを適用して」): a group with nothing to do goes round its post at cruising speed; told to stand by, it stands.
// A ship that turns by itself does so on its manoeuvring thrusters, as the one flown in the trial does: its engines are asked for nothing but its way. docs/idle-cruise-2026-12-28.md
// Run: node --test tests/idle-cruise-2026-12-28.cjs
'use strict';
const path=require('node:path'),assert=require('node:assert/strict'),{test}=require('node:test');
const root=path.resolve(process.env.KS_TEST_ROOT||path.join(__dirname,'..')),{C,R,data}=require(path.join(root,'scripts/update-ship-examples.cjs')).loadRuntime(root),plain=x=>JSON.parse(JSON.stringify(x));
const design=k=>({key:k,name:k,p:plain(data.designs[k].p),info:plain(data.designs[k].info||{}),side:data.designs[k].side,cls:data.designs[k].cls}),V=u=>C.len(u.velocity||[0,0,0]);
function world(ours,groups=1,seed=13){
 const w=R.createWorld({region:'kuat',seed,sensors:true,designs:[...new Set([...ours,'munificent'])].map(design),sides:[{faction:'empire',ai:false},{faction:'cis',ai:false}],fleets:[ours,['munificent']].map(L=>L.map(k=>({design:k,air:[],ground:[],troops:0})))});
 const us=[...w.units.values()].filter(u=>u.side===0),en=[...w.units.values()].filter(u=>u.side===1),proto=w.groups.get(us[0].group),S=w.sector.systems,sys=us[0].sys,far=S.findIndex((s,i)=>i!==sys&&!S[sys].links.some(l=>[w.sector.edges[l].a,w.sector.edges[l].b].includes(i)));
 for(const g of [...w.groups.values()])if(g.side===0)w.groups.delete(g.id);const n=us.length/groups,gs=[];
 for(let i=0;i<groups;i++){const m=us.slice(i*n,(i+1)*n),g={...proto,id:'T'+i,units:m.map(u=>u.id),flag:m[0].id,sys,inbound:null,tf:null,auto:null,order:{type:'auto'}};w.groups.set(g.id,g);for(const u of m){u.group=g.id;u.sys=sys;}gs.push(g);}
 for(const e of en){e.sys=far;w.groups.get(e.group).sys=far;}return {w,gs,g:gs[0],us,en,S,sys};
}
const run=(w,s,f)=>{for(let i=0;i<s*4;i++){R.tick(w,.25);f?.();}};

test('a group left to itself goes round its post at the cruising speed of its slowest ship, together, without its engines',()=>{
 const x=world(['imperial','vigil','victory']),{w,g,us}=x;run(w,40);const slow=Math.min(...us.map(u=>u.p.maxSpeed)),want=slow*R.LOITER_PACE;let far=0,apart=0,thr=0,lo=Infinity,hi=0,round=0,last=null;
 run(w,450,()=>{const F=us[0],a=Math.atan2(F.pos[2]-g.loiter.c[2],F.pos[0]-g.loiter.c[0]);if(last!=null)round+=Math.atan2(Math.sin(a-last),Math.cos(a-last));last=a;far=Math.max(far,Math.hypot(F.pos[0],F.pos[2]));lo=Math.min(lo,V(F));hi=Math.max(hi,V(F));for(const u of us){thr=Math.max(thr,u.maneuver);for(const v of us)apart=Math.max(apart,C.len(C.sub(u.pos,v.pos)));}});
 assert.ok(lo>.9*want&&hi<1.1*want,`${lo.toFixed(0)} to ${hi.toFixed(0)} m/s for ${want.toFixed(0)}`);assert.ok(Math.abs(round)>1.2*Math.PI,'more than half way round in seven minutes: '+round);assert.ok(far<2.2*g.loiter.r&&far<2e5,`never farther than ${(far/1e3).toFixed(0)} km from its post`);assert.ok(apart<5e3);assert.ok(thr<.02,`throttle at most ${thr}: it coasts and bends its way`);
});
test('stand by is an order: the group comes to rest and stays there; left to itself again it sets out again',()=>{
 const {w,g,us}=world(['imperial','vigil']);run(w,60);assert.ok(us.every(u=>V(u)>300));R.orderGroup(w,g.id,{type:'hold'});run(w,60);const at=us.map(u=>[...u.pos]);assert.ok(us.every(u=>V(u)<1)&&!g.loiter);run(w,120);us.forEach((u,i)=>assert.ok(C.len(C.sub(u.pos,at[i]))<50));
 R.orderGroup(w,g.id,{type:'auto'});run(w,60);assert.ok(us.every(u=>V(u)>300)&&g.loiter);
});
test('sent to a point the group does not stop there: it goes on round it at cruising speed',()=>{
 const {w,g,us}=world(['imperial','vigil']);run(w,20);R.orderGroup(w,g.id,{type:'move',point:[2.5e5,0,1e5]});let there=null,least=Infinity,off=0;run(w,400,()=>{const d=Math.hypot(us[0].pos[0]-2.5e5,us[0].pos[2]-1e5);if(there==null&&g.loiter&&g.loiter.key!=='post')there=w.time;least=Math.min(least,V(us[0]));if(there!=null){off=Math.max(off,d);}});
 assert.ok(there!=null&&there<250,`there after ${there} s`);assert.ok(least>100,`never under ${least.toFixed(0)} m/s`);assert.ok(off<2.2*g.loiter.r,`within ${(off/1e3).toFixed(0)} km of it`);
});
test('groups with the same post go round it at different heights and do not strike each other',()=>{
 const {w,gs,us}=world(['imperial','vigil','imperial','victory','vigil','victory'],3);let least=Infinity;run(w,380,()=>{if(w.time>150)for(const a of us)for(const b of us)if(a.group!==b.group)least=Math.min(least,C.len(C.sub(a.pos,b.pos)));});
 const ys=gs.map(g=>g.loiter.y);for(let i=0;i<3;i++)for(let j=0;j<i;j++)assert.ok(Math.abs(ys[i]-ys[j])>2500,ys.join());assert.ok(us.every(u=>!u.lastBump&&!u.dead));assert.ok(least>1500,`${least.toFixed(0)} m apart at the least`);
});
test('a group stands while something needs it where it is: a ship flown by the player, a scene of the campaign, craft in the air, a landing',()=>{
 const {w,g,us,sys}=world(['imperial','vigil']);run(w,5);assert.equal(R.loiterStays(w,g),false);
 us[1].manual=true;assert.equal(R.loiterStays(w,g),true);delete us[1].manual;w.campaign={stage:'x'};assert.equal(R.loiterStays(w,g),true);delete w.campaign;w.landings=[{sys,done:false}];assert.equal(R.loiterStays(w,g),true);w.landings[0].done=true;assert.equal(R.loiterStays(w,g),false);
 const s={id:'q',sys,n:4,state:'out'};w.squads.set('q',s);us[0].squads=['q'];assert.equal(R.loiterStays(w,g),true);s.state='docked';assert.equal(R.loiterStays(w,g),false);w.squads.delete('q');us[0].squads=[];g.convoy='c';assert.equal(R.loiterStays(w,g),true);
});
test('a ship sent somewhere by itself goes round that place too, and one told to stand by stands',()=>{
 const {w,us}=world(['imperial','vigil']),u=us[1];run(w,20);u.order={...u.order,type:'move',point:[1.2e5,0,0]};run(w,300);assert.ok(u.loiter&&V(u)>500);let off=0;run(w,300,()=>{off=Math.max(off,Math.hypot(u.pos[0]-1.2e5,u.pos[2]));});assert.ok(off<1.5e5);u.order={...u.order,type:'hold'};run(w,60);assert.ok(V(u)<1&&!u.loiter);
});
test('a turning ship asks its engines for its way alone, on both maps: the thrusters swing it, and it turns as fast at any throttle',()=>{
 const p=data.designs.imperial.p,b=[C.fleetUnit('a','a',p,0)];const u=b[0];assert.equal(C.shipTurnFed(u),null,'not before its first power step');C.fleetPowerStep(u,C.fleetSystems(u),null,0,.25);assert.ok(C.shipTurnFed(u)>.99);
 assert.equal(C.turnAccelCan({propulsion:{throttleAsked:0}},0,40),40,'at rest: what it is rated for');assert.equal(C.turnAccelCan({propulsion:{throttleAsked:.5}},10,40),20);assert.equal(C.turnAccelCan({propulsion:{throttleAsked:1}},10,40),10,'short of power: what it gives');
 const {w,g,us}=world(['imperial']),s=us[0];s.order={...s.order,type:'course',hdg:s.yaw+Math.PI/2,point:null};run(w,1);const f=C.shipFuelGauge(s);assert.ok(f==null||f.share>0);
});
