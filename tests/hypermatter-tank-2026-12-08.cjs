'use strict';
/* 2026-12-08 #90 (user「ハイパーマター貯蔵庫も反応炉と同じカプセル型に。電力を使い圧縮する機能を有する。圧縮すると熱が発生する。ローソン条件を満たすと
   反応炉になってしまう」; asked: 「設計で固定」, 「保持に常時使う」, 「上限として止める」, 「体積を保つ」, and 「切り取りは無し」→「現状艦の外板で切り抜かれるが、
   切り抜きの機能を行わずにエラーになる形」): the hypermatter tank is a capsule, a saved cylinder or box becomes the capsule of its volume, its
   compression (fixed in the design) multiplies what it holds and draws holding power that is heat at the tank, the compression stops short
   of the Lawson criterion, and the hull does not clip a tank: one that stands out of the ship is an error and holds nothing. */
const path=require('node:path'),assert=require('node:assert/strict'),{test}=require('node:test');
const root=path.resolve(process.env.KS_TEST_ROOT||path.join(__dirname,'..')),{C}=require(path.join(root,'scripts/update-ship-examples.cjs')).loadRuntime(root);
const near=(a,b,tol,msg)=>assert.ok(Math.abs(a-b)<=tol,`${msg||''} ${a} vs ${b}`);
const T=C.HYPERMATTER_TANK;
// A box hull 300 long, 120 wide, 80 high (as tests/control-zone-parts-2026-12-07.cjs), a reactor and the parts given.
const legacy=parts=>{const s=C.newShip({L:300,W:120,H:80,sec:'rect',plan:'rect'},'Tank');s.parts=[{k:'gen',c:[40,40,30],d:20},...parts].map((p,i)=>({id:i+1,...p}));s.nextId=s.parts.length+1;return s;};
const tank=(extra={})=>({k:'fuel',c:[150,40,0],d:10,length:30,dir:[1,0,0],capsule:true,...extra});
const json=o=>JSON.parse(JSON.stringify(o)),blank=()=>json(C.serialize(C.newShip({L:300,W:120,H:80,sec:'rect',plan:'rect'},'Tank'))),load=raw=>C.deserialize(raw),saved=parts=>{const o={...blank(),parts,nextId:parts.length+1};delete o.tankModel/* a design saved before #90 */;return o;};

/* 2026-12-09 #98 expectations changed (user「対消滅と考えるとどこまで増やせるか」「艦の排熱コストが事実上の上限となるのでは」, docs/hypermatter-compression-2026-12-09.md):
   the Lawson ceiling is gone (kMax === 3.9, tankLawsonK, tankLawsonShare and the ceiling's formula are no longer asserted, the functions no longer exist);
   the ceiling now comes from the best reactor grade's output density, and the holding power at k = 2 and 3.9 is the same to the bit. */
