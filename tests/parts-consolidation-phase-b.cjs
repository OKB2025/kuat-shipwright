// 2026-12-05 parts consolidation, phase B (P-10: one rule for ships and small craft).
// The user did not answer P-10 and said「Cまで全部進めてマージまで持って行って」; the main session's proposal stands:
// crew = parts' coefficients x volume + seats / lasers = the small-craft yield formula and rate /
// shield = no 6.5x cap on the return / turning = by mass and thrust, one energy loss /
// behaviour and missile aiming = by size, not by a kept class.
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict'),{test}=require('node:test');
const root=path.resolve(process.env.KS_TEST_ROOT||path.join(__dirname,'..')),cx=vm.createContext({console,performance:{now:()=>0}});
for(const f of ['data/reference.js','data/imperial2.js','data/user-examples.js','data/fleet.js','js/core.js'])vm.runInContext(fs.readFileSync(path.join(root,f),'utf8'),cx,{filename:f});
const C=vm.runInContext('Core',cx),near=(a,b,e=1e-9,m='')=>assert.ok(Math.abs(a-b)<=Math.max(1,Math.abs(b))*e,`${m} ${a} != ${b}`);
const mk=(L,W,H,size,extra)=>{const s=C.newShip({L,W,H,assembly:true},'Phase B fixture');C.placePart(s,'struct',[L/2,H/2,0],size,{form:'box'});if(extra)extra(s);return s;};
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
 const craft=C.computeStats(mk(40,20,10,[30,8,12],s=>{seat(s,[20,5,0]);bay(s);}));
 assert.equal(craft.craft,true);const living=Math.floor(craft.habitableVolume/craft.personVolume);assert.ok(living>0);
 assert.equal(craft.crewCapacity,1+living);assert.equal(craft.troopCapacity,craft.seatTroops+living);assert.equal(craft.personCapacity,1+living+craft.seatTroops);
 assert.equal(craft.cls.role,'揚陸艇','the role still comes from the troop bay');
 const noBay=C.computeStats(mk(40,20,10,[30,8,12],s=>seat(s,[20,5,0])));assert.equal(noBay.cls.role,'非武装艇','free interior alone makes no shuttle');
});
test('ship lasers take the small-craft yield formula; the point-defence laser keeps 800 kt',()=>{
 const Y=C.CRAFT_LASER_YIELD,L=C.GUN_RULES.laser;
 for(const bore of [.178,.352,.364,.4,.554])near(C.laserShotKt(bore),C.craftLaserKt(bore/Y.outerK),1e-12,'bore '+bore);
 near(C.laserShotKt(0),C.craftLaserKt(L.minBore/Y.outerK),1e-12,'below the smallest bore');
 const pd=C.FITS.pd.gunRule.perBarrel;assert.ok(pd.every(b=>Math.abs(b.kt-800)<1e-6),'user 2026-11-25: 800 kt a barrel');
 for(const k of ['monCalPD','single500MT','twin6MT'])for(const b of C.FITS[k].gunRule.perBarrel)near(b.kt,C.laserShotKt(b.bore),1e-9,k);
 near(C.FITS.monCalPD.gunRule.perBarrel[0].kt,181.7,1e-3);near(C.FITS.single500MT.gunRule.perBarrel[0].kt,626.8,1e-3);
 near(C.FITS.twin6MT.gunRule.perBarrel[0].kt,667.9,1e-3);near(C.FITS.twin6MT.gunRule.perBarrel[1].kt,1400,2e-3);
});
test('a ship laser fires four shots a second like a craft laser; point defence keeps its burst',()=>{
 assert.equal(C.GUN_RULES.laser.shotsPerBarrel,4);
 near(C.FITS.single500MT.cycle,.25);near(C.FITS.twin6MT.cycle,.25);
 near(C.FITS.pd.cycle,.3,1e-9,'two barrels in turn every 0.1 s plus the turret step');near(C.FITS.monCalPD.cycle,.3);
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
 const below=Math.max(...C.SHIP_CLASSES.filter(c=>c.craft).map(c=>c.max)),ships=Math.min(...C.SHIP_CLASSES.filter(c=>!c.craft).map(c=>c.min));
 assert.equal(below,ships,'no length is both a craft and a ship');
});
