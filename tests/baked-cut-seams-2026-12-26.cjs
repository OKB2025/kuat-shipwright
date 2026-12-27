'use strict';
/* 2026-12-26 (user「接触バグがまた起きてるみたい」, with the design 金剛型宇宙戦艦初期型; docs/baked-cut-seams-2026-12-26.md).
   A turret made of a dome with three round barrel holes stood on its turntable and was shown not grounded. Two faults met:
   1. Baking the cuts left the skin round the holes with gaps of up to about a millimetre (406 edges without a partner), so the shape was refused as
      open (geometry-open) the next time the structure was solved, and the mark was saved.
   2. A structure with that mark was taken out of the contact check, whatever it touched.
   The user's design is not in the repository (it is public); these tests build the same turret. KS_TEST_ROOT points them at another checkout. */
const assert=require('node:assert/strict'),path=require('node:path'),{test}=require('node:test');
const root=path.resolve(process.env.KS_TEST_ROOT||path.join(__dirname,'..')),{C}=require(path.join(root,'scripts/update-ship-examples.cjs')).loadRuntime(root);
const copy=v=>JSON.parse(JSON.stringify(v)),save=s=>JSON.parse(C.publicJSON(C.serialize(s))),reload=s=>C.deserialize(save(s)),get=(s,id)=>s.parts.find(p=>p.id===id);
const SIZE=[15,9,3],X=140;/* the turret's size and place in that design */
const ungrounded=s=>{const S={warnings:[]};C.groundingStats(s,S);return [...S.ungrounded.parts];};
const refresh=s=>{s._cache=null;return C.refreshPlacementGeometry(s);};
// A 200 m hull structure with the dome standing on it.
function turret(){
 const ship=C.newShip({L:300,W:200,H:100,assembly:true},'Turret');
 Object.assign(ship,{parts:[{id:1,k:'struct',form:'box',c:[100,0,0],s:[200,20,20],pitch:0}],fits:[],hatches:[],links:[],groups:[],nextId:3,autoHabitation:false,detail:0});
 const hull=ship.parts[0],hit=C.rayPart([X,100,0],[0,-1,0],hull),c=[X,hit.p[1]+SIZE[2]/2,0];
 const r=C.solvePlacement(ship,{id:2,k:'struct',form:'dome',c,s:SIZE,yaw:0},{mode:'horizontal',parentStructureId:1,position:c,hit:{p:Array.from(hit.p),n:Array.from(hit.n)},contactFit:'cut',contactSide:'bottom'});
 assert.equal(r.ok,true,r.error);ship.parts.push(r.part);assert.ok(refresh(ship).ok);return ship;
}
function drill(ship,tilt=4){const y=get(ship,2).c[1];ship.solidCuts=[-2.5,0,2.5].map((z,i)=>C.normalizeSolidCut({id:90+i,shape:'cylinder',c:[X+4.5,y-.1,z],s:[.8,.8,6],rotation:[0,0,90-tilt-i*1.3],structures:true}));const r=C.bakeAllCuts(ship);assert.ok(r.ok);assert.equal(ship.solidCuts.length,0);refresh(ship);return ship;}
// The same mesh as an older bake left it: each face with corners of its own, up to a fifth of a millimetre from its neighbours' (every: only each so many faces).
function seams(m,size=.1e-3,every=1){let n=1;const rnd=()=>((n=n*16807%2147483647)/2147483647-.5)*2*size/Math.sqrt(3),sc=[SIZE[0],SIZE[2],SIZE[1]],v=every>1?copy(m.v):[],f=m.f.map((face,n)=>n%every?face.slice():face.map(k=>v.push(m.v[k].map((x,a)=>Math.max(-.5,Math.min(.5,x+rnd()/sc[a]))))-1));return {v,f};}
function saved(ship,mesh,mark='geometry-open'){const raw=save(ship),p=raw.parts.find(q=>q.id===2);p.mesh=copy(mesh);Object.assign(p.placement.requestedGeometry,{form:'mesh',mesh:copy(mesh)});if(mark)Object.assign(p.placement,{repairRequired:true,repairReason:mark});return raw;}
const warned=(s,code)=>C.computeStats(s).warnings.some(w=>w.code===code);

test('round holes cut into a dome and baked leave a closed shape of the same volume',()=>{
 for(const tilt of [0,4,7]){const ship=turret(),whole=C.partVolume(get(ship,2));drill(ship,tilt);const p=get(ship,2);
  assert.equal(p.form,'mesh');assert.deepEqual({...C.meshTopology(p.mesh.f),edges:0},{closed:true,open:0,duplicate:0,edges:0},'every edge has its partner (tilt '+tilt+')');
  /* three bores of 0.8 m, each a few metres long, went */const gone=whole-C.partVolume(p);assert.ok(gone>1&&gone<3*Math.PI*.16*6,'removed '+gone+' m³');}
});

