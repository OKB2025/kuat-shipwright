const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const assert=require('node:assert/strict'),{test}=require('node:test');
const root=path.resolve(process.env.KS_TEST_ROOT||path.join(__dirname,'..'));
const cx=vm.createContext({console,Math});
for(const file of ['data/reference.js','data/imperial2.js','data/fleet.js','js/core.js'])vm.runInContext(fs.readFileSync(path.join(root,file),'utf8'),cx,{filename:file});
const C=vm.runInContext('Core',cx),app=fs.readFileSync(path.join(root,'js/app.js'),'utf8');
const near=(a,b)=>assert.ok(Number.isFinite(a)&&Math.abs(a-b)<=Math.max(1,Math.abs(b))*1e-9,`${a} != ${b}`);
const wattsPerNewton=C.engineConversionCoefficient?C.engineConversionCoefficient(1e6):C.PROPULSION.standardWattsPerNewton,fullThrustN=1e18*(1-C.engineWasteFraction(1))/((1-C.PROPULSION.wasteFraction)*wattsPerNewton)/* 2026-12-21 #170 (expectation changed; user「ヴェネターも原作艦なのでヴェネターのサイズで85%ほどになるように効率を見直して」): at its normal input an engine wastes C.engineWasteFraction(1) (1.46 %, was 5 %), so the thrust there is (1-w)/.95 of the 95 % coefficient's; was 1e18/wattsPerNewton */,fullAcceleration=fullThrustN/1e6,fullGameAcceleration=fullAcceleration*C.FLEET_RULES.accelScale;
// One common resistance curve follows the measured cold reference designs;
// this fixture's own thrust and declared maximum speed do not redefine drag.
// 2026-12-09 #97 D (expectation changed): the calibration accelerations take THRUST_SCALE (the thrust is doubled and the deployed resistance with it; the reference speeds stay)
// 2026-12-10 #102 (expectation changed; user「シールドを展開するともっと急激に速度が低下するように」, then「3 倍」): the deployed rate is MOTION_RESISTANCE.deployedK (3) times the one that kept the top speeds, so the reference speeds are a third.
// 2026-12-21 #169 (expectation changed; user「抵抗はシールド出力で決まるのでは？」「係数を掛けるのはやめて」「インペリアル級に合わせて」, then「1 MGLT = 20 m/s」): the TIE/ln–Venator
// mass power law (× deployedK) is gone; a 1e25 J field (a profile that does not say its field keeps it whole) resists with k(m) anchored on the Imperial I-class, (helpers/shield-output-drag.cjs works it out from its parts).
// Top speeds are a / (share k(m)) (L.topSpeed).
const L=require('./helpers/shield-output-drag.cjs').shieldOutputDrag(C);
const dragExponent=-1,dragRate=10*1e18/1e25*L.rate(1e6)/* 2026-12-21 #169 (expectation changed; user「シールドがある機体と同様の抵抗率。そもそも反応炉の10倍として…」): a design's field is 10 s of its reactor's output, so this 1e18 W ship takes 1e19 J / 1e25 J of k(M) while it has power */;
const calibratedGain=dt=>-Math.expm1(-dragRate*dt)/dragRate;
const fallRate=dragRate/* 2026-12-22 #169 (expectation changed; user「シールドがある機体と同様の抵抗率。そもそも反応炉の10倍としてシールド有り無しに関わらず掛ける」): a ship that lost its power keeps the resistance of its own design's field; was the whole k(m), L.rate(1e6) */;
function fall(position,velocity,dt,steps=1){let p=position.slice(),v=velocity.slice();const h=dt/steps,decay=Math.exp(-fallRate*h),gain=-Math.expm1(-fallRate*h)/fallRate,distance=(h-gain)/fallRate;for(let j=0;j<steps;j++){const length=Math.hypot(...p),a=p.map(n=>-C.HULL_FALL.g*n/length),next=v.map((n,i)=>n*decay+a[i]*gain);p=p.map((n,i)=>n+v[i]*gain+a[i]*distance);v=next;}return {position:p,velocity:v};}
vm.runInContext(`
const C=Core,TT_J=C.TT,trial={},tv={add:(a,b,k=1)=>a.map((n,i)=>n+b[i]*k),sub:C.sub,scale:C.mul,dot:C.dot,len:C.len,norm:C.norm,cross:C.cross};
const TRIAL_TELEGRAPH=[[0,0],[0,0],[0,.25],[0,.5],[0,.75],[0,1]];
const trialRateBase=()=>({tau:1}),trialNimble=()=>0/* #133: the stick's shaping, none here as for a ship before */,trialMaxRates=()=>[1,1,1],trialStickInput=()=>({x:trial.stickX||0,y:0}),trialAttitude=()=>({bank:0,pitch:0,f:[1,0,0],u:[0,1,0],r:[0,0,1]});
const trialCol=(r,i)=>r.slice(i*3,i*3+3),trialFrame=(f,u)=>[...f,...u,...C.norm(C.cross(f,u))],trialApply=(r,v)=>[0,1,2].map(i=>r[i]*v[0]+r[i+3]*v[1]+r[i+6]*v[2]),trialControlAccel=(unit,acc)=>acc/* 2026-12-09 #97 fixture changed (no expectation changed): the trial step now passes its thrust through the traffic control (js/app.js trialControlAccel: a stowed ship over the controlled speed brakes). These checks are not about it; the function itself is run by tests/traffic-control-2026-12-09.cjs */,trialSpaceHold=()=>false/* 2026-12-04 fixture changed (no expectation changed): the trial step now holds the ship at the edge of the system space (js/app.js trialSpaceHold, #14); these checks fly far from any edge */,trialSys=()=>({planet:{radius:0},floor:0}),toast=()=>{};
const trialRot=(v,a,t)=>C.add(C.add(C.mul(v,Math.cos(t)),C.mul(C.cross(a,v),Math.sin(t))),C.mul(a,C.dot(a,v)*(1-Math.cos(t))));
function trialGunnery(dt){trialPowerStep(dt,0);}
`,cx);
vm.runInContext(app.slice(app.indexOf('function trialSystemsUnit(){'),app.indexOf('// ---- gunnery ----')),cx);
vm.runInContext(app.slice(app.indexOf('function trialPowerStep(dt,want){'),app.indexOf('\nconst TT_J=C.TT;',app.indexOf('function trialPowerStep(dt,want){'))),cx);
vm.runInContext('const JUMP={spool:1,accel:1,enter:1},ESC_JUMP={gap:()=>0},escOrder=es=>es;',cx);
vm.runInContext(app.slice(app.indexOf('function escortSystemsUnit(e){'),app.indexOf('// v21.2 In the tunnel',app.indexOf('function escortSystemsUnit(e){'))),cx);
const run=code=>vm.runInContext(code,cx);
function setup({supply=1e18,thermal=1,velocity=[0,0,0],tele=5}={}){
 const R=1e18,p={name:'Trial power reference',hp:1e12,len:100,width:40,height:20,D:0,shieldBuffer:C.DEPLOYED_SHIELD_REF_J/C.TT/* 2026-12-16 J12-c-0 第4弾 (fixture changed, user「容量に比例、上限1倍」): the deployed resistance now takes the shield's share of k(M); this fixture tests the drive and the power, so it carries the reference field (1e25 J, the whole k(M)) and its expectations stay those of k(M) */,reserve:0,wCap:0,crewNeed:0,maxSpeed:1000,accel:999999,turnRate:.1,gunArcs:Array(6).fill(0),ionArcs:Array(6).fill(0),modules:[{k:'engine',part:1,size:1,share:1,at:.1,domain:'main',powerConnected:true},{k:'reactor',part:3,size:1,share:1,at:.4,domain:'main',powerConnected:true}],propulsion:{version:1,engines:[{id:1,machineryId:1,moduleIndex:0,powerNode:'p1',heatNode:'p1',domain:'main',valid:true,available:true,connected:true,outletAvailable:true,ratedInputW:R,effectiveMachineryVolumeM3:R/3.4e17,driveProfileId:'standard',ratedThrustN:fullThrustN,wattsPerNewton,direction:[1,0,0],pathCapacityW:R}],massKg:1e6,ratedThrustN:fullThrustN,ratedAccelMps2:fullAcceleration,accelerationLimitMps2:fullAcceleration},grid:{P:R,fixed:0,De:R,Ds:0,Dw:0,domains:[{id:'main',P:R,sources:[{moduleIndex:1,P:R}],modules:[0,1]}],powerPaths:[{from:'p3',to:'p1',cap:R,ok:true}]},heat:{v:1,src:[{id:'p1',k:'engine',n:'engine',g:'high',sh:1,st:1e30,m:[0],pc:[],sec:-1,sw:-1,gen:-1},{id:'p3',k:'reactor',n:'reactor',g:'high',sh:1,st:1e30,m:[1],pc:[],sec:-1,sw:-1,gen:-1}],dis:[],ln:[]}};
 // Establish the healthy reactor-backed input and drag before applying live
 // electrical or thermal faults to this vessel.
 Object.assign(p,C.reactorSupplyProfile(p));p.motionResistance=C.calibrateMotionResistance(p);
 assert.equal(p.propulsion.inputModelVersion,C.ENGINE_INPUT_MODEL_VERSION);assert.equal(p.motionResistance.version,C.MOTION_RESISTANCE_VERSION);
 const unit=C.fleetUnit('trial-test','trial-test',p,0);unit.order={...unit.order,power:'balanced'};unit._profile=p;assert.ok(supply>=0&&supply<=R);unit.mods[1]=supply/R;C.heatInit(unit);unit.ht.online=thermal>0;unit.ht.damageLimit=Math.max(.6,thermal);
 cx.unit=unit;cx.profile=p;cx.velocity=velocity;cx.telegraph=tele;
 run(`Object.assign(trial,{p:profile,battle:{me:unit},energy:{E:0,cap:0},powerMode:'balanced',P:[10000,10000,0],V:velocity.slice(),R:[1,0,0,0,1,0,0,0,1],w:[0,0,0],stickX:0,rudder:0,level:false,tele:telegraph,craft:false,t:0,vf:0,dust:{H:100,pos:new Float32Array(0)},rec:{top:0},engF:0});`);
 return unit;
}
// 2026-11-16 PR #112 (curve-B engine waste): this engine's normal input is its 1e18 W rating, so a reduced input runs at a lower load with
// less than 5% waste and gives more than the linear share of thrust. thrustShare(u,f) is the thrust (and engF) fraction and
// wasteAt(u,f) the waste heat at input f*1e18 W, both from C.engineOperatingPoint; at f=1 they reproduce 1 and 5e16 W.
// 2026-11-19 expectation changed (the thermal-0 case of the first test, and the direct blackout test) with the user decision
//「他の艦に合わせる」(docs/handoff-2026-11-19/README.md, "ユーザー決定 2 件の反映"; docs/damage-penetration.md, 6th section
//「重力・リフト・位置エネルギー」): the ship being flown, once without power, loses its repulsorlift over GRAVITY.liftFade and
// falls freely under the trial planet's gravity (C.planetGravity with trialSys().planet) by the share of lift it has lost,
// with no mass resistance; velocity first, then place (js/app.js trialStep, as C.planetFall). Before, it fell at HULL_FALL.g
// with the mass resistance of a ship under way (fall()). This file's trialSys() stub has a planet of radius 0, which has no
// gravity, so the hull keeps its velocity and moves on with it, as in tests/throttle-output-trial.cjs. A thermal shutdown here
// leaves no electrical source, so it is a power loss (u.out '電源喪失') and falls the same way. The escort case still expects
// fall(): escortsStep is unchanged and passes.
const freeFall=(position,velocity,dt)=>{const lift=1-dt/C.GRAVITY.liftFade,g=C.planetGravity({center:[0,0,0],radius:0},position),v=velocity.map((n,i)=>n+g[i]*(1-lift)*dt);return {velocity:v,position:position.map((n,i)=>n+v[i]*dt)};};
const thrustShare=(u,f)=>{const s=u.p.propulsion.engines[0];return C.engineOperatingPoint(s,1e18*f).actualThrustN/C.engineOperatingPoint(s,1e18).actualThrustN;},wasteAt=(u,f)=>C.engineOperatingPoint(u.p.propulsion.engines[0],1e18*f).wasteHeatW;
test('ENG-T04/15 direct controls use the same actual watts/newtons and one battle acceleration scale',()=>{
 for(const thermal of [1,.6,0]){
  const u=setup({thermal});run('trialStep(.1)');
  near(u.propulsion.actualInputW,1e18*thermal);near(u.propulsion.actualThrustN,fullThrustN*thrustShare(u,thermal));near(u.propulsion.wasteHeatW,wasteAt(u,thermal));
  near(run('trial.V[0]'),thermal>0?fullGameAcceleration*calibratedGain(.1)*thrustShare(u,thermal):freeFall([10000,10000,0],[0,0,0],.1).velocity[0]);near(run('trial.engF'),thrustShare(u,thermal));
  const other=setup({thermal});C.allocateShipPower(other,C.fleetSystems(other),{throttle:1,shields:0,weapons:0},.1,'balanced');
  near(other.propulsion.actualInputW,u.propulsion.actualInputW);near(other.propulsion.actualThrustN,u.propulsion.actualThrustN);
 }
});
test('a half-powered direct-control engine delivers half the actual acceleration',()=>{
 const u=setup({supply:5e17});run('trialStep(.1)');near(u.propulsion.actualInputW,5e17);near(u.propulsion.actualThrustN,thrustShare(u,.5)*fullThrustN);near(run('trial.V[0]'),thrustShare(u,.5)*fullGameAcceleration*calibratedGain(.1));near(run('trial.engF'),thrustShare(u,.5));/* PR #112 curve-B: half input, thrustShare(u,.5) of the thrust */
});
test('ENG-T13 direct blackout enters disabled fall, retains momentum and stops angular controls',()=>{
 const u=setup({supply:0,velocity:[5,3,2],tele:1});run('trial.w=[.3,.2,.1];trial.stickX=1;trialStep(.1)');
 const expected=freeFall([10000,10000,0],[5,3,2],.1);
 near(u.propulsion.actualInputW,0);assert.equal(u.out,'電源喪失');assert.equal(u.powerLossDisabled,true);for(let i=0;i<3;i++){near(run(`trial.V[${i}]`),expected.velocity[i]);near(run(`trial.P[${i}]`),expected.position[i]);}assert.deepEqual(Array.from(run('trial.w')),[0,0,0]);assert.deepEqual(Array.from(run('trial.R')),[1,0,0,0,1,0,0,0,1]);
});
test('ENG-T04 zero throttle creates no propulsion heat and no waiting thrust',()=>{
 const u=setup({tele:1});run('trialStep(.1)');near(u.propulsion.actualInputW,0);near(u.propulsion.actualThrustN,0);near(u.propulsion.wasteHeatW,0);near(run('trial.engF'),0);assert.deepEqual(Array.from(run('trial.V')),[0,0,0]);assert.equal(u.out,null,'idle throttle is still electrically operational');
});
test('ENG-T16 direct physics integrates the same input and velocity at different frame steps',()=>{
 const a=setup();for(let i=0;i<10;i++)run('trialStep(.1)');const v=Array.from(run('trial.V')),energy=a.ht.e.engine;
 const b=setup();for(let i=0;i<20;i++)run('trialStep(.05)');for(let i=0;i<3;i++)near(run(`trial.V[${i}]`),v[i]);near(b.ht.e.engine,energy);
});
test('ENG-T13/15 a powerless escort follows the same disabled fall instead of its formation slot',()=>{
 const u=setup({supply:0,velocity:[0,0,0],tele:1});
 run(`trial.jump=null;trial.escorts=[{key:'escort',p:profile,powerUnit:unit,slot:[0,0,2000],pos:[10000,10000,1000],V:[5,3,2],R:[1,0,0,0,1,0,0,0,1],f:[1,0,0]}];escortsStep(.1);`);
 const expected=fall([10000,10000,1000],[5,3,2],.1);
 near(u.propulsion.actualInputW,0);assert.equal(u.out,'電源喪失');for(let i=0;i<3;i++)near(run(`trial.escorts[0].V[${i}]`),expected.velocity[i]);
 assert.deepEqual(Array.from(run('trial.escorts[0].R')),[1,0,0,0,1,0,0,0,1]);
 for(let i=0;i<3;i++)near(run(`trial.escorts[0].pos[${i}]`),expected.position[i]);
 near(run('trial.escorts[0].lvl'),0);
});
test('a powered escort bounds all formation corrections by the shared actual acceleration',()=>{
 const u=setup({thermal:.6});
 run(`trial.jump=null;trial.escorts=[{key:'escort',p:profile,powerUnit:unit,slot:[0,0,2000],pos:[10000,10000,1000],V:[0,0,0],R:[1,0,0,0,1,0,0,0,1],f:[1,0,0]}];escortsStep(.1);`);
 near(u.propulsion.actualThrustN,thrustShare(u,.6)*fullThrustN);near(run('tv.len(trial.escorts[0].V)'),thrustShare(u,.6)*fullGameAcceleration*calibratedGain(.1));/* PR #112 curve-B: see thrustShare */
});

