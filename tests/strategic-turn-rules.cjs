// 2026-12-03 Stage 1 of taking the strategic map's own movement away (handoff 2026-11-24「戦略マップ専用の動きは無くす」): Rts.moveShips turns a ship
// by the rules of the trial and the fleet battle (fleetTick): no faster than its engines can bend its way at the speed it has (acc / speed), and a
// turn takes TURN_BLEED of the kinetic energy per radian while the thrust that holds the turn is not there to win the speed back.
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict'),{test}=require('node:test');
const root=path.resolve(process.env.KS_TEST_ROOT||path.join(__dirname,'..')),cx=vm.createContext({console});
for(const f of ['data/reference.js','data/imperial2.js','data/fleet.js','js/core.js'])vm.runInContext(fs.readFileSync(path.join(root,f),'utf8'),cx,{filename:f});
const {C,R,D}=vm.runInContext('({C:Core,R:Rts,D:YardFleetData.designs})',cx),plain=v=>JSON.parse(JSON.stringify(v));
function world(key){
 const d=plain(D[key]),foe=plain(D.cr90);foe.key='turn-foe';
 const w=R.createWorld({mode:'test',region:'kuat',seed:13,sensors:false,designs:[d,foe],sides:[{faction:'rebel',ai:false},{faction:'empire',ai:false}],fleets:[{ctgs:[{name:'c',tgs:[{name:'g',ships:[{design:d.key}]}]}]},[{design:foe.key}]]});
 const g=[...w.groups.values()].find(g=>g.side===0),u=w.units.get(g.flag);return {w,g,u};
}
const awake=(w,u)=>{w.stir=w.stir||new Map();if(!w.stir.has(u.sys))w.stir.set(u.sys,{t0:w.time,still:0});};
// 2026-12-29 What bounds a ship's turn (rad a tick) since its manoeuvring thrusters swing it on their own supply (shipTurnFed, #430): its hull rate for as much of that supply as they get, and what its engines can bend its
// way with at that speed if asked (turnAccelCan). Until then it was its hull rate × the share of their thrust the engines gave, since the turn itself was asked of them; a ship that only cruises gives about 1 % of it, and
// that share no longer says anything of its turn. A design without that supply: the bound as before.
function turnBound(u,r){
 if(!(u.p.grid?.attitude>0))return {hull:u.p.turnRate*r.turn,eng:C.turnRateAt(r.acc,r.v0),frame:C.turnRateAt(r.acc,r.fv0)};
 const can=r.asked>.02?Math.min(r.acc0,r.acc/r.asked):r.acc0;return {hull:r.nominal*r.fed,eng:C.turnRateAt(can,r.v0),frame:C.turnRateAt(can,r.fv0)};
}
// The ship runs up ahead for a while, then is sent to a point abeam; the ticks of the turn are recorded.
function turnTicks(key,runUp=60,ticks=40,byGroup=false){
 const {w,g,u}=world(key),f=[Math.cos(u.yaw),0,Math.sin(u.yaw)];R.orderGroup(w,g.id,{type:'move',point:C.add(u.pos,C.mul(f,400000))});
 for(let t=0;t<runUp;t+=.25){awake(w,u);R.tick(w,.25);}
 // 2026-12-03 the turn is ordered to the ship itself (R.orderUnit): since the physics review of stage 2 a task group's frame turns no faster than its
 // ships' engines allow (groupStations), so a ship keeping its station in the frame no longer meets its own limit; a ship on an order of its own does.
 const f1=[Math.cos(u.yaw),0,Math.sin(u.yaw)];const turnTo={type:'move',point:C.add(u.pos,C.mul([-f1[2],0,f1[0]],60000))};if(byGroup)R.orderGroup(w,g.id,turnTo);else R.orderUnit(w,u.id,turnTo);
 const rows=[];for(let i=0;i<ticks;i++){awake(w,u);const yaw=u.yaw,fed0=C.attitudeFed(u),v0=C.len(u.velocity),h0=g.tf?.hdg,fv0=g.tf?Math.hypot(g.tf.vel[0],g.tf.vel[2]):0;R.tick(w,.25);const m=C.propulsionMotion(u);/* the thrust of this tick: its power step runs inside it */let dy=u.yaw-yaw;dy=Math.abs(Math.atan2(Math.sin(dy),Math.cos(dy)));rows.push({fed:Math.max(fed0,C.attitudeFed(u)),nominal:u.p.turnRate*C.craftTurnSupport(u),asked:Math.min(1,u.propulsion?.throttleAsked??0),acc0:m.acc0,dh:g.tf&&h0!=null?Math.abs(Math.atan2(Math.sin(g.tf.hdg-h0),Math.cos(g.tf.hdg-h0))):0,fv0,dy,v0,v1:C.len(u.velocity),acc:m.acc,turn:m.turn,drag:C.massDragRate(u)});}
 return {u,rows};
}
test('a ship under way on the strategic map turns no faster than its engines can bend its way',()=>{
 for(const key of ['cr90','imperial','dreadnaught']){
  const {u,rows}=turnTicks(key);assert.ok(rows[0].v0>100,`${key} is under way (${rows[0].v0})`);let bound=0;
  for(const r of rows){const {hull,eng}=turnBound(u,r),cap=Math.min(hull,eng)*.25;assert.ok(r.dy<=cap+1e-9,`${key}: turned ${r.dy} in a tick, cap ${cap} (hull ${hull*.25}, engines ${eng*.25})`);if(eng<hull&&r.dy>cap*.95)bound++;}
  if(key==='cr90')assert.ok(bound>0,'the corvette at speed is held by its engines, not by its hull rate');
 }
});
test('turning takes way: the speed after a tick of turning is at most what TURN_BLEED and the thrust left allow',()=>{
 for(const key of ['cr90','imperial']){
  const {rows}=turnTicks(key);let seen=0;
  for(const r of rows){if(!(r.dy>1e-6)||!(r.acc>0))continue;seen++;const side=r.v0*r.dy/.25,left=Math.sqrt(Math.max(0,r.acc*r.acc-side*side)),most=r.v0*Math.exp(-.5*C.TURN_BLEED.energy*r.dy)+left*.25;assert.ok(r.v1<=most+1e-6,`${key}: ${r.v0} -> ${r.v1}, at most ${most}`);}
  assert.ok(seen>3,`${key} turned (${seen} ticks)`);
 }
});
test('a ship at rest still turns at its hull rate',()=>{
 const {w,g,u}=world('imperial'),f=[Math.cos(u.yaw),0,Math.sin(u.yaw)];R.orderGroup(w,g.id,{type:'move',point:C.add(u.pos,C.mul(f,-60000))});
 let most=0;for(let i=0;i<40;i++){awake(w,u);const yaw=u.yaw;R.tick(w,.25);let dy=u.yaw-yaw;most=Math.max(most,Math.abs(Math.atan2(Math.sin(dy),Math.cos(dy))));}
 const m=C.propulsionMotion(u);assert.ok(most>u.p.turnRate*m.turn*.25*.9,`turned ${most} a tick at most, hull rate ${u.p.turnRate*m.turn*.25}`);assert.ok(most<=u.p.turnRate*.25+1e-9);
});
// (physics review 2026-12-03: the two tests above only bound the turn and the speed from above.) Where the engines hold the turn at their limit all
// of the thrust goes into it (accLeft = 0), so the speed after the tick is the speed before it less TURN_BLEED for the angle turned and the drag of
// a ship without thrust, no more and no less.
test('at the engines\' limit the speed lost in a tick is TURN_BLEED and the drag, exactly',()=>{
 const {u,rows}=turnTicks('cr90');let seen=0;
 for(const r of rows){if(!(r.acc>0)||!(r.dy>1e-6))continue;const hull=u.p.turnRate*r.turn,eng=C.turnRateAt(r.acc,r.v0);if(!(eng<hull)||Math.abs(r.dy-eng*.25)>1e-9)continue;seen++;
  const want=r.v0*Math.exp(-.5*C.TURN_BLEED.energy*r.dy)*Math.exp(-r.drag*.25);assert.ok(Math.abs(r.v1-want)<r.v0*2e-4+.02,`${r.v0} -> ${r.v1}, TURN_BLEED and drag give ${want}`);}
 assert.ok(seen>3,`ticks at the engines' limit: ${seen}`);
});
// 2026-12-03 (physics review of stage 2) a ship that follows its task group's frame: the same bound holds for it, and the frame itself turns no
// faster than the engines allow at the frame's speed (groupStations); such a ship need not reach its own limit.
test('a ship keeping station in a task group that turns: the bound holds for the ship and for the group\'s frame',()=>{
 for(const key of ['cr90','imperial']){
  const {u,rows}=turnTicks(key,60,60,true);let turned=0;
  for(const r of rows){const {hull,eng,frame}=turnBound(u,r),cap=Math.min(hull,eng)*.25;assert.ok(r.dy<=cap+1e-9,`${key}: turned ${r.dy} in a tick, cap ${cap}`);
   if(r.dh>1e-9){turned++;assert.ok(r.dh<=frame*.25*1.02/* 2 % for the speed the frame gains or loses within the tick: the bound is taken at the speed the tick began with (physics review 3) */+1e-9,`${key}: the frame turned ${r.dh} in a tick at ${r.fv0.toFixed(0)} m/s, engines allow ${frame*.25}`);}}
  assert.ok(turned>3,`${key}: the frame turned (${turned} ticks)`);
 }
});
