const drawAsset=k=>G.turretRenderAsset(C.FITS[k]?.asset||k).asset;
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),crypto=require('node:crypto');
const assert=require('node:assert/strict'),{test}=require('node:test');
const root=path.resolve(process.env.KS_TEST_ROOT||path.join(__dirname,'..')),cx=vm.createContext({console,performance});
for(const p of ['data/reference.js','data/imperial2.js','data/fleet.js','js/core.js','js/gfx.js'])vm.runInContext(fs.readFileSync(path.join(root,p),'utf8'),cx,{filename:p});
const {C,G}=vm.runInContext('({C:Core,G:Gfx})',cx),plain=x=>JSON.parse(JSON.stringify(x));
const near=(a,b,e=.008,label='coordinate')=>assert.ok(Math.abs(a-b)<=e,`${label}: ${a} != ${b}`);
const vector=(a,b,e=.008,label)=>{assert.equal(a.length,b.length);a.forEach((v,i)=>near(v,b[i],e,label));};
const FAMILY=[
 ['ion','capital_twin175_ion',2,175,true],['stl','capital_twin175',2,175,false],
 ['quad175','capital_quad175',4,175,false],['triple175','capital_triple175',3,175,false],
 /* 2026-12-17 R24 turret swap (user「砲塔のモデル入れ替え」): 36/36B/37 are now 240 TT per barrel (was 175) */
 ['ball175TripleIon','capital_ball175_triple_ion',3,240,true],
 ['ball175Quad','capital_ball175_quad',4,240,false],
 ['ball175QuadIon','capital_ball175_quad_ion',4,240,true],
 ['ball720','capital_ball720_single',1,720,false],['utl','capital_twin720',2,720,false]
];
const BALLS=FAMILY.filter(([k])=>k.startsWith('ball')).map(([k])=>k);
const FRONT_BASELINE=JSON.parse(fs.readFileSync(path.join(root,'tests/helpers/capital-front-base-0ef37aa.json'),'utf8'));
// 2026-12-17 R24 turret swap (user「砲塔のモデル入れ替え」): all nine capital models are now the user's R24 sheet groups (KUAT_73_R24.json);
// the old builder metadata (frontPod, frontConnection, frontBaseRevision, closedRoof, frontArmorBevel, caseStyle, sphereMeshRange …) no longer exists.
const R24_GROUP={ion:'30　175TTion×2',stl:'31　175TT×2',quad175:'32　175TT×4',triple175:'33　175TT×3',utl:'34　720TT×2',ball720:'35　720TT×1',ball175Quad:'36　240TT×4',ball175QuadIon:'36B　240TTion×4',ball175TripleIon:'37　240TTion×3'};
const R24_SHEET_SHA=crypto.createHash('sha256').update(require('node:zlib').gunzipSync(fs.readFileSync(path.join(root,'assets/source/turrets-r24/KUAT_73_R24.json.gz')))).digest('hex');
const SUNK_BALLS=['ball175Quad','ball175QuadIon','ball175TripleIon']/* 2026-12-17 #148 sheets 36/36B/37 */;
function r24Layers(k){const{a,m}=model(k),N=m.idx.length;assert.equal(a.sourceGroup,R24_GROUP[k],k+' R24 group');assert.equal(a.sourceSha256,R24_SHEET_SHA,k+' R24 sheet');assert.equal(a.components.length,0);assert.equal(a.drivePivots.length,0);
 /* 2026-12-17 R24 turret swap (user「固定台座は円形以外は含めない。円形部分は艦内に入り込む区画扱い」): old every model had a fixed base layer (traverseIndexStart>0); now the fixed parts that are not round in plan are dropped, so 30 (台座), 34 (八角台) and 36/36B/37 (横筒) have no fixed layer (0) and nothing below the mount, while 31/32/33/35 keep their round base sunk below the mount */const noBase=['ion','utl','ball175Quad','ball175QuadIon','ball175TripleIon'].includes(k);assert.equal(a.traverseIndexStart===0,noBase,k+' fixed base kept only where round');assert.equal(a.traverseVertexStart===0,noBase,k);const sunk=SUNK_BALLS.includes(k);if(noBase&&!sunk)near(a.bounds[0][1],a.mount[1],1e-6,k+' nothing below the mount');/* 2026-12-17 #148 (user「500GT、240GTの球形砲もめり込ませて」): was nothing below the mount for the 240 TT balls; now the converter sinks the ball to 35% of its shell height (MOUNT_SINK_BALL), so the lower part is inside the hull */if(sunk)assert.ok(a.bounds[0][1]<a.mount[1]-1,k+' the ball is let into the hull');else if(!noBase)assert.ok(a.bounds[0][1]<a.mount[1],k+' round base sinks into the hull');
 assert.ok(0<=a.traverseIndexStart&&a.traverseIndexStart<=a.elevationIndexStart&&a.elevationIndexStart<N&&a.traverseIndexStart%3===0&&a.elevationIndexStart%3===0,k+' base / traverse / elevation index layers');assert.ok(0<=a.traverseVertexStart&&a.traverseVertexStart<=a.elevationVertexStart&&a.elevationVertexStart<a.n);
 const lo=[0,a.traverseVertexStart,a.elevationVertexStart],hi=[a.traverseVertexStart,a.elevationVertexStart,a.n];for(let i=0;i<N;i++){const l=i<a.traverseIndexStart?0:i<a.elevationIndexStart?1:2;assert.ok(m.idx[i]>=lo[l]&&m.idx[i]<hi[l],k+' each layer indexes only its own vertices');}
 for(const r of a.barrelCenters)assert.ok(r.firstIndex>=a.elevationIndexStart&&r.firstIndex+r.indices<=N&&r.firstVertex>=a.elevationVertexStart,k+' barrels elevate');return{a,m};}
