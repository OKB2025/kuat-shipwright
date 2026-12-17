// 2026-12-11 #112 the design's planned load (user spec §1–§7): plannedAir/plannedGround are a design check only. They fill the
// hangars, the crew zones, the troop space and the store zones on paper and give the planned-full figures; they never change the
// design's own mass, cost or fleet figures. The air wing's people are counted by squadrons (C.AIR_MAINT). A fleet row starts from
// the planned load and may differ; battles and trials fly the row's actual load.
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict'),{test}=require('node:test');
const root=path.resolve(process.env.KS_TEST_ROOT||path.join(__dirname,'..'));
const {loadRuntime}=require(path.join(root,'scripts/update-ship-examples.cjs'));const {C,R,data}=loadRuntime(root);
const U=require(path.join(root,'tests/helpers/user-dreadnought.cjs'));
const plain=v=>JSON.parse(JSON.stringify(v)),near=(a,b,t,m)=>assert.ok(Math.abs(a-b)<=t,`${m||''} ${a} vs ${b}`);
const AIR=[{name:'X',type:'xwing',count:24},{name:'T',type:'tie_ln',count:48}],GROUND=[{name:'Troops',kind:'troops',count:500}];
const base=U.ship(C),S0=C.computeStats(base);
const loaded=U.ship(C);loaded.plannedAir=plain(AIR);loaded.plannedGround=plain(GROUND);const S1=C.computeStats(loaded);

test('the planned load changes no figure of the design itself or of the fleet',()=>{
 const diff=[];for(const k of Object.keys(S0)){const x=S0[k],y=S1[k];if(typeof x==='number'&&typeof y==='number'&&Math.abs(x-y)>1e-9*Math.max(1,Math.abs(x)))diff.push(k);}
 // 2026-12-16 #135 expectation changed (user「想定搭載に乗客数を入れてその分の居住区画を格納庫付近に作り艦隊戦でも実際に搭載させる」): the planned
 // troops' quarters are built on the decks, so the living room, the troop space a fleet loads to and the capacities read from it grow by them; the
 // planned air wing stays a check only. Was: no figure changes.
 const HOUSING=['habit','crewCapacity','troopCapacity','autoHabitationVolume','unassignedVolume','habitableVolume','personCapacity','livingCapacity','autoCrewCapacity','troopVolume','droidCapacity','deckTroopRoom'/* physics review round 5: the troop quarters' own room */];
 assert.deepEqual(diff.filter(k=>!HOUSING.includes(k)),[],'mass, cost, crew, slots, hangar and deck figures stay');
 assert.equal(S1.troopCapacity,S0.troopCapacity+500,'the 500 planned troops have their room');
 assert.equal(S1.aviation.embarkedCount,0,'S.aviation is the empty hangars a fleet reads');assert.ok(S1.plannedAviation.embarkedCount>0,'the planned hangars hold the planned craft');
 // #135: the fleet profile differs only by the troops' quarters (their modules, the hull's share of the hits around them, the grid's module list) and the troop room
 const F0=plain(C.fleetProfile(S0,base.name,base)),F1=plain(C.fleetProfile(S1,loaded.name,loaded)),cut=F=>({...F,modules:F.modules.filter(m=>m.k!=='quarters'&&m.k!=='hull'),grid:null});
 assert.deepEqual(cut(F1),cut(F0),'the fleet profile');assert.equal(R.designInfo(S1,F1).troopCap,R.designInfo(S0,F0).troopCap+500,'the strategic and fleet troop room (designInfo troopCap)');
 const qs=F=>F.modules.filter(m=>m.k==='quarters'&&!m.name.startsWith('兵員')).map(m=>[m.name,m.deck,m.at,m.y,m.z]);assert.deepEqual(qs(F1),qs(F0),'the crew\'s quarters stay where they were (their size shares the living room with the troops\' by volume)');assert.ok(F1.modules.some(m=>m.k==='quarters'&&m.name.startsWith('兵員の居住区画')));
 assert.deepEqual(plain(S1.crewRoles),plain(S0.crewRoles),'the air wing is not in the ship\'s crew roles');
});

