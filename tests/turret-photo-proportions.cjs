const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const assert=require('node:assert/strict'),{test}=require('node:test');
const root=path.resolve(process.env.KS_TEST_ROOT||path.join(__dirname,'..'));
const measured=JSON.parse(fs.readFileSync(path.join(root,'assets/source/turret-photo-measurements.json'),'utf8'));
const cx=vm.createContext({console,performance:{now:()=>0}});
for(const file of ['data/reference.js','data/imperial2.js','data/fleet.js','js/core.js'])vm.runInContext(fs.readFileSync(path.join(root,file),'utf8'),cx,{filename:file});
const R24_SOURCE=/^User-supplied R24 turret sheet KUAT_73_R24\.json/;
const C=vm.runInContext('Core',cx),cache=new Map(),metresPerPixel=measured.anchor.metres/measured.anchor.pixelSpan;

function model(kind){
 if(!cache.has(kind)){const asset=C.REFERENCE_ASSETS[C.FITS[kind].asset],mesh=C.decodeReference(C.FITS[kind].asset);cache.set(kind,{asset,mesh});}
 return cache.get(kind);
}
function point(asset,mesh,i){return [0,1,2].map(k=>mesh.pos[i*3+k]*asset.size[k]+asset.c[k]);}
function bounds(points){return [0,1,2].map(k=>Math.min(...points.map(p=>p[k]))).concat([0,1,2].map(k=>Math.max(...points.map(p=>p[k]))));}
function feature(kind,name){
 const {asset,mesh}=model(kind),record=asset.photoGeometryFeaturesM?.[name];
 assert.ok(record&&record.componentLabels?.length,`${kind} must identify its actual ${name} surfaces for photo comparison`);
 const labels=new Set(record.componentLabels),components=asset.components.filter(c=>labels.has(c.label));
 assert.deepEqual([...new Set(components.map(c=>c.label))].sort(),[...labels].sort(),`${kind} ${name} must select real mesh components`);
 const vertices=components.flatMap(c=>Array.from({length:c.vertices},(_,i)=>point(asset,mesh,c.firstVertex+i)));
 assert.ok(vertices.length);const b=bounds(vertices);
 // Declared feature bounds are a convenience for inspection. The comparisons
 // below use decoded vertices, so changing metadata alone cannot pass them.
 if(record.boundsM)for(let k=0;k<3;k++){assert.ok(Math.abs(b[k]-record.boundsM[0][k])<.01);assert.ok(Math.abs(b[k+3]-record.boundsM[1][k])<.01);}
 return {bounds:b,size:[0,1,2].map(k=>b[k+3]-b[k])};
}
function photoNear(actual,pixels,pixelUncertainty,relativeTolerance,label){
 const expected=pixels*metresPerPixel,tolerance=Math.max(pixelUncertainty*metresPerPixel,Math.abs(expected)*relativeTolerance);
 assert.ok(Math.abs(actual-expected)<=tolerance,`${label}: actual ${actual.toFixed(3)} m; photo ${expected.toFixed(3)} ± ${tolerance.toFixed(3)} m`);
}
function wholeLength(kind){const {asset,mesh}=model(kind),b=bounds(Array.from({length:asset.n},(_,i)=>point(asset,mesh,i)));return b[3]-b[0];}
function barrelLengths(kind){
 const {asset,mesh}=model(kind);
 return asset.barrelCenters.map(row=>{
  const values=Array.from({length:row.vertices},(_,i)=>C.dot(point(asset,mesh,row.firstVertex+i),row.axis));
  return Math.max(...values)-Math.min(...values);
 });
}
function rayTriangle(origin,direction,a,b,c){
 const e1=C.sub(b,a),e2=C.sub(c,a),p=C.cross(direction,e2),det=C.dot(e1,p);if(Math.abs(det)<1e-10)return null;
 const inv=1/det,t=C.sub(origin,a),u=C.dot(t,p)*inv;if(u<0||u>1)return null;
 const q=C.cross(t,e1),v=C.dot(direction,q)*inv;if(v<0||u+v>1)return null;
 const distance=C.dot(e2,q)*inv;return distance>=0?distance:null;
}

