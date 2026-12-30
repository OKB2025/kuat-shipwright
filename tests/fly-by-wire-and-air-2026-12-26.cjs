// 2026-12-26 (user「航空機や艦船の挙動について、回転したらそのままではなく逆方向の力をかけて慣性でそのまま回らないように(FBY的な)」「航続距離の問題から、航空機はだいぶ少ない推力でも大気圏内で最高速度に達してもいいのでは？その後は推力を上げても抵抗でほぼ
// 意味がない(空戦はエネルギー的に優位になる)という感じに」; docs/flight-control-and-air-2026-12-26.md): the flown ship's own step (js/app.js trialStep) with real designs and Core's power, heat and motion:
// the turn ends when the controls are let go, and in the air a small part of the thrust makes most of the speed, the rest of it holding that speed in a turn.
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),zlib=require('node:zlib');
const root=path.resolve(process.env.KS_TEST_ROOT||path.join(__dirname,'..')),app=fs.readFileSync(path.join(root,'js/app.js'),'utf8'),x=vm.createContext({console,structuredClone,Math}),run=c=>vm.runInContext(c,x);
for(const f of ['data/reference.js','data/imperial2.js','data/fleet.js','js/core.js'])vm.runInContext(fs.readFileSync(path.join(root,f),'utf8'),x,{filename:f});
const C=run('Core'),DATA=run('YardFleetData').designs,GROUND=6.12e6,made=new Map(),deg=180/Math.PI,within=(v,a,b,m='')=>assert.ok(v>=a&&v<=b,`${m} ${v} is not within ${a} … ${b}`);
const profile=k=>{if(DATA[k])return DATA[k].p;if(!made.has(k)){const s=C.deserialize(JSON.parse(zlib.gunzipSync(fs.readFileSync(path.join(root,'data/examples',k,'design.json.gz')))));C.remount(s,{keepFitPose:true});C.syncCompartments(s);made.set(k,C.fleetProfile(C.computeStats(s),s.name,s));}return made.get(k);};
const line=a=>{const i=app.indexOf('\n'+a)+1;assert.ok(i>0,a);return app.slice(i,app.indexOf('\n',i))+'\n';},cut=(a,b)=>{const i=app.indexOf(a),j=app.indexOf(b,i);assert.ok(i>=0&&j>i,a);return app.slice(i,j)+'\n';};
run(`const C=Core,TT_J=C.TT,trial={},tv={add:(a,b,k=1)=>a.map((n,i)=>n+b[i]*k),sub:C.sub,scale:C.mul,dot:C.dot,len:C.len,norm:C.norm,cross:C.cross},toast=()=>{},$=()=>null;
 const trialCol=(r,i)=>r.slice(i*3,i*3+3),trialFrame=(f,u)=>{const F=C.norm(f),r=C.norm(C.cross(F,u));return [...F,...C.cross(r,F),...r];},trialSys=()=>({planet:{radius:${GROUND}},floor:0}),trialControlAccel=(u,a)=>a,trialSpaceHold=()=>false,trialFoilStep=()=>{},trialCraftSystemsStep=()=>{},trialGunnery=dt=>trialPowerStep(dt,0),trialAirStep=u=>C.airMark(u,{center:[0,0,0],radius:${GROUND}},trial.P);
 const trialRot=(v,a,t)=>C.add(C.add(C.mul(v,Math.cos(t)),C.mul(C.cross(a,v),Math.sin(t))),C.mul(a,C.dot(a,v)*(1-Math.cos(t))));`);
