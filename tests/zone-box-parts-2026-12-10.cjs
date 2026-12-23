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

test('the hangar and storage zones are box parts in the list, with no mass, price or crew of their own',()=>{
 /* 2026-12-16 #135 (review item; user spec「区画を「甲板」単位で管理する」「区画整理が格納と貯蔵だけになってないのか」) expectation changed: the crew and heat zone boxes are gone with their kinds (the crew and the converters are given out over the decks) */
 assert.deepEqual(JSON.parse(JSON.stringify(Object.entries(C.ZONE_BOX_PARTS))),[['zoneHangar','hangar'],['zoneStorage','storage'],['zoneCharge','charge']]/* 2026-12-19 #156 expectation changed (review item; user「貯蔵庫や格納庫と同じような区画に充電区画を追加」): the charging zone box joins the zone boxes *//* 2026-12-16 #117 expectation changed (user「区画の種類に戻す」: the heat converter zone is a zone kind again and the converter part leaves the list): the heat converter zone box; */ /* 2026-12-10 (expectation changed) the empty-zone box is withdrawn, user「空き区画の箱はいらない。機能的に必要ないはずだ」 */);
 for(const [k,kind] of Object.entries(C.ZONE_BOX_PARTS)){const d=C.PARTS[k];
  assert.equal(d.name,C.ZONE_KINDS[kind].name+'（箱）');assert.equal(d.shape,'cube');assert.equal(d.group,'support','offered with the interior parts');assert.ok(!d.catalogHidden);
  assert.equal(d.dens,0);assert.equal(d.cost,0);assert.equal(d.crew,0);assert.deepEqual(d.col,C.ZONE_KINDS[kind].color,'drawn in its zone colour');
  assert.equal(d.placement.space,'interior');assert.deepEqual([...d.placement.allowedModes],['direct']);
  assert.equal(C.zoneBoxKind({k}),kind);assert.equal(C.structureZoneFill({k,c:[0,0,0]}),kind);assert.equal(C.structureZoneFill({k,c:[0,0,0],surfaceUnplaced:true}),null,'unplaced: no zone');}
 assert.equal(C.zoneBoxKind({k:'command'}),null);
});

test('a zone box is one zone of its kind over its box, wins over the partition there, and is saved',()=>{
 const whole={version:1,nextId:2,root:{id:1,kind:'empty'}};
 /* #135 fixture changed: a storage box (was a crew box); it stands on deck boundaries already (40–60 m from the hull's floor at 0), so the snap leaves it as it is */
 const plain=design([hull()],whole),d=design([hull(),zbox(2,'zoneStorage',[60,50,0],[40,30,20])],whole);
 const z=zoneOf(d,2);assert.ok(z,'its own zone');assert.equal(z.kind,'storage');near(z.volume,40*30*20,1e-6*24000,'its exact volume');
 const total=r=>C.zoneReport(r).total;near(total(plain).empty-total(d).empty,z.gridVolume,1e-6*total(plain).empty,'the partition loses exactly the cells it took');
 const again=C.deserialize({...JSON.parse(C.publicJSON(d)),format:'starship-yard',v:3}),p=again.parts.find(q=>q.id===2);assert.equal(p.k,'zoneStorage');assert.deepEqual(p.room,[40,30,20],'saved and loaded again');
 const S0=C.computeStats(plain),S1=C.computeStats(d);assert.ok(S1.cargoCapacity>S0.cargoCapacity,`it holds cargo: ${S0.cargoCapacity} → ${S1.cargoCapacity}`)/* #135: was 'it houses crew' */;
 /* #135 expectation changed (review item): 'an empty → crew zone changes no mass' held for the crew kind only; a storage zone changes the mass on main too (777,397.66 → 768,986.87 for this fixture on bb25dbd2 and here alike), and so does the price (1,642,730 → 1,644,402 on both), so both checks are gone with the crew box */near(S1.hullArea,S0.hullArea,1e-9*S0.hullArea,'nor the skin');
});

test('only its cells inside the ship count, and the zone box takes no room: parts in it follow the zone rules',()=>{
 const half=design([hull(),zbox(2,'zoneStorage',[200,50,0],[40,20,20])]);/* half of it stands out past the hull's end at x = 200 */
 near(zoneOf(half,2).volume,20*20*20,.06*8000,'the half inside');
 const tank={id:3,k:'shield',c:[60,50,0],d:8};const d=design([hull(),zbox(2,'zoneStorage',[60,50,0],[40,30,20]),tank])/* #135: a storage box (was crew) */;const box=d.parts.find(p=>p.id===2);
 assert.equal(C.allOccupied(d).some(p=>p.id===2),false,'not among the occupied parts');assert.equal(C.conflicts(d,box).length,0,'it conflicts with nothing');
 assert.equal(C.computeStats(d).zoneHeld,C.computeStats(design([hull(),{...tank},{id:2,k:'struct',form:'box',yaw:0,pitch:0,roll:0,c:[60,50,0],s:[40,30,20],zoneFill:'storage'}])).zoneHeld,'a part in it is held as in a storage-filled structure');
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
 j.parts.push({id,k:'zoneStorage',c:[112.8,82,-37.6],d:30,room:[30,20,20]},{id:id+1,k:'zoneStorage',c:[115.2,51.4,43],d:30,room:[30,20,20]})/* #135: the first box was a crew box */;
 const s=C.deserialize({...j,format:'starship-yard',v:3}),S0=C.computeStats(s0),S=C.computeStats(s);
 assert.equal(S0.warnings.filter(w=>w.lv==='bad').length,0,'the design has no error');
 assert.equal(S.warnings.filter(w=>w.lv==='bad').length,0,'none with the boxes (the drive-machinery check had counted them as parts: browser check 2026-12-10)');
 assert.ok(S.cargoCapacity>S0.cargoCapacity,'they hold cargo')/* #135: 'they house crew' is gone with the crew box */;
 near(S.hullArea,S0.hullArea,1e-9*S0.hullArea,'no skin');near(S.power,S0.power,1e-9*S0.power,'no part is put out of use: the power is the same');
});

