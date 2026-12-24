// 2026-12-23 #198 What the calculation keeps between two edits must follow every edit. The Worker keeps ONE design object and patches it (js/engine.js applyState ->
// C.patchShip), so every case here changes a kept design that way and compares it with the same state opened afresh. Each also asks that the change moves the figure:
// without that the comparison would say nothing.
'use strict';
const assert=require('node:assert/strict'),{test}=require('node:test'),path=require('node:path'),fs=require('node:fs');
const root=path.resolve(process.env.KS_TEST_ROOT||path.join(__dirname,'..'));
const {C,R}=require(path.join(fs.realpathSync(path.join(root,'scripts')),'update-ship-examples.cjs')).loadRuntime(root);
const pub=s=>JSON.parse(C.publicJSON(s));
// what the Worker does after a patch
const settle=s=>{C.refreshPlacementGeometry(s);C.syncCompartments(s);C.remount(s,{keepFitPose:true});C.syncCompartments(s);return s;};
const afresh=s=>settle(pub(s)),to=(s,state)=>{C.patchShip(s,pub(state));return settle(s);},edit=(s,change)=>{const n=pub(s);change(n);return to(s,n);};
const strict=()=>({version:C.SURFACE_VERSION,armorOnly:1,mode:'strict',compatAllowed:false,patches:[]});
// The kept design's figure is that of the design opened afresh, and the edit moved it.
const follows=(s,change,read,name)=>{const was=read(s);edit(s,change);const kept=read(s);assert.deepEqual(kept,read(afresh(s)),name+': the kept design and the same design opened afresh');assert.notDeepEqual(kept,was,name+': the edit moves the figure');return kept;};
// A 300 m box hull with a reactor, started as the page starts a design.
const frigate=()=>{const s=C.newShip({L:300,W:120,H:80,sec:'rect',plan:'rect'},'n','frigate');C.ensurePrimaryHull(s,{newDesign:true});s.parts.push({id:s.nextId++,k:'gen',c:[0,0,0],d:20});return settle(s);};
const hullOf=s=>s.parts.find(C.isHullStructure),hullVolume=s=>{C.hullGeo(s);return Math.round(C.meshVolume(C.structTriangles(hullOf(s))));};
const boxCut=(n,at,o={})=>C.normalizeSolidCut({id:n.nextId++,shape:'box',c:at,s:[15,6,160],...o});
// One structure alone in an assembly: its faces are surveyed in milliseconds.
const alone=part=>{const s=C.newShip({L:60,W:30,H:12,assembly:true},'n');s.parts=[{id:9,c:[30,40,0],yaw:0,pitch:0,roll:0,...part}];s.fits=[];s.nextId=10;return s;};

test('the statistics follow the settings of a design with a surface record (plating, class, planned load …)',()=>{
 const s=C.newShip({L:100,W:40,H:30,assembly:true},'n','corvette');s.parts=[];s.fits=[];s.nextId=1;C.placePart(s,'struct',[50,0,0],[100,40,30],{form:'box'},false);
 s.parts.push({id:s.nextId++,k:'gen',c:[70,0,0],d:14},{id:s.nextId++,k:'shield',c:[30,0,0],d:10},{id:s.nextId++,k:'hangar',c:[50,-8,0],d:10,room:[20,8,20],airRole:'mixed'});s.armor={hull:.3,cit:.2};s.surfaces=strict();settle(s);
 const stat=k=>q=>C.computeStats(q)[k],mass=stat('mass'),craft=Object.values(R.CRAFT).find(c=>c.snapshot).snapshot;
 for(const [name,change,read] of [
  ['hull plating',n=>{n.armor.hull=.9;},mass],
  ['density of the hull plating',n=>{n.armor.hullDens=12000;},mass],
  ['plating of the vital box',n=>{n.armor.cit=1;},mass],
  ['density of the vital box',n=>{n.armor.citDens=12000;},mass],
  ['composite plating',n=>{n.armor.composite=20;},mass],
  ['plating kept from before the surfaces',n=>{n.surfaces.legacyArmor=2;},mass],
  ['shield target',n=>{n.shieldTarget=1.7;},stat('shieldTarget')],
  ['flights guided',n=>{n.airControl=8;},stat('airCtl')],
  ['planned craft',n=>{n.plannedAir=[{id:'a1',name:'T',design:craft,count:4}];},stat('plannedLoadT')],
  ['planned troops',n=>{n.plannedGround=[{id:'g1',name:'T',kind:'troops',count:120}];},stat('plannedLoadT')],
  ['planned craft taken off (a field that is gone)',n=>{delete n.plannedAir;},stat('plannedLoadT')],
  ['class',n=>{n.shipClass='station';},q=>C.computeStats(q).cls.name],
  ['the ship the speed is taken from',n=>{n.reference='abc';},q=>C.fleetProfile(C.computeStats(q),'n',q).speedReference.key]])follows(s,change,read,name);
});

