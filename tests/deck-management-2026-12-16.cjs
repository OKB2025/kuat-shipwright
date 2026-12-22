'use strict';
/* 2026-12-16 #135 (docs/deck-management-2026-12-16.md; user spec「区画を「甲板」単位で管理する（熱変換・乗員は甲板への自動割り当て、
   格納・貯蔵・運用は複数甲板を跨ぐ区画）」, answers 甲板の間隔「4 m」, 基準面「船体の最下点」, 被害「入れる」,
   小型機「区画化か非区画化が選べる（非区画の場合全部パーツ配置）」).
   The interior stands on decks DECK_PITCH apart from the hull's lowest point, numbered from the top. The heat converters and the crew's quarters are
   given out over each deck's free floor (no zone kind, no box, no button); hangar and storage zones (and their boxes) snap to deck boundaries. */
const path=require('node:path'),assert=require('node:assert/strict'),{test}=require('node:test');
// 2026-12-20 #163 C (user「機種表と航空機の価格表の後始末も進めて」): the built-in fighter types are retired; craft that flew one fly the bundled
// design of the same craft (tests/helpers/bundled-craft.cjs).
const B=require('./helpers/bundled-craft.cjs');
const root=path.resolve(process.env.KS_TEST_ROOT||path.join(__dirname,'..')),{C,R}=require(path.join(root,'scripts/update-ship-examples.cjs')).loadRuntime(root);
const mk=extra=>{const s=C.newShip({L:300,W:120,H:80,sec:'rect',plan:'rect'},'Deck fixture');s.parts=[{id:1,k:'gen',c:[60,40,0],d:18/* 2026-12-21 #170 (fixture changed; user「8 倍」): was 14 m; the heavier hull's built-in attitude control left the converters short of power */},{id:2,k:'command',c:[250,40,0],d:10},{id:3,k:'engine',c:[15,40,0],d:12,dir:[-1,0,0]},{id:4,k:'fuel',c:[100,40,30],d:8},...(extra||[])];s.nextId=10;return s;};
const dist=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1],a[2]-b[2]);

test('only the empty, hangar and storage zones are left to draw (with the structure-only command and control-system zones); the automatic boxes are gone',()=>{
 const kinds=Object.entries(C.ZONE_KINDS).filter(([,v])=>!v.structureOnly).map(([k])=>k).sort();
 assert.deepEqual(kinds,['charge','empty','hangar','storage'])/* 2026-12-19 #156 expectation changed (review item; user「貯蔵庫や格納庫と同じような区画に充電区画を追加」): the charging zone joins the kinds drawn */;
 assert.ok(!C.ZONE_KINDS.crew&&!C.ZONE_KINDS.heat);assert.ok(!C.ZONE_BOX_PARTS.zoneCrew&&!C.ZONE_BOX_PARTS.zoneHeat);
 assert.equal(C.autoPlaceZones,undefined,'the automatic placement button and its Core function are gone');
 assert.ok(!C.STRUCTURE_ZONE_FILLS.includes('crew')&&!C.STRUCTURE_ZONE_FILLS.includes('heat'),'a structure cannot be filled with crew or heat any more');
});

test('decks stand every 4 m from the hull\'s lowest point and are numbered from the top',()=>{
 const s=mk();C.syncCompartments(s);const F=C.deckFrame(s);
 assert.equal(C.DECK_PITCH,4);assert.equal(C.DECK_ROOM_H,3);assert.equal(F.pitch,4);
 assert.ok(Math.abs(F.y0-0)<1e-6,'the reference plane is the hull\'s lowest point');assert.equal(F.n,20);
 assert.equal(C.deckNumber(F,F.n-1),1,'the top deck is deck 1');assert.equal(C.deckNumber(F,0),F.n);
 const R=C.deckReport(s,C.computeStats(s));assert.equal(R.decks.length,20);assert.equal(R.decks[0].number,1);
 // every deck that the hull covers has floor (the decks are sampled one layer each, not by the grid's own layers)
 assert.ok(R.decks.every(d=>d.areaM2>0),'no deck comes out empty where the grid\'s layers are taller than the pitch');
 // the decks' floors × pitch give back the interior's volume (within the grid's resolution)
 const hs=C.zoneSpace(s),cell=hs.cell[0]*hs.cell[1]*hs.cell[2];let inside=0;for(const v of hs.mask)if(v===1)inside++;
 const V=inside*cell,sum=R.decks.reduce((n,d)=>n+d.areaM2*R.pitch,0);assert.ok(Math.abs(sum-V)/V<0.05,`decks ${Math.round(sum)} m³ against the interior ${Math.round(V)} m³`);
});

