// 2026-12-27 Hulls crush into each other by density (docs/collision-density-2026-12-27.md). User 2026-11-26「衝突の密度計算」「互いに潰れながら減り込む」「構造物の1/3以上減り込むと構造物同士の破断判定」;
// 2026-11-28: the damage is done at the moment of the blow only; hulls that do not go in push. The shield is not asked (2026-12-04).
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),zlib=require('node:zlib'),assert=require('node:assert/strict'),{test}=require('node:test');
const root=path.resolve(process.env.KS_TEST_ROOT||path.join(__dirname,'..')),cx=vm.createContext({console,performance});
for(const f of ['data/reference.js','data/imperial2.js','data/fleet.js','js/core.js'])vm.runInContext(fs.readFileSync(path.join(root,f),'utf8'),cx,{filename:f});
const {C,R,D}=vm.runInContext('({C:Core,R:Rts,D:YardFleetData.designs})',cx),NUM={Infinity,'-Infinity':-Infinity,NaN},made={};
// the figures a battle is fought with (what the worker sends the page)
const profile=k=>made[k]||(made[k]=JSON.parse(zlib.gunzipSync(fs.readFileSync(path.join(root,`data/examples/${k}/prepared.json.gz`))).toString(),(n,v)=>v&&typeof v==='object'&&!Array.isArray(v)&&typeof v.$num==='string'&&Object.keys(v).length===1?NUM[v.$num]:v).profile);
// a box of a ship without a surface record: density by its mass, plating by zone
const six=v=>[v,v,v,v,v,v],box=({len=300,massT=3e6,plate=0,bow=plate}={})=>({name:'Box',profileVersion:86,hp:1,D:1,shieldBuffer:10,reserve:0,wCap:0,crewNeed:1,crewMax:1,len,width:len*.3,height:len*.2,maxSpeed:400,turnRate:.2,accel:60,acc:1,aa:0,armorHull:0,armorDens:4000,
 propulsion:{massKg:massT*1000},zA:Array(30).fill(100),zT:Array.from({length:30},(_,z)=>z===24?bow:plate),gunArcs:six(0),ionArcs:six(0),gunBands:{long:six(0),mid:six(0),close:six(0)},gunBandRules:{long:[],mid:[],close:[]},ionRules:[],energyModel:{version:1,eta:.95},weaponCharge:1,modules:[],grid:{P:1e30}});
const unit=(id,p,team,massT)=>{const u=C.fleetUnit(id,id,p,team);u.info={mass:massT};return u;};
const pair=(pa,pz,yaw=Math.PI/2)=>{const a=unit('a',pa,0,pa.propulsion.massKg/1000),z=unit('z',pz,1,pz.propulsion.massKg/1000);a.pos=[0,0,0];a.yaw=0;z.yaw=yaw;const ha=C.hullHalf(a.p),hz=C.hullHalf(z.p);z.pos=[ha[0]+(yaw===Math.PI/2?hz[2]:hz[0]),0,0];return {a,z};};
const plain=v=>JSON.parse(JSON.stringify(v)),X=[1,0,0],crush=(o,v)=>C.hullCrush(o.a,o.z,X,v);
const left=u=>u.sec.reduce((n,s)=>n+Math.max(0,s.s),0)/u.sec.reduce((n,s)=>n+s.max,0),resolve=(u,inc,log=[])=>{C.combatResolve({ev:(x,t)=>log.push(t),rand:()=>.5,time:0,damage:1,sunk:(x,w)=>log.push('撃沈 '+w),out(){},hit(){}},u,inc,.25,C.fleetSystems(u));return log;};

