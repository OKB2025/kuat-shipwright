// 2026-12-08 #82 storage zone contents (user「貯蔵庫の内容編集が欲しい。ミサイルやガス、乗員物資等」「設計で区画ごと」「レーザーガスの予備ではなく
// レーザーガスを貯蔵区画に統合」「酸素(1人あたり一日1kg)水分(2.5kg)食事(0.7kg乾燥ベース)…これで行動日数を計算する」「戦闘の合間だけ」「乗員が減っていく」
// 「生命維持装置は要員区画や乗員区画に含まれるとして廃止」「質量に関しては燃料も弾も物資も使っても変わらない形にして」; docs/storage-contents-2026-12-08.md).
const assert=require('node:assert/strict'),path=require('node:path'),{test}=require('node:test');
const {C,R}=require('../scripts/update-ship-examples.cjs').loadRuntime(process.env.KS_TEST_ROOT||path.resolve(__dirname,'..'));
const {storageZone,loadStore,loadGas}=require('./helpers/store-gas.cjs');
const plain=x=>JSON.parse(JSON.stringify(x)),near=(a,b,rel=1e-9,msg)=>assert.ok(Math.abs(a-b)<=Math.abs(b)*rel+1e-12,msg||`${a} != ${b}`);
// A 400 m ship: parts in an empty zone (x 100-240 m), a crew zone aft of x = 300 m, a storage zone made by the helper.
const mk=()=>{const s=C.newShip({L:400,W:120,H:60},'Stores');const z=C.zoneSplit(s,1,0,300);C.zoneSetKind(s,z.ids[1],'crew');s.parts=[{id:1,k:'gen',c:[200,30,0],d:20},{id:2,k:'fuel',c:[150,30,0],d:10}];s.fits=[];s.nextId=100;return s;};
const gun=s=>{const top=C.rayEnv(s,[200,500,0],[0,-1,0],{});s.fits.push({id:30,k:'stl',p:Array.from(top.p),n:[0,1,0],a:2});C.remount?.(s);};

