// 2026-12-30 (user「ハイパースペースに入る時、出る時に未発見の敵や出てきた敵に阻止された場合このように停止してシールドも消失した状態になるように」): docs/jump-blocked-2026-12-30.md.
// A fleet in the way of a ship that goes into hyperspace, or comes out of it, halts it short of itself with its shield gone; one that turns up after the burst has begun does so as well.
const path=require('node:path'),assert=require('node:assert/strict'),{test}=require('node:test');
const root=path.resolve(process.env.KS_TEST_ROOT||path.join(__dirname,'..')),{C,R}=require(path.join(root,'scripts/update-ship-examples.cjs')).loadRuntime(root),H=R.HYPER_SPACE;
const profile=()=>JSON.parse(JSON.stringify(require('./helpers/user-dreadnought.cjs').design(C).profile));
function world(n=1,sensors=true){
 const info={capital:false,sensor:1,hyper:1},own=k=>({design:k,air:[],ground:[],troops:0});
 const w=R.createWorld({region:'kuat',seed:5,sensors,designs:[{key:'own',name:'Own',p:profile(),info},{key:'enemy',name:'Enemy',p:profile(),info}],sides:[{faction:'rebel',ai:false},{faction:'empire',ai:false}],fleets:[[Array.from({length:n},()=>own('own'))].flat(),[own('enemy')]]});
 const us=[...w.units.values()].filter(u=>u.side===0),e=[...w.units.values()].find(u=>u.side===1),g=w.groups.get(us[0].group),h=w.groups.get(e.group),S=w.sector.systems,home=S.findIndex(s=>s.gal==='kuat'),other=S[home].links.map(i=>w.sector.edges[i]).map(q=>q.a===home?q.b:q.a)[0];
 const a=S[home].pos,b=S[other].pos,v=C.norm([b[0]-a[0],0,b[1]-a[1]]);return {w,us,u:us[0],e,g,h,home,other,v,right:[-v[2],0,v[0]]};
}
const put=(g,u,sys,pos)=>{g.sys=sys;g.transit=null;g.inbound=null;g.order={type:'hold',fire:false};Object.assign(u,{sys,pos,velocity:[0,0,0],warp:null,jump:null});u.order={...u.order,fire:false};};
const at=(v,t,right,off)=>[v[0]*t+right[0]*off,0,v[2]*t+right[2]*off];
// off: from the middle of the one to that of the other; at rest he is before it, no hull length and at most 3 km off (what is left of the 3 km by its holding force)
const before=(u,e,off)=>assert.ok(off>(u.p.len+(e.p.width||0))/2&&off<(u.p.len+e.p.len)/2+H.shortOf-H.run*.5,'just short of him: '+off);
function halted(w,u){const h=C.heatOf(u);assert.equal(u.emergencyStop!=null,true,'stopped');assert.equal(C.len(u.velocity),0,'at rest');assert.equal(u.shield,0,'its shield is gone');assert.ok((u.localFieldTT||[]).every(x=>x===0),'the local fields too');assert.equal(u.hyperE,0,'its charge is spent');assert.ok(Math.abs(h.qJ/h.capacityJ-H.heat)<.01,'heat '+h.qJ/h.capacityJ);}
const start=(w,g,us,other)=>{for(const u of us)u.hyperE=C.hyperUnitNeedJ(u);assert.equal(R.orderJump(w,g.id,other).ok,true);g.spool.t=g.spool.need;for(let i=0;i<4*900&&g.spool&&!g.spool.burstStarted;i++)R.tick(w,.05);assert.ok(g.spool?.burstStarted,'the burst has begun');};
test('coming out: an enemy its side does not know of halts it short of him, its shield gone; the shield comes back from nothing, for a ship held at rest too',()=>{
 for(const type of ['hold','auto']){const {w,u,e,g,h,home,other,v,right}=world();put(g,u,other,[0,0,0]);put(h,e,home,at(v,2e6,right,5000));
  g.transit={to:home,from:other,path:[other,home]};R.arriveGroup(w,g);const t=C.dot(u.pos,v);
  before(u,e,t-2e6);halted(w,u);assert.equal(u.hyperImpact,undefined,'no collision');assert.ok(w.events.some(q=>/緊急離脱し、急減速して停止。シールドが消失/.test(q.text)));
  // Held still, a ship that had been hot once had no power for its shield, nor for its guns, for good.
  g.order={type,fire:false};let s=0;for(;s<90&&!(u.shield>=u.shieldMax*.99);s+=.25){R.tick(w,.25);if(s<10)assert.equal(u.shield,0,'not at once');}assert.ok(s<60,`${type}: full again after ${s} s`);assert.ok(C.heatGovernor(u).weapon>.9,type+': its guns too');}
});
// The ship here has the holding force of a Providence; weak: hardly any, as a corvette.
test('going in: an enemy on the line halts it short of him, on its very line too; a ship of little holding force runs into him there',()=>{
 for(const [off,weak] of [[5000,false],[0,false],[0,true]]){const {w,u,e,g,h,home,other,v,right}=world(1,false);put(g,u,home,[0,0,0]);u.yaw=Math.atan2(v[2],v[0]);put(h,e,home,at(v,3e6,right,off));start(w,g,[u],other);if(weak)u.p={...u.p,grid:{...u.p.grid,P:u.p.grid.P/500}};
  for(let i=0;i<60&&!u.emergencyStop;i++)R.tick(w,.05);assert.equal(g.sys,home,'it did not leave');const t=C.dot(u.pos,v);
  if(!weak){halted(w,u);assert.equal(u.hyperImpact,undefined);before(u,e,3e6-t);assert.equal(g.spool,null);assert.ok(w.events.some(q=>/突入を中止し、急減速して停止。シールドが消失/.test(q.text)));}
  else assert.ok(Math.abs(t-3e6)<1500,'at him: '+t);}
});
test('one that turns up in its way after the burst has begun halts it at once; without him it leaves',()=>{
 for(const comes of [true,false]){const {w,u,e,g,h,home,other,v,right}=world(1,false);put(g,u,home,[0,0,0]);u.yaw=Math.atan2(v[2],v[0]);put(h,e,home,at(v,3e7,right,1e6));start(w,g,[u],other);assert.equal(g.spool.block??null,null,'the way is clear as it begins');
  let k=0;for(;k<200&&g.spool&&(u.hyperBurst?.t??0)<.4;k++)R.tick(w,.05);assert.equal(u.emergencyStop,undefined);
  if(comes){const p=C.dot(u.pos,v)+2e7/* further than it runs in one step, inside the system */;put(h,e,home,at(v,p,right,5000));R.tick(w,.05);halted(w,u);assert.equal(g.sys,home);assert.equal(g.spool,null);before(u,e,p-C.dot(u.pos,v));}
  else{for(let i=0;i<200&&g.spool;i++)R.tick(w,.05);assert.notEqual(u.sys,home,'it left');}}
});
test('of a group of which one is gone already, the ship he bars stays behind as a group of its own; the other goes on',()=>{
 const {w,us,e,g,h,home,other,v,right}=world(2,false);assert.ok(us.every(u=>u.group===g.id));us.forEach((u,i)=>{put(g,u,home,at(v,0,right,i*40000));u.yaw=Math.atan2(v[2],v[0]);});put(h,e,home,at(v,3e7,right,-2e6));start(w,g,us,other);
 for(let i=0;i<2000&&us.every(u=>u.sys!=null);i++)R.tick(w,.05);const left=us.find(u=>u.sys==null),stay=us.find(u=>u.sys!=null);assert.ok(left&&stay,'one is gone, one is not');for(let i=0;i<400&&!stay.hyperBurst;i++)R.tick(w,.05);assert.ok(stay.hyperBurst,'the other bursts');
 const lat=C.dot(stay.pos,right);put(h,e,home,at(v,C.dot(stay.pos,v)+4e6,right,lat+5000));R.tick(w,.05);halted(w,stay);assert.notEqual(stay.group,left.group);const q=w.groups.get(stay.group);assert.equal(q.sys,home);assert.deepEqual([...q.units],[stay.id]);assert.equal(q.spool,null);
 for(let i=0;i<200&&w.groups.get(left.group)?.spool;i++)R.tick(w,.05);const gone=w.groups.get(left.group);assert.ok(gone.transit,'the other is on its way');assert.deepEqual([...gone.units],[left.id]);
});
// user「敵艦が出てくるまで遅すぎない？」: a contact was led up through the stages one at a time (SENS.dwell), 8 s until the hull of one 7 km off was drawn and 11 s until he was told what he is.
test('a ship halted by a fleet in its way and that fleet have each other in full sight at once, on arrival and on departure; two that merely meet come to it by degrees as before',()=>{
 const seen=(w,side,x)=>R.contactStage(w,side,x),step=(w,u)=>{for(let i=0;i<400&&(u.warp||u.sprung===true);i++)R.tick(w,.05);};
 {const {w,u,e,g,h,home,other,v,right}=world();put(g,u,other,[0,0,0]);put(h,e,home,at(v,2e6,right,5000));w.sides.forEach(s=>s.tc=new Map());g.transit={to:home,from:other,path:[other,home]};R.arriveGroup(w,g);assert.ok(u.emergencyStop!=null);step(w,u);assert.ok(seen(w,0,e)>=4,'his hull is seen: '+seen(w,0,e));assert.ok(seen(w,1,u)>=4,'and it by him: '+seen(w,1,u));for(let i=0;i<60;i++)R.tick(w,.05);assert.equal(u.sprung,undefined);assert.ok(seen(w,0,e)>=4,'it stays so');}
 {const {w,u,e,g,h,home,other,v,right}=world();put(g,u,home,[0,0,0]);u.yaw=Math.atan2(v[2],v[0]);put(h,e,home,at(v,3e7,right,1e6));start(w,g,[u],other);for(let k=0;k<200&&(u.hyperBurst?.t??0)<.4;k++)R.tick(w,.05);w.sides.forEach(s=>s.tc=new Map());put(h,e,home,at(v,C.dot(u.pos,v)+2e7,right,5000));for(let i=0;i<4&&u.emergencyStop==null;i++)R.tick(w,.05);assert.ok(u.emergencyStop!=null);step(w,u);R.tick(w,.05);assert.ok(seen(w,0,e)>=4&&seen(w,1,u)>=4,`leaving: ${seen(w,0,e)} ${seen(w,1,u)}`);}
 {const {w,u,e,g,h,home,v,right}=world();put(g,u,home,[0,0,0]);put(h,e,home,at(v,9000,right,0));w.sides.forEach(s=>s.tc=new Map());for(let i=0;i<40;i++)R.tick(w,.05);assert.ok(seen(w,0,e)<4,'after 2 s: '+seen(w,0,e));}
});
// user「小型艦の方が停止力が小さいのでギリギリ大型艦がぶつからない調整をして」
test('what halts it short is its holding force: the weaker runs on further and may come to the hull, at the place where the hulls meet; no ship of the line does at any speed of the burst',()=>{
 const p=profile(),u={p},k=C.unitResistanceShare(u);assert.ok(k>0);const full=C.HYPERSPACE_BURST_SPEED_MPS,at=C.hyperspaceBurstSpeed(H.cancelAfter);
 const run=(share,v)=>H.run*share**-H.runForce*(v/at)**H.runSpeed;assert.ok(Math.abs(R.haltRun(u,at)-run(k,at))<1e-6);assert.ok(R.haltRun(u,full)>R.haltRun(u,at));
 for(const share of [1/* Providence */,1.87/* MC75 */,3.6/* Venator, Victory */,9.98/* Imperial */,50/* Lucrehulk */])assert.ok(run(share,full)<H.shortOf,share+' halts short at the full speed of the burst');
 for(const share of [.0001/* Gozanti */,.0063/* Nebulon-B */,.02/* Raider */])assert.ok(run(share,at)>H.shortOf,share+' does not halt in time');
 for(const d of [0,1e5,5e6,9e7])assert.ok(C.hyperspaceBurstSpeedAt(d)<=full);assert.ok(Math.abs(C.hyperspaceBurstSpeedAt(1.25*full*(.4**3-.5*.4**4))-at)<1);
});
test('known in the way: the warning tells of a fleet and of a well, on the way out and where it comes out; 「それでも跳ぶ」 holds the place chosen and ends in the emergency stop, the plain order stops short',()=>{
 {const {w,u,e,g,h,home,other,v,right}=world(1,false);put(g,u,home,[0,0,0]);put(h,e,home,at(v,3e6,right,1e6));assert.equal(R.jumpWarnings(w,g.id,other).length,0,'nothing in the way');e.pos=at(v,3e6,right,4000);const [x]=R.jumpWarnings(w,g.id,other);assert.deepEqual([x.at,x.kind,x.id,x.sys],['leave','fleet',e.id,home]);}
 for(const on of [false,true]){const {w,u,e,g,h,home,other,v,right}=world(1,false);put(g,u,other,[0,0,0]);put(h,e,home,at(v,4e5,right,0));const x=R.jumpWarnings(w,g.id,home).find(q=>q.at==='arrive');assert.deepEqual([x.kind,x.id,x.sys],['fleet',e.id,home]);
  if(on)assert.equal(R.setArrival(w,g.id,{through:true,dest:home}),true);g.sys=null;g.transit={to:home,from:other,path:[other,home]};R.arriveGroup(w,g);assert.equal(u.emergencyStop!=null,on,'emergency stop '+on);if(on)halted(w,u);else assert.ok(C.dot(u.pos,v)>4e5,'short of it');}
});
test('ships that come out one behind the other on one line do not halt in the same place: each behind the one before it',()=>{
 const {w,us,e,g,h,home,other,v,right}=world(3,false);for(const u of us)put(g,u,other,[0,0,0]);g.formation='column';put(h,e,home,at(v,4e5,right,0));R.setArrival(w,g.id,{through:true,dest:home});g.sys=null;g.transit={to:home,from:other,path:[other,home]};R.arriveGroup(w,g);
 assert.ok(us.every(u=>u.emergencyStop!=null),'all are stopped');for(let i=0;i<3;i++)for(let k=0;k<i;k++){const d=C.sub(us[i].pos,us[k].pos),p=us[0].p;assert.ok(Math.abs(C.dot(d,v))>=p.len||Math.abs(C.dot(d,right))>=p.width||Math.abs(d[1])>=p.height,`${i} ${k}: ${d.map(Math.round)}`);}
});
test('a ship that has not come out yet is not there to be hit',()=>{
 const {w,us,u,e,g,h,home,other,v,right}=world(2);for(const x of us)put(g,x,other,[0,0,0]);put(h,e,home,at(v,4e5,right,5000));g.sys=null;g.transit={to:home,from:other,path:[other,home]};R.arriveGroup(w,g);
 const late=us.find(x=>x.warp?.t<0);assert.ok(late,'one is still to come');const before=JSON.stringify([late.sec,late.zi]);const hit=()=>{for(const x of us)x.extra=Object.assign(C.combatIncoming(),{});C.combatAdd(late.extra,late,late.pos,{direct:1e9,shot:1e9});};
 hit();R.tick(w,.05);assert.ok(late.warp?.t<0);assert.equal(JSON.stringify([late.sec,late.zi]),before,'unhurt');
});
