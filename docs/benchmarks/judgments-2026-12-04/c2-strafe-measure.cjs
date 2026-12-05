// C-2 measurement (second version, after the physics review of 2026-12-05): the energy a strafe lands before (land=false: what the bearing
// guns put out over the strafe) and after (land=true: what lands as in the fleet battle), for each built-in craft type on a run at an
// Imperial I and a CR-90: from 3 km (the strafe's gate) and 1.5 km, flying at the target's centre along its length (bow on) and across it
// (beam on), at the craft's cruise speed; the aim at the start (AIM_MODEL.start) and settled by 10 s of straight run (runAim). Energies in TT.
// Changed 2026-12-05 after the second physics review (FAIL): the run at the centre (path 'centre') passed through the hull, where the distance
// to the hull is 0; the map's runs go over the plating at RULES.skim + 50 m above the hull's top (runGoal). Each case is now measured on both
// paths: 'over' (level, at that height, as the map flies) and 'centre' (as before; the strafe now ends where it meets the hull).
// Usage: node c2-strafe-measure.cjs <root> <out.jsonl>
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const root=path.resolve(process.argv[2]||'.'),cx=vm.createContext({console:{log(){},warn(){},error(){}}});
for(const f of ['data/reference.js','data/imperial2.js','data/user-examples.js','data/fleet.js','js/core.js'])vm.runInContext(fs.readFileSync(path.join(root,f),'utf8'),cx,{filename:f});
const {C,R,F}=vm.runInContext('({C:Core,R:Rts,F:YardFleetData})',cx),copy=v=>JSON.parse(JSON.stringify(v)),e=v=>v>0?+v.toExponential(4):0;
const ship=k=>{const t=C.fleetUnit('t',k,copy(F.designs[k].p),1);t.pos=[0,0,0];t.yaw=0;t.velocity=[0,0,0];return t;};
const out=[];
for(const key of ['xwing','ywing','awing','bwing','tie_ln','tie_in','tie_sa','arc170','z95','v19','vulture','hyena','tri','uwing','vwing','btlb']){if(!R.CRAFT[key])continue;const sp=R.CRAFT[key].speed||1000,settled=R.runAim({time:10},{craft:key},{lineAt:0});
 for(const tk of ['imperial','cr90'])for(const path of ['over','centre'])for(const from of ['bow','beam'])for(const d of [3000,1500]){const t=ship(tk),dir=from==='bow'?[-1,0,0]:[0,0,-1],pos=dir.map(x=>x*d),h=dir.map(x=>-x);if(path==='over')pos[1]=C.hullShape(t.p).hy+R.RULES.skim+50;
  const s={craft:key,pos,h,vel:h.map(x=>x*sp),laserGas:100};const a=R.squadWeaponEnergy(s,t,C.CRAFT_HEAT.strafeS,false),b=R.squadWeaponEnergy(s,t,C.CRAFT_HEAT.strafeS,true),c=R.squadWeaponEnergy(s,t,C.CRAFT_HEAT.strafeS,{aim:settled});
  out.push({key,speed:sp,target:tk,path,y:Math.round(pos[1]),from,d,before:e(a.gun),after:e(b.gun),share:a.gun>0?+(b.gun/a.gun).toFixed(4):null,shareSettled:a.gun>0?+(c.gun/a.gun).toFixed(4):null,fire:b.fire??null,lead:Number.isFinite(b.lead)?+b.lead.toFixed(3):null,ionBefore:e(a.ion),ionAfter:e(b.ion),ionShare:a.ion>0?+(b.ion/a.ion).toFixed(4):null,shotBefore:a.gunShots?e(a.gun/a.gunShots):null,shotAfter:b.gunShots?e(b.gun/b.gunShots):null});}}
fs.writeFileSync(process.argv[3],out.map(x=>JSON.stringify(x)).join('\n')+'\n');
for(const x of out)console.error([x.key,x.speed,x.target,x.path,x.from,x.d,'share',x.share,'settled',x.shareSettled,'fire',x.fire,x.ionShare!=null?'ion '+x.ionShare:''].join(' '));