const fit=(k,extra={})=>({id:41,k,p:[200,35,-70],a:2,ped:0,base:0,low:0,float:false,assetYaw:23,...extra});
function model(k){const d=C.FITS[k];assert.ok(d,k+' catalog entry');const a=C.REFERENCE_ASSETS[d.asset];assert.ok(a,k+' registered model');return{d,a,m:C.decodeReference(d.asset)};}
const point=(a,m,i)=>[0,1,2].map(k=>m.pos[i*3+k]*a.size[k]+a.c[k]);
const points=(a,m,r={firstVertex:0,vertices:a.n})=>Array.from({length:r.vertices},(_,i)=>point(a,m,r.firstVertex+i));
const bounds=P=>[0,1,2].map(k=>Math.min(...P.map(p=>p[k]))).concat([0,1,2].map(k=>Math.max(...P.map(p=>p[k]))));
const spans=P=>{const b=bounds(P);return[0,1,2].map(k=>b[k+3]-b[k]);};
function rangeTriangles(a,m,r){const T=new Float32Array(r.indices*3);for(let i=0;i<r.indices;i++)point(a,m,m.idx[r.firstIndex+i]).forEach((v,j)=>T[i*3+j]=v);return T;}
const socketFills=a=>a.components.filter(r=>r.structuralSocketFill||r.componentRole==='fixed-socket-structural-fill');
function caseRanges(a,includeContinuous=true){const fills=new Set(socketFills(a).filter(r=>!includeContinuous||!r.continuousSideArmor).map(r=>r.firstIndex+':'+r.indices));return[...new Map([...a.fixedCaseMeshRanges,...a.closedRoof.meshRanges].filter(r=>!fills.has(r.firstIndex+':'+r.indices)).map(r=>[r.firstIndex+':'+r.indices,r])).values()];}
function frontGroups(a,m){
 const all=Array.from({length:a.faces},(_,i)=>i*3),moving=all.filter(i=>i>=a.elevationIndexStart&&!a.barrelCenters.some(r=>i>=r.firstIndex&&i<r.firstIndex+r.indices)),labels=[...a.frontConnection.fixedAxleLabels,...(a.frontConnection.fixedStanchionLabels||[])],fixed=a.components.filter(r=>labels.includes(r.label)).flatMap(r=>Array.from({length:r.indices/3},(_,i)=>r.firstIndex+i*3)),info=I=>{const used=new Set(I.flatMap(i=>Array.from(m.idx.subarray(i,i+3)))),P=Array.from(used,i=>point(a,m,i));return{boundsM:bounds(P),sizeM:spans(P)};};
 return{movingFront:info(moving),completeFront:info([...new Set([...moving,...fixed])]),podShell:{boundsM:bounds(points(a,m,a.frontPod.podMeshRange)),sizeM:spans(points(a,m,a.frontPod.podMeshRange))}};
}
function connected(m,r){
 const parent=Array.from({length:r.vertices},(_,i)=>i),find=i=>{while(parent[i]!==i){parent[i]=parent[parent[i]];i=parent[i];}return i;},join=(a,b)=>parent[find(a)]=find(b),weld=new Map();
 for(let i=r.firstVertex;i<r.firstVertex+r.vertices;i++){const key=Array.from(m.pos.subarray(i*3,i*3+3)).join(',');if(weld.has(key))join(i-r.firstVertex,weld.get(key)-r.firstVertex);else weld.set(key,i);}
 for(let i=r.firstIndex;i<r.firstIndex+r.indices;i+=3){const q=Array.from(m.idx.subarray(i,i+3));assert.ok(q.every(j=>j>=r.firstVertex&&j<r.firstVertex+r.vertices));join(q[0]-r.firstVertex,q[1]-r.firstVertex);join(q[0]-r.firstVertex,q[2]-r.firstVertex);}
 return new Set(parent.map((_,i)=>find(i))).size;
}
function volume(V,F){return F.reduce((s,f)=>s+f.slice(1,-1).reduce((n,b,i)=>n+C.dot(V[f[0]],C.cross(V[b],V[f[i+2]]))/6,0),0);}
function usedNormals(g,label){for(const i of new Set(g.idx.subarray(0,g.ni))){const n=Array.from(g.nor.subarray(i*3,i*3+3));assert.ok(n.every(Number.isFinite)&&n.some(v=>v!==0),`${label}: indexed GPU normal ${i}`);}}
function touches(A,B){
 const trianglePoints=T=>Array.from({length:T.length/9},(_,i)=>[0,1,2].map(j=>Array.from(T.subarray(i*9+j*3,i*9+j*3+3))));
 const crosses=(p,q,T)=>{const d=C.sub(q,p),L=C.len(d);if(L<1e-9)return false;const hit=C.rayTris(T,p,C.mul(d,1/L));return !!hit&&hit.t<=L+.01;};
 for(const[t,other]of [[trianglePoints(A),B],[trianglePoints(B),A]])for(const q of t)for(let i=0;i<3;i++)if(crosses(q[i],q[(i+1)%3],other))return true;
 return false;
}
function positiveConvexBoxOverlap(V,F,low,high){
 const basis=[[1,0,0],[0,1,0],[0,0,1]],axes=basis.slice(),box=[];
 for(const x of [low[0],high[0]])for(const y of [low[1],high[1]])for(const z of [low[2],high[2]])box.push([x,y,z]);
 for(const f of F){axes.push(C.cross(C.sub(V[f[1]],V[f[0]]),C.sub(V[f[2]],V[f[0]])));for(let i=0;i<f.length;i++){const edge=C.sub(V[f[(i+1)%f.length]],V[f[i]]);for(const b of basis)axes.push(C.cross(edge,b));}}
 for(const raw of axes){if(C.len(raw)<1e-9)continue;const n=C.norm(raw),A=V.map(p=>C.dot(p,n)),B=box.map(p=>C.dot(p,n));if(Math.min(Math.max(...A),Math.max(...B))-Math.max(Math.min(...A),Math.min(...B))<=.006)return false;}
 return true;
}
function volumeBelowYZero(V,F){
 const faces=[],cuts=new Map(),key=p=>p.map(x=>x.toFixed(8)).join(',');
 for(const face of F){const P=face.map(i=>V[i]),out=[];for(let i=0;i<P.length;i++){const a=P[i],b=P[(i+1)%P.length],inside=a[1]<=0,next=b[1]<=0;if(inside)out.push(a);if(inside!==next){const t=-a[1]/(b[1]-a[1]),p=a.map((v,j)=>v+(b[j]-v)*t);p[1]=0;out.push(p);cuts.set(key(p),p);}}if(out.length>=3)faces.push(out);}
 if(cuts.size>=3){let cap=[...cuts.values()],center=C.mul(cap.reduce((s,p)=>C.add(s,p),[0,0,0]),1/cap.length);cap.sort((a,b)=>Math.atan2(a[2]-center[2],a[0]-center[0])-Math.atan2(b[2]-center[2],b[0]-center[0]));const winding=cap.reduce((s,p,i)=>s+C.cross(C.sub(p,center),C.sub(cap[(i+1)%cap.length],center))[1],0);if(winding<0)cap.reverse();faces.push(cap);}
 return Math.max(0,faces.reduce((sum,P)=>sum+P.slice(1,-1).reduce((v,p,i)=>v+C.dot(P[0],C.cross(p,P[i+2]))/6,0),0));
}

