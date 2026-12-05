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
