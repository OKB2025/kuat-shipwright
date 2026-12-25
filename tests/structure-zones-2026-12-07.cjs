'use strict';
/* 2026-12-07 #89b (user「現状の全体で区画を編集、プラス各構造物で区画を編集(一つ選べて全て満たされる)という機能を追加したい。各構造物の編集は他の構造物には
   影響はなくその構造物だけ」; asked: the kinds are the zone kinds plus 制御システム区画 and 指揮区画, a structure's own setting wins over the whole-ship
   partition inside it, where structures overlap the child decides, and 「大型統合艦橋の中身は指揮区画を詰め込んで」「全部を指揮区画に」).
   A structure's zoneFill makes its whole free interior one zone of that kind. */
const path=require('node:path'),assert=require('node:assert/strict'),{test}=require('node:test');
const root=path.resolve(process.env.KS_TEST_ROOT||path.join(__dirname,'..')),{C}=require(path.join(root,'scripts/update-ship-examples.cjs')).loadRuntime(root);
const near=(a,b,tol,msg)=>assert.ok(Math.abs(a-b)<=tol,`${msg||''} ${a} vs ${b}`);
const box=(id,c,s,extra={})=>({id,k:'struct',form:'box',yaw:0,pitch:0,roll:0,c,s,...extra});
const design=(parts,zones)=>{const s=C.newShip({L:400,W:200,H:200,assembly:true},'Structure zones');s.parts=parts;s.fits=[];s.hatches=[];s.links=[];s.groups=[];s.nextId=Math.max(...parts.map(p=>p.id))+1;if(zones)s.zones=zones;return C.deserialize({...JSON.parse(C.publicJSON(s)),format:'starship-yard',v:3});};
const raw=parts=>{const s=C.newShip({L:400,W:200,H:200,assembly:true},'Structure zones');s.parts=parts;s.fits=[];s.hatches=[];s.links=[];s.groups=[];s.nextId=Math.max(...parts.map(p=>p.id))+1;return s;}/* not loaded: a placement record for the child is not needed to tell parent and child apart */;
const zoneOf=(d,host)=>C.zoneReport(d).zones.find(z=>z.structure===host);

test('a structure filled with one kind is one zone of that kind over its interior, and the setting is saved',()=>{
 const d=design([box(1,[100,50,0],[200,100,60]),box(2,[300,50,0],[100,60,40],{zoneFill:'storage'})]);
 assert.equal(d.parts[1].zoneFill,'storage','loaded');
 const z=zoneOf(d,2);assert.ok(z,'zone for structure 2');assert.equal(z.kind,'storage');near(z.volume,100*60*40,1e-6*100*60*40,'its interior (exact: physics review 2026-12-07; was within 6%)');
 const again=C.deserialize({...JSON.parse(C.publicJSON(d)),format:'starship-yard',v:3});assert.equal(again.parts[1].zoneFill,'storage','saved and loaded again');
 const bad=design([box(1,[100,50,0],[200,100,60],{zoneFill:'reactor'})]);assert.equal(bad.parts[0].zoneFill,undefined,'an unknown kind is dropped');
});

test('the structure wins over the whole-ship partition inside it and changes nothing outside it',()=>{
 /* 2026-12-16 #135 fixture changed (review item; user spec「区画を「甲板」単位で管理する」「区画整理が格納と貯蔵だけになってないのか」): the crew kind is gone (the crew live in quarters given out over the decks); the whole-ship zone is a storage zone (was crew). No expectation changed. */
 const whole={version:1,nextId:2,root:{id:1,kind:'storage'}},plain=design([box(1,[100,50,0],[200,100,60]),box(2,[300,50,0],[100,60,40])],whole);
 const filled=design([box(1,[100,50,0],[200,100,60]),box(2,[300,50,0],[100,60,40],{zoneFill:'empty'})],whole);
 const crew=d=>C.zoneReport(d).total.storage/* #135: the storage zone's (was crew) */,z=zoneOf(filled,2);
 /* physics review 2026-12-07 (expectation changed): the structure's zone holds the structure's exact volume (its counted cells scaled by its shape); the
    whole-ship zones lose the grid cells it took (gridVolume) */
 near(crew(plain)-crew(filled),z.gridVolume,1e-6*crew(plain),'the whole-ship zone loses exactly the cells of the structure');near(z.volume,100*60*40,1e-6*100*60*40,'the structure\'s zone is its exact volume');
 const one=C.zoneReport(filled).zones.find(r=>r.structure==null);near(one.volume,crew(plain)-z.gridVolume,1e-6*crew(plain),'outside is unchanged');
});

