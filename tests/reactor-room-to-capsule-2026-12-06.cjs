'use strict';
// 2026-12-06 user「なんで反応炉が四角になってる？」→「カプセルに置き換えて」: a reactor saved as a box room loads as the capsule
// inscribed in that box (axis along the longest side in the box's own pose, diameter the smaller of the other two sides).
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict'),test=require('node:test');
const root=path.resolve(process.env.KS_TEST_ROOT||path.join(__dirname,'..')),cx=vm.createContext({console,performance:{now:()=>0}});
for(const f of ['data/reference.js','data/imperial2.js','data/user-examples.js','data/fleet.js','js/core.js'])vm.runInContext(fs.readFileSync(path.join(root,f),'utf8'),cx,{filename:f});
const C=vm.runInContext('Core',cx);
function withReactor(extra){const s=C.newShip({L:300,W:120,H:80,sec:'rect',plan:'rect'},'Room fixture');s.parts=[{id:2,k:'fuel',c:[100,40,30],d:8}];s.nextId=3;
  const o=JSON.parse(JSON.stringify(C.serialize(s)));o.parts.push({id:1,k:'gen',c:[150,40,0],d:50,room:[120,60,64],corner:0,autoFit:false,...extra});return {o,id:1};}
test('a box reactor room loads as the inscribed capsule, once, with a load note', ()=>{
  const {o,id}=withReactor({});const s=C.deserialize(o),g=s.parts.find(p=>p.id===id);
  assert.equal(g.room,undefined);assert.equal(g.d,60);assert.equal(g.length,120);assert.deepEqual([...g.dir],[1,0,0]);assert.ok(C.capsulePart(g));
  assert.deepEqual({...s.consolidatedParts},{reactorRoom:1});
  const r=C.deserialize(JSON.parse(JSON.stringify(C.serialize(s)))),h=r.parts.find(p=>p.id===id);
  assert.equal(h.length,120);assert.equal(h.d,60);assert.equal(r.consolidatedParts,undefined,'a converted design is not converted again');
  assert.ok(C.partVolume(g)<120*60*64,'the capsule fits inside the old box');
});
test('the axis follows the box pose; a taper narrows the diameter; a hull-clipped reactor stays', ()=>{
  // a room is [length, width, height] (roomShape): the width lies across (z), the height up (y). Regression review 2026-12-06 (FAIL): the first
  // version took the width as up and these two cases expected that ([0,1,0] here, d 30 for the tapered box below); corrected with the code.
  {const {o,id}=withReactor({room:[40,100,30],yaw:90});const g=C.deserialize(o).parts.find(p=>p.id===id);assert.deepEqual([...g.dir].map(v=>+v.toFixed(9)+0),[-1,0,0]);assert.equal(g.d,30);assert.equal(g.length,100);}
  {const {o,id}=withReactor({room:[40,30,100]});const g=C.deserialize(o).parts.find(p=>p.id===id);assert.deepEqual([...g.dir].map(v=>+v.toFixed(9)+0),[0,1,0]);assert.equal(g.d,30);assert.equal(g.length,100);}
  {const {o,id}=withReactor({room:[100,40,60],yaw:90});const g=C.deserialize(o).parts.find(p=>p.id===id);assert.deepEqual([...g.dir].map(v=>+v.toFixed(9)+0),[0,0,1]);assert.equal(g.yaw,undefined);}
  {const {o,id}=withReactor({room:[100,40,60],aftWidth:.5});const g=C.deserialize(o).parts.find(p=>p.id===id);assert.equal(g.d,20,'the taper narrows the width');}
  {const {o,id}=withReactor({room:[50,50,50]});const g=C.deserialize(o).parts.find(p=>p.id===id);assert.equal(g.d,50);assert.equal(g.length,undefined);assert.equal(g.room,undefined);}
  {const {o,id}=withReactor({hullClipped:true});const g=C.deserialize(o).parts.find(p=>p.id===id);assert.deepEqual([...g.room],[120,60,64]);}
});
test('the capsule lies inside the box it replaces, whatever the box pose and longest side', ()=>{
  const cases=[{room:[120,60,64]},{room:[40,100,30],yaw:90},{room:[40,30,100],yaw:30,pitch:20},{room:[30,90,40],roll:35,yaw:-50},{room:[100,40,60],aftWidth:.5},{room:[60,40,110],surfaceNormal:[0,0.6,0.8]},
   /* physics review 2026-12-06: cut corners and an outline make the room smaller than its sizes; the capsule is shrunk to fit */{room:[120,64,64],corner:.45},{room:[90,60,50],outline:[[-.5,-.3],[-.3,-.5],[.3,-.5],[.5,-.3],[.5,.3],[.3,.5],[-.3,.5],[-.5,.3]]}];
  for(const extra of cases){const {o,id}=withReactor(extra);const box=JSON.parse(JSON.stringify(o.parts.find(p=>p.id===id)));const g=C.deserialize(o).parts.find(p=>p.id===id);assert.ok(C.capsulePart(g),JSON.stringify(extra));
   const pts=[...C.surfSamples(g),...C.volSamples(g)];assert.ok(pts.length>100);for(const q of pts){const r=C.add(g.c,C.mul(C.sub(q,g.c),.999));assert.ok(C.inPart(box,r),'outside the old box: '+JSON.stringify(extra)+' at '+r.map(v=>v.toFixed(2)));}}
});
test('a room whose middle no capsule can fill (an L-shaped outline with its centre in the notch) stays the box it was', ()=>{
  const {o,id}=withReactor({room:[120,64,64],outline:[[-.5,-.5],[.5,-.5],[.5,0],[0,0],[0,.5],[-.5,.5]]});const g=C.deserialize(o).parts.find(p=>p.id===id);assert.deepEqual([...g.room],[120,64,64]);assert.equal(C.capsulePart(g),false);
});
test('a reactor placed on a structure keeps the capsule axis in the structure frame, so it turns with the structure', ()=>{
  const p={id:1,k:'gen',c:[0,0,0],d:50,room:[40,100,30],placement:{rigidPose:{offset:[0,0,0],forward:[0,0,1],up:[0,1,0]}}},q=C.reactorRoomCapsule(p);
  // the longest side is the width: across the box, which is forward × up in the structure frame
  assert.deepEqual([...q.placement.rigidPose.direction].map(v=>+v.toFixed(9)+0),[-1,0,0]);assert.equal(q.length,100);
  const r=C.reactorRoomCapsule({...p,room:[100,40,30]});assert.deepEqual([...r.placement.rigidPose.direction].map(v=>+v.toFixed(9)+0),[0,0,1]);
});
// regression review 2026-12-06 (item 5): the third axis written for a structure-mounted reactor, forward × up, is the structure frame's own right side
// for any yaw, pitch and roll (so a width-long capsule lies across the box in the structure's frame, not mirrored).
test('forward × up is the structure frame right side under yaw, pitch and roll', ()=>{
  for(const [yaw,pitch,roll] of [[0,0,0],[90,0,0],[37,12,5],[-120,40,-75]]){const f=C.structFrame({k:'struct',form:'box',c:[0,0,0],s:[1,1,1],yaw,pitch,roll}),r=C.cross(f.fw,f.up);
    r.forEach((v,i)=>assert.ok(Math.abs(v-f.rt[i])<1e-9,`${yaw},${pitch},${roll}`));}
});
// extra review 2026-12-06 (items 1 and 3): the same conversion is open to the paste and the Worker (Core.migrateReactorRooms); the two halves of a mirrored pair get one size.
test('the conversion is exported for a clipboard, and a mirrored pair of cut-corner rooms gives equal capsules', ()=>{
  const clip={parts:[{id:1,k:'gen',c:[0,0,0],d:50,room:[120,60,64],corner:0}],fits:[],links:[]},m=C.migrateReactorRooms(clip);
  assert.equal(m.parts[0].room,undefined);assert.equal(m.parts[0].length,120);assert.equal(m._consolidated.reactorRoom,1);assert.equal(m.fits,clip.fits);
  for(const [yaw,corner] of [[0,.45],[23,.45],[-61,.3],[37,.2]]){const a={id:1,k:'gen',c:[50,20,30],d:50,room:[120,64,64],corner,yaw},b=C.mirrorPart(a,null),qa=C.reactorRoomCapsule(a),qb=C.reactorRoomCapsule(b);
    assert.equal(qa.d,qb.d,`d ${yaw} ${corner}`);assert.equal(qa.length,qb.length,`length ${yaw} ${corner}`);}
});
// re-check 2026-12-06: a reactor that names its machinery (reactor / machineryId) is converted as any other (the mirror test asks no ship)
test('a box reactor that names its machinery is converted too', ()=>{
  for(const extra of [{machineryId:7},{reactor:9}]){const q=C.reactorRoomCapsule({id:1,k:'gen',c:[0,0,0],d:50,room:[120,60,64],...extra});assert.ok(q&&q.room===undefined,JSON.stringify(extra));assert.equal(q.length,120);}
});
// final regression review 2026-12-06: the Worker's state intake (js/engine.js retiredOut) converts a box reactor as the load does and keeps no notice record
test('the Worker state intake converts a box reactor as the load does', ()=>{
  const src=fs.readFileSync(path.join(root,'js/engine.js'),'utf8'),line=src.split('\n').find(l=>l.startsWith('const retiredOut ='));assert.ok(line,'retiredOut is found');
  const retiredOut=vm.runInContext(`(()=>{const C=Core;${line};return retiredOut;})()`,cx);
  const {o,id}=withReactor({}),out=retiredOut(JSON.parse(JSON.stringify(o))),g=out.parts.find(p=>p.id===id),h=C.deserialize(o).parts.find(p=>p.id===id);
  assert.equal(g.room,undefined);assert.equal(g.d,h.d);assert.equal(g.length,h.length);assert.deepEqual([...g.dir],[...h.dir]);assert.equal(out._consolidated,undefined,'the Worker keeps no notice record');
});
