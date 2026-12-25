// 2026-12-04 judgments (docs/judgment-audit-2026-12-04.md), user answers of 2026-12-04:
//  - Q-13「計算し直す」(E-7): a model sensor's volume (so its mass and price) is its model's, the union of the mesh's closed shells, and a place
//    inside any shell is inside it (one crossing count over all the shells read the places where two shells overlap as outside).
//  - Q-14「外に出てる部分だけ」: a sensor counts towards fire control by the part of its volume outside the hull (V × (1 − inside)).
//  - Q-11「砲列は自動攻撃に限定」: a trench row fires by eye only; it takes none of the fire-control count.
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),zlib=require('node:zlib'),assert=require('node:assert/strict'),{test}=require('node:test');
const root=path.resolve(process.env.KS_TEST_ROOT||path.join(__dirname,'..')),context=vm.createContext({console:{log(){},warn(){},error(){}}});
for(const file of ['data/reference.js','data/imperial2.js','data/fleet.js','js/core.js'])vm.runInContext(fs.readFileSync(path.join(root,file),'utf8'),context,{filename:file});
const C=vm.runInContext('Core',context),copy=x=>JSON.parse(JSON.stringify(x));
const stored=key=>C.deserialize(JSON.parse(zlib.gunzipSync(fs.readFileSync(path.join(root,'data/examples',key,'design.json.gz')))));
const ASSETS={isd_sensor_port:{shells:12,union:.3596},isd_tractor_i:{shells:61,union:.2032},isd_tractor_ii:{shells:65,union:.1855}};
// A struct part of the model at the origin in the asset's own units (s = 1): its shells in place (part._refShape.shells, filled by the first inside test).
function unitPart(id){const p={k:'struct',form:'reference',skinAsset:id,meshCollider:true,c:[0,0,0],s:[1,1,1],yaw:0};C.inStruct(p,[0,0,0]);return p;}
function signedVolume(T){let v6=0;for(let o=0;o<T.length;o+=9){const a=[T[o],T[o+1],T[o+2]],b=[T[o+3],T[o+4],T[o+5]],c=[T[o+6],T[o+7],T[o+8]];v6+=a[0]*(b[1]*c[2]-b[2]*c[1])-a[1]*(b[0]*c[2]-b[2]*c[0])+a[2]*(b[0]*c[1]-b[1]*c[0]);}return v6/6;}
// the crossings of the line through q along +x beyond q with the triangles T
function crossings(T,q){let n=0;for(let o=0;o<T.length;o+=9){const P=[0,3,6].map(k=>[T[o+k],T[o+k+1],T[o+k+2]]),u=[];for(let i=0;i<3;i++){const A=P[(i+1)%3],B=P[(i+2)%3];u.push((A[1]-q[1])*(B[2]-q[2])-(A[2]-q[2])*(B[1]-q[1]));}
 if(!(u.every(x=>x>=0)||u.every(x=>x<=0)))continue;const s=u[0]+u[1]+u[2];if(!s)continue;const x=(u[0]*P[0][0]+u[1]*P[1][0]+u[2]*P[2][0])/s;if(x>q[0])n++;}return n;}

test('E-7: a model sensor\'s mesh splits into its closed shells; the union volume lies between the largest shell and their sum',()=>{
 for(const [id,want] of Object.entries(ASSETS)){assert.equal(C.referenceShells(id).length,want.shells,id);
  const p=unitPart(id),vols=p._refShape.shells.map(h=>signedVolume(h.tris)),U=C.referenceUnionVolume(id),sum=vols.reduce((a,b)=>a+b,0);assert.equal(vols.length,want.shells);assert.ok(vols.every(v=>v>0),`${id}: every shell closed outward`);
  assert.ok(U>=Math.max(...vols)-1e-6&&U<=sum+1e-6,`${id}: ${U} within [${Math.max(...vols)}, ${sum}]`);assert.ok(Math.abs(U-want.union)<want.union*.01,`${id}: ${U} near ${want.union}`);
  assert.equal(C.referenceUnionVolume(id),U,'memoized');}
 {const a=C.referenceUnionVolume('isd_sensor_port'),z=C.referenceUnionVolume('isd_sensor_stbd');assert.ok(Math.abs(z-a)<a*.005,`the two ISD-72x are mirror images (the grid of lines falls differently on each): ${a} ${z}`);}
});

test('E-7: a place inside two overlapping shells is inside the part (one crossing count over the whole mesh read it as outside)',()=>{
 const p=unitPart('isd_tractor_i'),shells=p._refShape.shells,all=p._refShape.tris;assert.deepEqual(copy(Array.from(p._refShape.bounds,v=>Math.round(v*1e6)/1e6)),[-.5,-.5,-.5,.5,.5,.5]);
 let found=0,checked=0;for(let i=0;i<24&&found<5;i++)for(let j=0;j<24&&found<5;j++)for(let k=0;k<24&&found<5;k++){const q=[(i+.5)/24-.5+1e-5,(j+.5)/24-.5+2e-5,(k+.5)/24-.5+3e-5];
  const holding=shells.filter(h=>crossings(h.tris,q)%2===1).length;if(holding<2)continue;checked++;assert.equal(C.inStruct(p,q),true,`inside ${holding} shells at ${q}`);if(crossings(all,q)%2===0)found++;}
 assert.ok(checked>0&&found>0,`places inside an even number of shells (read outside before): ${found} of ${checked}`);
});

