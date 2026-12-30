'use strict';
// 2026-12-28: docs/strategic-fuel-and-contacts-2026-12-28.md. On the strategic map ships take in hypermatter where a supply line reaches them; a squadron that turns slowly turns for home in time; a task group drops out of
// hyperspace into the places it keeps, clear of one another; an enemy squadron is shown as far as our side has found it.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),{test}=require('node:test');
const root=path.resolve(process.env.KS_TEST_ROOT||path.join(__dirname,'..')),{C,R,data}=require(path.join(root,'scripts/update-ship-examples.cjs')).loadRuntime(root),J=v=>JSON.parse(JSON.stringify(v));
const key=re=>Object.keys(R.CRAFT).find(k=>re.test(R.CRAFT[k].name)),NIMBUS=key(/Nimbus/),HYENA=key(/^Hyena/),YWING=key(/^BTL-B/);
const designs=ks=>[...new Set(ks)].map(k=>{const d=J(data.designs[k]);d.key=k;return d;});
function sector(groups,seed=21){
 const keys=groups.flatMap(g=>g.ships);return R.createWorld({region:'th_coruscant',seed,designs:designs([...keys,'munificent']),sides:[{faction:'republic',ai:false,start:0},{faction:'cis',ai:false,start:14}],fleets:[
  {ctgs:groups.map((g,i)=>({name:'c'+i,tgs:[{name:'g'+i,role:g.role||'line',formation:g.formation||'column',...(g.sys==null?{}:{deploy:{sys:g.sys}}),ships:g.ships.map(design=>({design}))}]}))},{ctgs:[{name:'y',tgs:[{name:'敵',deploy:{sys:30},ships:[{design:'munificent'}]}]}]}]});
}
const run=(w,T,f)=>{for(let i=0;i<T*4;i++){R.tick(w,.25);if(f?.()===true)return true;}return false;},ours=w=>[...w.units.values()].filter(u=>u.side===0),share=u=>C.shipFuelGauge(u).share,drain=(u,k)=>{const f=C.shipFuelState(u);f.fuelEnergyJ=f.capacityJ*(1-k);};

