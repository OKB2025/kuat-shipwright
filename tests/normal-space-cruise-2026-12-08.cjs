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
// 2026-12-22 #184 (setup changed; user「最高速度はシールド展開有り無しに関わらず、ターボレーザーの射撃の反動抑制のために停止力がかかるという設定にして」, answer「巡航中は切る」): a ship moves as these tests say while the holding force is off
// (u.cruising), which used to go with the shield being stowed; "stowed" in the names and messages below is a cruising ship, its shield stowed.
const path=require('node:path'),assert=require('node:assert/strict'),{test}=require('node:test');
const root=path.resolve(process.env.KS_TEST_ROOT||path.join(__dirname,'..')),rt=require('./helpers/cruise-runtime.cjs').cruiseRuntime(root,{fast:true/* a ship whose MGLT is above the lane's speed */})/* 2026-12-22 #184: the fleet battle's stepper with nobody to fight, so that a ship cruises there */,{C,R}=rt;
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
 near(C.cruiseRange(b,b.fullFuelW*burn*(1+1e-12)/* 2026-12-21 (rounding only): exactly the burn fell one bit short at the new thrust */,one.speedMps,0),2*c*c/b.accelMps2*(g-1),1e-6,'exactly the two burns');
});

test('the design: the cruise rows\' figures, the hours of full power, the one-hour warning (no 7-day cruise)',()=>{
 const {S}=design(),cr=S.wakeCruise;assert.ok(cr&&cr===S.propulsion.cruise);assert.ok(cr.capacityKnown);
 assert.ok(cr.speedMps>1e5&&cr.speedMps<c&&cr.throttle>0&&cr.throttle<.01&&cr.burnSeconds>0&&cr.holdSeconds>0&&cr.rangeM>0,JSON.stringify(cr));
 near(cr.holdFuelW,cr.idleFuelW+(cr.fullFuelW-cr.idleFuelW)*cr.throttle,1e-12);near(cr.forceN,cr.massKg*cr.resistanceMps2,1e-12);
 assert.ok(S.fullPowerSeconds>0,`full power: ${S.fullPowerSeconds}`)/* 2026-12-10 #102 (expectation changed): was < 1 h; the 12-10 test ship's one tank lasts 4,083 s (1.13 h) at full power, so it has no warning. The warning itself is tested with tank sizes on both sides of the hour in hypermatter-compression-2026-12-09 */;
 near(S.fullPowerSeconds,C.fuelFullPowerSeconds(S.fuel.capacityJ,C.designReactorRatedW(S)),1e-12,'the same figure as the hours-of-full-power row');
 const warn=S.warnings.filter(x=>x.code==='full-power-fuel');assert.equal(warn.length,S.fullPowerSeconds<3600?1:0);if(warn.length){assert.equal(warn[0].lv,'warn');assert.match(warn[0].text,/全力運転 1 時間/);assert.ok(warn[0].targets?.length>0);}
 assert.equal(C.WAKE_RESISTANCE.fullPowerHours,1);assert.equal(C.WAKE_RESISTANCE.cruiseHours,undefined);assert.equal(C.WAKE_RESISTANCE.cruiseSpeedMps,undefined);
 assert.ok(!S.warnings.some(x=>x.code==='cruise-fuel'||x.code==='cruise-thrust'));
});

const unit=stowed=>{const u=C.fleetUnit('a','nebulonb',design().profile,0);u.stowed=!!stowed;u.cruising=!!stowed;u.maneuver=0;u.turnUse=0;u.hyperE=1e40;u.velocity=[0,0,0];return u;};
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

test('the arrival speed: deployed and stowed, a plan that leaves two steps of room',()=>{
 const d=unit(false),s=unit(true),a=C.cruiseBasis(design().profile).accelMps2,dt=.25;
 {/* 2026-12-22 #184 (expectation changed; user「シールド展開時の艦の停止速度が遅過ぎる」, answer「5倍速く」): under the holding force the stop is planned with the force itself, which always acts, and half the thrust asked (.5 of 3 m/s²), and
    eased so that a step never covers more than a third of the way left. Worked out here by stepping that stop: from the speed before the easing it takes 1,000 m. It was the stowed ship's plan (half the thrust, half a step more room): 27.1 m/s.
    (2026-12-22 #169 (expectation changed; user「抵抗はシールド出力で決まるのでは？」「1 MGLT = 20 m/s」): the deployed resistance is a fifteenth of what it was and less, and no longer takes the way off, so a deployed ship plans its stop as a stowed one does (half the thrust, half a step more room): 27.106 m/s, was 38.718 by the share of the old, strong resistance; with that plan ships ran kilometres past their mark and circled it (tests/armor-battle-review-2026-12-22.cjs)) */
  const k=C.motionResistanceRate(C.motionMassKg(d.p))*C.unitResistanceShare(d),a=.5*C.STOWED_STOP_SHARE*3,v=C.arrivalSpeed(d,3,1000,.5,dt),v0=1/(1/v-3*dt/1000);let x=0,w=v0;const h=1e-4;while(w>0){x+=w*h;w-=(k*w+a)*h;}near(x,1000,1e-3,'the stop the plan is made for');assert.ok(v*dt<=1000/3);near(C.arrivalSpeed(d,3,1000,.5,0),v0,1e-9);}
 assert.equal(C.arrivalSpeed(s,a,0,1,dt),0);
 for(const rem of [10,1e3,1e5,1e7,1e9]){const v=C.arrivalSpeed(s,a,rem,1,dt);assert.ok(v>0&&v*2*dt<rem,`at ${rem} m it covers less than the way left in two steps: ${v}`);assert.ok(v<=Math.sqrt(a*rem));if(rem>=1e7)near(v,Math.sqrt(a*C.STOWED_STOP_SHARE*rem)/* 2026-12-09 #97 D (expectation changed): a stowed ship plans its stop on 1/THRUST_SCALE of what it can use (2026-12-10 #102 (expectation changed): that share is C.STOWED_STOP_SHARE, .5, the same figure; it no longer follows THRUST_SCALE, now 6.1184) — the room it had before the thrust was doubled */,.02/* was .01; fifth review: the plan leaves half a step more room (h = 1.5 a dt), 1.4 % under the square root at 10,000 km */,'far off, the square-root plan');}
});

