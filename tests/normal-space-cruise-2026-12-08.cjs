// 2026-12-08 (#92). User「全力航行してるのに反応炉が100%で動いてない」「航行時は普通にスロットルに合わせて出して。巡航は操作により行う。
// 巡航は艦隊で1番燃料を使わず遠くへ行ける速度になる。」「別モードではなくスロットル操作で行う」「質量に対しての相対性理論的な値があるはずだ」
// 「警告を出すのは7日間の順行ではなく1時間の全力稼働が可能かどうかで」, and the answer 「本来の加速（定格）」 to what a stowed ship's full
// throttle gives.
//  - A ship with its shield stowed moves on the physical scale (C.motionScaleOf 1): its throttle is its engines' throttle, full ahead is
//    the reactor at 100% and the whole rated acceleration. Deployed, the battle's scale (FLEET_RULES.accelScale) as before.
//  - The wake's resistance is per rest mass and relativistic above SHIELD_STOW.relativisticFromMps.
//  - The cruise (C.cruiseSpeed, C.groupCruise, C.designCruise) is the speed where the ship of the group that gets least far gets farthest,
//    with the fuel to reach it and to stop again taken out of the tank first.
//  - The design warns when the tank does not hold one hour of full power (code full-power-fuel); the 7-day cruise warnings are gone.
//  - On the strategic map a stowed ship and a stowed formation speed up, brake and stop at the mark without running past it, and the
//    engines idle once they are there.
// The ship is the Dreadnought-class the user rebuilt (tests/helpers/user-dreadnought.cjs).
const path=require('node:path'),assert=require('node:assert/strict'),{test}=require('node:test');
const root=path.resolve(process.env.KS_TEST_ROOT||path.join(__dirname,'..')),rt=require(path.join(root,'scripts/update-ship-examples.cjs')).loadRuntime(root),{C,R}=rt;
const D=require('./helpers/user-dreadnought.cjs');let made=null;const design=()=>made||(made=D.design(C));
const c=C.HYPERMATTER.c,near=(a,b,rel,msg)=>assert.ok(Math.abs(a-b)<=rel*Math.max(Math.abs(a),Math.abs(b)),`${msg||''} ${a} vs ${b}`);

test('the Lorentz factor and the relativistic wake',()=>{
 assert.equal(C.lorentzGamma(0),1);near(C.lorentzGamma(.6*c),1.25,1e-12);assert.equal(C.lorentzGamma(c),Infinity);
 const M=1e10,from=C.SHIELD_STOW.relativisticFromMps;
 // below the threshold the plain figure; just above it the relativistic one, which differs there by parts in 1e8 (no step in the curve)
 const lo=C.wakeResistanceAccel(M,from),hi=C.wakeResistanceAccel(M,from*(1+1e-9));near(lo,hi,1e-6,'continuous at the threshold');
 // it grows with speed all the way and is finite below c
 let last=0;for(const f of [1e-4,1e-3,.01,.1,.5,.9,.99,.999999]){const r=C.wakeResistanceAccel(M,f*c);assert.ok(Number.isFinite(r)&&r>last,`at ${f}c: ${r}`);last=r;}
 assert.equal(C.wakeResistanceAccel(M,c),Infinity);
 // the same figure by momentum per rest mass
 const v=.5*c,g=C.lorentzGamma(v);near(C.wakeResistanceAccel(M,v),C.wakeResistanceByMomentum(M,g*v),1e-12);
});

