// 2026-12-21 #170 review fixes. User: 「漏れを戻し装甲で受ける」, 「320TTで密度の上限は変えずに装甲圧を増やす」, 「区画隔壁の装甲圧も足した重要区画防御が
// 320TTという換算で」 (the layers' density × path add up), 「艦首から水平に撃たれたとき」, 「想定搭載として組み込まれるものも重量として加算して」.
const assert=require('node:assert/strict'),{test}=require('node:test'),path=require('node:path');
const root=process.env.KS_TEST_ROOT||path.resolve(__dirname,'..'),{C,R,data}=require('../scripts/update-ship-examples.cjs').loadRuntime(root);
const near=(a,b,e=1e-6,m='')=>assert.ok(Math.abs(a-b)<=e*Math.max(1,Math.abs(b)),`${m} ${a} != ${b}`);
const RHO=4990,NEED=1e6/RHO/* metres of this plating that stop 1 TT: 1e6 t/m² (docs/compressed-armor-2026-12-21.md) */;
const ctx=(o={})=>({ev(){},rand:()=>.5,time:0,damage:1,sunk(){},out(){},hit(){},...o});
// One reactor behind a partition, the vital box and its own plating; the frames are negligible.
function unit(part,box,wall){const FR=[2000,1000,1000],W=1e9;return {p:{modules:[{k:'reactor',name:'reactor',crew:0,share:1,vol:1e6,w:1,at:.5,y:0,z:0,vital:1,wall:{A:W,t:wall,dens:RHO}}],len:2000,width:1000,height:1000,sections:[1],secMass:[1e-9],crewNeed:0,
 citadel:{t:box,dens:RHO,area:W,box:{lo:[.4,-.4,-.4],hi:[.6,.4,.4]}},partitions:{frame:FR,planes:[{id:1,axis:0,at:.8,lo:[0,-1,-1],hi:[1,1,1],area:W,t:part,dens:RHO}]}},mods:[1],crew:0,secOf:[0],sec:[{s:1e-9,max:1e-9}],fire:[0],secLost:[]};}
function through(k,shots,E=1){const q=NEED/4*k,b=C.armorBore({integrity:1},1e9,q,RHO,E*shots,E);
 const u=unit(q,q,q);if(b.penetrated>0)C.combatPenetrate(ctx(),u,0,0,b.penetrated,null,1,E,[1000,0,0],b.shots);return u.mods[0];}
