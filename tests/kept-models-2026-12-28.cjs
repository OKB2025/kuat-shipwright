// 2026-12-28 (docs/kept-models-2026-12-28.md) The store of the bundled ships' models that outlives a release (js/engine.js: shapeOf, shapeGet, shapesTrim, keptModel).
'use strict';
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict'),{test}=require('node:test');
const root=path.resolve(process.env.KS_TEST_ROOT||path.join(__dirname,'..')),engine=fs.readFileSync(path.join(root,'js/engine.js'),'utf8'),F=require('../scripts/example-files.cjs');
const cut=(a,b)=>{const i=engine.indexOf(a),j=engine.indexOf(b,i+a.length);assert.ok(i>=0&&j>i,a);return engine.slice(i,j);};
const A='0123456789abcdef',B='fedcba9876543210';
function page(){
 const cx=vm.createContext({Map,JSON,ArrayBuffer,Uint8Array,Promise,setTimeout,console});
 vm.runInContext(`const rows={x:{p:{len:100,catalogOnly:true},model:{surface:true}},y:{p:{len:50,catalogOnly:true},model:{surface:false}}},YardFleetData={shapes:{x:'${A}',y:'${A}',bad:'zz'}},disk=new Map(),posted=[],now=()=>0,diskOpen=async()=>({}),RADIAL_CACHE_MAX=24,radialCache=new Map(),C={solidFault:()=>null};let figures=true;
 const exampleRow=k=>rows[k],post=(m,t)=>posted.push(m),keptRadial=async(g,i,geo,len)=>({len}),exampleFigures=async(k,s)=>!figures?null:s?{profile:{len:100,of:k},displayStats:{of:k}}:{profile:{len:50,of:k}};
 const req=(o,v)=>{const q={};queueMicrotask(()=>{q.result=v;q.onsuccess?.();});return q;},queueMicrotask=f=>Promise.resolve().then(f);
 const store={get:id=>req(0,disk.get(id)&&{...disk.get(id)}),put:r=>{disk.set(r.id,r);return req(0,r.id);},count:id=>req(0,disk.has(id)?1:0),getAllKeys:()=>req(0,[...disk.keys()]),delete:id=>{disk.delete(id);return req(0);}};
 const db={transaction(){const tx={objectStore:()=>store};setTimeout(()=>tx.oncomplete?.(),5);return tx;}};`,cx);
 vm.runInContext(cut('const SHAPES = ','// Derived data of a design (display')+cut('async function keptModel(','// (A plain function: the fleet job itself')+';SHAPES.open=Promise.resolve(db);',cx);
 return s=>vm.runInContext(s,cx);
}
const model="{geometry:{meshes:{hull:{geo:{pos:new Float32Array(3)}}}},identity:'{\"name\":\"n\"}'}";
test('a kept model is answered without the design being opened, as the job would answer it',async()=>{
 const run=page();assert.equal(await run("keptModel({key:'x',id:1,lite:true},0)"),false,'nothing kept yet');
 await run(`shapePut('x','m',${model})`);assert.deepEqual([...run('disk').keys()],['x|'+A+'|m']);
 assert.equal(await run("keptModel({key:'x',id:1,lite:true},0)"),true);let m=run('posted.at(-1)');assert.equal(m.src,'kept');assert.equal(m.design.name,'n');assert.equal(m.profile.of,'x');assert.equal(m.stats.of,'x');assert.equal(m.radial.len,100);assert.equal(m.exampleProfile,'prepared');
 assert.equal(await run("keptModel({key:'x',id:2,profileKnown:true,statsKnown:true},0)"),true);m=run('posted.at(-1)');assert.equal(m.profile,null);assert.equal(m.stats,null);
});
test('everything else goes the way it went: a paint, a picture, a trial, figures that are not the current ones, or a ship whose figures have to be worked out',async()=>{
 const run=page();for(const k of ['x','y'])await run(`shapePut('${k}','m',${model})`);
 for(const j of ["{key:'x',paint:'republic'}","{key:'x',picture:true}","{key:'x',trial:true}","{key:'x',statsOnly:true}","{key:'x',ground:true}","{design:{}}","{key:'bad'}","{key:'none'}","{key:'y'}"])assert.equal(await run(`keptModel(${j},0)`),false,j);
 assert.equal(await run("keptModel({key:'y',lite:true},0)"),true);assert.equal(run('posted.at(-1).stats'),null);run('figures=false');assert.equal(await run("keptModel({key:'x',lite:true},0)"),false);
});
test('a preparation is done when both models are there',async()=>{
 const run=page();await run(`shapePut('x','m',${model})`);assert.equal(await run("keptModel({key:'x',prepareOnly:true,silent:true},0)"),false);await run(`shapePut('x','t',${model})`);
 assert.equal(await run("keptModel({key:'x',prepareOnly:true,silent:true},0)"),true);const m=run('posted.at(-1)');assert.equal(m.cacheSaved,true);assert.equal(m.geometry,undefined);
});
test('a model whose print has changed is not read, and goes at the next start',async()=>{
 const run=page();await run(`shapePut('x','m',${model})`);await run(`shapePut('y','m',${model})`);run(`YardFleetData.shapes.x='${B}'`);assert.equal(await run("shapeGet('x','m')"),null);assert.equal(await run("keptModel({key:'x',lite:true},0)"),false);
 await run('shapesTrim(db)');assert.deepEqual([...run('disk').keys()],['y|'+A+'|m']);
});
test('every bundled ship has a print, and none share one',()=>{
 const D=F.loadFleet(root),keys=Object.keys(D.designs);for(const k of keys)assert.match(D.shapes[k]||'',/^[a-f0-9]{16}$/,k);assert.equal(new Set(keys.map(k=>D.shapes[k])).size,keys.length);
});