test('a ship takes in fuel where a supply line reaches it: a load in some twenty minutes, a dry one starts again',()=>{
 const w=sector([{ships:['venator','arquitens_republic','venator']}]),us=ours(w);drain(us[0],0);drain(us[1],.5);assert.ok(share(us[0])<1e-6&&Math.abs(share(us[1])-.5)<.01);
 run(w,120);assert.ok(!us[0].out&&share(us[0])>.05,`dry: ${us[0].out} ${share(us[0])}`);assert.ok(w.events.some(e=>e.side===0&&/給油を受けて戦列に復帰$/.test(e.text)));assert.ok(us[0].fuelling>0);
 run(w,680);assert.ok(share(us[0])>.5,`${share(us[0])}`);assert.ok(share(us[1])>.95,`${share(us[1])}`);
});
test('without a supply line, or in a battle, it takes in none, and the player is told when it runs low',()=>{
 const w=sector([{ships:['venator','venator']}]),us=ours(w),sp=w.sides[0].supply;for(const u of us)drain(u,.19);R.supplyLines?.(w);const at=us[0].sys,line=sp.lines.get(at);assert.ok(line);
 const memo=new Map(),step=()=>R.fuelTick(w,w.sides[0],1,memo),before=us.map(share);sp.lines.delete(at);step();assert.deepEqual(us.map(share),before);assert.ok(w.events.some(e=>/2 隻の燃料が残りわずか（補給線が届いていません）$/.test(e.text)));
 const F=w.sides[0].fights=new Map();/* 2026-12-28 a battle as its side knows of one: R.engaged */sp.lines.set(at,line);w.battles.set(at,{sys:at});F.set(at,{sys:at});step();assert.deepEqual(us.map(share),before);F.delete(at);step();assert.ok(us.every((u,i)=>share(u)>before[i]));
});
test('squadrons that turn slowly on their own come home from a far strike with fuel left',()=>{
 for(const dist of [60000,170000]){
  const w=R.createWorld({region:'kuat',seed:13,designs:designs(['venator','munificent']),sides:[{faction:'republic',ai:false},{faction:'cis',ai:false}],fleets:[Array.from({length:3},(_,i)=>({design:'venator',air:[{craft:[NIMBUS,YWING,HYENA][i],n:12,wingNo:1}]})),Array.from({length:3},()=>({design:'munificent'}))]});
  const U=[...w.units.values()],us=ours(w),ts=U.filter(u=>u.side===1);for(const [i,t] of ts.entries()){w.groups.get(t.group).sys=us[0].sys;t.sys=us[0].sys;t.pos=C.add(us[0].pos,[Math.cos(us[0].yaw)*dist,i*300,Math.sin(us[0].yaw)*dist+i*2000]);}
  for(const u of U)R.orderGroup(w,u.group,{type:'hold'});for(const g of w.wings.values())R.orderWing(w,g.id,{type:'strike',target:ts[0].id});const S=[...w.squads.values()].filter(s=>s.side===0),back=new Set(),dry=[];
  run(w,300,()=>{for(const t of ts)t.shield=t.shieldMax;for(const s of S){if(s.state==='return')back.add(s.id);if(s.drive&&s.state!=='docked'&&C.shipFuelGauge(s.drive).share<.001)dry.push(`${R.CRAFT[s.craft].name} ${w.time}`);}return dry.length>0;});
  assert.deepEqual(dry,[],`${dist}`);assert.equal(back.size,S.length);
 }
});
test('from a carrier at the controlled speed they stay out on patrol, and still come home with fuel left',()=>{
 const w=R.createWorld({region:'kuat',seed:13,designs:designs(['venator','munificent']),sides:[{faction:'republic',ai:false},{faction:'cis',ai:false}],fleets:[[NIMBUS,HYENA].map(craft=>({design:'venator',air:[{craft,n:12,wingNo:1}]})),[{design:'munificent'}]]}),us=ours(w),e=[...w.units.values()].find(u=>u.side===1),f=[Math.cos(us[0].yaw),0,Math.sin(us[0].yaw)];
 w.groups.get(e.group).sys=us[0].sys;e.sys=us[0].sys;e.pos=C.add(us[0].pos,C.mul([-f[2],0,f[0]],2.1e6));R.orderGroup(w,e.group,{type:'hold'});R.orderGroup(w,us[0].group,{type:'move',point:C.add(us[0].pos,C.mul(f,2.5e6)),dir:f});for(const g of w.wings.values())assert.equal(R.orderWing(w,g.id,{type:'escort',target:g.home}),true);/* 2026-12-28 ordered: it was 'cap' without a place, which was refused, and they went up by themselves for an enemy nobody had found */
 const S=[...w.squads.values()].filter(s=>s.side===0),out=new Map(),was=new Map(),stay=[],left=new Map();let vmax=0;run(w,240,()=>{for(const s of S){const p=was.get(s.id);if(s.state==='out'&&p==='docked')out.set(s.id,w.time);if(s.state==='return'&&p==='out')stay.push(w.time-out.get(s.id));if(s.drive&&s.state!=='docked')left.set(s.id,Math.min(left.get(s.id)??1,C.shipFuelGauge(s.drive).share));was.set(s.id,s.state);}vmax=Math.max(vmax,C.len(us[0].velocity));});
 assert.ok(vmax>1e4,`${vmax}`);assert.equal(stay.length,2);assert.ok(stay.every(x=>x>60),`${stay}`);assert.ok([...left.values()].every(x=>x>.03),`${[...left.values()]}`);
});
test('the computer does not scuttle a ship whose tanks ran dry in a battle that has just ended',()=>{
 const w=sector([{ships:['venator','venator']}]),[u]=ours(w);const sp=w.sides[0].supply,line=sp.lines.get(u.sys);drain(u,0);run(w,3,()=>!!u.out);assert.ok(u.out,'its reactor has stopped');delete u.fuelWait;
 sp.lines.delete(u.sys);const F=w.sides[0].fights=new Map([[u.sys,{sys:u.sys}]]);R.fuelTick(w,w.sides[0],1,new Map());F.delete(u.sys);R.aiDisposeDisabled(w,u);assert.ok(!u.dead&&u.out,'it waits for the tankers');
 sp.lines.set(u.sys,line);for(let i=0;i<70;i++)R.fuelTick(w,w.sides[0],1,new Map());assert.ok(!u.out,'they come');
});
test('a task group drops out of hyperspace into the places it keeps: none of its ships meet',()=>{
 for(const [ships,formation,seed] of [[['tector_republic','venator','venator','venator','venator'],'wedge',21],[['tector_republic','venator','venator','venator','venator'],'wedge',23],[['venator','venator'],'column',22]]){
  const w=sector([{ships,formation,sys:8,role:ships.length>2?'line':'recon'}],seed),g=[...w.groups.values()].find(g=>g.side===0),us=ours(w),S=w.sector,fill=()=>{for(const u of us){u.hyperE=C.hyperUnitNeedJ(u);C.shipFuelFill(u);}};
  const nb=S.systems[8].links.map(i=>S.edges[i]).map(e=>e.a===8?e.b:e.a);run(w,20);fill();const q=R.orderJump(w,g.id,nb[seed%nb.length]);/* 2026-12-30 (docs/clone-wars-worlds-2026-12-30.md) 500 s before: with one more world in the theatre number 8 is another system, whose lane takes longer; the time is the one the jump itself is told to take */assert.ok(q.ok);assert.ok(run(w,q.eta+60,()=>{if(g.spool)fill();return g.sys!=null&&g.sys!==8;}),'it arrives');run(w,60);
  assert.ok(us.every(u=>!u.lastBump&&!u.dead&&!u.out),`${formation}: ${us.map(u=>u.lastBump?`${u.name} ${Math.round(u.lastBump.vn)} m/s`:'')}`);
 }
});
test('groups of different forces set out in one system stand clear of one another',()=>{
 const w=sector([{ships:['venator','venator'],sys:8},{ships:['tector_republic','venator','venator'],formation:'wedge',sys:8},{ships:['venator','venator'],sys:8}]),us=ours(w);
 for(let i=0;i<us.length;i++)for(let j=i+1;j<us.length;j++)assert.ok(C.hullBoxGap(us[i],C.hullHalf(us[i].p),us[j],C.hullHalf(us[j].p))>0,`${us[i].name} ${us[j].name}`);
 run(w,10);assert.ok(us.every(u=>!u.lastBump&&!u.dead));
});
test('the flagship is the guide of its formation wherever it stands in the list',()=>{
 const w=sector([{ships:['venator','venator','tector_republic'],formation:'wedge',sys:8}]),g=[...w.groups.values()].find(g=>g.side===0),flag=g.units[2];g.flag=flag;g.deployed=false;R.deployGroup(w,g,null);const [f0]=ours(w);R.orderGroup(w,g.id,{type:'move',point:C.add(f0.pos,[Math.cos(f0.yaw)*4e6,0,Math.sin(f0.yaw)*4e6])});run(w,20);assert.ok(ours(w).every(u=>!u.lastBump));const at=g.tf.slot[flag];assert.ok(at,'its slot');assert.ok(Math.hypot(at[0],at[2])<1,`${at}`);
});
test('an enemy squadron is shown as far as it has been found, and its carrier is named only once identified',()=>{
 const src=fs.readFileSync(path.join(root,'js/app.js'),'utf8'),from=src.indexOf('const voySqSeen ='),to=src.indexOf('// Superweapons of the ships chosen',from);assert.ok(from>0&&to>from);
 const w=R.createWorld({region:'kuat',seed:13,designs:designs(['venator','providence']),sides:[{faction:'republic',ai:false},{faction:'cis',ai:false}],fleets:[[{design:'venator',air:[{craft:NIMBUS,n:12,wingNo:1}]}],[{design:'providence',air:[{craft:HYENA,n:12,wingNo:1}]}]]});
 const stage=new Map(),voy={w},A=new Function('voy','R','voyStage','voyFoeName',src.slice(from,to)+';return {voySqSeen,voyFoeWingText,voySqLabel,voySq3DSeen,voyLogText,voyFoeAirText};')(voy,R,u=>stage.get(u.id)??0,()=>'未識別'),[u]=ours(w),e=[...w.units.values()].find(x=>x.side===1),s=[...w.squads.values()].find(x=>x.side===1);
 w.groups.get(e.group).sys=u.sys;e.sys=u.sys;Object.assign(s,{sys:u.sys,state:'out',h:[1,0,0],vel:[0,0,0]});const at=(d,t)=>{s.pos=C.add(u.pos,[d,0,0]);w.time=t;return A.voySqSeen(s);};
 assert.equal(at(3e6,1000),0,'far off, nobody has seen it');assert.ok(!('_airSeen' in w)||!w._airSeen.size,'what the player looks at leaves the computer’s memory alone');
 assert.equal(at(2000,2000),2,'close by its kind is plain');const kind=R.CRAFT[HYENA].name,wing=w.wings.get(s.wing).name;assert.ok(wing.includes(e.name));assert.equal(A.voyFoeWingText([s]),kind);assert.equal(A.voySqLabel(s),kind);
 stage.set(e.id,4);assert.equal(A.voyFoeWingText([s]),kind,'a carrier tracked but not identified has no name yet');stage.set(e.id,5);assert.equal(A.voyFoeWingText([s]),wing);
 const seen=R.squadShown;R.squadShown=()=>1;try{assert.equal(A.voyFoeWingText([s]),'未識別機');assert.equal(A.voySqLabel(s),'未識別機');}finally{R.squadShown=seen;}
 u.order={...u.order,emit:'low'};assert.equal(at(15000,3000),1,'within reach of our point defence it is shown, though no radar has it');assert.equal(at(3e6,4000),0);
 // the battle's record and the orders
 const e0={text:`${wing}の 3 機が撃墜される（対空砲火 3、残り 9 機）`,side:1,sq:s.id};assert.equal(A.voyLogText({...e0,seen:0}),null);assert.equal(A.voyLogText({...e0,seen:2,own:true}),null);assert.equal(A.voyLogText({...e0,seen:1}),e0.text.replace(wing,'未識別機'));assert.equal(A.voyLogText({...e0,seen:2}),e0.text,'its carrier is identified');
 stage.set(e.id,0);assert.equal(A.voyLogText({...e0,seen:2}),e0.text.replace(wing,kind));assert.equal(A.voyLogText({text:`${s.name} 全滅`,side:1,sq:s.id,seen:1}),'未識別機 全滅');assert.equal(A.voyLogText({text:'x',side:0,sq:s.id}),'x');assert.equal(A.voyFoeAirText(s.wing),'');assert.equal(A.voySq3DSeen(s),false);
 u.dead=true;assert.equal(A.voySq3DSeen(s),true,'with no ship of ours there it is watched as it is');assert.equal(A.voySqLabel(s),s.name);u.dead=false;
 assert.match(src,/s\.n <= 0 \|\| !voySqSeen\(s\)/,'the tactical plot asks before it draws');assert.match(src,/if \(!voySq3DSeen\(s\) && s\.id !== B\.followSq\) \{ unseen\.add/,'and so does the 3D view');
});
