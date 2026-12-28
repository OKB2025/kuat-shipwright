'use strict';
// 2026-12-27 (user「専用パーツとして作るのでは無く実際にユーザーも兵装一覧から呼び出せるようにして」「武装やパーツは全てそのように作って。今までのものも」; docs/parts-list-presets-2026-12-27.md): the parts list offers
// what the bundled designs make out of a part's own settings (Core LIST_PRESETS), picking one sets what is placed next, and nothing a bundled design uses is out of the list's reach.
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),zlib=require('node:zlib');
const root=path.resolve(process.env.KS_TEST_ROOT||path.join(__dirname,'..')),{C}=require('../scripts/update-ship-examples.cjs').loadRuntime(root),app=fs.readFileSync(path.join(root,'js/app.js'),'utf8'),plain=v=>JSON.parse(JSON.stringify(v));
function fn(name){const start=new RegExp('function '+name+'\\s*\\(').exec(app);assert.ok(start,name);for(let i=app.indexOf('}',start.index);i>=0;i=app.indexOf('}',i+1)){const source=app.slice(start.index,i+1);try{new vm.Script(source);return source;}catch{}}assert.fail('complete '+name);}
function setup(craft=true){
 const context=vm.createContext({C,console,structuredClone}),run=code=>vm.runInContext(code,context);
 run(`const st={tab:'mod',group:'shape',part:'struct',partTool:'place',fit:'pd',fitTool:'place',structForm:'trap',structSize:[4,2,1],craftLaser:{claser:{boreM:.09,barrelM:1.7}},recent:[],dockCollapsed:false,listPreset:null,gunPlain:null};
 let ship={parts:[],fits:[],hull:{L:20,W:8,H:4},zoning:'parts'};const editorCraftDesign=()=>${craft},designUI={space:'exterior',category:'weapon',weaponType:'all'},userParts=()=>[],CMD_LABEL='指揮',recent=[],rememberPick=(type,key)=>recent.push([type,key]),renderPanel=()=>{},linkedItems=(l,f)=>[f],isAeroKind=()=>false,userPartFind=()=>null,designCapability=p=>C.placementCapability(p),selItem=()=>null,fitPlacementPed=()=>0,weaponPlacementNormal=(k,n)=>n,weaponLocalMount=()=>null,weaponTiltMode=()=>false,shipLauncherPlacementOptions=()=>({}),fitPedestalAllowed=()=>false;`);
 for(const line of ['const PART_KEYS =','const WEAPONS =','const CRAFT_WEAPONS =','const craftDesign =','const weaponKeys =','const partOffered ='])run(app.split('\n').find(l=>l.startsWith(line)));
 run(app.slice(app.indexOf("const FIT_TEMPLATE_KEYS"),app.indexOf('\n',app.indexOf("const FIT_TEMPLATE_KEYS"))));
 for(const name of ['curFit','paletteItems','palettePick','selectPaletteDefinition','listPresetSet','listPresetPick','craftLaserOptions','applyCraftLaserOptions','activeTemplate','designUICatalog','designWeaponType','designWeaponOutput','designWeaponMatches','designUIFitDraft','designCategoryForPick','activeEquipment'])run(fn(name));
 return {run,json:code=>JSON.parse(run('JSON.stringify('+code+')'))};
}
const guns=[...C.LIST_PRESETS].filter(q=>q.fit),pick=id=>`palettePick('preset',${JSON.stringify(id)})`;

test('every entry is an ordinary part of the list with settings that stay as they are when cleaned',()=>{
 assert.equal(new Set(C.LIST_PRESETS.map(q=>q.id)).size,C.LIST_PRESETS.length);
 for(const q of C.LIST_PRESETS){assert.ok(!C.FITS[q.id]&&!C.PARTS[q.id]&&!C.EQUIPMENT[q.id],q.id);assert.ok(q.fit?C.CRAFT_LASER_GEOMETRY[q.k]:C.PARTS[q.k],q.id);assert.equal(!!q.fit,!q.part);if(q.fit?.fire)assert.deepEqual(plain(C.normalizeFire(q.k,q.fit.fire)),plain(q.fit.fire),q.id);}
 const spec=id=>C.fitSpec(C.listPresetPart(id));for(const [type,mode] of [['beam','beam'],['rail','rail']])for(const q of guns.filter(q=>q.type===type))assert.equal(spec(q.id).gunMode,mode,q.id);
 for(const q of guns.filter(q=>q.type==='ion'))assert.ok(spec(q.id).ion>0,q.id);assert.equal(spec('gunTrack').gunRule.nozzle,'track');assert.ok(C.mergesBeam(C.listPresetPart('gunMerge')));
});

