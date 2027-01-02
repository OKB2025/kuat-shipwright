const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict'),{test}=require('node:test');
const root=path.resolve(process.env.KS_TEST_ROOT||path.join(__dirname,'..')),cx=vm.createContext({console,Math});
for(const file of ['data/reference.js','data/imperial2.js','data/fleet.js','js/core.js'])vm.runInContext(fs.readFileSync(path.join(root,file),'utf8'),cx,{filename:file});
const C=vm.runInContext('Core',cx),app=fs.readFileSync(path.join(root,'js/app.js'),'utf8'),run=code=>vm.runInContext(code,cx),plain=value=>JSON.parse(JSON.stringify(value));
const near=(a,b,label='value',epsilon=1e-9)=>assert.ok(Number.isFinite(a)&&Math.abs(a-b)<=Math.max(1,Math.abs(b))*epsilon,`${label}: ${a} != ${b}`);
// Controlled motion fixtures do not trip thermally; shutdown behavior is tested explicitly.
C.HEAT.qAllowJPerKg=1e25;
const fixtureEngine={valid:true,effectiveMachineryVolumeM3:2*Math.PI,machineryLengthM:2,machineryRadiusM:1,machineryShape:'cylinder',driveProfileId:'standard'};
// 2026-12-09 #97 D (expectation changed): the calibration accelerations take THRUST_SCALE (the thrust is doubled and the deployed resistance with it; the reference speeds stay)
// 2026-12-10 #102 (expectation changed; user「シールドを展開するともっと急激に速度が低下するように」, then「3 倍」): the deployed rate is MOTION_RESISTANCE.deployedK (3) times the one that kept the top speeds, so the reference speeds are a third.
// 2026-12-21 #169 (expectation changed; user「抵抗はシールド出力で決まるのでは？」「係数を掛けるのはやめて」「インペリアル級に合わせて」, then「1 MGLT = 20 m/s」): the TIE/ln–Venator
// mass power law (× deployedK) is gone; a 1e25 J field (a profile that does not say its field keeps it whole) resists with k(m) anchored on the Imperial I-class, (helpers/shield-output-drag.cjs works it out from its parts).
// Top speeds are a / (share k(m)) (L.topSpeed).
const L=require('./helpers/shield-output-drag.cjs').shieldOutputDrag(C);
const smallMass=C.ENGINE_CONVERSION.referenceSmallMassKg,largeMass=C.ENGINE_CONVERSION.referenceLargeMassKg,dragExponent=-1,rate=mass=>L.rate(mass),thrustN=(P,M=1e6)=>C.engineOperatingPoint(fixtureEngine,P).usefulPropulsionW/((1-C.PROPULSION.wasteFraction)*C.engineConversionCoefficient(M)),gameA=(P,M=1e6)=>thrustN(P,M)/M*C.FLEET_RULES.accelScale;
// 2026-11-16 PR #112 (curve-B engine waste): the fixture engine below (2*pi m3 cylinder, normal input 2.14e18 W) wastes
// C.engineWasteFraction(load) of what it receives instead of the retired flat 5%, so thrust, heat and the main-engine output ratio
// (thrust / rated thrust) are no longer linear in input. thrustN/gameA use C.engineOperatingPoint's useful power through
// the mass-bound shaft coefficient (1-PROPULSION.wasteFraction) x engineConversionCoefficient (W/k at 95%); heatW is its waste heat,
// and outputShare(P,rating) the thrust share that the plume and trialMainOutput report.
// 2026-12-21 #169 (expectation changed; user「シールドがある機体と同様の抵抗率。そもそも反応炉の10倍として…」): a design's field is 10 s of its reactor's output, so this 1e18 W ship takes 1e19 J / 1e25 J of k(M) while it has power: drag(m,P), P the healthy reactor's output. 2026-12-22: without power it keeps this same share.
const drag=(mass,P=1e18)=>10*P/1e25*rate(mass);
const heatW=P=>C.engineOperatingPoint(fixtureEngine,P).wasteHeatW,outputShare=(P,rating=1e18)=>thrustN(P)/thrustN(rating);
const engineHeatJ=u=>(u.ht?.e?.engine||0)+(u.ht?.engineE||[]).reduce((n,J)=>n+Math.max(0,J||0),0);
const accountedHeatJ=u=>(u.ht?.operatingHeatJ||0)+Object.values(u.ht?.e||{}).reduce((n,J)=>n+Math.max(0,J||0),0)+['engineE','reactorE','feedE','esw'].reduce((n,key)=>n+(u.ht?.[key]||[]).reduce((a,J)=>a+Math.max(0,J||0),0),0);
run(`
const C=Core,TT_J=C.TT,trial={},tv={add:(a,b,k=1)=>a.map((n,i)=>n+b[i]*k),sub:C.sub,scale:C.mul,dot:C.dot,len:C.len,norm:C.norm,cross:C.cross};
let testFloor=0;
const trialRateBase=()=>({tau:1}),trialMaxRates=()=>[1,1,1],trialStickInput=()=>({x:trial.stickX||0,y:0}),trialAttitude=()=>({bank:0,pitch:0,f:[1,0,0],u:[0,1,0],r:[0,0,1]});
const trialCol=(r,i)=>r.slice(i*3,i*3+3),trialFrame=(f,u)=>[...f,...u,...C.norm(C.cross(f,u))],trialApply=(r,v)=>[0,1,2].map(i=>r[i]*v[0]+r[i+3]*v[1]+r[i+6]*v[2]),trialSys=()=>({planet:{radius:0},floor:testFloor}),toast=()=>{};
const trialRot=(v,a,t)=>C.add(C.add(C.mul(v,Math.cos(t)),C.mul(C.cross(a,v),Math.sin(t))),C.mul(a,C.dot(a,v)*(1-Math.cos(t))));
function trialGunnery(dt){trialPowerStep(dt,0);}
`);
const telegraph=app.split('\n').find(line=>line.startsWith('const TRIAL_TELEGRAPH='));assert.ok(telegraph);run(telegraph);
const begin=app.indexOf('function trialSystemsUnit(){'),end=app.indexOf('// ---- gunnery ----',begin);assert.ok(begin>=0&&end>begin);run(app.slice(begin,end));
const power=app.indexOf('function trialPowerStep(dt,want){'),powerEnd=app.indexOf('\nconst TT_J=C.TT;',power);assert.ok(power>=0&&powerEnd>power);run(app.slice(power,powerEnd));
run(`
const performance={now:()=>1000},glowEase=new Map(),renderHealth={frames:0,failures:0},view={setPoints(){},draw(frame){drawnFrame=frame;return true;}};
let drawnFrame=null;
// This engine-output fixture has no stationed ships, parked aircraft or fleet orders.
const scarifDraw=()=>[],lothalParkedDraw=()=>[],voy3DOrderLayer=()=>{};
const $=()=>null,trialGunDoors=()=>null/* 2026-12-30 no gun behind a door here */,trialControlAccel=(unit,acc)=>acc/* 2026-12-09 #97 fixture changed (no expectation changed): the trial step now passes its thrust through the traffic control (js/app.js trialControlAccel: a stowed ship over the controlled speed brakes). These checks are not about it; the function itself is run by tests/traffic-control-2026-12-09.cjs */,hullBurns=()=>null,hurtChar=()=>0,hurtHang=()=>[],trialMotion=()=>null/* 2026-12-27 fixture changed (no expectation changed): the picture now also carries the soot of a hull and the streaks (tests/battle-look-2026-12-27.cjs) */,trialSpaceHold=()=>false/* 2026-12-04 fixture changed (no expectation changed): the trial step now holds the ship at the edge of the system's space (js/app.js trialSpaceHold, #14「公試の宙域戦を同じ宙域に」); these throttle checks fly far from any edge */,trialFoilStep=()=>{},trialCraftSystemsStep=()=>{},trialCamera=()=>{},trialJumpStep=()=>{},trialPoseFoilMounts=()=>{},trialRenderSets=()=>{},trialFoilDeployments=()=>[],trialTurretDrawParts=()=>[],escortsDraw=()=>[],spaceDrawUnits=()=>[],patrolDraw=()=>[],seaYardDraw=()=>[],trialTunnelK=()=>0,trialStreak=()=>0,trialPlanet=()=>null,trialSceneBodies=()=>null/* 2026-12-04 fixture changed (no expectation changed): the trial draw now also passes the system moons (js/app.js trialSceneBodies, #14) */,trialFast=()=>false,trialAdaptScale=()=>{},trialMarkers=()=>{},trialCockpitHud=()=>{},spaceAttStep=()=>{},spaceDeaths=()=>{},trialSwBeamCheck=()=>{},hitcamStep=()=>{},trialHudUpdate=()=>{};
const document={querySelector:()=>null,querySelectorAll:()=>[]};
`);
function fn(name){const start=new RegExp('function '+name+'\\s*\\(').exec(app);assert.ok(start,name);for(let i=app.indexOf('}',start.index);i>=0;i=app.indexOf('}',i+1)){const source=app.slice(start.index,i+1);try{new vm.Script(source);return source;}catch{}}assert.fail(name);}
run('function trialWayHud(){}');/* 2026-12-28 fixture: the marks of the ways, drawn over the view, are not about this */run(fn('glowOf'));run(fn('trialLoop'));run(fn('trialSetPower'));run(fn('trialCommand'));

