'use strict';
/* 2026-12-22 #182 (user「何故小型機かどうかで判定する必要がある？」「区画割は小型機かどうかで決めるのではなく区画ありか無しで選べるというだけで小型機専用の設計モードではないはず」
   「小型機扱いは無くす」): with zones ('decks') or without ('parts') is the designer's pick for a design of any size. A save says under which rule it was written
   (zoningVersion); one without the mark reads as the version that wrote it read it, by the size of the finished design. */
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict'),{test}=require('node:test');
const root=path.resolve(process.env.KS_TEST_ROOT||path.join(__dirname,'..')),{C}=require(path.join(root,'scripts/update-ship-examples.cjs')).loadRuntime(root);
const app=fs.readFileSync(path.join(root,'js/app.js'),'utf8'),J=v=>JSON.parse(JSON.stringify(v));
const older=(s,zoning)=>{const o=J(C.serialize(s));delete o.zoning;delete o.zoningVersion;if(zoning)o.zoning=zoning;return o;};/* a save without the mark: main until 2026-12-22 */
const read=o=>{const d=C.deserialize(J(o)),e=C.deserialize(J(o),{deferPlacementGeometry:true});assert.equal(C.shipZoning(e),C.shipZoning(d),'the editor loads with the placement pass put off');return d;};
const blank=(L,W,H,plan='rect')=>C.newShip({L,W,H,sec:'rect',plan},'Zoning fixture');

// 2026-12-23 #199 (user「車両作成では甲板は基本なしで」): a vehicle starts without, whatever its size; its designer can still pick decks.
test('every new design but a vehicle starts with zones, whatever its size and class; the pick is saved with the mark of its rule and read back as it is',()=>{
 for(const [L,W,H,cls] of [[12,8,3,'starfighter'],[30,14,6,'smallcraft'],[150,40,30,undefined],[1600,785,262,'destroyer'],[3.7,1,1,'vehicle'],[20,7.3,22.5,'vehicle'],[140,40,30,'vehicle'],[300,90,60,'vehicle']]){
  const s=C.newShip({L,W,H},'New',cls);assert.equal(C.shipZoning(s),cls==='vehicle'?'parts':'decks');
  for(const z of ['parts','decks']){s.zoning=z;const o=J(C.serialize(s));assert.equal(o.zoning,z);assert.equal(o.zoningVersion,1);const r=read(o);assert.equal(C.shipZoning(r),z);assert.equal(r.zoningVersion,1);assert.equal(r.deckMigration,undefined,'a pick is no conversion');}}
});

test('a plain copy of the design in memory (Undo record, Worker message, a save while figures are pending) carries the mark, so a pick of any size survives it',()=>{
 for(const [L,W,H] of [[14,8,4],[300,120,80]])for(const z of ['parts','decks']){const s=blank(L,W,H);s.zoning=z;const plain={...JSON.parse(JSON.stringify(s,(k,v)=>k.startsWith('_')?undefined:v)),format:'starship-yard',v:3};assert.equal(plain.zoningVersion,1);
  assert.equal(C.shipZoning(read(plain)),z);assert.equal(C.shipZoning(C.deserialize(J(plain),{deferPlacementGeometry:true,history:true})),z);}
});

test('a save without the mark reads by the size of the finished design: a craft without zones, a ship with them',()=>{
 assert.equal(C.shipZoning(read(older(blank(14,8,4)))),'parts');assert.equal(C.shipZoning(read(older(blank(300,120,80)))),'decks');
 // review 2026-12-22 (major): the size was taken in the middle of the load, where the hull still counts in full and the parts stand unturned
 {const s=C.newShip({L:1100},'Shrunk');C.ensurePrimaryHull(s,{newDesign:true});const p=C.primaryHullPart(s);C.setHullStructureDimensions(s,p,[14,8,4]);assert.ok(p.c[0]>500,'the hull part stays where it stood');
  const r=read(older(s));assert.ok(C.isCraft(r));assert.equal(C.shipZoning(r),'parts','a hull part cut down to 14 m at x = 550');}
 {const s=C.newShip({L:150,W:40,H:30},'Hull gone');C.ensurePrimaryHull(s,{newDesign:true});s.parts=s.parts.filter(p=>p.form!=='hull');s.parts.push({id:s.nextId++,k:'struct',form:'box',c:[75,10,0],s:[20,8,4]});
  const r=read(older(s));assert.ok(r.hull.assembly&&C.isCraft(r));assert.equal(C.shipZoning(r),'parts','the 150 m hull was deleted, a 20 m body stands in its place');}
 {const s=blank(70,20,10);s.hull.start=.3;const r=read(older(s));assert.ok(C.isCraft(r));assert.equal(C.shipZoning(r),'parts','a 70 m hull that begins at 30 % is 49 m long');}
 {const s=blank(50,14,8);s.parts.push({id:s.nextId++,k:'struct',form:'box',c:[25,30,0],s:[6,6,100],pitch:90});const r=read(older(s));assert.ok(!C.isCraft(r));assert.equal(C.shipZoning(r),'decks','a 100 m tower laid along the hull makes it a ship');}
});

test('a vehicle\'s file without the mark has no decks, at any size, unless it asks for them',()=>{
 for(const L of [14,150,300]){const v=blank(L,L/3,L/5);v.shipClass='vehicle';assert.equal(C.shipZoning(read(older(v))),'parts',L+' m');assert.equal(C.shipZoning(read(older(v,'decks'))),'decks',L+' m');}
});

