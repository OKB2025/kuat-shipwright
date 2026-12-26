// 2026-12-26 #191, #230 (the order of the calculation work, put into words by Claude and allowed by the user: 「#191として、設計の「重なりを除いた体積」と「外に出ている面」の計算をManifoldにまとめる。体積の数え間違いもここで一緒に直す。」): what a body adds to the ship, what of its faces lies
// outside, what of a gun house lies inside and what an engine mount support adds are worked out from closed solids. The bodies here are boxes, so every figure is known beforehand.
// Run: node --test tests/solids-2026-12-26.cjs
'use strict';
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),crypto=require('node:crypto'),assert=require('node:assert/strict'),{test}=require('node:test');
const root=path.resolve(process.env.KS_TEST_ROOT||path.join(__dirname,'..')),read=f=>fs.readFileSync(path.join(root,f),'utf8'),MARK='surfaceCopyIdentity, surfaceCaptureConfig,';
function load(before=''){
 const cx=vm.createContext({console});if(before)vm.runInContext(before,cx);for(const f of ['data/reference.js','data/imperial2.js','data/fleet.js'])vm.runInContext(read(f),cx,{filename:f});
 const src=read('js/core.js');assert.equal(src.split(MARK).length,2);vm.runInContext(src.replace(MARK,MARK+' SOLIDS:{solidMesh,SOLID_NONE,solidCommon,solidJoined,solidLeft,structuralAdded,meshVolume,structuralMaterial,engineSupportMaterial,surfacePatches,solidMeshArea,hullStructureGeometry},'),cx,{filename:'js/core.js'});
 return {C:vm.runInContext('Core',cx),cx,...vm.runInContext('Core.SOLIDS',cx)};
}
const K=load(),near=(a,b,why='',e=1e-6)=>assert.ok(Math.abs(a-b)<=Math.max(e,Math.abs(b)*e),`${why}: ${a} against ${b}`);
// A box as triangles that look outward (turned: inward). lo, hi: its corners.
const FACES=[[0,2,3,1],[4,5,7,6],[0,1,5,4],[2,6,7,3],[0,4,6,2],[1,3,7,5]],corners=(lo,hi)=>Array.from({length:8},(_,i)=>[i&4?hi[0]:lo[0],i&2?hi[1]:lo[1],i&1?hi[2]:lo[2]]);
function box(lo,hi,turned=false){const V=corners(lo,hi),T=[];for(const q of FACES)for(const t of [[0,1,2],[0,2,3]]){const [a,b,c]=t.map(i=>V[q[i]]);T.push(...a,...(turned?[...c,...b]:[...b,...c]));}
 let v=0;for(let i=0;i<T.length;i+=9){const [a,b,c]=[0,3,6].map(j=>T.slice(i+j,i+j+3));v+=(a[0]*(b[1]*c[2]-b[2]*c[1])+a[1]*(b[2]*c[0]-b[0]*c[2])+a[2]*(b[0]*c[1]-b[1]*c[0]))/6;}
 if(v>0===turned)for(let i=0;i<T.length;i+=9){const b=T.slice(i+3,i+6),c=T.slice(i+6,i+9);T.splice(i+3,6,...c,...b);}return T;}
const SHEET=box([2,-5,-5],[5,1,5]).slice(0,18);/* one side of a box */
const own=(k,...lists)=>vm.runInContext('(t=>Float64Array.from(t))',k.cx)(lists.flat()),added=(k,first,list)=>[...k.structuralAdded(vm.runInContext('(a=>Array.from(a))',k.cx)(first),vm.runInContext('(a=>Array.from(a))',k.cx)(list))];