test('the crew are housed on the decks: officers near the command post, the rest around them; no habitation warning',()=>{
 const s=mk();C.syncCompartments(s);const S=C.computeStats(s);
 assert.ok(S.deckCrew&&S.deckCrew.officers>0&&S.deckCrew.ratings>0);assert.equal(S.deckCrew.shortM3,0);
 assert.ok(S.habitableVolume>0&&S.crewCapacity>=S.crew,'everyone is housed');assert.ok(!S.warnings.some(w=>w.code==='habitation'));
 const P=C.deckCrewAlloc(s,S.deckNeed),mean=ids=>{const c=[0,0,0];for(const id of ids){const q=P.at(id);for(let t=0;t<3;t++)c[t]+=q[t]/ids.length;}return c;};
 const cmd=s.parts.find(p=>p.k==='command').c;
 assert.ok(dist(mean(P.officerCells),cmd)<dist(mean(P.ratingCells),cmd),'the officers are nearer the command post than the ratings');
 assert.ok(Math.abs(P.officersM3-S.deckNeed.officersM3)<1e-6&&Math.abs(P.ratingsM3-S.deckNeed.ratingsM3)<1e-6);
});

test('the heat converters follow the reactor\'s shortfall onto the decks near the heat sources, and convert',()=>{
 const s=mk();C.syncCompartments(s);const A=C.computeStats(s);
 assert.ok(A.heat.presets.reactor.shortfallW>0,'the fixture has no converter at first');assert.ok(!(A.dissipatorRatedPower>0));
 const w=C.deckHeatSettle(s,A);assert.ok(w>0,'the settle asks for converter room');
 const B=C.settleDeckHeat(s,6);assert.ok(s.deckHeatM3>0);assert.ok(B.dissipatorRatedPower>0,'the deck rooms are rated as converters');
 assert.ok(!(B.heat.presets.reactor.shortfallW>0),'and the shortfall is gone');assert.equal(C.deckHeatSettle(s,B),null,'settled');
 const H=C.deckHeatAlloc(s),gen=s.parts.find(p=>p.k==='gen').c,cmd=s.parts.find(p=>p.k==='command').c,P=C.deckCrewAlloc(s,B.deckNeed);
 const c=[0,0,0];for(const id of H.cells){const q=P.at(id);for(let t=0;t<3;t++)c[t]+=q[t]/H.cells.length;}
 assert.ok(dist(c,gen)<dist(c,cmd),'the converters stand near the reactor, not the bridge');
 const rooms=C.deckHeatRooms(s);assert.ok(rooms.length>0&&rooms.every(r=>r.k==='hdis'&&r.deck>=1&&/熱変換室（第 \d+ 甲板・/.test(r.label)));
 assert.ok(!B.warnings.some(w=>w.code==='heat'||w.code==='deck-heat'));
});

test('damage: the deck rooms are modules — a lost converter room lowers the rating, lost quarters kill the crew housed there',()=>{
 const s=mk();C.syncCompartments(s);const S=C.settleDeckHeat(s,6),M=C.fleetModules(s,S);
 const q=M.filter(m=>m.k==='quarters'),h=M.filter(m=>m.k==='dissipator'&&/熱変換室/.test(m.name));
 assert.ok(q.length>0&&q.every(m=>m.deck>=1&&/居住区画（第 \d+ 甲板・/.test(m.name)&&m.size>0));
 assert.ok(h.length>0&&h.every(m=>m.part>=C.DECK_ROOM_BASE));
 const qv=q.reduce((n,m)=>n+m.size,0);assert.ok(Math.abs(qv-S.habitableVolume)/S.habitableVolume<1e-6,'the quarters modules share out the habitable volume');
});

