// 2026-12-05/06 user「縦強度、構造維持装置、慣性制御装置は廃止で」「『廃止部品』という名前の置き換え用部品を作って。特に機能無し。読み込み時のエラーをなくす」.
// The longitudinal strength, the integrity device and the inertial device no longer exist as rules or parts to place. A saved
// part of an abolished kind, or of a kind this version does not know, loads as the stand-in 「廃止部品」: same id and place, a box
// that stays inside the old shape, no mass, price, crew or power.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),{test}=require('node:test');
const root=path.resolve(process.env.KS_TEST_ROOT||path.join(__dirname,'..')),{C}=require(path.join(root,'scripts/update-ship-examples.cjs')).loadRuntime(root);
const app=fs.readFileSync(path.join(root,'js/app.js'),'utf8'),en=fs.readFileSync(path.join(root,'js/lang-en.js'),'utf8');
const base=()=>{const s=C.newShip({L:300,W:120,H:80,sec:'rect',plan:'rect'},'Abolition fixture');s.parts=[{id:1,k:'gen',c:[200,0,0],d:20},{id:2,k:'fuel',c:[200,0,30],d:5},{id:3,k:'engineCore',c:[40,0,0],d:20}];s.nextId=4;return s;};
const saved=extra=>{const o=JSON.parse(JSON.stringify(C.serialize(base())));o.parts.push(...extra);return o;};
const near=(a,b,m)=>assert.ok(Math.abs(a-b)<=Math.max(1,Math.abs(b))*1e-9,`${m}: ${a} != ${b}`);

test('no structural limit and no inertial factor: the acceleration is the thrust\'s',()=>{
 const S=C.computeStats(base());
 assert.equal(S.aStruct,1e9);assert.equal(S.structLimited,false);assert.equal(!!S.cutSection,false);near(S.aEff,S.aThrust,'aEff');
 assert.equal(S.inertialSupport,undefined);assert.equal(S.integritySupport,undefined);
 assert.ok(!S.warnings.some(w=>/縦強度|慣性制御装置|構造維持装置/.test(w.text)),JSON.stringify(S.warnings.map(w=>w.text.slice(0,30))));
 const P=C.propulsionProfile(base(),S);near(P.inertialFactor,1,'factor');near(P.accelerationLimitMps2,P.ratedAccelMps2,'limit');
});

test('the two devices are not offered and the stand-in is not offered either',()=>{
 for(const k of ['inertial','integrity']){assert.equal(C.PARTS[k].catalogHidden,true,k);assert.equal(C.PARTS[k].retired,true,k);}
 assert.equal(C.PARTS.obsolete.name,'廃止部品');assert.equal(C.PARTS.obsolete.catalogHidden,true);assert.equal(C.PARTS.obsolete.dens,0);assert.equal(C.PARTS.obsolete.cost,0);assert.equal(C.PARTS.obsolete.crew,0);
});

test('saved devices load as stand-ins that keep id, place and box, and do nothing',()=>{
 const o=saved([{id:7,k:'inertial',c:[150,0,0],d:20,length:40,dir:[1,0,0]},{id:8,k:'integrity',c:[100,0,0],d:20,room:[30,20,16]},{id:9,k:'integrity',c:[100,0,30],d:12},{id:10,k:'inertial',c:[150,0,-30],d:10,room:[10,8,6]}]);
 const s=C.deserialize(o),by=id=>s.parts.find(p=>p.id===id);
 for(const id of [7,8,9,10]){assert.equal(by(id).k,'obsolete','#'+id);assert.deepEqual([...by(id).c],o.parts.find(p=>p.id===id).c,'#'+id+' place');}
 assert.deepEqual([...by(8).room],[30,20,16],'a room stays that box');assert.deepEqual([...by(10).room],[10,8,6]);assert.equal(by(9).room,undefined);near(C.partVolume(by(9)),12**3,'a box kind saved with its side keeps the cube');
 near(by(7).room[0],40,'cylinder length');near(by(7).room[1],20/Math.SQRT2,'inscribed side');near(by(7).room[2],20/Math.SQRT2,'inscribed side');
 assert.equal(by(7).label,'廃止部品（旧：慣性制御装置）');assert.equal(by(8).label,'廃止部品（旧：構造維持装置）');
 assert.deepEqual({...s.consolidatedParts},{inertial:2,integrity:2});
 const A=C.computeStats(C.deserialize(saved([]))),B=C.computeStats(s);
 assert.ok(B.mass<=A.mass,'the stand-ins add no mass');assert.ok(B.cost<=A.cost,'and no price');near(B.aThrust*B.mass,A.aThrust*A.mass,'thrust unchanged');near(B.power,A.power,'power unchanged');
 assert.ok(!B.warnings.some(w=>/廃止部品/.test(w.text)),'no warning names a stand-in: '+JSON.stringify(B.warnings.filter(w=>/廃止部品/.test(w.text)).map(w=>w.text)));
 const out=JSON.parse(JSON.stringify(C.serialize(s)));assert.deepEqual(out.parts.filter(p=>[7,8,9,10].includes(p.id)).map(p=>p.k),['obsolete','obsolete','obsolete','obsolete'],'the saved file names the stand-in');assert.equal('_consolidated' in out||'consolidatedParts' in out,false,'the load record is not saved');
 const again=C.deserialize(out);assert.deepEqual(again.parts.map(p=>p.id+p.k),s.parts.map(p=>p.id+p.k),'a second load changes nothing');assert.equal(again.consolidatedParts,undefined,'and reports nothing');
});