test('a baked hull takes the shape of its second cut, of its Undo and of its new length',()=>{
 const s=frigate(),bay=C.placePart(s,'hangar',[180,70,0],20,{room:[40,20,30],autoFit:false,allowOverlap:true},false);C.openBay(s,bay,'top','open');settle(s);
 assert.ok(s.hatches.some(h=>h.hullOwner===hullOf(s).id),'the hull has a hatch of its own');
 const read=(q,figures)=>{C.hullGeo(q);const T=C.structTriangles(hullOf(q)),S=figures&&C.computeStats(q);return {triangles:T.length/9,volume:+C.meshVolume(T).toFixed(1),box:Array.from(C.partAABB(hullOf(q)),v=>+v.toFixed(3)),...S&&{ship:+S.volume.toFixed(1),mass:+S.mass.toFixed(3)}};};
 const open=pub(s);open.solidCuts=[boxCut(open,[90,40,0],{structures:true})];const once=pub(open);assert.equal(C.bakeAllCuts(once).ok,true);const twice=pub(once);twice.solidCuts=[boxCut(twice,[240,40,0],{structures:true})];assert.equal(C.bakeAllCuts(twice).ok,true);
 const longer=pub(twice);hullOf(longer).s[0]*=1.2;let was=null;
 for(const [name,state,figures] of [['the cut still open',open],['the first cut baked',once],['the second cut baked',twice,true],['Undo of the second',once],['Undo of the first: the cut is open again',open,true],['Redo of both',twice],['a longer hull',longer,true],['Undo of the length',twice]]){
  to(s,state);const kept=read(s,figures);assert.deepEqual(kept,read(afresh(s),figures),name);const shape=kept.triangles+' '+kept.volume;assert.notEqual(shape,was,name+' is another shape than the state before');was=shape;}
});

test('the plating slider reaches every face nobody has set by hand',()=>{
 const s=frigate();C.enableSurfaceMode(s,true,{report:false});settle(s);const id=hullOf(s).id;
 const faces=q=>[...new Set(C.structureArmorFaces(q,id).map(f=>+f.thickness.toFixed(4)))].sort(),plating=q=>+C.computeStats(q).armorMass.toFixed(3);
 assert.deepEqual(faces(s),[.5]);const thin=plating(s);
 follows(s,n=>C.setShipFaceArmor(n,3),faces,'slider to 3 m');assert.deepEqual(faces(s),[3]);assert.ok(plating(s)>5*thin,'six times the plating on the same faces');assert.equal(plating(s),plating(afresh(s)));
 edit(s,n=>C.setStructureFaceArmor(n,id,'top',1.25));assert.deepEqual(faces(s),[1.25,3]);edit(s,n=>C.setShipFaceArmor(n,2));assert.deepEqual(faces(s),[1.25,2],'the face set by hand keeps its own');
 // A design saved while the page still wrote down the plating of the day for every face.
 const old=pub(s);old.surfaces.patches=C.surfacePatches(old).filter(p=>p.exposed).map(p=>({...pub(p.config),authored:false,armor:{...pub(p.config).armor,thickness:.5},boundArea:p.area}));assert.ok(old.surfaces.patches.length>4);
 assert.deepEqual(faces(settle(C.deserialize(JSON.parse(JSON.stringify(C.serialize(old)))))),[2]);
 // A record that is not plating-only yet (the migration of old vertical launchers writes one) is the only place its plating is written.
 const raw=pub(old);delete raw.surfaces.armorOnly;assert.equal(C.surfaceConfig(raw,raw.surfaces.patches[0].id).armor.thickness,.5);
});

