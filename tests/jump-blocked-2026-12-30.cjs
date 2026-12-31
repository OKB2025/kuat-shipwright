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
  const u={id:'a',side:0,sys:1,pos:[0,0,0],emergencyStop:10,warp:{t:.1},p:{len:1436}},e={id:'e',side:1,sys:1,pos,p:{len:1600}},m={id:'b',side:0,sys:1,pos:[-300,0,2400],p:{len:1200}},units=[u,e,m],w={time:10.1,units:new Map(units.map(x=>[x.id,x]))},trial={battle:{rts:true,spectate:true,follow:'a',followSq:null,halt:{left:4}},rts:{w,sys:1},jump:null,P:[-9e6,0,0],camF:[1,0,0,0,1,0,0,0,1]};
  const cx=vm.createContext({performance:{now:()=>5000},Math,Map,trial,tv,C,R:{systemUnits:()=>units,fighting:()=>true,alive:()=>true},voy3DSeen:()=>true,voyInSight:()=>false,spaceWorld:x=>x.pos,trialApplyT:(F,x)=>x,trialCamRange:r=>r});vm.runInContext(app.slice(i,j)+';this.o={haltLook,haltLookAt,haltTurnStep,haltView};',cx);assert.equal(cx.o.haltLookAt({id:'zz'}),false);
  const c={th:Math.PI,ph:1.54,r:2700},was=[];u.warp=null;cx.o.haltLook();assert.equal(trial.haltTurn,undefined,'not while it still rushes');trial.battle.halt.left=2.3;
  for(let k=0;k<120;k++){if(k===30){trial.battle.halt=null;trial.P=[0,0,0];}cx.o.haltLook();/* the battle opens: its own turn to him, which cut the view over, is left to the sweep */if(k===32){assert.equal(cx.o.haltLookAt({id:'e'}),true);}if(hand&&k===40)c.th+=.1;const b=[c.th,c.ph,c.r];cx.o.haltTurnStep(c,1/30);assert.ok(Math.abs(c.th-b[0])<.07&&Math.abs(c.ph-b[1])<.02&&c.r/b[2]<1.03,'no jump at '+k);was.push(c.th);if(hand&&k>=40){assert.equal(trial.haltTurn??null,null);assert.equal(c.th,b[0]);}}
  if(!hand){trial.battle.haltSeen=null;assert.equal(cx.o.haltLookAt({id:'e'}),true,'where he was not seen before');assert.ok(trial.haltTurn);trial.haltTurn=null;w.time=30;assert.equal(cx.o.haltLookAt({id:'e'}),false,'long after it the battle turns as ever');}
  if(hand)continue;assert.equal(trial.haltTurn,null);assert.equal(trial.haltCalm,6600,'no hit card over him for a moment');const s=Math.sin(c.ph),eye=[c.r*s*Math.cos(c.th),c.r*Math.cos(c.ph),c.r*s*Math.sin(c.th)],a=C.norm(C.scale?C.scale(eye,-1):eye.map(x=>-x)),b=C.norm(C.sub(pos,eye));assert.ok(Math.acos(C.dot(a,b))<.6,'he is in the picture');assert.ok(c.r>2700,'and it has drawn back');
  /* out of hyperspace it is the same sweep, made while the eye rushes in: over before the ships come past it, and no hit card until the last of them is in */const v={th:Math.PI,ph:1.54,r:2700};w.time=10.1;trial.jump={to:[0,0,0],S:5};trial.battle.ride=new Map([['a',{off:0}],['b',{off:1.6}]]);cx.o.haltView(u);for(let k=0;k<74;k++)cx.o.haltTurnStep(v,1/30);for(const k of ['th','ph','r'])assert.ok(Math.abs(Math.atan2(Math.sin(v[k]-c[k]),Math.cos(v[k]-c[k])))<1e-6||Math.abs(v[k]-c[k])<1e-6,k);assert.equal(trial.haltTurn,null);assert.ok(Math.abs(trial.haltCalm-5000-(1.6+5-2.4+1.6)*1000)<1e-6);trial.jump=null;cx.o.haltLook();assert.equal(trial.haltTurn,null,'seen');}
 // and the deck that comes up at the end of the ride does not shift the eye in one picture either
 {const a=app.indexOf('const DECK_LEAN = '),b=app.indexOf('\n',app.indexOf('function planRide(',a)),st={on:false},trial={camF:[1,0,0,0,1,0,0,0,1]},q=vm.createContext({Math,trial,tv,C:{clamp:(x,l,h)=>Math.min(h,Math.max(l,x))},deckOn:()=>st.on,PLAN:{open:false},TRIAL_CAM_LIFT:.2,trialCol:(F,i)=>F.slice(i*3,i*3+3),deckRaise(){}});vm.runInContext(app.slice(a,b)+';this.f=planRide;',q);
  const y=[];for(let i=0;i<90;i++){if(i===20)st.on=true;const cam={r:2700,target:[0,540,0]};q.f(cam,1/30);y.push(cam.target[1]);}assert.equal(y[19],540);assert.ok(Math.abs(y[89]-162)<1e-6);assert.ok(y.every((v,i)=>!i||Math.abs(v-y[i-1])<14),'no step');}
 {const i=app.indexOf('function hitcamStep('),j=app.indexOf('\nfunction ',i),el={hidden:false,querySelector:()=>{throw Error('drawn');}},hud={querySelector:()=>el,classList:{toggle(){}}},trial={hitcam:{queue:[{at:900}],cur:null,at:0,last:0},haltTurn:{}},q=vm.createContext({$:()=>hud,trial,HITCAM_DUR:3});vm.runInContext(app.slice(i,j)+'\n;this.f=hitcamStep;',q);q.f(1000);assert.equal(el.hidden,true);trial.haltTurn=null;trial.haltCalm=2000;q.f(1500);assert.equal(el.hidden,true);assert.equal(trial.hitcam.queue.length,1,'it waits');assert.throws(()=>q.f(2100),/drawn/);}
 assert.ok(/\(B\.came \|\|= new Set\(\)\)\.add\(u\.id\)/.test(app),'who came out with the ride does not come out again');
});
// 2026-12-31 user「敵が突然出現してるように見える」「止まり方が急な気がする」「動画を参考に」: the way in as it is seen (js/app.js RIDE, voyRide…). Expected from what they said: never a step in place or speed, a glide that dies away, he who bars
// the way there from far off, the crash seen before it is told.
function ride(){const app=require('node:fs').readFileSync(path.join(root,'js/app.js'),'utf8'),vm=require('node:vm'),cut=(a,b)=>{const i=app.indexOf(a),j=app.indexOf(b,i);assert.ok(i>0&&j>i,a);return app.slice(i,j);},clock={t:0};
 const tv={add:(a,b,k=1)=>a.map((x,n)=>x+b[n]*k),sub:(a,b)=>a.map((x,n)=>x-b[n]),scale:(a,k)=>a.map(x=>x*k),dot:C.dot,len:C.len,norm:C.norm},cx=vm.createContext({performance:{now:()=>clock.t},Math,Map,Set,Number,Infinity,tv,C,R,trial:{on:true,spectate:true},voy:{speed:1},SUBLIGHT:C.HYPERSPACE_BURST_SPEED_MPS,JUMP:{exit:1.1,close:.45},trialTunnelLeft:j=>j.end!=null?j.end-j.t:Infinity,spaceWorld:u=>u.pos,spaceVel:u=>u.velocity||[0,0,0],trialApply:(E,v)=>v,sndAt(){}});
 vm.runInContext(cut('const RIDE={','function trialJumpStep(dt){')+cut('// ---------- the way in, as it is seen','// The followed group as drawn during the ride')+';this.o={RIDE,rideCurve,rideD,rideV,rideAt,voyRideSet,voyRideLeft,voyRideD,voyRideV,voyRideHold,voyRideOn,voyRideCap,voyGlideBegin,voyGlide,voyInSight,trialRevLeft,trialReversion};',cx);return {cx,clock,...cx.o};}
