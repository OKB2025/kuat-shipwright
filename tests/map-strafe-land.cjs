// 2026-12-05 C-2 (user「古い判定、誤った判定を全て作り直して」; audit C-2): a strategic-map strafe lands as the fleet battle lands a craft's fire
// on a ship (fleetFire, fleetAirStep): only while the target's hull (G-6) is within the gun's reach and the gun bears, by the common hit chance
// (no fire control, the aim thrown off by its own fire), what is left of each bolt over that distance (gunShotShare), and not while less
// than CRAFT_GUN_SOLUTION.minHit would land (Rts.strafeLand). Before, a strafe landed its 4 s of fire in full from wherever its guns first
// bore within 3 km, on a ship of any size.
// Changed 2026-12-05 after the physics review of the first version (FAIL): the bolts fade with the distance (fleetFire's share); the power
// limits the guns' rate while they fire, not the strafe's mean; the ion guns spread as the long band; the gas goes by the share fired; the
// aim settles from the run's line-up; the strafe opens when its first shot comes in the step. strafeLand takes the gun's rule, not its reach.
// Changed 2026-12-05 G-6: the distance is to the target's hull (Core.fleetFireDistance), not to its centre, in the fleet battle as here.
// Changed 2026-12-05 after the second physics review (FAIL): a strafe's path ends where it meets the hull (★ the craft breaks off). A path at
// the centre ran on inside the hull, where the distance to the hull is 0, and every point there landed in full (77-90 % of what an Imperial I
// took in the measurement). The 5th test's expectation was the time from the hull's reach to the centre: it is now to the hull. Two tests
// added (the path ends at the hull; the gas goes by the lasers' fire alone).
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict'),{test}=require('node:test');
// 2026-12-20 #163 C (user「機種表と航空機の価格表の後始末も進めて」): the built-in fighter types are retired; craft that flew one fly the bundled
// design of the same craft (tests/helpers/bundled-craft.cjs).
const B=require('./helpers/bundled-craft.cjs');
const root=path.resolve(process.env.KS_TEST_ROOT||path.join(__dirname,'..')),cx=vm.createContext({console:{log(){},warn(){},error(){}}});
for(const f of ['data/reference.js','data/imperial2.js','data/user-examples.js','data/fleet.js','js/core.js'])vm.runInContext(fs.readFileSync(path.join(root,f),'utf8'),cx,{filename:f});
const {C,R,F}=vm.runInContext('({C:Core,R:Rts,F:YardFleetData})',cx),copy=v=>JSON.parse(JSON.stringify(v));
const ship=k=>{const t=C.fleetUnit('t',k,copy(F.designs[k].p),1);t.pos=[0,0,0];t.yaw=0;t.velocity=[0,0,0];return t;};
const S=C.CRAFT_HEAT.strafeS,laser=key=>R.craftLaserArcs(R.CRAFT[key]).find(a=>!(a.ionBoxM3>0)),rule=a=>C.craftLaserRule({k:a.k,boreM:a.boreM,barrelM:a.barrelM,rateHz:a.rateHz,nozzle:a.nozzle});
const craft=(key,pos,h,speed=0)=>({craft:key,pos,h,vel:h.map(x=>x*speed),laserGas:100});
const fd=(pos,t)=>C.fleetFireDistance({pos},t),none=L=>{assert.equal(L.fire,0);assert.equal(L.land,0);assert.equal(L.lead,Infinity);};

