// C-2 parity (physics review 2026-12-05, finding 1): at a moment, what a craft's lasers land of their output on a ship at d, in the fleet
// battle (fleetFire on the craft's built design: the share of the bolt left, gunRulesShare, times the hit chance, gunHit) and on the map
// (Rts.strafeLand over a strafe of 1 ms held still, so that the aim does not move: the same share times the hit chance with the map's craft
// table, whose accuracy is the reference's 0.704). The third column is the map's hit chance with the fleet profile's accuracy (0.7625),
// to show what the reference accuracy costs. The aim is AIM_MODEL.start on both. Usage: node c2-fleet-parity.cjs <root> <out.jsonl>
// Changed 2026-12-05 after the second physics review: since G-6 both go by the distance to the hull (fleetFireDistance), so d is now the
// distance to the hull: the target stands that far plus its centre's depth behind its hull, and the fleet's share and hit are taken there.
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const root=path.resolve(process.argv[2]||'.'),cx=vm.createContext({console:{log(){},warn(){},error(){}}});
for(const f of ['data/reference.js','data/imperial2.js','data/user-examples.js','data/fleet.js','js/core.js'])vm.runInContext(fs.readFileSync(path.join(root,f),'utf8'),cx,{filename:f});
const {C,R,F}=vm.runInContext('({C:Core,R:Rts,F:YardFleetData})',cx),copy=v=>JSON.parse(JSON.stringify(v));
const out=[];
for(const key of ['xwing','tie_ln','ywing']){const s=C.buildDesign('craft_'+key),p=C.fleetProfile(C.computeStats(s),s.name,s),sys=R.CRAFT[key].systems,a=R.craftLaserArcs(R.CRAFT[key]).find(a=>!(a.ionBoxM3>0)),rule=C.craftLaserRule({k:a.k,boreM:a.boreM,barrelM:a.barrelM,rateHz:a.rateHz,nozzle:a.nozzle});
 for(const tk of ['cr90','imperial'])for(const d of [300,500,800,1500]){if(d>rule.rangeM)continue;
  const u=C.fleetUnit('c','craft_'+key,copy(p),0);u.pos=[0,0,0];u.yaw=0;u.velocity=[0,0,0];u.aim=C.AIM_MODEL.start;const t=C.fleetUnit('t',tk,copy(F.designs[tk].p),1);t.yaw=Math.PI/2;t.velocity=[0,0,0];t.pos=[5000,0,0];const depth=5000-C.fleetFireDistance(u,t);t.pos=[d+depth,0,0];const dh=C.fleetFireDistance(u,t);
  const f=C.fleetFire(u,t,dh),fleetShare=C.gunRulesShare(p.gunBandRules?.close,dh),fleet=fleetShare*f.gunHit;
  const L=R.strafeLand({craft:key,pos:[0,0,0],h:[1,0,0],vel:[0,0,0]},t,a,rule,1e-3),P=q=>({fireControl:false,systems:{targetCapacity:sys.targetCapacity||0},...(Number.isFinite(sys.targetRatio)?{aimRatio:sys.targetRatio}:{}),...q});
  const kRef=C.gunHitChance({p:P({}),pos:[0,0,0],aim:C.AIM_MODEL.start},t,dh,rule.rangeM,1,C.gunSpreadRange(rule.rangeM,'close')),kFleetAcc=C.gunHitChance({p:P({acc:p.acc}),pos:[0,0,0],aim:C.AIM_MODEL.start},t,dh,rule.rangeM,1,C.gunSpreadRange(rule.rangeM,'close'));
  out.push({key,target:tk,d,hullDistance:+dh.toFixed(2),centre:+(d+depth).toFixed(1),fleetShare:+fleetShare.toFixed(5),fleetHit:+f.gunHit.toFixed(5),fleetLand:+fleet.toFixed(5),mapShare:+C.gunShotShare(rule,dh).toFixed(5),mapHit:+kRef.toFixed(5),mapLand:+L.land.toFixed(5),mapHitAtFleetAcc:+kFleetAcc.toFixed(5),fleetAcc:p.acc});}}
fs.writeFileSync(process.argv[3],out.map(x=>JSON.stringify(x)).join('\n')+'\n');for(const x of out)console.error(JSON.stringify(x));
