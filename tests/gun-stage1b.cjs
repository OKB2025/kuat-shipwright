// Gun stage 1b (docs/gun-power-heat-spec-2026-11-28.md, 2026-11-29): the turret's heat in battle, the plant shared by shot energy and
// not held to the rated power, the charge of a step fired in that step, charging rooms that only take room, and the battle copy.
// Asked for by the regression and physics reviews of 2026-11-29.
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),zlib=require('node:zlib'),assert=require('node:assert/strict'),{test}=require('node:test');
const root=path.resolve(process.env.KS_TEST_ROOT||path.join(__dirname,'..')),context=vm.createContext({console:{log(){},warn(){},error(){}}});
for(const file of ['data/reference.js','data/imperial2.js','data/fleet.js','js/core.js'])vm.runInContext(fs.readFileSync(path.join(root,file),'utf8'),context,{filename:file});
const C=vm.runInContext('Core',context),copy=x=>JSON.parse(JSON.stringify(x)),near=(a,b,e=1e-9)=>assert.ok(Math.abs(a-b)<=e*Math.max(1,Math.abs(a),Math.abs(b)),`${a} != ${b}`);
const F=vm.runInContext('YardFleetData',context).designs,BUILT={};
// The battle builds a ship's profile from its design (the catalogue rows carry no surface mounts): so does this test.
function built(key){if(BUILT[key])return BUILT[key];const s=C.deserialize(JSON.parse(zlib.gunzipSync(fs.readFileSync(path.join(root,'data/examples',key,'design.json.gz')))));C.syncCompartments(s);C.remount(s);const S=C.computeStats(s);return BUILT[key]=C.fleetProfile(S,s.name,s);}
function duel(key,dist=1500){const a=C.fleetUnit('a',key,copy(built(key)),0),t=C.fleetUnit('t','imperial',copy(F.imperial.p),1);a.pos=[0,0,0];t.pos=[dist,0,0];a.yaw=0;t.yaw=Math.PI;a.velocity=[0,0,0];t.velocity=[0,0,0];a.order={...a.order,type:'attack',target:'t',fire:true};t.order={...t.order,type:'hold',fire:false};const b=C.fleetBattle([a,t],true);b.seed=1;return {a,t,b};}

test('the turret heat rule: w(f) = w0 + (W_MAX - w0) f^2, and V taken back from the rated power is the model volume of a plain turret',()=>{
 near(C.turretHeatLoss(.03,0),.03);near(C.turretHeatLoss(.03,1),C.GUN_HEAT.wMax);near(C.turretHeatLoss(.03,.5),.03+(C.GUN_HEAT.wMax-.03)*.25);
 const d=C.FITS.stl,h=C.turretHeatMount(d).heat;assert.ok(h,'a turbolaser carries its turret heat');near(h.w0,d.gunRule.coldLoss/(1+d.gunRule.coldLoss))/* 2026-12-17 (user「充電の圧縮率も無くして、発熱量の損失分のみの追加」, physics review 2026-12-17): old w0 = coldLoss h (3 %), now h/(1+h): the cold loss as a share of the input (1+h)·bolt, so input = output + heat */;near(h.v,d.gunRule.turretVolumeM3,1e-9);
 /* 2026-12-17 R24 turret swap (user「威力を下げなくていい、1MTの軽ターボレーザーという扱いにして」「撃ち方は通常の砲の式の通り、それで持って自動戦闘を行う」): old the pd was a laser with no turret heat ({}); it is now a 1 MT light turbolaser and carries its turret heat like any turbolaser (v = its gunhouse volume 56.3 m³, w0 = its 3 % cold loss as a share of the input, .03/1.03) */const pd=C.FITS.pd,hp=C.turretHeatMount(pd).heat;assert.equal(pd.gunRule.kind,'turbolaser');assert.ok(hp,'the 1 MT light turbolaser carries its turret heat');near(hp.w0,pd.gunRule.coldLoss/(1+pd.gunRule.coldLoss));near(hp.w0,C.GUN_RULES.r24.tlHeat/(1+C.GUN_RULES.r24.tlHeat));near(hp.v,pd.gunRule.turretVolumeM3,1e-9);
});

test('the example profiles: fed mounts carry their turret heat, fed modules the input of a volley, rates held by the plant',()=>{
 const p=built('cr90'),fed=p.surface.mounts.filter(m=>m.heat);assert.ok(fed.length>0);for(const m of fed){assert.ok(m.heat.v>0&&m.heat.w0>0);assert.ok(Number.isFinite(m.heatFrac));}
 assert.ok(p.modules.some(m=>m.k==='weapon'&&m.weaponFeedJ>0));assert.equal(p.profileVersion,C.FLEET_PROFILE_VERSION);
 for(const k of Object.keys(F)){const q=F[k].p;assert.ok(Number.isFinite(q.gunRateBest)&&q.gunRateBest>=0,k);}
});