const world=n=>{const p=design().profile,own={design:'own',air:[],ground:[],troops:0};return R.createWorld({region:'kuat',seed:13,sensors:false,designs:[{key:'own',name:'Own',p,info:{capital:false,sensor:1}},{key:'enemy',name:'Enemy',p:JSON.parse(JSON.stringify(p)),info:{capital:false,sensor:1}}],sides:[{faction:'rebel',ai:false},{faction:'empire',ai:false}],fleets:[Array.from({length:n},()=>own),[{design:'enemy',air:[],ground:[],troops:0}]]});};

/* 2026-12-09 #97: 50,000 km at the controlled speed takes 360 to 500 s; the run is as long as that needs (it was 640 steps, 160 s). */
const STEPS7=2400;
test('the strategic map, one ship 50,000 km: full ahead, brakes, stops at the mark and idles',()=>{
 const w=world(1),u=[...w.units.values()].find(x=>x.side===0),p0=[...u.pos],dir=[Math.cos(u.yaw),0,Math.sin(u.yaw)],dist=5e7,goal=[p0[0]+dir[0]*dist,p0[1],p0[2]+dir[2]*dist];u.hyperE=1e40;
 R.orderUnit(w,u.id,{type:'move',point:goal,stow:'auto',stay:true/* 2026-12-28 to stop there: docs/idle-cruise-2026-12-28.md */});const acc=C.cruiseBasis(u.p).accelMps2;
 let far=0,top=0,full=0,v8=0,fuelAtStop=null,stopAt=null;const along=()=>{const d=C.sub(u.pos,p0);return d[0]*dir[0]+d[2]*dir[2];};
 for(let i=0;i<STEPS7;i++){R.tick(w,.25);if(i===7)v8=C.len(u.velocity);far=Math.max(far,along());top=Math.max(top,C.len(u.velocity));if(u.maneuver>.95)full++;
  if(stopAt==null&&dist-along()<200&&C.len(u.velocity)<1){stopAt=i;fuelAtStop=C.shipFuelGauge(u).leftJ;}}
 /* 2026-12-09 #97 (traffic control): the expectation was "top > 0.4 sqrt(acc dist)" (345 km/s on 50,000 km) and over 60 steps at full
    ahead. A stowed ship is now held to the controlled speed (100 km/s inside the jump-exclusion zone, 140 outside), which this ship
    reaches in under 10 s: it must reach the control, never pass it, and get there at its real acceleration (the first seconds). */
 assert.ok(u.stowed,'it went with its shield stowed');assert.ok(top>=C.TRAFFIC_CONTROL.controlledSpeedMps*.999&&top<=C.TRAFFIC_CONTROL.laneSpeedMps*(1+1e-9),`it runs at the controlled speed: top ${top}`);assert.ok(v8>.8*Math.min(acc*2,C.TRAFFIC_CONTROL.controlledSpeedMps),`it used its real acceleration: ${v8} m/s after 2 s`);assert.ok(full>=8/* 2026-12-21 #170 (expectation changed): measured 13; this ship makes 4,265 G at THRUST_SCALE 37.7 (was 1,117 G), so it is at the controlled speed and stopped from it in fewer steps (the bound was 36). *//* measured 43. 2026-12-09 #97 D (expectation changed): at twice the thrust the ship is at its speed and stopped from it in fewer steps (the bound was 60, measured 76) */,`steps at full ahead: ${full}`);
 assert.ok(far<dist+200,`it does not run past the mark: ${far-dist} m`);assert.ok(stopAt!=null,`it stops at the mark: ${dist-along()} m off at ${C.len(u.velocity)} m/s`);
 assert.ok(Math.abs(u.maneuver)<.01&&Math.abs(u.turnUse||0)<.01,`engines idle there: ${u.maneuver}`);
 const idleJ=C.cruiseBasis(u.p).idleFuelW*(STEPS7-1-stopAt)*.25,spent=fuelAtStop-C.shipFuelGauge(u).leftJ;assert.ok(spent<=idleJ*1.5+1,`after the stop it burns the idle rate, not full power: ${spent} of ${idleJ}`);
});

