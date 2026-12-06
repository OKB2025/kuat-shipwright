const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict'),{test}=require('node:test');
const root=path.resolve(process.env.KS_TEST_ROOT||path.join(__dirname,'..')),cx=vm.createContext({console});
for(const file of ['data/reference.js','data/imperial2.js','data/fleet.js','js/core.js'])vm.runInContext(fs.readFileSync(path.join(root,file),'utf8'),cx,{filename:file});
const C=vm.runInContext('Core',cx),plain=x=>JSON.parse(JSON.stringify(x)),fixture=JSON.parse(fs.readFileSync(path.join(__dirname,'fixtures/placement-physics-preserved.json'),'utf8'));
const near=(actual,expected,label)=>assert.ok(Number.isFinite(actual)&&Math.abs(actual-expected)<=Math.max(1,Math.abs(expected))*1e-9,`${label}: ${actual} != ${expected}`);
function check(actual,expected,prefix){for(const [k,v]of Object.entries(expected)){if(typeof v==='number')near(actual[k],v,prefix+'.'+k);else assert.equal(actual[k],v,prefix+'.'+k);}}
function measure(ship){const stats=C.computeStats(ship),profile=C.fleetProfile(stats,ship.name,ship),unit=C.fleetUnit('physics-retained','physics-retained',profile,0);unit.order={...unit.order,power:'balanced'};unit.maneuver=1;C.fleetPowerStep(unit,C.fleetSystems(unit),null,0,.25);return {stats,profile,unit};}

for(const row of fixture.cases)test(`saved ${row.expected.owned?'owned hull':'legacy hull'} retains framing, strength, propulsion and thermal budgets from main`,()=>{
 const ship=C.deserialize(plain(row.design)),result=measure(ship),expected=row.expected;
 check(result.stats,expected.stats,'stats');near(result.stats.heat.capacityJ,expected.heatCapacityJ,'heat.capacityJ');
 check(result.profile.propulsion,expected.propulsion,'profile.propulsion');check(result.unit.propulsion,expected.runtime,'runtime');
 const restored=measure(C.deserialize(C.serialize(ship)));
 check(restored.stats,expected.stats,'round trip stats');near(restored.stats.heat.capacityJ,expected.heatCapacityJ,'round trip heat.capacityJ');
 check(restored.profile.propulsion,expected.propulsion,'round trip profile');check(restored.unit.propulsion,expected.runtime,'round trip runtime');
});

// 2026-12-06 (user「縦強度、構造維持装置、慣性制御装置は廃止で」): this test fed a structural limit of 100 m/s² and half the inertial support into the propulsion profile and
// expected a combined limit of 50 m/s², a structurally limited input and the heat of that limited input. Neither figure limits the
// drive any more, so the same inputs must now leave the profile at its rated acceleration, and the live drive is not structurally limited.
test('a structural limit or an inertial shortfall in the figures no longer constrains the drive',()=>{
 const ship=C.deserialize(plain(fixture.cases[0].design)),{stats,profile}=measure(ship),free=C.propulsionProfile(ship,stats),fed=C.propulsionProfile(ship,{...stats,aStruct:100,inertialSupport:stats.mass/2});
 near(fed.inertialFactor,1,'no inertial factor');near(fed.accelerationLimitMps2,fed.ratedAccelMps2,'the limit is the rated acceleration');near(fed.accelerationLimitMps2,free.accelerationLimitMps2,'the fed figures change nothing');
 assert.ok(!(fed.structuralAccelerationLimitMps2<fed.ratedAccelMps2),'the structural figure never binds');
 profile.propulsion=fed;const unit=C.fleetUnit('free-input','free-input',profile,0);unit.order={...unit.order,power:'balanced'};unit.maneuver=1;
 C.allocateShipPower(unit,C.fleetSystems(unit),{throttle:1,shields:0,weapons:0},.25,'balanced');
 assert.ok(!unit.propulsion.structuralInputLimited,'the live drive is not structurally limited');assert.ok(unit.propulsion.actualInputW>0);
 const normal=new Map(fed.engines.map(e=>[e.machineryId??e.id,e.normalInputW]));assert.ok((unit.propulsion.cores||[]).length>0&&unit.propulsion.cores.every(c=>normal.get(c.id)>0),'every live core has its installed normal input');
 near(unit.propulsion.wasteHeatW,unit.propulsion.cores.reduce((n,c)=>n+c.actualInputW*C.engineWasteFraction(c.actualInputW/normal.get(c.id)),0),'heat uses the received input');
 near(unit.propulsion.cores.reduce((n,c)=>n+c.actualInputW,0),unit.propulsion.actualInputW,'the cores share the input');
});
test('a real attachment diagnosis does not replace the retained framing and longitudinal calculations',()=>{
 const row=fixture.cases.find(r=>r.expected.owned),ship=C.deserialize(plain(row.design)),parent=C.primaryHullPart(ship),child=ship.parts.find(p=>p.id===8);
 child.placement={modelVersion:C.PLACEMENT_MODEL_VERSION,mode:'horizontal',parentStructureId:parent.id,geometryRevision:0,parentGeometryRevision:0,contactSide:'bottom',contactNormal:[0,1,0],parentLocalAnchor:C.localStruct(parent,child.c),surfaceAnchor:C.localStruct(parent,[50,30,0]),requestedGeometry:JSON.parse(C.publicJSON(child))};
 const diagnosis=C.placementDiagnostics(ship).find(r=>r.partId===child.id);assert.equal(diagnosis.connected,true);near(diagnosis.area,100,'real contact area');
 const attached=measure(ship);check(attached.stats,row.expected.stats,'attached stats');near(attached.stats.heat.capacityJ,row.expected.heatCapacityJ,'attached heat capacity');check(attached.profile.propulsion,row.expected.propulsion,'attached profile');check(attached.unit.propulsion,row.expected.runtime,'attached runtime');
 child.placement.parentStructureId=999999;assert.equal(C.placementDiagnostics(ship).find(r=>r.partId===child.id).connected,false,'missing attachment references are diagnosed');
 const repair=measure(ship);check(repair.stats,row.expected.stats,'repairable stats');check(repair.unit.propulsion,row.expected.runtime,'repairable runtime');
});

// 2026-12-06 (user「縦強度、構造維持装置、慣性制御装置は廃止で」): was「longitudinal section failure remains a strength diagnosis」(cutSection true, aStruct 0, the 縦強度 warning). Two separate
// structures are no longer a strength fault; the test now holds that they give no strength report at all.
test('two separated structures give no longitudinal strength report',()=>{
 const ship=C.newShip({assembly:true,L:100,W:40,H:30},'Separated strength sections');ship.parts=[{id:1,k:'struct',form:'box',c:[10,15,0],s:[10,10,10]},{id:2,k:'struct',form:'box',c:[90,15,0],s:[10,10,10]}];ship.nextId=3;ship.armor={hull:0,cit:0};
 const stats=C.computeStats(ship);assert.equal(!!stats.cutSection,false);assert.equal(stats.aStruct,1e9);
 assert.ok(!stats.warnings.some(w=>JSON.stringify(w).includes('縦強度')));
});