test('E-7: a model sensor\'s volume is its union volume times its three sizes; a sensor without a model keeps its ellipsoid',()=>{
 const s=stored('imperial'),dome=s.parts.find(q=>q.k==='sensor'&&q.skinAsset==='isd_sensor_port'),tractor=s.parts.find(q=>q.k==='sensor'&&/^isd_tractor/.test(q.skinAsset||''));assert.ok(dome&&tractor);
 for(const q of [dome,tractor]){const a=C.sensorShape(q).s,V=C.partVolume(q);assert.ok(Math.abs(V-C.referenceUnionVolume(q.skinAsset)*a[0]*a[1]*a[2])<1e-6*V,q.skinAsset);assert.ok(V<Math.PI*a[0]*a[1]*a[2]/6,'less than the bounds\' ellipsoid');}
 const plain=s.parts.find(q=>q.k==='sensor'&&!q.skinAsset);if(plain){const V=C.partVolume(plain);assert.ok(V>0);}
});

/* 2026-12-25 expectation changed (user「主砲管制枠の機能を無くす」, docs/main-gun-choice-2026-12-25.md): the two tests of how a sensor's outside volume gave turrets to the count of directed guns went with the count
   (Core fireControlTurrets, sensorOutsideShare, FIRE_CONTROL.domeM3). What an outside sensor gives still is the ship's tracking slots (designTrackSlots). */
test('Q-14: the count of directed guns by sensors, rooms and devices is gone; an outside dome gives its tracking slots',()=>{
 for(const f of ['fireControlTurrets','fireControlSlotsNow','fireControlDirected','sensorOutsideShare','assignFireControl','gunLockSlotFree','isFireDirector'])assert.equal(C[f],undefined,f);
 for(const k of ['base','fcRoomM3','domeM3','sensorSlack'])assert.equal(C.FIRE_CONTROL[k],undefined,k);
 const s=stored('imperial');C.syncCompartments(s);const n=C.computeStats(s).trackSlots;assert.ok(n>0,'slots '+n);const bare=C.deserialize(copy(C.serialize(s)));bare.parts=bare.parts.filter(q=>q.k!=='sensor');assert.equal(C.computeStats(bare).trackSlots,0);
 // only what stands outside the hull counts: a dome sunk to a fire-control room's centre gives nothing
 const sunk=C.deserialize(copy(C.serialize(s))),d=sunk.parts.find(q=>q.k==='sensor'&&q.skinAsset==='isd_sensor_port'),room=sunk.parts.find(q=>q.k==='firecontrol');assert.ok(d&&room);d.c=room.c.slice();delete d.placement;assert.ok(C.computeStats(sunk).trackSlots<n,'a sunk dome takes its slots away');
});
test('Q-11: a trench row is never directed, however few its guns; it fires by eye; every other gun is directed',()=>{
 // 2026-12-25 expectation changed (user「主砲管制枠の機能を無くす」, docs/main-gun-choice-2026-12-25.md): old: the guns took a count of 5 (base 1, a device's 4) and the row none of it.
 const ship={parts:[],fits:[{id:1,k:'stl'},{id:2,k:'stl'},{id:3,k:'stl'},{id:4,k:'pd'}]};
 const mounts=[{id:1,gun:1,ion:0,volleyTT:5},{id:2,gun:1,ion:0,volleyTT:50,trenchAggregate:true,aggregateCount:2},{id:3,gun:1,ion:0,volleyTT:4},{id:4,gun:1,ion:0}],p={surface:{mounts}};
 C.markShipGuns(ship,p);assert.deepEqual(mounts.map(m=>m.controlled),[true,false,true,undefined],'the row is not directed, the point defence is not marked');
 const u={id:'u',p,pos:[0,0,0]},t={id:'t',pos:[3000,0,0]};assert.equal(C.mountDirected(u,mounts[1]),false);
 assert.equal(C.mountFireGate(u,t,mounts[1],3000),0,'past eye range: silent');assert.equal(C.mountFireGate(u,t,mounts[1],1500),1,'within 2 km: fires');assert.equal(C.mountFireGate({...u,gunLock:{target:'t',since:0,at:C.GUN_LOCK.acquireS}},t,mounts[0],3000),1,'a directed gun fires at range (with its lock held: 2026-12-06 gun control, docs/gun-control-lock-2026-12-06.md; this test first had no lock, an expectation change reviewed with the gun-control PR)');assert.equal(C.mountFireGate({...u,gunLock:{target:'t',since:0,at:C.GUN_LOCK.acquireS}},t,mounts[1],3000),0,'a lock does not lift eye range for the row');
});
