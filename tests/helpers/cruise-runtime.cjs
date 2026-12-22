// 2026-12-22 #184 (user「最高速度はシールド展開有り無しに関わらず、ターボレーザーの射撃の反動抑制のために停止力がかかるという設定にして」, answer「巡航中は切る」): what lets a ship run past its top speed is the holding
// force being off (u.cruising), not its shield being stowed. A fleet battle is a battle, so the force is always on there (Core.fleetTick: shieldStowUpdate(u,true)); a ship cruises on the strategic map and in
// the trial. The tests that measure how a ship cruises (thrust paid, heat, fuel, the stop at a mark) on the fleet battle's stepper, which is the plainest one, run it with nobody to fight: that one call is
// given false here, as the map gives it. Everything else is the game's own source.
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const CALL='if(!u.manual)shieldStowUpdate(u,true)/*';
// fast: 2026-12-22 (user「MGLT値は通常航行の最速」): a cruise is held to the design's MGLT as well (Core.normalTopSpeed; the test Dreadnought's 77 MGLT are 23 km/s), under the traffic control's 100 and 140 km/s. The tests of the
// traffic control and of long full-throttle runs need a ship that reaches those: they take the MGLT ceiling a thousand times higher. The ceiling itself is tested in normal-top-speed-2026-12-22.
const TOP='*MGLT.nominalMs/MGLT.ms;}\nfunction unitCruise(',DESIGN='*MGLT.nominalMs/MGLT.ms/* 2026-12-22 #184: the design\'s MGLT';
function cruiseRuntime(root,{fast=false}={}){
 const cx=vm.createContext({console,performance});
 for(const file of ['data/reference.js','data/imperial2.js','data/user-examples.js','data/fleet.js','js/core.js']){let s=fs.readFileSync(path.join(root,file),'utf8');
  if(file==='js/core.js'){if(s.split(CALL).length!==2)throw new Error('the fleet battle\'s holding-force call has changed');s=s.replace(CALL,'if(!u.manual)shieldStowUpdate(u,false)/*');
   if(fast)for(const at of [TOP,DESIGN]){if(s.split(at).length!==2)throw new Error('the MGLT ceiling of normal travel has changed: '+at);s=s.replace(at,'*1e3'+at);}}
  vm.runInContext(s,cx,{filename:file});}
 return vm.runInContext('({C:Core,R:Rts,data:YardFleetData})',cx);
}
module.exports={cruiseRuntime};
