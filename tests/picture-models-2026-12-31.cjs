// 2026-12-31 (docs/battle-opening-memory-2026-12-31.md) The models of the vehicles and landing craft that come with the game are what the game makes of their designs now. One that fails has changed: if that is meant, run
//   node scripts/example-shapes.cjs --pictures KEY,KEY && node scripts/update-asset-manifest.cjs
'use strict';
const fs=require('node:fs'),os=require('node:os'),path=require('node:path'),zlib=require('node:zlib'),assert=require('node:assert/strict'),{test}=require('node:test');
const root=path.resolve(process.env.KS_TEST_ROOT||path.join(__dirname,'..')),S=require('../scripts/example-shapes.cjs'),F=require('../scripts/example-files.cjs'),keys=process.env.KS_KEY?process.env.KS_KEY.split(','):S.pictureKeys(root);
const dir=fs.mkdtempSync(path.join(os.tmpdir(),'ks-pictures-'));process.on('exit',()=>fs.rmSync(dir,{recursive:true,force:true}));
const made=S.all(root,keys,Math.min(4,os.availableParallelism?.()||2),dir,'--picture').then(()=>null,e=>e);
test('there are such models',()=>{assert.ok(keys.length);});
for(const key of keys)test('the model of '+key+' is that of its design as it is made now',async()=>{
 const e=await made,f=path.join(dir,key+'.gz');if(!fs.existsSync(f))throw e||Error('not made');assert.ok(zlib.gunzipSync(fs.readFileSync(f)).equals(zlib.gunzipSync(fs.readFileSync(path.join(root,F.modelPath(key))))),`node scripts/example-shapes.cjs --pictures ${key} && node scripts/update-asset-manifest.cjs`);
});
