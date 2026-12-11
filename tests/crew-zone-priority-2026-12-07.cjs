'use strict';
/* 2026-12-07 (user「乗員区画は貯蔵区画らと同様、重ねは拒否する形にして。空き区画に個別配置のパーツを置ける。」): the crew zone takes priority over
   parts as the storage and hangar zones do. A part placed in it is out of use (the zone-held warning) and the zone keeps its room, so the crew it
   houses does not shrink by the part. Parts go into empty zones. Gun base rooms may still reach into the zone. A living-quarters part is an
   ordinary part (it houses nobody since the same day), so it too is held in a crew zone. The picture draws the crew zone with storage and hangar.
   This reverses the 2026-12-06 answer 「乗員区画はパーツよりも優先度を低くして」. */
const test=require('node:test'),assert=require('node:assert/strict'),path=require('path'),fs=require('fs'),vm=require('vm');
const root=path.resolve(process.env.KS_TEST_ROOT||path.join(__dirname,'..')),{C}=require(path.join(root,'scripts/update-ship-examples.cjs')).loadRuntime(root);
const mk=parts=>{const s=C.newShip({L:300,W:120,H:80,sec:'rect',plan:'rect'},'Crew zone priority');s.parts=parts.map((p,i)=>({id:i+1,...p}));s.nextId=parts.length+1;const z=C.zoneSplit(s,1,0,150);C.zoneSetKind(s,z.ids[1],'crew');return {s,crewId:z.ids[1],emptyId:z.ids[0]};};
const gen={k:'gen',c:[200,40,0],d:20},tank={k:'fuel',c:[200,40,30],d:5};
test('a part in the crew zone is out of use; the same part in the empty zone works',()=>{
 const inCrew=mk([gen,tank]),S=C.computeStats(inCrew.s);assert.ok(S.zoneHeld>=1,'held: '+S.zoneHeld);assert.equal(S.info[1].overlap,true,'the reactor is out of use');
 const w=S.warnings.find(x=>x.code==='zone-held');assert.ok(w,'the warning');assert.match(w.text,/^乗員区画・貯蔵区画・格納区画に入り込んでいる部品が \d+ 個あります。.*空き区画へ移してください。$/);
 const inEmpty=mk([{...gen,c:[60,40,0]},{...tank,c:[60,40,30]}]),E=C.computeStats(inEmpty.s);assert.equal(E.zoneHeld||0,0);assert.equal(E.info[1].overlap,false,'in the empty zone it works');
 assert.ok(!E.warnings.some(x=>x.code==='zone-held'));
});
test('the crew zone keeps its room: the crew it houses does not shrink by a part placed in it',()=>{
 const bare=mk([]),full=mk([gen,tank]),vol=o=>C.zoneReport(o.s).zones.find(z=>z.id===o.crewId).volume;
 assert.ok(Math.abs(vol(full)-vol(bare))<=1e-9*vol(bare),`${vol(full)} vs ${vol(bare)}`);
 const A=C.computeStats(bare.s),B=C.computeStats(full.s);assert.ok(A.crewCapacity>0);/* 2026-12-11 #111: the people a crew zone houses now depend on how many of them are officers (single rooms, 90 m³) — the
  parts bring officers — so the room is compared by its living volume, not by the head count (was crewCapacity equal) */assert.ok(Math.abs(B.habitableVolume-A.habitableVolume)<=1e-9*A.habitableVolume,'the same crew room');
 assert.ok(Math.abs(B.zones.total.crew-A.zones.total.crew)<=1e-9*A.zones.total.crew);
});
test('a crew zone over the whole interior: the parts in it do not lower the crew it houses (physics review 2026-12-07)',()=>{
 /* The first version counted the living space as the free interior times the crew zone's share of it, clamped to 1: with the crew zone over
    everything, the room it took back from the parts was lost and the crew fell by the parts (51,337 → 51,237 here; the user's dn 88,815 → 68,698). */
 const whole=parts=>{const s=C.newShip({L:300,W:120,H:80,sec:'rect',plan:'rect'},'Whole crew');s.parts=parts.map((p,i)=>({id:i+1,...p}));s.nextId=parts.length+1;s.zones={version:1,nextId:2,root:{id:1,kind:'crew'}};return s;};
 const a=whole([]),b=whole([gen,tank]),A=C.computeStats(a),B=C.computeStats(b),bm=C.zoneMeasure(b);
 assert.ok(B.zoneHeld>=1&&bm.keptVolume>0);assert.ok(Math.abs(bm.keptByKind.crew-bm.keptVolume)<1e-6,'the crew zone took the room back');
 assert.ok(Math.abs(B.zones.total.crew-A.zones.total.crew)<=1e-9*A.zones.total.crew);assert.ok(Math.abs(B.autoHabitationVolume-B.zones.total.crew)<=1e-9*B.zones.total.crew,'living space = the crew zone');
 assert.equal(B.habitableVolume,A.habitableVolume)/* 2026-12-11 #111: by living volume, the head count depends on the officers (was crewCapacity) */;assert.ok(B.autoHabitationVolume>B.interiorVolume,'more than the free interior: the parts\' room is the crew zone\'s');
});
test('what may stand in a crew zone: gun base rooms; living quarters are held as any part',()=>{
 assert.equal(C.zoneYields({id:-400007,k:'capacitor',turretRoom:true,c:[200,40,0],d:6},'crew'),false,'a gun base room may reach in');
 assert.equal(C.zoneYields({id:5,k:'gen',c:[200,40,0],d:20},'crew'),true);assert.equal(C.zoneYields({id:6,k:'habitat',c:[200,40,0],d:20},'crew'),true,'living quarters too');
 const q=mk([{k:'habitat',c:[200,40,0],d:30,room:[30,30,30]}]),S=C.computeStats(q.s);const B=C.computeStats(mk([]).s);assert.ok(S.zoneHeld>=1,'held');assert.equal(S.crewCapacity,B.crewCapacity,'it houses nobody and takes no room from the zone');assert.equal(S.autoHabitationVolume,B.autoHabitationVolume);
});
test('the picture draws the crew zone with storage and hangar; the empty zone is not drawn',()=>{
 const cx=vm.createContext({console});for(const f of ['data/reference.js','data/imperial2.js','data/fleet.js','js/core.js','js/gfx.js'])vm.runInContext(fs.readFileSync(path.join(root,f),'utf8'),cx,{filename:f});
 const {C:Cv,G}=vm.runInContext('({C:Core,G:Gfx})',cx),s=Cv.newShip({L:300,W:120,H:80,sec:'rect',plan:'rect'},'pic');s.parts=[];s.nextId=1;const z=Cv.zoneSplit(s,1,0,150);Cv.zoneSetKind(s,z.ids[1],'crew');
 const g=G.meshZones(Cv.zoneSolids(s),Cv.ZONE_KINDS,null);assert.ok(g.other.ni>0,'the crew zone');assert.equal(g.crew.ni,0);assert.equal(g.pick.ni,0,'the empty zone is not drawn');
});
test('the warning and the notes read in English',()=>{
 const en=fs.readFileSync(path.join(root,'js/lang-en.js'),'utf8');
 assert.ok(en.includes('"乗員区画・貯蔵区画・格納区画に入り込んでいる部品が {0} 個あります。区画が優先され、その部品は働きません。空き区画へ移してください。": "{0} part(s) stand inside a crew, storage or hangar zone.'));
 const app=fs.readFileSync(path.join(root,'js/app.js'),'utf8');for(const jp of ['部品は空き区画に置きます。乗員区画・格納区画・貯蔵区画は区画が優先で'])assert.ok(app.includes(jp),'app: '+jp);
 assert.ok(/"部品は空き区画に置きます。乗員区画・格納区画・貯蔵区画は区画が優先で[^"]*": "Parts go into empty zones\. Crew, hangar and storage zones have priority/.test(en),'en: the zone list note');
});