function setup({rating=1e18,supply=rating,massKg=1e6,referenceMassKg=massKg,maxSpeed=1000,velocity=[0,0,0],tele=5,thermal=true,mode='balanced',weaponCharging=false}={}){
 const thrust=rating/C.engineConversionCoefficient(massKg),modules=[{k:'engine',part:1,port:'p1',size:1,share:1,at:.1,domain:'main',powerConnected:true},{k:'reactor',part:3,port:'p3',size:1,share:1,at:.4,domain:'main',powerConnected:true}];
 if(weaponCharging)modules.push({k:'weapon',fit:4,port:'f4',size:1,share:1,at:.5,domain:'main',powerConnected:true});
 const profile={name:'Finite throttle and mass reference',profileVersion:C.FLEET_PROFILE_VERSION,hp:1e12,len:100,width:40,height:20,mass:massKg/1000,D:0,shieldBuffer:C.DEPLOYED_SHIELD_REF_J/C.TT/* 2026-12-16 J12-c-0 第4弾 (fixture changed, user「容量に比例、上限1倍」): the deployed resistance now takes the shield's share of k(M); this fixture tests the drive and the power, so it carries the reference field (1e25 J, the whole k(M)) and its expectations stay those of k(M) */,reserve:0,wCap:weaponCharging?10*rating/C.TT:0,crewNeed:0,crewMax:0,maxSpeed,accel:999999,turnRate:.1,gunArcs:Array(6).fill(0),ionArcs:Array(6).fill(0),modules,
  propulsion:{version:C.PROPULSION_MODEL_VERSION,engines:[{id:1,machineryId:1,moduleIndex:0,powerNode:'p1',heatNode:'p1',domain:'main',valid:true,available:true,connected:true,outletAvailable:true,ratedInputW:rating,effectiveMachineryVolumeM3:2*Math.PI,machineryLengthM:2,machineryRadiusM:1,machineryShape:'cylinder',driveProfileId:'standard',ratedThrustN:thrust,wattsPerNewton:rating/thrust,direction:[1,0,0],pathCapacityW:rating}],massKg,ratedThrustN:thrust,ratedAccelMps2:thrust/massKg,accelerationLimitMps2:thrust/massKg},
  grid:{P:rating,fixed:0,De:rating,Ds:0,Dw:weaponCharging?rating:0,domains:[{id:'main',P:rating,sources:[{moduleIndex:1,P:rating}],modules:modules.map((_,i)=>i)}],powerPaths:[{from:'p3',to:'p1',cap:rating,ok:true},...(weaponCharging?[{from:'p3',to:'f4',cap:rating,ok:true}]:[])]},
  heat:{v:1,src:[{id:'p1',k:'engine',n:'engine',g:'high',sh:1,m:[0],pc:[],sec:-1,sw:-1,gen:-1},{id:'p3',k:'reactor',n:'reactor',g:'high',sh:1,m:[1],pc:[],sec:-1,sw:-1,gen:-1},...(weaponCharging?[{id:'f4',k:'weapon',n:'weapon',g:'high',sh:1,m:[2],pc:[],sec:-1,sw:-1,gen:-1}]:[])],dis:[],ln:[]}};
 Object.assign(profile,C.reactorSupplyProfile(profile));profile.motionResistance=C.calibrateMotionResistance(profile);
 assert.equal(profile.propulsion.inputModelVersion,C.ENGINE_INPUT_MODEL_VERSION);assert.equal(profile.motionResistance.version,C.MOTION_RESISTANCE_VERSION);
 const unit=C.fleetUnit('throttle-reference','throttle-reference',profile,0);unit.order={...unit.order,power:mode};unit._profile=profile;
 // Loss of live reactor output is a fault on the already calibrated vessel,
 // not a smaller healthy reactor from which to derive a new top speed.
 assert.ok(supply>=0&&supply<=rating);unit.mods[1]=supply/rating;C.heatInit(unit);unit.ht.online=thermal;
 cx.unit=unit;cx.profile=profile;cx.velocity=velocity;cx.telegraph=tele;cx.powerMode=mode;
 run(`Object.assign(trial,{p:profile,battle:{me:unit},systemsUnit:null,energy:{E:0,cap:profile.wCap},powerMode,P:[10000,10000,0],V:velocity.slice(),R:[1,0,0,0,1,0,0,0,1],w:[0,0,0],stickX:0,rudder:0,level:false,tele:telegraph,throttle:TRIAL_TELEGRAPH[telegraph][1],craft:false,t:0,vf:velocity[0],dust:{H:100,pos:new Float32Array(0)},rec:{top:0},engF:0,thrust:0,thrustWant:0});testFloor=0;`);
 return unit;
}

