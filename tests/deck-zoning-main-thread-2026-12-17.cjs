'use strict';
/* 2026-12-17 #135 regression review round 6: the editor saves an Undo record on every edit and restores it on Undo, both on the interface thread.
   Deciding the deck zoning (a craft or a ship) measures the hull (shipBounds → referenceHullGeometry), so those saves read the class the Worker
   measured (ship._statsCraft, set by the editor from the statistics) and an Undo (deserialize {history:true}) counts no load conversion. The contents
   a design keeps are both sides of the zoning choice for every design, without asking its class. A load (no history) still counts what stops working. */
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict'),{test}=require('node:test');
const root=path.resolve(process.env.KS_TEST_ROOT||path.join(__dirname,'..'));
function guarded(){
 const context=vm.createContext({console,performance,__mainGuard:false,__mainBlocked:[]});
 const heavy=['shipBounds','referenceHullGeometry','hullGeo','structTriangles','partVolume','computeStats'];
 for(const file of ['data/reference.js','data/imperial2.js','data/user-examples.js','data/fleet.js','js/core.js']){let s=fs.readFileSync(path.join(root,file),'utf8');
  if(file==='js/core.js')for(const n of heavy){assert.ok(s.includes('function '+n+'('),n);s=s.replace('function '+n+'(',`function ${n}(...args){if(globalThis.__mainGuard)globalThis.__mainBlocked.push('${n}');return ${n}__real(...args);}\nfunction ${n}__real(`);}
  vm.runInContext(s,context,{filename:file});}
 return {C:vm.runInContext('Core',context),context};
}
const {C,context}=guarded();
const make=craft=>{const s=C.newShip(craft?{L:14,W:10,H:4,sec:'rect',plan:'rect'}:{L:300,W:120,H:80,sec:'rect',plan:'rect'},'Main thread');s.parts.push({id:901,k:'gen',c:craft?[4,2,0]:[60,40,0],d:craft?1.5:14});s.nextId=1000;
 const o=JSON.parse(JSON.stringify(C.serialize(s)));delete o.zoning;o.zones={root:{id:1,axis:0,at:0.5,a:{id:2,kind:'storage'},b:{id:3,kind:'empty'}}};o.zoneContents={2:{gas:.5}};return o;};
const J=v=>JSON.parse(JSON.stringify(v));/* the runtime's objects are of another realm */
const watch=fn=>{context.__mainBlocked.length=0;context.__mainGuard=true;try{return fn();}finally{context.__mainGuard=false;}};

test('with the Worker class known, an edit\'s save and its Undo measure no hull, for a ship and a craft with stored contents',()=>{
 for(const craft of [false,true]){
  const ship=C.deserialize(make(craft));ship._statsCraft=craft;
  const saved=watch(()=>C.serialize(ship));assert.deepEqual(context.__mainBlocked.filter(n=>n!=='hullGeo'&&n!=='structTriangles'&&n!=='partVolume'),[],(craft?'craft':'ship')+' save');
  assert.equal(saved.zoning,craft?'parts':undefined,'a craft saves its zoning; a ship has none to save');
  assert.deepEqual(J(saved.zoneContents),{2:{gas:.5}},'the storage zone keeps its contents');
  const back=watch(()=>C.deserialize(JSON.parse(JSON.stringify(saved)),{deferPlacementGeometry:true,history:true}));
  assert.deepEqual([...new Set(context.__mainBlocked)].filter(n=>n==='shipBounds'||n==='referenceHullGeometry'),[],(craft?'craft':'ship')+' Undo');
  assert.equal(back.deckMigration,undefined,'an Undo counts no load conversion');assert.deepEqual(J(back.zoneContents),{2:{gas:.5}});
 }
});
test('an Undo record of a craft without a saved zoning counts no conversion; the same design loaded does',()=>{
 const o=make(true);
 assert.equal(C.deserialize(JSON.parse(JSON.stringify(o)),{deferPlacementGeometry:true,history:true}).deckMigration,undefined);
 const loaded=C.deserialize(JSON.parse(JSON.stringify(o)),{deferPlacementGeometry:true});
 assert.ok(loaded.deckMigration?.craftParts,'a load of a craft saved before the decks counts what stops working');assert.equal(loaded.deckMigration.craftParts.stores,1);
});
test('the contents kept do not depend on the class: a ship keeps its storage zone\'s and a hold part\'s contents, a craft both sides',()=>{
 const ship=C.deserialize(make(false));ship.parts.push({id:950,k:'cargo',c:[150,40,0],s:[10,10,10]});ship.zoneContents={...ship.zoneContents,[C.ZONE_STRUCT_BASE+950]:{gas:.2}};
 ship._statsCraft=false;const saved=watch(()=>C.serialize(ship));
 assert.deepEqual(Object.keys(saved.zoneContents).map(Number).sort((a,b)=>a-b),[2,C.ZONE_STRUCT_BASE+950]);
});
test('a craft\'s chosen decks are saved whatever class the Worker last measured (regression review round 7: the save right after a resize)',()=>{
 for(const craft of [false,true]){const ship=C.deserialize(make(true));ship.zoning='decks';ship._statsCraft=craft;
  assert.equal(watch(()=>C.serialize(ship)).zoning,'decks');assert.ok(!context.__mainBlocked.includes('referenceHullGeometry'));}
});
