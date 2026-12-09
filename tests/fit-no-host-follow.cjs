// Stage C of the no-recompute plan (2026-11-13; user decisions 2026-11-12 "親子関係は持たない" and 2026-11-13): a
// fitting (weapon) has no parent. Its world pose is decided only when the user places, moves, seats or slides it;
// a host moved, turned or resized, a reload or a Worker remount keep it and only judge it (supported within
// Core.FIT_SUPPORT_GAP_M, else floating). Deleting the structure under a fitting moves it along its own height
// axis onto the structure below, or leaves it where it is, floating; it is never deleted or re-attached sideways.
const assert=require('node:assert/strict'),path=require('node:path'),{test}=require('node:test');
const root=path.resolve(process.env.KS_TEST_ROOT||path.join(__dirname,'..')),{C}=require('../scripts/update-ship-examples.cjs').loadRuntime(root);
const plain=x=>JSON.parse(C.publicJSON(x)),near=(a,b,t=1e-9)=>assert.ok(Math.abs(a-b)<=t,`${a} != ${b}`);
function fixture(){const s=C.newShip({L:300,W:200,H:100,assembly:true},'Fit no follow');s.parts=[{id:1,k:'struct',form:'box',c:[100,10,0],s:[200,160,20]}];s.fits=[];s.links=[];s.armor={hull:0,cit:0};s.nextId=2;s.detail=0;return s;}
function place(s,host=1,p=[83,20,23]){const r=C.solveFitPlacement(s,{id:-1,k:'pd',p:[0,0,0],n:[0,1,0],a:2,ped:.3,assetYaw:17,mountMode:'auto'},{mode:'direct',hostId:host,hit:{p,n:[0,1,0]},geometryRevision:0,parentGeometryRevision:0});assert.equal(r.ok,true,r.error);const a=C.acceptFitPlacementResult(s,r);assert.equal(a.ok,true,a.error);return a.fit;}
const pose=f=>plain({p:f.p,n:f.n,a:f.a,tilt:f.tilt??null,frameForward:f.frameForward??null});

for(const [name,edit] of [['moved',h=>{h.c=[105,10,4];}],['turned',h=>{h.yaw=20;}],['resized',h=>{h.s=[200,160,30];}]])
 test(`a host ${name}: the fitting keeps its world pose and record, and is judged where it stands`,()=>{
  const s=fixture(),f=place(s),before=pose(f),record=C.publicJSON(f.placement);edit(s.parts[0]);C.refreshPlacementGeometry(s);C.remount(s,{keepFitPose:true});
  assert.deepEqual(pose(f),before);assert.equal(C.publicJSON(f.placement),record);
  // A reload keeps it as well.
  const L=C.deserialize(structuredClone(C.serialize(s)));C.remount(L,{keepFitPose:true});assert.deepEqual(pose(L.fits[0]),before);
 });

test('the host moved away leaves the fitting floating where it was; moved back, it is supported again',()=>{
 const s=fixture(),f=place(s),before=pose(f);s.parts[0].c=[100,-30,0];C.refreshPlacementGeometry(s);C.remount(s,{keepFitPose:true});assert.deepEqual(pose(f),before);assert.equal(f.float,true);
 s.parts[0].c=[100,10,0];C.refreshPlacementGeometry(s);C.remount(s,{keepFitPose:true});assert.deepEqual(pose(f),before);assert.equal(f.float,false);
});

test('repeated remounts write nothing: no re-cast of the stored position (the Subjugator jitter)',()=>{
 const s=fixture();s.fits.push({id:9,k:'pd',p:[150,20,-40],n:[0,1,0],a:2,ped:.3});C.remount(s,{keepFitPose:true});const once=C.publicJSON(s.fits);for(let i=0;i<3;i++){C.remount(s,{keepFitPose:true});assert.equal(C.publicJSON(s.fits),once);}
 const L=C.deserialize(structuredClone(C.serialize(s)));C.remount(L,{keepFitPose:true});assert.deepEqual(plain(L.fits[0].p),[150,20,-40]);
});

