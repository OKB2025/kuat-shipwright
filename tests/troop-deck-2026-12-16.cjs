'use strict';
/* 2026-12-16 #116 (user「兵員室は運用甲板に統合してランプ搭載してる場合兵員や車両を降ろせる形に」): the troop cabin is retired into the operations deck.
   A deck the designer sets to seat troops (troopSeats) carries one soldier per TROOP_SEAT_M3 of its volume inside the hull, as the cabin did; a saved cabin
   is read as such a deck (and the save is told it was converted: troopBays); a vessel that puts its troops down itself does so only by a flap door on such a deck. */
const test=require('node:test'),assert=require('node:assert/strict'),path=require('path');
const root=path.resolve(process.env.KS_TEST_ROOT||path.join(__dirname,'..')),{C}=require(path.join(root,'scripts/update-ship-examples.cjs')).loadRuntime(root);
const craft=()=>{const s=C.newShip({L:20,W:6,H:4,plan:'wedge',sec:'warship'},'Lander');C.ensurePrimaryHull?.(s);return s;};
const codes=S=>S.warnings.map(w=>w.code);

test('the troop cabin is gone from the catalogue; placing one makes an operations deck that seats troops',()=>{
 assert.equal(C.PARTS.troopbay,undefined);
 const s=craft();C.placePart(s,'troopbay',[12,2,0],3);const p=s.parts.find(q=>q.k==='hangar');
 assert.ok(p,'a deck');assert.equal(p.troopSeats,true);assert.equal(C.isTroopDeck(p),true);
 const S=C.computeStats(s);assert.equal(S.seatTroops,Math.floor(C.partVolume(p)/C.TROOP_SEAT_M3+1e-9));assert.ok(S.seatTroops>0);
 assert.equal(S.cls.role,'シャトル','a craft with troop seats is a shuttle, as with the cabin');
});

test('a saved troop cabin is read as a troop deck, once, and keeps its place and size',()=>{
 const s=craft();C.placePart(s,'hangar',[12,2,0],3);const o=C.serialize(s),id=s.parts.find(q=>q.k==='hangar').id;
 o.parts=o.parts.map(q=>q.id===id?{id,k:'troopbay',c:[12,2,0],d:3}:q);
 const b=C.deserialize(JSON.parse(JSON.stringify(o))),p=b.parts.find(q=>q.id===id);
 assert.equal(p.k,'hangar');assert.equal(p.troopSeats,true);assert.equal(p.airRole,'mixed');assert.equal(p.label,'運用甲板（旧兵員室）');assert.deepEqual(p.c,[12,2,0]);assert.equal(p.d,3);
 assert.equal(b.troopBays,1,'the load is told a cabin was converted');
 const again=C.deserialize(JSON.parse(JSON.stringify(C.serialize(b))));assert.equal(again.troopBays,undefined,'a saved conversion is not reported again');assert.equal(again.parts.find(q=>q.id===id).troopSeats,true);
 const named={...o,parts:o.parts.map(q=>q.id===id?{...q,label:'後部兵員室'}:q)};assert.equal(C.deserialize(named).parts.find(q=>q.id===id).label,'後部兵員室','a name of the designer\'s own is kept');
});

test('a deck seats troops only when set to; turning it off takes the seats away and is saved',()=>{
 const s=craft();C.placePart(s,'hangar',[12,2,0],3);const p=s.parts.find(q=>q.k==='hangar');
 assert.equal(C.computeStats(s).seatTroops,0,'an ordinary deck seats none');
 p.troopSeats=true;const on=C.computeStats(s).seatTroops;assert.ok(on>0);
 const r=C.deserialize(JSON.parse(JSON.stringify(C.serialize(s))));assert.equal(C.computeStats(r).seatTroops,on);
 delete p.troopSeats;assert.equal(C.computeStats(s).seatTroops,0);assert.equal(C.deserialize(C.serialize(s)).parts.find(q=>q.k==='hangar').troopSeats,undefined);
});

test('troops go down by a ramp: a craft whose troop deck has no flap door is told so; a flap door on that deck clears it',()=>{
 const s=C.newShip({L:40,W:20,H:20,assembly:true},'Ramp');s.parts=[{id:1,k:'struct',form:'box',yaw:0,pitch:0,roll:0,c:[0,0,0],s:[30,12,10]}];s.fits=[];s.hatches=[];s.nextId=2;
 C.placePart(s,'hangar',[0,1,3],6,{room:[12,6,4],troopSeats:true},false)/* its starboard face on the hull's side */;const p=s.parts.find(q=>q.k==='hangar');assert.equal(p.troopSeats,true);
 let S=C.computeStats(s);assert.ok(S.craft,'a craft');assert.ok(S.seatTroops>0);assert.equal(S.troopRamp,false);assert.ok(codes(S).includes('troop-ramp'));
 assert.ok(C.setAviationSurfaceMode(s,p,'stbd','open'));S=C.computeStats(s);const h=s.hatches.find(x=>x.bay===p.id);assert.ok(h,'an opening');
 h.motion='slide';h.door='lr';S=C.computeStats(s);assert.equal(S.troopRamp,false,'a sideways door is no ramp');assert.ok(codes(S).includes('troop-ramp'));
 h.door='flap';S=C.computeStats(s);assert.equal(S.troopRamp,true);assert.ok(!codes(S).includes('troop-ramp'));
 delete p.troopSeats;S=C.computeStats(s);assert.equal(S.troopRamp,false,'the flap belongs to a deck that seats no troops');assert.ok(!codes(S).includes('troop-ramp'),'no troops, no warning');
});