test('solo player controls start and restart real automatically wired machinery even with an old bus flag',()=>{
 const {soloTrialDesign}=require('./helpers/solo-trial-design.cjs'),design=soloTrialDesign(C);C.syncCompartments(design);C.remount(design);C.syncCompartments(design);const stats=C.computeStats(design),profile=C.fleetProfile(stats,design.name,design);assert.ok(stats.maximumAccelMps2>0);assert.equal(design.links.some(l=>l.kind==='power'),false,'no player-placed distribution circuit is required');
 setup();cx.soloProfile=profile;run('trial.p=soloProfile;trial.battle=null;trial.systemsUnit=null;trial.swSolo=null;trial.tele=5;trial.V=[0,0,0];trialStep(.1)');
 const unit=run('trial.systemsUnit');assert.ok(unit);assert.ok(unit.propulsion.actualInputW>0);assert.ok(unit.propulsion.actualThrustN>0);assert.ok(run('trial.V[0]')>0,'a solo player actually moves after selecting ahead');assert.equal(run('trialSystemsUnit()'),unit,'the live vessel survives successive control frames');const consumed=C.shipFuelState(unit).consumedKg;
 run('trial.tele=1;trialStep(.1);trial.tele=5;trialStep(.1)');assert.equal(run('trial.systemsUnit'),unit);assert.ok(unit.propulsion.actualThrustN>0,'ahead resumes after selecting stop');assert.ok(run('trial.V[0]')>0);assert.ok(C.shipFuelState(unit).consumedKg>consumed,'control updates do not replace the unit and reset its fuel/heat state');run('trialStep(1)');assert.ok(C.heatStatus(unit).operatingHeatJ>0);
});

test('escort control frames retain one live power unit and its thermal state',()=>{
 setup();run("trial.escorts=[{key:'escort-live',p:profile,powerUnit:null}];escortPowerStep(trial.escorts[0],.1,1)");const unit=run('trial.escorts[0].powerUnit'),heat=unit.ht;assert.ok(unit.propulsion.actualThrustN>0);
 run('escortPowerStep(trial.escorts[0],.1,0);escortPowerStep(trial.escorts[0],.1,1)');assert.equal(run('trial.escorts[0].powerUnit'),unit);assert.equal(unit.ht,heat);assert.ok(unit.propulsion.actualThrustN>0);
});