test('what the bundled designs make of a gun, a clamp or a bay is in the list',()=>{
 const list=C.LIST_PRESETS.map(q=>[q,C.listPresetPart(q.id)]),dir=path.join(root,'data/examples');let n=0;
 for(const key of fs.readdirSync(dir)){const file=path.join(dir,key,'design.json.gz');if(!fs.existsSync(file))continue;const j=JSON.parse(zlib.gunzipSync(fs.readFileSync(file)));
  for(const f of j.fits||[]){assert.ok(C.FITS[f.k]&&!C.FITS[f.k].catalogHidden,key+' '+f.k);if(!C.CRAFT_LASER_GEOMETRY[f.k])continue;const way=q=>[C.gunModeOf(q),q.ionBoxM3>0,!!q.fire?.merge,q.nozzle==='track'&&!(q.ionBoxM3>0)].join();if(way(f)===way({}))continue;n++;
   const has=k=>list.some(([,p])=>k(p));assert.ok(!C.gunModeOf(f)||has(p=>C.gunModeOf(p)===C.gunModeOf(f)),key);assert.ok(!f.fire?.feed||has(p=>p.fire?.feed),key);assert.ok(!(f.ionBoxM3>0)||has(p=>p.k===f.k&&p.ionBoxM3>0),key);assert.ok(!f.fire?.merge||has(p=>p.fire?.merge),key);assert.ok(f.nozzle!=='track'||has(p=>p.nozzle==='track'),key);}
  for(const p of j.parts||[]){if(p.clamp)assert.ok(list.some(([q])=>q.part?.clamp),key);if(p.footing)assert.ok(list.some(([q])=>q.part?.footing),key);if(p.pad)assert.ok(list.some(([q])=>q.part?.pad),key);if(p.bayRing)assert.ok(list.some(([q])=>q.part?.bayRing),key);if(p.k==='struct'&&p.zoneFill==='storage')assert.ok(list.some(([q])=>q.part?.zoneFill==='storage'),key);}}
 assert.ok(n>10);
});

test('the list shows the entries, by kind, and their yield; one that needs a craft only there',()=>{
 const t=setup(),rows=t.json("designUICatalog('weapon').filter(i=>i.type==='preset').map(i=>[i.key,designWeaponType(i),designWeaponOutput(i)])");assert.deepEqual(rows.map(r=>r[0]),guns.map(q=>q.id));
 for(const [id,type,out] of rows){assert.equal(type,C.listPreset(id).type);assert.ok(out>0,id);}
 assert.deepEqual(t.json("(designUI.weaponType='rail',designUICatalog('weapon').filter(designWeaponMatches).map(i=>i.key))"),guns.filter(q=>q.type==='rail').map(q=>q.id));
 assert.ok(t.json("designUICatalog('structure').some(i=>i.key==='dockingClamp')"));assert.ok(t.json("(designUI.space='interior',designUICatalog('all').some(i=>i.key==='ringBombBay'))"));
 const ship=setup(false).json("paletteItems().filter(i=>i.type==='preset').map(i=>i.key)");assert.ok(ship.includes('gunRail')&&ship.includes('gunBeamSiege')&&!ship.includes('gunMerge'));
});

test('a picked entry sets the next gun; the plain gun gets its own settings back; the entries themselves stay as they were',()=>{
 const t=setup(),draft=()=>t.json("designUIFitDraft({p:[0,0,0],n:[0,1,0],kind:'part'})"),before=JSON.stringify(C.LIST_PRESETS);
 for(const q of guns){t.run(pick(q.id));assert.equal(t.run('st.fit'),q.k);const d=draft();for(const [k,v] of Object.entries(plain(q.fit)))assert.deepEqual(d[k],v,q.id+' '+k);if(!q.fit.fire)assert.equal(d.fire,undefined,q.id);if(!q.fit.nozzle)assert.equal(d.nozzle,undefined,q.id);if(!q.fit.ionBoxM3)assert.equal(d.ionBoxM3,undefined,q.id);}
 t.run(pick('gunRail')+";st.craftLaser.claser.fire.everyS=9;st.craftLaser.claser.boreM=.2");assert.equal(draft().fire.everyS,9);assert.equal(JSON.stringify(C.LIST_PRESETS),before);
 t.run("palettePick('fit','claser')");const d=draft();assert.equal(d.fire,undefined);assert.equal(d.boreM,.09);assert.equal(d.barrelM,1.7);assert.equal(t.run('st.listPreset'),null);
 t.run(pick('gunBeamLight'));const g=t.json("(()=>{const a={k:'claser'},b={k:'claser'};applyCraftLaserOptions(a);applyCraftLaserOptions(b);return [a,b,a.fire===b.fire];})()");assert.equal(g[0].fire.mode,'beam');assert.equal(g[2],false,'two guns do not share their settings');
});

