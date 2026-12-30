// 2026-12-01 Hyperspace rules of the wider space (handoff 2026-11-20 §4.3–4.5; docs/space-hyperspace-spec-2026-11-30.md §5): no jump at
// or under 80 km or on a gas giant's side of a moon's space; the arrival line shifted, the stop chosen and kept short of what bars
// the way; an emergency stop among a convoy in the way.
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict'),{test}=require('node:test');
const root=path.resolve(process.env.KS_TEST_ROOT||path.join(__dirname,'..')),cx=vm.createContext({console:{log(){},warn(){},error:console.error}});
for(const f of ['data/reference.js','data/imperial2.js','data/fleet.js','js/core.js'])vm.runInContext(fs.readFileSync(path.join(root,f),'utf8'),cx,{filename:f});
const {C,R}=vm.runInContext('({C:Core,R:Rts})',cx),copy=x=>JSON.parse(JSON.stringify(x)),P=copy(vm.runInContext('YardFleetData.designs.cr90.p',cx)),INFO=copy(vm.runInContext('YardFleetData.designs.cr90.info',cx));
function world(region,sensors=false){const w=R.createWorld({region,seed:5,sensors,designs:[{key:'a',name:'A',p:copy(P),info:copy(INFO)}],sides:[{faction:'rebel',ai:false},{faction:'empire',ai:false}],fleets:[[{design:'a',air:[],ground:[],troops:0}],[{design:'a',air:[],ground:[],troops:0}]]});
 const [u,e]=[...w.units.values()],g=[...w.groups.values()].find(q=>q.units.includes(u.id)),h=[...w.groups.values()].find(q=>q.units.includes(e.id)),home=w.sector.systems.findIndex(s=>s.gal===region);return {w,u,e,g,h,home,scene:R.systemScene(w,home)};}