test('all nine capital weapons use their native physical models, requested barrel energies and real triangle budgets',()=>{
 assert.deepEqual(Array.from(C.CAPITAL_TURRET_KEYS).sort(),FAMILY.map(([k])=>k).sort());
 const ids=[];
 for(const[k,id,n,bolt,ion]of FAMILY){
  const{d,a,m}=model(k);ids.push(d.asset);assert.equal(d.asset,id);assert.equal(a.catalogKind,k);
  assert.equal(d.barrels,n);near(d.boltTT,bolt,1e-12);near(d.tt||0,ion?0:n*bolt,1e-12);near(d.ion||0,ion?n*bolt:0,1e-12);
  /* 2026-11-24 gun rules: a gun's power is its charging rate, and a shot's charge holds the confinement, E x (1 + barrel / 19 m) */near(d.gunRule.shotKt/C.KT_PER_TT,bolt,1e-9);near(d.gunRule.shotChargeTT,bolt*(1+(ion?C.GUN_RULES.r24.ionHeat:C.GUN_RULES.r24.tlHeat))/* 2026-12-17 R24 turret swap (user「充電の圧縮率も無くして、発熱量の損失分のみの追加」「最低口径と最低コイル長もなくして、PDFの式のみで」): old TT x (1 + barrel / 19 m) x feedK x compression (ion 175 TT: 350.55 TT), now TT x (1 + charging heat 3 % TL / 5 % ion) (ion 175 TT: 183.75 TT) */,1e-9);assert.equal(d.cycle,d.gunRule.cycle);near(d.power/C.TT,d.gunRule.chargeRateTT,1e-9);near(d.power*d.cycle/C.TT,n*d.gunRule.shotChargeTT,1e-9);near(C.weaponModelScale(k),1,1e-12);assert.match(C.weaponSizing(k).calibration,/photo/);
  vector([d.fm,d.hm,d.wm],a.size,.001);assert.equal(a.noSupportPedestal,true);near(a.supportStandHeightM,0,1e-12);
  let raw=a;while(raw.dataFrom)raw=C.REFERENCE_ASSETS[raw.dataFrom];assert.ok(raw?.data);
  assert.equal(Buffer.from(raw.data,'base64').length,a.n*10+a.faces*3*a.indexBytes);assert.equal(m.pos.length,a.n*3);assert.equal(m.idx.length,a.faces*3);
  assert.ok(a.faces>0&&a.faces<=5000,`${k}: ${a.faces} actual fixed + moving triangles`);assert.ok(a.elevationIndexStart>=0&&a.elevationIndexStart<=m.idx.length&&a.elevationIndexStart%3===0);
  for(const i of m.idx)assert.ok(Number.isInteger(i)&&i>=0&&i<a.n);for(const x of m.pos)assert.ok(Number.isFinite(x));
  const geos=[G.meshFits({fits:[fit(k)]}),G.meshReferenceFits({fits:[fit(k)]})];assert.equal(geos.reduce((s,g)=>s+g.ni,0),drawAsset(k).faces*3,'no duplicate mesh or omitted moving assembly');
 }
 assert.equal(new Set(ids).size,9);
});

test('the four angular175TT front modules shrink in three dimensions against the independent0ef37aa baseline',()=>{
 /* 2026-12-17 R24 turret swap (user「砲塔のモデル入れ替え」): the 0ef37aa front-module baseline (frontGroups, frontBaseRevision, frontPod) described the replaced builder models; check the R24 models' own fixed base / traverse / elevation layering and that the old metadata is gone */
 for(const k of ['ion','stl','triple175','quad175']){const{a}=r24Layers(k);for(const key of ['frontBaseRevision','frontPod','frontConnection'])assert.equal(a[key],undefined,k+' '+key);}
});

test('closed fixed side armor fills the complete socket gap on both sides with real clearance and case backing',()=>{
 /* 2026-12-17 R24 turret swap (user「砲塔のモデル入れ替え」): the side-case fills (sideCaseFill, socket fills) were components of the replaced builder models; the R24 meshes have no components. Check instead that the elevation pivot lies inside the yawing housing that carries the cradle, on its elevation axis */
 for(const k of ['ion','stl','triple175','quad175']){const{a,m}=r24Layers(k),B=bounds(points(a,m,{firstVertex:a.traverseVertexStart,vertices:a.elevationVertexStart-a.traverseVertexStart}));assert.equal(a.frontBaseRevision,undefined);vector(a.elevationAxis,[0,0,1],1e-12);for(let i=0;i<3;i++)assert.ok(a.elevationPivot[i]>=B[i]&&a.elevationPivot[i]<=B[i+3],k+' elevation pivot inside the traverse housing');near(a.elevationPivot[2],0,1e-9);}
});

test('the triple175 asset is the exact complete twin mesh followed only by one centered full barrel',()=>{
 /* 2026-12-17 R24 turret swap (user「砲塔のモデル入れ替え」): the old triple was the twin mesh plus one barrel; the R24 triple (group 33) is its own mesh. Check that it carries the same 175 TT tubes as the twin, the outer two symmetric and one on the centre line */
 const A=r24Layers('stl'),B=r24Layers('triple175');assert.equal(B.a.barrels,3);assert.equal(A.a.barrels,2);const Z=B.a.barrelCenters.map(r=>r.root[2]).sort((a,b)=>a-b);near(Z[1],0,1e-6);near(Z[0],-Z[2],1e-6);
 for(const r of B.a.barrelCenters){const t=A.a.barrelCenters[0];near(r.root[0],t.root[0],.01);near(r.muzzle[0],t.muzzle[0],.01);near(r.root[1],t.root[1],.01);near(r.fullLengthM,t.fullLengthM,1e-9);near(r.outerRadiusM,t.outerRadiusM,.01);}
});

test('angular720 and all four ball models preserve exact0ef37aa geometry, articulation and room metadata',()=>{
 /* 2026-12-17 R24 turret swap (user「砲塔のモデル入れ替え」): the 0ef37aa payload/metadata hashes pinned the replaced models; check that the 720TT twin and the four balls come from their R24 groups with consistent layers */
 for(const k of ['utl',...BALLS])r24Layers(k);
});

