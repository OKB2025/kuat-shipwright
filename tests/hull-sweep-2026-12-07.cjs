'use strict';
// 2026-12-07 #64 (physics review of normal-space motion stage 2, note 7): at a few km/s a ship moves further in one step than its hull is
// long, and the overlap test at the step's end missed two hulls that crossed during it. Core.hullCollide with prev (each ship's position
// and velocity at the step's start) and dt follows such pairs along the step (HULL_SWEEP) and answers the first contact.
const path=require('node:path'),assert=require('node:assert/strict'),{test}=require('node:test');
const {C}=require('../scripts/update-ship-examples.cjs').loadRuntime(process.env.KS_TEST_ROOT||path.resolve(__dirname,'..'));
const ship=(id,pos,v)=>({id,pos,yaw:0,velocity:v,p:{len:300,height:60,width:100},info:{mass:1e8}});
// two 300 m hulls closing at 3 km/s each, 1 s step: they start 4 km apart nose to nose and end 2 km apart the other way round
function crossed(){const dt=1,a=ship('a',[-2000,0,0],[3000,0,0]),z=ship('z',[2000,0,0],[-3000,0,0]),prev=new Map([[a.id,{pos:a.pos.slice(),velocity:a.velocity.slice()}],[z.id,{pos:z.pos.slice(),velocity:z.velocity.slice()}]]);
 for(const u of [a,z])u.pos=u.pos.map((x,i)=>x+u.velocity[i]*dt);return {a,z,prev,dt};}
test('without prev, hulls that crossed during the step are missed (the overlap test alone)',()=>{
 const {a,z}=crossed();assert.equal(C.hullCollide([a,z]).length,0);
});
test('with prev and dt, the crossing is found, both are put back where they met and the closing speed is taken',()=>{
 const {a,z,prev,dt}=crossed(),out=C.hullCollide([a,z],{prev:u=>prev.get(u.id),dt});
 assert.equal(out.length,1);assert.equal(out[0].swept,true);assert.ok(Math.abs(out[0].vn-6000)<1e-6,'closing speed '+out[0].vn);
 assert.ok(a.pos[0]<z.pos[0],'a is still on its own side: '+a.pos[0]+' '+z.pos[0]);assert.ok(z.pos[0]-a.pos[0]<=300+1e-6&&z.pos[0]-a.pos[0]>=300-1e-6-300*C.HULL_SWEEP.piece,'they touch: '+(z.pos[0]-a.pos[0]));
 assert.ok(a.velocity[0]<3000&&z.velocity[0]>-3000,'the blow took their closing speed');
});
test('a pass wide of each other is not a contact, and slow ships are left to the overlap test',()=>{
 const {a,z,prev,dt}=crossed();z.pos[2]+=500;prev.get('z').pos[2]+=500;assert.equal(C.hullCollide([a,z],{prev:u=>prev.get(u.id),dt}).length,0,'500 m abeam');
 const b=ship('b',[0,0,0],[1,0,0]),c=ship('c',[1000,0,0],[0,0,0]);assert.equal(C.hullSweepHits([b,c],{prev:u=>({pos:u.pos.map((x,i)=>x-u.velocity[i]),velocity:u.velocity}),dt:1}).length,0);
});
test('a ship whose move is far beyond its speed (a jump, a placement) is not followed',()=>{
 const a=ship('a',[2000,0,0],[10,0,0]),z=ship('z',[0,0,0],[0,0,0]);assert.equal(C.hullSweepHits([a,z],{prev:u=>u===a?{pos:[-2000,0,0],velocity:[10,0,0]}:{pos:u.pos,velocity:u.velocity},dt:1}).length,0);
});
