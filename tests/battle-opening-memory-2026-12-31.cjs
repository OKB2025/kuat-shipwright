// 2026-12-31 (docs/battle-opening-memory-2026-12-31.md) The finished 3D models of the bundled ships come with the game: what a file holds is what the game would make, and it is used only while it belongs to the ship's print.
'use strict';
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),zlib=require('node:zlib'),assert=require('node:assert/strict'),{test}=require('node:test');
const root=path.resolve(process.env.KS_TEST_ROOT||path.join(__dirname,'..')),engine=fs.readFileSync(path.join(root,'js/engine.js'),'utf8'),F=require('../scripts/example-files.cjs'),S=require('../scripts/example-shapes.cjs');
const cut=(a,b)=>{const i=engine.indexOf(a),j=engine.indexOf(b,i+a.length);assert.ok(i>=0&&j>i,a);return engine.slice(i,j);};
const {pack,unpack,designPatch,patchDesign,grid}=new Function(cut('const MODEL_ARRAYS = ','const MODEL_WAIT')+';return {pack:packModel,unpack:unpackModel,designPatch,patchDesign,grid:modelGrid};')(),weigh=b=>zlib.gzipSync(b).length;
// a and b alike to the last bit; but the points and the places on the picture by what near says
const same=(a,b,near=null,at='')=>{assert.equal(Object.prototype.toString.call(a),Object.prototype.toString.call(b),at);if(ArrayBuffer.isView(a)){const m=near?.(at.split('.').pop());if(m!=null){assert.equal(a.length,b.length,at);let most=0;for(let i=0;i<a.length;i++)most=Math.max(most,Math.abs(a[i]-b[i]));assert.ok(most<=m,at+' '+most);return;}assert.ok(Buffer.from(a.buffer,a.byteOffset,a.byteLength).equals(Buffer.from(b.buffer,b.byteOffset,b.byteLength)),at);return;}
 if(a&&typeof a==='object'){assert.deepEqual(Object.keys(a),Object.keys(b),at);for(const k of Object.keys(a))same(a[k],b[k],near,at+'.'+k);}else assert.ok(Object.is(a,b),at+': '+a+' '+b);};
