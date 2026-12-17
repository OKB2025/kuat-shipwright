'use strict';
/* 2026-12-07 (user「乗員区画は貯蔵区画らと同様、重ねは拒否する形にして。空き区画に個別配置のパーツを置ける。」): the crew zone takes priority over
   parts as the storage and hangar zones do. A part placed in it is out of use (the zone-held warning) and the zone keeps its room, so the crew it
   houses does not shrink by the part. Parts go into empty zones. Gun base rooms may still reach into the zone. A living-quarters part is an
   ordinary part (it houses nobody since the same day), so it too is held in a crew zone. The picture draws the crew zone with storage and hangar.
   This reverses the 2026-12-06 answer 「乗員区画はパーツよりも優先度を低くして」.

   2026-12-16 #135 (review item; user spec「区画を「甲板」単位で管理する（熱変換・乗員は甲板への自動割り当て…）」「区画整理が格納と貯蔵だけになってないのか」,
   docs/deck-management-2026-12-16.md): the crew zone is gone — the crew live in quarters the decks give out over their free floor, which never hold a
   part out of use. The priority rule this file was written for stays for the storage and hangar zones, so the tests below check it with a storage
   zone where they used a crew zone, and one test checks that a saved whole-crew design now holds no part. Every changed expectation says so. */
