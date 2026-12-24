'use strict';
/* 2026-12-24 #206 (user「区画分けは基本的に船体で、その後載せる構造物は「空き区画」で区画割によらない(設定すれば区画割にできる)」, then「区画割は今の動きで初期設定を変えるだけ」):
   the partition itself works as before; only what a newly placed structure starts with changes: an empty zone of its own instead of following the partition. */
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict'),{test}=require('node:test');
const {setup,plain,fn,C}=require('./helpers/immediate-design-ui.cjs');
const root=path.resolve(process.env.KS_TEST_ROOT||path.join(__dirname,'..')),app=fs.readFileSync(path.join(root,'js/app.js'),'utf8');
const box=(id,c,s,extra={})=>({id,k:'struct',form:'box',yaw:0,pitch:0,roll:0,c,s,...extra});

test('a structure put on another starts as an empty zone, and so does its mirrored twin',()=>{
 const {run:r}=setup();r('tap(0)');assert.equal(r('ship.parts.length'),3);assert.equal(r('ship.parts[2].zoneFill'),'empty');assert.equal(r('ship.parts[0].zoneFill'),undefined,'the one it stands on keeps what it had');
 const {run:m}=setup();m('st.mirror=true;tap(0,8)');assert.equal(m('ship.parts.length'),4);assert.deepEqual(plain(m('ship.parts.slice(2).map(p=>p.zoneFill)')),['empty','empty']);
});

test('the first structure of a design is its hull: it follows the partition, and what is put on it starts empty',()=>{
 const {run:r}=setup({empty:true});r('designUIRequest({p:[20,0,40],n:[0,1,0],kind:"section",rootPlane:true})');assert.equal(r('ship.parts.length'),1);assert.equal(r('ship.parts[0].zoneFill'),undefined);
});

test('an outer part that is no structure gets no zone setting',()=>{
 const {run:r}=setup();r('templateDraft={id:-1,k:"thruster",form:"box",s:[4,4,2]};tap(0)');const p=plain(r('ship.parts[2]??null'));assert.ok(p&&p.k==='thruster');assert.equal(p.zoneFill,undefined);
});

test('a copy keeps the setting of its model, whatever it is',()=>{
 for(const zoneFill of [undefined,'none','hangar']){
  const {run:r}=setup();r('var activeTemplate=()=>({list:"parts",k:"struct"});templateDraft={id:-1,k:"struct",form:"box",s:[10,8,4]'+(zoneFill?',zoneFill:'+JSON.stringify(zoneFill):'')+'};tap(0)');
  assert.equal(r('ship.parts.length'),3);assert.equal(r('ship.parts[2].zoneFill'),zoneFill,String(zoneFill));
 }
});

test('a structure placed again elsewhere keeps its setting',()=>{
 for(const zoneFill of [undefined,'storage']){const {run:r}=setup();if(zoneFill)r('ship.parts[1].zoneFill='+JSON.stringify(zoneFill));r('designUI.replaceId=2;tap(0)');assert.equal(r('ship.parts.length'),2);assert.equal(r('ship.parts[1].zoneFill'),zoneFill);}
});

test('a 3D file taken in as a structure starts empty too',()=>{
 const {run:r,context}=setup();context.meshPart={k:'struct',form:'mesh',s:[10,8,4],yaw:0,pitch:0,roll:0,mesh:C.structToMesh(box(9,[0,0,0],[10,8,4]))};
 r('st.importRaw={name:"block.stl"};var importResult=()=>({part:meshPart});currentTool="importmesh";tap(0)');assert.equal(r('ship.parts.length'),3);assert.equal(r('ship.parts[2].form'),'mesh');assert.equal(r('ship.parts[2].zoneFill'),'empty');
});

test('which structures start empty: not a hull, not a joint, wheel or outside-only one, not one that is set already',()=>{
 const p=box(1,[0,0,0],[10,8,4]);assert.equal(C.structureStartsEmpty(p),true);
 for(const [why,q]of [['hull',{...p,form:'hull'}],['joint',{...p,k:'actuator'}],['wheel',{...p,k:'wheel'}],['outside only',{...p,exterior:true}],['set to follow',{...p,zoneFill:'none'}],['set to storage',{...p,zoneFill:'storage'}],['reactor',{id:6,k:'gen',d:10,c:[0,0,0]}],['wing',{...p,k:'wing'}]])assert.equal(C.structureStartsEmpty(q),false,why);
 assert.equal(C.structureStartsEmpty({id:5,k:'struct',form:'reference',skinAsset:'isd_bridge'}),true,'a structure of the old bridge body\'s look has no zone of its own either (#209, user「統合艦橋も廃止。」)');
});

test('the partition divides the hull only; the structure stays empty after saving and opening, and follows the partition when it is set to',()=>{
 const make=zoneFill=>{const s=C.newShip({L:400,W:200,H:200,assembly:true},'Hull and tower');s.parts=[box(1,[200,50,0],[400,100,100]),box(2,[200,130,0],[100,60,60],zoneFill?{zoneFill}:{})];s.nextId=3;s.zones={version:1,nextId:4,root:{id:1,axis:0,at:200,a:{id:2,kind:'storage'},b:{id:3,kind:'charge'}}};return C.deserialize({...JSON.parse(C.publicJSON(s)),format:'starship-yard',v:3});};
 const follows=C.zoneReport(make()).total,d=make('empty'),R=C.zoneReport(d),tower=R.zones.find(z=>z.structure===2),hull=4e6;
 assert.equal(tower.kind,'empty');assert.ok(Math.abs(tower.volume-100*60*60)<1,'its own room '+tower.volume);
 assert.ok(follows.storage+follows.charge>hull*1.05,'without the setting the tower is divided with the hull');assert.ok(Math.abs(R.total.storage+R.total.charge-hull)<hull*.02,'with it the partition holds the hull alone: '+(R.total.storage+R.total.charge));
 const again=C.deserialize({...JSON.parse(C.publicJSON(d)),format:'starship-yard',v:3});assert.equal(again.parts[1].zoneFill,'empty');assert.deepEqual(plain(C.zoneReport(again).total),plain(R.total));
 delete again.parts[1].zoneFill;assert.deepEqual(plain(C.zoneReport(C.deserialize({...JSON.parse(C.publicJSON(again)),format:'starship-yard',v:3})).total),plain(follows),'「全体の区画割に従う」 puts it into the partition');
});