test('the cruise is where the range is greatest, and a group cruises at its shortest-legged ship\'s speed',()=>{
 const b=C.cruiseBasis(design().profile);assert.ok(b.accelMps2>1000&&b.fullFuelW>0&&b.idleFuelW>0&&b.idleFuelW<b.fullFuelW&&b.holdsFuel,JSON.stringify(b));
 const fuelJ=b.fullFuelW*600,one=C.cruiseSpeed([{basis:b,fuelJ,speedMps:0}]);assert.ok(one.speedMps>0&&one.speedMps<one.topSpeedMps&&one.rangeM>0);
 near(one.rangeM,C.cruiseRange(b,fuelJ,one.speedMps,0),1e-9,'the range it reports is the range at its speed');
 for(const k of [.8,.9,1.1,1.25])assert.ok(C.cruiseRange(b,fuelJ,Math.min(one.speedMps*k,one.topSpeedMps),0)<=one.rangeM*(1+1e-9),`no farther at ${k} of it`);
 // more fuel: faster and farther
 const more=C.cruiseSpeed([{basis:b,fuelJ:fuelJ*100,speedMps:0}]);assert.ok(more.speedMps>one.speedMps&&more.rangeM>one.rangeM);
 // no fuel for any burn: no cruise
 assert.equal(C.cruiseSpeed([{basis:b,fuelJ:0,speedMps:0}]).speedMps,0);
 // two ships: the one with less fuel sets it, and the pair gets as far as that one
 const pair=C.cruiseSpeed([{basis:b,fuelJ:fuelJ*100,speedMps:0},{basis:b,fuelJ,speedMps:0}]);assert.equal(pair.limitedBy,1);near(pair.speedMps,one.speedMps,1e-6);near(pair.rangeM,one.rangeM,1e-6);
 // the fuel to reach the speed and stop again is taken first: with only that much the range is the way those two burns cover
 const g=C.lorentzGamma(one.speedMps),r=C.wakeResistanceAccel(b.massKg,one.speedMps),burn=g*one.speedMps*(1/(b.accelMps2-r)+1/b.accelMps2);
 assert.equal(C.cruiseRange(b,b.fullFuelW*burn*.999,one.speedMps,0),0,'short of the two burns: it does not go');
 near(C.cruiseRange(b,b.fullFuelW*burn,one.speedMps,0),2*c*c/b.accelMps2*(g-1),1e-6,'exactly the two burns');
});

test('the design: the cruise rows\' figures, the hours of full power, the one-hour warning (no 7-day cruise)',()=>{
 const {S}=design(),cr=S.wakeCruise;assert.ok(cr&&cr===S.propulsion.cruise);assert.ok(cr.capacityKnown);
 assert.ok(cr.speedMps>1e5&&cr.speedMps<c&&cr.throttle>0&&cr.throttle<.01&&cr.burnSeconds>0&&cr.holdSeconds>0&&cr.rangeM>0,JSON.stringify(cr));
 near(cr.holdFuelW,cr.idleFuelW+(cr.fullFuelW-cr.idleFuelW)*cr.throttle,1e-12);near(cr.forceN,cr.massKg*cr.resistanceMps2,1e-12);
 assert.ok(S.fullPowerSeconds>0&&S.fullPowerSeconds<3600,`this ship's tanks hold minutes of full power: ${S.fullPowerSeconds}`);
 near(S.fullPowerSeconds,C.fuelFullPowerSeconds(S.fuel.capacityJ,C.designReactorRatedW(S)),1e-12,'the same figure as the hours-of-full-power row');
 const warn=S.warnings.filter(x=>x.code==='full-power-fuel');assert.equal(warn.length,1);assert.equal(warn[0].lv,'warn');assert.match(warn[0].text,/全力運転 1 時間/);assert.ok(warn[0].targets?.length>0);
 assert.equal(C.WAKE_RESISTANCE.fullPowerHours,1);assert.equal(C.WAKE_RESISTANCE.cruiseHours,undefined);assert.equal(C.WAKE_RESISTANCE.cruiseSpeedMps,undefined);
 assert.ok(!S.warnings.some(x=>x.code==='cruise-fuel'||x.code==='cruise-thrust'));
});

const unit=stowed=>{const u=C.fleetUnit('a','nebulonb',design().profile,0);u.stowed=!!stowed;u.maneuver=0;u.turnUse=0;u.hyperE=1e40;u.velocity=[0,0,0];return u;};
// As the battle steps a ship: the power, then the heat (without the heat step the governor reads a ship that never cools and holds the engines at a tenth).
function run(u,man,steps=12,dt=.25){const s=C.fleetSystems(u);for(let i=0;i<steps;i++){u.maneuver=man;C.fleetPowerStep(u,s,null,0,dt);C.heatTick(null,u,dt);}return u;}