test('the air wing is counted by squadrons: 12 craft of a type a squadron (rounded up), 100 each, +20 shield, +25 hyperdrive',()=>{
 const M=C.AIR_MAINT;assert.deepEqual(plain(M),{squadron:12,perSquadron:100,shield:20,hyper:25});
 const W=S1.plannedAirWing,x=W.types.find(t=>t.key==='xwing'),t=W.types.find(t=>t.key==='tie_ln');
 assert.equal(x.squadrons,2);assert.equal(x.perSquadron,145,'X-wing: shield and hyperdrive');assert.equal(x.maintenance,290);
 assert.equal(t.squadrons,4);assert.equal(t.perSquadron,100,'TIE/ln: neither');assert.equal(t.maintenance,400);
 assert.equal(C.airWingHeadcount([{key:'a',n:13,seats:1}]).squadrons,2,'13 craft are two squadrons');
 assert.equal(C.airWingHeadcount([{key:'a',n:1,seats:1}]).maintenance,100,'one craft is a squadron');
 assert.equal(W.aircrew,24+48);near(W.maintenanceOfficers,W.maintenance*.05,1e-9);
 near(W.support,(W.total+500)*.2,1e-9,'support 20% of the air wing and the planned troops');
 // The decks do not matter: the same rows on a ship with no hangar give the same people.
 const bare=C.newShip({L:200,W:60,H:40},'bare');bare.plannedAir=plain(AIR);
 assert.deepEqual(plain(C.computeStats(bare).plannedAirWing.types),plain(W.types));
});

test('pilots are officers unless the row says otherwise; other seats are ratings',()=>{
 const a=C.airWingHeadcount([{key:'arc',n:2,seats:3,pilotOfficer:true}]),b=C.airWingHeadcount([{key:'arc',n:2,seats:3,pilotOfficer:false}]);
 assert.equal(a.aircrew,6);assert.equal(a.aircrewOfficers,2);assert.equal(b.aircrewOfficers,0);
 const W=R.airWingPeople([{craft:'arc170',n:2}]);assert.equal(W.aircrewOfficers,2);
});

test('the planned people are housed in the crew zones after the ship\'s crew; a shortfall is reported',()=>{
 const H=S1.plannedHousing,W=S1.plannedAirWing;near(H.people,(S1.crewInLiving??S1.crew)+W.total+W.support,1e-6)/* 2026-12-15 physics re-review: the crew who live in the crew zones (not the seats' crew), was S1.crew */;
 assert.ok(H.short<=W.total+W.support&&(S1.crewInLiving<S1.crew?H.short===W.total+W.support:true),'a ship whose own crew is short leaves no room for the air wing');
 assert.ok(H.short>=0&&H.short<=W.total+W.support+1e-9,'only the planned people can be short');
 assert.equal(S0.plannedHousing?.short||0,0,'no planned load, nothing short');
 assert.equal(S1.warnings.some(w=>w.code==='planned-housing'),H.short>0);
 // 2026-12-16 #135 expectation changed: the decks build quarters for the planned load as well (its people, the planned troops included), so the planned
 // troops have their own room beyond the empty design's troop space (was: plannedTroopVolume <= troopVolume, the troops in what the air wing left).
 assert.ok(S1.plannedTroopVolume>=500*C.personVolume()-1e-6,'the planned troops have their quarters on the decks: '+S1.plannedTroopVolume);
 assert.ok(Math.abs(S1.troopVolume-(S0.troopVolume+500*C.personVolume()))<1,'#135 (user 2026-12-16): the planned troops\' quarters are the ship\'s troop space: '+S1.troopVolume)/* was: equal to S0.troopVolume (a check only) */;
});

