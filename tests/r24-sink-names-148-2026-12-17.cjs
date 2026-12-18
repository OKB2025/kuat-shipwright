'use strict';
// #148 (user 2026-12-17, with a Dreadnought screenshot): R24 guns sunk into their mounts, the 02 point-defence post shown,
// no sheet numbers in equipment names, and the Mon Calamari pods laid on a face by their underside.
const path=require('node:path'),assert=require('node:assert/strict'),{test}=require('node:test');
const root=path.resolve(__dirname,'..'),{C}=require('../scripts/update-ship-examples.cjs').loadRuntime(root);
const A=C.REFERENCE_ASSETS,bottom=a=>a.c[1]-a.size[1]/2;

test('no equipment name carries an R24 sheet number (user「(番号)となってる名前の武装があるので番号の部分は外して」)',()=>{
 const names=[...Object.values(C.FITS),...Object.values(C.PARTS),...Object.values(C.EQUIPMENT||{})].flatMap(d=>[d?.name,d?.short]).filter(s=>typeof s==='string');
 const numbered=names.filter(s=>/（(0[0-9]|[1-5][0-9])[A-F]?）/.test(s));
 assert.deepEqual(numbered,[]);
 // The two 1 MT quads keep apart by their shape, and the two 40 TT singles by their housing (user「24番は単に40TTの単装に外装があるか無いかの違い」).
 assert.equal(C.FITS.pdQuad01.name,'1MT 4連装点防御軽ターボレーザー（左右2門）');
 assert.equal(C.FITS.pdQuad40.name,'1MT 4連装点防御軽ターボレーザー（上下2段）');
 assert.equal(C.FITS.single40B.name,'40TT 単装ターボレーザー（外装あり）');
 assert.equal(C.FITS.single40.name,'40TT 単装ターボレーザー（外装なし）');
 assert.equal(C.FITS.mslEdge57.name,'艦縁ミサイル発射装置');
 assert.equal(A.r24_linkage26.title,'武装用外装区画連接装置I');
});

test('the 40 TT octuple, the 2880 TT guns and the ball guns sit lower in their mounts; the 02 point defence shows its post',()=>{
 // The mount plane is y = 0 of each model; the part below it goes into the hull. Values from scripts/build-r24-turrets.py
 // (MOUNT_SINK_*, MOUNT_AT_POST) on 2026-12-17: before, the octuple's dish, the 2880 TT skirts and the balls all stood on the plane.
 assert.ok(bottom(A.isd_heavy_octuple)<-4,'the octuple dish is in to just below its top');
 assert.ok(bottom(A.r24_twin2880)<-15&&bottom(A.r24_triple2880)<-15,'the 2880 TT lower skirts are in');
 for(const id of ['light_single500','capital_ball175_quad'])assert.ok(bottom(A[id])<-1,id+': the ball is let into the hull');
 assert.ok(bottom(A.pd_twin_side_laser)>-.5,'the 02 point defence stands on its post, not sunk to the gun');
});

test('a Mon Calamari pod is laid on any face by its underside and let down onto a curved skin (user「ポッド系は下面基準で面配置はしっかり構造物に設置するようにして」)',()=>{
 const pod={id:-1,...C.equipmentOptions('monCalPod55A'),yaw:0,pitch:0,roll:0};
 assert.ok(C.surfaceSeatedPod(pod));
 assert.equal(C.surfaceSeatedPod({k:'struct',form:'box',s:[1,1,1],c:[0,0,0]}),false);
 const h=pod.s[2];
 // A side wall: the pod turns its underside to the wall (its up is the wall's normal) and rests on it.
 const side=C.alignStructure({...pod,c:[0,0,100]},{p:[0,0,100],n:[0,0,1],kind:'part'},'surface');
 assert.deepEqual(side.surfaceNormal,[0,0,1]);assert.ok(Math.abs(side.c[2]-(100+h/2))<1e-6);
 // A skin that falls away from the tapped point (a sphere of radius R about [0,-R,0]): the pod goes down until its farthest
 // underside point reaches the skin. A corner whose gap is over half the pod's height (an edge it overhangs) is left out, not
 // clamped, so the pod never sinks more than half its height.
 const R=400,ray=(o,d)=>{const q=[o[0],o[1]+R,o[2]],b=q[0]*d[0]+q[1]*d[1]+q[2]*d[2],c=q[0]**2+q[1]**2+q[2]**2-R*R,disc=b*b-c;if(disc<0)return null;const t=-b-Math.sqrt(disc);return t<0?null:{p:[o[0]+d[0]*t,o[1]+d[1]*t,o[2]+d[2]*t]};};
 const top=C.alignStructure({...pod,c:[0,0,0]},{p:[0,0,0],n:[0,1,0],kind:'part'},'surface'),seated=C.podSurfaceSeat(top,ray);
 const [l,w]=pod.s,x=l*.475,z=w*.475,drop=R-Math.sqrt(R*R-x*x-z*z);
 assert.ok(Math.abs((top.c[1]-seated.c[1])-Math.min(drop,h/2))<1e-6,`let down by the corner gap ${drop}`);
 // A flat face changes nothing.
 assert.deepEqual(C.podSurfaceSeat(top,(o,d)=>({p:[o[0],0,o[2]]})).c,top.c);
});

