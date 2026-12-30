// 2026-12-30 the user's Subjugator and Bellator (docs/subjugator-bellator-2026-12-30.md). Run: node --test tests/subjugator-bellator-2026-12-30.cjs
'use strict';
const fs=require('node:fs'),path=require('node:path'),zlib=require('node:zlib'),assert=require('node:assert/strict'),{test}=require('node:test');
const root=path.resolve(process.env.KS_TEST_ROOT||path.join(__dirname,'..')),{C,data}=require(path.join(root,'scripts/update-ship-examples.cjs')).loadRuntime(root),count=s=>s.fits.reduce((n,f)=>(n[f.k]=(n[f.k]||0)+1,n),{});
const design=k=>C.deserialize(JSON.parse(zlib.gunzipSync(fs.readFileSync(path.join(root,'assets/source/examples',k+'.json.gz')))));
for(const [k,side,len,guns] of [['subjugator','cis',4695,{twin240:20,trc:2,shipMsl:10,twin55:20,twin5:500,pdTwin03:400}],['bellator','empire',7610,{utl:87,ball175Quad:8,ball175QuadIon:8,oct40:32,quad200:17,pd:100,shipMsl:12,mslEdge57:238,pdTwin03:80}]])test(`${k}: in the list with its side and length, every gun of the list and on its face when the game mounts them anew`,()=>{
 const s=design(k);assert.deepEqual(count(s),guns);C.remount(s,{keepFitPose:true});assert.deepEqual(s.fits.filter(f=>f.float).map(f=>f.id),[]);const row=data.designs[k];assert.equal(row.faction,side);assert.ok(Math.abs(row.p.len-len)<len*.02,String(row.p.len));assert.ok(row.p.gunBest>0&&row.p.accel>0);
});
test('Subjugator: both hyper-ion guns are the part of the list, one to each side, and reach the battle',()=>{
 const s=design('subjugator'),h=s.parts.filter(p=>p.k==='hion');assert.equal(h.length,2);assert.ok(h[0].c[2]*h[1].c[2]<0,'one to each side');assert.equal((data.designs.subjugator.p.sw||[]).length,2);
});
