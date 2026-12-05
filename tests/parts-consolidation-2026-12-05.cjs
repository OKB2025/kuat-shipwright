// Parts consolidation of 2026-12-05 (the user's doc "KUAT SHIPWRIGHT 部品整理の仕様", answers P-1..P-16; docs/parts-consolidation-2026-12-05.md).
// Phase A: the merged parts, the saved-design conversion, the reactor's three power densities (P-4), hypermatter by the Sheet (2.03e21 J/m³),
// a reactor that runs only while a tank holds fuel (P-1), laser gas for every gun (decision 11), life support on ships (decision 10) and the
// command post inside a bridge's outline (P-5, P-6).
const assert=require('node:assert/strict'),path=require('node:path'),{test}=require('node:test');
const {C}=require('../scripts/update-ship-examples.cjs').loadRuntime(process.env.KS_TEST_ROOT||path.resolve(__dirname,'..'));
const plain=x=>JSON.parse(JSON.stringify(x))/* the runtime's objects come from another realm */,near=(a,b,rel=1e-9,msg)=>assert.ok(Math.abs(a-b)<=Math.abs(b)*rel,msg||`${a} != ${b}`);
const plainShip=(parts,fits=[])=>{const s=C.newShip({L:400,W:120,H:60},'Consolidation');s.parts=parts;s.fits=fits;s.nextId=100;return s;};

test('hypermatter and laser gas carry the Sheet energy density, and the three reactor densities are the ones given',()=>{
 near(C.FUEL_MODEL.energyDensityJPerM3,22590*299792458**2,1e-12,'osmium density at E = mc²');near(C.FUEL_MODEL.energyDensityJPerM3,2.03e21,2e-3);
 near(C.LASER_GAS_TT_M3,C.FUEL_MODEL.energyDensityJPerM3/C.TT,1e-12,'the gas holds what hypermatter holds (decision 14)');
 assert.deepEqual(plain(Object.fromEntries(Object.entries(C.REACTOR_GRADES).map(([k,g])=>[k,g.densityWm3]))),{sheet:1.22e18,mid:1e18,low:8e17});
 assert.equal(C.REACTOR_GRADE_DEFAULT,'sheet');assert.ok(C.REACTOR_GRADES.sheet.cost>C.REACTOR_GRADES.mid.cost&&C.REACTOR_GRADES.mid.cost>C.REACTOR_GRADES.low.cost,'a lower density costs less a cubic metre');
 for(const k of ['aux','pump','localShield','targetComputer','service','scanner'])assert.equal(C.PARTS[k].catalogHidden,true,k+' is out of the catalogue');
 for(const k of ['podBridge','podAir','podHangar','podCombat'])assert.equal(C.FITS[k].catalogHidden,true,k+' is out of the catalogue');
});

test('a reactor runs only while a hypermatter tank holds fuel, with no feed cap (P-1)',()=>{
 const none=C.computeStats(plainShip([{id:1,k:'gen',c:[200,30,0],d:20}]));assert.equal(none.power,0);assert.ok(none.warnings.some(w=>w.code==='reactant-supply'&&w.lv==='bad'));
 const tiny=C.computeStats(plainShip([{id:1,k:'gen',c:[200,30,0],d:20},{id:2,k:'fuel',c:[150,30,0],d:1}]));
 near(tiny.power,C.partVolume({k:'gen',c:[200,30,0],d:20})*1.22e18,1e-6,'a small tank still runs the whole reactor at its rated output');assert.ok(!tiny.warnings.some(w=>w.code==='reactant-supply'));
});

test('a tank that overlaps another part feeds no reactor, and another sound tank still does (physics review F10)',()=>{
 // Physics review 2026-12-05 F10: the fuel check ran before the overlap check, so a tank that overlapped a shield generator ran the reactor.
 const gen={id:1,k:'gen',c:[200,30,0],d:20},tank={id:2,k:'fuel',c:[150,30,0],d:10},shield={id:3,k:'shield',c:[150,30,0],d:6};
 const lone=C.computeStats(plainShip([gen,tank,shield]));assert.equal(lone.power,0);assert.equal(lone.supplyRatio,0);
 assert.ok(lone.warnings.some(w=>w.code==='reactant-supply'&&w.lv==='bad'),'the reactor is out of fuel');assert.ok(lone.warnings.some(w=>/重なり合っている区画/.test(w.text)),'the overlap is still reported');
 const spare=C.computeStats(plainShip([gen,tank,shield,{id:4,k:'fuel',c:[100,30,0],d:6}]));near(spare.power,C.partVolume(gen)*1.22e18,1e-6,'a second sound tank runs the reactor');assert.equal(spare.supplyRatio,1);
});

