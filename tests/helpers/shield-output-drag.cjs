'use strict';
// 2026-12-21 #169 (user「抵抗はシールド出力で決まるのでは？」「係数を掛けるのはやめて」「インペリアル級に合わせて」,
// then「メガライトは光速の1M分の1と考えて299.8 m/s換算」「シールド時の抵抗をこの値にする」「常に張る保護の力場は張られてる前提なので計算や説明に加えなくていい」,
// and「実際の速度をさらに減らして映画的な戦闘になれるようにする」→「1 MGLT = 20 m/s」).
// The deployed resistance law, worked out here from its stated parts so the tests do not read it back from Core:
// a field of 1e25 J resists a ship of mass m with the rate k(m) = k_ref m_ref / m (a force in proportion to the field and the speed,
// the same for every mass); k_ref is set by the reference ship (the bundled Imperial I-class) holding 60 MGLT at 20 m/s per MGLT in battle
// with its own field (capacity / 1e25 J) and its deployed thrust on the battle's scale. A ship's field takes its multiple of k(m) (no cap).
function shieldOutputDrag(C){
 const R=C.MOTION_REFERENCE_SHIP,scale=C.FLEET_RULES.accelScale,battleMps=20,refSpeed=R.mglt*battleMps,refShare=R.shieldJ/1e25;
 const refRate=R.accelMps2*scale/(refShare*refSpeed);
 const rate=m=>Number.isFinite(m)&&m>0?refRate*R.massKg/m:0;
 const topSpeed=(m,a,share=1)=>a>0&&share>0&&rate(m)>0?a/(share*rate(m)):0;
 return {reference:R,battleMps,refSpeed,refRate,rate,deployedRate:(m,v,share=1)=>share*rate(m),deployedAccel:(m,v,share=1)=>share*rate(m)*Math.abs(v),topSpeed};
}
module.exports={shieldOutputDrag};