test('out of the gun\'s reach nothing lands and nothing is fired; held still within it on a large ship nearly all of what is left of the bolts lands',()=>{
 const a=laser(B.tie_ln),r=rule(a);assert.ok(r.rangeM>800&&r.rangeM<900,`a TIE/ln laser reaches ${r.rangeM} m`);
 // 2026-12-27 test changed (#231, first review): the distance goes along the line the guns are laid on, which turns a little as the craft comes nearer: the place 200 m beyond its reach is looked for (it was
 // taken from the distance at 3,000 m). What is held is the same.
 {const t=ship('imperial');let lo=-3000,hi=-r.rangeM;assert.ok(fd([lo,0,0],t)>r.rangeM+200&&fd([hi,0,0],t)<r.rangeM+200);for(let i=0;i<60;i++){const m=(lo+hi)/2;if(fd([m,0,0],t)>r.rangeM+200)lo=m;else hi=m;}const x=(lo+hi)/2;assert.ok(Math.abs(fd([x,0,0],t)-(r.rangeM+200))<1&&x<-r.rangeM-900,`${x}`);none(R.strafeLand(craft(B.tie_ln,[x,0,0],[1,0,0]),t,a,r,S));}/* 200 m beyond its reach of the bow (G-6) */
 // 700 m above the Imperial I's centre (its top is about 220 m up): nose down, then nose up
 const t=ship('imperial'),L=R.strafeLand(craft(B.tie_ln,[0,700,0],[0,-1,0]),t,a,r,S),h=fd([0,700,0],t),left=C.gunShotShare(r,h);assert.ok(h>300&&h<600,`the hull ${h} m below`);assert.equal(L.fire,1,'fires through the strafe');assert.equal(L.lead,0,'from now');
 assert.ok(left>0&&left<.3,`what is left of a TIE/ln bolt at ${h} m: ${left}`);assert.ok(L.land<=left+1e-12&&L.land>.95*left,`lands ${L.land} of ${left}`);
 none(R.strafeLand(craft(B.tie_ln,[0,700,0],[0,1,0]),ship('imperial'),a,r,S));});

test('the bolts fade as in the fleet battle: the map\'s rule for each gun is its fleet profile\'s, and nearer lands more',()=>{
 // the fleet profile's rows (range, fade) for the X-wing's and the TIE/ln's lasers and the Y-wing's ion guns are the map's rules
 for(const key of [B.xwing,B.tie_ln,B.ywing]){const s=C.buildDesign('craft_'+key),p=C.fleetProfile(C.computeStats(s),s.name,s),rows=[...Object.values(p.gunBandRules||{}).flat(),...(p.ionRules||[])];
  for(const a of R.craftLaserArcs(R.CRAFT[key])){const m=a.ionBoxM3>0?C.craftIonSpec(C.FITS[a.k],a).gunRule:rule(a),row=rows.find(x=>x.kind===m.kind);assert.ok(row,`${key} ${m.kind}`);
   assert.ok(Math.abs(row.rangeM-m.rangeM)<1e-6,`${key} ${m.kind} reach ${row.rangeM} ${m.rangeM}`);if(m.kind==='laser')assert.ok(Math.abs(row.fadeM-m.fadeM)<1e-6,`${key} fade`);else assert.equal(row.holdM,m.holdM,`${key} ion holds`);}}
 const a=laser(B.xwing),r=rule(a),t=ship('imperial'),at=d=>R.strafeLand(craft(B.xwing,[0,d,0],[0,-1,0]),t,a,r,S).land;
 const near=at(600),far=at(1100);assert.ok(near>far,`${near} ${far}`);assert.ok(Math.abs(near/far-C.gunShotShare(r,fd([0,600,0],t))/C.gunShotShare(r,fd([0,1100,0],t)))<.05*near/far,'by the share left, the hit chance on the Imperial I being nearly whole at both');});