test('the way in: no step in place or speed from half light speed to rest, the last seconds a glide of a few lengths that dies away; the jump of the ship flown ends at the speed it goes on with',()=>{
 const q=ride(),half=C.HYPERSPACE_BURST_SPEED_MPS;for(const L of [117,470,1436,1600,19000]){const c=q.rideCurve(L);assert.equal(q.rideD(c,0),0);assert.equal(q.rideV(c,0),0,'it comes to rest');assert.ok(Math.abs(q.rideV(c,c.T)/half-1)<1e-9);assert.ok(c.T<6);const G=q.rideD(c,q.RIDE.glide);assert.ok(G>=q.RIDE.least&&G<=q.RIDE.most);
  let pd=0,pv=0;for(let s=1/60;s<c.T+.5;s+=1/60){const d=q.rideD(c,s),v=q.rideV(c,s);assert.ok(d>pd&&v>=pv,'always slower, never back');assert.ok(d-pd<=v/60*1.0001+1e-9&&d-pd>=pv/60*.9999-1e-9,'the speed is that of the way');if(s<q.RIDE.glide)assert.ok(v-pv<c.v/20,'no jerk in the glide');else if(s<c.T)assert.ok(v/pv<1.1+.01);pd=d;pv=v;}
  for(const D of [2e3,1e5,3e7])assert.ok(Math.abs(q.rideD(c,q.rideAt(c,D))/D-1)<1e-6);}
 const j=q.cx.trial.jump={phase:'brake',t:0,to:[0,0,0],dir:[1,0,0],v1:200,arrived:true};q.cx.trial.p={len:1436};q.trialReversion();const T=j.curve.T;j.t=T;q.trialReversion();assert.ok(Math.abs(q.cx.trial.vf-200)<1e-6&&Math.abs(q.cx.trial.P[0])<1e-6);j.t=T-.01;q.trialReversion();assert.ok(q.cx.trial.vf<230&&q.cx.trial.P[0]<0&&q.cx.trial.P[0]>-3);
});
test('the battle\'s clock stands while they come in and has run out the drop-out as the followed ship is there; who runs into a hull goes past the others and has way on to the last; of him who bars the way a point is there from far off',()=>{
 const q=ride(),{cx,clock}=q,big={id:'a',side:0,sys:1,pos:[0,0,0],yaw:0,p:{len:1436},emergencyStop:5,warp:{t:0}},small={id:'b',side:0,sys:1,pos:[2500,0,900],yaw:0,p:{len:117},emergencyStop:5,hyperImpact:{by:'e'},warp:{t:0}},late={id:'c',side:0,sys:1,pos:[-300,0,-2000],yaw:0,p:{len:1200},emergencyStop:5,warp:{t:-.75}},w={time:5,acc:.1,units:new Map([big,small,late].map(u=>[u.id,u])),groups:new Map()};
 cx.voy.w=w;const B={rts:true,spectate:true,follow:'a'},T=cx.trial;Object.assign(T,{rts:{w,sys:1},battle:B});q.voyRideSet(B,big,[big,small,late],u=>big.warp.t-u.warp.t);const a=B.ride.get('a'),b=B.ride.get('b'),c=B.ride.get('c'),S=5.2,j=T.jump={follow:true,arrived:true,uid:'a',phase:'tunnel',t:0,end:.4,S,at:0};
 assert.equal(q.voyRideHold(w),0);j.phase='exit';let ran=0,last=null;const dt=1/60;
 for(let t=0;t<S;t+=dt){clock.t=t*1000;j.at=clock.t;if(t<q.RIDE.quiet)j.t=t;else{j.phase='brake';j.t=t-q.RIDE.quiet;}const left=q.trialRevLeft(j);assert.ok(Math.abs(left-(S-t))<1e-9);const h=q.voyRideHold(w);if(left>q.RIDE.out)assert.equal(h,0,'it stands');ran+=h;w.acc+=h;while(w.acc>=.25-1e-9){w.acc-=.25;for(const u of [big,small,late])u.warp.t+=.25;}
  assert.ok(Math.abs(q.voyRideLeft(late,c)-left-.75)<1e-9);const s=q.voyRideLeft(small,b),x=2500-q.voyRideD(b,s),y=-q.voyRideD(a,left);if(left>4)assert.ok(Math.abs(x-y)<60,'level with her as they rush');last=[x,y,q.voyRideV(b,s),q.voyRideV(a,left)];}
 assert.ok(Math.abs(big.warp.t+w.acc-q.RIDE.out)<.03,'and is there with it');assert.ok(ran<=q.RIDE.out);assert.ok(last[0]>2400&&Math.abs(last[1])<1&&last[2]>1000&&last[3]<20);
 j.phase='arrive';assert.equal(q.voyRideHold(w),null);assert.ok(Math.abs(q.voyRideLeft(late,c)-.75)<.03,'the later one goes on without a step');clock.t+=1000;j.phase='brake';assert.equal(q.voyRideHold(w),null,'a picture that stands does not hold the battle');
 T.P=[0,0,0];assert.equal(q.voyInSight({id:'e',type:'x',p:{len:1600},pos:[3e5,0,0]}),true);assert.equal(q.voyInSight({id:'e',type:'x',p:{len:1600},pos:[5e5,0,0]}),false);
 // halted in the burst: from where she was seen, on in the same glide, the clock standing
 T.jump=null;T.P=[-3e7,0,0];w.groups.set('g',{});for(const u of [big,small])Object.assign(u,{group:'g',warp:null});q.voyGlideBegin(big);const at=T.P[0];let p=null;assert.equal(q.voyRideHold(w),0);for(let i=0;i<600&&B.halt;i++){clock.t+=dt*1000;q.voyGlide(big,dt);if(!B.halt)break;if(p==null)assert.ok(T.P[0]>at&&T.P[0]<at+C.HYPERSPACE_BURST_SPEED_MPS*dt*1.1,'on from there');else assert.ok(T.P[0]>=p);p=T.P[0];}assert.ok(!B.halt&&p>-5&&p<=0);
});
// 2026-12-31 the calculation has a shot hit in the step it is fired in, the bolt drawn for it needs its way: what the target suffers shows when the first bolt is there, and at once where two hulls have met.
test('what a ship suffers under fire is shown as the first bolt fired at it is there, from the nearest that fires at it; a collision at once; in a battle of the trial, whose bolts carry their damage, nothing waits',()=>{
 const app=require('node:fs').readFileSync(path.join(root,'js/app.js'),'utf8'),vm=require('node:vm'),i=app.indexOf('function hitLag(u){'),j=app.indexOf('\n}',i)+2,u={id:'e',pos:[0,0,0],p:{len:1600}},near={id:'a',pos:[5500,0,0],p:{len:400},firingAt:'e'},far={id:'b',pos:[0,0,40000],p:{len:400},firingAt:'e'},idle={id:'c',pos:[900,0,0],p:{len:100},firingAt:null},w={time:9},trial={rts:{w},battle:{rts:true,b:{units:[u,near,far,idle]}}},cx=vm.createContext({trial,Math,Number,Infinity,R,C:{len:C.len,sub:C.sub,fleetBoltMps:()=>4500},TRIAL_GUN:{boltSpeed:4500}});vm.runInContext(app.slice(i,j)+';this.f=hitLag;',cx);
 assert.ok(Math.abs(cx.f(u)-(5000/4500+.1)*1000)<1e-6);near.firingAt=null;assert.equal(cx.f(u),3000,'never long: from far off the fire is a stream');u.lastBump={t:9};assert.equal(cx.f(u),0);u.lastBump={t:8.5};assert.equal(cx.f(u),3000);far.firingAt=null;assert.equal(cx.f(u),0,'nobody fires');near.firingAt='e';trial.battle.rts=false;assert.equal(cx.f(u),0);
});
// 2026-12-31 user「敵はシールドつけた状態で置いて」: his shield was full and turned where his bow was; the first salvo from astern met none of it.
test('he who bars the way stands with his shield up and turned to those he halts, wherever his bow is; one far off keeps his',()=>{
 for(const yaw of [0,Math.PI/2,Math.PI]){const {w,u,e,g,h,home,other,v,right}=world();put(g,u,other,[0,0,0]);put(h,e,home,at(v,2e6,right,2500));e.yaw=yaw;e.shieldFace=[-v[0],0,-v[2]].map(x=>-x);
  g.transit={to:home,from:other,path:[other,home]};R.arriveGroup(w,g);assert.equal(u.emergencyStop,w.time);assert.equal(C.shieldStowed(e),false);assert.ok(e.shield>0);assert.ok(C.shieldFaceK(e,u.pos)>3.9,'turned to it: '+C.shieldFaceK(e,u.pos));}
 const {w,u,e,g,h,home,other,v,right}=world();put(g,u,other,[0,0,0]);put(h,e,home,at(v,2e6,right,2500));const far=w.units.get([...w.units.keys()].find(id=>w.units.get(id).side===1&&id!==e.id));if(far){Object.assign(far,{sys:home,pos:at(v,2e6,right,9e5),velocity:[0,0,0],warp:null,shieldFace:[0,1,0]});g.transit={to:home,from:other,path:[other,home]};R.arriveGroup(w,g);assert.deepEqual([...far.shieldFace],[0,1,0]);}
});
// 2026-12-31 user「星が伸びる演出にするのが速度に対して早すぎるのでは？」
test('the stars stretch by the speed alone: points up to four tenths of light speed, their whole length at the half where the tunnel opens; in, out and halted alike',()=>{
 const app=require('node:fs').readFileSync(path.join(root,'js/app.js'),'utf8'),vm=require('node:vm'),i=app.indexOf('const STREAK_FROM='),j=app.indexOf('// The tunnel fades in over',i),trial={},c=299792458,sub=C.HYPERSPACE_BURST_SPEED_MPS;assert.ok(i>0&&j>i);
 const cx=vm.createContext({trial,Math,C,R,LIGHT:c,SUBLIGHT:sub,STREAK:1.9,JUMP:{enter:C.HYPERSPACE_BURST_SECONDS},trialTunnelLeft:()=>Infinity,trialExitSecs:()=>1});vm.runInContext(app.slice(i,j)+';this.f=trialStreak;this.at=streakAt;',cx);
 for(const v of [0,.052,.176,.39,.4])assert.equal(cx.at(v*c),0,v+' of light speed');assert.ok(cx.at(.45*c)>0&&cx.at(.45*c)<1);assert.equal(cx.at(sub),1.9);
 trial.jump={phase:'enter',burst:{}};trial.vf=.3*c;assert.equal(cx.f(),0);trial.vf=sub;assert.equal(cx.f(),1.9);
 trial.jump={phase:'exit',t:0};assert.equal(cx.f(),1.9,'out of the tunnel at its whole length');trial.jump.t=.3;assert.equal(cx.f(),0,'and points again at once');
 trial.jump=null;const u={hyperBurst:{t:.6*C.HYPERSPACE_BURST_SECONDS,duration:C.HYPERSPACE_BURST_SECONDS}};trial.rts={w:{units:new Map([['a',u]])}};trial.battle={spectate:true,follow:'a'};assert.equal(cx.f(),0);u.hyperBurst.t=u.hyperBurst.duration;assert.equal(cx.f(),1.9);
 u.hyperBurst=null;trial.battle.halt={};trial.vf=.2*c;assert.equal(cx.f(),0,'halted before that: none at all');
});
// 2026-12-31 user「艦が伸びる描写もおかしいのでは」
test('no ship is drawn longer than it is, at any speed; the burst of a strategic ship is seen from its first metre and is level with the calculation as it enters; the eye falls behind and catches up',()=>{
 const app=require('node:fs').readFileSync(path.join(root,'js/app.js'),'utf8'),vm=require('node:vm'),cut=(a,b)=>{const i=app.indexOf(a),j=app.indexOf(b,i);assert.ok(i>0&&j>i,a);return app.slice(i,j);};
 for(const m of app.matchAll(/\bstretch ?: ?([^,}\n]+)/g))assert.ok(/^(1|[\d.]+)$/.test(m[1].trim()),'a drawn unit: '+m[0]);assert.doesNotMatch(app,/dead: ?false, ?stretch[,}]/);
 const T=C.HYPERSPACE_BURST_SECONDS,sub=C.HYPERSPACE_BURST_SPEED_MPS,trial={battle:{acc:0}},cx=vm.createContext({trial,Math,Number,C,R,SUBLIGHT:sub,JUMP:{enter:T}});vm.runInContext(cut('const burstSeen=','// The eye falls behind')+cut('const RUN_AHEAD=','function trialAhead(')+';this.o={burstSeen,voyBurstV,burstWay,burstGo,trialAheadStep,RUN_AHEAD};',cx);const {o}=cx,b={t:0,duration:T};
 b.t=R.TICK;assert.equal(o.burstSeen(b),0,'at rest as the calculation has done its first step');let was=0;for(let t=R.TICK;t<T-1e-9;t+=R.TICK)for(let a=0;a<R.TICK-1e-9;a+=1/30){b.t=t;trial.battle.acc=a;const s=o.burstSeen(b);assert.ok(s>=was);was=s;}
 b.t=T;trial.battle.acc=0;assert.equal(o.burstSeen(b),T);assert.ok(Math.abs(o.voyBurstV(b)/sub-1)<1e-9);
 const st=C.hyperspaceBurstStart([0,0,0],[1,0,0]),d=C.hyperspaceBurstStep(null,st,T,{});if(!d.blocked)assert.ok(Math.abs(o.burstWay(T)/d.displacement[0]-1)<1e-6,'the calculation\'s way');
 let g=0;for(let s=0;s<=T;s+=1/30){const w=o.burstGo(s,1600);assert.ok(w>=g&&w<=o.burstWay(s)+1e-6);if(s<.3)assert.ok(w<1600*.5,'it moves off within half its length');g=w;}assert.equal(o.burstGo(T,1600),o.burstWay(T),'with the other before it enters');
 let most=0;for(let i=1;i<=30;i++){o.trialAheadStep('a',1000,sub*i/30,1/30);assert.ok(trial.ahead.d>=most);most=trial.ahead.d;}assert.ok(Math.abs(most-1000*o.RUN_AHEAD)<1);let last=most;for(let i=0;i<90;i++){o.trialAheadStep('a',1000,0,1/30);assert.ok(trial.ahead.d<=last&&last-trial.ahead.d<most*.08);last=trial.ahead.d;}assert.ok(last<10);
});
