'use strict';
// 2026-12-31 (user「あとフラクタルのタービュレント級も作って」,「70TT×4の取り付け角度が違うのでは？」): the Turbulent-class Star Destroyer from Fractalsponge's pictures (docs/turbulent-2026-12-31.md).
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),zlib=require('node:zlib'),assert=require('node:assert/strict'),{test}=require('node:test');
const root=path.resolve(process.env.KS_TEST_ROOT||path.join(__dirname,'..')),read=f=>fs.readFileSync(path.join(root,f),'utf8'),cx=vm.createContext({console:{log(){},warn(){},error:console.error},performance});
for(const f of ['data/reference.js','data/imperial2.js','data/fleet.js','js/core.js'])vm.runInContext(read(f),cx,{filename:f});
const {C,F}=vm.runInContext('({C:Core,F:YardFleetData})',cx),K='turbulent',near=(a,b,e,what)=>assert.ok(Math.abs(a-b)<=e,`${what} ${a} != ${b}`),copy=v=>JSON.parse(JSON.stringify(v)),unzip=f=>JSON.parse(zlib.gunzipSync(fs.readFileSync(path.join(root,f))));
const d=unzip(`assets/source/examples/${K}.json.gz`),count=(k,t=()=>true)=>d.fits.filter(f=>f.k===k&&t(f)).length;
test('length, squadrons and regiment of the notes; the guns of the weapon list; one faction, one generation, a credit',()=>{
 const line=read('js/app.js').split('\n').find(l=>l.startsWith('const WEAPONS = ['));near(F.designs[K].p.len,1406,15,'length');assert.equal(d.faction,'empire');assert.equal(F.designs[K].faction,'empire');
 const listed=k=>line.includes("'"+k+"'")||['R24_NEW_GUN_KEYS','STRUCTURE_GUN_KEYS','SCALED_GUN_KEYS'].some(n=>C[n].includes(k)&&line.includes('...(C.'+n+'||[])'));for(const f of d.fits)assert.ok(!C.FITS[f.k].catalogHidden&&listed(f.k),f.k+' is in the weapon list');
 assert.deepEqual([count('triple70'),count('quad70Side'),count('triple25F'),count('shipMsl',f=>f.launcherHeavy),count('shipMsl',f=>!f.launcherHeavy)],[6,2,12,6,8]);
 assert.equal(d.plannedAir.filter(w=>/TIE/.test(w.name)).reduce((n,w)=>n+w.count,0),120);
 for(const list of ['parts','fits'])for(const p of d[list])if(C.techGenCarrier(list,p))assert.equal(p.techGen,6,p.label||p.k);
 assert.deepEqual(copy(C.EXAMPLE_DOCTRINES[K]),{type:'lineDestroyer',roles:['hunter','wing','line']});assert.ok(read('js/lang-en.js').includes('"'+d.name+'":'));assert.equal(JSON.parse(read('data/examples/names.json'))[K].name,'Turbulent-class Star Destroyer');
 assert.match(read('index.html'),/data-credit="ships-fractalsponge"[^\n]*タービュレント級/);
});
test('the side guns lie along the ship and look to the bow; every launcher has a clear mouth; both sides alike',()=>{
 for(const f of d.fits.filter(f=>f.k==='quad70Side')){assert.deepEqual(copy(f.n),[1,0,0]);assert.ok(Math.abs(f.p[2])>300);}
 const s=C.deserialize(copy(d));for(const f of s.fits.filter(f=>f.k==='shipMsl'))assert.ok(C.launcherClearance(s,f),'launcher '+f.id);
 for(const f of d.fits)if(Math.abs(f.p[2])>.01)assert.ok(d.fits.some(q=>q.k===f.k&&Math.hypot(q.p[0]-f.p[0],q.p[1]-f.p[1],q.p[2]+f.p[2])<.02),f.k+' '+f.id+' has its twin');
});
test('no small trim, and a file no larger than the Imperial II\'s by more than a fifth',()=>{
 assert.ok(d.lights===undefined);assert.ok(d.parts.length<=260,'parts '+d.parts.length);const tris=d.parts.reduce((n,p)=>n+(p.mesh?p.mesh.f.reduce((a,f)=>a+f.length-2,0):0),0);assert.ok(tris<24000,'triangles '+tris);
 const size=q=>fs.statSync(path.join(root,'data/examples',q,'design.json.gz')).size;assert.ok(size(K)<1.2*size('imperial2'),size(K)+' '+size('imperial2'));
});
test('the stored figures carry no warning, all craft are aboard and nothing floats',()=>{
 const P=unzip(`data/examples/${K}/prepared.json.gz`),S=P.displayStats;assert.deepEqual(S.warnings.filter(w=>w.lv==='bad'||w.lv==='warn'),[]);near(S.accelG,3200,160,'acceleration');assert.equal(S.plannedAviation.embarkedCount,S.plannedAviation.requestedCount);
 const row=F.designs[K];assert.equal(row.model.modelKey,C.profileModelKey(C.storedKinds(row.model)));const q=unzip(`data/examples/${K}/design.json.gz`);assert.deepEqual((q.fits||q.design.fits).filter(f=>f.float).map(f=>f.id),[]);
});
