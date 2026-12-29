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
 const best=run({kind:'fire'}).d,edge=run({kind:'fire',reach:'edge'}).d,rush=run({kind:'rush'}).d,start=50;assert.ok(rush<best+.1&&best<edge-1&&edge<12&&edge<start,`rush ${rush} best ${best} edge ${edge}`);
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
test('a doctrine is made of the player\'s choices and his faction\'s, and never holds more than it may',()=>{
 const e=R.cleanFleetDoctrine(null,'empire'),n=R.cleanFleetDoctrine(null,'rebel');assert.equal(e.reach,'best');assert.equal(e.reserve,30);assert.equal(n.reach,'far');assert.equal(n.lead,'air');
 const d=R.cleanFleetDoctrine({name:'  近くで決める  ',reach:'close',reserve:'40',loss:'nonsense',first:['melee','melee','no such','flank','waves','spoil','delay','screen'],never:['flank']},'empire');
 assert.equal(d.name,'近くで決める');assert.equal(d.reach,'close');assert.equal(d.reserve,40);assert.equal(d.loss,'normal');assert.deepEqual(J(d.first),['melee','waves','spoil','delay','screen']);assert.deepEqual(J(d.never),['flank']);
 for(const f of Object.keys(R.FLEET_DOCTRINES))for(const k of [...R.FLEET_DOCTRINES[f].first,...R.FLEET_DOCTRINES[f].never])assert.ok(R.ACTION_CARDS[k],f+' '+k);
});
// ---- the 23 cards: each once where it should show, and once where it should not ----
const CASES={
 strike_all:[()=>battle({A:[['venator']],B:[['munificent']],fa:'republic',d:200}),()=>battle({A:[['venator']],B:[['munificent']],fa:'republic',d:40})],
 hold_fighters:[()=>{const b=battle({A:[['venator']],B:[['providence']],fa:'republic',d:200});let n=0;for(const s of b.w.squads.values())if(s.side===1&&n<16){s.state='out';s.ops=null;s.sys=5;s.pos=[-60000,0,0];s.vel=[-1000,0,0];n++;}return b;},()=>battle({A:[['venator']],B:[['providence']],fa:'republic',d:200})],
 recover_off:[()=>{const b=battle({A:[['venator'],['victory']],B:[['munificent']],fa:'republic',d:70,s:[{staff:true,fleetDoctrine:{lead:'guns'}},{staff:true}]});let n=0;for(const s of b.w.squads.values())if(s.side===0&&n<3&&s.home===b.u('venator-A00').id){s.state='return';n++;}return b;},()=>battle({A:[['venator'],['victory']],B:[['munificent']],fa:'republic',d:70})],
 carriers_first:[()=>battle({A:[['venator']],B:[['munificent'],['providence']],fa:'republic',d:100}),()=>battle({A:[['venator']],B:[['munificent'],['munificent']],fa:'republic',d:100})],
 all_sides:[()=>battle({A:[['venator']],B:[['munificent']],fa:'republic',d:100}),()=>battle({A:[['victory']],B:[['munificent']],d:100,air:false})],
 flank:[()=>{const b=battle({A:[['victory'],['vindicator']],B:[['munificent']],d:40}),g=b.g('A2');for(const id of g.units)b.w.units.get(id).sys=null;const S=b.w.sector.systems[5],e=b.w.sector.edges[S.links[0]],from=e.a===5?e.b:e.a;g.sys=null;g.transit={from,to:5,path:[from,5],legs:[],t0:b.w.time,t1:b.w.time+120};return b;},()=>battle({A:[['victory'],['vindicator']],B:[['munificent']],d:40})],
 melee:[()=>{const b=battle({A:[['imperial2']],B:[['munificent']],d:30});push(b,'B1',[400,0,0]);return b;},()=>battle({A:[['imperial2']],B:[['munificent']],d:30})],
 cross_t:[()=>{const b=battle({A:[['invisible_hand']],B:[['munificent','munificent','munificent']],d:40});[...b.w.units.values()].filter(u=>u.side===1).forEach((u,i)=>{u.pos=[20000+i*4000,0,0];u.velocity=[-600,0,0];});return b;},()=>battle({A:[['invisible_hand']],B:[['munificent','munificent','munificent']],d:40})],
 defeat_detail:[()=>battle({A:[['imperial2'],['victory']],B:[['munificent'],['recusant']],at:{0:[[-20,-5],[-20,5]],1:[[20,0],[20,120]]}}),()=>battle({A:[['imperial2'],['victory']],B:[['munificent'],['recusant']],at:{0:[[-20,-5],[-20,5]],1:[[20,0],[20,10]]}})],
 split_fire:[()=>battle({A:[['victory'],['vindicator','vindicator']],B:[['providence']],d:50}),()=>battle({A:[['victory']],B:[['providence']],d:50})],
 cut_off:[()=>{const b=battle({A:[['imperial2'],['vindicator']],B:[['munificent']],d:30});push(b,'B1',[400,0,0]);return b;},()=>battle({A:[['imperial2'],['vindicator']],B:[['munificent']],d:30})],
 slow_down:[()=>{const b=battle({A:[['venator']],B:[['providence']],fa:'republic',d:30});push(b,'B1',[1900,0,0]);return b;},()=>battle({A:[['venator']],B:[['providence']],fa:'republic',d:30})],
 torpedo_first:[()=>{const b=battle({A:[['victory'],['kontos']],B:[['munificent']],d:80});return b;},()=>battle({A:[['victory'],['victory']],B:[['munificent']],d:80})],
 push_reserve:[()=>{const b=battle({A:[['imperial2'],['victory']],B:[['munificent']],d:40});b.g('A2').relief={sys:5,b:b.w.battles.get(5).t0,st:'wait',t:0,held:true};b.w.battles.get(5).top={0:1e9};return b;},()=>battle({A:[['imperial2'],['victory']],B:[['munificent']],d:40})],
 waves:[()=>{const b=battle({A:[['imperial2','imperial2','imperial2'],['victory']],B:[['munificent']],d:40});b.g('A2').relief={sys:5,b:b.w.battles.get(5).t0,st:'wait',t:0,held:true};R.groupLeft(b.w,b.g('A1'));b.w.units.get(b.g('A1').units[0]).out='x';b.w.units.get(b.g('A1').units[1]).out='x';return b;},()=>battle({A:[['vindicator'],['victory']],B:[['munificent']],d:40})],
 decoy:[()=>{const b=battle({A:[['victory'],['vindicator']],B:[['munificent']],at:{0:[[-60,0],[-60,10]],1:[[0,0]]}});R.orderStance(b.w,0,{kind:'control',to:{point:[0,0,0]}},'ai');return b;},()=>battle({A:[['victory'],['vindicator']],B:[['munificent']],at:{0:[[-60,0],[-60,10]],1:[[0,0]]}})],
 turn_back:[()=>battle({A:[['victory'],['imperial2']],B:[['providence']],d:90}),()=>battle({A:[['victory'],['imperial2']],B:[['providence']],d:30})],
 spoil:[()=>{const b=battle({A:[['imperial2'],['victory']],B:[['munificent'],['recusant']],at:{0:[[-20,-5],[-20,5]],1:[[20,0],[20,120]]}});R.orderStance(b.w,0,{kind:'defend'},'ai');push(b,'B2',[0,0,-800]);return b;},()=>battle({A:[['imperial2'],['victory']],B:[['munificent'],['recusant']],at:{0:[[-20,-5],[-20,5]],1:[[20,0],[20,10]]}})],
 scout_first:[()=>{const b=battle({A:[['victory'],['arquitens_546']],B:[['munificent']],d:200});for(const u of b.w.units.values())if(u.side===1)u.warp={};return b;},()=>battle({A:[['victory'],['vindicator']],B:[['munificent']],d:60})],
 rear_guard:[()=>battle({A:[['vindicator'],['vindicator']],B:[['providence']],d:60}),()=>battle({A:[['victory'],['victory']],B:[['munificent']],d:60})],
 charge_cover:[()=>{const b=battle({A:[['imperial2'],['arquitens_546']],B:[['providence']],d:40});const u=b.u('imperial2-A00');u.underFire=true;u.raised=b.w.battles.get(5).t0;u.shield=u.shieldMax*.2;return b;},()=>battle({A:[['imperial2'],['arquitens_546']],B:[['providence']],d:40})],
 delay:[()=>{const b=battle({A:[['victory']],B:[['providence']],d:50});R.orderStance(b.w,0,{kind:'defend'},'ai');return b;},()=>battle({A:[['victory']],B:[['providence']],d:50})],
 screen:[()=>battle({A:[['venator'],['victory']],B:[['munificent']],fa:'republic',d:30}),()=>battle({A:[['venator'],['victory']],B:[['munificent']],fa:'republic',d:120})]
};
test('every card has its case here',()=>assert.deepEqual(Object.keys(CASES).sort(),Object.keys(R.ACTION_CARDS).sort()));
for(const [key,[yes,no]] of Object.entries(CASES))test(`card ${key}: shown when its conditions hold, not without them, and what it does is a change of missions or of what the craft go for`,()=>{
 const b=yes(),r=b.look(key);assert.ok(r,'not shown');for(const k of ['why','gain','risk'])assert.ok(typeof r[k]==='string'&&r[k].length>0&&!/undefined|NaN|Infinity/.test(r[k]),k+': '+r[k]);assert.ok(Array.isArray(r.gids)&&r.gids.every(id=>b.w.groups.has(id)));assert.ok(r.lines.every(l=>[...l.from,...l.to].every(Number.isFinite)));
 const sig=()=>JSON.stringify([[...b.w.groups.values()].map(g=>[g.missions?.map(m=>[m.kind,m.from,m.to]),g.relief?.st,g.arrive]),b.w.sides[0].airAim]),was=sig();r.act();assert.notEqual(sig(),was);
 assert.equal(no().look(key),null,'shown without its conditions');
});
test('no more than three cards at once, in the order of the doctrine; one passed stays away, one never wanted does not come; the player is asked, the enemy\'s headquarters plays',()=>{
 const b=battle({A:[['venator'],['victory'],['vindicator']],B:[['munificent'],['providence']],fa:'republic',d:150,ai:[false,true]}),{w}=b;for(let i=0;i<4;i++)R.step(w,1);
 const c=R.cards(w,0);assert.ok(c.length>0&&c.length<=3,String(c.length));for(let i=1;i<c.length;i++)assert.ok(c[i-1].score>=c[i].score);assert.equal((w.battles.get(5).played||[]).filter(p=>p.side===0).length,0,'nothing is played for the player');
 const k=c[0].key;assert.equal(R.passCard(w,0,c[0].id),true);R.step(w,2.5);assert.ok(!R.cards(w,0).some(x=>x.key===k));
 R.setStance(w,0,{doctrine:{...R.stanceInfo(w,0).doctrine,never:Object.keys(R.ACTION_CARDS)}});R.step(w,2.5);assert.equal(R.cards(w,0).length,0);
 for(let i=0;i<14&&!(w.battles.get(5)?.played||[]).some(p=>p.side===1);i++)R.step(w,1);assert.ok(w.battles.get(5).played.some(p=>p.side===1));
});
test('another place, doctrine or object reaches the groups at once; an object out of action gives way to the others',()=>{
 const b=battle({A:[['imperial2'],['victory'],['tector']],B:[['munificent'],['recusant']],ai:[false,true],d:200}),{w}=b,m=n=>b.g(n).missions[0],at=()=>b.gs(0).map(g=>R.missionNow(g)).filter(m=>m.kind==='keep').map(m=>m.to.point);
 R.setStance(w,0,{kind:'control',to:{point:[0,0,0]}});R.step(w,2.5);assert.ok(at().some(p=>p[0]===0&&p[2]===0));R.setStance(w,0,{kind:'control',to:{point:[-50000,0,90000]}});R.step(w,2.5);assert.ok(at().length&&at().every(p=>Math.hypot(p[0]+50000,p[2]-90000)<40000),JSON.stringify(at()));
 R.setStance(w,0,{kind:'attack',doctrine:{reach:'far',loss:'shy',reserve:0}});for(let i=0;i<3;i++)R.step(w,2);assert.ok(b.gs(0).every(g=>g.missions[0].reach==='edge'&&g.missions[0].limit==='light'));
 const t=b.u('munificent-B00');R.setStance(w,0,{kind:'attack',to:{unit:t.id}});R.step(w,2.5);assert.ok(b.gs(0).some(g=>g.missions[0].to?.unit===t.id));t.out='x';t.dead=true;R.step(w,4.5);assert.equal(R.stanceInfo(w,0).to,null);assert.ok(b.gs(0).every(g=>R.missionNow(g)));void m;
});
test('the strikes\' time runs out though contact is lost; the staff takes a group back when the player\'s mission is done; the reserve goes in when nobody is left in front',()=>{
 const b=battle({A:[['venator'],['victory']],B:[['munificent']],fa:'republic',d:300,ai:[false,false],s:[{staff:true,fleetDoctrine:{lead:'air'}},{}]}),{w}=b;R.orderGroup(w,b.g('B1').id,{type:'hold'});R.step(w,2.5);const A=w.battles.get(5).air[0];assert.equal(A.on,true);A.t0-=1000;for(const u of w.units.values())if(u.side===1)u.warp={};R.step(w,2.5);assert.equal(A.on,false);
 const c=battle({A:[['victory'],['tector']],B:[['munificent'],['recusant']],ai:[false,true],d:90});R.step(c.w,2.5);const t=c.u('munificent-B00');assert.equal(R.setAct(c.w,0,c.g('A1').id,{kind:'fire',to:{unit:t.id}}).ok,true);R.step(c.w,2.5);assert.equal(R.stanceInfo(c.w,0).groups.find(g=>g.gid===c.g('A1').id).byHand,true);t.out='x';t.dead=true;R.step(c.w,4.5);assert.equal(R.missionNow(c.g('A1'))?.from,'draft');
 const q=battle({A:[['tector'],['victory'],['imperial2']],B:[['munificent']],ai:[false,true],d:90});R.step(q.w,2.5);const wait=q.gs(0).find(g=>g.missions[0].kind==='wait');assert.ok(wait);for(const g of q.gs(0))if(g!==wait)g.missions=[{...g.missions[0],kind:'back',was:'fire',state:'go'}];R.step(q.w,2.5);assert.equal(wait.missions[0].kind,'fire');
});
test('user「基本は作戦に従い自動で動くようになるはず」: a player who touches nothing fights from the first contact to the decision, on 攻撃, 制圧 and 防御',()=>{
 for(const kind of ['attack','control','defend']){const b=battle({A:[['imperial2'],['victory'],['vindicator','vindicator']],B:[['providence'],['munificent','munificent','munificent'],['recusant']],ai:[false,true],d:100}),{w}=b;R.setStance(w,0,{kind});const own=new Set(b.gs(0).map(g=>g.id));let t=0;for(;t<420&&!w.result;t++){R.step(w,1);for(const id of own){const g=w.groups.get(id);if(g)assert.equal(g.order.type,'auto');}}assert.ok(w.result,kind+' '+t);}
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
 const run=(lead)=>{const b=battle({A:[['venator'],['victory']],B:[['munificent']],fa:'republic',d:300,ai:[true,false],s:[{staff:true,fleetDoctrine:{lead}},{}]});R.orderGroup(b.w,b.g('B1').id,{type:'hold'});for(let i=0;i<40;i++)R.step(b.w,1);return b;};
 const a=run('air'),g=run('guns');assert.equal(a.w.battles.get(5).air[0].on,true);assert.equal(g.w.battles.get(5).air[0].on,false);
 const near=b=>Math.min(...b.gs(0).map(x=>flat(mid(b.w,x),mid(b.w,b.g('B1')))));assert.ok(near(a)>120,`${near(a)}`);assert.ok(near(g)<near(a)-10,`${near(g)} ${near(a)}`);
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