test('C-6 a craft\'s ion bolt carries its whole charge to its reach, in the fleet battle as on the map',()=>{
 const s=C.buildDesign('craft_ywing'),p=C.fleetProfile(C.computeStats(s),s.name,s),u=C.fleetUnit('y','craft_ywing',p,1);u.pos=[0,0,0];u.yaw=0;
 for(const d of [100,300,600]){const t=ship('cr90');t.pos=[d,0,0];const f=C.fleetFire(u,t,d);assert.ok(f.ion>0,`the Y-wing's ion guns reach a CR-90 at ${d} m: ${f.ion}`);}
 const t=ship('cr90');t.pos=[1000,0,0];assert.equal(C.fleetFire(u,t,1000).ion,0,'beyond its reach (860 m)');
 const a=R.craftLaserArcs(R.CRAFT[B.ywing]).find(a=>a.ionBoxM3>0),g=C.craftIonSpec(C.FITS[a.k],a).gunRule;assert.equal(g.holdM,g.rangeM);assert.equal(C.gunShotShare(g,g.rangeM-1),1);});

test('a small ship is missed more: the spread on its shadow, the aim thrown off by the craft\'s own fire, and fire held below the least share',()=>{
 const a=laser(B.xwing),r=rule(a),big=R.strafeLand(craft(B.xwing,[0,0,-1000],[0,0,1]),ship('imperial'),a,r,S),small=R.strafeLand(craft(B.xwing,[0,0,-1000],[0,0,1]),ship('cr90'),a,r,S),dc=fd([0,0,-1000],ship('cr90')),left=C.gunShotShare(r,dc);
 assert.ok(big.land>.95*C.gunShotShare(r,fd([0,0,-1000],ship('imperial'))),`ISD ${big.land}`);assert.ok(small.land<big.land*.6&&small.land>0,`CR-90 ${small.land}`);
 // the first moment is the common hit chance at the aim of the strafe's start; the craft's own fire throws it off from there
 const P={fireControl:false,systems:{targetCapacity:R.CRAFT[B.xwing].systems.targetCapacity}};assert.ok(P.systems.targetCapacity>0,'the X-wing\'s targeting computer');
 const first=C.gunHitChance({p:P,pos:[0,0,-1000],aim:C.AIM_MODEL.start},ship('cr90'),dc,r.rangeM,1,C.gunSpreadRange(r.rangeM,'close'));assert.ok(small.land<first*left,`${small.land} < ${first*left}`);
 // a settled aim (the run's straight course from its line-up) lands more than the start's
 const settled=R.strafeLand(craft(B.xwing,[0,0,-1000],[0,0,1]),ship('cr90'),a,r,S,'close',.96);assert.ok(settled.land>small.land*1.2,`${settled.land} ${small.land}`);
 // without its targeting computer it would land less again (the fleet battle's craft profile counts it as fire control)
 assert.ok(C.gunHitChance({p:{fireControl:false},pos:[0,0,-1000],aim:C.AIM_MODEL.start},ship('cr90'),dc,r.rangeM,1,C.gunSpreadRange(r.rangeM,'close'))<first*.6);
 // far enough that less than the least share would land: the craft holds its fire
 const d0=1000-fd([-1000,0,0],ship('cr90'))/* bow on: the centre to the bow */,xx=-(r.rangeM-50+d0),d=fd([xx,0,0],ship('cr90')),k=C.gunHitChance({p:P,pos:[xx,0,0],aim:C.AIM_MODEL.start},ship('cr90'),d,r.rangeM,1,C.gunSpreadRange(r.rangeM,'close'));
 assert.ok(Math.abs(d-(r.rangeM-50))<1,`${d}`);assert.ok(k<C.CRAFT_GUN_SOLUTION.minHit,`${k}`);none(R.strafeLand(craft(B.xwing,[xx,0,0],[1,0,0]),ship('cr90'),a,r,S));});