test('a model goes into a file and comes out as it was, what it shares still shared',()=>{
 const geo={pos:new Float32Array([1.5,-0,NaN,Infinity,1e-40,3]),idx:new Uint16Array([0,1,2]),n:2,bounds:[-Infinity,-0,NaN,1,2,0.1]},all=[Float64Array,Int32Array,Uint32Array,Int16Array,Int8Array,Uint8Array,Uint8ClampedArray].map(A=>new A([1,2,250]));
 const m={design:{c:{name:{v:'帝国 “é”'}}},geometry:{meshes:{a:{geo,tex:null},b:{geo,emi:undefined}},all,empty:new Float32Array(0),view:new Float32Array(new Float32Array([9,8,7,6]).buffer,4,2),parts:[{id:1,spans:{}}],none:null}},r=unpack(pack(m));
 same(m,r);const many={pos:Float32Array.from({length:3000},(_,i)=>i%3?-0.1*i:NaN),idx:Uint16Array.from({length:3000},(_,i)=>i*7),wide:Uint32Array.from({length:900},(_,i)=>i*5e6),near:Int8Array.from({length:900},(_,i)=>i*7)};same(many,unpack(pack(many,weigh)));assert.ok(weigh(pack(many,weigh))<weigh(pack(many)));
 assert.equal(r.geometry.meshes.a.geo,r.geometry.meshes.b.geo);assert.equal(r.geometry.view.buffer.byteLength,8);
 for(const v of [new Map(),()=>{},{$:1},new Date(0)])assert.throws(()=>pack({v}));const f=pack(m);assert.throws(()=>unpack(f.subarray(0,f.length-1)));assert.throws(()=>unpack(new Uint8Array(20)));
});
test('the points of a mesh move by a millimetre at most, those in one place stay in one place, and the picture stays where it lies',()=>{
 const n=900,pos=new Float32Array(n*3),uv=new Float32Array(n*2);for(let i=0;i<n;i++){const k=i%300;pos.set([k*1.37-200,(k%7)*3.3331,-(k%11)*9.01],i*3);uv.set(i<450?[pos[i*3]/48+3,-pos[i*3+2]/48]:[(i*37%100)/100,(i*53%100)/100],i*2);}
 for(const w of [null,weigh]){const m={geometry:{bounds:[-200,0,-90,209,20,0],meshes:{a:{geo:{n,pos,uv,nor:new Int8Array(n*3).fill(-5)}}}}},g=unpack(pack(m,w)).geometry.meshes.a.geo;same(m.geometry.meshes.a.geo,g,k=>k==='pos'?1e-3:k==='uv'?1.3e-4:null);assert.deepEqual([...g.pos.slice(0,900)],[...g.pos.slice(900,1800)]);}
 assert.ok(grid([0,0,0,1600,1,1])/2<=1e-3&&grid([0,0,0,6,1,1])/2<=6.2e-5);
});
test('a design is told by what it has other than its file',()=>{
 const a={name:'a',parts:[{k:1},{k:2,x:null},{k:3}],z:{q:[1,2]}};for(const b of [a,{...a,name:'b'},{name:'a',z:a.z,parts:a.parts},{...a,parts:[{k:1},{k:2,x:0}]},{...a,parts:[...a.parts,{k:4}],n:{}},{parts:[]},{name:null,parts:{0:1},z:{q:[1,2],r:1}}]){const d=designPatch(a,b),was=JSON.stringify(a);assert.equal(JSON.stringify(patchDesign(a,d&&JSON.parse(JSON.stringify(d)))),JSON.stringify(b));assert.equal(JSON.stringify(a),was);}assert.equal(designPatch(a,structuredClone(a)),undefined);
});
const D=F.loadFleet(root);
test('every ship that the automatic fleets sail has its model in the game, and every model there is of the print its ship has now',()=>{
 const list=F.readModels(root),auto=S.autoShips(root);for(const k of ['imperial','venator','lucrehulk','cr90'])assert.ok(auto.includes(k),k);const late=[...new Set([...auto,...Object.keys(list).filter(k=>!list[k].picture)])].filter(k=>list[k]?.shape!==D.shapes[k]);assert.deepEqual(late,[],'node scripts/example-shapes.cjs --keys '+late.join()+' && node scripts/update-asset-manifest.cjs');
 assert.deepEqual(Object.keys(D.models).sort(),Object.keys(list).sort(),'of a design as it is now: node scripts/example-shapes.cjs --pictures');for(const [k,m] of Object.entries(D.models)){if(m.picture)assert.equal(D.designs[k],undefined,k);else assert.equal(m.shape,D.shapes[k]);assert.equal(F.sha(fs.readFileSync(path.join(root,m.url))),m.sha256,k);}
});
for(const key of (process.env.KS_KEY||'gozanti,raider_ii').split(','))test('the file of '+key+' holds what the game makes of it',()=>{
 let made=null;S.prints(root,[key],(k,b)=>{made=b;});const file=zlib.gunzipSync(fs.readFileSync(path.join(root,D.models[key].url)));assert.ok(Buffer.from(made).equals(file));const m=unpack(new Uint8Array(file));assert.ok(m.geometry.meshes.hull&&m.geometry.radial!==undefined);
});
// the Worker's own steps, with a device and a network of the test's
const A='0123456789abcdef',B='fedcba9876543210';
function page({picture=false,shape=A,bytes=null,fail=false,dead=false,store=true}={}){
 const gz=bytes||zlib.gzipSync(pack({geometry:{meshes:{hull:{geo:{pos:new Float32Array([1,2,3])}}},radial:{r:1}},design:{c:{name:{v:'n'}}}})),asked=[],posted=[];
 const cx=vm.createContext({Map,JSON,Promise,setTimeout:(f,ms)=>setTimeout(f,ms===20000?20:ms),clearTimeout,console:{warn(){}},URL,Response,DecompressionStream,TextDecoder,Uint8Array,ArrayBuffer,Float32Array,location:{href:'http://x/'},KSAssetCache:{getBlob:async(url,sha)=>{asked.push([url,sha]);if(fail)throw Error('offline');if(dead)await new Promise(()=>{});return new Blob([gz]);}},posted});
 vm.runInContext(`const YardFleetData={shapes:{x:'${A}'},models:{x:{url:'data/examples/x/model.bin.gz',sha256:'s',${picture?'picture:true':`shape:'${shape}'`}}}},now=()=>0,diskOpen=async()=>null,RADIAL_CACHE_MAX=24,radialCache=new Map(),C={solidFault:()=>null},exampleRow=()=>({p:{len:9},model:{surface:true}}),post=m=>posted.push(m),keptRadial=async()=>null;let read=0;const readExample=async()=>({name:'file',parts:[]});const exampleFigures=async()=>{read++;return {profile:{},displayStats:{}};};`
  +cut('const SHAPES = ','// Derived data of a design (display')+cut('async function keptModel(','// (A plain function: the fleet job itself'),cx);return {ask:j=>vm.runInContext(`keptModel(${JSON.stringify({key:'x',id:1,...j})},0)`,cx),asked,posted,read:()=>vm.runInContext('read',cx)};
}
test('a battle takes the model that comes with the game; the figures it has already are not read again',async()=>{
 const p=page();assert.equal(await p.ask({lite:true,profileKnown:true,statsKnown:true}),true);const m=p.posted[0];assert.equal(m.src,'kept');assert.equal(m.design.name,'n');assert.deepEqual([...m.geometry.meshes.hull.geo.pos],[1,2,3]);assert.equal(m.radial.r,1);assert.equal(p.read(),0);assert.deepEqual(p.asked,[['http://x/data/examples/x/model.bin.gz','s']]);
 assert.equal(await p.ask({lite:true}),true);assert.equal(p.read(),1);
});
test('a vehicle as a landing shows it comes with the game too, and is taken for nothing else',async()=>{
 const p=page({picture:true});assert.equal(await p.ask({picture:true}),true);const m=p.posted[0];assert.deepEqual([m.src,m.radial,m.profile,m.stats,m.design.name],['kept',null,null,null,'n']);assert.equal(p.read(),0);assert.equal(await p.ask({lite:true}),false);assert.equal(await p.ask({picture:true,paint:'cis'}),false);assert.equal(p.asked.length,1);
});
test('a model of another print, one that cannot be fetched or read, and all that asks for something else: the ship is made as before',async()=>{
 const q=page({shape:B});assert.equal(await q.ask({lite:true}),false);assert.equal(q.asked.length,0);assert.equal(await page({fail:true}).ask({lite:true}),false);assert.equal(await page({bytes:Buffer.from('no')}).ask({lite:true}),false);assert.equal(await page({bytes:zlib.gzipSync('nothing of the kind')}).ask({lite:true}),false);
 const d=page({dead:true});assert.equal(await d.ask({lite:true}),false,'a line that has gone dead');assert.equal(await d.ask({lite:true}),false);assert.equal(d.asked.length,1,'not asked again at once');assert.equal(await page().ask({lite:true,noFile:true}),false);
 const p=page();for(const j of [{paint:'republic'},{picture:true},{trial:true},{statsOnly:true},{ground:true}])assert.equal(await p.ask(j),false);assert.equal(p.asked.length,0);
});
