// 2026-12-17 #144 (user「想定搭載は想定する航空機の規模を入れる、その規模に持ってる設計データを読み込ませられるというだけで今の無いはずの航空機を
// 搭載する想定はやめて」, answer「寸法と質量と中隊数」; 「地上部隊は部隊ごとに装備される重装備も想定して」, answer「部隊ごとに車両の規模と台数」;
// 「区画割のウィンドウは下ではなく左に、甲板メニューは別で分けて、想定搭載も別で分けて」「甲板メニューは完全に全面で」, answer「左に縦長・幅 30%」).
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict'),{test}=require('node:test');
const root=path.resolve(process.env.KS_TEST_ROOT||path.join(__dirname,'..'));
const cx=vm.createContext({console,performance});
for(const f of ['data/reference.js','data/imperial2.js','data/fleet.js','js/core.js'])vm.runInContext(fs.readFileSync(path.join(root,f),'utf8'),cx,{filename:f});
const C=vm.runInContext('Core',cx),plain=v=>JSON.parse(JSON.stringify(v));

test('a catalogue type row becomes a scale row (its box, its known figures, its drives) and keeps its count',()=>{
 // 2026-12-20 #163 C (user「機種表と航空機の価格表の後始末も進めて」): the catalogue keeps only landers, so the type row is a lambda
 // (2 seats, no rounds, shield and hyperdrive in CRAFT_DRIVES). Was: {type:'xwing',count:12}, its dims, spec.torpedoes 4, shield and hyper true.
 const {air}=C.plannedScaleRows(C.normalizeAirWings([{type:'c9979'/* 2026-12-28 expectation changed (user「設計のないLAAT/iはあるものに統合して」「4つもまとめて」, docs/table-craft-to-designs-2026-12-28.md): was lambda, a design now; the C-9979 is still a row of the table (88 seats, no drives of its own) */,count:12},{name:'箱',dims:[12,10,3],count:24,spec:{massT:10}}]),[]);
 assert.equal(air[0].type,undefined);assert.deepEqual(plain(air[0].dims),plain(C.craftDims('c9979')));assert.equal(air[0].count,12);
 assert.equal(air[0].spec.seats,88);assert.equal(air[0].spec.torpedoes,0);assert.equal(air[0].spec.missiles,0);assert.equal(air[0].shield,false);assert.equal(air[0].hyper,false);assert.notEqual(air[0].name,'航空隊 1','the type\'s name for a default name');
 assert.deepEqual(plain(air[1]),{...plain(C.normalizeAirWings([{name:'箱',dims:[12,10,3],count:24,spec:{massT:10}}])[0]),id:air[1].id},'a scale row is left as it is');
 const rows=C.plannedAirRows({plannedAir:air});assert.equal(rows[0].shield,false);assert.equal(C.plannedAirRows({plannedAir:[{name:'盾',dims:[12,10,3],count:4,shield:true,hyper:true}]})[0].shield,true,'a scale row that says it has one');assert.equal(rows[1].shield,false,'a scale row without drives');
});

