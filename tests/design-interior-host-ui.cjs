const assert=require('node:assert/strict'),{test}=require('node:test');
const {setup,fn,plain,resolution}=require('./helpers/immediate-design-ui.cjs');

function interior({kind='cargo',mode='clip',continuous=false}={}){
 const t=setup({continuous}),r=t.run;
 r(`Object.assign(st,{part:${JSON.stringify(kind)},roomSize:[4,4,4],engineDir:[1,0,0],engineCoreSpec:{length:8,ratedInputW:1e18},alignment:'none'});
 Object.assign(designUI,{space:'interior',hostId:null,mode:${JSON.stringify(mode)}});
 const activeEquipment=()=>null,activeTemplate=()=>null,isSponsonPlacement=()=>false,isAeroKind=()=>false,pSize=()=>4;
 ${fn('extentAlong')}
 ${fn('unalignedPartPreview')}
 ${fn('pendingEngineCore')}
 partPreview=${fn('partPreview').replace(/^function partPreview/,'function')};`);
 return t;
}

test('an internal part can leave the catalogue without a mandatory host dropdown selection',()=>{
 const {run:r}=interior();r('designUI.armed=false;designUI.drawer=true;designUIArm()');
 assert.equal(r('designUI.armed'),true);assert.equal(r('designUI.drawer'),false);assert.equal(r('designUI.hostId'),null);assert.equal(r('notices.length'),0);
});

test('automatic internal picking uses actual mother candidates and retains the requested depth choice',()=>{
 const {run:r}=interior();r('designUI.depth=1;rayHits=[hit(1),hit(2,80)];const picked=pickRay([1,20,0],[0,-1,0],{parts:false,fits:false})');
 assert.equal(r('picked.parentStructureId'),2);assert.equal(r('rayCalls.length'),1);assert.equal(r('rayCalls[0].options.includeOccluded'),true);assert.equal(r('interiorCalls.length'),0);
 r('designUI.replaceId=3;pickRay([1,20,0],[0,-1,0],{parts:false,fits:false})');assert.equal(r('rayCalls.at(-1).options.excludePartId'),3);
});

// User decision 2026-11-11: interior equipment has no structure parent. A selected item's former
// mother no longer restricts taps; every placement is anchored to the primary hull (#1 here).
test('interior picking is not locked to a structure and records the primary hull as the anchor',()=>{
 const {run:r}=interior();r('designUI.hostId=1;interiorHits=[hit(1)];rayHits=[hit(2,80)];const picked=pickRay([1,20,0],[0,-1,0],{parts:false,fits:false});designUIRequest(hit(2,80));');
 assert.equal(r('picked.parentStructureId'),2);assert.equal(r('interiorCalls.length'),0);assert.equal(r('rayCalls.length'),1);assert.equal(r('ship.parts.length'),3);assert.equal(r('ship.parts[2].placement.hostId'),1,'tapping structure #2 does not make it the parent');assert.equal(r('ship.parts[2].placement.hostSurfaceId'),undefined);
});

// 2026-12-23 #199 (user「車両作成では甲板は基本なしで」: the crew of a vehicle without decks sits in seats placed by hand). A seat is an inner part since v24, but the page still set
// a fresh one on top of the tapped face, as the old canopy, and nobody could sit there.
test('a crew seat tapped on a body is laid inside it by its own size, whatever room was chosen last',()=>{
 for(const [n,half]of [[[0,1,0],.6],[[0,0,1],.35],[[1,0,0],.55],[[0,-1,0],.6]]){
  const {run:r}=interior({kind:'cockpit'});r('st.roomSize=[120,60,24]');const p=plain(r(`partPreview({p:[0,5,0],n:${JSON.stringify(n)},kind:"part",part:ship.parts[0]})`)),depth=-(p.c[0]*n[0]+(p.c[1]-5)*n[1]+p.c[2]*n[2]);
  assert.deepEqual(p.room,[1.1,.7,1.2]);assert.ok(depth>half&&depth<=half+1,`along ${n}: ${depth} m under the face`);assert.equal(p.canopy,undefined);assert.equal(p.surfaceNormal,undefined);
 }
 // a bomb bay and a droid brain went by the room last chosen for another part as well
 const at=(kind,room)=>{const {run:r}=interior({kind});r('st.roomSize='+JSON.stringify(room));return 5-plain(r('partPreview({p:[0,5,0],n:[0,1,0],kind:"part",part:ship.parts[0]})')).c[1];};
 assert.ok(at('bombBay',[120,60,24])<=.35+1,'a bay of .7 m');assert.ok(Math.abs(at('bombBay',[4,2,3])-at('cargo',[4,2,3]))<1e-9);assert.ok(Math.abs(at('droidbrain',[120,60,24])-at('droidbrain',[4,4,4]))<1e-9);
});

test('a missing mother or root work-plane tap cannot place an internal room or consume its one-shot tool',()=>{
 for(const bad of ['null','{p:[0,5,0],n:[0,1,0],rootPlane:true}','{p:[0,5,0],n:[0,1,0],parentStructureId:99}','{p:[0,5,0],n:[0,1,0],part:{id:90,k:"cargo"}}']){
  const {run:r}=interior();r('designUIRequest('+bad+')');assert.equal(r('ship.parts.length'),2,bad);assert.equal(r('undoStack.length'),0,bad);assert.equal(r('designUI.armed'),true,bad);
 }
});

