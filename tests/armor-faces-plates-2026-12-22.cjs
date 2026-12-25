'use strict';
/* 2026-12-22 #186 (user「区画壁の装甲は区画メニューの仕切りに装甲圧を決められるようにして、外壁の装甲は該当する構造物メニューでの面(ISDの場合は主船体の4面や各段の2面、ミュニファスントの場合は外部の装甲板)等に
   設定する形にして」「装甲化の仕切りは実際にそのように描画されるべきでは」): the armor of each face of a structure (thickness and density), the ship-wide values for the faces without their
   own, and the armored partitions and the plates round the machinery as solids of their real thickness, cut to the ship's section. */
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),zlib=require('node:zlib'),assert=require('node:assert/strict'),{test}=require('node:test');
const root=path.resolve(process.env.KS_TEST_ROOT||path.join(__dirname,'..')),{C}=require(path.join(root,'scripts/update-ship-examples.cjs')).loadRuntime(root);
const app=fs.readFileSync(path.join(root,'js/app.js'),'utf8'),J=v=>JSON.parse(JSON.stringify(v,(k,x)=>k[0]==='_'?undefined:x));
const near=(a,b,e,m)=>assert.ok(Math.abs(a-b)<=e*Math.max(1,Math.abs(b)),`${m||''} ${a} vs ${b}`);
const volume=T=>{const o=[T[0],T[1],T[2]];T=Float64Array.from(T,(x,i)=>x-o[i%3]);let v=0;for(let i=0;i<T.length;i+=9)v+=(T[i]*(T[i+4]*T[i+8]-T[i+5]*T[i+7])+T[i+1]*(T[i+5]*T[i+6]-T[i+3]*T[i+8])+T[i+2]*(T[i+3]*T[i+7]-T[i+4]*T[i+6]))/6;return v;};
const span=T=>{const b=[Infinity,Infinity,Infinity,-Infinity,-Infinity,-Infinity];for(let i=0;i<T.length;i++){const a=i%3;b[a]=Math.min(b[a],T[i]);b[a+3]=Math.max(b[a+3],T[i]);}return b;};
const box=(form='box')=>{const s=C.newShip({L:300,W:120,H:80,assembly:true},'Plates');s.parts=[{id:1,k:'struct',form,c:[150,40,0],s:[300,120,80],taper:0}];s.fits=[];s.nextId=2;return s;};

test('a face of a structure takes its own thickness and density; the untouched one of the two stays exactly as it was, and both are saved',()=>{
 const s=box(),of=face=>C.structureArmorFaces(s,1).filter(x=>x.face===face).map(x=>C.surfaceConfig(s,x.id).armor);
 const ship=of('top')[0].thickness;assert.equal(C.setStructureFacePlating(s,1,'top',{t:3.630001}).ok,true);assert.ok(of('top').every(a=>a.thickness===3.630001));assert.ok(of('bottom').every(a=>a.thickness===ship),'the other faces keep the ship-wide value');
 assert.equal(C.setStructureFacePlating(s,1,'top',{d:4000.25}).ok,true);assert.ok(of('top').every(a=>a.thickness===3.630001&&a.dens===4000.25));
 const r=C.deserialize(J(C.serialize(s)));assert.deepEqual(J(r.parts[0].faceArmor),{top:{t:3.630001,d:4000.25}});
 assert.equal(C.setStructureFacePlating(s,1,'top',{t:-1}).ok,false);assert.equal(C.setStructureFacePlating(s,1,'side',{t:1}).ok,false);assert.equal(C.setStructureFacePlating(s,99,'top',{t:1}).ok,false);
 assert.equal(C.clearStructurePlating(s,1).ok,true);assert.ok(of('top').every(a=>a.thickness===ship));assert.equal(s.parts[0].faceArmor,undefined);
});

