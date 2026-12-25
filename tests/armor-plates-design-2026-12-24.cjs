'use strict';
/* 2026-12-24 #205 (user「透視で見える装甲は区画の装甲だけじゃなく船体の装甲も」「装甲は実際にモジュール扱いで」): the armor as plates in the design screen. Core.armorPlates is a view of the values the design has
   (no part, nothing saved), and its rows add up to the ship's armor. The page lists the plates, shows one on a tap in the see-through view, and opens each where its value is set.
   The page's functions are the real ones, run on a small document; the panels that have nothing to do with armor are stand-ins. */
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),zlib=require('node:zlib'),assert=require('node:assert/strict'),{test}=require('node:test');
const root=path.resolve(process.env.KS_TEST_ROOT||path.join(__dirname,'..')),{C}=require(path.join(root,'scripts/update-ship-examples.cjs')).loadRuntime(root);
const app=fs.readFileSync(path.join(root,'js/app.js'),'utf8'),J=v=>JSON.parse(JSON.stringify(v,(k,x)=>k[0]==='_'?undefined:x)),RHO=4990;
const near=(a,b,e,m)=>assert.ok(Math.abs(a-b)<=e*Math.max(1,Math.abs(b)),`${m||''} ${a} vs ${b}`),sum=(rows,key)=>rows.reduce((n,r)=>n+r[key],0);

// A box of 400 × 120 × 80 m with a smaller one on its top (100 × 60 × 40), a reactor and a fuel tank near the bow, and a partition ahead of them.
function design(o={}){
 const s=C.newShip({L:400,W:120,H:80,assembly:true},'Plates');s.parts=[];s.fits=[];s.nextId=1;s.saveId='plates';s.armor={hull:.5,cit:o.cit??1,hullDens:RHO,citDens:RHO,...(o.composite?{composite:o.composite}:{})};
 C.placePart(s,'struct',[200,40,0],[400,120,80],{form:'box'},false);s.parts.push({id:s.nextId++,k:'gen',c:[345,40,0],d:50},{id:s.nextId++,k:'fuel',c:[326,40,45],d:10});C.placePart(s,'struct',[150,100,0],[100,60,40],{form:'box'},false);
 if(o.cut!==0){const z=C.zoneSplit(s,1,0,380);C.zoneSetCutArmor(s,z.cut,o.cut??2,RHO);}if(o.wall!==0)C.setReactorWall(s,2,o.wall??3,RHO);if(o.top!==0)C.setPartFaceArmor(s,1,'top',o.top??4,1000);return s;
}
const survey=s=>({surfaces:C.surfacePatches(s).map(({config,_part,...p})=>p),surfacePartitions:JSON.stringify(s.surfaces?.partitions||null)}),copy=s=>C.deserialize(J(C.serialize(s)));
const cutId=C.zoneSplit(design({cut:0}),1,0,380).cut,CUT='cut-'+cutId;

test('the plates are the open faces of the structures, the armored partitions, the three plates of the box and the reactor\'s wall, and add up to the ship\'s armor',()=>{
 const s=design(),S=C.computeStats(s),{rows,volume,mass,pending}=C.armorPlates(s,S),row=id=>rows.find(r=>r.id===id);
 assert.deepEqual(J(rows.map(r=>r.id)).sort(),['aft','bottom','fore','port','stbd','top'].map(f=>'face-1-'+f).concat(['aft','fore','port','stbd','top'].map(f=>'face-4-'+f),[CUT,'cit-fore','cit-port','cit-stbd','wall-2']).sort(),'the covered bottom of the upper box is no plate');
 assert.equal(pending,false);near(volume,S.armorInteriorVolume,1e-12,'volume');near(mass,S.armorMass,1e-12,'mass');near(sum(rows,'volume'),volume,1e-12);near(sum(rows,'mass'),mass,1e-12);
 const top=row('face-1-top');assert.deepEqual([top.what,top.host,top.part,top.face,top.t,top.dens],['face','p1',1,'top',4,1000]);near(top.area,400*120-100*60,1e-9,'the open part of the face');near(top.mass,top.area*4*1000,1e-12);assert.equal(row('face-1-port').t,.5,'the ship-wide value');
 const cut=row(CUT);assert.deepEqual([cut.what,cut.cut,cut.axis,cut.t,cut.dens],['cut',cutId,0,2,RHO]);near(cut.area,120*80,.03,'the ship\'s section, by the cells of the zones');
 near(row('cit-fore').area,50*75,1e-9);near(row('cit-port').area,50*50,1e-9);near(row('cit-stbd').area,50*50,1e-9);near(sum(rows.filter(r=>r.what==='citadel'),'area'),S.citArea,1e-12,'the box');
 const wall=row('wall-2');assert.deepEqual([wall.what,wall.part,wall.t],['reactor',2,3]);near(wall.area,Math.PI*50**2,1e-9);
 assert.doesNotMatch(C.publicJSON(s),/armorPlates|face-1-top/,'a plate is nothing the design saves');
});

test('composite plating weighs less, and a design without a record of its faces, without inner armor or without anything has the plates it has',()=>{
 const a=design({composite:7}),A=C.computeStats(a),p=C.armorPlates(a,A);near(p.mass,A.armorMass,1e-12);near(p.volume,A.armorInteriorVolume,1e-12);near(p.rows.find(r=>r.id==='cit-fore').mass,3750*RHO/7,1e-12);
 const b=design({cit:0,cut:0,wall:0,top:0});assert.equal(b.surfaces,undefined);const B=C.computeStats(b),q=C.armorPlates(b,B);assert.ok(q.rows.length===11&&q.rows.every(r=>r.what==='face'));near(q.mass,B.armorMass,1e-12);near(q.volume,B.armorInteriorVolume,1e-12);
 const none=C.newShip({L:300,W:90,H:50,assembly:true},'Empty');none.parts=[];assert.deepEqual(J(C.armorPlates(none,null)),{rows:[],volume:0,mass:0,pending:false});
});

test('a face whose strips differ is one plate: no single thickness, its mass summed strip by strip',()=>{
 const s=C.newShip({L:300,W:90,H:50},'Strips');C.ensurePrimaryHull(s);const strips=C.surfacePatches(s).filter(p=>p.face==='top');assert.ok(strips.length>1);assert.equal(C.setSurfaceConfig(s,[strips[0].id],{armor:{thickness:3}}).ok,true);
 const S=C.computeStats(s),a=C.armorPlates(s,S),top=a.rows.find(r=>r.face==='top');assert.equal(top.t,null);assert.equal(top.dens,C.armorDensity(s,'hull'));
 near(top.volume,C.surfacePatches(s).filter(p=>p.face==='top').reduce((n,p)=>n+p.exposedArea*(p.id===strips[0].id?3:.5),0),1e-9);near(a.mass,S.armorMass,1e-12);near(a.volume,S.armorInteriorVolume,1e-12);
});

test('the names of the plates stay when a structure is moved and when the design is saved and opened',()=>{
 const s=design(),ids=q=>J(C.armorPlates(q,C.computeStats(q)).rows.map(r=>r.id)).sort(),was=ids(s);assert.deepEqual(ids(copy(s)),was);s.parts.find(p=>p.id===4).c=[230,100,0];s._cache=null;assert.deepEqual(ids(copy(s)),was);assert.ok(was.every(id=>!id.includes(':')),'the list\'s rows are split at a colon');
});

test('on the page the faces wait for the Worker\'s survey of the skin; the plates inside do not, and one armored since the figures has no area yet',()=>{
 const s=design(),S=C.computeStats(s),page=copy(s);page._client=true;const a=C.armorPlates(page,S);assert.equal(a.pending,true);assert.deepEqual(J(a.rows.map(r=>r.id)),[CUT,'cit-fore','cit-port','cit-stbd','wall-2']);
 page._geoProxy=survey(s);const b=C.armorPlates(page,S);assert.equal(b.pending,false);assert.deepEqual(J(b.rows),J(C.armorPlates(s,S).rows));
 const fresh=design({cut:0}),T=C.computeStats(fresh);C.zoneSetCutArmor(fresh,C.zoneSplit(fresh,1,0,380).cut,2,RHO);const r=C.armorPlates(fresh,T).rows.find(r=>r.what==='cut');assert.deepEqual([r.t,r.area,r.mass],[2,null,null]);
});

/* Two strips on each side of the Imperial's main hull share an id. The ship's armor (surfaceArmorBudget) took the area of the last for both, 56,828 m³ (0.14%) too much; since 2026-12-24 (#205) every strip counts with its own. */
// 2026-12-25 #209 (user, KUAT_Fleet_R69.zip:「作例はこれを使って」): the delivered Imperial has four armored partitions (x 662, 686, 1,106 and 1,440 m), the one before it had five; and with #208 (user
// 「装甲化するのは船体部と主要な雛壇型に積み上がる構造物だけでよく小さいパーツは非装甲でいい」) only its hull and main tiers have plating: 132 faces, where it had over 500.
test('the bundled Imperial: every plate once, strips that share an id each with their own area, and the sums are the ship\'s',()=>{
 const o=JSON.parse(zlib.gunzipSync(fs.readFileSync(path.join(root,'data/examples/imperial/design.json.gz')))),s=C.deserialize(J(o.design||o));C.syncCompartments(s);const S=C.computeStats(s);
 const {rows,volume,mass}=C.armorPlates(s,S),of=w=>rows.filter(r=>r.what===w).length;assert.deepEqual([of('cut'),of('citadel'),of('reactor')],[4,3,1]);assert.ok(of('face')>=130,'faces '+of('face'));assert.equal(new Set(rows.map(r=>r.id)).size,rows.length);assert.ok(rows.every(r=>r.area>0&&r.mass>0));
 near(volume,S.armorInteriorVolume,1e-9,'volume');near(mass,S.armorMass,1e-9,'mass');
 const last=new Map(),patches=C.surfacePatches(s);for(const p of patches)last.set(p.id,p);const twice=patches.reduce((n,p)=>n+(last.get(p.id).exposedArea-p.exposedArea)*p.config.armor.thickness,0);assert.ok(twice>5e4&&twice<6e4,'what the ship counted too much by the shared ids: '+twice);
});

