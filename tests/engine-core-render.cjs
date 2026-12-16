const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict'),{test}=require('node:test');
const root=path.resolve(process.env.KS_TEST_ROOT||path.join(__dirname,'..')),context=vm.createContext({console,performance:{now:()=>0}});
for(const file of ['data/reference.js','data/imperial2.js','data/fleet.js','js/core.js','js/gfx.js'])vm.runInContext(fs.readFileSync(path.join(root,file),'utf8'),context,{filename:file});
const {C,G}=vm.runInContext('({C:Core,G:Gfx})',context),plain=value=>JSON.parse(JSON.stringify(value));
function fixture(){
 const ship=C.newShip({L:240,W:120,H:100,sec:'rect',plan:'rect',bowW:1,bowH:1,stern:1},'Independent engine render');ship.parts=[];ship.fits=[];ship.detail=0;ship.armor={hull:0,cit:0};
 ship.parts=[{id:1,k:'gen',c:[200,50,0],d:20},{id:2,k:'engineCore',c:[150,50,0],dir:[-1,0,0],d:12,length:24,reactor:1,propulsionModelVersion:1,ratedInputW:1e19,driveProfileId:'standard',machineryGradeId:'standard'},
  {id:3,k:'engine',c:[5,50,-25],dir:[-1,0,0],d:10,nozzleLength:10,machineryId:2},
  {id:4,k:'engine',c:[5,50,25],dir:[-1,0,0],d:10,nozzleLength:10,machineryId:2}];
 ship.links=[{kind:'power',from:'p1',to:'p2',cap:1e19}];ship.nextId=5;return ship;
}
function trianglesForPart(mesh,id){
 return (mesh.ranges[id]||[]).flatMap(([name,start,count])=>{const g=mesh.g[name],rows=[];for(let i=start;i<start+count;i++){const k=g.idx[i];rows.push({p:Array.from(g.pos.subarray(k*3,k*3+3)),n:Array.from(g.nor.subarray(k*3,k*3+3)),color:Array.from(g.col.subarray(k*4,k*4+3))});}return rows;});
}
function hasColor(mesh,id,color){return trianglesForPart(mesh,id).some(row=>row.color.every((v,i)=>v===color[i]));}

test('one positive engine core keeps its own geometry when independent outlets move, resize or are added',()=>{
 const ship=fixture(),core=ship.parts.find(p=>p.k==='engineCore'),first=G.meshParts(ship,{coded:false}),saved=plain(C.serialize(ship)),body=trianglesForPart(first,core.id);
 assert.ok(body.length>0);assert.ok(first.ranges[core.id].every(([name])=>name==='interior'),'internal machinery is available in the diagnostic layer');
 assert.equal(C.enginePaths(ship).some(p=>p.id===core.id),false,'the authored positive core is not added again as generated hardware');
 assert.equal(C.engineMachineryPaths(ship).some(p=>p.nozzle===3||p.nozzle===4),false,'outlets do not manufacture duplicate machinery bodies');
 const outlet=ship.parts.find(p=>p.id===3);outlet.c[2]-=10;outlet.d=8;outlet.nozzleLength=8;ship.parts.push({...plain(outlet),id:5,c:[5,70,0]});ship.nextId=6;
 const after=G.meshParts(ship,{coded:false});assert.deepEqual(trianglesForPart(after,core.id),body,'outlet dimensions and count cannot move or duplicate the independent machine');
 assert.deepEqual(plain(C.serialize(ship).parts.find(p=>p.id===core.id)),saved.parts.find(p=>p.id===core.id),'drawing leaves the saved machinery specification unchanged');
 const dims=C.partDims(core),u=C.norm(core.dir),radius=dims.rad;for(const {p}of body){const relative=C.sub(p,core.c),axial=C.dot(relative,u),radial=C.len(C.sub(relative,C.mul(u,axial)));assert.ok(Math.abs(axial)<=dims.l/2+.0002);assert.ok(radial<=radius+.0002,'ribs remain inside the physical machinery envelope');}
});

test('moving the independent core preserves the actual nozzle bell meshes',()=>{
 const ship=fixture(),before=G.meshParts(ship,{coded:false}),nozzles=ship.parts.filter(p=>p.k==='engine').map(p=>({id:p.id,geometry:trianglesForPart(before,p.id),c:p.c.slice()}));ship.parts.find(p=>p.k==='engineCore').c[0]-=20;
 const after=G.meshParts(ship,{coded:false});for(const n of nozzles){assert.ok(n.geometry.length>0);assert.deepEqual(trianglesForPart(after,n.id),n.geometry);assert.deepEqual(plain(ship.parts.find(p=>p.id===n.id).c),n.c);}
});