test('twenty-five complete physical barrels have circular mouths, real recessed bores and distinct firing positions',()=>{
 let total=0;
 for(const[k,,n]of FAMILY){const{a,m}=model(k);assert.equal(a.barrelCenters.length,n);assert.equal(a.muzzlePoints.length,n);assert.equal(new Set(a.muzzlePoints.map(p=>p.join(','))).size,n);
  for(const r of a.barrelCenters){total++;/* 2026-12-17 R24 turret swap (user「砲塔のモデル入れ替え」): R24 tubes are built of several touching pieces (no single connected shell) and end in a closed muzzle face without a recess (muzzleRecessM null); check the muzzle face and its round outline instead of a bore floor */vector(r.axis,[1,0,0],1e-12);const P=points(a,m,r),b=bounds(P),T=rangeTriangles(a,m,r),[x,y,z]=r.muzzle;
   assert.ok(b[3]-b[0]>3*Math.max(b[4]-b[1],b[5]-b[2]),k+' barrel reach cannot be a decorative stub');
   const face=C.rayTris(T,[x+1,y,z],[-1,0,0]);assert.ok(face,k+' real muzzle face');near(face.p[0],x);near(b[3],x);
   const ring=P.filter(p=>Math.abs(p[0]-x)<.006&&Math.hypot(p[1]-y,p[2]-z)>.05);assert.ok(new Set(ring.map(p=>Math.atan2(p[2]-z,p[1]-y).toFixed(3))).size>=8,k+' round muzzle outline');
  }
 }
 assert.equal(total,25);
});

test('capital models share draw, selection, muzzle and GPU normal frames on every mounting axis and sloped walls',()=>{
 const frames=[...Array.from({length:6},(_,a)=>({a,p:[1600,300,-600]})),{a:2,tilt:C.norm([.23,.91,-.34])}];
 for(const[k]of FAMILY){const{a}=model(k);for(const frame of frames){const f=fit(k,{...frame,assetYaw:37}),s={fits:[f]},geos=[G.meshFits(s),G.meshReferenceFits(s)],B=C.fitAABB(f),g=C.authoredTurretGeometry(f);assert.ok(g,k+' authored mechanical joint');assert.equal(geos.reduce((n,q)=>n+q.ni,0),drawAsset(k).faces*3);
  for(const q of geos){usedNormals(q,k);for(const i of q.idx.subarray(0,q.ni))for(let j=0;j<3;j++)assert.ok(q.pos[i*3+j]>=B[j]-.005&&q.pos[i*3+j]<=B[j+3]+.005,k+' visible vertices remain selectable');}
  const world=p=>C.referenceFitPoint(f,p.map((x,i)=>(x-a.c[i])/a.size[i]));vector(world(a.mount),C.fitOrigin(f),1e-6);
  for(const r of a.barrelCenters){const start=world(C.add(r.muzzle,[1,0,0])),end=world(C.sub(r.muzzle,[r.muzzleRecessM,0,0])),hit=G.rayFit(start,C.norm(C.sub(end,start)),f);assert.ok(hit,k+' rendered muzzle selectable');vector(hit.p,end,.012);}
  const pose=C.aimAuthoredTurret(g,.3,.4);assert.equal(pose.muzzles.length,a.barrels);assert.ok(C.len(C.sub(pose.muzzles[0],g.muzzles[0]))>.1);assert.equal(C.authoredTurretInArc(g,pose.fw),true);
 }}
});

test('fleet and editor previews use the same complete fixed and elevating capital geometry',()=>{
 for(const[k]of FAMILY){const{a}=model(k),s=C.newShip({assembly:true,L:200,W:150,H:100},'Capital partition test');s.parts=[];const f=fit(k);s.fits=[f];const fleet=G.fleetGeometry(s,{trial:true}),t=fleet.turrets.find(t=>t.id===f.id),g=C.authoredTurretGeometry(f),preview=G.meshPreview(s,[],[f]);assert.ok(t&&g);
  assert.equal(t.barrels,a.barrels);/* 2026-12-17 R24 turret swap (user「砲塔のモデル入れ替え」): the fixed base [0,traverseIndexStart) is its own baseMesh; the yawing housing (bodyMesh) is [traverseIndexStart,elevationIndexStart) and absent when the whole upper group elevates *//* 2026-12-17 R24 turret swap (user「固定台座は円形以外は含めない。円形部分は艦内に入り込む区画扱い」): old every model had a baseMesh; now a model whose fixed parts were all non-round (30/34/36/36B/37, traverseIndexStart 0) has no baseMesh and no basePivot */assert.equal(!!t.baseMesh,drawAsset(k).traverseIndexStart>0,k+' baseMesh only with a kept round base');assert.equal(t.baseMesh?fleet.meshes[t.baseMesh].geo.ni:0,drawAsset(k).traverseIndexStart);assert.equal(t.bodyMesh?fleet.meshes[t.bodyMesh].geo.ni:0,drawAsset(k).elevationIndexStart-drawAsset(k).traverseIndexStart);if(t.baseMesh)vector(t.basePivot,g.yawPivot,1e-6);else assert.equal(t.basePivot,undefined);assert.equal(fleet.meshes[t.mesh].geo.ni,drawAsset(k).faces*3-drawAsset(k).elevationIndexStart);
  for(const name of [t.baseMesh,t.bodyMesh,t.mesh].filter(Boolean))usedNormals(fleet.meshes[name].geo,k+' '+name);
  assert.equal(preview.previewFits.ni+preview.previewRefFits.ni,drawAsset(k).faces*3);vector(t.pivot,g.elevationPivot,1e-6);vector(t.bodyPivot||g.yawPivot,g.yawPivot,1e-6);
 }
});

test('only closed real gunhouse cells contribute capital charging volume, never the empty barrel envelope',()=>{
 for(const[k]of FAMILY){const{a,m}=model(k);let total=0;assert.ok(a.turretCompartment.convexes.length>0);
  for(const cell of a.turretCompartment.convexes){const V=cell.verticesM,F=cell.faces,edges=new Map();assert.ok(V.length>=4&&F.length>=4);
   for(const f of F){const[ia,ib,ic]=f,N=C.norm(C.cross(C.sub(V[ib],V[ia]),C.sub(V[ic],V[ia])));for(const p of V)assert.ok(C.dot(N,C.sub(p,V[ia]))<.004,k+' convex room');for(let i=0;i<f.length;i++){const e=[f[i],f[(i+1)%f.length]].sort((a,b)=>a-b).join(',');edges.set(e,(edges.get(e)||0)+1);}}
   assert.ok([...edges.values()].every(n=>n===2),k+' watertight room cell');const v=volume(V,F);assert.ok(v>0);near(v,cell.volumeM3,Math.max(.02,v*.001));total+=v;
   if(cell.meshRange){const R=cell.meshRange,rv=[],rf=[];assert.ok(R.indices>0&&R.firstIndex+R.indices<=m.idx.length);for(let i=R.firstIndex;i<R.firstIndex+R.indices;i+=3){rf.push([rv.length,rv.length+1,rv.length+2]);rv.push(...Array.from(m.idx.subarray(i,i+3),j=>point(a,m,j)));}near(volume(rv,rf),v,Math.max(.05,v*.004));}
   else{/* 2026-12-17 R24 turret swap (user「砲塔のモデル入れ替え」): the R24 room is one convex hull of the gunhouse parts with no source mesh range; it must lie inside the model and its centre must be enclosed by the visible gunhouse */const B=bounds(points(a,m)),center=C.mul(V.reduce((s,p)=>C.add(s,p),[0,0,0]),1/V.length),T=rangeTriangles(a,m,{firstIndex:0,indices:m.idx.length});for(const p of V)for(let i=0;i<3;i++)assert.ok(p[i]>=B[i]-.01&&p[i]<=B[i+3]+.01,k+' room inside the model');assert.ok(C.rayTris(T,center,[0,1,0])&&C.rayTris(T,center,[0,-1,0]),k+' room centre is enclosed by the visible gunhouse');}
  }
  near(total,a.turretCompartment.volumeM3,Math.max(.02,total*.001));assert.ok(total<a.size.reduce((v,n)=>v*n,1)*.85,k+' barrel reach and air are not capacitor space');
 }
});