// 2026-12-27 (fixture changed): this file could not run while no CR90 was bundled (2026-12-05 to 27, a known failure as a whole). The CR90 of today takes over an hour to charge its hyperdrive, and
// these are the rules of space and not of the charge (tests/hyper-charge.cjs): the ships are charged when the jump is ordered.
const jump=(w,id,to)=>{for(const u of w.units.values())u.hyperE=C.hyperChargeNeedJ(u.p,0,true);return R.orderJump(w,id,to);};
const put=(w,g,u,sys,pos)=>{g.sys=sys;g.transit=null;g.inbound=null;g.order={type:'hold'};Object.assign(u,{sys,pos,velocity:[0,0,0],warp:null,jump:null});};
test('leaving: barred at or under 80 km over the body, free above it',()=>{
 const {w,u,g,home,scene}=world('kuat');put(w,g,u,home,[0,0,0]);assert.equal(R.jumpBarred(w,u),'jump-exclusion','the battle plane is above 80 km');/* 2026-12-27 (expectation changed; this file ran again): a body's jump-exclusion zone (2026-12-09 #97) reaches past the battle plane; was null */
 const top=scene.center[1]+scene.bodyRadius;u.pos=[0,top+80000,0];assert.equal(R.jumpBarred(w,u),'low-altitude');u.pos=[0,top+80001,0];assert.equal(R.jumpBarred(w,u),'jump-exclusion');
 assert.equal(scene.parentDir,null,'no primary side in a planet\'s own system');
});
test('leaving: in a moon\'s space the half on its gas giant\'s side is barred',()=>{
 const {w,u,g,home,scene}=world('yavin');assert.ok(scene.parentDir);put(w,g,u,home,[scene.parentDir[0]*5000,0,scene.parentDir[2]*5000]);assert.equal(R.jumpBarred(w,u),'primary-side');
 u.pos=[-scene.parentDir[0]*5000,0,-scene.parentDir[2]*5000];assert.equal(R.jumpBarred(w,u),'jump-exclusion');/* 2026-12-27 (expectation changed; this file ran again): a body's jump-exclusion zone (2026-12-09 #97) reaches past the battle plane; was null */
});
test('a barred ship holds the group\'s departure, with the reason',()=>{
 const {w,u,e,g,h,home,scene}=world('kuat');const other=w.sector.systems[home].links.map(i=>w.sector.edges[i]).map(q=>q.a===home?q.b:q.a)[0];put(w,g,u,home,[0,scene.center[1]+scene.bodyRadius+50000-0,0]);put(w,h,e,other,[0,0,0]);
 u.pos=[0,-(Math.max(200000,scene.bodyRadius*.04)-50000),0];assert.equal(R.jumpBarred(w,u),'low-altitude');u.lift=1;
 assert.equal(jump(w,g.id,other).ok,true);for(let i=0;i<8;i++)R.tick(w,.25);const rd=R.groupHyperspaceReadiness(w,g);assert.equal(rd.ready,false);assert.ok(rd.units.some(q=>q.barred==='low-altitude'));assert.ok(!g.spool?.burstStarted);
});
test('arriving: the line can be shifted and the stop chosen; the stop is kept on the near side of the body and inside the edge',()=>{
 const {w,u,e,g,h,home,scene}=world('kuat');const other=w.sector.systems[home].links.map(i=>w.sector.edges[i]).map(q=>q.a===home?q.b:q.a)[0];put(w,g,u,other,[0,0,0]);put(w,h,e,other,[5000,0,0]);
 const o0=R.arrivalOptions(w,g.id,home);assert.equal(o0.stop,R.RULES?.arrive??70000);assert.equal(o0.min,0,'on the centre line it cannot stop beyond the body');assert.ok(Math.abs(o0.edge-scene.radius*R.HYPER_SPACE.edgeInset)<1);
 assert.equal(R.setArrival(w,g.id,{offset:2e7,stop:1e7}),true);const o1=R.arrivalOptions(w,g.id,home);assert.ok(o1.min<0,'clear of the body the line is open to its far side');assert.ok(o1.edge<o0.edge);
 const dir=o1.dir,right=o1.right;g.transit={to:home,from:other,path:[other,home]};R.arriveGroup(w,g);
 const t=u.pos[0]*dir[0]+u.pos[2]*dir[2],lat=u.pos[0]*right[0]+u.pos[2]*right[2];assert.ok(Math.abs(t-1e7)<2000,'stops where chosen: '+t);assert.ok(Math.abs(lat-2e7)<2000,'on the shifted line: '+lat);assert.equal(g.arrive,undefined,'the choice is used once');assert.equal(u.emergencyStop,undefined);
 assert.equal(R.setArrival(w,g.id,{stop:NaN}),false);assert.equal(R.setArrival(w,g.id,{formation:'no-such'}),false);
});
test('arriving: a convoy in the way that the group does not know of stops it there in an emergency, its heat at 85%; a known one bounds the stop instead',()=>{
 for(const known of [false,true]){const {w,u,e,g,h,home,scene}=world('kuat',true);const other=w.sector.systems[home].links.map(i=>w.sector.edges[i]).map(q=>q.a===home?q.b:q.a)[0];put(w,g,u,other,[0,0,0]);
  const a=w.sector.systems[other].pos,b=w.sector.systems[home].pos,dir=C.norm([a[0]-b[0],0,a[1]-b[1]]);put(w,h,e,home,[dir[0]*2e6,0,dir[2]*2e6]);
  if(known){w.sides[0].tc=w.sides[0].tc||new Map();w.sides[0].tc.set(e.id,{sys:home,st:2,cap:2,pos:e.pos.slice(),t:w.time});}
  const o=R.arrivalOptions(w,g.id,home);if(known){assert.ok(Math.abs(o.min-(2e6+R.HYPER_SPACE.shortOf))<1,'the stop cannot be chosen beyond a known convoy: '+o.min);}else assert.equal(o.min,0,'an unknown convoy is not shown as a limit');
  R.setArrival(w,g.id,{stop:70000});g.transit={to:home,from:other,path:[other,home]};R.arriveGroup(w,g);const t=u.pos[0]*dir[0]+u.pos[2]*dir[2],heat=C.heatOf(u);
  if(known){assert.ok(t>2e6+R.HYPER_SPACE.shortOf-2000&&t<4e6,'comes out short of the known convoy: '+t);/* 2026-12-27 (expectation changed; this file ran again): since 2026-12-09 #97 it comes out short of its stop by the way it still runs on (ARRIVE_RUN), 572 km here; was within 2 km of the stop */assert.equal(u.emergencyStop,undefined);assert.ok(heat.qJ<heat.capacityJ*.5);}
  else{assert.ok(Math.abs(t-2e6)<2000,'stops at the convoy (its line runs through his hull), not before it: '+t);assert.equal(u.emergencyStop,w.time);assert.ok(Math.abs(heat.qJ/heat.capacityJ-.85)<1e-9);assert.equal(C.len(u.velocity),0);assert.equal(u.shield,0,'its shield is gone');assert.ok(w.events.some(v=>/緊急離脱し、急減速/.test(v.text)));}
 }
});
test('a group at rest on the primary\'s side that is ordered to jump makes for the other half and leaves (an AI\'s too)',()=>{
 // physics review 2026-12-01: it used to stand there for ever, spooling and holding its fire
 const {w,u,e,g,h,home,scene}=world('yavin');const other=w.sector.systems[home].links.map(i=>w.sector.edges[i]).map(q=>q.a===home?q.b:q.a)[0];put(w,h,e,other,[0,0,0]);
 put(w,g,u,home,[scene.parentDir[0]*20000,0,scene.parentDir[2]*20000]);assert.equal(R.jumpBarred(w,u),'primary-side');assert.equal(jump(w,g.id,other).ok,true);
 let left=false,cleared=null;for(let i=0;i<4*900&&!left;i++){R.tick(w,.25);if(cleared==null&&u.sys===home&&R.jumpBarred(w,u)!=='primary-side')cleared=w.time;left=g.transit!=null||g.sys!==home;}
 assert.ok(cleared!=null,'it came out of the barred half');assert.ok(left,'and jumped: spool '+JSON.stringify(g.spool&&{t:g.spool.t,need:g.spool.need,reason:g.spool.readiness?.reason}));
});
test('a known convoy within the corridor and the group\'s half width bounds the stop and causes no emergency stop',()=>{
 const {w,u,e,g,h,home}=world('kuat',false);const other=w.sector.systems[home].links.map(i=>w.sector.edges[i]).map(q=>q.a===home?q.b:q.a)[0];put(w,g,u,other,[0,0,0]);
 const a=w.sector.systems[other].pos,b=w.sector.systems[home].pos,dir=C.norm([a[0]-b[0],0,a[1]-b[1]]),right=[-dir[2],0,dir[0]],off=R.HYPER_SPACE.corridor+1000;
 put(w,h,e,home,[dir[0]*2e6+right[0]*off,0,dir[2]*2e6+right[2]*off]);R.setArrival(w,g.id,{stop:70000});g.transit={to:home,from:other,path:[other,home]};R.arriveGroup(w,g);
 const t=u.pos[0]*dir[0]+u.pos[2]*dir[2];assert.equal(u.emergencyStop,undefined,'no emergency stop for a convoy it knows of');assert.ok(t>=2e6,'it stops short of that convoy: '+t);
});
test('left to itself, a group whose line a moon bars comes in beside the moon, at its usual distance',()=>{
 // physics review 2026-12-01: the default stop was pushed out behind the moon (35,000 km and more)
 const {w,u,e,g,h,home,scene}=world('corellia');const other=w.sector.systems[home].links.map(i=>w.sector.edges[i]).map(q=>q.a===home?q.b:q.a)[0];put(w,g,u,other,[0,0,0]);put(w,h,e,other,[9000,0,0]);
 const a=w.sector.systems[other].pos,b=w.sector.systems[home].pos,dir=C.norm([a[0]-b[0],0,a[1]-b[1]]),right=[-dir[2],0,dir[0]],m=scene.moons[0];
 m.pos=[scene.center[0]+dir[0]*4e7,scene.center[1],scene.center[2]+dir[2]*4e7];/* the fixture puts the first moon on the line the group comes in by */
 const barred=R.arrivalLine(w,0,home,dir,0);assert.ok(barred.blocks.some(q=>q.kind==='moon')&&barred.min>4e7,'the centre line is barred behind the moon: '+barred.min);
 g.transit={to:home,from:other,path:[other,home]};R.arriveGroup(w,g);const t=u.pos[0]*dir[0]+u.pos[2]*dir[2],lat=u.pos[0]*right[0]+u.pos[2]*right[2];
 assert.ok(Math.abs(t-70000)<2000,'at its usual 70 km: '+t);assert.ok(Math.abs(lat)>=m.radius*(1+R.HYPER_SPACE.moonMargin),'beside the moon: '+lat);assert.equal(u.emergencyStop,undefined);
});
test('from every lane of the three moon systems a group at rest on the primary\'s side gets away',()=>{
 // physics re-review 2026-12-02: also where the jump vector points back into the barred half
 const rows=[];for(const region of ['yavin','endor','ajankloss']){const probe=world(region),links=probe.w.sector.systems[probe.home].links.map(i=>probe.w.sector.edges[i]).map(q=>q.a===probe.home?q.b:q.a);
  for(const other of links){const {w,u,e,g,h,home,scene}=world(region);put(w,h,e,other,[0,0,0]);put(w,g,u,home,[scene.parentDir[0]*20000,0,scene.parentDir[2]*20000]);if(!jump(w,g.id,other).ok)continue;
   const a=w.sector.systems[home].pos,b=w.sector.systems[other].pos,v=C.norm([b[0]-a[0],0,b[1]-a[1]]),into=v[0]*scene.parentDir[0]+v[2]*scene.parentDir[2]>0;
   let left=false,back=0,was=true;for(let i=0;i<4*1200&&!left;i++){R.tick(w,.25);const bar=u.sys===home&&!g.spool?.burstStarted&&R.jumpBarred(w,u)!=null;if(bar&&!was)back++;was=bar;left=g.transit!=null||g.sys!==home;}
   rows.push({region,other,into,left,back,t:w.time});}}
 assert.ok(rows.length>=3);assert.ok(rows.some(r=>r.into),'a lane pointing into the barred half is among them');for(const r of rows){assert.ok(r.left,'left: '+JSON.stringify(r));assert.equal(r.back,0,'never back into the barred half before the burst: '+JSON.stringify(r));}
});
test('two groups arriving by the same lane a moon bars stand side by side, not on each other',()=>{
 const w=R.createWorld({region:'corellia',seed:5,sensors:false,designs:[{key:'a',name:'A',p:copy(P),info:copy(INFO)}],sides:[{faction:'rebel',ai:false},{faction:'empire',ai:false}],fleets:[[{design:'a',air:[],ground:[],troops:0},{design:'a',air:[],ground:[],troops:0}],[{design:'a',air:[],ground:[],troops:0}]]});
 const home=w.sector.systems.findIndex(s=>s.gal==='corellia'),scene=R.systemScene(w,home),other=w.sector.systems[home].links.map(i=>w.sector.edges[i]).map(q=>q.a===home?q.b:q.a)[0],own=[...w.units.values()].filter(u=>u.side===0),foe=[...w.units.values()].find(u=>u.side===1);
 assert.ok(own.length>=2);const groups=[];for(const u of own.slice(0,2)){let g=[...w.groups.values()].find(q=>q.units.includes(u.id));if(groups.includes(g)){g=R.splitGroup?R.splitGroup(w,g.id,[u.id]):null;}groups.push(g);}
 assert.ok(groups[1]&&groups[0]!==groups[1],'the two ships are in two groups');
 const a=w.sector.systems[other].pos,b=w.sector.systems[home].pos,dir=C.norm([a[0]-b[0],0,a[1]-b[1]]),m=scene.moons[0];m.pos=[scene.center[0]+dir[0]*4e7,scene.center[1],scene.center[2]+dir[2]*4e7];
 Object.assign(foe,{sys:other,pos:[0,0,0]});w.groups.get(foe.group).sys=other;
 for(const [i,g] of groups.entries())put(w,g,own[i],other,[i*5000,0,0]);/* both wait in the other system first */
 for(const g of groups){g.transit={to:home,from:other,path:[other,home]};R.arriveGroup(w,g);}
 const d=C.len(C.sub(own[0].pos,own[1].pos)),right=[-dir[2],0,dir[0]],lat=own.slice(0,2).map(u=>u.pos[0]*right[0]+u.pos[2]*right[2]);assert.ok(d>3000,'apart: '+d);for(const l of lat)assert.ok(Math.abs(l)>=m.radius*(1+R.HYPER_SPACE.moonMargin),'both beside the moon: '+lat);
});
test('a group of three at rest on the primary\'s side gets away together',()=>{
 // physics review 2026-12-02 (third): every ship has to be out of the barred half and on its heading at once
 for(const region of ['yavin','endor']){const ship={design:'a',air:[],ground:[],troops:0},w=R.createWorld({region,seed:5,sensors:false,designs:[{key:'a',name:'A',p:copy(P),info:copy(INFO)}],sides:[{faction:'rebel',ai:false},{faction:'empire',ai:false}],fleets:[[ship,ship,ship],[ship]]});
  const home=w.sector.systems.findIndex(s=>s.gal===region),scene=R.systemScene(w,home),links=w.sector.systems[home].links.map(i=>w.sector.edges[i]).map(q=>q.a===home?q.b:q.a),own=[...w.units.values()].filter(u=>u.side===0),foe=[...w.units.values()].find(u=>u.side===1),g=w.groups.get(own[0].group);
  assert.equal(own.length,3);assert.ok(own.every(u=>u.group===g.id));
  // the lane whose jump vector points most into the barred half
  const a=w.sector.systems[home].pos,into=o=>{const b=w.sector.systems[o].pos,v=C.norm([b[0]-a[0],0,b[1]-a[1]]);return v[0]*scene.parentDir[0]+v[2]*scene.parentDir[2];},other=links.slice().sort((x,y)=>into(y)-into(x))[0];
  Object.assign(foe,{sys:other,pos:[0,0,0]});w.groups.get(foe.group).sys=other;g.sys=home;g.transit=null;g.inbound=null;g.order={type:'hold'};const side=[-scene.parentDir[2],0,scene.parentDir[0]];
  own.forEach((u,i)=>Object.assign(u,{sys:home,pos:[scene.parentDir[0]*20000+side[0]*(i-1)*3000,0,scene.parentDir[2]*20000+side[2]*(i-1)*3000],velocity:[0,0,0],warp:null,jump:null}));
  assert.equal(jump(w,g.id,other).ok,true);let left=false;for(let i=0;i<4*1500&&!left;i++){R.tick(w,.25);left=g.transit!=null||g.sys!==home;}
  assert.ok(left,region+' (into '+into(other).toFixed(2)+'): '+JSON.stringify({t:w.time,spool:g.spool&&{t:Math.round(g.spool.t),need:Math.round(g.spool.need),reason:g.spool.readiness?.reason,barred:g.spool.readiness?.units?.map(q=>q.barred||'-')}}));}
});
test('leaving: a fleet in the way of the departure cuts the burst short; the ship halts short of it, its charge spent and its heat at 85%',()=>{
 // handoff 2026-11-20 §4.5: 離脱する方向に敵艦隊がいる場合も同じことが起きる。判定はマップの端まで。止まる位置は相手の手前ではない。
 for(const blocked of [true,false]){const {w,u,e,g,h,home}=world('kuat');const other=w.sector.systems[home].links.map(i=>w.sector.edges[i]).map(q=>q.a===home?q.b:q.a)[0];
  const a=w.sector.systems[home].pos,b=w.sector.systems[other].pos,v=C.norm([b[0]-a[0],0,b[1]-a[1]]),side=[-v[2],0,v[0]];put(w,g,u,home,[0,0,0]);u.yaw=Math.atan2(v[2],v[0]);
  // the other side's ship 3,000 km down the departure line (well beyond gun range), or 100 km off the line
  put(w,h,e,home,blocked?[v[0]*3e6+side[0]*5000,0,v[2]*3e6+side[2]*5000]:[v[0]*3e6+side[0]*1e5,0,v[2]*3e6+side[2]*1e5]);h.order={type:'hold',fire:false};g.order={type:'hold',fire:false};
  assert.equal(!!R.departureWarning(w,g.id,other),blocked,'the order\'s warning (sensors off: the side sees all)');
  assert.equal(jump(w,g.id,other).ok,true);let left=false,stopped=false;for(let i=0;i<4*900&&!left&&!stopped;i++){R.tick(w,.25);left=g.transit!=null||g.sys!==home;stopped=u.emergencyStop!=null;}
  if(blocked){assert.ok(stopped&&!left,'it did not get away');const t=C.dot(C.sub(u.pos,[0,0,0]),v),heat=C.heatOf(u);{const off=3e6-t-(u.p.len+e.p.len)/2;assert.ok(off>-1500&&off<R.HYPER_SPACE.shortOf,'it halts short of that ship: '+t);}/* 2026-12-31 (expectation changed; user「小型艦の方が停止力が小さいのでギリギリ大型艦がぶつからない調整をして」, docs/jump-blocked-2026-12-30.md): from there it runs on by its holding force: less than 3 km off his hull, not at it *//* 2026-12-30 (expectation changed; user「…このように停止してシールドも消失した状態になるように」, docs/jump-blocked-2026-12-30.md): it halts short of him by both half lengths and 3 km, its shield gone; was among him at 150 m/s */assert.ok(heat.qJ/heat.capacityJ>.8,'heat '+heat.qJ/heat.capacityJ);
   assert.equal(u.hyperE,0,'the charge is spent');assert.equal(g.spool,null);assert.equal(u.hyperBurst,undefined);assert.equal(u.jump,null);assert.ok(w.events.some(q=>/離脱の進路上/.test(q.text)));assert.ok(C.len(u.velocity)<=R.HYPER_SPACE.residual+1e-6);}
  else{assert.ok(left,'a clear way: it leaves');assert.equal(u.emergencyStop,undefined);}}
});
test('arriving: judged ship by ship — only the ship whose own line meets the unknown convoy stops there',()=>{
 const ship={design:'a',air:[],ground:[],troops:0},w=R.createWorld({region:'kuat',seed:5,sensors:true,designs:[{key:'a',name:'A',p:copy(P),info:copy(INFO)}],sides:[{faction:'rebel',ai:false},{faction:'empire',ai:false}],fleets:[[ship,ship],[ship]]});
 const home=w.sector.systems.findIndex(s=>s.gal==='kuat'),other=w.sector.systems[home].links.map(i=>w.sector.edges[i]).map(q=>q.a===home?q.b:q.a)[0],own=[...w.units.values()].filter(u=>u.side===0),foe=[...w.units.values()].find(u=>u.side===1),g=w.groups.get(own[0].group),h=w.groups.get(foe.group);
 assert.ok(own.every(u=>u.group===g.id));const a=w.sector.systems[other].pos,b=w.sector.systems[home].pos,dir=C.norm([a[0]-b[0],0,a[1]-b[1]]),right=[-dir[2],0,dir[0]];
 g.sys=other;g.inbound=null;g.order={type:'hold'};own.forEach((u,i)=>Object.assign(u,{sys:other,pos:[i*4000,0,0],velocity:[0,0,0],warp:null,jump:null}));
 // a first, undisturbed arrival tells where each ship stands across the line; then the convoy is put on the line of one of them, 1,000 km out
 g.transit={to:home,from:other,path:[other,home]};R.arriveGroup(w,g);const lat=own.map(u=>u.pos[0]*right[0]+u.pos[2]*right[2]),apart=Math.abs(lat[0]-lat[1]);
 if(apart<=2*R.HYPER_SPACE.corridor){assert.equal(R.setArrival(w,g.id,{formation:'abreast'}),true);}
 g.sys=other;own.forEach((u,i)=>Object.assign(u,{sys:other,pos:[i*4000,0,0],velocity:[0,0,0],warp:null,jump:null,emergencyStop:undefined}));
 // widen the two ships' lines beyond the corridor by placing the convoy far to one side of the first ship's line
 const off=lat[0]+(lat[0]>=lat[1]?1:-1)*(R.HYPER_SPACE.corridor-1000);h.sys=home;h.transit=null;h.inbound=null;h.order={type:'hold',fire:false};Object.assign(foe,{sys:home,pos:[dir[0]*1e6+right[0]*off,0,dir[2]*1e6+right[2]*off],velocity:[0,0,0],warp:null,jump:null});
 g.transit={to:home,from:other,path:[other,home]};R.arriveGroup(w,g);const t=own.map(u=>u.pos[0]*dir[0]+u.pos[2]*dir[2]),hit=own.map(u=>u.emergencyStop!=null),far=own.map((u,i)=>Math.abs((u.pos[0]*right[0]+u.pos[2]*right[2])-off));
 assert.equal(hit[0],true,'the ship within the corridor of the convoy stops: '+JSON.stringify({lat,off,far}));assert.ok(Math.abs(t[0]-1e6)<R.HYPER_SPACE.shortOf+(own[0].p.len+foe.p.len)/2,'beside it: '+t[0]);/* 2026-12-31 (expectation changed; user「小型艦の方が停止力が小さいのでギリギリ大型艦がぶつからない調整をして」, docs/jump-blocked-2026-12-30.md): from 3 km short of him it runs on by its holding force; a ship of little of it, whose line does not touch him, comes to rest beside him *//* 2026-12-30 (expectation changed; user「…このように停止してシールドも消失した状態になるように」, docs/jump-blocked-2026-12-30.md): it halts short of him by both half lengths and 3 km, its shield gone; was among him at 150 m/s */
 for(let i=0;i<2;i++)assert.equal(hit[i],far[i]<=R.HYPER_SPACE.corridor,'ship '+i+' judged by its own line: '+JSON.stringify({far,hit}));
 if(!hit[1])assert.ok(Math.abs(t[1]-70000)<3000,'the other goes on to its place: '+t[1]);
});
test('leaving: the judgement of the departure line belongs to one burst — an interrupted burst that starts again on a clear way is not stopped',()=>{
 // 2026-12-02 (regression review) the record of the fleet in the way stayed on the spool when a burst was interrupted; the burst that began again
 // was then cut at once although the way was clear, and the ship was thrown to the old position with its heat at 85%.
 const {w,u,e,g,h,home}=world('kuat');const other=w.sector.systems[home].links.map(i=>w.sector.edges[i]).map(q=>q.a===home?q.b:q.a)[0];
 const a=w.sector.systems[home].pos,b=w.sector.systems[other].pos,v=C.norm([b[0]-a[0],0,b[1]-a[1]]),side=[-v[2],0,v[0]];put(w,g,u,home,[0,0,0]);u.yaw=Math.atan2(v[2],v[0]);
 put(w,h,e,home,[v[0]*3e6,0,v[2]*3e6]);h.order={type:'hold',fire:false};g.order={type:'hold',fire:false};
 assert.equal(jump(w,g.id,other).ok,true);let began=false;for(let i=0;i<40*900&&!began;i++){R.tick(w,.1);began=!!g.spool?.burstStarted;}
 assert.ok(began&&g.spool.block,'the burst began with the fleet in its way on record');assert.equal(u.emergencyStop,undefined);
 const first=g.spool.entryStartedAt;e.pos=[v[0]*3e6+side[0]*1e6,0,v[2]*3e6+side[2]*1e6];// the other ship moves 1,000 km off the line
 R.abortGroupHyperspaceBurst(w,g);// the burst is interrupted (as when a ship's burst is held or its power fails: jumpDepartures), refunded, and may begin again
 assert.equal(g.spool.burstStarted,false,'the first burst was interrupted');assert.ok(first>0);assert.equal(g.spool.block,undefined,'and its judgement went with it');
 let left=false;for(let i=0;i<40*900&&!left&&u.emergencyStop==null;i++){R.tick(w,.1);left=g.transit!=null||g.sys!==home;}
 assert.equal(u.emergencyStop,undefined,'no emergency stop on a clear way');assert.ok(left,'it leaves');
});
test('arriving: a choice made for one destination is not used for another',()=>{
 const {w,g,home}=world('kuat');const links=w.sector.systems[home].links.map(i=>w.sector.edges[i]).map(q=>q.a===home?q.b:q.a),d1=links[0],d2=links.find(x=>x!==d1)??d1;
 assert.equal(R.setArrival(w,g.id,{stop:5e6,offset:2e6,dest:d1}),true);const o1=R.arrivalOptions(w,g.id,d1);assert.ok(Math.abs(o1.lat)>0);assert.ok(o1.stop>R.RULES.arrive);
 if(d2!==d1){const o2=R.arrivalOptions(w,g.id,d2);assert.equal(o2.lat,0);assert.equal(o2.stop,Math.max(o2.min,Math.min(o2.edge,R.RULES.arrive)));}
 assert.equal(R.setArrival(w,g.id,{stop:5e6,dest:99999}),false,'an unknown destination');assert.equal(R.setArrival(w,g.id,null),true);assert.equal(g.arrive,undefined);
});
test('leaving: of a group of three, only the ships whose own burst has begun are carried to the fleet in the way; the others stay, with their charge',()=>{
 // physics review 2026-12-02: the ships leave one after the other (the flagship last); half a second into the burst the later ones have not moved yet.
 const ship={design:'a',air:[],ground:[],troops:0},w=R.createWorld({region:'kuat',seed:5,sensors:false,designs:[{key:'a',name:'A',p:copy(P),info:copy(INFO)}],sides:[{faction:'rebel',ai:false},{faction:'empire',ai:false}],fleets:[[ship,ship,ship],[ship]]});
 const home=w.sector.systems.findIndex(s=>s.gal==='kuat'),other=w.sector.systems[home].links.map(i=>w.sector.edges[i]).map(q=>q.a===home?q.b:q.a)[0],own=[...w.units.values()].filter(u=>u.side===0),foe=[...w.units.values()].find(u=>u.side===1),g=w.groups.get(own[0].group),h=w.groups.get(foe.group);
 const a=w.sector.systems[home].pos,b=w.sector.systems[other].pos,v=C.norm([b[0]-a[0],0,b[1]-a[1]]),side=[-v[2],0,v[0]];g.sys=home;g.transit=null;g.inbound=null;g.order={type:'hold',fire:false};h.order={type:'hold',fire:false};
 own.forEach((u,i)=>Object.assign(u,{sys:home,pos:[side[0]*2000*i,0,side[2]*2000*i],velocity:[0,0,0],warp:null,jump:null,yaw:Math.atan2(v[2],v[0])}));put(w,h,foe,home,[v[0]*3e6,0,v[2]*3e6]);
 assert.equal(jump(w,g.id,other).ok,true);let stopped=false;for(let i=0;i<40*900&&!stopped&&g.sys===home&&!g.transit;i++){R.tick(w,.1);stopped=g.emergencyStop!=null;}
 assert.ok(stopped,'the departure was cut short');const carried=own.filter(u=>u.emergencyStop!=null),stayed=own.filter(u=>u.emergencyStop==null);
 assert.ok(carried.length>=1&&stayed.length>=1,`carried ${carried.length}, stayed ${stayed.length}`);
 for(const u of carried){assert.ok(Math.abs(C.dot(u.pos,v)-3e6)<20000,'level with the fleet');assert.equal(u.hyperE,0);}
 for(const u of stayed){assert.ok(C.len(C.sub(u.pos,[side[0]*2000*own.indexOf(u),0,side[2]*2000*own.indexOf(u)]))<5000,'where it was: '+u.pos);assert.ok(u.hyperE>0,'its charge is kept');assert.equal(u.hyperBurst,undefined);assert.equal(u.jump,null);const heat=C.heatOf(u);assert.ok(heat.qJ/heat.capacityJ<.8,'no emergency heat');}
});
test('arriving: each ship comes in from the edge of the space, its run the way along its line from the edge to its place (drawn only)',()=>{
 const {w,u,e,g,h,home}=world('kuat');const other=w.sector.systems[home].links.map(i=>w.sector.edges[i]).map(q=>q.a===home?q.b:q.a)[0];put(w,g,u,other,[0,0,0]);put(w,h,e,other,[5000,0,0]);
 R.setArrival(w,g.id,{stop:1e7});const o=R.arrivalOptions(w,g.id,home);g.transit={to:home,from:other,path:[other,home]};R.arriveGroup(w,g);
 const t=u.pos[0]*o.dir[0]+u.pos[2]*o.dir[2];assert.ok(u.warp&&Math.abs(u.warp.run-(o.edge-t))<1e-6,'the run: '+u.warp?.run+' vs '+(o.edge-t));assert.ok(u.warp.run>3e7,'tens of thousands of km');assert.equal(u.arriveRun,undefined);
 const at=u.pos.slice();for(let i=0;i<8;i++)R.tick(w,.25);assert.ok(C.len(C.sub(u.pos,at))<1000,'the ship itself is at its place: the run is not moved');
 // a group coming in from the start of the game (no line) has no run
 const {w:w2}=world('kuat');assert.ok([...w2.units.values()].every(q=>!q.warp?.run));
});
test('arriving: a ship whose own line runs through the unknown ship it meets collides with it — both take the blow once, at HYPER_SPACE.impact; one beside the line only stops',()=>{
 for(const lat of [0,3000]){const {w,u,e,g,h,home}=world('kuat',true);const other=w.sector.systems[home].links.map(i=>w.sector.edges[i]).map(q=>q.a===home?q.b:q.a)[0];put(w,g,u,other,[0,0,0]);
  const a=w.sector.systems[other].pos,b=w.sector.systems[home].pos,dir=C.norm([a[0]-b[0],0,a[1]-b[1]]);R.setArrival(w,g.id,{stop:70000});const o=R.arrivalOptions(w,g.id,home);
  put(w,h,e,home,[dir[0]*2e6+o.right[0]*lat,0,dir[2]*2e6+o.right[2]*lat]);const s0=JSON.stringify(u.sec),e0=JSON.stringify(e.sec);
  g.transit={to:home,from:other,path:[other,home]};R.arriveGroup(w,g);assert.equal(u.emergencyStop,w.time,'stops in an emergency either way');
  if(lat===0)assert.deepEqual({...u.hyperImpact},{by:e.id});else assert.equal(u.hyperImpact,undefined);
  for(let i=0;i<20;i++)R.tick(w,.25);const log=(w.battles.get(home)?.log||[]).map(x=>x.text);
  if(lat===0){assert.notEqual(JSON.stringify(u.sec),s0,'the arriving ship is damaged');assert.notEqual(JSON.stringify(e.sec),e0,'so is the one it ran into');assert.equal(log.filter(t=>/ハイパースペースから出たところで/.test(t)).length,1);assert.ok(!log.some(t=>/相対速度/.test(t)),'one report of the blow');assert.equal(u.hyperImpact,undefined);}
  else assert.ok(!log.some(t=>/ハイパースペースから出たところで/.test(t)));
 }
});
test('leaving: a ship whose departure line runs through the ship in the way collides with it once the burst is cut short',()=>{
 const {w,u,e,g,h,home}=world('kuat');const other=w.sector.systems[home].links.map(i=>w.sector.edges[i]).map(q=>q.a===home?q.b:q.a)[0];
 const a=w.sector.systems[home].pos,b=w.sector.systems[other].pos,v=C.norm([b[0]-a[0],0,b[1]-a[1]]);put(w,g,u,home,[0,0,0]);u.yaw=Math.atan2(v[2],v[0]);
 put(w,h,e,home,[v[0]*3e6,0,v[2]*3e6]);h.order={type:'hold',fire:false};g.order={type:'hold',fire:false};const e0=JSON.stringify(e.sec);
 const blows=[],hit0=C.hullImpact;C.hullImpact=function(inc,v,o,c){const sf=inc?.sf,d=inc?.direct;const tt=hit0.apply(this,arguments);if(c.hyper)blows.push({id:v.id,tt,sf:inc.sf-sf,direct:inc.direct-d,crush:inc.crush?.at(-1)?.tt||0});return tt;};
 try{assert.equal(jump(w,g.id,other).ok,true);let stopped=false,impact=null;for(let i=0;i<4*900&&!stopped;i++){R.tick(w,.25);stopped=u.emergencyStop!=null;}
 assert.ok(stopped);assert.deepEqual({...u.hyperImpact},{by:e.id});for(let i=0;i<8;i++)R.tick(w,.25);
 assert.equal(u.hyperImpact,undefined);assert.equal(e.lastBump?.vn,R.HYPER_SPACE.impact,'the blow at the impact speed');/* 2026-12-04 check changed (was: "sections changed OR its shield took it"). User 2026-12-04「物理的な衝突やミサイルはシールドを介さないのが正解」:
  a blow of hulls goes to the hull, not through the shield. Both ships here also fire, and the step's hull damage lands in whole shots of the
  gunfire's size with the chance of its share (v30, the mean kept), so the sections need not change in these steps: the blow itself is checked. */
 }finally{C.hullImpact=hit0;}
 for(const id of [u.id,e.id]){const b=blows.filter(x=>x.id===id);assert.equal(b.length,1,'one blow on '+id);assert.ok(b[0].tt>0,'it does damage');/* 2026-12-04 check changed (was exact equality): the two ships end inside each other's fields, whose guns now strike the hull itself from there (docs/judgment-audit-2026-12-04.md S-13), so the step's direct sum is not 0 before the blow and the difference read back carries rounding */assert.ok(Math.abs(b[0].crush-b[0].tt)<=1e-9*b[0].tt,'all of it straight to the hull: '+b[0].crush+' / '+b[0].tt)/* 2026-12-27 (expectation changed; docs/collision-density-2026-12-27.md): the blow of two hulls is a crush of their frames (inc.crush), was inc.direct */;assert.equal(b[0].sf,0,'none to the shield');}
});
test('an AI group steps aside at most AI_SIDESTEP.tries times, then jumps (the emergency-stop rules stand); its point stays inside the space (2026-12-04 physics review)',()=>{
 const {w,u,e,g,h,home}=world('kuat');const other=w.sector.systems[home].links.map(i=>w.sector.edges[i]).map(q=>q.a===home?q.b:q.a)[0];
 const a=w.sector.systems[home].pos,b=w.sector.systems[other].pos,v=C.norm([b[0]-a[0],0,b[1]-a[1]]),side=[-v[2],0,v[0]];put(w,g,u,home,[0,0,0]);u.yaw=Math.atan2(v[2],v[0]);
 put(w,h,e,home,[v[0]*3e6+side[0]*2000,0,v[2]*3e6+side[2]*2000]);h.order={type:'hold',fire:false};g.order={type:'hold',fire:false};w.sides[0].ai=true;
 const got=[];for(let k=0;k<R.AI_SIDESTEP.tries+1;k++){g.waitJump=null;const r=jump(w,g.id,other);got.push(!!r.sidestep);if(r.sidestep)assert.ok(R.spaceInside(R.systemScene(w,home),g.sidestep.point));}
 assert.deepEqual(got,[...Array(R.AI_SIDESTEP.tries).fill(true),false]);assert.equal(g.sidestep,null);assert.equal(g.sidestepTries,0,'the count starts again once it jumps');
});
test('an AI group with a known fleet on its departure line moves off the line first, then leaves without an emergency stop',()=>{
 const {w,u,e,g,h,home}=world('kuat');const other=w.sector.systems[home].links.map(i=>w.sector.edges[i]).map(q=>q.a===home?q.b:q.a)[0];
 const a=w.sector.systems[home].pos,b=w.sector.systems[other].pos,v=C.norm([b[0]-a[0],0,b[1]-a[1]]),side=[-v[2],0,v[0]];put(w,g,u,home,[0,0,0]);u.yaw=Math.atan2(v[2],v[0]);
 put(w,h,e,home,[v[0]*3e6+side[0]*2000,0,v[2]*3e6+side[2]*2000]);h.order={type:'hold',fire:false};g.order={type:'hold',fire:false};w.sides[0].ai=true;
 const r=jump(w,g.id,other);assert.equal(r.ok,true);assert.equal(r.sidestep,true,'it steps aside first');assert.ok(g.sidestep&&g.waitJump);
 const lat=C.dot(g.sidestep.point,side)-C.dot(e.pos,side);assert.ok(lat<-R.HYPER_SPACE.corridor,'to the side it leans to, beyond the corridor: '+lat);
 let left=false;for(let i=0;i<4*3600/* 2026-12-27 was 1,800 s: it runs out of the body's jump-exclusion zone (2026-12-09) at its cruising speed first */&&!left;i++){R.tick(w,.25);const now=w.groups.get(u.group)/* the computer may put the ship into another group meanwhile */;left=now.transit!=null||now.sys!==home;}
 assert.ok(left,'it got away');assert.equal(u.emergencyStop,undefined,'no emergency stop');assert.ok(!w.groups.get(u.group).sidestep);
});
