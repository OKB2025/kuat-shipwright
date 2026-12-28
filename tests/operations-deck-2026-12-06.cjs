'use strict';
/* 2026-12-06 (user「航空区画を運用甲板に改名した上でこの機能にする」「ハッチを作れる区画は運用甲板、下面は滑走路のスキンになり外見的に切り抜かれ、上面、左右前後面にシールド、開放のスライド扉有り無しの発艦口を作ることが
   できる。下面のサイズで発艦待機の機体数、ハッチのサイズで発艦可能機体が決まる」): the hangar part is the operations deck; its floor gives how many craft stand ready. */
const test=require('node:test'),assert=require('node:assert/strict'),path=require('path');
const root=path.resolve(__dirname,'..'),{C}=require(path.join(root,'scripts/update-ship-examples.cjs')).loadRuntime(root);
const mk=(room,opt={})=>{const s=C.newShip({L:600,W:200,H:120},'Operations deck');s.parts=[];s.fits=[];s.hatches=[];C.placePart(s,'hangar',[300,0,0],30,{room,...opt},false);return {s,p:s.parts.find(p=>p.k==='hangar')};};
test('the part is named the operations deck; a saved design keeps its kind and its own names',()=>{
 assert.equal(C.PARTS.hangar.name,'運用甲板');const {s,p}=mk([100,60,12]);assert.equal(C.partLabel(p),'運用甲板');
 const back=C.deserialize(JSON.parse(JSON.stringify(C.serialize(s))));assert.equal(back.parts.find(q=>q.k==='hangar').room.join(),'100,60,12');
 p.label='第一格納庫';assert.equal(C.partLabel(p),'第一格納庫','a name the user gave stays');
});
test('the floor is the deck\'s lower face: length by width, and the height over it',()=>{
 const {p}=mk([100,60,12]),f=C.deckFloor(p);assert.ok(Math.abs(f.length-100)<1e-6&&Math.abs(f.width-60)<1e-6&&Math.abs(f.height-12)<1e-6&&Math.abs(f.area-6000)<1e-3,JSON.stringify(f));
 assert.equal(C.deckFloor({k:'cargo'}),null);
});
test('the waiting craft: rows on the floor with the stowing gap, either way round, none when taller than the deck',()=>{
 const {p}=mk([100,60,12]),g=C.STOW_GAP;
 /* 12.5 × 11.4 m craft: along 100 m floor((100+2)/14.5)=7, across 60 m floor(62/13.4)=4 → 28; turned: floor(102/13.4)=7, floor(62/14.5)=4 → 28 */
 assert.equal(C.deckWaiting(p,[12.5,11.4,2.4]),Math.floor((100+g)/(12.5+g))*Math.floor((60+g)/(11.4+g)));assert.equal(C.deckWaiting(p,[12.5,11.4,2.4]),28);
 assert.equal(C.deckWaiting(p,[58,20,5]),Math.max(Math.floor(102/60)*Math.floor(62/22),Math.floor(102/22)*Math.floor(62/60)),'turned round when that stands more');
 assert.equal(C.deckWaiting(p,[12,10,10.5]),0,'10.5 m + the gap is over the 12 m deck');assert.equal(C.deckWaiting(p,[120,70,3]),0,'larger than the floor');
 const big=mk([200,60,12]).p;assert.equal(C.deckWaiting(big,[12.5,11.4,2.4]),Math.max(Math.floor(202/14.5)*Math.floor(62/13.4),Math.floor(202/13.4)*Math.floor(62/14.5)),'a floor twice as long holds about twice as many');assert.equal(C.deckWaiting(big,[12.5,11.4,2.4]),60);
});
test('the design\'s figures carry the decks\' floor area',()=>{const {s}=mk([100,60,12]),S=C.computeStats(s);assert.equal(S.deckCount,1);assert.ok(Math.abs(S.deckFloorArea-6000)<1);});

