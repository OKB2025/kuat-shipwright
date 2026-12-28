// 2026-12-28 (user「任務群は1番遅い艦に合わせるようにして、ハイパードライブさせようとすると普通に置いていく」). While a group prepares its jump its ships keep together at the pace of the
// slowest: each used to run out of the jump-exclusion zone at its own top speed (a Procursator 19.4 km/s, a Vigil 28.5: 16,000 km apart when both were charged). And a sound but slow
// design beside fast ones is no cripple to be left (a Tector with a Vigil: 7,200 km in 400 s of an ordinary move). docs/task-group-together-2026-12-28.md
// Run: node --test tests/task-group-together-2026-12-28.cjs
'use strict';
const path=require('node:path'),assert=require('node:assert/strict'),{test}=require('node:test');
const root=path.resolve(process.env.KS_TEST_ROOT||path.join(__dirname,'..')),{C,R,data}=require(path.join(root,'scripts/update-ship-examples.cjs')).loadRuntime(root),plain=x=>JSON.parse(JSON.stringify(x));
const design=k=>({key:k,name:k,p:plain(data.designs[k].p),info:plain(data.designs[k].info||{}),side:data.designs[k].side,cls:data.designs[k].cls});
function world(ours,{region='kuat',charge=1,foe=false,seed=13}={}){
 const theirs=['munificent'],w=R.createWorld({region,seed,sensors:true,designs:[...new Set(ours.concat(theirs))].map(design),sides:[{faction:'empire',ai:false},{faction:'cis',ai:false}],fleets:[ours,theirs].map(L=>L.map(k=>({design:k,air:[],ground:[],troops:0})))});
 const join=side=>{const all=[...w.groups.values()].filter(x=>x.side===side),g=all[0];for(const o of all.slice(1)){for(const id of o.units){g.units.push(id);w.units.get(id).group=g.id;}w.groups.delete(o.id);}return g;};
 const g=join(0),h=join(1),us=g.units.map(i=>w.units.get(i)),en=h.units.map(i=>w.units.get(i)),S=w.sector.systems,home=S.findIndex(s=>s.gal===region),sys=home>=0&&region!=='kuat'?home:us[0].sys,nb=S[sys].links.map(i=>w.sector.edges[i]).map(q=>q.a===sys?q.b:q.a),far=foe?sys:S.findIndex((s,i)=>i!==sys&&!nb.includes(i));
 g.sys=sys;for(const u of us){u.sys=sys;u.hyperE=charge*C.hyperUnitNeedJ(u);}h.sys=far;for(const e of en){e.sys=far;if(foe){e.pos=[60e3,0,0];e.yaw=Math.PI;e.order={...e.order,fire:false};}}if(foe)R.orderGroup(w,h.id,{type:'hold'});
 const spread=()=>Math.max(...us.flatMap(a=>us.map(b=>C.len(C.sub(a.pos,b.pos)))));
 return {w,g,h,us,en,S,sys,nb,spread,scene:R.systemScene(w,sys)};
}
// Ticks until the group is in hyperspace (or `max` s): the greatest distance between two of its ships before the bursts begin, when they were charged, when each one left.
function leave(x,to,max=3000){const {w,g,us,sys,spread}=x,t0=w.time;assert.equal(R.orderJump(w,g.id,to).ok,true);let far=0,lift=null;const out=us.map(()=>null);
 for(let i=0;i<max*4&&g.sys===sys&&(g.spool||g.waitJump);i++){R.tick(w,.25);if(g.spool&&!g.spool.burstStarted)far=Math.max(far,spread());if(lift==null&&g.spool?.lifted)lift=w.time-t0;us.forEach((u,j)=>{if(u.sys==null&&out[j]==null)out[j]=w.time-t0;});}
 us.forEach((u,j)=>{if(u.sys==null&&out[j]==null)out[j]=w.time-t0;});return {far,lift,out,gone:!!g.transit};}

test('a fast and a slow ship prepare a jump together: no farther apart than they stood, charged as soon, gone within seconds of each other',()=>{
 const x=world(['procursator','vigil'],{charge:.8}),t=x.us.map(u=>.2*C.hyperUnitNeedJ(u)/C.hyperChargeNominalW(u.p)),r=leave(x,x.nb[0]);assert.ok(r.gone);
 assert.ok(r.far<10e3,`at most ${(r.far/1e3).toFixed(1)} km apart`);assert.ok(Math.abs(r.lift-Math.max(...t))<15,`charged after ${r.lift} s, ${Math.max(...t).toFixed(0)} s of the slower one's spare power: the way out costs the charge nothing`);
 assert.ok(Math.max(...r.out)-Math.min(...r.out)<=4,'one after another, as before (JUMP_STAGGER)');
});

