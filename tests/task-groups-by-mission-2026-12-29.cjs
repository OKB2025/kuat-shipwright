'use strict';
// Task groups made for the fleet's mission, ships of one class to a group (docs/task-groups-by-mission-2026-12-29.md).
const test=require('node:test'),assert=require('node:assert/strict'),path=require('node:path');
const root=path.join(__dirname,'..'),{C,R,data}=require('../scripts/update-ship-examples.cjs').loadRuntime(root),J=v=>JSON.parse(JSON.stringify(v));
const {run}=require('./helpers/trial-page.cjs')(root),app=s=>JSON.parse(run(`JSON.stringify(${s})`)),NAVIES=['empire','republic','cis','rebel'];
run(`voy.store[CADRE_KEY]={version:1,list:[]};voyStoreSave=(k,o)=>{voy.store[k]=o;return Promise.resolve(true);};voyEnsureExamples();`);
// 2026-12-30 (docs/group-names-2026-12-30.md) the flotillas are no task groups: a few ships of several classes that stay together whatever the mission; tests/group-names-2026-12-30.cjs has them
const GROUPS=o=>app(`voyObTgs(${o}).filter(t=>!t.flotilla).map(t=>({role:t.role,made:R.tgMade(t),form:t.formation,k:t.ships.map(s=>s.src),ids:t.ships.map(s=>s.id),fl:t.flotilla||null,name:t.name}))`);
const row=(key,n,o={})=>Array.from({length:n},(_,i)=>({id:key+i,key,p:{len:o.len||1000,maxSpeed:o.top||3,gunBest:o.gun??500,msl:0,ionBest:0},info:{len:o.len||1000,hyper:o.hyper||2,capital:!!o.big,doctrine:o.doctrine||null},craft:o.craft||0,str:o.str??1000}));
const deal=(l,o)=>J(R.dealGroups(l,o)).map(g=>({...g,k:g.ids.map(id=>id.replace(/\d+$/,''))}));