test('deleting the structure under a fitting moves it down its height axis onto the structure below',()=>{
 const s=fixture();s.parts.push({id:2,k:'struct',form:'box',c:[80,26,20],s:[20,20,12]});s.nextId=3;C.refreshPlacementGeometry(s);
 const f=place(s,2,[80,32,20]);assert.equal(f.host,2);const r=C.removeParts(s,[2]);assert.equal(r.ok,true);
 assert.equal(s.fits.length,1,'not deleted');const g=s.fits[0];near(g.p[0],80);near(g.p[2],20);near(g.p[1],20,1e-6);assert.equal(g.host,1);assert.equal(r.removedFits.length,0);
});

test('deleting the structure under a fitting with nothing below leaves it where it is, floating (a warning)',()=>{
 const s=fixture();s.parts.push({id:2,k:'struct',form:'box',c:[260,10,0],s:[40,40,20]});s.nextId=3;C.refreshPlacementGeometry(s);
 const f=place(s,2,[260,20,0]),before=plain(f.p);const r=C.removeParts(s,[2]);assert.equal(r.ok,true);assert.equal(s.fits.length,1,'not deleted');assert.deepEqual(plain(s.fits[0].p),before);
 C.remount(s,{keepFitPose:true});assert.equal(s.fits[0].float,true);assert.deepEqual(plain(s.fits[0].p),before);
});

// Regression review 2026-11-13: a weapon WITHOUT a host (example and legacy fittings) standing on a deleted structure
// drops onto the structure below too; the drop never reaches beyond the removed structure's own depth.
test('deleting the structure under a hostless weapon drops it onto the structure below',()=>{
 const s=fixture();s.parts.push({id:2,k:'struct',form:'box',c:[80,26,20],s:[20,20,12]});s.nextId=3;s.fits.push({id:9,k:'pd',p:[80,32,20],n:[0,1,0],a:2,ped:.3});C.remount(s);
 assert.equal(s.fits[0].host,undefined);const r=C.removeParts(s,[2]);assert.equal(r.ok,true);assert.equal(s.fits.length,1);near(s.fits[0].p[1],20,1e-6);near(s.fits[0].p[0],80);
});
test('a mirrored template keeps the tilt of a sloped non-turret fitting mirrored',()=>{
 const f={id:1,k:'cmsl',p:[10,5,8],n:C.norm([0,1,.3]),tilt:C.norm([0,1,.3]),a:2,placement:{mode:'direct',modelVersion:C.PLACEMENT_MODEL_VERSION}},m=C.assemblyMirrorFit(f);
 if(!C.fitCanRotate(f)){near(m.tilt[2],-f.tilt[2]);near(m.tilt[1],f.tilt[1]);}
});

// Physics review 2026-11-13: a pedestalled gun on a sloped structure keeps no support block when it is left floating,
// and one whose structure sits on another drops onto it and is mounted there.
test('a pedestalled gun left floating by a deletion keeps no support; dropped onto a lower structure it is mounted there',()=>{
 const make=withBase=>{const s=C.newShip({L:300,W:200,H:100,assembly:true},'Pedestal delete');s.parts=withBase?[{id:1,k:'struct',form:'box',c:[100,10,0],s:[200,160,20]}]:[];s.parts.push({id:2,k:'struct',form:'box',c:[100,40,0],s:[60,40,20],pitch:20});s.fits=[];s.links=[];s.armor={hull:0,cit:0};s.nextId=3;s.detail=0;C.refreshPlacementGeometry(s);
  const hit=C.rayPart([100,200,0],[0,-1,0],s.parts.find(p=>p.id===2)),r=C.solveFitPlacement(s,{id:-1,k:'triple70',p:[0,0,0],n:[0,1,0],a:2,ped:2,mountMode:'top'},{mode:'direct',hostId:2,hit:{p:Array.from(hit.p),n:Array.from(hit.n)},geometryRevision:0,parentGeometryRevision:0});assert.equal(r.ok,true,r.error);C.acceptFitPlacementResult(s,r);return s;};
 const a=make(false);assert.ok(a.fits[0].mountSupport,'a support on the slope');C.removeParts(a,[2]);C.remount(a,{keepFitPose:true});assert.equal(a.fits[0].float,true);assert.equal(a.fits[0].mountSupport,undefined);assert.equal(a.fits[0].base,0);assert.equal(a.fits[0].low,0);/* pedVol keeps only the manual pedestal (ped 2) */
 const b=make(true),r=C.removeParts(b,[2]);assert.ok(r.reparented.some(q=>q.list==='fits'),'dropped and mounted');near(b.fits[0].p[1],20,1e-6);assert.equal(b.fits[0].host,1);C.remount(b,{keepFitPose:true});assert.equal(b.fits[0].float,false);
});

