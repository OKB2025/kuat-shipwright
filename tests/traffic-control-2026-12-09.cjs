// 2026-12-09 #97 (user spec「通常空間の管制速度・跳躍禁止圏・突入・推力の改定」), stage A: the jump-exclusion zone (the place where the
// summed gravity of the scene's bodies is 0.7 m/s² or more), the controlled speed of a stowed ship (100 km/s inside the zone, 140 km/s
// outside, or its fuel-best cruise where that is less), the plan that has a ship at 100 km/s where it crosses into the zone, a ship
// faster than the control braking with its thrust, and the figures the design screen shows. The hyperspace entry, the stowed braking
// before deploying, the return from hyperspace at the controlled speed and the thrust scale are later stages (docs/traffic-control-2026-12-09.md).
// Run: node --test tests/traffic-control-2026-12-09.cjs
'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),{test}=require('node:test');
const root=path.resolve(process.env.KS_TEST_ROOT||path.join(__dirname,'..')),rt=require(path.join(root,'scripts/update-ship-examples.cjs')).loadRuntime(root),{C,R}=rt;
const D=require('./helpers/user-dreadnought.cjs');let made=null;const design=()=>made||(made=D.design(C));
const T=C.TRAFFIC_CONTROL,near=(a,b,rel,msg)=>assert.ok(Math.abs(a-b)<=rel*Math.max(Math.abs(a),Math.abs(b)),`${msg||''} ${a} vs ${b}`);
const planet=(R0=6e6,extra={})=>({center:[0,-(R0+2e5),0],bodyRadius:R0,moons:[],radius:5e7,...extra});
const unit=stowed=>{const u=C.fleetUnit('a','nebulonb',design().profile,0);u.stowed=!!stowed;u.maneuver=0;u.turnUse=0;u.hyperE=1e40;u.velocity=[0,0,0];return u;};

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
 const room=1e5,p=plan(ring+room,[-1.2e5,0,0]);near(p,Math.sqrt(1e10+2*(acc*.5)*room),1e-3,'inbound near the boundary: what braking with half its thrust takes off by the boundary');assert.ok(p>100e3&&p<140e3);
 near(plan(ring+1,[-1.2e5,0,0]),100e3,1e-4,'at the boundary: the zone\'s speed');
 let last=Infinity;for(const d of [2e6,1e6,5e5,2e5,5e4,1e3]){const q=plan(ring+d,[-1.2e5,0,0]);assert.ok(q<=last+1e-6,'it falls as the boundary nears');last=q;}
 assert.ok(plan(ring+2e5,[-1.2e5,0,0])<C.controlledSpeedPlan(s,[ring+2e5,0,0],[-1.2e5,0,0],acc*4,0),'more thrust, a later slowing');
 assert.equal(C.controlledSpeedPlan(s,[ring+2e5,0,0],[0,0,1.2e5],acc,0)>=p,true,'passing by, not toward it: no sooner');
});

test('a ship\'s speed limit: deployed its top speed; stowed the control or its fuel-best cruise, whichever is less — its own speed no longer raises it',()=>{
 const d=unit(false),u=unit(true),top=u.p.maxSpeed,cr=C.groupCruise([u],u);assert.equal(C.unitSpeedLimit(d),top);assert.equal(C.unitSpeedLimit(d,100e3),top,'deployed: the control does not apply');
 assert.ok(cr.speedMps>T.laneSpeedMps,'this ship\'s fuel-best cruise is over the control: '+cr.speedMps);assert.equal(C.unitSpeedLimit(u),T.laneSpeedMps);assert.equal(C.unitSpeedLimit(u,100e3),100e3);assert.equal(C.unitSpeedLimit(u,NaN),T.laneSpeedMps);
 u.velocity=[5e5,0,0];assert.equal(C.unitSpeedLimit(u),T.laneSpeedMps,'a ship at 500 km/s has the same limit (2026-12-08 it was its own speed)');
 assert.ok(C.unitSpeedLimit(u,50)>=top,'never under its deployed top speed');
});