test('a part of a kind this version does not know loads as a stand-in instead of vanishing',()=>{
 const o=saved([{id:7,k:'futureDevice',c:[150,0,0],d:10},{id:8,k:'futureRoom',c:[100,0,0],d:20,room:[30,20,16],label:'my room'}]);
 const s=C.deserialize(o),by=id=>s.parts.find(p=>p.id===id);
 assert.equal(by(7).k,'obsolete');assert.equal(by(8).k,'obsolete');assert.equal(by(8).label,'my room','a given name stays');assert.equal(by(7).label,'廃止部品');
 assert.deepEqual([...by(8).room],[30,20,16]);assert.equal(s.consolidatedParts.unknown,2);
 C.computeStats(s);
 // kinds with their own load rule keep it
 const t=C.deserialize(saved([{id:7,k:'scanner',c:[150,0,0],d:10},{id:8,k:'crew',c:[100,0,0],d:10}]));assert.equal(t.parts.some(p=>p.id===7||p.id===8),false,'scanner and the v19 rooms are still taken out');
});

test('a stand-in keeps the placement record its part was saved with (no load refusal)',()=>{
 const g={id:8,k:'integrity',c:[100,0,0],d:20,room:[30,20,16]};
 for(const mode of ['clip','preserve-volume']){const o=saved([{...g,placement:{modelVersion:C.PLACEMENT_MODEL_VERSION,space:'interior',mode,hostId:null,requestedGeometry:{...g}}}]);
  let s;assert.doesNotThrow(()=>{s=C.deserialize(o);},mode);assert.equal(s.parts.find(p=>p.id===8).k,'obsolete');}
 assert.deepEqual([...C.PARTS.obsolete.placement.allowedModes],['clip','preserve-volume','direct']);
});

test('the screens no longer show the strength row, the two support rows or the tutorial step',()=>{
 for(const t of ['<span>縦強度</span>','慣性制御 対応質量','構造維持 対応質量',"title:'慣性制御と構造維持'","k:'inertial'","k:'integrity'"])assert.equal(app.includes(t),false,t);
 assert.match(app,/inertial: '慣性制御装置→廃止部品', integrity: '構造維持装置→廃止部品', unknown: 'この版にない部品→廃止部品'/);
 for(const k of ['廃止部品','慣性制御装置→廃止部品','構造維持装置→廃止部品','この版にない部品→廃止部品','推力の上限'])assert.ok(en.includes(JSON.stringify(k)+': '),k);
});

test('the Worker converts a state the same way as the editor\'s load; a part with no kind is left to the loader',()=>{
 const engine=fs.readFileSync(path.join(root,'js/engine.js'),'utf8');assert.match(engine,/C\.migrateUnknownParts \? C\.migrateUnknownParts\(mid\) : mid/);
 const o=saved([{id:7,k:'futureDevice',c:[150,0,0],d:10},{id:8,k:'inertial',c:[100,0,0],d:10,length:20,dir:[1,0,0]}]);
 const w=C.migrateUnknownParts(C.migrateConsolidatedParts(C.migrateRetiredRepulsorlift(o))),e=C.deserialize(o);
 assert.deepEqual(w.parts.map(p=>p.id+':'+p.k),e.parts.map(p=>p.id+':'+p.k),'same ids and kinds');
 const broken=saved([{id:7,k:5,c:[0,0,0],d:1},null,3]);/* a null entry stopped the load on main (「Cannot read properties of null」); it is dropped now */let s;assert.doesNotThrow(()=>{s=C.deserialize(broken);});assert.equal(s.parts.some(p=>p.id===7),false,'a part whose kind is not a string is dropped as before');
});

