const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict'),{test}=require('node:test');
const root=path.resolve(process.env.KS_TEST_ROOT||path.join(__dirname,'..')),context=vm.createContext({console});
for(const file of ['data/reference.js','data/imperial2.js','data/fleet.js','js/core.js'])vm.runInContext(fs.readFileSync(path.join(root,file),'utf8'),context,{filename:file});
const app=fs.readFileSync(path.join(root,'js/app.js'),'utf8'),run=code=>vm.runInContext(code,context),plain=x=>JSON.parse(JSON.stringify(x));
function section(start,end){const a=app.indexOf(start),b=app.indexOf(end,a+start.length);assert.ok(a>=0&&b>a,start);run(app.slice(a,b));}
run(`
const C=Core,precisePartSize=p=>C.isReactor(p)||['engine','hyper','shield','localShield'].includes(p.k);
let ship;
const eng={gen:0,adoptedGen:0,geoGen:0,statsGen:0},editorPartsRevision=0;
const editorOwnedHullReady=()=>false,editorMountShip=()=>ship,hullEditorProfile=()=>ship.hull;
const st={size:{},sizeL:null,placeBy:{},structSize:[180,110,60],roomSize:[120,60,24]};
const panel={innerHTML:''},$=selector=>selector==='#panel'?panel:null;
const esc=s=>String(s??''),num=(n,d=0)=>Number(n).toFixed(d),fmtM=n=>n+' m',rgb=c=>'rgb('+c.join(',')+')',sizeOut=(k,n)=>n+' m';
/* 2026-12-05 the placing panel asks whether a reactor is being placed again before it shows the capsule length and axis; this harness has no template, so the lookup is stubbed (harness change only, no expectation changed) */const activeTemplate=()=>null,activeEquipment=()=>null,equipmentCard=id=>'<button data-equipment="'+id+'"></button>',partList=()=>'',markTabs=()=>{},renderPanelInfo=()=>{},updateHint=()=>{},refreshOverlay=()=>{};
const findSel=()=>null,partInfoHTML=()=>'',selItem=()=>ship.parts[0],twinOfItem=()=>null;
const fitBtn=(k,on,data)=>'<button data-'+data+'="'+k+'"></button>',storeCapText=()=>'';
function reset(small=true){
 ship={name:'test',hull:small?{L:20,W:12,H:4}:{L:300,W:100,H:40},shipClass:small?'starfighter':'frigate',zoning:small?'parts':'decks'/* 2026-12-22 #182 (user「区画ありか無しで選べる」): the list goes by the design's own pick, no longer by its size */,parts:[],fits:[],armor:{hull:.01,cit:0},keel:'std'};
 Object.assign(st,{tab:'mod',group:'power',part:'gen',partTool:'place',fit:'stl',fitTool:'place',bridge:'podBridge',bridgeTool:'place',bridgeMode:'body',size:{gen:110},sizeL:null,placeBy:Object.fromEntries(Object.keys(C.PARTS).map(k=>[k,'inside'])),structSize:[180,110,60],roomSize:[120,60,24],structForm:'trap',structTaper:0,structPlate:false,structLight:false,sel:null,ped:0,pedShape:'round',pedSize:1,engineDir:[-1,0,0],fill:[.2,.8]});
}
`);
section('const PART_KEYS =','// v23 (UI-008)');
section('const CMD_LABEL =','const tabKey =');
section('function seg(','function silhouette(');
section('function partCard(','function fitBtn(');
section('function basePartEditor()','function baseFitEditor(');
section('const PED_SHAPES =','const TEMPLATE_SKIP =');
section('function launcherCanPitch(','function weaponMountControls(');
section('function baseRenderPanel()','function sizeOut(');
section('function capsuleChoice()','function extentAlong(');/* 2026-12-05 the panel's capsule length and axis, and the preview's capsule shape, read these app functions */
section('function extentAlong(','function partPreview(');
section('function unalignedPartPreview(','function notchBox(');
section('let paletteShip=null;','// v23 Item selection');
run('reset();');