test('the strategic map, three ships in formation: they keep their stations at full acceleration, stop together and idle',()=>{
 const w=world(3),us=[...w.units.values()].filter(x=>x.side===0),u=us[0],g=w.groups.get(u.group),dir=[Math.cos(u.yaw),0,Math.sin(u.yaw)],dist=5e7,goal=[u.pos[0]+dir[0]*dist,u.pos[1],u.pos[2]+dir[2]*dist];for(const x of us)x.hyperE=1e40;
 R.orderGroup(w,g.id,{type:'move',point:goal,stay:true});let worst=0,at=0,top=0,start=0,off=0,n=0,space=0;const pairs=[[0,1],[0,2],[1,2]],sep=()=>pairs.map(([a,b])=>C.len(C.sub(us[a].pos,us[b].pos))),sep0=sep();
 /* the first seconds from rest are read apart (the engines come up over a step) */
 for(let i=0;i<STEPS7+200;i++){R.tick(w,.25);if(g.tf){if(i<32)start=Math.max(start,g.tf.err||0);else{n++;if((g.tf.err||0)>g.tf.gap)off++;if((g.tf.err||0)>worst){worst=g.tf.err;at=i;}}top=Math.max(top,C.len(g.tf.vel));sep().forEach((d,k)=>{space=Math.max(space,Math.abs(d-sep0[k]));});}}
 assert.ok(start<2*g.tf.gap,`the start: ${start}`);
 /* 2026-12-09 #97: "top > 300 km/s" was the frame at the ships' free acceleration; under the control the frame runs at the frame's
    share (0.9) of the controlled speed of the place and no faster than the lane's 140 km/s. */
 assert.ok(us.every(x=>x.stowed));assert.ok(top>=.9*C.TRAFFIC_CONTROL.controlledSpeedMps*.999&&top<=C.TRAFFIC_CONTROL.laneSpeedMps*(1+1e-9),`the formation runs at the controlled speed: ${top}`);
 /* measured: 0 m under steady acceleration; where the frame goes from speeding up to braking the ships answer a step late, all three
    alike: 1,095 m for 5 steps of 648 (it was 250 m, and the bounds 0 steps and one interval, while a stowed ship used its full figure
    at once — fifth review: that thrust was used before any solve had made it). The ships keep their spacing through it (below). */
 /* 2026-12-09 #97 (traffic control): the group now coasts at the controlled speed with its engines at rest (90 km/s inside the
    jump-exclusion zone, 126 outside: the frame's .9 of 100 and 140), and where the control rises it speeds up again from idle engines.
    For the first seconds of that the heat governor lets through 0.10 to 0.59 of the thrust ordered (it lets all of it through while
    the engines are kept running, as on the old run, which never coasted). The frame changes its speed by what its ships can use
    (stowedUsableAccel) and plans its stop on TF.stowedBrake of the rated figure; measured with that: the ships fall 6,852 m astern
    (8.2 intervals; 55 ms of way at that speed) for 51 steps of 2,568 at the rise, all three alike (the spacing bound below stands),
    and are on station through the braking and at the mark. Before those two changes: 92 km ahead of station in the braking and 30 km
    past the mark. The bounds were 8 steps and 1.5 intervals; they are 60 steps and 9 intervals. */
 assert.ok(off<=60,`steps with the mean station error over one interval (${g.tf.gap} m): ${off} of ${n}`);assert.ok(worst<16*g.tf.gap/* measured 12,268 m (14.7 intervals) at the rise from 100 to 140 km/s. 2026-12-09 #97 D (expectation changed): a step of thrust is twice what it was, and the ships fall twice as far astern of the frame while the heat governor holds them (6,852 m and a bound of 9 intervals before); the count of steps and the spacing bounds stand */,`the worst: ${worst} at step ${at}`);assert.ok(space<.05*g.tf.gap,`the ships' spacing moves by ${space} m at most`);
 assert.ok(C.len(C.sub(g.tf.ref,goal))<2000,`the formation is at the mark: ${C.len(C.sub(g.tf.ref,goal))}`);
 for(const x of us){assert.ok(C.len(x.velocity)<1,`stopped: ${C.len(x.velocity)}`);assert.ok(Math.abs(x.maneuver)<.01,`engines idle: ${x.maneuver}`);}
});

test('a fleet battle, a ship ordered stowed 50,000 km: it stops at the mark, keeps its heading and idles',()=>{
 /* measured before the rule (SHIELD_STOW.arriveM): it stopped 120 m past the mark, came about in place at full throttle and burned its tank standing still */
 const u=unit(true);u.pos=[0,0,0];u.yaw=0;u.order={...u.order,type:'move',point:[5e7,0,0],fire:false,stow:'stow'};const B=C.fleetBattle([u],false);B.seed=3;let far=0,full=0,fuel0=null,top9=0;
 for(let i=0;i<900;i++){C.fleetTick(B,.5);top9=Math.max(top9,C.len(u.velocity));far=Math.max(far,u.pos[0]);if(u.maneuver>.95)full++;if(i===859)fuel0=C.shipFuelGauge(u).leftJ;}/* 2026-12-10 #102 (expectation changed): 900 steps and the idle burn from step 859 (820 and 779 before): the 12-10 test ship (1,100 G) takes longer to stop than the old one, at the mark about step 802 (probe nsc9.cjs) */
 /* 2026-12-09 #97: over 60 steps at full ahead before; the ship is at the lane's 140 km/s in 9.4 s (19 steps) and brakes for as long */
 assert.ok(u.stowed);assert.ok(full>=5/* 2026-12-21 #170 (expectation changed): measured 7 at 4,265 G (was 1,117 G; the bound was 19). *//* measured 23. 2026-12-09 #97 D (expectation changed): at twice the thrust the lane's 140 km/s is reached in 4.7 s (the bound was 38, measured 47) */,`steps at full ahead: ${full}`);assert.ok(top9<=C.TRAFFIC_CONTROL.laneSpeedMps*(1+1e-9)&&top9>=C.TRAFFIC_CONTROL.laneSpeedMps*.999,`held to the lane's speed: ${top9}`);assert.ok(far<5e7+C.SHIELD_STOW.arriveM,`past the mark by ${far-5e7} m`);assert.ok(Math.abs(u.pos[0]-5e7)<C.SHIELD_STOW.arriveM&&C.len(u.velocity)<1,`at the mark: ${u.pos[0]-5e7} m, ${C.len(u.velocity)} m/s`);
 assert.ok(Math.abs(u.maneuver)<.01&&Math.abs(u.turnUse||0)<.01,`engines idle: ${u.maneuver}`);assert.ok(Math.abs(C.fleetAngle?C.fleetAngle(u.yaw):u.yaw)<.05,`its heading kept: ${u.yaw}`);
 const idleJ=C.cruiseBasis(u.p).idleFuelW*20,spent=fuel0-C.shipFuelGauge(u).leftJ;assert.ok(spent<=idleJ*1.5+1,`the last 20 s burn the idle rate: ${spent} of ${idleJ}`);
});

