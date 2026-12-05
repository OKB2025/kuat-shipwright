// 2026-12-04 Q-15 (user「それを踏まえての動きができるはず。相対速度の速いすれ違いは自殺行為になるので映画のワンシーンのようにゆっくり交差する形に
// なるはずだ」; the main field turns 30°/s): a ship under the AI takes way off so that each enemy ship's bearing turns no faster than its field
// follows (Core.shieldCrossCap), in the fleet battle (fleetTick, also the AI ships of the flown trial) and on the strategic map (Rts moveShips).
// Before, the hammerhead and the CR-90 went by 49–55 m apart at about 200 m/s and the fields trailed the other ship by 70–98°; on the map both
// sank at 37.25 s, in the fleet battle the hammerhead at 36.5 s (docs/benchmarks/judgments-2026-12-04, Q-15).
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict'),{test}=require('node:test');
const root=path.resolve(process.env.KS_TEST_ROOT||path.join(__dirname,'..')),cx=vm.createContext({console:{log(){},warn(){},error(){}}});
for(const f of ['data/reference.js','data/imperial2.js','data/fleet.js','js/core.js'])vm.runInContext(fs.readFileSync(path.join(root,f),'utf8'),cx,{filename:f});
const {C,R,F}=vm.runInContext('({C:Core,R:Rts,F:YardFleetData})',cx),plain=v=>JSON.parse(JSON.stringify(v)),near=(a,b,e=1e-6)=>assert.ok(Math.abs(a-b)<=e*Math.max(1,Math.abs(a),Math.abs(b)),`${a} != ${b}`);
const W=C.SHIELD_CROSS.k*C.SHIELD_FIELD.faceTurnRad,ship={p:{cls:{}}},craft={p:{cls:{craft:true}}};
const at=(base,pos,velocity=[0,0,0],id='f')=>({...base,id,pos,velocity});
const lagDeg=(x,y)=>{const f=x.shieldFace;if(!f)return 0;const r=C.sub(y.pos,x.pos),d=C.len(r);return Math.acos(Math.max(-1,Math.min(1,C.dot(f,r)/d)))*180/Math.PI;};

