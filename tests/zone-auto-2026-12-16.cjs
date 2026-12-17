'use strict';
/* 2026-12-16 #117 (docs/zone-auto-2026-12-16.md; user「指揮、システムの区画を割り振りそれ以外の区画の適宜な場所に乗員区画(士官及び下士官兵や食堂、娯楽施設など)と
   熱エネルギー変換装置の区画が必要数配置される(足りない場合は警告が入る)」, answers「ボタンで実際に配置」「区画の種類に戻す」「1人あたりの容積に加算」「役割の近くに置く」):
   the heat converter zone is a zone kind again (its room works as the converter part), mess 1.5 m³ and recreation 1.0 m³ a head are added to the
   crew volume, and autoPlaceZones places the missing crew and heat converter zone boxes in the free room of the empty zones. */
/* 2026-12-16 #135 (review item; docs/deck-management-2026-12-16.md, user spec「区画を「甲板」単位で管理する（熱変換・乗員は甲板への自動割り当て、
   格納・貯蔵・運用は複数甲板を跨ぐ区画）」「何故乗員区画などが残ってるのか」): this file's #117 rules are superseded the same day. The heat converter
   zone kind and box are gone again, and autoPlaceZones with them: the converter rooms and the crew's quarters are given out automatically over each
   deck's free floor (tests/deck-management-2026-12-16.cjs). The mess and recreation share a head stays. The tests below that checked the #117 heat zone
   and the auto-place button now check what replaced them; each says what it was. */
const path=require('node:path'),assert=require('node:assert/strict'),{test}=require('node:test');
const root=path.resolve(process.env.KS_TEST_ROOT||path.join(__dirname,'..')),{C}=require(path.join(root,'scripts/update-ship-examples.cjs')).loadRuntime(root);
const mk=extra=>{const s=C.newShip({L:300,W:120,H:80,sec:'rect',plan:'rect'},'Zone auto fixture');s.parts=[{id:1,k:'gen',c:[60,40,0],d:14},{id:2,k:'command',c:[250,40,0],d:10},{id:3,k:'engine',c:[15,40,0],d:12,dir:[-1,0,0]},{id:4,k:'fuel',c:[100,40,30],d:8},...(extra||[])];s.nextId=10;return s;};
const dist=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1],a[2]-b[2]);

test('the heat converter zone is gone again; a saved converter part keeps working, and only a craft without decks lists it',()=>{
 /* #135 expectation changed (was: the heat zone is a zone kind again, a saved heat zone stays heat, zoneHeat is a box part) */
 assert.equal(C.ZONE_KINDS.heat,undefined);assert.equal(C.normalizeZones({version:1,nextId:2,root:{id:1,kind:'heat'}}),null,'a saved heat zone reads as empty');
 assert.equal(C.ZONE_BOX_PARTS.zoneHeat,undefined);assert.ok(C.ZONE_ONLY_PARTS.includes('hdis'),'listed as a part for a craft without decks (js/app.js partOffered)');
 const s=mk([{id:5,k:'hdis',c:[150,40,0],d:10}]);assert.ok(C.dissipatorCap(s.parts[4])>0,'a saved converter part still converts');
});

test('the decks\' converter rooms convert heat as the converter part does',()=>{
 /* #135 expectation changed (was: a heat zone converts heat). The rooms come from the stored target the editor settles (ship.deckHeatM3). */
 const bare=mk(),A=C.computeStats(bare),z=mk();C.settleDeckHeat(z);assert.ok(z.deckHeatM3>0,'a converter target');const B=C.computeStats(z);
 assert.ok(C.zoneRooms(z).some(r=>r.k==='hdis'&&r.id>=C.DECK_ROOM_BASE),'converter rooms on the decks');
 assert.ok(!(A.dissipatorRatedPower>0),'no converter before the target is settled');assert.ok(B.dissipatorRatedPower>0,'the rooms are rated as converters');
 assert.ok(B.heat.presets.reactor.out>A.heat.presets.reactor.out,'and convert heat');
});

test('each head adds mess 1.5 m³ and recreation 1.0 m³',()=>{
 assert.equal(C.CREW_AMENITY.messM3,1.5);assert.equal(C.CREW_AMENITY.recreationM3,1);
 assert.equal(C.personVolume(),45+2.5);assert.equal(C.officerVolume(),90+2.5);
 const h=C.crewHousing(92.5*2+47.5*3,2,3);assert.equal(h.officersHoused,2);assert.equal(h.ratingsHoused,3);
});

test('the auto-place button is gone: the decks give out the crew and the converters',()=>{
 /* #135 expectation changed (was two tests: auto-place puts officers near the command, converters near the heat sources and ratings beside the officers;
    auto-place warns when the free room is short). The placement rules live on in the decks' allocation (tests/deck-management-2026-12-16.cjs). */
 assert.equal(C.autoPlaceZones,undefined);assert.equal(C.zoneAutoNeeds,undefined);
 const s=mk();C.settleDeckHeat(s);const S=C.computeStats(s);assert.ok(S.crew>0&&S.crewCapacity>=S.crew,'the crew are housed');assert.ok(S.deckPlan.heatM3>0&&!(S.deckPlan.heatShortM3>0),'the converters fit');
 assert.ok(!S.warnings.some(w=>w.code==='deck-heat'||w.code==='habitation'),'no shortage');
});