test('the rates and densities: 1 kg oxygen, 2.5 kg water, 0.7 kg dried food a person a day, stowed as liquids and compressed food',()=>{
 assert.equal(C.CREW_SUPPLY.oxygenKg,1);assert.equal(C.CREW_SUPPLY.waterKg,2.5);assert.equal(C.CREW_SUPPLY.foodKg,.7);near(C.CREW_SUPPLY_KG_DAY,4.2);
 near(C.CREW_SUPPLY_M3_DAY,1/1141+2.5/1000+.7/800);near(C.STORE_KINDS.supply.tM3,4.2/(1/1141+2.5/1000+.7/800)/1000);
 near(C.STORE_KINDS.gas.tM3,22.59-.30);near(C.STORE_KINDS.rounds.tM3,C.SPARE_ROUND.massT/C.SPARE_ROUND.volumeM3);assert.equal(C.STORE_USABLE,.4);
 assert.equal(C.PARTS.lifeSupport.retired,true);assert.equal(C.PARTS.laserGas.retired,true);assert.equal(C.CONSOLIDATED_PARTS.lifeSupport,'obsolete');assert.equal(C.CONSOLIDATED_PARTS.laserGas,'obsolete');
});
test('a zone\'s shares: only a storage zone takes contents, shares stay within the room, and the design saves them',()=>{
 const s=mk(),id=storageZone(C,s),crew=C.zoneState(s).leaves.find(l=>l.kind==='crew').id;
 assert.equal(C.zoneSetContents(s,crew,{gas:.5}).ok,false,'a crew zone holds no stores');assert.equal(s.zoneContents,undefined);
 assert.equal(C.zoneSetContents(s,id,{gas:.2,rounds:.3,supply:.1}).ok,true);assert.deepEqual(plain(C.zoneContents(s,id)),{gas:.2,rounds:.3,supply:.1,free:1-.2-.3-.1});
 C.zoneSetContents(s,id,{gas:.8,rounds:.8,supply:.4,junk:9});const c=C.zoneContents(s,id);near(c.gas+c.rounds+c.supply,1,1e-9,'more than the room is scaled down to it');near(c.gas,.4);near(c.supply,.2);assert.equal(c.junk,undefined);
 C.zoneSetContents(s,id,{gas:-1,rounds:NaN,supply:'x'});assert.equal(s.zoneContents,undefined,'nothing loaded leaves no record');
 C.zoneSetContents(s,id,{gas:.25,supply:.5});const saved=plain(C.serialize(s));assert.deepEqual(saved.zoneContents,{[id]:{gas:.25,supply:.5}});
 const back=C.deserialize(plain(saved));assert.deepEqual(plain(C.zoneContents(back,id)),{gas:.25,rounds:0,supply:.5,free:.25});
 // a zone that is no longer storage loses its contents at the next save; hostile keys are not read
 C.zoneSetKind(s,id,'crew');assert.equal(C.serialize(s).zoneContents,undefined);
 const bad=C.deserialize({...plain(saved),zoneContents:{__proto__:{gas:1},constructor:{gas:1},'-3':{gas:1},[id]:{gas:'1',supply:2}}});assert.deepEqual(plain(bad.zoneContents),{[id]:{supply:1}});
});
test('what is loaded weighs by its density, counts as tank contents (no hull strength, no heat capacity), and takes the cargo room',()=>{
 const s=mk(),id=storageZone(C,s),S0=C.computeStats(s),u=C.storeTotals(s).usableM3;assert.ok(u>0);near(S0.cargoCapacity,u,1e-9,'an empty storage zone is all cargo');
 C.zoneSetContents(s,id,{gas:.1,rounds:.2,supply:.3});const S=C.computeStats(s),t=C.storeTotals(s);
 near(t.gasM3,u*.1);near(t.roundsM3,u*.2);near(t.supplyM3,u*.3);near(t.freeM3,u*.4);
 const want=u*.1*C.STORE_KINDS.gas.tM3+u*.2*C.STORE_KINDS.rounds.tM3+u*.3*C.STORE_KINDS.supply.tM3;near(t.massT,want);
 // the ship's own mass rises a little too: the repulsorlift is carried for the mass (C.REPULSORLIFT), 269 t for these 209,726 t
 near(S.tankContentT-S0.tankContentT,want,1e-9);const lift=S.mass-S0.mass-want;assert.ok(lift>0&&lift<want*.002,'the mass rises by the contents and the repulsorlift for them: '+lift);
 near(S.heat.massKg-S0.heat.massKg,lift*1000,1e-6,'the heat capacity leaves the contents out');near(S.hp,S0.hp,1e-9,'no tougher');
 near(S.cargoCapacity,u*.4,1e-9,'the free share is the cargo room');assert.equal(S.stores.spareRounds,Math.floor(u*.2/C.SPARE_ROUND.volumeM3+1e-9));
});
test('laser gas comes from the storage zones only; crew supplies give the days out',()=>{
 const s=mk();gun(s);const dry=C.computeStats(s);assert.equal(dry.craftSystems.laserGasSeconds,0);assert.ok(dry.warnings.some(w=>w.lv==='bad'&&/レーザーガスがありません/.test(w.text)&&w.targets?.[0]?.tab==='zones'));
 assert.ok(dry.warnings.some(w=>/乗員物資を積んでいません/.test(w.text)));assert.equal(dry.craftSystems.lifeSupportHours,0);
 // a retired laser-gas device gives nothing: it loads as a stand-in
 {const o=plain(C.serialize(s));o.parts.push({id:77,k:'laserGas',c:[100,30,0],d:4,room:[4,4,4]},{id:78,k:'lifeSupport',c:[110,30,0],d:2,room:[2,2,2]});const t=C.deserialize(o);assert.deepEqual(t.parts.filter(p=>p.id>=77).map(p=>p.k),['obsolete','obsolete']);assert.equal(C.computeStats(t).craftSystems.laserGasSeconds,0);}
 loadGas(C,s,50);loadStore(C,s,'supply',20);const S=C.computeStats(s),sys=S.craftSystems;assert.ok(sys.gasTTs>0&&sys.crew>0);
 near(sys.laserGasSeconds,50*C.LASER_GAS_TT_M3/sys.gasTTs,1e-9);near(S.supplyDays,20/C.CREW_SUPPLY_M3_DAY/sys.crew,1e-9);near(sys.lifeSupportHours,S.supplyDays*24,1e-9);
 assert.equal(S.warnings.some(w=>/乗員物資を積んでいません|レーザーガスがありません/.test(w.text)),false);
 const p=C.fleetProfile(S,s.name,s);assert.equal(p.profileVersion,65);near(p.systems.laserGasSeconds,sys.laserGasSeconds,1e-9);assert.equal(p.spareRounds,0);
});
test('a seated crew with no supplies has no limit of its own; with supplies aboard they limit it',()=>{
 const f=C.newShip({L:20,W:12,H:8},'Fighter');f.parts=[{id:1,k:'cockpit',c:[10,3,0],d:1,seats:1,room:[1.1,.7,1.2]},{id:2,k:'gen',c:[16,3,0],d:3}];f.nextId=3;
 const S=C.computeStats(f);assert.equal(S.craftSystems.crew,1);assert.equal(S.craftSystems.lifeSupportHours,null);assert.equal(S.warnings.some(w=>/乗員物資/.test(w.text)),false);
 loadStore(C,f,'supply',.01);const T=C.computeStats(f);near(T.craftSystems.lifeSupportHours,.01/C.CREW_SUPPLY_M3_DAY*24,1e-6);
});
const world=p=>{const w=R.createWorld({region:'kuat',seed:3,sensors:false,designs:[{key:'own',name:'Own',p:plain(p),info:{capital:false,sensor:1}},{key:'enemy',name:'Enemy',p:plain(p),info:{capital:false,sensor:1}}],sides:[{faction:'rebel',ai:false},{faction:'empire',ai:false}],fleets:[[{design:'own',air:[],ground:[],troops:0}],[{design:'enemy',air:[],ground:[],troops:0}]]});
 const [u,e]=[...w.units.values()];return {w,u,e};};
