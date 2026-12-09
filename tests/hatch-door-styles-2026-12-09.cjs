'use strict';
/* 2026-12-09 #87 (user 2026-12-07「運用甲板のハッチを左右開き、上下開き、そして車両の投下に便利なフラップドアを追加して」, and asked what the flap
   changes:「車両はフラップ必須」): the armoured door of an operations-deck opening has a style — two leaves parting sideways, two leaves
   parting up and down, or one flap — and a ship puts vehicles down only when one of its openings has a flap door. */
const test=require('node:test'),assert=require('node:assert/strict'),path=require('path');
const root=path.resolve(process.env.KS_TEST_ROOT||path.join(__dirname,'..')),{C,R}=require(path.join(root,'scripts/update-ship-examples.cjs')).loadRuntime(root);
const near=(a,b,e=1e-6,m='')=>assert.ok(Math.abs(a-b)<=e,`${m}: ${a} vs ${b}`);
const mk=()=>{const s=C.newShip({L:400,W:200,H:200,assembly:true},'Doors');s.parts=[{id:1,k:'struct',form:'box',yaw:0,pitch:0,roll:0,c:[0,0,0],s:[200,80,40]}];s.fits=[];s.hatches=[];s.nextId=2;
 C.placePart(s,'hangar',[0,14,20],30,{room:[60,40,12]},false);const p=s.parts.find(q=>q.k==='hangar');for(const f of ['top','stbd'])assert.ok(C.setAviationSurfaceMode(s,p,f,'open'),f);C.computeStats(s);
 const top=s.hatches.find(h=>h.face==='top'),side=s.hatches.find(h=>h.face==='stbd');for(const h of [top,side]){h.motion='slide';h.open=0;}return {s,p,top,side};};

test('a door saved without a style keeps the split it had: sideways on a top face, up and down on an upright one',()=>{
 const {s,top,side}=mk();assert.equal(C.hatchDoorStyle(s,top),'lr');assert.equal(C.hatchDoorStyle(s,side),'ud');
 const a=C.slidingHatchSpec(s,top),b=C.slidingHatchSpec(s,side);assert.equal(a.slideAxis,2);assert.equal(a.swapped,false);assert.equal(b.slideAxis,1);assert.equal(b.swapped,false);
 top.door='lr';side.door='ud';assert.deepEqual({...C.slidingHatchSpec(s,top),axes:0,b:0},{...a,axes:0,b:0},'naming the old split changes nothing');assert.equal(C.slidingHatchSpec(s,side).travel,b.travel);
 const fixed={...top,motion:'fixed'};assert.equal(C.hatchDoorStyle(s,fixed),null,'an opening with no door has no style');assert.equal(C.hatchDoorStyle(s,{...top,door:'nonsense'}),'lr');
});

test('the leaves part along the named direction on every face',()=>{
 const {s,top,side}=mk(),bt=C.openingBounds(s,top),bs=C.openingBounds(s,side);
 // top face (normal +y): sideways = port/starboard (z), up-and-down = fore and aft (x)
 top.door='lr';assert.equal(C.slidingHatchSpec(s,top).slideAxis,2);top.door='ud';let sp=C.slidingHatchSpec(s,top);assert.equal(sp.slideAxis,0);assert.ok(Math.abs(sp.travel-(bt[3]-bt[0])/2)<1e-9);
 // starboard face (normal +z): sideways = fore and aft (x), up-and-down = y
 side.door='ud';assert.equal(C.slidingHatchSpec(s,side).slideAxis,1);side.door='lr';sp=C.slidingHatchSpec(s,side);assert.equal(sp.slideAxis,0);assert.ok(Math.abs(sp.travel-(bs[3]-bs[0])/2)<1e-9);
 // two leaves, split at the middle of the travel axis, each on its own side
 for(const [h,d,ax,b] of [[top,'lr',2,bt],[top,'ud',0,bt],[side,'lr',0,bs],[side,'ud',1,bs]]){h.door=d;const panels=C.slidingHatchPanels(s,h),mid=(b[ax]+b[ax+3])/2;assert.equal(panels.length,2,d);
  for(const q of panels){assert.equal(q.axis,ax);assert.ok(q.tris.length>0);for(let i=ax;i<q.tris.length;i+=3)assert.ok((q.tris[i]-mid)*q.side>=-1e-4,`${h.face} ${d}: a leaf stays on its side`);}}
});