test('the store zones: 10 sorties of fuel, laser gas, bombs and missiles, 2 of torpedoes, 15 days of ground supplies',()=>{
 assert.deepEqual(plain(C.PLANNED_STORES),{fuelSorties:10,gasSorties:10,bombSorties:10,missileSorties:10,torpedoSorties:2,groundDays:15,personT:.12});
 const L=S1.planned,load=k=>C.CRAFT_LOADOUT[k]?.load||[];
 let want={torpedo:0,missile:0,bomb:0};for(const r of AIR)for(const o of C.craftOrdnance(r.type)){const kind=/torp/.test(o.kind)?'torpedo':/bomb/.test(o.kind)?'bomb':'missile';want[kind]+=r.count*o.n*(kind==='torpedo'?2:10);}
 assert.deepEqual(plain(L.need.rounds.byKind),want);assert.equal(want.torpedo,24*4*2,'an X-wing carries 4 torpedoes, 2 a launcher on 2 launchers, as craftOrdnance arms it in battle (physics review 2026-12-15: the catalogue load is per station)');
 assert.equal(L.need.supply.days,15);near(L.need.supply.m3,500*15*C.CREW_SUPPLY_M3_DAY,1e-6);
 assert.ok(L.missing.fuel.length>0,'catalogue craft have no fuel or gas value: listed');assert.ok(S1.warnings.some(w=>w.code==='planned-missing'));
 for(const k of Object.keys(L.short))assert.equal(L.short[k]>0,S1.warnings.some(w=>w.code==='planned-stores'&&w.kind===k)||S1.warnings.some(w=>w.code==='planned-stores'&&w.text.includes(String(Math.ceil(L.short[k])))),k);
});

test('empty and planned-full mass, acceleration and range',()=>{
 const L=S1.planned;near(L.empty.massT,S1.mass,1e-6*S1.mass);
 const people=500+S1.plannedAirWing.total+S1.plannedAirWing.support;assert.ok(L.full.massT>=L.empty.massT+people*C.PLANNED_STORES.personT-1e-6);
 near(L.full.accelMps2,L.empty.accelMps2*L.empty.massT/L.full.massT,1e-9*L.empty.accelMps2);
 if(Number.isFinite(L.empty.rangeM))assert.ok(L.full.rangeM<=L.empty.rangeM);
 assert.equal(S0.planned,null,'no planned load, no planned figures');
});

test('save and load: plannedAir/plannedGround round-trip; old airWings/groundForces move to them with a notice',()=>{
 const o=C.serialize(loaded);assert.equal(o.airWings,undefined);assert.equal(o.plannedAir.length,2);assert.equal(o.plannedGround[0].count,500);
 const back=C.deserialize(plain(o));assert.deepEqual(plain(back.plannedAir).map(r=>r.count),[24,48]);assert.equal(back._plannedMigrated,undefined);
 const old=plain(C.serialize(base));old.airWings=plain(AIR);old.groundForces=plain(GROUND);const m=C.deserialize(old);
 assert.equal(m._plannedMigrated,true);assert.equal(m.airWings,undefined);assert.equal(m.plannedAir[1].count,48);assert.equal(m.plannedGround[0].count,500);
 assert.deepEqual(plain(C.designPlannedLoad(o).air.map(r=>r.type)),['xwing','tie_ln']);assert.equal(C.designPlannedLoad(C.serialize(base)),null);
});

