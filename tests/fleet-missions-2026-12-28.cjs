'use strict';
// Missions of task groups, the fleet's mission and doctrine, and the action cards (docs/fleet-missions-2026-12-28.md).
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const root=path.join(__dirname,'..'),{C,R,data}=require('../scripts/update-ship-examples.cjs').loadRuntime(root),J=v=>JSON.parse(JSON.stringify(v));
// A: [[ships]...] of side 0, B: of side 1, facing each other d km apart; at: {group no: [x, z] km} moves groups. side options in s.
function battle({A,B,fa='empire',fb='cis',d=60,seed=3,ai=[false,true],s=[{staff:true},{staff:true}],sensors=false,air=true,at=null}){
 const names=[...new Set([...A,...B].flat())],designs=names.map(k=>({...J(data.designs[k]),key:k}));
 const force=(f,gs,p)=>({ctgs:[{name:f+p,tgs:gs.map((l,j)=>({name:p+(j+1),deploy:{sys:5},ships:l.map((x,i)=>({design:x,name:`${x}-${p}${j}${i}`,air:air?R.defaultAir(data.designs[x].info,f):[]}))}))}]});
 const w=R.createWorld({seed,region:'kuat',designs,convoyMode:false,sensors:sensors?undefined:false,sides:[{faction:fa,ai:ai[0],...s[0]},{faction:fb,ai:ai[1],...s[1]}],fleets:[force(fa,A,'A'),force(fb,B,'B')]});
 const no=g=>w.units.get(g.units[0]).name.split('-')[1],gs=side=>[...w.groups.values()].filter(g=>g.side===side).sort((a,b)=>no(a)<no(b)?-1:1);R.step(w,.25);
 for(const side of [0,1])gs(side).forEach((g,j,l)=>{const q=at?.[side]?.[j]||[(side?1:-1)*d/2,(j-(l.length-1)/2)*8];g.tf=null;g.holdPos=null;g.inbound=null;g.units.forEach((id,i)=>{const u=w.units.get(id);delete u.warp;u.sys=5;u.pos=[q[0]*1000,0,q[1]*1000+i*2500];u.yaw=side?Math.PI:0;u.velocity=[0,0,0];});});
 for(const B of w.battles.values())delete B.air;/* looked at before the ships were set down */
 return {w,g:n=>w.groups.get([...w.units.values()].find(u=>u.name.endsWith(`-${n[0]}${n[1]-1}0`)).group) /* fast ships are made a scout group with a name of its own */,gs,facts:side=>R.staffFacts(w,side,5,R.systemUnits(w,5)),look:(key,side=0)=>R.ACTION_CARDS[key].look(R.staffFacts(w,side,5,R.systemUnits(w,5))),u:n=>[...w.units.values()].find(u=>u.name===n)};}
const flat=(a,b)=>Math.hypot(a[0]-b[0],a[2]-b[2])/1000,mid=(w,g)=>{const l=g.units.map(i=>w.units.get(i)).filter(R.fighting);return [0,1,2].map(k=>l.reduce((a,u)=>a+u.pos[k],0)/l.length);};
const push=(b,n,v)=>{for(const id of b.g(n).units)b.w.units.get(id).velocity=v;};