for(const f of NAVIES)test(`${f}: an auto fleet has one class to a group, and every ship of it is in one, whatever the mission`,()=>{
 for(const scale of ['standard','large'])for(const st of ['attack','control','defend']){
  const l=GROUPS(`voyAutoOrbat('${f}','${scale}',R.rng(7),{stance:'${st}'})`),at=`${f} ${scale} ${st}`;
  assert.ok(l.length>1,at);for(const g of l){assert.equal(new Set(g.k).size,1,`${at}: ${g.name} ${g.k}`);assert.ok(['lucrehulk','mc80home'/* 2026-12-30 the flagship, docs/auto-fleet-strength-2026-12-30.md */].includes(g.k[0])&&g.k.length===1?g.k.length===1:g.k.length>1&&g.k.length<=(['line','reserve'].includes(g.role)?4:8),`${at}: ${g.role} ${g.k}`);assert.equal(g.made,st,at);assert.ok(R.TF_ROLES[g.role]);}
  const ids=l.flatMap(g=>g.ids);assert.equal(new Set(ids).size,ids.length,at);assert.ok(l.some(g=>g.role==='line'),at);
  if(st!=='attack')assert.ok(!l.some(g=>g.role==='raid'),`${at}: nobody raids`);
 }
});
test('the same ships, dealt out anew for another mission: none lost, none added, and the groups differ',()=>{
 for(const f of NAVIES){run(`globalThis.ob=voyAutoOrbat('${f}','large',R.rng(7),{stance:'attack'})`);const a=GROUPS('ob'),n=app(`voyRegroup(ob,'defend','${f}')`),d=GROUPS('ob');
  assert.equal(n,d.length);assert.deepEqual(d.flatMap(g=>g.ids).sort(),a.flatMap(g=>g.ids).sort(),f);assert.notDeepEqual(d.map(g=>[g.role,...g.k]),a.map(g=>[g.role,...g.k]),f);assert.equal(app('voyObStance(ob)'),'defend');
  assert.ok(d.filter(g=>g.role==='recon').length>=a.filter(g=>g.role==='recon').length);assert.equal(new Set(d.map(g=>g.name)).size,d.length,'no two of one name');
  app(`voyRegroup(ob,'attack','${f}')`);assert.deepEqual(GROUPS('ob').map(g=>[g.role,...g.k]).sort(),a.map(g=>[g.role,...g.k]).sort(),`${f}: and back again`);}
});
test('a group the player made or changed is his: it is left alone, also after it was saved, unless he asks for all',()=>{
 run(`globalThis.ob=voyAutoOrbat('empire','large',R.rng(7));{const l=voyObTgs(ob).filter(t=>!t.flotilla);l[0].ships.push(l[1].ships.pop());l[2].role='raid';l[3].name='楓の隊';l[3].customName=true;}`);
 const a=GROUPS('ob');assert.deepEqual(a.slice(0,5).map(g=>g.made),[null,null,null,null,'attack']);
 assert.deepEqual(app(`voyObTgs(R.normalizeFleet?R.normalizeFleet(ob):ob).filter(t=>!t.flotilla).map(R.tgMade)`),a.map(g=>g.made),'kept when it is saved and read');
 app(`voyRegroup(ob,'defend','empire')`);const d=GROUPS('ob');for(const g of a.slice(0,4))assert.ok(d.some(x=>x.name===g.name&&x.role===g.role&&x.ids.join()===g.ids.join()),g.name);
 app(`voyRegroup(ob,'defend','empire',{all:true})`);assert.ok(GROUPS('ob').every(g=>g.made==='defend'&&new Set(g.k).size===1));assert.ok(GROUPS('ob').some(g=>g.name==='楓の隊'),'the name he gave stays');
});
test('where classes mix: ships alone in their class go together or to the nearest in kind; an interdictor goes with a screen',()=>{
 const line={type:null,roles:['line']},esc={type:null,roles:['escort']};
 const a=deal([...row('a',4,{doctrine:line}),...row('b',1,{doctrine:line,len:950}),...row('e',4,{doctrine:esc,len:300,gun:20}),...row('i',1,{doctrine:{type:null,roles:['interdictor']},len:600})],{stance:'attack',reserve:0});
 assert.equal(a.flatMap(g=>g.ids).length,10);assert.ok(a.every(g=>g.ids.length>1));const l=a.find(g=>g.k.includes('b'));assert.equal(l.role,'line');assert.equal(l.mixed,'few');const s=a.find(g=>g.k.includes('i'));assert.equal(s.role,'screen');assert.equal(s.mixed,'cover');assert.equal(a[s.with].role,'line','a screen knows the group it goes with');
 assert.ok(a.filter(g=>!g.mixed).every(g=>new Set(g.k).size===1));
});
test('no light ship is left over, and a fleet of light ships alone still has a line',()=>{
 const esc={type:null,roles:['escort']};for(const n of [1,2,3,5,9,23]){const l=[...row('L',4,{doctrine:{type:null,roles:['line']}}),...row('e',n,{doctrine:esc,len:300,gun:20})],g=deal(l,{stance:'control',reserve:30});assert.equal(g.flatMap(x=>x.ids).length,4+n);assert.ok(g.every(x=>x.ids.length<=8));}
 assert.ok(deal(row('e',6,{doctrine:esc,len:300,gun:20}),{stance:'attack'}).some(g=>g.role==='line'));assert.deepEqual(deal([],{}),[]);
});
test('a made faction\'s own number of ships to a line group is kept to',()=>{
 const l=row('a',12,{big:true,doctrine:{type:null,roles:['line']}});assert.deepEqual(deal(l,{stance:'attack',reserve:0,line:6}).map(g=>g.ids.length),[6,6]);assert.deepEqual(deal(l,{stance:'attack',reserve:0}).map(g=>g.ids.length),[4,4,4]);assert.equal(R.groupLine('empire'),0);
});

