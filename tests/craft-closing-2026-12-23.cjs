// 2026-12-23 (measured while answering the user's「2bは何故撃墜されない？」). The battle acceleration was made five times as quick on 2026-12-22 (#184, user
// 「5倍速く」, asked how quickly a ship stops). Craft then reached their cruise, thousands of m/s, before they were near: in a turning fight they dashed past
// each other, and on a run at a ship they circled it at 5.6 km or more and never let a round go. They close at the speed the earlier acceleration takes off
// in the way left (Core.closingSpeed). A strike craft's field also kept the bearing it was launched on, away from the ship it was sent against
// (docs/shield-redesign-spec-2026-11-29.md: 航空機は…無ければ自機の目標).
// Run: node --test tests/craft-closing-2026-12-23.cjs
'use strict';
const fs=require('node:fs'),path=require('node:path'),zlib=require('node:zlib'),assert=require('node:assert/strict'),{test}=require('node:test');
const root=path.resolve(process.env.KS_TEST_ROOT||path.join(__dirname,'..')),{C,data}=require(path.join(root,'scripts/update-ship-examples.cjs')).loadRuntime(root),plain=x=>JSON.parse(JSON.stringify(x));
/* The power for turning still follows the thrust per watt from before #170, which raised it 6.16 times: with it the craft shut down for heat after two minutes
   of turning, whatever their speed. Its own correction changes stored figures and comes with their next rebuild; the craft of these tests have it already
   (k is 1 once the rate itself is corrected). */
const k=5e14*6.1184/C.THRUST_SCALE/(C.THRUSTER.powerWPerM3/C.THRUSTER.supportTPerM3);
const made={};function craft(key){if(!made[key]){const s=C.deserialize(JSON.parse(zlib.gunzipSync(fs.readFileSync(path.join(root,'data/examples',key,'design.json.gz'))))),p=plain(C.fleetProfile(C.computeStats(s),s.name,s)),g=p.grid,less=g.attitude*(1-k);
 g.attitude-=less;g.fixed-=less;for(const r of g.fixedLoads)if(r.id==='hotel')r.weight-=less;for(const r of g.powerPaths)if(r.to==='hotel')r.cap-=less;made[key]=p;}return plain(made[key]);}
const face=(u,t)=>{const d=C.norm(C.sub(t.pos,u.pos));return Math.acos(Math.min(1,Math.max(-1,C.dot(u.shieldFace,d))))*180/Math.PI;};

test('a craft closes at a speed it can take off again before the fight, and never above its cruise',()=>{
 for(const key of ['x_wing_remodel','tie_ln_remodel']){const p=craft(key),u=C.fleetUnit('u',key,p,0),t=C.fleetUnit('t',key,craft(key),1),near=C.CRAFT_DOGFIGHT.outside,a=p.accel*.2/* the acceleration before #184 */,at=km=>{u.pos=[0,0,0];u.yaw=0;u.velocity=[100,0,0];t.pos=[km*1000,0,0];t.yaw=Math.PI;t.velocity=[-100,0,0];return C.dogfightSpeed(u,t,0,km*1000);},corner=C.cornerSpeed(u);
  for(const km of [4,6,10,20]){const v=at(km),want=Math.min(C.craftCruiseSpeed(u),Math.sqrt(corner*corner+2*a*(km*1000-near)));assert.ok(Math.abs(v-want)<1e-6*want,`${key} at ${km} km: ${v} instead of ${want}`);assert.ok((v*v-corner*corner)/(2*p.accel)<=(km*1000-near)*.2+1e-6,'a fifth of the way left is enough to take it off');}
  assert.equal(at(5000),C.craftCruiseSpeed(u),'far off: its cruise');assert.equal(at(near/1000-.1),corner,'inside: the turning speed');}
});

test('a run at a ship comes down to the speed of the pass, and the bow can come onto the ship',()=>{
 const p=craft('x_wing_remodel'),u=C.fleetUnit('u','x',p,0),t=C.fleetUnit('t','venator',plain(data.designs.venator.p),1);t.pos=[0,0,0];u.order={...u.order,type:'attack',target:'t'};const w=p.turnRate,run=(km,deg)=>{u.pos=[-km*1000,0,0];return C.passRunSpeed(u,t,km*1000,deg*Math.PI/180,w);};
 u.pos=[-2900,0,0];const pass=C.craftWantSpeed(u,t);assert.ok(Math.abs(run(3,0)-pass)<1e-6*pass,'at 3 km: the speed of the pass');
 for(const km of [6,12,30]){assert.ok(run(km,0)>pass&&run(km,0)<=C.craftCruiseSpeed(u));for(const deg of [45,90]){const v=run(km,deg);assert.ok(v<=Math.max(pass,.5*w*km*1000/Math.sin(deg*Math.PI/180))*1.000001,`${km} km, ${deg}°: ${v} m/s turns in a circle of ${v/w} m`);}}
});

test('a strike: the craft face their field at the ship they are sent against, let every round go and come home through its point defence',()=>{
 /* 2026-12-25 #209 (user「作例はこれを使って」, KUAT_Fleet_R69.zip): was the Dreadnaught. Its hangar compartment no longer touches the deck with the hatch in the delivered design, so only the 4 X-wings standing on
    the deck go out (the design screen says so: deck-feed); what is tested here is the craft's flight. The Victory, a carrier of about the same rank, has its 12 out after 12 s; the first strike is home at about 280 s, before a second goes out. */
 const home=C.fleetUnit('h','victory',plain(data.designs.victory.p),0),foe=C.fleetUnit('s','munificent',plain(data.designs.munificent.p),1);home.pos=[-60000,0,0];foe.pos=[0,0,0];foe.yaw=Math.PI;foe.order={...foe.order,type:'hold',fire:true,launch:false};
 const B=C.fleetBattle([home,foe],true);B.seed=3;C.fleetAirSetup(B,[{home:'h',type:'dsnX',count:12}],{dsnX:{p:craft('x_wing_remodel'),liftSpare:0}},{});
 let checked=0;for(let i=0;i<4*290;i++){home.order={...home.order,type:'hold',fire:true};C.fleetTick(B,.25,{});for(const u of B.units)if(u.sortie&&!u.dead&&!u.out&&u.order.type==='move'&&!u.dockCorridor){const d=C.len(C.sub(u.pos,foe.pos));if(d>20000&&d<25000){checked++;assert.ok(face(u,foe)<5,`${u.id} at ${d|0} m: its field is ${face(u,foe)|0}° off the ship`);}}}
 const L=B.air.log,lost=B.units.filter(u=>u.sortie&&(u.dead||u.out)).length;assert.ok(checked>20,'craft on their way in were looked at: '+checked);assert.equal(L.launched[0],12);assert.ok(L.released[0]>=40,'rounds let go: '+L.released[0]);assert.ok(L.landed[0]>=10,'home again: '+L.landed[0]);assert.ok(lost<=2,'lost: '+lost);
});
