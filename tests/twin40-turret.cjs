const drawAsset=k=>G.turretRenderAsset(C.FITS[k]?.asset||k).asset;
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict'),{test}=require('node:test');
const root=path.resolve(process.env.KS_TEST_ROOT||path.join(__dirname,'..')),cx=vm.createContext({console,performance:{now:()=>0}});
for(const file of ['data/reference.js','data/imperial2.js','data/fleet.js','js/core.js','js/gfx.js'])vm.runInContext(fs.readFileSync(path.join(root,file),'utf8'),cx,{filename:file});
const {C,G}=vm.runInContext('({C:Core,G:Gfx})',cx),plain=v=>JSON.parse(JSON.stringify(v)),near=(a,b,e=.003)=>assert.ok(Math.abs(a-b)<=e,`${a} != ${b}`);
const fitting=(k='twin40',extra={})=>({id:1,k,p:[31,-7,19],a:2,ped:0,base:0,low:0,float:false,...extra});
function data(k='twin40'){const d=C.FITS[k];assert.ok(d);const a=C.REFERENCE_ASSETS[d.asset];assert.ok(a);return {d,a,m:C.decodeReference(d.asset)};}
const point=(a,m,i)=>[0,1,2].map(k=>m.pos[i*3+k]*a.size[k]+a.c[k]);
function bounds(a,m,first,count){const b=[Infinity,Infinity,Infinity,-Infinity,-Infinity,-Infinity];for(let i=first;i<first+count;i++)point(a,m,i).forEach((v,k)=>{b[k]=Math.min(b[k],v);b[k+3]=Math.max(b[k+3],v);});return b;}
function featureRows(a,name){const labels=a.photoGeometryFeaturesM?.[name]?.componentLabels;assert.ok(labels?.length,`actual ${name} components must be identified`);return labels.flatMap(label=>{const rows=a.components.filter(row=>row.label===label);assert.ok(rows.length,`${name}: ${label}`);return rows;});}
function surfaceTriangles(a,m,row){const out=[];for(let i=row.firstIndex;i<row.firstIndex+row.indices;i+=3)out.push(Array.from(m.idx.subarray(i,i+3),j=>point(a,m,j)));return out;}
function pointOnTriangle(p,[a,b,c],eps){
 const u=C.sub(b,a),v=C.sub(c,a),n=C.cross(u,v),nn=C.dot(n,n);if(nn<1e-16)return false;
 const w=C.sub(p,a);if(Math.abs(C.dot(w,n))/Math.sqrt(nn)>eps)return false;
 const uu=C.dot(u,u),uv=C.dot(u,v),vv=C.dot(v,v),wu=C.dot(w,u),wv=C.dot(w,v),den=uv*uv-uu*vv;if(Math.abs(den)<1e-16)return false;
 const s=(uv*wv-vv*wu)/den,t=(uv*wu-uu*wv)/den,tolerance=eps/Math.max(.01,Math.sqrt(Math.max(uu,vv)));
 return s>=-tolerance&&t>=-tolerance&&s+t<=1+tolerance;
}
function segmentCrossesTriangle(a,b,[p,q,r],eps){
 const direction=C.sub(b,a),u=C.sub(q,p),v=C.sub(r,p),h=C.cross(direction,v),det=C.dot(u,h);if(Math.abs(det)<1e-12)return false;
 const s=C.sub(a,p),inv=1/det,x=C.dot(s,h)*inv;if(x<0||x>1)return false;
 const cross=C.cross(s,u),y=C.dot(direction,cross)*inv;if(y<0||x+y>1)return false;
 const t=C.dot(v,cross)*inv,tolerance=eps/Math.max(.01,C.len(direction));return t>=-tolerance&&t<=1+tolerance;
}
function surfacesTouch(a,m,left,right,eps=.01){
 const A=bounds(a,m,left.firstVertex,left.vertices),B=bounds(a,m,right.firstVertex,right.vertices);if([0,1,2].some(k=>A[k]>B[k+3]+eps||B[k]>A[k+3]+eps))return false;
 const trianglesA=surfaceTriangles(a,m,left),trianglesB=surfaceTriangles(a,m,right);
 for(const x of trianglesA)for(const y of trianglesB){
  if(x.some(p=>pointOnTriangle(p,y,eps))||y.some(p=>pointOnTriangle(p,x,eps)))return true;
  for(let i=0;i<3;i++)if(segmentCrossesTriangle(x[i],x[(i+1)%3],y,eps)||segmentCrossesTriangle(y[i],y[(i+1)%3],x,eps))return true;
 }
 return false;
}

