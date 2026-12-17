const drawAsset=k=>G.turretRenderAsset(C.FITS[k]?.asset||k).asset;
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict'),{test}=require('node:test');
const root=path.resolve(process.env.KS_TEST_ROOT||path.join(__dirname,'..')),cx=vm.createContext({console,performance:{now:()=>0}});
for(const file of ['data/reference.js','data/imperial2.js','data/fleet.js','js/core.js','js/gfx.js'])vm.runInContext(fs.readFileSync(path.join(root,file),'utf8'),cx,{filename:file});
const {C,G}=vm.runInContext('({C:Core,G:Gfx})',cx);
const fit=k=>({id:1,k,p:[40,30,20],a:2,ped:0,base:0,low:0,float:false,assetYaw:23});
const near=(a,b,e=.006)=>assert.ok(Math.abs(a-b)<=e,`${a} != ${b}`);
const point=(a,m,i)=>[0,1,2].map(k=>m.pos[i*3+k]*a.size[k]+a.c[k]);
const rangePoints=(a,m,r)=>Array.from({length:r.vertices},(_,i)=>point(a,m,r.firstVertex+i));
function rangeTriangles(a,m,r){const out=[];for(let i=r.firstIndex;i<r.firstIndex+r.indices;i+=3)out.push(Array.from(m.idx.subarray(i,i+3),j=>point(a,m,j)));return out;}
function pointOnTriangle(p,[a,b,c],eps=.008){
 const u=C.sub(b,a),v=C.sub(c,a),n=C.cross(u,v),nn=C.dot(n,n);if(nn<1e-20)return false;
 const w=C.sub(p,a);if(Math.abs(C.dot(w,n))/Math.sqrt(nn)>eps)return false;
 const uu=C.dot(u,u),uv=C.dot(u,v),vv=C.dot(v,v),wu=C.dot(w,u),wv=C.dot(w,v),den=uu*vv-uv*uv;if(Math.abs(den)<1e-20)return false;
 const x=(vv*wu-uv*wv)/den,y=(uu*wv-uv*wu)/den,tol=eps/Math.max(.01,Math.sqrt(Math.max(uu,vv)));return x>=-tol&&y>=-tol&&x+y<=1+tol;
}
function surfacesTouch(left,right){
 const flat=T=>new Float32Array(T.flat(2)),A=flat(left),B=flat(right);
 const crosses=(p,q,T)=>{const d=C.sub(q,p),length=C.len(d);if(length<1e-9)return false;const hit=C.rayTris(T,p,C.mul(d,1/length));return !!hit&&hit.t<=length+.008;};
 for(const [triangles,other,flatOther]of [[left,right,B],[right,left,A]])for(const t of triangles){
  if(t.some(p=>other.some(q=>pointOnTriangle(p,q))))return true;
  for(let i=0;i<3;i++)if(crosses(t[i],t[(i+1)%3],flatOther))return true;
 }
 return false;
}

for(const [family,limit,count]of [['TURRET_FAMILY_KEYS',5000,9],['LIGHT_TURRET_KEYS',3000,6]])test(`${family} and saved-key aliases stay within ${limit} actual rendered triangles per turret`,()=>{
 const catalog=Array.from(C[family]);assert.equal(catalog.length,count);
 const assets=new Set(catalog.map(k=>C.FITS[k].asset)),kinds=Object.keys(C.FITS).filter(k=>assets.has(C.FITS[k].asset));
 assert.equal(assets.size,count,'each current design retains its own regular model');
 if(family==='TURRET_FAMILY_KEYS')for(const oldSkin of [undefined,'ven_turret','ven_turret_3','dby_twin40_raised']){const legacy={...fit('htl'),...(oldSkin?{skinAsset:oldSkin}:{})},alias=C.fitSpec(legacy);assert.equal(alias.asset,C.FITS.refVen.asset,'the legacy DBY key resolves to the same budgeted native model');assert.ok(assets.has(alias.asset));assert.equal(legacy.skinAsset,undefined,'retired source skins cannot bypass the active model budget');assert.ok((G.meshFits({fits:[legacy]}).ni+G.meshReferenceFits({fits:[legacy]}).ni)/3<=limit);}
 for(const k of kinds){
  const a=C.REFERENCE_ASSETS[C.FITS[k].asset],m=C.decodeReference(C.FITS[k].asset);let source=a;
  const seen=new Set();while(source.dataFrom){assert.ok(!seen.has(source),'acyclic source data');seen.add(source);source=C.REFERENCE_ASSETS[source.dataFrom];assert.ok(source);}
  const packed=Buffer.from(source.data,'base64');assert.ok(a.n>0&&a.faces>0);assert.ok([2,4].includes(a.indexBytes));
  assert.equal(packed.length,a.n*10+a.faces*3*a.indexBytes,k+' packed payload contains exactly the advertised positions, UVs and complete triangles');
  assert.equal(m.pos.length,a.n*3);assert.equal(m.idx.length,a.faces*3);assert.ok(m.idx.length%3===0);
  for(const i of m.idx)assert.ok(Number.isInteger(i)&&i>=0&&i<a.n,k+' valid referenced vertex');
  for(const p of m.pos)assert.ok(Number.isFinite(p),k+' finite rendered coordinate');
  assert.ok(m.idx.length/3<=limit,`${k}: ${m.idx.length/3} triangles exceed ${limit}`);
  const f=fit(k),s={fits:[f]},drawn=G.meshFits(s).ni+G.meshReferenceFits(s).ni;
  assert.equal(drawn,drawAsset(k).faces*3,k+' the complete budgeted model is drawn exactly once');assert.ok(drawn/3<=limit);
  assert.ok(drawAsset(k).elevationIndexStart>=0&&drawAsset(k).elevationIndexStart<=drawn&&drawAsset(k).elevationIndexStart%3===0,k+' fixed and moving draw groups share the same budget');
 }
});

