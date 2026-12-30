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

test('the actual trial targeting loop subtracts placed ball pitch and aims physical barrels at the reticle on every mounting axis',()=>{
 const frames=[...Array.from({length:6},(_,a)=>({a})),{a:2,tilt:[.2,.93,.3]}];
 for(const frame of frames){cx.frame=frame;run('globalThis.q=setup("ball720",frame);trialGunnery(.01)');
  const q=run('q'),t=plain(q.t);near(t.el,3*Math.PI/180);near(t.yaw,.2);vector(t.bd,q.desired,1e-6);assert.equal(t.aimed,true);assert.equal(t.laid,true);vector(t.authoredPose.fw,q.desired,1e-6);
 }
 for(const k of ['quad40Ion','single500','ball175TripleIon','ball175Quad','ball175QuadIon','ball720']){cx.kind=k;run('globalThis.q=setup(kind);trialGunnery(.01)');vector(plain(run('q.t.bd')),plain(run('q.desired')),1e-6);}
});

// 2026-11-15, user decision「連射は全門含め1発ずつ射撃する形に(各門ではなく)」: in rapid fire the mount fires one barrel a
// shot, barrel after barrel. These cases stated all four barrels in one shot; they now fire the four shots (the reload
// cleared between them) and check each bolt as it leaves its own muzzle. Energy per barrel is unchanged.
const fourShots=`(()=>{const out=[];for(let i=0;i<4;i++){q.t.reload=0;trialGunnery(.001);const b=trial.bolts.at(-1);out.push({prev:b.prev.slice(),vel:b.vel.slice(),tt:b.tt,pd:b.pd,target:b.target===globalThis.threat,mouth:authoredTurretPose(q.raw.authored,q.t.yaw,q.t.el,q.t._foilTransform).muzzles[i].slice(),P:trial.P.slice()});}return out;})()`;
test('real trial aim and projectile mouths use the inverse S-foil frame without applying placement pitch twice',()=>{
 run('globalThis.q=setup("ball175Quad",{a:2},42,true);trial.fire=true;globalThis.shots4='+fourShots);
 const q=run('q'),t=plain(q.t),bolts=plain(run('shots4'));near(t.el,3*Math.PI/180);near(t.yaw,.2);vector(t.bd,q.desired,1e-6);assert.equal(bolts.length,4);assert.equal(run('trial.gun.shots'),4);
 bolts.forEach((b,i)=>{const expected=run(`tv.add(${JSON.stringify(b.P)},trialApply(trial.R,tv.sub(${JSON.stringify(b.mouth)},q.geometry.center)))`);vector(b.prev,expected,1e-6);});
 const direction=plain(run('trialApply(trial.R,q.desired)'));for(const b of bolts)vector(run('tv.norm('+JSON.stringify(b.vel)+')'),direction,1e-6);
 /* 2026-12-17 R24 turret swap (user「砲塔のモデル入れ替え」): 36 (ball175Quad) is now 4 × 240 TT = 960 TT a volley (was 4 × 175 = 700) */near(bolts.reduce((n,b)=>n+b.tt,0),960,1e-6);
});

test('trial PD targeting shares authored inversion and keeps all placed-ball muzzles aligned through a foil',()=>{
 run('globalThis.q=setup("ball175Quad",{a:2},42,true,true);globalThis.shots4='+fourShots);
 near(run('q.t.el'),3*Math.PI/180);near(run('q.t.yaw'),.2);vector(plain(run('q.t.bd')),plain(run('q.desired')),1e-6);assert.equal(run('q.t.pd'),true);assert.equal(run('q.t.arc'),true);assert.equal(run('q.t.aimed'),true);assert.equal(run('trial.bolts.length'),4);assert.ok(run('trial.bolts.every(b=>b.pd&&b.target===threat)'));
});

test('the real trial loop selects a reachable equivalent pose across a vertical pole and rejects targets outside the mechanical range',()=>{
 run('globalThis.q=setup("ball720",{a:2},30,false,false,.2,88*Math.PI/180);trialGunnery(.01)');
 assert.equal(run('q.t.arc'),true);vector(plain(run('q.t.bd')),plain(run('q.desired')),1e-6);assert.ok(run('q.t.el>=q.t.authored.limits.lo&&q.t.el<=q.t.authored.limits.hi'));
 run('globalThis.q=setup("ball720",{a:2},42);aimPoint=tv.add(trialApply(trial.R,tv.sub(q.t.origin,q.geometry.center)),trialApply(trial.R,C.mul(q.t.axis,-1)),100000);trial.fire=true;trialGunnery(.01)');
 assert.equal(run('q.t.arc'),false);assert.equal(run('trial.gun.shots'),0);assert.equal(run('trial.bolts.length'),0);
 run('globalThis.q=setup("ball720",{a:2},42);trial.gunMode="home";trialGunnery(.01)');near(run('q.t.yaw'),0);near(run('q.t.el'),0);vector(plain(run('q.t.bd')),plain(run('q.t.authored.fw')),1e-7);
});

