// 2026-12-27 (user「過去のロードマップにあるインターディクター級などの実装」; the user's design of 2026-11-20, docs/handoff-2026-11-20/README.md §5; docs/interdictor-2026-12-27.md):
// the gravity well projector (a part any design may carry), the well it raises, and what it does to jumps, arrivals, passing fleets and long torpedoes in the menu's fleet battles.
// Run: node --test tests/gravity-well-2026-12-27.cjs
'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),{test}=require('node:test');
const root=path.resolve(process.env.KS_TEST_ROOT||path.join(__dirname,'..')),rt=require('./helpers/cruise-runtime.cjs').cruiseRuntime(root,{fast:true}),{C,R}=rt,D=require('./helpers/user-dreadnought.cjs');
const W=C.GRAVITY_WELL,near=(a,b,rel,msg)=>assert.ok(Math.abs(a-b)<=rel*Math.max(Math.abs(a),Math.abs(b),1e-300),`${msg||''} ${a} vs ${b}`),copy=x=>JSON.parse(JSON.stringify(x));
let made=null;const base=()=>made||(made=D.design(C).profile);
// The same ship with projectors of 3.49 million m³ (a reach of 5,000 km) that take a share of its plant; fed from its reactor like any part.
function carrier(share=.3){const p=copy(base()),V=3.487e6,gen=p.modules.find(m=>m.k==='reactor').part;p.modules.push({k:'well',name:'重力井戸発生装置',size:V,share:1,at:.4,y:0,z:0,r:.05,w:1e4,hits:4,crew:0,domain:p.modules.find(m=>m.k==='reactor').domain||'main',port:'p9999',part:9999,powerConnected:true});
 p.gravityWell={volumeM3:V,powerW:share*p.grid.P,radiusM:C.gravityWellReach(V)};p.grid.powerPaths=[...p.grid.powerPaths,{kind:'power',from:'p'+gen,to:'p9999',cap:p.grid.P,auto:true,ok:true,routeId:'p'+gen+'>p9999',efficiency:1}];return p;}
function world({ai=[false,false],sensors=false,share=.3}={}){const info={capital:false,sensor:1,hyper:1},row=k=>({design:k,air:[],ground:[],troops:0}),w=R.createWorld({region:'kuat',seed:13,sensors,designs:[{key:'own',name:'Own',p:base(),info},{key:'well',name:'Well',p:carrier(share),info}],sides:[{faction:'rebel',ai:ai[0]},{faction:'empire',ai:ai[1]}],fleets:[[row('own')],[row('well')]]});
 const g=[...w.groups.values()].find(x=>x.side===0),eg=[...w.groups.values()].find(x=>x.side===1),u=w.units.get(g.units[0]),e=w.units.get(eg.units[0]),S=w.sector.systems,sys=g.sys,dest=S[sys].links.map(i=>w.sector.edges[i]).map(q=>q.a===sys?q.b:q.a)[0];
 const put=(grp,x,at,pos)=>{grp.sys=at;x.sys=at;x.pos=pos;x.velocity=[0,0,0];};u.order.fire=e.order.fire=false;eg.order={type:'hold'};g.order={type:'hold'};return {w,g,eg,u,e,S,sys,dest,put};}
const run=(w,s,stop=()=>false)=>{for(let i=0;i<s*4&&!stop();i++)R.tick(w,.25);},charge=u=>{u.hyperE=C.hyperUnitNeedJ(u);},says=(w,re)=>w.events.some(v=>re.test(v.text));

// One step of a ship by itself: the well, its power, and the heat that leaves it.
function alone(u,on){C.wellStep(u,.25,{on,at:u.pos});C.fleetPowerStep(u,C.fleetSystems(u),null,0,.25);C.combatResolve({time:0,ev(){},out(){}},u,C.combatIncoming(),.25,C.fleetSystems(u));}