test('the reactor power density is chosen per reactor, priced by it, and saved only when not the default (P-4)',()=>{
 const s=plainShip([{id:1,k:'gen',c:[200,30,0],d:20},{id:2,k:'fuel',c:[150,30,0],d:10}]),g=s.parts[0],V=C.partVolume(g);
 const sheet=C.computeStats(s);near(sheet.power,V*1.22e18,1e-6);
 g.reactorGrade='low';const low=C.computeStats(s);near(low.power,V*8e17,1e-6);assert.ok(low.costBy.power<sheet.costBy.power,'the low density reactor is cheaper');
 const round=C.deserialize(C.serialize(s));assert.equal(round.parts.find(p=>p.id===1).reactorGrade,'low');
 g.reactorGrade='nonsense';assert.equal(C.reactorGradeKey(g),'sheet');assert.equal(C.deserialize(C.serialize(s)).parts.find(p=>p.id===1).reactorGrade,undefined,'an unknown grade loads as the default');
 delete g.reactorGrade;assert.equal(C.serialize(s).parts.find(p=>p.id===1).reactorGrade,undefined,'the default is not written');
});

test('a saved design converts the retired parts on load and says what it converted (the doc\'s conversion table)',()=>{
 const s=plainShip([{id:1,k:'gen',c:[200,30,0],d:20,label:'主反応炉'},{id:2,k:'aux',c:[230,30,0],d:8,label:'左舷の炉'},{id:3,k:'pump',c:[150,30,0],d:4},{id:4,k:'fuel',c:[120,30,0],d:6,label:'反応物サイロ'},
  {id:5,k:'localShield',c:[260,30,0],d:6},{id:6,k:'targetComputer',c:[100,30,0],d:1},{id:7,k:'service',c:[80,30,0],d:6},{id:8,k:'scanner',c:[300,30,0],d:4},{id:9,k:'command',c:[60,30,0],d:4,label:'無窓式指揮室'}]);
 const raw=C.serialize(s);raw.fits=[{id:20,k:'podAir',p:[200,60,0],n:[0,1,0],a:1}];raw.links=[{kind:'power',from:'p1',to:'p8',cap:1e20},{kind:'power',from:'p1',to:'p5',cap:1e20},{kind:'power',from:'p1',to:'f20',cap:1e20}/* to the pod (regression review 2026-12-05) */];
 const m=C.migrateConsolidatedParts(raw),kinds=Object.fromEntries(m.parts.map(p=>[p.id,p.k]));
 assert.deepEqual(kinds,{1:'gen',2:'gen',3:'fuel',4:'fuel',5:'shield',6:'firecontrol',7:'hangar',9:'command'});
 assert.equal(m.parts.find(p=>p.id===2).hullClipped,true,'an auxiliary reactor keeps its clipping to the hull');assert.equal(m.parts.find(p=>p.id===1).hullClipped,undefined);
 assert.deepEqual(plain(m.parts.find(p=>p.id===3).room),[4,4,4],'the feed box becomes a tank of the same box');
 assert.equal(m.parts.find(p=>p.id===1).label,undefined,'a retired default name is dropped');assert.equal(m.parts.find(p=>p.id===4).label,undefined);assert.equal(m.parts.find(p=>p.id===9).label,undefined);assert.equal(m.parts.find(p=>p.id===2).label,'左舷の炉','a name the user gave is kept');
 assert.deepEqual(plain(m.fits),[]);assert.deepEqual(plain(m.links.map(l=>l.to)),['p5'],'links to a removed scanner or pod go with them');
 assert.deepEqual(plain(m._consolidated),{pods:1,aux:1,pump:1,localShield:1,targetComputer:1,service:1,scanner:1});
 const loaded=C.deserialize(raw);assert.deepEqual(plain(loaded.consolidatedParts),plain(m._consolidated));assert.ok(loaded.parts.every(p=>!['aux','pump','localShield','targetComputer','service','scanner'].includes(p.k)));
 const again=C.deserialize(C.serialize(loaded));assert.equal(again.consolidatedParts,undefined,'a converted design loads without a second conversion');assert.equal(again.parts.find(p=>p.id===2).hullClipped,true);
});

