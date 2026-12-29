// Parts consolidation of 2026-12-05 (the user's doc "KUAT SHIPWRIGHT 部品整理の仕様", answers P-1..P-16; docs/parts-consolidation-2026-12-05.md).
// Phase A: the merged parts, the saved-design conversion, the reactor's three power densities (P-4), hypermatter by the Sheet (2.03e21 J/m³),
// a reactor that runs only while a tank holds fuel (P-1), laser gas for every gun (decision 11), life support on ships (decision 10) and the
// command post inside a bridge's outline (P-5, P-6).
const assert=require('node:assert/strict'),path=require('node:path'),{test}=require('node:test');
const {C,R}=require('../scripts/update-ship-examples.cjs').loadRuntime(process.env.KS_TEST_ROOT||path.resolve(__dirname,'..'));
const plain=x=>JSON.parse(JSON.stringify(x))/* the runtime's objects come from another realm */,near=(a,b,rel=1e-9,msg)=>assert.ok(Math.abs(a-b)<=Math.abs(b)*rel,msg||`${a} != ${b}`);
/* 2026-12-06 new zone model (user「空き区画のまま」: an undivided design is one empty zone, no crew): plainShip's interior is one crew zone, as an
   undivided design was before, so these ships keep their living space and life support (the gas and gun rules are what is tested). */
/* 2026-12-07 fixture changed (user「乗員区画は貯蔵区画らと同様、重ねは拒否する形にして。空き区画に個別配置のパーツを置ける。」): a crew zone over the whole
   interior now holds every part placed in it out of use, so the crew zone is the interior at x ≥ 300 m and the parts (all at x 100-240 m) stand in an empty zone. No expectation changed. */
// 2026-12-08 #82 (user「レーザーガスの予備ではなくレーザーガスを貯蔵区画に統合」「生命維持装置は要員区画や乗員区画に含まれるとして廃止」): the laser-gas device is
// retired, so every fixture below that carried one ({k:'laserGas'} of 8, 64 or 1,000 m³) now loads the same cubic metres of gas into a storage zone
// (tests/helpers/store-gas.cjs). The gas figures the tests assert are unchanged; the ships' masses differ by the tank shell and the zone.
const {loadGas,loadStore}=require('./helpers/store-gas.cjs');
const plainShip=(parts,fits=[])=>{const s=C.newShip({L:400,W:120,H:60},'Consolidation');const z=C.zoneSplit(s,1,0,300);C.zoneSetKind(s,z.ids[1],'crew');s.parts=parts;s.fits=fits;s.nextId=100;return s;};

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
 const loaded=C.deserialize(raw);assert.deepEqual(plain(loaded.consolidatedParts),{...plain(m._consolidated),hypermatterTank:1})/* 2026-12-08 #90 (user「カプセル型」「体積を保つ」): the load then turns the feed pump's tank box into a capsule tank of the same volume and counts it; was plain(m._consolidated) */;assert.equal(loaded.parts.find(p=>p.id===3).room,undefined);assert.ok(Math.abs(C.partVolume(loaded.parts.find(p=>p.id===3))-64)<1e-6,'the same 64 m³');assert.ok(loaded.parts.every(p=>!['aux','pump','localShield','targetComputer','service','scanner'].includes(p.k)));
 const again=C.deserialize(C.serialize(loaded));assert.equal(again.consolidatedParts,undefined,'a converted design loads without a second conversion');assert.equal(again.parts.find(p=>p.id===2).hullClipped,true);
});

test('a placed part keeps its placement record through the conversion (the record names the kind it was asked as)',()=>{
 // Found by the full suite (craft-laser-save-roundtrip): the user's TIE Avenger of 2026-11-25 has an auxiliary reactor, a feed pump and a
 // targeting computer placed with records (placement.requestedGeometry) of their old kinds, and the load refused a record of another kind.
 const fs=require('node:fs'),root=process.env.KS_TEST_ROOT||path.resolve(__dirname,'..'),raw=JSON.parse(fs.readFileSync(path.join(root,'docs/handoff-2026-11-20/refs/tie-avenger-prototype-2026-11-25.json'),'utf8'));
 const s=C.deserialize(raw),by=id=>s.parts.find(p=>p.id===id);
 for(const [id,k] of [[252,'gen'],[265,'fuel'],[267,'firecontrol']]){const p=by(id);assert.equal(p.k,k,'#'+id);assert.ok(p.placement,'#'+id+' keeps its record');assert.equal(p.placement.requestedGeometry.k,k,'#'+id+' record kind');}
 assert.equal(by(252).hullClipped,true);assert.equal(by(252).placement.requestedGeometry.hullClipped,true);
 /* 2026-12-08 #90 (user「カプセル型」「体積を保つ」): the tank box becomes a capsule of the same volume, its record too; was room [.35,.35,.35] on both */assert.equal(by(265).room,undefined);assert.equal(by(265).capsule,true);assert.ok(Math.abs(C.partVolume(by(265))-.35**3)<1e-6*.35**3,'the same volume');assert.equal(by(265).placement.requestedGeometry.room,undefined);assert.equal(by(265).placement.requestedGeometry.capsule,true);
 assert.equal(by(267).label,undefined,'the retired default name goes');assert.equal(by(267).placement.requestedGeometry.label,undefined);assert.equal(by(252).label,'I-a3a 太陽イオン化反応炉','a given name stays');
 assert.deepEqual(plain(s.consolidatedParts),{aux:1,pump:1,targetComputer:1,inertial:1,integrity:1,navComputer:1,hypermatterTank:2,lifeSupport:1,laserGas:2,maneuver:8,ejectSeat:1})/* 2026-12-09 #88 (user「射出座席は座席に含まれてるとして廃止」): its ejection-seat mechanism becomes a stand-in too; was without ejectSeat *//* 2026-12-08 #81 (user「旧姿勢制御スラスターは廃止パーツに移行」): its eight attitude thrusters become stand-ins too; was without maneuver *//* 2026-12-08 #82: its life-support device and two laser-gas tanks become stand-ins and are counted; was without them *//* 2026-12-08 #90: its cylinder tank and the tank box from the feed pump are counted as converted to capsules *//* 2026-12-07 #89 (user「制御システム区画（航法＋射撃管制を 1 つの箱に統合）」): this design's navigation computer now becomes the control-systems zone and is counted; was without navComputer *//* 2026-12-06 the inertial and integrity devices are abolished (user「縦強度、構造維持装置、慣性制御装置は廃止で」「『廃止部品』という名前の置き換え用部品を作って」): this design's two become stand-ins and are counted; was {aux:1,pump:1,targetComputer:1} */;
});