test('the part: in the list for every design, its reach by the volume to the power .75, its power, heat, crew and mass by the volume',()=>{
 const P=C.PARTS.gravityWell;assert.ok(P&&!P.catalogHidden&&!P.retired);assert.ok(C.CAPSULE_KINDS.has('gravityWell'));
 const ship=(ds)=>{const s=C.newShip({L:900,W:400,H:200,plan:'rect',sec:'rect',bowW:1,bowH:1,stern:1,assembly:false},'試し');ds.forEach((d,i)=>C.placePart(s,'gravityWell',[150+i*200,100,0],d[0],d[1]?{length:d[1],dir:[0,1,0]}:{}));return C.deserialize(copy(C.serialize(s)));};
 const none=C.computeStats(ship([])),one=C.computeStats(ship([[80]])),four=C.computeStats(ship([[80],[80],[80],[80]]));
 assert.equal(none.gravityWell,undefined);assert.equal(one.gravityWell.n,1);near(one.gravityWell.volumeM3,4/3*Math.PI*40**3,1e-9);near(four.gravityWell.radiusM/one.gravityWell.radiusM,2**1.5,1e-9,'four times the volume: 2.8 times the reach');
 near(one.gravityWell.powerW,one.gravityWell.volumeM3*W.powerWPerM3,1e-12);assert.ok(four.crew>one.crew&&one.crew>none.crew&&four.mass>one.mass&&one.mass>none.mass&&one.cost>none.cost);
 near(C.gravityWellReach(1.166e6),2.2e6,2e-3,'the four globes of a 600 m cruiser: 2,200 km (2026-12-28, expectation changed: user「イモビライザーはそこまで大きな重力井戸を生成できないように」; the reach went as the root of the volume, 4,800 km for it)');
 assert.ok(one.draw.hotel-none.draw.hotel<.05*one.gravityWell.powerW,'the standing load of the design counts its crew, not the well');assert.ok(one.warnings.some(w=>w.code==='gravity-well'),'no reactor to feed it: said');
 const c=ship([[80,90]]),p=c.parts.find(q=>q.k==='gravityWell');assert.equal(p.length,90);assert.deepEqual([...p.dir],[0,1,0],'a drawn-out globe is saved and read');near(C.partVolume(p),Math.PI*1600*10+4/3*Math.PI*40**3,1e-9);
});
test('the latest generation: a part of its own in the list, the work of 6.4 cubic metres in one for half as much again of the power; no stored figure of an example is put out of use by either',()=>{
 const A=C.PARTS.gravityWell,B=C.PARTS.gravityWellNew;assert.ok(B&&!B.catalogHidden&&!B.retired&&B.dens<A.dens&&B.cost>A.cost);near(C.gravityWellReach(1e5,1,'gravityWellNew')/C.gravityWellReach(6.4e5),1,1e-12);near(C.gravityWellPowerW({k:'gravityWellNew'},1e5)/C.gravityWellPowerW({k:'gravityWell'},6.4e5),1.5/6.4,1e-12);
 const s=C.newShip({L:900,W:400,H:200,plan:'rect',sec:'rect',bowW:1,bowH:1,stern:1,assembly:false},'試し');C.placePart(s,'gravityWellNew',[300,100,0],60);C.placePart(s,'gravityWell',[600,100,0],60);const S=C.computeStats(s),V=4/3*Math.PI*30**3;near(S.gravityWell.radiusM,C.gravityWellReach(7.4*V),1e-9,'both together');near(S.gravityWell.powerW,2.5*V*W.powerWPerM3,1e-9);
 assert.ok(!C.storedKinds({}).includes('gravityWell'),'rows made before them are read over their own kinds');
});
test('the module: shot at by its own name, fed over its own line',()=>{
 assert.equal(C.MODULE_LABEL.well,'重力井戸発生装置');assert.equal(C.AIM_KINDS.well,'重力井戸発生装置');
 assert.doesNotMatch(fs.readFileSync(path.join(root,'js/core.js'),'utf8').match(/function wellStep[\s\S]*?\n}/)[0],/418|immobil|interdictor/i,'no ship is named in the rule');
});
test('the strength: a minute to rise, ten seconds to fall; it takes its power only while it is wanted, and 5% of it stays aboard as heat',()=>{
 const u=C.fleetUnit('a','a',carrier(),0);u.pos=[0,0,0];const step=on=>alone(u,on);
 step(false);const idle=u.pw.draw;assert.equal(C.wellAskW(u),0);for(let i=0;i<120;i++)step(true);near(u.well.k,.5,.03,'30 s');for(let i=0;i<130;i++)step(true);near(u.well.k,1,1e-3);near(C.wellRadius(u),u.p.gravityWell.radiusM,1e-3);
 near(u.pw.draw-idle,u.p.gravityWell.powerW,.02);const g=u.p.grid,all=C.wellAskW(u);assert.ok(all>0);u.pos=[1e5,0,0];step(true);assert.deepEqual([...u.well.at],[0,0,0],'the point stays where it was laid');
 for(let i=0;i<20;i++)step(false);near(u.well.k,.5,.05,'5 s');for(let i=0;i<25;i++)step(false);assert.equal(u.well.k,0);assert.equal(C.wellRadius(u),0);assert.equal(u.well.at,null);near(u.pw.draw,idle,.01);assert.ok(g.P>0);
});
test('it fails with its projectors and for want of power',()=>{
 const u=C.fleetUnit('a','a',carrier(),0);u.pos=[0,0,0];const step=()=>alone(u,true);for(let i=0;i<260;i++)step();near(u.well.k,1,1e-3);
 const i=u.p.modules.findIndex(m=>m.k==='well');u.mods[i]=.6;for(let k=0;k<20;k++)step();near(C.wellRadius(u),u.p.gravityWell.radiusM*.6**.75,.01,'six tenths of the projectors');u.mods[i]=0;for(let k=0;k<45;k++)step();assert.equal(C.wellRadius(u),0);
 const poor=C.fleetUnit('b','b',carrier(1.9),0);poor.pos=[0,0,0];for(let k=0;k<100;k++)alone(poor,true);assert.equal(C.wellRadius(poor),0,'under half of its need it is not raised');assert.equal(poor.well.short,true);
});
test('a projector the design does not count (overlapping) is not counted in the battle, and one cut off from its power gives nothing',()=>{
 const p=carrier(),V=3.487e6,m=p.modules.find(q=>q.k==='well');p.modules.push({...copy(m),part:9998,port:'p9998',powerConnected:false,off:1});const u=C.fleetUnit('a','a',p,0);u.pos=[0,0,0];for(let k=0;k<260;k++)alone(u,true);near(C.wellRadius(u),p.gravityWell.radiusM,1e-3);
 u.mods[p.modules.indexOf(m)]=0;for(let k=0;k<45;k++)alone(u,true);assert.equal(C.wellRadius(u),0);assert.ok(V>0);
 const h=()=>{const q=C.fleetUnit('b','b',carrier(),0);q.pos=[0,0,0];return q;},a=h(),b=h();for(let k=0;k<100;k++){alone(a,true);alone(b,false);}assert.ok(C.heatOf(a).qJ>=C.heatOf(b).qJ,'the well\'s waste stays aboard');near(a.pw.fixedFed,1,.01,'the services got all they asked for');
});
test('no jump begins in a well, charged or not; the ship runs out of it and jumps; one outside is not held',()=>{
 const x=world(),{w,g,u,e,dest}=x;x.put(x.eg,e,x.sys,[u.pos[0]+2e5,0,u.pos[2]+2e5]);run(w,90);assert.equal(C.wellRadius(e)>4.9e6,true,'an enemy found within reach: raised by itself');assert.equal(R.jumpBarred(w,u),'interdicted');assert.notEqual(R.jumpBarred(w,e),'interdicted','the ship that projects it stands outside');/* 2026-12-28 (expectation changed): the well is projected (docs/well-projection-2026-12-28.md); it was laid about the ship itself, which it held too */
 charge(u);assert.equal(R.orderJump(w,g.id,dest).ok,true);run(w,20);assert.equal(g.spool.readiness.reason,'interdicted');assert.ok(!u.hyperBurst&&g.sys!=null,'charged and lifted, it still does not burst');
 let out=null;run(w,400,()=>{if(out==null&&R.jumpBarred(w,u)!=='interdicted')out=C.len(C.sub(u.pos,e.well.at));return g.sys==null;});assert.ok(g.transit,'out of the well it goes');near(out,5e6,.03);assert.ok(says(w,/重力井戸の中にいるためジャンプできません/));
});
test('the bar is lifted when the well falls',()=>{
 const x=world(),{w,g,u,e,dest}=x;x.put(x.eg,e,x.sys,[u.pos[0]+2e5,0,u.pos[2]+2e5]);run(w,90);charge(u);R.orderJump(w,g.id,dest);run(w,15);assert.equal(R.jumpBarred(w,u),'interdicted');e.mods[e.p.modules.findIndex(m=>m.k==='well')]=0;run(w,60,()=>g.sys==null);assert.ok(g.transit,'the projectors shot out: it goes');
});
test('a ship whose jump leads back through the well leaves it abeam, so that its line is clear',()=>{
 const z={center:[0,0,0],radius:5e6};for(const [p,v] of [[[-1e5,0,2e4],[1,0,0]],[[-3e6,0,-1e6],[.6,0,.8]],[[2e5,0,0],[1,0,0]],[[0,0,0],[0,0,1]]]){const d=R.wellWayOut(z,p,v);let q=p.slice();while(C.len(q)<5e6)q=C.add(q,C.scale?C.scale(d,2e4):d.map(x=>x*2e4));assert.ok(q[0]*v[0]+q[2]*v[2]>-6e5,'out at '+q);}
});
test('orders: on, off and automatic; automatic keeps it down while a group of its own side leaves',()=>{
 const x=world(),{w,eg,u,e,dest}=x;x.put(eg,e,x.sys,[u.pos[0]+2e5,0,u.pos[2]]);assert.equal(R.orderUnit(w,e.id,{well:'nonsense'}),false);assert.equal(R.orderUnit(w,e.id,{well:'off'}),true);run(w,80);assert.equal(C.wellRadius(e),0);
 assert.equal(R.orderGroup(w,eg.id,{well:'on'}),true);assert.equal(e.order.well,'on');run(w,80);assert.ok(C.wellRadius(e)>4.9e6);charge(e);assert.equal(R.orderJump(w,eg.id,dest).ok,true);run(w,15);assert.equal(C.wellRadius(e),0,'its own group is to leave: it lets the well fall');
});
test('a fleet that comes in comes out at the edge of the well, without heat',()=>{
 const x=world(),{w,g,eg,u,e,put,dest}=x;put(eg,e,dest,[1e4,0,5e4]);e.order.well='on';run(w,75);charge(u);R.orderJump(w,g.id,dest);const heat=u.ht?.qJ||0;run(w,900,()=>g.sys===dest);assert.equal(g.sys,dest);
 const d=C.len(C.sub(u.pos,e.well.at));assert.ok(d>4.6e6&&d<5.6e6,'about 5,000 km out: '+d);assert.equal(u.emergencyStop,undefined);assert.ok(C.heatOf(u).qJ<C.heatOf(u).capacityJ*.1,'no emergency heat '+heat);assert.ok(says(w,/重力井戸により手前で通常空間に出ました/));
});
// 2026-12-31 (user「インターディクターも同様に警告を出す」, docs/jump-blocked-2026-12-30.md)
test('a well its side knows of is told before the jump, on the way out and where it comes out; one it does not know of is not',()=>{
 for(const [where,known] of [['arrive',true],['arrive',false],['leave',true]]){const x=world(),{w,g,eg,u,e,put,dest}=x;const S=w.sector.systems,a=S[x.sys].pos,b=S[dest].pos,v=C.norm([b[0]-a[0],0,b[1]-a[1]]);
  if(where==='arrive')put(eg,e,dest,[1e4,0,5e4]);else put(eg,e,x.sys,C.add(u.pos,v.map(q=>q*2e7)));e.order.well='on';run(w,75);assert.ok(e.well?.at);if(where==='leave')put(g,u,x.sys,C.add(e.well.at,v.map(q=>-q*1.5e7)));/* the well ahead of it, not on it */w.sensors=true;for(const s of w.sides)s.tc=s.tc||new Map();if(known)w.sides[g.side].tc.set(e.id,{id:e.id,sys:e.sys,st:5,since:w.time,next:Infinity,snr:{},est:e.pos.slice(),err:0,low:0,at:w.time,seen:w.time,observed:true});else w.sides[g.side].tc.delete(e.id);
  const q=R.jumpWarnings(w,g.id,dest).filter(q=>q.kind==='well');assert.equal(q.length,known?1:0,where+' '+known+' '+JSON.stringify(q));if(known){assert.deepEqual([q[0].at,q[0].id,q[0].sys],[where,e.id,where==='arrive'?dest:x.sys]);if(where==='arrive'){const out=q[0].t+C.dot(e.well.at,v);assert.ok(out>4.5e6&&out<5.6e6,'where it is brought out, about 5,000 km short of the well\'s middle: '+out);}}}
});
test('a found fleet that passes on a major lane is brought out by the well laid on its way; one nobody has found passes, no well being raised for it',()=>{
 // 2026-12-28 (expectation changed): without a contact the well stays down on automatic. A well that stands on the way brings out a fleet nobody has found too (tests/well-projection-2026-12-28.cjs); one off the way brings out none.
 for(const found of [true,false]){const x=world(),{w,g,eg,u,e,put}=x,S=w.sector;let way=null;for(const a of S.systems)for(const b of S.systems){if(way||a===b)continue;const s=R.routeItinerary(S,a.id,b.id)?.segments?.[0];if(s?.path.length>=4)way=s.path;}assert.ok(way);
  put(g,u,way[0],[7e4,0,0]);put(eg,e,way[2],[1e4,0,5e4]);run(w,2);charge(u);assert.equal(R.orderJump(w,g.id,way.at(-1)).ok,true);run(w,200,()=>!!g.transit);
  if(found)w.sides[1].contacts.set(g.id,{gid:g.id,sys:way.at(-1),time:w.time,transit:true,eta:g.transit.t1,strength:1,ships:1});else w.sides[1].contacts.delete(g.id);const hold=()=>{if(!found)w.sides[1].contacts.delete(g.id);return g.sys!=null;};run(w,3000,hold);
  assert.equal(g.sys,found?way[2]:way.at(-1),found?'pulled out':'let by');if(found){assert.equal(g.navigation?.final,way.at(-1),'it still knows where it was going');assert.equal(u.emergencyStop,undefined);assert.ok(says(w,/引き出されました/));}}
});
test('a ship\'s long torpedo loses its target in a well until it is close; a well does not touch other rounds',()=>{
 const x=world(),{w,u,e,sys}=x;x.put(x.eg,e,sys,[u.pos[0]+4e4,0,u.pos[2]]);e.order.well='on';run(w,70);const m={torp:true,pos:[e.pos[0]-3e4,0,e.pos[2]]};e.velocity=[0,0,100];
 const a=R.wellTorpedoAim(w,sys,m,e);assert.notEqual(a,e);assert.deepEqual([...a.pos],[...e.pos]);w.time+=10;e.pos=[e.pos[0],0,e.pos[2]-5000];const b=R.wellTorpedoAim(w,sys,m,e);near(b.pos[2]-e.pos[2],6000,1e-6,'where it was heading, not where it is');
 m.pos=[e.pos[0]-4000,0,e.pos[2]];assert.equal(R.wellTorpedoAim(w,sys,m,e),e,'within 5 km the ship\'s own mass is found again');assert.equal(R.wellTorpedoAim(w,sys,{pos:[0,0,0]},e),e,'a missile');assert.equal(R.wellTorpedoAim(w,sys,{torp:true,sq:'s1',pos:[0,0,0]},e),e,'a craft\'s own');
});
test('a computed group held under fire gives its jump up and goes for the ship that holds it; the well\'s ship draws fire sooner',()=>{
 const x=world({ai:[true,false]}),{w,eg,u,e,dest}=x;x.put(eg,e,x.sys,[u.pos[0]+8000,0,u.pos[2]]);e.order.well='on';run(w,75);assert.equal(R.jumpBarred(w,u),'interdicted');const own=w.groups.get(u.group);/* the computed side has regrouped its ship */charge(u);assert.equal(R.orderJump(w,own.id,dest).ok,true);run(w,R.WELL.trapS+240,()=>{e.pos=[u.pos[0]+8000,0,u.pos[2]];return !!own.wellTrap;});/* the other ship keeps on it */assert.ok(own.wellTrap,'it gave up');assert.equal(own.spool,null);assert.equal(own.order.type,'attack');assert.equal(own.order.target,e.id);assert.equal(u.jump,null);
 assert.equal(R.orderJump(w,own.id,dest).ok,false,'it does not try again while it is held');
});
test('automatic with an empty field: the field first, but not while a held enemy fights its way out; a lost projector is told; a withdrawal is taken up again',()=>{
 const x=world({ai:[true,false]}),{w,eg,u,e,dest}=x;x.put(eg,e,x.sys,[u.pos[0]+8000,0,u.pos[2]]);run(w,2);const own=w.groups.get(u.group);const want=()=>{R.wellTick(w,.25);return e.well?.askW>0||e.well?.k>0;};
 e.shieldRefill={J:1,t:0,heatJ:0};e.well=undefined;delete own.wellTrap;own.spool=null;assert.equal(!!want(),false,'the field is filled first');e.well={k:1,askW:0,at:e.pos.slice()};own.wellTrap={until:w.time+500,by:e.id};R.wellTick(w,.25);R.wellTick(w,.25);assert.ok(own.wellTrap);assert.ok(e.well.askW>0,'a held group on the attack keeps the well up');
 delete e.shieldRefill;e.well={k:1,askW:0,at:e.pos.slice()};e.mods[e.p.modules.findIndex(m=>m.k==='well')]=0;for(let i=0;i<5;i++)R.wellTick(w,.25);assert.equal(w.events.filter(q=>/重力井戸を失いました/.test(q.text||q.msg||q.t||JSON.stringify(q))).length,1,'told once');
 own.wellTrap={until:w.time-1,by:e.id,back:dest};own.waitJump=null;own.spool=null;R.wellTick(w,.25);assert.equal(own.waitJump?.dest,dest,'the withdrawal goes on');
});
test('at the end of the space the way out of a well runs along it',()=>{
 const scene={center:[0,0,0],radius:1e7},z={center:[8e6,0,0],radius:5e6},p=[9.99e6,0,1e5],d=R.wellWayOut(z,p,[1,0,0],scene),r=C.norm(p);assert.ok(Math.abs(d[0]*r[0]+d[2]*r[2])<1e-9,'not outward');assert.ok(Math.abs(C.len(d)-1)<1e-9);assert.deepEqual(R.wellWayOut(z,[2e6,0,0],null,scene),R.wellWayOut(z,[2e6,0,0]));
});
test('the screens: the order, the state and the rings, in both languages',()=>{
 const app=fs.readFileSync(path.join(root,'js/app.js'),'utf8'),en=fs.readFileSync(path.join(root,'js/lang-en.js'),'utf8');assert.match(app,/data-vwell="\$\{k\}"/);assert.match(app,/voyApply\(\{well: d\.vwell\}\)/);assert.match(app,/'interdicted':'重力井戸から離脱中'/);assert.match(app,/z\.kind === 'well'/);
 for(const t of ['重力井戸発生装置','重力井戸から離脱中','{0}：重力井戸を展開','敵の重力井戸'])assert.ok(en.includes(JSON.stringify(t)+':'),t);
});