test('actual capital trial fire samples independent shared dispersion at each physical muzzle without changing shot energy',()=>{
 run(`globalThis.scatterProof=(()=>{
  const original=C.gunScatter,calls=[];let seed=77;
  const random=()=>{seed^=seed<<13;seed^=seed>>>17;seed^=seed<<5;return (seed>>>0)/4294967296;};
  try{
   setup('ball175Quad',{a:2},42,true);Object.assign(trial.p,{len:50000,acc:C.GUN_ACCURACY.reference.acc,fireControl:true});
   C.gunScatter=(direction,profile,range,control)=>{const result=original(direction,profile,range,control,random);calls.push({range,control,result});return result;};
   trial.fire=true;for(let i=0;i<4;i++){trial.turrets[0].reload=0;trialGunnery(.001);}return {calls,bolts:trial.bolts,energy:trial.bolts.reduce((n,b)=>n+b.tt,0),shots:trial.gun.shots};
  }finally{C.gunScatter=original;}
 })();`);
 const proof=plain(run('scatterProof')),reach175=run('C.FITS.ball175Quad.gunRule.rangeM');assert.ok(reach175>0);const far175=run('C.gunReachM(C.FITS.ball175Quad.gunRule)');/* 2026-12-29 (expectation changed; user「ターボレーザーが実際に届いてる距離まで射程を広げて」, docs/turbolaser-reach-2026-12-29.md): it fires on past R to where a tenth of its bolt is left; the spread stays R's */assert.ok(far175>3*reach175);assert.equal(run('trial.turrets[0].reach'),far175);assert.equal(proof.calls.length,4);assert.equal(proof.bolts.length,4);assert.equal(proof.shots,4);/* 2026-12-17 R24 turret swap (user「砲塔のモデル入れ替え」): 36 (ball175Quad) is now 4 × 240 TT = 960 TT a volley (was 4 × 175 = 700) */near(proof.energy,960);
 for(let i=0;i<4;i++){/* 2026-11-24 gun rules: each gun scatters and carries over its own range (gunRule.rangeM), not the trial's common 40 km */assert.equal(proof.calls[i].range,Math.max(reach175,run('C.GUN_BANDS.long.range')))/* 2026-12-21 #169 (expectation changed; user「速度と同じ比率で縮める」「さらに 1/10」): the gun reaches 10.1 km now, less than its band's nominal 40 km, which is the least range a spread is set by (C.gunSpreadRange, 2026-11-25) */;assert.equal(proof.calls[i].control,1);assert.ok(proof.bolts[i].life<=far175/Math.hypot(...proof.bolts[i].vel)*(1+1e-9)/* 2026-12-21 #169 (expectation changed; user「1 MGLT = 20 m/s」): was reach ÷ 4,500 m/s; the bolt flies slower now, so its own speed is read */,'a longer platform cannot extend the gun\'s nominal reach');vector(run('tv.norm('+JSON.stringify(proof.bolts[i].vel)+')'),proof.calls[i].result,1e-7);}
 assert.equal(new Set(proof.calls.map(c=>JSON.stringify(c.result))).size,4,'each barrel gets its own physical miss vector');
});

test('a real RTS carrier spool keeps its manually piloted physical guns fireable before departure',()=>{
 run(`globalThis.pilotSpoolProof=(()=>{
  const d=JSON.parse(JSON.stringify(YardFleetData.designs.mc80home)),w=Rts.createWorld({mode:'test',region:'kuat',seed:17,designs:[d],sides:[{faction:'rebel',ai:false},{faction:'empire',ai:false}],fleets:[[{design:d.key}],[]]}),u=[...w.units.values()][0],g=w.groups.get(u.group),edge=w.sector.edges[w.sector.systems[u.sys].links[0]],to=edge.a===u.sys?edge.b:edge.a;
  u.warp=null;const ordered=Rts.orderJump(w,g.id,to);if(!ordered.ok)throw Error(ordered.why);
  setup('ball175Quad',{a:2},42);trial.fire=true;trial.battle={me:u,modIndex:new Map([[trial.turrets[0].id,u.p.modules.findIndex(m=>m.k==='weapon')]])};u.manual=true;
  const before=trial.energy.E;for(let i=0;i<4;i++){trial.turrets[0].reload=0;trialGunnery(.001);}/* rapid fire: four shots, one barrel each (2026-11-15) */return {phase:u.jump?.phase,localJump:trial.jump,shots:trial.gun.shots,packets:trial.bolts.length,outputTT:trial.bolts.reduce((n,b)=>n+b.tt,0),spentTT:before-trial.energy.E};
 })();`);
 const proof=plain(run('pilotSpoolProof'));assert.equal(proof.phase,'spool');assert.equal(proof.localJump,null);assert.equal(proof.shots,4);assert.equal(proof.packets,4);/* 2026-12-17 R24 turret swap (user「砲塔のモデル入れ替え」): 36 (ball175Quad) is now 4 × 240 TT = 960 TT a volley (was 4 × 175 = 700) */near(proof.outputTT,960);/* 2026-11-25 physics review: the bank holds delivered energy (the charge factor is paid when it fills, weaponInputFactor), so the shots take what they deliver from it, as on main */const charge=run('C.weaponChargeFactor(C.FITS.ball175Quad)');near(charge,(1+run('C.FITS.ball175Quad.gunRule.barrelM')/19)*run('C.FITS.ball175Quad.gunRule.compression'),1e-9)/* 2026-11-28 expectation changed (docs/gun-power-heat-spec-2026-11-28.md, user「射程分のプラスの圧縮電力」): a shot's charge also carries the compression for its range, gunRule.compression */;assert.ok(charge>1);near(proof.spentTT,700);
});