// 2026-12-20 #163 C (user「何故設計にない機体の機種表が存在するのか」「機種表と航空機の価格表の後始末も進めて」): a row naming a retired type
// (a fighter of the old table) is not converted to a scale row: it is dropped when read, and the design counts the dropped rows (retiredCraftRows).
test('an old serial naming a retired craft type loads without that row and counts it',()=>{
 assert.ok(C.RETIRED_CRAFT_TYPES.has('xwing')&&C.RETIRED_CRAFT_TYPES.has('tie_ln'));assert.equal(C.normalizeAirWings([{type:'xwing',count:12}]).length,0);
 const s=C.newShip({L:600,W:200,H:100},'T'),o=plain(C.serialize(s));o.plannedAir=[{name:'X',type:'xwing',count:12},{name:'L',type:'c9979'/* 2026-12-28 expectation changed (user「設計のないLAAT/iはあるものに統合して」「4つもまとめて」, docs/table-craft-to-designs-2026-12-28.md): was lambda */,count:4},{name:'T',type:'tie_ln',count:24}];
 const b=C.deserialize(o);assert.equal(b.retiredCraftRows,2);assert.equal(b.plannedAir.length,1);assert.equal(b.plannedAir[0].count,4);assert.deepEqual(plain(b.plannedAir[0].dims),plain(C.craftDims('c9979')));
 const old=plain(C.serialize(s));delete old.plannedAir;old.airWings=[{name:'X',type:'xwing',count:12}];const m=C.deserialize(old);
 assert.equal(m.retiredCraftRows,1,'the old airWings key too');assert.equal(m.plannedAir,undefined,'nothing left to plan');
 assert.equal(C.deserialize(plain(C.serialize(b))).retiredCraftRows,undefined,'a second load has nothing to drop');
});

test('heavy equipment: cleaned, expanded to vehicle rows of the unit, weighed in the planned figures',()=>{
 const g=C.normalizeGroundForces([{kind:'troops',count:200,heavy:[{name:'戦車',dims:[10,5,4],massT:60,count:12},{dims:[3,2,2],count:4},{dims:[-1,2,2],count:3}]}]);
 assert.equal(g[0].heavy.length,2,'a bad scale is dropped');assert.equal(g[0].heavy[0].massT,60);assert.equal(g[0].heavy[1].massT,undefined);
 const x=C.expandGroundForces(g);assert.equal(x.length,3);const v=x.filter(r=>r.kind==='vehicle');
 assert.deepEqual(plain(v.map(r=>r.count)),[12,4]);assert.equal(v[0].unit,g[0].id);assert.equal(v[0].size,C.vehicleStowSize([10,5,4]));
 assert.ok(C.normalizeGroundForces([{kind:'troops',count:1,heavy:Array.from({length:40},()=>({dims:[1,1,1],count:1}))}])[0].heavy.length<=C.GROUND_HEAVY_LIMIT);
 const s=C.newShip({L:600,W:200,H:100},'T');s.plannedGround=plain(g);const P=C.computeStats(s).planned;
 assert.ok(P.craftT>=60*12-1e-9,'the tanks\' 720 t are carried');// 2026-12-27 (expectation changed; user「各艦の地上車両の重量やその補給物資も想定搭載で出させて」): a vehicle without a mass is weighed by an estimate that says so. Was: named in missing.mass and not weighed.
 assert.deepEqual(plain(P.missing.mass),[]);assert.deepEqual(plain(P.vehicleRows.map(r=>[r.count,r.source])),[[12,'given'],[4,'near']]);assert.ok(P.vehicleRows[1].massT>0&&P.vehicleT>720);
 const D=C.designPlannedLoad(s);assert.ok(D.ground.some(r=>r.kind==='vehicle'&&r.count===12),'the ORBAT gets the vehicles as flat rows');
});

test('an old standalone vehicle row becomes a unit with that heavy equipment, through deserialize',()=>{
 const s=C.newShip({L:600,W:200,H:100},'T'),o=plain(C.serialize(s));o.plannedGround=[{kind:'vehicle',type:'atat',count:2},{kind:'troops',count:100}];
 const b=C.deserialize(o),u=b.plannedGround.find(r=>r.heavy);
 assert.ok(u&&u.kind==='troops'&&u.heavy[0].count===2);assert.deepEqual(plain(u.heavy[0].dims),plain(C.groundDims({type:'atat'})));
 assert.ok(!b.plannedGround.some(r=>r.kind==='vehicle'));
 const again=C.deserialize(plain(C.serialize(b)));assert.deepEqual(plain(again.plannedGround),plain(b.plannedGround),'a second load changes nothing');
});