/* 2026-12-06 (user「しまうのは格納区画だけ、運用甲板は待機だけ」「格納区画と甲板がどれだけ接してるかで格納から待機の速度が変わる」) */
const carrier=(deckX=300)=>{const s=C.newShip({L:600,W:200,H:120},'Deck and hangar zone');s.parts=[];s.fits=[];s.hatches=[];const yb=C.sectionBase(s.hull,deckX).ybot;C.placePart(s,'hangar',[deckX,yb+6,0],30,{room:[100,60,12]},false);
 /* the mouth: the belly is cut out ahead of the deck and the deck's fore face opens into the cut (no opening is made on the lower face) */
 const p=s.parts.find(q=>q.k==='hangar');s.solidCuts.push(C.normalizeSolidCut({id:s.nextId++,shape:'box',c:[deckX+50+30-.5,yb+2,0],s:[60,70,30],rotation:[0,0,0],mirror:false,structures:false}));assert.ok(C.setAviationSurfaceMode(s,p,'fore','ray'),'the fore face opens into the cut');assert.ok(C.zoneSplit(s,1,0,330).ok);assert.ok(C.zoneSetKind(s,2,'hangar').ok);
 /* 2026-12-06 new zone model: the undivided side is an empty zone now, with no living space. The rest of the interior is made a crew
    zone so the carrier keeps the living space it had before (the launch rule is what is tested). The first reason given here, that the
    crew would be 0 and the deck would not launch, no longer holds since the battle crew is the needed crew (physics review). */
 /* 2026-12-16 #135 fixture changed (review item; user spec「区画を「甲板」単位で管理する」): the crew zone is gone — the crew live on the decks' free floor,
    given out automatically — so the rest of the interior stays an empty zone. It was there only for the living space (the launch rule is what is tested);
    the 2026-12-07 split that kept it 55 m short of the deck is gone with it. No expectation changed. */
 return {s,p};};