test('a fast fed gun fires more than its one stored volley in a step, and its input is its charge plus its turret heat',()=>{
 const {a,b}=duel('cr90');let fired=0,steps=0,over=0;const fed=a.p.surface.mounts.filter(m=>m.heat);
 for(let s=0;s<120;s++){C.fleetTick(b,.25,{});const L=a.surfaceLastFire||{};for(const c of L.cells||[]){const m=fed.find(m=>m.id===c.fit);if(m&&c.energy>m.capacity*(1+1e-9))over++;}fired+=L.spent||0;steps++;}
 assert.ok(fired>0,'the corvette fires');assert.ok(over>0,'some step fired more than the one volley a fed gun keeps (1a held every gun to it)');
 /* 2026-12-27 expectation removed (user「砲はただの蛇口のようなもので実質的な火力は艦そのものの反応炉で基本決まる」, docs/full-power-guns-2026-12-27.md): a turret keeps no heat of its own; it goes to the ship's store at once */assert.ok(a.surfaceTurretHeatJ===undefined);
});

// 2026-12-27 expectation changed (the same decision): was that a clone kept its own copy of the turrets' heat (surfaceTurretHeatJ). A record saved with it hands it to the ship's store once, and none is kept.
test('the turret heat of an older record goes to the ship\'s store once',()=>{
 const {a,b}=duel('victory'),m=a.p.surface.mounts.find(m=>m.heat);C.fleetTick(b,.25,{});a.surfaceTurretHeatJ={[m.id]:3e21};C.fleetTick(b,.25,{});assert.equal(a.surfaceTurretHeatJ,undefined);assert.ok(a.surfaceLastFire.turretHeatJ>=3e21);
});

test('a turbolaser\'s charging room only takes room: losing it does not stop the gun',()=>{
 const {a}=duel('cr90'),m=a.p.surface.mounts.find(m=>m.heat);assert.ok(m);a.mods=a.p.modules.map((q,i)=>q.k==='capacitor'?0:1);
 near(C.surfaceCapacitorFactor(a,m),1);assert.notEqual(C.surfaceMountState(a,m).state,'蓄電設備破壊');
});

test('every craft laser triggers at 4 Hz, its heat limit, and keeps its design rate as a record',()=>{
 for(const [k,extra] of [['claser',{boreM:.1,barrelM:.73,rateHz:4}],['claser',{rateHz:10}],['claser',{rateHz:1,nozzle:'track'}],['claserH',{boreM:.15,rateHz:2}],['cturret',{rateHz:1}]]){const r=C.fitSpec({k,...extra}).gunRule;assert.equal(r.rateHz,4,k);near(r.ratedHz,4);near(r.cycle,.25);near(r.heatFrac,(r.compression-1)/r.compression,1e-9)/* 2026-12-17 (user「充電の圧縮率も無くして、発熱量の損失分のみの追加」, physics review 2026-12-17): old heatFrac = coldLoss (the 5 % weapon waste on top of the 3 % charging loss, so heat + output exceeded the input); now only the charging loss, (c−1)/c of the input, is heat */;assert.equal(r.designRateHz,Math.min(extra.rateHz,extra.nozzle?C.CRAFT_LASER_NOZZLE.trackHz:Infinity));}
 const s=C.fitSpec({k:'claser',boreM:.1,barrelM:.73,rateHz:4});near(s.power,s.barrels*s.gunRule.shotChargeTT*C.TT*4,1e-9);const t2=C.fitSpec({k:'cturret'});assert.equal(t2.gunRule.rateHz,4,'a bare craft turret too');near(C.weaponChargeFactor(t2),t2.gunRule.compression,1e-12,'one barrel\'s shot');
 assert.deepEqual(copy(C.turretHeatMount(C.fitSpec({k:'claser',boreM:.1,barrelM:.73,rateHz:4}))),{},'no turret heat for a craft gun');
});

test('a shield stays under fire for fireQuietS after a hit',()=>{
 // 2026-11-29 expectation changed (shield redesign, docs/shield-redesign-spec-2026-11-29.md): a field no longer wears or comes back in battle, so this
 // checks what is left of the rule: the quiet timer (u.shieldQuietS) starts at a hit and counts the seconds since, which the automatic refill reads
 // (was: the wear held for fireQuietS and then came back).
 const u=C.fleetUnit('s','cr90',copy(built('cr90')),0);u.shield=u.shieldMax*.5;const s=C.fleetSystems(u);
 C.shieldRechargeStep(u,s,.25,{incomingShieldTT:1});assert.equal(u.shieldQuietS,0);assert.equal(u.shieldWear,0,'no wear');
 for(let x=0;x<8;x++)C.shieldRechargeStep(u,s,.25,{incomingShieldTT:0});near(u.shieldQuietS,2);assert.ok(u.shield<u.shieldMax*.5+1e-12*u.shieldMax,'no recovery beyond the dissipation');
});

