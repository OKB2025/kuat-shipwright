// 2026-12-07 (user「加速してるが推力ゼロ扱いでバーニア光も出ない」, the trial with the shield stowed: full ahead, speeding up, the readout
// 「100.0%・推力0%」 and no plume). A ship with its shield stowed asks its engines only the acceleration it uses (stowedEngineThrottle, user
// 「巡航の計算にそろえる」): about FLEET_RULES.accelScale (0.2%) of their rating at full ahead. The plume (engineLevel), the trial's thrust
// readout and its sound (trialMainOutput) read the engines' output over their rating, so they read 0 while the ship sped up. They now read
// C.propulsionOutputShare: deployed (and a craft) the output share as before; stowed the share of the ship's full acceleration it is making.
// 2026-12-08 (#92) EXPECTATIONS CHANGED (user「全力航行してるのに反応炉が100%で動いてない」「航行時は普通にスロットルに合わせて出して」): a stowed
// ship's throttle is its engines' throttle again, so at full ahead the engines run at their rating (not a sliver of it) and the level
// is the engines' output over their rating in both states. What this file guards is unchanged: speeding up, the level is not 0.
// The steps here now run the heat as the battle does (C.heatTick): at the engines' real output a ship whose heat is never stepped
// is held to a tenth by its governor.
// 2026-12-22 #184 (setup changed; user「最高速度はシールド展開有り無しに関わらず、ターボレーザーの射撃の反動抑制のために停止力がかかるという設定にして」, answer「巡航中は切る」): a ship moves as these tests say while the holding force is off
// (u.cruising), which used to go with the shield being stowed; "stowed" in the names and messages below is a cruising ship, its shield stowed.
const fs=require('node:fs'),path=require('node:path'),zlib=require('node:zlib'),assert=require('node:assert/strict'),{test}=require('node:test');
const root=path.resolve(process.env.KS_TEST_ROOT||path.join(__dirname,'..')),{C}=require(path.join(root,'scripts/update-ship-examples.cjs')).loadRuntime(root);
let made=null;const design=()=>{if(made)return made;/* 2026-12-08: the Dreadnought-class the user rebuilt (tests/helpers/user-dreadnought.cjs), in place of the old example (user「旧作例を使った試験はやめて」) */const ship=require('./helpers/user-dreadnought.cjs').ship(C),S=C.computeStats(ship);return made={S,profile:C.fleetProfile(S,'nebulonb',ship)};};
const unit=stowed=>{const u=C.fleetUnit('a','nebulonb',design().profile,0);if(stowed)u.stowed=u.cruising=true;u.maneuver=0;u.turnUse=0;u.hyperE=1e40;return u;};
// Full ahead (or the share asked) from rest for a few steps, as the fleet battle and the trial step the engines.
function run(stowed,man,steps=8,dt=.25){const u=unit(stowed),s=C.fleetSystems(u);u.velocity=[0,0,0];for(let i=0;i<steps;i++){u.maneuver=man;C.fleetPowerStep(u,s,null,0,dt);C.heatTick(null,u,dt);}return u;}

test('stowed at full ahead: the engines run at their rating, and the level reads it',()=>{
 const u=run(true,1),m=C.propulsionMotion(u);assert.ok(C.shieldStowed(u));
 assert.ok(m.acc>0&&m.acc0>0);assert.ok(m.acc/m.acc0>.95,`it makes its full acceleration: ${m.acc} / ${m.acc0}`);
 assert.ok(u.propulsion.outputRatio>.95,`the engines' output over their rating: ${u.propulsion.outputRatio}`);assert.equal(C.motionScaleOf(u),1);
 const level=C.propulsionOutputShare(u);assert.ok(level>.95,`the level: ${level}`);assert.equal(C.engineLevel(u),level,'the plume reads it');
});

test('stowed at half ahead the level is about half; at rest it is 0',()=>{
 const half=run(true,.5),lv=C.propulsionOutputShare(half),m=C.propulsionMotion(half);assert.ok(Math.abs(m.acc/m.acc0-.5)<.06,`half ahead, the acceleration: ${m.acc/m.acc0}`);assert.ok(lv>.45&&lv<.6,`half ahead, the level (measured 0.528 with the heat stepped; the bound was 0.45–0.55 without it): ${lv}`);
 assert.equal(C.propulsionOutputShare(run(true,0)),0);
});

test('deployed the level is the engines\' output over their rating, as before',()=>{
 for(const man of [1,.5]){const u=run(false,man);assert.ok(!C.shieldStowed(u));assert.equal(C.propulsionOutputShare(u),C.clamp(u.propulsion.outputRatio,0,1));assert.ok(C.engineLevel(u)>0);}
});

test('a lost or offline ship has no plume',()=>{
 const u=run(true,1);u.out=true;assert.equal(C.engineLevel(u),0);const v=run(true,1);v.ht={...(v.ht||{}),online:false};assert.equal(C.propulsionOutputShare(v),0);
});

test('the trial reads the same share for its thrust readout, plume and sound',()=>{
 const app=fs.readFileSync(path.join(root,'js/app.js'),'utf8'),start=app.indexOf('function trialMainOutput('),fn=app.slice(start,app.indexOf('\n}',start));
 assert.match(fn,/return C\.propulsionOutputShare\(unit\)\*C\.clamp\(trial\.mainThrustShare\?\?1,0,1\);/);assert.doesNotMatch(fn,/outputRatio/);
});