test('where structures overlap, the child (placed on the other) decides',()=>{
 const parent=box(1,[200,50,0],[200,100,60],{zoneFill:'storage'}),child=box(2,[200,50,0],[60,40,30],{zoneFill:'hangar',placement:{parentStructureId:1}})/* 2026-12-16 #135 fixture changed (review item; user spec「区画を「甲板」単位で管理する」「区画整理が格納と貯蔵だけになってないのか」): the crew kind is gone (the crew live in quarters given out over the decks); the child is filled with hangar (was crew). No expectation changed. */;
 const d=raw([parent,child]);
 const fills=C.structureZoneLeaves(d).map(l=>[l.host,l.kind]);assert.equal(JSON.stringify(fills),JSON.stringify([[1,'storage'],[2,'hangar']]),'the child decides last');
 const at=C.zoneAt(d,[200,50,0]);assert.equal(at.kind,'hangar');assert.equal(at.structure,2);
 near(zoneOf(d,1).volume+zoneOf(d,2).volume,200*100*60,.06*200*100*60,'together the parent\'s interior, counted once');
});

test('a control-systems or command fill serves as the part of its kind; the whole-ship editor does not offer them',()=>{
 const gen={id:3,k:'gen',c:[60,50,0],d:20},fuel={id:4,k:'fuel',c:[140,50,0],d:10};
 const fc=design([box(1,[100,50,0],[200,100,60]),box(2,[300,50,0],[40,30,20],{zoneFill:'firecontrol'}),gen,fuel]),S=C.computeStats(fc),room=C.serviceZoneRooms(fc,'firecontrol')[0];
 assert.ok(room&&room._zone,'a zone room');assert.equal(S.fireControl,true);near(S.fireControlVolume,C.partVolume(room),1e-9,'its volume');
 assert.ok(S.craftSystems.targetCapacity>0,'targeting from it');
 const cm=design([box(1,[100,50,0],[200,100,60]),box(2,[300,50,0],[40,30,20],{zoneFill:'command'}),gen,fuel]),T=C.computeStats(cm);
 assert.ok(T.commandVolume>0,'command volume');assert.ok(T.structureZones[2].kind==='command');
 const s=design([box(1,[100,50,0],[200,100,60])]);assert.equal(C.zoneSetKind(s,1,'firecontrol').ok,false);assert.equal(C.zoneSetKind(s,1,'command').ok,false);
 assert.equal(C.normalizeZones({version:1,nextId:2,root:{id:1,kind:'command'}}),null,'a saved partition cannot hold them (loads as empty)');
});

/* 2026-12-24 #209 expectation changed (user「統合艦橋も廃止。」): the bridge body that was filled with command zone by itself (BRIDGE_BODY_COMMAND) is retired. A structure of its look follows the partition as any other until its
   zone is set; a saved body loads with 指揮区画 set (tests/integrated-bridge-retired-2026-12-24.cjs). */
test('a structure of the old bridge body\'s look has no zone of its own until one is set',()=>{
 const p={id:5,k:'struct',form:'reference',skinAsset:'isd_bridge'};assert.equal(C.structureZoneFill(p),null);assert.equal(C.structureZoneFill({...p,zoneFill:'command'}),'command');
 assert.equal(C.structureZoneFill({...p,zoneFill:'none'}),null,'set to follow the partition');assert.equal(C.structureZoneFill({...p,zoneFill:'hangar'}),'hangar')/* #135 fixture changed: hangar (the crew kind is gone) */;assert.equal(C.structureZoneFill({...p,zoneFill:'crew'}),null,'#135: a retired crew setting is not a kind');
 assert.equal(C.structureZoneFill({...p,exterior:true}),null,'an exterior structure has no interior zone');
});

