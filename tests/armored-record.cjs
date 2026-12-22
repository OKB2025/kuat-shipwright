// 2026-11-28 (user: the duplicate in the performance calculation removed, 「重複の除去も後続に入れて1回の再生成にまとめて」): the closed-door
// armoured area is kept with the design (armoredMaterial) with a key of its closed-door state; a design whose closed-door state has that
// key takes the area from the record (the closed-door copy is not built again), and a record of another key, or a malformed one, is not used.
const fs=require('node:fs'),path=require('node:path'),zlib=require('node:zlib'),assert=require('node:assert/strict'),{test}=require('node:test');
const root=path.resolve(process.env.KS_TEST_ROOT||path.join(__dirname,'..'));const {C}=require('../scripts/update-ship-examples.cjs').loadRuntime(root);
const plain=x=>JSON.parse(JSON.stringify(x)),load=o=>{const s=C.deserialize(plain(o));C.syncCompartments(s);return s;};
const raw=JSON.parse(zlib.gunzipSync(fs.readFileSync(path.join(root,'data/examples/imperial/design.json.gz'))));delete raw.armoredMaterial;
// 2026-12-21 #168 (fixture changed): the bundled Imperial I-class is the user's R34 design; its sliding hatches are saved shut, so it carries no record. One is opened here.
{const s=C.deserialize(plain(raw)),h=s.hatches.find(h=>C.isSlidingHatch(s,h));assert.ok(h,'the design has a sliding hatch');raw.hatches.find(x=>x.id===h.id).open=1;}
test('the Imperial class (a hangar door open): the area is worked out once, saved with its key, and a reload takes it from the record',()=>{
 const s=load(raw);assert.ok(s.hatches.some(h=>C.isSlidingHatch(s,h)&&(h.open??0)!==0),'a sliding door is open');
 const area=C.armoredMaterialArea(s,0);assert.ok(area>0);const o=plain(C.serialize(s)),r=o.armoredMaterial;
 assert.ok(r&&r.v===C.ARMORED_RECORD_VERSION&&typeof r.key==='string'&&r.area===area,'saved with the design');
 // a record whose key is the present closed-door state's is used as it stands: a marked area comes back, so nothing was rebuilt
 const marked=plain(o);marked.armoredMaterial.area=12345;assert.equal(C.armoredMaterialArea(load(marked),0),12345,'taken from the record');
 assert.equal(C.serialize(load(o)).armoredMaterial.key,r.key,'saved again as it was');
 // another key: worked out again, the true area
 const wrong=plain(o);wrong.armoredMaterial.key='1:1:zzzzzzzzzzzzzz';wrong.armoredMaterial.area=12345;assert.equal(C.armoredMaterialArea(load(wrong),0),area,'a record of another key is not used');
});
test('a changed design has another key; a door shut needs no record; malformed records are refused',()=>{
 const a=JSON.stringify({x:1}),b=JSON.stringify({x:2});assert.notEqual(C.armoredRecordKey(a),C.armoredRecordKey(b));assert.equal(C.armoredRecordKey(a),C.armoredRecordKey(a));
 for(const bad of [{v:99,key:'x',area:1},{v:C.ARMORED_RECORD_VERSION,key:'x',area:-1},{v:C.ARMORED_RECORD_VERSION,key:5,area:1},{v:C.ARMORED_RECORD_VERSION,key:'x',area:'1'},null])assert.equal(C.cleanArmoredRecord(bad),null);
 const shut=plain(raw);for(const h of shut.hatches||[])h.open=0;const s=load(shut);assert.equal(C.armoredMaterialArea(s,777),777,'every door shut: the surveyed surface is the closed-door one');
});
// 2026-11-28 (record v2): the record stored with the example is the one the game's own load paths use. The saved design's key was
// made in the authoring build, and remount / syncCompartments work out a fit's float and an engine support's sourceKey again, so with
// those in the key the stored record was never used (Imperial computeStats 74.0 s → 74.4 s). A marked area must come back on each path.
// The game opens a design only through remount (js/engine.js: an example is deserialized, remounted keeping the fit pose and its
// compartments derived; an editor update derives the compartments, remounts and derives them again), so those are the paths checked.
// A load that skips remount (no game path does) gets another key and works the area out again: slower, never wrong.
test('the stored Imperial-class record is used after the worker\'s load steps and after the editor\'s update steps',()=>{
 // 2026-12-21 #168 (fixture changed): no bundled design is saved with a sliding hatch open, so the record is made here from the opened one, as a save makes it.
 const s0=C.deserialize(plain(raw));C.remount(s0,{keepFitPose:true});C.syncCompartments(s0);C.armoredMaterialArea(s0,0);const stored=plain(C.serialize(s0));
 assert.ok(stored.armoredMaterial?.v===C.ARMORED_RECORD_VERSION,'the saved design carries a current record');
 const marked=plain(stored);marked.armoredMaterial.area=12345;
  const s=C.deserialize(plain(marked));C.remount(s,{keepFitPose:true});C.syncCompartments(s);
 assert.equal(C.armoredMaterialArea(s,0),12345,'deserialize, remount keeping the fit pose, syncCompartments (js/engine.js)');
 const e=C.deserialize(plain(marked));C.syncCompartments(e);C.remount(e,{keepFitPose:true});C.syncCompartments(e);
 assert.equal(C.armoredMaterialArea(e,0),12345,'syncCompartments, remount keeping the fit pose, syncCompartments (the editor update)');
});
// 2026-11-28 (regression review): the page names the design being edited by draftDesignKey (js/app.js); the records that arrive
// with the Worker's figures (structuralMaterial, armoredMaterial) must not change that name, or a fleet request made before the
// figures came is refused as "the design changed" and the same design is stored twice.
test('the draft key of the edited design is the same with and without the saved records',()=>{
 const src=fs.readFileSync(path.join(root,'js/app.js'),'utf8'),fn=name=>{const m=new RegExp('function '+name+'\\([^)]*\\)\\{').exec(src);assert.ok(m,name);let i=m.index+m[0].length,d=1;while(d>0){const c=src[i++];if(c==='{')d++;else if(c==='}')d--;}return src.slice(m.index,i);};
 const draftDesignKey=new Function(fn('fleetHash')+';'+fn('draftDesignKey')+';return draftDesignKey;')();
 const base={name:'x',parts:[{id:1,k:'struct'}]},key=draftDesignKey(base);
 assert.equal(draftDesignKey({...base,armoredMaterial:{v:C.ARMORED_RECORD_VERSION,key:'1:2:abc',area:5}}),key,'armoredMaterial');
 assert.equal(draftDesignKey({...base,structuralMaterial:{v:1,key:'k'}}),key,'structuralMaterial');
 assert.notEqual(draftDesignKey({...base,name:'y'}),key,'a real change');
});
