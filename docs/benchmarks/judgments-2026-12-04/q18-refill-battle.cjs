// Q-18: a fleet battle (fleetTick) of A against B for S seconds; every automatic refill started: who, when, the nearest enemy then, whether a
// round was coming at it, and whether it was hit while refilling (its field at 0). Run: node refill-battle.cjs <root> <S> <seed>
const fs=require('fs'),vm=require('vm'),path=require('path');const root=process.argv[2],S=+process.argv[3]||300,seed=+process.argv[4]||7;
const cx=vm.createContext({console:{log(){},warn(){},error(){}}});for(const f of ['data/reference.js','data/imperial2.js','data/fleet.js','js/core.js'])vm.runInContext(fs.readFileSync(path.join(root,f),'utf8'),cx);
const {C,F}=vm.runInContext('({C:Core,F:YardFleetData})',cx),plain=d=>JSON.parse(JSON.stringify(d));
const A=['imperial','venator','cr90'],B=['mc80home','cr90','cr90','hammerhead'].filter(k=>F.designs[k]);const units=[];
A.forEach((k,i)=>{const u=C.fleetUnit('a'+i,k,plain(F.designs[k].p),0);u.pos=[0,0,i*3000];u.yaw=0;units.push(u);});
B.forEach((k,i)=>{const u=C.fleetUnit('b'+i,k,plain(F.designs[k].p),1);u.pos=[40000,0,i*3000];u.yaw=Math.PI;units.push(u);});
for(const u of units){u.order={...u.order,type:'attack',target:(u.team===0?'b0':'a0'),fire:true};}
const bt=C.fleetBattle(units,true);bt.seed=seed;let seen=0;const starts=[],sunk=[];const refilling=new Map();let hitWhile=0;
for(let t=0;t<S;t+=.25){C.fleetTick(bt,.25);for(;seen<bt.events.length;seen++){const e=bt.events[seen],u=units.find(x=>x.id===e.id);if(!u)continue;
  if(/再充填開始/.test(e.text)){const foes=units.filter(x=>x.team!==u.team&&!x.dead),d=Math.min(...foes.map(x=>C.len(C.sub(x.pos,u.pos))));starts.push({t:e.time,who:u.id+':'+u.design,nearestM:Math.round(d),inbound:(bt.missiles||[]).some(m=>m.target===u.id&&(m.n??1)>0)});refilling.set(u.id,{at:e.time,shield0:u.shield});}
  if(/再充填(完了|中止)/.test(e.text))refilling.delete(u.id);if(/撃沈/.test(e.text))sunk.push({t:e.time,who:u.id+':'+u.design});}
 for(const [id] of refilling){const u=units.find(x=>x.id===id);if(u&&u.lastShieldHit&&u._lastHitSeen!==u.lastShieldHit){u._lastHitSeen=u.lastShieldHit;hitWhile++;}}
 if(units.filter(u=>u.team===0).every(u=>u.dead)||units.filter(u=>u.team===1).every(u=>u.dead))break;}
console.log(JSON.stringify({time:bt.time,starts,hitWhileRefilling:hitWhile,sunk,alive:units.filter(u=>!u.dead).map(u=>u.id+':'+u.design+' '+Math.round(100*u.shield/Math.max(1e-9,u.shieldMax))+'%')},null,1));
