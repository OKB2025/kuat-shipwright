'use strict';
/* 2026-12-10 (user「構造物の接触判定のバグが再発」, with the design 金剛型宇宙戦艦初期型; docs/mesh-repeated-faces-2026-12-10.md).
   Two hull-form structures turned into meshes for vertex editing were shown not grounded while they stood in the hull. Their meshes held the same
   face twice (92 of 1,000 faces: the triangles of the flat deck), so every edge of those faces was used twice the same way, the solid was judged
   open (geometry-open), and the saved mark of that judgment was kept on every load. The repeated faces were also counted twice in the volume
   (the hull-form structure of that design: 94,351 m³ where 320,000 sample points give 80,824).
   The user's design is not in the repository; these tests build the same faults on a box. */
const assert=require('node:assert/strict'),path=require('node:path'),{test}=require('node:test');
const root=path.resolve(process.env.KS_TEST_ROOT||path.join(__dirname,'..')),{C}=require(path.join(root,'scripts/update-ship-examples.cjs')).loadRuntime(root);
const near=(a,b,e=1e-6)=>assert.ok(Math.abs(a-b)<=e,`${a} != ${b}`),SIZE=[16,16,20];
function fixture(){
 const ship=C.newShip({L:300,W:200,H:100,assembly:true},'Repeated faces');
 Object.assign(ship,{parts:[{id:1,k:'struct',form:'box',c:[0,0,0],s:[120,80,20],pitch:0}],fits:[],hatches:[],links:[],groups:[],nextId:3,autoHabitation:false,detail:0});
 const parent=ship.parts[0],hit=C.rayPart([20,200,30],[0,-1,0],parent),c=[20,hit.p[1]+SIZE[2]/2,30];
 const r=C.solvePlacement(ship,{id:2,k:'struct',form:'box',c,s:SIZE,yaw:0},{mode:'horizontal',parentStructureId:1,position:c,hit:{p:Array.from(hit.p),n:Array.from(hit.n)},contactFit:'cut',contactSide:'bottom'});
 assert.equal(r.ok,true,r.error);ship.parts.push(r.part);assert.ok(C.refreshPlacementGeometry(ship).ok);return {ship,part:ship.parts.find(p=>p.id===2)};
}
// The box as a mesh, with its faces cut into triangles and some of them written a second time (the same corners, the same way round, as the hull builder wrote them).
const tris=m=>{const f=[];for(const p of m.f)for(let i=1;i+1<p.length;i++)f.push([p[0],p[i],p[i+1]]);return {v:m.v.map(p=>p.slice()),f};};
const repeated=m=>{const t=tris(m);return {v:t.v,f:[...t.f,t.f[0].slice(),[t.f[1][1],t.f[1][2],t.f[1][0]]/* the same face, begun at another corner */,t.f[5].slice()]};};

test('a face written twice is one face: the mesh is closed and its volume is the solid\'s',()=>{
 const {part}=fixture(),clean=tris(C.structToMesh(part)),twice=repeated(C.structToMesh(part));assert.equal(twice.f.length,clean.f.length+3);
 assert.equal(C.meshTopology(twice.f).closed,false,'as written, its edges are used twice the same way');
 const a=C.normalizeStructMesh(clean),b=C.normalizeStructMesh(twice);assert.equal(a.closed,true);assert.equal(b.closed,true,'read: closed');assert.equal(b.mesh.f.length,a.mesh.f.length);
 assert.ok(b.issues.some(t=>/同じ面の重複 3 枚/.test(t)),'and it says what it dropped: '+b.issues.join(' / '));assert.ok(!a.issues.some(t=>/重複/.test(t)));
 // The same faces the other way round are not the same face (a sheet of no thickness): they are kept, and the mesh is not closed.
 const sheet={v:clean.v,f:[...clean.f,[clean.f[0][0],clean.f[0][2],clean.f[0][1]]]},c=C.normalizeStructMesh(sheet);assert.equal(c.mesh.f.length,clean.f.length+1,'a face the other way round stays');assert.equal(c.closed,false);
});