test('craft are stored in the hangar zones only: the deck itself has no capacity',()=>{
 const {s,p}=carrier();assert.equal(C.hangarCapacity(p),0,'the operations deck stores nothing');const rooms=C.zoneRooms(s).filter(r=>r.k==='hangar');assert.equal(rooms.length,1);assert.ok(C.hangarCapacity(rooms[0])>10);
 const S=C.computeStats(s);assert.ok(Math.abs(S.aviation.rawCapacity-C.hangarCapacity(rooms[0]))<1e-6,'the ship\'s capacity is the zone\'s');
 const bare=C.newShip({L:600,W:200,H:120},'Deck only');bare.parts=[];bare.fits=[];bare.hatches=[];C.placePart(bare,'hangar',[300,C.sectionBase(bare.hull,300).ybot+6,0],30,{room:[100,60,12]},false);assert.equal(C.computeStats(bare).aviation.rawCapacity,0,'a ship with decks and no hangar zone carries nothing');
});
test('the feed from storage to the deck follows the area over which the hangar zone lies against the deck',()=>{
 /* 2026-12-06 expectation changed: the area is read after the figures' pass. The fixture's cut was 30 m wide by mistake (a cut's sizes are length, width, height);
    with the 70 m wide cut really ahead of the deck, the area read on the clipped bounds before the pass (1,800 m²) and after it (1,791 m²) differed by the half metre the cut takes off
    the deck's fore end. Since physics review 4 the faces are the room's own and both are 1,800 m² (see below). */
 const {s,p}=carrier(),S=C.computeStats(s),a=C.deckContact(s,p);
 /* the deck is x 250..350; the zone is x > 330: the deck's last 20 m lies in it — top 20×60 and two sides 20×12 = 1,680 m² (the floor is the ship's skin; the fore face looks into the cut,
    its mouth, and is not counted). Sampled on the interior grid's cells (three 7.1 m bands of the deck's fourteen): 1,800 m² (1,791 on the clipped bounds, before physics review 4).
    2026-12-06 expectation changed (physics review): the range was 1,440–2,760 around a 2,400 m² that counted the fore face, and passed whether that face was counted or not. */
 /* 2026-12-06 expectation changed (physics review 4): the faces are the room's own, not those of its bounds after the hull and the cut have taken their part, so the figure is the
    same before and after the pass: three 7.14 m bands × (60 + 2×12) m = 1,800 m² (it was 1,791 with the half metre the cut takes off the fore end). The bound is now ≤ 1,800. */
 assert.ok(a>1680*.98&&a<=1800+1e-6,'about 1,680 m², not more than the grid\'s 1,800: '+a);assert.ok(Math.abs(S.deckContactArea-a)<1e-6);assert.ok(Math.abs(S.deckFeed-a*C.K.launchOpen)<1e-9,'as through an open mouth of that area');
 const far=carrier(120),b=C.deckContact(far.s,far.p);assert.equal(b,0,'a deck that does not touch the zone gets nothing from it');assert.ok(C.computeStats(far.s).deckFeed===0);
 const deep=carrier(380),c=C.deckContact(deep.s,deep.p);assert.ok(c>a*1.5,'a deck wholly inside the zone touches it over more area: '+c+' against '+a);
 console.log(`# contact straddling ${a.toFixed(0)} m², inside ${c.toFixed(0)} m², feed ${S.deckFeed.toFixed(3)} craft/s`);
});
test('in battle the craft go out from those standing ready, and the deck is filled again at the feed rate',()=>{
 /* the fixture has no reactor: its profile is given no grid, so the hull is not out of action for want of power (the launch rule is what is tested) */const prof=()=>{const P=JSON.parse(JSON.stringify(C.fleetProfile(C.computeStats(carrier().s),'deck',carrier().s)));delete P.grid;delete P.energyModel;return P;};
 const base={slots:40,launch:5,slidingHatches:0},run=(deckReady,deckFeed,T)=>{const u=C.fleetUnit('carrier','deck',{...prof(),...base,deckReady,deckFeed},0);u.order={...u.order,type:'hold',fire:false,launch:true};const b=C.fleetBattle([u],true);for(let t=0;t<T;t+=.25)C.fleetTick(b,.25,{collide:false});return u;};
 const burst=run(8,0,20);assert.ok(Math.abs(burst.launched-8)<1e-6,'no feed: only the 8 standing ready go out: '+burst.launched);
 const fed=run(8,.5,20);assert.ok(fed.launched>8+.5*20*.5&&fed.launched<=8+.5*20+1e-6,'with a feed of 0.5 craft/s more follow: '+fed.launched);
 const wide=run(40,0,20);assert.ok(Math.abs(wide.launched-40)<1e-6,'a floor that holds them all: all 40 at the mouth\'s rate');
 /* physics re-review 2026-12-06: sliding doors close once nothing stands ready and nothing can come up, and stay closed */
 {const u=C.fleetUnit('doors','deck',{...prof(),...base,slidingHatches:1,hatchOpenSeconds:4,hatchCloseSeconds:4,deckReady:8,deckFeed:0},0);u.order={...u.order,type:'hold',fire:false,launch:true};const b=C.fleetBattle([u],true);let peak=0;for(let t=0;t<40;t+=.25){C.fleetTick(b,.25,{collide:false});peak=Math.max(peak,u.hatchOpen);}
  assert.ok(peak>.99,'the doors opened: '+peak);assert.ok(Math.abs(u.launched-8)<1e-6,'the 8 went out: '+u.launched);assert.equal(u.hatchTarget,0);assert.ok(u.hatchOpen<1e-6,'and the doors are shut again: '+u.hatchOpen);}
 /* physics review 3: a deck too low for any craft to stand on (deckReady 0) with a feed never opens its doors */
 {const u=C.fleetUnit('low','deck',{...prof(),...base,slidingHatches:1,hatchOpenSeconds:4,hatchCloseSeconds:4,deckReady:0,deckFeed:.5},0);u.order={...u.order,type:'hold',fire:false,launch:true};const b=C.fleetBattle([u],true);let peak=0;for(let t=0;t<40;t+=.25){C.fleetTick(b,.25,{collide:false});peak=Math.max(peak,u.hatchOpen);}
  assert.equal(peak,0,'the doors stayed shut: '+peak);assert.equal(u.launched,0);}
 const old=C.fleetUnit('old','deck',{...prof(),...base,deckReady:undefined,deckFeed:undefined},0);old.order={...old.order,type:'hold',fire:false,launch:true};const b=C.fleetBattle([old],true);for(let t=0;t<20;t+=.25)C.fleetTick(b,.25,{collide:false});assert.ok(Math.abs(old.launched-40)<1e-6,'a profile without the figures launches as before');
});

test('no new opening on the deck\'s lower face; one an older design has stays and can be taken away',()=>{
 const s=C.newShip({L:600,W:200,H:120},'Belly');s.parts=[];s.fits=[];s.hatches=[];const yb=C.sectionBase(s.hull,300).ybot;C.placePart(s,'hangar',[300,yb+6,0],30,{room:[100,60,12]},false);const p=s.parts.find(q=>q.k==='hangar');
 assert.ok(C.aviationSurfaceContacts(s,p).find(q=>q.face==='bottom').contact,'the fixture\'s deck lies on the belly');assert.equal(C.setAviationSurfaceMode(s,p,'bottom','ray'),null);assert.equal(C.setAviationSurfaceMode(s,p,'bottom','open'),null);assert.equal(s.hatches.length,0);assert.notEqual(p.aviationSurfaces?.bottom,'ray');
 const old=C.openBay(s,p,'bottom','ray');assert.ok(old&&s.hatches.length===1&&C.aviationHatchActive(s,old),'an older design\'s belly mouth still works');
 const back=C.deserialize(JSON.parse(JSON.stringify(C.serialize(s))));assert.equal(back.hatches.filter(h=>h.face==='bottom').length,1,'and survives saving');
 C.setAviationSurfaceMode(s,p,'bottom','none');assert.equal(s.hatches.length,0,'it can be taken away');
});