test('the ceiling is where a tank\'s holding heat equals a reactor of its volume; holding power goes as k^(5/3) − 1',()=>{
 assert.equal(C.tankLawsonK,undefined);assert.equal(C.tankLawsonShare,undefined);assert.equal(T.lawsonBase,undefined);assert.equal(T.margin,undefined);
 const best=Math.max(...Object.values(C.REACTOR_GRADES).map(g=>g.densityWm3));assert.equal(best,1.22e18);
 assert.equal(T.kMax,Math.floor(Math.pow(best/T.holdWPerM3+1,3/5)*100)/100,'the ceiling from the reactor output density');assert.equal(T.kMax,220.92);
 near(C.tankHoldWPerM3(T.kMax)/best,1,1e-4,'at the ceiling a cubic metre of tank gives off a cubic metre of reactor (cut to two decimals: just under)');assert.ok(C.tankHoldWPerM3(T.kMax)<=best);
 /* the coefficient and the holding power, to the bit, as before the change (values read from main 190e371b by /tmp/ks-verify/20261209-hmcomp/chk.cjs) */
 const bits=x=>{const b=Buffer.alloc(8);b.writeDoubleBE(x);return b.toString('hex');};
 assert.equal(T.holdCalibrationK,3.9);assert.equal(bits(T.holdWPerM3),'42e12e6c8dfc42a3');assert.equal(bits(C.tankHoldWPerM3(2)),'42f2aed9d688540d');assert.equal(bits(C.tankHoldWPerM3(3.9)),'43129ae40ca44139');
 assert.equal(C.tankHoldWPerM3(1),0,'uncompressed: no holding power');near(C.tankHoldWPerM3(2),T.holdWPerM3*(Math.pow(2,5/3)-1),1e-9*T.holdWPerM3,'k = 2');
 /* physics review 2026-12-08: at the ceiling, holding for the 7-day cruise spends a tenth of what the tank holds (was 1e17 W/m³, which emptied a tank in 2.5 h) */
 assert.equal(T.holdHours,168,'a week under way')/* 2026-12-08 (#92) expectation changed: this read C.WAKE_RESISTANCE.cruiseHours, the design screen's 7-day cruise, which the user replaced by the one-hour full-power warning; the tank's holding rule keeps its 168 h (its figures do not change) */;near(C.tankHoldWPerM3(T.holdCalibrationK)*T.holdHours*3600,.1*T.holdCalibrationK*C.FUEL_MODEL.energyDensityJPerM3,1e-9*T.holdCalibrationK*C.FUEL_MODEL.energyDensityJPerM3,'a tenth at the calibration point (3.9, the ceiling until 2026-12-09)');
 for(const k of [1.01,1.5,2,3,T.holdCalibrationK,100])assert.ok(C.tankHoldWPerM3(k)*T.holdHours*3600<(k-1)*C.FUEL_MODEL.energyDensityJPerM3,'compression stores more than a cruise of holding costs at k '+k)/* 2026-12-09 #98: this holds up to k ≈ 103.2 (104.7 by the approximation k^(2/3) = J / (h t)); it is no longer asserted at the ceiling, where a week of holding costs more than the tank holds */;assert.ok(C.tankHoldWPerM3(110)*T.holdHours*3600>109*C.FUEL_MODEL.energyDensityJPerM3,'and not at 110');
 assert.equal(C.tankCompression({k:'fuel',compress:9}),9,'under the new ceiling: kept')/* 2026-12-09 #98: was held to 3.9 */;assert.equal(C.tankCompression({k:'fuel',compress:500}),T.kMax,'held to the ceiling');assert.equal(C.tankCompression({k:'fuel',compress:.5}),1);assert.equal(C.tankCompression({k:'gen',compress:2}),1,'only a tank');
 assert.equal(JSON.stringify(C.placementCapability({k:'fuel',c:[0,0,0],d:10}).allowedModes),'["direct"]','placed whole: no clip, no packing');
});

test('a saved cylinder becomes the capsule of its volume, once',()=>{
 for(const [raw,L] of [[{d:18,length:54,dir:[0,1,0]},54],[{d:10},20]]){
  const q=C.tankCapsuleOf({id:1,k:'fuel',c:[0,0,0],...raw}),V=Math.PI*raw.d*raw.d/4*L;
  assert.equal(q.d,raw.d,'diameter kept');near(q.length,L+raw.d/3,1e-9,'d/3 longer');assert.equal(JSON.stringify(q.dir),JSON.stringify(raw.dir||[1,0,0]),'axis kept');assert.equal(q.capsule,true);near(C.partVolume(q),V,1e-9*V,'volume kept');
 }
 const flat=C.tankCapsuleOf({id:1,k:'fuel',c:[0,0,0],d:12,length:4});near(C.partVolume(flat),Math.PI*36*4,1e-9*Math.PI*36*4,'a short cylinder: the sphere of its volume');assert.equal(flat.length,undefined);
 const s=load(saved([{id:1,k:'fuel',c:[150,40,0],d:10,length:30,dir:[1,0,0]}]));
 const p=s.parts[0];near(p.length,30+10/3,1e-9,'loaded');assert.equal(s.consolidatedParts?.hypermatterTank,1,'the load note counts it');
 const again=load(json(C.serialize(s)));near(again.parts[0].length,30+10/3,1e-9,'saved and loaded again: not converted twice');assert.equal(again.consolidatedParts?.hypermatterTank,undefined);
 const state=JSON.parse(C.publicJSON(s));assert.equal(state.parts[0].capsule,true,'the state the Worker reads says capsule');assert.equal(C.migrateHypermatterTanks(state),state,'so its conversion leaves it');
});

test('a saved box tank becomes a capsule of its volume along its longest side, no longer than that side',()=>{
 for(const room of [[40,20,10],[117.5,63.4,5.48],[20,20,20]]){
  const raw={id:1,k:'fuel',c:[0,0,0],d:20,room,corner:0},q=C.tankCapsuleOf(raw),V=room[0]*room[1]*room[2];
  near(C.partVolume(q),V,1e-6*V,room.join('x')+': volume');assert.equal(q.room,undefined);assert.ok(!(q.length>Math.max(...room)*(1+1e-9)),'no longer than its longest side');
  if(q.length)assert.ok(Math.abs(C.dot(q.dir,[1,0,0]))>.999,'along the box\'s length');
 }
 assert.equal(C.tankCapsuleOf({id:1,k:'fuel',c:[0,0,0],d:20,room:[20,20,20]}).length,undefined,'a cube: the sphere of its volume');
});

