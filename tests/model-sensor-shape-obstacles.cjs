'use strict';
// E-6 (judgment audit 2026-12-04, fixed 2026-12-05): a sensor drawn from a reference model (ISD-72x, the tractor-beam controls) takes the
// room of its model's triangles in the guns' arcs (obstacles), the placing of hangars and packed rooms (fillHangars, packingObstacleHits)
// and the drive's routes (physicalEngineDriveNetwork). These used a sphere of p.d, the model's longest side: 99.6 m across around the
// tractor-beam control I, which is 18.3 m thick.
const fs=require('node:fs'),path=require('node:path'),zlib=require('node:zlib'),assert=require('node:assert/strict'),{test}=require('node:test');
const root=path.resolve(process.env.KS_TEST_ROOT||path.join(__dirname,'..')),{C}=require(path.join(root,'scripts/update-ship-examples.cjs')).loadRuntime(root);
const ship=C.deserialize(JSON.parse(zlib.gunzipSync(fs.readFileSync(path.join(root,'data/examples/imperial/design.json.gz')))));
const tractor=ship.parts.find(p=>p.skinAsset==='isd_tractor_i'),box=(c,h)=>[c[0]-h,c[1]-h,c[2]-h,c[0]+h,c[1]+h,c[2]+h];
const oldSphereHitsBox=(p,b)=>{const q=p.c.map((x,i)=>Math.min(Math.max(x,b[i]),b[i+3]));return Math.hypot(...q.map((v,i)=>v-p.c[i]))<p.d/2+.001;};
test('the tractor-beam control I is the thin model, not a sphere of its longest side',()=>{
 assert.ok(tractor&&C.modelSensorPart(tractor),'the ISD I example carries the tractor-beam control as a model sensor');
 const A=C.partAABB(tractor),thin=[0,1,2].map(i=>A[i+3]-A[i]);assert.ok(Math.min(...thin)<20&&tractor.d>95,'18 m thick, '+tractor.d.toFixed(1)+' m long: '+thin.map(v=>v.toFixed(1)).join(' x '));
 // A 10 m box 25 m off the model's thin face: well inside the old 99.6 m sphere, clear of the model.
 const off=box([A[3]+15,tractor.c[1],tractor.c[2]],5);
 assert.equal(oldSphereHitsBox(tractor,off),true,'the old sphere took it');assert.equal(C.modelSensorHitsBox(tractor,off),false,'the model does not');
 // A box that straddles a point of the model's surface meets it; a box over the whole model meets it.
 const h=C.rayPart([A[0]-50,tractor.c[1],tractor.c[2]],[1,0,0],tractor);assert.ok(h,'a ray along the thin axis meets the model');
 assert.equal(C.modelSensorHitsBox(tractor,box(h.p,.5)),true,'a box on the surface');assert.equal(C.modelSensorHitsBox(tractor,A.map((v,i)=>v+(i<3?-1:1))),true,'a box over the model');
 // A tiny box wholly inside the model, touching no face, meets it too.
 let inside=null;for(let i=1;i<12&&!inside;i++)for(let j=1;j<12&&!inside;j++)for(let k=1;k<12&&!inside;k++){const q=[A[0]+(A[3]-A[0])*i/12,A[1]+(A[4]-A[1])*j/12,A[2]+(A[5]-A[2])*k/12];if(C.inPart(tractor,q))inside=q;}
 assert.ok(inside,'a point inside the model');assert.equal(C.modelSensorHitsBox(tractor,box(inside,1e-4)),true,'a box inside the model');
});
test('a drive route passing the model is judged against its faces',()=>{
 const A=C.partAABB(tractor),x=A[3]+15,a=[x,tractor.c[1],tractor.c[2]-80],b=[x,tractor.c[1],tractor.c[2]+80];
 assert.ok(Math.hypot(x-tractor.c[0])<tractor.d/2,'the route passes inside the old sphere');
 assert.equal(C.modelSensorHitsSegment(tractor,a,b,2),false,'a 2 m route 15 m off the thin face is clear of the model');
 // The model's face nearest along the thin axis at the route's middle: a route wide enough to reach it meets the model.
 const h=C.rayPart([x,tractor.c[1],tractor.c[2]],[-1,0,0],tractor),gap=x-h.p[0];assert.ok(gap>=15,'the face is '+gap.toFixed(1)+' m off');
 assert.equal(C.modelSensorHitsSegment(tractor,a,b,gap+.5),true,'a route of radius '+(gap+.5).toFixed(1)+' m reaches the face');
 assert.equal(C.modelSensorHitsSegment(tractor,[A[0]-30,tractor.c[1],tractor.c[2]],[A[3]+30,tractor.c[1],tractor.c[2]],1),true,'a route through the model');
});
test('the sources: arcs, hangars, packing and routes ask the model',()=>{
 const src=fs.readFileSync(path.join(root,'js/core.js'),'utf8');
 assert.ok(/else if \(modelSensorPart\(pt\)\) out\.push\(\{part: pt, b: partAABB\(pt\)\}\)/.test(src),'gun-arc obstacles');
 assert.ok(/if\(modelSensorPart\(pt\)\)\{if\(modelSensorHitsBox\(pt,bb\)\)return false;continue;\}/.test(src),'hangars');
 assert.ok(/if\(modelSensorPart\(p\)\)return modelSensorHitsBox\(p,b\)/.test(src),'packed rooms');
 assert.ok(/if\(modelSensorPart\(p\)\)return modelSensorHitsSegment\(p,A,B,r\)/.test(src),'drive routes');
});
