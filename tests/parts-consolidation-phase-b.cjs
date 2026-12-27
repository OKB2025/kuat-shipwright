// 2026-12-05 parts consolidation, phase B (P-10: one rule for ships and small craft).
// The user did not answer P-10 and said「Cまで全部進めてマージまで持って行って」; the main session's proposal stands:
// crew = parts' coefficients x volume + seats / lasers = the small-craft yield formula and rate /
// shield = no 6.5x cap on the return / turning = by mass and thrust, one energy loss /
// behaviour and missile aiming = by size, not by a kept class.
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict'),{test}=require('node:test');
const root=path.resolve(process.env.KS_TEST_ROOT||path.join(__dirname,'..')),cx=vm.createContext({console,performance:{now:()=>0}});
for(const f of ['data/reference.js','data/imperial2.js','data/user-examples.js','data/fleet.js','js/core.js'])vm.runInContext(fs.readFileSync(path.join(root,f),'utf8'),cx,{filename:f});
const C=vm.runInContext('Core',cx),near=(a,b,e=1e-9,m='')=>assert.ok(Math.abs(a-b)<=Math.max(1,Math.abs(b))*e,`${m} ${a} != ${b}`);
/* 2026-12-07 fixture change: the zone model of 2026-12-06 (user「空き区画のまま」: an undivided design is one empty zone, no crew room) left
   these designs with no living space, so tests 1, 3 and 10 failed (test 1: crew aboard 2, only the seated, against a crew of 6: the parts'
   4 plus 2 seats). The fixture gets a crew zone over the whole interior (crewZone), which is what an undivided design was when these tests
   were written, as a4b2dd25 did for the other fixtures. This file was not in the full-suite list then, so the failure went unseen.
   Physics review 2026-12-07 (not changed here): the 12 m craft of test 1 has under one person's living space (CREW_LIVING_M3 100 m³), so
   its crewCapacity check exercises only the seat; test 3's 40 m craft checks living space on a craft (living > 0). */
/* 2026-12-07 fixture changed (user「乗員区画は貯蔵区画らと同様、重ねは拒否する形にして。空き区画に個別配置のパーツを置ける。」): a crew zone over the whole
   interior now holds the seats and troop bays placed in it out of use, so the crew zone is the interior at x < 0.35 L and the seats and bays
   (placed at 0.5-0.6 L) stand in an empty zone. No expectation changed. */
const mk=(L,W,H,size,extra)=>{const s=C.newShip({L,W,H,assembly:true},'Phase B fixture');C.placePart(s,'struct',[L/2,H/2,0],size,{form:'box'});const z=C.zoneSplit(s,1,0,L*.35);assert.equal(z.ok,true);/* 2026-12-16 #135: the crew kind is gone (was C.zoneSetKind(s,z.ids[0],'crew'), crewZone); the split stays */if(extra)extra(s);return s;};
const seat=(s,c)=>C.placePart(s,'cockpit',c,3);