test('compression multiplies what a tank holds and its mass, and draws holding power that is heat at the tank',()=>{
 const a=legacy([tank()]),b=legacy([tank({compress:2.5})]),A=C.computeStats(a),B=C.computeStats(b),V=C.partVolume(a.parts[1]);
 near(A.fuelVolume,V,1e-9*V,'uncompressed');near(B.fuelVolume,2.5*V,1e-9*V,'2.5 times');near(B.fuelTankVolume,V,1e-9*V,'the tank itself');
 near(B.fuel.capacityJ/A.fuel.capacityJ,2.5,1e-9,'energy');
 const extra=V*(C.PARTS.fuel.dens-.25)*1.5;near(B.tankContentT-A.tankContentT,extra,1e-9*extra,'the extra hypermatter (the shell does not change)');
 /* 2026-12-21 #169 (expectation changed; user「燃料に合わせて外殻の重量なども見直して」, answer 圧力に比例): the shell grows with the pressure, .25 t/m³ × k^(5/3) *//* 2026-12-23 #187 (expectation changed; user「燃料タンクの密度により外装の重量が変わるように」): and the hull that carries the heavier tank gains EXTERIOR_TANK_SHARE of it */near(B.mass-A.mass,(1+C.EXTERIOR_TANK_SHARE)*(extra+V*.25*(Math.pow(2.5,5/3)-1)),5e-3*extra,'in the ship\'s mass (with what the heavier ship carries for its mass, the repulsorlift)');
 const W=V*T.holdWPerM3*(Math.pow(2.5,5/3)-1);assert.equal(A.draw.tankHold,0);near(B.draw.tankHold,W,1e-9*W,'holding power');near(B.draw.hotel-A.draw.hotel-(B.repulsorlift.power-A.repulsorlift.power)-(B.draw.attitude-A.draw.attitude)/* 2026-12-10 #103 (expectation changed): the built-in attitude control follows the mass too (5e14 W a tonne) */,W,1e-6*W,'in the fixed load (beside the repulsorlift and the built-in attitude control, whose power follows the mass)');
 const net=C.heatNetwork(b,B),src=net.src.find(s=>s.id==='p'+b.parts[1].id);assert.ok(src&&src.k==='hotel','a heat source at the tank');near(src.w,W,1e-9*W,'its power');
});

test('compression is saved, and a saved one beyond the ceiling loads at the ceiling with a note',()=>{
 const s=load(saved([{id:1,...tank({compress:2.25})}]));assert.equal(s.parts[0].compress,2.25);
 assert.equal(load(json(C.serialize(s))).parts[0].compress,2.25,'round trip');
 /* 2026-12-09 #98 expectation changed: 4.5 was beyond the Lawson ceiling and loaded as 3.9; it is under the new ceiling and stays; 500 is beyond it */
 const kept=load(saved([{id:1,...tank({compress:4.5})}]));assert.equal(kept.parts[0].compress,4.5);assert.equal(kept.consolidatedParts?.tankCompression,undefined);assert.equal(load(saved([{id:1,...tank({compress:3.9})}])).parts[0].compress,3.9,'a value saved at the old ceiling');
 const over=load(saved([{id:1,...tank({compress:500})}]));assert.equal(over.parts[0].compress,T.kMax);assert.equal(over.consolidatedParts?.tankCompression,1);
 assert.equal(load(saved([{id:1,...tank({compress:1})}])).parts[0].compress,undefined,'1 is not written');
});

