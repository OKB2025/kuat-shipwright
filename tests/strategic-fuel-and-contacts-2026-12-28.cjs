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
 sp.lines.set(at,line);w.battles.set(at,{sys:at});step();assert.deepEqual(us.map(share),before);w.battles.delete(at);step();assert.ok(us.every((u,i)=>share(u)>before[i]));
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
test('a task group drops out of hyperspace into the places it keeps: none of its ships meet',()=>{
 for(const [ships,formation,seed] of [[['tector_republic','venator','venator','venator','venator'],'wedge',21],[['tector_republic','venator','venator','venator','venator'],'wedge',23],[['venator','venator'],'column',22]]){
  const w=sector([{ships,formation,sys:8,role:ships.length>2?'line':'recon'}],seed),g=[...w.groups.values()].find(g=>g.side===0),us=ours(w),S=w.sector,fill=()=>{for(const u of us){u.hyperE=C.hyperUnitNeedJ(u);C.shipFuelFill(u);}};
  const nb=S.systems[8].links.map(i=>S.edges[i]).map(e=>e.a===8?e.b:e.a);run(w,20);fill();R.orderJump(w,g.id,nb[seed%nb.length]);assert.ok(run(w,500,()=>{if(g.spool)fill();return g.sys!=null&&g.sys!==8;}),'it arrives');run(w,60);
  assert.ok(us.every(u=>!u.lastBump&&!u.dead&&!u.out),`${formation}: ${us.map(u=>u.lastBump?`${u.name} ${Math.round(u.lastBump.vn)} m/s`:'')}`);
 }
});
test('groups of different forces set out in one system stand clear of one another',()=>{
 const w=sector([{ships:['venator','venator'],sys:8},{ships:['tector_republic','venator','venator'],formation:'wedge',sys:8},{ships:['venator','venator'],sys:8}]),us=ours(w);
 for(let i=0;i<us.length;i++)for(let j=i+1;j<us.length;j++)assert.ok(C.hullBoxGap(us[i],C.hullHalf(us[i].p),us[j],C.hullHalf(us[j].p))>0,`${us[i].name} ${us[j].name}`);
 run(w,10);assert.ok(us.every(u=>!u.lastBump&&!u.dead));
});
test('an enemy squadron is shown as far as it has been found, and its carrier is named only once identified',()=>{
 const src=fs.readFileSync(path.join(root,'js/app.js'),'utf8'),from=src.indexOf('const voySqSeen ='),to=src.indexOf('// In the 3D view: as its ships',from);assert.ok(from>0&&to>from);
 const w=R.createWorld({region:'kuat',seed:13,designs:designs(['venator','providence']),sides:[{faction:'republic',ai:false},{faction:'cis',ai:false}],fleets:[[{design:'venator',air:[{craft:NIMBUS,n:12,wingNo:1}]}],[{design:'providence',air:[{craft:HYENA,n:12,wingNo:1}]}]]});
 const stage=new Map(),voy={w},A=new Function('voy','R','voyStage',src.slice(from,to)+';return {voySqSeen,voyFoeWingText,voySqLabel};')(voy,R,u=>stage.get(u.id)??0),[u]=ours(w),e=[...w.units.values()].find(x=>x.side===1),s=[...w.squads.values()].find(x=>x.side===1);
 w.groups.get(e.group).sys=u.sys;e.sys=u.sys;Object.assign(s,{sys:u.sys,state:'out',h:[1,0,0],vel:[0,0,0]});const at=(d,t)=>{s.pos=C.add(u.pos,[d,0,0]);w.time=t;return A.voySqSeen(s);};
 assert.equal(at(3e6,1000),0,'far off, nobody has seen it');assert.ok(!('_airSeen' in w)||!w._airSeen.size,'what the player looks at leaves the computer’s memory alone');
 assert.equal(at(2000,2000),2,'close by its kind is plain');const kind=R.CRAFT[HYENA].name,wing=w.wings.get(s.wing).name;assert.ok(wing.includes(e.name));assert.equal(A.voyFoeWingText([s]),kind);assert.equal(A.voySqLabel(s),kind);
 stage.set(e.id,4);assert.equal(A.voyFoeWingText([s]),kind,'a carrier tracked but not identified has no name yet');stage.set(e.id,5);assert.equal(A.voyFoeWingText([s]),wing);
 const seen=R.squadShown;R.squadShown=()=>1;try{assert.equal(A.voyFoeWingText([s]),'未識別機');assert.equal(A.voySqLabel(s),'未識別機');}finally{R.squadShown=seen;}
 assert.match(src,/s\.n <= 0 \|\| !voySqSeen\(s\)/,'the tactical plot asks before it draws');assert.match(src,/if \(!voySq3DSeen\(s\) && s\.id !== B\.followSq\) \{ unseen\.add/,'and so does the 3D view');
});