test('quarter throttle requests quarter engine input independently of current speed',()=>{
 for(const speed of [0,500]){const u=setup({tele:2,velocity:[speed,0,0]});run('trialStep(.1)');near(u.propulsion.actualInputW,2.5e17,'quarter power');near(u.propulsion.actualThrustN,thrustN(2.5e17),'quarter thrust');near(run('trialMainOutput()'),outputShare(2.5e17),'quarter plume');/* PR #112 curve-B: were 2.5e17/k and .25 */const equilibrium=gameA(2.5e17)/drag(1e6);near(run('trial.V[0]'),equilibrium+(speed-equilibrium)*Math.exp(-drag(1e6)*.1),'quarter output and fixed resistance');assert.equal(run('trial.V[0]')>speed,speed<equilibrium,'the same funded output accelerates below its equilibrium and slows above it');}
});

test('full throttle keeps requesting real power at the old nominal maximum speed',()=>{
 const u=setup({velocity:[1000,0,0]});run('trialStep(.1)');near(u.propulsion.actualInputW,1e18);near(u.propulsion.actualThrustN,thrustN(1e18));near(run('trialMainOutput()'),1);/* PR #112 curve-B: was 1e18/k */near(engineHeatJ(u),u.propulsion.wasteHeatW*.1,'maintaining engine output accrues its source-attributed heat');
});

