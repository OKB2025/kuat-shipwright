// Gun stages 1b and 2 in the trial (2026-11-29): a turbolaser faster than a frame fires at its rate whatever the frame rate; a gun the
// ship does not direct sees out to Core.FIRE_CONTROL.visualM; the switched guns follow the flown ship's order. The harness is
// tests/capital-turret-trial.cjs's (the real trialGunnery on a placed ball turret).
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict'),{test}=require('node:test');
const root=path.resolve(process.env.KS_TEST_ROOT||path.join(__dirname,'..')),app=fs.readFileSync(process.env.KS_TRIAL_APP_SOURCE||path.join(root,'js/app.js'),'utf8'),cx=vm.createContext({console,performance:{now:()=>0}}),run=code=>vm.runInContext(code,cx),plain=v=>JSON.parse(JSON.stringify(v));
for(const file of ['data/reference.js','data/imperial2.js','data/fleet.js','js/core.js','js/gfx.js'])vm.runInContext(fs.readFileSync(path.join(root,file),'utf8'),cx,{filename:file});
function section(start,end){const a=app.indexOf(start),b=app.indexOf(end,a+start.length);assert.ok(a>=0&&b>a,start);run(app.slice(a,b));}
run(`const C=Core,G=Gfx,TT_J=C.TT,trial={};Math.random=()=>.5;
 // Resolve the real unit for the isolated gunnery loop's defence policy.
 const trialSystemsUnit=()=>trial.battle?.me||trial.systemsUnit||null;
 let aimPoint=[10000,0,0],threat=null,deployments={};
 const TRIAL_GUN={boltSpeed:4500,range:40000,maxBolts:2400,hitsToKill:10};
 const toast=()=>{},trialAim=()=>({point:aimPoint,lock:null}),trialDronesStep=()=>{},trialGunTarget=()=>null,trialThreats=()=>threat?[threat]:[],trialPdPick=()=>threat,trialPowerStep=()=>{},trialSalvoPlan=()=>null,trialMissiles=()=>{},escortsFire=()=>{},trialPilotThreats=()=>[],trialAllyOnLine=()=>false,trialCraftGasReady=()=>true,trialCraftGasTake=()=>true,sndAt=()=>{},sndGun=()=>'',sndFac=()=>'',sndPilotGun=()=>'',trialFoilDeployments=()=>deployments;
`);
section('const tv=','function trialProfile(');
section('const TRIAL_PILOT_CYCLE=','// opts.design');
for(const line of app.split('\n'))if(line.startsWith('const spaceAtt=new WeakMap(),m3Mul='))run(line);
section('function authoredTurretPose(','function trialAim(');
section('function trialFoilBase(','// These consumables');
section('function trialIntercept(','// The enemy a fixed battery');
for(const line of app.split('\n'))if(line.startsWith('const TRIAL_PD=')||line.startsWith('const trialPdColor='))run(line);
section('function trialPdBoltHit(','// Small craft and missiles a pilot');
section('function trialShotGeometry(','// Missiles leave');section('function trialTrackBolt(','// Fixed barrels never turn toward a target.');/* 2026-11-25 fixture changed (no expectation changed): trialGunnery now calls trialTrackBolt (the X-wing nozzle; user「Xウィング型のアンテナっぽいノズルをつけるとロックオン標的に対して数度動いて当てれるようになる」) and the pilot's guns take their order from trialPilotFiringOrder / gunFiringSequence (js/app.js), which lie outside the sections extracted above; this adds those three functions. */
run(`function setup(k='ball720',frame={a:2},pitch=42,foil=false,pd=false,yaw=.2,elevation=3*Math.PI/180){
 if(frame.tilt)frame={...frame,tilt:C.norm(frame.tilt)};
 const f={id:7,k,p:[100,40,15],a:2,assetYaw:31,assetPitch:pitch,float:false,...frame},ship=C.newShip({assembly:true,L:200,W:200,H:100},'Actual ball trial aiming');ship.parts=[];ship.fits=[f];ship.detail=0;
 const geometry=G.fleetGeometry(ship,{trial:true}),raw=geometry.turrets.find(t=>t.id===f.id);if(!raw?.authored)throw Error('No physical authored gun');
 Object.assign(trial,{systemsUnit:{p:{modules:[]}},craft:false,p:{len:200},asset:{geometry},P:[1000,2000,-3000],V:[0,0,0],R:[0,0,1,0,1,0,-1,0,0],gunMode:'free',fire:false,fireKey:false,fireTap:0,jump:null,battle:null,energy:{E:1e8,cap:1e8},gun:{shots:0,hits:0,kills:0},bolts:[],missiles:[],fx:[],targets:[],rays:{busy:true,last:0}});
 const t=trialTurretState(raw);t.rateRad=1e6;t.charge=1;trial.turrets=[t];threat=null;deployments={};
 if(foil){const wing={id:'pitch-wing',pivot:[30,12,5],axis:'x',open:0,stow:65,sg:1};geometry.foils=[wing];t.foilId=wing.id;deployments[wing.id]=.4;trialPoseFoilMounts();}
 const native=C.aimAuthoredTurret(raw.authored,yaw,elevation),desired=t._foilTransform?t._foilTransform.direction(native.fw):native.fw;
 const origin=trialApply(trial.R,tv.sub(t.origin,geometry.center));aimPoint=tv.add(origin,trialApply(trial.R,desired),100000);t.clear=true;t.clearDir=desired.slice();
 if(pd){t.pdCapable=true;t.dualPurpose=false;threat={kind:'missile',pos:tv.add(trial.P,aimPoint),vel:[0,0,0],alive:true};}
 return {fit:f,t,raw,geometry,desired,native};
}
`);
const near=(a,b,e=1e-6)=>assert.ok(Math.abs(a-b)<=e,`${a} != ${b}`),vector=(a,b,e)=>a.forEach((v,i)=>near(v,b[i],e));


