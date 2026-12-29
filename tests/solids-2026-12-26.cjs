// 2026-12-26 #191, #230 (the order of the calculation work, put into words by Claude and allowed by the user: 「#191として、設計の「重なりを除いた体積」と「外に出ている面」の計算をManifoldにまとめる。体積の数え間違いもここで一緒に直す。」): what a body adds to the ship, what of its faces lies
// outside, what of a gun house lies inside and what an engine mount support adds are worked out from closed solids. The bodies here are boxes, so every figure is known beforehand.
// Run: node --test tests/solids-2026-12-26.cjs
'use strict';
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),crypto=require('node:crypto'),assert=require('node:assert/strict'),{test}=require('node:test');
const root=path.resolve(process.env.KS_TEST_ROOT||path.join(__dirname,'..')),read=f=>fs.readFileSync(path.join(root,f),'utf8'),MARK='surfaceCopyIdentity, surfaceCaptureConfig,';
function load(before=''){
 const cx=vm.createContext({console});if(before)vm.runInContext(before,cx);for(const f of ['data/reference.js','data/imperial2.js','data/fleet.js'])vm.runInContext(read(f),cx,{filename:f});
 const src=read('js/core.js');assert.equal(src.split(MARK).length,2);vm.runInContext(src.replace(MARK,MARK+' SOLIDS:{solidMesh,solidSkin,solidUnfold,subtractBoxMesh,hatchMouthWalls,cutHatchMouths,SOLID_NONE,solidSound,zoneHostVolume,podUnionScale,REFERENCE_ASSETS,solidCommon,solidJoined,solidLeft,structuralAdded,meshVolume,structuralMaterial,engineSupportMaterial,surfacePatches,solidMeshArea,hullStructureGeometry,solidRemains},'),cx,{filename:'js/core.js'});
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
 const src=read('js/core.js'),m=/^const WASM='([A-Za-z0-9+/=]+)';/m.exec(src);assert.ok(m);assert.match(src,/^\/\/ 2026-12-28 [^]{1,60000}?\nreturn out;\}\)\(\);\n\/\* solid library: begin\. Manifold 4\.0\.0 \(npm manifold-3d/)/* 2026-12-28 the file's own Math (docs/same-result-everywhere-2026-12-28.md) stands before it: the library uses it too (was: the library first) */;
 assert.equal(crypto.createHash('sha256').update(Buffer.from(m[1],'base64')).digest('hex'),'9d749c9e04e6c2af502f2748b4f2fc667e10ecb10ed04ecd63148d8a8f001695','manifold.wasm of the package');
 assert.match(read('assets/licenses/manifold-LICENSE.txt'),/Apache License/);assert.match(read('index.html'),/assets\/licenses\/manifold-LICENSE\.txt/);
 // What is not the package's own is written by scripts/embed-solid-library.cjs too: an update of the library must not lose a change made by hand here (drop was missing in the script once).
 const {tail,BEGIN,END}=require(path.join(root,'scripts/embed-solid-library.cjs')),block=src.slice(src.indexOf(BEGIN),src.indexOf(END));assert.ok(block.length>5e5);assert.ok(block.endsWith(tail()),'the end of the block is the script\'s');
 const cx=vm.createContext({console});vm.runInContext(block,cx);const [a,b,c]=vm.runInContext('(()=>{const a=SolidLibrary.get(),b=SolidLibrary.get();SolidLibrary.drop();return [a,b,SolidLibrary.get()];})()',cx);assert.ok(a===b&&c!==a&&typeof c.Manifold.union==='function','made once, and anew after drop');assert.equal(typeof vm.runInContext('SolidLibrary.prepare',cx),'function');
});
test('a body made of bodies: their common room counts once, one turned inside out counts, a hollow stays a hollow',()=>{
 const v=T=>K.solidMesh(own(K,...T)).volume;
 near(v([box([0,0,0],[10,10,10]),box([5,0,0],[15,10,10])]),1500,'two that overlap by half');
 near(v([box([0,0,0],[10,10,10]),box([20,0,0],[30,10,10],true)]),2000,'the second is turned inside out');
 near(v([box([0,0,0],[10,10,10]),box([2,2,2],[8,8,8],true)]),1000-216,'a hollow');
 near(v([box([0,0,0],[10,10,10]),box([10,0,0],[20,10,10])]),2000,'two side by side');
 near(v([box([0,0,0],[10,10,10]),box([2,2,2],[8,8,8],true),box([4,4,4],[6,6,6])]),1000-216+8,'a body that stands in the hollow');
 near(v([box([0,0,0],[10,10,10]),box([2,2,2],[8,8,8],true),box([5,4,4],[15,6,6])]),1000-216+3*4+5*4,'one that reaches into it');
});
// Recusant, structures 270 to 273 and 295 to 298: folded plates drawn over themselves. Beyond the crossing the surface looks inwards, and that part was taken off instead of counted (13,080 for 14,465 m³).
test('a body whose surface goes through itself: what lies beyond the crossing counts too',()=>{
 // A prism over an outline whose sides cross in (2, 2): on one side of the crossing a triangle of 4 m², on the other one of 1 m² the other way round.
 const prism=(P,h)=>{const T=[],n=P.length;for(let i=1;i+1<n;i++){T.push(...P[0],h,...P[i],h,...P[i+1],h);T.push(...P[0],0,...P[i+1],0,...P[i],0);}for(let i=0;i<n;i++){const a=P[i],b=P[(i+1)%n];T.push(...a,0,...b,0,...b,h,...a,0,...b,h,...a,h);}return T;};
 const bow=prism([[0,0],[3,3],[3,1],[0,4]],5),turned=[];for(let i=0;i<bow.length;i+=9)turned.push(...bow.slice(i,i+3),...bow.slice(i+6,i+9),...bow.slice(i+3,i+6));
 for(const [T,why] of [[bow,'as drawn'],[turned,'turned inside out']]){const m=K.solidMesh(own(K,T));near(m.volume,(4+1)*5,why);assert.equal(m.crossed,1);}
 near(K.solidMesh(own(K,bow,box([10,0,0],[12,2,2]))).volume,33,'beside another body');near(K.solidMesh(own(K,box([-1,-1,-1],[5,5,6]),turned)).volume,252,'within another body of the mesh');
 const far=bow.map((v,i)=>v+[1000,0,0][i%3]);near(K.solidMesh(vm.runInContext('(t=>Float32Array.from(t))',K.cx)(far)).volume,25,'a kilometre away, with corners of 32 bits',1e-3);
 near(added(K,[own(K,bow)],[{T:own(K,box([0,0,0],[3,4,5])),V:60}])[0],60-25,'what a box around it adds after it');
 // A turn and a half round the same corner: the part that lies over itself the same way round (w = 2) is no other solid, and the body stays as it is.
 const ring=K.solidMesh(own(K,prism([[4,0],[1.2360679,3.8042261],[-3.2360679,2.351141],[-3.2360679,-2.351141],[1.2360679,-3.8042261]].map((_,i,P)=>P[i*2%5]),1)));assert.ok(!ring.crossed,'a five-pointed star drawn in one line');
 assert.ok(!K.solidMesh(own(K,box([0,0,0],[10,10,10]),box([5,0,0],[15,10,10]))).crossed,'two bodies that lie in one another do not cross themselves');
});
// 2026-12-26 (physics review 1): the first version put a lid on a hole of any size, so that an open body silently became another one.
test('a slit no wider than the rounding of the corners is closed; a body with a real hole has no solid, and the older calculation stays for it',()=>{
 // The face y=0 of the box has one more corner, h above its lower edge: between that edge and the two triangles that end in it a sliver is missing.
 const slit=h=>{const T=[],rows=box([0,0,0],[10,10,10]);for(let i=0;i<rows.length;i+=9){const t=rows.slice(i,i+9);if(![1,4,7].every(j=>t[j]===0))T.push(...t);}const A=[0,0,0],B=[10,0,0],C=[10,0,10],D=[0,0,10],P=[5,0,h];for(const t of [[A,P,D],[P,C,D],[P,B,C]])T.push(...t.flat());return own(K,T);};
 const m=K.solidMesh(slit(1.5e-4));assert.equal(m.holes?.length,1,'on the average 0.75e-4 m wide, in a body of 10 m whose corners are taken for one within 1e-4 m');near(m.volume,1000,'closed');
 for(const [T,why] of [[slit(1e-3),'a millimetre'],[own(K,box([0,0,0],[10,10,10]).slice(9)),'half of a face missing'],[own(K,box([0,0,0],[10,10,10]).slice(18)),'a face missing'],[own(K,SHEET),'a sheet']])assert.equal(K.solidMesh(T),K.SOLID_NONE,why);
 // Side by side with a closed one the figures are the older calculation's.
 const old=load(NO_WASM),open=box([0,0,0],[10,10,10]).slice(18),run=k=>added(k,[own(k,box([5,2,2],[15,8,8]))],[{T:own(k,open),V:900},{T:own(k,box([8,3,3],[20,7,7])),V:192}]);const a=run(K),b=run(old);a.forEach((x,i)=>near(x,b[i],'body '+i,1e-9));
});
test('faces of two bodies that lie in one another and look the same way: the hull keeps them, then the structure with the lower number; a wing keeps its own beside a structure',()=>{
 const area=s=>{const o={};for(const p of K.surfacePatches(s))o[p.host]=(o[p.host]||0)+p.exposedArea;return o;},put=(s,kind,c,z)=>{const p=K.C.placePart(s,kind,c,z,{form:'box'},false);assert.ok(p?.id);return 'p'+p.id;};
 for(const [c,d] of [[100,110],[110,100]]){const s=design(K),a=put(s,'struct',[c,100,0],[20,20,20]),b=put(s,'struct',[d,100,0],[20,20,20]),A=area(s);near(A[a],2000,'the first keeps all of its top, bottom and sides');near(A[b],1200,'the second the rest');}
 {const s=design(K,false),bare=area(s).hull,a=put(s,'struct',[150,150,50],[40,40,20]),A=area(s);near(A.hull,bare,'a structure in the hull, its top in the hull\'s: the hull keeps the face');assert.ok(!(A[a]>1e-6),'and the structure shows nothing: '+A[a]);
  const t=put(s,'struct',[150,155,-50],[40,40,30]),B=area(s);near(B.hull,bare-1600,'one that stands out of the top by 10 m covers 40 x 40 m of it');near(B[t],1600+4*400,'and shows its top and 10 m of its sides');}
 for(const first of ['wing','struct']){const s=design(K),at={wing:[110,100,0],struct:[100,100,0]},ids={};ids[first]=put(s,first,at[first],[20,20,20]);const other=first==='wing'?'struct':'wing';ids[other]=put(s,other,at[other],[20,20,20]);
  const rows=K.surfacePatches(s),flat=k=>rows.filter(p=>p.host===ids[k]).reduce((n,p)=>n+(Math.abs(p.normal[2])>.999?p.exposedArea:0),0);const alone=design(K),w=put(alone,'wing',at.wing,[20,20,20]),W=K.surfacePatches(alone).filter(p=>p.host===w&&Math.abs(p.normal[2])>.999).reduce((n,p)=>n+p.exposedArea,0);
  near(flat('struct'),800,first+' first: the structure\'s two sides');assert.ok(W>0);near(flat('wing'),W,first+' first: the wing\'s two ends, which lie in them');}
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
function design(k,assembly=true){const s=k.C.newShip({L:300,W:200,H:160,assembly,plan:'rect',sec:'rect'},'Solids');s.parts=[];s.fits=[];s.nextId=1;s.armor={hull:0,cit:0};s.detail=0;return s;}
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
// Turned boxes, each written in its own box: the corners they share differ in the last digits of a 32-bit number (as the TIE/in's panels and their frames do, 11 % of its outside).
const turn=([x,y,z])=>{const a=.7,b=.4,u=x*Math.cos(a)-y*Math.sin(a),v=x*Math.sin(a)+y*Math.cos(a);return [u*Math.cos(b)+z*Math.sin(b)+103.7,v+97.3,z*Math.cos(b)-u*Math.sin(b)+11.9];};
const put=(s,lo,hi)=>{const W=corners(lo,hi).map(turn),l=[0,1,2].map(k=>Math.min(...W.map(w=>w[k]))),h=[0,1,2].map(k=>Math.max(...W.map(w=>w[k]))),c=l.map((v,k)=>(v+h[k])/2),z=l.map((v,k)=>h[k]-v),p=mesh(K,s,c,[z[0],z[2],z[1]],[[[-.5,-.5,-.5],[.5,.5,.5]]]),C=corners(lo,hi),T=box(lo,hi),f=[];
  for(let i=0;i<T.length;i+=9)f.push([0,3,6].map(j=>C.findIndex(q=>q.every((x,n)=>x===T[i+j+n]))));p.mesh=vm.runInContext('('+JSON.stringify({v:W.map(w=>w.map((v,k)=>(v-c[k])/z[k])),f})+')',K.cx);delete p._shape;return p;};
test('faces that lie on one another but for the rounding of their corners are not outside either; with a gap that can be seen they are',()=>{
 const seen=list=>{const s=design(K);for(const [lo,hi] of list)put(s,lo,hi);K.C.computeStats(s);return outside(K,s);};
 near(seen([[[0,0,0],[7,11,13]]]),622,'one',1e-5);near(seen([[[0,0,0],[7,11,13]],[[7,0,0],[16,11,13]]]),622+2*(9*11+9*13),'side by side',1e-5);
 near(seen([[[0,0,0],[7,11,13]],[[7,3,4],[16,8,9]]]),622+4*9*5,'a smaller one on a side: the rest of the side stays outside',1e-5);
 near(seen([[[0,0,0],[7,11,13]],[[7.001,0,0],[16.001,11,13]]]),2*(7*11+7*13+11*13)+2*(9*11+9*13+11*13),'a millimetre apart',1e-5);
});
test('faces in one plane that look the same way belong to the first body, also where their corners differ by rounding and other bodies have cut them',()=>{
 // Dreadnaught, structures 100 and 437: both end at x = 53 m; 224 of the 343 m² they have in common went to the later one, whose plates are others.
 const s=design(K),of=(lo,hi)=>'p'+put(s,lo,hi).id,A=of([0,0,0],[30,20,10]),B=of([5,5,5],[12,15,14]),D=of([15,-5,4],[25,25,10]),E=of([26,2,3],[40,9,10]),o={};for(const p of K.surfacePatches(s))o[p.host]=(o[p.host]||0)+p.exposedArea;
 near(o[A],2200-7*10-2*10*6-7*7,'the first: without the places where the others stand on it or come out of its sides',1e-5);near(o[B],70+2*17*4,'the second, out of its top',1e-5);near(o[D],2*(2*10*5+10*6+2*5*6),'the third, flush with its top',1e-5);near(o[E],2*10*7+7*7+2*10*7,'the fourth, flush with it too',1e-5);
});
// 2026-12-26: the end plates of three structures of the Recusant (519, 552, 585) are drawn as a fan from a corner that does not see the whole outline, so that triangles lie on one another and look at each other. Each was counted, 1,458 m² of outside where
// there are 971.
const drawn=(s,T)=>{const id=new Map(),V=[],f=[];for(let i=0;i<T.length;i+=9)f.push([0,3,6].map(j=>{const q=T.slice(i+j,i+j+3),k=q.join();if(!id.has(k)){id.set(k,V.length);V.push(q);}return id.get(k);}));const l=[0,1,2].map(k=>Math.min(...V.map(v=>v[k]))),h=[0,1,2].map(k=>Math.max(...V.map(v=>v[k]))),c=l.map((v,k)=>(v+h[k])/2),z=l.map((v,k)=>h[k]-v);
 const p=K.C.placePart(s,'struct',c,[z[0],z[2],z[1]],{form:'box'},false);assert.ok(p?.id);p.form='mesh';p.mesh=vm.runInContext('('+JSON.stringify({v:V.map(v=>v.map((x,k)=>(x-c[k])/z[k])),f})+')',K.cx);delete p._shape;return p;};
test('a flat face that is drawn in folds is outside once, where the body is, and touches nothing where the body is not',()=>{
 const prism=(P,h)=>{const T=[],n=P.length;for(let i=1;i+1<n;i++){T.push(...P[0],h,...P[i],h,...P[i+1],h);T.push(...P[0],0,...P[i+1],0,...P[i],0);}for(let i=0;i<n;i++){const a=P[i],b=P[(i+1)%n];T.push(...a,0,...b,0,...b,h,...a,0,...b,h,...a,h);}return T;};
 // An L of 20 m², 5 m high. From its first corner the fan covers it without folds; from the others it runs out over the 16 m² that the L leaves free, and back.
 const L=[[0,0],[6,0],[6,2],[2,2],[2,6],[0,6]],seen=(from,...boxes)=>{const s=design(K),at=T=>T.map((v,i)=>v+[100,100,0][i%3]);drawn(s,at(prism(L.map((_,i)=>L[(i+from)%6]),5)));for(const [lo,hi] of boxes)drawn(s,at(box(lo,hi)));near(K.C.computeStats(s).volume,100+boxes.reduce((n,[l,h])=>n+(h[0]-l[0])*(h[1]-l[1])*(h[2]-l[2]),0),'volume',1e-5);return outside(K,s);};
 const folds=from=>{const m=own(K,prism(L.map((_,i)=>L[(i+from)%6]),5));return !!K.solidSkin(K.solidMesh(m),m).fold;};assert.equal(folds(0),false);assert.equal(folds(1),true);
 for(const from of [0,1,2,4,5]){near(seen(from),2*20+24*5,'alone, from corner '+from,1e-5);near(seen(from,[[0,0,5],[2,2,8]]),160+4*2*3,'something on it, from corner '+from,1e-5);near(seen(from,[[3,3,5],[5,5,8]]),160+2*4+4*2*3,'something that only a fold would touch, from corner '+from,1e-5);}
});
// 2026-12-27: each cut went on from the pieces that the cuts before it had left, and they multiplied: 517 folded triangles of the SPHA-T's body became 80,000 pieces in a minute, and its figures took more than eight minutes.
test('folds in many layers, each cut up its own way: of the layers over a place one goes with one that looks the other way, and the pieces do not multiply',()=>{
 let seed=5;const rnd=n=>{seed=(seed*1103515245+12345)%2147483648;return Math.floor(seed/2147483648*n);},area=t=>{let A=0;for(let j=0;j<t.length;j+=9)A+=((t[j+3]-t[j])*(t[j+7]-t[j+1])-(t[j+4]-t[j+1])*(t[j+6]-t[j]))/2;return A;};
 const run=(at,look,gap)=>K.solidUnfold(at,at.map(()=>1),f=>[0,0,look[f]],gap),fan=(P,z,up)=>P.slice(1,-1).map((p,i)=>{const q=[P[0],p,P[i+2]];if(!up)q.reverse();return q.flatMap(([x,y])=>[x,y,z]);});
 // Whole numbers: rectangles over one another in a field of 12 by 12, half of them looking up. Up less down stays over each square.
 for(let round=0;round<20;round++){const at=[],look=[],up=Array.from({length:144},()=>0);for(let k=0;k<8;k++){const x=rnd(8),y=rnd(8),w=1+rnd(12-x),h=1+rnd(12-y),u=k%2===0,P=[[x,y],[x+w,y],[x+w,y+h],[x,y+h]],from=rnd(4);for(const t of fan(P.map((_,i)=>P[(i+from)%4]),0,u)){at.push(t);look.push(u?1:-1);}for(let i=x;i<x+w;i++)for(let j=y;j<y+h;j++)up[i*12+j]+=u?1:-1;}
  const left=run(at,look,1e-6);let U=0,D=0;left.forEach((t,f)=>{if(!t)return;const A=area(t);assert.ok(A*look[f]>0);if(A>0)U+=A;else D-=A;});assert.ok(Math.abs(U-up.reduce((n,v)=>n+Math.max(0,v),0))<1e-4&&Math.abs(D-up.reduce((n,v)=>n+Math.max(0,-v),0))<1e-4,`round ${round}: up ${U}, down ${D}`);}
 // Five layers of a round plate of 36 corners, each drawn from another corner, a ten-millionth of a metre apart: one stays, looking up as three of the five do.
 const R=Array.from({length:36},(_,i)=>[Math.cos(i*Math.PI/18),Math.sin(i*Math.PI/18)]),at=[],look=[];for(let k=0;k<5;k++)for(const t of fan(R.map((_,i)=>R[(i+k*5)%36]),k%3*1e-7,k%2===0)){at.push(t);look.push(k%2===0?1:-1);}
 const left=run(at,look,1e-5).filter(Boolean),pieces=left.reduce((n,t)=>n+t.length/9,0);assert.ok(left.every(t=>area(t)>0));assert.ok(Math.abs(left.reduce((n,t)=>n+area(t),0)-18*Math.sin(Math.PI/18))<1e-4);assert.ok(pieces<8000,pieces+' pieces of 170 triangles');
 // A plate of two triangles that looks up, and 7,200 small ones that look down on it: none stays; without one of them its room in the plate does.
 for(const out of [-1,4321]){const at=[],look=[];for(const t of fan([[0,0],[60,0],[60,60],[0,60]],0,true)){at.push(t);look.push(1);}for(let i=0;i<60;i++)for(let j=0;j<60;j++)for(const t of fan([[i,j],[i+1,j],[i+1,j+1],[i,j+1]],0,false)){if(at.length!==out)at.push(t),look.push(-1);else at.push([0,0,1e3,0,0,1e3,0,0,1e3]),look.push(-1);}
  const began=performance.now(),A=run(at,look,1e-6).reduce((n,t)=>n+(t?area(t):0),0);assert.ok(Math.abs(A-(out<0?0:.5))<1e-6,`${A} m² stay`);assert.ok(performance.now()-began<60000);}
 // 201 layers over one another in one place, looking up and down by turns: one stays.
 {const at=[],look=[];for(let k=0;k<201;k++)for(const t of fan([[0,0],[1,0],[1,1],[0,1]].map((_,i,P)=>P[(i+k)%4]),0,k%2===0)){at.push(t);look.push(k%2?-1:1);}const left=run(at,look,1e-6).map((t,f)=>t?area(t)*look[f]:0);assert.ok(Math.abs(left.reduce((n,v)=>n+v,0)-1)<1e-6&&left.every((v,f)=>v>=0&&(v===0||look[f]>0)),`${left.reduce((n,v)=>n+v,0)} m² stay`);}
 // What two of them have in common is a strip: as narrow as the gap they are no layers, wider they are.
 for(const w of [5e-7,1e-3]){const at=[],look=[];for(const [P,u] of [[[[0,0],[1,0],[1,1],[0,1]],true],[[[1-w,0],[2,0],[2,1],[1-w,1]],false]])for(const t of fan(P,0,u)){at.push(t);look.push(u?1:-1);}const left=run(at,look,1e-6);let U=0,D=0;left.forEach((t,f)=>{if(t)look[f]>0?U+=area(t):D-=area(t);});
  const gone=w>1e-6?w:0;assert.ok(Math.abs(U-(1-gone))<1e-9&&Math.abs(D-(1+w-gone))<1e-9,`strip of ${w} m: up ${U}, down ${D}`);}
});
test("a small hull's door has walls: the U-wing's hull is closed, and its solid holds what its sections do",()=>{
 // The mouth is one face of 3.0 x 2.6 m whose corners all lie outside the hull; its walls were left out, and the hull stood open there by 7.7 m².
 const zlib=require('node:zlib'),d=JSON.parse(zlib.gunzipSync(fs.readFileSync(path.join(root,'data/examples/u_wing/design.json.gz'))));delete d.structuralMaterial;const s=K.C.deserialize(vm.runInContext('('+JSON.stringify(d)+')',K.cx));K.C.remount(s);
 const p=s.parts.find(q=>q.primaryHull),g=K.hullStructureGeometry(s,p),m=K.solidMesh(g.materialTris);assert.equal(p.hullData.hatches.length,1);assert.ok(m.holes.every(h=>h.area<1e-6),'no lid worth the name');near(m.volume,g.volume,'solid against sections',1e-4);near(g.volume,85.42,'the hull less the mouth',1e-4);
});
// The library of k fails: at the calls to union, difference and intersection for which when(n) is true (n: their number from now on); of: 'solid' at the making of a solid from a mesh, 'mesh' at the reading of one's mesh. made: every solid it hands out; twice: how many were to be deleted that were gone already.
function faulty(k,when=()=>false,of='cut'){const made=[],state={calls:0,libraries:0,twice:0,made,of};k.cx.__f={when:n=>when(n),state};vm.runInContext(`{const F=__f,get=SolidLibrary.get;let last=null;SolidLibrary.get=function(){const m=get.call(SolidLibrary);if(m===last)return m;last=m;F.state.libraries++;
  for(const n of ['union','difference','intersection']){const f=m.Manifold[n];m.Manifold[n]=function(...a){if(F.state.of==='cut'&&F.when(F.state.calls++))throw new WebAssembly.RuntimeError('unreachable');const r=f.apply(this,a);F.state.made.push(r);return r;};}
  const holder=n=>{let p=m.Manifold.prototype;while(!Object.hasOwn(p,n))p=Object.getPrototypeOf(p);return p;}/* the solids it hands out are of the class beneath */,cuts=holder('splitByPlane'),split=cuts.splitByPlane;cuts.splitByPlane=function(...a){const r=split.apply(this,a);F.state.made.push(...r);return r;};
  const ends=holder('delete'),end=ends.delete;ends.delete=function(){if(this.isDeleted())F.state.twice++;return end.call(this);};
  const reads=holder('getMesh64'),read=reads.getMesh64;reads.getMesh64=function(...a){if(F.state.of==='mesh'&&F.when(F.state.calls++))throw new WebAssembly.RuntimeError('unreachable');return read.apply(this,a);};
  m.Manifold=new Proxy(m.Manifold,{construct(t,a){if(F.state.of==='solid'&&F.when(F.state.calls++))throw new WebAssembly.RuntimeError('unreachable');const r=new t(...a);F.state.made.push(r);return r;}});return m;};}`,k.cx);return state;}
const NO_WASM='delete globalThis.WebAssembly;',figures=(k,s)=>{const st=k.C.computeStats(s);return [st.volume,st.mass,st.hullArea,outside(k,s)];};
const several=k=>{const s=design(k);for(const [c,z] of [[[100,100,0],[20,20,20]],[[110,104,3],[20,20,20]],[[140,100,0],[20,20,20]],[[122,97,-4],[24,12,12]],[[133,106,6],[14,18,9]]])assert.ok(k.C.placePart(s,'struct',c,z,{form:'box'},false)?.id);return s;};
// 2026-12-27: LAAT/i, LAAV/i and the Kappa shuttle have a door on each side of one bay, and the two mouths meet in the middle of it. The second mouth got a wall there with nothing behind it, the faces of the first that lie in one plane with it
// were left standing twice, and the hull had no solid. All mouths of a hull or a structure are one body now.
test("two doors' mouths that meet in the middle of a bay: one way through, and the hull is closed",()=>{
 for(const k of ['laat_i_gunship','laav_i','kappa_shuttle']){const s=bundled(K,k),p=s.parts.find(q=>q.primaryHull),g=K.hullStructureGeometry(s,p),m=K.solidMesh(g.materialTris);assert.notEqual(m,K.SOLID_NONE,k+': closed');assert.ok(m.holes.every(h=>h.area<1e-6),k+': no lid worth the name');near(m.volume,g.volume,k+': solid against sections',5e-5*g.volume);
  const at=g.materialTris,B=p.hullData.hatches.filter(h=>h.face!=='bottom');assert.equal(B.length,2,k);let wall=0;for(let i=0;i<at.length;i+=9)if([2,5,8].every(q=>Math.abs(at[i+q])<1e-3))wall+=Math.abs((at[i+3]-at[i])*(at[i+7]-at[i+1])-(at[i+4]-at[i+1])*(at[i+6]-at[i]))/2;assert.ok(wall<1e-6,k+': no wall across the middle, '+wall+' m²');}
 // A box of 30 x 20 x 200 m with two mouths of 10 x 10 m that meet, or share 60 m, at a place that is no 32-bit number: what is left is the box less the way through, its walls turned into the way.
 for(const mid of [123.456789,-1234.56789,.1,0])for(const over of [0,30]){const whole=own(K,box([0,0,mid-100],[30,20,mid+100])),M=[[10,5,mid-over,20,15,mid+130],[10,5,mid-130,20,15,mid+over]];let T=whole;for(const b of M)T=K.subtractBoxMesh(T,b);T=[...T,...K.hatchMouthWalls(M,whole)];
  const m=K.solidMesh(own(K,T));assert.notEqual(m,K.SOLID_NONE,'closed, mid '+mid);let signed=0;for(let i=0;i<T.length;i+=9){const [a,b,c]=[0,3,6].map(j=>T.slice(i+j,i+j+3));signed+=(a[0]*(b[1]*c[2]-b[2]*c[1])+a[1]*(b[2]*c[0]-b[0]*c[2])+a[2]*(b[0]*c[1]-b[1]*c[0]))/6;}near(signed,30*20*200-10*10*200,'every face looks out of the box, mid '+mid,1e-3);near(m.volume,30*20*200-10*10*200,'mid '+mid,1e-4);let A=0;for(let i=0;i<T.length;i+=9){const e=[0,1,2].map(j=>T[i+3+j]-T[i+j]),f=[0,1,2].map(j=>T[i+6+j]-T[i+j]);A+=Math.hypot(e[1]*f[2]-e[2]*f[1],e[2]*f[0]-e[0]*f[2],e[0]*f[1]-e[1]*f[0])/2;}near(A,2*(30*20+30*200+20*200)-2*100+4*10*200,'its faces once each, mid '+mid,1e-4);}
 // Two mouths that share a part of their ends only, two that lie apart, one within the other: what they take away together is 20,000 m³ each time.
 const cut=(k,mid,M)=>{const T=k.cutHatchMouths(own(k,box([0,0,mid-100],[30,20,mid+100])),vm.runInContext('(a=>JSON.parse(a))',k.cx)(JSON.stringify(M)),()=>{throw Error('the older way is not asked');}),m=k.solidMesh(own(k,Array.from(T)));return {volume:m===k.SOLID_NONE?null:m.volume,area:k.solidMeshArea?.(T),T:Array.from(T)};},size=T=>{let A=0;for(let i=0;i<T.length;i+=9){const e=[0,1,2].map(j=>T[i+3+j]-T[i+j]),f=[0,1,2].map(j=>T[i+6+j]-T[i+j]);A+=Math.hypot(e[1]*f[2]-e[2]*f[1],e[2]*f[0]-e[0]*f[2],e[0]*f[1]-e[1]*f[0])/2;}return A;},whole=2*(30*20+30*200+20*200);
 for(const mid of [123.456789,0])for(const [what,M,A] of [['a part of their ends',[[10,5,mid,20,15,mid+130],[12,8,mid-130,22,18,mid]],whole-200+8000+2*(100-8*7)],['apart',[[2,2,mid-130,8,8,mid+130],[20,10,mid-130,28,18,mid+130]],whole-2*(36+64)+24*200+32*200],['one within the other',[[10,5,mid-130,20,15,mid+130],[12,7,mid-50,18,13,mid+50]],whole-200+8000]]){const r=cut(K,mid,M);near(r.volume,100000,what,1e-4);near(size(r.T),A,what+': faces',1e-4);}
 // The library refuses to join them: each has its walls by itself, and two that lie apart come out as before. Where that fails too the older way is asked, for each mouth.
 {const k=load();vm.runInContext(`{const m=SolidLibrary.get(),f=m.Manifold.union;m.Manifold.union=function(...a){globalThis.__n=(globalThis.__n||0)+1;const e=Error('refused');e.name='ManifoldError';throw e;};}`,k.cx);const r=cut(k,0,[[2,2,-130,8,8,130],[20,10,-130,28,18,130]]);near(r.volume,100000,'apart, not joined',1e-4);near(size(r.T),whole-2*(36+64)+24*200+32*200,'apart, not joined: faces',1e-4);assert.ok(k.cx.__n>0,'the union was asked, and refused');assert.ok(k.solidSound());}
 {const old=load(NO_WASM),asked=[];old.cutHatchMouths(own(old,box([0,0,-100],[30,20,100])),vm.runInContext('([[2,2,-130,8,8,130],[20,10,-130,28,18,130]])',old.cx),b=>(asked.push(b[0]),new Float32Array()));assert.deepEqual(asked,[2,20]);}
});
test('the library fails in the middle: made anew once it gives the same figures; where it fails for good the older calculation does, nothing is recorded with the design, and no solid is left behind',()=>{
 const A=several(K),a=figures(K,A);assert.ok(K.C.serialize(A).structuralMaterial?.key,'a record');
 let calls=0;{const k=load(),f=faulty(k),s=several(k),b=figures(k,s);assert.deepEqual(b,a);assert.equal(f.libraries,1);assert.equal(f.twice,0,'each solid is deleted once: one used after its deletion would throw, and not pass for a failure of the library');calls=f.calls;assert.ok(calls>=5,'calls: '+calls);assert.ok(f.made.length>5&&f.made.every(m=>m.isDeleted()),'every solid of a calculation is deleted');}
 for(let at=0;at<calls;at++){const k=load(),f=faulty(k,n=>n===at),s=several(k),b=figures(k,s);assert.ok(f.calls>at&&f.libraries===2,'failed once, at call '+at);assert.deepEqual(b,a);assert.ok(k.solidSound());assert.equal(k.C.serialize(s).structuralMaterial?.key,K.C.serialize(A).structuralMaterial.key);assert.ok(f.made.every(m=>m.isDeleted()));}
 for(let from=0;from<calls;from++){const said=[],k=load();k.cx.console.warn=(...x)=>said.push(x.join(' '));const f=faulty(k,n=>n>=from),s=several(k),b=figures(k,s);k.cx.console=console;b.forEach((v,i)=>near(v,a[i],`failing from call ${from}, figure ${i}`,1e-5));
  assert.ok(!k.solidSound());assert.equal(said.length,1,'said once');const r=k.C.serialize(s).structuralMaterial;if(!from)assert.equal(r,undefined,'no record');else assert.ok(!r||JSON.stringify(r)===JSON.stringify(K.C.serialize(A).structuralMaterial),'none, or the one made before the failure');assert.ok(f.made.every(m=>m.isDeleted()));
  if(!from){assert.equal(f.libraries,2,'tried anew once');s.parts[1].c[0]+=3;delete s.parts[1]._geom;figures(k,s);assert.equal(f.libraries,2,'and not again after that');assert.equal(said.length,1);}}
 for(const of of ['solid','mesh']){let n=0;{const k=load(),f=faulty(k,()=>false,of);assert.deepEqual(figures(k,several(k)),a);n=f.calls;assert.ok(n>=(of==='mesh'?1:5),of+': '+n);}
  for(const at of new Set([0,n>>1,n-1])){const k=load(),f=faulty(k,i=>i===at,of);assert.deepEqual(figures(k,several(k)),a,`${of} ${at} fails once`);assert.equal(f.libraries,2);assert.ok(k.solidSound());assert.ok(f.made.every(m=>m.isDeleted()));}
  for(const from of new Set([0,n>>1])){const said=[],k=load();k.cx.console.warn=(...x)=>said.push(x.join(' '));const f=faulty(k,i=>i>=from,of),s=several(k),b=figures(k,s);k.cx.console=console;b.forEach((v,i)=>near(v,a[i],`${of} fails from ${from}, figure ${i}`,1e-5));assert.ok(!k.solidSound());assert.equal(said.length,1);assert.equal(f.libraries,2);assert.ok(f.made.every(m=>m.isDeleted()));}}
});
test('records of the design: one worked out with the library is used where it cannot run; there none is made; one of an earlier version is worked out again',()=>{
 const s=several(K),a=figures(K,s),state=JSON.parse(JSON.stringify(K.C.serialize(s))),old=load(NO_WASM),open=(k,d)=>{const q=k.C.deserialize(vm.runInContext('('+JSON.stringify(d)+')',k.cx));k.C.remount(q);return q;};assert.equal(state.structuralMaterial.v,3);
 const steps=state.structuralMaterial.steps;{const q=open(old,state),b=figures(old,q);near(b[0],a[0],'volume');assert.deepEqual([...old.structuralMaterial(q).envelopeVolumes.values()],steps);assert.ok(old.structuralMaterial(q).fromRecord);}
 {const d={...state};delete d.structuralMaterial;const q=open(old,d);figures(old,q);assert.equal(old.C.serialize(q).structuralMaterial,undefined);assert.ok(!old.solidSound());}
 for(const v of [1,2]){const q=open(K,{...state,structuralMaterial:{...state.structuralMaterial,v,key:state.structuralMaterial.key.replace(/^3:/,v+':'),steps:steps.map(()=>1)},armoredMaterial:{v:3,key:'3:0:0',area:1}});assert.deepEqual(figures(K,q),a);assert.equal(K.C.serialize(q).structuralMaterial.v,3);}
});
const bundled=(k,key)=>{const zlib=require('node:zlib'),q=k.C.deserialize(vm.runInContext('('+zlib.gunzipSync(fs.readFileSync(key==='walker_landing_craft'?path.join(__dirname,'helpers/walker-landing-craft-design.json.gz')/* 2026-12-29 no example of the game any more */:path.join(root,`data/examples/${key}/design.json.gz`)))+')',k.cx));k.C.remount(q,{keepFitPose:true});k.C.syncCompartments(q);return q;};
test('without the library neither the engine mounts\' supports nor the armour behind an open door are written into the design',()=>{
 const old=load(NO_WASM),s=bundled(old,'tie_in_remodel'),before=JSON.stringify(s._structuralRecord.supports);assert.ok(JSON.parse(before).steps.length>=2,'the stored record has them');
 const added=()=>[...old.engineSupportMaterial(s)].map(e=>e.volume),kept=added();assert.deepEqual(kept,JSON.parse(before).steps,'the stored volumes are used');const mount=s.parts.find(p=>p.engineMountSupport);mount.c[0]-=1;
 const moved=added();assert.notDeepEqual(moved,kept,'worked out again for the engine in its new place');const after=old.C.serialize(s).structuralMaterial?.supports;assert.ok(!after||JSON.stringify(after)===before,'as stored, or none');assert.ok(!old.solidSound());
 const t=bundled(old,'walker_landing_craft'),h=t.hatches.find(q=>old.C.isSlidingHatch(t,q));assert.ok(h);h.open=1;delete t._armoredRecord;const area=old.C.armoredMaterialArea(t,0);assert.ok(area>0);assert.equal(old.C.serialize(t).armoredMaterial,undefined,'worked out, not recorded');
});
test('the record of a craft taken aboard says that its figures were worked out without the library; where there is one they are worked out again, once',()=>{
 const old=load(NO_WASM),warn=console.warn;console.warn=()=>{};try{const of=k=>{const s=bundled(k,'tie_in_remodel');delete s._structuralRecord;delete s.structuralMaterial;return JSON.parse(JSON.stringify(k.C.designCraftSnapshot(k.C.serialize(s),k.C.computeStats(s),'x')));},into=(k,r)=>JSON.parse(JSON.stringify(k.C.cleanDesignCraft(vm.runInContext('('+JSON.stringify(r)+')',k.cx))));
  const there=of(old),here=of(K);assert.equal(there.craft.olderSolids,true);assert.equal('olderSolids' in here.craft,false);
  assert.deepEqual(into(old,there),there,'kept as it is, with its mark, where it was made');const again=into(K,there);assert.deepEqual(again.craft,into(K,here).craft,'the figures of the library');assert.equal('olderSolids' in again.craft,false);
  // The power figures of a record are worked out from its design wherever it is read, so one made with the library that is read (and may be saved) without it is marked as well, and comes out as it was.
  const read=into(old,again);assert.equal(read.craft.olderSolids,true);assert.equal(read.craft.mass,again.craft.mass);assert.deepEqual(into(K,read),again);
 }finally{console.warn=warn;}
});
test('a marked record whose design cannot be worked out again stays as it is, with its mark; one that was out of date for another reason is dropped as before',()=>{
 const old=load(NO_WASM),warn=console.warn;console.warn=()=>{};try{const s=bundled(old,'tie_in_remodel');delete s._structuralRecord;const r=JSON.parse(JSON.stringify(old.C.designCraftSnapshot(old.C.serialize(s),old.C.computeStats(s),'x'))),into=(k,q)=>{const x=k.C.cleanDesignCraft(vm.runInContext('('+JSON.stringify(q)+')',k.cx));return x&&JSON.parse(JSON.stringify(x));};
  assert.equal(r.craft.olderSolids,true);
  // Whatever is wrong with a design, its figures come out somehow: here the calculation is broken on purpose (Math.cbrt, inside craftCombat alone).
  const broken=load();vm.runInContext("{const c=Math.cbrt;Math.cbrt=x=>{if(/craftCombat/.test(Error().stack))throw Error('broken');return c(x);};}",broken.cx);assert.ok(into(broken,{...r,craft:{...r.craft,powerProfile:{...r.craft.powerProfile,profileVersion:1}}})===null,'out of date and not to be worked out');
  assert.ok(broken.solidSound());const kept=into(broken,r);assert.ok(kept,'kept');assert.equal(kept.craft.olderSolids,true);assert.equal(kept.craft.mass,r.craft.mass);assert.ok(!kept.requiresBlueprint);
  // One whose blueprint cannot be read at all: the mark alone does not make it a record that waits for its blueprint.
  const lost=into(K,{...r,blueprint:{no:'design'}});assert.ok(lost,'kept');assert.equal(lost.craft.olderSolids,true);assert.ok(!lost.requiresBlueprint&&!lost.legacyReadOnly);
 }finally{console.warn=warn;}
});
test('a body that the library refuses is worked out the older way alone; those after it are not',()=>{
 const k=load(),boxes=[box([0,0,0],[10,10,10]),box([5,0,0],[15,10,10]),box([12,0,0],[20,10,10]),box([18,0,0],[30,10,10])].map(T=>own(k,T)),want=[0,1,2,3].map((_,i)=>[1000,500,500,1000][i]);
 vm.runInContext(`{const m=SolidLibrary.get(),f=m.Manifold.difference;globalThis.__n=[];m.Manifold.difference=function(...a){__n.push(1);if(__n.length===1){const e=Error('refused');e.name='ManifoldError';throw e;}return f.apply(this,a);};}`,k.cx);
 const list=vm.runInContext('(a=>Array.from(a))',k.cx)(boxes.map((T,i)=>vm.runInContext('((T,under)=>({T,under:Array.from(under)}))',k.cx)(T,boxes.slice(0,i)))),out=[...k.solidRemains(list)];
 assert.equal(out[0],1000);assert.equal(out[1],null,'refused');near(out[2],want[2],'after it');near(out[3],want[3],'after it');assert.ok(k.solidSound());assert.equal(k.cx.__n.length,3);
});
test("a hangar's end flush with the hull's shut door is the door's face, not a second one (Walker Landing Craft)",()=>{
 // Its fore face of 514.80 m2 stood 509.03 m2 open behind the 489.06 m2 of the door: the sheets of a door are no part of the hull's solid.
 const craft=()=>bundled(K,'walker_landing_craft'),of=(s,h,f)=>K.surfacePatches(s).filter(q=>q.host===h&&f(q)).reduce((a,q)=>a+q.exposedArea,0),fore=q=>q.normal[0]>.99,end=q=>fore(q)&&q.area>500;
 const s=craft(),bay=s.parts.find(p=>p.k==='hangar'&&K.surfacePatches(s).some(q=>q.host==='p'+p.id&&end(q)));assert.ok(bay);const B='p'+bay.id,H='p'+s.parts.find(p=>p.primaryHull).id;
 near(of(s,B,end),19.97,'what the frame of the mouth leaves of it',1e-3);near(of(s,H,fore),585.61,'the door itself is open to view, with the hull around it',1e-3);
 // Off by the rounding of its numbers, before the door or behind it, the face still counts once. (Where it stood 4 micrometres before the door, neither of the two was counted until 2026-12-26.)
 for(const d of [-1e-5,1e-6,4e-6,1e-5]){const t=craft();t.parts.find(p=>p.id===bay.id).c[0]+=d;near(of(t,B,end)+of(t,H,fore),605.58,'moved by '+d,1e-3);}
 // Behind the open door it is open to view. (It was not: 19.97 m2 with the door open as with the door shut.)
 {const t=craft(),h=t.hatches.find(q=>K.C.isSlidingHatch(t,q));h.open=1;near(of(t,B,end),509.03,'with the door open',1e-3);near(of(t,H,fore),96.55,'the hull around it',1e-3);}
 // A body pressed against the shut door from outside covers as much of it, and its own face there is not outside either.
 {const t=craft(),q=K.surfacePatches(t).find(p=>p.host===B&&end(p)),x=Math.max(...Array.from(q.triangles).filter((_,i)=>i%3===0)),p=K.C.placePart(t,'struct',[x+2,q.center[1],q.center[2]],[4,4,4],{form:'box'},false);assert.ok(p?.id);
  near(of(t,'p'+p.id,()=>true),80,'five faces of the six',1e-6);near(of(t,H,fore),585.61-16,'the door less what the box covers',1e-3);}
});
test('what stands behind the leaf of a shut door, in the mouth, counts as if the door were not there (U-wing)',()=>{
 // Points spread over its skin: 80.29 +- 0.35 m2 of structure 2008 lie outside the bodies. The older way of cutting hid 3.55 m2 of it some centimetres behind the door.
 const s=bundled(K,'u_wing');near(K.surfacePatches(s).filter(q=>q.host==='p2008').reduce((a,q)=>a+q.exposedArea,0),80.84,'structure 2008',1e-3);
});
test('after each edit the figures are those of the same design worked out afresh: moving, resizing, removing and putting back, and a hatch in the hull',()=>{
 const zlib=require('node:zlib'),fresh=s=>{const d=JSON.parse(JSON.stringify(K.C.serialize(s)));delete d.structuralMaterial;delete d.armoredMaterial;const q=K.C.deserialize(vm.runInContext('('+JSON.stringify(d)+')',K.cx));K.C.remount(q);return q;},same=(s,why)=>{const anew=figures(K,fresh(s));figures(K,s).forEach((v,i)=>near(v,anew[i],why+', figure '+i,1e-9));};
 {const s=several(K),first=figures(K,s),p=s.parts[1];same(s,'as placed');p.c[0]+=3;delete p._geom;same(s,'moved');p.s[2]=31;same(s,'taller');const gone=s.parts.splice(0,1)[0];same(s,'without the first');s.parts.unshift(gone);p.c[0]-=3;p.s[2]=20;same(s,'put back');assert.deepEqual(figures(K,s),first);}
 const d=JSON.parse(zlib.gunzipSync(fs.readFileSync(path.join(root,'data/examples/u_wing/design.json.gz'))));delete d.structuralMaterial;const s=K.C.deserialize(vm.runInContext('('+JSON.stringify(d)+')',K.cx));K.C.remount(s);same(s,'U-wing');
 const p=s.parts.find(q=>q.k==='struct'&&!q.primaryHull);assert.ok(p);p.c[1]+=.05;same(s,'U-wing, a structure moved');
 // One whose engines stand on supports, and one with a hangar behind a door in its hull.
 for(const [key,by] of [['tie_in_remodel',.05],['walker_landing_craft',.4]]){const t=bundled(K,key),first=figures(K,t),e=t.parts.find(q=>q.k==='struct'&&!q.primaryHull&&!q.hullData);assert.ok(e);same(t,key);e.c[0]+=by;same(t,key+', a structure moved');e.c[0]-=by;same(t,key+', put back');figures(K,t).forEach((v,i)=>near(v,first[i],key+' as at first, figure '+i,1e-9));}
});
test('what a mesh of overlapping bodies really holds is the mesh\'s own share, whichever of its uses comes first; a Mon Cal pod has its measured share alone',()=>{
 const body=k=>mesh(k,design(k),[100,100,0],[20,20,20],[[[-.5,-.5,-.5],[.1,.5,.5]],[[-.1,-.5,-.5],[.5,.5,.5]]]);
 {const k=load(),p=body(k);near(k.zoneHostVolume(p),8000,'its room');near(k.C.partVolume(p),8000,'its volume',1e-5);const q=body(k);near(k.C.partVolume(q),8000,'its volume first',1e-5);near(k.zoneHostVolume(q),8000,'then its room');q.s=[40,10,5];near(k.zoneHostVolume(q),2000,'in another size');}
 const pod=Object.keys(K.REFERENCE_ASSETS).find(n=>/^moncal_pod_/.test(n)&&K.REFERENCE_ASSETS[n].unionVolume>0),a=K.REFERENCE_ASSETS[pod],s=design(K),p=K.C.placePart(s,'struct',[100,100,0],[20,20,20],{form:'box'},false);assert.ok(p?.id);Object.assign(p,{form:'reference',skinAsset:pod,s:[...a.size].map(v=>v*50)});delete p._shape;delete p._geom;
 assert.ok(K.podUnionScale(p)!==1);near(K.zoneHostVolume(p),a.unionVolume*p.s[0]*p.s[1]*p.s[2],'the room of a pod is its measured union',1e-4);
});
test('where WebAssembly cannot run, the older calculation stands in with the same figures',()=>{
 const old=load(NO_WASM);const A=own(old,box([0,0,0],[10,10,10]));assert.equal(old.solidMesh(A),old.SOLID_NONE);
 const f=k=>{const s=design(k);for(const [c,z] of [[[100,100,0],[20,20,20]],[[110,104,3],[20,20,20]],[[140,100,0],[20,20,20]]])assert.ok(k.C.placePart(s,'struct',c,z,{form:'box'},false)?.id);const st=k.C.computeStats(s);return [st.volume,st.mass,st.hullArea,outside(k,s)];},a=f(K),b=f(old);
 assert.ok(a.every(Number.isFinite)&&a[0]>16000&&a[0]<24000);a.forEach((v,i)=>near(b[i],v,'figure '+i,1e-5));
});
test('the scripts that write the bundled designs end with an error and write nothing where the library cannot be used',{timeout:600000},()=>{
 const os=require('node:os'),{spawnSync}=require('node:child_process'),copy=fs.mkdtempSync(path.join(os.tmpdir(),'ks-solids-'));try{
  for(const d of ['js','data','scripts'])fs.cpSync(path.join(root,d),path.join(copy,d),{recursive:true});fs.mkdirSync(path.join(copy,'assets'));fs.symlinkSync(path.join(root,'assets/source'),path.join(copy,'assets/source'));
  const all=()=>{const h=crypto.createHash('sha256');const walk=d=>{for(const e of fs.readdirSync(d,{withFileTypes:true}).sort((a,b)=>a.name<b.name?-1:1)){const f=path.join(d,e.name);if(e.isDirectory())walk(f);else h.update(f).update(fs.readFileSync(f));}};walk(path.join(copy,'data'));return h.digest('hex');},before=all();
  // Every context the scripts make is without WebAssembly; the designs' own records, which would do without the library, are taken out.
  fs.writeFileSync(path.join(copy,'no-wasm.cjs'),"const vm=require('node:vm'),make=vm.createContext;vm.createContext=(...a)=>{const x=make(...a);vm.runInContext('delete globalThis.WebAssembly',x);return x;};const zlib=require('node:zlib'),open=zlib.gunzipSync;zlib.gunzipSync=(...a)=>{const b=open(...a),t=b.toString('utf8');if(!t.includes('\"structuralMaterial\"'))return b;const d=JSON.parse(t);delete d.structuralMaterial;delete d.armoredMaterial;return Buffer.from(JSON.stringify(d));};");
  for(const args of [['scripts/refresh-examples.cjs','--ground-records','--keys','at_st'],['scripts/update-ship-examples.cjs','--keys','dreadnaught','--patch',path.join(copy,'out/patch.json'),'--blueprints',path.join(copy,'out/blueprints')]]){const r=spawnSync(process.execPath,['--require',path.join(copy,'no-wasm.cjs'),...args.map((a,i)=>i?a:path.join(copy,a))],{cwd:copy,env:{...process.env,KS_TEST_ROOT:copy},encoding:'utf8',maxBuffer:1<<28});
   assert.notEqual(r.status,0,args.join(' '));assert.match(r.stderr,/The library for solids failed while building (at_st|dreadnaught)/,r.stderr.slice(-600));assert.equal(all(),before,'nothing written: '+args[0]);assert.ok(!fs.existsSync(path.join(copy,'out')),'nor a patch or a blueprint');}
 }finally{fs.rmSync(copy,{recursive:true,force:true});}
});