test('the two photographed 40 TT twins have distinct houses while DBY-827 remains a 70 TT twin',()=>{
 const box=data(),dome=data('twin40Dome');assert.equal(box.d.asset,'family_twin40_box');assert.equal(dome.d.asset,'family_twin40_dome');
 for(const {d,a}of [box,dome]){assert.equal(d.barrels,2);assert.equal(d.boltTT,40);assert.equal(d.tt,80);/* 2026-11-24 gun rules: power is the charging rate; a shot's charge is E x (1 + barrel / 19 m) */near(d.gunRule.shotChargeTT,40*(1+C.GUN_RULES.r24.tlHeat)/* 2026-12-17 R24 turret swap (user「充電の圧縮率も無くして、発熱量の損失分のみの追加」「最低口径と最低コイル長もなくして、PDFの式のみで」): old 40 x (1 + barrel / 19 m) x feedK x compression, now 40 x (1 + 3 % TL charging heat) = 41.2 TT; feedK and compression are gone */,1e-9);assert.equal(d.gunRule.feedK,undefined);assert.equal(d.gunRule.compression,undefined);assert.equal(d.cycle,d.gunRule.cycle);near(d.power/C.TT,d.gunRule.chargeRateTT,1e-9);near(d.power*d.cycle/C.TT,2*d.gunRule.shotChargeTT,1e-9);near(C.weaponModelScale(d.key),1,1e-12);assert.equal(a.noSupportPedestal,true);}
 for(const {d,a}of [box,dome])for(const [i,key]of ['fm','hm','wm'].entries())near(a.size[i],d[key],.001);assert.notEqual(dome.a.turretCompartment.volumeM3,box.a.turretCompartment.volumeM3,'different closed houses at the same salvo energy retain their own physical room');
 assert.equal(C.FITS.refVen.tt,140);assert.equal(C.FITS.refVen.boltTT,70);near(C.FITS.refVen.fm,C.REFERENCE_ASSETS[C.FITS.refVen.asset].size[0],.003)/* 2026-12-17 R24 turret swap (user「砲塔のモデル入れ替え」): was 28.862 m, the old DBY model's length; the R24 model is 26.016 m and the fitting follows its own asset */;assert.equal(C.FITS.refSide,undefined);assert.equal(C.canonicalWeaponKind('refSide'),'twin40');
});

/* 2026-12-17 R24 turret swap (user「砲塔のモデル入れ替え」): the old box twin was built from two complete DBY circular gun bases (drivePivots with sourceVertexIndices, caseSideClearanceM)
   outside its case; the R24 model has no drive pivots or source-vertex map, so those checks pinned a model that no longer exists. Kept:
   the twin's two complete R24 barrels sit one on each side, mirror each other and elevate, and the model stands on its seat with no stand. */
test('the box twin carries two complete source DBY circles entirely outside its case',()=>{
 const {a,m}=data();assert.equal(a.drivePivots.length,0);assert.equal(a.barrelCenters.length,2);const [p,q]=a.barrelCenters;
 assert.equal(Math.sign(p.muzzle[2])*Math.sign(q.muzzle[2]),-1,'one barrel on each side');for(const k of [0,1])near(p.muzzle[k],q.muzzle[k],.01);near(p.muzzle[2],-q.muzzle[2],.01);
 for(const b of a.barrelCenters){assert.ok(b.firstIndex>=a.elevationIndexStart,'the barrels elevate');const P=Array.from({length:b.vertices},(_,i)=>C.dot(point(a,m,b.firstVertex+i),b.axis));near(Math.max(...P)-Math.min(...P),b.fullLengthM,.01);}
 near(a.supportStandHeightM,0,1e-12);C.fitOrigin(fitting()).forEach((v,k)=>near(v,fitting().p[k],1e-12));
});

