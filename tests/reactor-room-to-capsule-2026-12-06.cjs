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
  {const {o,id}=withReactor({room:[40,100,30],yaw:90});const g=C.deserialize(o).parts.find(p=>p.id===id);assert.deepEqual([...g.dir].map(v=>+v.toFixed(9)),[0,1,0]);assert.equal(g.d,30);assert.equal(g.length,100);}
  {const {o,id}=withReactor({room:[100,40,60],yaw:90});const g=C.deserialize(o).parts.find(p=>p.id===id);assert.deepEqual([...g.dir].map(v=>+v.toFixed(9)+0),[0,0,1]);assert.equal(g.yaw,undefined);}
  {const {o,id}=withReactor({room:[100,40,60],aftWidth:.5});const g=C.deserialize(o).parts.find(p=>p.id===id);assert.equal(g.d,30);}
  {const {o,id}=withReactor({room:[50,50,50]});const g=C.deserialize(o).parts.find(p=>p.id===id);assert.equal(g.d,50);assert.equal(g.length,undefined);assert.equal(g.room,undefined);}
  {const {o,id}=withReactor({hullClipped:true});const g=C.deserialize(o).parts.find(p=>p.id===id);assert.deepEqual([...g.room],[120,60,64]);}
});