// Physics review 2026-12-08 (FAIL, fixed): what moves a stowed ship is what its plant is asked to pay.
test('physics review: the thrust a stowed ship uses is held to what the heat lets its engines run at, and is the thrust paid',()=>{
 const g=unit(true);g._accFull=10000;g._thrCap=.3;/* fifth review: a stowed ship uses no more than its plant made this tick (stowedAccelNow gives back what it is handed); these read 3000 and 10000, the full figure by the step's heat cap */assert.equal(C.stowedAccelNow(g,0,14000),0,'nothing made, nothing to use');assert.equal(C.stowedAccelNow(g,2500,14000),2500,'what the solve made');near(C.arrivalSpeed(g,14000,1e6,1,0),Math.sqrt(3000*C.STOWED_STOP_SHARE*1e6)/* 2026-12-09 #97 D (expectation changed): a stowed ship plans its stop on 1/THRUST_SCALE of what it can use (2026-12-10 #102 (expectation changed): that share is C.STOWED_STOP_SHARE, .5, the same figure; it no longer follows THRUST_SCALE, now 6.1184) — the room it had before the thrust was doubled */,1e-9,'the plan: the full figure by the step\'s heat cap');
 const st=run(unit(true),.6,4);assert.ok(Math.abs(st.propulsion.throttleAsked-Math.min(.6*st._thrGov,st._thrCap))<1e-9,`the step records what it let through: the governor's share ${st._thrGov}, the cap ${st._thrCap}`);
 const u=unit(true);u.pos=[0,0,0];u.yaw=0;u.order={...u.order,type:'move',point:[5e9,0,0],fire:false,stow:'stow'};const B=C.fleetBattle([u],false);B.seed=3;let dv=0,paid=0,v0=0;
 for(let i=0;i<6/* 2026-12-21 #170 (changed): read over 3 s: at 4,265 G the ship is at the lane's 140 km/s after 3.3 s *//* 2026-12-09 #97 D (changed): read over 4 s (it was 8 s): at twice the thrust the ship is at the lane's 140 km/s after 4.7 s */;i++){C.fleetTick(B,.5);const v=C.len(u.velocity);dv+=v-v0;v0=v;paid+=(u.propulsion?.actualAccelMps2||0)*.5;}
 /* the battle steps the power before the motion, and the motion uses what that solve made (fifth review; one more solve was read for the 40th step while a step's thrust was made by the next) */
 /* 2026-12-09 #97: read over 8 s (it was 20 s): the ship is at the lane's 140 km/s after 9.4 s, and what it pays from there holds the speed against the wake and adds none */
 assert.ok(Math.abs(dv/paid-1)<.01,`3 s at full ahead: the speed gained over the acceleration the solves gave: ${dv/paid}`);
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
 const T=800/* 2026-12-10 #102 (expectation changed): 800 s at full ahead, was 40 s; the 12-10 test ship's tank lasts 4,083 s at full power (the old one's minutes), so 40 s of it moved the figure by about 1 % */,v=b.accelMps2*T,burnt=b.fullFuelW*C.lorentzGamma(v)*T;f.fuelEnergyJ=(f.fuelEnergyJ||0)+burnt;const still=C.groupCruise([u]).speedMps;u.velocity=[v,0,0];const under=C.groupCruise([u]).speedMps;
 assert.ok(still<at0*.9,`the fuel of 40 s at full ahead gone and the ship still at rest: ${still} of ${at0}`);assert.ok(Math.abs(under/at0-1)<.01,`the same fuel gone into ${v} m/s: ${under} of ${at0}`);
 const app=require('node:fs').readFileSync(require('node:path').join(__dirname,'..','js','app.js'),'utf8'),fn=app.slice(app.indexOf('function trialCruiseHTML('),app.indexOf('function trialReset('));
 assert.match(fn,/velocity:\(trial\.V\|\|\[0,0,0\]\)\.slice\(\)/,'the trial hands the flown ship\'s own speed to the cruise figure');
});

