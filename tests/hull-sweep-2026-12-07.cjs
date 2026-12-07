'use strict';
// 2026-12-07 #64 (physics review of normal-space motion stage 2, note 7): at a few km/s a ship moves further in one step than its hull is
// long, and the overlap test at the step's end missed two hulls that crossed during it. Core.hullCollide with prev (each ship's position
// and velocity at the step's start) and dt solves such pairs along the step (the time the boxes start to overlap, hullSweepEntry) and
// answers the first contact there. Physics review 2026-12-07 (FAIL of the sampled first version): pairs still overlapping at the step's
// end, the sample cap's up normal, a pair overlapping at the start, the flown ship's own move and the ram's turn out — tests 5 to 9.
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
 assert.ok(a.pos[0]<z.pos[0],'a is still on its own side: '+a.pos[0]+' '+z.pos[0]);assert.ok(Math.abs(z.pos[0]-a.pos[0]-300)<1e-6,'they touch, nose to nose: '+(z.pos[0]-a.pos[0]));assert.ok(Math.abs(out[0].n[0]-1)<1e-9,'normal along the run');
 assert.ok(a.velocity[0]<3000&&z.velocity[0]>-3000,'the blow took their closing speed');
});
test('a pass wide of each other is not a contact, and slow ships are left to the overlap test',()=>{
 const {a,z,prev,dt}=crossed();z.pos[2]+=500;prev.get('z').pos[2]+=500;assert.equal(C.hullCollide([a,z],{prev:u=>prev.get(u.id),dt}).length,0,'500 m abeam');
 const b=ship('b',[0,0,0],[1,0,0]),c=ship('c',[1000,0,0],[0,0,0]);assert.equal(C.hullSweepHits([b,c],{prev:u=>({pos:u.pos.map((x,i)=>x-u.velocity[i]),velocity:u.velocity}),dt:1}).length,0);
});
test('a ship whose move is far beyond its speed (a jump, a placement) is not followed',()=>{
 const a=ship('a',[2000,0,0],[10,0,0]),z=ship('z',[0,0,0],[0,0,0]);assert.equal(C.hullSweepHits([a,z],{prev:u=>u===a?{pos:[-2000,0,0],velocity:[10,0,0]}:{pos:u.pos,velocity:u.velocity},dt:1}).length,0);
});
const pair=(s0,v,dt,dims={len:300,height:60,width:100},side=0)=>{const mk=(id,x,vx,zz)=>({id,pos:[x,0,zz],yaw:0,velocity:[vx,0,0],p:dims,info:{mass:1e8}}),a=mk('a',-s0/2,v,0),z=mk('z',s0/2,-v,side),prev=new Map([[a.id,{pos:a.pos.slice(),velocity:a.velocity.slice()}],[z.id,{pos:z.pos.slice(),velocity:z.velocity.slice()}]]);for(const u of [a,z])u.pos=u.pos.map((x,i)=>x+u.velocity[i]*dt);return {a,z,prev,dt};};
test('review 1: every start distance whose run meets in the step is one contact at the full closing speed, each ship left on its own side',()=>{
 for(let s0=310;s0<=1500;s0+=10){const {a,z,prev,dt}=pair(s0,2400,.25),out=C.hullCollide([a,z],{prev:u=>prev.get(u.id),dt});
  assert.equal(out.length,1,'s0 '+s0);assert.ok(Math.abs(out[0].vn-4800)<1e-6,'s0 '+s0+' vn '+out[0].vn);assert.ok(a.pos[0]<z.pos[0],'s0 '+s0);assert.ok(Math.abs(out[0].n[0]-1)<1e-9,'s0 '+s0+' n '+out[0].n);}
});
test('review 2: two craft head on at 2,400 m/s each meet bow to bow along the run (no up normal), at any start distance',()=>{
 for(let s0=20;s0<=1210;s0+=1.37){const {a,z,prev,dt}=pair(s0,2400,.25,{len:12,height:3,width:11}),out=C.hullCollide([a,z],{prev:u=>prev.get(u.id),dt});
  assert.equal(out.length,1,'s0 '+s0);assert.ok(Math.abs(out[0].n[0]-1)<1e-9&&out[0].vn>4799,'s0 '+s0+' n '+out[0].n+' vn '+out[0].vn);}
});
test('review 4: a pair touching at the step\'s start and sliding along each other at 1 km/s is not held back',()=>{
 const a={id:'a',pos:[0,0,0],yaw:0,velocity:[0,0,0],p:{len:300,height:60,width:100},info:{mass:1e8}},z={id:'z',pos:[0,0,100-1e-9],yaw:0,velocity:[1000,0,0],p:{len:300,height:60,width:100},info:{mass:1e8}};
 for(let k=0;k<4;k++){const prev=new Map([['a',{pos:a.pos.slice(),velocity:[0,0,0]}],['z',{pos:z.pos.slice(),velocity:z.velocity.slice()}]]);z.pos=[z.pos[0]+250,z.pos[1],z.pos[2]];C.hullCollide([a,z],{prev:u=>prev.get(u.id),dt:.25});}
 assert.ok(z.pos[0]>=1000-1e-6,'it moved its full way: '+z.pos[0]);
});
test('review 3: the trial\'s flown ship is followed from its last place, and put back through its bump',()=>{
 const {a,z,prev,dt}=pair(4000,3000,1);a.manual=true;const out=C.hullCollide([a,z],{prev:u=>prev.get(u.id),dt});
 assert.equal(out.length,1);assert.ok(a.bump&&a.bump.dp[0]<-1000,'the flown ship is put back by its bump: '+JSON.stringify(a.bump));assert.ok(a.bump.vn>5999);
});
test('review 6: a ship running in to ram turns out after the blow, even edge on where the centres stay apart',()=>{
 const {a,z,prev,dt}=pair(4000,3000,1,{len:300,height:60,width:100},80);a.ram={target:'z',phase:'in'};C.hullCollide([a,z],{prev:u=>prev.get(u.id),dt});assert.equal(a.ram.hit,true,'the blow is marked');
 const src=require('node:fs').readFileSync(path.join(process.env.KS_TEST_ROOT||path.resolve(__dirname,'..'),'js/core.js'),'utf8');assert.match(src,/r\.phase==='in'&&\(d<touch\|\|r\.hit\)/,'fleetRamStep turns out on it');
});
test('regression review 1: the step after a push-back, from where the flown ship was put back, crosses nothing again',()=>{
 const {a,z,prev,dt}=pair(4000,3000,.25*4);a.manual=true;C.hullCollide([a,z],{prev:u=>prev.get(u.id),dt});
 // the trial applies the bump to its own place and speed, then marks the place (spaceSweepMark); the flown ship flies on from there
 const P=a.pos.slice()/* hullCollide already moved the flown ship where the trial's bump puts it */,V=a.velocity.map((x,i)=>x+a.bump.dv[i]);a.bump=null;a.sweepFrom={pos:P,velocity:V};a.pos=P.map((x,i)=>x+V[i]*dt);a.velocity=V;
 const zPrev={pos:z.pos.slice(),velocity:z.velocity.slice()};z.pos=z.pos.map((x,i)=>x+z.velocity[i]*dt);
 const out=C.hullCollide([a,z],{prev:u=>u.manual&&u.sweepFrom||(u===z?zPrev:null),dt});
 assert.equal(out.filter(c=>c.swept).length,0,'no second swept contact');assert.ok((a.bump?a.pos[0]+a.bump.dp[0]:a.pos[0])<z.pos[0],'still on its own side');
 // the place from before the push-back (what the first version kept) would cross the hull again
 const {a:a2,z:z2,prev:p2}=pair(4000,3000,1);a2.manual=true;const stale={pos:a2.pos.slice(),velocity:a2.velocity.slice()}/* the place before the push-back */;C.hullCollide([a2,z2],{prev:u=>p2.get(u.id),dt:1});a2.bump=null;
 assert.ok(C.hullCollide([a2,z2],{prev:u=>u===a2?stale:{pos:u.pos,velocity:u.velocity},dt:1}).some(c=>c.swept),'the stale place gives a false crossing (why the mark is after the bump)');
});
// Reviews 2026-12-07 (physics re-review, Opus/high regression review): a held (towed) ship stays and the other meets it where it is; the
// flown ship is moved at once so the overlap test after sees it where it stopped; a small ship ramming on a pass turns out after the
// blow; the trial's mark is stamped with its step's time, used only by the next step, and not made in a hyperspace burst.
test('a held ship stays where it is, and the other is put where it meets it there',()=>{
 const {a,z,prev,dt}=pair(4000,3000,1);const zEnd=z.pos.slice(),out=C.hullCollide([a,z],{prev:u=>prev.get(u.id),dt,fixed:u=>u===z});
 assert.equal(out.length,1);assert.deepEqual([...z.pos],zEnd,'the held ship did not move');assert.ok(Math.abs(z.pos[0]-a.pos[0]-300)<1e-6,'they touch: '+(z.pos[0]-a.pos[0]));
});
test('the flown ship stopped by a swept contact is not found overlapping a third ship at the step\'s end',()=>{
 const {a,z,prev,dt}=pair(4000,3000,1);a.manual=true;const y={id:'y',pos:a.pos.slice(),yaw:0,velocity:[0,0,0],p:{len:300,height:60,width:100},info:{mass:1e8}};prev.set('y',{pos:y.pos.slice(),velocity:[0,0,0]});
 const out=C.hullCollide([a,z,y],{prev:u=>prev.get(u.id),dt,skip:(p,q)=>p===z&&q===y||p===y&&q===z/* z would meet y on its own way first */});assert.equal(out.filter(c=>c.a===y||c.z===y).length,0,'no contact with the ship past the one it met');assert.deepEqual([...y.velocity],[0,0,0]);
});
test('sources: rams on a pass turn out on the blow; the trial stamps its mark and skips it in a burst',()=>{
 const fs=require('node:fs'),root=process.env.KS_TEST_ROOT||path.resolve(__dirname,'..'),core=fs.readFileSync(path.join(root,'js/core.js'),'utf8'),app=fs.readFileSync(path.join(root,'js/app.js'),'utf8');
 assert.match(core,/pass\.phase==='in'&&\(ramHit\|\|run</,'fleet battle pass');assert.match(core,/pass\.phase === 'in' && \(ramHit \|\| run </,'strategic map pass');
 assert.match(core,/hullSweepMark\(u,b\.time\|\|0,b\.time\|\|0\)/,'fleetTick takes only the mark of the step before');assert.match(core,/C\.hullSweepMark\(u, w\.time - dt, w\.time\)/,'moveShips likewise');assert.match(app,/B\.me\.sweepFrom=null/,'a new frame drops the mark');
 assert.match(app,/!me\.hyperBurst&&Number\.isFinite\(t\)/,'no mark in a burst');assert.match(app,/spaceBump\(B\.me\);spaceSweepMark\(b\.time\)/);assert.match(app,/spaceSweepMark\(w\.time\)/);
});
test('the flown ship\'s mark is used only inside its step\'s window, and only for the flown ship',()=>{
 const mk=t=>({manual:true,sweepFrom:{pos:[0,0,0],velocity:[0,0,0],t}});
 assert.ok(C.hullSweepMark(mk(5),5,5),'fleet battle: the mark of the step just before (b.time 5)');
 assert.equal(C.hullSweepMark(mk(4.75),5,5),null,'a mark one step older is not used');assert.equal(C.hullSweepMark(mk(5.25),5,5),null);
 assert.ok(C.hullSweepMark(mk(4.75),4.75,5),'strategic map: the mark made after the last tick (w.time − dt)');assert.equal(C.hullSweepMark(mk(4.5),4.75,5),null);
 assert.equal(C.hullSweepMark({sweepFrom:{pos:[0,0,0],t:5}},5,5),null,'not a flown ship');assert.equal(C.hullSweepMark({manual:true,sweepFrom:null},5,5),null,'no mark (a burst, a new frame)');
});