test('stowed, the throttle is the engines\' throttle: full ahead is the reactor at 100% and the rated acceleration',()=>{
 const b=C.cruiseBasis(design().profile),u=run(unit(true),1),m=C.propulsionMotion(u);assert.ok(C.shieldStowed(u));assert.equal(C.motionScaleOf(u),1);
 near(m.acc0,b.accelMps2,.02,'what it can make is the design\'s full acceleration, unscaled');assert.ok(m.acc/m.acc0>.95,`it makes it: ${m.acc} / ${m.acc0}`);
 assert.ok(u.propulsion.outputRatio>.95,`the engines at their rating: ${u.propulsion.outputRatio}`);assert.ok(C.propulsionOutputShare(u)>.95);
 const g0=C.shipFuelGauge(unit(true)).leftJ,g1=C.shipFuelGauge(u).leftJ,burnW=(g0-g1)/(12*.25);near(burnW,b.fullFuelW,.05,'the tank falls at the full-power rate');
 const h=run(unit(true),.5),mh=C.propulsionMotion(h);assert.ok(mh.acc/mh.acc0>.4&&mh.acc/mh.acc0<.6,`half ahead: ${mh.acc/mh.acc0}`);
 const z=run(unit(true),0);near((g0-C.shipFuelGauge(z).leftJ)/(12*.25),b.idleFuelW,.05,'stopped engines: the idle rate');
});

test('deployed, the battle\'s scale as before',()=>{
 const u=run(unit(false),1),m=C.propulsionMotion(u),b=C.cruiseBasis(design().profile);assert.ok(!C.shieldStowed(u));assert.equal(C.motionScaleOf(u),C.FLEET_RULES.accelScale);
 near(m.acc0,b.accelMps2*C.FLEET_RULES.accelScale,.02);assert.ok(u.propulsion.outputRatio>.95);
});

test('the arrival speed: deployed the square-root plan; stowed a plan that leaves two steps of room',()=>{
 const d=unit(false),s=unit(true),a=C.cruiseBasis(design().profile).accelMps2,dt=.25;
 assert.equal(C.arrivalSpeed(d,3,1000,.5,dt),Math.sqrt(.5*3*1000));
 assert.equal(C.arrivalSpeed(s,a,0,1,dt),0);
 for(const rem of [10,1e3,1e5,1e7,1e9]){const v=C.arrivalSpeed(s,a,rem,1,dt);assert.ok(v>0&&v*2*dt<rem,`at ${rem} m it covers less than the way left in two steps: ${v}`);assert.ok(v<=Math.sqrt(a*rem));if(rem>=1e7)near(v,Math.sqrt(a*rem),.01,'far off, the square-root plan');}
});

const world=n=>{const p=design().profile,own={design:'own',air:[],ground:[],troops:0};return R.createWorld({region:'kuat',seed:13,sensors:false,designs:[{key:'own',name:'Own',p,info:{capital:false,sensor:1}},{key:'enemy',name:'Enemy',p:JSON.parse(JSON.stringify(p)),info:{capital:false,sensor:1}}],sides:[{faction:'rebel',ai:false},{faction:'empire',ai:false}],fleets:[Array.from({length:n},()=>own),[{design:'enemy',air:[],ground:[],troops:0}]]});};

test('the strategic map, one ship 50,000 km: full ahead, brakes, stops at the mark and idles',()=>{
 const w=world(1),u=[...w.units.values()].find(x=>x.side===0),p0=[...u.pos],dir=[Math.cos(u.yaw),0,Math.sin(u.yaw)],dist=5e7,goal=[p0[0]+dir[0]*dist,p0[1],p0[2]+dir[2]*dist];u.hyperE=1e40;
 R.orderUnit(w,u.id,{type:'move',point:goal,stow:'auto'});const acc=C.cruiseBasis(u.p).accelMps2;
 let far=0,top=0,full=0,fuelAtStop=null,stopAt=null;const along=()=>{const d=C.sub(u.pos,p0);return d[0]*dir[0]+d[2]*dir[2];};
 for(let i=0;i<640;i++){R.tick(w,.25);far=Math.max(far,along());top=Math.max(top,C.len(u.velocity));if(u.maneuver>.95)full++;
  if(stopAt==null&&dist-along()<200&&C.len(u.velocity)<1){stopAt=i;fuelAtStop=C.shipFuelGauge(u).leftJ;}}
 assert.ok(u.stowed,'it went with its shield stowed');assert.ok(top>.5*Math.sqrt(acc*dist)*.8,`it used its real acceleration: top ${top}`);assert.ok(full>60,`steps at full ahead: ${full}`);
 assert.ok(far<dist+200,`it does not run past the mark: ${far-dist} m`);assert.ok(stopAt!=null,`it stops at the mark: ${dist-along()} m off at ${C.len(u.velocity)} m/s`);
 assert.ok(Math.abs(u.maneuver)<.01&&Math.abs(u.turnUse||0)<.01,`engines idle there: ${u.maneuver}`);
 const idleJ=C.cruiseBasis(u.p).idleFuelW*(639-stopAt)*.25,spent=fuelAtStop-C.shipFuelGauge(u).leftJ;assert.ok(spent<=idleJ*1.5+1,`after the stop it burns the idle rate, not full power: ${spent} of ${idleJ}`);
});

