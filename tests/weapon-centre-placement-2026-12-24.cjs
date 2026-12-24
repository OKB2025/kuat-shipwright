// 2026-12-24 #212 (user「砲塔が中央配置で中央にならない問題も起きてるので修正して」): a weapon goes onto the plane chosen under 配置位置を揃える, on the real face there, and one tapped on the
// centreline with 左右対称 on stands on the centreline itself. The page's own functions run here with the real Core and Gfx; the seat is then settled by Core as the Worker settles it.
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const root=path.resolve(process.env.KS_TEST_ROOT||path.join(__dirname,'..')),app=fs.readFileSync(path.join(root,'js/app.js'),'utf8'),context=vm.createContext({console,performance});
for(const f of ['data/reference.js','data/imperial2.js','data/fleet.js','js/core.js','js/gfx.js'])vm.runInContext(fs.readFileSync(path.join(root,f),'utf8'),context,{filename:f});
const {C,Gfx}=vm.runInContext('({C:Core,Gfx})',context),near=(a,b,e=1e-6)=>assert.ok(Math.abs(a-b)<=e,`${a} is not ${b}`);
function fn(name){const m=new RegExp('^(?:async )?function '+name+'\\s*\\(','m').exec(app);assert.ok(m,name);for(let e=app.indexOf('}',m.index);e>=0;e=app.indexOf('}',e+1)){const s=app.slice(m.index,e+1);try{new vm.Script(s);return s;}catch{}}assert.fail(name);}
const line=start=>{const i=app.indexOf('\n'+start);assert.ok(i>=0,start);return app.slice(i+1,app.indexOf('\n',i+1));};
const BUTTON=line("  if(d.alignselected&&st.sel?.list==='fits'){");
// deck: 300 x 100 x 40 m, its top at y 40; ridge: a roof 60 m long whose two slopes (45 degrees and flatter) meet over the centreline; house: 20 m wide, 15 m high on the deck
const BODIES={deck:s=>C.placePart(s,'struct',[150,20,0],[300,100,40],{form:'box'},false),
 ridge:s=>roof(s,[60,40],10),shallow:s=>roof(s,[60,40],4),
 house:s=>C.placePart(s,'struct',[60,47.5,0],[40,20,15],{form:'box'},false),
 spine:s=>roof(s,[60,20],10*Math.sqrt(3)),mast:s=>C.placePart(s,'struct',[60,55,0],[4,4,30],{form:'box'},false),
 hulls:s=>{for(const z of [40,-40])C.placePart(s,'struct',[150,20,z],[300,30,40],{form:'box'},false);},keel:s=>roof(s,[60,40],-10)};
// spine: a steep ridge, its sides at 60 degrees; mast: 4 m wide and 30 m high on the centreline
// a prism whose crest (or, with h < 0, whose keel) runs along the ship over the centreline, x 200-260
function roof(s,[L,W],h){const y=h>0?39.5:.5,z=W/2,c=[200+L/2,y+h/2,0],H=Math.abs(h),v=[[200,y,-z],[200,y,z],[200,y+h,0],[200+L,y,-z],[200+L,y,z],[200+L,y+h,0]],f=[[0,1,2],[3,5,4],[0,2,5],[0,5,3],[1,4,5],[1,5,2],[0,3,4],[0,4,1]];
 const p={id:s.nextId++,k:'struct',form:'mesh',c,s:[L,W,H],mesh:C.normalizeStructMesh({v:v.map(q=>[(q[0]-c[0])/L,(q[1]-c[1])/H,(q[2]-c[2])/W]),f:h>0?f:f.map(q=>[q[0],q[2],q[1]])}).mesh};s.parts.push(p);return p;}