test('hangar and storage boxes and height partitions snap to deck boundaries; the floor\'s metre counts in their room',()=>{
 const s=mk([{id:5,k:'zoneStorage',c:[180,13.5,0],d:20,room:[20,20,7]}]);C.syncCompartments(s);
 const b=s.parts.find(p=>p.id===5);assert.equal(b.deckSpan,2);assert.ok(Number.isInteger(b.deckBase));
 assert.equal(b.room[2],8,'7 m becomes 2 decks of 4 m');const lo=b.c[1]-b.room[2]/2;assert.ok(Math.abs(lo/4-Math.round(lo/4))<1e-9,'its floor is on a deck boundary');
 const t=mk();C.syncCompartments(t);const sp=C.zoneSplit(t,1,1,41.3);assert.ok(sp.ok);C.syncCompartments(t);
 const cut=C.zoneReport(t).cuts[0];assert.ok(Math.abs(cut.at/4-Math.round(cut.at/4))<1e-9,`the height partition stands on a deck boundary (got ${cut.at})`);
});

test('a design is with or without zones by its own choice: without them no decks, no zones, the converter and the hold are parts',()=>{
 assert.deepEqual([...C.ZONINGS],['decks','parts']);
 /* expectation changed 2026-12-22 (user「区画割は小型機かどうかで決めるのではなく区画ありか無しで選べるというだけで小型機専用の設計モードではないはず」): a ship could not drop its decks before */const ship=mk();assert.equal(C.shipZoning(ship),'decks','a new ship starts with decks');ship.zoning='parts';assert.equal(C.shipZoning(ship),'parts','a ship can go without them');
 const craft=C.newShip({L:14,W:10,H:4,sec:'rect',plan:'rect'},'Craft fixture');craft.craft=true;craft.parts=[{id:1,k:'gen',c:[4,2,0],d:1.5},{id:2,k:'engine',c:[1,2,0],d:1,dir:[-1,0,0]}];craft.nextId=5;
 assert.ok(C.isCraft(craft),'the fixture must read as a craft (physics review 2026-12-16: an assert, not a silent return)');
 /* expectation changed 2026-12-22 (user「小型機扱いは無くす」): a new design of a craft's size started without zones before; now every new design starts with them and its designer picks */assert.equal(C.shipZoning(craft),'decks');craft.zoning='parts';
 C.syncCompartments(craft);assert.equal(C.shipZoning(craft),'parts');assert.equal(C.zoneRooms(craft).length,0);assert.equal(C.hasZoneDivision(craft),false);
 const S=C.computeStats(craft);assert.ok(!S.deckCrew,'no deck allocation');assert.equal(C.deckReport(craft,S),null);
 craft.zoning='decks';assert.equal(C.shipZoning(craft),'decks');assert.equal(C.serialize(craft).zoning,'decks');craft.zoning='parts';assert.equal(C.serialize(craft).zoning,'parts');
});

test('save: zoning, the converter target and the deck fields are kept; crew and heat zones are taken out with a notice',()=>{
 const s=mk([{id:5,k:'zoneHangar',c:[180,14,0],d:20,room:[20,20,8]}]);C.syncCompartments(s);C.settleDeckHeat(s,6);
 const back=C.deserialize(JSON.parse(JSON.stringify(C.serialize(s))));assert.ok(Math.abs(back.deckHeatM3-s.deckHeatM3)<1e-6);
 const box=back.parts.find(p=>p.id===5);assert.ok(Number.isInteger(box.deckBase)&&Number.isInteger(box.deckSpan));
 const raw=JSON.parse(JSON.stringify(C.serialize(mk())));const o=raw.ship||raw;
 o.parts.push({id:7,k:'zoneCrew',c:[150,40,0],d:10,room:[10,10,10]},{id:8,k:'zoneHeat',c:[150,20,0],d:10,room:[10,10,10]});
 o.zones={version:1,nextId:4,root:{id:1,axis:0,at:150,a:{id:2,kind:'crew'},b:{id:3,kind:'heat'}}};
 const d=C.deserialize(raw);assert.ok(!d.parts.some(p=>p.k==='zoneCrew'||p.k==='zoneHeat'),'the boxes are dropped');
 assert.ok(d.deckMigration&&d.deckMigration.crewBoxes===1&&d.deckMigration.heatBoxes===1,'and counted for the notice');
 const kinds=[];(function walk(n){if(!n)return;if(n.a){walk(n.a);walk(n.b);}else kinds.push(n.kind);})(d.zones?.root);assert.ok(!kinds.includes('crew')&&!kinds.includes('heat'),'the crew and heat zones become empty zones');
});