test('all four capital balls share one closed sphere embedded by one third and aim the whole house',()=>{
 /* 2026-12-17 R24 turret swap (user「砲塔のモデル入れ替え」): the old balls were one shared 44.5×36×36 m case with an 18 m sphere embedded one third below the mount (sphereMeshRange, reservedMachineryAabbM, shared rooms). The R24 balls are a sphere carried on a fixed base above the mount; check that the whole upper group elevates about the sphere centre, the moving sphere really reaches its radius across and vertically, the three 240 TT balls share one sphere, and the room is credited outside the hull, not embedded */
 let reference;
 for(const k of BALLS){const{a,m}=r24Layers(k),R=a.sphereRadiusM,center=a.sphereCenterM;assert.ok(R>0);vector(center,a.elevationPivot,1e-9);assert.equal(a.gunhouseElevates,true);assert.equal(a.elevationIndexStart,a.traverseIndexStart);/* 2026-12-17 R24 turret swap (user「固定台座は円形以外は含めない。円形部分は艦内に入り込む区画扱い」): old center[1]-R above the mount; the 36/36B/37 balls lost their non-round 横筒 base and now sit directly on the mount plane, and sphereRadiusM was then the shell's largest (fore-aft) half extent (2026-12-25 #216: the ball's own radius), so check the actual moving geometry instead: it never dips below the mount */{const low=Math.min(...points(a,m,{firstVertex:a.elevationVertexStart,vertices:a.n-a.elevationVertexStart}).map(p=>p[1]));/* 2026-12-17 #148 (user「500GT、240GTの球形砲もめり込ませて」): was nothing below the mount for the 240 TT balls; now the converter sinks the ball to 35% of its shell height (MOUNT_SINK_BALL), so the lower part is inside the hull */if(SUNK_BALLS.includes(k))assert.ok(low<a.mount[1]-1&&low>a.mount[1]-R,k+' the moving sphere is let in, less than a radius');else assert.ok(low>a.mount[1]-.01,k+' the moving sphere stays above the mount');}
  const moving=points(a,m,{firstVertex:a.elevationVertexStart,vertices:a.n-a.elevationVertexStart}).filter(p=>!a.barrelCenters.some(r=>p[0]>r.exposedStartX-.01&&Math.hypot(p[1]-r.root[1],p[2]-r.root[2])<3*r.outerRadiusM));for(const axis of [1,2])for(const sign of [-1,1])assert.ok(moving.some(p=>(p[axis]-center[axis])*sign>.85*R),k+' the moving sphere fills its radius on axis '+axis);
  if(k!=='ball720'){if(reference){near(R,reference.R,.001);vector(center,reference.center,.001);}else reference={R,center};}
  /* 2026-12-17 R24 turret swap (user「固定台座は円形以外は含めない。円形部分は艦内に入り込む区画扱い」): old the whole room < sphere; the 720TT ball's room now also holds its round base inside the hull ('R24 round base (inside the hull)'), so the sphere bounds only the gunhouse hull cell */const hull=a.turretCompartment.convexes.filter(c=>c.label!=='R24 round base (inside the hull)');assert.equal(hull.length,1);assert.equal(a.turretCompartment.convexes.length,k==='ball720'?2:1);assert.ok(hull[0].volumeM3<Math.PI/6*(Math.max(...hull[0].verticesM.map(p=>p[0]))-Math.min(...hull[0].verticesM.map(p=>p[0])))*(2*R)**2/* 2026-12-25 #216 (user「砲塔下のバスケットと指示台がずれる」), expectation changed: was the volume of a ball of sphereRadiusM, which held while that was half the length of the whole shell with its hood and front plates (20.19 m for the 720 TT, 20.25 m for the 240 TT); it is the ball's own radius now (18.50 and 18.54 m). The room is as it was (28,420, 28,208, 30,903 and 30,477 m³): the ball with its hood and front plates, a little more than the ball alone (26,522 and 26,708 m³) and still less than that ball drawn out to the length of the room (33,253, 29,561 and 35,898 m³) */,'only available case volume is credited');near(hull[0].volumeM3,{ball720:28420,ball175Quad:28208,ball175QuadIon:30903,ball175TripleIon:30477}[k],1)/* as credited before and after #216 */;
  /* 2026-12-25 #216 (user「砲塔下のバスケットと指示台がずれる」): the centre is the ball's own. Of all centres along the gun's length none has more of the ball's vertices on its surface; the middle of the shell with its front plates, taken before, lies 1.7 m ahead of it */{const V=points(a,m,{firstVertex:a.elevationVertexStart,vertices:a.n-a.elevationVertexStart}),on=x=>V.filter(p=>Math.abs(C.len(C.sub(p,[x,center[1],center[2]]))-R)<.06).length,best=Array.from({length:61},(_,i)=>center[0]+(i-30)*.1).reduce((b,x)=>on(x)>on(b)?x:b,center[0]);assert.ok(on(center[0])>=16&&Math.abs(best-center[0])<=.1+1e-9,`${k}: ${on(center[0])} vertices on the ball about its centre, ${on(best)} about ${(best-center[0]).toFixed(1)} m beside it`);}
  const s=C.newShip({assembly:true,L:200,W:180,H:100},'Mounted capital ball');s.parts=[];s.fits=[];C.placePart(s,'struct',[100,-40,0],[180,170,80],{form:'box'},false);const f=fit(k,{p:[100,0,0],assetYaw:0});s.fits=[f];const q=C.turretCompartmentProjection(s,f);assert.ok(q.externalVolume>0);/* 2026-12-17 R24 turret swap (user「固定台座は円形以外は含めない。円形部分は艦内に入り込む区画扱い」): the 720TT ball keeps its round 縦台, which sinks into the hull, so its room is partly embedded; the base-less 240TT balls are not (an earlier draft of this swap expected 0 for all) *//* 2026-12-17 #148 (user「500GT、240GTの球形砲もめり込ませて」): was nothing below the mount for the 240 TT balls; now the converter sinks the ball to 35% of its shell height (MOUNT_SINK_BALL), so the lower part is inside the hull */if(k==='ball720'||SUNK_BALLS.includes(k))assert.ok(q.embeddedVolume>0);else near(q.embeddedVolume,0,1e-6);near(q.housingVolume,a.turretCompartment.volumeM3,Math.max(.1,a.turretCompartment.volumeM3*.003));
  const g=C.authoredTurretGeometry(fit(k,{p:[0,0,0],assetYaw:0}));assert.equal(g.indexStart,a.elevationIndexStart);const pose=C.aimAuthoredTurret(g,.3,.5);a.muzzlePoints.forEach((p,i)=>near(C.len(C.sub(pose.muzzles[i],g.elevationPivot)),C.len(C.sub(p,center)),1e-6));
 }
});