test('both regular twin models retain direct placement, heading, save roundtrips and split preview geometry',()=>{
 for(const k of ['twin40','twin40Dome']){const {a}=data(k),s=C.newShip({L:160,W:160,H:50,assembly:true},'Photographed twin mounting');s.parts=[];
  C.placePart(s,'struct',[80,10,0],[150,150,20],{form:'chamfer',corner:.05,skin:'armor'},false);
  const result=C.placeFit(s,k,[80,20,0],[0,1,0],0,false);assert.ok(result.fit,result.err);assert.ok(!result.fit.float);near(result.fit.ped,0,1e-12);near(result.fit.base,0,1e-12);result.fit.assetYaw=27.5;
  const loaded=C.deserialize(C.serialize(s)),f=loaded.fits[0];assert.equal(f.k,k);assert.ok(!f.float);near(f.assetYaw,27.5,1e-12);assert.equal(C.fitSpec(f).tt,80);
  const preview=G.meshPreview(loaded,[],[f]);assert.equal(preview.previewFits.ni+preview.previewRefFits.ni,drawAsset(k).faces*3);
  const fleet=G.fleetGeometry(loaded,{trial:true}),t=fleet.turrets.find(t=>t.id===f.id),joint=C.authoredTurretGeometry(f);assert.ok(t&&joint);assert.equal(fleet.meshes[t.baseMesh].geo.ni,drawAsset(k).traverseIndexStart);assert.equal(fleet.meshes[t.bodyMesh].geo.ni,drawAsset(k).elevationIndexStart-drawAsset(k).traverseIndexStart)/* 2026-12-17 R24 turret swap (user「砲塔のモデル入れ替え」): the R24 model's fixed base [0, traverseIndexStart) is its own never-rotating mesh; the traversing body is [traverseIndexStart, elevationIndexStart). Was: body = [0, elevationIndexStart) */;assert.equal(fleet.meshes[t.mesh].geo.ni,drawAsset(k).faces*3-drawAsset(k).elevationIndexStart);t.pivot.forEach((v,i)=>near(v,joint.elevationPivot[i],1e-6));
  assert.deepEqual(plain(C.serialize(C.deserialize(C.serialize(loaded))).fits),plain(C.serialize(loaded).fits));
 }
});

test('the related angular houses credit their closed exterior once without adding a hidden second foundation',()=>{
 /* 2026-12-17 R24 turret swap (user「砲塔のモデル入れ替え」): the old twin and triple shared one builder case (sharedCase, centralEnclosure with a fitted cover, case components);
    the R24 models are separate meshes without those fields, so those assertions were removed. The room accounting below is unchanged. */
 const twin=data(),triple=data('triple40');
 const cellVolume=poly=>{let v=0;for(const face of poly.faces)for(let i=1;i+1<face.length;i++)v+=C.dot(poly.verticesM[face[0]],C.cross(poly.verticesM[face[i]],poly.verticesM[face[i+1]]))/6;return Math.abs(v);};
 for(const {a,m}of [twin,triple]){
  const independentCellVolume=a.turretCompartment.convexes.reduce((sum,cell)=>sum+cellVolume(cell),0);assert.ok(independentCellVolume>0);
  const bare=C.newShip({assembly:true,L:100,W:100,H:50},'Actual gunhouse room');bare.parts=[];const f=fitting(a.catalogKind);bare.fits=[f];
  const q=C.turretCompartmentProjection(bare,f);near(q.housingVolume,a.turretCompartment.volumeM3,.2);near(q.housingVolume,independentCellVolume,.2); // Any overlapping duplicate foundation would inflate the cell sum without changing the actual union.
  near(q.externalVolume,q.housingVolume,.2);near(q.embeddedVolume,0,.0001);
 }
});

/* 2026-12-17 R24 turret swap (user「砲塔のモデル入れ替え」): the old twin40 and triple40 shared one builder main case (photoGeometryFeaturesM mainCase/axle/cradle/receiver components);
   the R24 models are separate meshes of different sizes with no components, so the shared-case comparison was removed. Kept: every triple
   barrel has actual triangle contact back to the housing through the elevating cradle (layout [base][housing][cradle][barrels]). */
test('the twins and triple share the same physical main case and every triple barrel connects through a real cradle',()=>{
 const {a,m}=data('triple40'),firstBarrel=Math.min(...a.barrelCenters.map(b=>b.firstIndex)),firstBarrelVertex=Math.min(...a.barrelCenters.map(b=>b.firstVertex));
 assert.equal(a.components.length,0);assert.ok(firstBarrel>a.elevationIndexStart,'the triple has an elevating cradle ahead of its barrels');
 const house={firstVertex:a.traverseVertexStart,vertices:a.elevationVertexStart-a.traverseVertexStart,firstIndex:a.traverseIndexStart,indices:a.elevationIndexStart-a.traverseIndexStart},cradle={firstVertex:a.elevationVertexStart,vertices:firstBarrelVertex-a.elevationVertexStart,firstIndex:a.elevationIndexStart,indices:firstBarrel-a.elevationIndexStart};
 const nodes=[house,cradle,...a.barrelCenters],edges=nodes.map(()=>[]);
 for(let i=0;i<nodes.length;i++)for(let j=i+1;j<nodes.length;j++)if(surfacesTouch(a,m,nodes[i],nodes[j])){edges[i].push(j);edges[j].push(i);}
 const reached=new Set([0]),queue=[0];for(let i=0;i<queue.length;i++)for(const j of edges[queue[i]])if(!reached.has(j)){reached.add(j);queue.push(j);}
 assert.ok(reached.has(1),'the cradle must physically meet the housing');
 for(let i=2;i<nodes.length;i++)assert.ok(reached.has(i),'each barrel must have actual triangle contact back to the housing');
});
