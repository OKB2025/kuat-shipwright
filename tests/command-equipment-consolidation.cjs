// v24 One set of Imperial-class command equipment and the Venator's two bridges, under the user's names.
// 2026-12-05 expectation changes (review items):
// - the Venator's two bridges (分散式艦橋航空・航行) are retired (user「ヴェネターの艦橋パーツも使ってないので破棄して」); a saved one loads as a
//   plain box (third test).
// - stale before this change (both tests failed at bad3bcae): the antenna became the tractor beam control units, I and II (2026-11-23, user
//   「中央のアンテナは通信システムではなくトラクタービーム管制装置」), and the Imperial fire-control device became a part (2026-12-04, user
//   「ISDの射撃管制装置はまだ部品化されてないの？」). The lists and labels below follow those decisions.
// - 2026-12-24 #209 (user「統合艦橋も廃止。」): the 大型統合艦橋 is no catalogue entry any more; a saved one loads as an ordinary structure of the same look filled with
//   command zone (tests/integrated-bridge-retired-2026-12-24.cjs), so the lists below have no bridge and no part carries equipmentId isdBridge.
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict'),{test}=require('node:test');
const root=path.resolve(process.env.KS_TEST_ROOT||path.join(__dirname,'..')),cx=vm.createContext({console,performance});
for(const f of ['data/reference.js','data/imperial2.js','data/fleet.js','js/core.js'])vm.runInContext(fs.readFileSync(path.join(root,f),'utf8'),cx,{filename:f});
const C=vm.runInContext('Core',cx);
test('the command catalogue offers each dome and antenna once, and no bridge',()=>{
 const names=Object.values(C.EQUIPMENT).filter(d=>!d.catalogHidden&&['bridge','support'].includes(d.group)).map(d=>d.name).sort();
 assert.deepEqual(names,['ISD-72x複合センサドーム','トラクタービーム管制装置（ISD I 型）','トラクタービーム管制装置（ISD II 型）','射撃管制装置（ISD 型）'].sort());
 for(const id of ['isdh_bridge','isdh_sensor_port','isdh_sensor_stbd','isdh_mast','ven_bridge_port','ven_bridge_stbd'])assert.equal(Object.hasOwn(C.REFERENCE_ASSETS,id),false,id);
 for(const id of ['venAirBridge','venNavBridge','isdBridge'])assert.equal(Object.hasOwn(C.EQUIPMENT,id),false,id);
});
test('saved hammerhead bridge, domes and antenna load as the one Imperial set in place',()=>{
 const ship=C.newShip({L:2000,W:600,H:300},'migration');ship.parts=[];const saved=C.serialize(ship);let id=900;
 for(const [asset,k] of [['isdh_bridge','struct'],['isdh_sensor_port','sensor'],['isdh_sensor_stbd','sensor'],['isdh_mast','sensor']])saved.parts.push(k==='struct'?{id:id++,k,c:[1000,300,0],s:[100,200,60],form:'reference',label:'旧部品',skinAsset:asset,equipmentId:'isdhBridge'}:{id:id++,k,c:[1000,360,0],d:30,label:'旧部品',skinAsset:asset,skinSize:[30,30,30],equipmentId:'isdhSensor'});
 const loaded=C.deserialize(saved),by=a=>loaded.parts.filter(p=>p.skinAsset===a);
 assert.equal(by('isd_bridge').length,1);assert.equal(by('isd_bridge')[0].label,'大型統合艦橋');assert.equal(by('isd_bridge')[0].equipmentId,undefined);assert.equal(by('isd_bridge')[0].zoneFill,'command');assert.equal(by('isd_sensor_port')[0].label,'ISD-72x複合センサドーム');assert.equal(by('isd_tractor_i')[0].label,'トラクタービーム管制装置（ISD I 型）');
 assert.deepEqual(Array.from(by('isd_bridge')[0].c),[1000,300,0],'the part keeps its place');
});
test('a saved Venator bridge loads as a plain box in its place, with no model and no command',()=>{
 const ship=C.newShip({L:1100,W:500,H:250},'migration');ship.parts=[];const saved=C.serialize(ship);
 saved.parts.push({id:900,k:'struct',c:[400,200,-40],s:[30,20,12],form:'reference',label:'分散式艦橋航空',skinAsset:'ven_bridge_port',equipmentId:'venAirBridge',taper:0});
 saved.parts.push({id:901,k:'struct',c:[400,200,40],s:[30,20,12],form:'reference',label:'分散式艦橋航行',skinAsset:'ven_bridge_stbd',equipmentId:'venNavBridge',taper:0});
 const loaded=C.deserialize(saved);
 for(const [id,label,z] of [[900,'分散式艦橋航空',-40],[901,'分散式艦橋航行',40]]){const p=loaded.parts.find(p=>p.id===id);
  assert.ok(p,String(id));assert.equal(p.k,'struct');assert.equal(p.form,'box');assert.equal(p.label,label);assert.equal(p.skinAsset,undefined);assert.equal(p.equipmentId,undefined);
  assert.deepEqual(Array.from(p.c),[400,200,z],'the part keeps its place');assert.deepEqual(Array.from(p.s),[30,20,12],'and its size');assert.equal(C.structureZoneFill(p),null,'no command of its own');/* was C.bridgeBodyRole(p)===null: no structure commands by its shape any more (#209) */}
});