test('the lists keep to the zones of the hull: empty structures stand in one fold',()=>{
 const a=app.indexOf('function zoneListHTML(){'),b=app.indexOf('\nfunction refreshZoneList(',a);assert.ok(a>0&&b>a);
 const z=(id,kind,volume,structure)=>({id,kind,volume,name:C.ZONE_KINDS[kind].name,...(structure?{structure}:{})}),R={zones:[z(1,'charge',900),z(2,'empty',800),z(50000007,'empty',20,7),z(50000008,'empty',30,8),z(50000009,'command',40,9)]},st={zone:{leaf:null}};
 const sb=vm.createContext({C,R,st,esc:String,T:x=>x,ja:n=>Math.round(n).toLocaleString('ja-JP'),zonePending:()=>'計算中',zoneReportNow:()=>R});vm.runInContext(app.slice(a,b),sb);
 const html=()=>vm.runInContext('zoneListHTML()',sb),fold=h=>/<details[^>]*data-zone-structs[^>]*>.*?<\/details>/s.exec(h)?.[0]||'';
 let h=html(),f=fold(h);for(const q of R.zones)assert.equal(f.includes(`data-zone-leaf="${q.id}"`),q.structure===7||q.structure===8,'fold '+q.id);for(const q of R.zones)assert.ok(h.includes(`data-zone-leaf="${q.id}"`),'listed '+q.id);
 assert.match(f,/構造物の空き区画 2 件/);assert.match(f,/<small>50 m³<\/small>/);assert.doesNotMatch(f,/^<details[^>]* open/);
 st.zone.leaf=50000008;assert.match(fold(html()),/^<details[^>]* open/,'open while one of them is picked');st.zone.leaf=1;st.zone.structs=true;assert.match(fold(html()),/^<details[^>]* open/,'or left open');
 R.zones[2].volume=NaN;assert.match(fold(html()),/<small>計算中<\/small><\/summary>/);
 R.zones=R.zones.filter(q=>!(q.structure===7||q.structure===8));assert.equal(fold(html()),'','no fold without them');
 assert.match(fn('zonesHTML'),/R\.zones\.filter\(z=>!emptyStructureZone\(z\)\)\.map\(zrow\)\.join\(''\)\}\$\{emptyStructuresFold\(R\.zones,zrow\)\}/,'the zone editor lists them the same way');
 assert.match(fn('bindZones'),/data-zone-structs.*st\.zone\.structs=!!e\.target\.open/,'the fold stays as it was left');
});

test('the frames of the zone view leave the empty structures out, but the picked one',()=>{
 const drawn=[],st={zone:{leaf:null,cut:null}},R={cuts:[],zones:[{id:1,kind:'charge',volume:9,box:[0,0,0,1,1,1]},{id:50000007,kind:'empty',structure:7,volume:9,box:[7,0,0,8,1,1]},{id:50000009,kind:'command',structure:9,volume:9,box:[9,0,0,10,1,1]}]};
 const sb=vm.createContext({C,st,zoneActive:()=>true,zoneReportNow:()=>R,Gfx:{lineSet:()=>({box:b=>drawn.push(Math.floor(b[0])),seg(){},out:()=>null})}});vm.runInContext(/const emptyStructureZone=[^\n]*/.exec(app)[0]+'\n'+fn('zoneOverlayLines'),sb);
 vm.runInContext('zoneOverlayLines()',sb);assert.deepEqual(drawn.splice(0),[0,9]);st.zone.leaf=50000007;vm.runInContext('zoneOverlayLines()',sb);assert.deepEqual([...new Set(drawn)],[0,7,9]);
});

test('the structure\'s window says what the setting means, in both languages',()=>{
 const sb=vm.createContext({C,esc:String});vm.runInContext(fn('structureZoneFillHTML'),sb);sb.p=box(1,[0,0,0],[10,8,4],{zoneFill:'empty'});
 const h=vm.runInContext('structureZoneFillHTML(p)',sb);assert.match(h,/<option value="empty" selected>空き区画<\/option>/);assert.match(h,/<option value="none">全体の区画割に従う<\/option>/);/* #209 (user「統合艦橋も廃止。」): no form has a default zone of its own any more, so the choice is the explicit one */
 const text=/<span>(内部全体が空き区画です[^<]*)<\/span>/.exec(h)?.[1];assert.ok(text);
 const g={};vm.runInNewContext(fs.readFileSync(path.join(root,'js/lang-en.js'),'utf8'),{window:g,globalThis:g});const M=g.KS_EN.messages;
 assert.ok(Object.hasOwn(M,text));assert.ok(Object.hasOwn(M,'構造物の空き区画 {0} 件'));
 const note=/<p class="note">(船体の中（はじめは全部が空き区画）[^<]*)<\/p>/.exec(fn('zonesHTML'))[1].replace('${num(C.DECK_PITCH)}','{0}');assert.ok(Object.hasOwn(M,note),'the zone editor\'s explanation');
});