test('the faces are kept in one order whatever order they were set in, so a design saved and loaded is the same text',()=>{
 const make=order=>{const s=C.newShip({L:300,W:90,H:50},'P');C.ensurePrimaryHull(s);const h=s.parts.find(p=>C.isHullStructure(p));for(const f of order)assert.equal(C.setStructureFacePlating(s,h,f,{t:.7,d:300}).ok,true);return {s,h};},a=make(['top','bottom','port']),b=make(['port','bottom','top']);
 assert.equal(JSON.stringify(a.h.faceArmor),JSON.stringify(b.h.faceArmor));const back=C.deserialize(JSON.parse(JSON.stringify(C.serialize(b.s))));assert.equal(JSON.stringify(back.parts.find(p=>p.id===b.h.id).faceArmor),JSON.stringify(b.h.faceArmor));
});
test('the ship-wide thickness reaches every face without its own value, also in a design that still carries the old ship-wide record (legacyArmor)',()=>{
 for(const legacy of [undefined,.45]){const s=box();C.setStructureFacePlating(s,1,'fore',{t:7});if(legacy!=null)s.surfaces.legacyArmor=legacy;if(legacy!=null)assert.equal(C.shipFaceArmor(s),legacy);
  assert.equal(C.setShipFaceArmor(s,2),true);assert.equal(C.shipFaceArmor(s),2);const t=face=>C.structureArmorFaces(s,1).filter(x=>x.face===face).map(x=>C.surfaceConfig(s,x.id).armor.thickness);
  assert.ok(t('top').every(v=>v===2));assert.ok(t('fore').every(v=>v===7));const r=C.deserialize(J(C.serialize(s)));assert.equal(C.shipFaceArmor(r),2);}
 assert.equal(C.setShipFaceArmor(box(),-1),false);
});

test('an armored partition is a closed plate as thick as its armor and as wide and high as the ship there',()=>{
 const s=box(),z=C.zoneSplit(s,1,0,150);assert.equal(C.zoneArmorSolids(s).length,0,'no plate without armor');C.zoneSetCutArmor(s,z.cut,4,4990);
 const [p]=C.zoneArmorSolids(s),row=C.zonePartitionArmor(s).rows[0];assert.equal(p.id,z.cut);assert.equal(p.what,'cut');near(volume(p.tris),4*120*80,1e-6);near(volume(p.tris),row.volume,1e-6,'the volume counted for it');
 span(p.tris).forEach((v,i)=>near(v,[148,0,-60,152,80,60][i],1e-6));assert.ok(p.lines.length>=8*6,'with its outline');
 C.zoneSetCutArmor(s,z.cut,9,4990);{const b=span(C.zoneArmorSolids(s)[0].tris);near(b[3]-b[0],9,1e-6);}
 C.zoneMove?.(s,z.cut,100);{const b=span(C.zoneArmorSolids(s)[0].tris);near((b[0]+b[3])/2,100,1e-3,'the plate goes with the partition');}
 C.zoneSetCutArmor(s,z.cut,0,4990);assert.equal(C.zoneArmorSolids(s).length,0);
 C.zoneSetCutArmor(s,z.cut,4,4990);s.zoning='parts';assert.equal(C.zoneArmorSolids(s).length,0,'a design without zones has no partitions');
});

test('a plate follows the section of the ship: across a round body it is as wide as the body is there, across two overlapping bodies it is one plate',()=>{
 const disc=C.newShip({L:300,W:80,H:80,assembly:true},'Round');disc.parts=[{id:1,k:'struct',form:'cylinder',c:[150,40,0],s:[300,80,80],taper:0}];disc.fits=[];disc.nextId=2;const z=C.zoneSplit(disc,1,0,50);assert.ok(z.ok,z.error);C.zoneSetCutArmor(disc,z.cut,5,4990);
 {const [p]=C.zoneArmorSolids(disc),v=volume(p.tris),want=80*Math.sqrt(1-(100/150)**2)*80*5/* an upright elliptical cylinder, 100 m before its middle */;assert.ok(v>.95*want&&v<1.01*want,`${v} of ${want}`);}
 const two=box();two.parts.push({id:2,k:'struct',form:'box',c:[150,90,0],s:[100,40,40],taper:0});two.nextId=3;const y=C.zoneSplit(two,1,0,150);C.zoneSetCutArmor(two,y.cut,4,4990);
 {const p=C.zoneArmorSolids(two).find(q=>q.id===y.cut),v=volume(p.tris),alone=4*120*80,both=alone+4*40*30/* the upper body stands 10 m in the lower one */;near(v,both,1e-3,'the overlap counted once');}
});

