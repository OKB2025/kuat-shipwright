// 2026-12-07 Q-7 (docs/judgment-audit-2026-12-04.md; user: 物理の停止は本当の位置で判定する): coming out of hyperspace, a convoy of the
// other side really in a ship's way stops it there in an emergency, whether or not the side knows of it. A convoy the side knows of
// still bounds the stop where the side holds it to be (arrivalLine), so with a right estimate the group stops short of it and nothing
// changes; with an estimate that is off, the ship used to pass through the convoy's true place without stopping.
// tests/hyperspace-space-rules.cjs covers the same rules on the cr90 example and cannot run while there are no examples (since
// 2026-12-05); this file flies the user's Dreadnought-class (see below).
const fs=require('node:fs'),path=require('node:path'),zlib=require('node:zlib'),assert=require('node:assert/strict'),{test}=require('node:test');
const root=path.resolve(process.env.KS_TEST_ROOT||path.join(__dirname,'..')),{C,R}=require(path.join(root,'scripts/update-ship-examples.cjs')).loadRuntime(root);
// 2026-12-09: the Dreadnought-class the user rebuilt (tests/helpers/user-dreadnought.cjs), in place of the old example (user 2026-12-08「旧作例を使った試験はやめて」).
const design=()=>({profile:require('./helpers/user-dreadnought.cjs').design(C).profile});
function world(){
 const p=design().profile,w=R.createWorld({region:'kuat',seed:5,sensors:true,designs:[{key:'own',name:'Own',p,info:{capital:false,sensor:1}},{key:'enemy',name:'Enemy',p:JSON.parse(JSON.stringify(p)),info:{capital:false,sensor:1}}],sides:[{faction:'rebel',ai:false},{faction:'empire',ai:false}],fleets:[[{design:'own',air:[],ground:[],troops:0}],[{design:'enemy',air:[],ground:[],troops:0}]]});
 const [u,e]=[...w.units.values()],g=[...w.groups.values()].find(q=>q.units.includes(u.id)),h=[...w.groups.values()].find(q=>q.units.includes(e.id)),home=w.sector.systems.findIndex(s=>s.gal==='kuat');
 return {w,u,e,g,h,home};
}
const put=(w,g,u,sys,pos)=>{g.sys=sys;g.transit=null;g.inbound=null;g.order={type:'hold'};Object.assign(u,{sys,pos,velocity:[0,0,0],warp:null,jump:null});};
// The own group waits in a neighbouring system; the enemy convoy sits on the line the group comes in by, 2,000 km from the centre.
// `known`: null (the side does not know of it) or the distance along the line where the side holds it to be.
function arrive(known){
 const {w,u,e,g,h,home}=world(),other=w.sector.systems[home].links.map(i=>w.sector.edges[i]).map(q=>q.a===home?q.b:q.a)[0];put(w,g,u,other,[0,0,0]);
 const a=w.sector.systems[other].pos,b=w.sector.systems[home].pos,dir=C.norm([a[0]-b[0],0,a[1]-b[1]]);put(w,h,e,home,[dir[0]*2e6,0,dir[2]*2e6]);
 if(known!=null){w.sides[0].tc=w.sides[0].tc||new Map();w.sides[0].tc.set(e.id,{sys:home,st:2,cap:2,pos:[dir[0]*known,0,dir[2]*known],t:w.time});}
 const o=R.arrivalOptions(w,g.id,home);R.setArrival(w,g.id,{stop:70000});g.transit={to:home,from:other,path:[other,home]};R.arriveGroup(w,g);
 return {w,u,e,g,o,t:u.pos[0]*dir[0]+u.pos[2]*dir[2],heat:C.heatOf(u)};
}
test('a known convoy whose estimate is right bounds the stop and causes no emergency stop; the ship comes to rest at the stop, short of it',()=>{
 const r=arrive(2e6);assert.ok(Math.abs(r.o.min-(2e6+R.HYPER_SPACE.shortOf))<1,'the stop is bounded short of where the side holds it: '+r.o.min);
 /* 2026-12-10 #102 (expectation changed): the ship comes out where the enemy is (and found) at the controlled speed, deployed, short of its
    stop by the way the shield's resistance takes (physics review FAIL 3) — 89 km for the 12-10 ship — and the resistance brings it to rest at
    the stop. Before, its way was the longer of that and its stowed braking way (1,550 km), which did not fit in the room and left it at rest
    at the stop itself; the check was that it came out there. Now: it comes out by its way and comes to rest at the stop, short of the convoy. */
 const stop=2e6+R.HYPER_SPACE.shortOf,back=r.g.arriveVel?C.len(r.g.arriveVel.ahead):0;assert.ok(back>1e4,'it comes out by the resistance\'s way: '+back);assert.ok(Math.abs(r.t-(stop+back))<2000,'out short of its stop by that way: '+r.t);assert.equal(C.shieldStowed(r.u),false,'deployed');
 assert.equal(r.u.emergencyStop,undefined);assert.equal(r.g.emergencyStop,undefined);assert.ok(r.heat.qJ<r.heat.capacityJ*.5);
 const dir=C.norm([r.u.velocity[0],0,r.u.velocity[2]]),along=()=>-(r.u.pos[0]*dir[0]+r.u.pos[2]*dir[2]);let rest=null;for(let i=0;i<1200;i++){for(const v of [r.u,r.e])v.order={...v.order,fire:false}/* 2026-12-21 #169 (fixture changed): the last way, at a top speed of 1,540 m/s, takes minutes in the convoy's gun reach (it is the same warship); neither side fires here */;R.tick(r.w,.25);if(C.len(r.u.velocity)<=20/* 2026-12-21 #169 (changed): was its top speed × 1.05 (20 m/s); that top speed is 1,540 m/s now, and its way from there is long: read when it is slow, as before */){rest=along();break;}}
 assert.ok(rest!=null,'down to its top speed');assert.ok(Math.abs(rest-stop)<5000,'at its stop: '+Math.round(rest));assert.ok(rest>2e6,'short of the convoy');assert.equal(r.u.emergencyStop,undefined,'no emergency on the way in');
});
test('a known convoy held to be deeper in than it is: the ship meets it at its true place and stops there in an emergency (Q-7)',()=>{
 const r=arrive(1e6);assert.ok(Math.abs(r.o.min-(1e6+R.HYPER_SPACE.shortOf))<1,'the side holds it at 1,000 km, so the stop may be chosen down to there: '+r.o.min);
 assert.ok(Math.abs(r.t-2e6)<2000,'stops at the convoy\'s true place (its line runs through his hull: they collide), not at the chosen stop past it: '+r.t);
 assert.equal(r.u.emergencyStop,r.w.time);assert.equal(r.g.emergencyStop?.by,r.e.id);assert.ok(Math.abs(r.heat.qJ/r.heat.capacityJ-R.HYPER_SPACE.heat)<1e-9,'heat at '+R.HYPER_SPACE.heat);
 assert.equal(C.len(r.u.velocity),0);assert.equal(r.u.shield,0,'its shield is gone');assert.ok(r.w.events.some(v=>/緊急離脱し、急減速/.test(v.text)))/* 2026-12-28 the proofread wording (#337; it was 緊急停止) */;
});
test('a known convoy held to be further out than it is (beyond the true place) does not stop a group that stops short of the estimate',()=>{
 const r=arrive(3e6);assert.ok(r.t>=3e6,'stops short of where the side holds it: '+r.t);assert.equal(r.u.emergencyStop,undefined);
});
test('a convoy the side does not know of stops the ship at it',()=>{
 const r=arrive(null);assert.equal(r.o.min<1e6,true,'an unknown convoy does not bound the stop: '+r.o.min);
 assert.ok(Math.abs(r.t-2e6)<2000,'stops at the convoy (its line runs through his hull): '+r.t);assert.equal(r.u.emergencyStop,r.w.time);
});