test('all hull classes offer the same weapons, placeable parts, command rooms and bridge navigation',()=>{
 for(const small of [true,false]){
  context.small=small;run('reset(small);');
  const offered=plain(run('PART_KEYS.filter(partOffered).sort()')),weapons=plain(run('weaponKeys()'));
  assert.ok(offered.includes('cockpit'));assert.ok(offered.includes('command'));assert.ok(offered.includes('fuel'))/* 2026-12-05 parts consolidation (decision 1): the feed equipment 'pump' is merged into the hypermatter tank and out of the catalogue */;assert.ok(!offered.includes('pump'));
  assert.ok(weapons.includes('claser'));assert.ok(weapons.includes('stl'));assert.equal(new Set(weapons).size,weapons.length);
  for(const k of ['stl','oct40','ion','refVen','venSide70'])assert.equal(weapons.filter(v=>v===k).length,1,k+' appears once');
  for(const k of ['refISD','refISDh','refIon','refIonH','casemate40'])assert.equal(weapons.includes(k),false,k+' is migration input only');
  assert.deepEqual(plain(run('layoutGroups().find(g=>g[0]==="command")')),['command','指揮・艦橋']);
  run('openCommandMenu("body");paletteGuard();');assert.equal(run('st.tab'),'bridge');assert.equal(run('st.bridgeMode'),'body');
  run('openCommandMenu("windows");paletteGuard();');assert.equal(run('st.tab'),'bridge');assert.equal(run('st.bridgeMode'),'body');/* 2026-12-09 #88 (user「小型艦橋、塔型艦橋、大型司令部も廃止」): was 'windows' (the row of the three bridge fits); that row is gone, so asking for it opens the bridge bodies */
  run('openCommandMenu("rooms");paletteGuard();');assert.equal(run('st.tab'),'mod');assert.equal(run('st.group'),'command');assert.equal(run('C.PARTS[st.part].group'),'command');
  if(small){context.smallOffered=offered;context.smallWeapons=weapons.slice().sort();}
  else{/* 2026-12-16 #135 expectation changed (user「小型機は区画化か非区画化かを選べる」): a craft that is not divided into decks places the zone-only parts (cargo hold, heat converter) and has no zone boxes, a ship the other way round; the rest of the list is the same. It was deepEqual(offered, smallOffered). */
   const boxes=JSON.parse(run('JSON.stringify(Object.keys(C.ZONE_BOX_PARTS))')),only=plain(run('C.ZONE_ONLY_PARTS')),zoneDep=k=>only.includes(k)||boxes.includes(k);
   assert.deepEqual(offered.filter(k=>!zoneDep(k)),plain(context.smallOffered).filter(k=>!zoneDep(k)));
   assert.ok(plain(context.smallOffered).includes('cargo')&&!offered.includes('cargo'),'the craft places a cargo hold, the ship a storage zone');
   assert.ok(offered.includes('zoneStorage')&&!plain(context.smallOffered).includes('zoneStorage'));/* 2026-11-23 expectation changed: craft launch tubes are back (user: 「発射管を復活」), so the concussion-missile tube is offered to craft as well (v24 had it a ship fitting only) */assert.deepEqual(weapons.slice().sort(),plain(context.smallWeapons));assert.equal(plain(context.smallWeapons).includes('cmsl'),true);}
 }
});

test('one catalogue order for every design: small guns first, nothing filtered, valid selections kept',()=>{
 run('reset(true);st.fit="stl";st.part="fuel";paletteGuard();')/* 2026-12-05 was the retired 'pump' (decision 1) */;
 assert.equal(run('weaponKeys()[0]'),'claser');assert.equal(run('st.fit'),'stl');assert.equal(run('st.part'),'fuel');
 assert.equal(run('paletteParts("power")[0]'),'gen');
 run('ship={...ship,hull:{L:300,W:100,H:40},shipClass:"frigate"};st.part="cockpit";st.fit="claser";paletteGuard();');
 assert.equal(run('st.part'),'cockpit');assert.equal(run('st.fit'),'claser');assert.equal(run('weaponKeys()[0]'),'claser');/* expectation changed 2026-12-22 #133 (user「小型機扱いは無くす」): was 'single40' first on a ship; every design has the small guns first */
});

test('every catalogue part has finite placement defaults even when no previous per-hull size exists',()=>{
 for(const small of [true,false]){
  context.small=small;run('reset(small);st.size={};st.sizeL=null;');
  const entries=plain(run('PART_KEYS.filter(partOffered).map(k=>({k,value:pSize(k)}))'));
  for(const entry of entries)assert.ok(Number.isFinite(entry.value)&&entry.value>0,entry.k);
  run('setPSize("cockpit",1.25);');assert.equal(run('pSize("cockpit")'),1.25);assert.equal(run('st.size.cockpit'),1.25);/* 2026-12-22 #133 (user「小型機扱いは無くす」): was st.sizeCraft; one store of sizes, kept for the planned length they were set at */
  run('setPSize("gen",small?.75:25);');assert.equal(run('pSize("gen")'),small?.75:25);
 }
});