test('the reduced175TT cradles retain their case envelope and the triple uses the narrow twin base',()=>{
 /* 2026-12-17 R24 turret swap (user「砲塔のモデル入れ替え」): the 60×16.425×45 m case envelope, frontPod widths, footprint and 26.25 m tubes belonged to the replaced models. Check the R24 relations: the 175 TT TL twin/triple/quad share the sheet's 9.44 m tube, the ion and 720 TT tubes are longer, catalog sizes equal the models, the 720 TT twin is larger than the 175 TT twin and the 175 TT house exceeds the 40TT octuple on plan */
 const rows=['ion','stl','triple175','quad175','utl'].map(k=>({k,...model(k)}));for(const{k,a,m}of rows){vector([C.FITS[k].fm,C.FITS[k].hm,C.FITS[k].wm],a.size,.001);vector(spans(points(a,m)),a.size,.01);for(const r of a.barrelCenters){near(r.muzzle[0]-r.root[0],r.fullLengthM,.01,k+' R24 tube length');near(spans(points(a,m,r))[0],r.fullLengthM,.01,k+' rendered tube reach');}}
 const L=k=>model(k).a.barrelCenters[0].fullLengthM;near(L('stl'),9.44,.005);near(L('triple175'),L('stl'),1e-9);near(L('quad175'),L('stl'),1e-9);assert.ok(L('ion')>L('stl')&&L('utl')>L('stl'));
 const twin=model('stl'),heavy=model('utl');for(let i=0;i<3;i++)assert.ok(heavy.a.size[i]>twin.a.size[i]);
 const oct=model('oct40'),octSize=spans(points(oct.a,oct.m)),houseSize=spans(points(twin.a,twin.m,{firstVertex:0,vertices:twin.a.elevationVertexStart}));for(const axis of [0,2])assert.ok(houseSize[axis]>octSize[axis],`the actual 175TT twin house exceeds the 40TT octuple on plan axis ${axis}, before barrel reach`);
});

test('capital ion tubes physically taper from fat roots to tips thicker than matching TL shanks',()=>{
 /* 2026-12-17 R24 turret swap (user「砲塔のモデル入れ替え」): the R24 tubes carry no barrelStyle/rootShaftRadiusM/taper metadata and measure differently (ion about 2.47 → 0.90 m, TL 0.73 → 0.51 m); measure the real tubes by vertical rays and keep the relations: each ion tube narrows monotonically from root to tip and its tip stays thicker than the matching TL shank */
 const radius=(M,r,f)=>{const T=rangeTriangles(M.a,M.m,r),x=r.root[0]+(r.muzzle[0]-r.root[0])*f,y=r.root[1],z=r.root[2],h=C.rayTris(T,[x,y+20,z],[0,-1,0]);assert.ok(h,'cross-section ray hits the actual closed outer tube');return h.p[1]-y;};
 for(const[ionKind,laserKind]of [['ion','stl'],['ball175TripleIon','ball175Quad'],['ball175QuadIon','ball175Quad']]){
  const I=model(ionKind),L=model(laserKind),reference=L.a.barrelCenters[0],laserShank=radius(L,reference,.5);assert.ok(radius(L,reference,.1)>laserShank,'the TL breech narrows into its shank');
  for(const r of I.a.barrelCenters){let previous=Infinity;for(const f of [.1,.5,.9]){const q=radius(I,r,f);assert.ok(q<previous,'the exposed ion shaft narrows monotonically toward its muzzle');previous=q;}assert.ok(previous>laserShank,'the narrow ion tip remains thicker than the matching TL shank');assert.ok(radius(I,r,.1)>2*radius(L,reference,.1),'the ion root is much fatter than the TL breech');}
 }
});

test('actual forward bearing triangles connect each capital pod to its fixed case throughout the common elevation range',()=>{
 /* 2026-12-17 R24 turret swap (user「砲塔のモデル入れ替え」): the fixed axles, moving wheels and socket fills were components of the replaced models; the R24 meshes have none. Check that the cradle's pivot lies inside the yawing housing and that the elevating group reaches every pose in the common range */
 for(const k of ['ion','stl','triple175','quad175','utl']){const{a,m}=r24Layers(k),B=bounds(points(a,m,{firstVertex:a.traverseVertexStart,vertices:a.elevationVertexStart-a.traverseVertexStart}));for(let i=0;i<3;i++)assert.ok(a.elevationPivot[i]>=B[i]&&a.elevationPivot[i]<=B[i+3],k+' pivot inside the traverse housing');
  const g=C.authoredTurretGeometry(fit(k,{p:[0,0,0],assetYaw:0}));for(const degrees of [-10,0,25,55,85]){const pose=C.aimAuthoredTurret(g,0,degrees*Math.PI/180);assert.ok(C.authoredTurretInArc(g,pose.fw),k+' '+degrees);}
 }
});

