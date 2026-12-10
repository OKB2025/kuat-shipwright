// 2026-12-04 G-5 (user「古い判定、誤った判定を全て作り直して」「シールドに限らず全て」; docs/gun-power-heat-spec-2026-11-28.md「戦闘中に艦橋やセンサーを
// 失ったときに、管制枠を減らすこと」): the number of guns a ship directs was the profile's number for the whole battle, whatever it lost. It is now
// counted again from what still stands (Core fireControlSlotsNow): none without a bridge, the fire-control rooms by the volume still working, each
// outside sensor by its own, a device while its section stands. The largest guns keep the count (the profile's order).
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),zlib=require('node:zlib'),assert=require('node:assert/strict'),{test}=require('node:test');
const root=path.resolve(process.env.KS_TEST_ROOT||path.join(__dirname,'..')),cx=vm.createContext({console:{log(){},warn(){},error(){}}});
for(const f of ['data/reference.js','data/imperial2.js','data/fleet.js','js/core.js'])vm.runInContext(fs.readFileSync(path.join(root,f),'utf8'),cx,{filename:f});
const C=vm.runInContext('Core',cx),copy=x=>JSON.parse(JSON.stringify(x)),BUILT={};
function built(key){if(BUILT[key])return BUILT[key];const s=C.deserialize(JSON.parse(zlib.gunzipSync(fs.readFileSync(path.join(root,'data/examples',key,'design.json.gz')))));C.syncCompartments(s);C.remount(s);const S=C.computeStats(s);return BUILT[key]=C.fleetProfile(S,s.name,s);}
const unit=key=>{const u=C.fleetUnit('a',key,copy(built(key)),0);u.pos=[0,0,0];u.yaw=0;return u;};
const controlled=u=>new Set(u.p.surface.mounts.filter(m=>m.controlled===true));
const same=(a,b,m)=>{assert.equal(a.size,b.size,m+': '+a.size+' vs '+b.size);for(const x of a)assert.ok(b.has(x),m);};

test('a ship that has lost nothing directs as many guns as its profile says, the same guns',()=>{
 for(const key of ['cr90','imperial']){const u=unit(key),p=u.p;assert.ok(p.fireControlSlots&&Array.isArray(p.fireControlOrder),key+': the record');
  assert.equal(C.fireControlSlotsNow(u),p.fireControlTurrets,key);same(C.fireControlDirected(u),controlled(u),key);
  for(const m of p.surface.mounts)assert.equal(C.mountDirected(u,m),m.controlled==null?null:m.controlled,key+' mount '+m.id);}
 const p=built('imperial'),S=p.fireControlSlots;assert.equal(p.fireControlTurrets,19,'the ISD: 1 + 7 + 8 + 3');
 assert.equal(S.rooms.length,2,'its two fire-control rooms');assert.equal(S.sensors.length,2,'its two ISD-72x domes');assert.deepEqual(copy(S.devices.map(d=>d[1])),[3],'its fire director (#670)');
});

