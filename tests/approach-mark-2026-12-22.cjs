// 2026-12-22 #169 (review): with the resistance of the shield's output a ship reaches far higher speeds than it can turn at; it slows for its mark (approachTurnSpeed),
// stowed or deployed, in the fleet battle and on the strategic map, comes round for a near mark, and gets into a dock from beside or behind its mouth.
'use strict';
const assert=require('node:assert/strict'),{test}=require('node:test'),path=require('node:path');
const root=process.env.KS_TEST_ROOT||path.resolve(__dirname,'..'),{C,R,data}=require('../scripts/update-ship-examples.cjs').loadRuntime(root);
const plain=x=>JSON.parse(JSON.stringify(x));
const order=(k,pt,stow,yaw=0,seconds=400)=>{const p=plain(data.designs[k].p),u=C.fleetUnit('a',k,p,0);u.pos=[0,0,0];u.yaw=yaw;u.order={...u.order,type:'move',point:pt,stow};const b=C.fleetBattle([u],true);b.seed=3;let still=0;for(let i=0;i<seconds*4&&still<40/* at rest for ten seconds */;i++){C.fleetTick(b,.25);still=i>40&&C.len(u.velocity)<.01&&Math.abs(C.fleetAngle?C.fleetAngle(u.yaw-(u._y??1e9)):u.yaw-(u._y??1e9))<1e-9?still+1:0;u._y=u.yaw;}return {left:C.len(C.sub(u.pos,pt)),v:C.len(u.velocity)};};
test('a deployed ship goes to a near mark abeam and astern of it',()=>{
 for(const pt of [[0,0,300],[-450,0,50],[0,0,600],[-700,0,0]]){const q=order('dreadnaught',pt,'deploy');assert.ok(q.left<5&&q.v<1,`${pt}: ${q.left} m left at ${q.v} m/s`);}
});
test('a stowed ship comes to rest at its mark and does not circle it',()=>{
 for(const pt of [[0,0,1500],[-3000,0,0],[0,0,10000]]){const q=order('dreadnaught',pt,'stow',0,600);assert.ok(q.v<1,`${pt}: still under way at ${q.v} m/s`);assert.ok(q.left<500/* SHIELD_STOW.arriveM: stowed it holds its bow for the last metres, as since 2026-12-08 */,`${pt}: ${q.left} m left`);}
});
// 2026-12-22 #185 (user「シールド収納、展開ボタンがあるので再展開ボタンは要らない」): run here on a bundled ship too, since the same expectation in shield-redesign.cjs stands behind a ship that is gone.
test('there is no order to refill the shield: automatic, hold, stow and deploy are the orders',()=>{
 const d=data.designs.dreadnaught,w=R.createWorld({mode:'test',sensors:false,convoyMode:false,designs:[{key:'g',p:plain(d.p),info:{...d.info}}],sides:[{faction:'empire',ai:false},{faction:'rebel',ai:false}],fleets:[[{design:'g'}],[]]}),u=[...w.units.values()][0],g=[...w.groups.values()].find(q=>q.units.includes(u.id));
 assert.equal(R.orderGroup(w,g.id,{shield:'refill'}),false);assert.equal(R.orderGroup(w,g.id,{shield:'hold'}),true);assert.equal(u.order.shield,'hold');assert.equal(R.orderGroup(w,g.id,{shield:'auto'}),true);assert.equal(R.orderGroup(w,g.id,{stow:'stow'}),true);assert.equal(R.orderGroup(w,g.id,{stow:'deploy'}),true);
 const x=C.fleetUnit('a','g',plain(d.p),0);x.shieldMax=100;x.shield=100;x.order={...x.order,shield:'refill'};assert.equal(C.shieldRefillWanted(x,100),false,'an order kept in an older record counts as automatic: a full field is not refilled');
});
// 2026-12-28 (user「タップしないと動かないのではなく基本的には巡航速度で動いて」): there, a group goes round its mark at cruising speed (docs/idle-cruise-2026-12-28.md); told to stand by, it comes to rest.
test('a task group at peace comes to its mark on the strategic map, goes round it, and comes to rest when it is told to stand by',()=>{
 const d=data.designs.dreadnaught,w=R.createWorld({mode:'test',sensors:false,convoyMode:false,designs:[{key:'g',p:plain(d.p),info:{...d.info}}],sides:[{faction:'empire',ai:false},{faction:'rebel',ai:false}],fleets:[[{design:'g'},{design:'g'},{design:'g'}],[]]});
 const us=[...w.units.values()],g=[...w.groups.values()].find(q=>q.units.includes(us[0].id));R.orderGroup(w,g.id,{type:'move',point:[us[0].pos[0]-20000,0,us[0].pos[2]+5000]});
 let near=Infinity;for(let i=0;i<1600;i++){R.tick(w,.25);if(g.loiter)near=Math.min(near,i*.25);}assert.ok(near<400&&us.every(u=>C.len(C.sub(u.pos,g.order.point))<2.5*g.loiter.r),'it is at its mark');R.orderGroup(w,g.id,{type:'hold'});
 let still=0;for(let i=0;i<3600&&still<40;i++){R.tick(w,.25);still=i>400&&us.every(u=>C.len(u.velocity)<1)?still+1:0;}for(const u of us)assert.ok(C.len(u.velocity)<5,`${u.id} still runs at ${C.len(u.velocity)} m/s after 15 minutes`);
});
test('a ship sent to dock from beside or behind the mouth gets in',()=>{
 const M={hatchId:99,p:[3000,0,0],n:[1,0,0],ax:[0,0,1],o:[1500,800],r:1,in:[1750,0,0],d:1250,sl:0,bs:[2500,1000,1600]};
 for(const [pos,yaw] of [[[4200,0,0],0],[[4200,0,700],Math.PI/2],[[-3000,0,3000],0]]){const hp=plain(data.designs.dreadnaught.p);hp.mouths=[plain(M)];hp.len=6000;const h=C.fleetUnit('h','h',hp,0);h.order={...h.order,type:'hold',fire:false};
  const g=C.fleetUnit('g','g',plain(data.designs.dreadnaught.p),0);g.pos=pos.slice();g.yaw=yaw;g.order={...g.order,type:'dock',target:'h',fire:false};const b=C.fleetBattle([h,g],false);b.seed=3;let t=0;for(;t<400&&!g.docked;t+=.25)C.fleetTick(b,.25,{});assert.ok(g.docked,`from ${pos}: not in after ${t} s`);}
});
test('stowed escorts of a holding ship come to rest at their stations',()=>{
 const g=C.fleetUnit('g','dreadnaught',plain(data.designs.dreadnaught.p),0);g.pos=[0,0,0];g.order={...g.order,type:'hold',stow:'stow'};const es=['dreadnaught','munificent'].map((k,i)=>{const e=C.fleetUnit('e'+i,k,plain(data.designs[k].p),0);e.pos=[-3000-1500*i,0,i?2000:-2000];e.order={...e.order,type:'escort',target:'g',stow:'stow'};return e;});
 const b=C.fleetBattle([g,...es],true);b.seed=4;let still=0;for(let i=0;i<1200&&still<40;i++){C.fleetTick(b,.25);still=i>40&&es.every(e=>C.len(e.velocity)<.1)?still+1:0;}
 for(const e of es){const d=C.len(C.sub(e.pos,C.escortStation(e,g,null,es.indexOf(e),es.length)));assert.ok(still>=40&&d<500,`${e.key}: ${d} m off its station at ${C.len(e.velocity)} m/s`);}
});
