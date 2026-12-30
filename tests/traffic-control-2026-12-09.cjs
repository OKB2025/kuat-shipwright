// 2026-12-09 #97 (user spec「通常空間の管制速度・跳躍禁止圏・突入・推力の改定」), stage A: the jump-exclusion zone (the place where the
// summed gravity of the scene's bodies is 0.7 m/s² or more), the controlled speed of a stowed ship (100 km/s inside the zone, 140 km/s
// outside, or its fuel-best cruise where that is less), the plan that has a ship at 100 km/s where it crosses into the zone, a ship
// faster than the control braking with its thrust, and the figures the design screen shows. The hyperspace entry, the stowed braking
// before deploying, the return from hyperspace at the controlled speed and the thrust scale are later stages (docs/traffic-control-2026-12-09.md).
// Run: node --test tests/traffic-control-2026-12-09.cjs
'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),{test}=require('node:test');
// 2026-12-20 #163 C (user「機種表と航空機の価格表の後始末も進めて」): the built-in fighter types are retired; craft that flew one fly the bundled
// design of the same craft (tests/helpers/bundled-craft.cjs).
const B=require('./helpers/bundled-craft.cjs');
const root=path.resolve(process.env.KS_TEST_ROOT||path.join(__dirname,'..')),rt=require('./helpers/cruise-runtime.cjs').cruiseRuntime(root,{fast:true/* a ship whose MGLT is above the lane's speed */})/* 2026-12-22 #184: the fleet battle's stepper with nobody to fight, so that a ship cruises there */,{C,R}=rt;
// 2026-12-28 (docs/idle-cruise-2026-12-28.md): with nothing to do a group goes round its post now; these tests read how ships come to rest, so in their worlds nobody does.
const still=make=>(...a)=>{const w=make(...a);w.idleCruise=false;return w;};
const D=require('./helpers/user-dreadnought.cjs');let made=null;const design=()=>made||(made=D.design(C));
const T=C.TRAFFIC_CONTROL,near=(a,b,rel,msg)=>assert.ok(Math.abs(a-b)<=rel*Math.max(Math.abs(a),Math.abs(b)),`${msg||''} ${a} vs ${b}`);
const planet=(R0=6e6,extra={})=>({center:[0,-(R0+2e5),0],bodyRadius:R0,moons:[],radius:5e7,...extra});
const unit=stowed=>{const u=C.fleetUnit('a','nebulonb',design().profile,0);u.stowed=!!stowed;u.cruising=!!stowed;u.maneuver=0;u.turnUse=0;u.hyperE=1e40;u.velocity=[0,0,0];return u;};

test('the figures of the spec: 0.7 m/s², 100 km/s inside, 140 km/s outside',()=>{
 assert.equal(T.jumpGravityMps2,.7);assert.equal(T.controlledSpeedMps,100e3);assert.equal(T.laneSpeedMps,140e3);assert.ok(Object.isFrozen(T));
});

test('the zone is where the summed gravity is 0.7 m/s² or more: a planet\'s reaches radius × sqrt(g0 / 0.7)',()=>{
 const s=planet(),P=C.jumpExclusionSources(s);assert.equal(P.length,1);assert.equal(P[0].kind,'body');assert.equal(P[0].g0,9.8,'a planet with no figure of its own: 9.8, as planetGravity has it');
 const r=C.jumpExclusionRadius(P[0]);near(r,6e6*Math.sqrt(9.8/.7),1e-12);near(r/6e6,3.7417,1e-4,'3.74 radii');
 const c=s.center,at=k=>[c[0]+r*k,c[1],c[2]];near(C.len(C.jumpExclusionGravity(s,at(1))),.7,1e-9,'0.7 m/s² at the boundary');
 assert.equal(C.inJumpExclusion(s,at(.999)),true);assert.equal(C.inJumpExclusion(s,at(1.001)),false);assert.equal(C.inJumpExclusion(s,[0,0,0]),true,'the battle plane over the planet is inside');
 assert.equal(C.inJumpExclusion(null,[0,0,0]),false);assert.equal(C.inJumpExclusion({...s,noBody:true},[0,0,0]),false,'a scene with no body has no zone');
 assert.equal(C.jumpExclusionSources({...s,g0:3.7})[0].g0,3.7,'a scene\'s own surface gravity is used when it has one');
});

test('moons and wells add to it; a moon with no figure takes the Earth\'s density (9.8 × radius / 6,371 km)',()=>{
 const moon={id:'m1',name:'M',type:'moon',radius:1.2e6,pos:[4e7,-3e6,0]},s=planet(6e6,{moons:[moon]}),P=C.jumpExclusionSources(s);assert.equal(P.length,2);
 near(P[1].g0,9.8*1.2e6/6.371e6,1e-12);near(C.jumpExclusionRadius(P[1])/1.2e6,Math.sqrt(P[1].g0/.7),1e-12);assert.ok(C.jumpExclusionRadius(P[1])<2e6,'a 1,200 km moon: 1.6 radii');
 assert.equal(C.inJumpExclusion(s,[4e7,-3e6,1.9e6]),true,'beside the moon');assert.equal(C.inJumpExclusion(s,[4e7,-3e6,2.1e6]),false);
 assert.equal(C.jumpExclusionSources({...s,moons:[{...moon,g0:1}]})[1].g0,1,'a moon\'s own figure is used');
 /* the sum, not each alone: between two bodies whose pulls oppose, the sum is less than either */
 const g=C.jumpExclusionGravity(s,[2e7,-3e6,0]),a=C.planetGravity(P[0],[2e7,-3e6,0]),b=C.planetGravity(P[1],[2e7,-3e6,0]);near(g[0],a[0]+b[0],1e-12);assert.ok(Math.abs(g[0])<Math.abs(a[0]),'the moon pulls the other way');
 const w=planet(6e6,{wells:[{id:'w',center:[9e7,0,0],radius:1e5,g0:70}]});assert.equal(C.jumpExclusionSources(w).length,2);assert.equal(C.inJumpExclusion(w,[9e7+9e5,0,0]),true,'a well of 100 km and 70 m/s² reaches 1,000 km');assert.equal(C.inJumpExclusion(w,[9e7+1.1e6,0,0]),false);
});

test('the rings the maps draw: each source\'s sphere cut by the battle plane',()=>{
 const s=planet(),rings=C.jumpExclusionRings(s,0);assert.equal(rings.length,1);const Rz=C.jumpExclusionRadius(C.jumpExclusionSources(s)[0]),dy=6e6+2e5;
 near(rings[0].radius,Math.sqrt(Rz*Rz-dy*dy),1e-12);near(rings[0].radius,21565e3,1e-3,'21,565 km for a 6,000 km planet');assert.deepEqual([...rings[0].center],[0,0]);
 assert.equal(C.inJumpExclusion(s,[rings[0].radius*.999,0,0]),true);assert.equal(C.inJumpExclusion(s,[rings[0].radius*1.001,0,0]),false,'the ring is the boundary on the plane');
 assert.equal(C.jumpExclusionRings({...s,noBody:true},0).length,0);assert.deepEqual([...C.jumpExclusionRings(planet(6e6,{moons:[{id:'far',radius:1e6,pos:[4e7,-9e6,0]}]}),0)].map(r=>r.kind),['body'],'a moon whose zone does not reach the plane draws no ring');
});

test('the controlled speed of a place, and the plan that has a ship at 100 km/s where it enters the zone',()=>{
 const s=planet(),ring=C.jumpExclusionRings(s,0)[0].radius,acc=14000;
 assert.equal(C.controlledSpeedAt(s,[0,0,0]),100e3);assert.equal(C.controlledSpeedAt(s,[ring*1.01,0,0]),140e3);assert.equal(C.controlledSpeedAt(null,[0,0,0]),140e3,'no scene: the lane');
 const plan=(x,v)=>C.controlledSpeedPlan(s,[x,0,0],v,acc,0);
 assert.equal(plan(ring*.5,[1e5,0,0]),100e3,'inside');assert.equal(plan(ring*1.5,[1e5,0,0]),140e3,'outside and going away');assert.equal(plan(ring*1.5,[0,0,0]),140e3,'at rest outside');
 assert.equal(plan(ring+5e6,[-1e5,0,0]),140e3,'far out, inbound: the lane\'s speed still');
 const gap=1e6,room=gap-1.2e5*3/* 2026-12-10 #102 (expectation changed, physics review 4): the plan keeps 3 s at the ship's speed for its thrust to come up, so the room is the gap less 360 km (the gap was 100 km, now 1,000 km so that room is left) */,p=plan(ring+gap,[-1.2e5,0,0]);near(p,Math.sqrt(1e10+2*(acc*.5*C.STOWED_STOP_SHARE)*room),1e-3,'inbound near the boundary: what braking with a quarter of its thrust takes off by the boundary')/* 2026-12-09 #97 D (expectation changed): the plan keeps the room it had before the thrust was doubled: half of the old figure is a quarter of the new. 2026-12-10 #102 (expectation changed): that quarter is now STOWED_STOP_SHARE × .5 of the thrust, no longer .5 / THRUST_SCALE (which would be a twelfth at 6.1184) */;assert.ok(p>100e3&&p<140e3);
 near(plan(ring+1,[-1.2e5,0,0]),100e3,1e-4,'at the boundary: the zone\'s speed');
 let last=Infinity;for(const d of [2e6,1e6,5e5,2e5,5e4,1e3]){const q=plan(ring+d,[-1.2e5,0,0]);assert.ok(q<=last+1e-6,'it falls as the boundary nears');last=q;}
 assert.ok(plan(ring+1e6,[-1.2e5,0,0])<C.controlledSpeedPlan(s,[ring+1e6,0,0],[-1.2e5,0,0],acc*4,0),'more thrust, a later slowing')/* 2026-12-10 #102: at 1,000 km, was 200 km (inside the 360 km kept for the thrust to come up both are at the zone\'s speed) */;
 assert.equal(C.controlledSpeedPlan(s,[ring+2e5,0,0],[0,0,1.2e5],acc,0)>=p,true,'passing by, not toward it: no sooner');
});

test('a ship\'s speed limit: deployed its top speed; stowed the control or its fuel-best cruise, whichever is less — its own speed no longer raises it',()=>{
 const d=unit(false),u=unit(true),top=u.p.maxSpeed,cr=C.groupCruise([u],u);assert.equal(C.unitSpeedLimit(d),top);assert.equal(C.unitSpeedLimit(d,100e3),top,'deployed: the control does not apply');
 assert.ok(cr.speedMps>T.laneSpeedMps,'this ship\'s fuel-best cruise is over the control: '+cr.speedMps);assert.equal(C.unitSpeedLimit(u),T.laneSpeedMps);assert.equal(C.unitSpeedLimit(u,100e3),100e3);assert.equal(C.unitSpeedLimit(u,NaN),T.laneSpeedMps);
 u.velocity=[5e5,0,0];assert.equal(C.unitSpeedLimit(u),T.laneSpeedMps,'a ship at 500 km/s has the same limit (2026-12-08 it was its own speed)');
 assert.equal(C.unitSpeedLimit(u,50),50,'stowed, the control is the cap whatever the deployed top')/* 2026-12-22 #169/#170 (expectation changed; user「推力を修正して」→「機関の推力の式を全艦共通で」,「抵抗はシールド出力で決まるのでは？」,「1 MGLT = 20 m/s」, structure「8 倍」): was >= the deployed top, which held only while that top was 19.6 m/s, under the 50 of this line; the rule itself (min(control, max(top, cruise)), 2026-12-16 J12-c-0) is unchanged and tested in craft-parity */;assert.ok(top>1e3);
});