test('a change to one part recounts only the decks it touches',()=>{
 const s=mk();C.syncCompartments(s);C.computeStats(s);const D0=C.deckCells(s);assert.equal(D0.recounted,20);
 s.parts.find(p=>p.k==='fuel').c[0]+=6;C.syncCompartments(s);const D1=C.deckCells(s);assert.ok(D1.recounted>0&&D1.recounted<6,`recounted ${D1.recounted} of 20 decks`);
});

test('a craft without decks keeps its stores in its hold parts: shares, mass, endurance and the save',()=>{
 // A zoneless craft has no storage zone, so its placed holds (k 'cargo') are its storage, numbered C.ZONE_STRUCT_BASE + the part id.
 const f=C.newShip({L:20,W:12,H:8},'Fighter');f.zoning='parts';/* fixture 2026-12-22 (user「小型機扱いは無くす」): its designer picks no zones; the size picked it before */f.parts=[{id:1,k:'cockpit',c:[10,3,0],d:1,seats:1,room:[1.1,.7,1.2]},{id:2,k:'gen',c:[16,3,0],d:1},{id:3,k:'cargo',c:[6,3,0],d:2,room:[2,1.5,1.5]}];f.nextId=4;
 assert.equal(C.shipZoning(f),'parts');const id=C.ZONE_STRUCT_BASE+3;assert.deepEqual([...C.storageZoneIds(f)],[id]);
 const T0=C.storeTotals(f);assert.ok(T0.usableM3>0);assert.equal(T0.zones[0].id,id);
 const S0=C.computeStats(f);assert.equal(C.zoneSetContents(f,id,{supply:.5}).ok,true);const S1=C.computeStats(f);
 assert.ok(S1.mass>S0.mass,'the stores weigh');assert.ok(S1.craftSystems.lifeSupportHours>0,'the supplies give an endurance');
 const back=C.deserialize({...JSON.parse(C.publicJSON(f)),format:'starship-yard',v:3});assert.equal(JSON.stringify(back.zoneContents),JSON.stringify({[id]:{supply:.5}}),'saved');
 f.parts=f.parts.filter(p=>p.k!=='cargo');assert.equal(C.storageZoneIds(f).size,0);assert.equal(C.serialize(f).zoneContents,undefined,'a removed hold takes its stores with it');
 f.zoning='decks';f.parts.push({id:3,k:'cargo',c:[6,3,0],d:2,room:[2,1.5,1.5]});assert.equal(C.storageZoneIds(f).has(id),false,'a craft with decks keeps its stores in storage zones');
});

test('the converter room always meets a shortfall (rounded up); only a reduction waits for a margin (physics review 2026-12-16)',()=>{
 const s=mk();C.syncCompartments(s);const B=C.settleDeckHeat(s,6);const T=s.deckHeatM3;assert.ok(T>0&&!(B.heat.presets.reactor.shortfallW>0));
 s.deckHeatM3=T*0.999;const A=C.computeStats(s);assert.ok(A.heat.presets.reactor.shortfallW>0,'0.1 % less room leaves a shortfall');
 const w=C.deckHeatSettle(s,A);assert.ok(w!=null&&w>s.deckHeatM3,`a small shortfall is still met (${w} vs ${s.deckHeatM3})`);
 s.deckHeatM3=T*1.002;assert.equal(C.deckHeatSettle(s,C.computeStats(s)),null,'0.2 % spare room is kept (below max(0.5 m³, 0.5 %))');
 s.deckHeatM3=T*1.5;const r=C.deckHeatSettle(s,C.computeStats(s));assert.ok(r!=null&&r<s.deckHeatM3&&r>=T*0.99,'a large excess is given back');
});