test('a seat adds one to the crew and to the room for them on a ship as on a craft',()=>{
 const plain=C.computeStats(mk(120,40,30,[100,25,30])),S=C.computeStats(mk(120,40,30,[100,25,30],s=>{seat(s,[60,15,0]);seat(s,[58,15,0]);}));
 assert.equal(plain.seats,0);assert.equal(S.seats,2);assert.equal(S.craft,undefined,'a 120 m design is a ship');
 assert.equal(S.crewBase,plain.crewBase+2,'the parts\' crew plus the seats');assert.equal(S.crew,plain.crew+2);
 const K=S.personVolume,living=Math.floor(S.habitableVolume/K);
 assert.equal(S.crewCapacity,living+2,'the seated need no living space');assert.equal(S.crewAboard,S.crew);
 assert.equal(S.troopCapacity,living-(S.crew-2),'troops take the living space the crew leave');
 const c=C.computeStats(mk(12,6,4,[8,3,3],s=>seat(s,[6,2,0])));
 assert.equal(c.craft,true);assert.equal(c.seats,1);assert.equal(c.crew,c.crewBase);assert.equal(c.crewCapacity,1+Math.floor(c.habitableVolume/c.personVolume));
});
test('a design with no seat and no troop bay keeps the figures it had',()=>{
 const S=C.computeStats(mk(120,40,30,[100,25,30])),K=S.personVolume;
 assert.equal(S.crewCapacity,Math.floor(S.habitableVolume/K));assert.equal(S.personCapacity,S.crewCapacity);
 assert.equal(S.troopCapacity,S.personCapacity-S.crewAboard);assert.equal(S.droidCapacity,Math.floor(S.troopVolume/5));
});
test('a troop bay seats troops on any design; free interior carries more by the ship rule',()=>{
 const bay=s=>C.placePart(s,'troopbay',[s.hull.L*.6,s.hull.H/2,0],3);
 const ship=C.computeStats(mk(120,40,30,[100,25,30],bay)),plain=C.computeStats(mk(120,40,30,[100,25,30]));
 assert.ok(ship.seatTroops>0);assert.equal(ship.troopCapacity,ship.seatTroops+Math.floor(ship.habitableVolume/ship.personVolume)-ship.crewAboard);
 assert.ok(ship.troopCapacity>plain.troopCapacity-1,'the bay seats more than the living space it takes');
 // A 40 m craft with free interior: before phase B its interior carried nobody unless it had ship-scale equipment.
 /* 2026-12-16 #135 expectation changed (review item; user spec「区画を「甲板」単位で管理する（熱変換・乗員は甲板への自動割り当て…）」, docs/deck-management-2026-12-16.md): the living space is no longer the free interior of a crew zone but the quarters the decks give out to the people who need them (the crew not seated, the air wing, the support staff and the planned troops); free floor beyond that houses nobody, and a craft without decks carries people in its seats only. Was: living > 0 (the crew zone's free room), crewCapacity 1 + living, troopCapacity seatTroops + living. */
 const craft=C.computeStats(mk(40,20,10,[30,8,12],s=>{seat(s,[20,5,0]);bay(s);}));
 assert.equal(craft.craft,true);const living=Math.floor(craft.habitableVolume/craft.personVolume);assert.equal(living,0,'its one crew member is seated: no quarters');
 assert.equal(craft.crewCapacity,1);assert.equal(craft.troopCapacity,craft.seatTroops);assert.equal(craft.personCapacity,1+craft.seatTroops);
 assert.equal(craft.cls.role,'揚陸艇','the role still comes from the troop bay');
 const noBay=C.computeStats(mk(40,20,10,[30,8,12],s=>seat(s,[20,5,0])));assert.equal(noBay.cls.role,'非武装艇','free interior alone makes no shuttle');
});
test('ship lasers take the small-craft yield formula; the point-defence laser keeps 800 kt',()=>{
 const Y=C.CRAFT_LASER_YIELD,L=C.GUN_RULES.laser;
 for(const bore of [.178,.352,.364,.4,.5])near(C.laserShotKt(bore),C.craftLaserKt(bore/Y.outerK),1e-12,'bore '+bore);
 // A ship's barrel is measured, so the curve runs past the craft editor's widest bore (physics review 2026-12-05).
 const curve=b=>Y.kt0+(Y.kt1-Y.kt0)*(b*b-Y.bore0**2)/(Y.bore1**2-Y.bore0**2);near(C.laserShotKt(.554),curve(.554*.75),1e-12);/* 2026-12-16 J12-c-0 expectation changed: was > craftLaserKt(1), which the 0.40 m craft cap held to 1,400 kt; the craft bore now runs to 3 m (user: no craft-only output limits), so a craft and a ship barrel of one bore give one yield. */near(C.laserShotKt(.554),C.craftLaserKt(.554*.75),1e-12);assert.ok(C.laserShotKt(.554)>C.craftLaserKt(.40));assert.ok(C.laserShotKt(.8)>C.laserShotKt(.554));
 near(C.laserShotKt(0),C.craftLaserKt(L.minBore/Y.outerK),1e-12,'below the smallest bore');
 /* 2026-12-17 R24 turret swap (user「威力を下げなくていい、1MTの軽ターボレーザーという扱いにして」「撃ち方は通常の砲の式の通り」): old pd = laser, 800 kt a barrel (perBarrel), and monCalPD = laser of laserShotKt(bore) = 181.7 kt; now both are light turbolasers (gunRule.kind 'turbolaser', no perBarrel): pd 1 MT a shot, monCalPD 182 kt (the R24 drawing) */
 assert.equal(C.FITS.pd.gunRule.kind,'turbolaser');assert.equal(C.FITS.pd.gunRule.shotKt,1000,'1 MT a shot');
 assert.equal(C.FITS.monCalPD.gunRule.kind,'turbolaser');assert.equal(C.FITS.monCalPD.gunRule.shotKt,182,'182 kt a shot (R24 55F)');
 /* 2026-12-17 R24 conversion (user「記録ごと消して、古い保存はR24の部品に置き換えて」): old — the two ship lasers single500MT (626.8 kt) and twin6MT (667.9 kt / 1,510.4 kt) fired laserShotKt of their measured bores; they were the only ship lasers and are deleted (old saves load them as pd, a 1 MT light turbolaser). Now no ship gun is a laser: the lasers left are the four craft lasers, and the ship-laser yield curve above (C.laserShotKt) is kept as before */
 const lasers=Object.entries(C.FITS).filter(([,d])=>d.gunRule?.kind==='laser');assert.deepEqual(lasers.map(([k])=>k).sort(),['claser','claserH','claserL','cturret','ssQuad371','ssServo221','ssSingle564','ssTwin221','ssTwin310','ssTwin800']/* 2026-12-27 (expectation changed; the user's small ships and their weapons S01-S11, docs/small-ship-weapons-2026-12-27.md): the laser turrets of craft and small ships that a ship can carry too; was the first four alone */);for(const [k,d]of lasers)assert.equal(d.craft,true,k+' is a craft laser');
 for(const k of ['single500MT','twin6MT']){assert.equal(C.FITS[k],undefined,k);assert.equal(C.canonicalWeaponKind(k),'pd',k);}
});
test('a ship laser fires four shots a second like a craft laser; point defence keeps its burst',()=>{
 assert.equal(C.GUN_RULES.laser.shotsPerBarrel,4);
 /* 2026-12-17 R24 conversion (user「記録ごと消して、古い保存はR24の部品に置き換えて」): old near(single500MT.cycle, .25) and near(twin6MT.cycle, .25), the two ship lasers at four shots a second; both are deleted and load as pd (whose cycle follows the normal gun rule, below), so no ship gun is left that this four-a-second rule fires; the rule's constant is kept above and the absence of ship lasers is asserted */
 for(const k of ['single500MT','twin6MT']){assert.equal(C.FITS[k],undefined,k);assert.equal(C.canonicalWeaponKind(k),'pd',k);}assert.ok(Object.values(C.FITS).every(d=>d.gunRule?.kind!=='laser'||d.craft===true),'no ship laser remains');
 /* 2026-12-17 R24 turret swap (user「撃ち方は通常の砲の式の通り、それで持って自動戦闘を行う」「充電の圧縮率も無くして、発熱量の損失分のみの追加」): old pd and monCalPD cycle 0.3 s (two barrels every 0.1 s plus the turret step), now the normal gun rule: one shot's charge TT × 1.03 at the gunhouse's rated charge rate, the barrels in turn (pd 2 × 1.91 µs = 5.39 µs, monCalPD 3 × 1.41 µs = 4.22 µs) */
 for(const [k,tt,n] of [['pd',1e-6,2],['monCalPD',182e-9,3]]){const g=C.FITS[k].gunRule;near(g.shotChargeTT,tt*1.03,1e-9,k+' charge');near(g.intervalS,g.shotChargeTT/g.chargeRateTT,1e-9,k+' interval');near(C.FITS[k].cycle,n*g.intervalS,1e-9,k+' barrels in turn');}
 assert.equal(C.GUN_RULES.pointDefense.fireS,.1);assert.equal(C.GUN_RULES.pointDefense.burstS,15);assert.equal(C.GUN_RULES.pointDefense.rechargeS,30);
});
test('the shield return has no 6.5x cap and turning loses one share of energy for every design',()=>{
 assert.equal('returnK' in C.SHIELD_MODEL,false);
 assert.deepEqual(Object.keys(C.TURN_BLEED),['energy']);assert.equal(C.TURN_BLEED.energy,.25);
});
test('craft or ship goes by length alone: 60 m and up is a ship whatever class the design kept',()=>{
 assert.equal(C.shipClassFor(59,'smallcraft').craft,true);assert.equal(C.shipClassFor(59).craft,true);
 for(const L of [60,70,99])for(const keep of [undefined,'smallcraft','starfighter','corvette']){const c=C.shipClassFor(L,keep);assert.equal(c.id,'corvette',L+' '+keep);assert.ok(!c.craft);}
 const s=mk(70,30,20,[60,15,20]);s.shipClass='smallcraft';assert.equal(C.isCraft(s),false);assert.equal(C.computeStats(s).craft,undefined);
 const below=Math.max(...C.SHIP_CLASSES.filter(c=>c.craft).map(c=>c.max)),ships=Math.min(...C.SHIP_CLASSES.filter(c=>!c.craft&&!c.ground/* 2026-12-27 地上施設 (min 20 m) stands on the ground: chosen by name, never by a length */).map(c=>c.min));
 assert.equal(below,ships,'no length is both a craft and a ship');
});
test('a design of 60-100 m saved as a small craft loads as a ship and keeps its parts',()=>{
 // regression review 2026-12-05: the class a save kept no longer decides; the design is a ship.
 const s=mk(70,30,20,[60,15,20],q=>seat(q,[40,10,0]));s.shipClass='smallcraft';
 const saved=JSON.parse(JSON.stringify(C.serialize(s))),loaded=C.deserialize(saved),S=C.computeStats(loaded);
 assert.equal(loaded.parts.length,s.parts.length);assert.equal(C.isCraft(loaded),false);assert.equal(S.craft,undefined);assert.equal(S.cls.name,'コルベット');assert.equal(S.seats,1);
 assert.deepEqual(JSON.parse(JSON.stringify(C.serialize(loaded).parts)),saved.parts,'the round trip keeps the parts');
});
test('craft and ships take one aiming rule (aimRatioOf)',()=>{
 // 2026-12-16 J12-c-0 第3弾 (expectation changed; user「あればとりあえず1、そのあとは容積による」): the aiming formulas are unified; this asserted the craft-only branch.
 const src=fs.readFileSync(path.join(root,'js/core.js'),'utf8');assert.ok(src.includes('aimRatio:aimRatioOf(S)'));assert.ok(!src.includes('aimRatio:S.craft&&Number.isFinite(S.craftSystems?.targetRatio)'));
});
test('ground forces count a troop bay\'s seats and the living space the same way the capacities do',()=>{
 // Physics review 2026-12-05: groundStatus divided the bay's volume by the living space per person, so a design showed 50 troop places and embarked 28.
 const bay=s=>C.placePart(s,'troopbay',[s.hull.L*.6,s.hull.H/2,0],3);
 const row=n=>[{id:'t',kind:'troops',name:'t',count:n}];
 for(const make of [x=>{seat(x,[20,5,0]);bay(x);},null]){for(const dims of [[40,20,10,[30,8,12]],[120,40,30,[100,25,30]]]){
  if(!make&&dims[0]<60)continue;
  const S=C.computeStats(mk(...dims,x=>{if(make){if(dims[0]>60)seat(x,[60,15,0]);else seat(x,[20,5,0]);bay(x);}}));
  assert.equal(S.ground.troops.capacity,S.troopCapacity,'troops '+dims[0]);assert.equal(S.ground.droids.capacity,S.droidCapacity,'droids '+dims[0]);assert.equal(S.troopCapacity>0,!!make,'troops '+dims[0])/* 2026-12-16 #135 expectation changed (review item; user spec「区画を「甲板」単位で管理する（熱変換・乗員は甲板への自動割り当て…）」, docs/deck-management-2026-12-16.md): the living space is no longer the free interior of a crew zone but the quarters the decks give out to the people who need them (the crew not seated, the air wing, the support staff and the planned troops); free floor beyond that houses nobody, and a craft without decks carries people in its seats only: a ship with no troop bay and no planned troops has no troop places (was > 0 from the crew zone's free room) */;
  // A design carries no forces (clearDesignLoadouts); the same count serves a manifest's rows.
  const emb=n=>C.groundStatus({hull:{L:dims[0]},groundForces:row(n)},S).troops.embarked;
  assert.equal(emb(S.troopCapacity),S.troopCapacity,'every place can be filled '+dims[0]);
  // Soldiers are seated first whatever the order of the rows: droids listed first do not take their seats.
  if(S.seatTroops){const g=C.groundStatus({hull:{L:dims[0]},groundForces:[{id:'d',kind:'droids',name:'d',count:S.seatTroops},{id:'t',kind:'troops',name:'t',count:S.seatTroops}]},S);assert.equal(g.troops.embarked,S.seatTroops);assert.equal(g.space.used,S.seatTroops*g.droidVolume,'only the droids ask for volume');}assert.equal(emb(S.troopCapacity+1),S.troopCapacity,'and no more '+dims[0]);
 }}
});
