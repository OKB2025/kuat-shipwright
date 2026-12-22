// 2026-12-22 (user「あとタイトル画面から動かなくなったので確認」): what the interface thread must not do when a ship is opened from the title, and the mark that holds
// the background preparation back after the browser ended the page during it.
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict'),{test}=require('node:test');
const root=path.resolve(process.env.KS_TEST_ROOT||path.join(__dirname,'..')),cx=vm.createContext({console,performance:{now:()=>0}});
for(const file of ['data/reference.js','data/imperial2.js','data/fleet.js','js/core.js','js/gfx.js'])vm.runInContext(fs.readFileSync(path.join(root,file),'utf8'),cx,{filename:file});
const {C,G}=vm.runInContext('({C:Core,G:Gfx})',cx),app=fs.readFileSync(path.join(root,'js/app.js'),'utf8');
test('the preview draws an R24 launcher without measuring which rounds the ship holds; the Worker\'s mesh draws them',()=>{
 const T=80,s=C.newShip({L:200,W:120,H:T*2,assembly:true},'p');s.parts=[];s.fits=[];s.nextId=1;s.armor={hull:0,cit:0};
 C.placePart(s,'struct',[100,0,0],[200,120,T],{form:'box'},false);const r=C.placeFit(s,'mslBelly58',[100,T/2,0],[0,1,0],0,false);assert.ok(!r.err,r.err);
 const keep=C.assetLauncherCarriedRounds;let asked=0;C.assetLauncherCarriedRounds=(...a)=>{asked++;return keep(...a);};
 try{
  const preview=G.meshPreview(s,[],[r.fit],{});assert.equal(asked,0,'the preview asks for no rounds');
  const without=preview.previewFits.ni,full=G.meshFits(s,null,null,[r.fit]).ni;assert.ok(asked>0,'the full mesh does');assert.ok(full>without,`rounds are drawn: ${full} > ${without}`);
  assert.ok(preview.previewFits.ni+preview.previewRefFits.ni>0,'the launcher itself is in the preview');
 }finally{C.assetLauncherCarriedRounds=keep;}
});
test('a draft that was not opened shows no 「設計を展開中…」 card when the title is left for a fleet or a mission',()=>{
 const fn=app.slice(app.indexOf('function hideTitle() {'),app.indexOf('\n}',app.indexOf('function hideTitle() {'))+2);
 const run=ship=>{let shown=0;const el={hidden:false},c=vm.createContext({$:()=>el,document:{body:{classList:{remove(){}}}},titleCam:{},view:null,ship,showBusyOverlay(){shown++;},requestDraw(){},renderSpecTargets(){},fitCamera(){}});vm.runInContext(fn+';hideTitle()',c);return shown;};
 assert.equal(run({_deferredPreparation:true}),0);assert.equal(run({}),1,'a ship that is being worked out still shows it');assert.equal(run({_geoProxy:{}}),0);
});
test('the preparation of the title leaves a mark in the tab while it works, takes it away when it rests or the page is left, and is held when it finds one',()=>{
 const at=app.indexOf('const tab=(()=>{try{return window.sessionStorage;}'),block=app.slice(app.lastIndexOf('\n',at)+1,app.indexOf('window.KSPreload=',at));assert.ok(at>0);
 assert.match(block,/if\(mode==='worker'&&!ended&&boot\?\.createBackgroundWorker/,'held when the mark is found');
 const run=(stored,phases)=>{const store=new Map(stored?[['yard.preparing','1']]:[]),on={};const c=vm.createContext({addEventListener:(k,f)=>{on[k]=f;},window:{sessionStorage:{getItem:k=>store.get(k)??null,setItem:(k,v)=>store.set(k,v),removeItem:k=>store.delete(k)}},preparation:null,preparationStatus(){},store,phases});
  vm.runInContext(block.slice(0,block.indexOf('if(mode===')).replace(/const tab=/,'var tab=').replace(/,mark=on/,',mark=globalThis.mark=on').replace('let ended','var ended'),c);const atOnce=store.has('yard.preparing'),seen=[];for(const p of phases){c.mark(p==='preparing');seen.push(store.has('yard.preparing'));}const phase=c.preparation?.phase;on.pagehide();return {ended:c.ended,phase,seen,atOnce,left:store.has('yard.preparing')};};
 assert.deepEqual(run(false,['preparing','waiting','preparing','complete']).seen,[true,false,true,false]);assert.equal(run(false,[]).ended,false);
 const held=run(true,[]);assert.equal(held.ended,true);assert.equal(held.phase,'held');assert.equal(held.atOnce,false,'read once: a held visit that the browser ends without a word does not hold the next one');assert.equal(held.left,false,'a page left in the ordinary way takes the mark along');
 assert.match(app,/addEventListener\('pagehide',\(\)=>mark\(false\)\)/);assert.match(app,/mark\(s\.phase==='preparing'\)/);
});
// The zone and deck windows (区画割, 甲板) and the see-through view, on a large ship: the interface thread worked their tables out by itself, 6-24 s at a time.
const fnText=(name,end='\n}')=>{const a=app.indexOf('function '+name+'(');assert.ok(a>=0,name);return app.slice(a,app.indexOf(end,a)+end.length);},lineText=name=>fnText(name,'\n');
const ZONES={zones:[{id:1,kind:'empty',name:'空き',volume:10,box:[0,0,0,1,1,1],region:[0,0,0,1,1,1],centre:[0,0,0]}],cuts:[],total:{empty:10}},DECKS={n:1,decks:[{index:0,number:1}]};
const windows=()=>{const c=vm.createContext({asked:[],console});vm.runInContext(`let ship={saveId:'a',parts:[],fits:[],hull:{},zones:null,deckHeatM3:5},S=null,dragSnap=null,deckRepCache={};const eng={gen:2,statsGen:0,error:null,interior:null};
 const C={zoneReport:(s,g)=>{asked.push(g?'zone lines':'zones');return {zones:[],cuts:[]};},deckReport:()=>{asked.push('decks');return {n:9};}};
 ${lineText('zoneFiguresWait')}${lineText('zonePending')}${lineText('interiorOfFigures')}${lineText('interiorNow')}${lineText('interiorKey')}${fnText('zoneReportNow','\nfunction ').slice(0,-10)}${lineText('deckReportNow')}
 const arrive=(gen,interior)=>{S={};eng.statsGen=gen;eng.interior=interior?{...interior,S,key:gen===eng.gen?interiorKey():null}:null;};`,c);const run=x=>vm.runInContext(x,c);run('var ZONES='+JSON.stringify(ZONES)+',DECKS='+JSON.stringify(DECKS));return run;};
test('before the figures of a new ship the page measures no zone and no deck; with them it shows the tables the Worker sent',()=>{
 const run=windows();run('C.shipZoning=()=>{asked.push("class");return "decks";};');
 for(const name of ['zonesHTML','decksHTML']){const t=fnText(name),at=t.indexOf('if(!ship||C.shipZoning'),to=at>0?at:t.indexOf('if(ship&&C.shipZoning');assert.ok(to>0,name);assert.match(run('('+t.slice(0,to)+'})()'),/計算/,name+' says that it waits, and asks for nothing');}
 assert.equal(run('zoneReportNow()'),null);assert.equal(run('zoneReportNow(true)'),null);assert.equal(run('deckReportNow()'),null);assert.equal(run('asked.length'),0);
 run('arrive(2,{zones:ZONES,decks:DECKS})');assert.equal(run('zoneReportNow()===ZONES'),true);assert.equal(run('zoneReportNow(true)===ZONES'),true);assert.equal(run('deckReportNow()===DECKS'),true);assert.equal(run('asked.length'),0);
 run('ship.deckHeatM3=9;eng.gen=3');assert.equal(run('zoneReportNow()===ZONES'),true,'settling the converters on the decks changes no zone');assert.equal(run('deckReportNow()===DECKS'),true);assert.equal(run('asked.length'),0);
});
test('figures that come before the shapes of the same generation: the zones\' table is of the design as adopted',()=>{
 // regression review 2026-12-22: a tab in the background, or a slow page, adopts the Worker's design in slices; the figures can arrive before the last one, and the adoption changes public fields.
 const run=windows();run('arrive(2,{zones:ZONES,decks:DECKS});eng.statsMs=70000;ship.parts=[{id:1,float:false}]');assert.notEqual(run('zoneReportNow()===ZONES'),true);
 const at=app.indexOf('if(eng.interior?.key&&eng.interior.S===S&&eng.statsGen===msg.gen)'),commit=app.indexOf('const commit=()=>{'),line=app.slice(at,app.indexOf('/*',at));assert.ok(commit>0&&at>commit&&at-commit<4200,'in the commit of the adoption');
 run('var msg={gen:1};'+line);assert.notEqual(run('zoneReportNow()===ZONES'),true,'another generation');run('msg={gen:2};'+line);assert.equal(run('zoneReportNow()===ZONES'),true);
 run('ship.zones={root:{id:1,kind:"hangar"}};eng.gen=3');assert.notEqual(run('zoneReportNow()===ZONES'),true,'an edit after it still counts');
 run('eng.error="failed";eng.statsMs=4000;asked.length=0;zoneReportNow()');assert.equal(run('asked.join()'),'zones','after an update that failed no figures are coming: a small design is measured here');
 for(const x of ['eng.statsMs=70000','eng.statsMs=0;S=null']){run('asked.length=0;'+x+';zoneReportNow()');assert.equal(run('asked.join()'),'zone lines','a large ship, or one that never had figures, is not');}assert.equal(run('zonePending()'),'計算失敗');run('S={};eng.interior={S};eng.statsMs=70000');
 run('eng.error=null;C.zoneReport=()=>({zones:[{id:1,kind:"empty",volume:3}],cuts:[],total:{empty:3,storage:0}})');const T=run('zoneReportNow().total');assert.ok(Number.isNaN(T.empty));assert.equal(T.storage,0,'no storage zone: 0, not a figure that is coming');
});
test('an edited design is not shown the zones measured before the edit; the decks stay those of the last figures until the next arrive',()=>{
 const run=windows();run('arrive(2,{zones:ZONES,decks:DECKS});ship.zones={root:{id:1,kind:"hangar"}};eng.gen=3');
 assert.notEqual(run('zoneReportNow()===ZONES'),true);assert.equal(run('asked.join()'),'zones');run('asked.length=0;zoneReportNow(true)');assert.equal(run('asked.join()'),'zone lines','the lines ask for the rooms alone');
 run('asked.length=0');assert.equal(run('deckReportNow()===DECKS'),true);assert.equal(run('asked.length'),0);assert.match(fnText('decksHTML'),/eng\.statsGen<eng\.gen\?'<p class="note" data-deck-pending>/,'and the window says that they are of before the change');
 run('ship.zones=null;dragSnap="x";zoneReportNow()');assert.equal(run('asked.join()'),'zones','while an edit is under way the page measures the design as it is held');
 run('dragSnap=null;asked.length=0;arrive(2,{zones:ZONES,decks:DECKS});zoneReportNow()');assert.equal(run('asked.join()'),'zones','figures of an older generation are not taken for the design as it stands');
 run('asked.length=0;arrive(3,null);zoneReportNow();deckReportNow()');assert.equal(run('asked.join()'),'zones,decks','an engine that sent no table: worked out here, as before');
});
test('after an edit a large ship\'s zones are shown at once with their rooms as 「計算中」; a small design is measured on the page as before; what is stored is not a zone\'s room',()=>{
 const run=windows();run('C.zoneReport=(s,g)=>{asked.push(g?"zone lines":"zones");return {zones:[{id:1,kind:"empty",volume:7}],cuts:[{id:2}],total:{empty:7}};};arrive(2,{zones:ZONES,decks:DECKS});');
 run('eng.statsMs=70000;ship.zoneContents={1:{gas:1}};ship.name="b";eng.gen=3');assert.equal(run('zoneReportNow()===ZONES'),true);
 run('ship.zones={root:{id:1,kind:"hangar"}}');const R=run('zoneReportNow()');assert.equal(run('asked.join()'),'zone lines');assert.ok(Number.isNaN(R.zones[0].volume)&&Number.isNaN(R.total.empty));assert.equal(R.cuts.length,1);
 run('asked.length=0;eng.statsMs=4000');assert.equal(run('zoneReportNow().zones[0].volume'),7);assert.equal(run('asked.join()'),'zones');
 const c=vm.createContext({C,S:{craftSystems:{gasTTs:1,crew:10}},ja:n=>String(Math.round(n)),fW:String,TANK_LOG_STEPS:100,tankLogPos:()=>0,tankCompressOut:String,ship:{zoneContents:{1:{gas:.5,free:.5,k:2}}},esc:String});vm.runInContext(lineText('zoneStoreHTML')+lineText('fmtStoreTime'),c);vm.runInContext('var eng={error:null};'+lineText('zonePending'),c);
 const html=v=>vm.runInContext('zoneStoreHTML({id:1,kind:"storage",volume:'+v+'})',c);assert.match(html('NaN'),/（計算中）です/);assert.doesNotMatch(html('NaN'),/NaN/);assert.match(html('NaN'),/data-zone-store-kind="gas"/,'the shares can still be set');assert.ok(html('1000').includes(`（${Math.round(1000*C.STORE_USABLE)} m³）です`));assert.doesNotMatch(html('1000'),/計算中/);
});
test('the Worker\'s tables are the ones the page would work out, for a ship with decks, zones and partitions',()=>{
 const {structuredClone:clone}=globalThis,engine=fs.readFileSync(path.join(root,'js/engine.js'),'utf8'),a=engine.indexOf('function interiorOut('),interiorOut=vm.runInContext('(C=>{'+engine.slice(a,engine.indexOf('\n}',a)+2)+';return interiorOut;})(Core)',cx);
 const make=()=>{const s=C.newShip({L:200,W:60,H:40,assembly:true},'z');s.parts=[];s.fits=[];s.nextId=1;C.placePart(s,'struct',[100,0,0],[200,60,40],{form:'box'},false);const r=C.placePart(s,'hdis',[60,0,0],16,{},false);assert.ok(!r?.err,r?.err);
  const q=C.zoneSplit(s,C.zoneReport(s).zones[0].id,0,100);const kinds=C.zoneReport(s).zones.map(z=>z.id);assert.equal(kinds.length,2,JSON.stringify(q));C.zoneSetKind(s,kinds[1],'storage');return s;};
 const s=make(),S=C.computeStats(s),moved=[],sent=interiorOut(s,S,moved),page=make();
 assert.equal(JSON.stringify(sent.zones),JSON.stringify(C.zoneReport(page)));assert.equal(sent.zones.zones.length,2);assert.equal(JSON.stringify(sent.decks),JSON.stringify(C.deckReport(page,S)));assert.ok(sent.decks.decks.length>1);
 for(const d of sent.decks.decks)assert.equal(JSON.stringify(sent.plans[d.index]),JSON.stringify(C.deckPlanGrid(page,S,d.index)));assert.equal(JSON.stringify(sent.side),JSON.stringify(C.deckSideGrid(page,S)));
 assert.equal(moved.length,sent.decks.decks.length+1,'every plan is handed over, not copied');clone(sent);
 const lines=C.zoneReport(make(),true),full=C.zoneReport(make());assert.deepEqual(JSON.parse(JSON.stringify(lines.cuts)),JSON.parse(JSON.stringify(full.cuts)));assert.equal(JSON.stringify(lines.zones.map(z=>[z.id,z.kind,z.box])),JSON.stringify(full.zones.map(z=>[z.id,z.kind,z.box])));
});
test('opening another ship closes the windows of the one before, before its panel is drawn',()=>{
 const fn=app.slice(app.indexOf('function setShip(s, opts)'),app.indexOf('function prepareDeferredDraft(')),run=(designUI,tab)=>{const seen=[],none=()=>{};
  const c=vm.createContext({console,setTimeout:none,designUI,st:{tab,multi:{}},eng:{gen:1},meshStore:{},fleet:{mode:'design'},ship:null,S:{},prevS:null,view:null,dragSnap:null,undoStack:[],redoStack:[],newSaveId:()=>'n',C:{},toast:none,clearPreview:none,resetSolidCutter:none,showBusyOverlay:none,touch:none,previewDraft:none,requestDraw:none,hideInspect:none,updateName:none,scheduleStats:none,updateUndo:none,autosave:none,selectInitialHull:none,renderPanel(){seen.push([designUI.drawer,designUI.layout,c.st.tab]);}});
  vm.runInContext(fn+";setShip({parts:[],fits:[]},{})",c);return seen;};
 assert.deepEqual(run({drawer:true,layout:'zones',source:{}},'systems'),[[false,null,'edit']]);assert.deepEqual(run({drawer:true,layout:'performance',source:null},'spec'),[[false,null,'spec']]);
});
test('writing a converted save back does not measure the hull of a ship; a craft or a save without its figures is measured as before',()=>{
 const a=app.indexOf('async function loadSaved(id)'),fn=app.slice(a,app.indexOf('async function exportDesign()',a)),run=rec=>{const s={name:'x',retiredCells:2};let shown=null;
  const c=vm.createContext({console,setTimeout(){},SAVE_CONVERSION_FLAGS:['retiredCells'],Store:{list:async()=>[{id:1,data:'d',...rec}]},unpack:async()=>({}),C:{SHIP_CLASSES:C.SHIP_CLASSES,deserialize:()=>s},setShip(x){shown=x._statsCraft;},closeSheet(){},toast(){},esc:String,ship:null,showTitle(){}});
  return vm.runInContext(fn+';loadSaved(1)',c).then(()=>shown);};
 return Promise.all([run({len:1137}),run({len:12}),run({len:62}),run({len:1137,provisional:true}),run({})]).then(r=>assert.deepEqual(r,[false,undefined,undefined,undefined,undefined]));
});

// second review 2026-12-22: the zones stand in the interior's parts list too, and a window drawn while figures were awaited must not keep saying so when they come or fail.
const engineWorld=()=>{const c=vm.createContext({console:{error(){}},log:[]});vm.runInContext(`var html='list',zone=null,focused=null;const none=()=>{},panel={querySelector:q=>q==='#zone-list'?zone:q.startsWith('#zone-list [')?{focus(){log.push('focus '+q);}}:null,insertAdjacentHTML(at,h){log.push(at+':'+h);zone={contains:x=>x===focused&&!!x,remove(){zone=null;log.push('removed');}};}},
 document={querySelector:()=>null,get activeElement(){return focused;}},$=q=>q==='#panel'?panel:null;
 let ship={parts:[]},S=null,prevS=null,dragSnap=null,autosavedRecordKey=null,autosavedArmoredKey=null,deckHeatBase=null;const C={},st={tab:'edit',sel:null},live={},meshStore={},designUI={drawer:true,layout:'list',space:'interior'},eng={gen:1,sentGen:1,statsGen:0,geoGen:0,error:null};
 const renderStrip=none,renderSpecTargets=none,renderPanelInfo=none,updateAviationUI=none,refreshOverlay=none,engineStatus=none,hideBusyOverlay=none,zoningNotice=none,kickEngine=none,interiorKey=none,armMode=()=>false,selSingle=()=>false,deckHeatFollow=()=>true,toast=none,esc=String,renderPanel=()=>log.push('panel'),refreshZoneOverlay=()=>log.push('overlay'),zoneListHTML=()=>eng.error?'failed':S?'rooms':'';
 ${fnText('refreshZoneList')}${fnText('onEngineStats')}${fnText('onEngineError')}`,c);return x=>vm.runInContext(x,c);};
test('the zones in the interior\'s parts list are written again when the figures arrive or fail, without drawing the list anew',()=>{
 let run=engineWorld();run('onEngineStats({gen:1,stats:{}})');assert.equal(run('log.join()'),'beforeend:rooms,overlay','a list opened before the first figures gets its zones');
 run("log.length=0;focused={dataset:{zoneLeaf:'4'}};eng.gen=2;onEngineStats({gen:2,stats:{}})");assert.equal(run('log.join()'),'removed,beforeend:rooms,focus #zone-list [data-zone-leaf="4"],overlay','and after an edit the new ones; a row in focus stays so');
 run("log.length=0;eng.gen=3;onEngineError({job:'update',gen:3,message:'m'})");assert.match(run('log.join()'),/^removed,beforeend:failed,.*overlay$/);assert.equal(run('eng.error'),'m');
 for(const [set,want] of [["designUI.space='exterior'",'overlay'],["designUI.layout='zones';st.tab='systems'",'panel,overlay'],["designUI.layout='decks'",'panel,overlay']]){for(const call of ["onEngineStats({gen:1,stats:{}})","onEngineError({job:'update',gen:1,message:'m'})"]){run=engineWorld();run(set+';'+call);assert.equal(run('log.join()'),want,set+' '+call);}}
 run=engineWorld();run("eng.gen=2;onEngineError({job:'update',gen:1,message:'m'})");assert.equal(run('log.join()'),'','the failure of an older design draws nothing');
});
test('an edit after a failure waits for figures again',()=>{
 const t=fnText('touch');assert.match(t,/eng\.gen\+\+;eng\.error=null;/);assert.match(fnText('deckHeatFollow'),/eng\.gen\+\+;eng\.error=null;/);
 assert.match(fnText('decksHTML'),/eng\.error\?'<p class="note" data-deck-pending>計算できませんでした。表と図は変更前のものです。/);
});
test('whether a design is a craft: a large one is not measured for it, and the answer is that of its length for every design',()=>{
 const dir=path.join(root,'data/examples');const open=k=>C.deserialize(JSON.parse(require('node:zlib').gunzipSync(fs.readFileSync(path.join(dir,k,'design.json.gz')))));
 const big=open('venator');big._boundsPass={};assert.equal(C.isCraft(big),false);assert.equal(big._boundsPass.directShipBounds,undefined,'the whole hull is not measured');assert.equal(big._boundsPass.beyondCraft,true);delete big._boundsPass;
 for(const k of ['x_wing_remodel','tie_ln_remodel','u_wing']){const s=open(k);assert.equal(C.isCraft(s),true,k);}
 const box=(id,x,l)=>({id,k:'struct',form:'box',c:[x,0,0],s:[l,4,4],taper:0});
 for(const [parts,L] of [[[box(1,29.9,59.8)],59.8],[[box(1,30,60)],60],[[box(1,2,4),box(2,57.9,4)],59.9],[[box(1,2,4),box(2,58,4)],60],[[box(1,2,4),box(2,75,4)],77],[[box(1,300,600)],600]]){const s=C.newShip({L:20,W:4,H:4,assembly:true},'x','smallcraft');s.parts=parts;s.fits=[];assert.equal(C.isCraft(s),L<60,L+' m');}
 /* what a solid cut or a notch takes away altogether adds nothing to the length, and an outline can lie far from its centre (physics review, 2026-12-22) */
 for(const gone of ['','solidCuts','subs']){const s=C.newShip({L:20,W:4,H:4,assembly:true},'x','smallcraft');s.parts=[box(1,20,40),box(2,.5,1),box(3,75,2)];s.fits=[];s.parts[1].s=[1,1,1];s.parts[2].s=[2,2,2];s.nextId=9;if(gone)s[gone]=[gone==='subs'?{id:8,structures:true,b:[72,-3,-3,78,3,3]}:{id:8,form:'box',c:[75,0,0],s:[6,6,6],structures:true}];const S=C.computeStats(s);if(gone!=='subs'/* its first figures still see the uncut structure, as before */)assert.equal(S.isCraft,!!gone,gone||'76 m');assert.equal(C.isCraft(s),!!gone,gone);assert.ok(gone?S.dims[0]<41:S.dims[0]>70,String(S.dims));}
 {const s=C.newShip({L:20,W:4,H:4,assembly:true},'x','smallcraft');s.parts=[{id:1,k:'struct',form:'outline',c:[-60,0,0],s:[30,2,2],taper:0,outline:[[1.5,-.5],[2,-.5],[2,.5],[1.5,.5]]},box(2,33,1)];s.parts[1].s=[1,1,1];s.fits=[];s.nextId=9;assert.equal(C.isCraft(s),true);}
});