// Physics review and the extra state review 2026-12-08 (second round, both FAIL, fixed): the first fix held the thrust used to one ratio
// (throttle let through / throttle ordered) of the full figure, so a ship ordering less than the governor's share used all it ordered
// and paid the governor's share of it; the mover ordered need / the RATED acceleration, so a ship with engines lost paid for part of
// what it used; and the full figure, read only at 0.02 of the throttle or more, stayed after the engines were lost while holding a speed.
const engines=()=>design().profile.modules.map((m,i)=>m.k==='engine'?i:-1).filter(i=>i>=0);
function paidRun({prep,each,point=5e9,steps=40}={}){
 const u=unit(true);u.pos=[0,0,0];u.yaw=0;u.order={...u.order,type:'move',point:[point,0,0],fire:false,stow:'stow'};if(prep)prep(u);const B=C.fleetBattle([u],false);B.seed=3;let dv=0,paid=0,v0=0,gmin=1,unpaid=0;
 /* fifth review: a tick is solve, then motion, and the motion uses what that solve made — `unpaid` is the most any step used over it (m/s²) */
 for(let i=0;i<steps;i++){if(each)each(u,i);C.fleetTick(B,.5);const v=u.velocity[0];dv+=Math.abs(v-v0);v0=v;paid+=(u.propulsion?.actualAccelMps2||0)*.5;if(u.stowed&&u.propulsion?.motionScale===1)unpaid=Math.max(unpaid,(u._accUsed||0)-(u.propulsion.actualAccelMps2||0));gmin=Math.min(gmin,u.heatGov?.engine??1);}
 return {u,dv,paid,gmin,unpaid};
}
test('second review: with the heat governor holding the engines back, a stowed ship uses what its plant pays — at full ahead and braking to a mark',()=>{
 const hot=u=>{C.heatOf(u).runK=.3;};
 const a=paidRun({each:hot});assert.ok(a.gmin<.5,`the governor is at work: ${a.gmin}`);assert.ok(a.dv/a.paid>.94&&a.dv/a.paid<=1+1e-9/* measured 0.9586 (within .01 of 1 before). 2026-12-09 #97 D (expectation changed): a step of thrust is twice what it was (7.5 km/s), and so is what the step that reaches a speed, or the governor's swing, leaves made and not used. Never over 1, no step uses more than was made. */,`full ahead: ${a.dv/a.paid}`);assert.ok(a.unpaid<1e-6,`no step uses more than was made: ${a.unpaid}`);
 const b=paidRun({each:hot,point:3e6,steps:60});assert.ok(b.gmin<.5);assert.ok(b.dv/b.paid>.95&&b.dv/b.paid<=1+1e-9,`out and braking, part throttle (measured 1.024 at first; within .01 of 1 while thrust was used a step before it was made; now never over 1, and what is ordered and not needed a step later is made and not used): ${b.dv/b.paid}`);assert.ok(b.unpaid<1e-6,`${b.unpaid}`);
 const g=unit(true);g._accFull=10000;g._accSlope=12000;g._thrGov=.3;assert.equal(C.stowedBillAccel(g,14000),12000,'ordered on the slope the engines last gave');/* fifth review: stowedPaidShare is gone (it gave the share of an order the next solve would make; the motion now uses what was made) */
});
test('second review: a stowed ship with engines lost orders throttle on what it has left and pays for what it uses',()=>{
 const e=engines(),half=u=>{u.mods=design().profile.modules.map(()=>1);e.filter((_,i)=>i%2).forEach(i=>{u.mods[i]=0;});};
 const r=paidRun({prep:half});assert.ok(r.dv>1e5,`it still makes way: ${r.dv}`);assert.ok(r.dv/r.paid<=1+1e-9&&r.unpaid<1e-6,`no thrust unpaid: ${r.dv/r.paid}, ${r.unpaid}`);assert.ok(r.dv/r.paid>.86/* 2026-12-21 #170 (expectation changed; user「インペリアル級の加速度は2300Gでは？」, one factor for every ship): measured 0.8741 (the bound was .91); the 12-10 ship makes 4,265 G now, so a step of thrust, and what the last step leaves unused, is larger. *//* measured 0.9275 (the bound was .95). 2026-12-09 #97 D (expectation changed): a step of thrust is twice what it was (7.5 km/s), and so is what the step that reaches a speed, or the governor's swing, leaves made and not used. Never over 1, no step uses more than was made. */,`${r.dv/r.paid}`);
 const d=unit(true);half(d);assert.equal(C.stowedAccelNow(d,0,14000),0,'damaged and no solve read yet: none this step');const h=unit(true);assert.equal(C.stowedAccelNow(h,0,14000),0/* was > 0 (a whole ship started on the healthy figure); fifth review: that first step was 7.5 km/s no solve had made — it waits a step like any other */,'a whole ship from rest: nothing made yet');
 const b=unit(true);b._accFull=7000;assert.equal(C.stowedBillAccel(b,14000),7000);b._accSlope=7400;assert.equal(C.stowedBillAccel(b,14000),7400);assert.equal(C.stowedBillAccel(unit(false),14000),14000);
});
test('second review: engines lost while holding a speed leave nothing to use, however small the throttle was',()=>{
 const u=unit(true),e=engines(),s=C.fleetSystems(u);u.velocity=[5e5,0,0];run(u,1,4);C.stowedAccelNow(u,0,C.propulsionMotion(u).acc0);assert.ok(u._accFull>1e4);
 for(let i=0;i<4;i++){u.maneuver=0;C.fleetPowerStep(u,s,null,0,.25);C.heatTick(null,u,.25);C.stowedAccelNow(u,0,C.propulsionMotion(u).acc0);}
 const held=u._accFull;assert.ok(u.propulsion.throttleAsked>0&&u.propulsion.throttleAsked<.02,`holding: throttle ${u.propulsion.throttleAsked}`);assert.ok(held>1e4,`a small throttle does not raise or lose the figure: ${held}`);
 u.mods=design().profile.modules.map(()=>1);e.forEach(i=>{u.mods[i]=0;});const s2=C.fleetSystems(u);u.maneuver=0;C.fleetPowerStep(u,s2,null,0,.25);
 assert.equal(u.propulsion.actualAccelMps2,0);assert.equal(C.stowedAccelNow(u,0,C.propulsionMotion(u).acc0),0,'none to use');assert.equal(u._accFull,0/* was undefined (third review: the step a reading is dropped reads no solve). Fourth review: the solve at hand was made for the drive as it is now (_solveSig), so it is read at once — a ship wearing every step never read one */,'the ship changed: the old reading is dropped and the solve made since is read');
 {const k=unit(true);k.velocity=[5e5,0,0];run(k,1,4);C.stowedAccelNow(k,0,C.propulsionMotion(k).acc0);assert.ok(k._accFull>1e4);k.mods=design().profile.modules.map(()=>1);e.forEach(i=>{k.mods[i]=0;});assert.equal(C.stowedAccelNow(k,0,C.propulsionMotion(k).acc0),0);assert.equal(k._accFull,undefined,'engines lost after the solve: that solve is not read');}
 u.maneuver=0;C.fleetPowerStep(u,s2,null,0,.25);assert.equal(C.stowedAccelNow(u,0,C.propulsionMotion(u).acc0),0,'and the next solve reads none');assert.equal(u._accFull,0);
});
test('second review: holding a speed through the mover (maneuver = the wake over the full figure) burns the design\'s holding figure',()=>{
 const u=unit(true),b=C.cruiseBasis(u.p),cr={...C.groupCruise([u]),holdFuelW:design().S.wakeCruise.holdFuelW},s=C.fleetSystems(u),acc0=C.propulsionMotion(u).acc0;u.velocity=[cr.speedMps,0,0];
 const need=C.wakeResistanceAccel(b.massKg,cr.speedMps);let J0=null,J1=null;
 for(let i=0;i<40;i++){u.maneuver=need/C.stowedBillAccel(u,acc0);C.fleetPowerStep(u,s,null,0,.25);C.heatTick(null,u,.25);C.stowedAccelNow(u,0,acc0);if(i===19)J0=C.shipFuelGauge(u).leftJ;}J1=C.shipFuelGauge(u).leftJ;
 near((J0-J1)/5,cr.holdFuelW,.02,'the fuel a second');near(u.propulsion.actualAccelMps2,need,.02,'and the thrust is the wake\'s, not 1.19 of it');
});
test('second review: the trial hands its escorts\' speeds to the cruise figure too, and stored derived figures are keyed by the wake model',()=>{
 const fs=require('node:fs'),app=fs.readFileSync(path.join(root,'js','app.js'),'utf8'),fn=app.slice(app.indexOf('function trialCruiseHTML('),app.indexOf('function trialReset('));
 assert.match(fn,/Object\.create\(x\),\{velocity:\(e\.V\|\|\[0,0,0\]\)\.slice\(\)\}/);assert.ok(C.profileModelKey().includes('w'+C.WAKE_RESISTANCE.version+'.'),C.profileModelKey().slice(0,80));
});

