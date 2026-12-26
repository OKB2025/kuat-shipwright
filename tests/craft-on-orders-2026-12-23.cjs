// 2026-12-23 (#184). Craft on orders in the fleet battle, found while checking PR #237. A craft's thrust acts along its bow and was never astern, while its
// speed was planned as if it could brake: it ran kilometres past its mark, flew into the ship at rest it was to keep with (14 of 16 bearings with the
// accelerations of 2026-12-22, 2 of 16 before), and never came up with a ship under way. User, 2026-12-16:「近づくと自動で減速するのではなく逆噴射で減速して艦に
// 近づき、トラクタービームで捕捉されて回収」「相対速度を合わせて侵入」. Some craft also flew on at a few hundredths of their thrust, a unit flying straight on was
// judged to have left the aim point by its own way in the step, and dive bombers turned over too near their target for their speed.
// Run: node --test tests/craft-on-orders-2026-12-23.cjs
'use strict';
const fs=require('node:fs'),path=require('node:path'),zlib=require('node:zlib'),assert=require('node:assert/strict'),{test}=require('node:test');
const root=path.resolve(process.env.KS_TEST_ROOT||path.join(__dirname,'..')),{C,data}=require(path.join(root,'scripts/update-ship-examples.cjs')).loadRuntime(root),plain=x=>JSON.parse(JSON.stringify(x));
/* the craft with their turning power by today's thrust per watt, as in tests/craft-closing-2026-12-23.cjs (k is 1 once the rate itself is corrected) */
const k=5e14*6.1184/C.THRUST_SCALE/(C.THRUSTER.powerWPerM3/C.THRUSTER.supportTPerM3);
const made={};function craft(key){if(!made[key]){const s=C.deserialize(JSON.parse(zlib.gunzipSync(fs.readFileSync(path.join(root,'data/examples',key,'design.json.gz'))))),p=plain(C.fleetProfile(C.computeStats(s),s.name,s)),g=p.grid,less=g.attitude*(1-k);
 g.attitude-=less;g.fixed-=less;for(const r of g.fixedLoads)if(r.id==='hotel')r.weight-=less;for(const r of g.powerPaths)if(r.to==='hotel')r.cap-=less;made[key]=p;}return plain(made[key]);}
const ship=key=>plain(data.designs[key].p),len=C.len,sub=C.sub;
const far=()=>{const z=C.fleetUnit('z','munificent',ship('munificent'),1);z.pos=[9e5,0,1e6];z.order={...z.order,type:'hold',fire:false};return z;};
const battle=us=>{const B=C.fleetBattle(us,true);B.seed=3;return B;},unit=(B,id)=>B.units.find(u=>u.id===id);

test('a craft flying straight uses the thrust its order asks for',()=>{
 for(const key of ['hyena_bomber_remodel','v_wing_remodel','x_wing_remodel']){const u=C.fleetUnit('u',key,craft(key),0);u.pos=[0,0,0];u.yaw=0;u.order={...u.order,type:'move',point:[2e6,0,0],fire:false,dash:true};const B=battle([u,far()]);
  for(let i=0;i<240;i++)C.fleetTick(B,.25,{});const x=unit(B,'u');assert.ok(len(x.velocity)>.8*x.p.maxSpeed,`${key}: ${len(x.velocity)|0} m/s after a minute, of ${x.p.maxSpeed|0}`);}
});

test('a craft sent to a place brakes with reverse thrust and stays there',()=>{
 for(const key of ['x_wing_remodel','tie_ln_remodel'])for(const D of [1e4,3e4]){const u=C.fleetUnit('u',key,craft(key),0);u.pos=[0,0,0];u.yaw=0;u.order={...u.order,type:'move',point:[D,0,0],fire:false};const B=battle([u,far()]);let past=0,there=null;
  for(let i=0;i<240;i++){C.fleetTick(B,.25,{});const x=unit(B,'u');past=Math.max(past,x.pos[0]-D);if(there==null&&Math.abs(x.pos[0]-D)<100&&len(x.velocity)<10)there=(i+1)/4;}
  assert.ok(past<100,`${key}, ${D/1000} km: ${past|0} m past its mark`);assert.ok(there!=null&&there<45,`${key}, ${D/1000} km: at rest there after ${there} s`);}
});