// ---- Stage C high review (2026-11-13) regressions ----
const r3=v=>Array.from(v).map(x=>+x.toFixed(3));
test('a roof added above a kept fitting does not make it float (the seat probe is local)',()=>{
 const s=fixture();C.refreshPlacementGeometry(s);s.fits.push({id:9,k:'pd',p:[100,20,0],n:[0,1,0],a:2,ped:.3});C.remount(s);const f=s.fits[0];assert.equal(f.float,false);
 s.parts.push({id:2,k:'struct',form:'box',c:[100,40,0],s:[30,30,4]});C.refreshPlacementGeometry(s);C.remount(s,{keepFitPose:true});assert.deepEqual(r3(f.p),[100,20,0]);assert.equal(f.float,false);
});
test('an embedded launcher and a reference turret keep their pose on a keep remount when their structure moves',()=>{
 const wall=()=>{const s=C.newShip({L:300,W:200,H:100,assembly:true},'k');s.parts=[{id:1,k:'struct',form:'box',c:[100,30,0],s:[100,60,60]}];s.fits=[];s.links=[];s.armor={hull:0,cit:0};s.nextId=2;s.detail=0;C.refreshPlacementGeometry(s);return s;};
 {const s=wall();s.fits.push({id:5,k:'shipMsl',p:[150,30,0],n:[1,0,0],tilt:[1,0,0],a:0,ped:0,launcherEmbedded:true});C.remount(s);const g=s.fits[0];const p0=r3(g.p);
  s.parts[0].c=[100,30,20];C.refreshPlacementGeometry(s);C.remount(s,{keepFitPose:true});assert.deepEqual(r3(g.p),p0,'embedded launcher does not follow');}
 {const s=wall();s.fits.push({id:7,k:'refVen',p:[100,61,0],a:2,mountAxis:2,mountOffset:1,ped:0});C.remount(s);const g=s.fits[0];assert.equal(g.float,false);assert.deepEqual(r3(g.p),[100,61,0]);
  C.remount(s,{keepFitPose:true});assert.equal(g.float,false,'its own seat supports it');s.parts[0].c=[100,25,0];C.refreshPlacementGeometry(s);C.remount(s,{keepFitPose:true});assert.deepEqual(r3(g.p),[100,61,0],'reference turret does not follow');assert.equal(g.float,true);}
});
for(const roll of [0,12,25])test(`deleting the structure under a fitting drops it onto a sloped surface below (roll ${roll}°)`,()=>{
 const s=fixture();s.parts[0].roll=roll;s.parts.push({id:2,k:'struct',form:'box',c:[100,30,0],s:[60,40,20]});s.nextId=3;C.refreshPlacementGeometry(s);s.fits.push({id:9,k:'pd',p:[100,40,0],n:[0,1,0],a:2,ped:.3});C.remount(s);const f=s.fits[0];
 const r=C.removeParts(s,[2]);assert.ok(r.reparented.some(q=>q.list==='fits'&&q.fitId===9));assert.equal(f.float,false);assert.ok(f.p[1]<25,'it moved down');
 C.refreshPlacementGeometry(s);C.remount(s,{keepFitPose:true});assert.equal(f.float,false,'and stays supported after a reload remount');
});
test('deleting a structure drops a fitting onto the procedural hull below it',()=>{
 const s=C.newShip({L:600,W:400,H:120,plan:'rect',sec:'rect'},'hull');s.parts=[{id:1,k:'struct',form:'box',c:[300,130,0],s:[40,40,20]}];s.fits=[];s.nextId=2;s.detail=0;C.refreshPlacementGeometry(s);
 s.fits.push({id:5,k:'pd',p:[300,140,0],n:[0,1,0],a:2,ped:.3});C.remount(s);C.removeParts(s,[1]);const f=s.fits[0];assert.equal(f.float,false);near(f.p[1],C.rayEnv(s,[300,500,0],[0,-1,0],{}).p[1],1e-6);
});
test('the drop reach is the depth of the structure the fitting stood on, not of other structures deleted with it; a floating fitting keeps no host',()=>{
 for(const bulk of [false,true]){const s=fixture();s.parts[0].c=[200,10,0];s.parts[0].s=[100,160,20];s.parts.push({id:2,k:'struct',form:'box',c:[80,21,20],s:[20,12,2]},{id:4,k:'struct',form:'box',c:[80,-60,20],s:[40,40,10]},{id:3,k:'struct',form:'box',c:[260,10,80],s:[20,20,200]});s.nextId=5;C.refreshPlacementGeometry(s);
  s.fits.push({id:9,k:'pd',p:[80,22,20],n:[0,1,0],a:2,ped:.3,host:2});C.remount(s);C.removeParts(s,bulk?[2,3]:[2]);const f=s.fits[0];assert.deepEqual(r3(f.p),[80,22,20]);assert.equal(f.float,true);assert.equal(f.host,undefined,'no dangling host id');}
});
test('mirroring a ship launcher flips its tilt once (n and tilt agree)',()=>{
 const t=C.norm([0,1,.3]),m=C.assemblyMirrorFit({id:1,k:'shipMsl',p:[10,5,8],n:t.slice(),tilt:t.slice(),a:2});assert.ok(m.tilt[2]<0);assert.deepEqual(r3(m.tilt),r3(m.n));
});