// Physics review 2026-12-08 (third round, FAIL, fixed): the readings were kept across a change of the ship — one that stowed again after
// losing engines while deployed, or lost them at rest, moved a step on what it had before (measured 6.7 and 7.5 km/s in half a second).
test('third review: a reading taken before the ship changed is not used — stowed again after damage, or damaged at rest',()=>{
 const e=engines(),half=u=>{u.mods=design().profile.modules.map(()=>1);e.filter((_,i)=>i%2).forEach(i=>{u.mods[i]=0;});};
 const go=script=>{const u=unit(true);u.pos=[0,0,0];u.yaw=0;u.order={...u.order,type:'move',point:[5e9,0,0],fire:false,stow:'stow'};const B=C.fleetBattle([u],false);B.seed=3;const dv=[];let v0=0;
  for(let i=0;i<12;i++){script(u,i);C.fleetTick(B,.5);const v=C.len(u.velocity);dv.push(v-v0);v0=v;}return {u,dv};};
 const a=go((u,i)=>{if(i===4)u.order={...u.order,stow:'deploy',holding:'on'};if(i===6){half(u);u.order={...u.order,stow:'stow',holding:'auto'};}});
 assert.ok(a.dv[3]>3000,`stowed and whole it makes way: ${a.dv[3]}`);assert.ok(a.u.stowed);assert.ok(Math.abs(a.dv[6])<C.cruiseBasis(design().profile).accelMps2*C.FLEET_RULES.accelScale*.5*1.02/* 2026-12-22 #184 (expectation changed): one step on the thrust of the last solve, made under the holding force: 409 m/s² at 1/100 (「5倍速く」) for half a second, 204 m/s; the bound was 100 m/s at 1/500 */,`the step it stows again, damaged: ${a.dv[6]} m/s (6,743 before)`);assert.ok(a.dv[8]>3000,`then on what its engines give: ${a.dv[8]}`);
 const b=go((u,i)=>{if(i<6)u.order={...u.order,type:'hold'};if(i===5)half(u);if(i===6)u.order={...u.order,type:'move',point:[5e9,0,0]};});
 assert.ok(Math.abs(b.dv[6])<100,`damaged at rest, the first step under way: ${b.dv[6]} m/s (7,470 before)`);assert.ok(b.dv[7]>3000,`${b.dv[7]}`);
 const g=unit(true);g._accFull=10000;g._accSlope=11000;/* fifth review: stowedAccelNow gives back what the solve made; the reading is looked at itself */C.stowedAccelNow(g,0,14000);assert.equal(g._accFull,10000);g.mods=design().profile.modules.map(()=>1);C.stowedAccelNow(g,0,14000);assert.equal(g._accFull,10000,'the same ship');
 g.mods[e[0]]=.5;assert.equal(C.stowedAccelNow(g,0,14000),0);assert.equal(g._accFull,undefined);assert.equal(g._accSlope,undefined);
});
test('third review: a ship held back by the heat governor plans its stop on what it can use',()=>{
 const stop=each=>{const u=unit(true);u.pos=[0,0,0];u.yaw=0;u.order={...u.order,type:'move',point:[3e6,0,0],fire:false,stow:'stow'};const B=C.fleetBattle([u],false);B.seed=3;let far=0;for(let i=0;i<120;i++){if(each)each(u);C.fleetTick(B,.5);far=Math.max(far,u.pos[0]);}return far-3e6;};
 const whole=stop(),hot=stop(u=>{C.heatOf(u).runK=.3;});assert.ok(whole<C.SHIELD_STOW.arriveM,`whole: ${whole} m past`);
 /* measured 315 km past at first (the plan took the healthy figure), 5.4 km after the third review, 49 m after the fourth (the order now
    goes through the governor's share, stowedOrderThrottle). The bound was 2e4 while the 5.4 km stood; it is the arrival radius now. */
 assert.ok(hot<C.SHIELD_STOW.arriveM,`the governor at 0.37: ${hot} m past a mark 3,000 km off`);
 const u=unit(true);u._accFull=10000;u._thrGov=.5;assert.ok(Math.abs(C.arrivalSpeed(u,14000,1e6,1,0)-Math.sqrt(5000*C.STOWED_STOP_SHARE*1e6)/* 2026-12-09 #97 D (expectation changed): a stowed ship plans its stop on 1/THRUST_SCALE of what it can use (2026-12-10 #102 (expectation changed): that share is C.STOWED_STOP_SHARE, .5, the same figure; it no longer follows THRUST_SCALE, now 6.1184) — the room it had before the thrust was doubled */)<1e-6,'the plan: the full figure by the governor\'s share');
});

// Fourth physics review (2026-12-08).
function stopRun({prep,each,steps=240}={}){const u=unit(true);u.pos=[0,0,0];u.yaw=0;u.order={...u.order,type:'move',point:[3e6,0,0],fire:false,stow:'stow'};if(prep)prep(u);const B=C.fleetBattle([u],false);B.seed=3;let far=0,dv=0,paid=0,v0=0,standing=0,unpaid=0;
 for(let i=0;i<steps;i++){if(each)each(u,i);C.fleetTick(B,.5);far=Math.max(far,u.pos[0]);const v=u.velocity[0];dv+=Math.abs(v-v0);v0=v;paid+=(u.propulsion?.actualAccelMps2||0)*.5;if(C.len(u.velocity)<1&&u.maneuver>.9)standing++;if(u.stowed&&u.propulsion?.motionScale===1)unpaid=Math.max(unpaid,(u._accUsed||0)-(u.propulsion.actualAccelMps2||0));}
 return {u,unpaid,past:far-3e6,off:Math.abs(u.pos[0]-3e6),v:C.len(u.velocity),ratio:dv/paid,standing};}