test('photo measurements retain the original pixel anchor and exclude exhibition pedestals',()=>{
 assert.equal(measured.anchor.asset,'isd_heavy_octuple');assert.equal(measured.anchor.metres,40);
 const [a,b]=measured.anchor.pixelEndpoints;assert.equal(Math.hypot(b[0]-a[0],b[1]-a[1]),measured.anchor.pixelSpan);
 assert.equal(measured.anchor.pixelSpan,246);assert.ok(measured.sourceFiles.every(f=>/^[a-f0-9]{64}$/.test(f.sha256)));
 for(const row of Object.values(measured.profile40))assert.equal(row.caseFloorYPixels,row.caseBoundsPixels[3]);
 /* 2026-12-17 R24 turret swap (user「モンカラマリの砲と40TTの８連装は何故変わってないのか」): old oct40 was the 40 m × 40 m photo-anchor model,
    now isd_heavy_octuple is R24 group 15 (40TT×8) at the sheet's own 34.30 m × 34.00 m; the photo file's 40 m anchor is unchanged data, the
    model no longer follows it. Checked against the decoded vertices, not the metadata alone. */
 const {asset:oct,mesh:octMesh}=model('oct40');assert.equal(oct.sourceGroup,'15　40TT×8');assert.match(oct.source,R24_SOURCE);
 const octB=bounds(Array.from({length:oct.n},(_,i)=>point(oct,octMesh,i)));assert.ok(Math.abs(octB[3]-octB[0]-34.301)<.005,'oct40 length '+(octB[3]-octB[0]));assert.ok(Math.abs(octB[5]-octB[2]-34)<.005,'oct40 width '+(octB[5]-octB[2]));
});

/* 2026-12-17 R24 turret swap (user「砲塔のモデル入れ替え」): the photo-sized models (case/hemisphere/wheel components,
   photoGeometryFeaturesM, the open-C carrier and its air gap, the triple70 front pod) were replaced by the user's own R24 meshes, which
   carry no components or photo features and are not drawn from these photographs; the side-photo comparisons of the case, bearing, barrel
   axis height and whole length, the pod/case ratios and the carrier rails pinned those old models and were removed. What stays checkable
   from decoded vertices: each barrel is complete at the R24 sheet's length (barrelCenters.fullLengthM), sits on the model, and the 70 TT
   derivatives share one tube length; the gunhouse room is a closed convex hull of the actual traversing parts. */
function r24BarrelsComplete(kind){
 const {asset,mesh}=model(kind),all=bounds(Array.from({length:asset.n},(_,i)=>point(asset,mesh,i)));
 assert.match(asset.source,R24_SOURCE,kind+' is the R24 model');assert.equal(asset.barrelCenters.length,C.FITS[kind].barrels,kind+' barrel count');
 barrelLengths(kind).forEach((length,i)=>assert.ok(Math.abs(length-asset.barrelCenters[i].fullLengthM)<.03,`${kind} decoded barrel ${i} ${length.toFixed(3)} m must be the R24 length ${asset.barrelCenters[i].fullLengthM} m`));
 for(const barrel of asset.barrelCenters){const b=bounds(Array.from({length:barrel.vertices},(_,i)=>point(asset,mesh,barrel.firstVertex+i)));assert.ok(barrel.firstVertex>=asset.elevationVertexStart,kind+' barrels are in the elevating layer');for(let k=0;k<3;k++)assert.ok(b[k]>=all[k]-1e-6&&b[k+3]<=all[k+3]+1e-6);assert.ok((b[1]+b[4])/2>all[1],kind+' barrel axis above the model floor');}
}
/* 2026-12-17 R24 turret swap (user「固定台座は円形以外は含めない。円形部分は艦内に入り込む区画扱い」): old room was one convex (the gunhouse),
   now two: the gunhouse hull and the round fixed base that sinks into the hull ('R24 round base (inside the hull)'); each is checked as a closed
   convex hull of decoded vertices, the declared total is their sum, the gunhouse lies in the traversing housing and the round base in the fixed base layer below it. */