/* physics and regression reviews 2026-12-06 */
test('the warnings are judged by the design itself (a design carries no wings)',()=>{
 const codes=s=>C.computeStats(s).warnings.map(w=>w.code).filter(c=>/^deck-/.test(c||'')).join();
 assert.equal(codes(mk([100,60,12]).s),'deck-storage','a deck and no hangar zone');
 assert.equal(codes(carrier(120).s),'deck-feed','a mouth, a hangar zone, and no contact');assert.equal(codes(carrier(300).s),'','a deck fed by its zone');
 const none=C.newShip({L:600,W:200,H:120},'No deck');none.parts=[];none.fits=[];none.hatches=[];assert.equal(codes(none),'','no deck, no warning');
});
test('a turned deck\'s floor is its own length by width; whole rows are not cut down by the area',()=>{
 const {p}=mk([240,120,40]);const flat=C.deckFloor(p).area;p.yaw=45/* degrees (physics review 3: the test turned it Math.PI/4 degrees) */;assert.equal(C.deckFloor(p).area,flat);assert.equal(flat,28800);
 /* physics review 3: a tipped deck keeps its own floor and height (its bounds gave 81 m of height at 10° and about 256×256 m at 1° turned 45°) */
 const ten=mk([240,120,40]).p;ten.surfaceNormal=[Math.sin(10*Math.PI/180),Math.cos(10*Math.PI/180),0];assert.ok(Math.abs(C.deckFloor(ten).height-40)<1e-6,'10°: '+C.deckFloor(ten).height);
 const one=mk([240,120,40]).p;one.surfaceNormal=[Math.sin(Math.PI/180),Math.cos(Math.PI/180),0];one.yaw=45;assert.equal(C.deckFloor(one).area,28800);assert.equal(C.deckWaiting(one,[7.24,6.4,8.82]),364);
 assert.equal(C.deckWaiting(mk([22,22,20]).p,[10,10,3]),4,'10×10 m craft with the 2 m gap on 22×22 m: two rows of two');
});
test('living quarters laid against the deck inside the hangar zone are out of use and leave the contact as it was',()=>{
 /* 2026-12-07 expectation changed. It was: quarters laid against the deck inside the hangar zone are not contact with the zone (they stayed
    living space, so their cells were not the zone's; physics review 2026-12-06: zoneAt answered for filled cells too). Since the user's
    「定数は操作要員、乗員数は乗員区画＋座席でそれ以外の場所で乗員はカウントしない」 a living-quarters part houses nobody and gives way to the
    zone as any part does, so the zone keeps its cells and the deck's top under them still counts. */
 const free=carrier(380),a=(C.computeStats(free.s),C.deckContact(free.s,free.p)),full=carrier(380);C.placePart(full.s,'habitat',[380,full.p.c[1]+6+16,0],30,{room:[90,50,28]},false);const q=full.s.parts.find(x=>x.k==='habitat');assert.ok(q);
 const S=C.computeStats(full.s),b=C.deckContact(full.s,full.p);assert.ok(Math.abs(b-a)<1e-6*a,'the top under the quarters still counts: '+b+' against '+a);assert.ok(Math.abs(S.deckContactArea-b)<1e-6);
 assert.ok(C.zoneIntruders(full.s).has(q.id),'the quarters are held by the hangar zone');assert.equal(S.info[q.id].overlap,true);
});
test('a design without an operations deck carries no deck figures in its profile and launches as before',()=>{
 const s=C.newShip({L:600,W:200,H:120},'No deck');s.parts=[];s.fits=[];s.hatches=[];const S=C.computeStats(s),P=C.fleetProfile(S,'none',s);assert.equal(S.deckCount,0);assert.ok(!('deckReady' in P));
 const D=C.fleetProfile(C.computeStats(carrier().s),'deck',carrier().s);assert.ok(Number.isFinite(D.deckReady)&&Number.isFinite(D.deckFeed));
});