test('five ships of very different speeds turn right about and leave as they lie: none strikes another, and the pace is the slowest one\'s',()=>{
 const x=world(['imperial','vigil','victory','tector','kontos'],{charge:.93}),a=x.S[x.sys].pos,b=x.S[x.nb[0]].pos;for(const u of x.us)u.yaw=Math.atan2(b[1]-a[1],b[0]-a[0])+Math.PI;
 const d0=x.spread(),slow=Math.min(...x.us.map(u=>C.normalTopSpeed(u)));const r=leave(x,x.nb[0]);assert.ok(r.gone);assert.ok(x.us.every(u=>!u.dead&&!u.out&&!u.lastBump),'nobody was struck');assert.ok(r.far<d0+3e3,`${(d0/1e3).toFixed(1)} km apart at the order, at most ${(r.far/1e3).toFixed(1)} km on the way`);
 const y=world(['imperial','vigil','victory','tector','kontos'],{charge:.9});assert.ok(R.orderJump(y.w,y.g.id,y.nb[0]).ok);for(let i=0;i<800;i++)R.tick(y.w,.25);const top=Math.max(...y.us.map(u=>C.len(u.velocity)));assert.ok(top<=slow*1.001&&top>slow*.85,`they run at ${(top/1e3).toFixed(1)} km/s, the slowest makes ${(slow/1e3).toFixed(1)}`);
});

test('ordered to jump while under way another way, the group stops, comes round and leaves together',()=>{
 const x=world(['imperial','vigil','victory']);R.orderGroup(x.w,x.g.id,{type:'move',point:[2e7,0,2e7]});for(let i=0;i<480;i++)R.tick(x.w,.25);assert.ok(C.len(x.us[0].velocity)>1e4);for(const u of x.us)u.hyperE=.93*C.hyperUnitNeedJ(u);
 const r=leave(x,x.nb[0]);assert.ok(r.gone);assert.ok(r.far<15e3,`${(r.far/1e3).toFixed(1)} km`);assert.ok(x.us.every(u=>!u.lastBump));
});

test('out of the half barred by a gas giant the group goes together',()=>{
 const x=world(['procursator','vigil'],{region:'yavin',charge:.9}),p=x.scene.parentDir;assert.ok(p);x.us.forEach((u,i)=>{u.pos=[p[0]*2e5,0,p[2]*2e5+2000*i];u.velocity=[0,0,0];});
 const r=leave(x,x.nb[0],2500);assert.ok(r.gone);assert.ok(r.far<10e3,`${(r.far/1e3).toFixed(1)} km`);
});

test('withdrawing with an enemy near and nobody hit, the ships hold one speed as they charge; a group under fire is left as it was',()=>{
 const x=world(['procursator','vigil','victory'],{foe:true});for(let i=0;i<120;i++)R.tick(x.w,.25);assert.ok(x.us.every(u=>!C.cruising(u)),'their holding force is up');x.us.forEach((u,i)=>{u.hyperE=.8*C.hyperUnitNeedJ(u);u.order={...u.order,fire:false};const s=[560,330,575][i];u.velocity=[s,0,0];});
 assert.ok(R.orderJump(x.w,x.g.id,x.nb[0]).ok);const d0=x.spread();let far=0;for(let i=0;i<800;i++){R.tick(x.w,.25);far=Math.max(far,x.spread());}assert.ok(far<d0+5e3,`${(d0/1e3).toFixed(1)} km apart at the order, ${(far/1e3).toFixed(1)} after 200 s`);
});

test('a sound but slow design sets the pace of an ordinary move',()=>{
 const x=world(['tector','vigil','vigil']);R.orderGroup(x.w,x.g.id,{type:'move',point:[2e7,0,0]});for(let i=0;i<960;i++)R.tick(x.w,.25);
 assert.ok(x.spread()<10e3,`${(x.spread()/1e3).toFixed(1)} km apart after 240 s`);assert.ok(C.len(x.us[0].velocity)>5e3&&C.len(x.us[1].velocity)<C.normalTopSpeed(x.us[0])*1.01);assert.equal(R.taskForceInfo(x.w,x.g.id).slow,x.us[0].id);
});