test('the design\'s cruise figure is held to the lane\'s 140 km/s, with the range and the times at that speed, and keeps the fuel-best speed beside it',()=>{
 const {S}=design(),w=S.wakeCruise;assert.equal(w.controlled,true);assert.equal(w.speedMps,T.laneSpeedMps);assert.ok(w.freeSpeedMps>1e6,'its fuel-best speed: '+w.freeSpeedMps);
 const b={massKg:w.massKg,accelMps2:w.accelerationMps2,fullFuelW:w.fullFuelW,idleFuelW:w.idleFuelW};near(w.rangeM,C.cruiseRange(b,S.fuel.capacityJ,T.laneSpeedMps,0),1e-9);
 near(w.resistanceMps2,C.wakeResistanceAccel(w.massKg,T.laneSpeedMps),1e-12);near(w.throttle,w.resistanceMps2/w.accelerationMps2,1e-12);assert.ok(w.rangeM>2e10&&w.rangeM<2.3e10,'2.16 × 10¹⁰ m: '+w.rangeM);
 /* a design whose fuel-best cruise is under the control is not marked */
 const lo=C.designCruise(design().profile,{capacityKnown:true,capacityJ:S.fuel.capacityJ*1e-4});if(lo&&lo.freeSpeedMps<=T.laneSpeedMps){assert.equal(lo.controlled,false);assert.equal(lo.speedMps,lo.freeSpeedMps);}
 const app=fs.readFileSync(path.join(root,'js/app.js'),'utf8'),en=fs.readFileSync(path.join(root,'js/lang-en.js'),'utf8');
 for(const k of ['巡航速度（シールド収納・管制）','跳躍禁止圏','管制速度まで減速中']){assert.ok(app.includes(k),'app.js: '+k);assert.ok(en.includes(k),'lang-en.js: '+k);}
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
 const p=design().profile,own={design:'own',air:[],ground:[],troops:0},w=R.createWorld({region:'kuat',seed:13,sensors:false,designs:[{key:'own',name:'Own',p,info:{capital:false,sensor:1}},{key:'enemy',name:'Enemy',p:JSON.parse(JSON.stringify(p)),info:{capital:false,sensor:1}}],sides:[{faction:'rebel',ai:false},{faction:'empire',ai:false}],fleets:[[own],[{design:'enemy',air:[],ground:[],troops:0}]]});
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
 u._accFull=12000;u._accSig=C.stowedDriveState(u).sig;assert.equal(C.stowedUsableAccel(u,acc0),12000);u.maneuver=.01;assert.equal(C.stowedUsableAccel(u,acc0),12000,'the throttle is no part of it');
 u._thrGov=.5;assert.equal(C.stowedUsableAccel(u,acc0),6000,'what the heat lets through is');u._thrCap=.25;assert.equal(C.stowedUsableAccel(u,acc0),3000);
 near(C.arrivalSpeed(u,acc0,1e6,1,0),Math.sqrt(3000*1e6),1e-9,'the figure the arrival is planned with');
});