test('a world without a staff has none of this, and an order of the player\'s takes a group out of the staff\'s hands',()=>{
 const b=battle({A:[['victory']],B:[['munificent']],s:[{},{}]});for(let i=0;i<6;i++)R.step(b.w,1);
 assert.equal(b.w.staffed,undefined);assert.ok([...b.w.groups.values()].every(g=>!g.missions));assert.deepEqual(J(R.cards(b.w,0)),[]);assert.equal(R.stanceInfo(b.w,0),null);assert.equal(R.setStance(b.w,0,{kind:'attack'}).ok,false);
 const q=battle({A:[['victory'],['vindicator']],B:[['munificent']],ai:[false,true]});R.step(q.w,2.5);assert.ok(q.g('A1').missions.length);
 R.orderGroup(q.w,q.g('A1').id,{type:'hold'});R.step(q.w,2.5);const row=R.stanceInfo(q.w,0).groups.find(x=>x.gid===q.g('A1').id);assert.equal(row.byHand,true);assert.equal(row.act,null);assert.equal(q.g('A1').order.type,'hold');
 assert.equal(R.setAct(q.w,0,q.g('A1').id,null).ok,true);R.step(q.w,2.5);assert.equal(R.stanceInfo(q.w,0).groups.find(x=>x.gid===q.g('A1').id).byHand,false);
});
test('the eight actions: who can be given which, and why not',()=>{
 const b=battle({A:[['victory'],['vindicator']],B:[['munificent']],ai:[false,true]}),{w}=b,a=b.g('A1').id,f=b.u('munificent-B00').id;
 assert.deepEqual(Object.keys(R.MISSIONS),['fire','rush','keep','ward','scout','land','wait','back']);
 for(const [k,to] of [['fire',{unit:f}],['rush',null],['keep',{point:[0,0,0]}],['ward',{group:b.g('A2').id}],['scout',null],['wait',null],['back',null]])assert.deepEqual(J(R.setAct(w,0,a,{kind:k,to})),{ok:true},k);
 assert.equal(R.setAct(w,0,a,'land').ok,false);assert.equal(R.setAct(w,0,a,{kind:'ward',to:{group:a}}).why,'自分の群は守れません');assert.equal(R.setAct(w,0,a,{kind:'ward'}).why,'守る味方を選んでください');assert.equal(R.setAct(w,0,a,'x').ok,false);
 assert.equal(R.setAct(w,0,b.g('B1').id,'fire').ok,false,'not the enemy\'s groups');assert.equal(R.orderMission(w,b.g('B1').id,{kind:'wait'}).ok,false);
});
test('射撃 closes to where its guns tell or stays at the end of their reach; 突入 goes in; 確保 holds a place; 後退 goes to the rear',()=>{
 const run=(m,d=50,t=70)=>{const b=battle({A:[['imperial2']],B:[['munificent']],ai:[false,false],s:[{},{}],d,air:false});for(const u of b.w.units.values()){u.order={...u.order,fire:false};}const r=R.orderMission(b.w,b.g('A1').id,m);assert.equal(r.ok,true);R.orderGroup(b.w,b.g('B1').id,{type:'hold'});for(let i=0;i<t;i++)R.step(b.w,1);return {b,d:flat(mid(b.w,b.g('A1')),mid(b.w,b.g('B1')))};};
 const best=run({kind:'fire'}).d,edge=run({kind:'fire',reach:'edge'}).d,rush=run({kind:'rush'}).d,start=50;assert.ok(rush<best-1&&best<edge+.1&&edge<12&&edge<start,`rush ${rush} best ${best} edge ${edge}`);/* 2026-12-30 (docs/fleet-fight-range-2026-12-28.md) best<edge-1 before: the Imperial II judges for herself that she is best off near the end of her reach against a Munificent */
 const keep=run({kind:'keep',to:{point:[-30000,0,8000]}},140,100).b;assert.ok(flat(mid(keep.w,keep.g('A1')),[-30000,0,8000])<9,'at its place');
});
test('a mission waits for its cue: another group\'s fire, the enemy near, or the player\'s word',()=>{
 const b=battle({A:[['victory'],['vindicator']],B:[['munificent']],ai:[false,true],s:[{},{}],d:50}),{w}=b,a=b.g('A1'),q=b.g('A2');
 R.orderMission(w,q.id,{kind:'rush',start:{on:'fires',gid:a.id}});R.orderMission(w,a.id,{kind:'fire',start:{on:'hand'}});R.step(w,2.5);assert.equal(a.missions[0].state,'wait');assert.equal(q.missions[0].state,'wait');
 assert.equal(R.cueMission(w,a.id),true);R.step(w,2.5);assert.equal(a.missions[0].state==='go'||a.missions[0].state==='on',true);assert.equal(q.missions[0].state,'wait','A1 has not fired yet');
 for(let i=0;i<90&&q.missions[0].state==='wait';i++){R.step(w,1);}assert.notEqual(q.missions[0].state,'wait');assert.ok(a.units.some(id=>w.units.get(id).firingAt),'once A1 fires');
});
test('a group that has lost what it was to bear goes to the rear and is not sent in again by itself; one told to fight to the last stays',()=>{
 for(const [limit,back] of [['light',true],['last',false]]){const b=battle({A:[['vindicator','vindicator','vindicator'],['victory']],B:[['munificent']],ai:[false,true],s:[{},{}],d:120}),{w}=b,g=b.g('A1');R.orderMission(w,g.id,{kind:'fire',limit});R.step(w,2.5);
  w.units.get(g.units[1]).out='電源喪失';R.step(w,2.5);assert.equal(g.missions[0].kind==='back',back,limit);if(back){assert.equal(g.relief.held,true);assert.match(g.missions[0].why,/^戦力 \d+%$/);} }
});
test('the plan\'s marks (g.intent) change nothing a group does',()=>{
 const run=mark=>{const b=battle({A:[['victory'],['vindicator']],B:[['munificent']],d:90});if(mark)for(const g of b.gs(0))g.intent=mark;for(let i=0;i<30;i++)R.step(b.w,1);return JSON.stringify([...b.w.units.values()].map(u=>u.pos));};assert.equal(run(null),run('pin'));
});
test('the staff deals out: a reserve, craft held outside the guns, a rush where the doctrine likes the melee; 制圧 and 防御 hold places',()=>{
 const draft=(o,st)=>{const b=battle(o);if(st)R.orderStance(b.w,0,st,'ai');return {b,m:Object.fromEntries([...R.draftMissions(b.facts(0))].map(([id,l])=>[b.w.units.get(b.w.groups.get(id).units[0]).name,l[0]]))};};
 const A=[['imperial2'],['victory'],['vindicator'],['vindicator']],B=[['munificent']];
 let q=draft({A,B});assert.ok(Object.values(q.m).some(m=>m.kind==='wait'),'a reserve');assert.ok(Object.values(q.m).filter(m=>m.kind==='fire').length>=2);
 q=draft({A:[['victory'],['acclamator']],B,fa:'republic'});assert.equal(Object.values(q.m).filter(m=>m.kind==='rush').length,1);
 q=draft({A,B},{kind:'control',to:{point:[10000,0,0]}});const keep=Object.values(q.m).filter(m=>m.kind==='keep');assert.ok(keep.length>=2);assert.deepEqual(J(keep[0].to.point),[10000,0,0]);
 q=draft({A,B},{kind:'defend'});assert.ok(Object.values(q.m).filter(m=>m.kind==='keep').length>=2);
});
test('before the first contact the plan shows what the staff would give each group, by the doctrine and the ships alone',()=>{
 const b=battle({A:[['imperial2'],['victory'],['tector'],['vindicator']],B:[['munificent']],ai:[false,true]}),{w}=b;w.battles.clear();for(const g of w.groups.values())delete g.missions;const acts=()=>J(R.stanceInfo(w,0).groups.map(g=>[g.act,g.name,g.why,g.state]));
 const a=acts();assert.ok(a.every(x=>x[0]&&x[3]==='plan'));const n=a.filter(x=>x[0]==='wait');assert.ok(n.length>=1);assert.match(n[0][2],/^予備。戦力の\d+%$/);assert.ok([...w.groups.values()].every(g=>!g.missions),'nothing is given yet');
 R.setStance(w,0,{kind:'control',doctrine:{reserve:0}});const c=acts();assert.ok(c.every(x=>x[0]==='keep'),JSON.stringify(c));
});
test('a doctrine is made of the player\'s choices and his faction\'s; one saved before it was a flowchart keeps the cards it named first',()=>{
 const e=R.cleanFleetDoctrine(null,'empire'),n=R.cleanFleetDoctrine(null,'rebel');assert.equal(e.reach,'best');assert.equal(e.reserve,30);assert.equal(n.reach,'far');assert.equal(n.lead,'air');assert.deepEqual(J(e.flow),J(R.flowSample('empire')));
 const d=R.cleanFleetDoctrine({name:'  近くで決める  ',reach:'close',reserve:'40',loss:'nonsense',first:['melee','melee','no such','flank','waves'],never:['flank']},'empire');
 assert.equal(d.name,'近くで決める');assert.equal(d.reach,'close');assert.equal(d.reserve,40);assert.equal(d.loss,'normal');assert.deepEqual(Object.values(J(d.flow.nodes)).filter(x=>x.t==='do').map(x=>[x.k,!!x.ask]),[['scout_first',false],['melee',true],['waves',true]]);
});
test('every sample is a flowchart that can be followed: nothing loose, no ring of forks, all of it known, and it comes back the same from a store',()=>{
 for(const f of [...Object.keys(R.FLEET_DOCTRINES),'newrepublic']){const s=R.flowSample(f);assert.deepEqual(J(R.cleanFlow(J(s))),J(s),f);assert.deepEqual(J(R.flowLoose(s)),[],f);assert.ok(s.order.length>=3);for(const n of Object.values(s.nodes)){assert.ok(R.flowKeys(n.t)[n.k],n.k);for(const [p,to] of Object.entries(n.out)){assert.ok(R.FLOW_PORTS[n.t].includes(p));assert.ok(s.nodes[to]);}}}
 for(const K of Object.values(R.FLOW_IFS))if(K.n)assert.ok(K.n.min<=K.n.v&&K.n.v<=K.n.max&&K.n.step>0);
});
test('lines: a ring of forks alone is refused with the reason, one with a move in it is taken; none goes to a situation; what a file holds is made harmless',()=>{
 let f={v:1,order:['a'],nodes:{a:{t:'when',k:'guns',out:{next:'b'}},b:{t:'if',k:'ratio',v:1,out:{}},c:{t:'if',k:'split',out:{}},d:{t:'do',k:'melee',out:{}}}};
 let r=R.flowLink(f,'b','no','c');assert.ok(r.ok);f=r.flow;r=R.flowLink(f,'c','no','b');assert.equal(r.ok,false);assert.match(r.why,/「動き」の箱/);assert.deepEqual(J(r.flow),J(f));r=R.flowLink(f,'c','yes','d');assert.ok(r.ok);r=R.flowLink(r.flow,'d','next','b');assert.ok(r.ok);f=r.flow;
 assert.equal(R.flowLink(f,'d','next','a').ok,false);assert.equal(R.flowLink(f,'d','yes','b').ok,false);assert.equal(R.flowLink(f,'d','next','d').ok,false);assert.equal(R.flowLink(f,'c','yes',null).flow.nodes.c.out.yes,undefined);assert.deepEqual(J(R.flowLoose(R.flowLink(f,'c','yes',null).flow)),['d']);
 assert.equal(R.cleanFlow(null),null);const bad=R.cleanFlow({order:['x','a','a'],nodes:{a:{t:'when',k:'far',out:{next:'b'}},b:{t:'if',k:'ratio',v:1e9,out:{yes:'c',no:'zz'}},c:{t:'if',k:'split',out:{yes:'b'}},d:{t:'do',k:'__proto__'},e:{t:'when',k:'guns'},'<b>':{t:'do',k:'melee'}}});
 assert.deepEqual(J(bad),{v:1,order:['a','e'],nodes:{a:{t:'when',k:'far',out:{next:'b'}},b:{t:'if',k:'ratio',out:{yes:'c'},v:3},c:{t:'if',k:'split',out:{}},e:{t:'when',k:'guns',out:{}}}});
});
// ---- the 23 cards: each once where it should show, and once where it should not ----
const CASES={
 strike_all:[()=>battle({A:[['venator']],B:[['munificent']],fa:'republic',d:200}),()=>battle({A:[['venator']],B:[['munificent']],fa:'republic',d:40})],
 hold_fighters:[()=>{const b=battle({A:[['venator']],B:[['providence']],fa:'republic',d:200});let n=0;for(const s of b.w.squads.values())if(s.side===1&&n<60){s.state='out';s.ops=null;s.sys=5;s.pos=[-60000,0,0];s.vel=[-1000,0,0];n++;}return b;},()=>battle({A:[['venator']],B:[['providence']],fa:'republic',d:200})],
 recover_off:[()=>{const b=battle({A:[['venator'],['victory']],B:[['munificent']],fa:'republic',d:70,s:[{staff:true,fleetDoctrine:{lead:'guns'}},{staff:true}]});let n=0;for(const s of b.w.squads.values())if(s.side===0&&n<3&&s.home===b.u('venator-A00').id){s.state='return';n++;}return b;},()=>battle({A:[['venator'],['victory']],B:[['munificent']],fa:'republic',d:70})],
 carriers_first:[()=>battle({A:[['venator']],B:[['munificent'],['providence']],fa:'republic',d:100}),()=>battle({A:[['venator']],B:[['munificent'],['munificent']],fa:'republic',d:100})],
 all_sides:[()=>battle({A:[['venator']],B:[['munificent']],fa:'republic',d:100}),()=>battle({A:[['victory']],B:[['munificent']],d:100,air:false})],
 flank:[()=>{const b=battle({A:[['victory'],['vindicator']],B:[['munificent']],d:40}),g=b.g('A2');for(const id of g.units)b.w.units.get(id).sys=null;const S=b.w.sector.systems[5],e=b.w.sector.edges[S.links[0]],from=e.a===5?e.b:e.a;g.sys=null;g.transit={from,to:5,path:[from,5],legs:[],t0:b.w.time,t1:b.w.time+120};return b;},()=>battle({A:[['victory'],['vindicator']],B:[['munificent']],d:40})],
 melee:[()=>{const b=battle({A:[['imperial2']],B:[['munificent']],d:30});push(b,'B1',[400,0,0]);return b;},()=>battle({A:[['imperial2']],B:[['munificent']],d:30})],
 cross_t:[()=>{const b=battle({A:[['invisible_hand']],B:[['munificent','munificent','munificent']],d:40,air:false/* 2026-12-30 her hangar is in reach of a deck now, and full of craft she stands behind as a carrier does */});[...b.w.units.values()].filter(u=>u.side===1).forEach((u,i)=>{u.pos=[20000+i*4000,0,0];u.velocity=[-600,0,0];});return b;},()=>battle({A:[['invisible_hand']],B:[['munificent','munificent','munificent']],d:40,air:false})],
 defeat_detail:[()=>battle({A:[['imperial2'],['victory']],B:[['munificent'],['recusant']],at:{0:[[-20,-5],[-20,5]],1:[[20,0],[20,120]]}}),()=>battle({A:[['imperial2'],['victory']],B:[['munificent'],['recusant']],at:{0:[[-20,-5],[-20,5]],1:[[20,0],[20,10]]}})],
 split_fire:[()=>battle({A:[['victory'],['vindicator','vindicator']],B:[['providence']],d:50}),()=>battle({A:[['victory']],B:[['providence']],d:50})],
 cut_off:[()=>{const b=battle({A:[['imperial2'],['vindicator']],B:[['munificent']],d:30});push(b,'B1',[400,0,0]);return b;},()=>battle({A:[['imperial2'],['vindicator']],B:[['munificent']],d:30})],
 slow_down:[()=>{const b=battle({A:[['venator']],B:[['providence']],fa:'republic',d:30});push(b,'B1',[1900,0,0]);return b;},()=>battle({A:[['venator']],B:[['providence']],fa:'republic',d:30})],
 torpedo_first:[()=>{const b=battle({A:[['victory'],['kontos']],B:[['munificent']],d:80});return b;},()=>battle({A:[['victory'],['victory']],B:[['munificent']],d:80})],
 push_reserve:[()=>{const b=battle({A:[['imperial2'],['victory']],B:[['munificent']],d:40});b.g('A2').relief={sys:5,b:b.w.battles.get(5).t0,st:'wait',t:0,held:true};b.w.battles.get(5).top={0:1e9};return b;},()=>battle({A:[['imperial2'],['victory']],B:[['munificent']],d:40})],
 waves:[()=>{const b=battle({A:[['imperial2','imperial2','imperial2'],['victory']],B:[['munificent']],d:40});b.g('A2').relief={sys:5,b:b.w.battles.get(5).t0,st:'wait',t:0,held:true};R.groupLeft(b.w,b.g('A1'));b.w.units.get(b.g('A1').units[0]).out='x';b.w.units.get(b.g('A1').units[1]).out='x';return b;},()=>battle({A:[['vindicator'],['victory']],B:[['munificent']],d:40})],
 decoy:[()=>{const b=battle({A:[['victory'],['vindicator']],B:[['munificent']],at:{0:[[-60,0],[-60,10]],1:[[0,0]]}});R.orderStance(b.w,0,{kind:'control',to:{point:[0,0,0]}},'ai');return b;},()=>battle({A:[['victory'],['vindicator']],B:[['munificent']],at:{0:[[-60,0],[-60,10]],1:[[0,0]]}})],
 turn_back:[()=>battle({A:[['victory'],['imperial2']],B:[['mon_mothma']],d:90}),()=>battle({A:[['victory'],['imperial2']],B:[['mon_mothma']],d:30})]/* 2026-12-30 was a Providence, whose missiles made it their equal (docs/missile-strength-2026-12-30.md) */,
 spoil:[()=>{const b=battle({A:[['imperial2'],['victory']],B:[['munificent'],['recusant']],at:{0:[[-20,-5],[-20,5]],1:[[20,0],[20,120]]}});R.orderStance(b.w,0,{kind:'defend'},'ai');push(b,'B2',[0,0,-800]);return b;},()=>battle({A:[['imperial2'],['victory']],B:[['munificent'],['recusant']],at:{0:[[-20,-5],[-20,5]],1:[[20,0],[20,10]]}})],
 scout_first:[()=>{const b=battle({A:[['victory'],['arquitens_546']],B:[['munificent']],d:200});for(const u of b.w.units.values())if(u.side===1)u.warp={};return b;},()=>battle({A:[['victory'],['vindicator']],B:[['munificent']],d:60})],
 rear_guard:[()=>battle({A:[['vindicator'],['vindicator']],B:[['providence']],d:60}),()=>battle({A:[['victory'],['victory']],B:[['munificent']],d:60})],
 charge_cover:[()=>{const b=battle({A:[['imperial2'],['arquitens_546']],B:[['providence']],d:40,air:false/* 2026-12-30 filled to the brim, her wider hangar (docs/coarse-zones-2026-12-30.md) makes the Arquitens an air group; her own complement is five */});const u=b.u('imperial2-A00');u.underFire=true;u.raised=b.w.battles.get(5).t0;u.shield=u.shieldMax*.2;return b;},()=>battle({A:[['imperial2'],['arquitens_546']],B:[['providence']],d:40,air:false})],
 delay:[()=>{const b=battle({A:[['victory']],B:[['republic_sd']],d:50,air:false});R.orderStance(b.w,0,{kind:'defend'},'ai');return b;},()=>battle({A:[['victory']],B:[['republic_sd']],d:50,air:false})]/* 2026-12-30 was a Providence, the same */,
 screen:[()=>battle({A:[['venator'],['victory']],B:[['munificent']],fa:'republic',d:30}),()=>battle({A:[['venator'],['victory']],B:[['munificent']],fa:'republic',d:120})]
};
test('every card has its case here',()=>assert.deepEqual(Object.keys(CASES).sort(),Object.keys(R.ACTION_CARDS).sort()));
for(const [key,[yes,no]] of Object.entries(CASES))test(`card ${key}: shown when its conditions hold, not without them, and what it does is a change of missions or of what the craft go for`,()=>{
 const b=yes(),r=b.look(key);assert.ok(r,'not shown');for(const k of ['why','gain','risk'])assert.ok(typeof r[k]==='string'&&r[k].length>0&&!/undefined|NaN|Infinity/.test(r[k]),k+': '+r[k]);assert.ok(Array.isArray(r.gids)&&r.gids.every(id=>b.w.groups.has(id)));assert.ok(r.lines.every(l=>[...l.from,...l.to].every(Number.isFinite)));
 const sig=()=>JSON.stringify([[...b.w.groups.values()].map(g=>[g.missions?.map(m=>[m.kind,m.from,m.to]),g.relief?.st,g.arrive]),b.w.sides[0].airAim]),was=sig();r.act();assert.notEqual(sig(),was);
 assert.equal(no().look(key),null,'shown without its conditions');
});
const doc=(w,list,more={})=>R.setStance(w,0,{doctrine:{...R.stanceInfo(w,0).doctrine,...more,flow:R.flowOf(list)}}),plays=(w,side=0)=>J((w.battles.get(5)?.played||[]).filter(p=>p.side===side).map(p=>p.key)),run=(w,n)=>{for(let i=0;i<n;i++)R.step(w,1);};
const log=w=>J((w.staffLog||[]).filter(x=>x.key));
const near3=(o={})=>battle({A:[['venator'],['victory'],['vindicator']],B:[['munificent'],['providence']],fa:'republic',d:150,...o});
test('a box that is not set to ask is done by itself, for the player as for the enemy; one that asks shows its one card and nothing is played till he answers',()=>{
 let b=near3(),w=b.w;run(w,3);doc(w,[['far',['all_sides']]]);run(w,8);assert.deepEqual(plays(w),['all_sides']);assert.equal(R.cards(w,0).length,0);assert.equal(log(w).length,1);assert.equal(log(w)[0].how,'auto');assert.equal(log(w)[0].when,'見つけた。砲の外');
 b=near3();w=b.w;run(w,3);doc(w,[['far',['all_sides?','strike_all']]]);run(w,8);let c=R.cards(w,0);assert.deepEqual([...c].map(x=>x.key),['all_sides']);assert.ok(c[0].left>0&&c[0].left<=30);assert.deepEqual(plays(w),[]);assert.equal(R.playCard(w,0,c[0].id),true);assert.deepEqual(plays(w),['all_sides']);assert.equal(R.cards(w,0).length,0);assert.equal(log(w)[0].how,'ask');
 b=near3();w=b.w;run(w,3);doc(w,[['far',['all_sides?','strike_all']]]);run(w,8);assert.equal(R.passCard(w,0,R.cards(w,0)[0].id),true);run(w,4);assert.deepEqual(plays(w),['strike_all'],'passed: on to the next');
 run(w,20);assert.ok(plays(w,1).length>0,'the enemy\'s headquarters follows its own');assert.ok(!log(w).some(x=>x.key!=='strike_all'),'his moves are not told');
});
test('no answer in thirty seconds: done, or passed over where the box says so',()=>{
 for(const late of ['do','skip']){const {w}=near3();run(w,3);const f=R.flowOf([['far',['all_sides?']]]);if(late==='skip')f.nodes[Object.keys(f.nodes).find(k=>f.nodes[k].t==='do')].late='skip';R.setStance(w,0,{doctrine:{...R.stanceInfo(w,0).doctrine,flow:f}});run(w,6);assert.equal(R.cards(w,0).length,1);run(w,20);assert.deepEqual(plays(w),[]);run(w,14);assert.deepEqual(plays(w),late==='do'?['all_sides']:[]);assert.equal(R.cards(w,0).length,0);}
});
test('forks go by what is seen, what is not known is no; a move that cannot be made goes by its own line, else on; an empty flowchart leaves everything to the staff',()=>{
 let {w}=near3();run(w,3);doc(w,[['far',[['craft',12,['all_sides'],['strike_all']]]]]);run(w,8);assert.deepEqual(plays(w),['all_sides']);assert.deepEqual(log(w)[0].way,[['攻撃隊を出せる？','12機以上',true]]);
 w=near3().w;run(w,3);doc(w,[['far',[['time',60,['all_sides'],['strike_all']]]]]);run(w,8);assert.deepEqual(plays(w),['strike_all']);
 w=near3().w;run(w,3);doc(w,[['far',['cut_off','strike_all']]]);run(w,8);assert.deepEqual(plays(w),['strike_all'],'on from what cannot be done');
 w=near3().w;run(w,3);const f=R.flowOf([['far',['cut_off','strike_all']],['guns',['all_sides']]]),id=k=>Object.keys(f.nodes).find(i=>f.nodes[i].k===k);f.nodes[id('cut_off')].out.fail=id('all_sides');R.setStance(w,0,{doctrine:{...R.stanceInfo(w,0).doctrine,flow:f}});run(w,8);assert.deepEqual(plays(w),['all_sides'],'by its own line');
 w=near3().w;run(w,3);doc(w,[['far',[]]]);run(w,30);assert.deepEqual(plays(w),[]);assert.ok(b0(w).every(g=>R.missionNow(g)?.from==='draft'));
});
const b0=w=>[...w.groups.values()].filter(g=>g.side===0&&g.sys===5);
test('the first situation that fits is followed, and one above it takes over; a box can turn the fleet to defending, but not against what the player chose in the battle',()=>{
 let {w}=near3();run(w,3);doc(w,[['coming',['strike_all']],['far',['defend']]]);run(w,8);assert.equal(R.stanceInfo(w,0).kind,'defend');assert.equal(R.stanceInfo(w,0).from,'flow');assert.deepEqual(plays(w),[]);
 w=near3().w;run(w,3);R.setStance(w,0,{kind:'attack'});doc(w,[['far',['defend']]]);run(w,8);assert.equal(R.stanceInfo(w,0).kind,'attack');
 w=near3({d:70}).w;run(w,3);doc(w,[['guns',['defend']],['far',['control']]]);run(w,8);assert.equal(R.stanceInfo(w,0).kind,'control');for(let i=0;i<150&&R.stanceInfo(w,0).kind!=='defend';i++)R.step(w,1);assert.equal(R.stanceInfo(w,0).kind,'defend','the guns speak: the one above');
});
test('a ring with a move in it goes round no faster than its moves, and a changed flowchart is followed from its start',()=>{
 const {w}=near3();run(w,3);const f=R.flowOf([['far',['all_sides','strike_all']]]),id=k=>Object.keys(f.nodes).find(i=>f.nodes[i].k===k);f.nodes[id('strike_all')].out.next=id('all_sides');R.setStance(w,0,{doctrine:{...R.stanceInfo(w,0).doctrine,flow:f}});run(w,60);const p=plays(w);assert.ok(p.length>=1&&p.length<=3,p.join());
 doc(w,[['far',['screen?']],['guns',[]]]);run(w,3);assert.equal(w.battles.get(5).flow[0].st!=='run',true);
});
test('until he is found the main body does not look for him: it goes round behind its place (#448), and only the light groups and the scouts go; with neither nor craft the lightest goes after five minutes',()=>{
 const blind=b=>{for(const u of b.w.units.values())if(u.side===1)u.warp={};},go=(b,t,names)=>{const from=names.map(n=>mid(b.w,b.g(n))[0]),far=names.map(()=>-Infinity);for(let i=0;i<t;i++){R.step(b.w,1);names.forEach((n,k)=>{far[k]=Math.max(far[k],(mid(b.w,b.g(n))[0]-from[k])/1000);});}return far;};
 let b=battle({A:[['victory'],['arquitens_546']],B:[['munificent']],d:200,air:false});blind(b);const c=mid(b.w,b.g('A2')),q=go(b,280,['A1']);assert.ok(q[0]<40,'a turn on its circle, no more: '+q);assert.ok(mid(b.w,b.g('A1'))[0]/1000<-100,'behind its place');assert.ok(flat(c,mid(b.w,b.g('A2')))>50,'the light one looks');assert.equal(R.missionNow(b.g('A1')).now,'敵の発見を待つ');
 b=battle({A:[['imperial2'],['victory']],B:[['munificent']],d:200,air:false});blind(b);const p=go(b,285,['A1','A2']);assert.ok(p.every(x=>x<50),String(p));const x=mid(b.w,b.g('A2'));run(b.w,100);assert.equal(R.missionNow(b.g('A1')).now,'敵の発見を待つ');assert.notEqual(R.missionNow(b.g('A2')).now,'敵の発見を待つ','the lightest');assert.ok(mid(b.w,b.g('A2'))[0]>x[0]+50000);
});
test('the reserve keeps behind its own front, not on its way to the enemy alone; groups that hold a place hold it during the strikes too, and fight where they are when he is upon them',()=>{
 const b=battle({A:[['imperial2'],['victory'],['vindicator']],B:[['providence'],['munificent']],d:140,s:[{staff:true,stance:{kind:'defend'}},{staff:true}]}),{w}=b;R.setStance(w,0,{kind:'defend',doctrine:{reserve:40}});run(w,20);const g=b0(w).find(g=>R.missionNow(g)?.kind==='wait');assert.ok(g);
 run(w,60);const c=mid(w,g),front=b0(w).filter(h=>h!==g).map(h=>mid(w,h)[0]);if(R.missionNow(g)?.kind==='wait')assert.ok(c[0]<Math.max(...front)+8000,JSON.stringify([c[0],front]));
 assert.ok(b0(w).filter(h=>R.missionNow(h)?.kind==='keep').every(h=>R.missionNow(h).state!=='wait'));
 const q=battle({A:[['victory']],B:[['munificent']],d:14,s:[{staff:true},{staff:true}]});R.setAct(q.w,0,q.g('A1').id,{kind:'keep',to:{point:[300000,0,0]}});run(q.w,4);assert.equal(q.g('A1').auto.type,'attack');
});
test('a group says in a few words why it does what it does',()=>{
 const {w}=near3();run(w,8);const q=R.stanceInfo(w,0).groups;assert.ok(q.every(g=>typeof g.cue==='string'&&g.cue.length<=14));assert.ok(q.some(g=>g.cue));
 const g=b0(w)[0];R.setAct(w,0,g.id,'fire');assert.equal(R.stanceInfo(w,0).groups.find(x=>x.gid===g.id).cue,'');
});
test('another place, doctrine or object reaches the groups at once; an object out of action gives way to the others',()=>{
 const b=battle({A:[['imperial2'],['victory'],['tector']],B:[['munificent'],['recusant']],ai:[false,true],d:200}),{w}=b,m=n=>b.g(n).missions[0],at=()=>b.gs(0).map(g=>R.missionNow(g)).filter(m=>m.kind==='keep').map(m=>m.to.point);
 R.setStance(w,0,{kind:'control',to:{point:[0,0,0]}});R.step(w,2.5);assert.ok(at().some(p=>p[0]===0&&p[2]===0));R.setStance(w,0,{kind:'control',to:{point:[-50000,0,90000]}});R.step(w,2.5);assert.ok(at().length&&at().every(p=>Math.hypot(p[0]+50000,p[2]-90000)<40000),JSON.stringify(at()));
 R.setStance(w,0,{kind:'attack',doctrine:{reach:'far',loss:'shy',reserve:0}});for(let i=0;i<3;i++)R.step(w,2);assert.ok(b.gs(0).every(g=>g.missions[0].reach==='edge'&&g.missions[0].limit==='light'));
 const t=b.u('munificent-B00');R.setStance(w,0,{kind:'attack',to:{unit:t.id}});R.step(w,2.5);assert.ok(b.gs(0).some(g=>g.missions[0].to?.unit===t.id));t.out='x';t.dead=true;R.step(w,4.5);assert.equal(R.stanceInfo(w,0).to,null);assert.ok(b.gs(0).every(g=>R.missionNow(g)));void m;
});
test('the strikes\' time runs out though contact is lost; the staff takes a group back when the player\'s mission is done; the reserve goes in when nobody is left in front',()=>{
 const b=battle({A:[['venator'],['victory']],B:[['munificent']],fa:'republic',d:135/* 2026-12-30 within the reach of all its craft (the Y-wing 138 km): from further off they wait aboard */,ai:[false,false],s:[{staff:true,fleetDoctrine:{lead:'air'}},{}]}),{w}=b;R.orderGroup(w,b.g('B1').id,{type:'hold'});R.step(w,2.5);const A=w.battles.get(5).air[0];assert.equal(A.on,true);A.t0-=1000;for(const u of w.units.values())if(u.side===1)u.warp={};R.step(w,2.5);assert.equal(A.on,false);
 const c=battle({A:[['victory'],['tector']],B:[['munificent'],['recusant']],ai:[false,true],d:90});R.step(c.w,2.5);const t=c.u('munificent-B00');assert.equal(R.setAct(c.w,0,c.g('A1').id,{kind:'fire',to:{unit:t.id}}).ok,true);R.step(c.w,2.5);assert.equal(R.stanceInfo(c.w,0).groups.find(g=>g.gid===c.g('A1').id).byHand,true);t.out='x';t.dead=true;R.step(c.w,4.5);assert.equal(R.missionNow(c.g('A1'))?.from,'draft');
 const q=battle({A:[['tector'],['victory'],['imperial2']],B:[['munificent']],ai:[false,true],d:90});R.step(q.w,2.5);const wait=q.gs(0).find(g=>g.missions[0].kind==='wait');assert.ok(wait);for(const g of q.gs(0))if(g!==wait)g.missions=[{...g.missions[0],kind:'back',was:'fire',state:'go'}];R.step(q.w,2.5);assert.equal(wait.missions[0].kind,'fire');
});
test('user「基本は作戦に従い自動で動くようになるはず」: a player who touches nothing fights from the first contact on, on 攻撃, 制圧 and 防御',()=>{
 // 2026-12-30 user「戦闘を早く終わらせようとしないで。普通は数時間も掛かるはずだ」 (docs/long-battles-2026-12-30.md): it was to be decided within 800 s; now it has to be fought all of the first 420, or be decided
 for(const kind of ['attack','control','defend']){const b=battle({A:[['imperial2'],['victory'],['vindicator','vindicator']],B:[['providence'],['munificent','munificent','munificent','munificent','munificent','munificent','munificent'],['recusant']]/* 2026-12-31 and two more (docs/auto-fleet-strength-2026-12-30.md): a craft aboard counts 1.5 instead of 4, and with five they were the weaker again (7,070 to 6,160) and stayed away. 2026-12-30 two more Munificents (docs/missile-strength-2026-12-30.md): by the new count the three were the weaker, kept to their own system as the player did to his, and nobody came */,ai:[false,true],d:100}),{w}=b;R.setStance(w,0,{kind});const own=new Set(b.gs(0).map(g=>g.id));let t=0,fired=0;const field=w.groups.get([...own][0]).sys,over=()=>w.result||![...w.units.values()].some(u=>u.side===1&&R.alive(u)&&!u.out&&u.sys===field);/* 2026-12-30 (docs/missile-strength-2026-12-30.md) the Providence, no longer counted for missiles that are shot down, may run home alive: the field is held all the same */for(;t<420&&!over();t++){R.step(w,1);if([...w.units.values()].some(u=>u.side===0&&u.firingAt))fired++;for(const id of own){const g=w.groups.get(id);if(g)assert.equal(g.order.type,'auto');}}assert.ok(over()||fired>120/* on 防御 he waits for them */,`${kind} ${t} s, ${fired} s of fire`);}
});
test('a group taken in hand is 手動 and alone in it; 任せる gives it back, and its ships with it',()=>{
 const b=battle({A:[['imperial2'],['victory'],['tector']],B:[['munificent'],['recusant']],ai:[false,true],d:120}),{w}=b,row=n=>R.stanceInfo(w,0).groups.find(g=>g.gid===b.g(n).id);R.step(w,2.5);
 for(const o of [{type:'course',hdg:1.2},{type:'move',point:[-60000,0,40000]},{type:'hold'}]){const g=b.g('A1');R.orderGroup(w,g.id,o);const others=['A2','A3'].map(n=>JSON.stringify(R.missionNow(b.g(n)).kind));R.step(w,4.5);assert.equal(row('A1').name,'手動',o.type);assert.equal(row('A1').byHand,true);assert.equal(g.order.type,o.type);for(const n of ['A2','A3']){assert.equal(row(n).byHand,false);assert.ok(row(n).act);}void others;
  assert.equal(R.setAct(w,0,g.id,null).ok,true);R.step(w,4.5);assert.equal(row('A1').byHand,false);assert.ok(row('A1').act);assert.ok(g.units.every(id=>w.units.get(id).order.type==='group'));}
});
test('all of the player\'s groups worn past what his doctrine lets them lose: his staff breaks off, or fights to the end',()=>{
 const b=battle({A:[['vindicator'],['vindicator']],B:[['providence']],ai:[false,true],d:90}),{w}=b;R.step(w,2.5);for(const g of b.gs(0))g.missions=[{...g.missions[0],kind:'back',was:'fire',state:'go',b:w.battles.get(5).t0}];R.step(w,2.5);R.step(w,2);assert.ok(b.gs(0).some(g=>g.relief?.st==='leave'),JSON.stringify(b.gs(0).map(g=>g.relief)));
});
test('the enemy\'s headquarters chooses between defence and attack once it has seen him',()=>{
 const b=battle({A:[['vindicator']],B:[['imperial2'],['victory']],ai:[true,false],d:90}),{w}=b;w.sides[0].home=[5];w.sides[0].stance=null;delete w.battles.get(5).stood0;R.step(w,2.5);assert.equal(R.stanceInfo(w,0).kind,'defend');
});
test('what a side has not found is in none of its cards, facts or targets',()=>{
 const b=battle({A:[['victory'],['vindicator']],B:[['munificent']],ai:[false,true],sensors:true,d:300}),{w}=b;w.sides[0].tc?.clear?.();const F=b.facts(0);assert.equal(F.foes.length,0);assert.equal(F.ratio,null);assert.equal(F.cl.length,0);
 assert.deepEqual(J(R.stances(w,0).find(s=>s.kind==='attack').to),[{to:null,name:'見つけた敵すべて'}]);
 for(const [k,K] of Object.entries(R.ACTION_CARDS)){const r=K.look(F);if(r)assert.equal(k,'scout_first');}
});
test('craft first: from a far contact the ships of a side with craft enough stay outside the guns until the strikes are back; another goes straight in',()=>{
 const run=(lead)=>{const b=battle({A:[['venator'],['victory']],B:[['munificent']],fa:'republic',d:135/* 2026-12-30 as above */,ai:[true,false],s:[{staff:true,fleetDoctrine:{lead}},{}]});R.orderGroup(b.w,b.g('B1').id,{type:'hold'});for(let i=0;i<40;i++)R.step(b.w,1);return b;};
 const a=run('air'),g=run('guns');assert.equal(a.w.battles.get(5).air[0].on,true);assert.equal(g.w.battles.get(5).air[0].on,false);
 const near=b=>Math.min(...b.gs(0).map(x=>flat(mid(b.w,x),mid(b.w,b.g('B1')))));assert.ok(near(a)>120,`${near(a)}`);assert.ok(near(g)<near(a)-10,`${near(g)} ${near(a)}`);
});
// 2026-12-30 対地射撃, with the ships' fire of the planet assault (docs/orbital-bombardment-2026-12-28.md). Its own runtime: the ground battle is needed.
function assault(o={}){
 const cx=vm.createContext({console,structuredClone,performance,navigator:{language:'en-US'}});for(const f of ['data/reference.js','data/imperial2.js','data/fleet.js','js/core.js'])vm.runInContext(fs.readFileSync(path.join(root,f),'utf8'),cx,{filename:f});const {C,R,G,D}=vm.runInContext('({C:Core,R:Rts,G:Ground,D:YardFleetData.designs})',cx);
 const A=[['imperial2'],['victory'],['procursator']],B=o.B||[['munificent','recusant']],keys=[...new Set([...A,...B].flat())],fl=(l,f,n)=>({ctgs:[{name:n,tgs:l.map((q,i)=>({name:n+(i+1),ships:q.map((k,j)=>{const ground=n==='A'?R.defaultGround(D[k].info,f):[];return {design:k,name:`${k}-${n}${i}${j}`,ground,air:R.defaultAir(D[k].info,f,undefined,ground)};})}))}]});
 const w=R.createWorld({region:'kuat',seed:7,designs:keys.map(k=>({key:k,name:k,faction:D[k].faction,p:C.emptyDesignProfile(C.referenceSpeedProfile(D[k].p,k)),info:D[k].info})),siege:{attacker:0,fort:1},sides:[{faction:'empire',ai:false,staff:o.staff!==false},{faction:'cis',ai:true,staff:true}],fleets:[fl(A,'empire','A'),fl(B,'cis','B')]}),S=w.siege.sys,gs=side=>[...w.groups.values()].filter(g=>g.side===side);
 for(const side of [0,1])gs(side).forEach((g,j)=>{g.tf=null;g.holdPos=null;g.inbound=null;g.sys=S;g.units.forEach((id,i)=>{const u=w.units.get(id);delete u.warp;u.sys=S;u.pos=[side*(o.d||250)*1000,0,(j-1)*8000+i*2500];u.yaw=side?Math.PI:0;u.velocity=[0,0,0];if(side&&o.gone)u.warp={};});});
 const on=g=>g.units.filter(id=>R.missionOn(w.units.get(id))).length,go=t=>{for(let i=0;i<t;i++)R.step(w,1);};return {C,R,G,w,S,gs,on,go,land:()=>G.orderLanding(w,gs(0)[0].id,{live:true,assist:true}).ok};}