test('the baked turret can be moved: it is not refused, and it is grounded before and after a save',()=>{
 const ship=drill(turret()),p=get(ship,2);p.c=[p.c[0]-1,p.c[1]-.2,p.c[2]];const r=refresh(ship);
 assert.deepEqual(copy(r.failed),[]);assert.equal(p.placement.repairRequired,undefined,'no mark (was: geometry-open or geometry-complex)');assert.deepEqual(ungrounded(ship),[]);
 const L=reload(ship);assert.equal(get(L,2).placement.repairRequired,undefined);assert.ok(!warned(L,'ungrounded'));assert.ok(!warned(L,'mesh-open'));
});

test('a turret saved with open seams and the mark loads grounded, closed, unmarked and with its volume',()=>{
 const ship=drill(turret()),V=C.partVolume(get(ship,2)),open=seams(get(ship,2).mesh);assert.equal(C.meshTopology(C.normalizeStructMesh(open).mesh.f).closed,false,'fixture: open');
 for(const mark of ['geometry-open',null]){const L=C.deserialize(saved(ship,open,mark)),p=get(L,2);
  assert.equal(C.meshTopology(p.mesh.f).closed,true);assert.equal(p.placement.repairRequired,undefined);assert.equal(p.placement.repairReason,undefined);assert.ok(Math.abs(C.partVolume(p)-V)<=V*1e-3,C.partVolume(p)+' for '+V);
  assert.equal(JSON.stringify(p.placement.requestedGeometry.mesh),JSON.stringify(p.mesh),'the request holds the same mesh');assert.ok(!warned(L,'ungrounded'));assert.ok(!warned(L,'mesh-open'));
  const again=reload(L);assert.equal(JSON.stringify(get(again,2).mesh),JSON.stringify(p.mesh),'a second load changes nothing');}
});

test('a shape that really is open keeps its mark and its warning, and is judged by what it touches',()=>{
 const ship=drill(turret()),m=copy(get(ship,2).mesh),top=m.f.findIndex(f=>f.every(i=>m.v[i][1]>.2));assert.ok(top>=0);m.f.splice(top,1);/* one face of the roof is missing */
 const L=C.deserialize(saved(ship,m)),p=get(L,2);assert.equal(p.placement.repairReason,'geometry-open');assert.equal(p._placementError,'geometry-open','still reported');assert.equal(C.meshTopology(p.mesh.f).closed,false,'a missing face is not filled');
 assert.ok(warned(L,'mesh-open'));assert.ok(!warned(L,'ungrounded'),'it stands on the hull (was: not grounded)');
 // Moved clear of the hull it is not grounded, mark or no mark.
 const raw=saved(ship,m),q=raw.parts.find(x=>x.id===2);q.c[1]+=30;q.placement.requestedGeometry.c[1]+=30;const F=C.deserialize(raw);assert.ok(warned(F,'ungrounded'),'floating');assert.deepEqual(ungrounded(F),[2]);
});

test('only refusals about the shape or an overlap keep the contact; a lost seat and a failed placement do not',()=>{
 const part=(code,more={})=>({id:5,k:'struct',form:'box',c:[0,0,0],s:[1,1,1],placement:{...more},_placementError:code});
 for(const code of ['geometry-open','geometry-invalid','geometry-complex','geometry-volume','minimum-thickness','placement-interference'])assert.equal(C.placementDisconnects(part(code)),false,code);
 for(const code of ['contact-zero','parent-missing','geometry-dimensions','calculation-failed'])assert.equal(C.placementDisconnects(part(code)),true,code);
 assert.equal(C.placementDisconnects(part('geometry-open',{validationFailed:true})),true,'a draft or edit that was refused is not part of the ship');
 assert.equal(C.placementDisconnects({...part('geometry-open'),k:'engine'}),true,'equipment refused for any reason does not work (2026-11-13)');
});

