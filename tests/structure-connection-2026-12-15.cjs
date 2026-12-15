// 2026-12-15 #113 (user: 「再び構造物の接続認識バグが発生したのでこのようなことが二度と起きないようにして」). A user design lost six
// structures and, through them, nine engines: each structure was built around its own machinery (engine cores outside the hull),
// the old interference rule asked whether some *other* unrefused structure held that machinery, refused the structure, and a
// refused structure was dropped from the contact check and from the interior hosts, so the next structure over it was refused
// too. These tests rebuild that chain from scratch (no user file) and pin the rules that stop it:
//  - interior equipment inside a structure is held by it, this structure and refused ones included (structureEquipmentClashes);
//  - a refusal that says nothing about contact (placement-interference) never disconnects a structure (placementDisconnects);
//  - a refusal stored by the old rule is re-judged on load and dropped.
const assert=require('node:assert/strict'),path=require('node:path'),{test}=require('node:test');
const {C}=require('../scripts/update-ship-examples.cjs').loadRuntime(process.env.KS_TEST_ROOT||path.resolve(__dirname,'..'));
const reload=s=>C.deserialize(JSON.parse(C.publicJSON(C.serialize(s))));
const grounding=s=>{const S={warnings:[]};C.groundingStats(s,S);return S;};
function build(){
 const ship=C.newShip({L:200,W:32,H:32,plan:'cigar',sec:'ellipse'},'structure chain');ship.fits=[];C.ensurePrimaryHull(ship);const hull=ship.parts[0];
 const ray=C.rayPart([95,500,0],[0,-1,0],hull),hit={p:ray.p,n:C.norm(ray.n)},deck=hit.p[1];
 const place=(c,s,parentId,h)=>{const d=C.preparePlacementDraft(ship,{id:ship.nextId,k:'struct',form:'box',c,s,yaw:0,pitch:0,roll:0,offsetX:0,offsetZ:0},{mode:'horizontal',parentStructureId:parentId,hostId:parentId,hit:h,contactFit:'cut',position:c,placementModelVersion:C.PLACEMENT_MODEL_VERSION,geometryRevision:1});assert.equal(d.ok,true,d.error);ship.parts.push(d.part);return ship.nextId++;};
 // A sits on the deck and rises 18 m above it; its machinery is above the deck, outside the hull.
 const A=place([95,deck+8,0],[40,20,20],hull.id,hit);C.refreshPlacementGeometry(ship);
 const coreA={id:ship.nextId++,k:'engineCore',c:[95,deck+8,0],d:8,dir:[-1,0,0],length:16};ship.parts.push(coreA);
 // B stands on A only (it never reaches the hull) and holds its own machinery.
 const ra=C.rayPart([95,500,0],[0,-1,0],ship.parts.find(p=>p.id===A)),top=ra.p[1],B=place([95,top+7,0],[30,16,16],A,{p:ra.p,n:C.norm(ra.n)});
 const coreB={id:ship.nextId++,k:'engineCore',c:[95,top+9,0],d:8,dir:[-1,0,0],length:16};ship.parts.push(coreB);
 ship._cache=null;C.refreshPlacementGeometry(ship);
 return {ship,A,B,coreA:coreA.id,coreB:coreB.id,top};
}
test('a structure built around its own machinery, and one stacked on it, are connected with their machinery',()=>{
 const {ship,A,B,coreA,coreB}=build();
 assert.equal(C.inHull(ship,ship.parts.find(p=>p.id===coreA).c),false,'the machinery is outside the hull');
 for(const s of [ship,reload(ship)]){
  for(const id of [A,B])assert.equal(s.parts.find(p=>p.id===id)._placementError,undefined,`#${id} not refused`);
  const S=grounding(s);assert.deepEqual([...S.ungrounded.parts],[],'nothing ungrounded');
 }
});
test('the refusal stored by the old rule is dropped on load; nothing is disconnected meanwhile',()=>{
 const {ship,A,B,coreA,coreB}=build(),raw=JSON.parse(C.publicJSON(C.serialize(ship)));
 for(const p of raw.parts)if(p.id===A||p.id===B)Object.assign(p.placement,{repairRequired:true,repairReason:'placement-interference'});
 const L=C.deserialize(raw);C.refreshPlacementGeometry(L);
 for(const id of [A,B]){const p=L.parts.find(q=>q.id===id);assert.equal(p._placementError,undefined,`#${id}`);assert.equal(p.placement.repairRequired,undefined,`#${id} record`);}
 const S=C.computeStats(L);assert.deepEqual([...S.ungrounded.parts],[]);assert.ok(!S.warnings.some(w=>w.code==='ungrounded'));
 const saved=C.serialize(L);assert.ok(!saved.parts.some(p=>p.placement?.repairReason==='placement-interference'),'the next save carries no stale refusal');
});
test('a real clash (exterior equipment buried in a structure) is still refused and reported, and never disconnects anything',()=>{
 let {ship,A,B,coreA,coreB,top}=build();
 // as in the user's design: a sensor buried in B, B saved with the refusal (a refusal is only asked on the user's own edit)
 ship.parts.push({id:ship.nextId++,k:'sensor',c:[95,top+3,0],d:3});const sensor=ship.parts[ship.parts.length-1].id;
 const raw=JSON.parse(C.publicJSON(C.serialize(ship)));Object.assign(raw.parts.find(p=>p.id===B).placement,{repairRequired:true,repairReason:'placement-interference'});
 ship=C.deserialize(raw);C.refreshPlacementGeometry(ship);
 const b=ship.parts.find(p=>p.id===B);assert.equal(b._placementError,'placement-interference','B runs through the sensor');assert.deepEqual(JSON.parse(JSON.stringify(C.structureEquipmentClashes(ship,b))),[sensor]);
 assert.equal(C.placementDisconnects(b),false,'an overlap refusal keeps the contact');
 const S=C.computeStats(ship);assert.deepEqual([...S.ungrounded.parts],[],'B, its machinery and what stands on it stay connected');
 const w=S.warnings.find(x=>x.code==='structure-equipment-overlap');assert.ok(w,'reported');assert.deepEqual(JSON.parse(JSON.stringify(w.targets.map(t=>t.id))).sort((x,y)=>x-y),[B,sensor].sort((x,y)=>x-y));
});
test('only an overlap refusal of a placed structure keeps its contact; every other refusal disconnects',()=>{
 // The guard for the future: a new refusal code that is not about contact must be added to PLACEMENT_KEEPS_CONTACT on purpose.
 // 2026-12-15 physics and high reviews: equipment refused for any reason does not work (2026-11-13 decision), and a structure whose
 // own placement failed (validationFailed: a refused draft or edit) is not part of the ship yet.
 const struct={k:'struct',placement:{}};
 assert.equal(C.placementDisconnects({...struct,_placementError:'placement-interference'}),false);
 for(const code of ['contact-zero','parent-missing','surface-missing'])assert.equal(C.placementDisconnects({...struct,_placementError:code}),true,code);
 assert.equal(C.placementDisconnects({...struct,_placementError:'placement-interference',placement:{validationFailed:true}}),true,'a failed draft');
 for(const k of ['engine','sensor','reactor'])assert.equal(C.placementDisconnects({k,placement:{},_placementError:'placement-interference'}),true,k);
 assert.equal(C.placementDisconnects({}),false);
});
test('equipment placed on a structure refused for an overlap stays connected through every path (placement refresh, diagnostics, stats)',()=>{
 // 2026-12-15 physics and regression reviews: the first fix kept the refused structure itself connected, but the placement
 // refresh still dropped it as a seat, so an engine placed on it went contact-zero and the ship lost its thrust again.
 const ship=C.newShip({L:200,W:32,H:32,plan:'cigar',sec:'ellipse'},'seat');ship.fits=[];C.ensurePrimaryHull(ship);const hull=ship.parts[0];
 const ray=C.rayPart([95,500,0],[0,-1,0],hull),hit={p:ray.p,n:C.norm(ray.n)},deck=hit.p[1];
 const d=C.preparePlacementDraft(ship,{id:ship.nextId,k:'struct',form:'box',c:[95,deck+8,0],s:[40,20,20],yaw:0,pitch:0,roll:0,offsetX:0,offsetZ:0},{mode:'horizontal',parentStructureId:hull.id,hostId:hull.id,hit,contactFit:'cut',position:[95,deck+8,0],placementModelVersion:C.PLACEMENT_MODEL_VERSION,geometryRevision:1});
 assert.equal(d.ok,true,d.error);ship.parts.push(d.part);const A=ship.nextId++;C.refreshPlacementGeometry(ship);
 const face=C.rayPart([200,deck+8,0],[-1,0,0],ship.parts.find(p=>p.id===A)),ec={id:ship.nextId,k:'engine',c:face.p.slice(),d:6,dir:[-1,0,0]};
 const e=C.preparePlacementDraft(ship,ec,{mode:'direct',parentStructureId:A,hostId:A,hit:{p:face.p,n:C.norm(face.n)},position:ec.c,placementModelVersion:C.PLACEMENT_MODEL_VERSION,geometryRevision:1});
 assert.equal(e.ok,true,e.error);ship.parts.push(e.part);const engine=ship.nextId++;
 ship.parts.push({id:ship.nextId++,k:'sensor',c:[95,deck+14,0],d:3});C.refreshPlacementGeometry(ship);
 const raw=JSON.parse(C.publicJSON(C.serialize(ship)));Object.assign(raw.parts.find(p=>p.id===A).placement,{repairRequired:true,repairReason:'placement-interference'});
 const L=C.deserialize(raw);C.refreshPlacementGeometry(L);const a=L.parts.find(p=>p.id===A),en=L.parts.find(p=>p.id===engine);
 assert.equal(a._placementError,'placement-interference','A runs through the sensor and stays refused');
 assert.equal(en._placementError,undefined,'the engine on A is not contact-zero');
 const S=C.computeStats(L);assert.deepEqual([...S.ungrounded.parts],[],'nothing ungrounded');
 const diag=JSON.parse(JSON.stringify(C.placementDiagnostics(L)));for(const id of [A,engine])assert.equal(diag.find(r=>r.partId===id)?.connected,true,`#${id} connected in the diagnostics`);
});
test('a structure that swallows equipment seated on it is still a clash; an engine sunk part-way into its seat is not',()=>{
 const ship=C.newShip({L:200,W:32,H:32,plan:'cigar',sec:'ellipse'},'swallow');ship.fits=[];C.ensurePrimaryHull(ship);const hull=ship.parts[0];
 const ray=C.rayPart([95,500,0],[0,-1,0],hull),hit={p:ray.p,n:C.norm(ray.n)},deck=hit.p[1];
 const d=C.preparePlacementDraft(ship,{id:ship.nextId,k:'struct',form:'box',c:[95,deck+8,0],s:[40,20,20],yaw:0,pitch:0,roll:0,offsetX:0,offsetZ:0},{mode:'horizontal',parentStructureId:hull.id,hostId:hull.id,hit,contactFit:'cut',position:[95,deck+8,0],placementModelVersion:C.PLACEMENT_MODEL_VERSION,geometryRevision:1});
 ship.parts.push(d.part);const A=ship.nextId++;C.refreshPlacementGeometry(ship);const a=ship.parts.find(p=>p.id===A);
 const face=C.rayPart([200,deck+8,0],[-1,0,0],a),e=C.preparePlacementDraft(ship,{id:ship.nextId,k:'engine',c:face.p.slice(),d:6,dir:[-1,0,0]},{mode:'direct',parentStructureId:A,hostId:A,hit:{p:face.p,n:C.norm(face.n)},position:face.p.slice(),placementModelVersion:C.PLACEMENT_MODEL_VERSION,geometryRevision:1});
 ship.parts.push(e.part);const engine=ship.nextId++;C.refreshPlacementGeometry(ship);
 assert.deepEqual(JSON.parse(JSON.stringify(C.structureEquipmentClashes(ship,a))),[],'seated on the face: not a clash');
 const big=Object.fromEntries(Object.entries(a).filter(([k])=>!k.startsWith('_')));big.s=[a.s[0]+80,a.s[1],a.s[2]];big.placement={...a.placement};assert.deepEqual(JSON.parse(JSON.stringify(C.structureEquipmentClashes(ship,big))),[engine],'grown over the whole engine: a clash');
});
// 2026-12-15 regression re-review: the editor's undo is not a reload. restore() deserializes the history state with deferred
// geometry and patches it into the live ship (C.patchShip), so the editor's caches (_placementRefusalKeys among them) survive.
function seatFixture(){
 const ship=C.newShip({L:200,W:32,H:32,plan:'cigar',sec:'ellipse'},'undo');ship.fits=[];C.ensurePrimaryHull(ship);const hull=ship.parts[0];
 const ray=C.rayPart([95,500,0],[0,-1,0],hull),hit={p:ray.p,n:C.norm(ray.n)},deck=hit.p[1];
 const d=C.preparePlacementDraft(ship,{id:ship.nextId,k:'struct',form:'box',c:[95,deck+8,0],s:[40,20,20],yaw:0,pitch:0,roll:0,offsetX:0,offsetZ:0},{mode:'horizontal',parentStructureId:hull.id,hostId:hull.id,hit,contactFit:'cut',position:[95,deck+8,0],placementModelVersion:C.PLACEMENT_MODEL_VERSION,geometryRevision:1});
 assert.equal(d.ok,true,d.error);ship.parts.push(d.part);const A=ship.nextId++;C.refreshPlacementGeometry(ship);
 const face=C.rayPart([200,deck+8,0],[-1,0,0],ship.parts.find(p=>p.id===A)),ec={id:ship.nextId,k:'engine',c:face.p.slice(),d:6,dir:[-1,0,0]};
 const e=C.preparePlacementDraft(ship,ec,{mode:'direct',parentStructureId:A,hostId:A,hit:{p:face.p,n:C.norm(face.n)},position:ec.c,placementModelVersion:C.PLACEMENT_MODEL_VERSION,geometryRevision:1});
 assert.equal(e.ok,true,e.error);ship.parts.push(e.part);const engine=ship.nextId++;
 ship.parts.push({id:ship.nextId++,k:'sensor',c:[95,deck+14,0],d:3});const sensor=ship.nextId-1;C.refreshPlacementGeometry(ship);
 const raw=JSON.parse(C.publicJSON(C.serialize(ship)));Object.assign(raw.parts.find(p=>p.id===A).placement,{repairRequired:true,repairReason:'placement-interference'});
 const L=C.deserialize(raw);C.refreshPlacementGeometry(L);return {ship:L,A,engine,sensor,deck};
}
const history=s=>JSON.stringify({...s,format:'starship-yard',v:3},(k,v)=>k.startsWith('_')?undefined:v);/* app.js snap() */
const restore=(ship,json)=>{const src=JSON.parse(JSON.stringify(C.deserialize(JSON.parse(json),{deferPlacementGeometry:true}),(k,v)=>k.startsWith('_')?undefined:v));delete src.consolidatedParts;C.patchShip(ship,src);ship._cache=null;C.refreshPlacementGeometry(ship);};/* app.js restore() */
test('undo and redo across an overlap refusal keep the structure and the engine on it connected',()=>{
 const {ship,A,engine,sensor}=seatFixture(),before=history(ship);
 assert.equal(ship.parts.find(p=>p.id===A)._placementError,'placement-interference');
 ship.parts=ship.parts.filter(p=>p.id!==sensor);ship._cache=null;C.refreshPlacementGeometry(ship);const after=history(ship);/* the edit: the sensor goes */
 const check=(label,refused)=>{const a=ship.parts.find(p=>p.id===A),en=ship.parts.find(p=>p.id===engine);
  assert.equal(a._placementError,refused?'placement-interference':undefined,`${label}: A`);assert.equal(C.placementDisconnects(a),false,`${label}: A keeps its contact`);
  assert.equal(en._placementError,undefined,`${label}: the engine is not contact-zero`);
  const S=C.computeStats(ship);assert.deepEqual([...S.ungrounded.parts],[],`${label}: nothing ungrounded`);};/* no reactor in the fixture: the thrust is not the point, the grounding is */
 check('edit',false);restore(ship,before);check('undo',true);restore(ship,after);check('redo',false);restore(ship,before);check('undo again',true);
});
test('a fitting waiting on a structure refused for an overlap is seated, not held as parent-unresolved',()=>{
 const {ship,A,deck}=seatFixture(),a=ship.parts.find(p=>p.id===A),top=C.rayPart([85,500,0],[0,-1,0],a);
 const r=C.solveFitPlacement(ship,{id:-1,k:'pd',p:[0,0,0],n:[0,1,0],a:2,ped:.3,mountMode:'auto'},{mode:'direct',hostId:A,hit:{p:top.p,n:C.norm(top.n)},geometryRevision:0,parentGeometryRevision:a.placement.geometryRevision||0});
 assert.equal(r.ok,true,r.error);const fit=C.acceptFitPlacementResult(ship,r).fit;fit.placement.pendingGeometry=true;
 const result=C.refreshPlacementGeometry(ship),failed=JSON.parse(JSON.stringify(result.failed||[]));/* refreshPlacementGeometry returns {ok,updated,failed,…}; A itself is listed as placement-interference */
 assert.equal(ship.parts.find(p=>p.id===A)._placementError,'placement-interference');
 assert.ok(failed.some(f=>f.partId===A&&f.code==='placement-interference'),JSON.stringify(failed));assert.ok(!failed.some(f=>f.code==='parent-unresolved'),JSON.stringify(failed));assert.ok(!fit.float,'seated');assert.ok(!fit.placement.validationFailed,'not refused');
});
test('an engine refused for an overlap is cut off, never kept connected like a structure',()=>{
 // 2026-12-15 physics review: while the rule applied to equipment too, an engine refused for interference (19727 hardConflicts)
 // and touching nothing escaped contact-zero and the detached set, so it still pushed.
 const {ship,engine}=seatFixture(),en=ship.parts.find(p=>p.id===engine);en._placementError='placement-interference';ship._cache=null;
 assert.equal(C.placementDisconnects(en),true);
 const diag=JSON.parse(JSON.stringify(C.placementDiagnostics(ship))).find(r=>r.partId===engine);assert.equal(diag?.connected,false,'diagnostics: cut off (detached, no thrust: 2026-11-13 decision)');assert.equal(diag.code,'placement-interference');
});