test('対地射撃: untold, the staff tells no group off for the ground; the ships that see to a landing by themselves say so',()=>{
 const b=assault(),{R,w,gs,on,go}=b;go(1);assert.equal(b.land(),true);let seen=0;for(let t=0;t<8;t++){go(10);const I=R.stanceInfo(w,0).groups;for(const g of gs(0)){assert.notEqual(R.missionNow(g)?.kind,'land');const x=I.find(q=>q.gid===g.id);if(on(g)*2>=g.units.length&&on(g)){seen++;assert.ok(['対地射撃中','撃つ場所へ移動中'].includes(x.now),x.now);assert.equal(x.cue,'降下を助ける');}else assert.notEqual(x.now,'対地射撃中');}}assert.ok(seen>0);
});
test('対地射撃 with an enemy upon it: the group fights him, and goes back to the ground when he is gone',()=>{
 const b=assault(),{R,w,gs,on,go}=b;go(1);assert.equal(b.land(),true);const g=gs(0).find(x=>w.units.get(x.units[0]).name.startsWith('procursator'));assert.equal(R.setAct(w,0,g.id,'land').ok,true);go(30);assert.equal(on(g),1);
 const e=gs(1)[0],u=w.units.get(g.units[0]);e.tf=null;e.units.forEach((id,n)=>{const x=w.units.get(id);x.pos=[u.pos[0]+30000,0,u.pos[2]+n*2500];x.velocity=[0,0,0];});go(5);assert.equal(on(g),0);assert.ok(/^近づく敵/.test(R.missionNow(g).now),R.missionNow(g).now);
 for(const id of e.units)w.units.get(id).pos=[400000,0,0];go(40);assert.equal(R.missionNow(g).kind,'land');assert.equal(on(g),1);
});
test('対地射撃 by the player\'s word: over the planet before the landing, firing during it, and the others are not drawn in',()=>{
 const b=assault({gone:true}),{R,w,gs,on,go}=b;for(const id of gs(0)[0].units)w.units.get(id).pos=[-60000,0,0];go(1);assert.equal(R.missionBar(w,gs(0)[0],'land'),null);assert.equal(R.setAct(w,0,gs(0)[0].id,'land').ok,true);go(60);
 const g=gs(0)[0],u=w.units.get(g.units[0]);assert.ok(Math.hypot(u.pos[0],u.pos[2])<9000,'over the field');assert.equal(R.missionNow(g).now,'降下を待つ');assert.equal(b.land(),true);go(40);assert.equal(on(g),1);assert.deepEqual(gs(0).slice(1).map(on),[0,0]);assert.ok(['対地射撃中','撃つ場所へ移動中'].includes(R.missionNow(g).now));
 R.setAct(w,0,g.id,null);go(10);assert.ok(gs(0).slice(1).some(h=>on(h)>0),'given back: whoever can fires, as before');
});
test('対地射撃 is offered only where there is something of the enemy\'s on the ground, to ships whose guns bear on it',()=>{
 const b=battle({A:[['victory']],B:[['munificent']],ai:[false,true]});assert.equal(R.missionBar(b.w,b.g('A1'),'land'),'地上の目標がありません');
 const q=assault({gone:true});q.go(1);const was=q.R.groundGuns.armed;q.R.groundGuns.armed=()=>false;assert.equal(q.R.missionBar(q.w,q.gs(0)[0],'land'),'砲が地上に向きません');q.R.groundGuns.armed=was;q.w.sector.systems[q.S].held=0;assert.equal(q.R.missionBar(q.w,q.gs(0)[0],'land'),'地上の目標がありません');
});
test('every word the game says of missions, doctrine and cards has an English form',()=>{
 const c=vm.createContext({console,setTimeout,navigator:{language:'en'}});for(const f of ['js/lang-en.js','js/i18n.js'])vm.runInContext(fs.readFileSync(path.join(root,f),'utf8'),c);
 const core=fs.readFileSync(path.join(root,'js/core.js'),'utf8'),app=fs.readFileSync(path.join(root,'js/app.js'),'utf8'),cut=(s,a,b)=>{const i=s.indexOf(a),j=s.indexOf(b,i);assert.ok(i>=0&&j>i,a);return s.slice(i,j).replace(/^\s*\/\/.*$/gm,'').replace(/\/\*.*?\*\//g,'');};
 const src=cut(core,'// ---------- 2026-12-28 missions of task groups','function groupOrder(w, g) {')+cut(app,'// 2026-12-28 The 艦隊 column','// Where お任せ編成 puts')+cut(app,"// ---------- the fleet's mission and the action cards",'function bindDeck()'),jp=/[぀-ヿ㐀-鿿]/,words=new Set(),tpls=[];
 for(const m of src.matchAll(/'((?:[^'\\\n]|\\.)*)'/g))if(jp.test(m[1])&&!/[`<>$]/.test(m[1]))words.add(m[1].trim());
 const tpl=i=>{let t='';i++;while(i<src.length&&src[i]!=='`'){if(src[i]==='$'&&src[i+1]==='{'){let d=1,j=i+2;while(d){if(src[j]==='`'){j=tpl(j);continue;}if(src[j]==='{')d++;else if(src[j]==='}')d--;j++;}t+='12';i=j;}else t+=src[i++];}if(jp.test(t))tpls.push(t);return i+1;};for(let i=0;i<src.length;)i=src[i]==='`'?tpl(i):i+1;
 for(const t of tpls)for(const p of t.split(/<[^>]*>/))if(jp.test(p)&&p.trim()!=='敵の12 12 km に出る'/* 横 or 後ろ, both listed whole */)words.add(p.trim());for(const t of ['敵の横 34 km に出る','敵の後ろ 34 km に出る'])words.add(t);
 const bad=[...words].map(x=>[x,vm.runInContext('KSI18n.english('+JSON.stringify(x)+')',c)]).filter(([,e])=>jp.test(e));assert.deepEqual(bad,[]);assert.ok(words.size>200,String(words.size));
});