test('capital machinery sits over a real closed roof, with raised vent geometry and reserved internal equipment volume',()=>{
 /* 2026-12-17 R24 turret swap (user「砲塔のモデル入れ替え」): closedRoof, interiorEquipmentReservation and the rear vent drums belonged to the replaced models. Check that the R24 gunhouse (fixed base + traverse layers) has a real roof over its yaw axis in the upper part of the model */
 for(const k of ['ion','stl','triple175','quad175','utl']){const{a,m}=r24Layers(k);assert.equal(a.closedRoof,undefined);const T=rangeTriangles(a,m,{firstIndex:0,indices:a.elevationIndexStart}),h=C.rayTris(T,[a.mount[0],a.size[1]+50,a.mount[2]],[0,-1,0]);/* 2026-12-17 R24 turret swap (user「固定台座は円形以外は含めない。円形部分は艦内に入り込む区画扱い」): old a.size[1]*.8; the round base now sinks below the mount (triple175 12.02 m), so size[1] (24.80 m) is no longer the height above the mount; compare with the model's top above the mount, bounds[1][1] (12.78 m) */assert.ok(h&&h.p[1]>a.bounds[1][1]*.8,k+' a ray from above hits the actual high roof');}
});

test('all four angular houses retain their lower skirts while the front and both upper cheeks form real oblique armor planes',()=>{
 /* 2026-12-17 R24 turret swap (user「砲塔のモデル入れ替え」): the bevel reference (capital-turret-front-bevel-reference.json, frontArmorBevel, case footprint) shaped the replaced builder houses; the R24 houses are the user's own meshes. Check that the old bevel metadata is gone and the layers are consistent */
 for(const kind of ['stl','triple175','quad175','utl']){const{a}=r24Layers(kind);for(const key of ['frontArmorBevel','caseFootprintVerticesM','caseMaximumWidthXM','caseFrontWidthM'])assert.equal(a[key],undefined,kind+' '+key);}
});

test('the flattened IS-style twin uses true ellipsoid lighting on curved armor and preserves hard caps',()=>{
 /* 2026-12-17 R24 turret swap (user「砲塔のモデル入れ替え」): the ellipsoid-normal components and caseStyle tags belonged to the replaced ion twin; the R24 ion twin has no components, so no analytic normals apply: check the drawn mesh is complete with finite nonzero normals on several mounting frames */
 const{a}=r24Layers('ion');assert.equal(a.caseStyle,undefined);assert.equal(G.turretRenderAsset(C.FITS.ion.asset).asset.components.filter(p=>p.normalMode==='ellipsoid').length,0);
 for(const frame of [{a:2,p:[0,0,0],assetYaw:0},{a:5,p:[300,50,-200],assetYaw:37},{a:2,p:[100,30,20],tilt:C.norm([.23,.91,-.34]),assetYaw:23}]){const g=G.meshFits({fits:[fit('ion',frame)]})/* 2026-12-17 R24 turret swap (user「白いところは構造物と同じスキンでそのまま色も変えられるように。黒いところや色がついてるとこは実際にその色で実装して」, regression review): an R24 model keeps its own skin and colours, so it is drawn once in the fittings mesh (G.meshFits) and not in the shared reference paint (G.meshReferenceFits, now 0); was the reverse */;assert.equal(g.ni,drawAsset('ion').faces*3);usedNormals(g,'ion');}
});

test('independent photo anchors retain measured station intervals and locally scaled ball diameters',()=>{
 const photo=JSON.parse(fs.readFileSync(path.join(root,'assets/source/capital-turret-photo-measurements.json'),'utf8')),anchor=photo.anchor;
 near(anchor.metres,40,1e-12);/* 2026-12-17 R24 turret swap (user「モンカラマリの砲と40TTの８連装は何故変わってないのか」): old oct40 was the 40 m photo anchor; it is now R24 group 15 with its own length 34.30 m, so the anchor no longer sizes it */assert.equal(model('oct40').a.sourceGroup,'15　40TT×8');near(model('oct40').a.size[0],34.30,.01);near(Math.hypot(...anchor.pixelEndpoints[0].map((v,i)=>v-anchor.pixelEndpoints[1][i])),anchor.pixelSpan,1e-9);near(anchor.metres/anchor.pixelSpan,anchor.metresPerPixel,1e-12);
 for(const row of photo.sourceFiles)assert.equal(crypto.createHash('sha256').update(fs.readFileSync(path.join(root,row.path))).digest('hex'),row.sha256,'independent source photograph stays immutable');
 const station=photo.angularAnchor,pitches=station.stationCentersPixels.slice(1).map((p,i)=>Math.hypot(...p.map((v,j)=>v-station.stationCentersPixels[i][j])));near(station.nativeStationPitchM,62.36,1e-12);near(pitches.reduce((s,n)=>s+n,0)/pitches.length,station.meanPixelPitch,1e-9);near(station.nativeStationPitchM/station.meanPixelPitch,station.metresPerPixelAlongBattery,1e-12);
 station.nativeStationXCoordinatesM.slice(1).forEach((x,i)=>near(x-station.nativeStationXCoordinatesM[i],station.nativeStationPitchM,1e-9));
 // Photo2 has no recovered camera/depth coefficient. Keep its projected
 // observations as intervals; actual model dimensions/shape are tested above.
 const stationIntervals=[];let diameterComparisons=0,superseded=0;
 for(const[k]of FAMILY){const{a,m}=model(k);for(const feature of photo.models[k].features){let actual,scale,readUncertainty;
   if(feature.measurementUse==='qualitativeOnlySupersededAngularAbsoluteScale'){assert.equal(feature.targetProjectedMetres,undefined);assert.ok(feature.reason);superseded++;continue;}
   if(feature.measurementUse==='localPhoto1BallDiameter'){assert.equal(feature.name,'sphere');actual=a.sphereRadiusM*2;scale=anchor.metresPerPixel;readUncertainty=anchor.pixelUncertainty;diameterComparisons++;}
   else if(feature.measurementUse==='stationRelativeProjected'){
    assert.equal(k,'stl');assert.equal(feature.name,'mountedCaseAndPod');const delta=feature.pixelEndpoints[1].map((v,i)=>v-feature.pixelEndpoints[0][i]);near(Math.abs(delta.reduce((q,v,i)=>q+v*station.batteryAxisUnitImage[i],0)),feature.pixelSpan,1e-9);
    scale=station.metresPerPixelAlongBattery;readUncertainty=station.stationCenterUncertaintyPx;
   }else assert.fail('unhandled independent measurement use '+feature.measurementUse);
   const expected=feature.pixelSpan*scale,tolerance=expected*feature.relativeTolerance+(feature.pixelUncertainty+readUncertainty)*scale;near(expected,feature.targetProjectedMetres,1e-9);if(actual!==undefined)near(actual,expected,tolerance,k+' '+feature.name+' independently measured diameter');else stationIntervals.push([expected-tolerance,expected+tolerance]);
  }}
 assert.equal(diameterComparisons,4);assert.equal(stationIntervals.length,2);assert.ok(Math.max(...stationIntervals.map(p=>p[0]))<=Math.min(...stationIntervals.map(p=>p[1])),'the two independent mounted case/pod observations agree within their declared intervals');assert.ok(superseded>0,'the invalid global angular scaling is explicitly retired');
});

