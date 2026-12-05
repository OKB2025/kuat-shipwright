// E-11 (2026-12-05, audit docs/judgment-audit-2026-12-04.md): what a sensor or a command room does is a mark on the part, not its name.
// Before, the name decided: a sensor named with 通信 and no word for sensing was a communications mast (no sensing, no tracking channel),
// a command room named ドロイド制御 directed squadrons by its volume, and the battle told a tractor-beam controller by its module's name
// (the part's name), so a renamed controller tracked targets in battle. Now p.comms / p.droidControl are set in the part panel; designs
// saved before the marks (no partRoleVersion) and the example builders take them once from the names, by the old rule.
const path=require('node:path'),assert=require('node:assert/strict'),{test}=require('node:test');
const root=path.resolve(process.env.KS_TEST_ROOT||path.join(__dirname,'..'));
const {C}=require(path.join(root,'scripts/update-ship-examples.cjs')).loadRuntime(root);

function small(){
 const s=C.newShip({L:300,W:150,H:120,assembly:true},'Role marks');s.parts=[];s.fits=[];s.nextId=1;
 C.placePart(s,'struct',[150,50,0],[240,100,100],{form:'box'},false);C.placePart(s,'gen',[100,50,0],20,{},false);
 const mast=C.placePart(s,'sensor',[150,106,0],10,{},false);mast.label='通信マスト';
 const dome=C.placePart(s,'sensor',[80,106,0],10,{},false);dome.label='索敵ドーム';
 const room=C.placePart(s,'command',[200,50,0],50,{},false);room.label='ドロイド制御室';/* 125,000 m³: 5 squadrons more as a droid computer */
 return {s,mast,dome,room};
}
const saved=s=>JSON.parse(JSON.stringify(C.serialize(s)));
const byLabel=(s,l)=>s.parts.find(p=>p.label===l);

test('a design saved before the marks takes them from the names once, and keeps them saved',()=>{
 const {s}=small(),o=saved(s);delete o.partRoleVersion;for(const q of o.parts){delete q.comms;delete q.droidControl;}
 const t=C.deserialize(o);assert.equal(t.partRoleVersion,1);
 assert.equal(byLabel(t,'通信マスト').comms,true,'the old rule: 通信 and no word for sensing');assert.equal(byLabel(t,'索敵ドーム').comms,undefined);
 assert.equal(byLabel(t,'ドロイド制御室').droidControl,true);
 const back=saved(t);assert.equal(back.partRoleVersion,1);assert.equal(back.parts.find(q=>q.label==='通信マスト').comms,true);assert.equal(back.parts.find(q=>q.label==='ドロイド制御室').droidControl,true);});

test('after that the name does not decide: renamed parts keep their marks; a saved part without the mark is not communications gear whatever its name',()=>{
 const {s}=small(),o=saved(s);delete o.partRoleVersion;const t=C.deserialize(o);
 byLabel(t,'通信マスト').label='主センサー';byLabel(t,'ドロイド制御室').label='予備指揮室';
 const u=C.deserialize(saved(t));assert.equal(byLabel(u,'主センサー').comms,true);assert.equal(byLabel(u,'予備指揮室').droidControl,true);
 const v=C.deserialize(saved(small().s));/* a new design: partRoleVersion 1, no marks set */assert.equal(byLabel(v,'通信マスト').comms,undefined,'named 通信 but not marked');assert.equal(byLabel(v,'ドロイド制御室').droidControl,undefined);});

test('the figures follow the marks: communications gear gives no tracking channel or sensor suite; a droid computer directs squadrons by its volume',()=>{
 const stats=(comms,droid)=>{const {s,mast,room}=small();if(comms)mast.comms=true;if(droid)room.droidControl=true;C.syncCompartments(s);const S=C.computeStats(s);return {S,mods:C.fleetModules(s,S),mast:mast.id};};
 const a=stats(false,false),b=stats(true,false),c=stats(false,true);
 assert.ok(b.S.aaChannels<a.S.aaChannels||a.S.aaChannels===1,`channels ${a.S.aaChannels} → ${b.S.aaChannels}`);
 assert.ok(b.S.sens.ir<a.S.sens.ir,'the sensor suite loses the mast');
 assert.ok(c.S.airCtl>a.S.airCtl,`air control ${a.S.airCtl} → ${c.S.airCtl} with the droid computer`);
 const m=x=>x.mods.find(q=>q.part===x.mast);assert.equal(m(a).sense,'track');assert.equal(m(b).sense,'comms');assert.ok(m(a).trackVol>0);assert.ok(!(m(b).trackVol>0));
 assert.equal(C.trackingSensor(m(a)),true);assert.equal(C.trackingSensor(m(b)),false);});

test('the battle reads the mark, and an older profile its module name as before',()=>{
 const T=C.trackingSensor;
 assert.equal(T({k:'sensor',sense:'track',name:'トラクタービーム管制装置（改名）'}),true,'a profile of 48: the mark, whatever the name');
 assert.equal(T({k:'sensor',sense:'tractor',name:'主センサー'}),false,'a renamed tractor-beam controller does not track');
 assert.equal(T({k:'sensor',sense:'comms',name:'索敵ドーム'}),false);
 assert.equal(T({k:'sensor',name:'トラクタービーム管制装置（ISD I 型）'}),false,'an older profile: by the name');assert.equal(T({k:'sensor',name:'通信マスト'}),false);assert.equal(T({k:'sensor',name:'追跡センサー'}),true);});

test('the examples carry the marks their names gave (ISD comms room; Lucrehulk and LH-3210 droid cores; tractor controllers by their equipment)',()=>{
 const isd=C.buildDesign('imperial');assert.equal(isd.partRoleVersion,1);
 const comms=JSON.parse(JSON.stringify(isd.parts.filter(p=>p.comms===true).map(p=>p.label)));assert.deepEqual(comms,['艦内・通信処理区画']);
 for(const p of isd.parts.filter(C.isTractorControl))assert.notEqual(p.comms,true,'a tractor-beam controller is not marked as communications gear');
 const luc=C.buildDesign('lucrehulk');assert.deepEqual(JSON.parse(JSON.stringify(luc.parts.filter(p=>p.droidControl===true).map(p=>p.label))),['ドロイド制御コンピューター・コア']);});