test('the bundled Imperial: its four armored partitions and the three plates round the machinery, each of its own thickness, about the volume counted',()=>{
 const o=JSON.parse(zlib.gunzipSync(fs.readFileSync(path.join(root,'data/examples/imperial/design.json.gz')))),s=C.deserialize(J(o.design||o)),rows=C.zonePartitionArmor(s).rows,plates=C.zoneArmorSolids(s);
 assert.deepEqual(J(plates.filter(p=>p.what==='cut').map(p=>p.id)).sort((a,b)=>a-b),J(rows.map(r=>r.id)).sort((a,b)=>a-b));assert.equal(rows.length,4)/* 2026-12-25 #209 (user on the design of 2026-12-24「作例はこれを使って」): its division has four partitions between the bow and the reactor (x 1,440, 1,106, 686, 662); the former bundled design had five */;assert.deepEqual(J(plates.filter(p=>p.what==='citadel').map(p=>p.id)),['cit:fore','cit:port','cit:stbd']);
 for(const p of plates){const b=span(p.tris),axis=p.id==='cit:port'||p.id==='cit:stbd'?2:0;assert.ok(b[axis+3]-b[axis]<=p.t+1e-2&&b[axis+3]-b[axis]>.9*p.t,`${p.id} ${b[axis+3]-b[axis]} of ${p.t}`);}
 const drawn=plates.filter(p=>p.what==='cut').reduce((n,p)=>n+volume(p.tris),0),counted=rows.reduce((n,r)=>n+r.volume+(r.open||[]).reduce((a,o)=>a+o.area,0)*r.t/* 2026-12-24 #210 (user「中のパーツは装甲を跨ぐと貫通する(パーツの方が優先され弱点になる)」): the counted plate is less by what stands across it; the drawn one is whole (user「表示上はパーツを優先して描けばいい」) */,0);assert.ok(drawn>.8*counted&&drawn<1.2*counted,`${drawn} against ${counted}`);
 // 2026-12-25 #209: in the design delivered on 2026-12-24 nothing stands across the Imperial's partitions; the Venator's machinery stands across two of its three
 const whole=l=>l.reduce((n,r)=>n+r.volume+(r.open||[]).reduce((a,o)=>a+o.area,0)*r.t,0),less=l=>l.reduce((n,r)=>n+r.volume,0);assert.ok(rows.every(r=>!r.open?.length));near(less(rows),counted,1e-9);
 const v=JSON.parse(zlib.gunzipSync(fs.readFileSync(path.join(root,'data/examples/venator/design.json.gz')))),w=C.deserialize(J(v.design||v)),W=C.zonePartitionArmor(w).rows,shown=C.zoneArmorSolids(w).filter(p=>p.what==='cut').reduce((n,p)=>n+volume(p.tris),0);
 assert.equal(W.filter(r=>r.open?.length).length,2);assert.ok(less(W)<.95*whole(W));assert.ok(shown>.8*whole(W)&&shown<1.2*whole(W),`${shown} against ${whole(W)}`);
});

