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
// The ship runs up ahead for a while, then is sent to a point abeam; the ticks of the turn are recorded.
function turnTicks(key,runUp=60,ticks=40){
 const {w,g,u}=world(key),f=[Math.cos(u.yaw),0,Math.sin(u.yaw)];R.orderGroup(w,g.id,{type:'move',point:C.add(u.pos,C.mul(f,400000))});
 for(let t=0;t<runUp;t+=.25){awake(w,u);R.tick(w,.25);}
 const f1=[Math.cos(u.yaw),0,Math.sin(u.yaw)];R.orderGroup(w,g.id,{type:'move',point:C.add(u.pos,C.mul([-f1[2],0,f1[0]],60000))});
 const rows=[];for(let i=0;i<ticks;i++){awake(w,u);const yaw=u.yaw,v0=C.len(u.velocity);R.tick(w,.25);const m=C.propulsionMotion(u);/* the thrust of this tick: its power step runs inside it */let dy=u.yaw-yaw;dy=Math.abs(Math.atan2(Math.sin(dy),Math.cos(dy)));rows.push({dy,v0,v1:C.len(u.velocity),acc:m.acc,turn:m.turn});}
 return {u,rows};
}
test('a ship under way on the strategic map turns no faster than its engines can bend its way',()=>{
 for(const key of ['cr90','imperial','dreadnaught']){
  const {u,rows}=turnTicks(key);assert.ok(rows[0].v0>100,`${key} is under way (${rows[0].v0})`);let bound=0;
  for(const r of rows){if(!(r.acc>0))continue;const hull=u.p.turnRate*r.turn,eng=C.turnRateAt(r.acc,r.v0),cap=Math.min(hull,eng)*.25;assert.ok(r.dy<=cap+1e-9,`${key}: turned ${r.dy} in a tick, cap ${cap} (hull ${hull*.25}, engines ${eng*.25})`);if(eng<hull&&r.dy>cap*.95)bound++;}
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
