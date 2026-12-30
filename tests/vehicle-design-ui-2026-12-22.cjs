// 2026-12-22 #178 the vehicle designer's screens, stage 1 (user「車両設計はメニューで作り大きさも300メートルくらいはありにする」「脚は円形のアクチュエーターパーツと構造物パーツで作られ、
// 車輪は車輪パーツを作る」; docs/vehicle-design-2026-12-22.md): the menu entry, the start values, and the size and placing of the two round parts.
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict'),{test}=require('node:test');
const root=path.resolve(process.env.KS_TEST_ROOT||path.join(__dirname,'..')),app=fs.readFileSync(path.join(root,'js/app.js'),'utf8'),page=fs.readFileSync(path.join(root,'index.html'),'utf8'),core=vm.createContext({console,navigator:{language:'en-US'}});
for(const file of ['data/reference.js','data/imperial2.js','data/fleet.js','js/core.js','js/lang-en.js','js/i18n.js'])vm.runInContext(fs.readFileSync(path.join(root,file),'utf8'),core,{filename:file});
const C=vm.runInContext('Core',core),plain=v=>JSON.parse(JSON.stringify(v,(k,x)=>k[0]==='_'?undefined:x)),en=s=>vm.runInContext('KSI18n.t('+JSON.stringify(s)+')',core),JA=/[\u3040-\u30ff\u3400-\u9fff]/;
function section(start,end){const a=app.indexOf(start),b=app.indexOf(end,a+start.length);assert.ok(a>=0&&b>a,start);return app.slice(a,b);}
function title(){
 const cx=vm.createContext({console,C});const run=code=>vm.runInContext(code,cx);
 run(`const esc=String,T=s=>s,shipPic=k=>'<img data-pic="'+k+'">',fLen=m=>m+' m',fmtM=v=>v+' m',silhouette=()=>'',st={},started=[],toasts=[],hideTitle=()=>{},renderPanel=()=>{},toast=m=>toasts.push(m),setShip=(s,o)=>started.push([s,o]);
 const metreSlider=(id,label,v,min,max)=>'<input data-sl="'+id+'" min="'+min+'" max="'+max+'" value="'+v+'">',slider=metreSlider;`);
 for(const [a,b] of [['const CRAFT_OPEN =','\n'],['function zoningPick(','\n'],["const titleState =",'const titleApi ='],['const classRange =','// 2026-12-28 (user「母港」) The designs as pictures'],['function titleStartNew()','// On a phone, starting the game asks']])run(section(a,b));
 return run;
}
const range=(html,id)=>{const m=html.match(new RegExp('data-sl="'+id+'"[^>]*?min="([^"]*)"[^>]*?max="([^"]*)"'));assert.ok(m,id);return [+m[1],+m[2]];};