test('the library in js/core.js is Manifold 4.0.0 as published, with its licence beside it',()=>{
 const src=read('js/core.js'),m=/^const WASM='([A-Za-z0-9+/=]+)';/m.exec(src);assert.ok(m);assert.match(src,/^\/\* solid library: begin\. Manifold 4\.0\.0 \(npm manifold-3d/);
 assert.equal(crypto.createHash('sha256').update(Buffer.from(m[1],'base64')).digest('hex'),'9d749c9e04e6c2af502f2748b4f2fc667e10ecb10ed04ecd63148d8a8f001695','manifold.wasm of the package');
 assert.match(read('assets/licenses/manifold-LICENSE.txt'),/Apache License/);assert.match(read('index.html'),/assets\/licenses\/manifold-LICENSE\.txt/);
});
test('a body made of bodies: their common room counts once, one turned inside out counts, a hollow stays a hollow',()=>{
 const v=T=>K.solidMesh(own(K,...T)).volume;
 near(v([box([0,0,0],[10,10,10]),box([5,0,0],[15,10,10])]),1500,'two that overlap by half');
 near(v([box([0,0,0],[10,10,10]),box([20,0,0],[30,10,10],true)]),2000,'the second is turned inside out');
 near(v([box([0,0,0],[10,10,10]),box([2,2,2],[8,8,8],true)]),1000-216,'a hollow');
 near(v([box([0,0,0],[10,10,10]),box([10,0,0],[20,10,10])]),2000,'two side by side');
 near(v([box([0,0,0],[10,10,10]).slice(9)]),1000,'a face with a triangle missing is closed');assert.equal(K.solidMesh(own(K,SHEET)),K.SOLID_NONE,'a sheet is no body');
});
test('bodies of one mesh that touch, side by side with the edges of their ends in common, have no wall between them',()=>{
 const area=T=>{const m=K.solidMesh(own(K,...T));let s=0;for(let i=0;i<m.F.length;i+=3){const [a,b,c]=[0,1,2].map(j=>[0,1,2].map(k=>m.V[m.F[i+j]*3+k])),e=b.map((v,k)=>v-a[k]),f=c.map((v,k)=>v-a[k]);s+=Math.hypot(e[1]*f[2]-e[2]*f[1],e[2]*f[0]-e[0]*f[2],e[0]*f[1]-e[1]*f[0])/2;}return s;};
 // The second one's end with its other diagonal: its triangles are not those of the first one's.
 const A=box([0,0,0],[10,10,10]),B=box([10,0,0],[20,10,10]),end=t=>[0,3,6].every(o=>t[o]===10),rows=T=>Array.from({length:T.length/9},(_,i)=>T.slice(i*9,i*9+9)),rest=rows(B).filter(t=>!end(t)),other=[[10,0,0,10,10,10,10,10,0],[10,0,0,10,0,10,10,10,10]].flat();assert.equal(rest.length,10);
 near(area([A]),600,'one');near(area([A,B]),1000,'two');near(area([A,rest.flat(),other]),1000,'two, their ends divided differently');near(area([A,B,box([20,0,0],[30,10,10])]),1400,'three');
 near(area([A,box([10,10,0],[20,20,10])]),1200,'two that share an edge alone');near(area([box([0,0,0],[10,10,10]),box([10,2,2],[20,8,8])]),600+4*60,'a smaller one on a side');
});
test('what a body adds is what neither of two bodies before it holds, whichever of them covers which part',()=>{
 const A=own(K,box([0,0,0],[10,10,10])),B=own(K,box([10,0,0],[20,10,10])),T=own(K,box([5,2,2],[15,8,8])),U=own(K,box([5,2,2],[25,8,8])),far=own(K,box([50,0,0],[60,10,10])),row=(T,V=K.solidMesh(T).volume)=>({T,V});
 const r=added(K,[A],[row(B),row(T),row(U),row(far)]);near(r[0],1000);assert.equal(r[1],0,'inside the two together');near(r[2],5*36,'what stands out of them');assert.equal(r[3],1000,'far off: its own volume, unrounded');
 near(added(K,[],[row(T),row(A)])[1],1000-5*36,'the order decides whose the common room is');
 const pod=added(K,[A],[row(own(K,box([5,0,0],[15,10,10])),700)])[0];near(pod,350,'a body with a volume of its own (a pod) adds the share its solid has left');
});
test('a gun house: its room inside the ship is what the bodies around it hold together',()=>{
 const house=own(K,box([0,0,0],[4,4,4])),L=T=>vm.runInContext('(a=>Array.from(a))',K.cx)(T);
 near(K.meshVolume(K.solidCommon(house,L([own(K,box([-5,-5,-5],[5,1,5])),own(K,box([-5,0,-5],[1,2,5]))]))),16+4,'two that overlap under it');
 assert.equal(K.solidCommon(house,L([own(K,box([9,9,9],[10,10,10]))])).length,0);assert.equal(K.solidCommon(house,L([own(K,SHEET)])),null,'a body without a solid: the older way is asked for');
});
const outside=(k,s)=>k.surfacePatches(s).reduce((a,p)=>a+p.exposedArea,0);
function design(k){const s=k.C.newShip({L:300,W:200,H:160,assembly:true,plan:'rect',sec:'rect'},'Solids');s.parts=[];s.fits=[];s.nextId=1;s.armor={hull:0,cit:0};s.detail=0;return s;}
function mesh(k,s,c,size,bodies){const p=k.C.placePart(s,'struct',c,size,{form:'box'},false);assert.ok(p?.id);const v=[],f=[];for(const [lo,hi,turned] of bodies){const at=v.length,V=corners(lo,hi);v.push(...V);const T=box(lo,hi,turned);for(let i=0;i<T.length;i+=9)f.push([0,3,6].map(j=>at+V.findIndex(q=>q.every((x,n)=>x===T[i+j+n]))));}
 p.form='mesh';p.mesh=vm.runInContext('('+JSON.stringify({v,f})+')',k.cx);delete p._shape;return p;}
test('a structure of overlapping bodies weighs and shows its one outside; faces inside its own bodies or against another structure are not outside',()=>{
 const s=design(K),p=mesh(K,s,[100,100,0],[20,20,20],[[[-.5,-.5,-.5],[.1,.5,.5]],[[-.1,-.5,-.5],[.5,.5,.5]]]);near(K.C.partVolume(p),8000,'its volume',1e-5);
 const st=K.C.computeStats(s);near(st.volume,8000,'the ship',1e-5);near(outside(K,s),2400,'its outside',1e-5);
 const q=K.C.placePart(s,'struct',[120,100,0],[20,20,20],{form:'box'},false);assert.ok(q?.id);const two=K.C.computeStats(s);near(two.volume,16000,'a second beside it',1e-5);near(outside(K,s),4000,'the faces they touch by are not outside',1e-5);
});
test('the bundled Dreadnaught: two structures that were counted as nothing, and engine mount supports that all stand free',()=>{
 const zlib=require('node:zlib'),d=JSON.parse(zlib.gunzipSync(fs.readFileSync(path.join(root,'data/examples/dreadnaught/design.json.gz'))));delete d.structuralMaterial;
 const s=K.C.deserialize(vm.runInContext('('+JSON.stringify(d)+')',K.cx));K.C.remount(s);const M=K.structuralMaterial(s);for(const id of [487,493])near(M.envelopeVolumes.get(id),548.16,'structure '+id,1e-4);
 const E=K.engineSupportMaterial(s);assert.equal(E.length,5);for(const e of E)near(e.volume,e.geometry.volume,'support '+e.part.id,1e-7);near(E.reduce((n,e)=>n+e.volume,0),111554.38,'together',1e-6);
});
test('faces that lie on one another but for the rounding of their corners are not outside either; with a gap that can be seen they are',()=>{
 // Turned boxes, each written in its own box: the corners they share differ in the last digits of a 32-bit number (as the TIE/in's panels and their frames do, 11 % of its outside).
 const turn=([x,y,z])=>{const a=.7,b=.4,u=x*Math.cos(a)-y*Math.sin(a),v=x*Math.sin(a)+y*Math.cos(a);return [u*Math.cos(b)+z*Math.sin(b)+103.7,v+97.3,z*Math.cos(b)-u*Math.sin(b)+11.9];};
 const put=(s,lo,hi)=>{const W=corners(lo,hi).map(turn),l=[0,1,2].map(k=>Math.min(...W.map(w=>w[k]))),h=[0,1,2].map(k=>Math.max(...W.map(w=>w[k]))),c=l.map((v,k)=>(v+h[k])/2),z=l.map((v,k)=>h[k]-v),p=mesh(K,s,c,[z[0],z[2],z[1]],[[[-.5,-.5,-.5],[.5,.5,.5]]]),C=corners(lo,hi),T=box(lo,hi),f=[];
  for(let i=0;i<T.length;i+=9)f.push([0,3,6].map(j=>C.findIndex(q=>q.every((x,n)=>x===T[i+j+n]))));p.mesh=vm.runInContext('('+JSON.stringify({v:W.map(w=>w.map((v,k)=>(v-c[k])/z[k])),f})+')',K.cx);delete p._shape;return p;};
 const seen=list=>{const s=design(K);for(const [lo,hi] of list)put(s,lo,hi);K.C.computeStats(s);return outside(K,s);};
 near(seen([[[0,0,0],[7,11,13]]]),622,'one',1e-5);near(seen([[[0,0,0],[7,11,13]],[[7,0,0],[16,11,13]]]),622+2*(9*11+9*13),'side by side',1e-5);
 near(seen([[[0,0,0],[7,11,13]],[[7,3,4],[16,8,9]]]),622+4*9*5,'a smaller one on a side: the rest of the side stays outside',1e-5);
 near(seen([[[0,0,0],[7,11,13]],[[7.001,0,0],[16.001,11,13]]]),2*(7*11+7*13+11*13)+2*(9*11+9*13+11*13),'a millimetre apart',1e-5);
});
test("a small hull's door has walls: the U-wing's hull is closed, and its solid holds what its sections do",()=>{
 // The mouth is one face of 3.0 x 2.6 m whose corners all lie outside the hull; its walls were left out, and the hull stood open there by 7.7 m².
 const zlib=require('node:zlib'),d=JSON.parse(zlib.gunzipSync(fs.readFileSync(path.join(root,'data/examples/u_wing/design.json.gz'))));delete d.structuralMaterial;const s=K.C.deserialize(vm.runInContext('('+JSON.stringify(d)+')',K.cx));K.C.remount(s);
 const p=s.parts.find(q=>q.primaryHull),g=K.hullStructureGeometry(s,p),m=K.solidMesh(g.materialTris);assert.equal(p.hullData.hatches.length,1);assert.ok(m.holes.every(h=>h.area<1e-6),'no lid worth the name');near(m.volume,g.volume,'solid against sections',1e-4);near(g.volume,85.42,'the hull less the mouth',1e-4);
});
test('where WebAssembly cannot run, the older calculation stands in with the same figures',()=>{
 const old=load('delete globalThis.WebAssembly;');const A=own(old,box([0,0,0],[10,10,10]));assert.equal(old.solidMesh(A),old.SOLID_NONE);
 const f=k=>{const s=design(k);for(const [c,z] of [[[100,100,0],[20,20,20]],[[110,104,3],[20,20,20]],[[140,100,0],[20,20,20]]])assert.ok(k.C.placePart(s,'struct',c,z,{form:'box'},false)?.id);const st=k.C.computeStats(s);return [st.volume,st.mass,st.hullArea,outside(k,s)];},a=f(K),b=f(old);
 assert.ok(a.every(Number.isFinite)&&a[0]>16000&&a[0]<24000);a.forEach((v,i)=>near(b[i],v,'figure '+i,1e-5));
});