test('the opening clears in step with the door, and the whole opening is the same whatever the door',()=>{
 const {s,top,side}=mk();for(const h of [top,side]){delete h.door;const full=C.hatchOpenArea(s,h,1);assert.ok(full>100);
  for(const d of ['lr','ud','flap']){h.door=d;assert.ok(Math.abs(C.hatchOpenArea(s,h,1)-full)<1e-6*full,h.face+' '+d);assert.equal(C.hatchOpenArea(s,h,0),0);for(const o of [.25,.5,.75])assert.ok(Math.abs(C.hatchOpenArea(s,h,o)-full*o)<1e-6*full,`${h.face} ${d} ${o}`);}}
});

test('the flap is one leaf hinged on the low edge (the aft edge on a top face) and swings outward',()=>{
 const {s,top,side}=mk();
 for(const [h,u,ax] of [[side,1,2],[top,0,1]]){h.door='flap';const b=C.openingBounds(s,h),sp=C.slidingHatchSpec(s,h),panels=C.slidingHatchPanels(s,h);assert.equal(sp.flap,true);assert.equal(sp.slideAxis,u);assert.ok(Math.abs(sp.travel-(b[u+3]-b[u]))<1e-9,'the leaf spans the opening');
  assert.equal(panels.length,1);const f=panels[0].flap;assert.equal(f.u,u);assert.equal(f.ax,ax);assert.ok(Math.abs(f.u0-b[u])<1e-6,'hinged on the low edge');assert.equal(f.sign,1);
  // closed: where the skin was; the hinge line stays put at every opening; the far edge swings out along the face's normal
  const far=[0,0,0];far[u]=b[u+3];far[ax]=f.ax0;const hinge=[0,0,0];hinge[u]=f.u0;hinge[ax]=f.ax0;
  assert.deepEqual(C.flapPoint(far,f,0).map(v=>+v.toFixed(9)),far.map(v=>+v.toFixed(9)));for(const o of [0,.3,1])assert.deepEqual(C.flapPoint(hinge,f,o).map(v=>+v.toFixed(9)),hinge.map(v=>+v.toFixed(9)));
  const w=b[u+3]-b[u],half=C.flapPoint(far,f,90/105);assert.ok(Math.abs(half[ax]-(f.ax0+w))<1e-6&&Math.abs(half[u]-f.u0)<1e-6,'square to the face at 90 degrees, a leaf length out');
  const open=C.flapPoint(far,f,1);assert.ok(open[ax]>f.ax0&&open[u]<f.u0,'fully open it hangs past square, as a ramp');assert.ok(Math.abs(Math.hypot(open[u]-f.u0,open[ax]-f.ax0)-w)<1e-6,'the leaf keeps its length');
  const T=C.rotatedFlap(panels[0].tris,f,1);assert.equal(T.length,panels[0].tris.length);}
});

test('the style is saved with the design and comes back',()=>{
 const {s,top,side}=mk();top.door='ud';side.door='flap';const back=C.deserialize(JSON.parse(JSON.stringify(C.serialize(s))));
 assert.equal(back.hatches.find(h=>h.face==='top').door,'ud');assert.equal(back.hatches.find(h=>h.face==='stbd').door,'flap');assert.equal(C.hatchDoorStyle(back,back.hatches.find(h=>h.face==='stbd')),'flap');
 const o=JSON.parse(JSON.stringify(C.serialize(s)));o.hatches.find(h=>h.face==='top').door='sideways';assert.equal(C.deserialize(o).hatches.find(h=>h.face==='top').door,undefined,'an unknown style is not kept');
});