test('a pass at speed lands only while in reach; a slow approach reports when it first fires',()=>{
 const a=laser(B.tie_ln),r=rule(a),v=2000,t=ship('cr90'),L=R.strafeLand(craft(B.tie_ln,[0,0,-3000],[0,0,1],v),t,a,r,S),near=3000-fd([0,0,-3000],t)/* the hull's near side from the centre */,want=r.rangeM/v/S/* from reach of the hull to the hull, where the strafe ends (physics review 2026-12-05) */;
 assert.ok(L.fire>want*.5&&L.fire<=want+1/160+1e-9,`fires ${L.fire} of the strafe (${want.toFixed(3)} to the hull)`);assert.ok(L.land<=L.fire+1e-12);
 assert.ok(L.lead>=(3000-near-r.rangeM)/v-.05&&L.lead<(3000-near-r.rangeM)/v+.6,`first fires after ${L.lead} s`);
 const slow=R.strafeLand(craft(B.tie_ln,[0,0,-1500],[0,0,1],200),t,a,r,S);assert.ok(slow.lead>=(1500-near-r.rangeM)/200-.3&&slow.lead<S,`${slow.lead}`);
 none(R.strafeLand(craft(B.tie_ln,[-1500,0,0],[1,0,0],NaN),ship('imperial'),a,r,S));});

test('the strafe\'s energy: landed by each gun\'s share; a shot keeps its size; a position target as before; the Y-wing\'s ion guns land',()=>{
 const t=ship('imperial'),s=craft(B.xwing,[-3000,0,0],[1,0,0],2000),before=R.squadWeaponEnergy(s,t,S),after=R.squadWeaponEnergy(s,t,S,true),L=R.strafeLand(s,t,laser(B.xwing),rule(laser(B.xwing)),S);
 assert.ok(Math.abs(after.gun-before.gun*L.land)<=before.gun*1e-9,`${after.gun} = ${before.gun} × ${L.land}`);assert.ok(Math.abs(after.gun/after.gunShots-before.gun/before.gunShots)<=before.gun/before.gunShots*1e-9,'the shot');
 assert.equal(after.fire,L.fire);assert.equal(after.lead,L.lead);
 assert.deepEqual(R.squadWeaponEnergy(s,[1000,0,0],S,true),R.squadWeaponEnergy(s,[1000,0,0],S));
 const y=craft(B.ywing,[0,600,0],[0,-1,0]),yb=R.squadWeaponEnergy(y,t,S),ya=R.squadWeaponEnergy(y,t,S,true);assert.ok(yb.ion>0&&ya.ion>.9*yb.ion&&ya.ion<=yb.ion+1e-18,`the ion guns over the Imperial I at 600 m: ${ya.ion} of ${yb.ion}`);});

test('the power limits the guns\' rate while they fire: a strafe that fires part of its time is not funded beyond its rate',()=>{
 const t=ship('imperial'),still=craft(B.xwing,[0,700,0],[0,-1,0]),pass=craft(B.xwing,[-3000,0,0],[1,0,0],2000),free=[R.squadWeaponEnergy(still,t,S,true),R.squadWeaponEnergy(pass,t,S,true)];
 assert.equal(free[0].fire,1);assert.ok(free[1].fire<.5,`the pass fires ${free[1].fire} of its time`);
 // the full rate of its four lasers over the strafe, then the half of it
 const a=laser(B.xwing),r=rule(a),n=R.craftLaserArcs(R.CRAFT[B.xwing]).filter(x=>!(x.ionBoxM3>0)).length,full=r.shotKt/1e9*S*C.CRAFT_LASER_HEAT.maxHz*n,W=full*.5*C.TT/S;
 for(const [i,s] of [still,pass].entries()){s.drive={p:{modules:[]},pw:{wpn:W}};const e=R.squadWeaponEnergy(s,t,S,true);assert.ok(Math.abs(e.gun/free[i].gun-.5)<1e-6,`${i}: ${e.gun/free[i].gun}`);}});