test('a clamp and a ring bay start from the ordinary structure and bay',()=>{
 const t=setup();t.run(pick('dockingClamp'));assert.equal(t.run('st.part'),'struct');assert.equal(t.run('st.structForm'),'box');assert.deepEqual(t.json("activeTemplate('parts','struct').data"),{clamp:{jaws:1,box:[9,8,10]}});assert.ok(C.clampOf({k:'struct',form:'box',s:[4,2,1],...C.listPresetPart('dockingClamp')}));
 t.run(pick('ringBombBay'));assert.equal(t.run('st.part'),'bombBay');assert.deepEqual(t.json("activeTemplate('parts','bombBay').data"),{bayRing:true});
 t.run("palettePick('part','struct')");assert.equal(t.run("activeTemplate('parts','struct')"),null);assert.equal(t.run('st.listPreset'),null);
});

test('a cargo container is a box whose inside is storage, and it holds cargo as any storage zone',()=>{
 const t=setup();t.run(pick('cargoContainer'));assert.equal(t.run('st.part'),'struct');assert.equal(t.run('st.structForm'),'box');assert.deepEqual(t.json("activeTemplate('parts','struct').data"),{zoneFill:'storage'});assert.ok(t.json("designUICatalog('structure').some(i=>i.key==='cargoContainer')"));
 const s=C.newShip({L:200,W:60,H:40,plan:'rect',sec:'rect'},'Box');s.hull.assembly=true;s.parts=[{id:1,k:'struct',form:'box',c:[0,0,0],s:[60,20,10]},{id:2,form:'box',c:[0,11,0],s:[32,12,12],...C.listPresetPart('cargoContainer')}];s.fits=[];s.nextId=3;
 const back=C.deserialize(JSON.parse(JSON.stringify(C.serialize(s))));assert.equal(back.parts.find(p=>p.id===2).zoneFill,'storage');assert.ok(C.storageZoneIds(back).has(C.ZONE_STRUCT_BASE+2));assert.equal(C.zoneSetContents(back,C.ZONE_STRUCT_BASE+2,{gas:1,compress:3}).ok,true);assert.ok(C.storeTotals(back).massT>1e5);
});

test('placed on a structure, the settings are in the design and in its save',()=>{
 const s=C.newShip({L:20,W:8,H:4,plan:'rect',sec:'rect'},'Presets');s.hull.assembly=true;s.parts=[{id:1,k:'struct',form:'box',c:[0,0,0],s:[20,8,4]}];s.fits=[];s.nextId=2;
 const put=(id,list)=>{const q=C.listPreset(id),part={id:s.nextId++,...C.listPresetPart(id),...(list==='fits'?{_fit:true,p:[0,2,0],n:[0,1,0],a:2,base:0,ped:0}:{form:'box',s:[4,2,1],c:[0,-2.5,0]})},r=C.preparePlacementDraft(s,part,{part,partId:part.id,...(list==='fits'?{list:'fits',entityKind:'fit'}:{}),placementModelVersion:C.PLACEMENT_MODEL_VERSION,mode:C.placementCapability(part).allowedModes[0],parentStructureId:1,hostId:1,hostSurfaceId:undefined,hit:list==='fits'?{p:[0,2,0],n:[0,1,0],kind:'part'}:{p:[0,-2,0],n:[0,-1,0],kind:'part'}});
  assert.ok(r.ok,id+' '+r.error);const item=r.fit||r.part;for(const [k,v] of Object.entries(plain(q.fit||q.part)))assert.deepEqual(plain(item[k]),v,id+' '+k);return item;};
 for(const q of guns)s.fits.push(put(q.id,'fits'));s.parts.push(put('dockingClamp','parts'));
 const back=C.deserialize(JSON.parse(JSON.stringify(C.serialize(s))));assert.deepEqual(back.fits.map(f=>C.gunModeOf(f)),guns.map(q=>q.fit.fire?.mode||null));assert.deepEqual(back.fits.map(f=>!!f.ionBoxM3),guns.map(q=>!!q.fit.ionBoxM3));assert.equal(back.parts.filter(p=>C.clampOf(p)).length,1);
});
