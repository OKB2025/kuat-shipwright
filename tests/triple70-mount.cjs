const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const assert=require('node:assert/strict'),{test}=require('node:test');
const root=path.resolve(process.env.KS_TEST_ROOT||path.join(__dirname,'..'));
const cx=vm.createContext({console,performance:{now:()=>0}});
for(const file of ['data/reference.js','data/imperial2.js','data/fleet.js','js/core.js','js/gfx.js'])
 vm.runInContext(fs.readFileSync(path.join(root,file),'utf8'),cx,{filename:file});
const {C,G}=vm.runInContext('({C:Core,G:Gfx})',cx),asset=C.REFERENCE_ASSETS[C.FITS.triple70.asset],mesh=C.decodeReference(C.FITS.triple70.asset);
const native=Array.from({length:asset.n},(_,i)=>[0,1,2].map(k=>mesh.pos[i*3+k]*asset.size[k]+asset.c[k]));
const near=(a,b,e=.004)=>assert.ok(Math.abs(a-b)<=e,`${a} != ${b}`);
const vector=(a,b,e=.004)=>a.forEach((v,i)=>near(v,b[i],e));
const fitting=(extra={})=>({id:1,k:'triple70',p:[121,37,-14],a:2,ped:0,base:0,low:0,float:false,...extra});
const toWorld=(f,p)=>C.referenceFitPoint(f,p.map((v,i)=>(v-asset.c[i])/asset.size[i]));

/* 2026-12-17 R24 turret swap (user「砲塔のモデル入れ替え」): family_triple70 was replaced by the user's R24 mesh (layout [fixed base][traverse housing][elevating cradle][barrels], components:[]); the old photo-model rows this file read (photoGeometryFeaturesM.mainCase, frontConnection armor/arm/axle/pod/wheel/receiver labels) no longer exist. The same checks now use the decoded ranges of the new layout */
const range=(label,firstVertex,lastVertex,firstIndex,lastIndex)=>({label,firstVertex,vertices:lastVertex-firstVertex,firstIndex,indices:lastIndex-firstIndex});
const barrelStart=Math.min(...asset.barrelCenters.map(b=>b.firstVertex)),barrelIndexStart=Math.min(...asset.barrelCenters.map(b=>b.firstIndex));
const baseRow=range('R24 fixed base',0,asset.traverseVertexStart,0,asset.traverseIndexStart),caseRows=[range('R24 traverse housing',asset.traverseVertexStart,asset.elevationVertexStart,asset.traverseIndexStart,asset.elevationIndexStart)],cradleRow=range('R24 elevating cradle',asset.elevationVertexStart,barrelStart,asset.elevationIndexStart,barrelIndexStart);
const pointsFor=(rows,points=native)=>rows.flatMap(row=>points.slice(row.firstVertex,row.firstVertex+row.vertices));
function bounds(points){return [0,1,2].map(k=>Math.min(...points.map(p=>p[k]))).concat([0,1,2].map(k=>Math.max(...points.map(p=>p[k]))));}
function hull2(points){
 const sorted=[...new Map(points.map(p=>[p.join(','),p])).values()].sort((a,b)=>a[0]-b[0]||a[1]-b[1]);
 const turn=(a,b,c)=>(b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0]);
 const chain=arr=>{const out=[];for(const p of arr){while(out.length>1&&turn(out.at(-2),out.at(-1),p)<=1e-8)out.pop();out.push(p);}return out;};
 return chain(sorted).slice(0,-1).concat(chain(sorted.slice().reverse()).slice(0,-1));
}
function polygonArea(polygon){let sum=0;for(let i=0;i<polygon.length;i++){const a=polygon[i],b=polygon[(i+1)%polygon.length];sum+=a[0]*b[1]-b[0]*a[1];}return Math.abs(sum)/2;}
function widestSection(){
 /* 2026-12-17 R24 turret swap (user「砲塔のモデル入れ替え」): was the midpoint of the old photo case's widest plan cross-section (24 m). The R24 model turns its whole traverse housing about the mount, so the attachment is the centre of that housing's plan extent, derived from the decoded housing vertices (not from asset.mount): 35.33 m long, 27.53 m wide */
 /* 2026-12-25 #216 (user「砲塔下のバスケットと指示台がずれる」), expectation changed: the attachment is the middle of the round fixed base that sinks into the hull (x 2.435 m), no longer the middle of the housing's plan extent, beside which that base and the round support stood 2.4 m off; still derived from the decoded vertices */
 const b=bounds(pointsFor(caseRows)),B=bounds(pointsFor([baseRow])),x=(B[0]+B[3])/2,z=(B[2]+B[5])/2;assert.ok(Math.abs((B[3]-B[0])-(B[5]-B[2]))<.02*(B[3]-B[0]),'the fixed base is round');
 return {width:b[5]-b[2],midpoint:[x,0,z],ends:[[x,0,b[2]],[x,0,b[5]]]};
}
function triangles(row,points){const out=[];for(let i=row.firstIndex;i<row.firstIndex+row.indices;i+=3)out.push(Array.from(mesh.idx.subarray(i,i+3),j=>points[j]));return out;}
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
function surfacesTouch(left,right,points,eps=.012){
 const A=bounds(pointsFor([left],points)),B=bounds(pointsFor([right],points));
 if([0,1,2].some(k=>A[k]>B[k+3]+eps||B[k]>A[k+3]+eps))return false;
 for(const x of triangles(left,points))for(const y of triangles(right,points)){
  if(x.some(p=>pointOnTriangle(p,y,eps))||y.some(p=>pointOnTriangle(p,x,eps)))return true;
  for(let i=0;i<3;i++)if(segmentCrossesTriangle(x[i],x[(i+1)%3],y,eps)||segmentCrossesTriangle(y[i],y[(i+1)%3],x,eps))return true;
 }return false;
}
function uniqueRows(rows){return [...new Map(rows.map(row=>[row.firstIndex,row])).values()];}