run(line('const TRIAL_TELEGRAPH=')+line('const trialUp=')/* 2026-12-29 up is the ring's own at its harbour */+cut('function trialAttitude(){','function trialSystemsUnit(){')+cut('function trialSystemsUnit(){','// ---- gunnery ----')+cut('function trialPowerStep(dt,want){','\nconst TT_J=C.TT;'));
const trial=run('trial'),rates=()=>run('trialMaxRates()'),DT=1/30;
function fly(key,{height=3e5,throttle=0,speed=0}={}){
 const p=profile(key),u=C.fleetUnit('t','t',p,0);u._profile=p;C.heatInit(u);
 Object.assign(trial,{p,battle:null,systemsUnit:u,energy:{E:p.wCap||0,cap:p.wCap||0},P:[0,GROUND+height,0],V:[speed,0,0],vf:speed,R:[1,0,0,0,1,0,0,0,1],w:[0,0,0],stick:{x:0,y:0},keyStick:{x:0,y:0},keys:new Set(),rudder:0,level:false,tele:1,throttle,craft:C.craftUnit(u),t:0,dust:{H:100,pos:[]},rec:{top:0},engF:0,thrust:0,thrustWant:0});return u;
}
const steps=s=>{for(let i=0;i<Math.round(s/DT);i++)run(`trialStep(${DT})`);},kmh=()=>C.len(trial.V)*3.6;
const AXES=[['pitch',2,()=>{trial.stick.y=1;},()=>{trial.stick.y=0;}],['roll',0,()=>{trial.stick.x=1;},()=>{trial.stick.x=0;}],['yaw',1,()=>{trial.rudder=2;},()=>{trial.rudder=0;}]];