test('a cut meant for the hull alone also cuts a hull that is baked already',()=>{
 const at=(s,q)=>C.inStruct(hullOf(s),C.hullWorldPoint(hullOf(s),q)),turned=yaw=>{const s=frigate();return edit(s,n=>{const h=hullOf(n);h.yaw=yaw;if(yaw)h.c[2]+=40;});};
 const own=(n,p,mirror)=>{const d=hullOf(n).hullData;(d.solidCuts||(d.solidCuts=[])).push(C.normalizeSolidCut({id:n.nextId++,shape:'box',c:p,s:[20,20,60],mirror}));},bake=n=>assert.equal(C.bakeAllCuts(n).ok,true);
 for(const yaw of [0,30]){
  const whole=hullVolume(turned(yaw)),drawn=edit(turned(yaw),n=>{own(n,[60,70,0],false);own(n,[200,70,45],true);}),s=turned(yaw);
  edit(s,n=>{own(n,[60,70,0],false);bake(n);});assert.equal(whole-hullVolume(s),16000);assert.ok(hullOf(s).bakedMesh);
  edit(s,n=>{own(n,[200,70,45],true);bake(n);});assert.equal(whole-hullVolume(s),48000,'the second cut and its mirror are taken from the baked hull');assert.equal(hullVolume(afresh(s)),hullVolume(s));
  assert.equal(whole-hullVolume(drawn),48000,'as on a hull that was never baked');for(const q of [[60,70,0],[200,70,45],[200,70,-45],[200,10,45]])assert.equal(at(s,q),at(drawn,q),q.join());
  assert.equal(hullOf(s).hullData.solidCuts.length,0,'and the record is empty: nothing is cut a third time');edit(s,n=>{n.solidCuts=[C.normalizeSolidCut({id:n.nextId++,shape:'box',c:C.hullWorldPoint(hullOf(n),[120,70,0]),s:[20,20,60],structures:true,mirror:false,rotation:[0,yaw?-yaw:0,0]})];bake(n);});assert.equal(whole-hullVolume(s),64000);
 }
});

test('the outer faces follow every field that shapes a structure or a room',()=>{
 const outline=[[-.5,-.5],[.5,-.3],[.5,.3],[-.5,.5]],box=[20,14,12],row={
  trapezoid:[{k:'struct',form:'trap',s:box},{taper:.4,angles:[20,10,5,15],offsetX:4,offsetZ:3}],chamfer:[{k:'struct',form:'chamfer',s:box},{corner:.35,foreWidth:.4,aftWidth:.5}],
  loft:[{k:'struct',form:'loft',s:box},{loft:[[0,.4,.5,.1],[.5,1,1,0],[1,.6,.4,.2]],wallInset:.5}],arc:[{k:'struct',form:'arc',s:box},{arcInner:.4,arcStart:100,arcSweep:150}],
  shell:[{k:'struct',form:'shell',s:box},{shellCurve:.8,shellThick:.3,shellFlip:true}],outline:[{k:'struct',form:'outline',s:box,outline},{ridge:1.5,deckSlope:12}],panel:[{k:'solarPanel',form:'outline',s:box,outline},{panelFold:50}],
  'folded panel':[{k:'solarPanel',form:'outline',s:box,outline,panelFold:50},{panelKnee:.2}],room:[{k:'hangar',room:[20,10,14],d:14,autoFit:false},{corner:.35,foreWidth:.4,aftWidth:.5}],
  'room with an outline':[{k:'hangar',room:[20,10,14],d:14,autoFit:false,outline},{ridge:1.5,deckSlope:12}]};
 const faces=q=>C.surfacePatches(q).filter(p=>p.host==='p9').map(p=>p.id+' '+p.area.toFixed(3)).sort();
 for(const [name,[part,fields]] of Object.entries(row))for(const [k,v] of Object.entries(fields))follows(alone(part),n=>{n.parts[0][k]=v;},faces,name+' '+k);
});