test('fourth review: a ship wearing under fire keeps its reading — a module that is not the drive changes nothing, the drive is read again each step',()=>{
 const p=design().profile,e=engines(),q=p.modules.findIndex(m=>m.k==='quarters');assert.ok(q>=0);
 const g=unit(true);g.mods=p.modules.map(()=>1);g._accFull=10000;g._accSlope=11000;/* fifth review: stowedAccelNow gives back what the solve made; the reading is looked at itself */C.stowedAccelNow(g,0,14000);assert.equal(g._accFull,10000);
 g.mods[q]=.5;C.stowedAccelNow(g,0,14000);assert.equal(g._accFull,10000,'quarters hit: the drive is the same, the reading stands');assert.equal(g._accSlope,11000);
 const sig=C.stowedDriveState(g).sig;g.mods[e[0]]=.9;assert.notEqual(C.stowedDriveState(g).sig,sig,'an engine hit is a change of the drive');
 const wear=(idx,rate)=>(u,i)=>{u.mods=u.mods||p.modules.map(()=>1);if(i>=4)for(const j of idx)u.mods[j]=Math.max(.05,u.mods[j]-rate);};
 const whole=stopRun(),quarters=stopRun({each:wear([q],.004)}),eng=stopRun({each:wear(e,.004)}),
  half=stopRun({prep:u=>{u.mods=p.modules.map(()=>1);e.filter((_,i)=>i%2).forEach(i=>{u.mods[i]=0;});},each:wear(e.filter((_,i)=>!(i%2)),.002)});
 /* measured at the fourth review: whole 130 m past, used/paid 0.9993; quarters wearing the same to the metre; engines wearing every
    step 130 m, 0.9993; 6 of 12 engines gone and the rest wearing 122 m, 0.9852.
    Fifth review (a stowed ship uses no more than its plant made that tick): each stops 1 m short of the mark; used/made 0.9756,
    0.9756, 0.9595, 0.8656 — never over 1, and no step uses more than was made. What is made and not used is what the ship ordered
    and did not need a step later; with half the engines gone the heat governor swings between 0.1 and 1 from step to step and more
    of it is lost. The lower bounds were .995, .995, .97; the upper 1.005; the first step from rest stands waiting for its solve. */
 /* 2026-12-09 #97 (traffic control): on this 3,000 km run the whole ship peaked at 211 km/s; it is now held to the lane's 140 km/s, and
    the step in which it reaches that speed uses 1,130 m/s of the 7,448 its plant made (the order is a step ahead of the solve, as at
    the stop), with 1,267 more made and not used the step after. Measured used/made: 0.9204, 0.9204, 0.9075, 0.8656 (0.9756, 0.9756,
    0.9595, 0.8656 before); the lower bounds were .96, .94, .82 and are .90, .89, .82. Never over 1, no step uses more than was made.
    Physics review 2026-12-09: that accounts for 7.6 of the 24.2 km/s made and not used (10.6 before). Measured by phase on the whole
    ship: 0.004 km/s on the way up (21 steps), 7.6 in the step that reaches 140 km/s and while it is held (13 steps), 16.6 of the
    156.6 km/s made while braking to the mark (206 steps): the stop now begins after a hold at part throttle, where the heat governor
    lets through less than is asked for the first seconds, and the stop plan asks a different thrust each step with the solve a step
    behind. Before, the ship went from full ahead straight to full astern. Not put right here; recorded in docs/traffic-control-2026-12-09.md. */
 near(quarters.past,whole.past,1e-9,'quarters wearing: as whole');near(quarters.ratio,whole.ratio,1e-9);
 /* 2026-12-09 #97 D (expectation changed): a step of thrust is twice what it was (7.5 km/s), and so is what the step that reaches a speed, or the governor's swing, leaves made and not used. Never over 1, no step uses more than was made. Measured used/made: whole and quarters wearing over .90 as before, engines wearing 0.8551 (0.9075), half the engines gone and the rest wearing 0.6924 (0.8656): the bounds .89 and .82 are .84 and .67. With half its engines the heat governor swings between 0.1 and 1 from step to step, and each swing now leaves twice the thrust unused. Recorded in docs/traffic-control-2026-12-09.md (stage D). */
 for(const [k,r,lo] of [['whole',whole,.90],['engines wearing',eng,.84],['half the engines gone, the rest wearing',half,.67]]){
  assert.ok(r.past<C.SHIELD_STOW.arriveM&&r.off<C.SHIELD_STOW.arriveM&&r.v<1,`${k}: ${r.past} m past, ends ${r.off} m off at ${r.v} m/s`);assert.ok(r.ratio>lo&&r.ratio<=1+1e-9,`${k}: used/paid ${r.ratio}`);assert.ok(r.unpaid<1e-6,`${k}: a step used ${r.unpaid} m/s² more than was made`);assert.ok(r.standing<=1,`${k}: ${r.standing} steps standing at full throttle`);}
});
test('fourth review: the order goes through the governor\'s share, and the share of it used is what a throttle of 1 gives at most',()=>{
 const u=unit(true);u._accSlope=11000;u._accFull=10000;u._thrGov=.5;
 near(C.stowedOrderThrottle(u,2000,14000),2000/5500,1e-12,'need / (the slope × the governor\'s share)');
 u._thrGov=0;assert.equal(C.stowedOrderThrottle(u,2000,14000),1);assert.equal(C.stowedOrderThrottle(u,0,14000),0,'nothing asked, nothing ordered');
 const d=unit(false);d._thrGov=.5;d._accSlope=11000;near(C.stowedOrderThrottle(d,2000,14000),2000/14000,1e-12,'deployed: as it was');
 /* the plan: the lesser of the governor's share and the step's heat ceiling, on a reading never above the healthy figure */
 const a=unit(true);a._accFull=10000;a._thrGov=.5;a._thrCap=.25;near(C.arrivalSpeed(a,14000,1e6,1,0),Math.sqrt(2500*C.STOWED_STOP_SHARE*1e6)/* 2026-12-09 #97 D (expectation changed): a stowed ship plans its stop on 1/THRUST_SCALE of what it can use (2026-12-10 #102 (expectation changed): that share is C.STOWED_STOP_SHARE, .5, the same figure; it no longer follows THRUST_SCALE, now 6.1184) — the room it had before the thrust was doubled */,1e-9,'min(governor, ceiling)');
 const h=C.cruiseBasis(a.p).accelMps2,b=unit(true);b._accFull=h*3;near(C.arrivalSpeed(b,h*4,1e6,1,0),Math.sqrt(h*C.STOWED_STOP_SHARE*1e6)/* 2026-12-09 #97 D (expectation changed): a stowed ship plans its stop on 1/THRUST_SCALE of what it can use (2026-12-10 #102 (expectation changed): that share is C.STOWED_STOP_SHARE, .5, the same figure; it no longer follows THRUST_SCALE, now 6.1184) — the room it had before the thrust was doubled */,1e-9,'the reading is capped at the healthy figure');
 const hot=stopRun({each:u=>{C.heatOf(u).runK=.3;},steps:240/* 2026-12-10 #102 (expectation changed): was 160; the 12-10 test ship (1,100 G) held by the governor is still 37.7 km short at 7.7 km/s after 160 steps; 240 (stopRun's own default) sees it stop */});assert.ok(hot.past<C.SHIELD_STOW.arriveM&&hot.v<1&&hot.standing<=1/* was 0; fifth review: the first step from rest waits for its solve */,`the governor at 0.37: ${hot.past} m past, ${hot.v} m/s, ${hot.standing} steps standing (5.4 km and 114 steps before)`);assert.ok(hot.ratio>.96/* was .995–1.005 (measured 0.9988, with thrust used a step before it was made); fifth review: 0.9796, never over 1 */&&hot.ratio<=1+1e-9,`used/paid ${hot.ratio}`);assert.ok(hot.unpaid<1e-6,`${hot.unpaid}`);
});

