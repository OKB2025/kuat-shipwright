'use strict';
/* 2026-12-16 #117 (docs/zone-auto-2026-12-16.md; user「指揮、システムの区画を割り振りそれ以外の区画の適宜な場所に乗員区画(士官及び下士官兵や食堂、娯楽施設など)と
   熱エネルギー変換装置の区画が必要数配置される(足りない場合は警告が入る)」, answers「ボタンで実際に配置」「区画の種類に戻す」「1人あたりの容積に加算」「役割の近くに置く」):
   the heat converter zone is a zone kind again (its room works as the converter part), mess 1.5 m³ and recreation 1.0 m³ a head are added to the
   crew volume, and autoPlaceZones places the missing crew and heat converter zone boxes in the free room of the empty zones. */
const path=require('node:path'),assert=require('node:assert/strict'),{test}=require('node:test');
const root=path.resolve(process.env.KS_TEST_ROOT||path.join(__dirname,'..')),{C}=require(path.join(root,'scripts/update-ship-examples.cjs')).loadRuntime(root);
const mk=extra=>{const s=C.newShip({L:300,W:120,H:80,sec:'rect',plan:'rect'},'Zone auto fixture');s.parts=[{id:1,k:'gen',c:[60,40,0],d:14},{id:2,k:'command',c:[250,40,0],d:10},{id:3,k:'engine',c:[15,40,0],d:12,dir:[-1,0,0]},{id:4,k:'fuel',c:[100,40,30],d:8},...(extra||[])];s.nextId=10;return s;};
const dist=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1],a[2]-b[2]);

test('the heat converter zone is a zone kind again; the part leaves the list, a saved one keeps working',()=>{
 const z=C.ZONE_KINDS.heat;assert.ok(z&&z.part==='hdis'&&z.priority===true&&!z.structureOnly);
 assert.equal(C.normalizeZones({version:1,nextId:2,root:{id:1,kind:'heat'}}).root.kind,'heat','a saved heat zone is no longer turned into an empty zone');
 assert.equal(C.ZONE_BOX_PARTS.zoneHeat,'heat');assert.ok(C.PARTS.zoneHeat);assert.ok(C.ZONE_ONLY_PARTS.includes('hdis'));assert.equal(C.PARTS.hdis.catalogHidden,true);
 const s=mk([{id:5,k:'hdis',c:[150,40,0],d:10}]);assert.ok(C.dissipatorCap(s.parts[4])>0,'a saved converter part still converts');
});

test('a heat zone converts heat as the converter part does',()=>{
 const bare=mk(),A=C.computeStats(bare),z=mk(),sp=C.zoneSplit(z,1,0,150);C.zoneSetKind(z,sp.ids[1],'heat');const B=C.computeStats(z);
 assert.ok(C.zoneRooms(z).some(r=>r.k==='hdis'&&r._zone.volume>0));
 assert.ok(!(A.dissipatorRatedPower>0),'no converter without the zone');assert.ok(B.dissipatorRatedPower>0,'the heat zone is rated as a converter');
 assert.ok(B.heat.presets.reactor.out>A.heat.presets.reactor.out,'and converts heat');
});

test('each head adds mess 1.5 m³ and recreation 1.0 m³',()=>{
 assert.equal(C.CREW_AMENITY.messM3,1.5);assert.equal(C.CREW_AMENITY.recreationM3,1);
 assert.equal(C.personVolume(),45+2.5);assert.equal(C.officerVolume(),90+2.5);
 const h=C.crewHousing(92.5*2+47.5*3,2,3);assert.equal(h.officersHoused,2);assert.equal(h.ratingsHoused,3);
});

test('auto-place: officers near the command, converters near the heat sources, ratings beside the officers; the need is met',()=>{
 const s=mk(),S=C.computeStats(s),need=C.zoneAutoNeeds(s,S);
 assert.ok(need.officersM3>0&&need.ratingsM3>0&&need.heatM3>0,JSON.stringify(need));
 const r=C.autoPlaceZones(s,{S});assert.equal(r.warnings.length,0,r.warnings.join(' / '));
 for(const k of ['officers','ratings','heat'])assert.ok(r.placedM3[k]>=r.need[k+'M3']-1e-6,k+' placed '+r.placedM3[k]+' of '+r.need[k+'M3']);
 const P=id=>s.parts.find(p=>p.id===id),cmd=s.parts.find(p=>p.k==='command').c,src=[s.parts.find(p=>p.k==='gen').c,s.parts.find(p=>p.k==='engine').c];
 for(const id of r.placed.officers)assert.equal(P(id).k,'zoneCrew');for(const id of r.placed.heat)assert.equal(P(id).k,'zoneHeat');
 const o=P(r.placed.officers[0]),h=P(r.placed.heat[0]);
 assert.ok(dist(o.c,cmd)<dist(h.c,cmd),'the officers sit nearer the command than the converters');
 assert.ok(Math.min(...src.map(q=>dist(h.c,q)))<Math.min(...src.map(q=>dist(o.c,q))),'the converters sit nearer the heat sources than the officers');
 // no box reaches into a working part (a priority zone over it would put it out of use)
 const boxes=[...r.placed.officers,...r.placed.ratings,...r.placed.heat].map(id=>C.partAABB(P(id)));
 for(const p of C.allOccupied(s)){const a=C.partAABB(p);for(const b of boxes)assert.ok([0,1,2].some(t=>b[t]>=a[t+3]-1e-6||b[t+3]<=a[t]+1e-6),`box ${b} overlaps part ${p.id}`);}
 assert.equal(C.zoneIntruders(s).size,0);
 const T=C.computeStats(s);assert.equal(T.crewHousing.officerShort,0);assert.equal(T.crewHousing.ratingShort,0);assert.ok(!(T.heat.presets.reactor.addConverterM3>0),'no converter room short');
 // a second press has nothing left to place
 const again=C.autoPlaceZones(s,{S:T});assert.equal(again.count,0);
 // the boxes are ordinary parts: they survive a save
 const back=C.deserialize(JSON.parse(JSON.stringify(C.serialize(s))));assert.equal(back.parts.filter(p=>p.k==='zoneCrew'||p.k==='zoneHeat').length,r.count);
});

test('auto-place warns when the free room is short',()=>{
 const s=mk([{id:6,k:'cargo',c:[150,40,0],room:[400,200,200],autoFit:false}]),S=C.computeStats(s),r=C.autoPlaceZones(s,{S});
 assert.ok(r.warnings.some(w=>/空き区画に乗員区画を置ききれません/.test(w)),r.warnings.join(' / '));
 assert.ok(r.left.officersM3+r.left.ratingsM3>0);
});