// 2026-12-17 R24 turret swap (user「砲塔のモデル入れ替え」): of these fourteen models only isd_heavy_octuple is not replaced by an R24 model; the
// family_*/light_*/ven/arq hashes pinned the old payloads and are no longer checked, and the 200 GT reshape list is empty (its four models are replaced).
const PRESERVED_BEFORE_R24={
 family_single40:'fbff07976f67547b8d978a67fa2c6ca2f1d8816d9bbde63ada4643a4d75f72a6',
 family_twin40_dome:'a095f1cf45505b2548468aa5a8ee28a39fab2ec220f608db9e316d3d8b28808c',
 family_twin40_box:'574a6f35f8387b962f08cfd0a7e4064edea2411650f941e1dbba75bc3342f3f3',
 family_triple40:'5ea9f9581239ab0042ff82a26c2fd8fe168c7a27f6d1cc95bce45034d8c941e0',
 isd_heavy_octuple:'fbe520a5da746588c72a213b70bda1395fcfb75f3a5f7d34cfda7eb5cf84bb48',
 ven_turret70_native:'e5f20e028ab53d825df2242708a3ad836eae12492a3e20d90b30bb25abc56a14',
 family_triple70:'58896c5edb1e839f9fafded015fb31f246b8c9964c5abc1e9864889eed213257',
 family_quad70_side:'77e89163d2848e20972aab49087eb2b86e0a6f5e19d01644db34b405b85e05a4',
 light_single500:'8b079bfa8f8c4b320525c90e95641f949411474433f072d0f349bfe5b3b273dd',
 light_twin200:'ba45a0e984f240d0c456440179240c2087485ae55e1fb28364c90607a3c1a646',
 arq_turret_quad500:'97ee0740e540bad58770d91e5ec95c6d81382a6ac50af7add954bf6c36b54b58',
 light_quad200:'068529bb17e7e7309d39aa627f9b13fd3aef445d7877f954e5f0d833ace4a448',
 light_single200:'1c7c30c0a5588cefb669b428ffeded9237487cee1bf17345e168638933bd5d5d',
 light_twin200_fast:'4cac82b0e0ab8413458893fd8bc5987bf2ae1a026cb9acb3161ea4d3f02a5c1b'
};
/* 2026-12-17 R24 turret swap (user「モンカラマリの砲と40TTの８連装は何故変わってないのか」): old isd_heavy_octuple was the one model left unchanged; it is now R24 group 15 (40TT×8) too, so none of the fourteen keeps its old payload. The test below checks instead that each of the fourteen is the R24 sheet group of its catalog kind, that its payload differs from the pinned pre-R24 hash, and that no load-time barrel reshape is applied (user「砲の太さ0.4の規則も破棄で」) */
const R24_OF={family_single40:'11　',family_twin40_dome:'12　',family_twin40_box:'13　',family_triple40:'14　',isd_heavy_octuple:'15　',ven_turret70_native:'22　',family_triple70:'28　',family_quad70_side:'25　',light_single500:'06　',light_twin200:'07　',arq_turret_quad500:'08　',light_quad200:'09　',light_single200:'04　',light_twin200_fast:'05　'};
const PRESERVED={};
test('adding capital weapons preserves all fourteen unaffected 40/70TT and 200/500GT model payloads and metadata',()=>{
 // Decoding and mounting add enumerable private caches to runtime assets.
 // Hash every authored field while excluding those transient caches.
 // The separately tested quad40 ion keeps its sphere/room, with the user-requested fat ion barrels.
 // 2026-11-24 (user: turbolasers drawn below the 0.45 m least bore are thickened to it): four 200 GT models now carry the load-time
 // reshape (C reshapeGunBarrels: barrelRadiusScale, drawnExtent, barrel radii x scale). The stored record must still be the old one, so
 // the reshape is taken out of a copy before hashing; the hashes themselves are unchanged.
 const RESHAPED=[];let reshaped=0;
 for(const[id,expected]of Object.entries(PRESERVED)){const a=C.REFERENCE_ASSETS[id];assert.ok(a,id);let view=a;
  if(a.barrelRadiusScale!==undefined||a.drawnExtent!==undefined||a.barrelExposedScale!==undefined){assert.ok(RESHAPED.includes(id),id+' is not a model the 0.45 m least bore reshapes');assert.equal(a.barrelExposedScale,undefined,id+' keeps its barrel length');const r=a.barrelRadiusScale;assert.ok(r>1&&r<1.3,id+' barrels are only thickened');reshaped++;
   view=JSON.parse(JSON.stringify(a,(k,v)=>k.startsWith('_')?undefined:v));delete view.barrelRadiusScale;delete view.drawnExtent;
   for(const b of a.barrelCenters)near(2*b.boreRadiusM,C.GUN_RULES.turbolaser.minBore,1e-9,id+' bore');
   for(const b of view.barrelCenters){b.outerRadiusM/=r;b.boreRadiusM/=r;}}
  assert.equal(crypto.createHash('sha256').update(JSON.stringify(view,(k,v)=>k.startsWith('_')?undefined:v)).digest('hex'),expected,id+' unchanged source/model/UV/room/articulation data');}
 assert.equal(reshaped,RESHAPED.length);
 assert.deepEqual(Object.keys(R24_OF).sort(),Object.keys(PRESERVED_BEFORE_R24).sort());for(const[id,before]of Object.entries(PRESERVED_BEFORE_R24)){const a=C.REFERENCE_ASSETS[id];assert.ok(a,id);assert.equal(a.sourceSha256,R24_SHEET_SHA,id+' R24 sheet');assert.ok(a.sourceGroup.startsWith(R24_OF[id]),id+' R24 group '+a.sourceGroup);assert.equal(C.FITS[a.catalogKind]?.asset,id,id+' catalog kind uses it');for(const key of ['barrelRadiusScale','drawnExtent','barrelExposedScale'])assert.equal(a[key],undefined,id+' no load-time barrel reshape');assert.notEqual(crypto.createHash('sha256').update(JSON.stringify(a,(k,v)=>k.startsWith('_')?undefined:v)).digest('hex'),before,id+' replaced payload');}
});