function yard(bodies,settings={}){
 const box=vm.createContext({C,Gfx,console,structuredClone}),run=code=>vm.runInContext(code,box);
 const ship=C.newShip({L:300,W:100,H:40,assembly:true},'Weapons on the centreline');ship.parts=[];ship.fits=[];ship.nextId=1;for(const b of bodies)BODIES[b](ship);box.ship=ship;
 run(`const st={tab:'arm',fit:'triple40',fitTool:'place',weaponMount:'auto',gunYaw:0,gunPitch:0,ped:0,pedShape:'round',pedSize:1,mirror:false,vmirror:false,alignment:'none',view:'normal',sel:null,template:null,multi:{parts:new Set(),fits:new Set()},...${JSON.stringify(settings)}};
 const designUI={space:'exterior',mode:'horizontal',armed:true,continuous:false,parentId:null,replaceId:null,sequence:0,pending:null},eng={gen:1,ready:true},drafts=[],notices=[],S=null;let hoverLines=null;
 const tool=()=>'fit',editorMountShip=()=>ship,publicCopy=v=>JSON.parse(C.publicJSON(v)),toast=m=>notices.push(m),designUIRejectTap=m=>notices.push(m),designUIPlaceDraft=(rows,request)=>{drafts.push({rows,request});},designUIStampNext=()=>{},designUIBar=()=>{},activeEquipment=()=>null,enginePending=()=>false,turretHeadingLines=()=>{},editorCanMeshPart=()=>true,importResult=()=>null,designPlacementActive=()=>false,designExternalPlacementTool=()=>false,sndUI=()=>{},renderPanel=()=>{},queuePreview=()=>{},linkedItems=()=>[],placeVerticalFits=()=>0,applyPedDefaults=()=>{},applyCraftLaserOptions=()=>{},applyFitTemplate=()=>{},refreshOverlay=()=>{},requestDraw=()=>{},updateHint=()=>{},selItem=()=>ship.fits.find(f=>f.id===st.sel?.id),editorRayEnv=(o,d,options)=>C.rayEnv(ship,o,d,options);
 const mutate=(label,change)=>{change();return true;},placeEditorFit=(k,p,n,ped,mirror,options)=>C.placeFit(ship,k,p,n,ped,mirror,options);`);
 for(const l of ['const FIT_TEMPLATE_KEYS =','const FIT_ALIGN_AXES =','const FIT_ALIGN_REFUSED ='])if(app.includes('\n'+l))run(line(l));
 for(const f of ['curFit','fitPlacementPed','fitPedestalAllowed','weaponTiltMode','weaponLocalMount','weaponPlacementNormal','weaponMountIssue','shipLauncherPlacementOptions','craftLaserOptions','activeTemplate','designCapability','designParents','designParent','designUIRootEligible','designUIFitDraft','designUIRequest','designUIRequests','alignFitPoint','fitOverCentre','fitSeatOnPlane','ghostFor','tapHit','seatFit','fitMountMode','moveFitTo','fitLinks','fitSupportFace'])run(fn(f));
 // a tap: the open face the line of sight meets first, as pickRay hands it on
 const tap=(o,d)=>{const h=Gfx.placementSurfaceCandidates(ship,o,d,{})[0]??null;box.hit=h;return h;};
 return {box,run,ship,tap,down:(x,z)=>tap([x,900,z],[0,-1,0]),up:(x,z)=>tap([x,-900,z],[0,1,0]),
  /* the design window: the draft, then Core's own settling of it */place(){const n=run('drafts.length');run('designUIRequest(hit)');if(run('drafts.length')===n)return null;const {rows}=run('drafts.at(-1)');
   const made=Array.from(rows,r=>{const id=ship.nextId++,q=C.preparePlacementDraft(ship,{...JSON.parse(C.publicJSON(r.part)),id},{...r.request,partId:id});assert.equal(q.ok,true,q.error);q.fit.id=id;ship.fits.push(q.fit);C.refreshPlacementGeometry(ship);return ship.fits.find(f=>f.id===id);});
   if(made.length===2&&rows[1].symmetry==='z')[made[0].tw,made[1].tw]=[made[1].id,made[0].id];return made;},
  /* the direct way of the lesson */direct(){const before=new Set(ship.fits.map(f=>f.id));run("tapHit('fit',hit,false)");return ship.fits.filter(f=>!before.has(f.id));},
  ghost(){let seen=null;box.G={...Gfx,lineSet:()=>({box:(b,c)=>{seen={box:[...b],bad:c[0]===236};},part(){}})};run('var Gfx0=Gfx;Gfx=G;');try{run('ghostFor(hit)');}finally{run('Gfx=Gfx0;');}return seen;},/* the button 中心線・中心面へ整列 for a weapon that stands already */align(f,mode){run(`st.sel={list:'fits',id:${f.id}};(()=>{const d={alignselected:'${mode}'};${BUTTON}})()`);return ship.fits.find(q=>q.id===f.id);},notices:()=>JSON.parse(run('JSON.stringify(notices)'))};
}
const settled=f=>{assert.ok(f&&!f.float,'the weapon stands on its face');assert.ok(!f.placement?.pendingGeometry&&!f.placement?.validationFailed,JSON.stringify(f._placementFailure||f.placement));return f;};