test('four layers of a quarter each stop the shot their sum is rated for, and no more',()=>{
 for(const shots of [1,3,.2]){assert.equal(through(1.001,shots),1,`${shots} shots of 1 TT are held`);assert.ok(through(.9,shots)<1,`nine tenths of the plating lets ${shots} shots by`);}
 assert.ok(through(1.001,1,1.5)<1,'a 1.5 TT shot goes through');
});
test('a share of a shot meets plating as that part of a whole shot',()=>{
 const t=NEED/2,whole=C.armorBore({integrity:1},1e9,t,RHO,1,1),part=C.armorBore({integrity:1},1e9,t,RHO,.1,1);
 near(whole.penetrated,.5);near(part.penetrated,.05);near(whole.shots,1);near(part.shots,.1);
 const gone=C.armorBore({integrity:.25},1e9,NEED*1.001,RHO,1,1);near(gone.penetrated,.75);near(gone.shots,.75,1e-6,'the shots that meet a hole keep their whole energy');
});
function ship(thickness){const s=C.newShip({L:240,W:120,H:60,plan:'rect',sec:'rect'},'layers');s.parts=[30,90,150,210].map((x,i)=>({id:1+i,k:'gen',c:[x,30,0],d:40}));s.fits=[];s.nextId=5;s.armor={...s.armor,hullDens:RHO};C.enableSurfaceMode(s,true);for(const p of C.surfacePatches(s))C.setSurfaceConfig(s,p.id,{armor:{thickness}});return s;}
const profiled=s=>{const S=C.computeStats(s),p=C.fleetProfile(S,s.name,s),u=C.fleetUnit('t','t',p,0);u.pos=[0,0,0];u.yaw=0;return {S,p,u};};
test('the whole shot drawn from a leaked share lands where it was aimed',()=>{
 const {u}=profiled(ship(1)),top=u.p.surface.patches.find(q=>q.exposed&&q.normal[1]>.9),E=3e-3;
 const shoot=draw=>{const o=C.combatIncoming(),share=E*.2;u.surfaceLastHit=null;u.surfaceFallback=false;o.direct=share;o.face[4]=1;o.shotE=E;o.shotN=1;o.by.x=share;o.hits=[{point:top.center.slice(),direct:share}];C.combatResolve(ctx({rand:()=>draw}),u,o,.25,C.fleetSystems(u));return u.surfaceLastHit;};
 assert.equal(shoot(.9),null,'four times in five nothing lands');
 const hit=shoot(.1);assert.equal(hit.patch,top.id);near(hit.energy,E,1e-9,'the whole shot at that point');near(hit.shots,1);assert.equal(u.surfaceFallback,false,'none of it is spread over the other faces');
});
test('a structure\'s port and starboard plating change sides in a mirrored copy, left-right and up-down',()=>{
 const s=C.newShip({L:300,W:60,H:40,sec:'rect',plan:'rect'},'mirror');const face={stbd:1,port:2,top:3,bottom:4,fore:5,aft:6};
 const rows=(t,id)=>C.surfacePatches(t).filter(q=>q.host==='p'+id).map(q=>[q.normal,q.config.armor.thickness]);
 for(const opts of [{form:'trap'},{form:'trap',pitch:20,roll:100},{form:'shell'},{form:'hull',yaw:20,roll:30}])for(const down of [false,true]){
  const p=C.placePart(s,'struct',[0,120,150],[80,30,20],opts,false);for(const f in face)C.setPartFaceArmor(s,p.id,f,face[f]);
  const q=down?C.vmirrorPart(p,s):C.mirrorPart(p,s);q.id=s.nextId++;delete q.tw;s.parts.push(q);const t=C.deserialize(C.serialize(s)),B=rows(t,q.id);let n=0;
  for(const [v,a] of rows(t,p.id)){const m=down?[v[0],-v[1],v[2]]:[v[0],v[1],-v[2]],b=B.map(([w,x])=>[Math.hypot(...w.map((y,i)=>y-m[i])),x]).sort((x,y)=>x[0]-y[0])[0];assert.ok(b[0]<.05);assert.equal(b[1],a,JSON.stringify({opts,down,v}));n++;}
  assert.ok(n>=6);s.parts=[];}
});
test('a design without a shield shows the top speed it fights with',()=>{
 const s=C.newShip({L:240,W:120,H:60,plan:'rect',sec:'rect'},'no shield');s.parts=[{id:1,k:'gen',c:[60,30,0],d:30},{id:2,k:'fuel',c:[120,30,0],d:15}];s.fits=[];s.nextId=3;const {S,p}=profiled(s);assert.ok(!(S.Vsh>0)&&S.power>0,'no shield, a plant');
 near(C.statsShieldShare(S),10*S.power/1e25,1e-9);near(C.statsShieldShare(S),C.deployedShieldShare({p}),1e-9);
});
test('an old-type engine\'s rated thrust is its own in the reactor supply too',()=>{
 const p=data.designs.dreadnaught.p;assert.equal(p.propulsion.engines[0].driveProfileId,'gen1')/* 2026-12-27 (expectation changed, user「加速も変える」, 「世代のまま遅くする」, docs/ship-generations-2026-12-27.md): was 'old', whose thrust generation 1 has */;
 const rated=q=>C.reactorSupplyProfile(q,true).propulsion.engines.reduce((n,e)=>n+e.ratedThrustN,0),std={...p,propulsion:{...p.propulsion,engines:p.propulsion.engines.map(e=>({...e,driveProfileId:'standard'})),cores:p.propulsion.cores?.map(e=>({...e,driveProfileId:'standard'}))}};
 near(rated(p)/rated(std),.7,1e-9);const old={...p,propulsion:{...p.propulsion,engines:p.propulsion.engines.map(e=>({...e,driveProfileId:'old'})),cores:p.propulsion.cores?.map(e=>({...e,driveProfileId:'old'}))}};near(rated(old)/rated(std),.7,1e-9);
});
test('the planned load the design\'s mass holds is not added again when the ship carries it',()=>{
 const plain=x=>JSON.parse(JSON.stringify(x)),design=plain(data.designs.imperial),T=design.p.plannedLoadT;assert.ok(T>0,'the bundled Imperial-class plans a load');
 const first=planned=>{const d=plain(design);if(planned!=null)d.p.plannedLoadT=planned;const w=R.createWorld({mode:'test',region:'kuat',seed:17,designs:[d],sides:[{faction:'rebel',ai:false},{faction:'empire',ai:false}],fleets:[[{design:d.key,air:[]}],[]]});return [...w.units.values()][0];};
 // 2026-12-22 (regression review): the planned load is taken off and the actual one put on, so a ship with less aboard than planned is lighter by the difference.
 // user「想定搭載として組み込まれるものも重量として加算して」; docs/planned-load-2026-12-11.md §3: a battle goes by the actual load.
 const all=first(0).loadTonnes;assert.ok(all>0);near(first(all*.4).loadTonnes,all*.6,1e-9,'only what is beyond the plan');near(first(all).loadTonnes,0,0,'aboard as planned: the design\'s own mass');
 const under=first(all*2);near(under.loadTonnes,-all,1e-9,'half the plan aboard');near(C.motionMassKg(under.p),C.motionMassKg(design.p)-all*1000,1e-9,'lighter by what is not aboard');
});