/* 2026-12-17 R24 turret swap (user「砲塔のモデル入れ替え」): the old twin40 and quad200 models were built with fixedDriveShoulders (round
   shoulders joining a sharedCase to two drivePivots gun bases); the user's R24 meshes have no such builder parts (drivePivots: [], no
   fixedDriveShoulders, no sharedCase), so the shoulder geometry checks pinned a model that no longer exists. The new truth checked here:
   the mesh is laid out [fixed base][traverse housing][elevating cradle][barrels] in order, and the actual triangles of each moving layer
   physically touch the layer it rides on (the housing on the base when there is one, the elevating group on the housing). */
for(const kind of ['twin40','quad200'])test(`${kind} has fixed round structural shoulders physically joining its case to both external gun bases`,()=>{
 const a=C.REFERENCE_ASSETS[C.FITS[kind].asset],m=C.decodeReference(C.FITS[kind].asset);
 assert.equal(a.drivePivots.length,0);assert.equal(a.fixedDriveShoulders,undefined);
 const T=a.traverseIndexStart,E=a.elevationIndexStart,all=a.faces*3;assert.ok(Number.isInteger(T)&&T>=0&&T%3===0&&T<E&&E%3===0&&E<all,kind+' base, housing and elevating index groups are ordered');
 assert.ok(a.traverseVertexStart<=a.elevationVertexStart&&a.elevationVertexStart<a.n);
 for(let i=0;i<all;i+=3){const g=i<T?0:i<E?1:2,v=m.idx[i];assert.ok(g===0?v<a.traverseVertexStart:g===1?v>=a.traverseVertexStart&&v<a.elevationVertexStart:v>=a.elevationVertexStart,kind+' each group indexes only its own vertices');}
 for(const b of a.barrelCenters)assert.ok(b.firstIndex>=E&&b.firstIndex+b.indices<=all,kind+' barrels elevate');
 const range=(first,end)=>rangeTriangles(a,m,{firstIndex:first,indices:end-first}),house=range(T,E),cradle=range(E,all);
 if(T>0)assert.ok(surfacesTouch(range(0,T),house),kind+' the traversing housing sits on its fixed base');
 assert.ok(surfacesTouch(house,cradle),kind+' the elevating group is physically carried by the housing');
});

test('the reduced triple70 front pod retains nonzero lighting normals on every indexed vertex',()=>{
 const a=C.REFERENCE_ASSETS[C.FITS.triple70.asset];
 const check=(g,label)=>{const used=new Set(g.idx.subarray(0,g.ni));for(const i of used){const n=Array.from(g.nor.subarray(i*3,i*3+3));assert.equal(n.length,3);assert.ok(n.every(Number.isFinite)&&n.some(v=>v!==0),`${label}: indexed vertex ${i} cannot have a zero lighting normal`);}return used.size;};
 // Validate the GPU's actual packed normal attributes. Unused QEM vertices
 // are harmless; a collinear packed face referenced by the draw list is not.
 const frames=[{a:2,p:[0,0,0],assetYaw:0},...Array.from({length:6},(_,a)=>({a,p:[1600,300,-600],assetYaw:37})),{a:2,p:[40,30,20],assetYaw:23,tilt:C.norm([.25,.91,-.31])}];
 for(const [i,frame]of frames.entries()){
  const f={...fit('triple70'),...frame},s={fits:[f]},regular=[G.meshFits(s),G.meshReferenceFits(s)];
  assert.equal(regular.reduce((n,g)=>n+g.ni,0),drawAsset('triple70').faces*3);assert.ok(regular.reduce((n,g)=>n+check(g,'pose '+i),0)>0);
 }
 const s=C.newShip({assembly:true,L:200,W:100,H:60},'Reduced triple lighting regression');s.parts=[];s.fits=[{...fit('triple70'),p:[0,0,0],assetYaw:0}];
 const fleet=G.fleetGeometry(s,{trial:true}),turret=fleet.turrets.find(t=>t.id===1);assert.ok(turret?.bodyMesh&&turret.mesh);
 for(const name of [turret.bodyMesh,turret.mesh])assert.ok(check(fleet.meshes[name].geo,'articulated '+name)>0,'fixed and elevating groups both retain their indexed lighting attributes');
});