test('every gun needs laser gas and every crewed ship life support (decisions 10, 11)',()=>{
 const s=plainShip([{id:1,k:'gen',c:[200,30,0],d:20},{id:3,k:'gen',c:[110,30,0],d:20}/* 2026-12-21 #170 (fixture changed; user「8 倍」): a second reactor; the heavier hull's built-in attitude control took all of the one and left the gun none */,{id:2,k:'fuel',c:[150,30,0],d:10}]);const top=C.rayEnv(s,[200,500,0],[0,-1,0],{});s.fits.push({id:30,k:'stl',p:Array.from(top.p),n:[0,1,0],a:2});C.remount?.(s);
 const dry=C.computeStats(s);assert.equal(dry.craftSystems.managed,true);assert.ok(dry.warnings.some(w=>w.lv==='bad'&&/レーザーガスがありません/.test(w.text)));
 // 2026-12-05 phase C (P-16 A, user: life support is part of the crew zone): was「a ship with no life-support part is short」. The free interior
 // is a crew zone and supports the crew living in it; the ship is short when it has no crew zone (here: the whole interior made storage).
 // 2026-12-08 #82: was「no life-support warning with a crew zone, the warning without one」. There is no life-support capacity any more; a crewed
 // ship is asked for crew supplies in a storage zone instead, and the warning goes when some are loaded.
 assert.equal(dry.warnings.some(w=>/生命維持/.test(w.text)),false);assert.ok(dry.warnings.some(w=>/乗員物資を積んでいません/.test(w.text)));
 {const t=C.deserialize(plain(C.serialize(s)));loadStore(C,t,'supply',10);const fed=C.computeStats(t);assert.equal(fed.warnings.some(w=>/乗員物資を積んでいません/.test(w.text)),false);assert.ok(fed.supplyDays>0);}
 // Physics review F14 (2026-12-05): the full-rate need comes from the gun's own volley and cycle, not from the systems record it checks.
 loadGas(C,s,64);const wet=C.computeStats(s),d=C.fitSpec(s.fits[0]),need=((d.tt||0)+(d.ion||0))/d.cycle;
 assert.ok(need>0);near(wet.craftSystems.gasTTs,need,1e-9,'the guns\' full-rate fire a second, TT');
 near(C.storeTotals(s).gasM3,64,1e-9);near(wet.craftSystems.laserGasSeconds,64*C.LASER_GAS_TT_M3/need,1e-6,'the gas lasts its energy over the guns\' fire a second');
});

test('a bridge holds a command post that fills its outline and adds air control by that volume (P-5, P-6)',()=>{
 for(const k of ['brS','brT','brL']){const share=C.bridgeOutlineShare(k);assert.ok(share>.3&&share<.8,k+' '+share);}
 const s=plainShip([{id:1,k:'gen',c:[200,30,0],d:20},{id:2,k:'fuel',c:[150,30,0],d:10}]),before=C.computeStats(s);
 const top=C.rayEnv(s,[200,500,0],[0,-1,0],{});s.fits.push({id:9,k:'brT',p:Array.from(top.p),n:[0,1,0],a:2});C.remount?.(s);
 const f=s.fits[0],V=C.bridgeCommandVolume(f),after=C.computeStats(s);assert.ok(V>0);near(after.bridgePostVolume,V,1e-9);assert.ok(after.airCtl>before.airCtl,'the bridge adds air control');
 const big={...f,scale:2};assert.ok(C.bridgeCommandVolume(big)>V,'the post follows the bridge size');
});