test('the trial: the flown ship, stowed, is cut off at the controlled speed, brakes when over it, and is left alone deployed, as a craft or running up a jump',()=>{
 const vm=require('node:vm'),app=fs.readFileSync(path.join(root,'js/app.js'),'utf8'),m=/function trialControlAccel\s*\(/.exec(app);assert.ok(m);let src=null;for(let i=app.indexOf('}',m.index);i>=0;i=app.indexOf('}',i+1)){const s=app.slice(m.index,i+1);try{new vm.Script(s);src=s;break;}catch{}}assert.ok(src);
 const tvSrc=/const tv=\{[^\n]*\};/.exec(app);assert.ok(tvSrc,'the trial\'s vector helper');
 const ctx=vm.createContext({C,trial:{P:[0,0,0],V:[0,0,0]},scene:null});vm.runInContext(tvSrc[0]+'const trialScene=()=>scene;'+src+';globalThis.go=trialControlAccel;globalThis.T=trial;',ctx);
 const u=unit(true),motion={acc:14000,acc0:14000},go=(V,acc,dt=.05)=>{ctx.T.V=V;return [...ctx.go(u,acc,motion,dt)];};
 assert.deepEqual(go([5e4,0,0],[14000,0,0]),[14000,0,0],'under the control: the thrust as ordered');assert.equal(ctx.T.controlSpeed,T.laneSpeedMps);assert.equal(ctx.T.controlBrake,false);
 const edge=go([T.laneSpeedMps-100,0,0],[14000,0,0]);near(edge[0],100/.05,1e-9,'what brings it to the control this step, no more');assert.deepEqual(go([T.laneSpeedMps-100,0,0],[0,0,9000]),[0,0,9000],'thrust across its way is not cut');
 const over=go([2e5,0,0],[14000,0,0]);assert.equal(over[0],-14000,'over it: its engines against its way');assert.equal(ctx.T.controlBrake,true);
 // 2026-12-09 browser check and regression review: trialStep clears trial.warn after the governor has run, and the other warnings of the
 // step test it, so the governor's notice set there either never showed or hid them. It is the HUD's last candidate after trial.warn.
 assert.equal(ctx.T.warn,undefined,'the governor leaves trial.warn alone');assert.match(app,/\|\|trial\.warn\|\|\(trial\.controlBrake\?'管制速度まで減速中':''\)/,'the HUD shows the notice after the step\'s own warnings');
 assert.match(app,/Object\.assign\(trial,\{controlBrake:false,controlSpeed:null/,'a restart clears the governor\'s state');assert.match(app,/if\(unit\?\.out\)\{trial\.controlBrake=false;trial\.controlSpeed=null;\}/,'a ship out of action is not shown as braking');
 const nearly=go([T.laneSpeedMps+200,0,0],[14000,0,0]);near(nearly[0],-200/.05,1e-9,'no more braking than the excess');
 ctx.scene=planet();ctx.T.P=[0,0,0];go([5e4,0,0],[1,0,0]);assert.equal(ctx.T.controlSpeed,T.controlledSpeedMps,'inside the zone: 100 km/s');assert.equal(go([1.2e5,0,0],[14000,0,0])[0],-14000);ctx.scene=null;
 for(const [k,set,unset] of [['a jump being run up',()=>{ctx.T.jump={phase:'spool'};},()=>{ctx.T.jump=null;}],['a craft',()=>{ctx.T.craft=true;},()=>{ctx.T.craft=false;}],['the fleet game\'s pilot view',()=>{ctx.T.rts=true;},()=>{ctx.T.rts=false;}]]){set();assert.deepEqual(go([3e5,0,0],[14000,0,0]),[14000,0,0],k);unset();}
 u.stowed=false;assert.deepEqual(go([3e5,0,0],[14000,0,0]),[14000,0,0],'deployed');
});

// Regression review 2026-12-09: the trial's cruise row showed the uncapped figure (1,088 km/s) while the governor held the ship at 100.
test('the trial\'s cruise row: under traffic control it shows the controlled speed of where the ship is',()=>{
 const vm=require('node:vm'),app=fs.readFileSync(path.join(root,'js/app.js'),'utf8'),fn=app.slice(app.indexOf('function trialCruiseHTML('),app.indexOf('function trialReset('));
 const u=unit(true),ctx=vm.createContext({C,trial:{V:[1e5,0,0],escorts:[],controlSpeed:1e5},tv:{len:v=>Math.hypot(...v)},escortSystemsUnit:()=>null,cruiseSpeedText:v=>Math.round(v/1000)+' km/s'});vm.runInContext(fn+';globalThis.row=trialCruiseHTML;globalThis.T=trial;',ctx);
 const held=ctx.row(u);assert.match(held,/data-trial-control/);assert.match(held,/巡航速度（管制速度）/);assert.match(held,/> 100 km\/s</);assert.match(held,/class="ok"/,'at the controlled speed');
 ctx.T.controlSpeed=null;const free=ctx.row(u);assert.doesNotMatch(free,/data-trial-control/);assert.match(free,/最も遠くへ行ける速度/);assert.match(free,/> 1[01]\d\d km\/s</,free)/* the fuel-best speed with the way it has (1,088 km/s from rest) */;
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
 const p=design().profile,own=()=>({design:'own',air:[],ground:[],troops:0}),w=R.createWorld({region:'kuat',seed:13,sensors:false,designs:[{key:'own',name:'Own',p,info:{capital:false,sensor:1}},{key:'enemy',name:'Enemy',p:JSON.parse(JSON.stringify(p)),info:{capital:false,sensor:1}}],sides:[{faction:'rebel',ai:false},{faction:'empire',ai:false}],fleets:[[own(),own(),own()],[{design:'enemy',air:[],ground:[],troops:0}]]});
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
  const own={design:'own',air:[],ground:[],troops:0},w=R.createWorld({region:'kuat',seed:13,sensors:false,designs:[{key:'own',name:'Own',p,info:{capital:false,sensor:1}},{key:'enemy',name:'Enemy',p:JSON.parse(JSON.stringify(p)),info:{capital:false,sensor:1}}],sides:[{faction:'rebel',ai:false},{faction:'empire',ai:false}],fleets:[[own],[{design:'enemy',air:[],ground:[],troops:0}]]});
  const u=[...w.units.values()].find(x=>x.side===0),scene=R.systemScene(w,u.sys),p0=[...u.pos],dir=[Math.cos(u.yaw),0,Math.sin(u.yaw)],out=[p0[0]+dir[0]*3e7,p0[1],p0[2]+dir[2]*3e7];u.hyperE=1e40;if(prep)prep(u);
  const leg=(goal,steps)=>{R.orderUnit(w,u.id,{type:'move',point:goal,stow:'stow'});let was=C.inJumpExclusion(scene,u.pos),cross=null,top=0,inTop=0;for(let i=0;i<steps;i++){if(each)each(u);R.tick(w,.25);const now=C.inJumpExclusion(scene,u.pos),v=C.len(u.velocity);top=Math.max(top,v);if(now&&!was)cross=v;if(now&&was)inTop=Math.max(inTop,v);was=now;if(i>50&&v<1&&C.len(C.sub(u.pos,goal))<2e5)break;}return {top,cross,inTop};};
  leg(out,6000);assert.ok(C.len(C.sub(u.pos,out))<2e5,tag+': out at the mark');const b=leg(p0,12000);
  assert.ok(b.top>=T.laneSpeedMps*.999,`${tag}: it ran at the lane's speed: ${b.top}`);assert.ok(b.cross!=null&&b.cross<=T.controlledSpeedMps+bound,`${tag}: at the crossing ${b.cross}`);assert.ok(b.inTop<=T.controlledSpeedMps+1/* measured 100,000.0003 m/s: the step after the crossing ends its braking */,`${tag}: inside ${b.inTop}`);assert.ok(C.len(C.sub(u.pos,p0))<2e5,tag+': back');
 }
});