test('the windows: zones on the left, decks and the planned load each in a full-screen window of their own',()=>{
 const app=fs.readFileSync(path.join(root,'js/app.js'),'utf8'),css=fs.readFileSync(path.join(root,'js/design-ui.css'),'utf8');
 assert.match(app,/data-design-open="decks">甲板</);assert.match(app,/data-design-open="planned">想定搭載</);
 const z0=app.indexOf('function zonesHTML(');assert.ok(z0>0);const z=app.slice(z0,app.indexOf('\n}',z0));assert.doesNotMatch(z,/decksHTML\(\)/,'the decks are no longer under the zones');
 const sx=(app.match(/const specExtrasHTML\s*=[^\n]*/)||[''])[0];assert.ok(sx.length>30,'specExtrasHTML found');assert.doesNotMatch(sx,/plannedLoadHTML\(\)/);
 assert.match(css,/#dock\[data-design-layout="zones"\]\{top:58px;[^}]*left:max\(8px,var\(--sa-left\)\);right:auto;width:clamp\(260px,30cqw,520px\)/);
 assert.match(css,/#dock:is\(\[data-design-layout="decks"\],\[data-design-layout="planned"\]\)\{position:fixed;z-index:58;inset:/);
 const ui=app.slice(app.indexOf('let plannedSaves=null;'),app.indexOf('function plannedEdit('));
 assert.doesNotMatch(ui,/CRAFT_TYPES|PLANNED_PRESETS|VEHICLE_TYPES/,'no catalogue craft, presets or vehicle types to choose');
 assert.match(app,/C\.designCraftSnapshot\(asset\.design,asset\.stats,source\)/,'a saved design of the player\'s own is loaded as a snapshot');
});

// 2026-12-17 physics review (FAIL 1, 3, 4): the conversion keeps the checks of an old save as they were.
test('converted rows keep a transport\'s lift, the combat role, one group per type and the troops a vehicle carries',()=>{
 const s=C.newShip({L:900,W:300,H:150},'T');
 // 2026-12-20 #163 C (user「機種表と航空機の価格表の後始末も進めて」): the combat rows of one type are LAAT/i gunships (role gunship, a
 // combat role) for the retired X-wing. Was: {id:'a',name:'X1',type:'xwing',count:6},{id:'b',name:'X2',type:'xwing',count:6}.
 // 2026-12-28 expectation changed (user「設計のないLAAT/iはあるものに統合して」「4つもまとめて」, docs/table-craft-to-designs-2026-12-28.md): the LAAT/i, the Sentinel and the barge are designs now. The combat rows are LAAT/i scale rows as an older file
 // holds them (converted before), the landers the two types left in the table. Was: laat 6 and 6, sentinel 4, barge 2 by type.
 const gun={dims:[17.69,17,6.94],lift:{troops:30,size:.072,box:[1.5,1.5,4.57]},role:'gunship',group:'laat'};
 s.plannedAir=[{id:'a',name:'L1',...gun,count:6},{id:'b',name:'L2',...gun,count:6},{id:'c',name:'S',type:'c9979',count:1},{id:'d',name:'B',type:'chi',count:1}];
 s.plannedGround=[{id:'t',kind:'troops',count:300},{id:'v',kind:'vehicle',type:'atat',count:2},{id:'w',kind:'vehicle',type:'speeder',count:12}];
 const before=C.computeStats(s),back=C.deserialize(plain(C.serialize(s))),after=C.computeStats(back);
 assert.ok(back.plannedAir.every(r=>!r.type),'converted');assert.equal(back.plannedAir.find(r=>r.id==='c').role,'lander');
 const pick=S=>plain({lift:S.plannedAviation?.lift&&{troops:S.plannedAviation.lift.troops,inVeh:S.plannedAviation.lift.troopsInVehicles,veh:S.plannedAviation.lift.vehicleSize,loaded:S.plannedAviation.lift.loadedSize},combat:S.plannedAviation?.combatDeployable,maint:S.plannedAirWing?.maintenance,sq:S.plannedAirWing?.squadrons,aircrew:S.plannedAirWing?.aircrew});
 assert.deepEqual(pick(after),pick(before),'the same lift, combat craft and air-wing headcount after the conversion');
 assert.ok(pick(before).sq===1+1+1,'two LAAT/i rows of 6 are one squadron, as before (lift is 0 here: this bare ship has no hangar zones)');
 // the same rows through the stowage the stats use (aviationStatus), with a bay with doors that takes them, so the lift is not zero
 // (physics re-review: the ship above has no hangar, so its lift was 0 on both sides)
 const bays=[{id:0,dims:[600,500,150],capacity:20000,connected:true,vol:4.5e7,doors:[[450,140]]}];
 const stow=sh=>{const air=C.normalizeAirWings(sh.plannedAir).map(r=>({...r,kind:'craft',dims:r.dims||C.airWingDims(r)})),veh=C.expandGroundForces(sh.plannedGround).filter(r=>r.kind==='vehicle').map(r=>({...r,kind:'vehicle',dims:C.groundDims(r),size:r.size}));const st=C.stowLoad(bays,air,veh);return plain({troops:st.lift.troops,inVeh:st.lift.troopsInVehicles,loaded:st.lift.loadedSize,veh:st.lift.vehicleSize,combat:st.wings.filter(C.isCombatRow).reduce((n,w)=>n+w.deployable,0),dep:st.wings.reduce((n,w)=>n+w.deployable,0),vehLoaded:st.vehicles.map(v=>v.loaded)});};
 const sb=stow(s),sa=stow(back);
 assert.ok(sb.troops>0&&sb.inVeh>0&&sb.loaded>0&&sb.combat>0,'lift, troops in vehicles, loaded vehicles and combat craft are not zero: '+JSON.stringify(sb));
 assert.deepEqual(sa,sb,'the same through the stowage after the conversion');if(process.env.KS_PRINT)console.log('stow',JSON.stringify(sb));
 // a scale row's lift needs a hold box; a hand-made lift without one carries troops only (no TypeError in the stowage sort)
 assert.deepEqual(plain(C.cleanScaleLift({troops:5,size:3})),{troops:5,size:0,box:null});assert.doesNotThrow(()=>C.stowLoad(bays,C.normalizeAirWings([{name:'a',dims:[10,5,3],count:2,lift:{troops:5,size:3}},{name:'b',dims:[10,5,3],count:2,lift:{troops:5,size:3}}]).map(r=>({...r,kind:'craft'})),[{id:'v',kind:'vehicle',dims:[3,2,2],size:.1,count:1}]));
 // an absurd value that overflows the rounding is dropped, not kept as Infinity
 assert.equal(C.cleanPlannedSpec({massT:1e305,seats:2}).massT,undefined);assert.equal(C.normalizeGroundForces([{kind:'troops',count:1,heavy:[{dims:[3,2,2],massT:1e305,count:1}]}])[0].heavy[0].massT,undefined);
 // no cap on a heavy entry's mass: the same as an air row's design mass
 const g=C.normalizeGroundForces([{kind:'troops',count:1,heavy:[{dims:[100,50,40],massT:3e7,count:1}]}]);assert.equal(g[0].heavy[0].massT,3e7);assert.equal(C.cleanPlannedSpec({massT:3.2e7,fuelT:2e7}).massT,3.2e7,'a scale row keeps a ship-sized mass (no 1e7 cap)');assert.equal(C.cleanPlannedSpec({massT:3.2e7,fuelT:2e7}).fuelT,2e7);
});

// 2026-12-17 physics review FAIL (third pass): unloading a design must not change the need; a scale row of no rounds is unknown, not 0;
// seats as large as a design's crew; a carried ship's row has no squadron or mass inputs; a loaded vehicle design drops the old riders.
test('unloading a design keeps its rounds, gas, fuel, mass and seats, and leaves figures the user typed',()=>{
 const f=C.newShip({L:20,W:12,H:6},'Planned fighter');f.shipClass='starfighter';f.fits=[{id:1,k:'claser',p:[5,3,0],a:0,ped:0,base:0,low:0,float:false},{id:2,k:'ctorp',p:[5,3,1],a:0,ped:0,base:0,low:0,float:false}];f.nextId=3;
 const snap=C.designCraftSnapshot(f,C.computeStats(f),'save:planned-fighter'),c=snap.craft;
 const ship=C.newShip({L:600,W:200,H:100},'T'),fig=air=>{ship.plannedAir=plain(air);return C.computeStats(ship).planned;};
 const row=C.normalizeAirWings([{name:'D',count:12,design:snap}])[0],before=fig([row]);
 assert.ok(before.need.rounds.byKind.torpedo>0,'the design carries torpedoes');
 const sp=C.plannedUnloadSpec(row),{design,...rest}=row,after=fig([{...rest,spec:sp}]);
 assert.deepEqual(plain(after.need.rounds),plain(before.need.rounds),'rounds unchanged');
 for(const k of ['gas','fuel'])assert.ok(Math.abs(after.need[k].m3-before.need[k].m3)<=1e-6*Math.max(1,before.need[k].m3),k);
 assert.ok(Math.abs(after.craftT-before.craftT)<=1e-6*before.craftT,'mass unchanged');assert.equal(sp.seats,c.crew);
 assert.deepEqual(plain(after.missing),{mass:[],fuel:[],gas:[],rounds:[]});
 const typed=C.plannedUnloadSpec({...row,spec:{massT:99,seats:3,missiles:5}});assert.equal(typed.massT,99);assert.equal(typed.seats,3);assert.equal(typed.missiles,5);
 // As the app's unload button does: the drives as flags, then the spec (physics review 2026-12-17, 4th pass): people and full mass unchanged.
 const dr=C.airWingDrives(row),app={...rest,spec:sp,shield:!!dr.shield,hyper:!!dr.hyper},viaApp=fig([app]);
 assert.ok(Math.abs(viaApp.peopleT-before.peopleT)<=1e-9*Math.max(1,before.peopleT),'peopleT');assert.ok(Math.abs(viaApp.full.massT-before.full.massT)<=1e-9*before.full.massT,'full mass');
 assert.deepEqual(plain(C.plannedUnloadSpec({name:'x',dims:[1,1,1],count:1})),null,'no design: blanks stay unknown');
 assert.equal(C.cleanPlannedSpec({seats:5000}).seats,5000,'seats above the old 1000 cap, as a design\'s crew may be');
});
test('a scale row with no round count is named as unknown; one with any count is not',()=>{
 const ship=C.newShip({L:600,W:200,H:100},'T');ship.plannedAir=[{name:'空欄',dims:[12,10,4],count:12},{name:'弾あり',dims:[12,10,4],count:12,spec:{missiles:0}}];
 const P=C.computeStats(ship);assert.deepEqual(plain(P.planned.missing.rounds),['空欄']);assert.ok(P.warnings.some(w=>w.code==='planned-missing'&&/弾/.test(w.text)&&/空欄/.test(w.text)));
});
test('the app: a carried ship row hides squadrons and mass; a vehicle design drops the old riders; unloading goes through plannedUnloadSpec',()=>{
 const app=fs.readFileSync(path.join(root,'js/app.js'),'utf8');
 assert.match(app,/r\.kind==='ship'[^?]*\?` · <small>\$\{num\(r\.count\)\} 隻<\/small>`:/);
 assert.match(app,/想定搭載：車両の設計を読み込む',\(\)=>\{h\.design=design;delete h\.troops;/);
 assert.match(app,/想定搭載：設計を外す',\(\)=>\{[^}]*C\.plannedUnloadSpec\(r\)/);
});
