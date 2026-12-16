'use strict';
/* 2026-12-10 #105 (user「後各設定区画と同じパーツ区画も追加」; answer「区画割の各種類を箱の部品にも」: the crew, hangar, storage and empty zones can
   also be placed from the list as box parts, like the control-systems zone; what they hold follows the zone rules).
   A zone box is one zone of its kind over the inside of the ship it covers, exactly as a structure filled with that kind
   (structureZoneFill); the box itself has no mass, price, crew or room, and is no battle module.
   Run: node --test tests/zone-box-parts-2026-12-10.cjs */
const path=require('node:path'),assert=require('node:assert/strict'),{test}=require('node:test');
const root=path.resolve(process.env.KS_TEST_ROOT||path.join(__dirname,'..')),{C}=require(path.join(root,'scripts/update-ship-examples.cjs')).loadRuntime(root);
const near=(a,b,tol,msg)=>assert.ok(Math.abs(a-b)<=tol,`${msg||''} ${a} vs ${b}`);
const hull=(id=1)=>({id,k:'struct',form:'box',yaw:0,pitch:0,roll:0,c:[100,50,0],s:[200,100,60]});
const zbox=(id,k,c,room,extra={})=>({id,k,c,d:Math.max(...room),room,...extra});
const design=(parts,zones)=>{const s=C.newShip({L:400,W:200,H:200,assembly:true},'Zone boxes');s.parts=parts;s.fits=[];s.hatches=[];s.links=[];s.groups=[];s.nextId=Math.max(...parts.map(p=>p.id))+1;if(zones)s.zones=zones;return C.deserialize({...JSON.parse(C.publicJSON(s)),format:'starship-yard',v:3});};
const zoneOf=(d,host)=>C.zoneReport(d).zones.find(z=>z.structure===host);

test('the four zone kinds are box parts in the list, with no mass, price or crew of their own',()=>{
 assert.deepEqual(Object.entries(C.ZONE_BOX_PARTS),[['zoneCrew','crew'],['zoneHangar','hangar'],['zoneStorage','storage'],['zoneHeat','heat']]/* 2026-12-16 #117 expectation changed (user「区画の種類に戻す」: the heat converter zone is a zone kind again and the converter part leaves the list): the heat converter zone box; */ /* 2026-12-10 (expectation changed) the empty-zone box is withdrawn, user「空き区画の箱はいらない。機能的に必要ないはずだ」 */);
 for(const [k,kind] of Object.entries(C.ZONE_BOX_PARTS)){const d=C.PARTS[k];
  assert.equal(d.name,C.ZONE_KINDS[kind].name+'（箱）');assert.equal(d.shape,'cube');assert.equal(d.group,'support','offered with the interior parts');assert.ok(!d.catalogHidden);
  assert.equal(d.dens,0);assert.equal(d.cost,0);assert.equal(d.crew,0);assert.deepEqual(d.col,C.ZONE_KINDS[kind].color,'drawn in its zone colour');
  assert.equal(d.placement.space,'interior');assert.deepEqual([...d.placement.allowedModes],['direct']);
  assert.equal(C.zoneBoxKind({k}),kind);assert.equal(C.structureZoneFill({k,c:[0,0,0]}),kind);assert.equal(C.structureZoneFill({k,c:[0,0,0],surfaceUnplaced:true}),null,'unplaced: no zone');}
 assert.equal(C.zoneBoxKind({k:'command'}),null);
});

test('a zone box is one zone of its kind over its box, wins over the partition there, and is saved',()=>{
 const whole={version:1,nextId:2,root:{id:1,kind:'empty'}};
 const plain=design([hull()],whole),d=design([hull(),zbox(2,'zoneCrew',[60,50,0],[40,30,20])],whole);
 const z=zoneOf(d,2);assert.ok(z,'its own zone');assert.equal(z.kind,'crew');near(z.volume,40*30*20,1e-6*24000,'its exact volume');
 const total=r=>C.zoneReport(r).total;near(total(plain).empty-total(d).empty,z.gridVolume,1e-6*total(plain).empty,'the partition loses exactly the cells it took');
 const again=C.deserialize({...JSON.parse(C.publicJSON(d)),format:'starship-yard',v:3}),p=again.parts.find(q=>q.id===2);assert.equal(p.k,'zoneCrew');assert.deepEqual(p.room,[40,30,20],'saved and loaded again');
 const S0=C.computeStats(plain),S1=C.computeStats(d);assert.ok(S1.crewCapacity>S0.crewCapacity,`it houses crew: ${S0.crewCapacity} → ${S1.crewCapacity}`);
 near(S1.mass,S0.mass,1e-9*S0.mass,'an empty → crew zone changes no mass');assert.equal(S1.cost,S0.cost,'nor the price');near(S1.hullArea,S0.hullArea,1e-9*S0.hullArea,'nor the skin');
});

test('only its cells inside the ship count, and the zone box takes no room: parts in it follow the zone rules',()=>{
 const half=design([hull(),zbox(2,'zoneStorage',[200,50,0],[40,20,20])]);/* half of it stands out past the hull's end at x = 200 */
 near(zoneOf(half,2).volume,20*20*20,.06*8000,'the half inside');
 const tank={id:3,k:'shield',c:[60,50,0],d:8};const d=design([hull(),zbox(2,'zoneCrew',[60,50,0],[40,30,20]),tank]);const box=d.parts.find(p=>p.id===2);
 assert.equal(C.allOccupied(d).some(p=>p.id===2),false,'not among the occupied parts');assert.equal(C.conflicts(d,box).length,0,'it conflicts with nothing');
 assert.equal(C.computeStats(d).zoneHeld,C.computeStats(design([hull(),{...tank},{id:2,k:'struct',form:'box',yaw:0,pitch:0,roll:0,c:[60,50,0],s:[40,30,20],zoneFill:'crew'}])).zoneHeld,'a part in it is held as in a crew-filled structure');
 const P=C.fleetProfile(C.computeStats(d),'t',d);assert.equal(P.modules.some(m=>m.part===2),false,'no battle module of its own');
});