// Sixth and seventh physics reviews (2026-12-08).
test('sixth and seventh reviews: the full-throttle figure is set near full throttle, or at the throttle it was last set at; a lesser solve only lowers it',()=>{
 const read=(u,x,per)=>{u.propulsion={...(u.propulsion||{}),motionScale:1,throttleAsked:x,actualAccelMps2:x*per};u._solveSig=C.stowedDriveState(u).sig;C.stowedAccelNow(u,0,14000);return u._accFull;};
 const u=unit(true);assert.equal(read(u,1,13000),13000);assert.equal(u._accFullX,1);
 assert.equal(read(u,.5,14800),13000,'half throttle reads high (more per unit there): the figure stands');assert.equal(u._accFullX,1);
 assert.equal(read(u,.95,13800),13800,'near full throttle: it sets the figure, up as well');assert.equal(u._accFullHi,13800);
 assert.equal(read(u,.5,9000),9000,'a lesser solve lowers it');assert.equal(u._accFullX,.5);
 assert.equal(read(u,.3,12000),9000,'and one at less throttle than that does not raise it');assert.equal(read(u,.5,12000),12000,'one at the throttle it was set at does: a ship the heat holds under 0.9 gets its figure back');
 assert.equal(read(u,.01,8000),8000,'a hair of throttle can still lower it');
 /* eighth review: what comes back up never passes the last figure read near full throttle — a part-throttle reading is high */
 assert.equal(read(u,.02,16000),13800,'back up at a hair of throttle: to the figure last read near full throttle, no further');assert.equal(read(u,.6,15000),13800);
 assert.equal(read(u,1,20000),14000,'at most the rated figure');
 /* with no figure and no solve near full throttle yet: the ceiling is the healthy figure by the share of the engines that stand */
 const e0=engines(),d=unit(true);d.mods=design().profile.modules.map(()=>1);e0.filter((_,i)=>i%2).forEach(i=>{d.mods[i]=0;});const healthy=Math.min(14000,C.cruiseBasis(d.p).accelMps2),share=C.stowedDriveState(d).share;near(share,.5,1e-9);
 assert.equal(read(d,.5,healthy),undefined,'half the engines gone, a part-throttle reading over the ceiling: no figure is set (it read the healthy figure before, twice what the plan had)');near(C.arrivalSpeed(d,14000,1e6,1,0),Math.sqrt(healthy*share*C.STOWED_STOP_SHARE*1e6)/* 2026-12-09 #97 D (expectation changed): a stowed ship plans its stop on 1/THRUST_SCALE of what it can use (2026-12-10 #102 (expectation changed): that share is C.STOWED_STOP_SHARE, .5, the same figure; it no longer follows THRUST_SCALE, now 6.1184) — the room it had before the thrust was doubled */,1e-9,'the plan stays on the ceiling');
 assert.equal(read(d,.5,healthy*.4),healthy*.4,'one under the ceiling is set');assert.equal(read(d,.6,healthy),healthy*share,'and comes back up to the ceiling only');
 /* a ship with half its engines stopping at a mark: the plan no longer swings with the throttle (measured 13.17 % of the thrust made
    and not used before, 8.21 % now; the bound is a watch on that, not a figure from the spec) */
 const e=engines(),r=stopRun({prep:x=>{x.mods=design().profile.modules.map(()=>1);e.filter((_,i)=>i%2).forEach(i=>{x.mods[i]=0;});}});
 /* 2026-12-09 #97: 0.8705 under the controlled speed (the step that reaches 140 km/s, as above); the bound was .90 */assert.ok(r.ratio>.85/* 2026-12-11 #100 b (expectation changed back): .85 again now that the heat governor reads the cooling reserved for the order and no longer swings; measured 0.8616 (main 0.8336, which this bound fails). 2026-12-10 #102 had lowered it to .80 for the swing. Never over 1 and no step unpaid, as before */&&r.ratio<=1+1e-9,`half the engines gone: used/made ${r.ratio}`);assert.ok(r.unpaid<1e-6);assert.ok(r.past<C.SHIELD_STOW.arriveM&&r.v<1);
 const h=C.heatOf(r.u);assert.equal(h.damageLimit,1,'the heat store is not hurt by it');assert.ok(h.peakJ<.5*h.capacityJ,`the most heat stored: ${h.peakJ/h.capacityJ} of the capacity (measured 0.28)`);
});
