const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict'),{test}=require('node:test');
const root=path.resolve(process.env.KS_TEST_ROOT||path.join(__dirname,'..')),app=fs.readFileSync(path.join(root,'js/app.js'),'utf8');
const context=vm.createContext({console,performance:{now:()=>0}}),run=code=>vm.runInContext(code,context),plain=v=>JSON.parse(JSON.stringify(v));
for(const file of ['data/reference.js','data/imperial2.js','data/fleet.js','js/core.js','js/gfx.js'])vm.runInContext(fs.readFileSync(path.join(root,file),'utf8'),context,{filename:file});
function section(start,end){const a=app.indexOf(start),b=app.indexOf(end,a+start.length);assert.ok(a>=0&&b>a,start);run(app.slice(a,b));}
run(`
const C=Core,G=Gfx,TT_J=C.TT,trial={},notices=[],sounds=[],powerDemands=[];
// The isolated gunnery harness resolves the same live unit as the app.
const trialSystemsUnit=()=>trial.battle?.me||trial.systemsUnit||null;
Math.random=()=>.5;
let aimPoint=[10000,0,0],salvo=null;
const TRIAL_GUN={boltSpeed:4500,range:40000,maxBolts:2400,hitsToKill:10};
const toast=s=>notices.push(s),trialAim=()=>({point:aimPoint,lock:null}),trialDronesStep=()=>{},trialGunTarget=()=>null,trialPowerStep=(_dt,demand)=>powerDemands.push(demand),trialSalvoPlan=()=>salvo,trialMissiles=()=>{},escortsFire=()=>{},trialPilotThreats=()=>[],sndAt=(...a)=>sounds.push(a),sndGun=()=>'',sndFac=()=>'',sndPilotGun=()=>'';
function makeFit(k='claser',extra={}){return {id:1,k,p:[0,0,0],a:2,ped:0,base:0,low:0,float:false,...extra};}
function stateFromFit(f){
 const ship=C.newShip({L:12,W:8,H:4,assembly:true});ship.parts=[];ship.fits=[f];
 const t=G.fleetGeometry(ship,{trial:true}).turrets.find(t=>t.id===f.id);if(!t)throw Error('No trial weapon '+f.k);
 const s=trialTurretState(t);s.clear=true;s.clearDir=s.fw.slice();s.charge=1;return s;
}
function reset(k='claser',extra={}){
 notices.length=0;sounds.length=0;powerDemands.length=0;aimPoint=[10000,0,0];salvo=null;
 Object.assign(trial,{on:true,craft:true,spectate:false,paused:false,p:{len:12,energyModel:{version:1}},asset:{stats:{craftSystems:{v:1,managed:true,crew:1,suitSeats:0,lifeSupportHours:1,laserUnits:1,laserGasSeconds:100}},geometry:{center:[0,0,0],targetRadius:5,paint:'republic'}},P:[0,0,0],V:[0,0,0],R:[1,0,0,0,1,0,0,0,1],gunMode:'free',fire:true,fireKey:false,fireTap:0,jump:null,battle:null,energy:{E:1000,cap:1000},gun:{shots:0,hits:0,kills:0},bolts:[],emitted:[],seenBolts:new WeakSet(),missiles:[],fx:[],targets:[],rays:{busy:true,last:0}});
 trial.turrets=[stateFromFit(makeFit(k,extra))];trialCraftSystemsReset();
}
function advance(duration,dt=.001){for(let i=0;i<Math.round(duration/dt);i++){trialGunnery(dt);for(const b of trial.bolts)if(!trial.seenBolts.has(b)){trial.seenBolts.add(b);trial.emitted.push(b);}}}
`);
section('const tv=','function trialProfile(');
section('const TRIAL_PILOT_CYCLE=','// opts.design');
section('function authoredTurretPose(','function trialAim(');
section('const TRIAL_PD=','// Small craft and missiles a pilot');
section('function trialCraftSystemsSpec()','function trialReset()');
section('function trialShotGeometry(','// Missiles leave');section('function trialTrackBolt(','// Fixed barrels never turn toward a target.');/* 2026-11-25 fixture changed (no expectation changed): trialGunnery now calls trialTrackBolt (the X-wing nozzle; user「Xウィング型のアンテナっぽいノズルをつけるとロックオン標的に対して数度動いて当てれるようになる」) and the pilot's guns take their order from trialPilotFiringOrder / gunFiringSequence (js/app.js), which lie outside the sections extracted above; this adds those three functions. */
const near=(a,b,eps=1e-8)=>assert.ok(Math.abs(a-b)<eps,`${a} != ${b}`),vector=(a,b)=>a.forEach((x,i)=>near(x,b[i]));