test('without the mark, zones asked for are kept, and no zones on a ship is nobody\'s pick',()=>{
 assert.equal(C.shipZoning(read(older(blank(14,8,4),'decks'))),'decks','a craft whose designer had picked zones');
 assert.equal(C.shipZoning(read(older(blank(300,120,80),'decks'))),'decks');assert.equal(C.shipZoning(read(older(blank(14,8,4),'parts'))),'parts');
 assert.equal(C.shipZoning(read(older(blank(300,120,80),'parts'))),'decks','a craft lengthened to a ship and saved while its figures were pending: the version that wrote it showed zones');
 // once saved here it carries the mark, and later changes of size change nothing
 const r=read(older(blank(14,8,4)));r.hull.L=300;const again=read(C.serialize(r));assert.equal(C.shipZoning(again),'parts');
});

test('the load of a design from before the choice counts what stops working without zones; a design that keeps its zones counts nothing',()=>{
 const make=L=>{const s=blank(L,L/2,L/4);s.parts.push({id:s.nextId++,k:'gen',c:[L*.3,L/8,0],d:L/12});s.parts.push({id:s.nextId++,k:'struct',form:'box',c:[L*.6,L/8,0],s:[L*.2,L*.2,L*.15],zoneFill:'storage'});
  const o=older(s);o.zones={root:{id:1,axis:0,at:.5,a:{id:2,kind:'storage'},b:{id:3,kind:'empty'}}};o.zoneContents={2:{gas:.5}};return o;};
 const craft=read(make(20));assert.equal(C.shipZoning(craft),'parts');assert.deepEqual(J(craft.deckMigration.craftParts),{zones:1,boxes:0,fills:1,stores:1},'the structure filled with a zone counts too');
 assert.equal(read(make(300)).deckMigration,undefined);assert.equal(read({...make(20),zoning:'parts',zoningVersion:1}).deckMigration,undefined);
 assert.equal(C.deserialize(make(20),{deferPlacementGeometry:true,history:true}).deckMigration,undefined,'an Undo gives no notice');
});

test('an interior part standing out of the hull is measured as cut to it, as the version that wrote the save did',()=>{
 for(const [L,out,want] of [[58,3,'parts'],[58,0,'parts'],[61,3,'decks']]){const s=blank(L,14,8);s.zoning='parts';s.parts.push({id:s.nextId++,k:'cargo',shape:'box',c:[4-out,4,0],s:[8,4,4]});
  const r=read(older(s));assert.equal(C.shipZoning(r),want,L+' m, '+out+' m out');C.syncCompartments(r);assert.equal(C.isCraft(r),want==='parts');}
});

test('a design taken aboard another keeps the pick: the blueprint carries it with its mark',()=>{
 for(const L of [14,150,300])for(const z of ['parts','decks']){let s=blank(L,L/3,L/5);s.parts.push({id:s.nextId++,k:'gen',c:[L*.3,L/10,0],d:L/12},{id:s.nextId++,k:'cargo',shape:'box',c:[L*.6,L/10,0],s:[L*.1,L*.1,L*.1]});s.zoning=z;s=read(C.serialize(s));
  C.syncCompartments(s);const S=C.computeStats(s),snap=C.designCraftSnapshot(s,S,'t'),same=b=>{assert.equal(b.zoning,z);assert.equal(b.zoningVersion,1);const d=C.deserialize(J(b));C.syncCompartments(d);const T=C.computeStats(d);assert.equal(C.shipZoning(d),z);assert.ok(Math.abs(T.mass-S.mass)<=1e-6*S.mass,L+' m '+z+': '+T.mass+' '+S.mass);};
  assert.ok(snap?.blueprint);same(snap.blueprint);same(C.cleanDesignBlueprint(C.serialize(s)));same(C.cleanDesignCraft(J(snap)).blueprint);}
});

test('the new-design screen has the pick, and the new design takes it at any size',()=>{
 const text=name=>{const a=app.indexOf('\nfunction '+name+'(');assert.ok(a>=0,name);const e=app.indexOf('\n}',a),one=app.indexOf('\n',a+1);return app.slice(a,app[one-1]==='}'?one:e+2);};
 const run=(state)=>{let made=null;const c=vm.createContext({C,titleState:state,st:{},setShip(s){made=s;},hideTitle(){},renderPanel(){},toast(){},P:null,titleVehicle:()=>false,titleOther:{}/* 2026-12-23 #178: starting a design now asks whether it is a vehicle; none is started here */});vm.runInContext(text('titleStartNew')+';titleStartNew()',c);return made;};
 for(const cls of ['starfighter','destroyer'])for(const zoning of ['parts','decks']){const L=cls==='starfighter'?12:1600,s=run({hull:'wedge',L,W:L/2,H:L/6,name:'x',cls,zoning});assert.equal(C.shipZoning(s),zoning);}
 const pick=vm.runInNewContext('('+text('zoningPick').trim()+')')('parts','data-title-zoning');assert.match(pick,/<select data-title-zoning /);assert.match(pick,/value="parts" selected/);assert.doesNotMatch(pick,/value="decks" selected/);
 assert.match(text('titleNewHTML'),/zoningPick\(t\.zoning, 'data-title-zoning'\)/);assert.doesNotMatch(text('zoningPick')+text('zoningHTML'),/isCraft|craftDesign/);
});
