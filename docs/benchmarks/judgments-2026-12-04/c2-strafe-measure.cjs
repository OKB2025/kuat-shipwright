// C-2 measurement: the energy a strafe lands before (land=false) and after (land=true), for each built-in craft type on a run at an
// Imperial I and a CR-90: from 3 km (the strafe's gate) and 1.5 km, flying at the target's centre along its length (bow on) and across
// it (beam on), at the craft's cruise speed.
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const root=path.resolve(process.argv[2]||'.'),cx=vm.createContext({console:{log(){},warn(){},error(){}}});
for(const f of ['data/reference.js','data/imperial2.js','data/user-examples.js','data/fleet.js','js/core.js'])vm.runInContext(fs.readFileSync(path.join(root,f),'utf8'),cx,{filename:f});
const {C,R,F}=vm.runInContext('({C:Core,R:Rts,F:YardFleetData})',cx),copy=v=>JSON.parse(JSON.stringify(v));
const ship=k=>{const t=C.fleetUnit('t',k,copy(F.designs[k].p),1);t.pos=[0,0,0];t.yaw=0;t.velocity=[0,0,0];return t;};
const out=[];
for(const key of ['xwing','ywing','awing','bwing','tie_ln','tie_in','tie_sa','arc170','z95','v19','vulture','hyena','tri','uwing','vwing','btlb']){if(!R.CRAFT[key])continue;const sp=R.CRAFT[key].speed||1000;
 for(const tk of ['imperial','cr90'])for(const from of ['bow','beam'])for(const d of [3000,1500]){const t=ship(tk),dir=from==='bow'?[-1,0,0]:[0,0,-1],pos=dir.map(x=>x*d),h=dir.map(x=>-x);
  const s={craft:key,pos,h,vel:h.map(x=>x*sp),laserGas:100};const a=R.squadWeaponEnergy(s,t,C.CRAFT_HEAT.strafeS,false),b=R.squadWeaponEnergy(s,t,C.CRAFT_HEAT.strafeS,true);
  out.push({key,speed:sp,target:tk,from,d,before:+a.gun.toFixed(6),after:+(b.gun??0).toFixed(6),share:a.gun>0?+(b.gun/a.gun).toFixed(3):null,ionBefore:+a.ion.toFixed(6),ionAfter:+b.ion.toFixed(6),shotBefore:a.gunShots?+(a.gun/a.gunShots).toExponential(4):null,shotAfter:b.gunShots?+(b.gun/b.gunShots).toExponential(4):null});}}
fs.writeFileSync(process.argv[3],out.map(x=>JSON.stringify(x)).join('\n')+'\n');
for(const x of out)console.error([x.key,x.speed,x.target,x.from,x.d,x.share,x.ionBefore>0?'ion '+(x.ionAfter/x.ionBefore).toFixed(3):'',x.shotBefore===x.shotAfter||x.shotAfter==null?'':'SHOT '+x.shotBefore+'→'+x.shotAfter].join(' '));
