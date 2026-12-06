'use strict';
/* 2026-12-06 new zone model (user「ストレージ、ハンガー、乗員区画の3つを部品として区画分け、空き区画を作れるようにしてそこに他のパーツを設置する。
   熱エネルギー変換装置は復活させて」; answers: 空き区画の残りは「何にも使わない」, 未分割は「空き区画」, 排熱区画は「空き区画に変える。また乗員区画は
   パーツよりも優先度を低くして」). The kinds are empty, crew, hangar and storage. Hangar and storage zones keep their space (a part in them is out of
   use); crew and empty zones take parts in, and the parts take their volume out of the zone. */
const test=require('node:test'),assert=require('node:assert/strict'),path=require('path');
const root=path.resolve(process.env.KS_TEST_ROOT||path.join(__dirname,'..')),{C}=require(path.join(root,'scripts/update-ship-examples.cjs')).loadRuntime(root);
const mk=()=>{const s=C.newShip({L:300,W:120,H:80,sec:'rect',plan:'rect'},'Zone kinds');s.parts=[{id:1,k:'gen',c:[200,40,0],d:20},{id:2,k:'fuel',c:[200,40,30],d:5}];s.nextId=3;return s;};
const near=(a,b,e=1e-6,m='')=>assert.ok(Math.abs(a-b)<=Math.max(1,Math.abs(b))*e,`${m} ${a} != ${b}`);
test('the kinds are empty, crew, hangar and storage; only hangar and storage take priority over parts',()=>{
 assert.deepEqual(Object.keys(C.ZONE_KINDS).sort(),['crew','empty','hangar','storage']);
 assert.equal(C.ZONE_KINDS.empty.name,'空き区画');assert.equal(C.ZONE_KINDS.empty.part,null);
 for(const k of ['hangar','storage'])assert.equal(C.ZONE_KINDS[k].priority,true,k);for(const k of ['crew','empty'])assert.notEqual(C.ZONE_KINDS[k].priority,true,k);
});
test('an undivided design is one empty zone: no living space from the interior, and nothing else either',()=>{
 const s=mk(),S=C.computeStats(s),R=C.zoneReport(s);assert.equal(R.zones.length,1);assert.equal(R.zones[0].kind,'empty');
 assert.equal(S.autoHabitationVolume,0);near(S.zones.total.empty,S.interiorVolume);assert.equal(S.zones.total.crew,0);
 assert.equal(S.cargoCapacity||0,0);assert.equal(S.aviationVolume||0,0);
});
test('a part in an empty or crew zone works and takes its volume out of the zone; in a storage zone it is out of use',()=>{
 for(const kind of ['empty','crew']){const s=mk();const a=C.zoneSplit(s,1,0,150);C.zoneSetKind(s,a.ids[1],kind);const S=C.computeStats(s);
  assert.equal(S.zoneHeld||0,0,kind+': no part is held');}
 const s=mk();const a=C.zoneSplit(s,1,0,150);C.zoneSetKind(s,a.ids[1],'storage');const S=C.computeStats(s);assert.ok(S.zoneHeld>=1,'the reactor in the storage zone is held: '+S.zoneHeld);
 // the crew zone gives way: the same reactor makes the crew zone smaller than the zone's whole room
 const c=mk();const b=C.zoneSplit(c,1,0,150);C.zoneSetKind(c,b.ids[1],'crew');const e=mk();const d=C.zoneSplit(e,1,0,150);C.zoneSetKind(e,d.ids[1],'crew');e.parts=[];
 const SC=C.computeStats(c),SE=C.computeStats(e);assert.ok(SC.zones.total.crew<SE.zones.total.crew,'the parts take space from the crew zone: '+SC.zones.total.crew+' < '+SE.zones.total.crew);
});
test('living quarters in an empty zone are living space',()=>{
 const a=mk(),b=mk();b.parts.push({id:3,k:'habitat',c:[60,40,0],d:30,room:[30,30,30]});b.nextId=4;
 const A=C.computeStats(a),B=C.computeStats(b);assert.equal(A.autoHabitationVolume,0);assert.ok(B.zones.total.crew>27000*.9&&B.zones.total.crew<27000*1.1,'the quarters: '+B.zones.total.crew);
 near(Object.values(B.zones.total).reduce((x,y)=>x+y,0),B.interiorVolume,1e-6,'the kinds add up to the interior');
});
test('a saved heat zone loads as an empty zone; a saved undivided crew design stays crew',()=>{
 const s=mk();s.zones={version:1,nextId:4,root:{id:1,axis:0,at:150,a:{id:2,kind:'heat'},b:{id:3,kind:'storage'}}};
 const t=C.deserialize(JSON.parse(JSON.stringify(C.serialize(s))));assert.equal(t.zones.root.a.kind,'empty');assert.equal(t.zones.root.b.kind,'storage');
 const u=mk();u.zones={version:1,nextId:2,root:{id:1,kind:'heat'}};const v=C.deserialize(JSON.parse(JSON.stringify(C.serialize(u))));assert.equal(v.zones,undefined,'one heat zone is the undivided empty design');
 const w=mk();w.zones={version:1,nextId:2,root:{id:1,kind:'crew'}};const x=C.deserialize(JSON.parse(JSON.stringify(C.serialize(w))));assert.equal(x.zones.root.kind,'crew');
 assert.equal(C.zoneSetKind(mk(),1,'heat').ok,false,'no heat zone can be made');
});
test('the heat converter is a part in the list again; only the cargo hold repeats a zone',()=>{
 assert.notEqual(C.PARTS.hdis.catalogHidden,true);assert.notEqual(C.PARTS.hdis.retired,true);assert.deepEqual([...C.ZONE_ONLY_PARTS],['cargo']);
 const s=mk();s.parts.push({id:3,k:'hdis',c:[60,40,0],d:30,room:[30,30,30],autoFit:false});s.nextId=4;
 assert.ok(C.computeStats(s).heat.disCap>C.computeStats(mk()).heat.disCap,'the converter converts heat');
});
// Physics review (2026-12-06): empty and crew zones add no density beyond the hull material, so how the interior is split into them does not change the mass.
test('an undivided design, two empty zones and one crew zone weigh the same',()=>{
 const a=mk(),b=mk();C.zoneSplit(b,1,0,150);const c=mk();c.zones={version:1,nextId:2,root:{id:1,kind:'crew'}};const d=mk();const r=C.zoneSplit(d,1,0,150);C.zoneSetKind(d,r.ids[1],'crew');
 const m=C.computeStats(a).mass;for(const [s,name] of [[b,'two empty'],[c,'crew'],[d,'empty and crew']])near(C.computeStats(s).mass,m,1e-9,name);
});
// 2026-12-06 (user「ダメージモデル上は各区画に必要乗員数が乗る形」, then「乗員区画にも乗員を置く」): in battle every part carries the crew it needs,
// whatever the living space; a crew zone is a compartment of its own (quarters) where a hit kills crew off duty. A ship with no crew zone fights
// with its full crew and has no quarters to lose; with one it has quarters modules.
test('in battle the needed crew is aboard with or without a crew zone; only a crew zone gives quarters compartments',()=>{
 const unit=crew=>{const s=mk();if(crew)s.zones={version:1,nextId:2,root:{id:1,kind:'crew'}};const S=C.computeStats(s),P=JSON.parse(JSON.stringify(C.fleetProfile(S,'z',s)));delete P.grid;delete P.energyModel;
  const u=C.fleetUnit('z','z',P,0);u.order={...u.order,type:'hold',fire:false};const b=C.fleetBattle([u],true);C.fleetTick(b,.25,{collide:false});return {u,S,P};};
 const a=unit(false),c=unit(true);
 assert.ok(a.S.crew>0&&a.S.crewCapacity===0,'no living space, crew needed '+a.S.crew);
 assert.equal(a.P.crewMax,a.S.crew,'the needed crew is aboard');assert.ok(!a.u.out,'it fights: '+a.u.out);assert.ok(Math.abs(a.u.crew-a.S.crew)<1e-9);
 assert.equal(a.P.modules.filter(m=>m.k==='quarters').length,0,'no crew zone, no quarters');assert.ok(c.P.modules.some(m=>m.k==='quarters'),'a crew zone is a quarters compartment');
 assert.equal(c.P.crewMax,c.S.crew);assert.ok(!c.u.out);
 assert.equal(a.S.warnings.find(w=>w.code==='habitation')?.lv,'warn','the living-space warning no longer says the ship cannot fight');
});
