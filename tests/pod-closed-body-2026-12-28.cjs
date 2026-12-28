// 2026-12-28 A Mon Calamari gun pod (R24 55A-56F) is drawn from pieces whose inner faces were left out, so no solid could be made of it, and every gun on one and every body it met went the older, slow way
// (the MC70 has 26). Its pieces are closed again and joined (Core podPieces, podBodyTriangles): docs/mc70-2026-12-28.md. Run: node --test tests/pod-closed-body-2026-12-28.cjs
'use strict';
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict'),{test}=require('node:test');
const root=path.resolve(process.env.KS_TEST_ROOT||path.join(__dirname,'..')),read=f=>fs.readFileSync(path.join(root,f),'utf8'),MARK='surfaceCopyIdentity, surfaceCaptureConfig,',J=v=>JSON.parse(JSON.stringify(v));
function load(before=''){const cx=vm.createContext({console});if(before)vm.runInContext(before,cx);for(const f of ['data/reference.js','data/imperial2.js','data/fleet.js'])vm.runInContext(read(f),cx,{filename:f});
 const src=read('js/core.js');assert.equal(src.split(MARK).length,2);vm.runInContext(src.replace(MARK,MARK+' PODS:{podPieces,podBodyTriangles,podWhole,structTriangles,solidMesh,SOLID_NONE,meshVolume,structuralMaterial,referenceCollider},'),cx,{filename:'js/core.js'});return {C:vm.runInContext('Core',cx),cx,...vm.runInContext('Core.PODS',cx)};}
const K=load(),near=(a,b,e,why)=>assert.ok(Math.abs(a-b)<=e*Math.abs(b),`${why}: ${a} against ${b}`),KEYS=['55A','55B','55C','55D','55E','55F','56A','56B','56C','56D','56E','56F'];
const cut=(id,x,z=0)=>K.C.normalizeSolidCut({id,shape:'box',c:[x,45,z],s:[20,40,24],structures:true});
// A pod, sunk by so much into a plate 60 m high, with an 80TT ball turret in its nose.
function ship(k,key,sink,at=0){const {C}=k,H=60,s=C.newShip({L:240,W:160,H,assembly:true},'p');s.parts=[];s.fits=[];s.nextId=1;C.placePart(s,'struct',[120,0,0],[240,160,H],{form:'box'},false);const o=C.equipmentOptions('monCalPod'+key),q={id:s.nextId++,...o,c:[120+at,H/2+o.s[2]/2-sink,0],yaw:0,pitch:0,roll:0};s.parts.push(q);
 s.fits.push({id:s.nextId++,k:'monCal80',p:[q.c[0]+C.REFERENCE_ASSETS[o.skinAsset].gunMountM[0],H/2,0],a:2,ped:0,base:0,low:0,slope:0,n:[0,1,0],localMount:true,frameForward:[1,0,0],float:false});return {s,q};}
const left=(k,s,q)=>k.C.computeStats(s).info[q.id].materialVolume;