test('the 70 TT triple attachment is the actual middle of its round fixed base',()=>{
 /* 2026-12-17 R24: was caseRows.length>=4 (old photo case rows) and a 24 m case; the case is now the one traverse housing range, 27.53 m wide (the asset's own size) */
 assert.ok(caseRows[0].vertices>0&&baseRow.vertices>0&&cradleRow.vertices>0);
 const q=widestSection();near(q.width,asset.size[2],.01);
 vector(asset.mount,q.midpoint);
 const f=fitting(),joint=C.authoredTurretGeometry(f);
 vector(toWorld(f,q.midpoint),C.fitOrigin(f));vector(joint.yawPivot,C.fitOrigin(f));
 const ends=q.ends.map(p=>toWorld(f,p)),center=C.mul(C.add(...ends),.5);
 vector(center,C.fitOrigin(f));near(C.len(C.sub(ends[0],ends[1])),q.width,.01);
});

test('the base alignment survives all mounting axes, sloped faces, heading, mirroring and scale',()=>{
 const q=widestSection();
 for(const a of [0,1,2,3,4,5])for(const tilt of [null,C.norm([.31,.88,-.35])])for(const yaw of [0,37,90])for(const scale of [.65,1.6]){
  const f=fitting({a,assetYaw:yaw,scale,frameFlip:yaw===90,...(tilt?{tilt}:{})}),origin=C.fitOrigin(f),joint=C.authoredTurretGeometry(f);
  vector(toWorld(f,q.midpoint),origin);vector(joint.yawPivot,origin);
  const ends=q.ends.map(p=>toWorld(f,p));vector(C.mul(C.add(...ends),.5),origin);near(C.len(C.sub(...ends)),q.width*scale,.012);
  const pose=C.aimAuthoredTurret(joint,Math.PI/3,.4);vector(pose.yawPivot,origin);vector(pose.bodyPivot,origin);
 }
});

test('an explicit round or square pedestal is centered below the widest case line without automatic supports',()=>{
 const q=widestSection();assert.equal(asset.noSupportPedestal,true);near(asset.supportStandHeightM,0,1e-12);
 assert.equal(G.meshFits({fits:[fitting()]}).ni,G.turretRenderAsset(C.FITS.triple70.asset).asset.faces*3,'the corrected attachment must not add a generic riser')/* 2026-12-17 R24 turret swap (user「白いところは構造物と同じスキンでそのまま色も変えられるように。黒いところや色がついてるとこは実際にその色で実装して」, regression review): an R24 model keeps its own skin and colours, so it is drawn once in the fittings mesh (G.meshFits), so the fittings mesh holds the gun and nothing more and not in the shared reference paint (G.meshReferenceFits, now 0); was the reverse */;
 for(const a of [0,1,2,3,4,5])for(const tilt of [null,C.norm([.25,.91,-.33])])for(const pedShape of [undefined,'trap']){
  const f=fitting({a,ped:3,pedShape,assetYaw:37,scale:1.2,...(tilt?{tilt}:{})}),g=G.meshFits({fits:[f]}),o=C.fitOrigin(f),fr=C.fitFrameOf(f);
  assert.ok(g.ni>0);const points=Array.from(new Set(Array.from(g.idx.subarray(0,g.ni-G.turretRenderAsset(C.FITS.triple70.asset).asset.faces*3/* 2026-12-17 R24 turret swap: meshFits now also draws the gun after the pedestal (see above), so only the pedestal's indices are measured */))),i=>Array.from(g.pos.subarray(i*3,i*3+3)));
  for(const axis of [fr.fw,fr.rt]){const values=points.map(p=>C.dot(C.sub(p,o),axis));near((Math.min(...values)+Math.max(...values))/2,0,.003);}
  const up=points.map(p=>C.dot(C.sub(p,o),fr.up));near(Math.max(...up),0,.003);near(Math.min(...up),-3,.003);
  vector(toWorld(f,q.midpoint),o);
 }
});