test('a vehicle is one of the kinds of the new design, and the ships do not offer the class',()=>{
 const design=page.slice(page.indexOf('data-tgroup="design"'),page.indexOf('data-title="load"'));assert.match(design,/data-title="new"[^>]*disabled/,'closed until the program is ready, as the others');assert.doesNotMatch(design,/data-title="vehicle"/,'2026-12-30 one way in for all that is new');
 const run=title();assert.doesNotMatch(run('titleNewHTML()'),/data-title-class="vehicle"/);assert.match(run('titleNewHTML()'),/data-title-group="ground" aria-pressed="false"/);assert.equal(run("shipClassList('destroyer').some(c=>c.id==='vehicle')"),false);assert.equal(run("shipClassList('vehicle').some(c=>c.id==='vehicle')"),true,'an opened vehicle keeps its class in the list');
});
test('the vehicle start runs from 1.5 m to 600 m (2026-12-27; it was 300) and keeps the ship start as it was',()=>{
 const run=title(),ship=plain(run('({...titleState})'));run('titleKind(true)');let html=run('titleNewHTML()');assert.deepEqual(range(html,'tL'),[1.5,600]);
 for(const k of plain(run('TITLE_VEHICLE_SIZES')))assert.match(html,new RegExp('data-title-vehicle="'+k+'"'));
 for(const k of plain(run('TITLE_VEHICLE_SIZES'))){const [L,W,H]=C.VEHICLE_TYPES[k].dims;run(`Object.assign(titleState,{L:${L},W:${W},H:${H}})`);html=run('titleNewHTML()');for(const [id,v] of [['tL',L],['tW',W],['tH',H]]){const [min,max]=range(html,id);assert.ok(v>=min&&v<=max,k+' '+id+' '+v+' in '+min+'-'+max);}}
 run('titleKind(false)');assert.deepEqual(plain(run('({...titleState})')),ship);run('titleKind(true)');assert.equal(run('titleState.L'),C.VEHICLE_TYPES[plain(run('TITLE_VEHICLE_SIZES')).at(-1)].dims[0],'the vehicle values are remembered too');
});
test('a vehicle starts as a body in the upper half, or over the full height, and stays a vehicle when saved',()=>{
 for(const [body,y,h] of [['raised',22.5*.75,11.25],['full',11.25,22.5]]){
  const run=title();run(`titleKind(true);Object.assign(titleState,{L:20,W:7.3,H:22.5});titleOther.body='${body}';titleStartNew()`);const [s,o]=run('started[0]');assert.equal(o.newDesign,true);
  const p=s.parts[0];assert.equal(s.parts.length,1);assert.ok(Math.abs(p.c[1]-y)<1e-9&&Math.abs(p.s[2]-h)<1e-9,body+' '+p.c+' '+p.s);assert.deepEqual([s.designEnvelope.L,s.designEnvelope.W,s.designEnvelope.H],[20,7.3,22.5]);
  const t=C.deserialize(plain(C.serialize(s)));assert.equal(t.shipClass,'vehicle');assert.ok(Math.abs(t.parts[0].c[1]-y)<1e-9);assert.equal(C.computeStats(t).cls.name,'車両');assert.equal(run('toasts[0]'),'車両・箱形の車体を用意しました');
 }
 const run=title();run('titleStartNew()');const s=run('started[0]')[0];assert.equal(s.shipClass,'destroyer');assert.ok(Math.abs(s.parts[0].s[2]-262)<1e-9,'a ship starts as before');
 const craft=title();craft("Object.assign(titleState,{cls:'smallcraft',L:60,W:20,H:10});titleStartNew()");assert.equal(craft('started[0][0].armor.hull'),.01,'a small craft starts with its 10 mm, as before');
 for(const [L,mm] of [[1.5,10],[9.75,10],[20,20],[140,140]]){const v=title();v(`titleKind(true);Object.assign(titleState,{L:${L},W:3,H:3});titleStartNew()`);assert.equal(Math.round(v('started[0][0].armor.hull')*1000),mm,'a vehicle starts with a thousandth of its length, 10 mm at least: '+L+' m');}
});
// 2026-12-23 #199 (user「車両作成では甲板は基本なしで」)
test('a vehicle starts without decks unless its designer picks them; a ship starts with them as before',()=>{
 const picked=html=>html.match(/<option value="(\w+)" selected>/)[1];
 for(const [k,want] of [[null,'parts'],['decks','decks']]){const run=title();run('titleKind(true)');assert.equal(picked(run('titleNewHTML()')),'parts');assert.match(run('titleNewHTML()'),/車両は基本、甲板なし（区画化しない）で組みます。/);if(k)run(`titleState.zoning='${k}'`);run('titleStartNew()');const s=run('started[0]')[0];assert.equal(C.shipZoning(s),want);assert.equal(C.shipZoning(C.deserialize(plain(C.serialize(s)))),want,'the save keeps it');}
 const run=title();assert.equal(picked(run('titleNewHTML()')),'decks');assert.doesNotMatch(run('titleNewHTML()'),/車両は基本/);run('titleKind(true);titleKind(false);titleStartNew()');assert.equal(C.shipZoning(run('started[0]')[0]),'decks');
});
test('a tap puts a joint half into a face and a wheel across the vehicle, whatever shape the last structure had',()=>{
 const cx=vm.createContext({console,C}),run=code=>vm.runInContext(code,cx);
 run(`let ship=null;const isAeroKind=k=>k==='wing'||k==='solarPanel',st={part:'wheel',structForm:'wedge',structSize:[9,5,3],structAngles:[5,5,0,0],structTaper:.4,structYaw:30,structPitch:10,structRoll:5,structOffsetX:1,structOffsetZ:1,surfaceMode:'horizontal'};`);
 run(section('function newShapeSize(','\n'));const size=k=>plain(run(`st.part='${k}';newShapeSize()`));
 assert.deepEqual(size('wheel'),plain(C.ROUND_PARTS.wheel.defaultSize));run("st.part='actuator';newShapeSize()[0]=3;newShapeSize()[1]=3");assert.deepEqual(size('wheel'),plain(C.ROUND_PARTS.wheel.defaultSize),'each keeps its own size');assert.deepEqual(size('struct'),[9,5,3],'and the structure its own');
 const body=section('function unalignedPartPreview(','function notchBox(');assert.match(body,/C\.isRoundPart\?\.\(part\)/,'the ghost and the placing take the same way');
 for(const k of ['actuator','wheel']){const p=C.alignStructure(C.normalizeRoundPart({id:-1,k,c:[0,0,0],s:[2,2,.8],taper:.4,form:'wedge',yaw:30,angles:[5,5,0,0]}),{p:[3,2,1.5],n:[0,0,1],kind:'part'},'surface');assert.equal(p.form,'cylinder');assert.equal(p.taper||0,0);assert.deepEqual(plain(p.surfaceNormal),[0,0,1]);assert.ok(p.c[2]>=1.5&&p.c[2]<=1.5+.4,k+' '+p.c);}
});
test('every new line of the vehicle screens has its English',()=>{
 const run=title();run('titleKind(true)');for(const body of ['raised','full']){run(`titleOther.body='${body}'`);for(const v of run('titleNewHTML()').split(/<[^>]*>/))if(v.trim())assert.doesNotMatch(en(v),JA,v);}
 for(const k of ['actuator','wheel','traverse'/* 2026-12-24 the gun mount (user「もしくは砲旋回用のパーツを作って」) */]){assert.doesNotMatch(en(C.PARTS[k].name),JA);assert.doesNotMatch(en(C.PARTS[k].desc||C.PARTS[k].note||''),JA);assert.doesNotMatch(en(C.PARTS[k].name+'の大きさ'),JA);}
 const s=C.newShip({...C.HULLS.block,L:6,W:3,H:2},'V','vehicle');C.ensurePrimaryHull(s,{newDesign:true});s.parts.push({id:s.nextId++,k:'wheel',c:[3,1,1.7],s:[1,1,.4],form:'cylinder',taper:0,surfaceNormal:[0,0,1]});const S=C.computeStats(s);assert.equal(S.cls.roleText,'装輪');assert.doesNotMatch(en(S.cls.roleText),JA);
 for(const w of ['ウォーカー','ウォーカー・装輪','リパルサー','車両・箱形の車体を用意しました','ノズルがないため公試には出られません。車輪・脚での走行はまだ計算しません。','ノズルがないため公試を行えません（車輪・脚での走行はまだ計算しません）','加速度が 0 G の設計は航空隊に入れられません','加速度が 0 G の設計は航空隊に入れられません。車輪・脚の車両は地上部隊の重装備に読み込んでください'])assert.doesNotMatch(en(w),JA,w);
 for(const w of app.match(/<p class=\\?"note\\?">タップした面に[^<]*(?:関節|車輪)[^<]*/g))assert.doesNotMatch(en(w.replace(/^<[^>]*>/,'')),JA,w);
});
test('an automatic fleet leaves out a vehicle that cannot move, and no ship',()=>{
 const run=vm.createContext({});vm.runInContext(section('const voyMoves =','\n')+';this.f=voyMoves',run);
 for(const [d,want] of [[{vehicle:true,p:{accel:0}},false],[{vehicle:true,p:{accel:.2}},true],[{p:{accel:0}},true],[{p:{accel:0,cls:{station:true}}},false],[{p:{accel:1,cls:{station:true}}},true]/* 2026-12-27 a station that stays where it is */,[{p:{accel:9}},true],[{},true]])assert.equal(run.f(d),want,JSON.stringify(d));
 assert.equal(app.split('voyPool().filter(voyMoves)').length,3,'both pickers use it');assert.match(app,/shipClass === 'vehicle' \? \{vehicle: true\}/);
 /* 2026-12-30 (docs/battle-prep-2026-12-30.md) the design's own load and the 編成 menu's squadrons: the editor inside the battle's preparation is gone */assert.equal((app.match(/craft\?\.speed ?=== ?0/g)||[]).length,2,'a squadron refuses what has no speed at all, not what rounds to 0 G');
});