test('only machinery-to-nozzle housings are drawn; power feeds retain their physical circuits',()=>{
 const ship=fixture(),electrical=C.engineTransmission(ship),drive=C.engineDriveRoutes(ship),physical=()=>C.publicJSON({electrical,drive}),before=physical(),authored=C.publicJSON(ship.parts),mesh=G.meshParts(ship,{coded:false}),coded=G.meshParts(ship,{coded:true});
 assert.ok(electrical.parts.length>0&&drive.parts.length===2);for(const p of electrical.parts){assert.equal(G.isHiddenEngineFeed(p),true);for(const m of [mesh,coded]){assert.equal(trianglesForPart(m,p.id).length,0,'electrical feeds contribute no visible vertices or indices');assert.equal(m.ranges[p.id],undefined,'no selectable GPU range is allocated to an invisible feed');}}
 for(const p of drive.parts){assert.equal(G.isHiddenEngineFeed(p),false);assert.equal((mesh.ranges[p.id]||[]).length,0);assert.equal((coded.ranges[p.id]||[]).length,0);}/* 2026-12-15 #114 (user: remove the drawing of the grey drive-route housings): this used to require the steel shell [110,124,137], ribs [166,178,188] and coded [218,162,72]; drive routes are now not drawn */
 assert.equal(physical(),before,'drawing preserves capacity, efficiency, losses, mass, cost and occupied route geometry');assert.equal(C.publicJSON(ship.parts),authored);
});

test('electrical feeds stay invisible in exterior entries, diagnostic warnings, outlines and cached previews',()=>{
 const ship=fixture(),electrical=C.engineTransmission(ship),drive=C.engineDriveRoutes(ship),feed=electrical.parts[0],hidden={...feed,ok:false,segments:feed.segments.map(s=>({...s,exteriorEntry:true,housing:true}))},paths=C.enginePaths,physical=C.publicJSON(electrical);
 try{C.enginePaths=()=>[hidden,...drive.parts];for(const coded of [false,true]){const mesh=G.meshParts(ship,{coded,info:{[hidden.id]:{overlap:true}}});assert.equal(mesh.ranges[hidden.id],undefined,'neither engine nor interior layers expose an electrical exterior entry');for(const p of drive.parts)assert.ok(mesh.ranges[p.id]?.length);}}
 finally{C.enginePaths=paths;}
 const hiddenLines=G.lineSet();hiddenLines.part(hidden,[255,0,0,255]);assert.equal(hiddenLines.out().pos.length,0,'an old inspection or warning cannot redraw the invisible circuit');const shaftLines=G.lineSet();shaftLines.part(drive.parts[0],[255,255,255,255]);assert.ok(shaftLines.out().pos.length>0,'mechanical path outlines remain available');
 for(const coded of [false,true]){const preview=G.meshPreview(ship,[hidden],[],{coded,incremental:true,progressive:true,revision:1});for(const name of ['preview','previewRef','previewFits','previewRefFits'])assert.equal(preview[name].ni,0,'electrical feeds have no cached preview geometry');assert.equal(preview.pending,false);}
 assert.equal(C.publicJSON(electrical),physical,'visibility never deletes or rewrites the electrical network');
});

test('core and nozzle live previews do not solve either complete route network',()=>{
 const ship=fixture(),oldPaths=C.enginePaths,oldPower=C.engineTransmission,oldDrive=C.engineDriveRoutes;
 const forbidden=()=>{throw Error('A complete route solver was called during a pointer preview');};C.enginePaths=C.engineTransmission=C.engineDriveRoutes=forbidden;
 try{const preview=G.meshPreview(ship,ship.parts.filter(p=>p.k==='engineCore'||p.k==='engine'),[],{coded:false});assert.ok(preview.preview.ni>0,'the independent core has a cheap live preview');assert.ok(preview.previewRef.ni>0,'nozzle bells remain visible in the same preview');}
 finally{C.enginePaths=oldPaths;C.engineTransmission=oldPower;C.engineDriveRoutes=oldDrive;}
});

