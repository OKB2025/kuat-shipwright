// 2026-12-04 Q-12 (user「攻撃が通じるなら」; audit E-5): a bridge, sensor or fire-control part is exposed (fire can be aimed at it and strike it
// directly, ion lands on it) when fire can reach it, that is when any of it stands outside the hull by the share measured in the design (the
// module's exp, from computeStats' info). Before, by its kind: a command room inside the hull was always exposed, a sensor part never.
const fs=require('node:fs'),path=require('node:path'),zlib=require('node:zlib'),assert=require('node:assert/strict'),{test}=require('node:test');
const root=path.resolve(process.env.KS_TEST_ROOT||path.join(__dirname,'..'));
const {C}=require(path.join(root,'scripts/update-ship-examples.cjs')).loadRuntime(root);
const stored=key=>C.deserialize(JSON.parse(zlib.gunzipSync(fs.readFileSync(path.join(root,'data/examples',key,'design.json.gz')))));
function modules(key){const s=stored(key);C.syncCompartments(s);const S=C.computeStats(s);return C.fleetModules(s,S);}

test('the rule: a part of the outside kinds by its measured share; fittings stand on the hull; an older profile keeps its reading',()=>{
 const E=C.exposedMod;
 assert.equal(E({k:'sensor',exp:.5}),true,'a sensor half outside');assert.equal(E({k:'sensor',exp:0}),false,'a sensor inside');
 assert.equal(E({k:'bridge',exp:0}),false,'a command room inside the hull (exposed before)');assert.equal(E({k:'bridge',exp:.01}),true,'any of it outside');
 assert.equal(E({k:'fire',exp:.3}),true,'fire control outside (never before)');
 assert.equal(E({k:'weapon',fit:3}),true,'a gun fitting');assert.equal(E({k:'bridge',fit:4}),true,'a bridge fitting');assert.equal(E({k:'radiator',ext:1}),true,'an external dissipator');
 assert.equal(E({k:'bridge'}),true,'a profile before Q-12 (no exp): a bridge part as before');assert.equal(E({k:'sensor'}),false,'and a sensor part as before');
 assert.equal(E({k:'engine',exp:1}),false,'a kind fire is not aimed at');});

test('the examples: the ISD\'s domes and tractor beam director stand out; the CR-90\'s and MC80\'s command rooms are inside',()=>{
 const isd=modules('imperial'),dome=isd.filter(m=>m.k==='sensor'&&/ISD-72x/.test(m.name));assert.equal(dome.length,2);for(const m of dome){assert.ok(m.exp>.9,`${m.name} ${m.exp}`);assert.equal(C.exposedMod(m),true);}
 for(const key of ['cr90','mc80home']){const b=modules(key).filter(m=>m.k==='bridge'&&m.fit==null);assert.ok(b.length>0,key);for(const m of b){assert.equal(m.exp,0,`${key} ${m.name}`);assert.equal(C.exposedMod(m),false,`${key} ${m.name}: fire cannot be aimed at it`);}}
 const v=modules('venator').filter(m=>m.k==='sensor');assert.ok(v.length===2&&v.every(m=>m.exp>.5&&C.exposedMod(m)),'the Venator\'s tower sensors');});

test('ion with no part named lands on what stands outside; aimed at a kind that stands outside, only where it does',()=>{
 const mods=[{k:'bridge',name:'CIC',w:5,size:1,at:.5,y:0,z:0,exp:0,feedW:1e18},{k:'sensor',name:'dome',w:1,size:1,at:.5,y:.9,z:0,exp:.8,feedW:1e18},{k:'bridge',name:'tower',w:1,size:1,at:.9,y:.9,z:0,exp:.4,feedW:1e18},{k:'hull',name:'hull',w:1,size:1,share:1}];
 const unit=()=>({p:{len:1000,width:200,height:100,mass:1e6,modules:mods},mods:mods.map(()=>1),secLost:[],secOf:mods.map(()=>0),dead:false});
 const centre=(u)=>u.ionSt.J.indexOf(Math.max(...u.ionSt.J.filter(Number.isFinite)));
 for(const r of [.01,.3,.6,.99]){const u=unit();C.ionOverloadJ(u,1*C.ION_KT,{},{time:0,rand:()=>r,ev(){}});assert.notEqual(centre(u),0,'never centred on the command room inside');}
 for(const r of [.01,.5,.99]){const u=unit();C.ionOverloadJ(u,1*C.ION_KT,{aimKinds:{bridge:1}},{time:0,rand:()=>r,ev(){}});assert.equal(centre(u),2,'aimed at the bridge: the tower, not the room inside');}});

test('fire burns what is inside: a sensor or fire-control part mostly outside does not burn, one mostly inside does (FIRE_OUTSIDE)',()=>{
 // 2026-12-05 (physics review 2026-12-04): with Q-12 a part with any of it outside became exposed, and the fire rule ("fire works on what is
 // inside the hull") then spared it; a sensor 1 % outside would never burn. The fire now spares only a part at least half outside. combatFires is
 // not exported: the rule is checked in the source.
 const core=fs.readFileSync(path.join(root,'js/core.js'),'utf8'),body=core.slice(core.indexOf('function combatFires('),core.indexOf('function combatStatus('));
 assert.ok(/const FIRE_OUTSIDE=\.5;/.test(core),'the share');
 assert.ok(/if\(!exposedMod\(mods\[i\]\)\|\|mods\[i\]\.k==='bridge'\|\|Number\.isFinite\(mods\[i\]\.exp\)&&mods\[i\]\.exp<FIRE_OUTSIDE\)idx\.push\(i\)/.test(body),'what can burn');});
