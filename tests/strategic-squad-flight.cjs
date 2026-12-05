// Strategic movement, stage 3 a (2026-12-03; user decision 2026-11-19「移動中や突入前に長距離対空砲火を受けてる段階は編隊纏めて動かす」, docs/handoff-2026-11-19 §14:
// the formation flies as its leader would). A squadron on the strategic map flies by the rules its craft fly by in a fleet battle: at cruise
// (Core.CRUISE_SPEED_TARGET.target of its top speed; top speed home with losses), turning at the craft's own rate (Core.designTurnRate, the fleet
// profile's rule, stored in the craft's catalogue profile), each radian turned taking Core.TURN_BLEED.energy of its kinetic energy (2026-12-05 phase B: one value for every design; it was TURN_BLEED.craft).
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict'),{test}=require('node:test');
const root=path.resolve(process.env.KS_TEST_ROOT||path.join(__dirname,'..')),cx=vm.createContext({console:{log(){},warn(){},error:console.error}});
for(const f of ['data/reference.js','data/imperial2.js','data/user-examples.js','data/fleet.js','js/core.js'])vm.runInContext(fs.readFileSync(path.join(root,f),'utf8'),cx,{filename:f});
const {C,R,D}=vm.runInContext('({C:Core,R:Rts,D:YardFleetData.designs})',cx),plain=v=>JSON.parse(JSON.stringify(v));
const prof=k=>{const c=R.CRAFT[k];return (R.craftPowerOf?R.craftPowerOf(c):null)||c.powerProfile;};
function strike(air){
 const da=plain(D.venator),db=plain(D.imperial);da.key='A';db.key='B';
 const w=R.createWorld({mode:'test',region:'kuat',seed:13,sensors:false,designs:[da,db],sides:[{faction:'rebel',ai:false},{faction:'empire',ai:false}],fleets:[[{design:'A',air}],[{design:'B',air:[]}]]});
 const gs=[...w.groups.values()],g=gs.find(g=>g.side===0),fg=gs.find(g=>g.side===1),u=w.units.get(g.flag),t=w.units.get(fg.flag),f=[Math.cos(u.yaw),0,Math.sin(u.yaw)];
 fg.sys=u.sys;t.sys=u.sys;t.pos=C.add(u.pos,C.mul(f,60000));t.yaw=u.yaw+Math.PI;t.velocity=[0,0,0];R.orderGroup(w,fg.id,{type:'hold'});R.orderGroup(w,g.id,{type:'hold'});
 const wing=[...w.wings.values()][0];assert.equal(R.orderWing(w,wing.id,{type:'strike',target:t.id}),true);return {w,wing,t,sq:[...w.squads.values()]};
}
test('a craft\'s catalogue profile carries the turn rate of the fleet profile\'s rule',()=>{
 for(const [k,key] of [['xwing','craft_xwing'],['tie_ln','craft_tie_ln'],['ywing',C.FLEET_AIR.roles.ywing.key]]){const xs=C.buildDesign(key),S=C.computeStats(xs),fp=C.fleetProfile(S,xs.name,xs),p=prof(k);
  assert.ok(p?.turnRate>0,k+' has a turn rate');assert.ok(Math.abs(p.turnRate-fp.turnRate)<=fp.turnRate*1e-9,`${k}: catalogue ${p.turnRate}, fleet profile ${fp.turnRate}`);}
 for(const k of Object.keys(R.CRAFT)){const p=prof(k);if(p)assert.ok(p.turnRate>0&&p.turnRate<=1,k+' turn rate '+p.turnRate);}
});
test('a wing goes out at cruise and turns no faster than its craft',()=>{
 const {w,wing,sq}=strike([{craft:'xwing',n:12,wingNo:1},{craft:'ywing',n:12,wingNo:1}]),prev=new Map(),pv=new Map(),top=new Map(),cruise=Math.min(...sq.map(q=>prof(q.craft).maxSpeed))*C.CRUISE_SPEED_TARGET.target;let flown=0,turned=0;
 for(let s=0;s<60;s+=.25){R.tick(w,.25);for(const q of sq){if(q.state!=='out'||q.ops){prev.delete(q.id);continue;}const v=C.len(q.vel),h=prev.get(q.id);flown++;top.set(q.id,Math.max(top.get(q.id)||0,v));
   // one behind its place may close at 15 % over the wing's speed (steerWing); the leader flies at the wing's cruise (2 % for the step)
   assert.ok(v<=cruise*((q.slot??0)===0?1:1.15)*1.02,`${q.craft} at ${v.toFixed(0)} m/s at ${s}s, the wing cruises at ${cruise.toFixed(0)}`);
   if(h){const a=Math.acos(Math.max(-1,Math.min(1,C.dot(h,q.h))));if(a>1e-6)turned++;assert.ok(a<=q.drive.p.turnRate*.25+1e-9,`${q.craft} turned ${a} rad in a tick at ${s}s, its rate allows ${q.drive.p.turnRate*.25}`);
    /* and no faster than its engines bend its way at its speed (acc / speed, as a craft in a fleet battle outside a dogfight); the speed and thrust read after the tick, 10 % for the change within it */const lim=C.turnRateAt(C.propulsionMotion(q.drive).acc,Math.min(v,pv.get(q.id)??v));assert.ok(a<=lim*.25*1.1+1e-6,`${q.craft} turned ${a} rad in a tick at ${v.toFixed(0)} m/s at ${s}s, acc/speed allows ${lim*.25}`);}pv.set(q.id,v);prev.set(q.id,q.h.slice());}}
 assert.ok(flown>200&&turned>10,`flown ${flown}, turned ${turned}`);assert.equal(wing.phase,'go');
 for(const q of sq)assert.ok(top.get(q.id)>cruise*.9,q.craft+' reached the wing\'s cruise: '+top.get(q.id));
 const y=sq.find(q=>q.craft==='ywing');assert.ok(Math.abs(y.drive.p.turnRate-prof('ywing').turnRate)<1e-12&&y.drive.p.turnRate<.5,'the Y-wing turns at its own rate, not at 1.3 rad/s');
});
test('a turn costs a squadron way; home with heavy losses it flies at its top speed, whole or lightly hurt at cruise',()=>{
 const one=()=>{const r=strike([{craft:'xwing',n:12,wingNo:1}]),q=r.sq[0];for(let s=0;s<40&&!(q.state==='out'&&!q.ops&&r.wing.phase==='go');s+=.25)R.tick(r.w,.25);assert.equal(r.wing.phase,'go');for(let s=0;s<40&&C.len(q.vel)<prof('xwing').maxSpeed*C.CRUISE_SPEED_TARGET.target*.97;s+=.25)R.tick(r.w,.25);/* it takes some seconds to reach its speed */return {...r,q};};
 const max=prof('xwing').maxSpeed,cruise=max*C.CRUISE_SPEED_TARGET.target;
 {const {w,wing,q}=one(),v0=C.len(q.vel);assert.ok(v0>cruise*.9&&v0<=cruise*1.02,'out at cruise: '+v0);wing.recall=true;let low=v0,top=0,turn=0,h=q.h.slice();
  for(let s=0;s<90&&q.state!=='docked'&&!q.ops;s+=.25){R.tick(w,.25);const v=C.len(q.vel);turn+=Math.acos(Math.max(-1,Math.min(1,C.dot(h,q.h))));h=q.h.slice();low=Math.min(low,v);if(q.state==='return')top=Math.max(top,v);}
  assert.ok(turn>2,'it turned for home: '+turn);assert.ok(low<v0*.9,`the turn cost way: ${v0.toFixed(0)} → ${low.toFixed(0)} m/s`);assert.ok(top<=cruise*1.02,'whole, it goes home at cruise: '+top);}
 {const {w,wing,q}=one();q.n=11;q.slots=q.slots.slice(0,11);wing.recall=true;let top=0;for(let s=0;s<90&&q.state!=='docked'&&!q.ops;s+=.25){R.tick(w,.25);if(q.state==='return')top=Math.max(top,C.len(q.vel));}assert.ok(top<=cruise*1.02,'one craft lost is under DOCK.want: home at cruise, '+top);}
 {const {w,wing,q}=one();q.n=7;q.slots=q.slots.slice(0,7);/* 5 of 12 lost since it went out: over Core.DOCK.want (.35) */wing.recall=true;let top=0;for(let s=0;s<90&&q.state!=='docked'&&!q.ops;s+=.25){R.tick(w,.25);if(q.state==='return')top=Math.max(top,C.len(q.vel));}
  assert.ok(top>cruise*1.03/* the whole squadron above stays within 2 % of cruise; it gains speed slowly (1,295 m/s when it reaches the carrier) */&&top<=max*1.02,`with losses it goes home faster than cruise (${cruise.toFixed(0)}): ${top.toFixed(0)} of ${max.toFixed(0)}`);}
});