test('the new structure-zone wording has English',()=>{
 const g={};require('node:vm').runInNewContext(require('node:fs').readFileSync(path.join(root,'js/lang-en.js'),'utf8'),{window:g,globalThis:g});const E=g.KS_EN,has=k=>Object.hasOwn(E.messages,k)||Object.hasOwn(E.terms,k);
 for(const k of ['構造物の区画','この構造物の内部','全体の区画割に従う','全体の区画割に従います。','構造物が重なる所は、上に載せた構造物の設定が使われます（設定のない構造物の中は、下の構造物の設定のままです）。','構造物の区画を変更','構造物の設定で決まります','空き区画','既定（{0}）','内部全体が{0}になります（全体の区画割より優先）。容積は区画割に出ます。','構造物 {0}（{1}）','（構造物 {0}）','制御システム区画','指揮区画'])assert.ok(has(k),k);
});

// Main-agent check 2026-12-07: a structure filled with control-systems or command zone weighs, costs and draws power as the part of that kind
// does (the power had been left out: craftSystemsPower counted the placed parts only).
test('a control-systems fill weighs as the part and draws its power',()=>{
 const gen={id:3,k:'gen',c:[60,50,0],d:20},fuel={id:4,k:'fuel',c:[140,50,0],d:10};
 const plain=design([box(1,[100,50,0],[200,100,60]),box(2,[300,50,0],[40,30,20]),gen,fuel]),fc=design([box(1,[100,50,0],[200,100,60]),box(2,[300,50,0],[40,30,20],{zoneFill:'firecontrol'}),gen,fuel]);
 const P=C.computeStats(plain),S=C.computeStats(fc),v=C.partVolume(C.serviceZoneRooms(fc,'firecontrol')[0]);
 near(C.craftSystemsPower(fc,S.info,'firecontrol'),v*C.CRAFT_SYSTEMS.power.firecontrol,1e-6*v*C.CRAFT_SYSTEMS.power.firecontrol,'power');
 near(C.craftSystemsPower(fc,S.info)-C.craftSystemsPower(plain,P.info),v*C.CRAFT_SYSTEMS.power.firecontrol,1e-6*v*C.CRAFT_SYSTEMS.power.firecontrol,'in the total');
 /* 2026-12-21 #170 (expectation changed; user「大重量の燃料タンクを支えられるレベルには艦内構造や設備なども重くして」→「8 倍」): structure and equipment weigh C.STRUCTURE_MASS_FACTOR (8) times their tabled density */const fcT=v*C.PARTS.firecontrol.dens*C.STRUCTURE_MASS_FACTOR;near(S.mass-P.mass,fcT,.01*fcT,'mass');
});