test('a closed mesh of more faces than the exact check takes is not refused for that',()=>{
 const n=80,v=[],f=[];for(let j=1;j<n/2;j++)for(let i=0;i<n;i++){const a=Math.PI*j*2/n,b=2*Math.PI*i/n;v.push([.5*Math.sin(a)*Math.cos(b),.5*Math.cos(a),.5*Math.sin(a)*Math.sin(b)]);}
 const at=(j,i)=>(j-1)*n+(i+n)%n,N=v.push([0,.5,0])-1,S=v.push([0,-.5,0])-1;for(let i=0;i<n;i++){f.push([N,at(1,i+1),at(1,i)],[S,at(n/2-1,i),at(n/2-1,i+1)]);for(let j=1;j+1<n/2;j++)f.push([at(j,i),at(j,i+1),at(j+1,i+1)],[at(j,i),at(j+1,i+1),at(j+1,i)]);}
 assert.ok(f.length>4000&&C.meshTopology(f).closed);const ship=turret(),raw=saved(ship,{v,f},'geometry-complex'),p=raw.parts.find(q=>q.id===2);p.form='mesh';const L=C.deserialize(raw),q=get(L,2);
 assert.equal(q.placement.repairRequired,undefined);q.c=[q.c[0]-1,q.c[1]-.3,q.c[2]];assert.deepEqual(copy(refresh(L).failed),[]);assert.deepEqual(ungrounded(L),[]);
 q.c=[q.c[0],q.c[1]+30,q.c[2]];refresh(L);assert.deepEqual(ungrounded(L),[2],'and it floats when nothing carries it');
});

// Regression review 2026-12-26.
test('a refusal about the shape that no other warning tells of is shown in the check',()=>{
 const ship=turret(),p=get(ship,2);p.placement.repairRequired=true;p.placement.repairReason='geometry-invalid';p._placementError='geometry-invalid';const S={warnings:[]};C.groundingStats(ship,S);
 assert.deepEqual([...S.ungrounded.parts],[]);const w=S.warnings.find(x=>x.code==='structure-shape');assert.ok(w);assert.deepEqual(copy(w.targets),[{list:'parts',id:2}]);
 delete p._placementError;const T={warnings:[]};C.groundingStats(ship,T);assert.ok(!T.warnings.some(x=>x.code==='structure-shape'));
});
test('armour set on a face of a turret saved with open seams stays on that face; the turret is grounded all the same',()=>{
 const ship=drill(turret()),open=seams(get(ship,2).mesh,.1e-3,100),L=C.deserialize(saved(ship,open,null),{history:true});/* as an older build held it: Undo does not join seams */assert.equal(C.meshTopology(get(L,2).mesh.f).closed,false);
 const size=x=>{let n=0;const T=x.triangles,d=(i,j,k)=>T[i+j]-T[i+k];for(let i=0;i<T.length;i+=9){const u=[d(i,3,0),d(i,4,1),d(i,5,2)],w=[d(i,6,0),d(i,7,1),d(i,8,2)];n+=Math.hypot(u[1]*w[2]-u[2]*w[1],u[2]*w[0]-u[0]*w[2],u[0]*w[1]-u[1]*w[0])/2;}return n;};
 const face=C.surfacePatches(L).filter(x=>x.host==='p2'&&x.face==='fore').sort((a,b)=>size(b)-size(a))[0];assert.ok(size(face)>1);assert.ok(face);assert.equal(C.setSurfaceConfig(L,face.id,{armor:{thickness:3}}).ok,true);
 const raw=save(L),r=raw.parts.find(q=>q.id===2);Object.assign(r.placement,{repairRequired:true,repairReason:'geometry-open'});r.placement.requestedGeometry.mesh=copy(r.mesh);
 const M=C.deserialize(raw),now=C.surfacePatches(M).find(x=>x.id===face.id);assert.ok(now,'the face keeps its id');assert.equal(now.config.armor.thickness,3);assert.ok(Math.abs(size(now)-size(face))<1e-4*size(face));assert.ok(!warned(M,'surface-orphan'));assert.ok(!warned(M,'ungrounded'));
});
test('a small bar and a thin plate that are cut and baked keep their size and volume',()=>{
 for(const [form,s] of [['cylinder',[.02,.02,.4]],['box',[.6,.3,.02]]]){
  const ship=turret(),base=get(ship,2),c=[X,base.c[1]+SIZE[2]/2+s[2]/2-.005,0];ship.parts.push({id:3,k:'struct',form,c,s,yaw:0});ship.nextId=4;refresh(ship);const V=C.partVolume(get(ship,3));
  ship.solidCuts=[C.normalizeSolidCut({id:90,shape:'cylinder',c:[c[0]+s[0]/2+.02,c[1]+(form==='box'?0:.1),0]/* bites 5 mm into the side */,s:[.05,.05,.05],rotation:[0,0,0],structures:true})];assert.ok(C.bakeAllCuts(ship).ok);
  const p=get(ship,3),left=C.partVolume(p);assert.equal(p.form,'mesh');assert.ok(left>.6*V&&left<V,form+' '+left+' of '+V);assert.ok(Math.abs(p.s[2]-s[2])<2e-3,form+' height '+p.s);}
});