test('let go of the controls and the turn ends: a fighter within half a second, a kilometre-long ship within five, on every axis, with and without throttle',()=>{
 for(const [key,hold,rest,most] of [['tie_ln_remodel',1.5,.5,20],['imperial',8,5,4]])for(const throttle of [0,1])for(const [name,i,on,off] of AXES){
  fly(key,{throttle});on();steps(hold);const full=rates()[i],w=Math.abs(trial.w[i]);within(w,.97*full,full*1.000001,`${key} ${name} is at its full rate`);
  off();let turned=0,last=w;for(let t=0;t<rest;t+=DT){steps(DT);const now=Math.abs(trial.w[i]);assert.ok(now<=last+1e-12&&trial.w[i]*Math.sign(full)>=0,`${key} ${name}: slower with each step and never back the other way`);last=now;turned+=now*DT;}
  assert.ok(last<1e-3*full,`${key} ${name}, throttle ${throttle}: still ${last/full} of the rate`);within(turned*deg,0,most,`${key} ${name} went on by`);
 }
});
test('the rudder stays a standing order, a new order turns the ship the other way, and the stop is paid for: without a working engine nothing stops the turn',()=>{
 fly('imperial');trial.rudder=2;steps(8);const w=trial.w[1];steps(5);within(trial.w[1]/w,.98,1.02,'the rudder left over');trial.rudder=-2;steps(8);within(trial.w[1]/w,-1.02,-.98);
 trial.rudder=0;steps(DT);assert.ok(trial.turnUse>.9,'the thrusters ask for their power');assert.equal(trial.thrustWant,0,'the engines, with the lever at nought, for none');steps(6);assert.equal(trial.w[1],0);steps(DT);assert.equal(trial.turnUse,0,'at rest none is asked for');
 const u=fly('imperial');trial.rudder=2;steps(8);const v=trial.w[1];u.p.modules.forEach((m,i)=>{if(m.k==='engine'){u.mods=u.mods||[];u.mods[i]=0;}});trial.rudder=0;steps(DT);const kept=trial.w[1];steps(3);assert.ok(kept>.9*v&&Math.abs(trial.w[1]-kept)<1e-9,'no engine, no force against the turn');
});
test('the thrusters have their own supply: with the S-foils shut the heat control leaves an X-wing a tenth of its engines in a turn, and it stops as quickly; a lever under what the heat allows is given in full',()=>{
 const shut=throttle=>{const u=fly('x_wing_remodel',{throttle});assert.equal(u.p.foils.length,4);u.fo={d:[0,0,0,0]};return u;};
 let u=shut(1);trial.stick.y=1;steps(5);within(C.propulsionMotion(u).turn,.05,.2,'the engines in the turn');within(C.attitudeFed(u),.999,1,'the thrusters have their power');within(trial.w[2]/rates()[2],.99,1.0001);trial.stick.y=0;steps(.3);assert.equal(trial.w[2],0);
 u=shut(.15);steps(6);assert.ok(u.ht.runK<.9,'its heat is held in balance: '+u.ht.runK);within(u.propulsion.outputRatio,.145,.156,'15% on the lever');
 assert.equal(C.attitudeFed({p:{grid:{attitude:5}}}),0,'before any power step');assert.equal(C.attitudeFed({p:{grid:{}},pw:{fixedFed:1}}),0,'a design without thrusters');u.pw.fixedFed=.4;assert.equal(C.attitudeFed(u),.4,'short of power');u.out=true;assert.equal(C.attitudeFed(u),0);u.out=false;
 u=fly('x_wing_remodel');steps(DT);assert.ok(C.attitudeFed(u)>.99);u.p.modules.forEach((m,i)=>{if(m.k==='engine'){u.mods=u.mods||[];u.mods[i]=0;}});assert.equal(C.attitudeFed(u),0,'a craft without a working engine does not turn');
});
test('levelling comes to rest without swinging past the level',()=>{
 for(const [key,s] of [['tie_ln_remodel',6],['imperial',90]]){fly(key);trial.stick.x=1;steps(key==='imperial'?12:.3);trial.stick.x=0;steps(key==='imperial'?4:.3);const from=run('trialAttitude()').bank;assert.ok(Math.abs(from)>.2,key+' is banked: '+from);
  trial.level=true;let least=Infinity;for(let t=0;t<s;t+=DT){steps(DT);least=Math.min(least,run('trialAttitude()').bank*Math.sign(from));}assert.ok(Math.abs(run('trialAttitude()').bank)<.01,key);assert.ok(least>-.01,`${key} went past the level by ${least}`);}
});
// (review of 2026-12-26) The horizon turns away under a ship that runs on, v over its distance to the centre: held only against its own tilt, the ship hung high by a quarter of a degree and the levelling never ended.
test('levelling comes to its end at the speeds of normal travel as well: a long ship, one under a kilometre and a fighter',()=>{
 for(const [key,most] of [['imperial',8],['munificent',7],['tie_ln_remodel',3]])for(const part of [.4,1]){
  const u=fly(key,{height:1.6e5});C.cruiseSet(u,true);const v=C.normalTopSpeed(u)*part;trial.V=[v,0,0];trial.vf=v;steps(10);within(run('trialAttitude()').pitch,.005,.2,`${key}: the horizon has turned away under it`);
  trial.level=true;let t=0;for(;t<30&&trial.level;t+=DT)steps(DT);assert.equal(trial.level,false,`${key} at ${v} m/s`);within(t,.5,most,`${key} level after`);const a=run('trialAttitude()');assert.ok(Math.abs(a.pitch)<.004&&Math.abs(a.bank)<.004);steps(2*DT);assert.ok(trial.turnUse<.01,'the thrusters rest: '+trial.turnUse);
 }
});
test('in the air a fighter has nearly all of its speed on a small part of its thrust, a big ship on about a third; the rest of the thrust adds little',()=>{
 const P={center:[0,0,0],radius:GROUND},at=(key,h=0)=>{const u={p:profile(key),pos:[0,GROUND+h,0],velocity:[0,0,0]};C.airMark(u,P);const a=C.healthyMotionPlan(u.p).accelerationMps2*C.FLEET_RULES.accelScale;return f=>C.propulsionTerminalSpeed(u,a*f)*3.6;};
 for(const key of ['x_wing_remodel','tie_ln_remodel']){const v=at(key);within(v(.1)/v(1),.84,.9,key+' at 10%');within(v(.25)/v(1),.92,.96,key+' at 25%');within(v(.5)/v(1),.96,.98,key+' at 50%');}
 for(const key of ['imperial','venator','munificent','dreadnaught']){const v=at(key);within(v(1),980,1060,key);within(v(.5)/v(1),.94,.98,key+' at 50%');}
 // The speed that a thrust ends at is where both resistances use it up, at every height, and more thrust or thinner air is never slower.
 for(const key of ['imperial','x_wing_remodel'])for(const h of [0,8e3,3e4,7e4]){const v=at(key,h),u={p:profile(key),pos:[0,GROUND+h,0],velocity:[0,0,0]};C.airMark(u,P);const a=C.healthyMotionPlan(u.p).accelerationMps2*C.FLEET_RULES.accelScale;let last=0;
  for(const f of [.01,.05,.2,.6,1]){const s=v(f)/3.6;assert.ok(s>last);last=s;const spent=C.massDragRate(u,[s,0,0])*s;assert.ok(Math.abs(spent/(a*f)-1)<1e-6,`${key} ${h} m ${f}: ${spent} for ${a*f}`);assert.ok(at(key,h+2e3)(f)/3.6>=s);}}
});
test('the resistance rises without a break, levels off above the speed of sound, and a step of any length settles on the speed instead of swinging about it',()=>{
 let last=0;for(let v=1;v<4000;v+=1){const F=C.airWall(v)*v*v;assert.ok(F>last,'at '+v);last=F;}assert.ok(Math.abs(C.airWall(1e4)-(C.AIR.slip+C.AIR.wallMax))<1e-12);within(C.airWall(100),C.AIR.slip,C.AIR.slip+1e-6);
 const P={center:[0,0,0],radius:GROUND};for(const key of ['imperial','x_wing_remodel'])for(const dt of [1/60,.05,.25,1]){const u={p:profile(key),pos:[0,GROUND,0],velocity:[0,0,0]};C.airMark(u,P);const a=C.healthyMotionPlan(u.p).accelerationMps2*C.FLEET_RULES.accelScale,top=C.propulsionTerminalSpeed(u,a);let v=[0,0,0],way=0,most=0;
  for(let t=0;t<30;t+=dt){const r=C.integratePropulsionMotion(u,v,[a,0,0],dt,{forward:[1,0,0]});v=r.velocity;way+=r.displacement[0];most=Math.max(most,v[0]);}within(v[0]/top,.999,1.001,`${key} dt ${dt}`);assert.ok(most<=top*1.001,`${key} dt ${dt} shot past it: ${most} of ${top}`);within(way/(top*30),.9,1,'the way made');}
});
test('craft that fly themselves in the air fight at a steady speed with any step, faster than when the air held every speed alike',()=>{
 for(const dt of [1/20,.25,1]){const us=['x_wing_remodel','tie_ln_remodel'].map((k,i)=>{const u=C.fleetUnit(k,k,JSON.parse(JSON.stringify(profile(k))),i);u.pos=[(i?1:-1)*3000,GROUND+1500,0];if(i)u.yaw=Math.PI;u.velocity=[i?-200:200,0,0];return u;});us.forEach((u,i)=>{u.order={...u.order,type:'attack',target:us[1-i].id,fire:false};});
  const b=C.fleetBattle(us,true),v=[[],[]];b.seed=3;for(let t=0;t<30;t+=dt){C.fleetTick(b,dt,{planet:{center:[0,0,0],radius:GROUND,air:true}});us.forEach((u,i)=>v[i].push(C.len(u.velocity)*3.6));}
  us.forEach((u,i)=>{const late=v[i].slice(Math.floor(v[i].length/2)),jump=Math.max(...late.slice(1).map((w,j)=>Math.abs(w-late[j])));assert.ok(u.inAir&&!u.dead);within(Math.min(...late),dt<1?700:650/* a step of a second answers a turn a second late */,1100,`${u.id} dt ${dt}`);within(Math.max(...late),700,1100,`${u.id} dt ${dt}`);let swings=0,last=0;for(let j=1;j<late.length;j++){const d=late[j]-late[j-1];if(Math.abs(d)>.03*late[j]&&d*last<0)swings++;last=Math.abs(d)>.03*late[j]?d:0;}assert.ok(swings<=1,`${u.id} dt ${dt} swings ${swings} times, by ${jump}`);});}
});
test('more thrust is energy in a turning fight: in the air a turn costs way, a small throttle loses its speed there and full throttle holds it; in space the flown ship turns as before',()=>{
 const turned=throttle=>{fly('x_wing_remodel',{height:5e3,throttle});steps(20);const level=kmh();trial.rudder=2;steps(12);const held=kmh();trial.rudder=0;let back=0;while(kmh()<.97*level&&back<60){steps(DT);back+=DT;}return {level,held:held/level,back};};
 const low=turned(.1),high=turned(1);within(low.level/high.level,.85,.92,'level, on a tenth of the thrust');within(low.held,.5,.75,'a tenth of the thrust in the turn');within(high.held,.95,1,'full thrust in the turn');assert.ok(low.back>4&&high.back<.5,`back at speed after ${low.back} s and ${high.back} s`);
 const u=fly('x_wing_remodel');assert.equal(C.airTurnKeep(u,1),1);u.inAir={share:1};assert.ok(Math.abs(C.airTurnKeep(u,1)-Math.exp(-.125))<1e-12);u.inAir.share=C.AIR.holdShare/2;assert.ok(Math.abs(C.airTurnKeep(u,1)-Math.exp(-.0625))<1e-12);
});
test('the display\'s cruise thrust is the share that holds nine tenths of the top speed there is, and none in space',()=>{
 for(const [key,a,b] of [['x_wing_remodel',.1,.2],['tie_ln_remodel',.08,.2],['imperial',.2,.4]]){const u=fly(key,{height:5e3});steps(DT);const k=C.airCruiseThrust(u),acc=C.propulsionMotion(u).acc0;within(k,a,b,key);within(C.propulsionTerminalSpeed(u,acc*k)/C.propulsionTerminalSpeed(u,acc),.899,.901,key);}
 const u=fly('imperial');steps(DT);assert.equal(C.airCruiseThrust(u),0);
 // high up without the holding force a ship is held to its speed in normal travel, not by the air: the figure is for that speed (it was 81% at every height)
 for(const [height,key,most] of [[9.3e4,'imperial',.3],[9.5e4,'imperial',.1],[9.7e4,'x_wing_remodel',.7]]/* 2026-12-30 higher: the air counts on the scale a cruising hull moves on (Core.airScale), so lower down it is the air that holds it */){const u=fly(key,{height});steps(DT);C.cruiseSet(u,true);const top=C.normalTopSpeed(u),k=C.airCruiseThrust(u),a=C.propulsionMotion(u).acc0;assert.ok(C.airTopSpeed(u,a)>top,'the air alone would let it go faster');within(k,1e-5,most,`${key} at ${height} m`);within((C.airDragRate(u,.9*top)*.9*top)/(a*k),.9,1.001,`${key}: what holds .9 of it`);}
});
test('the thrusters\' power leaves with their jets as the engines\' does: a fighter that turns keeps its engines',()=>{
 const p=profile('x_wing_remodel'),g=p.grid,W=C.HEAT.waste,u=fly('x_wing_remodel');u.turnUse=1;assert.ok(Math.abs(C.attitudeJetW(u,g)/(g.attitude*(W.hotel-W.engine))-1)<1e-9);u.turnUse=0;assert.equal(C.attitudeJetW(u,g),0);u.turnUse=.5;assert.ok(Math.abs(C.attitudeJetW(u,g)/(g.attitude*.5*(W.hotel-W.engine))-1)<1e-9);assert.equal(C.attitudeJetW(u,{fixed:5}),0,'none without thrusters');
 fly('x_wing_remodel',{throttle:1});trial.stick.y=1;steps(5);let sum=0;for(let i=0;i<60;i++){steps(DT);sum+=C.propulsionMotion(trial.systemsUnit).turn;}within(sum/60,.6,1,'its thrust in the turn');
});
// (review of 2026-12-26) A craft that flies itself asked its engines for everything in each turn, though its thrusters turn it on a supply of their own, and with a turn's heat gone the engines gave it: the tank was empty after three minutes.
const pair=(height=null)=>{const us=['x_wing_remodel','tie_ln_remodel'].map((k,i)=>{const u=C.fleetUnit(k,k,JSON.parse(JSON.stringify(profile(k))),i);u.pos=[(i?1:-1)*2500,height==null?0:GROUND+height,(i?1:-1)*400];if(i)u.yaw=Math.PI;u.velocity=[i?-200:200,0,0];return u;});us.forEach((u,i)=>{u.order={...u.order,type:'attack',target:us[1-i].id,fire:false};});const b=C.fleetBattle(us,true);b.seed=3;return {us,b};};
test('in a turning fight a craft that flies itself turns on its thrusters\' supply and asks its engines only for its speed: it has fuel for minutes',()=>{
 for(const height of [null,1500]){const {us,b}=pair(height),opts=height==null?{}:{planet:{center:[0,0,0],radius:GROUND,air:true}},sum=us.map(()=>({turn:0,eng:0,man:0,v:0,n:0}));
  for(let t=0;t<90;t+=.25){C.fleetTick(b,.25,opts);us.forEach((u,i)=>{const s=sum[i];s.turn+=u.turnUse;s.eng+=u.propulsion?.outputRatio||0;s.man+=u.maneuver;s.v+=C.len(u.velocity);s.n++;});}
  us.forEach((u,i)=>{const s=sum[i],m=k=>s[k]/s.n;assert.ok(!u.dead&&!u.out);within(m('turn'),.4,1,`${u.id} turns`);within(m('eng'),.03,.45,`${u.id}: its engines`);within(m('v'),180,400,`${u.id}: its speed`);within(C.shipFuelGauge(u).share,.55,.9,`${u.id}: fuel after 90 s`);});}
});
test('the strategic map\'s step for one craft in a fight is the fleet battle\'s, and names apart what it asks of its engines and of its thrusters',()=>{
 const {us,b}=pair();let turned=0,quiet=0;
 for(let t=0;t<40;t+=.25){const old=us.map(u=>({u,o:{...u,pos:[...u.pos],velocity:[...u.velocity],att:u.att?{f:[...u.att.f],up:[...u.att.up]}:undefined},pass:u.pass?.phase==='dogfight'?JSON.parse(JSON.stringify(u.pass)):{target:us[u===us[0]?1:0].id,phase:'dogfight',side:0}}));
  C.fleetTick(b,.25);old.forEach((x,i)=>{const r=C.craftFightStep({...x.o,pw:x.u.pw}/* powered for the step, as the caller's craft are */,old[1-i].o,x.pass,.25,C.propulsionMotion(x.u));assert.ok(C.len(C.sub(r.pos,x.u.pos))<1e-6&&C.len(C.sub(r.velocity,x.u.velocity))<1e-6&&Math.abs(r.yaw-x.u.yaw)<1e-9,`${x.u.id} at ${t} s`);if(r.angle>0){turned++;assert.ok(Math.abs(Math.min(1,r.jets)-x.u.turnUse)<1e-9,'the thrusters\' share');if(r.jets>.9&&r.need<.5)quiet++;}});}
 assert.ok(turned>200,'steps with a turn: '+turned);assert.ok(quiet>20,'hard turns with the engines at less than half: '+quiet);
 const [u,t]=us,step=o=>C.craftFightStep({...o,pos:[0,0,0],velocity:[250,0,0],yaw:0,att:{f:[1,0,0],up:[0,1,0]}},{...t,pos:[0,0,900],velocity:[0,0,250]},{target:t.id,phase:'dogfight',side:0},.25,{acc:C.propulsionMotion(u).acc0,acc0:C.propulsionMotion(u).acc0,turn:1});
 const own=step(u),bare=step({...u,p:{...u.p,grid:{...u.p.grid,attitude:0}}});assert.ok(own.jets>.9);assert.equal(bare.jets,0);assert.ok(bare.need>.9,'a design without thrusters turns on its engines, as before: '+bare.need);
});
// (same review; the fault is older) An X-wing's jump takes 38 times what its tank holds, and the charge took every watt left over: a craft that only held its place lay dark after three to four minutes.
test('without a jump ordered nothing is charged for one that the tank cannot fill; with one ordered, or with the fuel for it, it charges as before',()=>{
 const hold=(key,s)=>{const u=C.fleetUnit(key,key,JSON.parse(JSON.stringify(profile(key))),0),z=C.fleetUnit('z','z',JSON.parse(JSON.stringify(profile('tie_ln_remodel'))),1);z.pos=[0,0,9e6];for(const x of [u,z])x.order={...x.order,type:'hold',fire:false};const b=C.fleetBattle([u,z],true);for(let t=0;t<s;t+=1)C.fleetTick(b,1,{});return u;};
 let u=hold('x_wing_remodel',300);assert.ok(C.hyperUnitNeedJ(u)>1.5*u.fuelState.capacityJ)/* 2026-12-30 (expectation changed; docs/hyper-charge-weight-2026-12-30.md): 1.66 tanks, was 39.6 */;assert.ok(!u.out&&C.shipFuelGauge(u).share>.8,'an X-wing that holds its place for five minutes: '+C.shipFuelGauge(u).share);assert.equal(u.hyperE||0,0);
 u=hold('imperial',60);assert.ok(C.hyperUnitNeedJ(u)<u.fuelState.capacityJ&&u.hyperE>0&&u.pw.hyper>0,'an Imperial has the fuel and charges');
 const one=no=>{const q=C.fleetUnit('q','q',JSON.parse(JSON.stringify(profile('x_wing_remodel'))),0);C.heatInit(q);if(no!=null)q.noJump=no;return C.hyperChargeStep(q,1e15,0,1);};assert.equal(one(true),0);assert.ok(one(false)>0);assert.ok(one()>0,'nobody has said: as before');
 for(const jump of [null,{phase:'spool',t:0}]){const q=fly('x_wing_remodel');trial.jump=jump;run('trialPowerStep(1/30,0)');assert.equal(q.noJump,!jump);assert.equal(q.pw.hyper>0,!!jump,'the flown craft');trial.jump=null;}
});
// (same review) Two craft that met head on dodged to the same side, each having the other's right hand on its left, and a roll of 3.2 s begun 3 s before they passed was back on the line as they passed: from most starts they ran into each other.
test('craft that meet head on pass on opposite sides (user, 2026-11-24:「すれ違いはそれこそバレルロールやバンクで避けるようにして」)',()=>{
 const meet=(ids,height,dt,off)=>{const us=ids.map((id,i)=>{const u=C.fleetUnit(id,id,JSON.parse(JSON.stringify(profile(['x_wing_remodel','tie_ln_remodel'][i]))),i);u.pos=[(i?1:-1)*2500,height==null?0:GROUND+height,(i?1:-1)*off];if(i)u.yaw=Math.PI;u.velocity=[i?-200:200,0,0];return u;});
  us.forEach((u,i)=>{u.order={...u.order,type:'attack',target:us[1-i].id,fire:false};});const b=C.fleetBattle(us,true),rolls=new Set();b.seed=3;let least=Infinity,apart=null;
  for(let t=0;t<20;t+=dt){C.fleetTick(b,dt,height==null?{}:{planet:{center:[0,0,0],radius:GROUND,air:true}});least=Math.min(least,C.len(C.sub(us[0].pos,us[1].pos)));us.forEach(u=>u.pass?.dodge&&rolls.add(u.pass.dodge.barrel));}
  assert.ok(us.every(u=>!u.dead),`${ids} at ${height} m, step ${dt} s, ${off} m aside: they ran into each other`);return {least,rolls};};
 const seen=new Set();for(const ids of [['a','b'],['b','a'],['a3','b3'],['a1','b3']])for(const [height,dt] of [[1500,.05],[1500,.25],[null,.25]])for(const off of [0,800,1500]){const m=meet(ids,height,dt,off);assert.ok(m.least>14,`${m.least} m apart`);m.rolls.forEach(x=>seen.add(x));}
 assert.equal(seen.size,2,'some rolled, some banked');
});