test('the forward armor visibly joins case height to the mounting plane instead of leaving short floating arms',()=>{
 /* 2026-12-17 R24 turret swap (user「砲塔のモデル入れ替え」): was: two forward armor cheek rows of the old photo model reach from the mounting plane over 80% of the case height and touch the rear case. The R24 model has no such rows; its fixed base stands on the mounting plane and the traverse housing rests on it with real triangle contact */
 const b=bounds(pointsFor([baseRow])),h=bounds(pointsFor(caseRows));
 /* 2026-12-17 R24 turret swap (user「固定台座は円形以外は含めない。円形部分は艦内に入り込む区画扱い」): old the base's bottom on the mounting plane (near(b[1], mount[1])), now the round base is sunk into the hull: it reaches below the mounting plane (4.41 m) and up through it, and the traverse housing stands on the mounting plane itself */
 assert.ok(b[1]<asset.mount[1]-.005&&b[4]>=asset.mount[1]-.005,'the round base reaches from inside the hull up through the mounting plane: '+b[1]+' to '+b[4]);near(h[1],asset.mount[1],.005);assert.ok(h[1]<=b[4]+.005,'the housing starts no higher than the base top');
 assert.ok(surfacesTouch(baseRow,caseRows[0],native),'the traverse housing has real triangle contact with the fixed base');
});

test('the case, bearings, moving pod, receiver and all barrels remain physically connected while elevating',()=>{
 /* 2026-12-17 R24 turret swap (user「砲塔のモデル入れ替え」): was the old photo model's case, armor, arm, axle, pod, wheel and receiver rows; now the R24 ranges: fixed base, traverse housing, elevating cradle and the three barrels must stay one connected body while elevating */
 assert.equal(asset.barrelCenters.length,3);assert.equal(asset.barrelCenters.at(-1).firstVertex+asset.barrelCenters.at(-1).vertices,asset.n);
 const groups=[baseRow,...caseRows,cradleRow,...asset.barrelCenters],nodes=uniqueRows(groups);
 for(const degrees of [0,35,85]){
  const angle=degrees*Math.PI/180,c=Math.cos(angle),s=Math.sin(angle),pivot=asset.elevationPivot;
  const points=native.map((p,i)=>{if(i<asset.elevationVertexStart)return p;const [x,y,z]=C.sub(p,pivot);return [pivot[0]+x*c-y*s,pivot[1]+x*s+y*c,pivot[2]+z];});
  const edges=nodes.map(()=>[]);
  for(let i=0;i<nodes.length;i++)for(let j=i+1;j<nodes.length;j++)if(surfacesTouch(nodes[i],nodes[j],points)){edges[i].push(j);edges[j].push(i);}
  const reached=new Set(caseRows.map(row=>nodes.indexOf(row))),queue=[...reached];
  for(let i=0;i<queue.length;i++)for(const j of edges[queue[i]])if(!reached.has(j)){reached.add(j);queue.push(j);}
  for(const row of [baseRow,cradleRow,...asset.barrelCenters])/* 2026-12-17 R24: was armor, axle, pod, wheel, receiver rows and barrels */
   assert.ok(reached.has(nodes.indexOf(row)),`${row.label} needs actual case/bearing contact at ${degrees} degrees`);
 }
});

test('ordinary placement and blueprint reload keep the selected base point and heading',()=>{
 const ship=C.newShip({assembly:true,L:220,W:180,H:60},'Centered triple mounting');ship.parts=[];ship.fits=[];
 C.placePart(ship,'struct',[110,0,0],[190,160,20],{form:'box',corner:0},false);
 const placed=C.placeFit(ship,'triple70',[110,10,0],[0,1,0],0,false);assert.ok(placed.fit,placed.err);assert.equal(placed.fit.float,false);
 const f=placed.fit;f.assetYaw=37;const before=f.p.slice(),id=f.id,loaded=C.deserialize(C.serialize(ship)),restored=loaded.fits.find(q=>q.id===id);
 assert.ok(restored);assert.equal(restored.k,'triple70');assert.ok(!restored.float);vector(restored.p,before,1e-8);near(restored.assetYaw,37,1e-12);
 vector(toWorld(restored,widestSection().midpoint),C.fitOrigin(restored));near(restored.ped||0,0,1e-12);near(restored.base||0,0,1e-12);
});
