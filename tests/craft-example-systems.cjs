const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict'),{test}=require('node:test');
const root=path.resolve(process.env.KS_TEST_ROOT||path.join(__dirname,'..')),context=vm.createContext({console});
for(const file of ['data/reference.js','data/imperial2.js','data/user-examples.js','data/fleet.js','js/core.js'])vm.runInContext(fs.readFileSync(path.join(root,file),'utf8'),context,{filename:file});
const C=vm.runInContext('Core',context),plain=v=>JSON.parse(JSON.stringify(v));
const keys=new Set(['lifeSupport','ejectSeat','navComputer','targetComputer','maneuver','laserGas','landingGear']),fixtures=new Map();
function fixture(key){if(!fixtures.has(key)){const ship=C.buildDesign(key),stats=C.computeStats(ship);fixtures.set(key,{ship,stats});}return fixtures.get(key);}
function driveOnly(ship,stats){const profile=C.fleetProfile(stats,ship.name,ship),unit=C.fleetUnit('systems-drive','systems-drive',profile,0);C.heatInit(unit);C.allocateShipPower(unit,C.fleetSystems(unit),{throttle:1,shields:0,weapons:0},1,'balanced');return unit.propulsion;}
// 2026-11-23 expectation changed: the X-wing, TIE/ln, TIE/in and A-wing examples are the user's remodels (user: 「リモデルで作例を揃える」),
// built as designed with the systems their designer installed; the factory recipe is not run on them, so they are left out here.
const examples=Object.keys(C.CRAFT_SYSTEM_RECIPES).filter(k=>!C.isCraftRemodel(k));
for(const key of examples)test(`${key} carries complete ordinary systems without overlaps or flight penalties`,()=>{
 const {ship,stats:S}=fixture(key),sys=S.craftSystems,recipe=C.CRAFT_SYSTEM_RECIPES[key];
 assert.equal(ship.systemsVersion,1);assert.equal(sys.managed,true);assert.equal(sys.navReady,true);
 assert.equal(sys.targetRatio,1);assert.equal(sys.fireK,1);assert.equal(sys.maneuverRatio,1);assert.equal(sys.turnK,1);assert.equal(sys.landingReady,true);
 // 2026-11-23 expectation changed: laser gas is a tenth of what it was (user: 「レーザーガスの容量をもっとシビアにして。数十分もいらず、何分間下手したら1分以下とかでいい」).
 assert.ok(sys.laserGasSeconds>=55,'about a minute of laser supply');
 assert.equal(sys.ejectionSeats,sys.crew,'one ejection mechanism for each human seat');
 if(sys.crew){assert.ok(sys.ejectionCoverage>=1);if(recipe.suit){assert.equal(sys.lifeSupportCapacity,0);assert.equal(sys.suitSeats,sys.crew);assert.equal(sys.lifeSupportHours,4);}else{assert.ok(sys.lifeSupportCapacity>=sys.crew);assert.ok(sys.lifeSupportHours>=12);}}
 else{assert.equal(ship.parts.some(p=>p.k==='lifeSupport'||p.k==='ejectSeat'),false);assert.equal(sys.lifeSupportHours,null);}
 for(const p of ship.parts.filter(p=>keys.has(p.k))){assert.equal(p.autoFit,false);assert.equal(!!S.info[p.id]?.overlap,false,`${p.label} must not overlap existing machinery`);assert.ok(C.partVolume(p)>0);}
 assert.equal(S.warnings.some(w=>w.code==='craft-systems'&&w.lv!=='info'),false);
 assert.ok(Number.isFinite(S.accelG)&&S.accelG>=0);assert.ok(Number.isFinite(S.power)&&S.power>0);const powered=driveOnly(ship,S);assert.ok(powered.actualInputW>0&&powered.actualThrustN>0&&powered.actualAccelMps2>0,'the installed finite plant powers drive-only flight');for(const source of powered.power.sources)assert.ok(source.drawW>=0&&source.drawW<=source.availableW*(1+1e-12),'the working drive uses only its real source budget');const craft=C.craftCombat(ship,S);assert.ok(craft.speed>0);assert.equal(craft.systems.fireK,1);assert.equal(craft.systems.turnK,1);
 const loaded=C.deserialize(C.serialize(ship));assert.equal(loaded.systemsVersion,1);
 assert.deepEqual(plain(loaded.parts.filter(p=>keys.has(p.k)).map(p=>[p.id,p.k,p.c,p.d,p.label,p.autoFit])),plain(ship.parts.filter(p=>keys.has(p.k)).map(p=>[p.id,p.k,p.c,p.d,p.label,p.autoFit])));
});