test('the old external radiator box loads as a stand-in (user: it may change)',()=>{
 const s=C.deserialize(saved([{id:7,k:'hdisx',c:[150,0,0],d:1,room:[2,3,.064],label:'saved panel'}])),p=s.parts.find(p=>p.id===7);
 assert.equal(p.k,'obsolete');assert.deepEqual([...p.room],[2,3,.064]);assert.equal(p.label,'saved panel');
});

// Physics review 2026-12-06: a room is [fore-aft x, width z, height y]; a cylinder standing up or lying across must keep
// its length on its own axis, and the turn values a cylinder ignored must not turn the box out of the old shape.
test('a cylinder standing up or lying across keeps its length on that axis and stays inside the old shape',()=>{
 const o=saved([{id:7,k:'inertial',c:[150,0,0],d:20,length:30,dir:[0,1,0],yaw:.7,roll:.3},{id:8,k:'inertial',c:[110,0,0],d:20,length:30,dir:[0,0,1]},{id:9,k:'inertial',c:[70,0,0],d:20}]);
 const s=C.deserialize(o),by=id=>s.parts.find(p=>p.id===id),side=20/Math.SQRT2;
 assert.deepEqual(Array.from(by(7).room,v=>+v.toFixed(6)),[+side.toFixed(6),+side.toFixed(6),30],'up: length is the height');
 assert.deepEqual(Array.from(by(8).room,v=>+v.toFixed(6)),[+side.toFixed(6),30,+side.toFixed(6)],'across: length is the width');
 near(by(9).room[0],30,'default length is 1.5 diameters, as the cylinder had');
 for(const key of ['yaw','roll','pitch','surfaceNormal'])assert.equal(by(7)[key],undefined,key);
 for(const [id,ax] of [[7,1],[8,2]]){const T=C.structTriangles(C.roomShape(by(id))),c=o.parts.find(p=>p.id===id).c;
  for(let i=0;i<T.length;i+=3){const q=[T[i]-c[0],T[i+1]-c[1],T[i+2]-c[2]],along=Math.abs(q[ax]),radial=Math.hypot(...q.filter((_,a)=>a!==ax));assert.ok(along<=15+1e-3&&radial<=10+1e-3,`#${id} corner ${q.map(v=>v.toFixed(2))}`);}}
});

test('a stand-in is not a module of the battle: nothing to hit, no mass taken from the structure',()=>{
 const s=C.deserialize(saved([{id:7,k:'inertial',c:[150,0,0],d:20,length:40,dir:[1,0,0]},{id:8,k:'integrity',c:[100,0,0],d:20,room:[30,20,16]}])),S=C.computeStats(s),M=C.fleetModules(s,S);
 assert.ok(M.length>0);assert.ok(!M.some(m=>/廃止部品/.test(m.name||'')),JSON.stringify(M.map(m=>m.name)));
});

// Physics review 2026-12-06: the check must be made on a design that really thrusts (0 === 0 proves nothing).
test('a design with a working engine accelerates by its thrust alone, in the design figures and in the propulsion profile',()=>{
 const {soloTrialDesign}=require('./helpers/solo-trial-design.cjs'),s=C.deserialize(JSON.parse(JSON.stringify(C.serialize(soloTrialDesign(C)))));C.syncCompartments(s);
 const S=C.computeStats(s),P=C.propulsionProfile(s,S);assert.ok(S.aThrust>100,'thrusting: '+S.aThrust);near(S.aEff,S.aThrust,'aEff');assert.equal(S.structLimited,false);
 near(P.inertialFactor,1,'factor');assert.equal(P.structuralAccelerationLimitMps2,1e9);near(P.accelerationLimitMps2,P.ratedAccelMps2,'limit');assert.ok(P.ratedAccelMps2>100);
 // (the profile's rated thrust is the engines' rating; the design figure is what the plant can feed: 4,555 against 1,657 m/s² here, the same on main before this change)
});