test('a placed part keeps its placement record through the conversion (the record names the kind it was asked as)',()=>{
 // Found by the full suite (craft-laser-save-roundtrip): the user's TIE Avenger of 2026-11-25 has an auxiliary reactor, a feed pump and a
 // targeting computer placed with records (placement.requestedGeometry) of their old kinds, and the load refused a record of another kind.
 const fs=require('node:fs'),root=process.env.KS_TEST_ROOT||path.resolve(__dirname,'..'),raw=JSON.parse(fs.readFileSync(path.join(root,'docs/handoff-2026-11-20/refs/tie-avenger-prototype-2026-11-25.json'),'utf8'));
 const s=C.deserialize(raw),by=id=>s.parts.find(p=>p.id===id);
 for(const [id,k] of [[252,'gen'],[265,'fuel'],[267,'firecontrol']]){const p=by(id);assert.equal(p.k,k,'#'+id);assert.ok(p.placement,'#'+id+' keeps its record');assert.equal(p.placement.requestedGeometry.k,k,'#'+id+' record kind');}
 assert.equal(by(252).hullClipped,true);assert.equal(by(252).placement.requestedGeometry.hullClipped,true);
 assert.deepEqual(plain(by(265).room),[.35,.35,.35]);assert.deepEqual(plain(by(265).placement.requestedGeometry.room),[.35,.35,.35]);
 assert.equal(by(267).label,undefined,'the retired default name goes');assert.equal(by(267).placement.requestedGeometry.label,undefined);assert.equal(by(252).label,'I-a3a 太陽イオン化反応炉','a given name stays');
 assert.deepEqual(plain(s.consolidatedParts),{aux:1,pump:1,targetComputer:1});
});

test('every gun needs laser gas and every crewed ship life support (decisions 10, 11)',()=>{
 const s=plainShip([{id:1,k:'gen',c:[200,30,0],d:20},{id:2,k:'fuel',c:[150,30,0],d:10}]);const top=C.rayEnv(s,[200,500,0],[0,-1,0],{});s.fits.push({id:30,k:'stl',p:Array.from(top.p),n:[0,1,0],a:2});C.remount?.(s);
 const dry=C.computeStats(s);assert.equal(dry.craftSystems.managed,true);assert.ok(dry.warnings.some(w=>w.lv==='bad'&&/レーザーガスがありません/.test(w.text)));assert.ok(dry.warnings.some(w=>/生命維持の対応人数が不足/.test(w.text)));
 // Physics review F14 (2026-12-05): the full-rate need comes from the gun's own volley and cycle, not from the systems record it checks.
 s.parts.push({id:3,k:'laserGas',c:[100,30,0],d:4,room:[4,4,4]});const wet=C.computeStats(s),d=C.fitSpec(s.fits[0]),need=((d.tt||0)+(d.ion||0))/d.cycle;
 assert.ok(need>0);near(wet.craftSystems.gasTTs,need,1e-9,'the guns\' full-rate fire a second, TT');
 near(wet.craftSystems.laserGasSeconds,C.partVolume(s.parts[2])*C.LASER_GAS_TT_M3/need,1e-6,'the gas lasts its energy over the guns\' fire a second');
});

test('a bridge holds a command post that fills its outline and adds air control by that volume (P-5, P-6)',()=>{
 for(const k of ['brS','brT','brL']){const share=C.bridgeOutlineShare(k);assert.ok(share>.3&&share<.8,k+' '+share);}
 const s=plainShip([{id:1,k:'gen',c:[200,30,0],d:20},{id:2,k:'fuel',c:[150,30,0],d:10}]),before=C.computeStats(s);
 const top=C.rayEnv(s,[200,500,0],[0,-1,0],{});s.fits.push({id:9,k:'brT',p:Array.from(top.p),n:[0,1,0],a:2});C.remount?.(s);
 const f=s.fits[0],V=C.bridgeCommandVolume(f),after=C.computeStats(s);assert.ok(V>0);near(after.bridgePostVolume,V,1e-9);assert.ok(after.airCtl>before.airCtl,'the bridge adds air control');
 const big={...f,scale:2};assert.ok(C.bridgeCommandVolume(big)>V,'the post follows the bridge size');
});
