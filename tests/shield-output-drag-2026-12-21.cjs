// 2026-12-21 #169 the deployed resistance by the shield's output, and the MGLT scale. User: 「抵抗はシールド出力で決まるのでは？」
// 「係数を掛けるのはやめて」「インペリアル級に合わせて」「メガライトは光速の1M分の1と考えて299.8 m/s換算」
// 「実際の速度をさらに減らして映画的な戦闘になれるようにする」(answer「1 MGLT = 20 m/s」),
// 「シールドがある機体と同様の抵抗率。そもそも反応炉の10倍としてシールド有り無しに関わらず掛ける」, and for the guns
// 「速度の倍率と合わせて射程の倍率も変えて」(answer「速度と同じ比率で縮める」) then「さらに 1/10」.
// 2026-12-21 #170: the reference ship is the plated Imperial I-class at 2,300 G (user「インペリアル級の加速度は2300Gでは？」).
const assert=require('node:assert/strict'),path=require('node:path'),{test}=require('node:test');
const {C,data}=require('../scripts/update-ship-examples.cjs').loadRuntime(process.env.KS_TEST_ROOT||path.resolve(__dirname,'..'));
const near=(a,b,rel=1e-9,msg)=>assert.ok(Math.abs(a-b)<=Math.abs(b)*rel+1e-12,msg||`${a} != ${b}`);

test('one MGLT stands for a millionth of c and moves 20 m/s in battle space',()=>{
 near(C.MGLT.nominalMs,299792458/1e6);assert.equal(C.MGLT.ms,20);
});
test('the reference ship is the bundled Imperial I-class: 60 MGLT, 2,300 G, a field of ten seconds of its plant',()=>{
 const R=C.MOTION_REFERENCE_SHIP,p=data.designs.imperial.p;assert.equal(R.key,'imperial');assert.equal(R.mglt,60);assert.equal(C.MOTION_RESISTANCE_VERSION,9)/* 2026-12-22 #184: was 8 (the resistance is the holding force's, at 1/100) */;
 near(R.accelMps2/9.80665,2300,1e-3,'the plated ship makes 2,300 G');
 // 2026-12-21 #170 expectation changed (user「ISDの大きさで99%出ると考える(原作サイズのため)」): the nozzles now ask for 99 % of the plant, a little more than
 // the plant has left for them, so the profile's rated acceleration (engines at their full request) sits a fraction of a percent above the
 // delivered 2,300 G the reference is set on. Was an exact match (1e-6) while the nozzles asked for 48 %.
 assert.ok(p.accel>=R.accelMps2*C.FLEET_RULES.accelScale*(1-1e-6)&&p.accel<=R.accelMps2*C.FLEET_RULES.accelScale*1.01,'the bundled design gives the reference acceleration, its rated figure at most 1 % above');
 near(p.grid.P*C.SHIELD_FIELD.capacityS,R.shieldJ,1e-9,'and the reference field');near(p.mglt,60,2e-3);near(p.maxSpeed,60*C.MGLT.ms,2e-3);/* 2026-12-22 (tolerance 1e-6 to 1e-5): the guns without a round base lost their rooms (user「円柱のない艦首砲などは内部区画は無しにして」), so the ship is 0.004 % lighter than the recorded reference and makes 60.0002 MGLT */
 /* 2026-12-24 #208, #209 (tolerance 1e-5 to 2e-3): the bundled Imperial I is the user's new design (user「作例はこれを使って」) with plates on its hull and main tiers only (user「装甲化するのは船体部と主要な雛壇型に積み上がる構造物だけでよく小さいパーツは非装甲でいい」); its composite is set (247) so that it keeps the 2,300 G with the thrust rule unchanged: it makes 2,303 G and 60.07 MGLT. The recorded reference stays, so no other ship or craft changes. */
 const m=p.motionResistance;assert.equal(m.model,'shield-output');assert.equal(m.massExponent,-1);near(m.referenceMassKg,R.massKg);near(m.referenceShare,R.shieldJ/C.DEPLOYED_SHIELD_REF_J);
});
test('a ship resists by its field\'s multiple of the reference field, with no cap, shield or none',()=>{
 const p=data.designs.imperial.p;near(C.deployedShieldShare({p}),p.grid.P*10/C.DEPLOYED_SHIELD_REF_J);
 near(C.deployedShieldShare({p:{grid:{P:5e25}}}),50,1e-12,'a field fifty times the reference resists fifty times');
 near(C.statsShieldShare({P:1e23,Vsh:0,shieldCapacity:0}),.1,1e-12,'a design without a shield resists by ten seconds of its plant all the same');
});
// 2026-12-21 #170 expectation changed: was "every one faster than the Imperial-class". With the Imperial's nozzles at 99 % of its plant
// (user「ISDの大きさで99%出ると考える(原作サイズのため)」) the Imperial's own thrust doubled, so the others fall against it; the user then set
// the order:「ヴェネターはISDより早くていい」「ドレッドノートはインペリアルより遅いはずだ」(old-type engines,「7 割」).
test('the bundled ships keep their order: Dreadnaught and Venator below the Imperial-class, none without a top speed',()=>{
 const isd=data.designs.imperial.p.mglt;for(const k of ['venator','dreadnaught','recusant','munificent','lucrehulk']){const m=data.designs[k].p.mglt;assert.ok(Number.isFinite(m)&&m>0,`${k} ${m}`);near(data.designs[k].p.maxSpeed,m*C.MGLT.ms,1e-9);}
 /* 2026-12-27 (expectation changed, user「加速も変える」, 「世代のまま遅くする」, docs/ship-generations-2026-12-27.md): the Venator was above the Imperial-class (62 MGLT); its engines are generation 3 now: 53.7, published 50 */assert.ok(data.designs.venator.p.mglt<isd&&data.designs.venator.p.mglt>data.designs.dreadnaught.p.mglt,'venator');assert.ok(data.designs.dreadnaught.p.mglt<isd,'dreadnaught');assert.ok(data.designs.dreadnaught_vwing.p.mglt<isd,'dreadnaught_vwing');
 near(data.designs.imperial2.p.mglt,61.86,1e-3);/* 2026-12-27 (expectation changed, user「加速も変える」, docs/ship-generations-2026-12-27.md): was 60; its engines are generation 5 now, thrust x1.03 */
});
test('guns: the sheet\'s bolt speed and reach shrink by the battle scale and a further tenth',()=>{
 const g=C.r24GunBolt({},false,20),S=C.MGLT.ms/C.MGLT.nominalMs*.1;near(g.boltMps,g.nominalBoltMps*S);near(g.halfM,g.boltMps*C.GUN_RULES.r24.tlHalfS);
 const i=C.r24GunBolt({},true,20);near(i.boltMps,i.nominalBoltMps*S);near(i.halfM,i.boltMps*C.GUN_RULES.r24.ionHalfS);
});
test('a hypermatter tank\'s shell weighs 0.25 t/m³ times the compression to the 5/3',()=>{
 const V=1000,t=k=>C.tankShellT({k:'fuel',compress:k},V);near(t(1),V*.25);near(t(8),V*.25*Math.pow(8,5/3));assert.equal(C.TANK_SHELL_DENS.fuel,.25);
});