section('function trialIntercept(','// The enemy a fixed battery');

run(`const trialThreatDown=q=>{q.alive=false;};function aaReset(){reset('cturret');trial.fire=true;trial.energy.E=C.FITS.cturret.tt*3;trial.asset.stats.craftSystems.laserUnits=2;trialCraftSystemsReset();trial.drones=[];trial.foeMissiles=[];trial.foeCraft=[{kind:'craft',pos:[1000,0,0],vel:[0,0,0],alive:true}];trial.turrets[0].reload=0;trial.systemsUnit=chargedUnit('cturret',trial.energy.E).u;trial.turrets[0].id=2;trial.systemsUnit.p.modules[1].fit=2;}`);
// 2026-11-15, user decision「連射は全門含め1発ずつ射撃する形に(各門ではなく)」: rapid fire is one shot at a time from the whole
// mount, barrel after barrel. Each shot carries the volley's energy and the period's gas over the barrels and the
// next follows cycle ÷ barrels later, so the output and gas per second are unchanged. These cases stated a twin pulse
// (both barrels at once, one debit); they now state one barrel a shot, the two barrels alternating.
test('the rear twin aircraft turret stays idle without a trigger and fires its barrels one at a time, each shot half the volley\'s energy and gas',()=>{
 run('aaReset();trial.fire=false;var idleGas=trial.systemsRuntime.gasSeconds,idleEnergy=trial.energy.E;trialGunnery(.01)');
 assert.equal(run('trial.turrets[0].pdCapable'),false);assert.equal(run('trial.turrets[0].pd'),false);assert.equal(run('trial.turrets[0].pdTarget'),null);assert.equal(run('trial.gun.shots'),0);assert.equal(run('trial.bolts.length'),0);assert.equal(run('trial.energy.E'),run('idleEnergy'));assert.equal(run('trial.systemsRuntime.gasSeconds'),run('idleGas'));

 run('aaReset();var gasBefore=trial.systemsRuntime.gasSeconds,energyBefore=trial.energy.E,need=trialCraftGasNeed(trial.turrets[0]);trialGunnery(.01)');
 assert.equal(run('trial.turrets[0].pdCapable'),false);assert.equal(run('trial.turrets[0].pd'),false);assert.equal(run('trial.turrets[0].pdTarget'),null);assert.equal(run('trial.gun.shots'),1);assert.equal(run('trial.bolts.length'),1);
 near(run('energyBefore-trial.energy.E'),Cvalue('tt')/2,1e-16);near(run('gasBefore-trial.systemsRuntime.gasSeconds'),run('need')/2,1e-10);near(run('powerDemands.at(-1)'),Cvalue('tt')*Number(run('C.TT'))*4,1)/* 2026-11-29 expectation changed (every craft laser at 4 Hz, the bare turret too after the physics review): the trigger asks for four volleys a second (was 1 / its catalogue cycle of 1 s) */;
 near(run('trial.turrets[0].reload'),.25/2,.25*.05)/* 2026-11-29 expectation changed: half the 4 Hz trigger's period (was half the catalogue cycle of 1 s) */;
 const first=plain(run('trial.bolts[0].prev'));
 run('var remaining=trial.energy.E,gasRemaining=trial.systemsRuntime.gasSeconds;trialGunnery(.01)');assert.equal(run('trial.gun.shots'),1,'the next barrel waits half a period');assert.equal(run('trial.energy.E'),run('remaining'));assert.equal(run('trial.systemsRuntime.gasSeconds'),run('gasRemaining'));
 run('trial.turrets[0].reload=0;trialGunnery(.01)');assert.equal(run('trial.gun.shots'),2);assert.equal(run('trial.bolts.length'),2);
 for(const b of plain(run('trial.bolts'))){near(b.tt,Cvalue('boltTT'),1e-20);assert.notEqual(b.pd,true);}
 const second=plain(run('trial.bolts[1].prev'));/* each bolt's muzzle as it left (the first has flown on since) */near(Math.abs(first[2]-second[2]),Cvalue('wm')*.28,1e-10);for(const q of [first,second]){near(q[0],Cvalue('fm')*.68,1e-10);near(q[1],Cvalue('hm')*.55,1e-10);}
 near(run('energyBefore-trial.energy.E'),Cvalue('tt'),1e-16);near(run('gasBefore-trial.systemsRuntime.gasSeconds'),run('need'),1e-10);
});
function Cvalue(key){return Number(run('C.FITS.cturret.'+key));}
// 2026-11-24 gun rules (expectation-changes.md, 2026-11-25 final tree): an aircraft laser's shot is the shot of its bore whatever the
// rate of fire, and the rate is the fit's rateHz (one shot a second a barrel by default). Electricity and gas follow the shots fired, so
// a faster turret asks for that many times the power and gas a second. This case stated the 2026-11-11 rule (a period's volley is
// the per-second output over the period, so a shorter period fired weaker shots at the same power) by overwriting the turret's cycle.
test('changing the turret\'s rate of fire keeps each shot (the shot of its bore) while power and gas follow the shots fired',()=>{
 // 2026-11-25 expectation changed (user「では0.3を800kt、0.05を50ktと扱い0.02まで口径を指定できるように」「面積比例で」): the 0.12 m barrel's shot is
 // C.craftLaserKt(0.12) = 50 + 750 × (0.12² − 0.05²) ÷ (0.30² − 0.05²) = 152 kt (was C.laserShotKt(0.12) = 42.88 kt, the ship laser's rule).
 const shot=Number(run('C.craftLaserKt(C.CRAFT_LASER_GEOMETRY.cturret.bore)/C.KT_PER_TT'));near(shot,42.88e-9,42.88e-9*1e-9)/* 2026-11-25, later (user「同じ威力と置き換え」): the turret's bore is the one of the same 42.88 kt shot (0.041 m), not 0.12 m at 152 kt */;near(Cvalue('boltTT'),shot,shot*1e-12);assert.equal(Cvalue('cycle'),1);assert.equal(Cvalue('cycle'),Number(run('C.CRAFT_FIRE.cycles.cturret')));
 run('aaReset();var baseNeed=trialCraftGasNeed(trial.turrets[0])');assert.ok(run('baseNeed')>0);
 for(const rate of [1,4]){context.rate=rate;run('aaReset();trial.turrets[0]={...stateFromFit(makeFit("cturret",{id:2,rateHz:rate})),reload:0};var before=trial.energy.E,gasBefore=trial.systemsRuntime.gasSeconds,need=trialCraftGasNeed(trial.turrets[0]);trialGunnery(.01)');
  near(run('trial.turrets[0].cycle'),1/4,1e-12);assert.equal(run('trial.turrets[0].rule.rateHz'),4);assert.equal(run('trial.turrets[0].rule.designRateHz'),rate)/* 2026-11-29 expectation changed (user「航空機のレーザーは全て最大4Hz…電力の量により連射速度が変わる形」「全部 4 Hz にそろえる」「一律4Hzがギリギリの熱」): every craft laser's trigger is 4 Hz whatever its design rate (kept as designRateHz); the power it is given sets how often it really fires */;
  // One barrel a shot: half the volley's energy and gas, the shot itself unchanged by the rate.
  near(run('before-trial.energy.E'),shot,1e-16);assert.equal(run('trial.bolts.length'),1);for(const b of plain(run('trial.bolts')))near(b.tt,shot,1e-20);
  // A volley's gas is the same at every rate, so the gas a second is rate times as much.
  // 2026-11-29 expectation changed (stage 1b): a turret given a rate goes through Core.craftLaserSpec, whose shot carries its range's compression
  // (+0.86%); the bare type (baseNeed) does not. The gas a volley takes is the same at every rate.
  if(rate===1)globalThis.cturretNeed1=run('need');near(run('need'),globalThis.cturretNeed1,1e-12);near(run('need'),run('baseNeed'),1e-12)/* 2026-11-29 expectation changed (physics review): the bare turret goes through the same 4 Hz rule, so its shot carries the compression too (was baseNeed × compression) */;near(run('gasBefore-trial.systemsRuntime.gasSeconds'),run('need')/2,1e-10);
  near(run('powerDemands.at(-1)'),Cvalue('tt')*Number(run('C.TT'))*4/Cvalue('cycle'),1);near(run('trial.turrets[0].reload'),1/4/2,.05/4)/* 2026-11-29: every craft laser triggers at 4 Hz (designRateHz is a record) */;
 }
});
test('zero and partial electricity or gas cannot fund a manually triggered shot; an exact budget funds only one',()=>{
 for(const resource of ['electricity','gas'])for(const fraction of [0,.99,1]){context.resource=resource;context.fraction=fraction;run('aaReset();var need=trialCraftGasNeed(trial.turrets[0])/2;if(resource==="electricity"){trial.energy.E=C.FITS.cturret.tt/2*fraction;trial.systemsUnit.energy=trial.energy.E;trial.systemsUnit.surfaceBanks[2]=trial.energy.E;}else trial.systemsRuntime.gasSeconds=need*fraction;var before=trial.energy.E,gasBefore=trial.systemsRuntime.gasSeconds;trialGunnery(.01)');assert.equal(run('trial.gun.shots||0'),fraction===1?1:0,resource+' '+fraction);if(fraction<1){assert.equal(run('trial.energy.E'),run('before'));assert.equal(run('trial.systemsRuntime.gasSeconds'),run('gasBefore'));}else{run('trial.turrets[0].reload=0;trialGunnery(.01)');assert.equal(run('trial.gun.shots'),1,'one exact budget cannot fund another shot');}}
});