// 2026-12-21 #169 (fixture changed): the drag follows the reactor, so the equilibrium is no longer set by choosing the input; it is what each of the two reactors gives.
for(const rating of[1e18,4e18])test(`the equilibrium of a ${rating} W ship falls toward quarter speed at quarter paid output`,()=>{
 const k=drag(1e6,rating),nominal=gameA(rating)/k,u=setup({rating,maxSpeed:nominal,velocity:[nominal,0,0]}),calibration=JSON.stringify(u.p.motionResistance);
 run('trialStep(.5)');near(run('trial.V[0]'),nominal,'full output and drag balance without a velocity clamp');near(u.propulsion.actualInputW,rating);near(engineHeatJ(u),heatW(rating)*.5,'full output heat');
 /* PR #112 curve-B: quarter input gives the thrust share q (not .25), so the quarter equilibrium is nominal*q; heat is heatW(input) */
 const q=outputShare(rating*.25,rating);assert.ok(q>.25,'a lighter load converts more of its input');
 run('trialSetThrottle(.25);trialStep(.5)');const first=nominal*q+nominal*(1-q)*Math.exp(-k*.5);near(run('trial.V[0]'),first,'quarter output starts slowing continuously');assert.ok(first>nominal*q&&first<nominal);near(u.propulsion.actualInputW,rating*.25);near(run('trialMainOutput()'),q);
 const settle=10/k;run(`trialStep(${settle})`);near(run('trial.V[0]'),nominal*q+nominal*(1-q)*Math.exp(-k*(settle+.5)),'settled quarter output');assert.ok(Math.abs(run('trial.V[0]')/nominal-q)<.0003,'quarter funded output approaches its funded share of the full-output equilibrium');near(engineHeatJ(u),heatW(rating)*.5+heatW(rating*.25)*(settle+.5),'source heat follows actual full and quarter input');assert.equal(JSON.stringify(u.p.motionResistance),calibration,'reducing the throttle does not recalibrate or weaken drag');
 const before=run('trial.V[0]');run('trialSetThrottle(0);trialStep(1)');near(run('trial.V[0]'),before*Math.exp(-k),'idle coasts down with unchanged resistance');near(u.propulsion.actualInputW,0);near(run('trialMainOutput()'),0);assert.equal(JSON.stringify(u.p.motionResistance),calibration);
});

