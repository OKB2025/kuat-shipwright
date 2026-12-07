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
 const z=zoneOf(d,2);assert.ok(z,'zone for structure 2');assert.equal(z.kind,'storage');near(z.volume,100*60*40,.06*100*60*40,'its interior');
 const again=C.deserialize({...JSON.parse(C.publicJSON(d)),format:'starship-yard',v:3});assert.equal(again.parts[1].zoneFill,'storage','saved and loaded again');
 const bad=design([box(1,[100,50,0],[200,100,60],{zoneFill:'reactor'})]);assert.equal(bad.parts[0].zoneFill,undefined,'an unknown kind is dropped');
});

test('the structure wins over the whole-ship partition inside it and changes nothing outside it',()=>{
 const whole={version:1,nextId:2,root:{id:1,kind:'crew'}},plain=design([box(1,[100,50,0],[200,100,60]),box(2,[300,50,0],[100,60,40])],whole);
 const filled=design([box(1,[100,50,0],[200,100,60]),box(2,[300,50,0],[100,60,40],{zoneFill:'empty'})],whole);
 const crew=d=>C.zoneReport(d).total.crew,z=zoneOf(filled,2);
 near(crew(plain)-crew(filled),z.volume,1e-6*crew(plain),'the crew zone loses exactly the structure');
 const one=C.zoneReport(filled).zones.find(r=>r.structure==null);near(one.volume,crew(plain)-z.volume,1e-6*crew(plain),'outside is unchanged');
});

test('where structures overlap, the child (placed on the other) decides',()=>{
 const parent=box(1,[200,50,0],[200,100,60],{zoneFill:'storage'}),child=box(2,[200,50,0],[60,40,30],{zoneFill:'crew',placement:{parentStructureId:1}});
 const d=raw([parent,child]);
 const fills=C.structureZoneLeaves(d).map(l=>[l.host,l.kind]);assert.equal(JSON.stringify(fills),JSON.stringify([[1,'storage'],[2,'crew']]),'the child decides last');
 const at=C.zoneAt(d,[200,50,0]);assert.equal(at.kind,'crew');assert.equal(at.structure,2);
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

test('the ISD bridge body is filled with command zone and has no built-in fire-control or navigation rooms',()=>{
 const B=C.BRIDGE_BODY_COMMAND.isd_bridge;assert.equal(B.fill,'command');assert.equal(B.rooms,undefined);assert.equal(B.fireControl,undefined);assert.equal(B.navigation,undefined);
 const p={id:5,k:'struct',form:'reference',skinAsset:'isd_bridge'};assert.equal(C.structureZoneFill(p),'command');
 assert.equal(C.structureZoneFill({...p,zoneFill:'none'}),null,'set to follow the partition');assert.equal(C.structureZoneFill({...p,zoneFill:'crew'}),'crew');
 assert.equal(C.structureZoneFill({...p,exterior:true}),null,'an exterior structure has no interior zone');
});

test('the new structure-zone wording has English',()=>{
 const g={};require('node:vm').runInNewContext(require('node:fs').readFileSync(path.join(root,'js/lang-en.js'),'utf8'),{window:g,globalThis:g});const E=g.KS_EN,has=k=>Object.hasOwn(E.messages,k)||Object.hasOwn(E.terms,k);
 for(const k of ['構造物の区画','この構造物の内部','全体の区画割に従う','全体の区画割に従います。','構造物が重なる所は、上に載せた構造物の設定が使われます。','構造物の区画を変更','構造物の設定で決まります','空き区画','既定（{0}）','内部全体が{0}になります（全体の区画割より優先）。容積は区画割に出ます。','構造物 {0}（{1}）','（構造物 {0}）','制御システム区画','指揮区画'])assert.ok(has(k),k);
});

// Main-agent check 2026-12-07: a structure filled with control-systems or command zone weighs, costs and draws power as the part of that kind
// does (the power had been left out: craftSystemsPower counted the placed parts only).
test('a control-systems fill weighs as the part and draws its power',()=>{
 const gen={id:3,k:'gen',c:[60,50,0],d:20},fuel={id:4,k:'fuel',c:[140,50,0],d:10};
 const plain=design([box(1,[100,50,0],[200,100,60]),box(2,[300,50,0],[40,30,20]),gen,fuel]),fc=design([box(1,[100,50,0],[200,100,60]),box(2,[300,50,0],[40,30,20],{zoneFill:'firecontrol'}),gen,fuel]);
 const P=C.computeStats(plain),S=C.computeStats(fc),v=C.partVolume(C.serviceZoneRooms(fc,'firecontrol')[0]);
 near(C.craftSystemsPower(fc,S.info,'firecontrol'),v*C.CRAFT_SYSTEMS.power.firecontrol,1e-6*v*C.CRAFT_SYSTEMS.power.firecontrol,'power');
 near(C.craftSystemsPower(fc,S.info)-C.craftSystemsPower(plain,P.info),v*C.CRAFT_SYSTEMS.power.firecontrol,1e-6*v*C.CRAFT_SYSTEMS.power.firecontrol,'in the total');
 near(S.mass-P.mass,v*C.PARTS.firecontrol.dens,.01*v*C.PARTS.firecontrol.dens,'mass');
});