test('the 70 TT side twin (sheet 29) has its round base on its back against the wall, barrels straight out (user「接地面になる背面に円形を置いて」)',()=>{
 // Sheet 29 draws the gun lying on its wall with the barrels up. The converter turns the whole gun rigidly (WALL_BACK) so the wall
 // plane is x = 0 of the model and +x (the wall gun's forward) points out of it; before, only the barrels were turned 90° and the
 // round base stayed underneath (y < 0) while the gun's middle stood in the wall.
 const a=A.ven_side70_native,base=a.turretCompartment.convexes.find(c=>/round base/.test(c.label)),house=a.turretCompartment.convexes.find(c=>/gunhouse/.test(c.label));
 assert.ok(base,'the round base is kept');
 const span=(V,i)=>[Math.min(...V.map(v=>v[i])),Math.max(...V.map(v=>v[i]))];
 const [bx0,bx1]=span(base.verticesM,0),[by0,by1]=span(base.verticesM,1),[bz0,bz1]=span(base.verticesM,2);
 assert.ok(bx1<=1e-6&&bx0<-.1,'the base is behind the wall plane');assert.ok(Math.abs((by1-by0)-(bz1-bz0))<.05*(bz1-bz0),'a round disc facing out of the wall');
 assert.ok(span(house.verticesM,0)[0]>=-1e-6,'the gunhouse stands out of the wall, not in it');
 for(const m of a.muzzlePoints)assert.ok(m[0]>20&&Math.abs(m[1])<.5,'the muzzles straight out along +x');
 assert.deepEqual([...a.barrelAxis],[1,0,0]);assert.deepEqual([...a.elevationAxis],[0,0,1]);
});

test('a Mon Calamari pod placed on the Dreadnought passes placement with no failed stage (user: 性能表 showed 「計算失敗」)',()=>{
 // 2026-12-18 #148: before, every pod failed placementValidateSolid with 'geometry-open' (the sheet's fixed plates are not one
 // closed solid), so the 性能表 header read 「計算失敗」 as soon as a pod was placed. A pod is now taken unverified, as a hull section is.
 const D=require('./helpers/user-dreadnought.cjs'),s=D.ship(C),ray=(o,d,maxT)=>C.rayEnv(s,o,d,{structOnly:true,maxT}),H=ray([s.hull.L*.55,5000,0],[0,-1,0]);
 assert.ok(H&&H.part,'the probe ray meets the Dreadnought');
 const hit={p:H.p,n:H.n,kind:'part',part:H.part,parentStructureId:H.part.id};
 const pv={id:s.nextId,...C.equipmentOptions('monCalPod55A'),c:H.p.slice(),yaw:0,pitch:0,roll:0},q=C.podSurfaceSeat(C.alignStructure(pv,hit,'surface'),ray);q.id=s.nextId;
 const r=C.preparePlacementDraft(s,q,{part:q,partId:q.id,placementModelVersion:C.PLACEMENT_MODEL_VERSION,mode:'direct',parentStructureId:H.part.id,hostId:H.part.id,hit});
 assert.ok(r.ok,r.code);
 s.parts.push(r.part);s.nextId++;s._cache=null;C.refreshPlacementGeometry(s);
 const st=C.placementDraftStatus(s);
 assert.equal(st.failed.map(x=>x.code).join(','),'');
 assert.equal(st.pending.length,0);
});

test('each opening of an R24 launcher holds a missile laid along the hatch\'s launch axis (user「ミサイルの内装のミサイルも傾けて配置して」)',()=>{
 // 2026-12-18 #148: the sheet has no missile pieces, so the launchers showed none inside; the user chose 「R24 発射装置の中に描き足す」.
 /* 2026-12-18 #150 (user「発射口の直径に合わせた中型ミサイルを作る。奥行きは発射装置のサイズに依存せず艦内に配置される」「5×40m」「57は12発、58は1発ずつで14」):
    was one short round an opening, wholly inside the launcher model and ending before its cell floor; now every round of the stock is drawn
    (5×40 m, one loaded in each opening and the rest in the hull magazine), so a 40 m round runs out of the model into the hull by the user's
    spec; what stays checked: the loaded rounds' tips sit in the openings inside the model box, and every round lies along the tilted axis */
 for(const k of ['mslEdge57','mslBelly58']){
  const s=C.newShip({L:100,W:70,H:20,assembly:true},'t');s.parts=[];s.fits=[];s.nextId=1;C.placePart(s,'struct',[50,0,0],[100,70,10],{form:'box'},false);
  const f=C.placeFit(s,k,[50,5,0],[0,1,0],0,false).fit,L=C.missileLauncherSpec(f),R=C.assetLauncherRounds(f),a=C.REFERENCE_ASSETS[C.FITS[k].asset];
  assert.equal(R.length,C.FITS[k].launcherRounds,k+': every round of the stock');assert.equal(R.filter(q=>q.loaded).length,a.launchPointsM.length,k+': one loaded an opening');
  for(const q of R){const d=C.sub(q.tip,q.base),n=C.len(d);
   assert.ok(Math.abs(n-40)<1e-6&&Math.abs(q.radius-2.5)<1e-6,k+': 5×40 m');
   assert.ok(C.dot(C.mul(d,1/n),L.axis)>.999,k+': along the launch axis, tilted with the hatch');
   assert.ok(Math.abs(C.norm(L.axis)[1])<.999,k+': the axis itself is tilted');}
  const toV=p=>p.map((n,i)=>(n-a.c[i])/a.size[i]),[lo,hi]=a.bounds,W=[0,1,2,3,4,5,6,7].map(i=>C.referenceFitPoint(f,toV([i&1?hi[0]:lo[0],i&2?hi[1]:lo[1],i&4?hi[2]:lo[2]])));
  const box=[0,1,2].map(i=>[Math.min(...W.map(p=>p[i]))-1e-6,Math.max(...W.map(p=>p[i]))+1e-6]);
  for(const q of R.filter(q=>q.loaded))assert.ok(q.tip.every((v,i)=>v>=box[i][0]&&v<=box[i][1]),k+': the loaded round\'s tip sits in its opening');
 }
});