test('actual power shortage lowers the force-balance speed even with a full throttle command',()=>{
 const rating=2e18,k=drag(1e6,rating),nominal=gameA(rating)/k,settle=10/k,u=setup({rating,supply:rating*.5,maxSpeed:nominal,velocity:[nominal,0,0]}),calibration=JSON.stringify(u.p.motionResistance);
 run(`trialStep(${settle})`);const h=outputShare(rating*.5,rating);/* PR #112 curve-B: half input gives the thrust share h (was .5) and heatW(input) heat */near(run('trial.V[0]'),nominal*h+nominal*(1-h)*Math.exp(-k*settle),'half-funded terminal motion');near(u.propulsion.actualInputW,rating*.5);near(u.propulsion.actualThrustN,thrustN(rating*.5));near(run('trialMainOutput()'),h);near(engineHeatJ(u),heatW(rating*.5)*settle,'half-funded source heat');assert.equal(JSON.stringify(u.p.motionResistance),calibration);
});

test('a vessel above its nominal full-output equilibrium slows naturally instead of snapping to a ceiling',()=>{
 const rating=2e18,nominal=gameA(rating)/drag(1e6,rating),u=setup({rating,maxSpeed:nominal,velocity:[nominal+400,0,0]});run('trialStep(1)');near(run('trial.V[0]'),nominal+400*Math.exp(-drag(1e6,rating)),'overspeed decay');assert.ok(run('trial.V[0]')>nominal);near(u.propulsion.actualInputW,rating);near(run('trialMainOutput()'),1);
});

test('idle does not command a powered brake or a main-engine plume',()=>{
 const u=setup({tele:1,velocity:[100,20,-5]});run('trialStep(.1)');near(u.propulsion.actualInputW,0);near(u.propulsion.actualThrustN,0);near(run('trialMainOutput()'),0);near(run('trial.thrust'),0);assert.ok(run('tv.len(trial.V)')<Math.hypot(100,20,-5)&&run('trial.V[0]')>0/* 2026-12-21 #169 (expectation changed): the speed is read whole; with the field's small drag the turn of the way toward the nose adds more to V[0] than the drag takes */,'the small mass has only its passive resistance, not full reverse thrust');assert.ok(run('trial.P[0]')>10000);
});

// 2026-11-19 expectation changed with the user decision「他の艦に合わせる」(asked: the ship being flown kept its mass resistance
// without power while every other ship falls freely): a hull without power falls freely as its repulsorlift fades (C.liftStep,
// GRAVITY.liftFade), under the planet's gravity alone, whatever its mass. Before, this case expected the mass resistance and
// HULL_FALL.g on a disabled hull. The resistance on ships under way is still covered by the cases around this one.
const freeFall=(start,P,dt)=>{const lift=1-dt/C.GRAVITY.liftFade,g=C.planetGravity({center:[0,0,0],radius:0},P);return start.map((v,i)=>v+g[i]*(1-lift)*dt);};
test('large and small vessels without power fall freely alike, without the resistance of a ship under way',()=>{
 const start=[100,20,-5],P=[1e14,0,0],want=freeFall(start,P,10);
 for(const massKg of [1e11,1e4]){setup({supply:0,massKg,referenceMassKg:1e6,maxSpeed:1e6,tele:1,velocity:start});run('trial.P=[1e14,0,0];trialStep(10)');const v=plain(run('trial.V')),position=plain(run('trial.P'));
  for(let i=0;i<3;i++)near(v[i],want[i],'free fall, mass '+massKg);assert.ok(position[0]>1e14&&position[1]>0&&position[2]<0);}
});

