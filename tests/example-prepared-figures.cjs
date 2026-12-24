// 2026-11-27 (user「公試だけでなく艦隊戦も読み込めるように」, after the trial of an Imperial or Venator dropped back to the title on an iPhone): a bundled design brings its figures, so
// the worker flies or fights it without the performance calculation, and they are what it computes.
// 2026-12-22 #183 (user「作例は計算済み状態で入れ込んで」): the figures' own file (prepared.json.gz, eight ships only) became the worked-out part of every bundled design's file, which holds the
// 3D models and the interior tables as well (KSDesignFile). The tests ask the same of it: complete and current for every design, used without computing, equal to what is computed, and
// not used when it was made under other rules (tests/design-file-2026-12-22.cjs has the file itself, the editor and the export).
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),{test}=require('node:test');
const root=path.resolve(process.env.KS_TEST_ROOT||path.join(__dirname,'..')),engine=require('./helpers/engine-inline.cjs'),{diff}=engine;
const read=key=>fs.readFileSync(path.join(root,'data/examples',key,'design.json.gz')),alone=(X,bytes)=>Buffer.from(X.File.split(new Uint8Array(bytes)).design),key='tie_ln_remodel';
test('a trial or a battle of a bundled design computes nothing, and gets the profile, the figures and the models that are computed without the file',{timeout:3600000},async()=>{
 const A=engine(root),B=engine(root);A.setFile(key,alone(A,read(key)));
 for(const trial of [true,false]){const a=await A.ask({type:'fleet',key,trial}),b=await B.ask({type:'fleet',key,trial});assert.equal(b.profileSrc,'prepared');assert.deepEqual(diff(a.profile,b.profile),[],'profile');assert.deepEqual(diff(a.stats,b.stats),[],'figures');assert.deepEqual(diff(a.geometry,b.geometry),[],'models');assert.deepEqual(diff(a.design,b.design),[]);}
 assert.equal(B.computed(),0);assert.ok(A.computed()>0);const s=await B.ask({type:'fleet',key,statsOnly:true});assert.ok(s.stats&&s.profile);assert.equal(B.computed(),0);
 // and again while its record is kept in memory: its models were given away, and are read from the file once more
 const again=await B.ask({type:'fleet',key,trial:true});assert.ok(Object.values(again.geometry.meshes).some(m=>m.geo?.pos?.length>0));assert.equal(B.computed(),0);
});
test('the fleet battle request (lite) and its statsOnly request use the prepared figures',{timeout:3600000},async()=>{
 const ship=engine(root),big=Object.keys(ship.data.designs)[0],r=await ship.ask({type:'fleet',key:big,lite:true});assert.equal(r.profileSrc,'prepared');assert.equal(ship.computed(),0,'no performance calculation');assert.ok(r.profile?.surface?.patches?.length>0&&r.stats);
 const other=engine(root),s=await other.ask({type:'fleet',key:big,lite:false,statsOnly:true});assert.equal(s.profileSrc,'prepared');assert.equal(other.computed(),0);assert.ok(s.profile&&s.stats);
});
