// User report 2026-11-15 (「また縦強度のエラー」): engine nozzles that overhang the aft end of the structure lie in sections
// with no structure at all. That is not a break in the ship. It passed only while the overhang weighed under 1% of the
// ship; with the denser engines of 2026-11-14 the user's design was held to 0% acceleration and told its support
// section was missing. A section with no structure counts as cut only between structure on both sides.
const assert=require('node:assert/strict'),fs=require('node:fs'),zlib=require('node:zlib'),path=require('node:path'),{test}=require('node:test');
const {C}=require('../scripts/update-ship-examples.cjs').loadRuntime(process.env.KS_TEST_ROOT||path.resolve(__dirname,'..'));
// 2026-12-06 (user「縦強度、構造維持装置、慣性制御装置は廃止で」): the longitudinal strength no longer limits the acceleration, so the four
// tests of the section rule (finite limit for an overhang, a gap or no structure reported as a missing section) are replaced by the
// same four designs judged the new way: no missing-section report, no strength warning, and the acceleration is the thrust's.
// The old expectations were: (1) no cutSection, structG > 100; (2) and (3) cutSection true with the warning; (4) aStruct finite (< 1e8).
const judged=(S,m)=>{assert.equal(!!S.cutSection,false,m+': no missing section');assert.equal(S.structLimited,false,m+': never limited by the structure');
 assert.equal(S.aStruct,1e9,m+': the "no limit" value');assert.equal(S.aEff,S.aThrust,m+': the acceleration is the thrust\'s');
 assert.ok(!S.warnings.some(w=>/縦強度|慣性制御装置|構造維持装置/.test(w.text)&&!/^廃止部品（旧：/.test(w.text)/* 2026-12-17 R24 turret swap (user「新モデルの容積に従う」「固定台座は円形以外は含めない。円形部分は艦内に入り込む区画扱い」): old no line named the retired parts; the R24 720TT twins #546/#547 now have larger rooms under them, which reach the user's retired inertial-control part, so its placement report 「廃止部品（旧：慣性制御装置）…干渉」 appears. That is a placement report of the retired part, not a strength warning */),m+': '+JSON.stringify(S.warnings.map(w=>w.text.slice(0,40))));};
test('the user design with engines overhanging the stern is not held back by the structure',()=>{
 const s=C.deserialize(JSON.parse(zlib.gunzipSync(fs.readFileSync(path.join(__dirname,'fixtures/engine-overhang-2026-11-15.json.gz'))).toString('utf8')));C.syncCompartments(s);C.remount(s,{keepFitPose:true});judged(C.computeStats(s),'overhang');
});
const bare=(name,parts)=>{const s=C.newShip({L:200,W:40,H:40,assembly:true},name);Object.assign(s,{parts,fits:[],hatches:[],links:[],groups:[],nextId:parts.length+1,autoHabitation:false,detail:0});s.armor={hull:0,cit:0};return s;};
test('a gap between two structures is no longer a strength fault',()=>{
 judged(C.computeStats(bare('gap',[{id:1,k:'struct',form:'box',c:[40,20,0],s:[80,20,20]},{id:2,k:'struct',form:'box',c:[170,20,0],s:[60,20,20]},{id:3,k:'gen',c:[40,20,0],d:8},{id:4,k:'gen',c:[170,20,0],d:8}])),'gap');
});
test('a design with no structure at all is no longer a strength fault',()=>{
 judged(C.computeStats(bare('none',[{id:1,k:'gen',c:[40,20,0],d:8},{id:2,k:'gen',c:[100,20,0],d:8},{id:3,k:'gen',c:[170,20,0],d:8}])),'none');
});
test('equipment overhanging a short structure has no structural limit either',()=>{
 for(const sx of [.2,30])judged(C.computeStats(bare('short',[{id:1,k:'struct',form:'box',c:[100,20,0],s:[sx,20,20]},{id:2,k:'gen',c:[40,20,0],d:8},{id:3,k:'gen',c:[170,20,0],d:8}])),'short '+sx);
});