test('weapon priority cannot preserve a heavy vessel speed using an unfunded throttle command',()=>{
 const u=setup({massKg:1e11,velocity:[1000,0,0],weaponCharging:true,mode:'weapons'});run('trialStep(.5)');assert.ok(run('trial.power.got.weapons')>0);near(u.propulsion.actualInputW,0,'no engine allocation');near(run('trialMainOutput()'),0,'no commanded-only plume');assert.ok(run('trial.V[0]')<1000,'weapon-funded coasting now slows');
});

test('power mode commands cannot override the fixed systems, weapons, navigation priority',()=>{
 const u=setup({weaponCharging:true});run("trial.on=true;trial.cine=null;trialSetThrottle(.373);trialCommand('pmode:propulsion');trialStep(.1)");
 assert.equal(run('trial.power.mode'),'balanced');near(u.propulsion.actualInputW,0,'weapon charging receives the finite source before navigation');assert.ok(run('trial.power.got.weapons')>0);
 for(const mode of['weapons','shields','overload']){run("trialCommand('pmode:"+mode+"');trialSetThrottle(.373);trialStep(.1)");near(run('trialThrottleCommand()'),.373);near(u.propulsion.actualInputW,0);near(run('trialMainOutput()'),0);}
});

// 2026-11-20 expectation changed with the user decision「緊急遮断でもリパルサーリフトは給電を続ける形。ただ長いと落ちる」(GRAVITY.liftHold,
// js/core.js liftCutOut / liftPowerless / liftStep, commit d81593e): a plant shut down by a thermal cut-out (heat state online===false,
// which is this case) keeps its lift fed for GRAVITY.liftHold (300 s). While it is held the hull does not fall: it drifts on and
// slows with the mass resistance, as the fleet model has it for every other ship held by its lift (fleetTick: "held by its lift: it
// drifts on and slows"). Before (2026-11-19) this case expected free fall from the first step: V stayed [100,10,0]; it is now
// 100·e^(-rate·0.5) = 96.953, 9.6953. The free fall is still checked, after the hold has run out. Engine output and steering
// are suppressed throughout, as before. (The fixture's planet has no gravity, so free fall here means: no resistance.)
test('thermal blackout suppresses engine output and steering; the lift holds for GRAVITY.liftHold, then the hull falls freely',()=>{
 const u=setup({massKg:1e11,velocity:[100,10,0],thermal:false});run('trial.stickX=1;trialStep(.5)');near(u.propulsion.actualInputW,0);near(run('trialMainOutput()'),0);assert.deepEqual(plain(run('trial.w')),[0,0,0]);
 assert.equal(C.GRAVITY.liftHold,300);assert.equal(u.lift,1,'the lift is held through the cut-out');near(u.liftHold,.5,'time in the cut-out');assert.equal(C.liftPowerless(u),false);
 {/* 2026-12-22 #169 (expectation changed; user「シールドがある機体と同様の抵抗率。そもそも反応炉の10倍としてシールド有り無しに関わらず掛ける」): without power the ship keeps the resistance of its own design's field, drag(m); was the whole k(m), rate(m) */const e=Math.exp(-drag(1e11)*.5),want=[100*e,10*e,0];for(let i=0;i<3;i++)near(run(`trial.V[${i}]`),want[i],'2026-11-20: held by its lift, a blacked-out hull drifts on and slows with the mass resistance');}
 u.liftHold=C.GRAVITY.liftHold;const v0=plain(run('trial.V')),p0=plain(run('trial.P'));run('trial.stickX=1;trialStep(.5)');assert.equal(C.liftPowerless(u),true);assert.ok(u.lift<1,'the hold has run out: the lift fades');near(u.propulsion.actualInputW,0);near(run('trialMainOutput()'),0);assert.deepEqual(plain(run('trial.w')),[0,0,0]);
 {const want=freeFall(v0,p0,.5);for(let i=0;i<3;i++)near(run(`trial.V[${i}]`),want[i],'2026-11-19: a blacked-out hull falls freely (it kept its mass resistance before the decision above)');}
});