test('two hulls of the same density give way alike, and the energy of motion is what the crushing takes',()=>{
 const K=crush(pair(box(),box(),Math.PI),200),m=3e9/2,rho=3e9/(300*90*60);assert.ok(Math.abs(K.a.depth-K.z.depth)<.02*K.s,`${K.a.depth} / ${K.z.depth}`);
 // each front moves at v/2, so the pressure is q·ρ + ½ρ(v/2)²: ds = −µ·v·dv / (A·ρ·(q + v²/8))
 let s=0;const A=90*60,n=20000;for(let i=0;i<n;i++){const v=200*(i+.5)/n;s+=m*v*(200/n)/(A*rho*(C.CRUSH.q+v*v/8));}assert.ok(Math.abs(K.s/s-1)<.05,`${K.s.toFixed(1)} m, worked out by hand ${s.toFixed(1)} m`);
});
test('the denser hull goes into the other whole, once it is denser by more than 1 + v²/2q',()=>{
 const light=box({massT:1.5e6}),heavy=box({massT:9e6}),K=crush(pair(heavy,light),200);assert.equal(K.a.depth,0);assert.ok(K.z.depth>10);
 const near=crush(pair(box({massT:4.5e6}),box()),200);assert.ok(near.a.depth>0&&near.z.depth>near.a.depth,`${near.a.depth} / ${near.z.depth}`);
});
test('faster, and heavier, goes deeper',()=>{
 let was=0;for(const v of [50,100,200,400]){const K=crush(pair(box(),box()),v);assert.ok(K.s>was);was=K.s;}
 // the same hull with its tanks full: heavier, no denser to the touch
 const a=pair(box(),box()),b=pair(box(),box());b.a.info.mass*=4;assert.ok(crush(b,100).s>crush(a,100).s*1.3);
});
test('plating at the bow decides which of two equal hulls gives way',()=>{
 const K=crush(pair(box({bow:2}),box()),200);assert.equal(K.a.depth<.5,true,'the plated bow stands: '+K.a.depth);assert.ok(K.z.depth>10);
});
test('a third of the structure gone breaks the ship; less, or a narrow hole however deep, does not',()=>{
 const low=crush(pair(box({bow:2}),box()),60),high=crush(pair(box({bow:2}),box()),300);assert.ok(low.z.judged<1/3);assert.equal(low.z.broken.length,0);assert.ok(high.z.judged>=1/3);assert.equal(high.z.broken.length,1);
 const o=pair(box({bow:2}),box()),inc=C.combatIncoming(),log=[];C.hullImpact(inc,o.z,o.a,{a:o.a,z:o.z,point:[150,0,0],n:X,vn:300,ma:3e6,mz:3e6});resolve(o.z,inc,log);assert.equal(o.z.dead,true,'amidships');assert.ok(log.some(t=>/折れた/.test(t))&&log.some(t=>/船体破断/.test(t)),log.join(' / '));
 const spike=crush(pair(box({len:60,massT:4e5,plate:2}),box()),400);assert.ok(spike.z.judged>=1/3,'it goes deep: '+spike.z.judged);assert.equal(spike.z.broken.length,0,'and leaves a hole');
});
test('the shield is not asked, and the blow is told in the log',()=>{
 const o=pair(profile('dreadnaught'),profile('dreadnaught')),inc=C.combatIncoming(),f0=o.z.shield;assert.ok(f0>0);const tt=C.hullImpact(inc,o.z,o.a,{a:o.a,z:o.z,point:[300,0,0],n:X,vn:100,ma:1,mz:1});assert.ok(tt>0);assert.equal(inc.sf,0);const log=resolve(o.z,inc);assert.ok(o.z.shield>=f0*.999);assert.ok(left(o.z)<1);assert.ok(log.some(t=>/衝突で \d+ m 潰れた/.test(t)),log.join(' / '));
});
test('a small ship and a large one: the small one is wrecked, the large one is marked; two of a size wreck each other',()=>{
 const o=pair(profile('gozanti'),profile('imperial')),K=crush(o,400);assert.ok(!K||K.z.sec.every(v=>v<.001));
 const e=pair(profile('imperial'),profile('imperial')),k=crush(e,400);assert.ok(k.a.depth>100&&k.z.depth>100,`${k.a.depth} / ${k.z.depth}`);
 const d=pair(profile('imperial'),profile('dreadnaught')),q=crush(d,400);assert.ok(Math.max(...q.z.sec)>.5&&Math.max(...q.a.sec)<.05,`${Math.max(...q.z.sec)} / ${Math.max(...q.a.sec)}`);
});
// 2026-12-31 user「インペリアル級の装甲考えると小型艦の衝突でダメージ受けるのは変では」
test('small ships that run into an Imperial at 400 m/s break on it: his structure keeps 99.9 of a hundred parts, no section goes, and no metres are told of him; how deep a hull is crushed leaves out the open ways between its bodies',()=>{
 for(const [k,up] of [['nebulon_b',0],['nebulon_b',105],['raider_ii',0],['marauder',0]]){const o=pair(profile(k),profile('imperial'));o.z.pos[1]=up;/* into the ridge on his deck, or the side of his hull */const K=crush(o,400),inc=C.combatIncoming();assert.ok(K,k);C.hullImpact(inc,o.z,o.a,{a:o.a,z:o.z,point:[0,0,0],n:X,vn:400,ma:1,mz:1});const log=resolve(o.z,inc);
  assert.ok(left(o.z)>.999,`${k}: ${left(o.z)}`);assert.equal(o.z.secLost.length,0);assert.ok(o.z.mods.filter(m=>m<=0).length<=6);assert.ok(!log.some(t=>/潰れた/.test(t)),log.join(' / '));assert.ok(Math.max(...K.a.sec)>.01,'the small one is crushed');}
 const o=pair(profile('nebulon_b'),profile('imperial')),K=crush(o,400);assert.ok(K.a.depth<70,'71.4 m with the gap in its keel: '+K.a.depth);
});
// ---- held in each other
const run=(o,secs,opts={})=>{const joins={},hits=[];let t=0;for(;t<secs;t+=.05){for(const u of [o.a,o.z])u.pos=C.add(u.pos,C.mul(u.velocity,.05));opts.each?.(t,joins);hits.push(...C.hullCollide([o.a,o.z],{joins,time:t,dt:.05}).filter(c=>c.vn>C.HULL_HIT.min));}return {joins,hits};};
test('hulls that have gone in slow down over the depth they go and then hold together, with one blow; engines pull them apart',()=>{
 const o=pair(box({bow:2}),box());o.a.velocity=[60,0,0];o.z.velocity=[0,0,0];const d0=o.z.pos[0]-o.a.pos[0],r=run(o,6),K=r.hits[0].crush;assert.equal(r.hits.length,1,'one blow');assert.ok(K.s>C.CRUSH.join);
 const sunk=d0-(o.z.pos[0]-o.a.pos[0]);assert.ok(Math.abs(sunk-K.s)<4,`sunk ${sunk.toFixed(1)} of ${K.s.toFixed(1)} m`);assert.ok(C.len(C.sub(o.a.velocity,o.z.velocity))<1,'together');assert.ok(Math.abs(o.a.velocity[0]-30)<2,'momentum is kept: '+o.a.velocity[0]);
 const hard=run(o,4,{each:()=>{o.a.velocity=C.add(o.a.velocity,[-20,0,0]);}});assert.equal(hard.hits.length,0,'no further blow');assert.ok(o.z.pos[0]-o.a.pos[0]>d0,'it is out');
});
test('hulls that broke let go, and do not strike again as they part; what is cut right through is passed',()=>{
 for(const v of [180,300]){const o=pair(box({bow:2}),box());o.a.velocity=[v,0,0];o.z.velocity=[0,0,0];const d0=o.z.pos[0]-o.a.pos[0],r=run(o,12),K=r.hits[0].crush;assert.equal(r.hits.length,1,'one blow at '+v);assert.ok(K.z.broken.some(b=>b.main));assert.equal(K.through,v===300);
  const d=o.z.pos[0]-o.a.pos[0];if(K.through)assert.ok(d<-d0,'out on the far side: '+d);else assert.ok(d>d0,'apart again: '+d);}
});
test('hulls that have come apart sideways are free of each other, and meet again as anyone; two that rest in each other hold on however long nobody ticks them',()=>{
 const o=pair(box({bow:2}),box());o.a.velocity=[60,0,0];o.z.velocity=[0,0,0];const r=run(o,6);assert.ok(Object.values(r.joins).some(j=>!j.touch));const together=o.z.pos[0]-o.a.pos[0];
 // nobody ticks them for a minute: still in each other, no push apart and no blow
 C.hullCollide([o.a,o.z],{joins:r.joins,time:70,dt:.05});assert.ok(Math.abs(o.z.pos[0]-o.a.pos[0]-together)<1,'no jump apart');
 // a pair of another system is none of this call's
 const n=Object.keys(r.joins).length;C.hullCollide([unit('q',box(),0,3e6)],{joins:r.joins,time:90,dt:.05});assert.equal(Object.keys(r.joins).length,n);
 o.z.pos=C.add(o.z.pos,[0,0,900]);o.z.velocity=[0,0,30];o.a.velocity=[0,0,0];for(let t=90;t<93;t+=.05)C.hullCollide([o.a,o.z],{joins:r.joins,time:t,dt:.05});
 assert.deepEqual(plain(o.z.velocity),[0,0,30],'nothing holds it');assert.equal(Object.keys(r.joins).length,0);
});
test('the crew of a section that is lost is counted once',()=>{
 const o=pair(box({bow:2}),box()),inc=C.combatIncoming();o.z.p={...o.z.p,crewNeed:1000};o.z.crew=1000;C.hullImpact(inc,o.z,o.a,{a:o.a,z:o.z,point:[150,0,0],n:X,vn:300,ma:3e6,mz:3e6});const r=inc.crush[0];resolve(o.z,inc);
 const share=o.z.sec.reduce((n,s,k)=>n+(o.z.secLost.includes(k)?.2:.2*Math.min(1,r.sec[k]/.5)),0);assert.ok(1000-o.z.crew<=1000*share*.7*1.02+1,`${1000-o.z.crew} of ${(1000*share*.7).toFixed(0)}`);assert.ok(o.z.crew<1000);
});
test('a craft that touches a ship keeps the earlier rule',()=>{
 const p={...box({len:12,massT:10}),cls:{craft:true}},a=unit('a',p,0,10),z=unit('z',box(),1,3e6),inc=C.combatIncoming();a.pos=[0,0,0];z.pos=[0,0,40];const tt=C.hullImpact(inc,a,z,{a,z,point:[0,0,1],n:[0,0,1],vn:100,ma:10,mz:3e6});assert.ok(tt>0);assert.equal(inc.crush,null);assert.equal(inc.direct,tt);
});
test('a ship of the trial, which carries no info, weighs what its design does, as in the menu\'s battles',()=>{
 for(const k of ['imperial','dreadnaught','gozanti']){const u=C.fleetUnit('u',k,profile(k),0),t=profile(k).propulsion.massKg/1000;assert.equal(u.info,undefined);assert.ok(Math.abs(C.hullMass(u)/t-1)<1e-9,`${k}: ${C.hullMass(u)} of ${t}`);assert.ok(Math.abs(C.hullMass({...u,info:D[k].info})/t-1)<.01,k+' in the menu');}
});
// ---- the menu's fleet battle (Rts), and out of hyperspace
function world(ka,kb){
 const d=(k,key)=>({...JSON.parse(JSON.stringify({...D[k],p:undefined})),key,p:profile(k)}),w=R.createWorld({mode:'test',region:'kuat',seed:13,sensors:false,designs:[d(ka,'A'),d(kb,'B')],sides:[{faction:'rebel',ai:false},{faction:'empire',ai:false}],fleets:[{ctgs:[{name:'c',tgs:[{name:'g',ships:[{design:'A'}]}]}]},[{design:'B'}]]});
 const g=[...w.groups.values()].find(g=>g.side===0),h=[...w.groups.values()].find(g=>g.side===1),u=w.units.get(g.flag),e=w.units.get(h.flag);h.sys=u.sys;e.sys=u.sys;for(const q of [g,h])R.orderGroup(w,q.id,{type:'hold'});for(const q of [u,e]){q.order={...q.order,type:'hold',fire:false};q.shield=0;}g.order={type:'hold',fire:false};h.order={type:'hold',fire:false};return {w,g,h,u,e};
}
test('in the menu\'s fleet battle two ships that meet crush each other by the same rule, once',()=>{
 const {w,u,e}=world('dreadnaught','dreadnaught'),hu=C.hullHalf(u.p);u.yaw=0;e.yaw=Math.PI/2;e.pos=C.add(u.pos,[hu[0]+hu[2]+20,0,0]);u.velocity=[200,0,0];e.velocity=[0,0,0];const blows=[],hit=C.hullImpact;C.hullImpact=function(inc,a,b,c){const tt=hit.apply(this,arguments);if(tt>0)blows.push([a.id,tt,c.crush?.s]);return tt;};
 try{for(let i=0;i<12;i++)R.tick(w,.25);}finally{C.hullImpact=hit;}
 assert.equal(blows.length,2,JSON.stringify(blows));assert.ok(blows[0][2]>C.CRUSH.join);assert.ok(left(u)<1&&left(e)<1);assert.ok(Object.keys(w.joins).length===1);
});
test('out of hyperspace into a ship: it runs in along its own heading at HYPER_SPACE.impact and stands in it',()=>{
 const {w,u,e}=world('dreadnaught','munificent');u.yaw=0;e.yaw=Math.PI/2;e.pos=[5000,0,0];u.pos=[5000,0,0];u.velocity=[R.HYPER_SPACE.residual,0,0];e.velocity=[0,0,0];u.hyperImpact={by:e.id};const blows=[],hit=C.hullImpact;C.hullImpact=function(inc,a,b,c){const tt=hit.apply(this,arguments);blows.push({id:a.id,tt,c});return tt;};
 try{R.tick(w,.25);}finally{C.hullImpact=hit;}
 assert.equal(blows.length,2);assert.equal(blows[0].c.vn,R.HYPER_SPACE.impact);assert.ok(Math.abs(blows[0].c.n[0]-1)<1e-6,'along its heading');assert.ok(blows.every(b=>b.tt>0));assert.ok(u.pos[0]<e.pos[0],'it stands before the ship it ran into, not in its middle');assert.ok(left(e)<1);
});
test('a ship out of hyperspace goes in at the speed it struck at: the ship struck is pushed on, not pulled toward it, and momentum is kept',()=>{
 const o=pair(box({bow:2}),box()),joins={},c={a:o.a,z:o.z,vn:100,ma:3e6,mz:3e6,hyper:true};o.a.velocity=[40,0,0]/* what the drop-out leaves it */;o.z.velocity=[0,0,0];C.hullRunInto(c,o.a.pos,o.z.pos,joins,0);assert.ok(Object.keys(joins).length);
 const at=o.z.pos[0];for(let t=.05;t<4;t+=.05){for(const u of [o.a,o.z])u.pos=C.add(u.pos,C.mul(u.velocity,.05));C.hullCollide([o.a,o.z],{joins,time:t,dt:.05});assert.ok(o.z.velocity[0]>=-1e-9,`${t}: ${o.z.velocity[0]}`);}
 assert.ok(o.z.pos[0]>at);assert.ok(Math.abs(o.a.velocity[0]+o.z.velocity[0]-100)<1e-6);
});
test('two that lie in each other when a turn of the fleet battle ends still do in the next',()=>{
 const work={phase:'execute',units:[],events:[],turn:0,last:{units:[],events:[],time:5,winner:null,joins:{'a|z':{n:[1,0,0],t:5}}}};assert.equal(C.fleetFinish(work),true);assert.deepEqual(Object.keys(work.joins),['a|z']);
});