test('the lines to the guns follow the bore and the charging room of a craft gun',()=>{
 for(const [k,name,change] of [['claser','bore',n=>{n.fits[0].boreM=.09;}],['cturret','charging room',n=>{n.fits[0].ionBoxM3=1.5;}]]){
  const s=C.newShip({L:14,W:5,H:4,sec:'rect',plan:'rect'},'n','starfighter');s.parts=[{id:1,k:'gen',c:[6,2,0],d:1.2},{id:2,k:'engine',c:[-.4,2,0],d:.8,dir:[-1,0,0]}];s.fits=[{id:4,k,p:[10,4,0],a:2,ped:0,base:0,low:0,float:false}];s.nextId=5;settle(s);
  assert.equal(s.surfaces,undefined,'a design without a surface record is counted on its own object');
  const demand=q=>[C.feedConduits(q).demand,C.computeStats(q).feedDemand];
  follows(s,change,demand,k+' '+name);
 }
});

test('the height map follows every field that shapes a structure, and a baked hull',()=>{
 // asked once more before each change (map(s)): the first making of a map also opens the structures' hatch mouths, which are in its key, so only the second one is kept
 const map=q=>{const h=C.heightfield(q),sum=a=>{let n=0,t=0;for(const v of a)if(Math.abs(v)<1e8){n++;t+=v;}return n+' cells '+t.toFixed(2);};return [sum(h.top),sum(h.bot)];};
 for(const [form,fields] of Object.entries({chamfer:{corner:.35},loft:{wallInset:.5},shell:{shellCurve:.8,shellThick:.3,shellFlip:true}}))for(const [k,v] of Object.entries(fields)){const s=alone({k:'struct',form,s:[20,14,12]});map(s);follows(s,n=>{n.parts[0][k]=v;},map,form+' '+k);}
 const s=frigate(),notch=(n,x)=>{n.solidCuts=[boxCut(n,[x,80,0],{s:[30,60,40],structures:true})];assert.equal(C.bakeAllCuts(n).ok,true);};edit(s,n=>notch(n,90));map(s);follows(s,n=>notch(n,220),map,'a second cut in a baked hull');
});

test('an R24 launcher counts its rounds again when a structure that holds them changes',()=>{
 for(const [k,name,change] of [['mslEdge57','moved aside',p=>{p.c=[45,-35,0];}],['mslEdge57','taken away',null],['mslBelly58','another form',p=>{p.form='wedge';}],['mslBelly58','an exterior device',p=>{p.exterior=true;}]]){
  // a flat plate, too thin for the 40 m rounds, on a second structure that takes them
  const L=200,T=20,s=C.newShip({L,W:120,H:T*2,assembly:true},'n');s.parts=[];s.fits=[];s.nextId=1;s.armor={hull:0,cit:0};C.placePart(s,'struct',[L/2,0,0],[L,120,T],{form:'box'},false);C.placePart(s,'struct',[L/2,-T/2-25,0],[100,100,50],{form:'box'},false);
  const r=C.placeFit(s,k,[L/2,T/2,0],[0,1,0],0,false);assert.ok(!r.err,r.err);settle(s);const all=C.FITS[k].launcherRounds;
  const rounds=q=>{const S=C.computeStats(q);return {carried:C.assetLauncherCarriedRounds(q,q.fits[0]).length,stock:C.fleetProfile(S,'n',q).modules.find(m=>m.k==='launcher')?.stock,mass:+S.mass.toFixed(3)};};
  assert.equal(rounds(s).carried,all);const full=pub(s);assert.equal(follows(s,n=>change?change(n.parts[1]):n.parts.pop(),rounds,k+', the structure '+name).carried,0);
  to(s,full);assert.deepEqual(rounds(s),rounds(afresh(s)),k+', Undo');assert.equal(rounds(s).carried,all);
 }
});