test('the strategic map, three ships in formation: they keep their stations at full acceleration, stop together and idle',()=>{
 const w=world(3),us=[...w.units.values()].filter(x=>x.side===0),u=us[0],g=w.groups.get(u.group),dir=[Math.cos(u.yaw),0,Math.sin(u.yaw)],dist=5e7,goal=[u.pos[0]+dir[0]*dist,u.pos[1],u.pos[2]+dir[2]*dist];for(const x of us)x.hyperE=1e40;
 R.orderGroup(w,g.id,{type:'move',point:goal});let worst=0,at=0,top=0,start=0,off=0,n=0;
 /* the first seconds from rest are read apart (the engines come up over a step) */
 for(let i=0;i<680;i++){R.tick(w,.25);if(g.tf){if(i<32)start=Math.max(start,g.tf.err||0);else{n++;if((g.tf.err||0)>g.tf.gap)off++;if((g.tf.err||0)>worst){worst=g.tf.err;at=i;}}top=Math.max(top,C.len(g.tf.vel));}}
 assert.ok(start<2*g.tf.gap,`the start: ${start}`);
 assert.ok(us.every(x=>x.stowed));assert.ok(top>3e5,`the formation uses its ships' real acceleration: ${top}`);
 /* measured: 0 m under steady acceleration, 250 m where the frame goes from speeding up to braking */
 assert.equal(off,0,`steps with the mean station error over one interval (${g.tf.gap} m): ${off} of ${n}`);assert.ok(worst<g.tf.gap,`the worst: ${worst} at step ${at}`);
 assert.ok(C.len(C.sub(g.tf.ref,goal))<2000,`the formation is at the mark: ${C.len(C.sub(g.tf.ref,goal))}`);
 for(const x of us){assert.ok(C.len(x.velocity)<1,`stopped: ${C.len(x.velocity)}`);assert.ok(Math.abs(x.maneuver)<.01,`engines idle: ${x.maneuver}`);}
});

test('a fleet battle, a ship ordered stowed 50,000 km: it stops at the mark, keeps its heading and idles',()=>{
 /* measured before the rule (SHIELD_STOW.arriveM): it stopped 120 m past the mark, came about in place at full throttle and burned its tank standing still */
 const u=unit(true);u.pos=[0,0,0];u.yaw=0;u.order={...u.order,type:'move',point:[5e7,0,0],fire:false,stow:'stow'};const B=C.fleetBattle([u],false);B.seed=3;let far=0,full=0,fuel0=null;
 for(let i=0;i<360;i++){C.fleetTick(B,.5);far=Math.max(far,u.pos[0]);if(u.maneuver>.95)full++;if(i===319)fuel0=C.shipFuelGauge(u).leftJ;}
 assert.ok(u.stowed);assert.ok(full>60,`steps at full ahead: ${full}`);assert.ok(far<5e7+C.SHIELD_STOW.arriveM,`past the mark by ${far-5e7} m`);assert.ok(Math.abs(u.pos[0]-5e7)<C.SHIELD_STOW.arriveM&&C.len(u.velocity)<1,`at the mark: ${u.pos[0]-5e7} m, ${C.len(u.velocity)} m/s`);
 assert.ok(Math.abs(u.maneuver)<.01&&Math.abs(u.turnUse||0)<.01,`engines idle: ${u.maneuver}`);assert.ok(Math.abs(C.fleetAngle?C.fleetAngle(u.yaw):u.yaw)<.05,`its heading kept: ${u.yaw}`);
 const idleJ=C.cruiseBasis(u.p).idleFuelW*20,spent=fuel0-C.shipFuelGauge(u).leftJ;assert.ok(spent<=idleJ*1.5+1,`the last 20 s burn the idle rate: ${spent} of ${idleJ}`);
});