/* extra review 2026-12-06 (save compatibility, launch path) */
test('an old-form belly port (parts[].airPorts.bottom) is carried over when the design is read, and survives the next save',()=>{
 const s=C.newShip({L:600,W:200,H:120},'Old form');s.parts=[];s.fits=[];s.hatches=[];const yb=C.sectionBase(s.hull,300).ybot;C.placePart(s,'hangar',[300,yb+6,0],30,{room:[100,60,12]},false);
 const raw=JSON.parse(JSON.stringify(C.serialize(s))),q=raw.parts.find(p=>p.k==='hangar');delete q.aviationSurfaces;q.airPorts={bottom:{mode:'ray',door:false}};
 const back=C.deserialize(raw);assert.equal(back.hatches.filter(h=>h.face==='bottom'&&h.k==='ray').length,1);assert.equal(back.parts.find(p=>p.k==='hangar').aviationSurfaces.bottom,'ray');
 const again=C.deserialize(JSON.parse(JSON.stringify(C.serialize(back))));assert.equal(again.hatches.filter(h=>h.face==='bottom').length,1);
});
test('a hangar zone that lies against a deck with a mouth is connected through it; one that does not is not; each deck\'s own figures are in the design\'s figures',()=>{
 for(const [x,on] of [[300,true],[380,true],[120,false]]){const {s,p}=carrier(x),S=C.computeStats(s),bay=S.aviation.bays.find(b=>b.id>=9e8);assert.ok(bay&&bay.capacity>10);assert.equal(!!bay.connected,on,'deck at '+x);assert.equal(S.deckContactArea>0,on);
  const d=S.decks[p.id];assert.ok(d&&d.open===on/* 2026-12-28 (expectation changed; user「装甲で区切られててどこの格納区画にも繋がってない運用甲板がある」, docs/hangar-links-2026-12-28.md): a deck no hangar zone reaches sends nothing out, whatever mouth it has; was open for every deck with a mouth */&&d.area===6000&&Math.abs(d.contact-S.deckContactArea)<1e-9);}
 /* 58: a hangar zone's volume under a deck changed (see the last tests); 59 (2026-12-06): an undivided design is an empty zone, so crew and life support of unchanged designs change *//* 2026-12-07 expectation changed from equal to 59 to at least 59: J12-a (Q-9, PR #153) raised the version to 60 for its own figures; this
    test asks only that the version was raised for these (as tests/weapon-catalog-migration.cjs and capital-turret-core.cjs do). It was not in
    the full-suite list used for J12-a and Q-20, so its failure there went unseen. */assert.ok(C.FLEET_PROFILE_VERSION>=59,'the profile carries new figures: its version is raised');
});
test('a copy mirrored below the plane gets no belly mouth; an old belly port with a sliding door keeps its door',()=>{
 /* extra review 2026-12-06: vmirrorPart swapped top and bottom, so a deck with a top mouth gave its copy a new belly mouth */
 const {s,p}=mk([100,60,12]);p.aviationSurfaces={top:'ray',bottom:'none'};assert.equal(C.vmirrorPart(p,s).aviationSurfaces.bottom,'none');
 p.aviationSurfaces={top:'none',bottom:'ray'};assert.equal(C.vmirrorPart(p,s).aviationSurfaces.top,'ray','an older belly mouth comes to the copy\'s top');
 const o=C.newShip({L:600,W:200,H:120},'Old door');o.parts=[];o.fits=[];o.hatches=[];const yb=C.sectionBase(o.hull,300).ybot;C.placePart(o,'hangar',[300,yb+6,0],30,{room:[100,60,12]},false);
 const raw=JSON.parse(JSON.stringify(C.serialize(o))),q=raw.parts.find(x=>x.k==='hangar');delete q.aviationSurfaces;q.airPorts={bottom:{mode:'ray',door:true}};
 const back=C.deserialize(raw),h=back.hatches.find(x=>x.face==='bottom');assert.ok(h&&C.isSlidingHatch(back,h),'the door is kept');
 const again=C.deserialize(JSON.parse(JSON.stringify(C.serialize(back))));assert.ok(C.isSlidingHatch(again,again.hatches.find(x=>x.face==='bottom')));
});
test('two rows of the same craft stand in whole rows; different craft share the floor by area',()=>{
 /* physics review 3: the split was judged by the number of rows, so the same craft in two rows lost places. 100×60 m floor, 32×29 m craft with the 2 m gap:
    rows floor(102/34)×floor(62/31)=6; by area floor(6000/(34×31))=5 */
 const {s,p}=carrier(300),w=(n,dims)=>({kind:'craft',dims,deployable:n,count:n,waiting:C.deckWaiting(p,dims)}),ready=wings=>C.deckReady(s,{aviation:{wings},decks:{[p.id]:{contact:0}}}).ready;
 assert.equal(C.deckWaiting(p,[32,29,3]),6);assert.equal(ready([w(6,[32,29,3])]),6,'one row');assert.equal(ready([w(3,[32,29,3]),w(3,[32,29,3])]),6,'the same craft in two rows');assert.equal(ready([w(6,[32,29,3]),w(6,[32,29,3])]),6,'physics review 4: two rows of 6 do not stand 12 on a floor for 6');
 assert.equal(ready([w(3,[32,29,3]),w(3,[32,28,3])]),5,'two kinds share by area: 3, then floor((6000-3×34×31)/(34×30))=2');
});
test('the contact of a deck turned inside a hangar zone is that of its own faces, whichever way it is turned',()=>{
 /* physics review 5 (2026-12-06): a 240×120×40 m deck in the middle of a 3,000×1,500×900 m hull whose one zone is a hangar zone. The top, the two sides and the two ends lie against the
    zone: 28,800 + 2×9,600 + 2×4,800 = 57,600 m² at 0°, 45° and 90° (the sample half a cell under the floor is not in the zone's free room here, so the floor is not counted).
    Measured on the axis-aligned bounds, the turned deck's figure followed the box around it. */
 const at=yaw=>{const s=C.newShip({L:3000,W:1500,H:900},'Turned');s.parts=[];s.fits=[];s.hatches=[];C.placePart(s,'hangar',[1500,0,0],30,{room:[240,120,40]},false);const p=s.parts[0];p.yaw=yaw;assert.ok(C.zoneSetKind(s,1,'hangar').ok);return C.deckContact(s,p);};
 const a=at(0),b=at(45),c=at(90);assert.ok(Math.abs(a-57600)<1e-6,'0°: '+a);assert.ok(Math.abs(b-a)<1e-6,'45°: '+b);assert.ok(Math.abs(c-a)<1e-6,'90°: '+c);
});
test('a deck laid over a hangar zone stays in use and takes its own room from the zone, no more and no less',()=>{
 /* 2026-12-06 (user「格納区画に運用甲板を重ねられるように(重なった分の格納区画は無効)」). Before, the zone lost the interior cells whose centre stood in the deck: a 100×60×12 m deck
    (72,000 m³) in 13 m cells took 41,320 m³. Now the deck's own room is sampled and what stands in the zone's cells is taken off. */
 const zone=(room,yaw=0)=>{const s=C.newShip({L:600,W:200,H:120},'Over a zone');s.parts=[];s.fits=[];s.hatches=[];if(room){C.placePart(s,'hangar',[300,30,0],30,{room},false);s.parts[0].yaw=yaw;}assert.ok(C.zoneSetKind(s,1,'hangar').ok);
  const m=C.zoneMeasure(s),r=m.rooms.find(q=>q.k==='hangar'),S=C.computeStats(s);return {s,m,r,S,v:r._zone.volume};};
 const bare=zone(null),one=zone([100,60,12]),turned=zone([100,60,12],30),big=zone([200,60,24]);
 /* physics review 2026-12-06: a deck wholly inside the zone is taken off exactly (every sample stands in a zone's cell), so the tolerance is rounding only — it was 1% */assert.ok(Math.abs(bare.v-one.v-72000)<1e-3,'the zone gives up the deck\'s 72,000 m³: '+(bare.v-one.v));assert.ok(Math.abs(bare.v-turned.v-72000)<72000*.02,'turned 30°: '+(bare.v-turned.v));
 assert.ok(Math.abs(bare.v-big.v-288000)<288000*.01,'a deck of 288,000 m³: '+(bare.v-big.v));assert.ok(one.S.aviation.capacity<bare.S.aviation.capacity,'the zone stores less');
 const p=one.s.parts[0];assert.equal(one.S.info[p.id].overlap,false,'the deck is not refused');assert.equal(one.m.held.size,0,'and is not out of use');assert.equal(one.S.deckCount,1);
 assert.equal(one.r._zone.contains(p.c),false,'the deck\'s room is not the zone\'s');assert.ok(one.S.decks[p.id].contact>0,'the zone lies against the deck');
 /* in a zone of another kind the deck gives way, as any part does */
 const other=C.newShip({L:600,W:200,H:120},'Storage');other.parts=[];other.fits=[];other.hatches=[];C.placePart(other,'hangar',[300,30,0],30,{room:[100,60,12]},false);assert.ok(C.zoneSetKind(other,1,'storage').ok);/* 2026-12-11 #110: zoneMeasure.held is gone (always empty; nothing read it but tests); the deck in a storage zone is out of use by zoneIntruders */assert.equal(C.zoneIntruders(other).size,1);
});
test('decks over each other take their room from the zone once, and a zone wholly under a deck has finite figures',()=>{
 /* Reviews 2026-12-06 (physics 1, 2; regression 1). */
 const mk=()=>{const s=C.newShip({L:600,W:200,H:120},'Over a zone 2');s.parts=[];s.fits=[];s.hatches=[];return s;},vol=s=>C.zoneMeasure(s).rooms.filter(q=>q.k==='hangar').reduce((n,q)=>n+q._zone.volume,0);
 const bare=mk();assert.ok(C.zoneSetKind(bare,1,'hangar').ok);
 const two=mk();C.placePart(two,'hangar',[300,30,0],30,{room:[100,60,12]},false);C.placePart(two,'hangar',[350,30,0],30,{room:[100,60,12]},false);assert.equal(two.parts.length,2);assert.ok(C.zoneSetKind(two,1,'hangar').ok);
 const took=vol(bare)-vol(two);assert.ok(Math.abs(took-108000)<108000*.03,'two 72,000 m³ decks, half over each other, take their union (108,000 m³): '+took);
 /* a small hangar zone cut out around the middle of a deck: every cell of it is under the deck */
 const s=mk();C.placePart(s,'hangar',[300,30,0],30,{room:[200,120,40]},false);let id=1;
 for(const [axis,at,keep] of [[0,270,1],[0,330,0],[1,20,1],[1,40,0],[2,-30,1],[2,30,0]]){const r=C.zoneSplit(s,id,axis,at);assert.ok(r.ok,'split '+axis+' '+at+': '+r.error);id=r.ids[keep];}
 assert.ok(C.zoneSetKind(s,id,'hangar').ok);const m=C.zoneMeasure(s),row=m.rows.find(r=>r.id===id);
 assert.ok(row.cells>0,'the zone has cells');assert.equal(row.pts.length,0,'all of them under the deck');assert.ok(row.b.every(Number.isFinite),'bounds: '+row.b);assert.ok(row.c.every(Number.isFinite),'centre: '+row.c);assert.ok(row.volume<1,'nothing of it is left: '+row.volume);
 for(const q of m.rooms){assert.ok(q.c.every(Number.isFinite)&&q.room.every(v=>Number.isFinite(v)&&v>=0),'room '+q.id);assert.ok(Number.isFinite(q._zone.area));}
 assert.equal(row.volume,0);const S=C.computeStats(s);assert.ok(Number.isFinite(S.mass),'mass: '+S.mass);assert.ok(Number.isFinite(S.aviation.capacity),'capacity: '+S.aviation.capacity);
});
test('a deck across a partition is taken off the zones that counted its cells, and only a hangar zone gives its room up to a deck',()=>{
 /* Physics re-review 2026-12-06 (fixes 3 and 4). The partition at x=303 runs through the middle of a cell and of the deck. */
 const mk=(kinds,deck=true)=>{const s=C.newShip({L:600,W:200,H:120},'Across');s.parts=[];s.fits=[];s.hatches=[];if(deck)C.placePart(s,'hangar',[300,30,0],30,{room:[100,60,12]},false);const r=C.zoneSplit(s,1,0,303);assert.ok(r.ok,r.error);r.ids.forEach((id,i)=>assert.ok(C.zoneSetKind(s,id,kinds[i]).ok));return {s,ids:r.ids,m:C.zoneMeasure(s)};},
  vol=(x,id)=>x.m.rows.find(r=>r.id===id).volume;
 const bare=mk(['hangar','hangar'],false),both=mk(['hangar','hangar']),took=bare.ids.map((id,i)=>vol(bare,id)-vol(both,both.ids[i]));
 assert.ok(Math.abs(took[0]+took[1]-72000)<1e-3,'the two zones give up the deck\'s 72,000 m³ between them: '+took);assert.ok(took[0]>20000&&took[1]>20000,'each its part: '+took);
 /* physics review 2026-12-06: each zone gives up what the deck takes of the cells counted for it — the cell the partition runs through goes whole to the zone its centre is in, so the
    deck is divided at that cell's edge (not at the partition, 3 m in). The deck runs from x=250 to 350. */
 {const hs=C.habitationSpace(both.s),i=Math.floor((303-hs.b[0])/hs.cell[0]),lo=hs.b[0]+i*hs.cell[0],edge=lo+hs.cell[0]/2<303?lo+hs.cell[0]:lo,layer=hs.cell[0]/4*60*12,rows=both.m.rows,fore=rows.find(r=>r.id===both.ids[0]).c[0]>303?0:1;
  assert.ok(Math.abs(303-edge)>hs.cell[0]/4,'the partition is not at a cell\'s edge: '+edge);assert.ok(Math.abs(took[fore]-(350-edge)*60*12)<=layer+1e-6,'the forward zone gives up the deck from the cell\'s edge ('+edge+') on: '+took[fore]);assert.ok(Math.abs(took[fore]-(350-303)*60*12)>layer,'and not from the partition on');}
 /* storage on one side, hangar on the other: the storage zone keeps its cells and its room (the deck gives way there); the hangar zone gives up what the deck takes of its cells */
 const bare2=mk(['storage','hangar'],false),mixed=mk(['storage','hangar']),p=mixed.s.parts[0];
 assert.ok(Math.abs(vol(bare2,bare2.ids[0])-vol(mixed,mixed.ids[0]))<1e-6,'the storage zone loses nothing');assert.ok(Math.abs(vol(bare2,bare2.ids[1])-vol(mixed,mixed.ids[1])-took[1])<1e-3,'the hangar zone loses what it lost beside a hangar zone');
 /* 2026-12-11 #110: zoneMeasure.held is gone (always empty); a part in a priority zone is out of use by zoneIntruders */assert.equal(C.zoneIntruders(mixed.s).get(p.id),mixed.ids[0],'the deck is out of use: it stands in the storage zone');
 const rows=mixed.m.rows,st=rows.find(r=>r.id===mixed.ids[0]),inSt=[st.c[0]<303?270:330,30,0],inHg=[st.c[0]<303?330:270,30,0],room=id=>mixed.m.rooms.find(q=>q.zone===id);
 assert.equal(room(mixed.ids[0])._zone.contains(inSt),true,'the storage zone\'s room goes on through the deck');assert.equal(room(mixed.ids[1])._zone.contains(inHg),false,'the hangar zone\'s does not');
});
test('a long deck is sampled no wider than the cells: a narrow hangar zone under it gives its room up',()=>{
 /* Physics re-review 2026-12-06 (3): with 24 samples a side at most, a 500 m deck's samples stood 21 m apart and could miss a zone two cells wide. */
 const mk=deck=>{const s=C.newShip({L:600,W:200,H:120},'Long');s.parts=[];s.fits=[];s.hatches=[];if(deck)C.placePart(s,'hangar',[300,30,0],30,{room:[500,60,12]},false);
  let id=1;for(const at of [292,308]){const r=C.zoneSplit(s,id,0,at);assert.ok(r.ok,r.error);const m=C.zoneMeasure(s);id=r.ids.find(i=>{const b=m.rows.find(q=>q.id===i).region;return b[0]<300&&b[3]>300;});assert.ok(id,'the leaf about x=300');}
  assert.ok(C.zoneSetKind(s,id,'hangar').ok);return C.zoneMeasure(s).rows.find(r=>r.id===id);};
 const a=mk(false),b=mk(true),took=a.volume-b.volume,slab=(a.b[3]-a.b[0])*60*12;
 assert.ok(a.cells>0&&a.b[3]-a.b[0]<40,'a zone two or three cells long: '+(a.b[3]-a.b[0]));assert.ok(took>slab*.5,'the zone is not missed: '+took);/* the samples stand a quarter of a cell apart: here they fall evenly in the zone's cells */assert.ok(Math.abs(took-slab)<slab*.02,'the deck\'s slab over the zone\'s cells ('+slab+' m³): '+took);
});
test('an older deck without a room (a cube of its side) is under the same rule, and a deck far larger than the ship does not hold the figures up',()=>{
 /* Extra review 2026-12-06 (E1), physics review (2, 3). */
 const mk=fn=>{const s=C.newShip({L:600,W:200,H:120},'Old');s.parts=[];s.fits=[];s.hatches=[];fn(s);assert.ok(C.zoneSetKind(s,1,'hangar').ok);return {s,v:C.zoneMeasure(s).rows[0].volume};};
 const bare=mk(()=>{}),old=mk(s=>{s.parts.push({id:s.nextId++,k:'hangar',c:[300,30,0],d:30});});assert.equal(old.s.parts[0].room,undefined);assert.ok(Math.abs(bare.v-old.v-27000)<1e-3,'a 30 m cube: '+(bare.v-old.v));
 const t0=Date.now(),huge=mk(s=>{C.placePart(s,'hangar',[300,30,0],30,{room:[3000,1000,600]},false);}),ms=Date.now()-t0;assert.ok(huge.v>=0&&Number.isFinite(huge.v));assert.ok(ms<8000,'measured in '+ms+' ms');
});