test('the pictures: solid plates in the see-through view, the picked partition in its own colour, in both renderers',()=>{
 const cx=vm.createContext({console,navigator:{language:'ja'},window:{},document:undefined,performance});for(const f of ['data/reference.js','data/imperial2.js','data/fleet.js','js/core.js','js/gfx.js'])vm.runInContext(fs.readFileSync(path.join(root,f),'utf8'),cx,{filename:f});const G=vm.runInContext('Gfx',cx);
 const s=box(),z=C.zoneSplit(s,1,0,150);C.zoneSetCutArmor(s,z.cut,4,4990);const solids=C.zoneArmorSolids(s),plain=G.meshZoneArmor(solids,null),picked=G.meshZoneArmor(solids,z.cut);
 assert.equal(plain.mesh.ni,solids[0].tris.length/3);assert.notDeepEqual([...plain.mesh.col.slice(0,3)],[...picked.mesh.col.slice(0,3)]);
 const gfx=fs.readFileSync(path.join(root,'js/gfx.js'),'utf8');assert.match(gfx,/this\.drawMesh\('zoneArmor', m, XRAY_ARMOR_ALPHA/);assert.match(gfx,/this\.rasterMesh\(this\.meshes\.zoneArmor\?\.geo,'zoneArmor',XRAY_ARMOR_ALPHA,null\)/);
 assert.match(app,/st\.view==='xray'&&fleet\.mode==='design'/);
});

test('the windows: a partition row sends only the field that was changed; the ship-wide window sets the values of the other faces and the composite efficiency',()=>{
 assert.match(app,/const tv=dens\?was\.t:v,dv=dens\?v:was\.dens;/);assert.match(app,/case 'arh': live\('外殻装甲', 'none', \(\) => \{ C\.setShipFaceArmor\(ship, v\); \}/);assert.match(app,/case 'are': live\('複合装甲の効率'/);
 const s=box();s.armor.composite=10;assert.equal(C.armorComposite(s),10);near(C.armorWeightDensity(4990,s),499,1e-9);const r=C.deserialize(J(C.serialize(s)));assert.equal(C.armorComposite(r),10);
});

test('a face set with the symmetry on goes to the face that is its mirror image on each copy: across the middle, across the horizontal plane, and both',()=>{
 const from=app.indexOf('function facePlatingLinks('),links=app.slice(from,app.indexOf('\n}',from)+2);assert.ok(from>0);let seen=0;
 for(const o of [{},{pitch:12},{roll:25},{yaw:20,pitch:-8,roll:15},{form:'trap',angles:[10,20,5,30],taper:.3}]){
  const s=C.newShip({L:400,W:120,H:80},'Mirror');s.parts=[];s.fits=[];const add=q=>{q.id=s.nextId++;s.parts.push(q);return q;},a=add({k:'struct',form:'box',c:[200,130,150],s:[60,30,20],taper:0,...o}),tw=add(C.mirrorPart(a,s)),vt=add(C.vmirrorPart(a,s)),vtw=add(C.mirrorPart(vt,s));
  a.tw=tw.id;tw.tw=a.id;a.vt=vt.id;vt.vt=a.id;vt.tw=vtw.id;vtw.tw=vt.id;tw.vt=vtw.id;vtw.vt=tw.id;s._cache=null;
  const patches=C.surfacePatches(s),facing=(id,face)=>{const v=[0,0,0];for(const q of patches)if(q.host==='p'+id&&q.face===face)for(let i=0;i<3;i++)v[i]+=q.normal[i]*q.area;return C.norm(v);};
  const of=vm.runInNewContext(`${links};facePlatingLinks`,{ship:s,st:{mirror:true,vmirror:true}}),turn=new Map([[a.id,[1,1,1]],[tw.id,[1,1,-1]],[vt.id,[1,-1,1]],[vtw.id,[1,-1,-1]]]);
  for(const face of new Set(patches.filter(q=>q.host==='p'+a.id).map(q=>q.face))){const n=facing(a.id,face),L=of(a,face);assert.equal(L.length,4);
   for(const [q,f] of L){const m=facing(q.id,f),k=turn.get(q.id);assert.ok(C.dot(m,n.map((v,i)=>v*k[i]))>.999,`${face} -> ${q.id}:${f}`);seen++;}}}
 assert.ok(seen>=100,`${seen} faces looked at`);
});

// 2026-12-23 (additional review): the plates round the machinery were worked out again at every step of the 集中防御 slider (0.1-0.3 s each on a big ship), and the outline of the picked
// face stayed where the structure had been.
test('while the hand is on the 集中防御 slider or a partition the plates wait; the outline of the picked face follows its structure',()=>{
 const at=app.indexOf('let zoneArmorKey='),body=app.slice(at,app.indexOf('\nfunction refreshZoneFill(',at));assert.ok(at>0&&/function zoneArmorWait\(\)/.test(body));let work=0,due=null;
 const cx=vm.createContext({ship:{armor:{cit:1},parts:[],zones:null},S:{},st:{view:'xray',zone:{}},fleet:{mode:'design'},trial:{},voy:{},eng:{adoptedGen:1,statsGen:1},zoneActive:()=>false,C:{zoneArmorSolids:()=>{work++;return [];}},Gfx:{meshZoneArmor:()=>({mesh:1,lines:1}),Geo:function(){},lineSet:()=>({out:()=>1})},view:{upload(){},setLines(){}},requestDraw(){},setTimeout:f=>(due=f,7),clearTimeout:()=>{due=null;}});
 vm.runInContext(body+';globalThis.redraw=refreshZoneArmor;globalThis.wait=zoneArmorWait;',cx);cx.redraw();assert.equal(work,1);
 for(let i=0;i<20;i++){cx.wait();cx.ship.armor.cit+=.05;cx.redraw();}assert.equal(work,1,'none while the slider moves');due();assert.equal(work,2,'once when it rests');cx.redraw();assert.equal(work,2);cx.ship.armor.cit=3;cx.redraw();assert.equal(work,3,'and at once for any other change');
 assert.match(app,/case 'arc': zoneArmorWait\(\); live\('集中防御'/);
 // a step that fails part way (the zone picture) still lets the plates come back
 const m=app.indexOf('function zoneMoveLive('),move=app.slice(m,app.indexOf('\n}',m)+2),mx=vm.createContext({beginDrag(){},C:{zoneMove:()=>({ok:true,at:5})},ship:{},$:()=>null,zonePos:String,zoneArmorLater:0,clearTimeout(){},refreshZoneOverlay(){throw Error('x');},zoneArmorWait(){mx.waits=(mx.waits||0)+1;}});
 vm.runInContext(move+';globalThis.go=zoneMoveLive;',mx);assert.throws(()=>mx.go(1,5),/x/);assert.equal(mx.waits,1);
 const f=app.indexOf('function finishEngineAdoption('),fin=app.slice(f,app.indexOf('\n}',f)+2),seen=[],fx=vm.createContext({ship:{},eng:{gen:3,adoptedGen:3},st:{plateFace:{id:4,face:'top'}},plateFaceShow:(id,face)=>seen.push([id,face]),titleVisible:()=>false,...Object.fromEntries(['hideBusyOverlay','refreshOverlay','renderPanelInfo','updateAviationUI','refreshDerivedPanel','autosave','engineStatus'].map(n=>[n,()=>{}]))});
 const g=app.indexOf('function onEngineSurfaceGeometry('),sur=app.slice(g,app.indexOf('\n}',g)+2);fx.dragSnap=null;fx.meshStore={};fx.adoptEngineState=m=>{fx.ship._geoProxy=m.proxy;fx.eng.adoptedGen=m.gen;return true;};
 vm.runInContext(fin+sur+';globalThis.go=finishEngineAdoption;globalThis.second=onEngineSurfaceGeometry;',fx);
 // The Worker answers twice: the list of faces is in the second answer only. The first must not empty the outline, the second lays it out again.
 fx.eng.geoGen=3;fx.adoptEngineState({gen:3,proxy:{}});fx.go({gen:3},true);assert.deepEqual(seen,[],'no list of faces yet');fx.second({gen:3,proxy:{surfaces:[]}});assert.deepEqual(seen,[[4,'top']],'the new shapes are in: its outline is laid out again');
 // Both in one, as after a drag: laid out once.
 fx.eng.gen=fx.eng.geoGen=4;fx.second({gen:4,proxy:{surfaces:[]}});assert.equal(seen.length,2);fx.st.plateFace=null;fx.go({gen:4},true);fx.second({gen:4,proxy:{surfaces:[]}});assert.equal(seen.length,2);
});