const profile=()=>{const s=mk();gun(s);loadGas(C,s,50);loadStore(C,s,'supply',20);loadStore(C,s,'rounds',60);const S=C.computeStats(s),p=plain(C.fleetProfile(S,s.name,s));assert.equal(p.spareRounds,20);
 p.modules=[...p.modules,{k:'launcher',name:'test launcher',size:10,share:0,at:.5,stock:8}];return p;};
test('on the strategic map the supplies run down by the crew aboard, and with none left the crew is lost over three days',()=>{
 const p=profile(),{w,u}=world(p),full=p.systems.lifeSupportHours*3600,cm=p.crewMax??p.crewNeed;assert.ok(full>0&&cm>0);
 R.shipStoresTick(w,3600);near(u.supplyS,full-3600*Math.min(1,u.crew/cm),1e-9);assert.equal(u.supplyOut,undefined);
 const crew0=u.crew;u.supplyS=10;R.shipStoresTick(w,3600);assert.equal(u.supplyS,0);near(u.crew,crew0-cm*3600/R.STORE_STARVE_S,1e-9);assert.equal(u.supplyOut,true);
 assert.equal(w.events.filter(x=>/乗員物資が尽きた/.test(x.text)).length>=1,true);const said=w.events.filter(x=>/乗員物資が尽きた/.test(x.text)&&x.text.startsWith(u.name)).length;
 R.shipStoresTick(w,3600);assert.equal(w.events.filter(x=>/乗員物資が尽きた/.test(x.text)&&x.text.startsWith(u.name)).length,said,'said once');
 R.shipStoresTick(w,R.STORE_STARVE_S);assert.equal(u.crew,0,'all lost after three days without');
 // the supply line asks for what is short and brings it back
 const nd=R.shipStoresNeed(u);near(nd.supplyT,full/86400*cm*C.CREW_SUPPLY_KG_DAY/1000,1e-9);R.shipStoresRefill(u,1);near(u.supplyS,full,1e-9);assert.equal(u.supplyOut,undefined);assert.equal(R.shipStoresNeed(u).supplyT,0);
});
test('spare rounds refill the launchers between battles only, in whole rounds, and the supply line replaces them',()=>{
 const p=profile(),{w,u}=world(p),i=p.modules.length-1;assert.equal(u.ammo[i],8);
 u.ammo[i]=3;w.battles.set(u.sys,{});R.shipStoresTick(w,1);assert.equal(u.ammo[i],3,'not during a battle in its system');assert.equal(u.spare,20);
 w.battles.delete(u.sys);R.shipStoresTick(w,1);assert.equal(u.ammo[i],8);assert.equal(u.spare,15);
 u.ammo[i]=0;u.spare=2.5;R.shipStoresTick(w,1);assert.equal(u.ammo[i],2);near(u.spare,.5);
 u.mods[i]=0;u.spare=20;R.shipStoresTick(w,1);assert.equal(u.ammo[i],2,'a lost launcher is not refilled');u.mods[i]=1;
 u.spare=5;near(R.shipStoresNeed(u).roundsT,15*R.SUPPLY.missile,1e-9);const nd=R.supplyNeeds(w,u,null);assert.ok(nd.stores>=15*R.SUPPLY.missile-1e-9);assert.ok(nd.total>=nd.stores);
 R.shipStoresRefill(u,1);assert.equal(u.spare,20);
});
test('the mass does not change as rounds are used: a squadron flies with its loadout as loaded',()=>{
 R.CRAFT.storeTestCraft={mass:10,ordMass:1};try{const s={craft:'storeTestCraft',ldg:[{n:4,mass:.5}],ammo:[4]};
  R.squadMassK(s);const k0=s.spK;near(k0,Math.pow(11/12,.34));s.ammo=[0];R.squadMassK(s);assert.equal(s.spK,k0,'the rounds used do not lighten it');}finally{delete R.CRAFT.storeTestCraft;}
});