// Physics review (2026-11-13): user-placed (anchored) weapons drop like any other onto a sloped structure or the hull.
{
 const place=(S,host,hitPart,k,x)=>{const top=C.rayPart([x,500,0],[0,-1,0],hitPart);const r=C.solveFitPlacement(S,{id:-1,k,p:[0,0,0],n:[0,1,0],a:2,ped:.3},{mode:'direct',hostId:host,hit:{p:Array.from(top.p),n:Array.from(C.norm(top.n))},geometryRevision:0,parentGeometryRevision:0});assert.equal(r.ok,true,r.error);return C.acceptFitPlacementResult(S,r);};
 for(const roll of [0,12])for(const k of ['pd','triple70'])test(`a user-placed ${k} drops onto a structure rolled ${roll}° when the one under it is deleted`,()=>{
  const s=C.newShip({L:300,W:200,H:100,assembly:true},'a');s.parts=[{id:1,k:'struct',form:'box',c:[100,10,0],s:[200,160,20],roll},{id:2,k:'struct',form:'box',c:[100,30,0],s:[60,40,20]}];s.fits=[];s.links=[];s.armor={hull:0,cit:0};s.nextId=10;s.detail=0;
  const S=C.deserialize(JSON.parse(JSON.stringify(C.serialize(s))));C.refreshPlacementGeometry(S);place(S,2,S.parts[1],k,100);const r=C.removeParts(S,[2]),g=S.fits[0];
  assert.ok(r.reparented.some(q=>q.list==='fits'),'dropped');assert.equal(g.float,false);assert.equal(g.host,1);assert.ok(g.p[1]<21,'landed on the lower structure');
  C.refreshPlacementGeometry(S);C.remount(S,{keepFitPose:true});assert.equal(S.fits[0].float,false,'still supported after a load remount');});
 for(const k of ['pd','triple70'])test(`a user-placed ${k} drops onto the procedural hull as an ordinary hull fitting`,()=>{
  const s=C.newShip({L:600,W:400,H:120,plan:'rect',sec:'rect'},'hull');s.parts=[{id:1,k:'struct',form:'box',c:[300,130,0],s:[40,40,20]}];s.fits=[];s.nextId=2;s.detail=0;
  const S=C.deserialize(JSON.parse(JSON.stringify(C.serialize(s))));C.refreshPlacementGeometry(S);place(S,1,S.parts[0],k,300);C.removeParts(S,[1]);const g=S.fits[0];
  assert.equal(g.float,false);near(g.p[1],120,1e-6);assert.equal(g.placement,undefined);C.remount(S,{keepFitPose:true});assert.equal(S.fits[0].float,false);});
}