test('the gas goes by the share of the strafe fired; the aim settles from the line-up',()=>{
 const w={time:10};assert.equal(R.strafeGasShare(w,{strafeFire:.25}),.25);assert.equal(R.strafeGasShare(w,{}),1);
 assert.equal(R.strafeGasShare(w,{ind:[{shotT:12,fireK:.5},{shotT:12,fireK:.3},{shotT:9,fireK:1},{}]}),.2,'craft by craft: the mean over the squadron\'s craft of what each fires now');
 const s={craft:B.xwing},sys=R.CRAFT[B.xwing].systems;assert.equal(R.runAim(w,s,{}),C.AIM_MODEL.start);
 assert.equal(R.runAim(w,s,{lineAt:0}),C.aimAfter(C.AIM_MODEL.start,{aimRatio:C.aimRatioOfSystems(sys)},10,0,0))/* 2026-12-16 J12-c-0 第3弾 (expectation changed; user「あればとりあえず1、そのあとは容積による」): one aim rule, from the systems record (was its capped targetRatio) */;assert.ok(R.runAim(w,s,{lineAt:0})>.95);});

test('the map\'s strafes ask for it, open when their first shot comes, and are funded by the rate of the guns that fire',()=>{
 const core=fs.readFileSync(path.join(root,'js/core.js'),'utf8');
 assert.equal((core.match(/squadWeaponEnergy\((s|v), ?t, ?C\.CRAFT_HEAT\.strafeS, ?\{aim: ?runAim\(w, ?s, ?r\)\}\)/g)||[]).length,2,'the formation\'s strafe and the craft-by-craft one');
 assert.equal((core.match(/tt ?> ?0 ?&& ?!\(energy\.lead ?>= ?dt\)/g)||[]).length,2,'both open when the first shot comes in the step');
 assert.ok(/runCraft\(w, sys, s, t, r, aimK, inc, dt\)/.test(core));assert.ok(/total=landOn\?demand/.test(core));assert.ok(/r\.lineReady=true;r\.lineAt=w\.time/.test(core));
 assert.ok(/strafeGasShare\(w,s\)/.test(core.slice(core.indexOf('function squadSystemsTick('),core.indexOf('const squadArmed'))),'the gas');});

// 2026-12-05 (second physics review, FAIL): the craft cannot fly on through the plating; its strafe ends where its path meets the hull.
test('a strafe ends where its path meets the hull: nothing from inside it; a run over the plating is not cut',()=>{
 const a=laser(B.tie_ln),r=rule(a),v=2000,t=ship('imperial'),L=R.strafeLand(craft(B.tie_ln,[-3000,0,0],[1,0,0],v),t,a,r,S);
 assert.ok(L.fire>0&&L.fire<=r.rangeM/v/S+1/160+1e-9,`at the centre, bow on: fires ${L.fire}, no more than from the hull's reach to the bow (${(r.rangeM/v/S).toFixed(4)})`);
 none(R.strafeLand(craft(B.tie_ln,[0,0,0],[1,0,0],v),t,a,r,S));
 // the map's run goes over the hull at RULES.skim + 50 m above its top (runGoal): its path does not meet the hull and is not cut
 const y=C.hullShape(t.p).hy+R.RULES.skim+50,over=R.strafeLand(craft(B.tie_ln,[-3000,y,0],[1,0,0],v),t,a,r,S);
 assert.equal(C.roundMeetsHull(t,[-3000,y,0],[-3000+v*S,y,0]),null);assert.ok(over.fire>L.fire,`over the plating it fires longer: ${over.fire} ${L.fire}`);});
test('the gas goes by the lasers\' fire alone: with the laser gas spent, the Y-wing\'s ion guns fire and take no gas',()=>{
 const t=ship('imperial'),y=C.hullShape(t.p).hy+R.RULES.skim+50,e=gas=>R.squadWeaponEnergy({craft:B.ywing,pos:[-1500,y,0],h:[1,0,0],vel:[R.CRAFT[B.ywing].speed,0,0],laserGas:gas},t,S,true);
 const full=e(100),dry=e(0);assert.ok(full.fire>0&&full.gun>0);assert.equal(dry.gun,0);assert.ok(dry.ion>0,'its ion guns fire');assert.equal(dry.fire,0,'no gas for them');});
