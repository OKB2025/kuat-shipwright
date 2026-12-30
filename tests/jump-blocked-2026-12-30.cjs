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
// user「ハイパースペース内を走ってるなら敵艦の位置を通っても無視できる。ぶつかるのは入る前の加速する時と出た時の減速が効かない時」
test('only where it runs in real space is it told of an enemy or stopped by him: the burst (94,000 km) and the way in from the edge; in hyperspace, in the systems it passes, he is nothing to it',()=>{
 assert.ok(Math.abs(R.BURST_WAY-9.37e7)<1e5);
 for(const [t,bars] of [[R.BURST_WAY-1e6,true],[R.BURST_WAY+1e6,false]]){const {w,u,e,g,h,home,other,v,right}=world(1,false);put(g,u,home,at(v,-4.7e7,right,0));put(h,e,home,at(v,t-4.7e7,right,4000));assert.equal(R.jumpWarnings(w,g.id,other).some(q=>q.kind==='fleet'),bars,'at '+t);}
 const {w,u,e,g,h}=world(1,false),n=w.sector.systems.length;let path=null;for(let a=0;a<n&&!path;a++)for(let b=0;b<n&&!path;b++){const p=a!==b&&R.routeItinerary(w.sector,a,b)?.segments;if(p?.length===1&&p[0].path.length===3)path=p[0].path;}assert.ok(path,'a jump that passes a system');
 const [from,mid,to]=path,S=w.sector.systems,v=C.norm([S[to].pos[0]-S[mid].pos[0],0,S[to].pos[1]-S[mid].pos[1]]),fw=C.norm([S[mid].pos[0]-S[from].pos[0],0,S[mid].pos[1]-S[from].pos[1]]);
 put(g,u,from,[0,0,0]);u.yaw=Math.atan2(fw[2],fw[0]);put(h,e,mid,at(v,0,[-v[2],0,v[0]],0));assert.equal(R.jumpWarnings(w,g.id,to).length,0);
 start(w,g,[u],to);for(let i=0;i<200&&u.sys!=null;i++)R.tick(w,.05);assert.equal(u.sys,null);assert.equal(g.transit.path.join(),path.join());for(let i=0;i<4e5&&u.sys==null;i++){g.transit&&(w.time=Math.max(w.time,g.transit.t1-1));R.tick(w,.25);if(u.sys===mid)break;}assert.equal(u.sys,to);assert.equal(u.emergencyStop,undefined);
});
// user「不自然にカメラ移動があるのは何故？」: the view went to him in one picture, and the ship herself was gone from it for half a second.
test('the eye goes round to the one in the way in one sweep, from where it was, without a jump, and has him in the picture; a hand on the view ends it',()=>{
 const app=require('node:fs').readFileSync(path.join(root,'js/app.js'),'utf8'),vm=require('node:vm'),i=app.indexOf('const HALT_TURN='),j=app.indexOf('function trialCamera(dt){',i);assert.ok(i>0&&j>i);
 const tv={add:(a,b,k=1)=>a.map((x,n)=>x+b[n]*k),sub:(a,b)=>a.map((x,n)=>x-b[n]),scale:(a,k)=>a.map(x=>x*k),dot:C.dot,len:C.len,norm:C.norm};
 for(const pos of [[2000,0,-2400],[2500,300,1500],[3000,-200,0]])for(const hand of [false,true]){
  const u={id:'a',side:0,sys:1,pos:[0,0,0],emergencyStop:10,warp:{t:.1},p:{len:1436}},e={id:'e',side:1,sys:1,pos,p:{len:1600}},m={id:'b',side:0,sys:1,pos:[-300,0,2400],p:{len:1200}},units=[u,e,m],w={time:10.1,units:new Map(units.map(x=>[x.id,x]))},trial={battle:{rts:true,spectate:true,follow:'a',followSq:null},rts:{w,sys:1},jump:{follow:true,arrived:true,halted:2.6,phase:'tunnel',uid:'a',to:[0,0,0]},P:[-9e6,0,0],camF:[1,0,0,0,1,0,0,0,1]};
  const cx=vm.createContext({performance:{now:()=>5000},Math,Map,trial,tv,C,R:{systemUnits:()=>units,fighting:()=>true,alive:()=>true},voy3DSeen:()=>true,spaceWorld:x=>x.pos,trialApplyT:(F,x)=>x,trialCamRange:r=>r});vm.runInContext(app.slice(i,j)+';this.o={haltLook,haltLookAt,haltTurnStep};',cx);assert.equal(cx.o.haltLookAt({id:'zz'}),false);
  const c={th:Math.PI,ph:1.54,r:2700},was=[];cx.o.haltLook();assert.equal(trial.haltTurn,undefined,'not in the tunnel');trial.jump.phase='exit';
  for(let k=0;k<120;k++){if(k===30){trial.jump=null;trial.P=[0,0,0];u.warp=null;}cx.o.haltLook();/* the battle opens: its own turn to him, which cut the view over, is left to the sweep */if(k===32){assert.equal(cx.o.haltLookAt({id:'e'}),true);}if(hand&&k===40)c.th+=.1;const b=[c.th,c.ph,c.r];cx.o.haltTurnStep(c,1/30);assert.ok(Math.abs(c.th-b[0])<.07&&Math.abs(c.ph-b[1])<.02&&c.r/b[2]<1.03,'no jump at '+k);was.push(c.th);if(hand&&k>=40){assert.equal(trial.haltTurn??null,null);assert.equal(c.th,b[0]);}}
  if(!hand){trial.battle.haltSeen=null;assert.equal(cx.o.haltLookAt({id:'e'}),true,'where he was not seen before');assert.ok(trial.haltTurn);trial.haltTurn=null;w.time=30;assert.equal(cx.o.haltLookAt({id:'e'}),false,'long after it the battle turns as ever');}
  if(hand)continue;assert.equal(trial.haltTurn,null);assert.equal(trial.haltCalm,6600,'no hit card over him for a moment');const s=Math.sin(c.ph),eye=[c.r*s*Math.cos(c.th),c.r*Math.cos(c.ph),c.r*s*Math.sin(c.th)],a=C.norm(C.scale?C.scale(eye,-1):eye.map(x=>-x)),b=C.norm(C.sub(pos,eye));assert.ok(Math.acos(C.dot(a,b))<.6,'he is in the picture');assert.ok(c.r>2700,'and it has drawn back');}
 // and the deck that comes up at the end of the ride does not shift the eye in one picture either
 {const a=app.indexOf('const DECK_LEAN = '),b=app.indexOf('\n',app.indexOf('function planRide(',a)),st={on:false},trial={camF:[1,0,0,0,1,0,0,0,1]},q=vm.createContext({Math,trial,tv,C:{clamp:(x,l,h)=>Math.min(h,Math.max(l,x))},deckOn:()=>st.on,PLAN:{open:false},TRIAL_CAM_LIFT:.2,trialCol:(F,i)=>F.slice(i*3,i*3+3),deckRaise(){}});vm.runInContext(app.slice(a,b)+';this.f=planRide;',q);
  const y=[];for(let i=0;i<90;i++){if(i===20)st.on=true;const cam={r:2700,target:[0,540,0]};q.f(cam,1/30);y.push(cam.target[1]);}assert.equal(y[19],540);assert.ok(Math.abs(y[89]-162)<1e-6);assert.ok(y.every((v,i)=>!i||Math.abs(v-y[i-1])<14),'no step');}
 {const i=app.indexOf('function hitcamStep('),j=app.indexOf('\nfunction ',i),el={hidden:false,querySelector:()=>{throw Error('drawn');}},hud={querySelector:()=>el,classList:{toggle(){}}},trial={hitcam:{queue:[{at:900}],cur:null,at:0,last:0},haltTurn:{}},q=vm.createContext({$:()=>hud,trial,HITCAM_DUR:3});vm.runInContext(app.slice(i,j)+'\n;this.f=hitcamStep;',q);q.f(1000);assert.equal(el.hidden,true);trial.haltTurn=null;trial.haltCalm=2000;q.f(1500);assert.equal(el.hidden,true);assert.equal(trial.hitcam.queue.length,1,'it waits');assert.throws(()=>q.f(2100),/drawn/);}
 assert.ok(/for \(const id of j\.with\) \(B\.came \|\|= new Set\(\)\)\.add\(id\)/.test(app),'who came out with the ride does not come out again');
});