// Stage C high review 3 (2026-11-14).
test('H-A: an embedded launcher whose body does not fit inside its wall stays floating on a load remount',()=>{
 for(const t of [0.2,2]){const s=fixture();s.parts=[{id:1,k:'struct',form:'box',c:[100,30,0],s:[100,t,60]}];C.refreshPlacementGeometry(s);/* the reviewer's probe p3 */s.fits.push({id:5,k:'shipMsl',p:[100,30,t/2],n:[0,0,1],tilt:[0,0,1],a:4,ped:0,launcherEmbedded:true});C.remount(s);
  const g=s.fits[0];assert.equal(g.float,true,'seated: floating ('+t+' m wall)');C.remount(s,{keepFitPose:true});assert.equal(s.fits[0].float,true,'kept: still floating ('+t+' m wall)');}
});
// User decision 2026-11-20 (the Mandator II launch racks sit on 44 m blocks, the launcher body is 50 m deep; asked and answered
// 「埋め込み式ランチャーはそれでいい」, and「外装は構造物パーツが違くても繋がってるなら同じ船体として一つのまとまり」): the body of an embedded
// launcher may reach past the part it is set in when what lies behind is hull or structure too. The H-A case above (nothing behind
// the wall) still floats.
test('an embedded launcher set in a thin wall is supported when another structure fills the space behind the wall',()=>{
 for(const t of [0.2,2]){const s=fixture();s.parts=[{id:1,k:'struct',form:'box',c:[100,30,0],s:[100,t,60]},{id:2,k:'struct',form:'box',c:[100,30,-t/2-40],s:[100,80,60]}];s.nextId=3;C.refreshPlacementGeometry(s);
  s.fits.push({id:5,k:'shipMsl',p:[100,30,t/2],n:[0,0,1],tilt:[0,0,1],a:4,ped:0,launcherEmbedded:true});C.remount(s);
  const g=s.fits[0];assert.equal(g.float,false,'seated: supported ('+t+' m wall with a block behind)');C.remount(s,{keepFitPose:true});assert.equal(s.fits[0].float,false,'kept: still supported ('+t+' m wall)');}
});
const PED_BIG='ball720';/* a pedestal fitting with a footprint as large as the tower bridge's (r 22 m; regression review 2026-12-09) */const PED_KIND='trc';/* 2026-12-09 #88: a fitting that stands on a pedestal and is drawn without a model (the tractor projector), in place of the retired bridge fits */assert.ok(C.FITS[PED_KIND]&&!C.FITS[PED_KIND].retired&&C.fitHasPedestal(PED_KIND));
test('H-B: a roof added above a kept bridge module changes neither its base nor its origin',()=>{
 for(const k of ['brS','brT']){if(!C.FITS[k])continue;const s=fixture();C.refreshPlacementGeometry(s);s.fits.push({id:9,k,p:[100,20,0],n:[0,1,0],a:2});C.remount(s);const f=s.fits[0],base=f.base,o=JSON.stringify(C.fitOrigin(f));
  s.parts.push({id:3,k:'struct',form:'box',c:[100,62,0],s:[60,60,4]});C.refreshPlacementGeometry(s);C.remount(s,{keepFitPose:true});const g=s.fits[0];near(g.base,base,1e-9);assert.equal(JSON.stringify(C.fitOrigin(g).map(v=>+v.toFixed(9))),JSON.stringify(JSON.parse(o).map(v=>+v.toFixed(9))),k+' origin');}/* base is derived: compared within 1e-9 (the kept window starts at a different height) */
});
test('M-A: a reference turret mounted with an offset drops with its offset onto the structure below',()=>{
 const s=fixture();s.parts.push({id:2,k:'struct',form:'box',c:[100,30,0],s:[40,20,20]});s.nextId=3;C.refreshPlacementGeometry(s);s.fits.push({id:7,k:'refVen',p:[100,41,0],a:2,mountAxis:2,mountOffset:1,ped:0});C.remount(s);
 const r=C.removeParts(s,[2]),g=s.fits[0];assert.ok(r.reparented.some(q=>q.list==='fits'&&q.fitId===7));near(g.p[1],21,1e-6);C.remount(s,{keepFitPose:true});assert.equal(s.fits[0].float,false);
});
// Stage C high review 4 (H-B'): a pedestal fitting on a slope keeps its base, origin and mass through save, load and
// two keep remounts (the footprint window does not depend on values a load resets).
test("H-B': a pedestal fitting on a sloped structure is unchanged by save, load and repeated load remounts",()=>{
 /* 2026-12-09 #88 (user「小型艦橋、塔型艦橋、大型司令部も廃止」): the bridge fits no longer survive a load (they become structures), so the
    pedestal fitting under test is now PED_KIND, a turret that stands on a pedestal; was brS and brT. The property checked is unchanged. */
 for(const k of [PED_KIND,PED_BIG])for(const roll of [12,25]){const s=fixture();s.parts[0].roll=roll;C.refreshPlacementGeometry(s);const top=C.rayPart([100,500,0],[0,-1,0],s.parts[0]);s.fits.push({id:9,k,p:Array.from(top.p),n:[0,1,0],a:2});C.remount(s);
  const f=s.fits[0],want=JSON.stringify([+f.base.toFixed(6),C.fitOrigin(f).map(v=>+v.toFixed(6))]),mass=C.computeStats(s).mass;
  const L=C.deserialize(JSON.parse(JSON.stringify(C.serialize(s))));for(let i=0;i<2;i++){C.remount(L,{keepFitPose:true});const g=L.fits[0];assert.equal(JSON.stringify([+g.base.toFixed(6),C.fitOrigin(g).map(v=>+v.toFixed(6))]),want,`${k} ${roll}° pass ${i+1}`);}
  near(C.computeStats(L).mass,mass,1e-6*mass);}
});
// Physics review (2026-11-14): a user-placed gun dropped onto a sloped structure is exactly the gun placed there directly
// (position, axis, base/low, pedestal support volume, ship mass, frame).
test('a triple70 dropped onto a 12° slope equals the same gun placed there directly',()=>{
 const mk=()=>{const s=C.newShip({L:300,W:200,H:100,assembly:true},'a');s.parts=[{id:1,k:'struct',form:'box',c:[100,10,0],s:[200,160,20],roll:12},{id:2,k:'struct',form:'box',c:[100,30,0],s:[60,40,20]}];s.fits=[];s.links=[];s.armor={hull:0,cit:0};s.nextId=10;s.detail=0;const S=C.deserialize(JSON.parse(JSON.stringify(C.serialize(s))));C.refreshPlacementGeometry(S);return S;};
 const place=(S,host,part)=>{const top=C.rayPart([100,500,0],[0,-1,0],part),r=C.solveFitPlacement(S,{id:-1,k:'triple70',p:[0,0,0],n:[0,1,0],a:2,ped:.3},{mode:'direct',hostId:host,hit:{p:Array.from(top.p),n:Array.from(C.norm(top.n))},geometryRevision:0,parentGeometryRevision:0});assert.equal(r.ok,true,r.error);C.acceptFitPlacementResult(S,r);};
 const look=S=>{const f=S.fits[0],st=C.computeStats(S);return JSON.stringify({p:f.p.map(v=>+v.toFixed(6)),a:f.a,base:+(f.base||0).toFixed(6),low:+(f.low||0).toFixed(6),support:+C.turretSupportGeometry(f).volume.toFixed(3),pedVol:+st.pedVol.toFixed(3),mass:+st.mass.toFixed(3),ff:f.frameForward,float:!!f.float});};
 const A=mk();place(A,2,A.parts[1]);C.removeParts(A,[2]);C.refreshPlacementGeometry(A);const B=mk();B.parts=B.parts.filter(p=>p.id!==2);C.refreshPlacementGeometry(B);place(B,1,B.parts[0]);
 assert.equal(look(A),look(B));
});
// Stage C high review 5 (H-C): a bridge module on a deck edge over a lower deck, and on slopes beyond 45°, keeps its
// base, low, slope, origin and mass through save and load (the kept measurement equals the seating one).
test('H-C / M-D: a bridge module on a deck edge over a lower deck, on 50° / 40° slopes, under an overhang and beside a wall keeps its figures through save and load',()=>{
 const cases={edgeOverLower:{parts:[{id:1,k:'struct',form:'box',c:[100,100,0],s:[40,160,20]},{id:2,k:'struct',form:'box',c:[100,10,0],s:[200,160,20]}],x:118},roll50:{parts:[{id:1,k:'struct',form:'box',c:[100,10,0],s:[200,160,20],roll:50}],x:100},roll40:{parts:[{id:1,k:'struct',form:'box',c:[100,10,0],s:[200,160,20],roll:40}],x:100},/* high review 6 (M-D): a slab over open air above part of the footprint, present when placed */overhangAtSeat:{parts:[{id:1,k:'struct',form:'box',c:[100,10,0],s:[200,160,20]},{id:2,k:'struct',form:'box',c:[140,36,0],s:[60,60,2]}],x:100},/* physics review: a footprint partly inside a wall beside the seat */wallBeside:{parts:[{id:1,k:'struct',form:'box',c:[100,10,0],s:[200,160,20]},{id:2,k:'struct',form:'box',c:[125,40,0],s:[20,60,40]}],x:100}};
 const st=f=>JSON.stringify([+f.base.toFixed(6),+f.low.toFixed(6),+f.slope.toFixed(6),!!f.float,+C.fitOrigin(f)[1].toFixed(6)]);
 for(const kind of [PED_KIND,PED_BIG])for(const [name,c] of Object.entries(cases)){const s=C.newShip({L:300,W:200,H:100,assembly:true},'p');s.parts=JSON.parse(JSON.stringify(c.parts));s.fits=[];s.links=[];s.armor={hull:0,cit:0};s.nextId=3;s.detail=0;C.refreshPlacementGeometry(s);
  const top=C.rayEnv(s,[c.x,500,0],[0,-1,0],{structOnly:true});s.fits.push({id:9,k:kind/* 2026-12-09 #88: was 'brS' (retired; it no longer survives a load) */,p:Array.from(top.p),n:[0,1,0],a:2,ped:.3});C.remount(s);const want=st(s.fits[0]),m0=C.computeStats(s).mass;
  const L=C.deserialize(JSON.parse(JSON.stringify(C.serialize(s))));C.syncCompartments(L);C.remount(L,{keepFitPose:true});assert.equal(st(L.fits[0]),want,kind+' '+name);near(C.computeStats(L).mass,m0,1e-6*m0);}
});

