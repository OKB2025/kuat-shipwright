'use strict';
// E-2 (judgment audit 2026-12-04, fixed 2026-12-05): a room or fitting with no placement record (a design older than the placement
// records) was taken as touching a structure when their padded bounding boxes overlapped, so a room beside the corner of a round
// structure's box, clear of its shape, counted as mounted. It now touches where its shape does, as two structures already did.
const path=require('node:path'),assert=require('node:assert/strict'),{test}=require('node:test');
const root=path.resolve(process.env.KS_TEST_ROOT||path.join(__dirname,'..')),{C}=require(path.join(root,'scripts/update-ship-examples.cjs')).loadRuntime(root);
function ship(...rooms){const s=C.newShip({assembly:true,L:600,W:300,H:200},'Unrecorded contact');s.parts=[{id:1,k:'struct',form:'ellipsoid',c:[240,0,0],s:[200,200,200]},...rooms];s.fits=[];s.detail=0;return s;}
test('a room at the corner of a round structure\'s box, clear of its shape, is loose',()=>{
 const corner={id:2,k:'hangar',d:20,c:[335,95,95]},s=ship(corner),S={warnings:[]};
 const A=C.partAABB(s.parts[0]),B=C.partAABB(corner);assert.ok(B[0]<A[3]&&B[1]<A[4]&&B[2]<A[5],'the boxes overlap');
 assert.ok(Math.hypot(85,85,85)>100,'the room\'s nearest corner is 147 m from the centre of the 100 m sphere');
 C.groundingStats(s,S);assert.deepEqual(JSON.parse(JSON.stringify(S.ungrounded.parts)),[2]);
});
test('a room that meets the structure\'s shape is mounted',()=>{
 const touching={id:3,k:'hangar',d:20,c:[345,0,0]},s=ship(touching),S={warnings:[]};
 C.groundingStats(s,S);assert.deepEqual(JSON.parse(JSON.stringify(S.ungrounded.parts)),[]);
});
// 2026-12-05 (E-2, the all-examples comparison): the contact samples sit `tol` off a part's faces (1.5 m at the least), so on a part much
// smaller than that the samples are far from it, and a part it sinks into was not seen. The TIE Avenger's 2.5 cm markings, sunk into slanted
// wing panels, were found loose once the padded boxes no longer stood for their contact. Where the smaller of two parts is thinner than 2 tol
// and their bare boxes come within tol/4, its own face samples are also tried (as they are, and stepped off by tol/4, tol/16 and tol/64).
// Before that, this test fails.
test('a 2.5 cm marking sunk 5 mm into a slanted panel of a small craft is mounted; lifted 2.5 m off, it is loose',()=>{
 const n=[0,0.5623,-0.8269],k=Math.hypot(...n),N=n.map(x=>x/k),wc=[0,2.2,-1.2];
 const craft=lift=>{const s=C.newShip({assembly:true,L:2.2,W:2.6,H:2.6},'Thin marking'),off=0.05+0.0125-0.005+lift;
  s.parts=[{id:1,k:'struct',form:'outline',c:wc,s:[1.2,3,0.1],outline:[[-.5,-.5],[.5,-.5],[.5,.5],[-.5,.5]],surfaceNormal:N},
   {id:2,k:'struct',form:'outline',c:[0.1,wc[1]+N[1]*off,wc[2]+N[2]*off],s:[0.23,0.12,0.025],outline:[[-0.47,-0.5],[0.5,0.2],[0.47,0.5],[-0.5,-0.2]],surfaceNormal:N}];
  s.fits=[];s.detail=0;const S={warnings:[]};C.groundingStats(s,S);return JSON.parse(JSON.stringify(S.ungrounded.parts));};
 assert.ok(C.surfSamples({k:'struct',form:'outline',c:[0.1,wc[1]+N[1]*0.0575,wc[2]+N[2]*0.0575],s:[0.23,0.12,0.025],outline:[[-0.47,-0.5],[0.5,0.2],[0.47,0.5],[-0.5,-0.2]],surfaceNormal:N},0).length>0);
 assert.deepEqual(craft(0),[],'sunk into the panel: mounted');
 assert.deepEqual(craft(2.5),[2],'2.5 m off the panel, beyond the 1.5 m tolerance: loose');
});