test('a saved craft from before the decks loads as parts with its interior kept and counted for the notice; decks bring it back',()=>{
 const craft=C.newShip({L:30,W:16,H:8,sec:'rect',plan:'rect'},'Old craft');craft.craft=true;craft.zoning='decks';
 craft.parts=[{id:1,k:'gen',c:[22,4,0],d:1.5},{id:2,k:'engine',c:[2,4,0],d:1,dir:[-1,0,0]}];craft.nextId=5;assert.ok(C.isCraft(craft));
 craft.zones={version:1,nextId:4,root:{id:1,axis:0,at:15,a:{id:2,kind:'storage'},b:{id:3,kind:'empty'}}};C.syncCompartments(craft);
 const sid=[...C.storageZoneIds(craft)][0];assert.ok(sid!=null,'the fixture has a storage zone');assert.equal(C.zoneSetContents(craft,sid,{supply:.5}).ok,true);
 const raw=JSON.parse(JSON.stringify(C.serialize(craft)));const o=raw.ship||raw;delete o.zoning;
 const d=C.deserialize(raw);assert.equal(C.shipZoning(d),'parts','a saved craft without a choice has no decks');
 assert.ok(d.deckMigration?.craftParts,'the load counts what stops working');assert.equal(d.deckMigration.craftParts.zones,1);assert.equal(d.deckMigration.craftParts.stores,1);
 assert.ok(d.zoneContents&&d.zoneContents[sid],'the stores are kept while the craft has no decks');C.syncCompartments(d);assert.ok(d.zoneContents[sid],'and survive a recount');
 const r=C.deserialize(JSON.parse(JSON.stringify(C.serialize(d))));assert.equal(C.shipZoning(r),'parts');assert.ok(r.zoneContents&&r.zoneContents[sid],'the kept stores survive a save and reload while the craft has no decks (physics review 2026-12-16)');
 r.zoning='decks';assert.ok(C.storageZoneIds(r).has(sid));assert.equal(JSON.stringify(r.zoneContents[sid]),JSON.stringify({supply:.5}),'and work again once decks are chosen after the reload');
 d.zoning='decks';assert.ok(C.storageZoneIds(d).has(sid),'choosing decks brings the storage zone back');assert.equal(JSON.stringify(d.zoneContents[sid]),JSON.stringify({supply:.5}));
});

test('the planned troops get quarters by the hangars that are the ship\'s troop space, and a fleet loads them; the planned air wing stays a check only',()=>{
 /* 2026-12-16 #135 (user「想定搭載に乗客数を入れてその分の居住区画を格納庫付近に作り艦隊戦でも実際に搭載させる」). Replaces the first cut's test that
    kept the planned troops out of the ship's own figures (physics review: the planned load was a check only). */
 const s=mk([{id:5,k:'hangar',c:[120,20,0],room:[40,30,9]}]);C.syncCompartments(s);C.settleDeckHeat(s,6);const S0=C.computeStats(s);
 s.plannedGround=[{name:'Troops',kind:'troops',count:200}];C.settleDeckHeat(s,6);const S1=C.computeStats(s);
 assert.equal(S1.deckNeed.own.officersM3,S0.deckNeed.own.officersM3,'the crew\'s own room is unchanged');assert.equal(S1.deckNeed.own.ratingsM3,S0.deckNeed.own.ratingsM3);
 assert.ok(S1.deckNeed.troopsM3>0&&S1.deckNeed.own.troopsM3===S1.deckNeed.troopsM3,'the planned troops are built in');
 assert.equal(S1.troopCapacity,S0.troopCapacity+200,'the troop space is theirs: '+S0.troopCapacity+' → '+S1.troopCapacity);assert.equal(S1.ground.troops.embarked,200);
 assert.ok(!S1.warnings.some(w=>w.code==='ground-troops'));
 const P=C.deckCrewAlloc(s,S1.deckNeed),mid=cells=>{const a=[0,0,0];for(const id of cells){const q=P.at(id);for(let t=0;t<3;t++)a[t]+=q[t]/cells.length;}return a;};
 assert.ok(P.troopCells.length>0);assert.ok(dist(mid(P.troopCells),[120,20,0])<dist(mid(P.ratingCells),[120,20,0]),'their quarters lie nearer the hangar than the ratings\'');
 const mods=C.fleetModules(s,S1).filter(m=>m.k==='quarters');assert.ok(mods.some(m=>m.name.startsWith('兵員の居住区画')),'the damage model has their quarters');assert.ok(mods.some(m=>m.name.startsWith('居住区画')));
 const info=R.designInfo(S1,C.fleetProfile(S1,s.name,s));assert.equal(info.troopCap,S1.troopCapacity);
 const rows=R.canonGround(C.designPlannedLoad(s).ground,'empire',R.troopRoom(info,'empire'));
 const men=rows.flatMap(r=>r.battalions).flatMap(b=>b.companies).reduce((n,c)=>n+c.troops,0);assert.equal(men,200,'the fleet loads all 200 by default (none while their room was a check only)');
 // the planned air wing is still a check only: it does not raise the ship's own living room
 s.plannedGround=[];s.plannedAir=[{id:'a',type:B.tie_ln,count:24}];const S2=C.computeStats(s);assert.equal(S2.deckNeed.own.officersM3,S0.deckNeed.own.officersM3);assert.equal(S2.deckNeed.own.ratingsM3,S0.deckNeed.own.ratingsM3);
});