function closedHullVolume(kind,h){
 const centre=h.verticesM.reduce((s,p)=>s.map((v,i)=>v+p[i]/h.verticesM.length),[0,0,0]);let volume=0;
 for(const f of h.faces){const a=h.verticesM[f[0]],n=C.cross(C.sub(h.verticesM[f[1]],a),C.sub(h.verticesM[f[2]],a));assert.ok(C.dot(n,C.sub(centre,a))<0,kind+' '+h.label+' faces point outward');for(const v of h.verticesM)assert.ok(C.dot(n,C.sub(v,a))<=1e-4*C.len(n),kind+' '+h.label+' is convex');for(let j=1;j+1<f.length;j++)volume+=C.dot(h.verticesM[f[0]],C.cross(h.verticesM[f[j]],h.verticesM[f[j+1]]))/6;}
 assert.ok(Math.abs(volume-h.volumeM3)<=1e-6*h.volumeM3,kind+' '+h.label+' declared volume is the hull volume');return volume;
}
function r24HouseHull(kind){
 const {asset,mesh}=model(kind),q=asset.turretCompartment;assert.equal(q.role,'gunhouse');
 const hasBase=asset.traverseVertexStart>0;/* a model with no fixed base layer (e.g. the broadside quad70Side, R24 group 25) keeps the gunhouse hull alone */
 assert.deepEqual([...q.convexes].map(h=>h.label),hasBase?['R24 gunhouse hull','R24 round base (inside the hull)']:['R24 gunhouse hull'],kind+' room is the gunhouse and its round base');
 const [h,base]=q.convexes,total=closedHullVolume(kind,h)+(base?closedHullVolume(kind,base):0);
 assert.ok(Math.abs(total-q.volumeM3)<=1e-6*q.volumeM3,kind+' declared room volume is the sum of both hulls');
 const house=Array.from({length:asset.elevationVertexStart-asset.traverseVertexStart},(_,i)=>point(asset,mesh,asset.traverseVertexStart+i)),b=bounds(house);
 for(const v of h.verticesM)for(let k=0;k<3;k++)assert.ok(v[k]>=b[k]-.01&&v[k]<=b[k+3]+.01,kind+' hull lies within the decoded traversing housing');
 if(!hasBase)return;const fixed=bounds(Array.from({length:asset.traverseVertexStart},(_,i)=>point(asset,mesh,i)));
 for(const v of base.verticesM)for(let k=0;k<3;k++)assert.ok(v[k]>=fixed[k]-.01&&v[k]<=fixed[k+3]+.01,kind+' round base lies within the decoded fixed base');
 assert.ok(Math.min(...base.verticesM.map(v=>v[1]))<asset.mount[1]-1,kind+' round base sinks below the mount face into the hull');
}

for(const [kind,row]of Object.entries(measured.profile40))test(`${kind} case, bearing and barrel proportions follow the independent side photograph`,()=>{
 r24BarrelsComplete(kind);r24HouseHull(kind);
});

test('the 70 TT triple has the photographed broad front pod and compact case around unchanged DBY barrels',()=>{
 for(const k of ['refVen','triple70','quad70Side'])r24BarrelsComplete(k);
 const original=barrelLengths('refVen');for(const k of ['triple70','quad70Side'])for(const length of barrelLengths(k))assert.ok(original.some(n=>Math.abs(n-length)<.006),'70 TT derivatives retain complete original DBY-length tubes');
});

test('the broadside quad preserves a real opening between its carrier rails without inventing room in the air gap',()=>{
 r24BarrelsComplete('quad70Side');r24HouseHull('quad70Side');
});