// Physics review 2026-12-07 (#89b FAIL 1–4): a filled structure takes its cells back with no whole-ship partition; a command fill navigates and aims as a
// command part of its volume (not again inside a bridge body); the zone of a structure is its exact volume at any size; a bridge body set not to
// command has no default command zone; zoneAt reuses the measure's own leaf of each grid point.
test('with no whole-ship partition a part inside a priority-filled structure is out of use, as with one',()=>{
 const gen={id:3,k:'gen',c:[300,50,0],d:10},fuel={id:4,k:'fuel',c:[140,50,0],d:10},mk=z=>design([box(1,[100,50,0],[200,100,60]),box(2,[300,50,0],[100,60,40],{zoneFill:'storage'}),gen,fuel],z);
 const a=mk(null),b=mk({version:1,nextId:2,root:{id:1,kind:'empty'}}),A=C.computeStats(a),B=C.computeStats(b);
 assert.equal(A.info[3].overlap,true,'held with no partition');assert.equal(B.info[3].overlap,true,'held with one');
 near(C.zoneReport(a).total.storage,C.zoneReport(b).total.storage,1e-9*C.zoneReport(b).total.storage,'the same storage');
});
test('a command fill counts as a command part of its volume for navigation and aiming, but not again inside a bridge body',()=>{
 const gen={id:3,k:'gen',c:[60,50,0],d:20},fuel={id:4,k:'fuel',c:[140,50,0],d:10};
 const fill=design([box(1,[100,50,0],[200,100,60]),box(2,[300,50,0],[40,30,20],{zoneFill:'command'}),gen,fuel]),F=C.computeStats(fill),V=C.partVolume(C.serviceZoneRooms(fill,'command')[0]);
 near(V,24000,1e-6*24000,'the zone');near(F.bridgeVolume,V,1e-6*V,'in the bridge volume');
 const plain=design([box(1,[100,50,0],[200,100,60]),box(2,[300,50,0],[40,30,20]),gen,fuel]),P=C.computeStats(plain);
 assert.ok(F.navCapacity>P.navCapacity+V*.01*C.CRAFT_SYSTEMS.navCapacity*.01,'navigation from 1% of it: '+F.navCapacity+' vs '+P.navCapacity);
 const isd=design([box(1,[1000,0,0],[1600,400,200]),{id:2,k:'struct',form:'reference',skinAsset:'isd_bridge',equipmentId:'isdBridge'/* a saved one: it loads as a structure filled with command zone (#209) */,yaw:0,pitch:0,roll:0,c:[1500,140,0],s:C.REFERENCE_ASSETS.isd_bridge.size.slice()},{id:3,k:'gen',c:[600,0,0],d:60},{id:4,k:'fuel',c:[800,0,0],d:40}]),I=C.computeStats(isd);
 near(I.bridgeVolume,C.partVolume(isd.parts[1]),1e-6*I.bridgeVolume,'the old bridge body once');assert.ok(I.commandVolume>0);
 const zm=C.zoneMeasure(isd),hab=C.habitationSpace(isd);let n=0;for(const q of hab.points.slice(0,4000)){const a=zm.zoneAt(q),b=C.zoneAt(isd,q);if(a&&b){assert.equal(a.kind,b.kind);n++;}}assert.ok(n>0,'zoneAt agrees with the measure');
});
test('the zone of a filled structure is its exact volume at any size',()=>{
 for(const e of [10,20,40,100]){const d=raw([box(1,[150,50,0],[300,150,140]),box(2,[150,50,0],[e,e,e],{zoneFill:'storage',placement:{parentStructureId:1}})]);near(zoneOf(d,2).volume,e**3,1e-6*e**3,e+' m cube');}
});
test('a saved bridge body set not to command loads with no command zone',()=>{/* 2026-12-24 #209 expectation changed (user「統合艦橋も廃止。」): was asked of the body itself, which had the zone by default */
 const bridge=x=>design([box(1,[1000,0,0],[1600,400,200]),{id:2,k:'struct',form:'reference',skinAsset:'isd_bridge',equipmentId:'isdBridge',yaw:0,pitch:0,roll:0,c:[1500,140,0],s:C.REFERENCE_ASSETS.isd_bridge.size.slice(),commandEnabled:false,...x}]).parts[1];
 assert.equal(C.structureZoneFill(bridge()),null);assert.equal(C.structureZoneFill(bridge({zoneFill:'command'})),'command','set by the builder');
});
test('a structure with no setting of its own inside a filled one keeps the filled one\'s kind',()=>{
 const d=raw([box(1,[200,50,0],[200,100,60],{zoneFill:'storage'}),box(2,[200,50,0],[60,40,30],{placement:{parentStructureId:1}})]);
 assert.equal(C.zoneAt(d,[200,50,0]).kind,'storage');assert.equal(C.zoneAt(d,[200,50,0]).structure,1);
});