const test=require('node:test'),assert=require('node:assert/strict'),path=require('path'),fs=require('fs'),vm=require('vm');
const root=path.resolve(process.env.KS_TEST_ROOT||path.join(__dirname,'..')),{C}=require(path.join(root,'scripts/update-ship-examples.cjs')).loadRuntime(root);
const mk=parts=>{const s=C.newShip({L:300,W:120,H:80,sec:'rect',plan:'rect'},'Zone priority');s.parts=parts.map((p,i)=>({id:i+1,...p}));s.nextId=parts.length+1;const z=C.zoneSplit(s,1,0,150);C.zoneSetKind(s,z.ids[1],'storage')/* #135 was 'crew' */;return {s,zoneId:z.ids[1],emptyId:z.ids[0]};};
const gen={k:'gen',c:[200,40,0],d:20},tank={k:'fuel',c:[200,40,30],d:5};
test('a part in a storage zone is out of use; the same part in the empty zone works',()=>{
 const inZone=mk([gen,tank]),S=C.computeStats(inZone.s);assert.ok(S.zoneHeld>=1,'held: '+S.zoneHeld);assert.equal(S.info[1].overlap,true,'the reactor is out of use');
 const w=S.warnings.find(x=>x.code==='zone-held');assert.ok(w,'the warning');assert.match(w.text,/^貯蔵区画・格納区画に入り込んでいる部品が \d+ 個あります。.*空き区画へ移してください。$/)/* #135 expectation changed: no crew zone in the list (was 乗員区画・貯蔵区画・格納区画) */;
 const inEmpty=mk([{...gen,c:[60,40,0]},{...tank,c:[60,40,30]}]),E=C.computeStats(inEmpty.s);assert.equal(E.zoneHeld||0,0);assert.equal(E.info[1].overlap,false,'in the empty zone it works');
 assert.ok(!E.warnings.some(x=>x.code==='zone-held'));
});
test('the storage zone keeps its room: what it carries does not shrink by a part placed in it',()=>{
 /* #135 expectation changed: the storage zone's volume and cargo (was the crew zone's volume and living space) */
 const bare=mk([]),full=mk([gen,tank]),vol=o=>C.zoneReport(o.s).zones.find(z=>z.id===o.zoneId).volume;
 assert.ok(Math.abs(vol(full)-vol(bare))<=1e-9*vol(bare),`${vol(full)} vs ${vol(bare)}`);
 const A=C.computeStats(bare.s),B=C.computeStats(full.s);assert.ok(A.cargoCapacity>0);assert.ok(Math.abs(B.cargoCapacity-A.cargoCapacity)<=1e-9*A.cargoCapacity,'the same hold');
 assert.ok(Math.abs(B.zones.total.storage-A.zones.total.storage)<=1e-9*A.zones.total.storage);
});
test('a saved whole-crew design holds no part: the decks house its crew',()=>{
 /* #135 expectation changed (was: 'a crew zone over the whole interior: the parts in it do not lower the crew it houses', physics review 2026-12-07). The
    retired crew kind reads as an empty zone, so the parts work and the crew are housed on the decks. */
 const whole=parts=>{const s=C.newShip({L:300,W:120,H:80,sec:'rect',plan:'rect'},'Whole crew');s.parts=parts.map((p,i)=>({id:i+1,...p}));s.nextId=parts.length+1;s.zones={version:1,nextId:2,root:{id:1,kind:'crew'}};return s;};
 const b=whole([gen,tank]),B=C.computeStats(b);
 assert.equal(B.zoneHeld||0,0,'no part held');assert.equal(B.info[1].overlap,false,'the reactor works');assert.equal(JSON.stringify(C.zoneReport(b).zones.map(z=>z.kind)),'["empty"]');
 assert.ok(B.crew>0&&B.crewCapacity>=B.crew,'the decks house the crew');
 const back=C.deserialize({...JSON.parse(C.publicJSON(b)),format:'starship-yard',v:3});assert.equal(back.zones,undefined,'the save drops the crew zone');
});
test('what may stand in a storage zone: gun base rooms; living quarters are held as any part',()=>{
 /* #135 expectation changed: checked for the storage kind (was crew); the habitat part no longer compares crew capacities (it houses nobody either way) */
 assert.equal(C.zoneYields({id:-400007,k:'capacitor',turretRoom:true,c:[200,40,0],d:6},'storage'),false,'a gun base room may reach in');
 assert.equal(C.zoneYields({id:5,k:'gen',c:[200,40,0],d:20},'storage'),true);assert.equal(C.zoneYields({id:6,k:'habitat',c:[200,40,0],d:20},'storage'),true,'living quarters too');
 const q=mk([{k:'habitat',c:[200,40,0],d:30,room:[30,30,30]}]),S=C.computeStats(q.s);const B=C.computeStats(mk([]).s);assert.ok(S.zoneHeld>=1,'held');assert.ok(Math.abs(S.cargoCapacity-B.cargoCapacity)<=1e-9*B.cargoCapacity,'it takes no room from the zone');
});
test('the picture draws the storage zone; the empty zone is not drawn',()=>{
 /* #135 expectation changed: a storage zone (was the crew zone drawn with storage and hangar) */
 const cx=vm.createContext({console});for(const f of ['data/reference.js','data/imperial2.js','data/fleet.js','js/core.js','js/gfx.js'])vm.runInContext(fs.readFileSync(path.join(root,f),'utf8'),cx,{filename:f});
 const {C:Cv,G}=vm.runInContext('({C:Core,G:Gfx})',cx),s=Cv.newShip({L:300,W:120,H:80,sec:'rect',plan:'rect'},'pic');s.parts=[];s.nextId=1;const z=Cv.zoneSplit(s,1,0,150);Cv.zoneSetKind(s,z.ids[1],'storage');
 const g=G.meshZones(Cv.zoneSolids(s),Cv.ZONE_KINDS,null);assert.ok(g.other.ni>0,'the storage zone');assert.equal(g.crew.ni,0);assert.equal(g.pick.ni,0,'the empty zone is not drawn');
});
test('the warning and the notes read in English',()=>{
 /* #135 expectation changed: the texts no longer name a crew zone */
 const en=fs.readFileSync(path.join(root,'js/lang-en.js'),'utf8');
 assert.ok(en.includes('"貯蔵区画・格納区画に入り込んでいる部品が {0} 個あります。区画が優先され、その部品は働きません。空き区画へ移してください。": "{0} part(s) stand inside a storage or hangar zone.'));
 const app=fs.readFileSync(path.join(root,'js/app.js'),'utf8');for(const jp of ['部品は空き区画に置きます。格納区画・貯蔵区画は区画が優先で'])assert.ok(app.includes(jp),'app: '+jp);
 assert.ok(/"部品は空き区画に置きます。格納区画・貯蔵区画は区画が優先で[^"]*": "Parts go into empty zones\. Hangar and storage zones have priority/.test(en),'en: the zone list note');
});
