// 2026-12-07 user answers on the normal-space motion leftovers:
//  「シールドを収納している間、シールド発生器は電力を使わない」 — a stowed field asks for no power (no recharge, no refill);
//  「巡航の計算にそろえる」 — a stowed ship asks its engines for the acceleration it uses, so holding the fleet cruise speed
//  burns the fuel the design screen's 7-day cruise figure (S.wakeCruise) gives, not 500 times its engine power.
// 2026-12-08 (#92) EXPECTATIONS CHANGED (user「全力航行してるのに反応炉が100%で動いてない」「航行時は普通にスロットルに合わせて出して」, and the
// answer 「本来の加速（定格）」): a stowed ship is on the physical scale (C.motionScaleOf 1) and its throttle is its engines' throttle, so
// C.stowedEngineThrottle (the acceleration used, 0.2% of the rating at full ahead) is gone and the tests of it check the new rule; the
// cruise the design shows is the farthest-going speed (C.designCruise), not 100 km/s for 7 days, so holding THAT speed is what is
// compared with the design's figure. (The new rules' own tests: tests/normal-space-cruise-2026-12-08.cjs.)
// 2026-12-22 #184 (setup changed; user「最高速度はシールド展開有り無しに関わらず、ターボレーザーの射撃の反動抑制のために停止力がかかるという設定にして」, answer「巡航中は切る」): a ship moves as these tests say while the holding force is off
// (u.cruising), which used to go with the shield being stowed; "stowed" in the names and messages below is a cruising ship, its shield stowed.
const fs=require('node:fs'),path=require('node:path'),zlib=require('node:zlib'),assert=require('node:assert/strict'),{test}=require('node:test');
const root=path.resolve(process.env.KS_TEST_ROOT||path.join(__dirname,'..')),{C}=require(path.join(root,'scripts/update-ship-examples.cjs')).loadRuntime(root);
const rel=(a,b)=>Math.abs(a-b)/Math.max(Math.abs(a),Math.abs(b),1e-30);
// A real design (an old saved one; the game has no example ships since 2026-12-05).
let made=null;const design=()=>{if(made)return made;/* 2026-12-08: the Dreadnought-class the user rebuilt (tests/helpers/user-dreadnought.cjs), in place of the old example (user「旧作例を使った試験はやめて」) */const ship=require('./helpers/user-dreadnought.cjs').ship(C),S=C.computeStats(ship);return made={S,profile:C.fleetProfile(S,'nebulonb',ship)};};
const unit=(stowed)=>{const u=C.fleetUnit('a','nebulonb',design().profile,0);if(stowed)u.stowed=u.cruising=true;u.maneuver=0;u.turnUse=0;u.hyperE=1e40/* charged: the spare power does not go to the hyperdrive */;return u;};
// Hold the fleet cruise speed for 20 s and read the fuel the ledger books over the last 10 s.
const cruise=(u,steps=80,dt=.25)=>{const s=C.fleetSystems(u),ctx={time:0,rand:()=>.5,ev(){},out(){},sunk(){},hit(){}},v=design().S.wakeCruise.speedMps;let E0=0,t=0;
 for(let i=0;i<steps;i++){u.velocity=[v,0,0];u.turnUse=0;C.fleetPowerStep(u,s,null,0,dt);C.heatTick(ctx,u,dt);if(i===steps/2-1)E0=C.shipFuelState(u).fuelEnergyJ;if(i>=steps/2)t+=dt;}
 return {fuelW:(C.shipFuelState(u).fuelEnergyJ-E0)/t,inputW:u.propulsion.actualInputW,acc:C.propulsionMotion(u).acc,need:C.massDragRate(u)*v};};