// A world with one empire fleet as the game made it, the enemy d km off (or none in the system).
function world(d=null,o={}){
 const deals=R.dealGroups(Object.entries(o.ships||{imperial:5,victory:4,procursator:4,gladiator:4,arquitens_546:4,vindicator:4}).flatMap(([k,n])=>Array.from({length:n},(_,i)=>{const u=C.fleetUnit('x',k,J(data.designs[k].p),0);return {...R.groupRow({key:k,p:data.designs[k].p,info:R.withDoctrine(data.designs[k].info,C.EXAMPLE_DOCTRINES[k])}),id:k+'.'+i,str:R.unitStrength(u)};})),{stance:'attack',reserve:o.reserve??30});
 const designs=['imperial','victory','procursator','gladiator','arquitens_546','vindicator','munificent'].map(k=>({...J(data.designs[k]),key:k,info:R.withDoctrine(J(data.designs[k].info),C.EXAMPLE_DOCTRINES[k])}));
 const w=R.createWorld({seed:3,region:'kuat',designs,convoyMode:false,sensors:false,sides:[{faction:'empire',ai:false,staff:true},{faction:'cis',ai:true,staff:true}],fleets:[
  {ctgs:[{name:'A',tgs:deals.map((g,i)=>({name:'A'+i,role:g.role,made:i===o.own?undefined:'attack',deploy:{sys:5},ships:g.ids.map(id=>({design:id.split('.')[0],name:id,air:[]}))}))}]},{ctgs:[{name:'B',tgs:[{name:'B1',deploy:{sys:d==null?9:5},ships:Array.from({length:o.foes||1},(_,i)=>({design:'munificent',name:'m'+i,air:[]}))}]}]}]});
 R.step(w,.25);if(d!=null){for(const u of w.units.values()){delete u.warp;u.sys=5;if(u.side===0)u.pos=[u.pos[0]*.01,0,u.pos[2]*.01];else u.pos=[d*1000,0,(+u.name.slice(1)||0)*2500];u.velocity=[0,0,0];}for(const B of w.battles.values())delete B.air;}
 return w;
}
const mine=w=>[...w.groups.values()].filter(g=>g.side===0&&g.units.length),kinds=(w,g)=>g.units.map(i=>w.units.get(i).design),sound=w=>{const ids=mine(w).flatMap(g=>g.units);assert.equal(ids.length,25);assert.equal(new Set(ids).size,25);for(const g of mine(w)){assert.ok(g.units.includes(g.flag));for(const id of g.units)assert.equal(w.units.get(id).group,g.id);assert.ok([...w.ctgs.values()].filter(c=>c.tgs.includes(g.id)).length===1,'in one combined group');}};
test('on the map: a new mission makes the groups anew; one the player made is left as it is',()=>{
 const w=world();sound(w);const n=mine(w).length;assert.equal(R.orderStance(w,0,{kind:'defend'}),true);sound(w);assert.ok(mine(w).every(g=>g.made==='defend'&&new Set(kinds(w,g)).size===1));assert.notEqual(mine(w).length,n);assert.ok(!mine(w).some(g=>g.role==='raid'));
 for(let i=0;i<40;i++)R.step(w,1);sound(w);
 const q=world(null,{own:0}),own=mine(q).find(g=>!g.made),was=own.units.slice();R.orderStance(q,0,{kind:'defend'});sound(q);assert.deepEqual(J(q.groups.get(own.id).units),J(was));
});
test('on the map: with the enemy near it waits, and is done when he is gone; a group under the player\'s orders keeps its ships',()=>{
 const w=world(60),was=JSON.stringify(mine(w).map(g=>g.units));R.orderStance(w,0,{kind:'defend'});assert.equal(JSON.stringify(mine(w).map(g=>g.units)),was);assert.equal(w.sides[0].regroup,'busy');
 for(const u of w.units.values())if(u.side===1){u.sys=9;u.pos=[0,0,0];w.groups.get(u.group).sys=9;}for(const u of w.units.values())if(u.side===0){delete u.firingAt;delete u.underFire;}R.regroup(w,0);sound(w);assert.ok(mine(w).every(g=>g.made==='defend'));assert.equal(w.sides[0].regroup,null);
 const q=world(),g=mine(q)[0],k=g.units.slice();R.orderGroup(q,g.id,{type:'hold'});R.orderStance(q,0,{kind:'defend'});sound(q);assert.deepEqual(J(q.groups.get(g.id).units),J(k));
});
test('the staff gives a screen a group to keep by, and a ship moved by the player takes the group out of the game\'s hands',()=>{
 const w=world(150);for(let i=0;i<30;i++)R.step(w,1);const s=mine(w).filter(g=>g.role==='screen');assert.ok(s.length);for(const g of s){const m=g.missions?.[0];assert.equal(m?.kind,'ward');assert.ok(w.groups.get(m.to.group)&&m.to.group!==g.id);}
 const q=world(),g=mine(q)[0];R.splitGroup(q,g.id,[g.units[1]]);assert.equal(g.made,undefined);
});
test('a campaign fleet starts with whole groups of several jobs, and its groups are the game\'s own in its battles',()=>{
 for(const f of NAVIES){const l=GROUPS(`msStartFleet('${f}')`);assert.ok(l.length>=5&&l.length<=8,`${f}: ${l.length} groups`);assert.ok(new Set(l.map(g=>g.role)).size>=3,`${f}: ${l.map(g=>g.role)}`);if(f==='cis')assert.ok(l.some(g=>g.k[0]==='lucrehulk'));assert.ok(new Set(l.flatMap(g=>g.k)).size>=2,f);assert.ok(l.every(g=>g.made==='attack'&&new Set(g.k).size===1));}
 run(`globalThis.ob=msStartFleet('empire');globalThis.gone=voyObTgs(ob)[0];msRemoveShip({},{t:gone,sh:gone.ships[1]})`);assert.equal(app('R.tgMade(gone)'),'attack','a ship lost in battle does not make it the player\'s');
});
test('groups in different systems, or kept back from the sortie, are not mixed',()=>{
 run(`globalThis.ob=voyAutoOrbat('empire','large',R.rng(7));globalThis.where={};voyObTgs(ob).forEach((t,i)=>where[t.id]=i%2?'a':'b');globalThis.home={};for(const t of voyObTgs(ob))for(const s of t.ships)home[s.id]=where[t.id];`);
 const n=app(`voyRegroup(ob,'defend','empire',{part:t=>where[t.id],put:(t,old)=>{where[t.id]=where[old.id];}})`);assert.equal(n,GROUPS('ob').length);
 assert.ok(app(`voyObTgs(ob).every(t=>t.ships.every(s=>home[s.id]===where[t.id]))`));
});
test('the Republic\'s great fleet has every heavy class it can crew',()=>{const k=app(`voyObTgs(voyAutoOrbat('republic','decisive',R.rng(7))).flatMap(t=>t.ships.map(s=>s.src))`);for(const x of ['venator','imperator','victory_republic','tector_republic','secutor_republic'])assert.ok(k.includes(x),x);});
test('a giant is a task group by herself',()=>{
 const g=deal([...row('S',1,{big:true,len:19000,str:9e4,doctrine:{type:null,roles:['line']}}),...row('a',8,{big:true,doctrine:{type:null,roles:['line']}})],{stance:'attack',reserve:0});assert.deepEqual(g.filter(x=>x.k.includes('S')).map(x=>x.ids.length),[1]);
});
test('on the map: the group told to be guarded stays whole; a formation ordered makes a group the player\'s; what had to wait is done later by itself',()=>{
 const w=world(),g=mine(w).find(g=>g.role==='line'&&g.units.length===5)||mine(w)[0],k=g.units.slice();assert.equal(R.orderStance(w,0,{kind:'defend',to:{group:g.id}}),true);sound(w);assert.deepEqual(J(w.groups.get(g.id).units),J(k));
 const q=world(),h=mine(q)[0];R.orderGroup(q,h.id,{formation:'ring'});assert.equal(h.made,undefined);R.orderStance(q,0,{kind:'defend'});assert.equal(q.groups.get(h.id).formation,'ring');
 const v=world(60);R.orderStance(v,0,{kind:'defend'});assert.equal(v.sides[0].regroup,'busy');for(const u of v.units.values()){delete u.firingAt;delete u.underFire;if(u.side===1){u.sys=9;u.pos=[0,0,0];v.groups.get(u.group).sys=9;}}for(let i=0;i<30&&v.sides[0].regroup;i++)R.step(v,1);assert.equal(v.sides[0].regroup,null);assert.ok(mine(v).every(g=>g.made==='defend'));
});
test('a reserve faster than the line does not pass it: it comes up only as long as it is behind',()=>{
 const w=world(90,{foes:8}),line=mine(w).filter(g=>g.role==='line'),res=mine(w).find(g=>g.role==='reserve');assert.ok(line.length&&res);
 const at=(g,x)=>{for(const id of g.units){const u=w.units.get(id);u.pos=[x,0,u.pos[2]];u.velocity=[0,0,0];}},tick=()=>{w.timers.tac=0;R.step(w,.25);};for(let i=0;i<3;i++)tick();for(const g of line)at(g,0);
 at(res,-40000);tick();assert.equal(res.relief.st,'wait');assert.equal(res.relief.go,true,'far behind it comes up');at(res,5000);tick();assert.equal(res.relief.go,false,'ahead of the line it stands');at(res,-8000);tick();assert.equal(res.relief.go,false,'close behind it too');
});
test('every fleet has ships of its own to look for the enemy: small ones, never a ship of the line',()=>{
 for(const f of NAVIES)for(const [scale,target] of [['standard',0],['large',0],['standard',f==='cis'?20000:10000/* 2026-12-30 (docs/missile-strength-2026-12-30.md) by the new count a Lucrehulk without craft and two Munificents make up 10000, and a fleet without craft spares those two to look */],['standard',30000]])for(const st of ['attack','control','defend']){
  const l=app(`voyObTgs(voyAutoOrbat('${f}','${scale}',R.rng(7),{stance:'${st}',target:${target}||undefined})).map(t=>({role:t.role,fl:t.flotilla==='patrol',n:t.ships.length,k:t.ships[0].src,big:R.servesCapital(voyShipDesign(t.ships[0]).info),len:voyShipDesign(t.ships[0]).info.len,fly:t.ships.reduce((n,x)=>n+x.air.filter(q=>q.scout&&R.CRAFT[q.craft].role==='fighter').length,0)}))`),patrol=l.some(g=>g.fl)/* a patrol flotilla looks for the enemy in the place of a group */,rec=l.filter(g=>g.role==='recon'&&!g.fl),at=`${f} ${scale} ${target} ${st}`;
  const fly=l.reduce((n,g)=>n+g.fly,0);if(f==='cis'){assert.equal(rec.length,0,at+': no ship of the line goes to look');assert.ok(fly>=2,at);}else assert.ok(rec.length+patrol>=1&&fly>=1,at+': '+l.map(g=>g.role));assert.ok(rec.every(g=>!g.big&&g.n<=4),at);assert.ok(rec.every(g=>g.len<500),at);assert.ok(!l.some(g=>g.role==='reconf'),at);
  if(f!=='cis'&&st==='defend'&&l.reduce((n,g)=>n+g.n,0)>=20)assert.ok(rec.length+patrol*2/* its four to six ships are as many as two groups */>=2,at);
 }
 const line={type:null,roles:['line']},cap=n=>row('A',n,{big:true,doctrine:line}),fr=n=>row('f',n,{len:800,doctrine:line});
 assert.deepEqual(deal([...cap(4),...fr(2)],{stance:'attack'}).filter(g=>g.role==='recon').map(g=>g.k),[['f','f']],'the smallest that are not capital ships are spared');
 assert.equal(deal(fr(4),{stance:'attack'}).find(g=>g.role==='recon').ids.length,2);assert.equal(deal(cap(6),{stance:'attack'}).some(g=>g.role==='recon'),false,'capital ships never');
 assert.equal(deal([...cap(4),...fr(2)].map(x=>({...x,craft:12})),{stance:'attack'}).some(g=>g.role==='recon'),false,'with craft aboard no frigate is spared');
});
test('the squadrons told off to look for the enemy fly as a wing of their own, are kept with a saved fleet, and are chosen anew with the groups',()=>{
 run(`globalThis.ob=voyAutoOrbat('cis','standard',R.rng(7),{target:30000})`);const n=app(`voyObShips(ob).flatMap(s=>s.air.filter(q=>q.scout)).length`);assert.ok(n>=2);
 assert.equal(app(`voyObShips(R.normalizeFleet(ob)).flatMap(s=>s.air.filter(q=>q.scout)).length`),n);assert.equal(app(`voyBattleOrbat(ob,voyObTgs(ob),"cis").ctgs.flatMap(c=>c.tgs.flatMap(t=>t.ships.flatMap(s=>s.air.filter(q=>q.scout)))).length`),n);
 app(`voyRegroup(ob,'defend','cis')`);const d=app(`voyObShips(ob).flatMap(s=>s.air.filter(q=>q.scout)).length`);assert.ok(d>n,`${d} after ${n}`);
 const air=[1,2].map(i=>({craft:R.exampleCraftKeys.vulture_droid_remodel,n:12,name:'s'+i,wingNo:1,groupNo:1,...(i===2?{scout:true}:{})})),w=R.createWorld({seed:3,region:'kuat',designs:['recusant','munificent'].map(k=>({...J(data.designs[k]),key:k})),convoyMode:false,sides:[{faction:'cis'},{faction:'empire'}],fleets:[{ctgs:[{name:'A',tgs:[{name:'a',deploy:{sys:5},ships:[{design:'recusant',name:'c',air}]}]}]},{ctgs:[{name:'B',tgs:[{name:'b',deploy:{sys:9},ships:[{design:'munificent',name:'m',air:[]}]}]}]}]});
 const l=[...w.wings.values()].map(x=>[!!x.scout,x.squads.length]);assert.deepEqual(l,[[false,1],[true,1]]);
});
test('scouts that are out looking for the enemy stay the group they are when the mission changes',()=>{
 const w=world(),g=mine(w).find(g=>g.role==='recon'),k=g.units.slice();for(const id of k)w.units.get(id).pos[0]+=80000;
 R.orderStance(w,0,{kind:'defend'});sound(w);assert.deepEqual(J(w.groups.get(g.id).units),J(k));assert.equal(w.groups.get(g.id).role,'recon');assert.equal(g.made,'defend');assert.ok(mine(w).every(x=>x.made==='defend'));assert.equal(w.sides[0].regroup,null);
});
test('what the user said of the classes: the Acclamator carries and lands, the Proclamator escorts, Imperials go in fours, a Lucrehulk is the middle of a Separatist fleet',()=>{
 for(const [scale,o] of [['standard',''],['large',''],['decisive',''],['standard',',target:30000']])for(const st of ['attack','control','defend']){
  const of=f=>GROUPS(`voyAutoOrbat('${f}','${scale}',R.rng(7),{stance:'${st}'${o}})`),rep=of('republic'),emp=of('empire'),cis=of('cis'),at=`${scale}${o} ${st}`;
  for(const g of rep){if(g.k.includes('acclamator'))assert.equal(g.role,'train',at);if(g.k.includes('proclamator'))assert.ok(['screen','escort'].includes(g.role),`${at}: ${g.role}`);}
  if(scale==='decisive')assert.ok(rep.some(g=>g.k.includes('acclamator'))&&rep.some(g=>g.k.includes('proclamator')));
  const imp=emp.filter(g=>g.k.includes('imperial'));assert.ok(imp.length>=1&&imp.length<=4&&imp.every(g=>g.k.length>=2&&g.k.length<=4),`${at}: ${imp.map(g=>g.k.length)}`);
  const l=cis.filter(g=>g.k.includes('lucrehulk'));assert.ok(l.length>=1&&l.every(g=>g.role==='line'),at);assert.ok(cis.length>l.length+1,'others round it');
 }
 assert.deepEqual([C.EXAMPLE_DOCTRINES.acclamator.roles[0],C.EXAMPLE_DOCTRINES.proclamator.roles[0]],['transport','escort']);
 const g=R.groupOrder4([{role:'line',giant:true,n:1},{role:'line',giant:true,n:2},{role:'line',n:3},{role:'line',n:4},{role:'screen',n:5},{role:'screen',n:6},{role:'reserve',n:7},{role:'raid',n:8}]).map(x=>x.n);assert.deepEqual([g[0],g[4]],[1,2],'one to a combined group');
 const three=deal(row('luc',3,{len:3170,big:true,craft:14400,doctrine:{roles:['line','carrier']}}),{stance:'attack',reserve:.2});assert.deepEqual(three.map(g=>[g.role,g.k.length]),[['line',1],['line',1],['line',1]],'three giants alone: none is turned into a reserve');
});
test('a fleet too small for a reserve group sends its scouts out all the same: they are not what is held back',()=>{
 const w=world(150,{ships:{imperial:8,arquitens_546:3}});for(let i=0;i<20;i++)R.step(w,1);
 const g=mine(w);assert.equal(g.some(g=>g.role==='reserve'),false,String(g.map(g=>g.role)));const l=g.filter(g=>g.role==='recon');assert.equal(l.length,1);assert.equal(l[0].missions?.[0]?.kind,'scout');
});