test('steering-only power is not rendered as forward main-engine thrust',()=>{
 const u=setup({tele:1});run('trial.stickX=1;trialStep(.1)');assert.ok(u.propulsion.actualInputW>0,'a real propulsion allocation funds steering');assert.ok(run('Math.abs(trial.w[0])')>0);near(run('trialMainOutput()'),0);near(run('trial.thrust'),0);assert.deepEqual(plain(run('trial.V')),[0,0,0]);
});

test('partial electrical supply limits both actual thrust and exhaust below the requested full output',()=>{
 const u=setup({supply:2.5e17});run('trialStep(.1)');near(u.propulsion.actualInputW,2.5e17);near(u.propulsion.actualThrustN,thrustN(2.5e17));near(run('trialMainOutput()'),outputShare(2.5e17));near(run('trial.thrust'),outputShare(2.5e17));/* PR #112 curve-B: were 2.5e17/k, .25 and .25 */
});

test('actual draw payload receives funded main-engine output instead of speed or steering allocation',()=>{
 for(const row of [{tele:2,expected:outputShare(2.5e17)/* PR #112 curve-B: was .25 */},{tele:5,expected:1},{tele:1,expected:0},{tele:1,steer:true,expected:0},{tele:5,supply:0,expected:0}]){
  setup({tele:row.tele,supply:row.supply??1e18,velocity:[500,0,0]});run(`trial.stickX=${row.steer?1:0};trialStep(.1);Object.assign(trial,{on:true,paused:true,last:1000,hud:1000,asset:{key:'actual-engine-draw'},camMode:'chase',targets:[],turrets:[],jump:null});glowEase.clear();trialLoop(1001)`);
  near(run('drawnFrame.fleet[0].glow'),row.expected,'actual renderer input');assert.ok(run('renderHealth.frames')>0);
 }
});

test('reverse output uses paid propulsion and changes the acceleration direction',()=>{
 const u=setup({tele:0});run('delete trial.throttle;trialStep(.1)');near(u.propulsion.actualInputW,2.5e16);assert.ok(run('trial.V[0]')<0);near(run('trialMainOutput()'),outputShare(2.5e16));/* 2026-12-31 (user「10分の1で」, docs/astern-tenth-2026-12-31.md): was 2.5e17, a quarter of the full output; astern it is a quarter of the tenth *//* PR #112 curve-B: was .25 */near(engineHeatJ(u),u.propulsion.wasteHeatW*.1,'reverse propulsion heat');
});

test('position and velocity agree across frame partitions under constant output and resistance',()=>{
 setup({velocity:[500,10,-2],tele:3});run('trialStep(1)');const a=plain(run('({P:trial.P,V:trial.V})'));
 setup({velocity:[500,10,-2],tele:3});run('for(let i=0;i<100;i++)trialStep(.01)');const b=plain(run('({P:trial.P,V:trial.V})'));
 for(const k of ['P','V'])for(let i=0;i<3;i++)near(a[k][i],b[k][i],`${k}${i} partition`,5e-9/* 2026-12-22 #184 (tolerance changed; answer「5倍速く」): was 1e-9 when the engines added 9.9 m/s in the second; they add 48.9 now, and one step against a hundred differs by 7.7e-7 m/s (1.2e-7 before): 1.6e-8 and 1.2e-8 of what they add */);
});

test('the HUD velocity is recomputed after the planetary floor removes inward motion',()=>{
 setup({tele:1,velocity:[-1,0,0]});run('testFloor=10;trial.P=[10,0,0];trial.R=[-1,0,0,0,1,0,0,0,-1];trialStep(.1)');assert.deepEqual(plain(run('trial.P')),[10,0,0]);assert.deepEqual(plain(run('trial.V')),[0,0,0]);near(run('trial.vf'),0);
});

