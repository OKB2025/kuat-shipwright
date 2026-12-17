const drawAsset=k=>G.turretRenderAsset(C.FITS[k]?.asset||k).asset;
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict'),{test}=require('node:test');
const root=path.resolve(process.env.KS_TEST_ROOT||path.join(__dirname,'..')),cx=vm.createContext({console,performance:{now:()=>0}});
for(const file of ['data/reference.js','data/imperial2.js','data/fleet.js','js/core.js','js/gfx.js'])vm.runInContext(fs.readFileSync(path.join(root,file),'utf8'),cx,{filename:file});
const {C,G}=vm.runInContext('({C:Core,G:Gfx})',cx),plain=x=>JSON.parse(JSON.stringify(x));
function fixture(k='pd',ped=0){
 const ship=C.newShip({L:280,W:200,H:180,assembly:true},'Slope support render');ship.parts=[];ship.fits=[];ship.nextId=1;ship.detail=0;ship.armor={hull:0,cit:0};
 const host=C.placePart(ship,'struct',[140,80,0],[200,160,100],{form:'box',pitch:20,roll:15,yaw:30},false),point=C.worldStruct(host,[0,50,0]),placed=C.placeFit(ship,k,point,[0,1,0],ped,false,{mountMode:'top',assetYaw:23});
 assert.ok(placed.fit,placed.err);const f=placed.fit,support=C.turretSupportGeometry(f);assert.ok(support?.triangles.length,k+' has a sloped foundation');assert.ok(support.volume>0);return {ship,f,support};
}
function triangles(g,n=g.ni){return Array.from(g.idx.slice(0,n)).flatMap(i=>Array.from(g.pos.slice(i*3,i*3+3)));}
function sameMesh(a,b){for(const [field,n]of [['pos',a.n*3],['nor',a.n*3],['uv',a.n*2],['col',a.n*4],['idx',a.ni]])assert.deepEqual(Array.from(a[field].slice(0,n)),Array.from(b[field].slice(0,n)),field);assert.equal(a.n,b.n);assert.equal(a.ni,b.ni);}

test('authored slope foundations draw the exact physical solid in editor and preview with selectable bounds',()=>{
 for(const k of ['pd','quad500','monCal150Ion']){
  const {ship,f,support}=fixture(k),ranges={},mesh=G.meshFits(ship,null,ranges),preview=G.meshPreview(ship,[],[f]),bounds=C.fitAABB(f);
  const gunNi=drawAsset(k).faces*3,supportNi=support.triangles.length/3;/* 2026-12-17 R24 turret swap (user「白いところは構造物と同じスキンでそのまま色も変えられるように。黒いところや色がついてるとこは実際にその色で実装して」, regression review): an R24 model keeps its own skin and colours, so it is drawn once in the fittings mesh (G.meshFits) and not in the shared reference paint (G.meshReferenceFits, now 0); was the reverse */
  assert.equal(mesh.ni,supportNi+gunNi,k+' adds exactly the foundation and one copy of the gun without a duplicate drum');assert.deepEqual(triangles(mesh,supportNi),Array.from(Float32Array.from(support.triangles)),k+' the foundation is drawn first, exactly');
  sameMesh(mesh,preview.previewFits);assert.deepEqual(plain(ranges[f.id]),[['fits',0,mesh.ni]]);
  for(let i=0;i<mesh.n*3;i++)assert.ok(mesh.pos[i]>=bounds[i%3]-.00005&&mesh.pos[i]<=bounds[i%3+3]+.00005,k+' foundation is enclosed by selection bounds');
  assert.equal(G.meshReferenceFits(ship).ni,0,k+' the gun is not in the shared reference paint');
 }
});