test('a zone box thinner than a grid cell that stands out past the hull counts only its part inside, once (physics review 2026-12-10)',()=>{
 /* 200 m long, 2 m wide: half of it stands out past the hull's end at x = 200, past the measuring grid; the thin path had taken the out-of-grid share off twice (2000 m³) */
 const d=design([hull(),zbox(2,'zoneStorage',[200,50,0],[200,2,20])]);near(zoneOf(d,2).volume,100*2*20,.02*4000,'the half inside');
 near(C.computeStats(d).cargoCapacity/.8,zoneOf(d,2).volume,1e-6*4000,'and holds that much');
});

test('storage and hangar zone boxes count as a structure filled with that zone (physics review 2026-12-10)',()=>{
 for(const [k,kind] of [['zoneStorage','storage'],['zoneHangar','hangar']]){/* #135: the crew box is gone */
  const A=C.computeStats(design([hull(),zbox(2,k,[60,50,0],[40,30,20])])),B=C.computeStats(design([hull(),{id:2,k:'struct',form:'box',yaw:0,pitch:0,roll:0,c:[60,50,0],s:[40,30,20],zoneFill:kind}]));
  for(const f of ['cargoCapacity','crewCapacity','crew'])assert.equal(A[f],B[f],`${k}: ${f}`);
  for(const z of ['storage','hangar'])near(A.zones.total[z],B.zones.total[z],1e-6*24000,`${k}: the ${z} zone volume`);
 }
});

test('the empty-zone box is withdrawn: not in the list, and a saved one is dropped on load with a notice (user 2026-12-10)',()=>{
 assert.equal(C.PARTS.zoneEmpty,undefined,'not in the list');assert.equal(C.zoneBoxKind({k:'zoneEmpty'}),null);
 const d=design([hull()]),j=JSON.parse(JSON.stringify(C.serialize(d)));j.parts.push({id:2,k:'zoneEmpty',c:[60,50,0],d:40,room:[40,30,20]});
 const again=C.deserialize(j);assert.equal(again.parts.some(p=>p.k==='zoneEmpty'),false,'dropped');assert.equal(again.retiredZoneBoxes,1,'counted for the notice');
 near(C.zoneReport(again).total.empty,C.zoneReport(d).total.empty,1e-9,'the zones as without it');
});

test('a pasted clipboard drops the withdrawn empty-zone box and counts it for the paste notice (regression review 2026-12-10)',()=>{
 /* #135 fixture changed: the kept box is a storage box (a crew box is withdrawn now too, and dropped and counted as the empty one is) */
 const clip={parts:[{id:5,k:'zoneEmpty',c:[0,0,0],d:10,room:[10,10,10]},{id:6,k:'zoneStorage',c:[20,0,0],d:10,room:[10,10,10]},{id:7,k:'zoneCrew',c:[40,0,0],d:10,room:[10,10,10]}],fits:[],links:[]};
 const m=C.migrateUnknownParts(C.migrateRetiredZoneBoxes(clip));
 assert.equal(m.parts.length,1);assert.equal(m.parts[0].k,'zoneStorage','the storage box is kept as it is');assert.equal(m._consolidated.zoneCrew,1,'the crew box is dropped and counted');assert.equal(m._consolidated.zoneEmpty,1);assert.equal(m._consolidated.unknown,undefined,'not turned into a stand-in');
 assert.equal(C.migrateRetiredZoneBoxes({parts:[clip.parts[1]]}).parts.length,1,'a clipboard without one is left as it is');
});
// 2026-12-23 #196: the room alone (the decks' free room, the picture of the zones) was kept under a key without the box's place and size, so a box moved or resized in the open design stood on
// the decks at its old place until the design was opened again. Every kind of box, moved and made larger, against a copy opened afresh.
test('a zone box that is moved or resized in the open design is measured where it stands now, as in a copy opened afresh',()=>{
 for(const k of ['zoneHangar','zoneStorage','zoneCharge']){
  const s=C.newShip({...C.HULLS.block,L:60,W:24,H:20},'Boxes','corvette');s.zoning='decks';s.zoningVersion=1;
  s.parts.push({id:s.nextId++,k:'gen',c:[10,10,0],d:4},{id:s.nextId++,k,c:[30,6,0],d:Math.cbrt(12*8*4),room:[12,8,4]});C.syncCompartments(s);C.snapDeckParts(s);
  const q=s.parts.find(p=>p.k===k),fresh=()=>C.deserialize({...JSON.parse(C.publicJSON(s)),format:'starship-yard',v:3}),room=x=>C.computeStats(x).deckPlan.usableM3,zone=x=>{const z=C.zoneReport(x,true).zones.find(z=>z.structure===q.id);return [z.volume,...z.centre];};
  const check=what=>{const now=[room(s),...zone(s)],opened=[room(fresh()),...zone(fresh())];now.forEach((v,i)=>near(v,opened[i],1e-9*Math.max(1,Math.abs(v)),k+' '+what+' '+i));return now;};
  const a=check('as laid');q.c=[45,q.c[1],0];const b=check('moved');near(b[2]-a[2],15,1.5,k+' its centre moved with it');q.room=[24,16,q.room[2]];q.d=Math.cbrt(24*16*q.room[2]);const c=check('made larger');near(c[1]/b[1],4,.05,k+' its room');assert.ok(c[0]<b[0]-500,k+' takes more of the deck: '+b[0]+' then '+c[0]);}
});
