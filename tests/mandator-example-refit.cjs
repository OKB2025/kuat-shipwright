const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),zlib=require('node:zlib'),assert=require('node:assert/strict'),{test}=require('node:test');
const root=path.resolve(process.env.KS_TEST_ROOT||path.join(__dirname,'..')),context=vm.createContext({console,performance});
for(const file of ['data/reference.js','data/imperial2.js','data/user-examples.js','data/fleet.js','js/core.js']){
 let source=fs.readFileSync(path.join(root,file),'utf8');
 if(file==='js/core.js')source=source.replace('return {BROADSIDE_BATTERY_CALIBERS,','return {shipRefitMeasure,BROADSIDE_BATTERY_CALIBERS,');
 vm.runInContext(source,context,{filename:file});
}
const C=vm.runInContext('Core',context),near=(a,b,tol=1e-7)=>assert.ok(Number.isFinite(a)&&Math.abs(a-b)<=Math.max(1,Math.abs(b))*tol,`${a} != ${b}`);
let built;
// 2026-11-20: the example was rebuilt on the user's exterior design (user instruction「マンデイターIIはこれをベースに使って」). A fresh
// build of it takes more than an hour (the test ran out its 1,800 s), so the ship measured here is the stored example
// (data/examples/mandator2/design.json.gz, which the asset manifest ties to the sources); KS_MANDATOR_BUILD=1 builds it instead.
function mandator(){if(!built){const ship=process.env.KS_MANDATOR_BUILD?C.buildDesign('mandator2'):C.deserialize(JSON.parse(zlib.gunzipSync(fs.readFileSync(path.join(root,'data/examples/mandator2/design.json.gz'))).toString('utf8')));if(!process.env.KS_MANDATOR_BUILD)C.syncCompartments(ship);const stats=C.shipRefitMeasure(ship);built={ship,stats};}return built;}

// v24: the example follows the user's design; the ventral keel is filled with 720 TT twins and
// 175 TT quads until no seat remains, 3% short of the requested 120,000 TT (docs/mandator-ii-refit.md).
// 2026-11-20 expectations changed with the rebuild on the user's exterior (was {utl:61,quad175:38,ion:6}, 116,540 TT declared,
// 119,340 TT fitted against a requested 120,000): the guns stand on the mounts measured on the source model (47 octagonal pads
// and the former 14 ventral seats: 61 twin 720 TT; 24 square recesses and the former 24 ventral seats: 48 quad 175 TT; 16 boxed
// spheres: quad 175 TT ion ball turrets in place of the 6 ion cannon), and the declared volley is what those mounts give.
// Known on 2026-11-20 (run on the stored example: 3 of 5 pass; the same two tests fail on main for other reasons):
// - 'full single-volley storage': all 48 quad 175 TT mounts hold .823 of a volley (11,521 m³ of the 14,000 m³ they need is in the
//   mount; the 2,479 m³ inside the hull was not allocated). A shortfall of the rebuilt example, left failing here on purpose, to be
//   put right when the example is next regenerated (PR #122). The 720 TT twins and the ion ball turrets hold a full volley.
// - 'shield processing follows each physical device…' is a fixture test that fails on main in the same way (not this example).
const COUNTS={utl:61,quad175:48,ball175QuadIon:16},MAIN=['utl','quad175','ball175QuadIon'];
const volleyOf=f=>{const d=C.fitSpec(f);return (d.tt||0)+(d.ion||0);};

test('Mandator declared battery is the user dorsal battery plus the filled ventral keel',()=>{
 const ref=C.SHIP_REFERENCE.mandator2,counts=ref.batteryCounts;assert.deepEqual(JSON.parse(JSON.stringify(counts)),COUNTS);
 const mainAndIon=MAIN.reduce((n,k)=>n+counts[k]*volleyOf({k}),0);near(mainAndIon,132640,1e-12);assert.equal(ref.mainIonVolleyTT,132640);assert.equal(ref.power,7.7e26,'user decision 2026-11-20: the reactor output is fixed');
 assert.equal(C.fitSpec({k:'quad175'}).barrels,4);near(C.fitSpec({k:'quad175'}).boltTT,175,1e-12);assert.equal(C.fitSpec({k:'utl'}).barrels,2);near(C.fitSpec({k:'utl'}).boltTT,720,1e-12);
});

