// 2026-12-04 X-3, review follow-up (regression review: the emergency stop was tested only by calling trialEmergencyDeparture on a jump
// set up by hand). The trial's jump flown frame by frame through trialJumpStep (the harness of tests/hyperspace-trial-physics.cjs, with the
// departure's functions and spaceDepartEscorts taken from app.js): the spool, the burst, and 0.5 s into it the stop when a ship of
// another side lies on the line; the burst on to the tunnel when none does; the battle's ships of our side leave only as the burst
// begins and come back when the jump is cancelled or stopped.
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict'),{test}=require('node:test');
const root=path.resolve(process.env.KS_TEST_ROOT||path.join(__dirname,'..')),app=fs.readFileSync(path.join(root,'js/app.js'),'utf8'),cx=vm.createContext({console,Math}),run=s=>vm.runInContext(s,cx);
for(const f of['data/reference.js','data/imperial2.js','data/fleet.js','js/core.js'])run(fs.readFileSync(path.join(root,f),'utf8'));
const C=run('Core');C.HEAT.qAllowJPerKg=1e25;
function fn(name){const m=new RegExp('function '+name+'\\s*\\(').exec(app);assert.ok(m,name);for(let i=app.indexOf('}',m.index);i>=0;i=app.indexOf('}',i+1)){const s=app.slice(m.index,i+1);try{new vm.Script(s);return s;}catch{}}assert.fail(name);}
// A one-line top-level `const NAME=...;` of app.js, taken as written (JUMP/SUBLIGHT/LIGHT, trialCoasting, trialTunnelLeft) so the fixture cannot drift from the app.
function decl(name){const m=new RegExp('^const '+name+'=.*;$','m').exec(app);assert.ok(m,name);new vm.Script(m[0]);return m[0];}
run(`const C=Core,TT_J=C.TT,trial={},tv={add:(a,b,k=1)=>a.map((v,i)=>v+b[i]*k),sub:C.sub,scale:C.mul,dot:C.dot,len:C.len,norm:C.norm,cross:C.cross},TRIAL_TELEGRAPH=[['reverse',-.25],['idle',0],['quarter',.25],['half',.5],['three-quarter',.75],['full',1]];
const trialRateBase=()=>({tau:1}),trialMaxRates=()=>[1,1,1],trialStickInput=()=>({x:0,y:0}),trialAttitude=()=>({bank:0,pitch:0,f:[1,0,0],u:[0,1,0],r:[0,0,1]}),trialCol=(r,i)=>r.slice(i*3,i*3+3),trialFrame=(f,u)=>[...f,...u,...C.norm(C.cross(f,u))],trialApply=(r,v)=>[0,1,2].map(i=>r[i]*v[0]+r[i+3]*v[1]+r[i+6]*v[2]),trialSpaceHold=()=>false/* 2026-12-04 fixture changed (no expectation changed): the trial step now holds the ship at the edge of the system space (js/app.js trialSpaceHold, #14); these checks fly far from any edge */,trialSys=()=>({planet:{radius:0},floor:0}),toast=()=>{},trialRot=(v,a,t)=>C.add(C.add(C.mul(v,Math.cos(t)),C.mul(C.cross(a,v),Math.sin(t))),C.mul(a,C.dot(a,v)*(1-Math.cos(t))));
function trialSetThrottle(v){trial.throttle=C.clamp(v,0,1);trial.tele=v===.25?2:v>0?5:1;}
const SYSTEMS=Object.fromEntries(Galaxy.SYSTEMS.map(s=>[s.key,{name:s.name}])),ESC_JUMP={gap:()=>0},escOrder=es=>es;
const trialBoxOnLine=()=>false,trialIntercept=()=>null,TRIAL_GUN={boltSpeed:100000},sndAt=()=>{};
const R=Rts,trialJumpBar=()=>null/* the bar is tested in tests/trial-jump-bar.cjs: this fixture has no scene */,trialHyperClass=()=>1,trialJumpSecs=()=>10,trialDurText=()=>'',trialMapShow=()=>{},spaceCineEnd=()=>{},spaceLog=(t,u)=>logs.push(t),logs=[],trialReversion=()=>{},shotSoon=()=>{},spaceWithdraw=()=>{},trialArrive=()=>{},spaceShowResult=()=>{},escortHyperFx=()=>{};
function trialGunnery(dt){trialPowerStep(dt,0);}
`);
for(const n of['JUMP','trialCoasting','trialTunnelLeft','trialApplyT','SPACE_RULES'])run(decl(n));
const begin=app.indexOf('function trialSystemsUnit(){'),end=app.indexOf('// ---- gunnery ----',begin);assert.ok(begin>=0&&end>begin);run(app.slice(begin,end));
for(const n of['trialHyperReady','trialPowerStep','escortSystemsUnit','escortPowerStep','escortsStep','escortsDropLost'/* 2026-12-07 fixture changed (no expectation changed): escortsStep drops an escort lost to its shield refill (js/app.js escortsDropLost) */,'escortsFire','trialJumpCommitted','trialCancelJump','trialBattleWorld','trialAlliesAlong','trialDepartureFoe','trialDepartureBlock','trialHyperImpact','trialEmergencyDeparture','spaceDepartEscorts','trialHyperspaceReadiness','trialJump','trialSublight','trialJumpStep','trialJumpReadiness','trialJumpReadinessText','trialHyperText'])run(fn(n));
const plain=x=>JSON.parse(JSON.stringify(x)),near=(a,b)=>assert.ok(Number.isFinite(a)&&Math.abs(a-b)<=Math.max(1,Math.abs(b))*1e-9,`${a} != ${b}`);
// Independent of Core: the speed of light, the 0.5c entry target of the user decision (2026-11-17), and the exact relativistic
// kinetic energy (gamma-1)mc^2 written without cancellation at low speed.
const LIGHT_MPS=299792458,HALF_C=LIGHT_MPS/2,MASS=1e6,KE=(m,v)=>{const b2=(v/LIGHT_MPS)**2;return m*v*v/((1-b2)*(1+1/Math.sqrt(1-b2)));};
function profile(){const M=MASS,P=1e18,K=C.engineConversionCoefficient(M),a=P/K/M;return{profileVersion:C.FLEET_PROFILE_VERSION,hp:1e12,len:50,width:20,height:10,hyperClass:1,maxSpeed:777,accel:123,turnRate:.1,D:0,wCap:0,crewNeed:0,crewMax:0,modules:[{k:'reactor',part:1,port:'p1',domain:'main',size:1,share:1},{k:'engine',part:2,port:'p2',domain:'main',size:1,share:1,powerConnected:true},{k:'hyper',part:3,port:'p3',domain:'main',size:1,share:1,powerConnected:true}],grid:{P,Pgen:P,fixed:0,cooling:0,De:P,Ds:0,Dw:0,powerPaths:[{from:'p1',to:'p2',cap:P,ok:true}]},propulsion:{version:C.PROPULSION_MODEL_VERSION,massKg:M,ratedThrustN:P/K,ratedAccelMps2:a,accelerationLimitMps2:a,engines:[{id:2,machineryId:2,moduleIndex:1,powerNode:'p2',heatNode:'p2',domain:'main',valid:true,available:true,connected:true,outletAvailable:true,driveProfileId:'standard',machineryShape:'cylinder',machineryLengthM:2,machineryRadiusM:1,effectiveMachineryVolumeM3:2*Math.PI,ratedInputW:P,ratedThrustN:P/K,wattsPerNewton:K,direction:[1,0,0],pathCapacityW:P}]}};}
function setup(){const p=profile(),u=C.fleetUnit('jump-paid','jump-paid',p);u._profile=p;C.heatInit(u);cx.fixture=u;cx.fixtureProfile=p;run(`Object.assign(trial,{on:true,p:fixtureProfile,battle:{me:fixture},systemsUnit:null,asset:{stats:{hyperClass:1}},sysKey:'coruscant',energy:{E:0,cap:0},powerMode:'balanced',P:[10000,10000,0],V:[0,0,0],R:[1,0,0,0,1,0,0,0,1],w:[0,0,0],tele:2,throttle:.25,keys:new Set(),rudder:0,level:false,craft:false,t:0,vf:0,dust:{H:1,pos:new Float32Array(0)},rec:{top:0},engF:0,thrust:0,thrustWant:0,bolts:[],missiles:[],fx:[],wrecks:[],vbolts:[],escorts:[],jump:null});`);return u;}
function escortFixture(key,state){const p=profile(),e=C.fleetUnit(key,key,p);e._profile=p;cx.escortUnit=e;cx.escortProfile=p;cx.escortState=state;run(`trial.escorts=[{key:${JSON.stringify(key)},p:escortProfile,powerUnit:escortUnit,R:trial.R.slice(),...escortState}]`);return e;}
function charge(u,k=1){u.hyperE=C.hyperUnitNeedJ(u)*k;return u.hyperE;}
function start(){run("trialJump('kuat')");assert.equal(run('trial.jump?.phase'),'spool');}
function tick(dt=.05){run(`escortsStep(${dt});if(trialCoasting())trialSublight(${dt});else if(trial.jump?.phase==='spool')trialStep(${dt});trialJumpStep(${dt});`);}
// The flown fixture ship at [10000,10000,0] heading +x, in a battle whose frame is the trial's (O 0, E 1); a ship of the battle's
// enemy (a CR-90) and one of our side as given.
function battle(foePos,allyPos){const u=setup();u.team=0;u.manual=true;u.pos=[10000,10000,0];u.velocity=[0,0,0];
 const cr=()=>plain(run('YardFleetData.designs.cr90.p')),units=[u];
 if(foePos){const f=C.fleetUnit('foe','cr90',cr(),1);f.pos=foePos;f.velocity=[0,0,0];units.push(f);}
 if(allyPos){const a=C.fleetUnit('ally','cr90',cr(),0);a.pos=allyPos;a.velocity=[0,0,0];units.push(a);}
 cx.battleUnits=units;run(`trial.battle={me:fixture,b:{units:battleUnits,time:0},O:[0,0,0],E:[1,0,0,0,1,0,0,0,1],acc:0};`);charge(u);return u;}