test('coming up on an enemy, the relative speed is what can still brake to ω × the miss distance by the nearest point',()=>{
 const u=at(ship,[0,0,0],[0,0,0],'u'),f=at(ship,[1000,0,0]);const out=C.shieldCrossCap(u,[200,0,0],[f],10);
 // head on: miss 0 → minM; the way left 1,000 m; braking at brake × 10 m/s²
 const top=Math.sqrt((W*C.SHIELD_CROSS.minM)**2+2*C.SHIELD_CROSS.brake*10*1000);near(out[0],top);near(out[1],0);near(out[2],0);
 assert.deepEqual(plain(C.shieldCrossCap(u,[200,0,0],[at(ship,[1e5,0,0])],10)),[200,0,0],'far off: full way');
 // 2026-12-05 (physics review 2026-12-04): the stop distance is a floor only while the ship is farther than it. Before, this case put the
 // enemy 1,000 m off with a floor of 6,500 m and expected the full way; inside the floor (a pass, or pushed in) the floor let the bearing turn
 // fast, so the miss decides there now, as with no floor.
 const far=at(ship,[8000,0,0]);assert.deepEqual(plain(C.shieldCrossCap(u,[200,0,0],[far],10,{f:6500})),[200,0,0],'the ship it attacks, beyond where it stops: planned to stop there');
 const inside=C.shieldCrossCap(u,[200,0,0],[f],10,{f:6500});near(inside[0],top);near(inside[1],0);near(inside[2],0);
});
test('a ship only takes way off: one told to hold keeps still, one moving does not speed up to match the enemy',()=>{
 const u=at(ship,[0,0,0],[0,0,0],'u'),f=at(ship,[500,0,0],[-600,0,0]);
 assert.deepEqual(plain(C.shieldCrossCap(u,[0,0,0],[f],10)),[0,0,0],'hold');
 const out=C.shieldCrossCap(u,[50,0,0],[f],10);assert.ok(C.len(out)<=50+1e-9&&out[0]>=0,`at most its own way, never away from its course: ${out}`);
 // the enemy alone is too fast: the share that leaves the least relative speed (here none of its own way toward it)
 near(out[0],0);
});
test('drawing apart, the way across the bearing is held to ω × the distance now',()=>{
 const u=at(ship,[0,0,0],[0,0,0],'u'),f=at(ship,[100,0,0]);const out=C.shieldCrossCap(u,[-10,0,100],[f],10);
 near(out[2],W*100);near(out[0],-10*W*100/100);assert.ok(Math.hypot(out[2])/100<=W+1e-12);
});
test('the braking is planned with the rated acceleration, less what the ship covers before its engines answer; ships out of the fight are left out',()=>{
 // 2026-12-05 (physics re-review): planned with acc (what the engines give at last step's throttle) the cap followed the ship's own throttle,
 // 102↔108 m/s a step at 1 km; with acc0 and two steps' way taken off (lagS = 2 dt) the approach is steady and the pass peak lower
 // (docs/benchmarks/judgments-2026-12-04/q15-review-trials.txt)
 const u=at(ship,[0,0,0],[0,0,0],'u'),f=at(ship,[1000,0,0]),lag=.5,out=C.shieldCrossCap(u,[200,0,0],[f],10,null,lag);
 near(out[0],Math.sqrt((W*C.SHIELD_CROSS.minM)**2+2*C.SHIELD_CROSS.brake*10*(1000-200*lag)),1e-3/* the relative speed is the capped one's: solved for the f that meets it */);
 const core=fs.readFileSync(path.join(root,'js/core.js'),'utf8');
 assert.ok(/want=shieldCrossCap\(old,want,before\.filter\(x=>x\.team!==u\.team&&!x\.out\)[^;]*,acc0,crossFloors,2\*dt/.test(core),'the fleet battle');
 assert.ok(/C\.shieldCrossCap\(u, want, us\.filter\([^;]*!x\.out\), acc0, crossFloors, 2 \* dt/.test(core),'the strategic map');
});
test('a craft is not held, nor held for',()=>{
 assert.deepEqual(plain(C.shieldCrossCap(at(craft,[0,0,0],[0,0,0],'u'),[200,0,0],[at(ship,[300,0,0])],10)),[200,0,0]);
 assert.deepEqual(plain(C.shieldCrossCap(at(ship,[0,0,0],[0,0,0],'u'),[200,0,0],[at(craft,[300,0,0])],10)),[200,0,0]);
});

test('the fleet battle: the hammerhead\'s pass over the CR-90 is slow, the fields keep facing, and neither is lost to it',()=>{
 const a=C.fleetUnit('a','hammerhead',plain(F.designs.hammerhead.p),0),b=C.fleetUnit('b','cr90',plain(F.designs.cr90.p),1);a.pos=[0,0,0];b.pos=[15000,0,0];a.yaw=0;b.yaw=Math.PI;
 a.order={...a.order,type:'attack',target:'b',fire:true};b.order={...b.order,type:'hold',fire:true};const bt=C.fleetBattle([a,b],true);bt.seed=1234;let min=Infinity,lag=0;
 for(let t=0;t<60;t+=.25){C.fleetTick(bt,.25);if(a.dead||b.dead)break;const d=C.len(C.sub(b.pos,a.pos));min=Math.min(min,d);if(d<3000)lag=Math.max(lag,lagDeg(a,b),lagDeg(b,a));}
 assert.ok(!a.dead&&!b.dead,'neither sunk in a minute (the hammerhead sank at 36.5 s before)');assert.ok(min<300,`it still runs in over the hull: ${min.toFixed(0)} m`);assert.ok(lag<30,`fields within ${lag.toFixed(1)}° of the other ship inside 3 km (70° before)`);
});
test('the strategic map: the same pass; the fields keep facing and neither sinks',()=>{
 const da=plain(F.designs.hammerhead),db=plain(F.designs.cr90);da.key='A-hammerhead';db.key='B-cr90';
 const w=R.createWorld({mode:'test',region:'kuat',seed:13,sensors:false,designs:[da,db],sides:[{faction:'rebel',ai:false},{faction:'empire',ai:false}],fleets:[{ctgs:[{name:'c',tgs:[{name:'g',ships:[{design:da.key}]}]}]},[{design:db.key}]]});
 const g=[...w.groups.values()].find(g=>g.side===0),fg=[...w.groups.values()].find(g=>g.side===1),u=w.units.get(g.flag),t=w.units.get(fg.flag);
 fg.sys=u.sys;t.sys=u.sys;t.pos=C.add(u.pos,C.mul([Math.cos(u.yaw),0,Math.sin(u.yaw)],15000));t.yaw=u.yaw+Math.PI;t.velocity=[0,0,0];R.orderGroup(w,fg.id,{type:'hold'});R.orderGroup(w,g.id,{type:'attack',target:t.id});
 let min=Infinity,lag=0;for(let s=0;s<60;s+=.25){R.tick(w,.25);if(!R.alive(u)||!R.alive(t))break;const d=C.len(C.sub(t.pos,u.pos));min=Math.min(min,d);if(d<3000)lag=Math.max(lag,lagDeg(u,t),lagDeg(t,u));}
 assert.ok(R.alive(u)&&R.alive(t),'neither sunk in a minute (both sank at 37.25 s before)');assert.ok(min<300,`it runs in over the hull: ${min.toFixed(0)} m`);assert.ok(lag<30,`fields within ${lag.toFixed(1)}° (98° before)`);
});
// regression review 2026-12-05: a ship the player flies is not held (the callers skip u.manual: fleetTick's moves and Rts moveShips);
// its fast pass stays the player's. Run, not read from the source.
test('a ship the player flies keeps the way the player gives it, in the fleet battle and on the strategic map',()=>{
 // a fast crossing 300 m off the enemy: 400 m/s across the bearing, where the rule allows ω × 300 m (≈ 79 m/s)
 const a=C.fleetUnit('a','hammerhead',plain(F.designs.hammerhead.p),0),b=C.fleetUnit('b','cr90',plain(F.designs.cr90.p),1);a.pos=[0,0,0];b.pos=[300,0,0];a.yaw=Math.PI/2;b.yaw=Math.PI;
 const capped=C.shieldCrossCap({...a,pos:[0,0,0]},[0,0,400],[{...b,pos:[300,0,0],velocity:[0,0,0]}],a.p.propulsion.ratedAccelMps2,null,.5);
 assert.ok(C.len(capped)<=W*300*1.001,`the rule would hold this crossing to ${C.len(capped).toFixed(1)} m/s`);
 a.manual=true;a.velocity=[0,0,400];a.order={...a.order,type:'attack',target:'b',fire:false};b.order={...b.order,type:'hold',fire:false};const bt=C.fleetBattle([a,b],true);bt.seed=7;
 C.fleetTick(bt,.25);assert.deepEqual(plain(a.velocity),[0,0,400],'the battle does not take way off the flown ship');
 const da=plain(F.designs.hammerhead),db=plain(F.designs.cr90);da.key='A-hammerhead';db.key='B-cr90';
 const w=R.createWorld({mode:'test',region:'kuat',seed:13,sensors:false,designs:[da,db],sides:[{faction:'rebel',ai:false},{faction:'empire',ai:false}],fleets:[{ctgs:[{name:'c',tgs:[{name:'g',ships:[{design:da.key}]}]}]},[{design:db.key}]]});
 const g=[...w.groups.values()].find(g=>g.side===0),fg=[...w.groups.values()].find(g=>g.side===1),u=w.units.get(g.flag),t=w.units.get(fg.flag),dir=[Math.cos(u.yaw),0,Math.sin(u.yaw)],across=[-dir[2],0,dir[0]];
 fg.sys=u.sys;t.sys=u.sys;t.pos=C.add(u.pos,C.mul(dir,300));t.yaw=u.yaw+Math.PI;t.velocity=[0,0,0];R.orderGroup(w,fg.id,{type:'hold'});
 const v=C.mul(across,400);u.manual=true;u.velocity=[...v];R.tick(w,.25);assert.deepEqual(plain(u.velocity),plain(v),'the map does not take way off the flown ship');
});