test('an ISD counts again from its bridge, rooms, domes and director as they are lost',()=>{
 const u=unit('imperial'),p=u.p,S=p.fireControlSlots,idx=new Map(p.modules.map((m,i)=>[m.part,i])),bridges=p.modules.flatMap((m,i)=>m.k==='bridge'?[i]:[]);
 const [r1,r2]=S.rooms.map(r=>idx.get(r[0])),[d1,d2]=S.sensors.map(r=>idx.get(r[0]));assert.ok([r1,r2,d1,d2].every(Number.isInteger),'each is a module');assert.deepEqual([r1,r2].map(i=>p.modules[i].k),['fire','fire'],'the rooms are fire-control modules');assert.deepEqual([d1,d2].map(i=>p.modules[i].k),['sensor','sensor'],'the domes are sensor modules');
 const set=(i,v)=>{u.mods[i]=v;},reset=()=>{for(const i of [r1,r2,d1,d2,...bridges])u.mods[i]=1;u.secLost=[];};
 set(d1,0);assert.equal(C.fireControlSlotsNow(u),15,'one dome gone: 4 fewer');set(d1,.3);assert.equal(C.fireControlSlotsNow(u),16,'a dome at 0.3 directs 1');reset();
 set(r1,0);assert.equal(C.fireControlSlotsNow(u),15,'one room gone: 3 of the 7 left (26,400 m³)');set(r2,.5);assert.equal(C.fireControlSlotsNow(u),13,'and half the other: 1');reset();
 const cuts=p.sectionCuts||[.2,.4,.6,.8],at=S.devices[0][0];let sec=0;while(sec<cuts.length&&at>=cuts[sec])sec++;
 assert.ok(![r1,r2,d1,d2,...bridges].some(i=>u.secOf[i]===sec),'the director stands in a section of its own here');
 u.secLost=[sec];assert.equal(C.fireControlSlotsNow(u),16,'the director\'s section lost: 3 fewer');reset();
 set(bridges[0],0);assert.equal(C.fireControlSlotsNow(u),19,'one bridge of two still stands');for(const i of bridges)set(i,0);assert.equal(C.fireControlSlotsNow(u),0,'no bridge: no directed fire (fleetSystems)');
 assert.equal(C.fireControlDirected(u).size,0);reset();assert.equal(C.fireControlSlotsNow(u),19,'restored');same(C.fireControlDirected(u),controlled(u),'the same guns again');
});

// Physics review round 3: a module counts by its own state, as fleetSystems counts it. A lost section breaks most of its modules
// (combatSectionLost), and one that outlived the loss still works; only a device, which is structure, goes with its section.
test('a room that outlived the loss of its section still counts, as fleetSystems counts it',()=>{
 const u=unit('imperial'),p=u.p,S=p.fireControlSlots,idx=new Map(p.modules.map((m,i)=>[m.part,i])),r1=idx.get(S.rooms[0][0]),sec=u.secOf[r1];
 const cuts=p.sectionCuts||[.2,.4,.6,.8],dev=(()=>{let k=0;while(k<cuts.length&&S.devices[0][0]>=cuts[k])k++;return k;})()===sec?3:0;
 u.secLost=[sec];assert.equal(C.fireControlSlotsNow(u),19-dev,'the room still counts; only a device in that section goes ('+dev+')');
 u.mods[r1]=0;assert.equal(C.fireControlSlotsNow(u),15-dev,'broken by the loss, it no longer counts: 3 of the 7 left');
});

test('the largest guns keep the count, and a gun no longer directed fires only by eye',()=>{
 const u=unit('imperial'),p=u.p,idx=new Map(p.modules.map((m,i)=>[m.part,i])),d1=idx.get(p.fireControlSlots.sensors[0][0]),mounts=p.surface.mounts;
 u.mods[d1]=0;const D=C.fireControlDirected(u),first=p.fireControlOrder.slice(0,15).map(([i])=>mounts[i]),rest=p.fireControlOrder.slice(15).map(([i])=>mounts[i]);
 assert.equal(D.size,15);for(const m of first)assert.ok(D.has(m),'kept: '+m.id);for(const m of rest)assert.equal(C.mountDirected(u,m),false,'lost: '+m.id);
 for(let k=1;k<p.fireControlOrder.length;k++)assert.ok((mounts[p.fireControlOrder[k-1][0]].volleyTT||0)>=(mounts[p.fireControlOrder[k][0]].volleyTT||0),'largest volley first');
 const t={id:'t',p:{len:150},shieldMax:0,shield:0},gun=rest.find(m=>m.gun>0&&!m.manualFire);assert.ok(gun,'a gun that lost its direction');
 assert.equal(C.mountFireGate(u,t,gun,3000),0,'beyond eye range (2 km)');assert.equal(C.mountFireGate(u,t,gun,1500),1,'within it');
 assert.equal(C.mountFireGate(u,t,first.find(m=>m.gun>0&&!m.manualFire),3000),1,'a gun still directed');
});