// ---------- the page ----------
// A small document: enough of one to hold the page's own markup (which it checks for being well formed) and to press what is in it.
class El{
 constructor(tag,attrs={},parent=null){Object.assign(this,{tagName:tag.toUpperCase(),attrs,parentElement:parent,nodes:[],on:{},scrollTop:0});
  this.dataset=new Proxy({},{get:(_,k)=>attrs[El.data(k)],has:(_,k)=>El.data(k) in attrs,set:(_,k,v)=>{attrs[El.data(k)]=String(v);return true;}});
  const list=()=>(attrs.class||'').split(' ').filter(Boolean),put=v=>{attrs.class=[...new Set(v)].join(' ');};this.classList={contains:c=>list().includes(c),add:(...c)=>put([...list(),...c]),remove:(...c)=>put(list().filter(x=>!c.includes(x))),toggle:(c,on=!list().includes(c))=>{put(on?[...list(),c]:list().filter(x=>x!==c));return on;}};}
 static data(k){return 'data-'+String(k).replace(/[A-Z]/g,c=>'-'+c.toLowerCase());}
 static parse(html,into){const re=/<(\/)?([a-z][a-z0-9]*)((?:\s+[\w-]+(?:="[^"]*")?)*)\s*>|([^<]+)/gi;let at=into,m,end=0;while((m=re.exec(html))){assert.equal(m.index,end,'markup: '+html.slice(end,end+80));end=re.lastIndex;if(m[4]!=null)at.nodes.push(m[4].replace(/&(lt|gt|quot|#39|amp);/g,(_,c)=>({lt:'<',gt:'>',quot:'"','#39':"'",amp:'&'})[c]));else if(m[1]){assert.equal(at.tagName,m[2].toUpperCase(),'closed in order: '+html.slice(Math.max(0,m.index-60),end));at=at.parentElement;}
   else{const el=new El(m[2],Object.fromEntries([...m[3].matchAll(/([\w-]+)(?:="([^"]*)")?/g)].map(x=>[x[1],x[2]??''])),at);at.nodes.push(el);if(!/^(input|br|img|hr)$/i.test(m[2]))at=el;}}assert.equal(end,html.length);assert.equal(at,into,'every element is closed');}
 get children(){return this.nodes.filter(n=>n instanceof El);}get all(){return this.children.flatMap(e=>[e,...e.all]);}get textContent(){return this.nodes.map(n=>n instanceof El?n.textContent:n).join('');}set textContent(v){this.nodes=[String(v)];}
 get texts(){return this.nodes.flatMap(n=>n instanceof El?n.texts:n.trim()?[n.trim()]:[]);}
 set innerHTML(html){this.nodes=[];El.parse(html,this);}set outerHTML(html){const box=new El('div',{},this.parentElement),at=this.parentElement.nodes;El.parse(html,box);for(const e of box.children)e.parentElement=this.parentElement;at.splice(at.indexOf(this),1,...box.nodes);}
 insertAdjacentHTML(where,html){const box=new El('div',{},this);El.parse(html,box);for(const e of box.children)e.parentElement=this;this.nodes[where==='afterbegin'?'unshift':'push'](...box.nodes);}
 append(...els){for(const e of els){e.remove();e.parentElement=this;this.nodes.push(e);}}remove(){const p=this.parentElement;if(p)p.nodes=p.nodes.filter(n=>n!==this);}contains(e){for(;e;e=e.parentElement)if(e===this)return true;return false;}
 is(sel){return [...sel.matchAll(/^([a-z][a-z0-9]*)|#([\w-]+)|\.([\w-]+)|\[([\w-]+)(?:="([^"]*)")?\]/g)].every(m=>m[1]?this.tagName===m[1].toUpperCase():m[2]?this.attrs.id===m[2]:m[3]?this.classList.contains(m[3]):m[4] in this.attrs&&(m[5]==null||this.attrs[m[4]]===m[5]));}
 matches(sel){return sel.split(',').some(one=>{const path=one.trim().split(/\s+(?![^[]*\])/);if(!this.is(path.pop()))return false;let e=this.parentElement;for(;path.length&&e;e=e.parentElement)if(e.is(path.at(-1)))path.pop();return !path.length;});}
 closest(sel){for(let e=this;e;e=e.parentElement)if(e.matches(sel))return e;return null;}querySelectorAll(sel){return this.all.filter(e=>e.matches(sel));}querySelector(sel){return this.querySelectorAll(sel)[0]||null;}
 getAttribute(k){return this.attrs[k]??null;}setAttribute(k,v){this.attrs[k]=String(v);}get hidden(){return 'hidden' in this.attrs;}set hidden(v){if(v)this.attrs.hidden='';else delete this.attrs.hidden;}get open(){return 'open' in this.attrs;}set open(v){if(v)this.attrs.open='';else delete this.attrs.open;}get value(){return this.attrs.value;}set value(v){this.attrs.value=String(v);}
 addEventListener(kind,fn){(this.on[kind]||=[]).push(fn);}fire(kind,more={}){for(let e=this;e;e=e.parentElement)for(const fn of e.on[kind]||[])fn({target:this,preventDefault(){},stopPropagation(){},...more});}
 focus(){this.ownerDocument.activeElement=this;}scrollIntoView(){this.ownerDocument.seen.push(this);}get ownerDocument(){let e=this;while(e.parentElement)e=e.parentElement;return e;}
}
const cut=(a,b)=>{const i=app.indexOf(a),j=app.indexOf(b,i+a.length);assert.ok(i>=0&&j>i,a);return app.slice(i,j);},line=start=>cut('\n'+start,'\n');
function fn(name){const start=new RegExp('^function '+name+'\\s*\\(','m').exec(app);assert.ok(start,name);for(let i=app.indexOf('}',start.index);i>=0;i=app.indexOf('}',i+1)){const source=app.slice(start.index,i+1);try{new vm.Script(source);return source;}catch{}}assert.fail('complete '+name);}
const SOURCE={};// cut out of the page once
function sources(){if(SOURCE.code)return SOURCE.code;const armor=cut("case 'armor':\n      h = ",';\n      break;'),wall=cut("if(p.k==='gen'&&!p.room){const w=",'/* 2026-12-21 #170 (user「反応炉の装甲は反応炉のパーツ側で設定する」) */');
 return SOURCE.code=[...['const esc = ','const num = ','const fMass = ','const fTT = ','const ZONE_AXES=','const ARMOR_SLIDE_MAX = ','const editorEngineBounds=','const DESIGN_PLACE_TOOLS=','const foldKey=','let zoneArmorKey='].map(line),cut('const STRUCTURE_ARMOR_FACES=','\nfunction bindStructureFaceArmor('),cut('// ---------- the armor as plates ----------','\n// ---------- multiple selection'),
  `const ARMOR_WINDOW=()=>${armor.slice(armor.indexOf('`'))};const REACTOR_WINDOW=p=>{let html='';${wall}return html;};`,
  ...['ja','slider','armorDens','armorDensOut','compositeOut','bindStructureFaceArmor','bindEdit','bindDesignUI','designUIInspectMode','onTap','tapWant','tapHit','tool','pick','pickRay','partHit','fitPickHit','fitHit','envHit','visibleAt','editorRayEnv','editorPickShip','editorRayPartMayHit','editorPublicKey','enginePending','editorSnapshotForUI','enginePickParts',
   'editHitItem','editTap','findSel','selItem','selClear','designUIInspectTap','designUIInfoPanel','designUIInfoEdit','designUIOpen','designUISpace','designUIClose','designUIReadPanel','designUIContextOpen','designEntityEditable','designCapability','designSpaceNotice','snap','mutate','restore','undo','redo','updateUndo','zonePending','zoneActive','zoneArmorWait','refreshZoneArmor','zoneCutArmorRow'].map(fn)].join('\n');}
function page(o={}){
 const s=o.ship||design(),S=o.S||C.computeStats(s),ship=copy(s);ship.saveId='plates';ship._client=true;ship._geoProxy=survey(s);
 const doc=new El('html'),log={toasts:[],outline:null,picked:undefined,touch:[]};doc.seen=[];doc.createElement=tag=>new El(tag);doc.innerHTML='<body><div id="app" class="dock-off"><button id="btnTrialQuick"></button><button id="btnUndo"></button><button id="btnRedo"></button><span id="shipName"></span><div class="main"><div id="viewport"></div></div><div id="dock"><div id="panel"></div></div><div id="inspBar"></div></div></body>';doc.body=doc.querySelector('body');doc.activeElement=null;
 const cx=vm.createContext({C,console:{...console,error(){}},structuredClone,setTimeout,clearTimeout,document:doc,log,ship0:ship,S0:S,rays:o.rays||{}}),run=source=>vm.runInContext(source,cx);
 run(`let ship=ship0,S=S0,prevS=null,lastOp='',dragSnap=null,enginePickCache=null,hoverLines=null;const I18N=null,T=x=>x,$=s=>document.querySelector(s),$$=s=>document.querySelectorAll(s);
  const eng={gen:1,statsGen:1,adoptedGen:1,geoGen:1,ready:true,error:null},fleet={mode:'design'},trial={on:false},voy={open:false},undoStack=[],redoStack=[],nodes=new Map();
  const designUI={space:${JSON.stringify(o.space||'interior')},drawer:false,details:false,armed:false,layout:null,context:null,info:null},st={tab:'edit',editTool:'select',view:${JSON.stringify(o.view||'xray')},sel:null,multi:{parts:new Set(),fits:new Set()},zone:{cut:null,leaf:null,show:false},folds:{},edOpen:{}};
  const meshStore={geos:{},plates:null}/* the drawn plates come from the Worker: none here */,view={off:[0,0,0],cam:{},ray:x=>rays[x],setSurfaceSelection:(q,ids)=>{log.outline=ids;},upload(){},setLines(){}},Gfx={isHiddenEngineFeed:()=>false,rayFit:(o,d,f)=>C.rayAABB(o,d,C.fitAABB(f)),meshZoneArmor:(solids,picked)=>{log.picked=picked;return null;},meshPlatePick:()=>null,Geo:class{},lineSet:()=>({out:()=>null})};
  const requestDraw=()=>{},syncHud=()=>refreshZoneArmor(),refreshOverlay=()=>refreshZoneArmor(),refreshZoneOverlay=()=>refreshZoneArmor(),hideInspect=()=>{},xfReset=()=>{},updateHint=()=>{},designUIBar=()=>{},scheduleStats=()=>{},autosave=()=>{},updateName=()=>{},reconcileSolidCutter=()=>{},previewHistory=()=>{},sndEdit=()=>{},sndUI=()=>{},toast=m=>log.toasts.push(m),newSaveId=()=>'other';
  const craftDesign=()=>false,selN=()=>1,selSync=()=>{},selPick=(list,id)=>{st.sel={list,id};},veTap=()=>false,designUICancel=()=>{designUI.armed=false;},trenchArmamentCancel=()=>{},designUIEditSession=()=>null,designUIEditApply=()=>{},hullEditorPart=()=>null;
  const designUIBulkRemoveHTML=()=>'',editListHTML=()=>'<div class="ed-list"></div>',zoneListHTML=()=>'<div class="pgroup" id="zone-list"></div>',habitationHTML=()=>'',zonesHTML=()=>'<div class="zone-cut"><button data-zone-cut-pick="'+${cutId}+'"></button></div>';
  const touch=what=>{eng.gen++;if(what!=='none')delete ship._geoProxy;log.touch.push(what);};
  // The start and the end of the real one are about plates: what is marked, and the information window.
  const designUIPanel=()=>{plateFaceSync();designUIInfoPanel();},renderPanel=()=>{const panel=$('#panel'),it=st.sel?findSel(st.sel):null;if(designUI.drawer&&designUI.layout!=='edit')designUIReadPanel();else panel.innerHTML=st.tab==='armor'?ARMOR_WINDOW():!it?'':C.isStructuralPart(it)?structureFaceArmorControls(it):it.k==='gen'?REACTOR_WINDOW(it):'';designUIPanel();};
 `);run(sources());run('bindDesignUI();bindEdit();bindStructureFaceArmor();');
 const $=sel=>doc.querySelector(sel),press=sel=>{const b=typeof sel==='string'?$(sel):sel;assert.ok(b,String(sel));b.fire('click');};
 return {run,doc,log,$,press,ship,
  tap:name=>run(`onTap(${JSON.stringify(name)},0,false,'mouse')`),info:()=>$('#designInfoWindow'),plate:()=>run('designUI.info?.plate??null'),
  list(space){if(run('designUI.space')!==space)run(`designUISpace(${JSON.stringify(space)})`);run("designUIOpen('list')");return $('#armor-list');},
  /* what the Worker sends after an edit: the figures and the survey of the skin */
  worker(){const w=copy(ship);cx.S1=C.computeStats(w);cx.P1=survey(w);run('S=S1;ship._geoProxy=P1;eng.statsGen=eng.adoptedGen=eng.geoGen=eng.gen;eng.error=null;refreshArmorList();designUIInfoPanel();');}};
}
const rowsOf=list=>list.querySelectorAll('[data-design-list-pick]').map(b=>b.dataset.designListPick),texts=list=>list.children.map(e=>e.texts.join(' | '));

test('設置一覧 in the interior: the partitions, the box and the reactor\'s wall under one heading, each with its thickness and mass',()=>{
 const t=page(),list=t.list('interior'),at=t.$('#panel').children.map(e=>e.attrs.id||e.attrs.class);assert.deepEqual(at,['ed-list','zone-list','armor-list'],'after the zones');
 assert.deepEqual(rowsOf(list),[CUT,'cit-fore','cit-port','cit-stbd','wall-2'].map(id=>'plate:'+id));
 const [head,cut,...others]=texts(list);assert.equal(head,'▾ | 装甲板 | 5');assert.match(cut,new RegExp(`^仕切り ${cutId}（前後） \\| 2 m · 9,[3-6]\\d\\d万 t$`));
 assert.deepEqual(others,['集中防御・前面 | 1 m · 1,871万 t | 3枚とも同じ厚さ・密度','集中防御・左舷 | 1 m · 1,248万 t | 3枚とも同じ厚さ・密度','集中防御・右舷 | 1 m · 1,248万 t | 3枚とも同じ厚さ・密度','反応炉 #2 の壁 | 3 m · 1.18億 t']);
 for(const b of list.querySelectorAll('[data-design-list-pick]'))assert.ok(b.matches('button.ed-row.ed-item')&&b.querySelector('.sw')&&b.querySelector('.ed-n'),'a row as the other rows are');
 t.press('[data-edfold="cplates"]');assert.equal(rowsOf(t.$('#armor-list')).length,0,'folded by hand');t.press('[data-edfold="cplates"]');assert.equal(rowsOf(t.$('#armor-list')).length,5);
});

test('設置一覧 in the exterior: the faces by structure, the heaviest first; a long list opens fold by fold',()=>{
 const t=page(),list=t.list('exterior');assert.ok(!t.$('#zone-list'));const rows=rowsOf(list);assert.deepEqual(rows.slice(0,3),['plate:face-1-top','plate:face-1-bottom','plate:face-1-port']);assert.equal(rows.length,11);
 const heads=list.querySelectorAll('[data-edfold]').map(b=>b.dataset.edfold);assert.deepEqual(heads,['cplates','cplates-p1','cplates-p4']);
 const all=J(t.run('armorPlatesNow().rows')),mass=id=>all.find(r=>r.id===id).mass;for(const host of [1,4]){const ids=rows.map(r=>r.slice(6)).filter(id=>id.startsWith(`face-${host}-`));for(let i=1;i<ids.length;i++)assert.ok(mass(ids[i-1])>=mass(ids[i]),ids.join());}
 assert.match(texts(list)[1],/^▾ \| 構造物 \| #1 · .+ t$/);assert.equal(texts(list)[2],'上面 | 4 m · 1.68億 t');
 assert.doesNotMatch(list.textContent,/NaN|undefined|null/);
 const long=design({cit:0});for(let i=0;i<5;i++)C.placePart(long,'struct',[40+60*i,-30,0],[40,40,20],{form:'box'},false);const u=page({ship:long}),closed=u.list('exterior');assert.deepEqual(closed.querySelectorAll('[data-edfold]').map(b=>[b.dataset.edfold,b.getAttribute('aria-expanded')]),[['cplates','false']],'over 30 plates: closed');
 u.run("st.edOpen.cplates=true;renderPanel();");assert.equal(u.$('#armor-list').querySelectorAll('[data-edfold]').length,8);assert.equal(rowsOf(u.$('#armor-list')).length,0);u.run("st.edOpen['cplates-p1']=true;renderPanel();");assert.ok(rowsOf(u.$('#armor-list')).every(id=>id.startsWith('plate:face-1-'))&&rowsOf(u.$('#armor-list')).length===6);
});

test('while figures or the survey are awaited the masses read 計算中, and the block alone is written again when they come or fail',()=>{
 const t=page();t.list('interior');t.run('eng.gen++;renderPanel()');assert.ok(texts(t.$('#armor-list')).slice(1).every(x=>/ · 計算中( \||$)/.test(x)),texts(t.$('#armor-list')).join('\n'));
 const zones=t.$('#zone-list'),button=t.$(`[data-design-list-pick="plate:${CUT}"]`);button.focus();t.run('refreshArmorList()');assert.equal(t.$('#zone-list'),zones,'nothing else is written');assert.equal(t.doc.activeElement.dataset.designListPick,`plate:${CUT}`,'the focus stays');assert.notEqual(t.doc.activeElement,button);
 t.worker();assert.doesNotMatch(t.$('#armor-list').textContent,/計算中/);t.run("eng.error='x';refreshArmorList()");assert.match(t.$('#armor-list').textContent,/計算失敗/);t.run('eng.error=null');
 const e=page();e.run('delete ship._geoProxy');e.list('exterior');assert.deepEqual(texts(e.$('#armor-list')),['▾ | 装甲板 | 計算中']);e.worker();assert.equal(rowsOf(e.$('#armor-list')).length,11);
 // Surveyed once, the rows stay while the skin is surveyed again; so does what they are set to.
 const rows=rowsOf(e.$('#armor-list'));e.run('delete ship._geoProxy;C.setPartFaceArmor(ship,1,"top",6,1000);eng.gen++;refreshArmorList()');assert.deepEqual(rowsOf(e.$('#armor-list')),rows);assert.ok(texts(e.$('#armor-list')).includes('上面 | 6 m · 計算中'),texts(e.$('#armor-list')).join('\n'));e.worker();assert.ok(texts(e.$('#armor-list')).some(x=>/^上面 \| 6 m · 2\.52億 t$/.test(x)));
 // Before the first figures the box stands in the list, without its mass.
 const f=page();f.run('S=null');f.list('interior');assert.deepEqual(rowsOf(f.$('#armor-list')).filter(id=>id.includes('cit-')),['plate:cit-fore','plate:cit-port','plate:cit-stbd']);assert.ok(texts(f.$('#armor-list')).slice(1).every(x=>/計算中/.test(x)));
 e.run('designUIClose()');e.run('refreshArmorList()');
 assert.match(fn('onEngineStats'),/else\{refreshZoneList\(\);if\(typeof refreshArmorList==='function'\)refreshArmorList\(\);\}/);assert.match(fn('onEngineError'),/refreshZoneList\(\); if \(typeof refreshArmorList === 'function'\) refreshArmorList\(\);/);
 assert.match(fn('refreshDerivedPanel'),/fleet\.mode !== 'design'\) return;\s*if \(typeof refreshArmorList === 'function'\) refreshArmorList\(\);/,'also after the survey, which comes with the second answer, and before the test for a field being typed in');
});

test('a face that others cover but for a sliver is not in the list, as in the structure\'s window; it counts all the same',()=>{
 const t=page(),id='face-4-top';assert.ok(rowsOf(t.list('exterior')).includes('plate:'+id));t.run("for(const q of ship._geoProxy.surfaces)if(q.host==='p4'&&q.face==='top')q.exposedArea=.00005*q.area;ship._geoProxy={...ship._geoProxy,surfaces:ship._geoProxy.surfaces.slice()};renderPanel()");
 const row=J(t.run(`armorPlatesNow().rows.find(r=>r.id==='${id}')`));assert.ok(row.area>0&&row.area<.5&&row.area<.01*row.whole&&row.mass>0,JSON.stringify(row));assert.ok(!rowsOf(t.$('#armor-list')).includes('plate:'+id));
 t.run("designUI.info={source:ship,list:'parts',id:4};designUIInfoEdit()");assert.ok(t.$('.plate-hidden').querySelectorAll('[data-plate-face]').some(b=>b.dataset.plateFace==='top'));
});
test('light plates are weighed in kilograms, everywhere',()=>{
 const t=page();assert.deepEqual(J(t.run('[plateM(0),plateM(.0053),plateM(.25),plateM(12)]')),['0 t','5.30 kg','250 kg','12 t']);for(const name of ['armorPlateRowHTML','armorPlateInfoHTML','armorListHTML','armorBoxHTML','structureFaceArmorControls','zoneCutArmorRow'])assert.doesNotMatch(fn(name),/fMass/,name);
});
test('the window 区画割 says how big and how heavy an armored partition\'s plate is; without a 3D view the plates are not drawn',()=>{
 const t=page(),out=()=>{const box=new El('div');t.run(`C.zoneReport(ship).cuts.find(c=>c.id===${cutId})`);El.parse(t.run(`zoneCutArmorRow(C.zoneReport(ship).cuts.find(c=>c.id===${cutId}))`),box);return box.querySelector('output').textContent;},r=J(t.run(`armorPlatesNow().rows.find(r=>r.id==='${CUT}')`));
 assert.equal(out(),`正面から ${t.run(`fTT(C.armorStopTT(${r.t*r.dens}))`)} まで止める 面積 ${t.run(`plateA(${r.area})`)} 質量 ${t.run(`plateM(${r.mass})`)}`);t.run('eng.gen++');assert.match(out(),/面積 計算中 質量 計算中$/);t.run(`eng.gen--;C.zoneSetCutArmor(ship,${cutId},0,1000)`);assert.equal(out(),'装甲なし');
 assert.match(fn('refreshZoneArmor'),/if\(!view\|\|zoneArmorLater\)return;/);
});

// rays into the design: [origin, direction]
const RAYS={reactor:{o:[1000,40,0],d:[-1,0,0]},cut:{o:[1000,40,-40],d:[-1,0,0]},port:{o:[365,60,-1000],d:[0,0,1]},top:{o:[50,1000,0],d:[0,-1,0]},upper:{o:[150,1000,0],d:[0,-1,0]},covered:{o:[150,99,0],d:[0,-1,0]},none:{o:[0,0,5000],d:[0,0,1]}};
test('a tap in the see-through view of the interior: a part first, though a plate stands before it, then the plates inside, then the face of the skin',()=>{
 const t=page({rays:RAYS}),pick=(ray,want='{parts:true,fits:true,plates:true}')=>t.run(`(()=>{const h=pick(${JSON.stringify(ray)},0,${want});return h&&{part:h.part?.id??null,plate:h.plate??null,kind:h.kind,t:h.t};})()`);
 assert.deepEqual(J(pick('reactor')),{part:2,plate:null,kind:'part',t:630},'the partition and the box stand before the reactor');
 assert.deepEqual(J(pick('cut')),{part:null,plate:CUT,kind:'plate',t:619},'the near face of a partition 2 m thick');
 assert.equal(pick('port').plate,'cit-port');assert.equal(pick('port').t,974,'on the outside of the box');
 assert.deepEqual([pick('top').part,pick('top').plate],[1,'face-1-top']);assert.equal(pick('upper').plate,'face-4-top','the nearest face');assert.equal(pick('none'),null);
 t.run('ship.fits.push({id:90,k:"pd",p:[50,80,0],n:[0,1,0],a:2,ped:0})');assert.equal(t.run("pick('top',0,{parts:true,fits:true,plates:true}).fit?.id"),90,'a gun before the skin takes the tap, as before');t.run('ship.fits=[]');
 for(const ray of ['cut','port','top','upper'])assert.equal(pick(ray,'{parts:true,fits:true}').plate,null,'the other picks (hovering, placing, painting) know no plates');assert.equal(pick('cut','{parts:true,fits:true}').part,1);
});

test('a covered face, a face without plating and a skin not surveyed yet are picked as before; so is everything in the outside view',()=>{
 const t=page({rays:RAYS}),plate=ray=>t.run(`pick(${JSON.stringify(ray)},0,{parts:true,fits:true,plates:true})`)?.plate??null;assert.equal(plate('covered'),null,'the big box\'s top under the small one');
 t.run("C.setPartFaceArmor(ship,4,'top',0);eng.gen++");t.worker();assert.equal(plate('upper'),null,'no plating there');
 t.run('delete ship._geoProxy');assert.equal(plate('top'),null);assert.equal(plate('cut'),CUT,'the plates inside do not wait for it');t.tap('top');assert.equal(t.plate(),null);assert.deepEqual(t.log.toasts,['外装の部品は「外装」に切り替えて選択してください。']);
 const n=page({rays:RAYS,view:'normal'}),both=ray=>[true,false].map(p=>J(n.run(`(()=>{const h=pick(${JSON.stringify(ray)},0,{parts:true,fits:true,plates:${p}});return h&&[h.kind,h.part?.id??null,h.t,h.plate??null];})()`)));for(const ray of Object.keys(RAYS)){const [a,b]=both(ray);assert.deepEqual(a,b,ray);assert.ok(!a||a[3]===null,ray);}
 n.tap('top');assert.equal(n.plate(),null);assert.equal(n.log.toasts.length,1,'the refusal of the outside view stays');
 const x=page({rays:RAYS,space:'exterior'});x.tap('top');assert.deepEqual([x.plate(),x.run('st.sel.id')],[null,1],'in the exterior a tap on the skin takes the structure');x.tap('cut');assert.equal(x.plate(),CUT);
});

test('a tap or a row of the list shows the plate: kind, name, thickness, density, area, volume, mass, what it stops, and 編集',()=>{
 const t=page({rays:RAYS}),values=()=>Object.fromEntries(t.info().querySelectorAll('dl div').map(d=>[d.children[0].textContent,d.children[1].textContent]));
 t.tap('top');assert.equal(t.plate(),'face-1-top');assert.equal(t.info().hidden,false);assert.equal(t.info().querySelector('h3').textContent,'上面');
 assert.deepEqual(values(),{'種類':'装甲板','名前':'構造物 #1 · 上面','厚さ':'4 m','密度':'1000 t/m³','面積':'42,000 m²','体積':'168,000.000 m³','質量':'1.68億 t'});
 assert.match(t.info().textContent,/正面から .+ まで止める/);assert.match(t.info().textContent,/最新確定/);assert.equal(t.info().querySelectorAll('[data-design-info-edit]').length,1);assert.equal(t.info().querySelectorAll('[data-design-info-delete],[data-design-info-duplicate]').length,0,'a plate is not a part to copy or remove');
 assert.ok(t.log.outline.length>0&&t.log.outline.every(id=>id.startsWith('p1:top:')),'the face is outlined');assert.deepEqual(J(t.run('st.plateFace')),{id:1,face:'top'});assert.deepEqual(t.log.toasts,[]);assert.equal(t.run('st.sel'),null);
 t.tap('cut');assert.equal(t.plate(),CUT);assert.equal(t.run('st.plateFace'),null,'one mark at a time');assert.equal(t.log.outline.length,0);assert.equal(t.log.picked,cutId,'drawn in the picked colour');assert.equal(values()['名前'],`仕切り ${cutId}（前後）`);
 t.tap('port');assert.equal(t.log.picked,'cit:port');assert.match(t.info().textContent,/3枚とも同じ厚さ・密度/);assert.equal(values()['面積'],'2,500 m²');
 t.tap('reactor');assert.deepEqual([t.plate(),t.run('st.sel.id'),t.log.picked],[null,2,null],'a part again');
 t.list('interior');t.press('[data-design-list-pick="plate:wall-2"]');assert.equal(t.plate(),'wall-2');assert.equal(t.run('designUI.drawer'),false);assert.equal(values()['名前'],'反応炉 #2 の壁');
 t.list('interior');t.press('[data-design-list-pick="plate:cit-stbd"]');assert.equal(t.log.picked,'cit:stbd');t.press('[data-design-info-close]');assert.ok(t.info().hidden);assert.equal(t.log.picked,null,'and the mark goes with the window');
 t.tap('top');t.press('[data-design-info-close]');assert.equal(t.run('st.plateFace'),null);
 const add=page({rays:RAYS});add.run("onTap('top',0,true,'mouse')");assert.equal(add.plate(),null,'adding to a selection takes parts');add.run("st.editTool='multi';onTap('cut',0,false,'mouse')");assert.equal(add.plate(),null);
 for(const more of ["onTap('cut',0,true,'mouse')","st.editTool='multi';onTap('cut',0,false,'mouse')"]){const x=page({rays:RAYS,space:'exterior'});x.run(more);assert.deepEqual([x.plate(),x.run('st.sel?.id')],[null,1],'and reaches the structure round the plates inside, as before');}
 const open=page({rays:RAYS}),edit=()=>{open.tap('reactor');open.press('[data-design-info-edit]');assert.deepEqual(J(open.run('[designUI.drawer,designUI.layout,tool()]')),[true,'edit','edit']);};
 edit();for(const ray of ['top','cut','port']){open.tap(ray);assert.deepEqual([open.plate(),open.run('designUI.drawer'),open.run('designUI.layout')],[null,true,'edit'],'an open window stays under a tap on the armor: '+ray);}
 const list=page({rays:RAYS});list.list('interior');list.tap('port');assert.equal(list.plate(),'cit-port','from the list a tap goes to the plate, as to a part');
 // The window 区画割 takes the armored partitions, and only them: the tapped one is picked there.
 const zones=page({rays:RAYS});zones.run("designUIOpen('zones')");const now=()=>J(zones.run('[designUI.drawer,designUI.layout,st.zone.cut,designUI.info]'));assert.deepEqual(now(),[true,'zones',null,null]);zones.tap('port');assert.deepEqual(now().slice(0,3),[true,'zones',null]);zones.tap('cut');assert.deepEqual(now(),[true,'zones',cutId,null]);zones.tap('top');assert.equal(now()[0],true);
 edit();open.run('designUI.armed=true');open.tap('cut');assert.deepEqual([open.plate(),open.run('designUI.drawer')],[null,true],'not while something is being placed');
});

test('the window follows the design: the values come again after an edit, and it closes when its plate is gone',()=>{
 const t=page({rays:RAYS}),text=()=>t.info().textContent;t.tap('top');
 t.run("mutate('厚さ',()=>C.setPartFaceArmor(ship,1,'top',6,1000),'all');designUIInfoPanel()");assert.equal(t.info().hidden,false,'named while the skin is surveyed again');assert.match(text(),/厚さ6 m密度1000 t\/m³面積計算中体積計算中質量計算中正面から/,'with the thickness and density it is set to now');assert.deepEqual(J(t.run('st.plateFace')),{id:1,face:'top'});
 t.worker();assert.match(text(),/6 m/);assert.match(text(),/2\.52億 t/);
 t.tap('cut');t.run(`mutate('仕切り',()=>C.zoneSetCutArmor(ship,${cutId},5,${RHO}),'none');designUIInfoPanel()`);assert.match(text(),/5 m/,'the thickness is the design\'s own');assert.match(text(),/形状・性能を計算中/);t.run("eng.error='x';designUIInfoPanel()");assert.match(text(),/計算失敗/);t.worker();assert.match(text(),/最新確定/);
 t.run(`mutate('仕切り',()=>C.zoneSetCutArmor(ship,${cutId},0,${RHO}),'none');designUIInfoPanel()`);assert.ok(t.info().hidden);assert.equal(t.run('designUI.info'),null);
 /* a partition the figures say nothing of (it stands where the ship has no inside, and weighs nothing) */const out=design({cut:0}),S=C.computeStats(out);C.zoneSetCutArmor(out,C.zoneSplit(out,1,0,380).cut,2,RHO);const o=page({ship:out,S,rays:RAYS});assert.ok(!rowsOf(o.list('interior')).includes('plate:'+CUT));o.run('designUIClose()');o.tap('cut');assert.equal(o.plate(),CUT);
 assert.match(o.info().textContent,/厚さ2 m.*面積—体積—質量—.*最新確定/);assert.doesNotMatch(o.info().textContent,/計算中/);
});

test('編集 opens the place where each plate is set, with the plate marked and the see-through view kept',()=>{
 const t=page({rays:RAYS}),edit=()=>{t.doc.seen.length=0;t.press('[data-design-info-edit]');};
 t.tap('upper');edit();assert.deepEqual(J(t.run('[designUI.space,designUI.drawer,designUI.layout,st.tab,st.view,st.sel]')),['exterior',true,'edit','edit','xray',{list:'parts',id:4}]);
 const row=t.$('.plate-row.on');assert.equal(row.querySelector('[data-plate-face]').dataset.plateFace,'top');assert.deepEqual(J(t.run('st.plateFace')),{id:4,face:'top'});assert.ok(t.log.outline.every(id=>id.startsWith('p4:top:'))&&t.log.outline.length);
 assert.ok(t.doc.seen.includes(t.$('[data-structure-face-armor-editor]'))&&t.doc.seen.at(-1)===row,'scrolled to that face');assert.equal(t.run('st.folds.edit'),t.run(`foldKey(${JSON.stringify(t.$('[data-structure-face-armor-editor] h4').textContent)})`),'the section that is open');
 t.run('designUIClose()');t.run("designUISpace('interior')");t.tap('cut');edit();assert.deepEqual(J(t.run('[designUI.layout,st.zone.cut,st.zone.leaf,st.zone.show]')),['zones',cutId,null,true]);assert.ok(t.doc.seen.includes(t.$('.zone-cut')));assert.equal(t.log.picked,cutId);
 t.list('interior');t.press('[data-design-list-pick="plate:wall-2"]');edit();assert.deepEqual(J(t.run('[designUI.space,designUI.layout,st.tab,st.view,st.sel]')),['interior','edit','edit','xray',{list:'parts',id:2}]);assert.ok(t.doc.seen.includes(t.$('.reactor-wall')));assert.equal(t.run('st.folds.edit'),t.run(`foldKey(${JSON.stringify(t.$('.reactor-wall h4').textContent)})`));
 t.run('designUIClose()');t.tap('port');edit();assert.deepEqual(J(t.run('[designUI.drawer,designUI.layout,designUI.context,st.tab,st.view,st.sel]')),[true,'edit','armor','armor','xray',null],'the ship-wide sliders need no selected structure');assert.ok(t.doc.seen.includes(t.$('#sl-arc').closest('label')));
 assert.deepEqual(t.log.toasts,[]);assert.ok(!t.$('#app').classList.contains('dock-off'),'the panel is shown');
 t.run("designUIClose();designUISpace('exterior');st.view='normal'");t.list('exterior');t.press('[data-design-list-pick="plate:face-1-fore"]');edit();assert.deepEqual(J(t.run('[st.view,st.sel.id,st.plateFace.face]')),['normal',1,'fore'],'the outside view stays too');
});

test('a face of a wing has no values of its own: its plate opens the ship-wide thickness of the skin',()=>{
 const s=design({cit:0});s.parts.push({id:s.nextId++,k:'wing',form:'airfoil',c:[200,40,90],s:[80,60,4],wing:{thermal:'high'}});const t=page({ship:s}),id=s.nextId-1,wing=t.run(`armorPlatesNow().rows.find(r=>r.part===${id})?.id`);assert.ok(wing,'its open faces weigh as any other');
 t.run(`armorPlateInfo(${JSON.stringify(wing)})`);t.doc.seen.length=0;t.press('[data-design-info-edit]');assert.deepEqual(J(t.run('[designUI.context,st.tab,st.sel]')),['armor','armor',null]);assert.ok(t.doc.seen.includes(t.$('#sl-arh').closest('label')));
});

test('an edit reached through a plate is one step that undo takes back and redo makes again; the plate follows, and the saved design holds it',()=>{
 const t=page({rays:RAYS}),before=C.publicJSON(t.ship),t0=()=>t.run("armorPlatesNow().rows.find(r=>r.id==='face-1-top')?.t??null");t.tap('top');t.press('[data-design-info-edit]');
 const field=t.$('.plate-row.on [data-structure-face-armor="top"]');field.value=6;field.fire('change');assert.deepEqual(J(t.ship.parts[0].faceArmor.top),{t:6,d:1000});assert.equal(t.run('undoStack.length'),1);t.worker();assert.equal(t0(),6);
 assert.equal(C.armorPlates(copy(t.ship),t.run('S')).rows.find(r=>r.id==='face-1-top').t,6);
 t.run('undo()');assert.equal(C.publicJSON(t.ship),before);t.worker();assert.equal(t0(),4);t.run('redo()');t.worker();assert.equal(t0(),6);t.run('undo()');t.worker();
 t.run("designUIClose();designUISpace('interior')");t.tap('cut');t.run(`mutate('仕切りの装甲を変える',()=>C.zoneSetCutArmor(ship,${cutId},5,${RHO}),'none')`);const now=()=>t.run(`armorPlatesNow().rows.find(r=>r.id==='${CUT}').t`);assert.equal(now(),5);t.run('undo()');assert.equal(now(),2);assert.equal(t.plate(),CUT,'the window keeps naming the plate');assert.equal(C.publicJSON(t.ship),before);
});

test('the sliders of the box show the area and mass of its three plates, and the reactor\'s window the area of its wall',()=>{
 const t=page(),line=()=>t.$('[data-armor-box]');t.run("armorPlateOpen('cit-fore')");assert.equal(line().textContent,'面積 8,750 m² · 質量 4,366万 t');const labels=t.$('#panel').querySelectorAll('.sl').map(l=>l.children[1].attrs.id);assert.equal(line().parentElement.children.indexOf(line()),labels.indexOf('sl-acd')+1,'under the density');
 t.run('ship.armor.cit=2;eng.gen++;refreshArmorList()');assert.equal(line().textContent,'面積 計算中 · 質量 計算中');t.worker();assert.equal(line().textContent,'面積 8,750 m² · 質量 8,733万 t');t.run('ship.armor.cit=0;eng.gen++;refreshArmorList()');assert.ok(line().hidden,'no box');
 assert.match(app,/if\(\['arc','acd','are'\]\.includes\(k\)&&typeof refreshArmorList==='function'\)refreshArmorList\(\);/);
 const w=page();w.run("armorPlateOpen('wall-2')");assert.match(w.$('.reactor-wall output').textContent,/^正面から .+ まで止める 面積 7,854 m² 質量 1\.18億 t$/);
});

// #211 (user「分離主義系の艦艇の外殻のようなパーツはそれそのものが装甲の構造物として扱えないか」): the switch in the structure's window.
const structureWindow=(t,id)=>{t.run(`designUISpace('exterior');designUI.info={source:ship,list:'parts',id:${id}};designUIInfoEdit()`);return t.$('[data-structure-face-armor-editor]');},setSolid=(t,id,on)=>{const c=t.$(`[data-solid-armor="${id}"]`);assert.ok(c,'the switch of #'+id);c.checked=on;c.fire('change');};
test('「この構造物そのものを装甲にする」: one step; the fields of the faces give way to one density and the thickness each side really has, and come back when it is switched off',()=>{
 const s=design();C.setPartFaceArmor(s,4,'top',2,1000);const t=page({ship:s,rays:RAYS}),before=C.publicJSON(t.ship),part=()=>t.ship.parts.find(p=>p.id===4),box=()=>t.$('[data-structure-face-armor-editor]');structureWindow(t,4);
 assert.ok(!('checked' in t.$('[data-solid-armor="4"]').attrs));assert.ok(box().querySelectorAll('[data-structure-face-armor]').length>=5);assert.equal(box().querySelectorAll('[data-solid-armor-dens]').length,0);
 setSolid(t,4,true);assert.equal(part().solidArmor,RHO,'the density of the ship\'s own plating to begin with');assert.equal(t.run('undoStack.length'),1);assert.equal(t.log.touch.at(-1),'all','its zone goes, so the shapes are made again');
 assert.ok('checked' in t.$('[data-solid-armor="4"]').attrs);assert.equal(box().querySelectorAll('[data-structure-face-armor],[data-structure-face-dens],[data-plate-clear]').length,0);assert.equal(t.$('[data-solid-armor-dens="4"]').value,String(RHO));assert.match(box().textContent,/体積 計算中 質量 計算中/);
 t.worker();t.run('renderPanel()');assert.match(box().textContent,/体積 240,000\.000 m³ 質量 12\.0億 t/);const row=f=>box().querySelector(`[data-plate-face="${f}"]`).closest('.plate-row').textContent;
 for(const [face,m] of [['fore',100],['port',60],['top',40]])assert.match(row(face),new RegExp(`厚さ ${m} m 正面から .+ まで止める`),face);assert.equal(box().querySelector('[data-plate-face="bottom"]'),null,'the covered side is no side to be hit');
 // figures alone after a change of the density; what is no density changes nothing
 const field=()=>t.$('[data-solid-armor-dens="4"]'),type=v=>{const f=field();f.value=v;f.fire('change');};type(1000);assert.equal(part().solidArmor,1000);assert.equal(t.log.touch.at(-1),'none');assert.equal(t.run('undoStack.length'),2);t.worker();t.run('renderPanel()');assert.match(box().textContent,/質量 2\.40億 t/);
 for(const v of ['',0,-5]){type(v);assert.equal(part().solidArmor,1000,String(v));}assert.equal(t.run('undoStack.length'),2);type(1e9);assert.equal(part().solidArmor,C.ARMOR_DENSITY.max);
 // switched off: the design is what it was, the values of its faces with it; and each step can be taken back
 setSolid(t,4,false);assert.equal(C.publicJSON(t.ship),before);assert.equal(t.log.touch.at(-1),'all');assert.equal(t.$('[data-structure-face-armor="top"]').value,'2');for(let i=0;i<4;i++)t.run('undo()');assert.equal(C.publicJSON(t.ship),before);assert.equal(t.run('undoStack.length'),0);t.run('redo()');assert.equal(t.ship.parts.find(p=>p.id===4).solidArmor,RHO);
});
test('such a structure is one plate in 設置一覧, in the see-through view and in its information window; 編集 opens the switch',()=>{
 const s=design();assert.equal(C.setPartSolidArmor(s,4,1000).ok,true);const t=page({ship:s,rays:RAYS}),rows=rowsOf(t.list('exterior'));assert.ok(rows.includes('plate:body-4'));assert.ok(!rows.some(id=>id.startsWith('plate:face-4-')));assert.ok(rows.includes('plate:face-1-top'));
 const at=t.$('[data-design-list-pick="plate:body-4"]').textContent;assert.match(at,/構造物そのものが装甲/);assert.match(at,/40 m · 2\.40億 t/);assert.ok(!rowsOf(t.list('interior')).includes('plate:body-4'));t.run('designUIClose()');
 t.tap('upper');assert.equal(t.plate(),'body-4');const text=t.info().textContent;assert.match(text,/構造物 #4 · 構造物そのものが装甲/);assert.match(text,/密度1000 t\/m³/);assert.match(text,/体積240,000\.000 m³質量2\.40億 t/);assert.ok(t.log.outline.length>0&&t.log.outline.every(id=>id.startsWith('p4:')),'its largest side is marked');
 t.press('[data-design-info-edit]');assert.deepEqual(J(t.run('[designUI.space,designUI.layout,st.tab,st.sel]')),['exterior','edit','edit',{list:'parts',id:4}]);assert.ok(t.$('[data-solid-armor-dens="4"]'));
});
test('with the symmetry on the twin becomes armor too, without it only the one; a round body and the hull have no such switch',()=>{
 for(const both of [true,false]){const s=design();C.placePart(s,'struct',[200,40,90],[80,30,4],{form:'box'},true);const [a,b]=s.parts.filter(p=>p.tw!=null).map(p=>p.id);assert.ok(a&&b,'a pair');const t=page({ship:s});t.run(`st.mirror=${both}`);structureWindow(t,a);setSolid(t,a,true);const dens=id=>t.ship.parts.find(p=>p.id===id).solidArmor??null;assert.deepEqual([dens(a),dens(b)],[RHO,both?RHO:null]);assert.equal(t.run('undoStack.length'),1,'one step');t.run('undo()');assert.deepEqual([dens(a),dens(b)],[null,null]);}
 const r=design();C.placePart(r,'struct',[200,40,120],[80,30,30],{form:'cylinder'},false);const id=r.parts.at(-1).id,t=page({ship:r});if(C.isRoundPart(r.parts.at(-1))){const w=structureWindow(t,id);assert.equal(w?.querySelector('[data-solid-armor]')??null,null);assert.equal(C.setPartSolidArmor(r,id,1000).ok,false);}
});
// 2026-12-24, after a second review: the open window of such a structure stood at「計算中」after its figures had come, until something else drew it again.
test('the window of such a structure takes the figures as they come, without being drawn anew: a density being typed in stays',()=>{
 const s=design(),t=page({ship:s,rays:RAYS}),box=()=>t.$('[data-structure-face-armor-editor]');structureWindow(t,4);setSolid(t,4,true);assert.match(box().textContent,/体積 計算中 質量 計算中/);
 // the thickness each side has is the page's own measure: it is there while the figures are awaited
 const row=f=>box().querySelector(`[data-plate-face="${f}"]`).closest('.plate-row').textContent;for(const [face,m] of [['fore',100],['port',60],['top',40]])assert.match(row(face),new RegExp(`厚さ ${m} m 正面から .+ まで止める`),face);
 const outs=box().querySelectorAll('output').length,field=t.$('[data-solid-armor-dens="4"]');field.value='12';field.focus();t.worker();assert.match(box().textContent,/体積 240,000\.000 m³ 質量 12\.0億 t/);assert.equal(t.$('[data-solid-armor-dens="4"]'),field,'the same field');assert.equal(field.value,'12');assert.equal(t.doc.activeElement,field);
 for(const [face,m] of [['fore',100],['port',60],['top',40]])assert.match(row(face),new RegExp(`厚さ ${m} m`),face);assert.equal(box().querySelectorAll('.plate-list').length,1);assert.equal(box().querySelectorAll('output').length,outs,'nothing twice');
 // the next edit's figures too, and with the side picked in the list the keyboard stays on it
 field.value='1000';field.fire('change');assert.match(box().textContent,/質量 計算中/);const top=()=>box().querySelector('[data-plate-face="top"]');top().focus();t.worker();assert.match(box().textContent,/質量 2\.40億 t/);assert.equal(t.doc.activeElement,top());
});
// The same review: the see-through view asks the Worker for the plates; while an edit still waited there, the plates of the design before it were made, thrown away as out of date, and none came.
test('the see-through view chosen while an edit waits in the Worker: the plates come with that edit\'s answer',async()=>{
 const cx=vm.createContext({console,setTimeout,clearTimeout,structuredClone,performance:require('node:perf_hooks').performance});for(const f of ['data/reference.js','data/imperial2.js','data/fleet.js','js/core.js','js/gfx.js','js/engine.js'])vm.runInContext(fs.readFileSync(path.join(root,f),'utf8'),cx,{filename:f});
 const {W,E}=vm.runInContext('({W:Core,E:YardEngine})',cx),got=[],waiting=[],scope={postMessage(m){got.push(m);for(const w of waiting.slice())if(w.ok(m)){waiting.splice(waiting.indexOf(w),1);w.done(m);}}};E.listenWorker(scope);const send=data=>scope.onmessage({data:structuredClone(data)}),until=ok=>new Promise((done,no)=>{const m=got.find(ok);if(m)return done(m);const w={ok,done:q=>{clearTimeout(late);done(q);}},late=setTimeout(()=>no(Error('no answer: '+got.map(m=>m.type+' '+m.gen).join(', '))),20000);waiting.push(w);});
 const s=W.newShip({L:300,W:100,H:40,assembly:true},'t');s.parts=[];s.fits=[];s.nextId=1;s.hullStructureVersion=1;const a=W.placePart(s,'struct',[150,20,0],[200,40,80],{form:'box'},false),b=W.placePart(s,'struct',[150,45,0],[40,10,20],{form:'box'},false);W.setStructureFaceArmor?.(s,a.id,'top',.5);W.setPartFaceArmor(s,a.id,'top',.5,RHO);
 const view={deferSurfaces:true,structureFirst:true,plates:false},edit=(gen,more)=>send({type:'update',gen,designId:'d',state:W.publicJSON(s),what:['parts'],view,statsDelay:0,...more}),plates=gen=>m=>m.type==='hullPlates'&&m.gen===gen;
 edit(1,{what:['all'],reset:true});await until(m=>m.type==='stats'&&m.gen===1);assert.ok(!got.some(m=>m.type==='hullPlates'&&m.geo),'none are made while the view is off');
 b.c=[151,45,0];edit(2);b.c=[152,45,0];edit(3);send({type:'hullPlates',gen:3});const m=await until(plates(3));assert.ok(!m.error,m.error);assert.ok(m.geo?.ni>0,'the plates of the last edit');await until(q=>q.type==='stats'&&q.gen===3);
 b.c=[153,45,0];edit(4,{what:['all'],reset:true});send({type:'hullPlates',gen:4});const n=await until(plates(4));assert.ok(n.geo?.ni>0,'and those of a design just opened');
});
// 2026-12-25, after a third check: one design opened twice and undone to the first of them: the page lets the plates go with a design, and the Worker, for which they were still the same, sent none.
test('undo to another design: the Worker sends its plates again, also where they are the same',async()=>{
 const cx=vm.createContext({console,setTimeout,clearTimeout,structuredClone,performance:require('node:perf_hooks').performance});for(const f of ['data/reference.js','data/imperial2.js','data/fleet.js','js/core.js','js/gfx.js','js/engine.js'])vm.runInContext(fs.readFileSync(path.join(root,f),'utf8'),cx,{filename:f});
 const {W,E}=vm.runInContext('({W:Core,E:YardEngine})',cx),got=[],scope={postMessage(m){got.push(m);}};E.listenWorker(scope);const send=data=>scope.onmessage({data:structuredClone(data)}),plates=async gen=>{for(let i=0;i<1000;i++){const m=got.find(m=>m.type==='hullPlates'&&m.gen===gen);if(m)return m;await new Promise(r=>setTimeout(r,20));}throw Error('no answer for '+gen);};
 const make=x=>{const s=W.newShip({L:300,W:100,H:40,assembly:true},'t');s.parts=[];s.fits=[];s.nextId=1;s.hullStructureVersion=1;const a=W.placePart(s,'struct',[150,20,0],[200,40,80],{form:'box'},false);W.placePart(s,'fuel',[x,20,0],10,{},false);W.setPartFaceArmor(s,a.id,'top',.5,RHO);return W.publicJSON(s);};
 const edit=(gen,designId,x,more)=>send({type:'update',gen,designId,state:make(x),what:['all'],view:{deferSurfaces:true,structureFirst:true,plates:true},statsDelay:0,...more});
 edit(1,'a',150,{reset:true});assert.ok((await plates(1)).geo?.ni>0,'opened');edit(2,'a',180);assert.equal((await plates(2)).same,true,'an edit that changes no plate');edit(3,'b',150,{reset:true});assert.ok((await plates(3)).geo?.ni>0,'opened again');edit(4,'a',180);assert.ok((await plates(4)).geo?.ni>0,'undo to the first');
 /* 2026-12-25 review: the undo catches up with an edit that waits in the Worker's queue, and takes its place */
 edit(5,'b',150,{reset:true});assert.ok((await plates(5)).geo?.ni>0,'the second again');edit(6,'b',160);edit(7,'b',170);edit(8,'a',180);assert.ok((await plates(8)).geo?.ni>0,'undo to the first while an edit of the second waits');
});

test('every text of the plates has its English',()=>{
 const cx=vm.createContext({console,navigator:{language:'en'}});vm.runInContext('var window=globalThis;',cx);for(const f of ['js/lang-en.js','js/i18n.js'])vm.runInContext(fs.readFileSync(path.join(root,f),'utf8'),cx,{filename:f});const english=text=>vm.runInContext('KSI18n',cx).english(text),seen=new Set(),read=el=>{for(const x of el.texts)seen.add(x);};
 const s=design();for(const [axis,at] of [[1,40],[2,20]]){const z=C.zoneSplit(s,C.zoneReport(s).zones[0].id,axis,at);C.zoneSetCutArmor(s,z.cut,1,RHO);}s.parts.find(p=>p.id===4).yaw=90;const t=page({ship:s});
 for(const space of ['interior','exterior'])for(const wait of [false,true]){if(wait)t.run('eng.gen++');read(t.list(space));if(wait)t.run('eng.gen--');}for(const {id} of J(t.run('armorPlatesNow().rows'))){t.run(`armorPlateInfo(${JSON.stringify(id)})`);read(t.info());}t.run('eng.gen++;designUIInfoPanel()');read(t.info());t.run('eng.gen--');
 t.run("armorPlateOpen('cit-fore')");read(t.$('[data-armor-box]'));t.run("armorPlateOpen('wall-2')");read(t.$('.reactor-wall output'));
 const solid=design();C.setPartSolidArmor(solid,4,1000);const u=page({ship:solid});read(structureWindow(u,4));read(u.list('exterior'));u.run("armorPlateInfo('body-4')");read(u.info());u.run('eng.gen++');read(structureWindow(u,4));
 assert.ok([...seen].some(x=>x.includes('（前後）'))&&[...seen].some(x=>x.includes('（上下）'))&&[...seen].some(x=>x.includes('（左右）')));for(const text of seen){const out=english(text).replace(/[万億兆]/g,'')/* the page writes the numbers in the language itself */;assert.doesNotMatch(out,/[ぁ-んァ-ヶ一-龠]/,`${text} => ${out}`);}
 assert.equal(english(`仕切り ${cutId}（前後）`),`Partition ${cutId} (fore-aft)`);assert.equal(english('反応炉 #2 の壁'),'Wall of Reactor #2');
});

// 2026-12-25, after a review: the zones of the see-through view begin behind the hull's plates (ship._armorShell). With the plates' inner sides alone a house without armor on a plated deck lost its zone
// (a ray down from it leaves the deck's plate from within), and on rounded hulls a second wall lay in bands on the outside of the plates. The plates come whole now: walls (their inner sides and ends) and
// all (those and the plated skin over them), as js/app.js makes them of the Worker's message (hullPlates: the mesh and outer).
const shellOf=s=>{const work=C.armorShellWork(s);let r;while(!(r=work.next()).done);const walls=[],all=[];for(const b of r.value){for(const k of b.i)walls.push(b.p[k*3],b.p[k*3+1],b.p[k*3+2]);for(const T of b.outer)for(const v of T)all.push(v);}return {walls:Float32Array.from(walls),all:Float32Array.from(walls.concat(all))};};
const areaOf=T=>{let A=0;for(let i=0;i+8<T.length;i+=9)A+=Math.hypot(...C.cross([T[i+3]-T[i],T[i+4]-T[i+1],T[i+5]-T[i+2]],[T[i+6]-T[i],T[i+7]-T[i+1],T[i+8]-T[i+2]]))/2;return A;};
const volumeOf=T=>{let V=0;for(let i=0;i+8<T.length;i+=9)V+=C.dot([T[i],T[i+1],T[i+2]],C.cross([T[i+3],T[i+4],T[i+5]],[T[i+6],T[i+7],T[i+8]]))/6;return Math.abs(V);};
const zonesOf=(s,plates)=>{s._armorShell=plates?shellOf(s):null;const out={};for(const z of C.zoneSolidsShaped(s)||[])out[z.kind]=(out[z.kind]||[]).concat(Array.from(z.tris));s._armorShell=null;return out;};
const bare=(L,W,H)=>{const s=C.newShip({L,W,H,assembly:true},'zones');s.parts=[];s.fits=[];s.nextId=1;s.hullStructureVersion=1;s.armor={hull:0,cit:0,hullDens:RHO,citDens:RHO};s.zoning='decks';s.zoningVersion=1;return s;},plate=(s,id,t)=>{for(const f of ['top','bottom','fore','aft','port','stbd'])C.setPartFaceArmor(s,id,f,t,RHO);};
test('in the see-through view the zones of houses without armor stay on a plated hull, and the hull\'s own zone begins behind its plates',()=>{
 const s=bare(400,200,160);C.placePart(s,'struct',[200,30,0],[400,200,60],{form:'box'},false);C.placePart(s,'struct',[100,90,0],[40,30,60],{form:'box'},false);C.placePart(s,'struct',[250,75,0],[80,60,30],{form:'box'},false);s.parts[1].zoneFill='command';s.parts[2].zoneFill='storage';
 s.zones={version:1,nextId:2,root:{id:1,kind:'hangar'}};plate(s,1,2);const free=zonesOf(s,false),z=zonesOf(s,true);near(areaOf(z.command),9600,1e-3);near(areaOf(z.storage),13200,1e-3);
 near(volumeOf(free.hangar),400*200*60,1e-3);near(volumeOf(z.hangar),396*196*56,2e-3,'behind plates of 2 m');
});
test('no wall of a zone lies on the outside of the plates, on a rounded hull too',()=>{
 const spindle=()=>{const s=C.newShip({L:400,W:80,H:80},'spindle');Object.assign(s.hull,{plan:'spindle',sec:'ellipse'});s.parts=[];s.fits=[];s.cuts=[];s.nextId=1;s.zoning='decks';s.zoningVersion=1;C.ensurePrimaryHull(s);return s;},box=()=>{const s=bare(300,100,60);C.placePart(s,'struct',[150,30,0],[300,100,60],{form:'box'},false);return s;};
 for(const [name,make] of [['spindle',spindle],['box',box]]){const s=make();s.armor={hull:2,cit:0,hullDens:RHO,citDens:RHO};C.ensureArmorSurface(s);s.zones={version:1,nextId:2,root:{id:1,kind:'storage'}};const skin=areaOf(zonesOf(s,false).storage),T=zonesOf(s,true).storage;let on=0;
  // half a metre out of a wall on the skin one is outside the ship; out of a wall behind 2 m of plate one is in the plate
  for(let i=0;i+8<T.length;i+=9){const a=[T[i],T[i+1],T[i+2]],n=C.cross([T[i+3]-a[0],T[i+4]-a[1],T[i+5]-a[2]],[T[i+6]-a[0],T[i+7]-a[1],T[i+8]-a[2]]),l=Math.hypot(...n);if(!(l>1e-6))continue;const m=[0,1,2].map(k=>(T[i+k]+T[i+k+3]+T[i+k+6])/3+n[k]/l*.5);if(!C.insideOriginalEnvelope(s,m))on+=l/2;}
  assert.ok(skin>1000&&on<skin*.002,`${name}: ${on} of ${skin} m²`);assert.ok(areaOf(T)<skin,`${name}: one wall, further in`);}
});
// 2026-12-25, after a third review.
test('while the figures of a sunk structure that is armor are awaited, or have failed, its window keeps the thickness of what stands out, as the list does',()=>{
 const s=design(),t=page({ship:s,rays:RAYS}),box=()=>t.$('[data-structure-face-armor-editor]'),row=f=>/厚さ ([\d.,]+) m/.exec(box().querySelector(`[data-plate-face="${f}"]`).closest('.plate-row').textContent)?.[1];structureWindow(t,4);
 t.run('ship.parts.find(p=>p.id===4).c=[150,85,0]');/* 40 m high, half of it in the hull */setSolid(t,4,true);t.worker();assert.equal(row('top'),'25');t.run('touch("parts");renderPanel()');assert.equal(row('top'),'25','awaited');t.run('eng.error="x";renderPanel()');assert.equal(row('top'),'25','failed');
});
test('an automatic step that finds nothing leaves the Worker\'s design as it was: its plates can be asked for',async()=>{
 const cx=vm.createContext({console,setTimeout,clearTimeout,structuredClone,performance:require('node:perf_hooks').performance});for(const f of ['data/reference.js','data/imperial2.js','data/fleet.js','js/core.js','js/gfx.js','js/engine.js'])vm.runInContext(fs.readFileSync(path.join(root,f),'utf8'),cx,{filename:f});
 const {W,E}=vm.runInContext('({W:Core,E:YardEngine})',cx),got=[],scope={postMessage(m){got.push(m);}};E.listenWorker(scope);const send=data=>scope.onmessage({data:structuredClone(data)}),until=async(ok,ms=15000)=>{for(const end=Date.now()+ms;Date.now()<end;await new Promise(r=>setTimeout(r,10))){const m=got.find(ok);if(m)return m;}return null;};
 const s=W.newShip({L:300,W:100,H:40,assembly:true},'t');s.parts=[];s.fits=[];s.nextId=1;s.hullStructureVersion=1;const a=W.placePart(s,'struct',[150,20,0],[200,40,80],{form:'box'},false);W.setPartFaceArmor(s,a.id,'top',.5,RHO);
 send({type:'update',gen:1,designId:'d',state:W.publicJSON(s),what:['all'],reset:true,view:{deferSurfaces:true,structureFirst:true,plates:false},statsDelay:0});assert.ok(await until(m=>m.type==='stats'&&m.gen===1));
 send({type:'op',id:'o1',gen:1,state:W.publicJSON(s),op:'fillHangars',args:[45,.9,.90001,true]});const op=await until(m=>m.type==='op');assert.ok(op&&!op.result,'no hangar to fill');
 send({type:'hullPlates',gen:1});const m=await until(m=>m.type==='hullPlates'&&m.gen===1);assert.ok(m?.geo?.ni>0,'the plates come');
});
test('「元に戻す」 that brings the design before back takes the plates of the one just left with it, and no late answer puts them back',()=>{
 const one=(id,L)=>{const s=C.newShip({L,W:60,H:30,assembly:true},id);s.parts=[];s.fits=[];s.nextId=1;s.hullStructureVersion=1;C.placePart(s,'struct',[L/2,15,0],[L,60,30],{form:'box'},false);C.setPartFaceArmor(s,1,'top',.5,RHO);s.saveId=id;return s;},B=one('B',300);B._client=true;
 const cx=vm.createContext({C,console,structuredClone,ship:B,json:JSON.stringify({...JSON.parse(C.publicJSON(one('A',200))),format:'starship-yard',v:3,_historySaveId:'A'})}),run=code=>vm.runInContext(code,cx);
 run(`let S={},prevS={};const st={sel:null},eng={ready:true,gen:7,designGen:7,geoGen:7,adoptedGen:7,platesAsked:7},view={meshes:{armorPlates:{count:99}},lines:{armorPlates:{count:24}},upload(k,g){this.meshes[k]={count:g?.ni||0};},setLines(k,l){this.lines[k]={count:l?.n||0};}},meshStore={geos:{armorPlates:{ni:99}},plates:{gen:7,ranges:[],byPart:{},lines:{}}};
  const findSel=()=>null,reconcileSolidCutter=()=>{},previewHistory=()=>{},hideInspect=()=>{},updateName=()=>{},renderPanel=()=>{},scheduleStats=()=>{},updateUndo=()=>{},autosave=()=>{},newSaveId=()=>'n',refreshPlatePick=()=>{},refreshZoneFill=()=>{},refreshOverlay=()=>{},requestDraw=()=>{},previewInputBusy=()=>false,touch=()=>{eng.gen++;};`);
 run(fn('restore')+'\n'+fn('onEngineHullPlates'));run('restore(json)');assert.equal(run('ship.saveId'),'A');assert.equal(run('meshStore.plates'),null);assert.deepEqual([run('view.meshes.armorPlates.count'),run('view.lines.armorPlates.count'),run('"armorPlates" in meshStore.geos')],[0,0,false]);
 run('onEngineHullPlates({gen:7,geo:{ni:120},lines:{},ranges:[]})');assert.equal(run('meshStore.plates'),null,'an answer for the design before');assert.equal(run('view.meshes.armorPlates.count'),0);
 // a step back within one design keeps them until the Worker's new ones are there
 run('meshStore.plates={gen:8};view.meshes.armorPlates.count=50;restore(json)');assert.equal(run('view.meshes.armorPlates.count'),50);
});