test('a mesh structure saved with repeated faces loads with its true volume, grounded, and without the old mark',()=>{
 const {ship,part}=fixture(),V=SIZE[0]*SIZE[1]*SIZE[2];near(C.partVolume(part),V,1e-6*V);
 const raw=structuredClone(C.serialize(ship)),rp=raw.parts.find(p=>p.id===2),m=repeated(C.structToMesh(part));
 rp.form='mesh';rp.mesh=structuredClone(m);Object.assign(rp.placement,{repairRequired:true,repairReason:'geometry-open'});Object.assign(rp.placement.requestedGeometry,{form:'mesh',mesh:structuredClone(m)});
 const L=C.deserialize(raw),q=L.parts.find(p=>p.id===2);
 assert.equal(q.mesh.f.length,m.f.length-3,'the repeated faces are gone');assert.equal(q.placement.repairRequired,undefined,'the mark of the old judgment is dropped (was kept: geometry-open)');assert.equal(q.placement.repairReason,undefined);
 near(C.partVolume(q),V,1e-6*V);const S=C.computeStats(L);assert.ok(!S.warnings.some(w=>w.code==='ungrounded'),'grounded');assert.ok(!S.warnings.some(w=>w.code==='mesh-open'),'no open-mesh warning');
 // Saved again and loaded again: nothing comes back.
 const again=C.deserialize(JSON.parse(JSON.stringify(C.serialize(L)))),q2=again.parts.find(p=>p.id===2);assert.equal(q2.mesh.f.length,q.mesh.f.length);assert.equal(q2.placement.repairRequired,undefined);
 assert.equal(JSON.parse(JSON.stringify(C.serialize(L))).parts.find(p=>p.id===2).placement.requestedGeometry.mesh.f.length,q.mesh.f.length,'the saved request holds the clean mesh');
});

test('a requested solid that really is open keeps its mark, repeated faces or not',()=>{
 const {ship,part}=fixture(),raw=structuredClone(C.serialize(ship)),rp=raw.parts.find(p=>p.id===2),m=repeated(C.structToMesh(part));m.f.splice(7,1)/* one face of the box is missing (not one of those written twice) */;
 rp.form='mesh';rp.mesh=structuredClone(m);Object.assign(rp.placement,{repairRequired:true,repairReason:'geometry-open'});Object.assign(rp.placement.requestedGeometry,{form:'mesh',mesh:structuredClone(m)});
 const L=C.deserialize(raw),q=L.parts.find(p=>p.id===2);assert.equal(q.placement.repairRequired,true);assert.equal(q.placement.repairReason,'geometry-open');
 assert.ok(C.computeStats(L).warnings.some(w=>w.code==='mesh-open'&&w.partId===2),'and the open-mesh warning stands');
});

test('a mesh whose faces meet at a corner on another face\'s edge is not warned as open (the placement\'s own check passes it)',()=>{
 // One side of the box is split in two along its long edge by a corner in the middle of that edge; the faces round it do not know the corner.
 const {ship,part}=fixture(),raw=structuredClone(C.serialize(ship)),rp=raw.parts.find(p=>p.id===2),t=tris(C.structToMesh(part));
 const fi=0,[a,b,c]=t.f[fi],mid=t.v[a].map((x,i)=>(x+t.v[b][i])/2),mi=t.v.length;t.v.push(mid);t.f.splice(fi,1,[a,mi,c],[mi,b,c]);
 assert.equal(C.meshTopology(t.f).closed,false,'by its numbers the edge a–b has no partner');
 rp.form='mesh';rp.mesh=structuredClone(t);Object.assign(rp.placement.requestedGeometry,{form:'mesh',mesh:structuredClone(t)});
 const L=C.deserialize(raw),S=C.computeStats(L),V=SIZE[0]*SIZE[1]*SIZE[2];assert.ok(!S.warnings.some(w=>w.code==='mesh-open'),'no warning: '+JSON.stringify(S.warnings.filter(w=>w.code==='mesh-open')));
 near(C.partVolume(L.parts.find(p=>p.id===2)),V,1e-6*V);assert.ok(!S.warnings.some(w=>w.code==='ungrounded'));
});

// Regression review 2026-12-10: the request of a structure with no mark kept its repeats (it was cleaned only while a mark was being judged).
test('the saved request of an unmarked mesh structure loses its repeated faces too',()=>{
 const {ship,part}=fixture(),raw=structuredClone(C.serialize(ship)),rp=raw.parts.find(p=>p.id===2),clean=tris(C.structToMesh(part)),m=repeated(C.structToMesh(part));
 rp.form='mesh';rp.mesh=structuredClone(clean);Object.assign(rp.placement.requestedGeometry,{form:'mesh',mesh:structuredClone(m)});assert.equal(rp.placement.repairRequired,undefined);
 const L=C.deserialize(raw),q=L.parts.find(p=>p.id===2);assert.equal(q.placement.requestedGeometry.mesh.f.length,m.f.length-3);assert.equal(q.placement.repairRequired,undefined);
 assert.equal(JSON.parse(JSON.stringify(C.serialize(L))).parts.find(p=>p.id===2).placement.requestedGeometry.mesh.f.length,m.f.length-3,'and it is saved clean');
});

// Physics review 2026-12-10: a solar-cell mark that stood only on the copy of a face moves to the face that stays.
test('a solar-cell mark on the dropped copy of a face moves to the face that stays',()=>{
 const {part}=fixture(),clean=tris(C.structToMesh(part)),m=repeated(C.structToMesh(part)),n=clean.f.length;
 const a=C.normalizeStructMesh({...m,cellFaces:[n,3]}).mesh;assert.deepEqual(Array.from(a.cellFaces),[0,3],'the copy of face 0 carried the mark');
 const b=C.normalizeStructMesh({...m,cellFaces:[0,n]}).mesh;assert.deepEqual(Array.from(b.cellFaces),[0],'marked on both: one mark');
 const c=C.normalizeStructMesh({...m,cellFaces:[2]}).mesh;assert.deepEqual(Array.from(c.cellFaces),[2],'marks elsewhere do not move');
});