// Save-format review 2026-12-06.
test('a part of an unknown kind never stops the load, whatever else it holds',()=>{
 const bad=[{id:7,k:'struct2',c:[150,40,0],s:[20,20,10],form:'box',placement:{modelVersion:1,space:'exterior',mode:'surface',hostId:'hull',requestedGeometry:{id:7,k:'struct2',c:[150,40,0],s:[20,20,10],form:'box'}}},
  {id:8,k:'futureA',c:[100,40,0],d:10,placement:'x'},{id:9,k:'futureB',c:[90,40,0],d:10,placement:{modelVersion:2,mode:'direct'}},{id:10,k:'futureC',c:[80,40,0],d:10,loft:'bad',outline:[[0,0]],length:-5,dir:[2,0,0]},
  {id:'11',k:'futureD',c:[70,40,0],d:10},{k:'futureE',c:[60,40,0],d:10},{id:12,k:'futureF',c:[50,40,0],d:10},{id:12,k:'futureG',c:[40,40,0],d:10}];
 const s=C.deserialize(saved(bad)),ids=s.parts.filter(p=>p.k==='obsolete').map(p=>p.id).sort((a,b)=>a-b);
 assert.equal(ids.join(),'7,8,9,10','the four with a usable id stay as stand-ins; a text id, no id and a shared id are dropped as before');
 assert.equal(s.consolidatedParts.unknown,4);assert.equal(s.consolidatedParts.unknownDropped,4);
 for(const p of s.parts.filter(p=>p.k==='obsolete'))for(const key of ['s','form','loft','outline','length','dir'])assert.equal(p[key],undefined,`#${p.id} ${key}`);
 const S=C.computeStats(s);assert.ok(Number.isFinite(S.mass));const again=C.deserialize(JSON.parse(JSON.stringify(C.serialize(s))));assert.equal(again.parts.filter(p=>p.k==='obsolete').length,4);assert.equal(again.consolidatedParts,undefined);
});

test('kinds named like built-in properties are stand-ins too, also beside a converted kind, and the load note takes nothing from the file',()=>{
 const o=saved([{id:7,k:'constructor',c:[150,40,0],d:10},{id:8,k:'toString',c:[130,40,0],d:10},{id:9,k:'inertial',c:[100,40,0],d:10,length:20,dir:[1,0,0]}]);o._consolidated={'<img src=x onerror=alert(1)>':1};
 const s=C.deserialize(o);assert.equal(s.parts.filter(p=>p.k==='obsolete').length,3);
 assert.deepEqual(Object.keys(s.consolidatedParts).sort(),['inertial','unknown']);assert.equal(s.consolidatedParts.inertial,1);assert.equal(s.consolidatedParts.unknown,2);
 assert.match(app,/Object\.entries\(c\|\|\{\}\)\.filter\(\(\[k, n\]\) => Object\.hasOwn\(names, k\) && Number\.isFinite\(n\)\)/,'the note names only the kinds it knows');
 assert.match(app,/toast\(`\$\{esc\(list === 'parts' \? C\.partLabel\(it\) : C\.FITS\[it\.k\]\.name\)\} を同じ設定で設置できます`\)/,'a part name is escaped in the note');
 assert.match(app,/it\.k === C\.OBSOLETE_PART\) \{ toast\('廃止部品は新しく設置できません'\); return; \}/);assert.equal(C.OBSOLETE_PART,'obsolete');assert.ok(en.includes('"廃止部品は新しく設置できません"'));
 /* 2026-12-07 expectation changed: a5c9a12d put the reactor conversion of a pasted clipboard (migrateReactorRooms, migrated1) before this
    step, so it now reads migrated1; the step itself is unchanged. This file was not in the full-suite list then, so the failure went unseen.
    2026-12-11 expectation changed again: #187 (empty-zone box removal) put migrateRetiredZoneBoxes (migrated1z) before this step, so it now
    reads migrated1z; the step itself is unchanged. #187's full-run comparison did not catch it (found in #100 b's full run). */
 assert.match(app,/C\.migrateUnknownParts\?C\.migrateUnknownParts\(migrated1z\):migrated1z/,'a pasted unknown kind is a stand-in as well');
});