// Gun stage 2 (2026-11-29): guns laid by eye, ion guns and switched guns follow the order.
/* 2026-12-25 expectation changed (user「主砲管制枠の機能を無くす。今実装されてる「兵装を選べる」機能により同じTTごとに選んで射撃をする(それ以外は自動射撃)」, docs/main-gun-choice-2026-12-25.md):
   a ship directed so many turrets, the largest first (the ISD 19, the Venator 7, most ships 1); two tests here read that count from examples that are gone. Every gun is directed now. */
function synced(key){const s=C.deserialize(JSON.parse(zlib.gunzipSync(fs.readFileSync(path.join(root,'data/examples',key,'design.json.gz')))));C.syncCompartments(s);return s;}
test('fire control: every gun of a bundled ship fires to its own reach; the point defence carries no mark; the Munificent\'s bow gun is switched',()=>{
 const profile=k=>JSON.parse(zlib.gunzipSync(fs.readFileSync(path.join(root,'data/examples',k,'prepared.json.gz')))).profile;
 for(const [k,n] of Object.entries({imperial:19,venator:20,munificent:19,dreadnaught:20,recusant:43})){
  const p=profile(k),ms=p.surface.mounts.filter(m=>m.gun+m.ion>0),fits=new Map(synced(k).fits.map(f=>[f.id,C.FITS[f.k]]));
  const pd=ms.filter(m=>C.weaponRoles(fits.get(m.id)).pointDefense),guns=ms.filter(m=>!pd.includes(m));assert.equal(guns.length,n,k);assert.ok(guns.every(m=>m.controlled===true),k+': directed');assert.ok(pd.every(m=>m.controlled==null),k+': point defence');
  for(const f of ['fireControlTurrets','fireControlSlots','fireControlOrder','fireControlDirected'])assert.equal(p[f],undefined,k+' '+f);
  assert.equal(guns.filter(m=>m.manualFire).length,k==='munificent'?1:0,k+': switched');}
 assert.ok(C.weaponRoles(C.FITS.pd).pointDefense);
});
test('the gate: a gun laid by eye fires within sight only; ion guns and switched guns follow the order',()=>{
 // 2026-12-06 gun control (docs/gun-control-lock-2026-12-06.md, user「主砲管制砲撃にはロックが必要」): a directed gun fires past eye range only with
 // its lock held, so the ships here hold one (lock); this test first had none (expectation change, reviewed with the gun-control PR).
 const lock=(o,id='t')=>({...o,gunLock:{target:id,since:0,at:C.GUN_LOCK.acquireS}}),u=lock({order:{}}),ship={id:'t',p:{len:300},shield:10,shieldMax:100},craft={p:{len:12,craft:true},craft:true,shield:1,shieldMax:1};
 const directed={gun:1,ion:0,controlled:true},eye={gun:1,ion:0,controlled:false,trenchAggregate:true/* 2026-12-25 what fires by eye alone is a trench row */},ion={gun:0,ion:1,controlled:true},heavy={gun:1,ion:0,controlled:true,manualFire:true};
 assert.equal(C.mountFireGate(u,ship,directed,9000),1);assert.equal(C.mountFireGate({order:{}},ship,directed,9000),0,'no lock: a directed gun holds past eye range');assert.equal(C.mountFireGate(u,ship,eye,9000),0);assert.equal(C.mountFireGate(u,ship,eye,C.FIRE_CONTROL.visualM),1);
 assert.equal(C.mountFireGate(u,{...ship,shield:50},ion,9000),0,'auto: no ion at a standing field');assert.equal(C.mountFireGate(u,{...ship,shield:5},ion,9000),1,'auto: ion at a broken field');
 assert.equal(C.mountFireGate(u,{...ship,shield:50,jump:{phase:'spool'}},ion,9000),1,'auto: ion at a ship about to jump away');
 assert.equal(C.mountFireGate(lock({tractor:{mode:'capture',target:'x'},order:{}},'x'),{...ship,id:'x',shield:50},ion,9000),1,'auto: ion when trying to capture');
 assert.equal(C.mountFireGate(lock({order:{ion:'on'}}),{...ship,shield:50},ion,9000),1);assert.equal(C.mountFireGate(lock({order:{ion:'off'}}),{...ship,shield:0},ion,9000),0,'off holds the ion gun (with its lock held, so only the switch holds it)');
 assert.equal(C.mountFireGate(u,ship,heavy,9000),1,'auto: the bow gun at a ship');assert.equal(C.mountFireGate(lock({order:{heavy:'off'}}),ship,heavy,9000),0,'off holds the bow gun (with its lock held)');
});