for(const [kind,mode]of [['cargo','clip'],['cargo','preserve-volume'],['hangar','clip'],['battery','direct'],['engineCore','direct']]){
 test(`${kind} ${mode} uses the tapped mother through the real preview, immediate authoring and Worker solver`,()=>{
  const t=interior({kind,mode}),r=t.run;r('designUIRequest(hit(1))');assert.equal(r('ship.parts.length'),3);assert.equal(r('undoStack.length'),1);assert.equal(r('designUI.armed'),false);assert.equal(r('designUI.hostId'),null,'automatic selection must not lock future taps');
  const source=plain(r('ship.parts[2]'));assert.equal(source.placement.hostId,1);assert.equal(source.placement.mode,mode);assert.equal(source.placement.pendingGeometry,true);if(kind==='hangar'){/* 2026-12-16 #135 expectation changed (user「格納・貯蔵・運用は複数甲板を跨ぐ区画」): the operations deck lands on the deck boundaries in the same undo step (deckFrame y0 -5, pitch 4: the 4 m room offset to y 2 snaps onto the deck from -1 to 3, centre 1) */assert.equal(source.c[1],1,'snapped onto the deck inside the 5m top skin');assert.equal(source.deckBase,1);assert.equal(source.deckSpan,1);}else assert.equal(source.c[1],2,'actual preview offsets inside the 5m top skin');assert.equal(t.requests.length,0,'ordinary interior placement must not await a strict actor');
  t.context.packet=resolution(t);assert.equal(r('onEnginePlacementResolution(packet)'),true);assert.equal(r('C.placementDraftStatus(ship).ready'),true);assert.equal(r('ship.parts[2]._interiorPlacementError'),undefined);assert.equal(r('ship.parts[2].placement.hostId'),1);assert.equal(r('undoStack.length'),1);assert.equal(r('ship.parts[2].id'),source.id);
  const reloaded=t.C.deserialize(t.C.serialize(r('ship'))),part=reloaded.parts.find(p=>p.id===source.id);assert.equal(part.placement.hostId,1);assert.equal(part.placement.mode,mode);assert.ok(t.C.partVolume(part)>0);
 });
}

test('checked repeat placement on different structures keeps the primary hull anchor without a dropdown lock',()=>{
 const t=interior({continuous:true}),r=t.run;r('designUIRequest(hit(1));designUIRequest(hit(2,80))');
 assert.equal(r('ship.parts.length'),4);assert.equal(r('designUI.armed'),true);assert.equal(r('designUI.hostId'),null);assert.deepEqual(plain(r('ship.parts.slice(2).map(p=>p.placement.hostId)')),[1,1],'both are anchored to the primary hull');assert.equal(r('undoStack.length'),2);
 t.context.packet=resolution(t);assert.equal(r('onEnginePlacementResolution(packet)'),true);assert.equal(r('C.placementDraftStatus(ship).ready'),true);
});

test('an automatic interior placement can use the existing legacy hull without fabricating a structural parent',()=>{
 const t=interior(),r=t.run;r(`ship.hull={...C.newShip({L:160,W:100,H:100,plan:'rect',sec:'rect',bowW:1,bowH:1,stern:1}).hull,assembly:false};ship.parts=[];ship.nextId=1;designUIRequest({p:[80,100,0],n:[0,1,0],kind:'hull',parentStructureId:'hull'})`);
 assert.equal(r('ship.parts.length'),1);assert.equal(r('ship.parts[0].placement.hostId'),'hull');assert.equal(r('designUI.hostId'),null);
 t.context.packet=resolution(t);assert.equal(r('onEnginePlacementResolution(packet)'),true);assert.equal(r('C.placementDraftStatus(ship).ready'),true);assert.equal(r('ship.parts.length'),1);
});

test('a previous interior selection cannot leak its mother into a new exterior root request',()=>{
 const {run:r}=setup({empty:true});r('designUI.hostId=99;designUIRequest({p:[0,0,0],n:[0,1,0],kind:"section",rootPlane:true})');
 assert.equal(r('ship.parts.length'),1);assert.equal(r('ship.parts[0].placement.root'),true);assert.equal(r('designUI.lastStamp.request.hostId'),undefined);assert.equal(r('ship.parts[0].placement.hostId'),undefined);
});

test('the interior panel has no host selector and shows the read-only primary hull anchor (Japanese and English)',()=>{
 const fs=require('node:fs'),path=require('node:path'),root=path.resolve(__dirname,'..'),app=fs.readFileSync(path.join(root,'js/app.js'),'utf8'),en=fs.readFileSync(path.join(root,'js/lang-en.js'),'utf8');
 assert.doesNotMatch(app,/select\('host'/);assert.doesNotMatch(app,/'designHost'in t\.dataset/);/* 2026-11-21 (user report: the label「配置基準：主船体に固定」read as a parent structure still at work): the label names the ship's inside, not a structure */assert.match(app,/data-design-interior-anchor>配置先：船内/);assert.match(app,/add\('配置先',T\('船内（主船体と取り付けた構造物の内部）'\)\)/);
 for(const key of ['配置先','船内（主船体と取り付けた構造物の内部）','配置先：船内（主船体と取り付けた構造物を合わせた内部に収めます）'])assert.ok(en.includes(JSON.stringify(key)+':'),key);
 assert.doesNotMatch(app,/designUI\.hostId=(it|h\.it|p)\.placement\?\.hostId/,'selecting an item does not restore a structure host');
});