// Physics review round 3: the trial's flown ship marked its guns once, when boarded, so a ship that lost its bridge fired past eye range.
// trialFireControlRefresh (js/app.js) marks them again whenever the count changes. Run here on the source itself, with the ISD as the flown ship.
test('the trial\'s flown ship marks its guns again as its count changes: past 2 km only while directed',()=>{
 const app=fs.readFileSync(path.join(root,'js/app.js'),'utf8'),cut=name=>{const i=app.indexOf('function '+name+'(');assert.ok(i>=0,name);const j=app.indexOf('\nfunction ',i+1);return app.slice(i,j);};
 const u=unit('imperial'),p=u.p,X=vm.createContext({C,u,trial:null});vm.runInContext(cut('trialFireControlState')+'\n'+cut('trialFireControlRefresh')+'\nfunction trialSystemsUnit(){return u;}',X);
 const guns=p.surface.mounts.filter(m=>m.controlled!=null),turrets=guns.map(m=>({id:m.id,k:'x',reach0:5000,reach:5000}));X.trial={p,craft:false,turrets};
 const run=()=>vm.runInContext('trialFireControlRefresh()',X),far=t=>t.reach>3000;assert.ok(guns.some(m=>m.controlled===true),'directed guns');
 run();for(const [i,t] of turrets.entries())assert.equal(far(t),guns[i].controlled===true,'boarded whole: '+t.id);
 const bridges=p.modules.flatMap((m,i)=>m.k==='bridge'?[i]:[]);for(const i of bridges)u.mods[i]=0;run();
 /* 2026-12-10 #78 expectation changed 2,000 → 1,000 m (docs/bridge-eye-range-2026-12-10.md): a ship with no bridge left sees FIRE_CONTROL.visualMinM. This test reads the removed example 'imperial' and was failing before the change (one of the known failures), so the new figure has not been run here. */
 for(const t of turrets){assert.equal(t.reach,C.FIRE_CONTROL.visualMinM,'no bridge: every gun sees out to 1 km ('+t.id+')');assert.equal(t.eyeM,C.FIRE_CONTROL.visualMinM);assert.equal(t.controlled,false);}
 for(const i of bridges)u.mods[i]=1;run();for(const [i,t] of turrets.entries()){assert.equal(far(t),guns[i].controlled===true,'restored: '+t.id);if(guns[i].controlled)assert.equal(t.eyeM,undefined);}
 assert.ok(/C\.syncPowerLossDisabled\(me\);trialFireControlRefresh\(\);/.test(app),'trialGunnery calls it each frame');
});

test('a profile made before keeps its number; every use reads the count that stands',()=>{
 const u=unit('cr90');delete u.p.fireControlSlots;delete u.p.fireControlOrder;for(const i of u.p.modules.flatMap((m,i)=>m.k==='bridge'?[i]:[]))u.mods[i]=0;
 assert.equal(C.fireControlSlotsNow(u),u.p.fireControlTurrets,'no record: the profile\'s number');assert.equal(C.fireControlDirected(u),null);
 for(const m of u.p.surface.mounts)if(m.controlled!=null)assert.equal(C.mountDirected(u,m),m.controlled,'the profile\'s marks');
 const core=fs.readFileSync(path.join(root,'js/core.js'),'utf8'),app=fs.readFileSync(path.join(root,'js/app.js'),'utf8');
 assert.ok(!/\bm\??\.controlled===false/.test(core),'the gate, the eye spread and the power tier read mountDirected');
 assert.ok(/mountDirected\(u,m\)===false&&d>FIRE_CONTROL\.visualM/.test(core));assert.ok(/eye=mountDirected\(u,m\)===false/.test(core));assert.ok(/tier:mountDirected\(u,m\)===false\?1:0/.test(core));
 assert.ok(/eye=!!m&&C\.mountDirected\(u,m\)===false/.test(app),'the trial\'s turret state');
});