run("function chargedUnit(k,energy){\n const d=C.FITS[k],output=d.barrels*d.boltTT,power=d.power,p={hp:1e6,len:20,width:10,height:10,D:0,shieldBuffer:0,reserve:0,wCap:output*3,crewNeed:0,crewMax:0,accel:0,maxSpeed:0,turnRate:0,gunArcs:Array(6).fill(0),ionArcs:Array(6).fill(0),modules:[{k:'reactor',part:1,port:'p1',domain:'main',share:1,size:1},{k:'weapon',part:2,port:'p2',domain:'main',share:1,size:1,powerConnected:true}],grid:{P:power*2,Pgen:power*2,fixed:0,cooling:0,De:0,Ds:0,Dw:power,powerPaths:[{from:'p1',to:'p2',cap:power,ok:true}],domains:[{id:'main',P:power*2,sources:[{moduleIndex:0,P:power*2}],modules:[0,1]}]},surface:{mounts:[{id:2,module:1,power,capacity:output*3,gun:output/d.cycle,ion:0,boltTT:d.boltTT,volleyTT:output,barrels:d.barrels,cycle:d.cycle,band:'close',arcs:Array(6).fill(1),muzzle:[0,0,0]}],patches:[],devices:[]}};\n const u=C.fleetUnit('tiny-shot','tiny-shot',p);C.allocateShipPower(u,C.fleetSystems(u),{throttle:0,weapons:power,shields:0},0,'balanced');u.surfaceBanks={2:energy};u.energy=energy;return {u,output};\n}\n");
test('a funded shared bank cannot lend an empty or partial aircraft surface cell a free manually triggered shot',()=>{
 for(const fraction of [0,.99,1]){context.fraction=fraction;run('aaReset();var funded=chargedUnit("cturret",C.FITS.cturret.tt/2*fraction);trial.systemsUnit=funded.u;trial.turrets[0].id=2;trial.systemsUnit.p.modules[1].fit=2;var cellBefore=trial.systemsUnit.energy;trialGunnery(.01)');assert.equal(run('trial.gun.shots||0'),fraction===1?1:0,'cell fraction '+fraction);if(fraction<1)assert.equal(run('trial.systemsUnit.energy'),run('cellBefore'));else near(run('trial.systemsUnit.energy'),0,1e-20);}
});