test('direct output drives actual automatically wired hardware and retains its fuel and heat ledgers',()=>{
 const {soloTrialDesign}=require('./helpers/solo-trial-design.cjs'),design=soloTrialDesign(C);C.syncCompartments(design);C.remount(design);C.syncCompartments(design);const stats=C.computeStats(design),profile=C.fleetProfile(stats,design.name,design);
 setup();cx.hardwareProfile=profile;run('trial.p=hardwareProfile;trial.battle=null;trial.systemsUnit=null;trialSetThrottle(1);trial.V=[0,0,0];trialStep(.1)');const unit=run('trial.systemsUnit');assert.ok(unit.propulsion.actualInputW>0);assert.ok(unit.propulsion.actualThrustN>0);assert.ok(run('trialMainOutput()')>0);assert.ok(C.shipFuelState(unit).consumedKg>0);assert.ok(accountedHeatJ(unit)>0,'source-attributed or already-solved heat is retained before and after the thermal interval');
 const fuel=C.shipFuelState(unit).consumedKg;run('trialSetThrottle(0);trialStep(.1);trialSetThrottle(.25);trialStep(.1)');assert.equal(run('trial.systemsUnit'),unit);assert.ok(C.shipFuelState(unit).consumedKg>fuel);/* 2026-11-16 PR #112 (curve-B engine waste): quarter input gives more than a quarter of the rated thrust, so the plume bound is the
    funded thrust share at a quarter of each engine's input (C.engineOperatingPoint) rather than .25 */
 const quarterShare=unit.p.propulsion.engines.reduce((n,e)=>n+C.engineOperatingPoint(e,.25*e.availableInputW).actualThrustN,0)/unit.p.propulsion.ratedThrustN;assert.ok(run('trialMainOutput()')>0&&run('trialMainOutput()')<=quarterShare+1e-8,run('trialMainOutput()')+' > '+quarterShare);
});

test('zero-throttle flight follows the actual three-dimensional nose with mass-dependent inertia and no invented thrust',()=>{
 const maximumRate=8,smallRate=Math.LN2/.3,largeRate=Math.LN2/90,smallMass=C.ENGINE_CONVERSION.referenceSmallMassKg,largeMass=C.ENGINE_CONVERSION.referenceLargeMassKg,exponent=Math.log((maximumRate/largeRate-1)/(maximumRate/smallRate-1))/Math.log(largeMass/smallMass),pivot=smallMass/Math.pow(maximumRate/smallRate-1,1/exponent),duration=.4,angles=[];
 for(const massKg of[1e4,1e11]){
  const u=setup({massKg,tele:1,velocity:[100,0,0]}),dragK=drag(massKg),alignment=maximumRate/(1+Math.pow(massKg/pivot,exponent)),theta=t=>Math.PI/2*Math.exp(-alignment*t),velocity=t=>[Math.sin(theta(t)),Math.cos(theta(t)),0].map(x=>x*100*Math.exp(-dragK*t));
  // The ship points upward while its stale fleet yaw still points along X.
  // The actual trial frame, rather than the camera or old yaw, owns the nose.
  run('trial.R=[0,1,0,0,0,1,1,0,0];trialStep(.4)');
  const expected=velocity(duration);for(let i=0;i<3;i++)near(run(`trial.V[${i}]`),expected[i],'zero-throttle nose direction');
  const steps=2048,h=duration/steps,displacement=[0,0,0];for(let j=0;j<=steps;j++){const weight=j===0||j===steps?1:j%2?4:2,v=velocity(j*h);for(let i=0;i<3;i++)displacement[i]+=weight*v[i]*h/3;}
  for(let i=0;i<3;i++)near(run(`trial.P[${i}]`),[10000,10000,0][i]+displacement[i],'curved path follows the changing velocity');
  near(run('tv.len(trial.V)'),100*Math.exp(-dragK*duration),'alignment preserves speed apart from existing resistance');near(u.propulsion.actualInputW,0);near(run('trialMainOutput()'),0);angles.push(Math.atan2(expected[0],expected[1]));
 }
 assert.ok(angles[0]<angles[1],'small vessels align faster while large vessels retain more of their old direction');
});
