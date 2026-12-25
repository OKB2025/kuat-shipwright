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
 const designUI={space:'exterior',mode:'horizontal',armed:true,continuous:false,parentId:null,replaceId:null,sequence:0,pending:null},eng={gen:1,ready:true},drafts=[],notices=[],S=null;let hoverLines=null,pendingModel=null;
 const tool=()=>'fit',editorMountShip=()=>pendingModel||ship,publicCopy=v=>JSON.parse(C.publicJSON(v)),toast=m=>notices.push(m),designUIRejectTap=m=>notices.push(m),designUIPlaceDraft=(rows,request)=>{drafts.push({rows,request});},designUIStampNext=()=>{},designUIBar=()=>{},activeEquipment=()=>null,enginePending=()=>false,turretHeadingLines=()=>{},editorCanMeshPart=()=>true,importResult=()=>null,designPlacementActive=()=>false,designExternalPlacementTool=()=>false,sndUI=()=>{},renderPanel=()=>{},queuePreview=()=>{},linkedItems=()=>[],placeVerticalFits=()=>0,applyPedDefaults=()=>{},applyCraftLaserOptions=()=>{},applyFitTemplate=()=>{},refreshOverlay=()=>{},requestDraw=()=>{},updateHint=()=>{},selItem=()=>ship.fits.find(f=>f.id===st.sel?.id),editorRayEnv=(o,d,options)=>C.rayEnv(ship,o,d,options);
 const mutate=(label,change)=>{change();return true;},placeEditorFit=(k,p,n,ped,mirror,options)=>C.placeFit(ship,k,p,n,ped,mirror,options);`);
 for(const l of ['const FIT_TEMPLATE_KEYS =','const FIT_ALIGN_AXES =','const FIT_ALIGN_REFUSED ='])if(app.includes('\n'+l))run(line(l));
 for(const f of ['curFit','fitPlacementPed','fitPedestalAllowed','weaponTiltMode','weaponLocalMount','weaponPlacementNormal','weaponMountIssue','shipLauncherPlacementOptions','craftLaserOptions','activeTemplate','designCapability','designParents','designParent','designUIRootEligible','designUIFitDraft','designUIRequest','designUIRequests','alignFitPoint','fitOverCentre','fitBoxOn','fitReachAcross','fitSeatOnPlane','fitAlignRefused','ghostFor','tapHit','seatFit','fitMountMode','moveFitTo','fitLinks','fitSupportFace'])run(fn(f));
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

// ---- what two independent checks of the change found on the same day ----
// prism: a hull along x with the given cross-section [[y, z], ...]; dagger: side walls that also look forward, like a Star Destroyer's
function prism(s,pts,L=300,k=1){const c=[L*k/2,(Math.max(...pts.map(q=>q[0]))+Math.min(...pts.map(q=>q[0])))*k/2,0],H=(Math.max(...pts.map(q=>q[0]))-Math.min(...pts.map(q=>q[0])))*k,W=2*Math.max(...pts.map(q=>Math.abs(q[1])))*k,n=pts.length,v=[],f=[];
 for(const x of [0,L*k])for(const q of pts)v.push([(x-c[0])/(L*k),(q[0]*k-c[1])/H,q[1]*k/W]);for(let i=1;i<n-1;i++){f.push([0,i,i+1]);f.push([n,n+i+1,n+i]);}for(let i=0;i<n;i++){const j=(i+1)%n;f.push([i,i+n,j+n]);f.push([i,j+n,j]);}
 const make=F=>({id:0,k:'struct',form:'mesh',c,s:[L*k,W,H],mesh:C.normalizeStructMesh({v,f:F}).mesh}),out=p=>{const T=C.structTriangles(p);let V=0;for(let i=0;i<T.length;i+=9){const [a,b,d]=[0,3,6].map(j=>[0,1,2].map(m=>T[i+j+m]-c[m]));V+=C.dot(a,C.cross(b,d));}return V>0;};
 const p=out(make(f))?make(f):make(f.map(t=>[t[0],t[2],t[1]]));p.id=s.nextId++;s.parts.push(p);return p;}
BODIES.diamond=s=>prism(s,[[40,0],[20,-60],[0,0],[20,60]]);BODIES.trapezoid=s=>prism(s,[[40,-20],[0,-60],[0,60],[40,20]]);BODIES.craft=s=>prism(s,[[1.6,0],[.8,-2.5],[0,0],[.8,2.5]],12);
BODIES.dagger=s=>{const v=[],f=[],q=[[0,-60],[0,60],[300,12],[300,-12]];for(const y of [-.5,.5])for(const [x,z] of q)v.push([(x-150)/300,y,z/120]);for(const t of [[0,1,2],[0,2,3]]){f.push(t);f.push([t[0]+4,t[2]+4,t[1]+4]);}for(let i=0;i<4;i++){const j=(i+1)%4;f.push([i,i+4,j+4]);f.push([i,j+4,j]);}
 const p={id:s.nextId++,k:'struct',form:'mesh',c:[150,20,0],s:[300,120,40],mesh:C.normalizeStructMesh({v,f}).mesh};s.parts.push(p);let T=C.structTriangles(p),V=0;for(let i=0;i<T.length;i+=9){const [a,b,d]=[0,3,6].map(j=>[0,1,2].map(m=>T[i+j+m]-p.c[m]));V+=C.dot(a,C.cross(b,d));}if(V<0){p.mesh=C.normalizeStructMesh({v,f:f.map(t=>[t[0],t[2],t[1]])}).mesh;for(const k of Object.keys(p))if(k.startsWith('_'))delete p[k];}return p;};
BODIES.roofed=s=>{C.placePart(s,'struct',[150,20,0],[300,100,40],{form:'box'},false);C.placePart(s,'struct',[100,46,0],[60,60,4],{form:'box'},false);};
const up=f=>Array.from(C.norm(C.fitUp(f)),v=>Math.abs(v)<1e-9?0:v),mirrorOf=(a,b,axis)=>{for(let i=0;i<3;i++){near(b.p[i],i===axis?(axis===1?40-a.p[1]:-a.p[i]):a.p[i],1e-6);near(up(b)[i],i===axis?-up(a)[i]:up(a)[i],1e-6);}};

test('on an edge of the hull the pair is made and mirrored: both look outward, whatever face the probe there meets',()=>{
 for(const at of [[100,30],[100,-10]]){const y=yard(['diamond'],{alignment:'horizontal',mirror:true});y.down(...at);assert.equal(y.ghost().bad,false);const two=y.place();assert.equal(two?.length,2,y.notices().join());two.forEach(settled);near(two[0].p[1],20,1e-6);near(Math.abs(two[0].p[2]),60,1e-6);assert.deepEqual(up(two[0]).map(Math.abs),[0,0,1]);mirrorOf(two[0],two[1],2);}
 // with 左右対称 alone the lower twin of a centred weapon stands upright under the keel too, not leaning to one of its two faces
 const k=yard(['diamond'],{mirror:true,vmirror:true});k.down(100,1);const two=k.place();assert.equal(two.length,2);assert.deepEqual(two.map(f=>Array.from(f.n,v=>+v.toFixed(6)+0)),[[0,1,0],[0,-1,0]]);
});

test('a side wall that also looks forward: the weapon is not carried along the ship, by tap and by button; the centre line gives it its height alone',()=>{
 for(const alignment of ['vertical','axis']){const y=yard(['dagger'],{alignment,fit:'twin5'});const h=y.tap([80,11,900],[0,0,-1]);assert.ok(h.n[0]>.1&&h.n[2]>.9);assert.equal(y.ghost().bad,false);const f=settled(y.place()[0]);[h.p[0],alignment==='axis'?20:11,h.p[2]].forEach((v,i)=>near(f.p[i],v,1e-6));
  const g=y.align(f,alignment);assert.ok(Math.abs(g.p[0]-h.p[0])<1e-6,'the button leaves it there');}
});

test('a twin that would stand in the weapon itself is not made: at half height of a side wall of any slope, beside a lower edge, a wide block of launch tubes',()=>{
 // the image falls on the weapon's own place
 for(const [mirror,want]of [[false,1],[true,2]]){const y=yard(['trapezoid'],{alignment:'horizontal',vmirror:true,mirror,fit:'twin5'});const h=y.down(100,45);assert.ok(h.n[1]>.5&&h.n[2]>.5);const f=y.place();assert.equal(f.length,want);f.forEach(settled);f.forEach(q=>near(q.p[1],20,1e-6));}
 // 2 m above the edge the upper and the lower weapon would overlap: left and right only
 const e=yard(['diamond'],{mirror:true,vmirror:true,fit:'twin5'});e.down(100,55);const two=e.place();assert.equal(two.length,2);two.forEach(settled);mirrorOf(two[0],two[1],2);
 // a block of 8 tubes beside each other is wider than the weapon's radius says: beside the centreline one block stands on it, and only from farther out than half its width there are two
 const L={mirror:true,fit:Object.keys(C.FITS).find(k=>C.isShipLauncher(k)),launcherCols:8,launcherRows:1,launcherEmbedded:false,launcherHeavy:false,launchYaw:0};
 const wide=yard(['deck'],L);wide.down(150,3);const half=wide.run('fitReachAcross(st.fit,hit.p,hit.n)');assert.ok(C.FITS[L.fit].r<2&&half>3.2&&half<5,'half its width '+half);assert.equal(wide.ghost().bad,false);const one=wide.place();assert.equal(one.length,1);assert.deepEqual([...settled(one[0]).p],[150,40,0]);
 const far=yard(['deck'],L);far.down(150,half+.5);const pair=far.place();assert.equal(pair.length,2);pair.forEach(settled);near(pair[0].p[2],-pair[1].p[2],1e-9);near(Math.abs(pair[0].p[2]),half+.5,1e-9);
});

test('a craft: the seat over its crest is exact, and a slim gun, a torpedo tube and a pylon go by the box they will really have',()=>{
 const S={L:12,W:5,H:1.6};for(const [fit,z,n]of [['claser',.03,1],['claser',.3,2],['ctorp',.05,1],['ctorp',.2,2],['cbomb',.1,1]]){const y=yard(['craft'],{mirror:true,fit});Object.assign(y.ship.hull,S);y.down(6,z);const f=y.place();assert.equal(f.length,n,fit+' '+z);f.forEach(settled);if(n===1)assert.equal(f[0].p[2],0,fit+' on the centreline');}
});

test('the align button leaves one of a linked set at one place; a weapon placed anew leans with its new face',()=>{
 const y=yard(['deck'],{mirror:true,vmirror:true,fit:'twin5'});y.down(100,30);const four=y.place();assert.equal(four.length,4);const [a,b,c,d]=four;a.tw=b.id;b.tw=a.id;c.tw=d.id;d.tw=c.id;a.vt=c.id;c.vt=a.id;b.vt=d.id;d.vt=b.id;
 y.align(a,'vertical');assert.equal(y.ship.fits.length,2);const [p,q]=y.ship.fits;assert.deepEqual([p.p[2],q.p[2]],[0,0]);assert.notEqual(p.p[1],q.p[1]);assert.deepEqual([p.vt,q.vt,p.tw??null,q.tw??null],[q.id,p.id,null,null]);
 const w=yard(['deck'],{vmirror:true,fit:'twin5'});w.tap([100,36,900],[0,0,-1]);const pair=w.place();assert.equal(pair.length,2);pair[0].vt=pair[1].id;pair[1].vt=pair[0].id;w.align(pair[0],'horizontal');assert.equal(w.ship.fits.length,1);assert.equal(w.ship.fits[0].vt??null,null);near(w.ship.fits[0].p[1],20,1e-9);
 // from a slope onto the deck and onto the crest
 const r=yard(['deck','ridge'],{fit:'twin5'});r.down(230,12);const f=settled(r.place()[0]);assert.ok(up(f)[2]>.1);const again=(x,z,alignment)=>{r.run(`st.alignment='${alignment}';designUI.armed=true;designUI.replaceId=${f.id};designUI.replaceList='fits';`);r.down(x,z);const n=r.run('drafts.length');r.run('designUIRequest(hit)');assert.equal(r.run('drafts.length'),n+1,r.notices().join());return r.run('drafts.at(-1)').rows[0].part;};
 assert.deepEqual(up(again(100,30,'none')),[0,1,0]);const crest=again(230,12,'vertical');assert.deepEqual(up(crest),[0,1,0]);near(crest.p[1],49.5,1e-6);assert.equal(crest.p[2],0);
});

test('with 「この武装だけ編集」 the align button takes the twin away only where the weapon comes to stand on the centreline, as before',()=>{
 const y=yard(['deck'],{mirror:true,fit:'twin5'});y.down(100,30);const [a,b]=y.place();y.run('st.fitPairEdit=false');const along=y.align(a,'longitudinal');assert.equal(along.p[0],150);assert.equal(y.ship.fits.length,2);assert.deepEqual([b.p[0],along.tw,b.tw],[100,b.id,a.id],'the other one stays where it is');
 const mid=y.align(a,'vertical');assert.equal(mid.p[2],0);assert.deepEqual(Array.from(y.ship.fits,f=>f.id),[a.id]);assert.equal(mid.tw??null,null);
});

test('while the shapes are still being worked out, a refused place says so instead of claiming that there is no face',()=>{
 const y=yard(['hulls'],{alignment:'vertical'});y.run('pendingModel={...ship,parts:ship.parts.slice()}');y.down(100,30);assert.equal(y.place(),null);assert.match(y.notices().at(-1),/計算中/);assert.deepEqual(y.direct(),[]);assert.match(y.notices().at(-1),/計算中/);
 y.run('pendingModel=null');y.down(100,30);assert.equal(y.place(),null);assert.match(y.notices().at(-1),/取付面がありません/);
});

test('a weapon placed anew keeps everything but its place: number, name, links, load and settings',()=>{
 const y=yard(['deck','ridge'],{mirror:true,fit:'twin55'});y.down(100,30);const [f,twin]=y.place();
 Object.assign(f,{name:'Dorsal 1',paint:[.4,.1,.1],crewProfile:'manual',rateHz:.5,scale:1.1,ped:2,pedShape:'square',pedSize:1.2,round:'proton',plannedRounds:7,vt:null,chargeSalvos:3});const kept=JSON.parse(JSON.stringify(f));
 const POSE=new Set(['p','n','a','tilt','host','local','localNormal','localForward','placement','base','low','slope','float','mountSupport','recessHost']),rest=q=>Object.fromEntries(Object.entries(JSON.parse(JSON.stringify(q))).filter(([k])=>k[0]!=='_'&&!POSE.has(k)));
 for(const [x,z,alignment]of [[60,25,'none'],[230,12,'none'],[230,12,'vertical']]){y.run(`st.alignment='${alignment}';designUI.armed=true;designUI.replaceId=${f.id};designUI.replaceList='fits';`);y.down(x,z);const n=y.run('drafts.length');y.run('designUIRequest(hit)');assert.equal(y.run('drafts.length'),n+1,y.notices().join());
  const {rows}=y.run('drafts.at(-1)');assert.equal(rows.length,1,'the twin is not placed a second time');assert.deepEqual(rest(rows[0].part),rest(kept));assert.equal(rows[0].part.id,f.id);assert.equal(rows[0].part.tw,twin.id);
  const q=C.preparePlacementDraft(y.ship,{...JSON.parse(C.publicJSON(rows[0].part)),id:f.id},{...rows[0].request,partId:f.id});assert.equal(q.ok,true,q.error);assert.deepEqual(rest(q.fit),rest(kept),'nor does Core change it');}
});

test('Core: a seat on a crest is accepted as the attachment rule accepts it, and one that hangs over the crest is refused as before',()=>{
 for(const [lift,ok]of [[0,true],[.4,false],[5,false]]){const y=yard(['deck','ridge'],{fit:'twin5'}),s=y.ship,host=s.parts.at(-1),id=s.nextId++,p=[230,49.5+lift,0],n=[0,1,0];
  const q=C.preparePlacementDraft(s,{id,k:'twin5',_fit:true,p,n,a:2,ped:0},{partId:id,list:'fits',entityKind:'fit',mode:'direct',placementModelVersion:C.PLACEMENT_MODEL_VERSION,hostId:host.id,parentStructureId:host.id,hit:{p,n},geometryRevision:1});assert.equal(q.ok,true);assert.equal(q.fit.placement.pendingGeometry,true,'no face looks straight up on a crest: Core settles it');
  q.fit.id=id;s.fits=[q.fit];C.refreshPlacementGeometry(s);const f=s.fits[0];assert.equal(!!f.placement.validationFailed,!ok,'lift '+lift);assert.equal(!f.placement.pendingGeometry&&!f.placement.validationFailed,ok);if(ok)assert.deepEqual([[...f.p],[...f.n]],[p,n]);}
});

test('a launcher set into a crest stands upright there, in the design window and by the button',()=>{
 const fit=Object.keys(C.FITS).find(k=>C.isShipLauncher(k)),L={fit,launcherCols:4,launcherRows:2,launcherEmbedded:true,launcherHeavy:false,launchYaw:0};
 const y=yard(['deck','shallow'],{...L,alignment:'vertical'});y.down(230,9);const f=settled(y.place()[0]);assert.deepEqual(up(f),[0,1,0]);near(f.p[1],43.5,1e-6);
 const b=yard(['deck','shallow'],L);b.down(230,9);const g=settled(b.place()[0]);assert.ok(up(g)[2]>.1,'on the slope it leans with it');const at=b.align(g,'vertical');assert.ok(!at.float);assert.deepEqual(up(at),[0,1,0]);
});

test('a face under a low roof is not taken for the open one, and what stands at the foot of a wall is found again when the design is opened',()=>{
 const y=yard(['deck','roofed'],{alignment:'vertical',fit:'triple40'});y.down(100,20);const f=y.place();assert.equal(f.length,1);near(settled(f[0]).p[1],48,1e-6);
 const w=yard(['deck','house'],{fit:'triple40'});w.down(82,3);const g=settled(w.place()[0]);const back=C.deserialize(C.serialize(w.ship));C.remount(back,{keepFitPose:true});assert.equal(back.fits.length,1);assert.equal(!!back.fits[0].float,false);assert.deepEqual([...back.fits[0].p],[...g.p]);
});

// ---- 2026-12-25 #217 (user「新規設置だと中央配置が行けるけど移動させると駄目になる」): a weapon that is moved takes the middle by the same rules as a newly placed one ----
function mover(y){for(const f of ['fitSeatMode','fitLineSurfaces','fitSeatReach','fitSeatNear','fitLinkTargets','fitInteriorShort','fitOnCentre','fitSeatedAt','fitCentredSeat','seatFitMove'])y.run(fn(f));
 // a drag: the first structure face on the line of sight straight down, as dragItemMove reads it
 return {drag(f,x,z){y.box.F=f;y.box.T=[x,z];return y.run('seatFitMove(F,{hit:editorRayEnv([T[0],900,T[1]],[0,-1,0],{structOnly:true})})').status;},slide(f,axis,value){y.box.F=f;y.box.T={axis,value};return y.run('seatFitMove(F,T)').status;}};}
const lean=f=>[...C.fitUp(f)].map(v=>+v.toFixed(6)+0);

test('#217 with 左右対称 on, as it is at the start, a weapon dragged along the ship stays on the centreline while it reaches over it',()=>{
 const r=C.FITS.triple40.r,y=yard(['deck','ridge'],{alignment:'vertical'});y.down(60,4);const [f]=y.place();settled(f);assert.equal(f.p[2],0);y.run("st.alignment='none';st.mirror=true");const m=mover(y);
 assert.equal(m.drag(f,110,r*.6),'moved');assert.deepEqual([...f.p],[110,40,0]);assert.equal(m.drag(f,120,-r*.8),'moved');assert.deepEqual([...f.p],[120,40,0]);
 // onto a ridge: upright on its crest, not leaning to one side
 assert.equal(m.drag(f,230,3),'moved');near(f.p[0],230);near(f.p[1],49.5);assert.equal(f.p[2],0);assert.deepEqual(lean(f),[0,1,0]);
 // drawn off by more than its reach it follows the pointer; back over the middle it takes it again
 assert.equal(m.drag(f,100,r+6),'moved');near(f.p[2],r+6);assert.equal(m.drag(f,100,r*.3),'moved');assert.equal(f.p[2],0);
});

test('#217 a dragged weapon takes the chosen plane and, with 左右対称 on, the middle it reaches over; without either it stands where it is put',()=>{
 const r=C.FITS.triple40.r,y=yard(['deck']);y.down(60,30);const [f]=y.place();settled(f);const m=mover(y);
 assert.equal(m.drag(f,90,r*.5),'moved');assert.deepEqual([...f.p].map(v=>+v.toFixed(6)),[90,40,+(r*.5).toFixed(6)],'neither switch: beside the middle is allowed');assert.equal(m.drag(f,90,0),'moved');assert.equal(m.drag(f,90,2),'moved');near(f.p[2],2,1e-6);
 y.run('st.mirror=true');assert.equal(m.drag(f,100,r*.5),'moved');assert.deepEqual([...f.p],[100,40,0]);assert.equal(m.drag(f,100,r+5),'moved');near(f.p[2],r+5);
 y.run("st.mirror=false;st.alignment='vertical'");assert.equal(m.drag(f,130,35),'moved');assert.deepEqual([...f.p],[130,40,0]);
 y.run("st.alignment='longitudinal'");assert.equal(m.drag(f,40,12),'moved');assert.deepEqual([...f.p],[150,40,12]);
 // no face on the chosen plane: the weapon stays where it is
 const h=yard(['hulls'],{fit:'twin55'});h.down(100,40);const [g]=h.place();settled(g);const at=[...g.p],n=mover(h);h.run("st.alignment='vertical'");assert.equal(n.drag(g,140,38),'refused');assert.deepEqual([...g.p],at);
});

test('#217 a left/right pair moves as a pair and is not drawn into the middle',()=>{
 const r=C.FITS.triple40.r;for(const alignment of ['none','vertical','axis']){const y=yard(['deck'],{mirror:true});y.down(60,30);const [a,b]=y.place();settled(a);settled(b);y.run(`st.alignment='${alignment}'`);const m=mover(y);
  assert.equal(m.drag(a,90,r+3),'moved',alignment);near(a.p[2],r+3);near(b.p[2],-(r+3));near(a.p[0],90);near(b.p[0],90);}
 // within reach of the middle it stays beside it too, and so does one of the two that is edited alone (「対の武装も同時に編集」 off); that one still takes a plane the player chooses
 const y=yard(['deck'],{mirror:true});y.down(60,30);const [a,b]=y.place();settled(a);settled(b);const m=mover(y);assert.equal(m.drag(a,90,r*.5),'moved');near(a.p[2],r*.5,1e-6);near(b.p[2],-r*.5,1e-6);
 y.run('st.fitPairEdit=false');assert.equal(m.drag(a,100,r*.5),'moved');near(a.p[2],r*.5,1e-6);assert.equal(b.p[0],90);y.run("st.alignment='vertical'");assert.equal(m.drag(a,100,9),'moved');assert.equal(a.p[2],0);near(b.p[2],-r*.5,1e-6);
});

test('#217 the alignment and the middle are for weapons: a bridge or window pod of an older save is seated at the pointer as before',()=>{
 const y=yard(['deck'],{alignment:'vertical',mirror:true});y.down(60,4);const [f]=y.place();settled(f);const m=mover(y);y.run('let asked=0;const align0=alignFitPoint;alignFitPoint=(...a)=>{asked++;return align0(...a);};');
 assert.equal(m.drag(f,90,5),'moved');assert.equal(y.run('asked'),1);assert.equal(f.p[2],0);
 for(const k of ['brS','podBridge']){const g={id:90,k,p:[60,40,30],n:[0,1,0],a:2,base:0,ped:0};y.ship.fits.push(g);m.drag(g,90,5);assert.equal(y.run('asked'),1,k);y.ship.fits.pop();}
});

test('#217 a drag that ends where no face lies on the chosen plane says so once, as a new placement does',()=>{
 const run=results=>{const said=[],cx=vm.createContext({C,said,results});vm.runInContext(`let itemDrag={list:'fits',id:1,moving:true,pendingHit:null},dragSnap=null;const ship={fits:[{id:1,k:'twin55',p:[0,0,0]}]},toast=t=>said.push(t),fitAlignRefused=()=>'no face on the plane',touch=()=>{},endDrag=touch,scheduleStats=touch,renderPanel=touch,requestDraw=touch,fitInteriorNotice=touch,fitInteriorShort=()=>false,fitLinks=()=>[],seatFitMove=()=>results.shift();`+fn('dragSeatPending')+fn('dragItemEnd')+`while(results.length){itemDrag.pendingHit={p:[0,0,0],n:[0,1,0]};dragSeatPending(itemDrag);}dragItemEnd(false);`,cx);return [...said];};
 const moved={status:'moved',interior:[]},refused={status:'refused',interior:[]};
 assert.deepEqual(run([moved,{...refused,align:true},{...refused,align:true}]),['no face on the plane']);assert.deepEqual(run([{...refused,align:true},moved]),[]);assert.deepEqual(run([refused]),[]);
});

test('#217 the slider along the ship keeps a weapon on the crest upright in the middle, its lower twin too',()=>{
 const y=yard(['deck','ridge'],{alignment:'vertical'});y.down(205,3);const [f]=y.place();settled(f);assert.deepEqual(lean(f),[0,1,0]);const m=mover(y);
 for(const x of [215,228.4,251]){assert.equal(m.slide(f,0,x),'moved');near(f.p[0],x);assert.equal(f.p[2],0);near(f.p[1],49.5);assert.deepEqual(lean(f),[0,1,0],'at '+x);}
 // the slider across the ship does what it is set to
 assert.equal(m.slide(f,2,7),'moved');near(f.p[2],7,1e-3);
 // its twin of 上下対称 goes along under the keel, upright there as well
 const v=yard(['deck','ridge','keel'],{alignment:'vertical',vmirror:true});v.down(205,3);const pair=v.place();assert.equal(pair.length,2);[pair[0].vt,pair[1].vt]=[pair[1].id,pair[0].id];const top=pair.find(q=>q.p[1]>20),low=pair.find(q=>q.p[1]<20),n=mover(v);
 assert.equal(n.slide(top,0,236),'moved');assert.deepEqual([[...top.p].map(q=>+q.toFixed(6)),lean(top)],[[236,49.5,0],[0,1,0]]);assert.deepEqual([[...low.p].map(q=>+q.toFixed(6)+0),lean(low)],[[236,-9.5,0],[0,-1,0]]);
 assert.equal(n.drag(top,222,4),'moved');assert.deepEqual([[...low.p].map(q=>+q.toFixed(6)+0),lean(low)],[[222,-9.5,0],[0,-1,0]]);
});