test('small hull palette renders standard equipment and both weapon scales with valid slider dimensions',()=>{
 run('reset(true);paletteGuard();baseRenderPanel();');
 assert.match(run('panel.innerHTML'),/data-equipment=/);assert.doesNotMatch(run('panel.innerHTML'),/data-place=|<h4>置き方<|data-equipment="internalTurbine"/);assert.doesNotMatch(run('panel.innerHTML'),/NaN|undefined/);
 run('st.part="fuel";baseRenderPanel();');assert.match(run('panel.innerHTML'),/data-part="fuel"/)/* 2026-12-05 was the retired 'pump' (decision 1) */;assert.doesNotMatch(run('panel.innerHTML'),/NaN|undefined/);
 run('st.tab="arm";baseRenderPanel();');assert.match(run('panel.innerHTML'),/data-fit="stl"/);assert.match(run('panel.innerHTML'),/data-fit="claser"/);
 for(const k of ['stl','oct40','ion'])assert.equal(run('panel.innerHTML').split('data-fit="'+k+'"').length,2,k+' renders one button');
 assert.doesNotMatch(run('panel.innerHTML'),/data-fit="(?:refISD|refISDh|refIon|refIonH|casemate40)"/);
 assert.match(run('panel.innerHTML'),/data-sl="ped"[^>]*value="0"/);assert.doesNotMatch(run('panel.innerHTML'),/NaN|undefined/);
 run('st.fit="claser";baseRenderPanel();');assert.doesNotMatch(run('panel.innerHTML'),/data-sl="ped"/);assert.match(run('panel.innerHTML'),/取付面に直接/);
});

test('room dimensions used for preview match the editable placement dimensions on either hull class',()=>{
 for(const small of [true,false]){
  context.small=small;run('reset(small);paletteGuard();st.part="cargo";st.roomSize=[2,1,.5];');
  const preview=plain(run('unalignedPartPreview({kind:"section",p:[5,2,0],n:[0,1,0]})'));
  assert.deepEqual(preview.room,[2,1,.5]);assert.ok(Number.isFinite(preview.d));
  run('st.roomSize[0]=3;');assert.deepEqual(preview.room,[2,1,.5],'placement preview must copy room dimensions');
 }
});

test('palette initialization supplies compact working sizes once without overriding later custom sizes',()=>{
 run('reset(true);paletteGuard();');
 const initial=plain(run('({struct:st.structSize,room:st.roomSize})'));
 assert.ok(initial.struct[0]<20);assert.ok(initial.room[0]<20);
 run('st.structSize=[35,20,4];st.roomSize=[22,9,4];paletteGuard();');
 assert.deepEqual(plain(run('st.structSize')),[35,20,4]);assert.deepEqual(plain(run('st.roomSize')),[22,9,4]);
});

test('editing sub-metre equipment and rooms does not clamp them to capital-size minimums',()=>{
 for(const small of [true,false]){
  context.small=small;run('reset(small);ship.parts=[{id:1,k:"cockpit",c:[5,2,0],d:1.25}];st.sel={list:"parts",id:1};');
  let html=run('basePartEditor()');assert.match(html,/data-sl="ed"[^>]*value="1\.25"/);assert.doesNotMatch(html,/NaN|undefined/);
  const min=Number(html.match(/data-sl="ed"[^>]*min="([^"]+)"/)[1]);assert.ok(min<=1.25);
  run('ship.parts[0]={id:1,k:"cargo",c:[5,2,0],d:1,room:[2,1,.5]};');
  html=run('basePartEditor()');assert.match(html,/data-sl="room2"[^>]*min="0\.02"[^>]*value="0\.5"/);
 }
});


test('surface placement follows each equipment kind and ignores retired placement preferences',()=>{
 run('reset(false);st.part="gen";st.size.gen=20;st.placeBy.gen="outside";');
 const interior=plain(run('unalignedPartPreview({kind:"hull",p:[100,40,0],n:[0,1,0]})'));
 assert.ok(interior.c[1]<30,'the reactor sits inside the surface');
 run('st.part="shield";st.size.shield=20;st.placeBy.shield="inside";');
 const exterior=plain(run('unalignedPartPreview({kind:"hull",p:[100,40,0],n:[0,1,0]})'));
 assert.ok(exterior.c[1]>40,'the shield dome sits outside the surface');
});

// 2026-12-05 (regression review): the placing panel of a reactor shows the capsule's length and axis with finite values.
test('the reactor placing panel shows a finite capsule length and the three axes',()=>{
 run('reset(true);st.tab="mod";st.part="gen";st.group=C.PARTS.gen.group;st.capsuleRatio=undefined;st.capsuleAxis=undefined;setPSize("gen",20);baseRenderPanel();');
 const html=run('panel.innerHTML');
 assert.match(html,/pcaplen/);for(const a of ['x','y','z'])assert.match(html,new RegExp('pcapaxis[^>]*'+a));
 assert.doesNotMatch(html,/NaN|undefined/);
 run('st.capsuleRatio=2.5;st.capsuleAxis="z";baseRenderPanel();');assert.doesNotMatch(run('panel.innerHTML'),/NaN|undefined/);assert.match(run('panel.innerHTML'),/50/,'20 m at ratio 2.5 is 50 m long');
});