// Extra review 2026-12-10 (save format): a surface record's id ends in a token made from its host's faces. Dropping the repeated faces changes the token,
// so armour set on a face of such a mesh was read as lost though nothing was edited.
test('armour set on a face of a mesh saved with repeated faces is still on that face after loading',()=>{
 const {ship,part}=fixture(),m=repeated(C.structToMesh(part));part.form='mesh';part.mesh=m;/* in memory as an older build held it: with its repeats */ship._cache=null;
 const top=C.surfacePatches(ship).find(p=>p.host==='p2'&&p.face==='top');assert.ok(top,'the mesh has a top face');assert.equal(C.setSurfaceConfig(ship,top.id,{armor:{thickness:3}}).ok,true);
 const raw=JSON.parse(JSON.stringify(C.serialize(ship)));assert.equal(raw.parts.find(p=>p.id===2).mesh.f.length,m.f.length,'saved with its repeats');assert.ok(raw.surfaces.patches.some(p=>p.id===top.id));
 const L=C.deserialize(raw),S=C.computeStats(L);assert.equal(L.parts.find(p=>p.id===2).mesh.f.length,m.f.length-3);
 assert.ok(!S.warnings.some(w=>w.code==='surface-orphan'),'no face is reported lost: '+JSON.stringify(S.warnings.filter(w=>w.code==='surface-orphan')));
 const now=C.surfacePatches(L).find(p=>p.host==='p2'&&p.face==='top');assert.notEqual(now.id,top.id,'the id follows the new faces');assert.equal(now.config.armor.thickness,3,'and the armour is on it');assert.equal(now.config.authored,true);
 // Loaded a second time: nothing moves.
 const again=C.deserialize(JSON.parse(JSON.stringify(C.serialize(L))));assert.equal(C.surfacePatches(again).find(p=>p.host==='p2'&&p.face==='top').id,now.id);assert.equal(JSON.stringify(C.serialize(again)),JSON.stringify(C.serialize(L)),'saving and loading again changes nothing');
});

// Extra review 2026-12-10: the cases the first tests did not build.
test('a face written three times, a four-cornered face written twice and a face that is the same only after its corners are welded are each one face',()=>{
 const {part}=fixture(),quad=C.structToMesh(part),clean=tris(quad),n=C.normalizeStructMesh(clean).mesh.f.length;
 const thrice={v:clean.v,f:[...clean.f,clean.f[2].slice(),clean.f[2].slice()]},a=C.normalizeStructMesh(thrice);assert.equal(a.mesh.f.length,n);assert.equal(a.closed,true);assert.ok(a.issues.some(t=>/同じ面の重複 2 枚/.test(t)));
 const q0=quad.f.find(f=>f.length===4);assert.ok(q0,'the box has four-cornered faces');const twice={v:quad.v.map(p=>p.slice()),f:[...quad.f,[q0[2],q0[3],q0[0],q0[1]]]},b=C.normalizeStructMesh(twice);assert.equal(b.mesh.f.length,quad.f.length);assert.equal(b.closed,true);
 // The copy uses corners of its own that stand where the first face's do: one face after welding.
 const f0=clean.f[0],base=clean.v.length,welded={v:[...clean.v,...f0.map(i=>clean.v[i].slice())],f:[...clean.f,[base,base+1,base+2]]},c=C.normalizeStructMesh(welded);assert.equal(c.mesh.f.length,n);assert.equal(c.mesh.v.length,C.normalizeStructMesh(clean).mesh.v.length);assert.equal(c.closed,true);
 // Read a second time, nothing changes.
 for(const r of [a,b,c])assert.equal(JSON.stringify(C.normalizeStructMesh(r.mesh).mesh),JSON.stringify(r.mesh));
});
test('the other form of the old mark (validationFailed) is dropped the same way',()=>{
 const {ship,part}=fixture(),raw=structuredClone(C.serialize(ship)),rp=raw.parts.find(p=>p.id===2),m=repeated(C.structToMesh(part));
 rp.form='mesh';rp.mesh=structuredClone(m);Object.assign(rp.placement,{validationFailed:true,repairReason:'geometry-open'});Object.assign(rp.placement.requestedGeometry,{form:'mesh',mesh:structuredClone(m)});
 const q=C.deserialize(raw).parts.find(p=>p.id===2);assert.equal(q.placement.validationFailed,undefined);assert.equal(q.placement.repairReason,undefined);assert.equal(q.mesh.f.length,m.f.length-3);
});