function segmentContains(p,s,tolerance=.0002){const relative=C.sub(p,s.a),axial=C.dot(relative,s.u);if(axial<-tolerance||axial>s.l+tolerance)return false;const radius=C.lerp(s.r0,s.r1,C.clamp(axial/s.l,0,1)),radial=C.len(C.sub(relative,C.mul(s.u,axial)));return radial<=radius+tolerance;}
function assertPhysicalHousing(mesh,p){
 const rows=trianglesForPart(mesh,p.id),bounds=C.partAABB(p);assert.ok(rows.length>0);let shell=false,rib=false;
 for(const {p:point,n}of rows){assert.ok(point.every(Number.isFinite)&&n.every(Number.isFinite));assert.ok(p.segments.some(s=>segmentContains(point,s)),'every visible surface remains in the paid flat-cap cylinder union');assert.ok(point.every((v,a)=>v>=bounds[a]-.0002&&v<=bounds[a+3]+.0002),'drawing agrees with the selectable physical bounds');
  for(const s of p.segments){if(!segmentContains(point,s))continue;const delta=C.sub(point,s.a),axial=C.dot(delta,s.u),radius=C.lerp(s.r0,s.r1,C.clamp(axial/s.l,0,1)),radial=C.len(C.sub(delta,C.mul(s.u,axial)));if(radius>1e-8&&axial>.0002&&axial<s.l-.0002){shell||=Math.abs(radial/radius-.92)<.0002;rib||=Math.abs(radial/radius-1)<.0002;}}
 }
 assert.ok(shell&&rib,'the housing has a recessed cylindrical shell and full-radius physical ribs');
 const stations=new Set(rows.map(row=>{const s=p.segments[0];return (C.dot(C.sub(row.p,s.a),s.u)/s.l).toFixed(5);}));assert.ok(stations.size>8,'ribs and collars are actual mesh geometry along the run');
 const a=rows[0].p,b=rows[1].p,c=rows[2].p,normal=C.norm(C.cross(C.sub(b,a),C.sub(c,a))),center=C.mul(C.add(C.add(a,b),c),1/3),origin=C.add(center,C.mul(normal,10)),hit=C.rayPart(origin,C.mul(normal,-1),p);assert.ok(hit,'the existing route id still selects the visible housing');assert.ok(hit.t<=10.001);
}

// 2026-12-15 #114 (user「外観の縁を繋ごうとするグレーの管のような円柱」→ remove the drawing of the drive-route housings): tests 6-8 checked the drawn
// housing (its segments, layer and ribs). The housing is no longer drawn at all, so they now check that drive routes draw nothing while the paid routes stay as they are.
test('real shared-engine drive routes are not drawn and drawing leaves the paid routes unchanged',()=>{
 const ship=fixture(),authored=plain(ship.parts),network=C.engineDriveRoutes(ship),paths=plain(network.parts),mesh=G.meshParts(ship,{coded:false}),coded=G.meshParts(ship,{coded:true});assert.equal(network.parts.length,2);
 for(const p of network.parts)for(const m of [mesh,coded])assert.equal(trianglesForPart(m,p.id).length,0,'no drive-route housing triangles');
 assert.deepEqual(plain(network.parts),paths,'drawing does not move or widen the paid routes');assert.deepEqual(JSON.parse(C.publicJSON(ship.parts)),authored);
});

test('bent, exterior and diagnostic drive routes draw nothing on any layer',()=>{
 const segment=(a,b,r0,r1,external=false)=>({a,b,r0,r1,l:C.len(C.sub(b,a)),...C.frameAxis(C.sub(b,a)),...(external?{exteriorEntry:true,housing:true,structuralGap:true}:{})}),segments=[segment([10,20,30],[90,20,30],4,6),segment([90,20,30],[90,75,30],6,3,true)],ship=C.newShip({assembly:true,L:140,W:100,H:100});ship.parts=[];ship.fits=[];
 for(const ok of [true,false]){const p={id:-8000000,k:'machinery',drivetrain:true,ok,c:[90,20,30],d:12,seg:segments[0],segments,sourcePartIds:[1,2],routeId:'p1>p2'},before=plain(p),paths=C.enginePaths;C.enginePaths=()=>[p];let mesh;try{mesh=G.meshParts(ship,{coded:false});}finally{C.enginePaths=paths;}
  assert.equal((mesh.ranges[p.id]||[]).length,0);assert.deepEqual(plain(p),before);}
});