test('a stowed field asks for no power, a refill included; deployed a refill asks as before',()=>{
 const d=unit(false),st=unit(true);for(const u of [d,st]){u.shield=u.shieldMax*.5;u.shieldRefill={J:0};}assert.ok(d.shieldMax>0);
 const wd=C.shipCombatPowerDemand(d,{shields:1e30},.25),ws=C.shipCombatPowerDemand(st,{shields:1e30},.25);
 assert.ok(wd.shields>0,'deployed: a refill asks for what it lacks (shield redesign 2026-11-29)');assert.equal(ws.shields,0,'stowed: nothing');assert.equal(ws.requestedShieldRechargeW,0);assert.equal(ws.shieldHeadroomFraction,1,'no headroom is lost to a field that asks nothing');
 delete st.shieldRefill;assert.equal(C.shipCombatPowerDemand(st,{shields:1e30},.25).shields,0,'nor the battle recharge');
 const keep=st.shield;C.fleetPowerStep(st,C.fleetSystems(st),null,0,.25);assert.equal(st.shield,keep,'it keeps what it holds');assert.equal(st.pw.sh||0,0);
});
test('the throttle is the engines\' throttle on both scales; the scale: deployed (and a craft) the battle\'s, a stowed ship the physical',()=>{
 const d=unit(false),st=unit(true),craft={p:{cls:{craft:true},propulsion:{massKg:1e4,ratedAccelMps2:100}},stowed:true,cruising:true};
 assert.equal(C.motionScaleOf(d),C.FLEET_RULES.accelScale);assert.equal(C.motionScaleOf(craft),1)/* 2026-12-16 J12-c-0 第4弾 (expectation changed, user「小型機の速度が過去の式で制限されてない？」): a craft stowed is on the physical scale as a ship */;assert.equal(C.motionScaleOf(st),1);assert.equal(C.stowedEngineThrottle,undefined);
 assert.ok(rel(C.propulsionMotion(st).acc0*C.FLEET_RULES.accelScale,C.propulsionMotion(d).acc0)<1e-9,'what a stowed ship can make is 1 / accelScale of the deployed figure');
 for(const u of [d,st]){const s=C.fleetSystems(u);u.velocity=[0,0,0];u.maneuver=.5;C.fleetPowerStep(u,s,null,0,.25);assert.ok(rel(u.propulsion.throttleAsked,.5*(u.heatGov?.engine??1))<1e-9,`half ahead asks the engines half: ${u.propulsion.throttleAsked}`);assert.equal(u.propulsion.motionScale,C.motionScaleOf(u));}
});
test('holding the cruise speed stowed burns what the design screen\'s cruise figure says',()=>{
 const W=design().S.wakeCruise;assert.ok(W&&W.speedMps>0&&W.throttle>0&&W.throttle<1,'the design has a cruise');
 const st=cruise(unit(true)),dep=cruise(unit(false));
 assert.ok(rel(st.acc,st.need)<1e-3,`the engines give the wake's resistance: ${st.acc} vs ${st.need}`);assert.ok(rel(st.need,W.resistanceMps2)<1e-3,`which is the figure's: ${st.need} vs ${W.resistanceMps2}`);
 /* the figure takes the fuel power as a straight line between the idle plant and full throttle (★ ours); the battle's solve at that throttle is within 2 % of it */
 assert.ok(rel(st.fuelW,W.holdFuelW)<.02,`fuel as the cruise figure: ${st.fuelW} vs ${W.holdFuelW}`);
 assert.ok(dep.fuelW>5*st.fuelW,`deployed at that speed the engines run far harder: ${dep.fuelW} vs ${st.fuelW}`);
});
test('the motion reads each solve on the scale it was asked on, also across a change of state',()=>{
 const u=unit(true),s=C.fleetSystems(u);u.velocity=[1e5,0,0];for(let i=0;i<4;i++)C.fleetPowerStep(u,s,null,0,.25);
 assert.equal(u.propulsion.motionScale,1,'stowed: the physical acceleration');const need=C.massDragRate(u)*1e5,a=C.propulsionMotion(u).acc;assert.ok(rel(a,need)<.05,`${a} vs ${need}`);
 delete u.stowed;delete u.cruising;const before=C.propulsionMotion(u).acc;assert.equal(before,a,'deployed now, its last solve still reads as stowed (not 1/500 of it)');
 u.maneuver=.5;C.fleetPowerStep(u,s,null,0,.25);assert.equal(u.propulsion.motionScale,C.FLEET_RULES.accelScale);const m=C.propulsionMotion(u);assert.ok(m.acc>.2*m.acc0&&m.acc<=m.acc0*1.5,`deployed: the tactical share again: ${m.acc} of ${m.acc0}`);
 u.stowed=u.cruising=true;assert.equal(C.propulsionMotion(u).acc,m.acc,'stowed now, its last solve still reads as deployed (not 500 times it)');
});
test('the sources: the fleet step, the trial and the boarding pull use the solve\'s own scale',()=>{
 const core=fs.readFileSync(path.join(root,'js/core.js'),'utf8'),app=fs.readFileSync(path.join(root,'js/app.js'),'utf8');
 assert.match(core,/const want=\{throttle,motionScale:motionScaleOf\(u\),/);/* 2026-12-28 (expectation changed; docs/full-power-guns-2026-12-27.md): the step of the fleet and the trial share one budget, gunHeatBudget; the throttle asked is the same, as ordered and held by the heat's cap */assert.match(core,/gunHeatBudget\(u,gov,dt,man\*gov\.engine,fedFire\)/,'the throttle as ordered (2026-12-08)');assert.match(core,/throttle=Math\.min\(throttle,hb\.cap\(\)\);if\(!firing/);assert.match(core,/slope=motionScaleOf\(u\)===1&&last\?\.motionScale===1/,'the holding share off the last solve');assert.match(core,/t\.propulsion\?\.motionScale/);
 // 2026-12-26 (user「航空機はだいぶ少ない推力でも大気圏内で最高速度に達してもいいのでは」): the heat governor's factor is the throttle at which the heat balances, so the trial's lever is held to it (the lower of the two) and no longer cut by it; it was throttle:me.maneuver*gov.engine. The scale, which this test is about, is the solve's own as before.
 assert.match(app,/throttle:Math\.min\(me\.maneuver,C\.clamp\(gov\.engine,0,1\)\)(?:\/\*[^*]*\*\/)?,motionScale:C\.motionScaleOf\(me\)/);assert.ok(!/stowedEngineThrottle/.test(core+app),'the rule is gone, by name');
});
// 2026-12-07 user「シールドの回復再展開＝シールドのオンオフ。なのでシールド展開までは最大出力を使って10秒かかる」: stowing switches the field
// off; deploying switches it on, a refill from 0 on the plant's output (10 s at the whole output, longer when the engines take some).
test('stowing switches the field off; deploying refills it from 0 in about 10 s at full output; a refill order stowed is nothing to do',()=>{
 const u=unit(false),s=C.fleetSystems(u),ctx={time:0,rand:()=>.5,ev(){},out(){},sunk(){},hit(){}};u.shield=u.shieldMax*.6;u.shieldRefill={J:1,t:0,heatJ:0};
 assert.equal(C.shieldStowSet(u,true),true);assert.equal(u.shield,0,'off: it holds nothing');assert.equal(u.shieldRefill,null,'a refill under way is dropped');
 C.fleetPowerStep(u,s,null,0,.25);C.shieldRechargeStep(u,s,.25,{ctx});assert.equal(u.shield,0,'stowed it does not come back by itself');
 u.shieldQuietS=1e9;u.order={...u.order,shield:'refill'};assert.equal(C.shieldRefillWanted(u,0),false,'stowed: nothing to refill');
 assert.equal(C.shieldStowSet(u,true),true);assert.equal(u.shield,0,'stowing again changes nothing');
 assert.equal(C.shieldStowSet(u,false),false);assert.ok(u.shieldRefill&&u.shield===0,'deploying starts the refill from 0');assert.equal(C.shieldStowSet(u,false),false);assert.equal(u.shieldRefill.J,0,'deploying again does not restart it');
 u.order={...u.order,shield:'auto'};u.velocity=[0,0,0];u.maneuver=0;let t=0;while(u.shieldRefill&&t<120){C.fleetPowerStep(u,s,null,0,.25);C.shieldRechargeStep(u,s,.25,{ctx});C.heatTick(ctx,u,.25);t+=.25;}
 assert.equal(u.shieldRefill,null,'the refill ends');assert.ok(Math.abs(u.shield-u.shieldMax)<=u.shieldMax*1e-9,'full');/* 2026-12-08 expectation changed with the fixture (the Dreadnought-class the user rebuilt): the refill takes the field (10 s of the plant's output) over the power the generators can take, each up to its own rating (feedW). This ship's two generators take 16 % of the plant between them, so about 62 s; the old example's took enough for the 10-30 s asserted before. */{/* 2026-12-11 expectation changed (user「シールドのサイズで変わるのは発生時の排熱量」, then「予約をやめる」): the generators no longer cap the refill (feedW is the whole output), so it takes all the plant leaves after the fixed load and the cooling, and the thermal governor holds it back once the refill's heat fills the store (this ship: about 28 s; it was 62 s at the generators' 16 %). The bounds: never faster than the spare output allows, and well inside the loop's 120 s. */const need=u.shieldMax*C.TT,feed=u.p.modules.filter(m=>m.k==='shield').reduce((n,m)=>n+(m.feedW||0),0),spare=u.p.grid.P-u.p.grid.fixed-u.p.grid.cooling,want=Math.max(10,need/Math.min(feed,spare))*(1-.05)/* 2026-12-21 #170 (expectation changed; user「8 倍」): the fixed load is worked out for a turning ship (the attitude control, 5e14 W a tonne, of the heavier hull); at rest it is free, so the field comes back up to 5 % sooner than the spare output alone gives */;assert.ok(feed>=spare,'the generators take the whole spare output');assert.ok(feed>0&&t>=want-1e-9&&t<=60,`the field over the spare output, held back by the heat governor (the engines idle): ${t} s, at least ${want} s`);}
 const d=unit(true);assert.equal(C.shieldStowUpdate(d,true),false,'automatic: an enemy detected deploys');assert.ok(d.shieldRefill,'and that deploy is a refill');
 const core=fs.readFileSync(path.join(root,'js/core.js'),'utf8'),app=fs.readFileSync(path.join(root,'js/app.js'),'utf8');assert.match(core,/return shieldStowSet\(u,stow\);\}/);assert.match(app,/C\.shieldStowSet\(unit,/,'the trial escorts too');
});
test('the trial escorts stowed with their flagship take the same path; the acceleration read back stowed is held to acc0',()=>{
 const app=fs.readFileSync(path.join(root,'js/app.js'),'utf8');assert.match(app,/solved=C\.allocateShipPower\(u,s,\{throttle:u\.maneuver,motionScale:C\.motionScaleOf\(u\)/);
 /* 2026-12-08 (#92) expectation changed: a stowed ship's own solve is on its own scale now and is read as it is, as a deployed ship's always was (the hold to acc0 was for the throttle read off a slope, which is gone); a solve of the other state is still held to what the ship can make in the state it is in */
 const u=unit(true),acc0=C.propulsionMotion(u).acc0;u.propulsion={...(u.propulsion||{}),actualAccelMps2:acc0*.5,motionScale:1};assert.equal(C.propulsionMotion(u).acc,acc0*.5);
 delete u.stowed;delete u.cruising;const d0=C.propulsionMotion(u).acc0;assert.ok(d0<=acc0*C.FLEET_RULES.accelScale*(1+1e-9))/* 2026-12-22 #184 (expectation changed; user「シールド展開時の艦の停止速度が遅過ぎる」, answer「5倍速く」): was < acc0/100, at a scale of 1/500; it is 1/100 */;assert.equal(C.propulsionMotion(u).acc,d0,'deployed now: the stowed solve is held to the deployed figure');
});
// 2026-12-07 user answers to the physics review's open points: 「展開の充填は保持の対象外」「主シールドと一緒に切る」(the ★ local
// fields)「主機の残り（今のまま）」「設計時に警告を出す」(a design whose refill overheats is lost by deploying: the design warning says so).
test('a hold order does not stop the deploy\'s fill, as it still stops a refill ordered in battle',()=>{
 const ctx={time:0,rand:()=>.5,ev(){},out(){},sunk(){},hit(){}},u=unit(true),s=C.fleetSystems(u);u.order={...u.order,shield:'hold'};
 C.shieldStowSet(u,false);assert.equal(u.shieldRefill?.deploy,true);C.fleetPowerStep(u,s,null,0,.25);C.shieldRechargeStep(u,s,.25,{ctx});assert.ok(u.shieldRefill&&u.shieldRefill.J>0,'the deploy fill goes on under hold');
 const b=unit(false);b.order={...b.order,shield:'hold'};C.shieldRefillStart(b,null);C.shieldRechargeStep(b,C.fleetSystems(b),.25,{ctx});assert.equal(b.shieldRefill,null,'a battle refill still stops under hold');
});
test('the local fields go off with the main field when stowed, hold nothing while the deploy fills, and are full when it ends',()=>{
 const ctx={time:0,rand:()=>.5,ev(){},out(){},sunk(){},hit(){}},prof={...design().profile,localFields:[{capacityTT:5,center:[0,0,0],radiusM:50,part:null,sensorPart:null},{capacityTT:2,center:[10,0,0],radiusM:20,part:null,sensorPart:null}]};
 const u=C.fleetUnit('a','nebulonb',prof,0);u.maneuver=0;u.turnUse=0;u.hyperE=1e40;const s=C.fleetSystems(u);C.localFieldState(u);assert.deepEqual(u.localFieldTT,[5,2]);
 C.shieldStowSet(u,true);assert.deepEqual(u.localFieldTT,[0,0],'stowed: off');C.shieldRechargeStep(u,s,5,{ctx});assert.deepEqual(u.localFieldTT,[0,0],'and they do not come back by themselves');
 C.shieldStowSet(u,false);let t=0,half=null;while(u.shieldRefill&&t<120){C.fleetPowerStep(u,s,null,0,.25);C.shieldRechargeStep(u,s,.25,{ctx});C.heatTick(ctx,u,.25);t+=.25;if(half==null&&u.shieldRefill&&u.shieldRefill.J>=.5*u.shieldMax*C.TT)half=u.localFieldTT.slice();}
 assert.deepEqual(half,[0,0],'half way they hold nothing, as the main field (physics review: no share given back each step)');assert.deepEqual(u.localFieldTT,[5,2],'full with the main field');
});
test('the design warning says a refill that overheats is lost on deploying too',()=>{
 assert.match(fs.readFileSync(path.join(root,'js/core.js'),'utf8'),/収納から展開すると（敵の探知での自動の展開を含む）0 から再充填するため、展開しただけで艦を失います/);
});
test('a hit on a local field while the deploy fills is not given back; a stop part-way leaves the main field\'s share',()=>{
 const ctx={time:0,rand:()=>.5,ev(){},out(){},sunk(){},hit(){}},prof={...design().profile,localFields:[{capacityTT:5,center:[0,0,0],radiusM:50,part:null,sensorPart:null}]};
 const u=C.fleetUnit('a','nebulonb',prof,0);u.maneuver=0;u.turnUse=0;u.hyperE=1e40;const s=C.fleetSystems(u);C.localFieldState(u);C.shieldStowSet(u,true);C.shieldStowSet(u,false);
 let caught=0;for(let i=0;i<20;i++){C.fleetPowerStep(u,s,null,0,.25);C.shieldRechargeStep(u,s,.25,{ctx});C.heatTick(ctx,u,.25);caught+=C.localFieldReceive(u,[0,0,0],1,ctx).blocked||0;}
 assert.ok(u.shieldRefill,'still filling');assert.equal(caught,0,'nothing caught while it fills');
 const frac=u.shieldRefill.J/(u.shieldMax*C.TT);u.out=true;C.shieldRechargeStep(u,s,.25,{ctx});assert.equal(u.shieldRefill,null);assert.ok(Math.abs(u.localFieldTT[0]-5*u.shield/u.shieldMax)<1e-9&&u.shield>0,`stopped: the main field's share ${u.localFieldTT[0]} (fill ${frac})`);
});
test('an escort\'s power step (allocate, heat, recharge) ends the deploy fill; an escort lost to it leaves the formation with a notice',()=>{
 const ctx={time:0,rand:()=>.5,ev(){},out(){},sunk(){},hit(){}},u=unit(true),s=C.fleetSystems(u);u.manual=true;u.order={power:'balanced'};C.shieldStowSet(u,false);let t=0;
 while(u.shieldRefill&&t<120){const gov=C.heatGovernor(u);u.heatGov=gov;C.allocateShipPower(u,s,{throttle:0,motionScale:C.motionScaleOf(u),shields:Math.max(0,u.p.grid?.Ds||0)*s.shield,shieldGovernor:gov.shield/* 2026-12-11 test changed with app.js escortPowerStep, which now passes the thermal governor (the refill takes the whole spare output) */,weapons:0},.25,'balanced');C.swDecay(u,.25,ctx);C.heatTick(ctx,u,.25);C.shieldRechargeStep(u,s,.25,{ctx});t+=.25;}
 assert.equal(u.shieldRefill,null,`the fill ends (${t} s)`);assert.ok(Math.abs(u.shield-u.shieldMax)<=u.shieldMax*1e-9);
 const app=fs.readFileSync(path.join(root,'js/app.js'),'utf8');assert.match(app,/filter\(e=>e\.powerUnit\?\.dead\)/);assert.match(app,/C\.swDecay\(u,dt,ctx\);C\.heatTick\(ctx,u,dt\);\s*if\(dt>0\)C\.shieldRechargeStep\(u,s,dt,\{ctx\}\)/,'the escort\'s order as above');assert.match(app,/escortPowerStep\(e,dt,0\);[^\n]*?if\(unit\.dead\)continue;/,'lost while entering the jump: no block on it');assert.match(app,/ escortsDropLost\(\);\/\* the same frame, before the jump step reads them \*\/\n\}/,'dropped in the frame it dies');assert.match(app,/はシールド発生器の過熱で失われました/);
});