function volleysIn(seconds,dt,cycle){run(`globalThis.q=setup("ball720",{a:2},42);trial.turrets[0].cycle=${cycle};trial.turrets[0].fed=true;trial.turrets[0].reload=0;trial.fire=true;globalThis.v0=trial.gun.shots;for(let x=0;x<${seconds}-1e-9;x+=${dt})trialGunnery(${dt});`);return run('(trial.gun.shots-v0)/Math.max(1,trial.turrets[0].barrels||1)');}
test('a turbolaser faster than a frame fires at its own rate at 60 and at 30 frames a second',()=>{
 const a=volleysIn(1,1/60,.005),b=volleysIn(1,1/30,.005),c=volleysIn(1,1/60,.025),d=volleysIn(1,1/30,.025);
 assert.ok(Math.abs(a-200)<=10,'about 200 a second at 60 fps (the period carries +0.5% of jitter): '+a);assert.ok(Math.abs(b-a)<=4,'the same at 30 fps: '+b);
 assert.ok(Math.abs(c-40)<=2,'a 0.025 s gun at 60 fps (once every 1.5 frames): '+c);assert.ok(Math.abs(d-c)<=2,'and at 30 fps: '+d);
});
test('the switched guns follow the flown ship\'s order and a trench row sees 2 km',()=>{
 run('globalThis.q=setup("ball720",{a:2},42);trial.systemsUnit={p:{modules:[]},order:{}}');
 assert.equal(run('trialGunSwitchOn({manualFire:true})'),false,'the bow gun starts off in the trial');assert.equal(run('trialGunSwitchOn({ionOnly:true})'),true,'the ion guns start on');
 run('trial.systemsUnit.order={heavy:"on",ion:"off"}');assert.equal(run('trialGunSwitchOn({manualFire:true})'),true);assert.equal(run('trialGunSwitchOn({ionOnly:true})'),false);
 run('trial.systemsUnit={p:{modules:[],surface:{mounts:[{id:7,controlled:false,trenchAggregate:true/* 2026-12-25 (user「主砲管制枠の機能を無くす」, docs/main-gun-choice-2026-12-25.md): only a trench row is laid by eye alone */,gun:1,ion:0}]}},order:{}};trial.p=trial.systemsUnit.p');const st=plain(run('trialFireControlState({id:7},C.FITS.ball720,false)'));assert.equal(st.controlled,false);assert.equal(st.eyeM,run('C.FIRE_CONTROL.visualM'));
});