// Physics re-review 2026-12-05 (F2): a unit fired while any gas was left, so a step could fire past the tank (1.7 % in a probe, a whole volley per
// battery on the surface-mount path). The fleet battle now fires no more than the gas left can (remaining seconds x gasTTs), on both paths.
test('the fleet battle fires no more energy than the laser gas holds, on the plain and the surface-mount path (physics re-review F2)',()=>{
 const s=plainShip([{id:1,k:'gen',c:[200,30,0],d:20},{id:3,k:'gen',c:[110,30,0],d:20}/* 2026-12-21 #170 (fixture changed; user「8 倍」): a second reactor; the heavier hull's built-in attitude control took all of the one and left the gun none */,{id:2,k:'fuel',c:[150,30,0],d:10}]);
 const top=C.rayEnv(s,[200,500,0],[0,-1,0],{});s.fits.push({id:30,k:'stl',p:Array.from(top.p),n:[0,1,0],a:2});C.remount?.(s);loadGas(C,s,8);
 /* 2026-12-06 fixture changed (user「ロック可能なのはチャンネル枠数」, docs/gun-control-lock-2026-12-06.md): a gun lock takes a tracking slot and these ships
    have no tracking sensor, so at 3–4 km their directed guns could not lock and the tank was not emptied. Each profile gets one ISD-72x-sized dome, as
    tests/fleet-missiles-arrive.cjs does. 2026-12-25: a gun lock needs no slot any more (docs/main-gun-choice-2026-12-25.md); the dome stays as it was. */
 const dome={k:'sensor',name:'ISD-72x-sized dome (test fixture)',size:31527,trackVol:30340,share:1,at:.5,domain:'main'};
 const p=C.fleetProfile(C.computeStats(s),s.name,s);p.modules=[...p.modules,dome];const a=C.fleetUnit('a','a',p,0),b=C.fleetUnit('b','b',plain(p),1);a.pos=[0,0,0];b.pos=[3000,0,0];b.yaw=Math.PI;assert.ok(!p.surface,'the plain path');
 const B=C.fleetBattle([a,b]);B.phase='run';let fired=0;for(let i=0;i<400&&!(a.laserGas===0);i++){C.fleetTick(B,.25);fired+=a.gunFiredTT||0;}
 const tank=p.systems.laserGasSeconds*p.systems.gasTTs;assert.equal(a.laserGas,0);near(fired,tank,1e-9,'it fires the tank and no more');
 assert.ok(B.events.some(e=>e.id==='a'&&/レーザーガス切れ/.test(e.text)));
 const ship=C.newShip({L:8000,W:2000,H:1000,plan:'rect',sec:'rect',bowW:1,bowH:1,stern:1},'Trench gas');ship.autoHabitation=false;ship.detail=0;
 ship.parts=[{id:1,k:'gen',c:[4000,500,0],d:1000},{id:2,k:'fuel',c:[6000,500,0],d:500}];ship.fits=[];ship.hatches=[];ship.nextId=5;loadGas(C,ship,1000);
 assert.equal(C.configureTrenchArmament(ship,{hostId:'hull',newTrench:{side:'both',from:.1,to:.9,level:.5,height:80,depth:100,mode:'split'},counts:[{kind:'monCal34',count:100}]}).ok,true);
 /* 2026-12-07 fixture changed (Q-9, docs/judgment-audit-2026-12-04.md): the fleet table (gun bands and rule rows, a row fired by eye carrying the 2 km eye
    range) is built from the mounts when the profile is made; the marks below are set after that, so the table is built again from them (Core fleetFireTable),
    or the rows kept the eye range and the target at 4 km drew no fire.
    2026-12-25 fixture changed (user「主砲管制枠の機能を無くす」, docs/main-gun-choice-2026-12-25.md): the count of directed guns is gone and a trench row fires by eye alone, whatever its mark; the row stands here
    for ordinary guns of the surface path, so its trench mark is taken off. */
 const qs=C.computeStats(ship),q=C.fleetProfile(qs,ship.name,ship);for(const m of q.surface.mounts){m.controlled=true;delete m.trenchAggregate;}q.modules=[...q.modules,dome];C.fleetFireTable(q,qs);
 const u=C.fleetUnit('u','u',q,0),t=C.fleetUnit('t','t',plain(q),1);u.pos=[0,0,0];u.crew=q.crewNeed;u.order={...u.order,type:'hold',power:'weapons',fire:true};t.pos=[0,0,4000];t.crew=q.crewNeed;t.order={...t.order,type:'hold',fire:false};
 const T=C.fleetBattle([u,t]);T.phase='run';let shot=0;for(let i=0;i<40;i++){C.fleetTick(T,.25);shot+=u.gunFiredTT||0;}
 const held=q.systems.laserGasSeconds*q.systems.gasTTs,volley=q.surface.mounts.reduce((n,m)=>n+(m.volleyTT||0),0);
 assert.ok(volley>held*2,'one volley is more than the tank holds');assert.equal(u.laserGas,0);near(shot,held,1e-9,'the volley is cut to the gas left');
});
test('point defence fires no more than the gas left, and the battle says when it empties the gas (physics re-review)',()=>{
 const TT=C.TT,zeros=()=>Array(6).fill(0),arcs=Array(6).fill(10);
 const p={profileVersion:C.FLEET_PROFILE_VERSION,name:'PD gas',hp:1e9,len:100,width:40,height:20,D:0,reserve:0,wCap:100,crewNeed:0,maxSpeed:100,accel:1,turnRate:.1,aa:6,aaArcs:Array(6).fill(6),gunArcs:arcs.slice(),ionArcs:zeros(),gunBands:{long:zeros(),mid:arcs.slice(),close:zeros()},
  modules:[{k:'reactor',part:1,port:'p1',domain:'main',size:1,share:1},{k:'weapon',fit:3,port:'f3',domain:'main',size:1,share:1,powerConnected:true,pd:true,weaponPowerW:10*TT}],
  surface:{mounts:[{id:3,module:1,power:20*TT,capacity:100,gun:10,ion:0,boltTT:1,band:'mid',arcs:Array(6).fill(1),muzzle:[0,0,0],pd:true}],patches:[],devices:[]},
  systems:{managed:true,laserGasSeconds:.5,gasTTs:10}/* 5 TT of gas; the mount fires 10 TT a second */};
 const u=C.fleetUnit('pd','PD gas',p,0);u.pos=[0,0,0];u.side=0;u.energy=100;u.order.fire=false;u.surfaceBanks={3:100};C.heatInit(u);C.powerStatus(u);C.fleetDefense(u,[{side:1,n:8,pos:[1000,0,0]}]);
 C.fundAutomaticPointDefense(u,[1000,0,0],1,{});near(u.pointDefenseLastFire.spentTT,5,1e-9,'it fires the 5 TT the gas holds');assert.equal(u.laserGas,0);assert.equal(u.gasOutPending,true);
 assert.equal(C.fundAutomaticPointDefense(u,[1000,0,0],1,{}),0,'no gas, no point defence');
});
// Physics re-review round 3 (2026-12-05): on the strategic map the point defence's gas-out mark waits on the unit until its next battle step;
// it is reported there only while the gas is still out, and the dock and the yard (rearTick) refill the gas and take the mark away.
test('the strategic map reports the point defence\'s gas-out only while the gas is out, and the dock and the yard refill it (physics re-review round 3)',()=>{
 const s=plainShip([{id:1,k:'gen',c:[200,30,0],d:20},{id:2,k:'fuel',c:[150,30,0],d:10}]);
 const top=C.rayEnv(s,[200,500,0],[0,-1,0],{});s.fits.push({id:30,k:'stl',p:Array.from(top.p),n:[0,1,0],a:2});C.remount?.(s);loadGas(C,s,8);
 const p=C.fleetProfile(C.computeStats(s),s.name,s);assert.ok(p.systems.laserGasSeconds>0);
 const world=()=>{const w=R.createWorld({region:'kuat',seed:3,sensors:false,designs:[{key:'own',name:'Own',p:plain(p),info:{capital:false,sensor:1}},{key:'enemy',name:'Enemy',p:plain(p),info:{capital:false,sensor:1}}],sides:[{faction:'rebel',ai:false},{faction:'empire',ai:false}],fleets:[[{design:'own',air:[],ground:[],troops:0}],[{design:'enemy',air:[],ground:[],troops:0}]]});
  const [u,e]=[...w.units.values()],sys=u.sys;for(const g of w.groups.values()){g.sys=sys;g.inbound=null;g.order={type:'hold'};}
  for(const x of [u,e])Object.assign(x,{sys,pos:x===u?[0,0,0]:[9000,0,0],yaw:x===u?0:Math.PI,velocity:[0,0,0],warp:null,jump:null,order:{type:'hold',fire:false,power:'balanced',aim:'auto',volley:'stream'}});return {w,u};};
 const said=(w,u)=>w.events.filter(x=>x.id===u.id&&/レーザーガス切れ/.test(x.text)).length;
 {const {w,u}=world();u.laserGas=0;u.gasOutPending=true;R.tick(w,.25);R.tick(w,.25);assert.equal(w.battles.size,1,'the two ships are in a battle');
  assert.equal(said(w,u),1,'reported once at the next battle step');assert.equal(u.gasOutPending,undefined);}
 {const {w,u}=world();u.laserGas=5;u.gasOutPending=true;R.tick(w,.25);assert.equal(said(w,u),0,'refilled before the step: not reported');assert.equal(u.gasOutPending,undefined);}
 {const {w,u}=world();u.laserGas=0;u.gasOutPending=true;u.status='rear';u.rear={back:0};R.tick(w,.25);
  assert.equal(u.status,'ready');assert.equal(u.laserGas,undefined,'the yard empties the record; laserGasStart fills it at the next shot');assert.equal(u.gasOutPending,undefined);}
 {const u={p:plain(p),laserGas:0,gasOutPending:true,energy:0};C.dockResupplyStep(u,1);assert.ok(u.laserGas>0,'the dock refills the gas');assert.equal(u.gasOutPending,undefined);}
});
// Additional save-format review 2026-12-05 (FAIL-b): a current design keeps the names the user gave, even an old default name;
// the old default names go only from a design that still has a retired kind or pod. (FAIL-a) the Worker drops the load's record.
test('a converted design keeps every name, and the Worker keeps no conversion record (additional save-format review)',()=>{
 const s=plainShip([{id:1,k:'gen',c:[200,30,0],d:20,label:'主反応炉'},{id:2,k:'hangar',c:[120,30,0],d:10,label:'航空区画'}]);
 const m=C.migrateConsolidatedParts(plain(s));assert.equal(m.parts.find(p=>p.id===1).label,'主反応炉','a name on a current design stays');assert.equal(m.parts.find(p=>p.id===2).label,'航空区画');assert.equal(m._consolidated,undefined,'nothing to convert, no notice');
 const engine=require('node:fs').readFileSync(path.join(process.env.KS_TEST_ROOT||path.resolve(__dirname,'..'),'js/engine.js'),'utf8');
 assert.ok(/const source=await readExample\(key\);\s*try\{\s*const d=C\.deserialize\(source\);delete d\.consolidatedParts;/.test(engine),'loadExample drops the record');/* 2026-12-28 #440: readExample reads the file, for a battle's figures too */
 assert.ok(/C\.deserialize\(job\.design\); delete d\.consolidatedParts;/.test(engine),'a fleet job drops the record');
});
// 2026-12-05 (user「全部ガスを使う」「貯蔵庫は搭載ガス分の重量が発生するようにして」): on the strategic map a ship's main guns spend the
// laser gas as in the fleet battle, and a tank weighs the hypermatter or gas it holds (22.59 t/m3).
test('the strategic map\'s main guns fire the laser gas and no more, and a tank weighs what it holds',()=>{
 assert.equal(C.PARTS.fuel.dens,22.59);assert.equal(C.PARTS.laserGas.dens,22.59);near(C.fuelProfileFromStats({fuelVolume:1,reactorVolumes:[1e9]}).specificEnergyJPerKg,299792458**2,1e-6,'the stored hypermatter is all energy');
 const s=plainShip([{id:1,k:'gen',c:[200,30,0],d:20},{id:3,k:'gen',c:[110,30,0],d:20}/* 2026-12-21 #170 (fixture changed; user「8 倍」): a second reactor; the heavier hull's built-in attitude control took all of the one and left the gun none */,{id:2,k:'fuel',c:[150,30,0],d:10}]);
 const top=C.rayEnv(s,[200,500,0],[0,-1,0],{});s.fits.push({id:30,k:'stl',p:Array.from(top.p),n:[0,1,0],a:2});C.remount?.(s);loadGas(C,s,8);
 const p=C.fleetProfile(C.computeStats(s),s.name,s),tank=p.systems.laserGasSeconds*p.systems.gasTTs;
 const w=R.createWorld({region:'kuat',seed:3,sensors:false,designs:[{key:'own',name:'Own',p:plain(p),info:{capital:false,sensor:1}},{key:'enemy',name:'Enemy',p:plain(p),info:{capital:false,sensor:1}}],sides:[{faction:'rebel',ai:false},{faction:'empire',ai:false}],fleets:[[{design:'own',air:[],ground:[],troops:0}],[{design:'enemy',air:[],ground:[],troops:0}]]});
 const [u,e]=[...w.units.values()],sys=u.sys;for(const g of w.groups.values()){g.sys=sys;g.inbound=null;g.order={type:'hold'};}
 for(const x of [u,e])Object.assign(x,{sys,pos:x===u?[0,0,0]:[3000,0,0],yaw:x===u?0:Math.PI,velocity:[0,0,0],warp:null,jump:null,order:{type:'hold',fire:true,power:'weapons',aim:'auto',volley:'stream'}});
 let fired=0;for(let i=0;i<200;i++){R.tick(w,.25);fired+=u.gunFiredTT||0;}
 assert.equal(u.laserGas,0);near(fired,tank,1e-9,'it fires the tank and no more');assert.equal(u.gasCapTT,undefined);
 assert.equal(w.events.filter(x=>x.id===u.id&&/レーザーガス切れ/.test(x.text)).length,1,'said once');
});
// 2026-12-05 (user「充電区画は箱は廃止、しかし艦内占有区画として砲の下面から円筒状の区画を作る」; asked: the gun seat's diameter, the volume
// the charging room had, an error where it meets another compartment or leaves the hull; trench rows keep their long box).
test('a gun\'s room under the deck is a cylinder from its underside, of the seat\'s diameter and the old volume; it is never reshaped',()=>{
 const mk=(H,extra=[])=>{const s=C.newShip({L:800,W:300,H,plan:'rect',sec:'rect',bowW:1,bowH:1}/* 2026-12-22: a flat deck (was the default wedge): twin55's short cylinder has its rim cut by a sloping deck */,'Trunk');s.parts=[{id:1,k:'gen',c:[600,H/2,0],d:20},{id:2,k:'fuel',c:[100,H/2,0],d:10},...extra];s.fits=[];s.nextId=100;
  const top=C.rayEnv(s,[400,500,0],[0,-1,0],{});s.fits.push({id:30,k:'twin55'/* 2026-12-22 (fixture changed; user「円柱のない艦首砲などは内部区画は無しにして」): was recKeel, which has no round base and so no room now; twin55 has a round base and its house (110 TT) does not hold its charge: a 14.3 m seat and a 7.9 m cylinder *//* 2026-12-17 R24 conversion (user「記録ごと消して、古い保存はR24の部品に置き換えて」): old recTwin with its rec_twin_pod model (28.1 m seat, 23.2 m cylinder); recTwin is deleted and an old save loads it as recKeel (the Recusant's forward-fixed twin-over-twin, 1,440 TT), which with munBow is the only gun left whose gunhouse does not hold its volley, so it is used directly: a 76.4 m seat and a 6.29 m cylinder, still met by the reactor at y 62 and still cut by the 10 m hull */ /* 2026-12-17 R24 turret swap (user「砲塔のモデル入れ替え」): was triple40. The replaced family_triple40 now has a 19.16 m seat and a 3.31 m cylinder (was 12.6 m × 12.15 m); on this wedge hull's sloping deck (0.196 m per m) its rim reaches the deck, the hull trims 0.65% (trunkError, as it should), and the reactor at y 62 no longer reaches it. The non-replaced rec_twin_pod (recTwin: 28.1 m × 23.2 m) keeps every case of this test meaningful */,p:Array.from(top.p),n:[0,1,0],a:2});C.remount?.(s);return s;};
 const s=mk(160),f=s.fits[0],a=C.turretCompartment(s,f,false),t=C.weaponCapacitors(s).find(p=>p.weaponId===30);
 assert.equal(t.k,'gunTrunk');assert.equal(C.PARTS.gunTrunk.shape,'cyl');assert.equal(C.PARTS.gunTrunk.catalogHidden,true);assert.equal(t.boxSize,undefined,'no box');
 near(t.d,2*C.fitSeatRadius(f),1e-9,'the seat\'s diameter');near(Math.PI*(t.d/2)**2*t.length,a.internalRequired,1e-9,'the volume the charging room had');near(C.partVolume(t),a.internalRequired,1e-3)/* 2026-12-05 fixture and tolerance changed (user「3球体砲は区画を作らない」): the gun was the ball turret monCal80, which has no room now; triple40 stands in. Its cylinder is wide enough (12.6 m) to be meshed as a 96-sided prism, which holds 7.1e-4 less than the round cylinder (the loss trunkError allows, 1e-3) */;
 assert.deepEqual(plain(t.dir),[0,-1,0],'straight in');const topY=t.c[1]+t.length/2;/* 2026-12-17 R24 conversion (user「記録ごと消して、古い保存はR24の部品に置き換えて」): old lower bound f.p[1] − 5 m, which held recTwin's 14 m seat radius on this wedge deck's 0.196 m-per-m slope (its underside 2.75 m below the mount point); recKeel's 38.2 m seat radius puts its underside 7.48 m below, so the bound is the seat radius times 0.2 (the slope) */const house=C.allOccupied(s).find(p=>p.turretRoom)/* 2026-12-22: on the flat deck the underside is that of the sunk part of its base and house, not the slope's drop */;near(topY,house.c[1]-house.boxSize[1]/2,1e-9,'under its sunk base');assert.ok(topY<=f.p[1]+1e-9&&topY>f.p[1]-3,'it starts at the gun\'s underside: '+topY+' under '+f.p[1]);
 f.chargeDepth=60;delete s._capacitors;near(C.weaponCapacitors(s).find(p=>p.weaponId===30).c[1],t.c[1],1e-9,'the old offset is not read');
 const S=C.computeStats(s);assert.equal(S.chargeInfo[30].trunkError,false);assert.ok(!S.warnings.some(w=>w.code==='gun-trunk'));near(S.chargeInfo[30].internalVolume,a.internalRequired,1e-3)/* as above */;
 const hit=C.computeStats(mk(160,[{id:5,k:'gen',c:[400,148,0]/* 2026-12-22: was y 62; on the flat deck (y 160) twin55's cylinder ends at y 150 */,d:14}]));assert.equal(hit.chargeInfo[30].trunkError,true,'a reactor in its way');const w=hit.warnings.find(w=>w.code==='gun-trunk');assert.equal(w.lv,'bad');assert.deepEqual(plain(w.fits),[30]);
 const thin=mk(10)/* 2026-12-05: 40 m cut monCal80's 29.8 m cylinder; triple40's is 12.2 m long, so the thin hull is 10 m */,T=C.computeStats(thin),cut=C.weaponCapacitors(thin).find(p=>p.weaponId===30);assert.ok(C.partVolume(cut)<cut.gunTrunkVolume*.99,'the hull cuts it');assert.equal(T.chargeInfo[30].trunkError,true);assert.ok(T.warnings.some(w=>w.code==='gun-trunk'));
 assert.throws(()=>C.placePart(mk(160),'gunTrunk',[400,60,0],8),/配置できない部品/);
});
// 2026-12-05 (user「そこまで大きくない砲には内部区画は必要ないのでは？」「その線で実装して」「小型機でも無くす」): a single turbolaser or ion
// cannon under 2.5 TT a volley (GUN_RULES.feedMinM3 × CHARGE_TT_M3) has no room inside; at the line and above it has its cylinder.
test('a gun under 2.5 TT a volley takes no room inside the ship',()=>{
 near(C.GUN_RULES.feedMinM3*C.CHARGE_TT_M3,2.5,1e-12,'the line');
 const mk=k=>{const s=C.newShip({L:800,W:300,H:160},'Roomless');s.parts=[{id:1,k:'gen',c:[600,80,0],d:20},{id:2,k:'fuel',c:[100,80,0],d:10}];s.nextId=100;const top=C.rayEnv(s,[400,500,0],[0,-1,0],{});s.fits=[{id:30,k,p:Array.from(top.p),n:[0,1,0],a:2}];return s;};
 for(const k of ['single200','twin200','quad200','single6MT','twin500MT','quad500MT']){const s=mk(k),f=s.fits[0],d=C.fitSpec(f);assert.ok(Math.max(d.tt||0,d.ion||0)<2.5,k+' is under the line');assert.equal(C.gunRoomless(f),true,k);
  const a=C.turretCompartment(s,f,false);assert.equal(a.internalRequired,0,k+' asks nothing inside');assert.equal(C.weaponCapacitors(s).length,0,k+' has no cylinder');
  const S=C.computeStats(s);assert.equal(S.chargeInfo[30].trunkError,false);assert.equal(S.chargeInfo[30].ratio,1);assert.ok(!S.warnings.some(w=>w.code==='gun-trunk'));}
 {const s=mk('single200');s.fits[0].chargeScale=4;s.fits[0].chargeSalvos=20;assert.equal(C.turretCompartment(s,s.fits[0],false).internalRequired,0,'the old sliders ask nothing inside');const back=C.deserialize(C.serialize(s));assert.equal(C.weaponCapacitors(back).length,0,'saved and loaded: still no room');assert.ok(!JSON.stringify(C.serialize(s)).includes('gunTrunk'));}
 // a surface battery's cell keeps the depth the least gave it
 near(C.surfaceWeaponDepth('single200'),C.GUN_RULES.feedMinM3/Math.max(1,C.FITS.single200.fm*C.FITS.single200.wm),1e-9);
 /* 2026-12-05 expectation changed (user「3球体砲は区画を作らない(減り込み前提のため)」): the guns over the line were the Mon Calamari ball turrets (monCal34, monCal80); a ball turret has no room now, so two guns with an ordinary house stand in */
 for(const k of ['venSide70','twin55'/* 2026-12-22 (user「円柱のない艦首砲などは内部区画は無しにして」): was quad70Side, a gun with no round base */]/* 2026-12-17 R24 turret swap (user「充電の圧縮率も無くして、発熱量の損失分のみの追加」「新モデルの容積に従う」): old triple40, refVen (internalRequired 1,515 / 1,860 m³), now 0 because their R24 gunhouses hold the whole charge (TT × 1.03 ÷ CHARGE_TT_M3); venSide70 (898 m³) and quad70Side (3,852 m³) are guns with an ordinary house that still ask room under the deck */){const s=mk(k),f=s.fits[0];assert.equal(C.isBallTurret(f),false,k);assert.equal(C.gunRoomless(f),false,k);assert.ok(C.turretCompartment(s,f,false).internalRequired>0);assert.equal(C.weaponCapacitors(s).filter(p=>p.k==='gunTrunk').length,1,k+' keeps its cylinder');}
 // a trench row keeps the least for each of its guns
 assert.equal(C.gunRoomless({k:'single200',trenchAggregate:true,aggregateCount:4}),false);near(C.weaponChargeSpec({k:'single200',id:1,trenchAggregate:true,aggregateCount:4}).targetVolume,4*C.GUN_RULES.feedMinM3,1e-9);
 // a point-defence laser's gas room is another rule
 assert.equal(C.gunRoomless({k:'pd'}),true/* 2026-12-17 R24 turret swap (user「1MTの軽ターボレーザーという扱いにして」「撃ち方は通常の砲の式の通り」): old false (pd was a laser with its own gas-room rule), now true because pd is a turbolaser (gunRule.kind 'turbolaser') of 2 × 1 MT = 2e-6 TT a volley, under the 2.5 TT line like the other small turbolasers */);
});
// Physics review 2026-12-05 (finding 4): what a tank holds adds weight, not hit points or hull structure. Measured on saved designs
// (review5/probe-density.txt): without this the Gozanti's hp rose 56 % and its hull's break energy 94 % from the fuel alone.
test('what the tanks hold weighs but does not make the ship tougher',()=>{
 const mk=d=>{const s=C.newShip({L:400,W:120,H:60},'Tank');s.parts=[{id:1,k:'gen',c:[200,30,0],d:20},{id:2,k:'fuel',c:[120,30,0],d,length:d}];s.fits=[];s.nextId=100;return s;};/* 2026-12-08 #82: without the retired laser-gas device; what a storage zone holds is weighed in tests/storage-contents-2026-12-08.cjs */
 const s=mk(10),S=C.computeStats(s),p=C.fleetProfile(S,s.name,s),Vf=C.partVolume(s.parts[1]),content=Vf*(22.59-.25);
 near(S.tankContentT,content,content*1e-9,'the contents: the part density less the tank itself (0.25 t/m³)');near(p.tankContentKg,content*1000,content*1e-6);
 near(C.hullBulk(p),(p.propulsion.massKg-p.tankContentKg)/1000*.004,1e-9,'the hull\'s bulk is counted without the contents');
 const big=mk(20),B=C.computeStats(big),dV=C.partVolume(big.parts[1])-Vf;assert.ok(dV>0);
 // a larger tank: the mass rises by the contents' density; hp rises only by the tank itself less the hull material it displaces (bounded by the old 0.25 t/m³ rule)
 assert.ok(B.mass-S.mass>dV*20,'mass +'+(B.mass-S.mass)+' for '+dV+' m³');assert.ok(Math.abs(B.hp-S.hp)<=dV*.5*.004,'hp changes by '+(B.hp-S.hp)+', not by the contents ('+dV*22.59*.65*.004+')');
});
// Physics review 2026-12-05: a gun standing off (or sunk into) the skin by mountOffset: the cylinder's top is at the skin under the seat
// (f.p - max(sunk, drop)), not a further mountOffset below it.
test('the cylinder starts at the skin for a gun with a mount offset',()=>{
 const run=m=>{const s=C.newShip({L:800,W:300,H:160},'Trunk offset');s.parts=[{id:1,k:'gen',c:[600,80,0],d:20}];s.nextId=100;const skin=C.rayEnv(s,[400,500,0],[0,-1,0],{}).p[1];
  s.fits=[{id:30,k:'venSide70'/* 2026-12-17 R24 turret swap (user「充電の圧縮率も無くして」「新モデルの容積に従う」): old triple40, now venSide70 because the R24 triple40 gunhouse holds its whole charge and has no cylinder (weaponCapacitors finds none) */,p:[400,skin+m,0],n:[0,1,0],a:2,mountOffset:m}];const t=C.weaponCapacitors(s).find(p=>p.weaponId===30);return {skin,top:t.c[1]+t.length/2};};
 // (2026-12-05 the gun was the ball turret monCal80; triple40 stands in, user「3球体砲は区画を作らない」) the gun's turret room may reach below its mount point: with no offset the cylinder starts at that room's floor
 const base=run(0),sunk=base.skin-base.top;assert.ok(sunk>=0&&sunk<6/* 2026-12-17 R24 turret swap (user「円形部分は艦内に入り込む区画扱い」): old < 5 m for triple40 (1.23 m), now < 6 m because venSide70's R24 room with its round base sunk into the hull reaches 5.25 m below the mount */,'the turret room\'s depth '+sunk);
 for(const m of [3,-3,25/* more than the seat's diameter (2026-12-17 R24 turret swap: old 10 m for the 8 m seat of the first fixture gun, now 25 m for venSide70's 23.9 m seat): the stand-off is followed in full */]){const r=run(m),want=Math.min(r.skin,r.skin+m-sunk);near(r.top,want,0.05,'offset '+m+': the top is at the skin or the turret room\'s floor, whichever is lower');}
});
// Regression review 2026-12-05: the cylinder reads the skin under the seat and the seat's radius, so editing the hull or the mount fields
// (without moving the gun) must not return the cached cylinders.
test('the cylinders are recomputed when the hull or the gun\'s mount fields change',()=>{
 const s=C.newShip({L:800,W:300,H:160},'Trunk key');s.parts=[{id:1,k:'gen',c:[600,80,0],d:20}];s.nextId=100;const top=C.rayEnv(s,[400,500,0],[0,-1,0],{});s.fits=[{id:30,k:'triple40',p:Array.from(top.p),n:[0,1,0],a:2}];
 const a=C.weaponCapacitors(s);assert.equal(C.weaponCapacitors(s),a,'unchanged: the cached list');
 const key=Object.keys(s.hull).find(k=>typeof s.hull[k]==='number');s.hull[key]*=1.01;const b=C.weaponCapacitors(s);assert.notEqual(b,a,'hull edited ('+key+')');
 {const before=C.weaponCapacitors(s);s.hullSkin={enabled:false,asset:'none'};assert.notEqual(C.weaponCapacitors(s),before,'the detailed skin switched');}
 for(const [k,v] of [['mountMode','support'],['localMount',true],['mountSupport',{lift:2}]]){const before=C.weaponCapacitors(s);s.fits[0][k]=v;assert.notEqual(C.weaponCapacitors(s),before,k);}
});
// 2026-12-05 (user's answers to the three open points: 「1入れない」「2運ぶ」「3球体砲は区画を作らない(減り込み前提のため)」).
test('the heat capacity leaves out what the tanks hold',()=>{
 const mk=d=>{const s=C.newShip({L:400,W:120,H:60},'Tank');s.parts=[{id:1,k:'gen',c:[200,30,0],d:20},{id:2,k:'fuel',c:[120,30,0],d,length:d}];s.fits=[];s.nextId=100;return s;};/* 2026-12-08 #82: without the retired laser-gas device; what a storage zone holds is weighed in tests/storage-contents-2026-12-08.cjs */
 const s=mk(10),S=C.computeStats(s),p=C.fleetProfile(S,s.name,s);assert.ok(S.tankContentT>100);
 near(S.heat.massKg,(S.mass-S.tankContentT)*1000,1e-9,'the design screen');near(S.heat.capacityJ,(S.mass-S.tankContentT)*1000*C.HEAT.qAllowJPerKg,1e-9);
 near(C.shipHeatMassKg({p}),p.propulsion.massKg-p.tankContentKg,1e-9,'the battle');near(C.shipHeatCapacity({p}),(p.propulsion.massKg-p.tankContentKg)*C.HEAT.qAllowJPerKg,1e-9);
 near(C.heatProfile(p).capacityJ??C.shipHeatCapacity({p}),C.shipHeatCapacity({p}),1e-9);
 // a larger tank: the mass rises by its contents, the heat capacity only by the tank itself less the hull it displaces
 const big=mk(20),B=C.computeStats(big),dV=C.partVolume(big.parts[1])-C.partVolume(s.parts[1]);assert.ok(B.mass-S.mass>dV*20);assert.ok(Math.abs(B.heat.massKg-S.heat.massKg)<=dV*.2*C.STRUCTURE_MASS_FACTOR*1000/* 2026-12-21 #170 (expectation changed; user「8 倍」): was .5 t/m³; the tank's shell (.25) takes the place of hull material (.2 × 8) */,'heat mass changes by '+(B.heat.massKg-S.heat.massKg)+' kg for '+dV+' m³');
});
test('a ball turret takes no room inside the ship, whatever its volley',()=>{
 const mk=k=>{const s=C.newShip({L:800,W:300,H:160},'Ball');s.parts=[{id:1,k:'gen',c:[600,80,0],d:20},{id:2,k:'fuel',c:[100,80,0],d:10}];s.nextId=100;const top=C.rayEnv(s,[400,500,0],[0,-1,0],{});s.fits=[{id:30,k,p:Array.from(top.p),n:[0,1,0],a:2}];return s;};
 for(const k of ['monCal34','monCal80','monCal200','monCal200Triple','monCal150Ion','ball175Quad','ball175TripleIon','ball175QuadIon','ball720','quad40Ion']){const s=mk(k),f=s.fits[0],d=C.fitSpec(f);
  assert.equal(C.isBallTurret(f),true,k);assert.ok(Math.max(d.tt||0,d.ion||0)>=2.5,k+' is over the 2.5 TT line');assert.equal(C.gunRoomless(f),true,k);
  const a=C.turretCompartment(s,f,false);assert.equal(a.internalRequired,0,k);assert.equal(C.weaponCapacitors(s).length,0,k+' has no cylinder');
  const S=C.computeStats(s);assert.equal(S.chargeInfo[30].trunkError,false);assert.equal(S.chargeInfo[30].ratio,1,k+' holds its volley');near(S.chargeInfo[30].storedTT,Math.max(d.tt||0,d.ion||0),1e-9);assert.ok(!S.warnings.some(w=>w.code==='gun-trunk'));}
 // a gun with an ordinary house over the line keeps its cylinder; a ball turret in a trench row keeps the row's box rule
 {const s=mk('twin55'/* 2026-12-22: was recKeel, a gun with no round base, which has no room now *//* 2026-12-17 R24 conversion (user「記録ごと消して、古い保存はR24の部品に置き換えて」): old recTwin (rec_twin_pod), deleted and loaded as recKeel; recKeel, a still-existing ordinary house over the line, keeps its cylinder */ /* 2026-12-17 R24 turret swap (user「砲塔のモデル入れ替え」): was triple70. The replaced family_triple70's new gunhouse (8,142 m³, was 3,466 m³) now holds its whole 210 TT charge, so it needs no room under the deck at all; the non-replaced rec_twin_pod (recTwin) is an ordinary house over the line that still needs its cylinder */);assert.equal(C.gunRoomless(s.fits[0]),false);assert.equal(C.weaponCapacitors(s).filter(p=>p.k==='gunTrunk').length,1);}
 assert.equal(C.gunRoomless({k:'monCal80',trenchAggregate:true,aggregateCount:4}),false);
});
// 2026-12-22 (user「円柱のない艦首砲などは内部区画は無しにして」): the round part of a gun's fixed base is its room in the ship (2026-12-17「円形部分は艦内に入り込む区画扱い」);
// a gun whose model has none takes no room inside, whatever its volley: no cylinder under it and no sunk part of its house among the compartments.
test('a gun without a round base takes no room inside the ship; one with a round base keeps it',()=>{
 const mk=k=>{const s=C.newShip({L:800,W:300,H:160},'Bow');s.parts=[{id:1,k:'gen',c:[600,60,0],d:20},{id:2,k:'fuel',c:[100,60,0],d:10}];s.nextId=100;const top=C.rayEnv(s,[400,500,0],[0,-1,0],{});s.fits=[{id:30,k,p:C.sub(Array.from(top.p),[0,4,0])/* sunk 4 m into the deck */,n:[0,1,0],a:2}];return s;};
 const rooms=s=>C.allOccupied(s).filter(p=>p.weaponId===30);
 for(const k of ['munBow','recProw','recKeel','ion','oct40','quad70Side','utl']){const s=mk(k),f=s.fits[0],d=C.fitSpec(f);assert.ok(Math.max(d.tt||0,d.ion||0)>=2.5,k+' is over the 2.5 TT line');assert.equal(C.isBallTurret(f),false,k);
  assert.equal(C.gunBaseless(f),true,k);assert.equal(C.gunRoomless(f),true,k);const a=C.turretCompartment(s,f,false);assert.equal(a.internalRequired,0,k);assert.equal(a.internalOccupiedVolume,0,k);assert.equal(rooms(s).length,0,k+' has no compartment');
  assert.equal(a.ratio,1,k+' holds its volley');near(a.storedTT,Math.max(d.tt||0,d.ion||0),1e-9);}
 // the card (chargeInfo) and the systems tab's total say the same; what is sunk stays a figure of the shape
 for(const k of ['munBow','ion','oct40']){const S=C.computeStats(mk(k)),q=S.chargeInfo[30];assert.ok(q.embeddedVolume>0,k+' is sunk');assert.equal(q.internalOccupiedVolume,0,k);assert.equal(S.turretIntrusionVolume,0,k);assert.equal(S.chargingOccupiedVolume,0,k);}
 {const S=C.computeStats(mk('twin55')),q=S.chargeInfo[30];assert.ok(q.embeddedVolume>0);near(S.turretIntrusionVolume,q.embeddedVolume,1e-9);near(S.chargingOccupiedVolume,q.embeddedVolume+q.internalVolume,1e-9);}
 for(const k of ['twin55','stl','refVen']){const s=mk(k);assert.equal(C.gunBaseless(s.fits[0]),false,k);assert.ok(rooms(s).some(p=>p.turretRoom),k+' keeps the room its base and house take');}
 for(const k of ['ball175Quad','ball720'])assert.equal(C.gunBaseless(mk(k).fits[0]),false,k+': a ball turret follows its own rule');
});
test('the supply line carries laser gas: a ship short of gas asks for its weight and is refilled',()=>{
 const s=plainShip([{id:1,k:'gen',c:[200,30,0],d:20},{id:2,k:'fuel',c:[150,30,0],d:10}]);
 const top=C.rayEnv(s,[200,500,0],[0,-1,0],{});s.fits.push({id:30,k:'stl',p:Array.from(top.p),n:[0,1,0],a:2});C.remount?.(s);loadGas(C,s,8);
 const p=C.fleetProfile(C.computeStats(s),s.name,s),g=p.systems.laserGasSeconds,rate=C.laserGasRateTTs(p);assert.ok(g>0&&rate>0);
 const w=R.createWorld({region:'kuat',seed:3,sensors:false,designs:[{key:'own',name:'Own',p:plain(p),info:{capital:false,sensor:1}},{key:'enemy',name:'Enemy',p:plain(p),info:{capital:false,sensor:1}}],sides:[{faction:'rebel',ai:false},{faction:'empire',ai:false}],fleets:[[{design:'own',air:[],ground:[],troops:0}],[{design:'enemy',air:[],ground:[],troops:0}]]});
 const u=[...w.units.values()][0];
 assert.equal(R.supplyNeeds(w,u,null).gas,0,'never fired: full');
 u.laserGas=g/4;u.gasOutPending=true;const nd=R.supplyNeeds(w,u,null),want=g*.75*rate/C.LASER_GAS_TT_M3*(22.59-.30);
 near(nd.gas,want,1e-9,'three quarters of the gas, as volume at the gas\'s energy density, at what a tank\'s contents weigh');assert.ok(nd.total>=nd.gas&&nd.total>0,'asked for however little');
 assert.equal(nd.total,nd.gas,'nothing else is short on this ship');R.supplyGive(w,u,nd,nd.gas/2);near(u.laserGas,g/4+g*.75/2,1e-9,'half the gas asked for arrives');assert.equal(u.gasOutPending,undefined);
 // additional review 2026-12-05: gas takes its share by weight, so a repair is not held back until the tanks are full
 {const i=u.sec.findIndex((x,j)=>!u.secLost.includes(j)&&x.max>0),x=u.sec[i];x.s=x.max/2;u.laserGas=g/4;const n=R.supplyNeeds(w,u,null);assert.ok(n.hull>0&&n.gas>0);const s0=x.s,g0=u.laserGas;
  R.supplyGive(w,u,n,n.total/4);assert.ok(x.s>s0,'the hull is repaired while the gas is still short');near(u.laserGas,g0+(g-g0)/4,1e-6,'the gas gets a quarter of its need from a quarter of the total');
  near((x.s-s0)/(x.max-s0),.25,1e-6,'and the hull a quarter of its');x.s=x.max;}
 // a refill by a small share may stop an ulp short of full: that dust is no need (additional review)
 u.laserGas=g*(1-1e-12);assert.equal(R.supplyNeeds(w,u,null).gas,0);
 u.laserGas=g/4;const nd2=R.supplyNeeds(w,u,null);R.supplyGive(w,u,nd2,nd2.total+1);near(u.laserGas,g,1e-9,'full again');assert.equal(R.supplyNeeds(w,u,null).gas,0);
});