// Physics review 2026-12-08 (FAIL, fixed): what moves a stowed ship is what its plant is asked to pay.
test('physics review: the thrust a stowed ship uses is held to what the heat lets its engines run at, and is the thrust paid',()=>{
 const g=unit(true);g._accFull=10000;g._thrCap=.3;assert.equal(C.stowedAccelNow(g,0,14000),3000,'the governor at 0.3: three tenths of the full figure');g._thrCap=1;assert.equal(C.stowedAccelNow(g,0,14000),10000);
 const st=run(unit(true),.6,4);assert.ok(Math.abs(st._thrCap-st.propulsion.throttleAsked/.6)<1e-9,`the step records the share let through: ${st._thrCap}`);
 const u=unit(true);u.pos=[0,0,0];u.yaw=0;u.order={...u.order,type:'move',point:[5e9,0,0],fire:false,stow:'stow'};const B=C.fleetBattle([u],false);B.seed=3;let dv=0,paid=0,v0=0;
 for(let i=0;i<40;i++){C.fleetTick(B,.5);const v=C.len(u.velocity);dv+=v-v0;v0=v;paid+=(u.propulsion?.actualAccelMps2||0)*.5;}
 /* the battle steps the power before the motion, so a step's thrust is paid by the next step's solve: one more step is read for the 40th */
 C.fleetTick(B,.5);paid+=(u.propulsion?.actualAccelMps2||0)*.5;assert.ok(Math.abs(dv/paid-1)<.01,`20 s at full ahead: the speed gained over the acceleration the solves gave: ${dv/paid}`);
});
test('physics review: a stowed ship\'s terminal speed is on the physical scale (the cruise\'s top speed), not the battle\'s',()=>{
 const u=unit(true),b=C.cruiseBasis(u.p);assert.equal(C.propulsionTerminalSpeed(u),C.wakeEquilibriumSpeed(b.massKg,b.accelMps2));assert.equal(C.propulsionTerminalSpeed(u),C.groupCruise([u]).topSpeedMps);
 const d=unit(false);assert.ok(C.propulsionTerminalSpeed(d)<1e4,'deployed: against k(M) v on the battle\'s scale, as before');
});
// Regression review 2026-12-08: a stowed ship whose tank runs dry at full ahead stops gaining speed.
test('regression review: a stowed ship out of fuel at full ahead gains no more speed',()=>{
 const u=unit(true),b=C.cruiseBasis(u.p),f=C.shipFuelState(u);u.pos=[0,0,0];u.yaw=0;u.order={...u.order,type:'move',point:[5e9,0,0],fire:false,stow:'stow'};
 const left0=C.shipFuelGauge(u).leftJ,keep=b.fullFuelW*5;f.fuelEnergyJ=(f.fuelEnergyJ||0)+(left0-keep);assert.ok(Math.abs(C.shipFuelGauge(u).leftJ-keep)<keep*1e-6,'five seconds of full power aboard');
 const B=C.fleetBattle([u],false);B.seed=3;let vAt=null;for(let i=0;i<60;i++){C.fleetTick(B,.5);if(i===19)vAt=C.len(u.velocity);}
 const v=C.len(u.velocity);assert.ok(vAt>0&&vAt<b.accelMps2*(5+1.5),`what five seconds of fuel and a step's lag give at most: ${vAt}`);assert.ok(v<=vAt*1.001,`no speed gained after the tank is dry: ${v} vs ${vAt}`);
});
// Browser check 2026-12-08: in the trial (outside a fleet battle) nothing writes the flown ship's speed to its unit, so the cruise readout
// took the fuel spent on the speed already made as fuel lost and fell as the ship gathered way (1,088 → 925 km/s over 44 s at full ahead).
test('browser check: the cruise figure counts the speed a ship has, so it holds while the ship works up to it',()=>{
 const u=unit(true),b=C.cruiseBasis(u.p),f=C.shipFuelState(u),at0=C.groupCruise([u]).speedMps;
 const v=b.accelMps2*40,burnt=b.fullFuelW*C.lorentzGamma(v)*40;f.fuelEnergyJ=(f.fuelEnergyJ||0)+burnt;const still=C.groupCruise([u]).speedMps;u.velocity=[v,0,0];const under=C.groupCruise([u]).speedMps;
 assert.ok(still<at0*.9,`the fuel of 40 s at full ahead gone and the ship still at rest: ${still} of ${at0}`);assert.ok(Math.abs(under/at0-1)<.01,`the same fuel gone into ${v} m/s: ${under} of ${at0}`);
 const app=require('node:fs').readFileSync(require('node:path').join(__dirname,'..','js','app.js'),'utf8'),fn=app.slice(app.indexOf('function trialCruiseHTML('),app.indexOf('function trialReset('));
 assert.match(fn,/velocity:\(trial\.V\|\|\[0,0,0\]\)\.slice\(\)/,'the trial hands the flown ship\'s own speed to the cruise figure');
});