test('the design\'s cruise figure is held to the lane\'s 140 km/s, with the range and the times at that speed, and keeps the fuel-best speed beside it',()=>{
 const {S}=design(),w=S.wakeCruise;assert.equal(w.controlled,true);assert.equal(w.speedMps,T.laneSpeedMps);assert.ok(w.freeSpeedMps>1e6,'its fuel-best speed: '+w.freeSpeedMps);
 const b={massKg:w.massKg,accelMps2:w.accelerationMps2,fullFuelW:w.fullFuelW,idleFuelW:w.idleFuelW};near(w.rangeM,C.cruiseRange(b,S.fuel.capacityJ,T.laneSpeedMps,0),1e-9);
 near(w.resistanceMps2,C.wakeResistanceAccel(w.massKg,T.laneSpeedMps),1e-12);near(w.throttle,w.resistanceMps2/w.accelerationMps2,1e-12);assert.ok(w.rangeM>1.5e10&&w.rangeM<1.75e11,'1.62 × 10¹¹ m: '+w.rangeM)/* 2026-12-10 #102 (expectation changed): the 2026-12-10 Dreadnought-class (its whole tank, thrust at 1,100 G so a lower throttle holds 140 km/s against the wake) goes 1.62 × 10¹¹ m; the 2026-12-08 one went 2.16 × 10¹⁰ m */;
 /* a design whose fuel-best cruise is under the control is not marked */
 const lo=C.designCruise(design().profile,{capacityKnown:true,capacityJ:S.fuel.capacityJ*1e-4});if(lo&&lo.freeSpeedMps<=T.laneSpeedMps){assert.equal(lo.controlled,false);assert.equal(lo.speedMps,lo.freeSpeedMps);}
 const app=fs.readFileSync(path.join(root,'js/app.js'),'utf8'),en=fs.readFileSync(path.join(root,'js/lang-en.js'),'utf8');
 for(const k of ['巡航速度（停止力なし・管制）','ジャンプ禁止圏','管制速度まで減速中']){assert.ok(app.includes(k),'app.js: '+k);assert.ok(en.includes(k),'lang-en.js: '+k);}
 assert.match(app,/C\.jumpExclusionRings\(/,'the maps draw the zone from the Core\'s rings');
});

test('a fleet battle (no scene: the lane): a stowed ship runs up to 140 km/s and holds it; one faster brakes to it with its thrust',()=>{
 const run=(v0,steps)=>{const u=unit(true);u.pos=[0,0,0];u.yaw=0;u.velocity=[v0,0,0];u.order={...u.order,type:'move',point:[5e9,0,0],fire:false,stow:'stow'};const B=C.fleetBattle([u],false);B.seed=3;const v=[],used=[];for(let i=0;i<steps;i++){C.fleetTick(B,.5);v.push(C.len(u.velocity));used.push(u._accUsed||0);}return {u,v,used};};
 const a=run(0,60),top=Math.max(...a.v);assert.ok(top<=T.laneSpeedMps*(1+1e-9)&&top>=T.laneSpeedMps*.9999,`from rest: ${top}`);assert.ok(a.v.slice(-20).every(x=>Math.abs(x-T.laneSpeedMps)<1),'and holds it');
 const b=run(3e5,60);assert.ok(b.v[3]<3e5-3*.5*5000,`at 300 km/s it brakes: ${b.v[3]}`);for(let i=1;i<b.v.length;i++)assert.ok(b.v[i]<=b.v[i-1]+1e-6,'never speeding up');
 assert.ok(Math.abs(b.v[b.v.length-1]-T.laneSpeedMps)<1,`down to the lane's speed: ${b.v[b.v.length-1]}`);assert.ok(Math.max(...b.used.slice(2,10))>5000,'with its engines, not by a rule');assert.ok(b.u.stowed);
 const d=unit(false);assert.ok(C.unitSpeedLimit(d)<1e4,'a deployed ship is on the battle\'s scale as before');
});

test('the strategic map: inside the zone a stowed ship keeps to 100 km/s, outside to 140, and coming back it is at 100 km/s where it crosses in',()=>{
 const p=design().profile,own={design:'own',air:[],ground:[],troops:0},w=still(R.createWorld)({region:'kuat',seed:13,sensors:false,designs:[{key:'own',name:'Own',p,info:{capital:false,sensor:1}},{key:'enemy',name:'Enemy',p:JSON.parse(JSON.stringify(p)),info:{capital:false,sensor:1}}],sides:[{faction:'rebel',ai:false},{faction:'empire',ai:false}],fleets:[[own],[{design:'enemy',air:[],ground:[],troops:0}]]});
 const u=[...w.units.values()].find(x=>x.side===0),scene=R.systemScene(w,u.sys),p0=[...u.pos],dir=[Math.cos(u.yaw),0,Math.sin(u.yaw)],out=[p0[0]+dir[0]*3e7,p0[1],p0[2]+dir[2]*3e7];u.hyperE=1e40;
 assert.equal(C.inJumpExclusion(scene,p0),true,'the fleet starts inside the zone');assert.equal(C.inJumpExclusion(scene,out),false,'30,000 km on it is outside');
 const leg=(goal,steps)=>{R.orderUnit(w,u.id,{type:'move',point:goal,stow:'stow'});const rec=[];let was=C.inJumpExclusion(scene,u.pos);for(let i=0;i<steps;i++){R.tick(w,.25);const now=C.inJumpExclusion(scene,u.pos),v=C.len(u.velocity);rec.push({in:now,v,cross:now&&!was});was=now;if(v<1&&C.len(C.sub(u.pos,goal))<C.SHIELD_STOW.arriveM)break;}return rec;};
 const a=leg(out,2000),inA=a.filter(r=>r.in),outA=a.filter(r=>!r.in);assert.ok(inA.length>100&&outA.length>100);assert.ok(u.stowed);
 assert.ok(Math.max(...inA.map(r=>r.v))<=T.controlledSpeedMps*(1+1e-9),`inside, outbound: ${Math.max(...inA.map(r=>r.v))}`);assert.ok(Math.max(...inA.map(r=>r.v))>=T.controlledSpeedMps*.999,'it runs at the control');
 const topOut=Math.max(...outA.map(r=>r.v));assert.ok(topOut<=T.laneSpeedMps*(1+1e-9)&&topOut>=T.laneSpeedMps*.999,`outside: ${topOut}`);
 assert.ok(C.len(C.sub(u.pos,out))<C.SHIELD_STOW.arriveM&&C.len(u.velocity)<1,'it stops at the mark');
 /* the ship comes about first: 800 steps at its turn rate, standing */
 const b=leg(p0,3000),cross=b.find(r=>r.cross),inB=b.filter(r=>r.in);assert.ok(cross,'it crosses back into the zone');assert.ok(Math.max(...b.map(r=>r.v))>=T.laneSpeedMps*.999,'it ran at the lane\'s speed on the way');
 /* one step of the ship's thrust is 3.7 km/s: the plan leaves a step and a half of room, and the bound is the control and a quarter step */
 assert.ok(cross.v<=T.controlledSpeedMps+1000,`at the crossing: ${cross.v}`);assert.ok(Math.max(...inB.map(r=>r.v))<=T.controlledSpeedMps+1000,`inside, inbound: ${Math.max(...inB.map(r=>r.v))}`);
 assert.ok(C.len(C.sub(u.pos,p0))<C.SHIELD_STOW.arriveM&&C.len(u.velocity)<1,`back at the start: ${C.len(C.sub(u.pos,p0))} m, ${C.len(u.velocity)} m/s`);
});

test('what a stowed ship can use at full throttle does not fall with its throttle (the frame of a coasting formation keeps its speed)',()=>{
 const u=unit(true),acc0=C.propulsionMotion(u).acc0,healthy=Math.min(acc0,C.cruiseBasis(u.p).accelMps2);near(C.stowedUsableAccel(u,acc0),healthy,1e-12,'no reading yet: the healthy figure');
 /* 2026-12-10 #102 (expectation changed): the reading was 12,000 m/s², under the old test ship's healthy figure; the 12-10 Dreadnought at 1,100 G has 10,787, so the reading is set to .8 of its own healthy figure */const F=healthy*.8;
 u._accFull=F;u._accSig=C.stowedDriveState(u).sig;assert.equal(C.stowedUsableAccel(u,acc0),F);u.maneuver=.01;assert.equal(C.stowedUsableAccel(u,acc0),F,'the throttle is no part of it');
 u._thrGov=.5;near(C.stowedUsableAccel(u,acc0),F*.5,1e-12,'what the heat lets through is');u._thrCap=.25;near(C.stowedUsableAccel(u,acc0),F*.25,1e-12);
 near(C.arrivalSpeed(u,acc0,1e6,1,0),Math.sqrt(F*.25*C.STOWED_STOP_SHARE*1e6),1e-9,'the figure the arrival is planned with')/* 2026-12-09 #97 D (expectation changed): a stowed ship plans its stop with the room it had before the thrust was doubled. 2026-12-10 #102 (expectation changed): that room is now named, C.STOWED_STOP_SHARE (.5, = 1/THRUST_SCALE at the old scale of 2), so it no longer shrinks as THRUST_SCALE rises */;
});

test('the trial: the flown ship, stowed, is cut off at the controlled speed, brakes when over it, and is left alone deployed, as a craft or running up a jump',()=>{
 const vm=require('node:vm'),app=fs.readFileSync(path.join(root,'js/app.js'),'utf8'),m=/function trialControlAccel\s*\(/.exec(app);assert.ok(m);let src=null;for(let i=app.indexOf('}',m.index);i>=0;i=app.indexOf('}',i+1)){const s=app.slice(m.index,i+1);try{new vm.Script(s);src=s;break;}catch{}}assert.ok(src);
 const tvSrc=/const tv=\{[^\n]*\};/.exec(app);assert.ok(tvSrc,'the trial\'s vector helper');
 const topSrc=/function trialTopSpeed\(unit\)\{[\s\S]*?\n\}/.exec(app)[0]/* 2026-12-23 #184 fixture: the governor asks it for the top speed of normal travel */,ctx=vm.createContext({C,R:{TF:{margin:.9}},trial:{P:[0,0,0],V:[0,0,0]},scene:null});vm.runInContext(tvSrc[0]+'const trialScene=()=>scene;'+topSrc+src+';globalThis.go=trialControlAccel;globalThis.T=trial;',ctx);
 const u=unit(true),motion={acc:14000,acc0:14000},go=(V,acc,dt=.05)=>{ctx.T.V=V;return [...ctx.go(u,acc,motion,dt)];};
 assert.deepEqual(go([5e4,0,0],[14000,0,0]),[14000,0,0],'under the control: the thrust as ordered');assert.equal(ctx.T.controlSpeed,T.laneSpeedMps);assert.equal(ctx.T.controlBrake,false);
 const edge=go([T.laneSpeedMps-100,0,0],[14000,0,0]);near(edge[0],100/.05,1e-9,'what brings it to the control this step, no more');assert.deepEqual(go([T.laneSpeedMps-100,0,0],[0,0,9000]),[0,0,9000],'thrust across its way is not cut');
 const over=go([2e5,0,0],[14000,0,0]);assert.equal(over[0],-14000,'over it: its engines against its way');assert.equal(ctx.T.controlBrake,true);
 // 2026-12-09 browser check and regression review: trialStep clears trial.warn after the governor has run, and the other warnings of the
 // step test it, so the governor's notice set there either never showed or hid them. It is the HUD's last candidate after trial.warn.
 assert.equal(ctx.T.warn,undefined,'the governor leaves trial.warn alone');assert.match(app,/\|\|trial\.warn\|\|\(trial\.controlBrake\?[^\n:]*\?'最高速度まで減速中':'管制速度まで減速中':''\)/,'the HUD shows the notice after the step\'s own warnings');
 assert.match(app,/Object\.assign\(trial,\{controlBrake:false,controlSpeed:null/,'a restart clears the governor\'s state');assert.match(app,/if\(unit\?\.out\)\{trial\.controlBrake=false;trial\.controlSpeed=null;\}/,'a ship out of action is not shown as braking');
 const nearly=go([T.laneSpeedMps+200,0,0],[14000,0,0]);near(nearly[0],-200/.05,1e-9,'no more braking than the excess');
 ctx.scene=planet();ctx.T.P=[0,0,0];go([5e4,0,0],[1,0,0]);assert.equal(ctx.T.controlSpeed,T.controlledSpeedMps,'inside the zone: 100 km/s');assert.equal(go([1.2e5,0,0],[14000,0,0])[0],-14000);ctx.scene=null;
 for(const [k,set,unset] of [['a jump being run up',()=>{ctx.T.jump={phase:'spool'};},()=>{ctx.T.jump=null;}]]){set();assert.deepEqual(go([3e5,0,0],[14000,0,0]),[14000,0,0],k);unset();}
 /* 2026-12-23 #184 (expectation changed; user「MGLT値は通常航行の最速」): the fleet game's pilot view stays out of the traffic control, but its ship is held to its MGLT too (it was left alone at any speed) */ctx.T.rts=true;const mglt=C.normalTopSpeed(u);assert.deepEqual(go([mglt*.9,0,0],[14000,0,0]),[14000,0,0],'the pilot view: under its MGLT the thrust as ordered');assert.equal(ctx.T.controlSpeed,mglt);assert.equal(go([mglt*1.5,0,0],[14000,0,0])[0],-14000,'and over it braked');u.hyperBurst={};assert.deepEqual(go([3e5,0,0],[14000,0,0]),[14000,0,0],'not in a hyperspace burst');delete u.hyperBurst;ctx.T.rts=false;
 /* 2026-12-16 J12-c-0 第4弾 (regression review; user「小型機の速度が過去の式で制限されてない？」): a flown craft stows its shield as a ship does, and stowed it is held to the controlled speed as a ship is — it was left alone (expected [14000,0,0]) */ctx.T.craft=true;assert.equal(go([3e5,0,0],[14000,0,0])[0],-14000,'a craft: braked to the controlled speed as a ship');ctx.T.craft=false;
 u.stowed=false;assert.equal(go([3e5,0,0],[14000,0,0])[0],-14000,'2026-12-22 #184 (expectation changed): its shield deployed, still cruising, it is held to the control');u.cruising=false;assert.deepEqual(go([3e5,0,0],[14000,0,0]),[14000,0,0],'under the holding force');
});

// Regression review 2026-12-09: the trial's cruise row showed the uncapped figure (1,088 km/s) while the governor held the ship at 100.
test('the trial\'s cruise row: under traffic control it shows the controlled speed of where the ship is',()=>{
 const vm=require('node:vm'),app=fs.readFileSync(path.join(root,'js/app.js'),'utf8'),fn=/function trialTopSpeed\(unit\)\{[\s\S]*?\n\}/.exec(app)[0]/* 2026-12-23 #184 fixture */+app.slice(app.indexOf('function trialCruiseHTML('),app.indexOf('function trialReset('));
 const u=unit(true),ctx=vm.createContext({C,R:{TF:{margin:.9}},trial:{V:[1e5,0,0],escorts:[],controlSpeed:1e5},tv:{len:v=>Math.hypot(...v)},escortSystemsUnit:()=>null,cruiseSpeedText:v=>Math.round(v/1000)+' km/s'});vm.runInContext(fn+';globalThis.row=trialCruiseHTML;globalThis.T=trial;',ctx);
 const held=ctx.row(u);assert.match(held,/data-trial-control/);assert.match(held,/巡航速度（管制速度）/);assert.match(held,/> 100 km\/s</);assert.match(held,/class="ok"/,'at the controlled speed');
 ctx.T.controlSpeed=null;const free=ctx.row(u);assert.doesNotMatch(free,/data-trial-control/);assert.match(free,/最も遠くへ行ける速度/);/* 2026-12-10 #102 (expectation changed): the figure is no longer a fixed band (2,1xx-2,2xx km/s for the old test ship at THRUST_SCALE 2); it is the fuel-best speed groupCruise gives the 12-10 ship with this way on (11,035 km/s at 1,100 G), and it stays over the controlled speed */const r0=C.groupCruise([Object.assign(Object.create(u),{velocity:[1e5,0,0]})],ctx.T);assert.ok(r0.speedMps>1e5);assert.ok(free.includes('> '+Math.round(r0.speedMps/1000)+' km/s<'),free)/* the fuel-best speed with the way it has. 2026-12-09 #97 D (expectation changed): the thrust is doubled, and the fuel-best speed with it (1,088 km/s from rest before, 2,178 km/s now; 2,203 with this way on) */;
 const en=fs.readFileSync(path.join(root,'js/lang-en.js'),'utf8');for(const k of ['"巡航速度（管制速度）"','"管制"'])assert.ok(en.includes(k),k);
});

// Physics review 2026-12-09 (FAIL, fixed): the design screen's cruise figures changed with the control, and the key the derived figures
// are stored under did not — figures stored before it (1,088 km/s, no `controlled`) could be read back.
test('the key of stored derived figures carries the traffic control\'s version',()=>{assert.ok(C.profileModelKey().includes('tc'+T.version+'.'),C.profileModelKey().slice(0,80));});

// Physics review 2026-12-09 (UNVERIFIED, measured): a formation crossing back into the zone. Measured with three of the test ship: out at
// 129.6 km/s (the frame keeps .9 of the lane's speed, its ships a little over it closing up), back in at 89.7 km/s, 88.3 km/s inside.
// The same run found that a formation at a dead stop, ordered about, never set out: the first step moved only the frame, no ship moved
// and none was off its station, and the system went to rest (peaceTick). A frame under way now keeps the system awake.
test('the strategic map: a formation ordered back from outside the zone sets out, keeps to the lane\'s speed and is under 100 km/s where each ship crosses in',()=>{
 const p=design().profile,own=()=>({design:'own',air:[],ground:[],troops:0}),w=still(R.createWorld)({region:'kuat',seed:13,sensors:false,designs:[{key:'own',name:'Own',p,info:{capital:false,sensor:1}},{key:'enemy',name:'Enemy',p:JSON.parse(JSON.stringify(p)),info:{capital:false,sensor:1}}],sides:[{faction:'rebel',ai:false},{faction:'empire',ai:false}],fleets:[[own(),own(),own()],[{design:'enemy',air:[],ground:[],troops:0}]]});
 const us=[...w.units.values()].filter(x=>x.side===0),u=us[0],g=[...w.groups.values()].find(x=>x.side===0),scene=R.systemScene(w,u.sys),p0=[...u.pos],dir=[Math.cos(u.yaw),0,Math.sin(u.yaw)],out=[p0[0]+dir[0]*3e7,p0[1],p0[2]+dir[2]*3e7];for(const x of us)x.hyperE=1e40;assert.equal(us.length,3);
 const leg=(goal,steps)=>{R.orderGroup(w,g.id,{type:'move',point:goal,stow:'stow'});const was=us.map(x=>C.inJumpExclusion(scene,x.pos)),cross=[];let top=0,inTop=0;
  for(let i=0;i<steps;i++){R.tick(w,.25);us.forEach((x,k)=>{const now=C.inJumpExclusion(scene,x.pos),v=C.len(x.velocity);top=Math.max(top,v);if(now&&!was[k])cross.push(v);if(now&&was[k])inTop=Math.max(inTop,v);was[k]=now;});if(i>50&&us.every(x=>C.len(x.velocity)<1)&&C.len(C.sub(u.pos,goal))<2e5)break;}return {top,cross,inTop};};
 const a=leg(out,4000);assert.ok(C.len(C.sub(u.pos,out))<2e5&&us.every(x=>C.len(x.velocity)<1),'the formation stops at the mark: '+C.len(C.sub(u.pos,out)));assert.ok(a.top<=T.laneSpeedMps*(1+1e-9)&&a.top>=T.laneSpeedMps*.85,`out: ${a.top}`);assert.ok(a.inTop<=T.controlledSpeedMps*(1+1e-9),`inside, outbound: ${a.inTop}`);assert.ok(us.every(x=>x.stowed));
 const b=leg(p0,8000);assert.ok(b.top>=T.laneSpeedMps*.85,`ordered about from a dead stop, it sets out: ${b.top}`);assert.ok(b.top<=T.laneSpeedMps*(1+1e-9));
 assert.equal(b.cross.length,3,'every ship crosses back in');assert.ok(Math.max(...b.cross)<=T.controlledSpeedMps+1000,`at the crossing: ${b.cross.map(Math.round)}`);assert.ok(Math.min(...b.cross)>=T.controlledSpeedMps*.8,'and not crawling');assert.ok(b.inTop<=T.controlledSpeedMps+1000,`inside, inbound: ${b.inTop}`);
 assert.ok(C.len(C.sub(u.pos,p0))<2e5&&us.every(x=>C.len(x.velocity)<1),'back at the start');
});

// Physics review 2026-12-09: the plan to the boundary went by the rated acceleration, the stop plan (C.arrivalSpeed) by what the ship can
// use now. Measured with one ship coming back into the zone: half its engines gone 106.8 km/s at the boundary, its heat governor held
// low (runK .3) 108.8 km/s. unitControl now gives the plan what the ship can use: 102.0 and 100.0 km/s (with half the engines the
// governor swings from step to step and the last steps before the boundary get less than was read; the bound is the control and 2.5 km/s).
test('the strategic map: a ship with half its engines, or held by its heat governor, is still down to the zone\'s speed at the boundary',()=>{
 const p=design().profile,eng=p.modules.map((m,i)=>m.k==='engine'?i:-1).filter(i=>i>=0);assert.ok(eng.length>=2);
 for(const [tag,prep,each,bound] of [['half the engines gone',u=>{u.mods=p.modules.map(()=>1);eng.filter((_,i)=>i%2).forEach(i=>{u.mods[i]=0;});},null,2500],['heat governor low',null,u=>{C.heatOf(u).runK=.3;},1000]]){
  const own={design:'own',air:[],ground:[],troops:0},w=still(R.createWorld)({region:'kuat',seed:13,sensors:false,designs:[{key:'own',name:'Own',p,info:{capital:false,sensor:1}},{key:'enemy',name:'Enemy',p:JSON.parse(JSON.stringify(p)),info:{capital:false,sensor:1}}],sides:[{faction:'rebel',ai:false},{faction:'empire',ai:false}],fleets:[[own],[{design:'enemy',air:[],ground:[],troops:0}]]});
  const u=[...w.units.values()].find(x=>x.side===0),scene=R.systemScene(w,u.sys),p0=[...u.pos],dir=[Math.cos(u.yaw),0,Math.sin(u.yaw)],out=[p0[0]+dir[0]*3e7,p0[1],p0[2]+dir[2]*3e7];u.hyperE=1e40;if(prep)prep(u);
  const leg=(goal,steps)=>{R.orderUnit(w,u.id,{type:'move',point:goal,stow:'stow'});let was=C.inJumpExclusion(scene,u.pos),cross=null,top=0,inTop=0;for(let i=0;i<steps;i++){if(each)each(u);R.tick(w,.25);const now=C.inJumpExclusion(scene,u.pos),v=C.len(u.velocity);top=Math.max(top,v);if(now&&!was)cross=v;if(now&&was)inTop=Math.max(inTop,v);was=now;if(i>50&&v<1&&C.len(C.sub(u.pos,goal))<2e5)break;}return {top,cross,inTop};};
  leg(out,6000);assert.ok(C.len(C.sub(u.pos,out))<2e5,tag+': out at the mark');const b=leg(p0,12000);
  assert.ok(b.top>=T.laneSpeedMps*.999,`${tag}: it ran at the lane's speed: ${b.top}`);assert.ok(b.cross!=null&&b.cross<=T.controlledSpeedMps+bound,`${tag}: at the crossing ${b.cross}`);assert.ok(b.inTop<=T.controlledSpeedMps+1/* measured 100,000.0003 m/s: the step after the crossing ends its braking */,`${tag}: inside ${b.inTop}`);assert.ok(C.len(C.sub(u.pos,p0))<2e5,tag+': back');
 }
});

// ---- stage B (2026-12-09): the hyperspace entry and the return (user spec §3; user 2026-12-09「復帰後は管制速度に、復帰後にそのまま戦闘に入る場合は
// 管制速度出たあと、シールドの強力な抵抗で一気に速度が下がる」) ----
const HALF_C=C.HYPERSPACE_BURST_SPEED_MPS;
function jumpWorld(n=1){
 const p=design().profile,own=()=>({design:'own',air:[],ground:[],troops:0}),info={capital:false,sensor:1,hyper:1},w=still(R.createWorld)({region:'kuat',seed:13,sensors:false,designs:[{key:'own',name:'Own',p,info},{key:'enemy',name:'Enemy',p:JSON.parse(JSON.stringify(p)),info}],sides:[{faction:'rebel',ai:false},{faction:'empire',ai:false}],fleets:[[...Array(n)].map(own),[own()].map(x=>({...x,design:'enemy'}))]});
 const g=[...w.groups.values()].find(x=>x.side===0),eg=[...w.groups.values()].find(x=>x.side===1),us=g.units.map(id=>w.units.get(id)),sys=g.sys,S=w.sector.systems,dest=S[sys].links.map(ei=>w.sector.edges[ei]).map(e=>e.a===sys?e.b:e.a)[0];
 return {w,g,eg,us,u:us[0],sys,dest,scene:R.systemScene(w,sys),foe:w.units.get(eg.units[0])};
}
const charge=us=>us.forEach(x=>{x.hyperE=C.hyperUnitNeedJ(x);});

test('B: no jump begins inside the zone; at the edge of the space one may; the low bar and the primary\'s side keep their own names',()=>{
 const s=planet(),ring=C.jumpExclusionRings(s,0)[0].radius;assert.equal(R.sceneJumpBarred(s,[0,0,0]),'jump-exclusion');assert.equal(R.sceneJumpBarred(s,[ring*.99,0,0]),'jump-exclusion');assert.equal(R.sceneJumpBarred(s,[ring*1.01,0,0]),null);
 assert.equal(R.sceneJumpBarred(s,[0,-2e5+7e4,0]),'low-altitude','70 km over the body: the older bar is told first');assert.equal(R.sceneJumpBarred({...s,noBody:true},[0,0,0]),null);
 assert.equal(R.sceneJumpBarred({...s,parentDir:[1,0,0]},[ring*2,0,0]),'primary-side');assert.equal(R.sceneJumpBarred({...s,parentDir:[1,0,0]},[-ring*.5,0,0]),'jump-exclusion');
 /* a large body: the whole space is inside the zone, and a jump may begin at its edge (★ ours) */
 const big=planet(6e7,{radius:1.1e8});assert.equal(C.inJumpExclusion(big,[1.09e8,0,0]),true,'the zone reaches beyond the space');assert.equal(R.sceneJumpBarred(big,[5e7,0,0]),'jump-exclusion');assert.equal(R.sceneJumpBarred(big,[1.1e8*R.HYPER_SPACE.edgeInset,0,0]),null,'at the edge');assert.equal(R.sceneJumpBarred(big,[1.1e8*.97,0,0]),'jump-exclusion');
});

test('B: the readiness tells the charge first, then the zone, then the heading',()=>{
 const u=unit(true);u.yaw=Math.PI/2;const q=o=>C.hyperspaceReadiness(u,[0,0,0],[1,0,0],{requireCharge:true,alignWithinRad:C.HYPERSPACE_ALIGN_RAD,...o});
 u.hyperE=0;assert.equal(q({jumpExclusion:true}).reason,'hyper-charging');u.hyperE=C.hyperUnitNeedJ(u);assert.equal(q({jumpExclusion:true}).reason,'jump-exclusion');assert.equal(q({jumpExclusion:true}).ready,false);assert.equal(q({}).reason,'aligning');
 u.yaw=0;assert.equal(q({jumpExclusion:true}).reason,'jump-exclusion','aligned and charged, still inside');assert.equal(q({}).ready,true);
});

// 2026-12-10 (user「満充填されたハイパードライブによる加速なので燃料は使用せず一気に加速する」): once charged, the ship no longer runs out of the
// zone on its engines (stage B did, stowed at full: 131 s, far over the controlled speed). It comes about where it is and the drive's burst
// takes it out of the zone; it enters hyperspace once outside (the burst's run, about 94,000 km, is far wider than this zone of 13,203 km).
test('B: a charged ship inside the zone comes about and its drive bursts it out of the zone, no run on its engines; it enters outside the zone',()=>{
 const {w,g,u,dest,scene}=jumpWorld();charge([u]);assert.equal(C.inJumpExclusion(scene,u.pos),true,'it starts inside');assert.equal(R.orderJump(w,g.id,dest).ok,true);g.spool.t=g.spool.need;
 let topIn=0,burstIn=false,t=0,moved=0,lastIn=null;const p0=u.pos.slice();
 for(let i=0;i<4000&&g.sys!=null;i++){const was=C.inJumpExclusion(scene,u.pos),liftedBefore=!!g.spool?.lifted;R.tick(w,.25);t+=.25;if(g.sys==null){lastIn=was;break;}const inside=C.inJumpExclusion(scene,u.pos);
  if(liftedBefore&&g.spool?.lifted)assert.notEqual(g.spool.readiness?.reason,'jump-exclusion','charged, the zone does not hold it');
  if(inside&&!u.hyperBurst){topIn=Math.max(topIn,C.len(u.velocity));moved=Math.max(moved,C.len(C.sub(u.pos,p0)));}if(inside&&u.hyperBurst&&u.hyperBurst.t<=.25+1e-9)burstIn=true;}
 assert.equal(g.sys,null,'it went');assert.ok(topIn<=T.controlledSpeedMps+1,'no run over the controlled speed in the zone: '+topIn);assert.ok(moved<1,'it comes about where it is (the turn takes its engines, as any turn does): moved '+moved+' m');
 assert.equal(burstIn,true,'the burst began inside the zone');near(C.len(u.hyperEntryVelocity),HALF_C,1e-9,'0.5c at the entry');assert.ok(t<200,'measured 117 s from the order (the turn): '+t);
});
test('B: a burst that ends inside the zone enters only once out of it, running on at its speed',()=>{
 const {w,g,u,dest,scene}=jumpWorld();charge([u]);assert.equal(R.orderJump(w,g.id,dest).ok,true);g.spool.t=g.spool.need;
 for(let i=0;i<4000&&!u.hyperBurst&&g.sys!=null;i++)R.tick(w,.25);assert.ok(u.hyperBurst,'the burst began');
 // the burst's end, put back inside the zone near its centre, heading out along its vector
 u.hyperBurst.t=u.hyperBurst.duration;u.velocity=u.hyperBurst.direction.map(x=>x*HALF_C);u.pos=[scene.center[0]+u.hyperBurst.direction[0]*1e6,0,scene.center[2]+u.hyperBurst.direction[2]*1e6];assert.equal(C.inJumpExclusion(scene,u.pos),true);
 const p0=u.pos.slice();R.tick(w,.01);assert.notEqual(g.sys,null,'not entered inside the zone');assert.ok(u.hyperBurst,'the burst stays while it runs on');near(C.len(C.sub(u.pos,p0)),HALF_C*.01,1e-6,'it ran on at 0.5c');assert.equal(C.shieldStowed(u),true,'its shield is off');
 for(let i=0;i<200&&g.sys!=null;i++)R.tick(w,.01);assert.equal(g.sys,null,'out of the zone it entered');
});
// (physics and regression reviews 2026-12-10) the first form marked the coast with u.hyperCoast, which no abort cleared: a ship whose burst was
// cut while it ran on kept its shield off for good. The coast is the burst still held (hyperBurst); every abort deletes it.
test('B: a burst cut while it runs on in the zone gives the shield back',()=>{
 const {w,g,u,dest,scene}=jumpWorld();charge([u]);assert.equal(R.orderJump(w,g.id,dest).ok,true);g.spool.t=g.spool.need;
 for(let i=0;i<4000&&!u.hyperBurst&&g.sys!=null;i++)R.tick(w,.25);assert.ok(u.hyperBurst,'the burst began');
 u.hyperBurst.t=u.hyperBurst.duration;u.velocity=u.hyperBurst.direction.map(x=>x*HALF_C);u.pos=[scene.center[0]+u.hyperBurst.direction[0]*1e6,0,scene.center[2]+u.hyperBurst.direction[2]*1e6];
 R.tick(w,.01);assert.equal(C.shieldStowed(u),true,'off while it runs on');
 R.abortGroupHyperspaceBurst(w,g);g.spool=null;u.jump=null;/* cut (as a power loss does) and the jump given up */R.orderUnit(w,u.id,{type:'hold',stow:'deploy'});for(let i=0;i<8;i++)R.tick(w,.25);
 assert.equal(u.hyperBurst,undefined,'the burst is gone');assert.equal(C.shieldStowed(u),false,'deployed again as ordered');
});
test('B: while it charges inside the zone it is held to the controlled speed; out of the zone it waits for the charge',()=>{
 const {w,g,u,dest,scene}=jumpWorld();assert.equal(R.orderJump(w,g.id,dest).ok,true);let top=0,outAt=null;
 for(let i=0;i<1200&&g.sys!=null&&!g.spool.lifted;i++){if(outAt==null)u.hyperE=Math.min(u.hyperE||0,.5*C.hyperUnitNeedJ(u))/* 2026-12-30 (test changed; docs/hyper-charge-weight-2026-12-30.md): the test ship now charges in 58 s (was 1,378 s), so the drive is held at half a charge */;R.tick(w,.25);if(C.inJumpExclusion(scene,u.pos))top=Math.max(top,C.len(u.velocity));else if(outAt==null)outAt=i;assert.notEqual(g.spool.readiness.reason,'jump-exclusion','not told as leaving before it is charged');}
 assert.ok(top>T.controlledSpeedMps*.9&&top<=T.controlledSpeedMps+1,'it made for the outside at the controlled speed: '+top);assert.ok(outAt!=null,'it left the zone while charging');
});

// 2026-12-10 #97 f (user「ハイパードライブを起動した時にシールドを切る」, physics review): with no run on the engines (answer e) a ship on
// automatic no longer stows once the control is lifted; beside an enemy it keeps its shield while it comes about, and the shield goes off
// as the drive's burst begins — for a ship on automatic and for one ordered to keep it deployed alike.
/* 2026-12-17 R24 turret swap (user「R まで」: guns engage out to the R24 half-energy distance R, the test ship's 200GT quad 1,882 km): old the foe 200 km off was detected and hit nothing in the scene's time; now 200 km is inside R and the ships are hit, so the foe stands beyond the largest R of the test ship's guns, still in the system and detected */
const FOE_OFF=2.5e6;
test('B: with an enemy in the system a ship keeps its shield deployed once the control is lifted (automatic or ordered); it goes off with the burst',()=>{
 for(const mode of ['auto','deploy']){const {w,g,eg,u,foe,dest,sys}=jumpWorld();foe.sys=sys;eg.sys=sys;/* 2026-12-10 #102 (expectation changed): the foe was 40 km off; the 12-10 test Dreadnought's guns put the other ship's power out within the first quarter second there (21 parts hit, 電源喪失), which the old test ship's did not, and a ship out of action takes no part in the jump. At 200 km it is still detected and the ship deploys, and nothing is hit in the scene's time */foe.pos=[u.pos[0]+FOE_OFF,0,u.pos[2]];foe.velocity=[0,0,0];R.orderUnit(w,u.id,{type:'hold',stow:mode});
  for(let i=0;i<8;i++)R.tick(w,.25);assert.equal(C.shieldStowed(u),false,mode+': an enemy beside it: deployed');charge([u]);assert.equal(R.orderJump(w,g.id,dest).ok,true);g.spool.t=g.spool.need;for(let i=0;i<8&&g.sys!=null;i++)R.tick(w,.25);
  assert.equal(g.spool?.lifted,true,mode);assert.equal(C.shieldStowed(u),false,mode+': lifted, still deployed');
  for(let i=0;i<2000&&g.sys!=null&&!u.hyperBurst;i++)R.tick(w,.25);assert.ok(u.hyperBurst,mode+': its burst began');assert.equal(C.shieldStowed(u),true,mode+': off from the burst');}
});

// Regression review 2026-12-09 (stage B): (1) spool.lifted stayed once set — a drive that lost its charge (a burst cut and held, the power gone)
// left the ship running stowed at full engines with nothing to wait for; it is now each tick's judgment. (2) a ship ordered to keep its
// shield deployed, once the control was lifted, only held the way it had (it did not make for the outside); it now goes at its deployed top speed.
test('B: the control comes back when a drive is no longer charged, and is lifted again when it is',()=>{
 const {w,g,u,dest,scene}=jumpWorld();charge([u]);assert.equal(R.orderJump(w,g.id,dest).ok,true);g.spool.t=g.spool.need;R.tick(w,.25);assert.equal(g.spool.lifted,true);assert.equal(C.inJumpExclusion(scene,u.pos),true);
 for(let i=0;i<40;i++){u.hyperE=C.hyperUnitNeedJ(u)*.5;R.tick(w,.25);assert.equal(g.spool.lifted,undefined,'not lifted while the drive is short');assert.equal(g.spool.readiness.reason,'hyper-charging');assert.equal(u.hyperBurst,undefined,'no burst');assert.ok(C.len(u.velocity)<=T.controlledSpeedMps+1,'under the control');}
 charge([u]);R.tick(w,.25);assert.equal(g.spool.lifted,true,'charged again: lifted again');
});// 2026-12-10 (user「ハイパードライブを起動した時にシールドを切る」): a ship ordered to keep its shield deployed keeps it while it charges and
// comes about; the shield goes off as the drive's burst begins (stage B sent it out at its deployed top speed: about 7 h out of this zone).
test('B: a ship ordered to keep its shield deployed keeps it until its drive starts; the shield is off from the burst on and it leaves',()=>{
 const {w,g,u,dest}=jumpWorld();R.orderUnit(w,u.id,{type:'hold',stow:'deploy'});for(let i=0;i<4;i++)R.tick(w,.25);assert.equal(C.shieldStowed(u),false);charge([u]);assert.equal(R.orderJump(w,g.id,dest).ok,true);g.spool.t=g.spool.need;
 let before=null,during=null;for(let i=0;i<4000&&g.sys!=null;i++){R.tick(w,.25);if(g.sys==null)break;if(!u.hyperBurst&&g.spool?.lifted)before=C.shieldStowed(u);if(u.hyperBurst&&during==null)during=C.shieldStowed(u);}
 assert.equal(before,false,'deployed while it comes about');assert.equal(during,true,'off once the burst began');assert.equal(g.sys,null,'it went');
});
/* 2026-12-18 #132 (user 2026-12-16「航空機も従う」): was 'craft are not held by the zone (★ ours)' — jumpBarred gave a craft null inside the zone;
   now the zone holds a craft as it holds a ship. */
test('B: craft are held by the zone as ships are',()=>{
 const {w,u}=jumpWorld();assert.equal(R.jumpBarred(w,u),'jump-exclusion');const craft={...u,p:{...u.p,cls:{...(u.p.cls||{}),craft:true}}};assert.equal(C.craftUnit(craft),true);assert.equal(R.jumpBarred(w,craft),'jump-exclusion');
});

// 2026-12-18 #132 (physics review): a group of craft units (their own hyperdrive, J12-c-0) is held by the zone as ships are — its burst
// ended inside the zone runs on at 0.5c and enters only once out of it. Main let a craft group enter where its burst ended.
test('B: a group of craft units whose burst ends inside the zone enters only once out of it, as ships do',()=>{
 const {w,g,u,dest,scene}=jumpWorld();u.p={...u.p,cls:{...(u.p.cls||{}),craft:true}};assert.equal(C.craftUnit(u),true);charge([u]);assert.equal(R.jumpBarred(w,u),'jump-exclusion');assert.equal(R.orderJump(w,g.id,dest).ok,true);g.spool.t=g.spool.need;
 for(let i=0;i<4000&&!u.hyperBurst&&g.sys!=null;i++)R.tick(w,.25);assert.ok(u.hyperBurst,'the burst began');
 u.hyperBurst.t=u.hyperBurst.duration;u.velocity=u.hyperBurst.direction.map(x=>x*HALF_C);u.pos=[scene.center[0]+u.hyperBurst.direction[0]*1e6,0,scene.center[2]+u.hyperBurst.direction[2]*1e6];assert.equal(R.sceneInZone(scene,u.pos),true);
 const p0=u.pos.slice();R.tick(w,.01);assert.notEqual(g.sys,null,'not entered inside the zone');near(C.len(C.sub(u.pos,p0)),HALF_C*.01,1e-6,'it ran on at 0.5c');
 let last=null;for(let i=0;i<200&&g.sys!=null;i++){last=u.pos.slice();R.tick(w,.01);}assert.equal(g.sys,null,'out of the zone it entered');assert.equal(R.sceneInZone(scene,last),false,'where it entered is out of the zone');
});
test('B: out of hyperspace it has the controlled speed of the place; with no enemy there it comes out short of its stop by its stowed braking way and comes to rest without running past',()=>{
 const {w,g,us,u,dest}=jumpWorld(3);charge(us);assert.equal(R.orderJump(w,g.id,dest).ok,true);g.spool.t=g.spool.need;for(let i=0;i<4000&&g.sys!=null;i++)R.tick(w,.25);assert.equal(g.sys,null);let k=0;while(g.sys==null&&k++<1e5)R.tick(w,2);assert.equal(g.sys,dest);
 const sc=R.systemScene(w,dest),fw=[Math.cos(u.yaw),0,Math.sin(u.yaw)],r0=Math.hypot(u.pos[0],u.pos[2]);
 for(const x of us){near(C.len(x.velocity),T.controlledSpeedMps,1e-9,'100 km/s: inside the zone');assert.ok(C.dot(C.norm(x.velocity),fw)>1-1e-9,'heading in');assert.equal(C.inJumpExclusion(sc,x.pos),true);}
 const a=Math.min(...us.map(x=>C.stowedUsableAccel(x,C.propulsionMotion(x).acc0))),back=T.controlledSpeedMps**2/(2*a*.3);assert.ok(Math.abs(r0-(R.RULES.arrive+back))<2e4,`it came out ${Math.round(r0/1e3)} km out: the usual stop (70 km) and the braking way ${Math.round(back/1e3)} km`);
 let past=false,rest=null;for(let i=0;i<800;i++){R.tick(w,.25);for(const x of us)if(!x.warp&&C.dot(x.pos,fw)>2e4)past=true;if(i>40&&us.every(x=>!x.warp&&C.len(x.velocity)<1)){rest=(i+1)*.25;break;}}
 assert.ok(rest!=null&&rest<60,'at rest (measured 24 s): '+rest);assert.equal(past,false,'no ship ran past the middle');for(const x of us)assert.ok(Math.hypot(x.pos[0],x.pos[2])<5e4,'near where the group was to stop: '+Math.hypot(x.pos[0],x.pos[2]));
});

test('B: with an enemy there it comes out at the controlled speed, deployed, and the shield\'s resistance alone takes its way off — short of its stop by (v - top) / k',()=>{
 const {w,g,eg,u,foe,dest}=jumpWorld();charge([u]);assert.equal(R.orderJump(w,g.id,dest).ok,true);g.spool.t=g.spool.need;for(let i=0;i<4000&&g.sys!=null;i++)R.tick(w,.25);assert.equal(g.sys,null);
 foe.sys=dest;eg.sys=dest;foe.pos=[0,0,0];foe.velocity=[0,0,0];let k=0;while(g.sys==null&&k++<1e5)R.tick(w,2);assert.equal(g.sys,dest);
 const rate=C.motionResistanceRate(C.motionMassKg(u.p)),top=u.p.maxSpeed,drag=(T.controlledSpeedMps-top)/rate,r0=Math.hypot(u.pos[0],u.pos[2]);near(C.len(u.velocity),T.controlledSpeedMps,1e-9);
 const back=drag/* 2026-12-10 #102 (physics review): an automatic ship coming out where an enemy is reckons its way by the resistance alone again (the longer of that and its stowed braking way left the 12-10 ship 1,530 km short) */;
 assert.ok(Math.abs(r0-(R.RULES.arrive+back))<2e4,`it came out ${Math.round(r0/1e3)} km out: 70 km and ${Math.round(back/1e3)} km`);
 let t=0,v10=null;while(u.warp&&t<5){R.tick(w,.25);t+=.25;}const t0=t;for(let i=0;i<40;i++){R.tick(w,.25);assert.equal(C.shieldStowed(u),false,'deployed');}v10=C.len(u.velocity);
 const free=top+(T.controlledSpeedMps-top)*Math.exp(-rate*10)/* 2026-12-10 #102 (expectation changed): the resistance k(v - top) takes the speed down to the top speed, not to 0; with the rate 3x it is there within 10 s (1e5·e^(-10k) is 1 m/s, under the ship's top of 19 m/s), so the floor is counted */;assert.ok(v10<=free*1.02/* 2026-12-10 #102 (expectation changed): no lower bound — coming out by the resistance's way (30 km) the ship is at its stop and at rest within the 10 s (measured 0 m/s); it was .7 of the decay */,`after 10 s ${Math.round(v10)} m/s: the resistance's own decay gives ${Math.round(free)} (its engines brake as well)`);
 for(let i=0;i<400&&C.len(u.velocity)>top*1.05;i++)R.tick(w,.25);assert.ok(C.len(u.velocity)<=top*1.05,'down to its top speed');assert.ok(Math.hypot(u.pos[0],u.pos[2])<R.RULES.arrive+1.5e5,'about where it was to stop: '+Math.round(Math.hypot(u.pos[0],u.pos[2])/1e3)+' km');
});

// 2026-12-10 #102 (physics review, second round): an enemy in the system that the side has not found does not make an automatic ship come
// out by the resistance's way — it stays stowed and would brake on its engines. Measured before the fix: out 159 km from the centre, at rest
// 487 km beyond it (557 km past its stop); after: out 1,619 km, at rest 2 km from the centre, with the enemy 39,400 km off and not detected.
test('B: with an enemy there that its side has not found, an automatic ship comes out by its stowed braking way and stops at its stop',()=>{
 for(const told of [false,true]){/* 2026-12-30: told by the people of its own world that he is there, it has its shields up, too, but only once it has braked (docs/recon-first-2026-12-30.md) */
 const p=design().profile,own=()=>({design:'own',air:[],ground:[],troops:0}),info={capital:false,sensor:1,hyper:1},w=still(R.createWorld)({region:'kuat',seed:13,sensors:true,designs:[{key:'own',name:'Own',p,info},{key:'enemy',name:'Enemy',p:JSON.parse(JSON.stringify(p)),info}],sides:[{faction:'rebel',ai:false},{faction:'empire',ai:false}],fleets:[[own()],[{...own(),design:'enemy'}]]});
 const g=[...w.groups.values()].find(x=>x.side===0),eg=[...w.groups.values()].find(x=>x.side===1),u=w.units.get(g.units[0]),foe=w.units.get(eg.units[0]),S=w.sector.systems,dest=S[g.sys].links.map(ei=>w.sector.edges[ei]).map(e=>e.a===g.sys?e.b:e.a)[0];
 charge([u]);assert.equal(R.orderJump(w,g.id,dest).ok,true);g.spool.t=g.spool.need;for(let i=0;i<4000&&g.sys!=null;i++)R.tick(w,.25);assert.equal(g.sys,null);
 foe.sys=dest;eg.sys=dest;foe.pos=[0,0,-4e7];foe.velocity=[0,0,0];let k=0;while(g.sys==null&&k++<1e5){if(!told)w.sides[0].contacts.clear();R.tick(w,2);}if(told)assert.ok(w.sides[0].contacts.size);assert.equal(g.sys,dest);
 const fw=[Math.cos(u.yaw),0,Math.sin(u.yaw)],r0=Math.hypot(u.pos[0],u.pos[2]),a=C.stowedUsableAccel(u,C.propulsionMotion(u).acc0),back=T.controlledSpeedMps**2/(2*a*.3);
 assert.ok(Math.abs(r0-(R.RULES.arrive+back))<2e4,`it came out ${Math.round(r0/1e3)} km out: 70 km and its braking way ${Math.round(back/1e3)} km`);
 let rest=null,past=false,up=null;for(let i=0;i<(told?2400:800);i++){if(!told)w.sides[0].contacts.clear();const v=C.len(u.velocity);R.tick(w,.25);if(!C.shieldStowed(u)&&up==null)up=v;if(!told)assert.equal(C.shieldStowed(u),true,'not found: it stays stowed');if(!u.warp&&C.dot(u.pos,fw)>2e4)past=true;if(i>40&&!u.warp&&C.len(u.velocity)<1){rest=(i+1)*.25;break;}}
 assert.ok(rest!=null,'at rest');assert.equal(past,false,'not past the middle');assert.ok(Math.hypot(u.pos[0],u.pos[2])<5e4,'near where it was to stop: '+Math.round(Math.hypot(u.pos[0],u.pos[2])));assert.ok(C.len(C.sub(u.pos,foe.pos))>3e7,'the enemy is far off');if(told)assert.ok(up!=null&&up<=u.p.maxSpeed*1.01,'told: the shields go up once it has braked');}
});

// Physics review 2026-12-09 (stage B): the emergence is moved out from the stop by the way the ship then runs in; the convoys in the way
// were judged from the emergence, so an unknown convoy between the stop and the emergence was not met in hyperspace — the ship ran into
// it in normal space (at 300 km beyond the stop, still some 30 km/s by the resistance alone). They are judged from the stop again.
test('B: an unknown convoy between the stop and the new emergence still stops the ship there in an emergency (at rest, heat 85%)',()=>{
 const p=design().profile,info={capital:false,sensor:1,hyper:1},own=k=>({design:k,air:[],ground:[],troops:0}),w=still(R.createWorld)({region:'kuat',seed:13,sensors:true,designs:[{key:'own',name:'Own',p,info},{key:'enemy',name:'Enemy',p:JSON.parse(JSON.stringify(p)),info}],sides:[{faction:'rebel',ai:false},{faction:'empire',ai:false}],fleets:[[own('own')],[own('enemy')]]});
 const g=[...w.groups.values()].find(x=>x.side===0),h=[...w.groups.values()].find(x=>x.side===1),u=w.units.get(g.units[0]),e=w.units.get(h.units[0]),home=g.sys,S=w.sector.systems,other=S[home].links.map(i=>w.sector.edges[i]).map(q=>q.a===home?q.b:q.a)[0];
 const a=S[other].pos,b=S[home].pos,dir=C.norm([a[0]-b[0],0,a[1]-b[1]]),at=R.RULES.arrive+3e5;
 const put=(g,u,sys,pos)=>{g.sys=sys;g.transit=null;g.inbound=null;g.order={type:'hold'};Object.assign(u,{sys,pos,velocity:[0,0,0],warp:null,jump:null});};put(g,u,other,[0,0,0]);put(h,e,home,[dir[0]*at,0,dir[2]*at]);
 g.transit={to:home,from:other,path:[other,home]};R.arriveGroup(w,g);const t=u.pos[0]*dir[0]+u.pos[2]*dir[2],heat=C.heatOf(u);
 {const off=t-at-(u.p.len+e.p.len)/2;assert.ok(off>-e.p.len/2&&off<R.HYPER_SPACE.shortOf,'short of the convoy, 300 km beyond its stop: '+t);}/* 2026-12-31 (expectation changed; user「小型艦の方が停止力が小さいのでギリギリ大型艦がぶつからない調整をして」, docs/jump-blocked-2026-12-30.md): from there it runs on by its holding force: less than 3 km off his hull, not at it *//* 2026-12-30 (expectation changed; user「…このように停止してシールドも消失した状態になるように」, docs/jump-blocked-2026-12-30.md): it halts short of him by both half lengths and 3 km, its shield gone; was among him at 150 m/s */assert.equal(u.emergencyStop,w.time);assert.equal(C.len(u.velocity),0,'at rest');assert.ok(Math.abs(heat.qJ/heat.capacityJ-R.HYPER_SPACE.heat)<1e-9);assert.equal(g.arriveVel,undefined,'no arrival way for the frame');
});

// Physics review 2026-12-09 (stage B): a moon's scene (the primary on one side: parentDir). Inside the zone, in the half away from the
// primary, with the jump vector towards the primary, the stop for that half overrode the run and the ship lay in the zone for ever
// (measured before the fix: at rest after 600 s). It now leaves the zone across the primary's direction, stops, turns and goes.
test('B: in a moon\'s scene a ship inside the zone whose jump vector points towards the primary leaves the zone and jumps',()=>{
 const p=design().profile,info={capital:false,sensor:1,hyper:1},own=k=>({design:k,air:[],ground:[],troops:0}),w=still(R.createWorld)({region:'yavin',seed:13,sensors:false,designs:[{key:'own',name:'Own',p,info},{key:'enemy',name:'Enemy',p:JSON.parse(JSON.stringify(p)),info}],sides:[{faction:'rebel',ai:false},{faction:'empire',ai:false}],fleets:[[own('own')],[own('enemy')]]});
 const g=[...w.groups.values()].find(x=>x.side===0),u=w.units.get(g.units[0]),S=w.sector.systems,sys=S.findIndex((q,i)=>R.systemScene(w,i).parentDir);assert.ok(sys>=0,'a scene with a primary');const sc=R.systemScene(w,sys),pd=sc.parentDir;
 const L=S[sys].links.map(ei=>w.sector.edges[ei]).map(e=>e.a===sys?e.b:e.a).map(d=>{const v=C.norm([S[d].pos[0]-S[sys].pos[0],0,S[d].pos[1]-S[sys].pos[1]]);return {d,c:v[0]*pd[0]+v[2]*pd[2]};}).sort((a,b)=>b.c-a.c)[0];assert.ok(L.c>.3,'a way out towards the primary: '+L.c);
 g.sys=sys;g.tf=null;g.holdPos=null;Object.assign(u,{sys,pos:[sc.center[0]-pd[0]*7e4,0,sc.center[2]-pd[2]*7e4],velocity:[0,0,0],yaw:Math.atan2(-pd[2],-pd[0])});assert.equal(C.inJumpExclusion(sc,u.pos),true);
 charge([u]);assert.equal(R.orderJump(w,g.id,L.d).ok,true);g.spool.t=g.spool.need;let t=0,burstIn=false,primary=false;
 for(let i=0;i<2400&&g.sys!=null;i++){R.tick(w,.25);t+=.25;if(g.sys!=null){const rel=(u.pos[0]-sc.center[0])*pd[0]+(u.pos[2]-sc.center[2])*pd[2];if(rel>0&&!u.hyperBurst)primary=true;if(u.hyperBurst?.t===0&&C.inJumpExclusion(sc,u.pos))burstIn=true;}}
 assert.equal(g.sys,null,'it went (measured 189 s): '+t);assert.equal(primary,false,'it did not run into the primary\'s half before its burst');/* 2026-12-10: the burst may begin inside the zone (the drive takes it out) */
});
// Physics review 2026-12-09 (stage B): the way a ship loses its arrival speed is judged by the state it will be in, ship by ship.
// 2026-12-22 #184 (expectation changed; user「最高速度はシールド展開有り無しに関わらず」, answer「巡航中は切る」): a ship ordered to keep its shield deployed came out by the resistance's way even with no enemy there. The
// resistance is the holding force's now, off with no enemy about whatever the shield's order: it comes out short of its stop by its braking way, as an automatic ship does, and comes to rest at it. (Where an
// enemy is, the force is on: the two tests above.)
test('B: a ship ordered to keep its shield deployed, no enemy there, comes out by its braking way as any other and comes to rest at its stop',()=>{
 const {w,g,u,dest}=jumpWorld();R.orderUnit(w,u.id,{stow:'deploy'}/* in its formation, as the ship of the test above: a ship ordered to hold by itself brakes at once with all it has */);charge([u]);assert.equal(R.orderJump(w,g.id,dest).ok,true);g.spool.t=g.spool.need;
 for(let i=0;i<4000&&g.sys!=null;i++)R.tick(w,.25);assert.equal(g.sys,null);let k=0;while(g.sys==null&&k++<1e5)R.tick(w,2);assert.equal(g.sys,dest);
 const a=C.stowedUsableAccel(u,C.propulsionMotion(u).acc0),back=T.controlledSpeedMps**2/(2*a*.3),r0=Math.hypot(u.pos[0],u.pos[2]);assert.equal(C.shieldStowed(u),false,'its shield stays up');assert.equal(C.cruising(u),true,'and the holding force is off');near(C.len(u.velocity),T.controlledSpeedMps,1e-9);
 assert.ok(Math.abs(r0-(R.RULES.arrive+back))<2e4,`it came out ${Math.round(r0/1e3)} km out: 70 km and ${Math.round(back/1e3)} km`);
 let rest=false;for(let i=0;i<800&&!rest;i++){R.tick(w,.25);rest=i>40&&!u.warp&&C.len(u.velocity)<1;}assert.equal(rest,true,'it comes to rest');assert.ok(Math.hypot(u.pos[0],u.pos[2])<5e4,'near where it was to stop: '+Math.round(Math.hypot(u.pos[0],u.pos[2])/1e3));
});

// Physics review 2026-12-09 (stage B, second round): a ship that cannot brake at all (its heat governor shut, no thrust): the way to brake
// was reckoned infinite even at speed 0, and the group came out at rest at the edge of the space (49,000 km out). At rest, at its stop.
test('B: a group with a ship that has no thrust to brake with comes out at rest at its stop, as before the change',()=>{
 const {w,g,u,dest}=jumpWorld();charge([u]);assert.equal(R.orderJump(w,g.id,dest).ok,true);g.spool.t=g.spool.need;for(let i=0;i<4000&&g.sys!=null;i++)R.tick(w,.25);assert.equal(g.sys,null);
 let k=0;while(g.sys==null&&k++<1e5){u._thrGov=0;R.tick(w,2);}assert.equal(g.sys,dest);const r0=Math.hypot(u.pos[0],u.pos[2]);
 assert.ok(C.len(u.velocity)<1e-6,'at rest: '+C.len(u.velocity));assert.ok(Math.abs(r0-R.RULES.arrive)<2e4,'at its usual stop, 70 km: '+Math.round(r0/1e3)+' km');assert.equal(g.arriveVel,undefined);
});
// Regression found by the main session 2026-12-09 (probe withdraw.cjs): deployed ships inside the zone were made to run at their deployed top
// speed while charging; their engines took the reactors' spare and the drive never charged — a group beside an enemy stood at 0% after
// 1,500 s (on main it had gone in 244 s). While it charges a deployed ship holds the way it has (v27).
test('B: beside an enemy (deployed) the drives still charge inside the zone, as before the change; charged, the ships stow and run',()=>{
 const {w,g,eg,us,foe,dest,sys}=jumpWorld(2);foe.sys=sys;eg.sys=sys;/* 2026-12-10 #102 (expectation changed): the foe was 40 km off; the 12-10 test Dreadnought's guns put the other ship's power out within the first quarter second there (21 parts hit, 電源喪失), which the old test ship's did not, and a ship out of action takes no part in the jump. At 200 km it is still detected and the ship deploys, and nothing is hit in the scene's time */foe.pos=[us[0].pos[0]+FOE_OFF,0,us[0].pos[2]];foe.velocity=[0,0,0];for(let i=0;i<40;i++)R.tick(w,.25);us.forEach(x=>assert.equal(C.shieldStowed(x),false,'deployed in the battle'));
 assert.equal(R.orderJump(w,g.id,dest).ok,true);let t=0;for(let i=0;i<8000&&!g.spool?.lifted&&g.sys!=null;i++){R.tick(w,.25);t+=.25;us.forEach(x=>assert.ok(C.len(x.velocity)<=x.p.maxSpeed*1.01));}
 assert.equal(g.spool?.lifted,true,'charged and lifted (measured 1,409.5 s with the 12-10 ship; 244.5 s with the old one): '+t+' s, charge '+us.map(x=>C.hyperCharged(x).toFixed(2)));assert.ok(t<1600,String(t))/* 2026-12-10 #102 (expectation changed): the 12-10 test Dreadnought charges its drive more slowly from its spare power than the old test ship (measured 1,409.5 s for the pair here, the lead ship full at about 1,000 s; 914 s with no enemy, the ships at rest); was < 300 s (244.5 s). What is tested is unchanged: it charges, it is not stood at 0% */;for(let i=0;i<8;i++)R.tick(w,.25);us.forEach(x=>assert.equal(C.shieldStowed(x),true,'stowed for the run'));
});

// 2026-12-10 (found with #103): two ships charging their drives side by side, deployed beside an enemy, turned in place to the jump
// heading; hullAvoid parted them vertically and the charging steering put that speed back along the bow each tick, so one ran off at a
// steady 7.7 m/s (14.6 with #103's turn), 388 m → 7.1 km from its lead over 900 s. Only the horizontal way is held now.
test('B: ships charging side by side under a hold order stay together (the vertical parting is not turned into way)',()=>{
 const {w,g,eg,us,foe,dest,sys}=jumpWorld(2);foe.sys=sys;eg.sys=sys;foe.pos=[us[0].pos[0]+FOE_OFF,0,us[0].pos[2]];foe.velocity=[0,0,0];for(let i=0;i<40;i++)R.tick(w,.25);
 R.orderGroup(w,g.id,{type:'hold'});const d0=C.len(C.sub(us[1].pos,us[0].pos));assert.equal(R.orderJump(w,g.id,dest).ok,true);let top=0;
 for(let i=0;i<2400&&!g.spool?.lifted;i++){R.tick(w,.25);if(i>400)for(const x of us)top=Math.max(top,Math.hypot(x.velocity[0],x.velocity[2]));}
 const d=C.len(C.sub(us[1].pos,us[0].pos));assert.ok(d<d0+1500,`together: ${Math.round(d0)} m → ${Math.round(d)} m`);assert.ok(top<1,'no way held: '+top);
});

// Opus review 2026-12-09 (stage B): (1) after a cancel the formation's frame stood where the ships had set out from and they went back
// there; (2) outside the zone a ship not lifted kept the hundreds of km/s it had (the control came back inside the zone only).
test('B: a jump cancelled after the ships have run on: they stop about where they are, not back where they set out',()=>{
 const {w,g,u,dest}=jumpWorld();const p0=[...u.pos];assert.equal(R.orderJump(w,g.id,dest).ok,true);for(let i=0;i<400;i++){u.hyperE=Math.min(u.hyperE||0,.5*C.hyperUnitNeedJ(u))/* 2026-12-30 (test changed; docs/hyper-charge-weight-2026-12-30.md): the test ship now charges in 58 s (was 1,378 s), so the drive is held at half a charge */;R.tick(w,.25);}const run=C.len(C.sub(u.pos,p0));assert.ok(run>2e6,'it has run on at the controlled speed: '+Math.round(run/1e3)+' km');
 assert.equal(R.cancelJump(w,g.id),true);const pc=[...u.pos];for(let i=0;i<240;i++)R.tick(w,.25);/* 60 s: the test ship has fuel for some 300 s of full reactor output, and a charging drive takes it all */assert.ok(C.len(u.velocity)<1,'at rest: '+C.len(u.velocity));
 assert.ok(C.len(C.sub(u.pos,p0))>run*.9,'not back at the start: '+Math.round(C.len(C.sub(u.pos,p0))/1e3)+' km from it');assert.ok(C.len(C.sub(u.pos,pc))<2e6,'within its braking way of where it was cancelled: '+Math.round(C.len(C.sub(u.pos,pc))/1e3)+' km');
});
test('B: outside the zone a ship that is not lifted is under the control too: over it, it brakes',()=>{
 const {w,g,u,dest,scene}=jumpWorld();const S=w.sector.systems,v=C.norm([S[dest].pos[0]-S[g.sys].pos[0],0,S[dest].pos[1]-S[g.sys].pos[1]]);u.pos=[v[0]*2e7,0,v[2]*2e7];u.yaw=Math.atan2(v[2],v[0]);g.tf=null;
 R.orderUnit(w,u.id,{type:'hold',stow:'stow'});for(let i=0;i<4;i++)R.tick(w,.25);assert.equal(C.shieldStowed(u),true);assert.equal(C.inJumpExclusion(scene,u.pos),false);u.velocity=[v[0]*4e5,0,v[2]*4e5];u.hyperE=0;assert.equal(R.orderJump(w,g.id,dest).ok,true);
 for(let i=0;i<240&&!g.spool?.lifted;i++)R.tick(w,.25);assert.notEqual(g.spool?.lifted,true,'still charging');const sp=C.len(u.velocity);assert.ok(sp<=T.laneSpeedMps*1.03,'down to the control outside the zone (140 km/s) from 400 km/s: '+sp);
});

test('B: the screens name the reason, and the trial\'s control is lifted only once the drive is charged',()=>{
 const app=fs.readFileSync(path.join(root,'js/app.js'),'utf8'),en=fs.readFileSync(path.join(root,'js/lang-en.js'),'utf8');
 assert.match(app,/'jump-exclusion':'ジャンプ禁止圏から離脱中'/);assert.match(app,/rd\?\.reason === 'jump-exclusion'\) return `発進準備 · ジャンプ禁止圏から離脱中 → \$\{to\}`/);assert.match(app,/u\.barred && u\.barred !== 'jump-exclusion'/,'leaving the zone is not shown as a refusal');
 assert.match(en,/"ジャンプ禁止圏から離脱中": "Leaving the jump-exclusion zone"/);assert.match(app,/sp\.readiness\?\.reason === 'jump-exclusion'\) return \{phase: 'spool', text: `ジャンプ禁止圏から離脱中 · /,'the follow view names it too (regression review: it said 充填中 · あと 0 秒)');assert.match(en,/"ジャンプ禁止圏から離脱中 · \{0\}へ"/);assert.match(en,/"発進準備 · ジャンプ禁止圏から離脱中 → \{0\}"/);
 assert.match(app,/trial\.jump&&\(trial\.jump\.phase!=='spool'\|\|C\.hyperCharged\(unit\)>=1\)/);
});

// Third review round 2026-12-09 (stage B). Three things that had no run: a group one ship of which is stopped in an emergency, a carrier
// charging with a squadron out, and the frame's arrival way after a cancelled jump.
const twoWorld=(air=[])=>{const p=design().profile,info={capital:false,sensor:1,hyper:1},own=(k,a=[])=>({design:k,air:a,ground:[],troops:0}),w=still(R.createWorld)({region:'kuat',seed:13,sensors:true,designs:[{key:'own',name:'Own',p,info},{key:'enemy',name:'Enemy',p:JSON.parse(JSON.stringify(p)),info}],sides:[{faction:'rebel',ai:false},{faction:'empire',ai:false}],fleets:[air.length?[own('own',air)]:[own('own'),own('own')],[own('enemy')]]});
 const g=[...w.groups.values()].find(x=>x.side===0),h=[...w.groups.values()].find(x=>x.side===1),us=g.units.map(id=>w.units.get(id)),e=w.units.get(h.units[0]),home=g.sys,S=w.sector.systems,dest=S[home].links.map(i=>w.sector.edges[i]).map(q=>q.a===home?q.b:q.a)[0],far=S.findIndex((q,i)=>i!==home&&i!==dest);
 h.sys=far;e.sys=far;e.pos=[0,0,0];return {w,g,h,us,e,home,dest,S};};
test('B: of two ships coming out, the one an unknown convoy stops is short of it, at rest; the other is at rest at its stop, not out where it would have emerged',()=>{
 const lat=[];for(const convoy of [false,true]){const {w,g,h,us,e,home,dest,S}=twoWorld();
  w.formTpls={wide:{slots:[{x:0,y:0,z:0,role:'flag',size:'any',prio:0,hdg:0},{x:0,y:0,z:100,role:'any',size:'any',prio:-1,hdg:0}]}};g.formation='tpl:wide';/* 34 km apart: the corridor is ±15 km */
  us.forEach(u=>{u.hyperE=C.hyperUnitNeedJ(u);});assert.equal(R.orderJump(w,g.id,dest).ok,true);g.spool.t=g.spool.need;for(let i=0;i<6000&&g.sys!=null;i++)R.tick(w,.25);assert.equal(g.sys,null,'it left');
  const a=S[home].pos,b=S[dest].pos,dir=C.norm([a[0]-b[0],0,a[1]-b[1]]),right=[-dir[2],0,dir[0]],at=R.RULES.arrive+3e5,along=u=>u.pos[0]*dir[0]+u.pos[2]*dir[2],L=u=>u.pos[0]*right[0]+u.pos[2]*right[2];
  if(convoy){const off=lat[1]+Math.sign(lat[1]-lat[0])*14000;h.sys=dest;Object.assign(e,{sys:dest,pos:[dir[0]*at+right[0]*off,0,dir[2]*at+right[2]*off],velocity:[0,0,0]});}
  let k=0;while(g.sys==null&&k++<4e5)R.tick(w,.25);/* 2026-12-28 by the world's own step: at 2 s the ships had run up to 200 km on when they were read */const [u0,u1]=us;
  if(!convoy){lat.push(L(u0),L(u1));assert.ok(Math.abs(lat[1]-lat[0])>2*R.HYPER_SPACE.corridor,'the fixture: the ships are further apart than the corridor is wide');assert.ok(along(u0)>R.RULES.arrive+3.9e5/* 2026-12-28 (expectation changed): was 4e5; its engines are not asked for its turn to the jump any more and are cooler, so they brake it in 20 km less *//* 2026-12-22 #169/#170 (expectation changed; user「推力を修正して」→「機関の推力の式を全艦共通で」,「抵抗はシールド出力で決まるのでは？」,「1 MGLT = 20 m/s」, structure「8 倍」): was 5e5; at 4,265 G it brakes in less way and comes out 419 km from its stop */,'unhindered it emerges far out and runs in: '+along(u0));near(C.len(u0.velocity),T.controlledSpeedMps,1e-6,'at the controlled speed');assert.ok(g.arriveVel);continue;}
  assert.equal(u1.emergencyStop,w.time);{const off=along(u1)-at-(u1.p.len+e.p.len)/2;assert.ok(off>-e.p.len/2&&off<R.HYPER_SPACE.shortOf,'the stopped ship is short of the convoy: '+along(u1));}/* 2026-12-31 (expectation changed; user「小型艦の方が停止力が小さいのでギリギリ大型艦がぶつからない調整をして」, docs/jump-blocked-2026-12-30.md): from there it runs on by its holding force: less than 3 km off his hull, not at it */assert.equal(C.len(u1.velocity),0);/* 2026-12-30 (expectation changed; user「…このように停止してシールドも消失した状態になるように」, docs/jump-blocked-2026-12-30.md): it halts short of him by both half lengths and 3 km, its shield gone; was among him at 150 m/s */
  assert.equal(u0.emergencyStop,undefined);assert.equal(C.len(u0.velocity),0,'the other is at rest');assert.ok(Math.abs(along(u0)-R.RULES.arrive)<2000,'at its stop (70 km), as before stage B: '+along(u0));assert.equal(g.arriveVel,undefined);assert.ok(g.emergencyStop);}
});
test('B: a carrier charging in the zone with a squadron out holds its way (at rest it stays); at full charge the control is lifted',()=>{
 const {w,g,us:[u],dest}=twoWorld([{craft:B.xwing,n:12}]),s=w.squads.get(u.squads[0]),wing=w.wings.get(s.wing);assert.ok(s&&wing);u.stowed=u.cruising=true;u.velocity=[0,0,0];u.hyperE=0;
 s.state='out';s.pos=[u.pos[0]+3e6,u.pos[1],u.pos[2]];wing.phase='out';assert.equal(R.jumpBarred(w,u),'jump-exclusion');assert.equal(R.orderJump(w,g.id,dest).ok,true);
 for(let i=0;i<4*60;i++)R.tick(w,.25);assert.ok(['out','return'].includes(s.state)&&s.n>0,'the fixture: the squadron is still out after a minute ('+s.state+')');assert.ok(!g.spool.lifted);assert.ok(C.len(u.velocity)<1,'charging, the carrier has not set out: '+C.len(u.velocity));
 // the same carrier with nothing out makes for the edge of the zone at the controlled speed while it charges
 {const {w:w2,g:g2,us:[v],dest:d2}=twoWorld([{craft:B.xwing,n:12}]);v.stowed=v.cruising=true;v.velocity=[0,0,0];v.hyperE=0;assert.equal(R.orderJump(w2,g2.id,d2).ok,true);for(let i=0;i<4*60;i++)R.tick(w2,.25);assert.ok(C.len(v.velocity)>.5*T.controlledSpeedMps,'with its craft aboard it runs for the edge: '+C.len(v.velocity));}
 u.hyperE=C.hyperUnitNeedJ(u);g.spool.t=g.spool.need;let top=0,lifted=false;for(let i=0;i<4*40&&g.sys!=null;i++){R.tick(w,.25);lifted=lifted||!!g.spool?.lifted;if(!u.hyperBurst)top=Math.max(top,C.len(u.velocity));}assert.ok(lifted,'at full charge the control is lifted');assert.ok(top<=T.controlledSpeedMps+1,'2026-12-10: and it does not run on its engines (the drive takes it out): '+top);
});
// 2026-12-18 #132 (user 2026-12-16「航空機も従う」): a squadron on its own hyperdrive (a cross-system strike) whose burst ends inside the
// jump-exclusion zone enters hyperspace only once out of it, running on at its speed, as a ship does (above). Main let it enter inside the zone.
test('B: a squadron whose burst ends inside the zone enters only once out of it, running on at its speed',()=>{
 const {w,us:[u],dest}=twoWorld([{craft:B.xwing,n:12}]),s=w.squads.get(u.squads[0]),wing=w.wings.get(s.wing),sys=u.sys,scene=R.systemScene(w,sys);assert.equal(R.orderRaid(w,wing.id,dest).ok,true);
 for(let i=0;i<4*1200&&!s.hyperBurst&&s.sys===sys;i++)R.tick(w,.25);assert.ok(s.hyperBurst,'the burst began');
 s.hyperBurst.t=s.hyperBurst.duration;s.vel=s.hyperBurst.direction.map(x=>x*HALF_C);s.pos=[scene.center[0]+s.hyperBurst.direction[0]*1e6,0,scene.center[2]+s.hyperBurst.direction[2]*1e6];assert.equal(C.inJumpExclusion(scene,s.pos),true);
 const p0=s.pos.slice();R.tick(w,.01);assert.equal(s.sys,sys,'not entered inside the zone');assert.ok(s.hyperBurst,'the burst stays while it runs on');near(C.len(C.sub(s.pos,p0)),HALF_C*.01,1e-6,'it ran on at 0.5c');
 for(let i=0;i<200&&s.sys===sys;i++)R.tick(w,.01);assert.notEqual(s.sys,sys,'out of the zone it entered');assert.equal(R.sceneInZone(scene,s.pos),false,'where it entered is out of the zone');
});
test('B: a cancelled jump leaves no arrival way for the frame (cancelJump, emergencyDepartureStop)',()=>{
 const {w,g,us,dest}=twoWorld();us.forEach(u=>{u.stowed=u.cruising=true;});assert.equal(R.orderJump(w,g.id,dest).ok,true);g.arriveVel={sys:g.sys,t:w.time,v:[1e5,0,0]};assert.equal(R.cancelJump(w,g.id),true);assert.equal(g.arriveVel,undefined);assert.equal(g.tf,null);
 const src=fs.readFileSync(path.join(root,'js/core.js'),'utf8'),m=src.match(/function emergencyDepartureStop\(w,g\)\{[\s\S]*?\n\}/);assert.ok(m&&/g\.tf=null;delete g\.arriveVel;/.test(m[0]),'the emergency stop of a departure clears it too');
});
// Physics review, fourth round 2026-12-09: the run out of the zone is flown in normal space along the departure line. A ship of another
// side on that line inside the zone was run into (272 km/s, measured); before stage B the burst from where the ship stood was cut
// short among it. The run passes a ship the side knows of to one side, outside the corridor, and the burst behind it is free.
// 2026-12-10: with no run out of the zone (the drive's burst takes the ship out from where it is), a ship of another side on the departure
// line inside the zone is met by the burst as before stage B: the order warns of it, and the burst is cut short among it (emergencyDepartureStop);
// on the line itself (lat 0) they collide.
test('B: a ship of another side on the departure line inside the zone cuts the burst short of it; a ship of the line does not come to his hull, on the line itself either',()=>{
 for(const lat of [0,5000]){const p=design().profile,info={capital:false,sensor:1,hyper:1},own=()=>({design:'a',air:[],ground:[],troops:0}),w=still(R.createWorld)({region:'kuat',seed:5,sensors:false,designs:[{key:'a',name:'A',p,info}],sides:[{faction:'rebel',ai:false},{faction:'empire',ai:false}],fleets:[[own()],[own()]]});
  const [u,e]=[...w.units.values()],g=[...w.groups.values()].find(q=>q.units.includes(u.id)),h=[...w.groups.values()].find(q=>q.units.includes(e.id)),home=g.sys,S=w.sector.systems,other=S[home].links.map(i=>w.sector.edges[i]).map(q=>q.a===home?q.b:q.a)[0];
  const a=S[home].pos,b=S[other].pos,v=C.norm([b[0]-a[0],0,b[1]-a[1]]),side=[-v[2],0,v[0]],put=(g,u,pos)=>{g.sys=home;g.transit=null;g.inbound=null;g.order={type:'hold',fire:false};Object.assign(u,{sys:home,pos,velocity:[0,0,0],warp:null,jump:null});u.order={...u.order,fire:false}/* 2026-12-17 R24 turret swap (user「R まで」): old the guns' reach was far short of the 3,000 km here; now the R24 reach (1,882 km for the test ship's 200GT quad) takes in the bursting ship once it is 1,651 km off (0.75 s), and the two ships' own orders (type 'group', fire true) had them fire, so the burst ship was sunk in the tick it met the line, before the cut. The scene is about the cut, not gunnery: both ships hold their fire, as the group order already said */;};
  put(g,u,[0,0,0]);u.yaw=Math.atan2(v[2],v[0]);put(h,e,[v[0]*3e6+side[0]*lat,0,v[2]*3e6+side[2]*lat]);assert.ok(R.departureWarning(w,g.id,other),'the order warns of it');u.hyperE=C.hyperUnitNeedJ(u);assert.equal(R.orderJump(w,g.id,other).ok,true);g.spool.t=g.spool.need;
  for(let i=0;i<4*400&&g.spool&&!u.emergencyStop;i++)R.tick(w,.25);
  assert.equal(g.sys,home,'it did not leave');assert.ok(u.emergencyStop!=null,'cut short (lat '+lat+')');{const off=3e6-C.dot(u.pos,v)-(u.p.len+e.p.len)/2;assert.ok(off>-e.p.len/2&&off<R.HYPER_SPACE.shortOf,'short of that ship: '+C.dot(u.pos,v));}/* 2026-12-30 (expectation changed; user「…このように停止してシールドも消失した状態になるように」, docs/jump-blocked-2026-12-30.md): it halts short of him by both half lengths and 3 km, its shield gone; was among him at 150 m/s */assert.equal(u.hyperImpact,undefined,'no collision, on the line itself either: its holding force (as a Providence\'s) halts it');/* 2026-12-31 (expectation changed; user「小型艦の方が停止力が小さいのでギリギリ大型艦がぶつからない調整をして」, docs/jump-blocked-2026-12-30.md) */}
});
// 2026-12-09 #97 stage C (user spec §4): a ship left to itself (auto), stowed and faster than it could go deployed, that detects an
// enemy brakes stowed with its thrust first and deploys at its deployed top speed; hit, or with an enemy within
// FLEET_RULES.engagementDistance, it deploys at once. An order (stow / deploy) and the fleet battle are as they were.
test('C: shieldStowUpdate — braking before deploying, and the cases that deploy at once',()=>{
 const top=design().profile.maxSpeed,mk=v=>{const u=unit(true);u.velocity=[v,0,0];return u;};
 {const u=mk(top*10);assert.equal(C.shieldStowUpdate(u,true,false),true,'stays stowed');assert.equal(u.stowBrake,true);assert.equal(C.shieldStowState(u),'braking');assert.equal(C.unitSpeedLimit(u,1e5),top,'its limit is the deployed top speed');
  u.velocity=[top,0,0];assert.equal(C.shieldStowUpdate(u,true,false),false,'at the deployed top speed it deploys');assert.equal(u.stowBrake,undefined);assert.equal(C.shieldStowState(u),'deployed');
  u.velocity=[top*10,0,0];assert.equal(C.shieldStowUpdate(u,true,false),false,'deployed, it is not stowed again to brake');}
 {const u=mk(top*10);assert.equal(C.shieldStowUpdate(u,true,true),false,'urgent (hit, or an enemy close): at once');assert.equal(u.stowBrake,undefined);}
 {const u=mk(top*10);assert.equal(C.shieldStowUpdate(u,true),false,'a caller that does not say (the fleet battle, the trial): at once, as before');}
 {const u=mk(top*10);u.order={stow:'deploy'};assert.equal(C.shieldStowUpdate(u,true,false),false,'ordered deployed: at once');}
 {const u=mk(top*10);u.order={stow:'stow'};assert.equal(C.shieldStowUpdate(u,true,false),true);assert.equal(u.stowBrake,true,'2026-12-22 #184 (expectation changed): the shield stays stowed by its order; the ship slows with its engines until the holding force can come on, as any other');assert.equal(C.holdingState(u),'braking');assert.equal(C.shieldStowState(u),'stowed');}
 {const u=mk(top*10);assert.equal(C.shieldStowUpdate(u,false,false),true);assert.equal(u.stowBrake,undefined,'no enemy: stowed, at its speed');assert.ok(C.unitSpeedLimit(u,1e5)>top);}
 {const u=mk(top*10);u.stowBrake=true;u.dead=true;C.shieldStowUpdate(u,true,false);assert.equal(u.stowBrake,undefined,'no mark left on a ship out of action');}
});
const brakeWorld=()=>{const p=design().profile,info={capital:false,sensor:1,hyper:1},own=k=>({design:k,air:[],ground:[],troops:0}),w=still(R.createWorld)({region:'kuat',seed:13,sensors:false,designs:[{key:'a',name:'A',p,info},{key:'b',name:'B',p:JSON.parse(JSON.stringify(p)),info}],sides:[{faction:'rebel',ai:false},{faction:'empire',ai:false}],fleets:[[own('a')],[own('b')]]});
 const g=[...w.groups.values()].find(x=>x.side===0),h=[...w.groups.values()].find(x=>x.side===1),u=w.units.get(g.units[0]),e=w.units.get(h.units[0]),home=g.sys,far=w.sector.systems.findIndex((q,i)=>i!==home);h.sys=far;e.sys=far;e.pos=[0,0,0];
 const dir=[Math.cos(u.yaw),0,Math.sin(u.yaw)];u.hyperE=1e40;R.orderUnit(w,u.id,{type:'move',point:[u.pos[0]+dir[0]*6e7,u.pos[1],u.pos[2]+dir[2]*6e7]});let n=0;while(n++<4*400&&C.len(u.velocity)<9e4)R.tick(w,.25);
 assert.ok(C.len(u.velocity)>=9e4&&C.shieldStowed(u),'the fixture: stowed and under way at some 90 km/s');
 return {w,u,e,h,home,meet:d=>{const f=C.norm(u.velocity);h.sys=home;e.sys=home;e.pos=[u.pos[0]+f[0]*d,u.pos[1],u.pos[2]+f[2]*d];e.velocity=[0,0,0];}};};
test('C: on the map a stowed ship at 90 km/s that detects an enemy 5,000 km off brakes stowed at its rated thrust, then deploys at its deployed top speed',()=>{
 const {w,u,meet}=brakeWorld(),top=u.p.maxSpeed,acc=C.propulsionMotion(u).acc0,v0=C.len(u.velocity),x0=u.pos.slice();meet(5e6);
 let t=0,dep=null,seen=false;for(let i=0;i<4*60&&dep==null;i++){R.tick(w,.25);t+=.25;if(C.shieldStowState(u)==='braking')seen=true;else if(!C.shieldStowed(u))dep={t,v:C.len(u.velocity),way:C.len(C.sub(u.pos,x0))};}
 assert.ok(seen,'it was braking');assert.ok(dep,'it deployed');assert.ok(dep.v<=top*1.001,'deployed at its deployed top speed or under: '+dep.v);
 const ideal=(v0-top)/acc;assert.ok(dep.t>=ideal-.5&&dep.t<=ideal*1.25+.5,`the time of a stop at the rated thrust (${ideal.toFixed(2)} s): ${dep.t}`);assert.ok(dep.way<v0*v0/(2*acc)*1.3,'the way too: '+dep.way);
 for(let i=0;i<40;i++)R.tick(w,.25);assert.equal(C.shieldStowed(u),false,'it stays deployed');assert.ok(C.len(u.velocity)<=top*1.001);
});
test('C: the mark of a ship just out of hyperspace ends when it has stopped, detected or not; later it brakes stowed like any other (review round 2)',()=>{
 const {w,u,meet}=brakeWorld(),v=u.velocity.slice();u.arriveFast=true;u.velocity=[0,0,0];R.tick(w,.25);assert.equal(u.arriveFast,undefined,'stopped with no enemy detected: the mark is gone');
 u.velocity=v;meet(5e6);R.tick(w,.25);assert.equal(C.shieldStowState(u),'braking','later, fast and detecting: it brakes stowed');
 {const {w,u,meet}=brakeWorld();u.arriveFast=true;R.tick(w,.25);assert.equal(u.arriveFast,true,'still with the way it came out with: the mark stays');meet(5e6);R.tick(w,.25);assert.equal(C.shieldStowed(u),false,'and it deploys at once when it detects');assert.equal(u.arriveFast,undefined);}
});
test('C: with the enemy within the engagement distance, or hit, it deploys at once (the deployed field\'s resistance slows it, as before)',()=>{
 {const {w,u,e,meet}=brakeWorld();e.mods=e.p.modules.map((m,i)=>m.weaponPowerW>0?0:(e.mods?.[i]??1))/* 2026-12-10 #102 (expectation changed): the enemy's guns are taken out. Two 12-10 test Dreadnoughts 12.6 km apart sink each other within the quarter second (both 撃沈, 両軍とも戦闘力を失いました), which the old test ship's guns did not; a sunk ship has no way to look at. What is tested is the deploying and the way it still has */;meet(C.FLEET_RULES.engagementDistance*.9);R.tick(w,.25);assert.equal(C.shieldStowed(u),false,'an enemy 12.6 km off');assert.ok(C.len(u.velocity)>10*u.p.maxSpeed,'still fast: the resistance has to slow it');}
 {const {w,u,meet}=brakeWorld();meet(5e6);u.underFire=true;R.tick(w,.25);assert.equal(C.shieldStowed(u),false,'hit');}
});
test('C: the screens show the state (voyage panel, English) and the fleet battle still deploys at once',()=>{
 const app=fs.readFileSync(path.join(root,'js/app.js'),'utf8'),en=fs.readFileSync(path.join(root,'js/lang-en.js'),'utf8'),core=fs.readFileSync(path.join(root,'js/core.js'),'utf8');
 assert.match(app,/shieldStowState\?\.\(u\)==='braking'/);assert.match(app,/今：減速中（減速してから展開）/);assert.match(en,/"今：減速中（減速してから展開）": "/);assert.match(en,/"今：減速中 \{0\} 隻／収納中 \{1\} 隻／展開中 \{2\} 隻": "/);
 assert.match(core,/if\(!u\.manual\)shieldStowUpdate\(u,true\)/,'the fleet battle gives no third argument: urgent');assert.equal((core.match(/C\.shieldStowUpdate\(u,det\/\*[^*]*\*\/,!det\|\|stowUrgent\(w,u\)/g)||[]).length,2,'the map: both places (2026-12-10 #97 f: no stow for a run once lifted; the source check follows the call)');
});
// Physics review 2026-12-09 (stage C): a ship that cannot brake to its deployed top speed within SHIELD_STOW.brakeMaxS (its thrust
// governed down, or none) stayed stowed, with no shield, before the enemy — it deploys at once and the field's resistance slows it.
test('C: a ship with next to no thrust does not wait stowed to brake: it deploys at once',()=>{
 assert.equal(C.SHIELD_STOW.brakeMaxS,30);
 for(const gov of [0,.02]){const {w,u,meet}=brakeWorld(),low=()=>{C.heatOf(u).runK=gov;u._thrGov=gov;};low();const a=C.stowedUsableAccel(u,C.propulsionMotion(u).acc0);assert.ok(!(a>0)||(C.len(u.velocity)-u.p.maxSpeed)/a>C.SHIELD_STOW.brakeMaxS,'the fixture: it could not brake within the limit ('+a+' m/s²)');
  meet(5e6);low();R.tick(w,.25);assert.equal(C.shieldStowed(u),false,'governed to '+gov+': deployed');assert.equal(u.stowBrake,undefined);}
 const core=fs.readFileSync(path.join(root,'js/core.js'),'utf8');assert.match(core,/if\(u\.arriveFast\|\|u\.underFire\|\|u\.towedBy\)return true;/,'a ship just out of hyperspace, one hit and one towed deploy at once');
 assert.match(core,/if \(ways\[i\]\.dep && arriveFoe\) u\.arriveFast = true; else delete u\.arriveFast;/);
});

// ---- stage D (§5): the thrust a watt gives is doubled (user 2026-12-09「推力は現状の2倍」) ----
/* 2026-12-10 #102 (user「このドレッドノート級を基準に1100Gになるように」「シールドを展開するともっと急激に速度が低下するように」→ 3 倍): THRUST_SCALE is no longer 2 but
   6.1184, the figure that gives the 12-10 test Dreadnought 1,100 G, and the deployed resistance is 3 times what cancels the scale (MOTION_RESISTANCE.deployedK), so the deployed
   top speeds are a third of what they were. The D tests below read THRUST_SCALE and deployedK instead of 2 and 1; their names say what they test now. */
test('D: THRUST_SCALE (37.717196 since #170): the W/N of the engine conversion and of the standard engine are divided by it, the deployed resistance is anchored on the Imperial-class at 60 MGLT',()=>{
 const TS=C.THRUST_SCALE;assert.equal(TS,37.717196,'THRUST_SCALE')/* 2026-12-22 #169/#170 (expectation changed; user「推力を修正して」→「機関の推力の式を全艦共通で」,「抵抗はシールド出力で決まるのでは？」,「1 MGLT = 20 m/s」, structure「8 倍」): was 6.1184; the figure that gives the bundled Imperial-class 2,300 G (docs/military-engine-acceleration.md) */;const E=C.ENGINE_CONVERSION,M=C.MOTION_RESISTANCE,near=(a,b,m,e=1e-9)=>assert.ok(Math.abs(a-b)<=Math.abs(b)*e,`${m}: ${a} against ${b}`);
 near(C.engineConversionCoefficient(E.referenceSmallMassKg),2e9/TS,'small W/N');near(C.engineConversionCoefficient(E.referenceLargeMassKg),7608555058.328145/TS,'large W/N');assert.equal(E.legacyEstimateWattsPerNewton,2e9,'the input a catalogue craft is taken to need stays');
 // 2026-12-22 #169/#170 (expectation changed; user「推力を修正して」→「機関の推力の式を全艦共通で」,「抵抗はシールド出力で決まるのでは？」,「1 MGLT = 20 m/s」, structure「8 倍」): was k(M) from the TIE/ln (100 MGLT) and Venator (50 MGLT) calibrations, a third for the 3x deployed resistance (deployedK).
 // Now one anchor: the Imperial-class's own acceleration balances its own field's resistance at 60 MGLT (1,200 m/s), and the rate goes with the field's energy over the mass.
 near(M.referenceAccelMps2,2300*C.G0*C.FLEET_RULES.accelScale,'the Imperial-class at 2,300 G',1e-4);assert.equal(M.referenceSpeedMps,60*C.MGLT.ms);assert.equal(M.referenceSpeedMps,1200);near(M.referenceShare,M.referenceShieldJ/1e25,'its field in units of 1e25 J');
 near(M.referenceAccelMps2/(C.motionResistanceRate(M.referenceMassKg)*M.referenceShare),1200,'60 MGLT deployed');near(C.motionResistanceRate(M.referenceMassKg/10),10*C.motionResistanceRate(M.referenceMassKg),'the same field on a tenth of the mass: ten times the rate');
 assert.equal(M.deployedK,undefined);assert.equal(C.MOTION_RESISTANCE_VERSION,9)/* 2026-12-22 #184: was 8 (the resistance is the holding force's, at 1/100) */;assert.equal(C.ENGINE_CONVERSION_MODEL_VERSION,4);
});
test('D: the test Dreadnought (12-10): 4,265 G, its engine input and charge time',()=>{
 const {S,profile:p}=design(),pr=p.propulsion,near=(a,b,m,e=1e-6)=>assert.ok(Math.abs(a-b)<=Math.abs(b)*e,`${m}: ${a} against ${b}`);
 /* 2026-12-10 #102 (expectation changed): the test ship is the user's 12-10 Dreadnought. Measured in this tree (probe, 2026-12-10): 1,100.0038 G (359.57 G at THRUST_SCALE 2), rated 10,821.08 m/s²,
    deployed top 19.298 m/s (57.89 with the resistance a third as strong), 9.98954e23 W in, a 832.6 s charge. Before: the 12-08 ship at THRUST_SCALE 2, 3,047 G, 518.0 m/s, 119.6 s */
 /* 2026-12-10 #103 (expectation changed): the built-in attitude control (2.8287e22 W while turning) is in the hotel load, which the design's acceleration flies straight without (healthyMotionSolution turnUse 0): 1,100.0017 G (was 1,100.0038; the converters' cooling reserve counts its heat), deployed top 19.29754 m/s (was 19.29758); the charge is judged flying straight, 832.6 s as before (physics review) */near(S.accelG,4261.990311244226,'accelG',1e-5)/* 2026-12-26 #191, #230 (the order of the calculation work, put into words by Claude and allowed by the user: 「体積の数え間違いもここで一緒に直す」,「砲室とエンジン支持部の重なりも、同じ形から求める」): was 4,265.570 G. The volumes come from closed solids: structures 487 and 493 add 548 m³ each (counted as 0; random points say 550.6 ± 10 and 558.6 ± 10), the five engine mount supports, which all stand free, 111,554 m³ (counted as 82,037); the ship weighs 97,015,284 t, was 96,940,907 */ /* 2026-12-25 #210/#214 (user「中のパーツは装甲を跨ぐと貫通する」,「区画の装甲は区画として影響してる構造物内に収めて」): was 4,264.923 G. The two side walls of the box round the machinery have the engines' openings (1,228 m² each) and end at the hull: 63,217 → 58,303 m², 13,415 t less armor of 96,954,338 t *//* 2026-12-22 #169/#170 (expectation changed; user「推力を修正して」→「機関の推力の式を全艦共通で」,「抵抗はシールド出力で決まるのでは？」,「1 MGLT = 20 m/s」, structure「8 倍」): was 1,116.84 G. The test ship has no composite plating and no planned load; with structure and equipment at 8 times its mass is 96,954,338 t (was 55,793,920) and the thrust 6.16 times *//* 2026-12-18 #148 (user「点防御の02は支柱を含んで」): the 02 point-defence posts stand on the mount plane with no hull room, so the test ship's mass is 55,793,920 t again (was 55,800,191), the same as before the R24 swap; measured with helpers/user-dreadnought.cjs design(C) on the runtime of scripts/update-ship-examples.cjs loadRuntime (computeStats S and profile p, as this test reads them): was 1,116.7055 G *//* 2026-12-17 R24 turret swap (user「新モデルの容積に従う」): the test ship's turrets now follow the R24 models, its mass 55,800,191 t (was 55,793,920, +0.011%), so 1,116.71 G (was 1,116.84), rated 10,985.38 m/s² (was 10,986.73), deployed top 19.6186 m/s (was 19.6211), charge 786.338 s (was 786.249); measured, probe triageB/tc.cjs *//* 2026-12-16 #135 (expectation changed): the storage boxes and height cuts snap to the 4 m decks, so the test ship's storage is 246,008 m³ (was 290,879) and its mass 55,793,920 t (was 56,574,047, -1.38%); THRUST_SCALE is kept, so it now flies at 1,116.84 G (measured, probe tc.cjs). Reported to the user */;near(pr.ratedAccelMps2,41942.969788973074,'rated')/* 2026-12-26 #191, #230: was 41,978.181 (the heavier ship above) */ /* 2026-12-25 #210/#214: was 41,971.818 (the lighter ship above) *//* 2026-12-22 #169/#170 (expectation changed): was 10,986.73 *//* 2026-12-18 #148 (user「点防御の02は支柱を含んで」): the 02 point-defence posts stand on the mount plane with no hull room, so the test ship's mass is 55,793,920 t again (was 55,800,191), the same as before the R24 swap; measured with helpers/user-dreadnought.cjs design(C) on the runtime of scripts/update-ship-examples.cjs loadRuntime (computeStats S and profile p, as this test reads them): was 10,985.38 m/s² *//* #135 was 10821.076279352483 */;near(p.maxSpeed,1543.4598108219402,'deployed top speed')/* 2026-12-26 #191, #230: was 1,543.572 m/s (the heavier ship above) */ /* 2026-12-25 #210/#214: was 1,543.552 m/s (the lighter ship above) *//* 2026-12-22 #169/#170 (expectation changed): was 19.62 m/s; user「1 MGLT = 20 m/s」, 77.2 MGLT against the field ten seconds of its own plant make *//* 2026-12-18 #148 (user「点防御の02は支柱を含んで」): the 02 point-defence posts stand on the mount plane with no hull room, so the test ship's mass is 55,793,920 t again (was 55,800,191), the same as before the R24 swap; measured with helpers/user-dreadnought.cjs design(C) on the runtime of scripts/update-ship-examples.cjs loadRuntime (computeStats S and profile p, as this test reads them): was 19.6186 m/s *//* #135 was 19.317749946362675 *//* 2026-12-16 J12-c-0 第4弾 (expectation changed, user「小型機レベルのe+18とかのシールドならほぼ抵抗を受けない形にして」→「容量に比例、上限1倍」): the field (9.9895e24 J) takes 0.99895 of k(M) and the wake the rest, 19.29754 → 19.31775 m/s (+0.1%) */;near(S.MGLT,p.maxSpeed/C.MGLT.ms,'MGLT from the top speed');
 near(p.grid.De,9.989537811985899e23,'De');near(S.jumpChargeS,1377.9899753322102*C.HYPER_CHARGE.inertia,'charge time')/* 2026-12-30 (expectation changed; user「ハイパードライブが艦が軽かった時の式を使ってるのでチャージ時間が長い」, docs/hyper-charge-weight-2026-12-30.md): the drive pays HYPER_CHARGE.inertia of both halves: 57.6 s, was 1,377.99 s *//* 2026-12-27 (expectation changed; user「基準を決め直す」, docs/hyperdrive-baseline-2026-12-27.md): the jump field of a drive 3.25 times as strong, was 1,362.136 s *//* 2026-12-26 #191, #230: was 1,361.096 s, with the heavier ship above */ /* 2026-12-25 #210/#214: was 1,361.284 s, with the lighter ship above *//* 2026-12-22 #169/#170 (expectation changed; user「推力を修正して」→「機関の推力の式を全艦共通で」,「抵抗はシールド出力で決まるのでは？」,「1 MGLT = 20 m/s」, structure「8 倍」): was 786.249 s; the jump field goes with the mass *//* 2026-12-18 #148 (user「点防御の02は支柱を含んで」): the 02 point-defence posts stand on the mount plane with no hull room, so the test ship's mass is 55,793,920 t again (was 55,800,191), the same as before the R24 swap; measured with helpers/user-dreadnought.cjs design(C) on the runtime of scripts/update-ship-examples.cjs loadRuntime (computeStats S and profile p, as this test reads them): was 786.338 s *//* #135 was 797.1464001978816 (the lighter ship) *//* 2026-12-11 (expectation changed; was 838.2745099353155): no power is held back for a held shield any more (user「予約をやめる」), so the jump charge has the 16 % of the plant the shields reserved (jumpSpareW 9.448e23 → 9.937e23 W) and the 30 % shield term of hyperChargeNominalW is gone *//* 2026-12-11 (expectation changed; was 832.6456788163185): the hyperdrive class is calibrated on the Dreadnought example (user「ハイパードライブはこのサイズで2.0に合わせて」), so this ship's class falls ≈4.1× and its jump field Dj rises ≈4.1×; the charge is mostly the entry burst, so it grows 0.68% (docs/dreadnought-example-2026-12-11.md) */;assert.equal(S.structLimited,false);
});
test('D: the base estimate takes its MGLT from the deployed top speed, not accelG/30, and a profile saved before reads at twice the thrust',()=>{
 const core=fs.readFileSync(path.join(root,'js/core.js'),'utf8');assert.doesNotMatch(core,/S\.MGLT=Math\.round\(S\.accelG\/30\)/);assert.match(core,/S\.MGLT=\(\(\)=>\{const k=motionResistanceRate\(S\.mass\*1000\);return k>0\?Math\.round\(deployedEquilibriumSpeed\(S\.mass\*1000,S\.aEff\*FLEET_RULES\.accelScale,statsShieldShare\(S\)\)\/MGLT\.ms\):0;\}\)\(\)/)/* 2026-12-16 J12-c-0 第4弾 (expectation changed): the deployed top speed with the shield's share of k(M) */;
 /* physics review 2026-12-09: the profile as main 269cebde saved it — conversion 1, the rated acceleration 14,963.2 m/s² (probe cmp.cjs on main), the engines' rated thrust half of today's */
 /* 2026-12-10 #102 (expectation changed): the saved figures are the 12-10 ship's today divided by the scale it was saved at (1 for conversion model 1, 2 for model 2); either reads at today's (THRUST_SCALE) and at today's deployed top speed */
 const cur=design().profile;for(const [ver,scale] of [[1,1],[2,2]]){const p=JSON.parse(JSON.stringify(cur)),saved=cur.propulsion.ratedAccelMps2*scale/C.THRUST_SCALE;p.propulsion.conversionModelVersion=ver;p.propulsion.ratedAccelMps2=saved;p.propulsion.accelerationLimitMps2=saved;for(const e of [...(p.propulsion.engines||[]),...(p.propulsion.cores||[])]){e.conversionModelVersion=ver;for(const k of ['ratedThrustN','thrustN','ratedShaftN'])if(Number.isFinite(e[k]))e[k]*=scale/C.THRUST_SCALE;}
 const q=C.reactorSupplyProfile(p,true);assert.equal(q.propulsion.conversionModelVersion,C.ENGINE_CONVERSION_MODEL_VERSION);assert.ok(Math.abs(q.propulsion.ratedAccelMps2-cur.propulsion.ratedAccelMps2)<=saved*1e-9,`a profile saved at scale ${scale} reads at today's acceleration: `+q.propulsion.ratedAccelMps2);assert.ok(Math.abs(C.propulsionTerminalSpeed(q)-cur.maxSpeed)<1e-6,'and at today\'s deployed top speed');}
});
test('D/a: the rules of thumb for turning, agility, roles and the air rating follow the thrust; the speed estimates keep their scale from before the doubling',()=>{
 /* 2026-12-10 #97 a (user「推力に合わせて変える」): stage D held these at the G before the doubling (physics and regression reviews 2026-12-09);
    the user's answer has the turn rate, agility, corner speed, the 高速 / 迎撃機 roles and the craft air rating read today's G. The speed
    estimates (sublightMGLT, craftSpeed, the design screen's speed bar) stay on the old scale: the top speeds were kept (the resistance doubled). */
 const {S,profile:p}=design(),TS=C.THRUST_SCALE,near=(a,b,m)=>assert.ok(Math.abs(a-b)<=Math.abs(b)*1e-9,`${m}: ${a} against ${b}`);
 near(p.agility,.9,'agility at 4,265 G: the cap')/* 2026-12-22 #169/#170 (expectation changed; user「推力を修正して」→「機関の推力の式を全艦共通で」,「抵抗はシールド出力で決まるのでは？」,「1 MGLT = 20 m/s」, structure「8 倍」): was .373 at 1,116.84 G; the rule reads today's G (#97 a) *//* 2026-12-18 #148 (user「点防御の02は支柱を含んで」): the 02 point-defence posts stand on the mount plane with no hull room, so the test ship's mass is 55,793,920 t again (was 55,800,191), the same as before the R24 swap; measured with helpers/user-dreadnought.cjs design(C) on the runtime of scripts/update-ship-examples.cjs loadRuntime (computeStats S and profile p, as this test reads them): was 0.373399 *//* 2026-12-17 R24 turret swap (user「新モデルの容積に従う」): the test ship's turrets now follow the R24 models, its mass 55,800,191 t (was 55,793,920, +0.011%), so agility 0.373399 (was 0.373445) *//* #135 was 0.36781423079755343: the ship flies at 1,116.84 G *//* 2026-12-10 #102 (expectation changed): was .9 (the cap) at the old test ship's 3,047 G; the 12-10 ship's 1,100 G gives .368 (measured) */;near(p.turnRate,0.03394112549695428,'turn rate')/* 2026-12-10 #103 (expectation changed): was .015; the built-in attitude control covers the ship's mass (turnK 1, was .2 with no thrusters) */;assert.equal(S.cls.role,'高速')/* 2026-12-22 #169/#170 (expectation changed; user「推力を修正して」→「機関の推力の式を全艦共通で」,「抵抗はシールド出力で決まるのでは？」,「1 MGLT = 20 m/s」, structure「8 倍」): was 砲戦; over the 3,000 G of the 高速 role, which reads today's G (#97 a) */;
 near(C.designTurnRate({},400,1500),.11*Math.sqrt(1500/3000)*Math.sqrt(1600/400),'a 400 m ship at 1,500 G turns by today\'s 1,500 G, not 1,500 / THRUST_SCALE')/* 2026-12-10 #102 (expectation changed): was 1,500 × THRUST_SCALE (3,000 G at scale 2); at 6.1184 that is 9,178 G, over the turn rate's cap (.24) */;near(C.sublightMGLT(3000*TS),2.57*Math.pow(3000,.42)/3/* 2026-12-22 #169: the rule of thumb keeps the third of 2026-12-10 #102; MOTION_RESISTANCE itself no longer has a deployedK */,'the assumed MGLT keeps its scale, a third for the deployed resistance (2026-12-10 #102, physics review)');
 const core=fs.readFileSync(path.join(root,'js/core.js'),'utf8'),app=fs.readFileSync(path.join(root,'js/app.js'),'utf8');
 assert.doesNotMatch(core,/S\.accelG >= 3000\*THRUST_SCALE/);assert.doesNotMatch(core,/S\.accelG>=4000\*THRUST_SCALE/);assert.doesNotMatch(core,/Math\.max\(1,G\/THRUST_SCALE/);assert.doesNotMatch(core,/agility: clamp\(S\.accelG \/ THRUST_SCALE/);assert.doesNotMatch(app,/Math\.max\(1,g\/C\.THRUST_SCALE/);
 assert.match(core,/2070\*Math\.pow\(G\/THRUST_SCALE/);assert.doesNotMatch(app,/accelG\s*\/\s*C\.THRUST_SCALE/)/* 2026-12-29 (expectation changed; user 「性能の六角形のグラフは今のシステムに即してないのでは？」): the design screen's speed bar on the old scale is gone, its hexagon shows the figures the battle reads (docs/stat-hexagon-2026-12-28.md) */;
});

test('D: a craft record saved before the doubling keeps the speed its G gave, a record saved after is marked; the corner speed follows the thrust (#97 a)',()=>{
 /* physics and high-effort reviews 2026-12-09 (second round): craftSpeed reads today's G, and a record with no blueprint and no power profile holds the G it was saved with and no mark — it read 0.79 of its speed (3,700 G: 2,070 -> 1,635 m/s). Figures of main 269cebde (probe oldcraft.cjs): 2,070, 2,360 and 3,088 m/s */
 const reg=(g,extra={})=>R.CRAFT[R.registerDesignCraft({name:'Old craft '+g+JSON.stringify(extra),dims:[12,9,3],craft:{role:'fighter',speed:2000,accelG:g,aa:1,strike:20,gun:20,armor:1,crew:1,...extra}})].speed;
 /* 2026-12-10 #102 (expectation changed, physics review): the rule-of-thumb speed is a third (the deployed resistance 3x): 2,070, 2,360 and 3,088 m/s are 690, 787 and 1,029 */assert.equal(reg(3700),690);assert.equal(reg(5441),787);assert.equal(reg(12000),1029);assert.equal(reg(3700*C.THRUST_SCALE,{thrustScale:C.THRUST_SCALE}),690,'a marked record is read on its own scale');assert.equal(reg(7400,{thrustScale:2}),690,'2026-12-10 #102: a record marked at the old scale of 2 is read on that scale (THRUST_SCALE / 2)');{const two=C.cleanDesignCraft({name:'Two',dims:[12,9,3],craft:{role:'fighter',speed:2000,accelG:7400,accelLoaded:7000,thrustScale:2,aa:1,strike:20,gun:20,armor:1,crew:1}}),again=C.cleanDesignCraft(JSON.parse(JSON.stringify(two)));assert.equal(two.craft.thrustScale,2,'the mark of 2 is kept (regression review 2026-12-10)');assert.deepEqual(JSON.parse(JSON.stringify(again)),JSON.parse(JSON.stringify(two)),'cleaned again it reads the same');}
 const core=fs.readFileSync(path.join(root,'js/core.js'),'utf8');assert.match(core,/accelG:Math\.round\(G\),thrustScale:THRUST_SCALE/,'a new snapshot carries the mark');{const old=C.cleanDesignCraft({name:'Old',dims:[12,9,3],craft:{role:'fighter',speed:2000,accelG:3700,aa:1,strike:20,gun:20,armor:1,crew:1}}),now=C.cleanDesignCraft({name:'Now',dims:[12,9,3],craft:{role:'fighter',speed:2000,accelG:Math.round(3700*C.THRUST_SCALE),thrustScale:C.THRUST_SCALE,aa:1,strike:20,gun:20,armor:1,crew:1}})/* 2026-12-10 #102 (expectation changed): 3,700 G saved before the doubling is 3,700 × THRUST_SCALE now (was 7,400 at scale 2) */;assert.equal(old.craft.accelG,3700);assert.equal(old.craft.thrustScale,undefined,'an old record is kept as it was saved');assert.equal(now.craft.accelG,Math.round(3700*C.THRUST_SCALE));assert.equal(now.craft.thrustScale,C.THRUST_SCALE);assert.equal(old.craft.speed,now.craft.speed);assert.deepEqual(JSON.parse(JSON.stringify(C.cleanDesignCraft(now))),JSON.parse(JSON.stringify(now)),'read again it is the same');}
 near(C.cornerSpeed({p:{accel:16,turnRate:.24}}),16/.24/5,1e-12,'the corner speed reads today\'s acceleration (2026-12-10 #97 a)')/* 2026-12-22 #184 (expectation changed): was 16/.24. A profile's accel is on the battle's scale, which went from 1/500 to 1/100 for a quicker stop (user「5倍速く」); the fight keeps the speed it had */;
 {const only=C.cleanDesignCraft({name:'Loaded only',dims:[12,9,3],craft:{role:'fighter',speed:2000,speedLoaded:1800,accelLoaded:6000,thrustScale:C.THRUST_SCALE,aa:1,strike:20,gun:20,armor:1,crew:1}});assert.equal(only.craft.thrustScale,C.THRUST_SCALE,'a marked record with accelLoaded alone keeps its mark');assert.deepEqual(JSON.parse(JSON.stringify(C.cleanDesignCraft(only))),JSON.parse(JSON.stringify(only)));}
});
