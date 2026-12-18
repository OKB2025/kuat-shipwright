// 2026-12-18 #148 (regression review of user「ポッド系は下面基準で面配置はしっかり構造物に設置するようにして」):
// moving a Mon Cal pod to another structure's side face lays it on that face by its underside; Undo/Redo and save/reload keep
// the pose. The placement-validation relaxation for open meshes covers Mon Cal pods only.
const assert=require('node:assert/strict'),{test}=require('node:test');
const {setup,C,fn}=require('./helpers/immediate-design-ui.cjs');
const r3=v=>Array.from(v||[],x=>+(+x).toFixed(3)).join(',');

test('a pod moved onto a side face is seated by its underside, and Undo/Redo and save/reload keep that pose',()=>{
 const t=setup(),r=t.run;r(fn('podSeatRay'));
 r(`var editorRayEnv=(o,d,opt)=>C.rayEnv(ship,o,d,opt);
  const pod={id:3,...C.equipmentOptions('monCalPod55A'),c:[0,5+C.equipmentOptions('monCalPod55A').s[2]/2,0],yaw:0,pitch:0,roll:0};ship.parts.push(pod);ship.nextId=4;
  designUI.replaceId=3;designUI.armed=true;
  designUIRequest({parentStructureId:2,part:ship.parts[1],p:[80,0,20],n:[0,0,1],u:[1,0,0],kind:'part',face:'stbd',hostSurfaceId:C.surfacePatches(ship,true).find(f=>f.host==='p2'&&f.face==='stbd').id});`);
 const before='0,'+(5+C.equipmentOptions('monCalPod55A').s[2]/2).toFixed(3).replace(/\.?0+$/,'')+',0';
 const moved=r('ship.parts.find(p=>p.id===3)');assert.ok(moved,'the moved pod is still in the design');
 assert.equal(r3(moved.surfaceNormal),'0,0,1','the pod lies on the side face');
 const h=C.equipmentOptions('monCalPod55A').s[2]/2;
 assert.ok(Math.abs(moved.c[2]-(20+h))<1e-6,'its underside sits on the face (flat wall: no gap to let it down) '+moved.c[2]);
 assert.equal(moved.pitch,0);assert.equal(moved.roll,0);assert.ok(!moved.float,'not floating');
 const after=r3(moved.c);
 r('undo()');const u=r('ship.parts.find(p=>p.id===3)');assert.equal(r3(u.c),before,'undo restores the former place');assert.equal(u.surfaceNormal,undefined,'undo restores the former (top) normal');
 r('redo()');const v=r('ship.parts.find(p=>p.id===3)');assert.equal(r3(v.c),after,'redo re-applies the move');assert.equal(r3(v.surfaceNormal),'0,0,1');
 const worker=JSON.parse(C.publicJSON(r('ship')));C.refreshPlacementGeometry(worker);assert.deepEqual(JSON.parse(JSON.stringify(C.placementDraftStatus(worker).failed)),[],'the worker resolves the moved pod without a failed stage');
 const w=worker.parts.find(p=>p.id===3);assert.equal(r3(w.c),after,'the worker keeps the seated place');
 const back=C.deserialize(JSON.parse(JSON.stringify(C.serialize(worker)))),b=back.parts.find(p=>p.id===3);
 assert.equal(r3(b.c),after,'reload keeps the place');assert.equal(r3(b.surfaceNormal),'0,0,1','reload keeps the normal');assert.ok(!b.float,'reload: not floating');
});

test('only Mon Cal pods are let down onto the face; other parts keep the pose they were given',()=>{
 assert.equal(C.surfaceSeatedPod({...C.equipmentOptions('monCalPod55A'),id:1}),true);
 assert.equal(C.surfaceSeatedPod({id:1,k:'struct',form:'reference',skinAsset:'other_asset',s:[1,1,1]}),false);
 assert.equal(C.surfaceSeatedPod({id:1,k:'struct',form:'box',s:[1,1,1]}),false);
 const q={id:1,k:'struct',form:'box',c:[0,9,0],s:[2,2,2]};assert.equal(C.podSurfaceSeat(q,()=>({p:[0,0,0]})),q,'a non-pod is never let down');
});