test('a fleet row starts from the planned load, may differ, and the battle flies the row\'s actual load',()=>{
 const app=fs.readFileSync(path.join(root,'js/app.js'),'utf8'),cut=(a,b)=>{const s=app.indexOf(a),e=app.indexOf(b,s+1);assert.ok(s>=0&&e>s,a);return app.slice(s,e);};
 const cx=vm.createContext({R,C,voyDesign:()=>null,voyCarryFit:()=>({ok:false}),voySeq:0});
 vm.runInContext(cut('function voyPlannedLoad(','function voyDefaultCarried(')+cut('function voyDefaultCarried(','async function voyEnsureDesigns('),cx);
 const rec=data.designs.dreadnaught,info=rec.info;
 const none=vm.runInContext('voyPlannedLoad',cx)({info,planned:null},'empire');assert.deepEqual(plain(none),{air:[],carried:[],ground:[]});
 /* 2026-12-16 #117 expectation changed (user「1人あたりの容積に加算」: mess 1.5 + recreation 1.0 m³ a head): the Dreadnought example's crew
    now fills its crew zones (210 short), so its stored troopCap is 0 (was 664) and the troop row would be empty for lack of room, not
    because the planned load is ignored. The row is read with troop room given, so this still checks that the ground rows come from the planned load. */
 const P=C.designPlannedLoad(C.serialize(loaded)),row=vm.runInContext('voyPlannedLoad',cx)({info:{...info,troopCap:Math.max(info.troopCap||0,664)},planned:P},'empire');
 assert.ok(row.air.length>0,'craft rows from the planned load');assert.ok(row.ground.length>0,'troops from the planned load');
 assert.match(cut('async function voyObAddShip(','function voyBindSetup('),/voyPlannedLoad\(d,/);assert.match(cut('async function voyOpenWithCurrent(','window.addEventListener('),/voyPlannedLoad\(\{\.\.\.d, planned: C\.designPlannedLoad\(ship\)\}/,'the board\'s design: its planned load as it is now');
 assert.match(cut('async function voyPrepare(','const voyShort ='),/planned:\s*C\.designPlannedLoad\(/);
 // The battle reads the row, not the design: an empty row flies nothing, a row of 12 X-wings flies them.
 const mk=air=>R.createWorld({mode:'test',region:'kuat',seed:3,sensors:false,designs:[{...rec,plannedAir:plain(AIR)}],sides:[{faction:'republic',ai:false},{faction:'empire',ai:false}],fleets:[[{design:'dreadnaught',air}],[]]});
 assert.equal(mk([]).squads.size,0);const w=mk([{craft:'xwing',n:12}]);assert.equal([...w.squads.values()].reduce((n,q)=>n+q.n0,0),12);
});

test('the planned-load panel, its warnings and the migration notice read in English',()=>{
 const context=vm.createContext({navigator:{language:'en-US'}});
 for(const file of ['data/reference.js','data/imperial2.js','data/fleet.js','js/core.js','js/lang-en.js','js/i18n.js'])vm.runInContext(fs.readFileSync(path.join(root,file),'utf8'),context,{filename:file});
 const app=fs.readFileSync(path.join(root,'js/app.js'),'utf8'),a=app.indexOf('let plannedSaves=null;')/* 2026-12-17 #144 (user「今の無いはずの航空機を搭載する想定はやめて」): was 'const PLANNED_PRESETS', now the scale editor's first line because the catalogue presets are gone */,b=app.indexOf('function plannedEdit(',a);assert.ok(a>0&&b>a);
 const jp=/[぀-ヿ㐀-鿿]/,t=s=>{const o=context.KSI18n.t(s);assert.doesNotMatch(o,jp,s+' => '+o);};
 vm.runInContext(`const C=Core,esc=s=>String(s),num=(v,d)=>Number(v).toFixed(d||0),fMass=t=>Number(t).toFixed(1)+' t',ja=v=>String(Math.round(v));var ship,S;`+app.slice(a,b),context);
 const s=vm.runInContext('Core.deserialize',context)(JSON.parse(JSON.stringify(C.serialize(loaded))));
 context.ship=s;vm.runInContext('ship=globalThis.ship;S=Core.computeStats(ship);',context);
 const html=vm.runInContext('plannedLoadHTML()',context);assert.match(html,/想定搭載/);
 for(const text of html.split(/<[^>]*>/))if(text.trim())t(text.trim());for(const m of html.matchAll(/aria-label="([^"]*)"/g))t(m[1]);
 for(const w of vm.runInContext('S.warnings',context).filter(w=>/^planned/.test(w.code||'')))t(w.text);
 const toast=app.match(/この設計の航空隊・地上部隊を「想定搭載」に移しました[^`'"]*/);assert.ok(toast);t(toast[0]);
});

// 2026-12-15 reviews (physics, regression): the paths the first version got wrong or left untested.
test('one sortie of a designed craft, through the saved snapshot: its rounds by its stations, its gas and fuel by its own figures',()=>{
 // 2026-12-15 physics re-review: built through designCraftSnapshot and normalizeAirWings (the path a saved row takes), not a hand-made row.
 const f=C.newShip({L:20,W:12,H:6},'Planned fighter');f.shipClass='starfighter';f.fits=[{id:1,k:'claser',p:[5,3,0],a:0,ped:0,base:0,low:0,float:false},{id:2,k:'ctorp',p:[5,3,1],a:0,ped:0,base:0,low:0,float:false}];f.nextId=3;
 const snap=C.designCraftSnapshot(f,C.computeStats(f),'save:planned-fighter'),c=snap.craft;
 const ship=U.ship(C);ship.plannedAir=[{name:'D',count:10,design:snap}];const L=C.computeStats(ship).planned;
 const cls=k=>/torp/.test(k)?'torpedo':/bomb/.test(k)?'bomb':'missile'/* as ordnanceClass in Core */,want={torpedo:0,missile:0,bomb:0};for(const x of C.craftOrdnance({stations:c.stations,load:c.load},c.load))want[cls(String(x.kind))]+=10*x.n*(cls(String(x.kind))==='torpedo'?C.PLANNED_STORES.torpedoSorties:cls(String(x.kind))==='bomb'?C.PLANNED_STORES.bombSorties:C.PLANNED_STORES.missileSorties);
 assert.ok(want.torpedo>0,'the craft carries torpedoes');assert.deepEqual(plain(L.need.rounds.byKind),want);
 near(L.need.gas.m3,c.systems.laserGasSeconds*c.systems.gasTTs/C.LASER_GAS_TT_M3*10,1e-9,'gas');assert.deepEqual(plain(L.missing.gas),[],'a designed craft\'s gas is known');
 assert.equal(C.plannedSortie({type:'xwing',count:1}).gasM3,null,'a catalogue craft: unknown');
 // a snapshot's own drives decide maintenance
 assert.deepEqual(plain(C.airWingDrives({design:{craft:{shield:1,hyper:2}}})),{shield:true,hyper:true});
 // planned-full takes the craft fuel (it rides in the free stores, which weigh nothing in the design's mass)
 near(L.addT,L.craftT+L.peopleT+L.need.fuel.t,1e-9);
});
test('a carried ship is no part of the air wing or of its sorties; a row keeps its pilots\' rank',()=>{
 const s=U.ship(C);s.plannedAir=[{name:'X',type:'xwing',count:12,pilotOfficer:false}];const a=C.normalizeAirWings(s.plannedAir);assert.equal(a[0].pilotOfficer,false);
 const r=C.plannedAirRows(s);assert.equal(r[0].pilotOfficer,false);assert.equal(C.airWingHeadcount(r).aircrewOfficers,0);
 const back=C.deserialize(plain(C.serialize(s)));assert.equal(back.plannedAir[0].pilotOfficer,false,'saved and read back');
 assert.deepEqual(C.plannedAirRows({plannedAir:[{name:'S',kind:'ship',count:2,dims:[40,20,10],ref:'save:x'}]}),[],'a carried ship keeps its own crew');
});
test('a design carried in another\'s hangar brings no planned load of its own; the planned load is not in the armour-area key',()=>{
 const raw=plain(C.serialize(loaded));assert.ok(raw.plannedAir.length);
 const bp=C.cleanDesignBlueprint(raw);assert.ok(bp);assert.equal(bp.plannedAir,undefined);assert.equal(bp.plannedGround,undefined);
 const core=fs.readFileSync(path.join(root,'js/core.js'),'utf8');assert.match(core,/k==='airWings'\|\|k==='groundForces'[^|]*\|\|k==='plannedAir'\|\|k==='plannedGround'\|\|k==='plannedStores'\|\|k==='structuralMaterial'/);/* 2026-12-16 #116: the design's store settings (plannedStores) are planned-load figures too, so they left the armour key beside plannedAir/plannedGround; the pattern names them *//* 2026-12-15 independent check: groundForces left the key too, so an older save keeps its armour record */
});
test('the crew zones are shared by the crew who live there, not the seats; a fleet row keeps the planned pilots\' rank',()=>{
 // 2026-12-15 physics re-review: people = crew in the living space + air wing + support; R.defaultAir copies pilotOfficer.
 const s=U.ship(C);s.plannedAir=[{name:'X',type:'xwing',count:24}];const S=C.computeStats(s),H=S.plannedHousing,A=S.plannedAirWing;
 near(H.people,(S.crewInLiving??S.crew)+A.total+A.support,1e-9);
 const rows=R.defaultAir({},'rebel',[{name:'X',type:'xwing',count:12,pilotOfficer:false}]);assert.ok(rows.length&&rows.every(r=>r.pilotOfficer===false));
 assert.equal(R.airWingPeople(rows).officers<R.airWingPeople(R.defaultAir({},'rebel',[{name:'X',type:'xwing',count:12}])).officers,true,'ratings for pilots');
});
// 2026-12-15 regression re-review: the planned load through the Worker's patchShip, an old ORBAT serial, the carried blueprint.
const withLoad=()=>{const s=C.deserialize(C.serialize(U.ship(C)));s.plannedAir=plain(AIR);s.plannedGround=plain(GROUND);return C.deserialize(C.serialize(s));};
test('patchShip drops an emptied planned load and keeps rows that only change in count',()=>{
 const ship=withLoad(),empty=plain(C.serialize(withLoad()));delete empty.plannedAir;delete empty.plannedGround;
 C.patchShip(ship,empty);assert.equal(ship.plannedAir,undefined);assert.equal(ship.plannedGround,undefined);
 assert.ok(!/plannedAir|airWings"\s*:\s*\[\s*\{/.test(JSON.stringify(C.serialize(ship))),'an emptied planned load stays empty after a save');
 const ship2=withLoad(),next=plain(C.serialize(withLoad()));const row0=ship2.plannedAir[0];next.plannedAir[0].count=12;
 C.patchShip(ship2,next);assert.equal(ship2.plannedAir[0].count,12);assert.equal(ship2.plannedAir[1].count,48);
 if(row0.id!=null)assert.equal(ship2.plannedAir[0],row0,'a row with an id is patched in place');
 assert.equal(plain(C.serialize(ship2)).plannedAir[0].count,12);
});
test('an old serial with airWings only moves to the planned load through deserialize and serialize (ORBAT path)',()=>{
 const old=plain(C.serialize(U.ship(C)));old.airWings=plain(AIR);old.groundForces=plain(GROUND);delete old.plannedAir;delete old.plannedGround;
 const s=C.deserialize(plain(old)),out=plain(C.serialize(s));
 assert.equal(out.airWings,undefined);assert.equal(out.groundForces,undefined);
 /* 2026-12-17 #144 (user「今の無いはずの航空機を搭載する想定はやめて」, answer「寸法と質量と中隊数」): was [type, count] = ['xwing',24],['tie_ln',48];
    now the catalogue rows become scale rows (no type, the type's box as dims, the same count) because the planned load holds scales only. */
 const scale=k=>plain(C.craftDims(k));assert.deepEqual(out.plannedAir.map(r=>[r.type,r.dims,r.count]),[[undefined,scale('xwing'),24],[undefined,scale('tie_ln'),48]]);assert.equal(out.plannedGround[0].count,500);
 assert.deepEqual(plain(C.designPlannedLoad(s)),plain(C.designPlannedLoad(C.deserialize(plain(out)))),'a second load gives the same planned load');

 // 2026-12-15 independent save check: a null new key or a file with only plannedGround reads the old air rows too, and says so.
 const mixed=plain(old);mixed.plannedAir=null;mixed.plannedGround=plain(GROUND);const m=C.deserialize(mixed);
 assert.equal(m._plannedMigrated,true);assert.deepEqual(plain(C.serialize(m)).plannedAir.map(r=>[r.type,r.dims,r.count]),[[undefined,scale('xwing'),24],[undefined,scale('tie_ln'),48]])/* 2026-12-17 #144: was [type,count], now scale rows as above */;
 assert.equal(plain(C.serialize(m)).plannedGround[0].count,500,'the new ground rows win; nothing is doubled');
});
test('designPlannedLoad hands out copies: editing the fleet row leaves the design alone',()=>{
 const s=withLoad(),p=C.designPlannedLoad(s);const rows=p.air||p.plannedAir||Object.values(p).find(Array.isArray);
 assert.ok(Array.isArray(rows)&&rows.length);rows[0].count=1;assert.equal(s.plannedAir[0].count,24);
});
test('the carried blueprint keeps crewProfile and drops the planned load',()=>{
 const s=withLoad();s.crewProfile='automated';const o=plain(C.serialize(s));assert.equal(o.crewProfile,'automated');const bp=C.cleanDesignBlueprint(o);
 assert.ok(bp);assert.equal(bp.plannedAir,undefined);assert.equal(bp.plannedGround,undefined);
 assert.equal(bp.crewProfile,'automated','an automated craft stays automated when carried (missing since #111)');
});