test('the foundation and optional manual pedestal stay fixed while authored gun groups articulate',()=>{
 for(const k of ['pd','quad500','monCal150Ion'])for(const ped of [0,4]){
  const {ship,f,support}=fixture(k,ped),mesh=G.meshFits(ship),gunNi=drawAsset(k).faces*3,trial=G.fleetGeometry(ship,{trial:true}),turret=trial.turrets.find(t=>t.id===f.id);
  assert.ok(turret?.mesh);/* 2026-12-17 R24 turret swap (user「白いところは構造物と同じスキンでそのまま色も変えられるように。黒いところや色がついてるとこは実際にその色で実装して」, regression review): an R24 model keeps its own skin and colours, so it is drawn once in the editor fittings mesh (G.meshFits, gun last) and in the fleet only in its articulated groups and not in the shared reference paint (G.meshReferenceFits, now 0); was the reverse */assert.equal(mesh.ni-gunNi,trial.meshes.fits.geo.ni);assert.deepEqual(triangles(mesh,mesh.ni-gunNi),triangles(trial.meshes.fits.geo),k+' the fixed foundation and pedestal are the same in editor and fleet');assert.equal(trial.meshes.refFits.geo.ni,0);
  const moving=trial.meshes[turret.mesh].geo,body=turret.bodyMesh&&trial.meshes[turret.bodyMesh].geo,base=turret.baseMesh&&trial.meshes[turret.baseMesh].geo;assert.equal(moving.ni+(body?.ni||0)+(base?.ni||0)/* 2026-12-17 R24 turret swap (user「固定台座は円形以外は含めない。円形部分は艦内に入り込む区画扱い」): old moving + body; an R24 gun also carries its fixed round base as a third, non-turning group (turret.baseMesh) */,gunNi,k+' only the authored gun enters articulated groups');
  if(ped)assert.ok(mesh.ni-gunNi>support.triangles.length/3,k+' preserves the requested additional pedestal');
 }
});

test('exact picking hits a visible vertical foundation face below the gun',()=>{
 const {ship,f,support}=fixture(),T=support.triangles,M0=G.meshFits(ship),G0=Array.from(M0.idx.slice(T.length/3,M0.ni)).flatMap(i=>Array.from(M0.pos.slice(i*3,i*3+3)))/* 2026-12-17 (reference-fidelity review): the R24 gun is the part of the fittings mesh after the foundation (was G.meshReferenceFits, now empty, so no face was ever passed over) */;assert.equal(G0.length,drawAsset('pd').faces*9);let ray=null;
 /* 2026-12-17 R24 turret swap (user「固定台座は円形以外は含めない。円形部分は艦内に入り込む区画扱い」): old the first vertical support face was always exposed; the R24 point-defence gun's round base now sits over the foundation's top rim, so a face hidden behind the gun model (the gun is hit first, correctly) is passed over and an exposed one is picked */
 for(let i=0;i<T.length&&!ray;i+=9){
  const points=[0,3,6].map(j=>T.slice(i+j,i+j+3)),normal=C.norm(C.cross(C.sub(points[1],points[0]),C.sub(points[2],points[0]))),center=[0,1,2].map(a=>(points[0][a]+points[1][a]+points[2][a])/3);
  if(Math.abs(normal[1])>.1||center[1]>C.fitOrigin(f)[1]-.05)continue;/* (R24: the round base drawn below the mount plane covers every vertical wall of this 1.7 m³ wedge, so the fallback pass below takes any exposed support face) */
  const o=C.add(center,C.mul(normal,1)),d=C.mul(normal,-1),hit=C.rayTris(T,o,d);const front=C.rayTris(G0,o,d);if(hit&&Math.abs(hit.t-1)<.0001&&!(front&&front.t<hit.t))ray={o,d,hit};
 }
 for(let i=0;i<T.length&&!ray;i+=9){const points=[0,3,6].map(j=>T.slice(i+j,i+j+3)),normal=C.norm(C.cross(C.sub(points[1],points[0]),C.sub(points[2],points[0]))),center=[0,1,2].map(a=>(points[0][a]+points[1][a]+points[2][a])/3),o=C.add(center,C.mul(normal,1)),d=C.mul(normal,-1),hit=C.rayTris(T,o,d),front=C.rayTris(G0,o,d);if(hit&&Math.abs(hit.t-1)<.0001&&!(front&&front.t<hit.t))ray={o,d,hit};}
 assert.ok(ray,'an exposed support face exists');const all=[...triangles(G.meshFits(ship)),...triangles(G.meshReferenceFits(ship))],expected=C.rayTris(all,ray.o,ray.d),actual=G.rayFit(ray.o,ray.d,f);
 assert.ok(actual);assert.ok(Math.abs(actual.t-1)<.0001,'the support itself is selectable');assert.deepEqual(plain(actual),plain(expected));assert.deepEqual(plain(G.rayFit(ray.o,ray.d,f)),plain(actual),'the cached picking mesh retains its support');
});