test('the hull does not clip a tank: one standing out is an error and holds nothing',()=>{
 const inside=legacy([tank()]),I=C.computeStats(inside);assert.equal(inside.parts[1]._interiorPlacementError,undefined);assert.ok(I.fuelVolume>0);assert.ok(!I.warnings.some(w=>w.code==='tank-outside'));
 const out=legacy([tank({c:[150,40,55],d:20,length:60})]),O=C.computeStats(out),p=out.parts[1];
 assert.equal(p._interiorPlacementError?.code,'tank-outside');assert.equal(O.info[p.id].overlap,true,'does not work');assert.equal(O.fuelVolume,0,'holds nothing');
 const w=O.warnings.find(w=>w.code==='tank-outside');assert.ok(w&&w.lv==='bad','an error');
 near(C.partVolume(p),Math.PI*100*40+4/3*Math.PI*1000,1e-6*C.partVolume(p),'its whole body: not cut');
 // physics review 2026-12-08: a tank out of service is still full and compressed — it weighs what it holds and draws its holding power,
 // heat at the tank; only its fuel is out of reach
 const k=legacy([tank({c:[150,40,55],d:20,length:60,compress:2})]),K=C.computeStats(k),q=k.parts[1],V=C.partVolume(q),W=V*C.tankHoldWPerM3(2);
 assert.equal(K.info[q.id].overlap,true);assert.equal(K.fuelVolume,0);near(K.draw.tankHold,W,1e-9*W,'holding power drawn');
 near(K.tankContentT-O.tankContentT,V*(C.PARTS.fuel.dens-.25),1e-6*V,'it weighs its compressed contents');
 const src=C.heatNetwork(k,K).src.find(s=>s.id==='p'+q.id);assert.ok(src,'its heat at the tank');near(src.w,W,1e-9*W);
});
test('a tapered box tank is converted along the sides its axis is chosen by (physics review 2026-12-08)',()=>{
 const box={id:1,k:'fuel',c:[0,0,0],d:8,room:[10,30,8],aftWidth:.2,foreWidth:.2};
 const cap=C.reactorRoomCapsule({...box,k:'gen'}),q=C.tankCapsuleOf(box);
 assert.equal(JSON.stringify(q.dir),JSON.stringify(cap.dir),'the inscribed capsule\'s axis');assert.ok(q.length<=10+1e-9,'no longer than the tapered box\'s longest side ('+q.length+')');
});

test('a saved placement that clipped or packed a tank is kept as a direct placement',()=>{
 const q=C.migrateHypermatterTanks({parts:[{id:1,k:'fuel',c:[0,0,0],d:10,length:20,placement:{modelVersion:C.PLACEMENT_MODEL_VERSION,mode:'clip',requestedGeometry:{k:'fuel',c:[0,0,0],d:10,length:20}}}]}).parts[0];
 assert.equal(q.placement.mode,'direct');near(q.placement.requestedGeometry.length,20+10/3,1e-9,'the record converted too');
});

test('the new wording has English',()=>{
 const g={};require('node:vm').runInNewContext(require('node:fs').readFileSync(path.join(root,'js/lang-en.js'),'utf8'),{window:g,globalThis:g});const E=g.KS_EN,has=k=>Object.hasOwn(E.messages||{},k)||Object.hasOwn(E.terms||{},k);
 for(const k of ['圧縮率','船体で切り取らない','貯蔵庫の圧縮保持電力','上限を超える圧縮率→上限の圧縮率'/* 2026-12-09 #98 reworded */,C.PARTS.fuel.desc,'船体・構造物からはみ出しています。ハイパーマター貯蔵庫は切り取られません。船内に収まる位置・大きさにしてください'])assert.ok(has(k),k);
});