test('physics review round 4: troops a troop deck seats get no deck quarters; the check-only air wing takes no room from the troops; a hit on troop quarters kills troops, not crew',()=>{
 const seated=mk([{id:5,k:'hangar',c:[120,20,0],room:[10,6,6],troopSeats:true}]);C.syncCompartments(seated);seated.plannedGround=[{name:'T',kind:'troops',count:500}];const A=C.settleDeckHeat(seated,6);
 assert.equal(A.seatTroops,300);/* 2026-12-21 #170 (expectation changed; user「いくらでも厚くできるがその分艦内容積が減る」): the hull's plating comes out of every room, so the decks give out that much more */const keep=1-((A.feedVolume||0)+A.armorInteriorVolume)/C.habitationSpace(seated).volume;assert.ok(keep>.9&&keep<1);assert.ok(Math.abs(A.deckCrew.troopsM3*keep-200*C.personVolume())<1,'quarters for the 200 the seats do not take: '+A.deckCrew.troopsM3);assert.equal(A.troopCapacity,500,'seats + quarters, not counted twice');
 const tight=()=>{const s=C.newShip({L:120,W:48,H:32,sec:'rect',plan:'rect'},'Tight');s.parts=[{id:1,k:'gen',c:[24,16,0],d:14},{id:2,k:'command',c:[100,16,0],d:10},{id:3,k:'engine',c:[6,16,0],d:12,dir:[-1,0,0]}];s.nextId=10;C.syncCompartments(s);s.plannedGround=[{name:'T',kind:'troops',count:3000}];return s;};
 const t0=tight(),T0=C.settleDeckHeat(t0,6),t1=tight();t1.plannedAir=[{id:'a',type:B.tie_ln,count:400}];const T1=C.settleDeckHeat(t1,6);
 assert.ok(T0.troopCapacity<3000,'the fixture is short of room');assert.equal(T1.troopCapacity,T0.troopCapacity,'a planned air wing (a check only) does not take the troops\' room');
 const s=mk([{id:5,k:'hangar',c:[120,20,0],room:[40,30,9]}]);C.syncCompartments(s);s.plannedGround=[{name:'T',kind:'troops',count:400}];const S=C.settleDeckHeat(s,6),p=C.fleetProfile(S,s.name,s);
 const tq=p.modules.filter(m=>m.k==='quarters'&&m.troops),cq=p.modules.filter(m=>m.k==='quarters'&&!m.troops);assert.ok(tq.length&&cq.length);
 assert.ok(Math.abs(tq.reduce((n,m)=>n+m.share,0)-1)<1e-9&&Math.abs(cq.reduce((n,m)=>n+m.share,0)-1)<1e-9,'each kind shares among its own');
 const hit=m=>{const k=p.modules.indexOf(m),u={p,mods:p.modules.map(()=>1),secOf:p.modules.map(()=>0),secLost:[],sec:[{s:1,max:1}],fire:[0],ammo:p.modules.map(()=>0),load:0,crew:S.crew,troops:400};C.combatModuleDamage({ev(){},rand:()=>.99},u,k,1e40,null,'blast');return u;};
 const a=hit(tq[0]);assert.equal(a.crew,S.crew,'no crew live in the troop quarters');assert.ok(a.troops<400&&Math.abs(a.troopsSpent-(400-a.troops))<1e-9,'the troops there die and are spent');
 const b=hit(cq[0]);assert.ok(b.crew<S.crew);assert.equal(b.troops,400);
});