const unit=id=>run(`trial.battle.b.units.find(x=>x.id===${JSON.stringify(id)})`);
const hurt=u=>JSON.stringify([u.hp,u.sec,u.zi]);
test('a ship of another side on the line: spool, burst, and 0.5 s into the burst the stop, flown through trialJumpStep',()=>{
 const u=battle([3e6+10000,10000,0],[10000,10000,30000]),H=run('R.HYPER_SPACE'),foe0=hurt(unit('foe')),me0=hurt(u);start();
 let phase='spool',spoolT=0,block=null,from=null;
 for(let i=0;i<200&&run('trial.jump');i++){if(phase==='spool')spoolT+=.05/* the frames that began in the spool */;tick();const p=run('trial.jump?.phase');
  if(p==='spool'){assert.equal(unit('ally').depart,undefined,'no ship of our side leaves while the drive spools');}
  if(p==='enter'&&phase==='spool'){block=run('trial.jump.block');from=plain(run('trial.jump.burstFrom'));assert.ok(block?.foes.has('me'),'the line judged as the burst begins');assert.ok(unit('ally').depart,'the ship of our side leaves as the burst begins');assert.deepEqual(plain(run('trial.jump.departed')),['ally']);}
  if(p==='enter')assert.ok(run('trial.jump.t')<.5+1e-9,'cut short at 0.5 s');if(p)phase=p;}
 assert.equal(phase,'enter','the jump ended in the burst');assert.equal(run('trial.jump'),null,'the jump is off');assert.ok(spoolT>=run('JUMP.spool')-1e-9);
 const P=plain(run('trial.P'));assert.ok(Math.abs(P[0]-(3e6+10000))<1e-6&&P[1]===from[1]&&P[2]===from[2],'stopped level with the ship in the way (x 3,010,000 m), on its line from where its burst began: '+P);assert.deepEqual(plain(run('trial.V')),[H.residual,0,0]);
 assert.equal(u.hyperE,0);assert.equal(u.hyperBurst,undefined);const h=C.heatOf(u);assert.ok(h.qJ>=h.capacityJ*H.heat*(1-1e-9));
 // Physics review 2026-12-04 (this PR's own test, changed with the fix): the flown ship's blow is not given at the stop but in the battle's
 // next step (C.fleetTick, u.hyperImpact), merged with the push of the same pair into one blow at the larger closing speed (Rts moveShips).
 assert.equal(block.foes.get('me').impact,0,'the flown ship\'s blow is left to the battle\'s step');assert.deepEqual(plain(u.hyperImpact),{by:'foe',vn:H.impact},'its line runs through that ship');
 assert.equal(hurt(unit('foe')),foe0,'no damage before the step');assert.equal(hurt(u),me0);
 assert.deepEqual(plain(u.pos),plain(run('trial.P')),'the battle unit is at the flown ship\'s new place');
 const b=Object.assign(run('trial.battle.b'),C.fleetBattle(run('trial.battle.b.units'),false));C.fleetTick(b,run('SPACE_RULES.step'),{rules:run('SPACE_RULES'),radial:true,gravity:false});
 assert.equal(u.hyperImpact,undefined,'taken in the step');const pair=b.bumps.filter(x=>[x.a,x.z].includes('foe')&&[x.a,x.z].includes(u.id));
 assert.equal(pair.length,1,'one blow for the pair');assert.equal(pair[0].vn,H.impact,'at the impact speed');assert.notEqual(hurt(unit('foe')),foe0,'the ship in the way is damaged');assert.notEqual(hurt(u),me0,'so is the flown ship');
 const a=unit('ally');assert.equal(a.depart,undefined);assert.equal(!!a.absent,false,'the ship of our side is back');
});
test('no ship in the way: the burst runs on to the tunnel and the ships of our side go',()=>{
 battle(null,[10000,10000,30000]);start();let seen=new Set();
 for(let i=0;i<200&&run('trial.jump')&&run('trial.jump.phase')!=='tunnel';i++){tick();seen.add(run('trial.jump?.phase'));}
 assert.equal(run('trial.jump.phase'),'tunnel');assert.ok(seen.has('enter'));assert.equal(run('trial.jump.block'),null);assert.ok(unit('ally').depart||unit('ally').absent,'it left with the flown ship');
});
test('a ship of another side 5 km beside the line: the stop without a blow',()=>{
 const u=battle([3e6+10000,10000,5000]),foe0=hurt(unit('foe')),me0=hurt(u);start();let block=null;
 for(let i=0;i<200&&run('trial.jump');i++){tick();if(!block&&run('trial.jump?.block'))block=run('trial.jump.block');}
 assert.equal(run('trial.jump'),null);assert.equal(block.foes.get('me').impact,undefined);assert.equal(hurt(unit('foe')),foe0);assert.equal(hurt(u),me0);
});
test('a cancel in the burst brings the ships of our side back; one in the spool finds none gone',()=>{
 battle(null,[10000,10000,30000]);start();for(let i=0;i<10;i++)tick();assert.equal(run('trial.jump.phase'),'spool');run('trialCancelJump(true)');assert.equal(unit('ally').depart,undefined);assert.equal(!!unit('ally').absent,false);
 start();for(let i=0;i<200&&run('trial.jump.phase')!=='enter';i++)tick();for(let i=0;i<6;i++)tick();assert.equal(run('trial.jump.phase'),'enter');assert.ok(unit('ally').depart,'leaving');
 run('trialCancelJump(true)');assert.equal(run('trial.jump'),null);assert.equal(unit('ally').depart,undefined);assert.equal(!!unit('ally').absent,false);assert.equal(!!unit('ally').hidden,false);
});