/* 2026-12-09, the user after seeing the first rule:「基本揚陸作戦はシャトルや舟艇を挟むので別に船にフラップドアがついて無くても問題はない。直接降下して下すシャトルや
   舟艇、アサルトシップなどには必要」. So a carrier's vehicles go down in its transports whatever its doors are (the first version of this test
   held them aboard without a flap: that expectation is withdrawn), and the flap is recorded for a vessel that goes down itself. */
test('a carrier puts its vehicles down by transport whatever its doors are; the flap is recorded in the design and fleet figures',()=>{
 const {s,side}=mk();s.groundForces=[{id:'g1',name:'車両隊 1',kind:'vehicle',dims:[6,3,3],count:2}];
 let S=C.computeStats(s);const before=JSON.stringify([S.aviation.lift,S.aviation.vehicles]);assert.equal(S.aviation.flapDoor,false);assert.equal(R.designInfo(S,C.fleetProfile(S,s.name,s)).stow.flap,0);
 assert.equal(S.canLand,false,'no design lands by itself today');assert.equal(S.warnings.some(w=>/フラップドアがありません/.test(w.text)),false,'a carrier is not told to fit a flap');
 side.door='flap';S=C.computeStats(s);assert.equal(S.aviation.flapDoor,true);assert.equal(R.designInfo(S,C.fleetProfile(S,s.name,s)).stow.flap,1);
 assert.equal(JSON.stringify([S.aviation.lift,S.aviation.vehicles]),before,'the lift and the vehicles are the same with and without a flap');assert.equal('flap' in S.aviation.lift,false);
 assert.equal(C.stowLoad.length,3,'stowage takes no flap');
});
test('a door that carries its own outer plates keeps the split it was drawn with',()=>{
 const {s,side}=mk();side.door='flap';assert.equal(C.hatchDoorStyle(s,side),'flap');side.skinAsset='x';assert.equal(C.hatchDoorStyle(s,side),'ud');assert.equal(C.hasFlapDoor(s),false);
});

/* ---- added after the reviews (2026-12-09) ---- */
test('an opening owned by a hull structure takes the style, and loses it with 「扉なし」 (regression review: the local copy was not followed)',()=>{
 const s=C.newShip({L:100,W:60,H:40,sec:'rect',plan:'rect',bowW:1,bowH:1,stern:1},'Owned');s.autoHabitation=false;s.armor.hull=0;
 const bay=C.placePart(s,'hangar',[50,30,0],20,{room:[30,20,20],autoFit:false,allowOverlap:true},false),h0=C.openBay(s,bay,'top','open');C.syncCompartments(s);const owner=C.ensurePrimaryHull(s);C.syncCompartments(s);
 const h=s.hatches.find(q=>q.id===h0.id),local=()=>owner.hullData.hatches.find(q=>q.id===h.hullHatch);assert.equal(h.hullOwner,owner.id);
 h.motion='slide';h.open=1;const full=C.hatchOpenArea(s,h,1);assert.ok(full>0);
 for(const d of ['flap','ud','lr']){h.door=d;C.syncCompartments(s);assert.equal(local().door,d,d);assert.equal(C.hatchDoorStyle(C.hullStructureShip?C.hullStructureShip(s,owner):s,local()),d);near(C.hatchOpenArea(s,h,1),full,1e-6,d+' full');near(C.hatchOpenArea(s,h,.5),full/2,full*.26,d+' half');}
 h.door='flap';C.syncCompartments(s);const again=C.deserialize(JSON.parse(JSON.stringify(C.serialize(s))));C.syncCompartments(again);const h2=again.hatches.find(q=>q.id===h.id),o2=again.parts.find(q=>q.id===owner.id);
 assert.equal(h2.door,'flap');assert.equal(o2.hullData.hatches.find(q=>q.id===h2.hullHatch).door,'flap','saved and read back on both copies');assert.equal(C.hasFlapDoor(again),true);
 delete h.door;h.motion='fixed';C.syncCompartments(s);assert.equal(local().door,undefined);
});