test('the design window puts a weapon onto the chosen plane, not onto the tapped point',()=>{
 for(const [alignment,at,want]of [['vertical',[100,6],[100,40,0]],['axis',[140,-23],[140,40,0]],['longitudinal',[60,6],[150,40,6]],['none',[80,16],[80,40,16]]]){
  const y=yard(['deck'],{alignment});y.down(...at);const made=y.place();assert.equal(made.length,1,alignment);const f=settled(made[0]);for(let i=0;i<3;i++)assert.equal(f.p[i],want[i],alignment+' '+f.p);
 }
 // on a wall: the bow face takes both coordinates of the centre line, a side wall the half height
 const bow=yard(['deck'],{alignment:'axis'});bow.tap([900,11,17],[-1,0,0]);assert.deepEqual([...settled(bow.place()[0]).p],[300,20,0]);
 const side=yard(['deck'],{alignment:'horizontal'});side.tap([70,11,900],[0,0,-1]);assert.deepEqual([...settled(side.place()[0]).p],[70,20,50]);
 // a wall square to the plane has nothing to align: it stays where it was tapped
 const flank=yard(['deck'],{alignment:'vertical'});flank.tap([70,11,900],[0,0,-1]);assert.deepEqual([...settled(flank.place()[0]).p],[70,11,50]);
});

test('with 左右対称 on, a weapon tapped within its own radius of the centreline stands on it; farther out it has its twin',()=>{
 const r=C.FITS.triple40.r;assert.ok(r>3);
 const y=yard(['deck'],{mirror:true});y.down(30,r*.4);const one=y.place();assert.equal(one.length,1,'no twin inside it');assert.deepEqual([...settled(one[0]).p],[30,40,0]);
 y.down(120,r+8);const two=y.place();assert.equal(two.length,2);assert.deepEqual(two.map(f=>f.p[2]).sort((a,b)=>a-b),[-(r+8),r+8]);two.forEach(settled);
 // without 左右対称 and without a plane the tapped place counts, also beside the centreline
 const free=yard(['deck']);free.down(30,r*.4);assert.equal(settled(free.place()[0]).p[2],r*.4);
});