// Regression review 2026-12-08: a tank placed in the editor has no capsule mark until it is serialized, and the editor's history (snap,
// JSON of the design without serialize) and its clipboard write it as it is. The design and the clipboard say they are under the capsule
// model (tankModel), so an undo, a redo or a paste leaves a new tank's shape and volume alone; a design or clipboard without it is converted.
test('a tank placed in the editor keeps its shape through the history and the clipboard',()=>{
 assert.equal(C.newShip({L:300,W:120,H:80},'New').tankModel,T.version,'a new design is under the capsule model');
 const s=load(blank())/* the editor's design, as loaded */;assert.equal(s.tankModel,T.version);
 s.parts.push({id:s.nextId,k:'gen',c:[40,40,30],d:20},{id:s.nextId+1,k:'fuel',c:[150,40,0],d:10},{id:s.nextId+2,k:'fuel',c:[150,40,20],d:8,length:20,dir:[1,0,0],compress:2});s.nextId+=3/* placed in the editor: no capsule mark */;
 const tanks=o=>o.parts.filter(p=>p.k==='fuel'),before=tanks(s).map(p=>C.partVolume(p));
 // as the editor's snap(): the design itself, underscore fields left out, read back with deserialize (restore)
 const history=JSON.parse(JSON.stringify({...s,format:'starship-yard',v:3},(k,v)=>k.startsWith('_')?undefined:v));assert.equal(tanks(history)[0].capsule,undefined,'precondition: no mark in memory');
 const r=C.deserialize(history);assert.equal(r.consolidatedParts,undefined,'nothing converted');
 assert.equal(tanks(r)[0].length,undefined,'the sphere stays a sphere');near(tanks(r)[1].length,20,1e-12,'the capsule keeps its length');assert.equal(tanks(r)[1].compress,2);
 tanks(r).forEach((p,i)=>near(C.partVolume(p),before[i],1e-9*before[i],'volume #'+p.id));assert.equal(r.tankModel,T.version);
 // and again (a redo of the redo): no creeping
 const r2=C.deserialize(JSON.parse(JSON.stringify({...r,format:'starship-yard',v:3},(k,v)=>k.startsWith('_')?undefined:v)));near(tanks(r2)[1].length,20,1e-12,'twice');
 // as the clipboard: this version writes tankModel; an older clipboard has none and its round tank is the old cylinder
 const clip=JSON.parse(JSON.stringify({parts:tanks(s)}));
 const pasted=C.migrateHypermatterTanks({...clip,tankModel:T.version});assert.equal(pasted._consolidated,undefined);assert.equal(pasted.parts[0].length,undefined);
 const old=C.migrateHypermatterTanks(clip);assert.equal(old._consolidated.hypermatterTank,2,'an older clipboard is converted');
 // a box tank is never a current tank: converted even under the model
 assert.equal(C.migrateHypermatterTanks({parts:[{id:4,k:'fuel',c:[0,0,0],d:4,room:[4,4,4]}],tankModel:T.version})._consolidated.hypermatterTank,1);
 // the saved design says so too
 assert.equal(json(C.serialize(s)).tankModel,T.version);assert.equal(JSON.parse(C.publicJSON(s)).tankModel,T.version);
});
// Regression re-review 2026-12-08: a part registered in the user's library (assemblyCapture → normalizeAssemblyTemplate, read again on
// every use) keeps a newly placed tank's shape; one registered before #90 (no tankModel) has its cylinder converted.
test('a registered user part keeps a new tank\'s shape; an older one has its cylinder converted',()=>{
 const s=load(blank());const id=s.nextId++;s.parts.push({id,k:'fuel',c:[150,40,0],d:8}/* placed in the editor: no mark */);
 const cap=C.assemblyCapture(s,{parts:[id]},{name:'Tank'});assert.ok(!cap.error,cap.error);assert.equal(cap.template.tankModel,T.version);
 const t=C.normalizeAssemblyTemplate(json(cap.template)),q=t.parts.find(p=>p.k==='fuel');assert.equal(q.length,undefined,'a sphere stays a sphere');near(q.d,8,1e-12);
 const again=C.normalizeAssemblyTemplate(json(t));assert.equal(again.parts.find(p=>p.k==='fuel').length,undefined,'read again');
 const old=json(cap.template);delete old.tankModel;for(const p of old.parts)delete p.capsule;
 const o=C.normalizeAssemblyTemplate(old).parts.find(p=>p.k==='fuel');near(o.length,16+8/3,1e-9,'an older part\'s tank was the cylinder of its diameter, twice as long');
});
// Save-format check 2026-12-08: a file already under the capsule model whose tank still names a cutting placement mode (hand-edited, or
// saved again by a page of the older version) loads, with the mode read as direct; it was refused before.
test('a marked capsule tank that still names a cutting placement mode loads as a direct placement',()=>{
 const raw=json(C.serialize(load(require('./helpers/user-dreadnought.cjs').raw())));assert.equal(raw.tankModel,T.version);
 for(const mode of ['clip','preserve-volume']){
  /* 2026-12-10 #102 (expectation changed): the tests' Dreadnought-class is the 2026-12-10 file, with one capsule tank saved as such (50.39 m across, 114.25 m long); the 2026-12-08 file had two cylinders converted to capsules 50 m × 106.7 m. The tank keeps its saved size */
  const o=json(raw),tanks=o.parts.filter(q=>q.k==='fuel');assert.ok(tanks.length>=1);const size=new Map(tanks.map(p=>[p.id,[p.d,p.length]]));for(const p of tanks){assert.equal(p.capsule,true);assert.equal(p.placement.mode,'direct');p.placement.mode=mode;}
  const s=load(o);for(const q of s.parts.filter(x=>x.k==='fuel')){assert.equal(q.placement.mode,'direct');near(q.d,size.get(q.id)[0],1e-9);near(q.length,size.get(q.id)[1],1e-9);}
  assert.equal(s.consolidatedParts?.hypermatterTank,undefined,'not counted as a converted tank');
 }
});