// 2026-11-14 user decision: a weapon that cannot function gives no performance. A fitting whose seat is an ungrounded
// (red) structure counts as floating, like engines and sensors on a body that is not grounded; grounded again, it works.
for(const anchored of [false,true])test(`a ${anchored?'placed (anchored)':'plain'} weapon on an ungrounded structure does not function; grounded again it does`,()=>{
 const s=C.newShip({L:300,W:200,H:100,assembly:true},'loose');Object.assign(s,{parts:[{id:1,k:'struct',form:'box',c:[100,10,0],s:[200,160,20]}],fits:[],hatches:[],links:[],groups:[],nextId:2,autoHabitation:false,detail:0});s.armor={hull:0,cit:0};C.refreshPlacementGeometry(s);
 const hit=C.rayPart([100,500,0],[0,-1,0],s.parts[0]),c=[100,hit.p[1]+5,0],r=C.solvePlacement(s,{id:2,k:'struct',form:'box',c,s:[40,40,10],yaw:0},{mode:'horizontal',parentStructureId:1,position:c,hit:{p:Array.from(hit.p),n:Array.from(hit.n)},contactFit:'cut',contactSide:'bottom'});assert.equal(r.ok,true,r.error);s.parts.push(r.part);s.nextId=3;C.refreshPlacementGeometry(s);
 const top=C.rayPart([100,500,0],[0,-1,0],s.parts[1]);if(anchored)place(s,2,Array.from(top.p));else{s.fits.push({id:9,k:'pd',p:Array.from(top.p),n:[0,1,0],a:2,ped:.3});s.nextId=10;}C.remount(s,{keepFitPose:true});
 const f=s.fits[0],working=C.computeStats(s);assert.equal(f.float,false);assert.equal(working.floatFits||0,0);const p0=JSON.stringify(f.p);
 // The deck is moved away: the structure under the weapon is no longer grounded.
 s.parts[0].c=[100,-300,0];s._cache=null;C.refreshPlacementGeometry(s);C.remount(s,{keepFitPose:true});
 assert.equal(s.parts[1]._placementError,'contact-zero','the structure is red');assert.equal(f.float,true,'the weapon counts as floating');assert.equal(f._onLoose,true);assert.equal(JSON.stringify(f.p),p0,'it is not moved');
 const idle=C.computeStats(s);assert.equal(idle.floatFits,1);assert.ok((idle.aa||0)<(working.aa||0)||(idle.weaponCrew||0)<(working.weaponCrew||0),'it gives no performance');
 const G={warnings:[]};C.groundingStats(s,G);assert.deepEqual(Array.from(G.ungrounded.fits),[f.id],'reported as standing on ungrounded structures');
 // Grounded again: it functions again, where it was.
 s.parts[0].c=[100,10,0];s._cache=null;C.refreshPlacementGeometry(s);C.remount(s,{keepFitPose:true});assert.equal(f.float,false);assert.equal(f._onLoose,undefined);assert.equal(JSON.stringify(f.p),p0);assert.equal(C.computeStats(s).floatFits||0,0);
});
// 2026-11-20 (regression review of 636cac3 asked for the negative case): the block behind the wall does not reach the far end of
// the launcher's body. The body (2.4 m deep for this small launcher) then ends in empty space, and the launcher floats as it does behind a bare wall.
test('an embedded launcher whose body ends in empty space behind the wall still floats',()=>{
 const s=fixture(),t=.2;s.parts=[{id:1,k:'struct',form:'box',c:[100,30,0],s:[100,t,60]},{id:2,k:'struct',form:'box',c:[100,30,-t/2-.25],s:[100,.5,60]}];s.nextId=3;C.refreshPlacementGeometry(s);assert.ok(C.launcherGeometry({id:5,k:'shipMsl',p:[100,30,t/2],n:[0,0,1],tilt:[0,0,1],a:4,ped:0,launcherEmbedded:true}).bodySize[0]>1.5,'the body (2.4 m deep) is deeper than the wall and block together (0.7 m)');
 s.fits.push({id:5,k:'shipMsl',p:[100,30,t/2],n:[0,0,1],tilt:[0,0,1],a:4,ped:0,launcherEmbedded:true});C.remount(s);
 assert.equal(s.fits[0].float,true,'a 0.5 m block behind a 0.2 m wall does not hold a body that reaches further back');
});