test('by itself a weapon goes onto the centreline only from beside it: not from a flank, not onto a mast; a slim gun of a craft goes by its own width, not by its radius',()=>{
 // tapped on the steep side of a narrow spine (60 degrees), nearer to the centreline than its radius: it stays there; from the top side it goes onto the crest
 const steep=yard(['deck','spine'],{mirror:true}),r=C.FITS.triple40.r,h=steep.down(230,6);assert.ok(h.n[2]>.8&&h.p[2]<r);const f=steep.place();assert.equal(f.length,1);near(settled(f[0]).p[2],6,1e-9);
 // a mast 30 m high stands on the centreline: the weapon tapped on the deck beside it is not carried to its top, but it is with the plane chosen
 const mast=yard(['deck','mast'],{mirror:true});mast.down(60,9);assert.equal(mast.run('alignFitPoint(hit)===hit'),true);[60,40,9].forEach((v,i)=>near(mast.run('hit.p')[i],v,1e-9));
 const asked=yard(['deck','mast'],{alignment:'vertical'});asked.down(60,9);[60,70,0].forEach((v,i)=>near(asked.run('alignFitPoint(hit).p')[i],v,1e-9));
 // claser: .06 m to each side, radius 1.3 m
 assert.ok(C.FITS.claser.craft&&C.FITS.claser.r>1);const g=yard(['deck'],{mirror:true,fit:'claser'});g.down(100,.5);const two=g.place();assert.deepEqual(two.map(q=>q.p[2]).sort((a,b)=>a-b),[-.5,.5]);two.forEach(settled);
 const moved=g.align(two[0],'longitudinal');near(moved.p[0],150,1e-9);assert.equal(g.ship.fits.length,2,'moved along the ship, the pair stays a pair');
 g.down(120,.04);const one=g.place();assert.equal(one.length,1);assert.deepEqual([...settled(one[0]).p],[120,40,0]);
 // the direct way of the lesson rules the same
 const d=yard(['deck'],{mirror:true,fit:'claser'});d.down(100,.5);assert.deepEqual(d.direct().map(q=>q.p[2]).sort((a,b)=>a-b),[-.5,.5]);d.down(120,.04);assert.deepEqual(d.direct().map(q=>q.p[2]),[0]);
});

test('the face over the centre is looked up: a ridge carries the weapon upright, a deckhouse on the centreline on its roof',()=>{
 for(const roof of ['ridge','shallow']){const y=yard(['deck',roof],{alignment:'vertical'}),h=y.down(230,12);assert.ok(h.n[2]>.1,'a sloping face was tapped');const f=settled(y.place()[0]),top=roof==='ridge'?49.5:43.5;
  assert.equal(f.p[0],230);assert.equal(f.p[2],0);near(f.p[1],top,1e-6);assert.equal(f.tilt??null,null,'upright on the crest');assert.equal(f.a,2);
  // free placement on the slope still follows the face
  const g=yard(['deck',roof]);g.down(230,12);const s=settled(g.place()[0]);assert.equal(s.p[2],12);assert.ok(s.tilt[2]>.1);}
 const y=yard(['deck','house'],{alignment:'vertical'});y.down(60,25);assert.deepEqual([...settled(y.place()[0]).p],[60,55,0]);
});

test('no face on the chosen plane: refused with the reason, nothing placed; without a chosen plane the tapped place counts',()=>{
 const y=yard(['hulls'],{alignment:'vertical'});y.down(100,30);assert.equal(y.place(),null);assert.match(y.notices().at(-1),/取付面がありません/);assert.equal(y.ghost().bad,true,'the preview shows it as refused');assert.deepEqual(y.direct(),[]);assert.match(y.notices().at(-1),/取付面がありません/);
 const m=yard(['hulls'],{mirror:true,fit:'triple40'});m.down(100,26);const f=m.place();assert.equal(f.length,2);assert.deepEqual(f.map(q=>q.p[2]).sort((a,b)=>a-b),[-26,26]);
});

test('the preview, the design window and the direct way of the lesson give the same place',()=>{
 for(const [bodies,settings,at]of [[['deck'],{alignment:'vertical'},[100,17]],[['deck','ridge'],{alignment:'vertical'},[230,12]],[['deck'],{mirror:true},[70,4]]]){
  const y=yard(bodies,settings);y.down(...at);const ghost=y.ghost();assert.equal(ghost.bad,false);const direct=y.direct();assert.equal(direct.length,1);assert.equal(direct[0].p[2],0);assert.deepEqual([...C.fitAABB(direct[0])],ghost.box,'preview and direct way');
  y.ship.fits=[];y.down(...at);const f=settled(y.place()[0]);for(let i=0;i<3;i++)near(f.p[i],direct[0].p[i]);
 }
});

