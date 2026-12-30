// Example files: one directory per example (its saved design, and a combat row for catalogue ships), with a manifest
// of file checksums. Examples are saved designs: nothing in these files depends on the hashes of the source files.
const fs=require('node:fs'),path=require('node:path'),os=require('node:os'),zlib=require('node:zlib'),assert=require('node:assert/strict'),{test}=require('node:test');
const root=path.resolve(process.env.KS_TEST_ROOT||path.join(__dirname,'..')),F=require(path.join(root,'scripts/example-files.cjs'));
test('data/fleet.js is exactly the assembly of the per-ship files',()=>{assert.equal(F.check(root),true);});
// 2026-12-30 (docs/example-names-2026-12-30.md) the names of the screen lie over those of the design files
const NAMES=JSON.parse(fs.readFileSync(path.join(root,'data/examples/names.json'),'utf8'));
test('every catalogue ship has its own design and combat file, matching the manifest and each other',()=>{
 const m=F.readManifest(root),fleet=F.loadFleet(root),ships=Object.keys(m.ships).filter(k=>m.ships[k].combat);
 // 2026-12-27 a ship in another navy's colours (manifest variants) has no file of its own: tests/republic-colors-2026-12-27.cjs
 assert.deepEqual([...ships,...Object.keys(m.variants).filter(k=>m.variants[k].of)].sort(),Object.keys(fleet.designs).sort());
 for(const key of ships){const e=m.ships[key];
  const combat=fs.readFileSync(path.join(root,F.combatPath(key))),gz=fs.readFileSync(path.join(root,F.designPath(key))),raw=zlib.gunzipSync(gz),row=JSON.parse(combat);
  assert.equal(F.sha(combat),e.combat.sha256,key);assert.equal(F.sha(gz),e.design.sha256,key);assert.equal(F.sha(raw),e.design.jsonSha256,key);
  assert.equal(row.model.sourceSha256,undefined,'no source stamp in the combat file');assert.equal(row.model.blueprintSha256,e.design.blueprintSha256,key+' design and combat come from the same build');
  assert.equal(F.sha(F.stable(JSON.parse(raw))),e.design.blueprintSha256,key+' recorded content hash of the design');
  const asset=fleet.designs[key].model.preparedBlueprint;assert.deepEqual(JSON.parse(JSON.stringify(asset)),{url:F.designPath(key),sha256:e.design.sha256,jsonSha256:e.design.jsonSha256,blueprintSha256:e.design.blueprintSha256});
  // 2026-12-20 (user「同封する設計というだけの話」): the blueprint entry also carries the listing read from the design file
  // (name, faction, length, class, craft) for the game's example list; the design's location and hashes are the same.
  const {listing,variant,...where}=JSON.parse(JSON.stringify(fleet.blueprints[key]));assert.deepEqual(where,JSON.parse(JSON.stringify(asset)));assert.deepEqual(listing,{...e.listing,...NAMES[key]},key);
 }
});
test('no example file, manifest entry or catalogue row carries source-file hashes',()=>{
 const text=fs.readFileSync(path.join(root,F.MANIFEST),'utf8')+fs.readFileSync(path.join(root,F.FLEET),'utf8');
 for(const word of ['sourceSha256','coreSha256','js/core.js'])assert.equal(text.includes(word),false,word);
});
// 2026-12-20 (user「何故ただの設計なのにコアに取り込む必要がある？」): Core no longer lists the examples (C.DESIGNS stays empty);
// the game lists the blueprints that carry a listing, and every design handed over in assets/source/examples/ is one of them,
// its listing taken from the design file itself.
test('every design the game offers as an example is a saved design file listed in the catalogue',()=>{
 const vm=require('node:vm'),cx=vm.createContext({console});for(const f of ['data/reference.js','data/imperial2.js','data/user-examples.js','data/fleet.js','js/core.js'])vm.runInContext(fs.readFileSync(path.join(root,f),'utf8'),cx);
 const C=vm.runInContext('Core',cx),fleet=F.loadFleet(root),m=F.readManifest(root),offered=Object.keys(fleet.blueprints).filter(k=>fleet.blueprints[k].listing&&!fleet.blueprints[k].variant?.of/* 2026-12-27 those are made of an offered one */);
 assert.deepEqual(offered.sort(),[...C.exampleSourceKeys()].sort(),'the list is the handed-over designs');assert.equal(Object.keys(C.DESIGNS).length,0,'Core keeps no example list');
 for(const key of offered){const d=C.buildDesign(key),l=fleet.blueprints[key].listing;assert.equal(l.name,NAMES[key]?.name||d.name||key,key);assert.equal(l.craft,C.isCraft(d),key);const row=fleet.designs[key];
  // a ship lists its catalogue row's faction and class; a craft (no row) its own faction (全陣営 if none) and its design's class
  if(l.craft||l.vehicle||l.facility/* 2026-12-27 a building on the ground (docs/shield-gate-2026-12-27.md) *//* 2026-12-27 a ground vehicle of 60 m and more (AT-SP) has no row either: docs/ground-vehicles-2026-12-27.md */){assert.equal(row,undefined,key);assert.equal(l.faction,Object.hasOwn(C.DESIGN_FACTIONS,d.faction)?d.faction:'any',key);}else{assert.equal(l.faction,row.faction,key);assert.equal(l.cls,row.cls,key);}
  assert.ok(l.len>0&&typeof l.cls==='string'&&l.cls,key);}
 for(const key of offered){const a=fleet.blueprints[key];assert.ok(a,key+' has a saved design');assert.equal(a.url,F.designPath(key));assert.equal(F.sha(fs.readFileSync(path.join(root,a.url))),a.sha256,key);assert.ok(m.ships[key]?.design,key);}
});
test('storing an unchanged result rewrites no ship file and leaves its manifest entry as it was',()=>{
 const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'ks-examples-'));try{
  // 2026-12-20: the first catalogue ship (one with a combat file); craft examples have a design file only.
  const ships=F.readManifest(root).ships,key=Object.keys(ships).find(k=>ships[k].combat);fs.mkdirSync(path.join(tmp,'data/examples',key),{recursive:true});
  for(const f of [F.combatPath(key),F.designPath(key),F.MANIFEST])fs.copyFileSync(path.join(root,f),path.join(tmp,f));
  const m=F.readManifest(tmp),row=JSON.parse(fs.readFileSync(path.join(root,F.combatPath(key)),'utf8'))/* 2026-12-30 the stored row: the catalogue's carries the name of the screen */,raw=zlib.gunzipSync(fs.readFileSync(path.join(tmp,F.designPath(key)))),before=[F.combatPath(key),F.designPath(key)].map(f=>fs.statSync(path.join(tmp,f)).mtimeMs);
  const entry=JSON.stringify(m.ships[key]),r=F.storeShip(tmp,m,key,{row,blueprintRaw:raw});
  assert.deepEqual(r,{design:'unchanged',combat:'unchanged'});assert.deepEqual([F.combatPath(key),F.designPath(key)].map(f=>fs.statSync(path.join(tmp,f)).mtimeMs),before);
  assert.equal(JSON.stringify(m.ships[key]),entry,'an unchanged example changes nothing in the manifest');
  const changed=F.storeShip(tmp,m,key,{row:{...row,info:{...row.info,crew:row.info.crew+1}},blueprintRaw:null});assert.equal(changed.combat,'updated');assert.equal(changed.design,null);
 }finally{fs.rmSync(tmp,{recursive:true,force:true});}
});
test('the worker opens an example from its saved design only, without a source stamp or a rebuild',()=>{
 const src=fs.readFileSync(path.join(root,'js/engine.js'),'utf8'),body=src.slice(src.indexOf('async function loadExample('),src.indexOf('async function handleBuild('));
 assert.match(body,/C\.deserialize\(/);for(const word of ['buildDesign','KS_SOURCE_SHA256','sourceSha256','coreSha256'])assert.equal(body.includes(word),false,word);
});