test('an opening that is not a deck surface: the new styles clear the same whole area as the old split, in step with the opening (physics review: the new branch was not exercised)',()=>{
 const s=C.newShip({L:100,W:60,H:40,sec:'rect',plan:'rect',bowW:1,bowH:1,stern:1},'Plain opening');s.autoHabitation=false;s.armor.hull=0;
 const bay=C.placePart(s,'hangar',[50,30,0],20,{room:[30,20,20],autoFit:false,allowOverlap:true},false),h=C.openBay(s,bay,'top','open');C.syncCompartments(s);
 delete h.surface;/* an opening saved before deck surfaces were measured (no `surface` mark): its area comes from the door formula */assert.ok(!h.hullOwner&&!Number.isFinite(h.openArea));h.motion='slide';
 const full=C.hatchOpenArea(s,h,1);assert.ok(full>0);const legacyHalf=C.hatchOpenArea(s,h,.5);
 h.door='lr';near(C.hatchOpenArea(s,h,1),full,1e-9);near(C.hatchOpenArea(s,h,.5),legacyHalf,1e-9,'naming the old split changes nothing');
 for(const d of ['ud','flap']){h.door=d;near(C.hatchOpenArea(s,h,1),full,1e-9,d);near(C.hatchOpenArea(s,h,.5),full/2,1e-9,d);near(C.hatchOpenArea(s,h,.25),full/4,1e-9,d);assert.equal(C.hatchOpenArea(s,h,0),0);}
});

test('the door style changes no other figure: mass (armour included), price and launches are the same for all three, open or shut (physics review E)',()=>{
 const rows=[];for(const d of ['lr','ud','flap'])for(const o of [0,1]){const {s,top,side}=mk();for(const h of [top,side]){h.door=d;h.open=o;}const S=C.computeStats(s);rows.push({d,o,mass:S.mass,cost:S.cost,launch:S.launch??null,pot:S.launchPotential??null,dep:S.aviation?.deployableCount??null,cap:S.aviation?.capacity??null});}
 for(const o of [0,1]){const r=rows.filter(x=>x.o===o);for(const x of r.slice(1))for(const k of ['mass','cost','pot','dep','cap']){if(typeof x[k]==='number')assert.ok(Math.abs(x[k]-r[0][k])<=Math.abs(r[0][k])*1e-9,`${k} ${x.d} open ${o}: ${x[k]} vs ${r[0][k]}`)/* one leaf or two: the same plates summed in another order (last digits only) */;else assert.equal(x[k],r[0][k],`${k} ${x.d} open ${o}`);}for(const x of r.slice(1))assert.equal(x.launch,r[0].launch,`launch ${x.d} open ${o}`);}
 assert.ok(rows[0].mass>0&&rows[0].cost>0);
});

test('a port-side flap swings outward too (the hinge sign follows the face)',()=>{
 const s=C.newShip({L:400,W:200,H:200,assembly:true},'Port');s.parts=[{id:1,k:'struct',form:'box',yaw:0,pitch:0,roll:0,c:[0,0,0],s:[200,80,40]}];s.fits=[];s.hatches=[];s.nextId=2;
 C.placePart(s,'hangar',[0,14,-20],30,{room:[60,40,12]},false);const p=s.parts.find(q=>q.k==='hangar');assert.ok(C.setAviationSurfaceMode(s,p,'port','open'));C.computeStats(s);
 const h=s.hatches.find(q=>q.face==='port');h.motion='slide';h.door='flap';h.open=1;const P=C.slidingHatchPanels(s,h);assert.equal(P.length,1);const f=P[0].flap;assert.equal(f.sign,-1);
 const far=[0,0,0];far[f.u]=f.u0+10;far[f.ax]=f.ax0;const q=C.flapPoint(far,f,1);assert.ok(q[f.ax]<f.ax0-9,'the free edge goes out to port (−z)');assert.ok(q[f.u]<f.u0,'and past level');
});