test('Mandator II derives its requested output, shield storage and salvo from physical equipment',()=>{
 const {ship,stats}=mandator(),counts=Object.fromEntries(MAIN.map(k=>[k,ship.fits.filter(f=>f.k===k).length]));
 // v24 The ventral guns are spread in mirrored pairs to both flanks clear of the reactor spheres (docs/mandator-ii-refit.md):
 // four more quad 175 TT mounts than the declared battery.
 assert.deepEqual(counts,COUNTS);assert.equal(ship.fits.filter(f=>f.k==='stl').length,0,'the user 175 TT mounts carry quads');
 const mainAndIon=ship.fits.filter(f=>MAIN.includes(f.k)).reduce((n,f)=>n+volleyOf(f),0);near(mainAndIon,132640,1e-12);
 /* 2026-11-21: the guns are seated tilted to their faces (mountMode 'auto', user instruction), so the ventral battery is found by its zone */const below=ship.fits.filter(f=>['utl','quad175'].includes(f.k)&&/^ventral-/.test(f.batteryZone||''));assert.ok(below.length>=30,'the ventral keel carries guns');
 near(stats.power,7.7e26);near(stats.shieldCapacity,7.7e27);near(stats.shieldDissipationW,184034,1e-12);
 for(const reactor of ship.parts.filter(C.isReactor))near(C.reactorPower(reactor),C.partVolume(reactor)*C.REACTOR_POWER_DENSITY,1e-12);
 assert.ok(ship.fits.filter(f=>C.FITS[f.k]?.cat==='w').every(f=>!f.float),'all guns have physical hull stations');
 for(const p of ship.parts.filter(p=>p.k==='engine'))assert.equal(stats.info[p.id]?.vent,true,'engine '+p.id+' remains usable');
 assert.ok(!Object.values(stats.info).some(i=>i.overlap),'real source and machinery volumes do not overlap');
 for(const f of ship.fits.filter(f=>MAIN.includes(f.k)))assert.ok((stats.chargeInfo[f.id]?.ratio??1)>=.99999&&!stats.chargeInfo[f.id]?.blocked,'full single-volley storage for gun '+f.id);
});

test('Mandator reactor volume and shield dissipation survive saving without reauthoring a custom design',()=>{
 const {ship,stats}=mandator(),blueprint=JSON.parse(JSON.stringify(C.serialize(ship))),loaded=C.deserialize(blueprint);C.syncCompartments(loaded);const measured=C.shipRefitMeasure(loaded);
 near(measured.power,stats.power);near(measured.shieldCapacity,stats.shieldCapacity);near(measured.shieldDissipationW,184034,1e-12);
 assert.equal(loaded.parts.filter(C.isReactor).length,ship.parts.filter(C.isReactor).length);assert.deepEqual(Array.from(loaded.parts.filter(p=>p.k==='shield'),p=>p.shieldDissipationW),Array.from(ship.parts.filter(p=>p.k==='shield'),p=>p.shieldDissipationW));
 const profile=C.fleetProfile(measured,loaded.name,loaded);near(profile.shieldDissipationW,184034,1e-12);near(profile.shieldBuffer*C.TT,7.7e27);
 assert.ok(!Object.values(measured.info).some(i=>i.overlap));
});

test('explicit finite shield dissipation limits transient release independently of shield charge and capacity',()=>{
 const p={name:'dissipation fixture',shieldDissipationW:184034,energyModel:{version:1}},u={p,shield:10,shieldMax:20,shieldTransient:1e-12};
 const original=u.shieldTransient;C.powerTick(u,2);const released=184034*2/C.TT;near(u.shieldLedger.external/released,1,1e-12);near(u.shieldLedger.processed/released,1,1e-12);assert.ok(u.shieldTransient<original);near(u.shieldTransient,original-released,1e-18);assert.equal(u.shield,10);assert.equal(u.shieldMax,20);near(C.shieldStatus(u).dissipationW,184034,1e-12);
 const stopped={p:{...p,shieldDissipationW:0},shieldTransient:1};C.powerTick(stopped,2);assert.equal(stopped.shieldTransient,1);assert.equal(stopped.shieldLedger.external,0);
 const legacy={p:{},shieldTransient:1};C.powerTick(legacy,2);near(legacy.shieldTransient,Math.exp(-2/C.SHIELD_MODEL.processSeconds),1e-12);
});

test('shield processing follows each physical device health, trips and granted input',()=>{
 const make=()=>({p:{shieldDissipationW:1000,grid:{P:100,Ds:100},modules:[{k:'shield',part:1,share:.4,shieldDissipationW:400},{k:'shield',part:2,share:.6,shieldDissipationW:600}]},mods:[1,1],shieldTransient:1e-12,propulsion:{power:{granted:{'shields:0':40,'shields:1':60}}}});
 const run=u=>{C.powerTick(u,1);return u.shieldLedger.external*C.TT;};near(run(make()),1000,1e-12);
 const damaged=make();damaged.mods[0]=0;near(run(damaged),600,1e-12);
 const destroyed=make();destroyed.mods=[0,0];assert.equal(run(destroyed),0);
 const tripped=make();tripped.gridState={domains:{main:{trip:2,load:0}},local:{}};assert.equal(run(tripped),0);
 const disconnected=make();disconnected.p.modules[0].powerConnected=false;near(run(disconnected),600,1e-12);
 const denied=make();denied.propulsion.power.granted={};assert.equal(run(denied),0);
 const partial=make();partial.propulsion.power.granted['shields:0']=20;near(run(partial),800,1e-12);
});