test('physics review round 5: a hit on troop quarters spares the troops in seats; the planned check houses the troops first, as the decks and the fleet do',()=>{
 const seated=mk([{id:5,k:'hangar',c:[120,20,0],room:[10,6,6],troopSeats:true}]);C.syncCompartments(seated);seated.plannedGround=[{name:'T',kind:'troops',count:500}];const A=C.settleDeckHeat(seated,6),p=C.fleetProfile(A,seated.name,seated);
 assert.equal(p.troopSeats,300,'the fleet profile carries the seats');const i=p.modules.findIndex(m=>m.k==='quarters'&&m.troops);assert.ok(i>=0);
 const u={p,mods:p.modules.map(()=>1),secOf:p.modules.map(()=>0),secLost:[],sec:[{s:1,max:1}],fire:[0],ammo:p.modules.map(()=>0),load:0,crew:A.crew,troops:500};C.combatModuleDamage({ev(){},rand:()=>.99},u,i,1e40,null,'blast');
 assert.ok(Math.abs((500-u.troops)-200*.3*p.modules[i].share)<1e-9,'only the 200 housed there are at risk: '+(500-u.troops));
 u.troops=250;C.combatModuleDamage({ev(){},rand:()=>.99},u,i,1e40,null,'blast');assert.equal(u.troops,250,'with no more aboard than the seats take, nobody is in the quarters');
 const tight=()=>{const s=C.newShip({L:120,W:48,H:32,sec:'rect',plan:'rect'},'Tight');s.parts=[{id:1,k:'gen',c:[24,16,0],d:14},{id:2,k:'command',c:[100,16,0],d:10},{id:3,k:'engine',c:[6,16,0],d:12,dir:[-1,0,0]}];s.nextId=10;C.syncCompartments(s);s.plannedGround=[{name:'T',kind:'troops',count:3000}];return s;};
 const t0=tight(),T0=C.settleDeckHeat(t0,6),t1=tight();t1.plannedAir=[{id:'a',type:B.tie_ln,count:400}];const T1=C.settleDeckHeat(t1,6);
 for(const T of [T0,T1])assert.equal(T.ground.troops.embarked,T.troopCapacity,'the check embarks what the fleet loads');
 assert.ok(T1.plannedHousing.short>T0.plannedHousing.short,'the air wing that finds no room is the check\'s shortfall');assert.ok(T1.warnings.some(w=>w.code==='planned-housing'));
});

test('a craft keeps its hold stores across decks and back, saved in between; a storage structure takes no stores while the craft has no decks',()=>{
 const f=C.newShip({L:20,W:12,H:8},'Fighter');f.zoning='parts';/* fixture 2026-12-22: as above */f.parts=[{id:1,k:'cockpit',c:[10,3,0],d:1,seats:1,room:[1.1,.7,1.2]},{id:2,k:'gen',c:[16,3,0],d:1},{id:3,k:'cargo',c:[6,3,0],d:2,room:[2,1.5,1.5]}];f.nextId=4;
 assert.ok(C.isCraft(f));const id=C.ZONE_STRUCT_BASE+3;assert.equal(C.zoneSetContents(f,id,{gas:.4}).ok,true);
 f.zoning='decks';C.syncCompartments(f);const r=C.deserialize(JSON.parse(JSON.stringify(C.serialize(f))));assert.equal(C.shipZoning(r),'decks');
 assert.equal(C.storageZoneIds(r).has(id),false,'with decks the hold part is no storage');assert.ok(r.zoneContents&&r.zoneContents[id],'but its stores are kept');
 r.zoning='parts';C.syncCompartments(r);assert.equal(JSON.stringify(r.zoneContents[id]),JSON.stringify({gas:.4}),'and work again without decks');
 const s=C.newShip({L:20,W:12,H:8},'Fighter 2');s.zoning='parts';s.parts=[{id:1,k:'gen',c:[16,3,0],d:1},{id:5,k:'zoneStorage',c:[8,3,0],d:4,room:[4,3,3]}];s.nextId=6;
 if(C.structureZoneFill(s.parts[1])==='storage'){assert.equal(C.shipZoning(s),'parts');assert.equal(C.zoneSetContents(s,C.ZONE_STRUCT_BASE+5,{gas:.5}).ok,false,'an unused storage structure takes no stores');}
});
