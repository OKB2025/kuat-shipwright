// M-4 measurement: rounds a second a ship's point defence downs at a round coming at it (share, cover, funding, crew and weapon state all
// 1; the direction-aware anti-air, pdToward, taken as the whole anti-air): before (RULES.pdMissile × aa) and after (the fleet battle's v30
// rule: bolts × the common hit chance on a round-size body × POINT_DEFENSE.hit; the old rate where there are no point-defence guns).
// The round is d metres off the ship's side ([0,0,d+width/2]); dm is its distance from the nearest point-defence mount (2026-12-05, physics
// review: why some ships give 0).
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const root=path.resolve(process.argv[2]||'.'),cx=vm.createContext({console:{log(){},warn(){},error(){}}});
for(const f of ['data/reference.js','data/imperial2.js','data/user-examples.js','data/fleet.js','js/core.js'])vm.runInContext(fs.readFileSync(path.join(root,f),'utf8'),cx,{filename:f});
const {C,F}=vm.runInContext('({C:Core,F:YardFleetData})',cx),copy=v=>JSON.parse(JSON.stringify(v)),rows=[];
for(const k of Object.keys(F.designs)){if(k==='deathstar')continue;const x=C.fleetUnit('x',k,copy(F.designs[k].p),0);x.pos=[0,0,0];x.yaw=0;x.velocity=[0,0,0];x.dualDefense=true/* the dual-purpose guns given to point defence, as the AI does under a missile threat */;if(x.p.dualPurpose?.tiers)x.dualWeights=x.p.dualPurpose.tiers.map(()=>1);const aa=Math.max(0,(x.p.aa||0)-(C.dualIdle(x)?.aa||0));if(!(aa>0))continue;
 const G=C.pointDefenseGuns(x),bolts=G.shot>0?G.rate*C.POINT_DEFENSE.output/G.shot:0,L=C.POINT_DEFENSE.roundLen*C.POINT_DEFENSE.barrage,r={key:k,aa:+aa.toFixed(3),bolts:+bolts.toFixed(2),before:+(.012*aa).toFixed(4)};
 for(const d of [1000,2000,3000]){const pos=[0,0,d+x.p.width/2],dm=C.pdMountDistance(x,pos);r['dm'+d/1000]=Number.isFinite(dm)?Math.round(dm):dm/* the distance from the nearest point-defence mount (pdMountDistance; the reach is MISSILE_FLIGHT.pdRange) */;r['after'+d/1000]=bolts>0?+(bolts*C.gunHitChance(x,{pos,velocity:[0,0,-2600],p:{len:L,width:L,height:L}},dm,C.MISSILE_FLIGHT.pdRange,C.fleetSystems(x).fire)*C.POINT_DEFENSE.hit).toFixed(4):r.before;}
 rows.push(r);}
fs.writeFileSync(process.argv[3],rows.map(x=>JSON.stringify(x)).join('\n')+'\n');for(const r of rows)console.error(Object.values(r).join('\t'));