test('every pod\'s pieces close, and joined they hold the measured union of the source pieces, however the pod lies',()=>{
 for(const key of KEYS){const o=K.C.equipmentOptions('monCalPod'+key),p={id:1,...o,c:[100,5,7],yaw:30,pitch:10,roll:5},pieces=K.podPieces(K.referenceCollider(p));assert.equal(pieces.length,key[1]==='5'?36:24,key);
  const T=K.podBodyTriangles(p);assert.ok(T?.length,key);assert.notEqual(K.solidMesh(T),K.SOLID_NONE,key+' is a solid');near(K.meshVolume(T),K.C.partVolume(p),2e-3,key);
  const b=K.C.partAABB(p),e=1.5e-3*Math.max(...p.s)/* it is made plainer within a thousandth of the pod's length */;for(let i=0;i<T.length;i++)assert.ok(T[i]>=b[i%3]-e&&T[i]<=b[i%3+3]+e,key+' lies where the pod lies');
  const q={...p,s:p.s.map(x=>x*2)};delete q._refShape;near(K.meshVolume(K.podBodyTriangles(q)),8*K.C.partVolume(p),2e-3,key+' at twice the size');}
});
test('sunk 3 m in a plate a 55A keeps what its source pieces have above it; the house of the gun on it is told in full, inside and outside',()=>{
 {const {s,q}=ship(K,'55A',3);near(left(K,s,q),4826.7,.005,'against the source pieces (4.1 % over until 2026-12-28)');}
 for(const key of ['55A','55B','56D']){const {s,q}=ship(K,key,0),S=K.C.computeStats(s);near(S.info[q.id].materialVolume,K.C.partVolume(q),5e-4,key+' standing on the plate');assert.ok(S.turretIntrusionVolume>0);near(S.chargingExternalVolume+S.turretIntrusionVolume,S.chargingHousingVolume,1e-3,key);}
});
test('a solid cut through the pod alone, put in, moved and taken out on one ship, and after saving: always the figures of a ship made so',()=>{
 const fresh=cuts=>{const {s,q}=ship(K,'55B',3);if(cuts)s.solidCuts=cuts;return left(K,s,q);},{s,q}=ship(K,'55B',3),whole=left(K,s,q),want={a:fresh([cut(70,120)]),b:fresh([cut(70,140)])};
 near(whole,fresh(null),1e-9,'whole');assert.ok(want.a<whole*.95&&want.b<whole*.95&&Math.abs(want.a-want.b)>whole*1e-3,`${whole} ${want.a} ${want.b}`);
 s.solidCuts=[cut(70,120)];near(left(K,s,q),want.a,1e-6,'put in');{const t=K.C.deserialize(vm.runInContext('('+JSON.stringify(K.C.serialize(s))+')',K.cx));K.C.remount(t,{keepFitPose:true});near(left(K,t,t.parts[1]),want.a,1e-6,'saved with it');delete t.solidCuts;t.solidCuts=[];near(left(K,t,t.parts[1]),whole,1e-6,'opened, and the cut taken out');}
 s.solidCuts=[cut(70,140)];near(left(K,s,q),want.b,1e-6,'moved');s.solidCuts=[];near(left(K,s,q),whole,1e-6,'taken out');assert.ok(K.podWhole(q,K.structTriangles(q)));
 // a cut that does not reach the pod leaves it whole
 s.solidCuts=[K.C.normalizeSolidCut({id:71,shape:'box',c:[10,20,60],s:[10,10,10],structures:true})];near(left(K,s,q),whole,1e-6,'a cut elsewhere');assert.ok(K.podWhole(q,K.structTriangles(q)));
});
test('what was recorded with the library serves where there is none; there the pod goes the older way and nothing is recorded',()=>{
 const {s,q}=ship(K,'55A',3),v=left(K,s,q),state=J(K.C.serialize(s)),old=load('delete globalThis.WebAssembly;'),open=d=>{const t=old.C.deserialize(vm.runInContext('('+JSON.stringify(d)+')',old.cx));old.C.remount(t,{keepFitPose:true});return t;};assert.ok(state.structuralMaterial?.steps.length);
 const warn=console.warn;console.warn=()=>{};try{const t=open(state);assert.ok(old.structuralMaterial(t).fromRecord,'the record is used');near(left(old,t,t.parts[1]),v,1e-9,'the same');
 const d={...state};delete d.structuralMaterial;const u=open(d);near(left(old,u,u.parts[1]),v,.06,'the older way');assert.equal(old.C.serialize(u).structuralMaterial,undefined);}finally{console.warn=warn;}
});
test('figures the game kept of a design with pods are not used again: its mark in the key of the kept figures',()=>{
 assert.match(read('js/engine.js'),/djson\.includes\('"moncal_pod_'\) \? '#p1' : ''/);
});
