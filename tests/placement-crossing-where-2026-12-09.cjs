'use strict';
/* 2026-12-09 #96 (user, of a hypermatter tank refused with「配置先の外面をまたいでいます（配置先 船内）」:「どこで干渉判定されてる？バグ？」): the tank passed
   through a wedge a few centimetres wide between two structures of the starboard side (the port twin had none), and the notice did not say where.
   A refused body now tells the place and the structures whose surfaces it passes through. */
const test=require('node:test'),assert=require('node:assert/strict'),path=require('path');
const root=path.resolve(process.env.KS_TEST_ROOT||path.join(__dirname,'..')),{C}=require(path.join(root,'scripts/update-ship-examples.cjs')).loadRuntime(root);
// a box structure's size is [length x, width z, height y]
const box=(id,c,s,label)=>({id,k:'struct',form:'box',yaw:0,pitch:0,roll:0,c,s,label});
const ship=parts=>{const s=C.newShip({L:400,W:200,H:200,assembly:true},'Where');s.parts=parts;s.fits=[];s.hatches=[];s.nextId=50;return s;};

test('a body through a thin gap between two structures is refused with the place and both structures',()=>{
 // two blocks side by side along z with a 6 cm gap at z = 20.00 .. 20.06
 const s=ship([box(1,[0,0,0],[100,40,40],'内側の塊'),box(2,[0,0,35.06],[100,30,40],'外側の塊')]);
 const r=C.solvePlacement(s,{id:9,k:'gen',c:[0,0,12],d:20},{mode:'direct'});
 assert.equal(r.ok,false);assert.equal(r.code,'fixed-outside');assert.equal(r.detail.reason,'host-boundary');
 assert.ok(Math.abs(r.detail.at[2]-20.03)<.2,'the place is in the gap: '+r.detail.at);assert.ok(Math.abs(r.detail.at[0])<10&&Math.abs(r.detail.at[1])<10,String(r.detail.at));
 assert.deepEqual([...r.detail.nearIds].sort(),[1,2]);assert.match(r.error,/位置 x 0・y 0・z 20 付近：.*内側の塊 #1.*の境目/);assert.match(r.error,/外側の塊 #2/);
});
test('with the blocks touching, the same body is accepted',()=>{
 const s=ship([box(1,[0,0,0],[100,40,40],'内側の塊'),box(2,[0,0,35],[100,30,40],'外側の塊')]);
 const r=C.solvePlacement(s,{id:9,k:'gen',c:[0,0,12],d:20},{mode:'direct'});assert.equal(r.ok,true,r.error);
});
test('a body through the outside of one structure names that structure and its outer surface',()=>{
 const s=ship([box(1,[0,0,0],[100,40,40],'塊')]);
 const r=C.solvePlacement(s,{id:9,k:'gen',c:[0,0,12],d:20},{mode:'direct'});
 assert.equal(r.ok,false);assert.equal(r.detail.reason,'host-boundary');assert.deepEqual([...r.detail.nearIds],[1]);assert.match(r.error,/z 20 付近：塊 #1 の外面/);
});
test('a refusal for another reason carries no place',()=>{
 const s=ship([box(1,[0,0,0],[100,40,40],'塊')]);
 const r=C.solvePlacement(s,{id:9,k:'gen',c:[0,0,60],d:20},{mode:'direct'});assert.equal(r.ok,false);assert.notEqual(r.detail?.reason,'host-boundary');assert.equal(r.detail?.at,undefined);assert.doesNotMatch(r.error||'',/付近/);
});
/* Review (regression, 2026-12-09): the place is wording only. It is worked out once, for the answer that is returned, and what the solver
   hands out is plain data (no private field, so it can be posted to the Worker). */
test('the answer carries no private field and survives a structured clone',()=>{
 const s=ship([box(1,[0,0,0],[100,40,40],'内側の塊'),box(2,[0,0,35.06],[100,30,40],'外側の塊')]);
 const r=C.solvePlacement(s,{id:9,k:'gen',c:[0,0,12],d:20},{mode:'direct'});
 assert.equal('_crossing' in r,false);assert.equal(JSON.stringify(structuredClone(r)),JSON.stringify(r)); // (the objects come from the runtime's own context, so compare as text)
 assert.deepEqual(Object.keys(r.detail).sort(),['at','centerInside','hostBoundaryCrossing','hostId','nearIds','partIds','reason','retained']);
});
test('a body refused in one structure but held by the two together is accepted without a place',()=>{
 // touching blocks: the body crosses each block's own surface (refused there) and lies inside their union
 const s=ship([box(1,[0,0,0],[100,40,40],'内側の塊'),box(2,[0,0,35],[100,30,40],'外側の塊')]);
 const r=C.solvePlacement(s,{id:9,k:'gen',c:[0,0,12],d:20},{mode:'direct'});assert.equal(r.ok,true);assert.equal(r.detail,undefined);assert.equal('_crossing' in r,false);
});
test('more than three structures at the place: the three smallest are named and the rest are counted',()=>{
 // five thin plates 2 cm apart across the body
 const plates=[0,1,2,3,4].map(i=>box(i+1,[0,0,-8+i*4.02],[100+i,4,40],'板'+(i+1)));
 const r=C.solvePlacement(ship(plates),{id:9,k:'gen',c:[0,0,0],d:20},{mode:'direct'});
 assert.equal(r.ok,false);assert.equal(r.detail.reason,'host-boundary');assert.equal(r.detail.nearIds.length,3);assert.match(r.error,/ほか\d件 の境目）$/);
});