test('上下対称 on: the lower twin of a centred weapon stands upright under the keel; one on a side wall at half height has no second image',()=>{
 const y=yard(['deck','ridge','keel'],{alignment:'vertical',vmirror:true});y.down(230,12);const two=y.place();assert.equal(two.length,2);const low=two.find(f=>f.p[1]<20);settled(low);assert.equal(low.p[2],0);near(low.p[1],-9.5,1e-6);assert.equal(low.tilt??null,null);assert.equal(low.a,3);
 const s=yard(['deck'],{alignment:'horizontal',vmirror:true});s.tap([70,11,900],[0,0,-1]);assert.equal(s.place().length,1);
});

test('the button 中心線・中心面へ整列 brings a weapon that stands on a slope exactly onto the plane, upright on the crest, and a pair becomes one',()=>{
 assert.ok(C.FITS.twin55.r<10);const y=yard(['deck','ridge'],{mirror:true,fit:'twin55'});y.down(230,12);const two=y.place();assert.equal(two.length,2);assert.ok(settled(two[0]).tilt[2]>.1);
 const f=y.align(two[0],'vertical');assert.ok(!f.float);assert.equal(f.p[0],230);assert.equal(f.p[2],0);near(f.p[1],49.5,1e-6);assert.equal(f.tilt??null,null);assert.equal(y.ship.fits.length,1,'left and right are one weapon now');
 const g=yard(['deck'],{fit:'twin5'});g.down(100,30);const one=settled(g.place()[0]),at=g.align(one,'longitudinal');assert.deepEqual([...at.p],[150,40,30]);assert.deepEqual([...g.align(one,'axis').p],[150,40,0]);
 const h=yard(['hulls'],{fit:'twin5'});h.down(100,30);const stays=settled(h.place()[0]);assert.deepEqual([...h.align(stays,'vertical').p],[100,40,30]);assert.match(h.notices().at(-1),/取付面がありません/);
});

test('Core: a seat exactly on the edge two faces share is found where the plain ray slips between them, also after saving and opening',()=>{
 // two triangles meet over the centreline; both list their far corner first, the order in which rounding lets a ray through
 const s=C.newShip({L:300,W:100,H:40,assembly:true},'Edge');s.parts=[];s.fits=[];s.nextId=1;const L=211.37,W=83.1,H=31.7,v=[[-.5,-.5,-.5],[.5,-.5,-.5],[-.5,-.5,.5],[.5,-.5,.5],[-.5,.5,0],[.5,.5,0]],f=[[0,4,5],[0,5,1],[2,5,4],[3,5,2],[0,2,4],[1,5,3],[0,1,3],[0,3,2]];
 const p={id:s.nextId++,k:'struct',form:'mesh',c:[151.3,20.2,0],s:[L,W,H],mesh:C.normalizeStructMesh({v,f}).mesh};s.parts.push(p);const T=C.structTriangles(p),top=20.2+H/2;
 let slipped=[];for(let i=0;i<40000&&slipped.length<6;i++){const x=50+i*.005;const h=C.rayTris(T,[x,200,0],[0,-1,0]);if(!h||h.n[1]<=0)slipped.push(x);}
 assert.ok(slipped.length>0,'the plain ray does slip on this crest');
 for(const x of [...slipped,77.7]){const id=s.nextId++,n=[0,1,0],q=C.preparePlacementDraft(s,{id,k:'twin5',_fit:true,p:[x,top,0],n,a:2,ped:0},{partId:id,list:'fits',entityKind:'fit',mode:'direct',placementModelVersion:C.PLACEMENT_MODEL_VERSION,hostId:p.id,parentStructureId:p.id,hit:{p:[x,top,0],n},geometryRevision:1});
  assert.equal(q.ok,true);q.fit.id=id;s.fits=[q.fit];C.refreshPlacementGeometry(s);settled(s.fits[0]);const o=C.deserialize(JSON.parse(JSON.stringify(C.serialize(s))));C.remount(o,{keepFitPose:true});assert.ok(!o.fits[0].float,'x '+x);assert.equal(o.fits[0].p[2],0);}
});