test('a craft takes its station on a ship from any side, at rest or under way, goes round the hull and keeps up with it',()=>{
 for(const v of [0,900])for(let b=0;b<8;b++){const u=C.fleetUnit('u','x',craft('x_wing_remodel'),0),h=C.fleetUnit('h','venator',ship('venator'),0),a=b*Math.PI/4;u.pos=[8e3*Math.cos(a),0,8e3*Math.sin(a)];u.yaw=a+Math.PI;u.velocity=[v,0,0];u.order={...u.order,type:'escort',target:'h',fire:false};
  h.pos=[0,0,0];h.velocity=[v,0,0];h.order=v?{...h.order,type:'move',point:[3e6,0,0],fire:false}:{...h.order,type:'hold',fire:false};const B=battle([u,h,far()]);let off=0;
  for(let i=0;i<4*75;i++){C.fleetTick(B,.25,{});const x=unit(B,'u');assert.ok(x&&!x.dead,`from ${b*45}° at a ship at ${v} m/s: lost after ${(i+1)/4} s (${x?.fate})`);if(i>=4*60)off=Math.max(off,len(sub(x.pos,unit(B,'h').pos)));}
  assert.ok(off<2000,`from ${b*45}°, ship at ${v} m/s: ${off|0} m off its ship in the second minute`);}
});

test('a unit that holds its course sits on the aim point in the running battle, as one at rest',()=>{
 const u=C.fleetUnit('u','venator',ship('venator'),0),c=C.fleetUnit('c','x',craft('x_wing_remodel'),0);u.pos=[0,0,0];c.pos=[0,3000,0];for(const x of [u,c]){x.yaw=0;x.order={...x.order,type:'move',point:[3e6,x.pos[1],0],fire:false,dash:x===c};}
 const B=battle([u,c,far()]);for(let i=0;i<4*70;i++)C.fleetTick(B,.25,{});
 for(const id of ['u','c']){const x=unit(B,id),off=C.gunAimOffset(x,3000,1200);assert.ok(len(x.velocity)>1000);assert.ok(off&&len(off)<.02*len(x.velocity),`${id} at ${len(x.velocity)|0} m/s is judged ${off&&len(off)|0} m off the aim point (its way in a step: ${len(x.velocity)*.25|0} m)`);}
});

test('against craft the point defence\'s bolt makes up for the fivefold acceleration: a dodge is worth what it was',()=>{
 const p=craft('x_wing_remodel'),big={...p,cls:{...p.cls,craft:false},hf:null/* 2026-12-26 (user「ABAで」: ships are judged by their real outline): without its height field this stand-in with a ship's bolt keeps the craft's own shadow, so only the bolt differs */},x={pos:[0,0,0]},d=1500,at=(q,a)=>{const t=C.fleetUnit('t','x',plain(q),1),T=10;t._trackT=T;t._track=[];for(let i=0;i<=1000;i++){const w=Math.max(0,i/100-T+3);t._track.push({t:i/100,pos:[d,.5*a*(w*w-9),0]/* it ends abeam, seen from the same side whatever it pulled */,vel:[0,a*w,0]});}t.pos=t._track.at(-1).pos.slice();return C.pointDefenseHitChance(x,t,d,2e4);};
 const still=at(p,0),before=at(big,60),now=at(p,300);assert.ok(still>before&&before>0,`${still} ${before}`);assert.ok(Math.abs(now/before-1)<.12,`five times the acceleration: ${now} instead of ${before}`);assert.ok(at(big,300)<before*.5,'(a ship\'s are judged by the bolt itself)');
});

test('dive bombers turn over far enough out for their speed, and their bombs strike the ship',()=>{
 for(const key of ['tie_sa','btl_b']){const home=C.fleetUnit('h','venator',ship('venator'),0),foe=C.fleetUnit('s','recusant',ship('recusant'),1);home.pos=[-4e4,0,0];foe.pos=[0,0,0];foe.yaw=Math.PI/2;home.order={...home.order,type:'hold',fire:false};foe.order={...foe.order,type:'hold',fire:false,autoPointDefense:false};
  const B=battle([home,foe]),planet={center:[0,-(6.12e6+160000),0],radius:6.12e6};C.fleetAirSetup(B,[{home:'h',type:key,count:2}],{[key]:{p:craft(key),liftSpare:0}},{first:[true,false]});const let_go=new Map();
  for(let i=0;i<4*110;i++){C.fleetTick(B,.25,{planet});for(const m of B.missiles||[])if(m.kind==='bomb'&&m.ballistic&&!let_go.has(m)){const way=sub(foe.pos,m.pos);let_go.set(m,Math.acos(Math.min(1,C.dot(C.norm(way),C.norm(m.vel))))*180/Math.PI);}}
  assert.ok(let_go.size>=2,`${key}: ${let_go.size} salvos let go in the dive`);for(const [m,off] of let_go){assert.ok(off<3,`${key}: let go ${off.toFixed(0)}° off the ship`);assert.ok(!m.lost,`${key}: struck`);}}
});