test('a deck that only seats troops needs no hangar zone; a deck for craft still does',()=>{
 const s=craft();C.placePart(s,'troopbay',[12,2,0],3);assert.ok(!codes(C.computeStats(s)).includes('deck-storage'));
 delete s.parts.find(q=>q.k==='hangar').troopSeats;assert.ok(codes(C.computeStats(s)).includes('deck-storage'));
});

test('a troop deck is for troops only: no craft stand ready on it, it asks no deck crew and is no aviation volume (physics review 2026-12-16)',()=>{
 const mk=troops=>{const s=C.newShip({L:400,W:200,H:200,assembly:true},'T');s.parts=[{id:1,k:'struct',form:'box',yaw:0,pitch:0,roll:0,c:[0,0,0],s:[300,80,40]}];s.fits=[];s.hatches=[];s.nextId=2;
  C.placePart(s,'hangar',[0,0,25],30,{room:[60,30,12],...(troops?{troopSeats:true}:{})},false);const p=s.parts.find(q=>q.k==='hangar');C.computeStats(s);C.setAviationSurfaceMode(s,p,'stbd','open');C.computeStats(s);const h=s.hatches[0];h.motion='slide';h.door='flap';return {s,p,S:C.computeStats(s)};};
 const craftDeck=mk(false),troopDeck=mk(true);
 assert.ok(craftDeck.S.deckCount>0&&craftDeck.S.cls.hangarFrac>0,'the same room as a craft deck counts');
 assert.equal(troopDeck.S.deckCount,0);assert.equal(troopDeck.S.cls.hangarFrac,0);assert.equal(troopDeck.S.deckFloorArea,0);
 assert.ok(troopDeck.S.seatTroops>0&&troopDeck.S.troopRamp===true);
 assert.ok(troopDeck.S.crewBase<craftDeck.S.crewBase,'no deck crew for the troop deck');
 // physics review round 2: a troop deck is no hangar, so it raises no 'hangar not reached by a hatch' warning, no launch opening and no aviation volume.
 const txt=S=>S.warnings.map(w=>String(w.text));
 assert.ok(!txt(troopDeck.S).some(t=>t.includes('ハッチに通じていない')),'a troop deck is no unreached hangar');
 assert.equal(troopDeck.S.Vhang,0);assert.equal(troopDeck.S.aviationVolume,0);assert.equal(troopDeck.S.launch||0,0,'its flap door is no launch opening');
 assert.ok(craftDeck.S.Vhang>0&&craftDeck.S.aviationVolume>0&&craftDeck.S.launch>0,'the craft deck keeps its hangar volume and opening');
 const lone=C.newShip({L:400,W:200,H:200,assembly:true},'T');lone.parts=[{id:1,k:'struct',form:'box',yaw:0,pitch:0,roll:0,c:[0,0,0],s:[300,80,40]}];lone.fits=[];lone.hatches=[];lone.nextId=2;
 C.placePart(lone,'hangar',[0,0,25],30,{room:[60,30,12],troopSeats:true},false);assert.ok(!txt(C.computeStats(lone)).some(t=>t.includes('ハッチに通じていない')),'even without any hatch');
 // physics review round 3: a craft hangar right behind the troop deck is not reached through the troop deck's ramp (the hatch probe stops at troop decks).
 const behind=mk(true);C.placePart(behind.s,'hangar',[0,0,13],30,{room:[60,30,12]},false);const kh=behind.s.parts.filter(q=>q.k==='hangar').find(q=>q!==behind.p);const SB=C.computeStats(behind.s);
 assert.equal(SB.info[kh.id].acc,false,'the craft hangar behind the ramp has no hatch of its own');assert.equal(SB.Vacc,0);assert.equal(SB.launch||0,0);assert.equal(SB.cls.hangarFrac,0);
 assert.ok(txt(SB).some(t=>t.includes('ハッチに通じていない')),'so that craft hangar is reported as unreached');assert.equal(SB.troopRamp,true);
 const before=troopDeck.S.seatTroops;delete troopDeck.s.hatches[0].door;assert.equal(C.computeStats(troopDeck.s).seatTroops,before,'the opening does not change the seats');
});