test('a storage zone box keeps its contents through a save',()=>{
 const d=design([hull(),zbox(2,'zoneStorage',[60,50,0],[40,30,20])]),id=50000000+2;
 assert.ok(C.storageZoneIds(d).has(id),'a storage zone');
 assert.equal(C.zoneSetContents(d,id,{gas:.25}).ok,true);const again=C.deserialize({...JSON.parse(C.publicJSON(d)),format:'starship-yard',v:3});
 assert.equal(C.zoneContents(again,id).gas,.25,'kept');
});

test('the 12-10 Dreadnought: zone boxes across its drive machinery raise no interference error and change no figure but the zones',()=>{
 const D=require('./helpers/user-dreadnought.cjs'),s0=D.ship(C),j=JSON.parse(C.publicJSON(s0)),id=Math.max(...j.parts.map(p=>p.id))+1;
 j.parts.push({id,k:'zoneCrew',c:[112.8,82,-37.6],d:30,room:[30,20,20]},{id:id+1,k:'zoneStorage',c:[115.2,51.4,43],d:30,room:[30,20,20]});
 const s=C.deserialize({...j,format:'starship-yard',v:3}),S0=C.computeStats(s0),S=C.computeStats(s);
 assert.equal(S0.warnings.filter(w=>w.lv==='bad').length,0,'the design has no error');
 assert.equal(S.warnings.filter(w=>w.lv==='bad').length,0,'none with the boxes (the drive-machinery check had counted them as parts: browser check 2026-12-10)');
 assert.ok(S.crewCapacity>S0.crewCapacity&&S.cargoCapacity>S0.cargoCapacity,'they house crew and hold cargo');
 near(S.hullArea,S0.hullArea,1e-9*S0.hullArea,'no skin');near(S.power,S0.power,1e-9*S0.power,'no part is put out of use: the power is the same');
});

test('a zone box thinner than a grid cell that stands out past the hull counts only its part inside, once (physics review 2026-12-10)',()=>{
 /* 200 m long, 2 m wide: half of it stands out past the hull's end at x = 200, past the measuring grid; the thin path had taken the out-of-grid share off twice (2000 m³) */
 const d=design([hull(),zbox(2,'zoneStorage',[200,50,0],[200,2,20])]);near(zoneOf(d,2).volume,100*2*20,.02*4000,'the half inside');
 near(C.computeStats(d).cargoCapacity/.8,zoneOf(d,2).volume,1e-6*4000,'and holds that much');
});

test('storage and hangar zone boxes count as a structure filled with that zone (physics review 2026-12-10)',()=>{
 for(const [k,kind] of [['zoneStorage','storage'],['zoneHangar','hangar'],['zoneCrew','crew']]){
  const A=C.computeStats(design([hull(),zbox(2,k,[60,50,0],[40,30,20])])),B=C.computeStats(design([hull(),{id:2,k:'struct',form:'box',yaw:0,pitch:0,roll:0,c:[60,50,0],s:[40,30,20],zoneFill:kind}]));
  for(const f of ['cargoCapacity','crewCapacity','crew'])assert.equal(A[f],B[f],`${k}: ${f}`);
  for(const z of ['storage','hangar','crew'])near(A.zones.total[z],B.zones.total[z],1e-6*24000,`${k}: the ${z} zone volume`);
 }
});

test('the empty-zone box is withdrawn: not in the list, and a saved one is dropped on load with a notice (user 2026-12-10)',()=>{
 assert.equal(C.PARTS.zoneEmpty,undefined,'not in the list');assert.equal(C.zoneBoxKind({k:'zoneEmpty'}),null);
 const d=design([hull()]),j=JSON.parse(JSON.stringify(C.serialize(d)));j.parts.push({id:2,k:'zoneEmpty',c:[60,50,0],d:40,room:[40,30,20]});
 const again=C.deserialize(j);assert.equal(again.parts.some(p=>p.k==='zoneEmpty'),false,'dropped');assert.equal(again.retiredZoneBoxes,1,'counted for the notice');
 near(C.zoneReport(again).total.empty,C.zoneReport(d).total.empty,1e-9,'the zones as without it');
});

test('a pasted clipboard drops the withdrawn empty-zone box and counts it for the paste notice (regression review 2026-12-10)',()=>{
 const clip={parts:[{id:5,k:'zoneEmpty',c:[0,0,0],d:10,room:[10,10,10]},{id:6,k:'zoneCrew',c:[20,0,0],d:10,room:[10,10,10]}],fits:[],links:[]};
 const m=C.migrateUnknownParts(C.migrateRetiredZoneBoxes(clip));
 assert.equal(m.parts.length,1);assert.equal(m.parts[0].k,'zoneCrew','the crew box is kept as it is');assert.equal(m._consolidated.zoneEmpty,1);assert.equal(m._consolidated.unknown,undefined,'not turned into a stand-in');
 assert.equal(C.migrateRetiredZoneBoxes({parts:[clip.parts[1]]}).parts.length,1,'a clipboard without one is left as it is');
});