test('new support systems preserve every example hull, visible structure, gun, and existing wing mechanism',()=>{
 for(const key of examples){
  const {ship}=fixture(key),source=C.dedicateAeroParts(C.SHIP_EXAMPLES[key].build()),original=Array.from(C.hullGeo(source).tris);C.ensurePrimaryHull(source);const before=C.serialize(source),after=C.serialize(ship),owner=C.primaryHullPart(ship);
  assert.deepEqual(plain(C.editableHullProfile(ship)),plain(C.editableHullProfile(source)),key+' actual hull profile');assert.equal(ship.parts.filter(C.isHullStructure).length,1);const actual=C.structTriangles(owner);assert.equal(actual.length,original.length);for(let i=0;i<actual.length;i++)assert.ok(Math.abs(actual[i]-original[i])<=.00003,key+' original hull geometry coordinate '+i);
  assert.deepEqual(plain(after.parts.filter(p=>C.isShapePart(p)&&!C.isHullStructure(p))),plain(before.parts.filter(p=>C.isShapePart(p)&&!C.isHullStructure(p))),key+' original structures and wings');
  assert.deepEqual(plain(after.fits),plain(before.fits),key+' guns and mounts');
  for(const kind of ['gen','engine','hyper','shield','battery','fuel','astromech','droidbrain','radiator','hdis','hdisx'])assert.equal(after.parts.filter(p=>p.k===kind).length,before.parts.filter(p=>p.k===kind).length,key+' '+kind);
 }
 assert.equal(fixture('craft_xwing').ship.parts.filter(C.isFoil).length,4);
 for(const key of ['craft_tie_sa']){/* 2026-11-23 the TIE/ln and TIE/in are the user's remodels (left out above) */
  const ship=fixture(key).ship;assert.equal(ship.parts.some(p=>['lifeSupport','hyper','shield'].includes(p.k)),false);
  assert.equal(ship.parts.filter(p=>p.k==='cockpit').every(p=>p.suit===true),true);
  const loaded=C.deserialize(C.serialize(ship));assert.equal(loaded.parts.filter(p=>p.k==='cockpit').every(p=>p.suit===true),true);
 }
});

test('loading an older example or removing a new system never silently reinstalls systems',()=>{
 const original=C.serialize(fixture('craft_awing').ship),old=plain(original);old.parts=old.parts.filter(p=>!keys.has(p.k));delete old.systemsVersion;
 const legacy=C.deserialize(old);assert.equal(legacy.parts.some(p=>keys.has(p.k)),false);assert.notEqual(legacy.systemsVersion,1);
 const edited=plain(original);edited.parts=edited.parts.filter(p=>p.k!=='navComputer');
 const loaded=C.deserialize(edited);assert.equal(loaded.parts.some(p=>p.k==='navComputer'),false);assert.equal(loaded.systemsVersion,1);
 const S=C.computeStats(loaded);assert.equal(S.craftSystems.navReady,false);assert.equal(S.jumpOK,false);
});

test('the same opt-in installer supports a user copy without a reference flag and is idempotent',()=>{
 const raw=plain(C.serialize(fixture('craft_awing').ship));raw.parts=raw.parts.filter(p=>!keys.has(p.k));delete raw.reference;delete raw.systemsVersion;raw.name='User interceptor';
 const user=C.deserialize(raw);C.installCraftSystems(user,C.CRAFT_SYSTEM_RECIPES.craft_awing);
 const before=JSON.stringify(C.serialize(user));C.installCraftSystems(user,C.CRAFT_SYSTEM_RECIPES.craft_awing);assert.equal(JSON.stringify(C.serialize(user)),before);
 const S=C.computeStats(user);assert.equal(S.craftSystems.navReady,true);assert.equal(S.craftSystems.fireK,1);assert.equal(S.craftSystems.turnK,1);assert.equal(S.craftSystems.landingReady,true);
 assert.ok(S.craftSystems.lifeSupportHours>=12);assert.ok(S.craftSystems.laserGasSeconds>=55)/* 2026-11-23 expectation changed: laser gas a tenth of before */;
});
