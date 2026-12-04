// Strategic movement, stage 3 b (2026-12-03; user decision 2026-11-19, docs/handoff-2026-11-19/README.md §14「空中戦闘に入った編隊、対艦攻撃に突入した
// 編隊を崩して各機体ごとで動かし、移動中や突入前に長距離対空砲火を受けてる段階は編隊纏めて動かす」). A fighter squadron on the strategic map that meets enemy
// craft breaks into its craft, each flying the turning fight of a fleet battle (Core.craftFightStep: fleetTick's dogfight branch), and is
// one formation again when the enemy has gone. Also here: the launch rail out of a recessed hangar door (the Imperial I's since 2026-11-24).
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict'),{test}=require('node:test');
const root=path.resolve(process.env.KS_TEST_ROOT||path.join(__dirname,'..')),cx=vm.createContext({console:{log(){},warn(){},error:console.error}});
for(const f of ['data/reference.js','data/imperial2.js','data/user-examples.js','data/fleet.js','js/core.js'])vm.runInContext(fs.readFileSync(path.join(root,f),'utf8'),cx,{filename:f});
const {C,R,D}=vm.runInContext('({C:Core,R:Rts,D:YardFleetData.designs})',cx),plain=v=>JSON.parse(JSON.stringify(v));
// Two carriers 60 km apart in one system, each with one wing; the wings are ordered to patrol the point midway.
function meet(airA,airB,designB='venator'){
 const da=plain(D.venator),db=plain(D[designB]);da.key='A';db.key='B';
 const w=R.createWorld({mode:'test',region:'kuat',seed:13,sensors:false,designs:[da,db],sides:[{faction:'rebel',ai:false},{faction:'empire',ai:false}],fleets:[[{design:'A',air:airA}],[{design:'B',air:airB}]]});
 const gs=[...w.groups.values()],g=gs.find(g=>g.side===0),fg=gs.find(g=>g.side===1),u=w.units.get(g.flag),t=w.units.get(fg.flag),f=[Math.cos(u.yaw),0,Math.sin(u.yaw)];
 fg.sys=u.sys;t.sys=u.sys;t.pos=C.add(u.pos,C.mul(f,60000));t.yaw=u.yaw+Math.PI;t.velocity=[0,0,0];for(const q of w.squads.values())if(q.home===t.id){q.sys=u.sys;q.pos=[...t.pos];}
 R.orderGroup(w,fg.id,{type:'hold'});R.orderGroup(w,g.id,{type:'hold'});const mid=C.add(u.pos,C.mul(f,30000));
 for(const wing of w.wings.values())assert.equal(R.orderWing(w,wing.id,{type:'cap',point:mid,radius:8000}),true);
 return {w,u,t,mid,sq:[...w.squads.values()]};
}
test('Core.craftFightStep is the fleet battle\'s dogfight step',()=>{
 const prof=key=>{const xs=C.buildDesign(key),S=C.computeStats(xs);return C.fleetProfile(S,xs.name,xs);},pa=prof('craft_xwing'),pb=prof('craft_tie_ln');
 for(const kind of ['head-on','tail']){
  const a=C.fleetUnit('a','craft_xwing',plain(pa),0),b=C.fleetUnit('b','craft_tie_ln',plain(pb),1);
  a.pos=[0,0,0];a.yaw=0;a.velocity=[300,0,0];b.pos=[4000,0,200];b.yaw=kind==='head-on'?Math.PI:0;b.velocity=C.mul([Math.cos(b.yaw),0,Math.sin(b.yaw)],kind==='tail'?250:300);
  a.order={...a.order,type:'attack',target:'b',fire:false};b.order={...b.order,type:'attack',target:'a',fire:false};const B=C.fleetBattle([a,b],true);B.seed=3;let n=0,turned=0;
  for(let t=0;t<120;t+=.25){
   const old=[a,b].map(u=>({u,o:{...u,pos:[...u.pos],velocity:[...u.velocity],att:u.att?{f:[...u.att.f],up:[...u.att.up]}:undefined},pass:u.pass?.phase==='dogfight'?plain(u.pass):{target:u===a?'b':'a',phase:'dogfight',side:0}}));
   C.fleetTick(B,.25);assert.ok(!a.dead&&!b.dead);
   old.forEach((x,i)=>{const r=C.craftFightStep(x.o,old[1-i].o,x.pass,.25,C.propulsionMotion(x.u));n++;if(r.angle>0)turned++;
    assert.ok(C.len(C.sub(r.pos,x.u.pos))<=1e-6&&C.len(C.sub(r.velocity,x.u.velocity))<=1e-6,`${kind} ${x.u.id} at ${t}s: place off by ${C.len(C.sub(r.pos,x.u.pos))} m, way by ${C.len(C.sub(r.velocity,x.u.velocity))} m/s`);
    assert.ok(Math.abs(r.yaw-x.u.yaw)<=1e-9);});}
  assert.ok(n===960&&turned>900,`${kind}: ${n} steps, ${turned} with a turn`);}
});
test('fighter squadrons that meet break into their craft, which turn within their rate, and are formations again afterwards',()=>{
 const {w,sq}=meet([{craft:'xwing',n:12,wingNo:1}],[{craft:'tie_ln',n:12,wingNo:1}]),prev=new Map(),rate=q=>Math.min(1,q.drive.p.turnRate);home=new Set();let broke=null,rejoined=null,steps=0,fired=0;
 for(let s=0;s<450&&rejoined==null;s+=.25){/* stage 3 b-3 (changed 2026-12-03, was 300 s): after the fight the craft fly back to their places, which takes up to JOIN.maxS = 120 s */R.tick(w,.25);
  for(const q of sq){if(q.dogfight===w.time&&q.ind)fired++;
   if(!q.ind){home.delete(q.id);for(const k of [...prev.keys()])if(k.startsWith(q.id+'#'))prev.delete(k);if(broke!=null&&rejoined==null&&sq.every(x=>!x.ind))rejoined=s;continue;}
   if(broke==null)broke=s;if(q.state!=='out'){/* sent home (its laser gas is spent). Stage 3 b-3 (expectation changed 2026-12-03): it is no longer one formation from the next step; its craft form up on the way (s.indJoin) */if(home.has(q.id))assert.ok(q.indJoin!=null,'a squadron sent home in pieces is forming up');home.add(q.id);continue;}assert.equal(q.ind.length,q.n,'one flying craft for each craft left');assert.equal(q.ind.map(c=>c.id).join(),[...q.slots].join(),'the craft are the squadron\'s slots');
   const mean=q.ind.reduce((a,c)=>C.add(a,c.pos),[0,0,0]).map(x=>x/q.ind.length);if(q.indJoin==null)assert.ok(C.len(C.sub(mean,q.pos))<1e-6,'the squadron is where its craft are, on average');else assert.ok(C.len(C.sub(mean,q.pos))<400,'forming up, the squadron\'s point is its formation\'s point, by the middle of its craft');
   for(const c of q.ind){const k=q.id+'#'+c.id,h=prev.get(k),v=C.len(c.vel);steps++;assert.ok(v<=C.propulsionTerminalSpeed(q.drive.p)*1.02,`${q.craft} at ${v} m/s`);assert.ok(Math.abs(C.len(c.f)-1)<1e-9);
    if(h){const a=Math.acos(Math.max(-1,Math.min(1,C.dot(h,c.f))));assert.ok(a<=rate(q)*.25+1e-9,`${q.craft} turned ${a} rad in a tick at ${s}s; its rate allows ${rate(q)*.25}`);}prev.set(k,c.f.slice());
}}}
 assert.ok(broke!=null&&broke<90,'they met and broke at '+broke);assert.ok(steps>1000,'craft steps flown singly: '+steps);assert.ok(fired>20,'ticks with a craft firing: '+fired);
 assert.ok(rejoined!=null,'both were formations again');assert.ok(sq.some(q=>q.n<12),'craft were lost: '+sq.map(q=>q.n));assert.ok(sq.reduce((n,q)=>n+(q.kills||0),0)>=1);
 for(const q of sq)assert.equal((q.downs||[]).filter(d=>d.why==='hull').length,0,q.craft+' lost none to a hull');
});
test('bombers keep their formation under attack; past RULES.airFightMax craft a squadron fights as a formation',()=>{
 {const {w,sq}=meet([{craft:'ywing',n:12,wingNo:1}],[{craft:'tie_ln',n:12,wingNo:1}]),y=sq.find(q=>q.craft==='ywing'),tie=sq.find(q=>q.craft==='tie_ln');let tieBroke=false;
  for(let s=0;s<240&&y.n===12;s+=.25){R.tick(w,.25);assert.ok(!y.ind,'a bomber squadron flies as one');if(tie.ind)tieBroke=true;}
  assert.ok(tieBroke,'the fighters broke onto them');assert.ok(y.n<12,'and brought a bomber down: '+y.n);}
 {const keep=R.RULES.airFightMax;R.RULES.airFightMax=12;try{const {w,sq}=meet([{craft:'xwing',n:12,wingNo:1}],[{craft:'tie_ln',n:12,wingNo:1}]);let most=0,both=0;
   for(let s=0;s<120;s+=.25){R.tick(w,.25);const n=sq.reduce((a,q)=>a+(q.ind?q.ind.length:0),0);most=Math.max(most,n);if(sq.every(q=>q.ind))both++;}
   assert.ok(most>0&&most<=12,'craft flying singly at most: '+most);assert.equal(both,0);}finally{R.RULES.airFightMax=keep;}}
});
test('a launch rail ends clear of its carrier\'s hull, for every example\'s every mouth; one whose plain end is clear is unchanged',()=>{
 let mouths=0,moved=[];
 for(const [k,d] of Object.entries(D)){const p=d.p,ms=p?.mouths||[];if(!ms.length)continue;const sh=C.hullShape(p),M=R.RULES.hullM*.5,inside=e=>{const tb=C.hullTB(sh,e,M);return !!tb&&e[1]<=tb[0]+M&&e[1]>=tb[1]-M;};
  ms.forEach((m,i)=>{mouths++;const r=R.launchRail({p},m),plainEnd=C.add(m.p,C.mul(m.n,R.RULES.exitD)),end=C.add(C.add(m.p,C.mul(m.n,r.exit)),[0,r.off,0]);
   {const tb=C.hullTB(sh,end,0);assert.ok(!tb||end[1]>tb[0]||end[1]<tb[1],`${k} mouth ${i}: the rail ends inside the hull at ${end.map(x=>x.toFixed(0))}`);}
   if(!inside(plainEnd))assert.ok(r.exit===R.RULES.exitD&&r.off===0,`${k} mouth ${i} was clear and is changed`);else{moved.push(k);assert.ok(r.exit>R.RULES.exitD&&r.off===0||r.exit===R.RULES.exitD&&r.off!==0);}});}
 assert.ok(mouths>=50,'mouths looked at: '+mouths);for(const k of ['imperial','imperial2','subjugator','deathstar'])assert.ok(moved.includes(k),k+' has a recessed mouth');
});
test('squadrons launched by the Imperial I\'s recessed hangar door and the Subjugator\'s upper hangars are not lost to their own hull',()=>{
 for(const [design,craft] of [['imperial','tie_ln'],['subjugator','vulture']]){
  const {w,t,sq}=meet([{craft:'xwing',n:12,wingNo:1}],[{craft,n:12,wingNo:1}],design),q=sq.find(x=>x.craft===craft);let out=false,ended=null;
  for(let s=0;s<40;s+=.25){const on=!!q.ops;R.tick(w,.25);if(q.state==='out')out=true;if(on&&!q.ops&&ended==null){ended=s;const l=C.hullLocal(t,q.pos),tb=C.hullTB(C.hullShape(t.p),l,0);assert.ok(!tb||l[1]>tb[0]||l[1]<tb[1],design+': off the rail at '+l.map(x=>x.toFixed(0))+', hull there '+tb);}}
  assert.ok(out&&ended!=null,design+' launched');assert.equal(q.n,12,design+' lost none: '+JSON.stringify(q.downs||[]));}
});

// Review 2026-12-03 (physics-reviewer FAIL 1): the look for a foe every AIR_FIGHT.every seconds must not start the fight over when it
// finds the same foe (fleetTick keeps u.pass: rolls, breaks, the circle). Also: the list of craft follows every loss at once, and a
// squadron called home, or whose carrier is lost, is not left in pieces.
test('a craft that keeps its foe keeps its fight; the craft list follows losses, recalls and the loss of the carrier',()=>{
 const {w,u,sq}=meet([{craft:'xwing',n:12,wingNo:1}],[{craft:'tie_ln',n:12,wingNo:1}]);let kept=0,fresh=0,across=0,rolls=0;const key=c=>c.foe?c.foe.sq+'#'+c.foe.id:null;
 for(let s=0;s<140;s+=.25){const before=new Map();for(const q of sq)if(q.ind)for(const c of q.ind)before.set(q.id+'#'+c.id,{foe:key(c),st:c.st,barrel:c.st?.barrel,pick:q.indPick});
  R.tick(w,.25);
  for(const q of sq)if(q.ind)for(const c of q.ind){const b=before.get(q.id+'#'+c.id);if(!b||!b.foe)continue;if(c.st?.barrel>0)rolls++;
   if(key(c)===b.foe){kept++;assert.equal(c.st,b.st,`${q.craft} ${c.id} kept its foe at ${s}s and its fight was started over`);if(q.indPick!==b.pick)across++;}else{fresh++;if(key(c)){assert.notEqual(c.st,b.st,`${q.craft} ${c.id} took a new foe at ${s}s and kept the old fight`);assert.equal(c.st.foeKey,key(c));}}}
  if(sq.every(q=>q.ind)&&across>40)break;}
 assert.ok(kept>500&&across>40,`craft steps with the same foe: ${kept}, of them across a new look: ${across}`);
 // a foe brought down between two looks: the next foe starts a fight of its own, whoever it is (review 2026-12-03, second round)
 {const q=sq.find(x=>x.side===0&&x.ind?.some(c=>c.foe)),c=q.ind.find(c=>c.foe),e=w.squads.get(c.foe.sq),old=c.st,oldKey=key(c);q.indPick=w.time;/* no new look in the next step */
  assert.equal(R.craftDown(w,e.sys,e,c.foe.id,'pd',u.id),true);R.tick(w,.25);const now=q.ind.find(x=>x.id===c.id);assert.ok(now&&now.foe,'it took another foe in the same step');{assert.notEqual(key(now),oldKey);assert.notEqual(now.st,old,'the fight with the lost foe is not carried to the next');assert.equal(now.st.foeKey,key(now));}}
 const a=sq.find(q=>q.side===0),b=sq.find(q=>q.side===1);assert.ok(a.ind&&b.ind,'both are in pieces for the rest of the test');
 // a loss from outside the air fight (point defence, a ship's guns) with no craft named
 const n=b.n;assert.equal(R.craftDown(w,b.sys,b,null,'pd',u.id),true);assert.equal(b.n,n-1);assert.equal(b.ind.length,b.n,'the craft brought down is off the list at once');
 assert.equal(b.ind.map(c=>c.id).sort().join(),R.squadSlots(b).slice().sort().join());
 // called home: one formation from the next step
 const wing=w.wings.get(a.wing);assert.equal(R.orderWing(w,wing.id,{type:'standby'}),true);R.tick(w,.25);R.tick(w,.25);/* stage 3 b-3 (expectation changed 2026-12-03): called home in pieces it forms up on the way, then is one formation, without a jump */assert.ok(!a.ind||a.indJoin!=null,'the squadron called home is forming up ('+a.state+')');
 {let n=0,snap=0;while(a.ind&&n++<4*(R.JOIN.maxS+5)){const at=new Map(a.ind.map(c=>[c.id,C.add(c.pos,C.mul(c.vel,.25))])),far=C.len(C.sub(w.units.get(a.home).pos,a.pos));R.tick(w,.25);if(!a.ind&&a.state==='return'&&far>R.JOIN.homeM+C.hullShape(w.units.get(a.home).p).R+500/* nearer than JOIN.homeM from its carrier's hull it is one formation at once, for the landing */)for(const q of R.squadPlaces(a))if(at.has(q.id))snap=Math.max(snap,C.len(C.sub(q.pos,at.get(q.id))));}assert.ok(!a.ind&&a.indJoin==null,'one formation in the end ('+a.state+')');assert.ok(snap<=Math.max(R.JOIN.near+25,a.joinEnd||0),'no jump into formation away from the carrier: '+snap);}
 // the carrier is lost with its squadron still in pieces
 if(!b.ind){for(let i=0;i<40&&!b.ind;i++)R.tick(w,.25);}
 const home=w.units.get(b.home);home.hp=0;home.dead=true;home.alive=false;for(let i=0;i<8;i++)R.tick(w,.25);
 assert.ok(!b.ind||b.state==='out','a squadron whose carrier is lost is either still flying or not in pieces: '+b.state+' '+(b.ind?b.ind.length:0));
 // a squadron written off while in pieces leaves no list behind (the next step of its system clears what is left)
 {const m=meet([{craft:'xwing',n:12,wingNo:1}],[{craft:'tie_ln',n:12,wingNo:1}]);for(let i=0;i<400&&!m.sq.every(q=>q.ind);i++)R.tick(m.w,.25);const c=m.sq.find(q=>q.ind);assert.ok(c,'a squadron is in pieces');c.state='lost';c.n=0;R.tick(m.w,.25);assert.equal(c.ind,null);}
});
// Review 2026-12-03 (physics-reviewer 2): a strategic craft is a view on its squadron's drive (Object.create), so what it inherits
// (heat, grid, fuel) must reach the step: with the drive shut down it drifts, as a fleet unit does.
test('a craft whose drive is shut down drifts; a view on a unit steps as the unit itself',()=>{
 const xs=C.buildDesign('craft_xwing'),p=C.fleetProfile(C.computeStats(xs),xs.name,xs),base=C.fleetUnit('a','craft_xwing',plain(p),0),foe=C.fleetUnit('b','craft_xwing',plain(p),1);
 base.pos=[0,0,0];base.yaw=0;base.velocity=[250,0,40];foe.pos=[900,100,600];foe.yaw=2;foe.velocity=[-200,0,90];C.fleetBattle([base,foe],true);/* sets the units up (grid, heat) as a battle does */base.pos=[0,0,0];base.yaw=0;base.velocity=[250,0,40];foe.pos=[900,100,600];foe.yaw=2;foe.velocity=[-200,0,90];
 const view=Object.create(base);view.pos=[0,0,0];view.velocity=[250,0,40];view.yaw=0;view.att={f:[1,0,0],up:[0,1,0]};
 const P=()=>({target:'b',phase:'dogfight',side:0}),live=C.craftFightStep(view,foe,P(),.25,C.propulsionMotion(base)),own=C.craftFightStep({...base,att:{f:[1,0,0],up:[0,1,0]}},foe,P(),.25,C.propulsionMotion(base));
 assert.ok(C.len(C.sub(live.velocity,own.velocity))<1e-9&&C.len(C.sub(live.pos,own.pos))<1e-9,'a view on a unit steps as the unit itself');assert.notEqual(live.att.up.join(),'0,1,0','it rolls onto its foe');
 base.ht={...(base.ht||{}),online:false};const off=C.craftFightStep(view,foe,P(),.25,C.propulsionMotion(base)),drift=C.integratePropulsionMotion(base,[250,0,40],[0,0,0],.25);
 assert.ok(C.len(C.sub(off.velocity,drift.velocity))<1e-9,'shut down, it drifts');assert.equal(off.angle,0);assert.equal(off.att.f.join(),'1,0,0');
});

// Stage 3 b-2 (2026-12-03): a squadron lined up on its attack run flies craft by craft from RULES.runBreakK times its gun range,
// through the pass and the breaking away, and is one formation again when the wing turns for its next pass or home. The run itself
// (release, strafe, bombs) is still the squadron's (★).
function strike(craft,approach,lift=0){
 const da=plain(D.venator),db=plain(D.imperial);da.key='A';db.key='B';
 const w=R.createWorld({mode:'test',region:'kuat',seed:13,sensors:false,designs:[da,db],sides:[{faction:'rebel',ai:false},{faction:'empire',ai:false}],fleets:[[{design:'A',air:[{craft,n:12,wingNo:1}]}],[{design:'B'}]]});
 const gs=[...w.groups.values()],g=gs.find(g=>g.side===0),fg=gs.find(g=>g.side===1),u=w.units.get(g.flag),t=w.units.get(fg.flag),f=[Math.cos(u.yaw),0,Math.sin(u.yaw)];
 fg.sys=u.sys;t.sys=u.sys;t.pos=C.add(u.pos,C.mul(f,40000));t.pos[1]+=lift;t.yaw=u.yaw+Math.PI;t.velocity=[0,0,0];R.orderGroup(w,fg.id,{type:'hold'});R.orderGroup(w,g.id,{type:'hold'});
 const wing=[...w.wings.values()].find(x=>x.side===0);assert.equal(R.orderWing(w,wing.id,{type:'strike',target:t.id,approach}),true);return {w,u,t,wing,s:[...w.squads.values()].find(q=>q.side===0)};
}
test('a squadron on its attack run flies craft by craft, within each craft\'s turn rate and clear of the hull, and is a formation again after',()=>{
 const sides=new Set();
 for(const [craft,approach,lift] of [['xwing','bow',0],['ywing','stern',0],['tie_ln','port',0],['ywing','below',0],['xwing','bow',3000]/* a level approach from under the target: the run passes under the hull (runSide -1), with no floor to hold the craft down (physics review 2026-12-03) */]){
  const {w,t,wing,s}=strike(craft,approach,lift),prev=new Map(),sh=C.hullShape(t.p);let broke=0,rejoined=0,steps=0,inRunOnly=true,worst=0,side=0,through=0,over=0,wrong=0,snap=0;
  for(let tm=0;tm<280&&!((s.runs||0)>=1&&!s.ind&&wing.phase!=='run'&&wing.phase!=='egress');tm+=.25){const had=!!s.ind,was=wing.phase,at=new Map((s.ind||[]).map(c=>[c.id,C.add(c.pos,C.mul(c.vel,.25))]));R.tick(w,.25);
   if(!had&&s.ind){broke++;assert.equal(s.indRun,t.id);side=s.runSide;}if(had&&!s.ind){rejoined++;prev.clear();/* stage 3 b-3: it became one formation with every craft at its place, not by a jump */for(const p of R.squadPlaces(s))if(at.has(p.id))snap=Math.max(snap,C.len(C.sub(p.pos,at.get(p.id))));}
   if(!s.ind)continue;if(!['run','egress'].includes(wing.phase)&&!['run','egress'].includes(was)&&s.indJoin==null)inRunOnly=false;/* stage 3 b-3 (expectation changed 2026-12-03): after the wing has turned away its craft are still in the list while they fly back to their places (s.indJoin), no longer one formation from the next step */assert.equal(s.ind.length,s.n);
   for(const c of s.ind){steps++;const h=prev.get(c.id);if(h){const a=Math.acos(Math.max(-1,Math.min(1,C.dot(h.f,c.f))));worst=Math.max(worst,a/.25);const nk=Math.max(1,Math.ceil(C.len(C.sub(c.pos,h.p))/40));/* the spacing hullContact uses */for(let i=1;i<nk;i++){const k=i/nk,m=C.hullLocal(t,C.add(C.mul(h.p,1-k),C.mul(c.pos,k))),b=C.hullTB(sh,m,0);if(b&&m[1]<=b[0]&&m[1]>=b[1])through++;}}prev.set(c.id,{f:c.f.slice(),p:c.pos.slice()});
    const l=C.hullLocal(t,c.pos),tb=C.hullTB(sh,l,0);assert.ok(!tb||l[1]>tb[0]||l[1]<tb[1],`${craft} ${approach}: a craft inside the hull at ${l.map(x=>x.toFixed(0))}`);if(tb){over++;if(Math.sign(l[1]-(tb[0]+tb[1])/2)!==s.runSide)wrong++;}}}
  assert.ok(broke>=1&&rejoined>=1&&steps>100,`${craft} ${approach}: broke ${broke}, formation again ${rejoined}, craft steps ${steps}`);assert.ok(inRunOnly,'in pieces only on the run, the breaking away and while forming up after');assert.ok(snap<=R.JOIN.near+25,`${craft} ${approach}: a craft was ${snap} m from its place when the squadron became one formation`);
  assert.ok(worst<=Math.min(1,s.drive.p.turnRate)*1.0001+1e-9,`${craft} ${approach}: a craft turned at ${worst} rad/s; its rate is ${s.drive.p.turnRate}`);sides.add(side);if(approach==='below'||lift>0)assert.equal(side,-1,'from below it runs under the hull');assert.ok(over>0&&wrong===0,`${craft} ${approach} ${lift}: over the hull's outline for ${over} craft steps, ${wrong} of them on the other side of it`);assert.equal(through,0,`${craft} ${approach} ${lift}: craft steps that crossed the hull`);
  assert.ok((s.runs||0)>=1&&s.dmg>0,`${craft} ${approach}: runs ${s.runs}, damage ${s.dmg}`);assert.equal((s.downs||[]).filter(d=>d.why==='hull').length,0);
 }
 assert.ok(sides.has(1)&&sides.has(-1),'runs over and under the hull: '+[...sides]);
});

// Review 2026-12-03 (regression-reviewer): a run cut short leaves no squadron in pieces.
test('a squadron in pieces on its run is one formation again when the wing is called off or its target is lost',()=>{
 for(const how of ['standby','cap','target lost','order changed under it']){const {w,u,t,wing,s}=strike('xwing','bow');let n=0;while(!s.ind&&n++<600)R.tick(w,.25);assert.ok(s.ind&&s.indRun===t.id,how+': in pieces on its run');
  if(how==='target lost'){t.hp=0;t.dead=true;t.alive=false;}else if(how==='order changed under it'){/* as the automatic orders do (aiWing writes wing.auto and leaves the phase): the order is no longer the strike, the phase still 'run' */const ph=wing.phase;wing.order={type:'escort',target:wing.home};assert.ok(['run','egress'].includes(ph));}else assert.equal(R.orderWing(w,wing.id,how==='cap'?{type:'cap',point:C.add(u.pos,[0,0,9000]),radius:6000}:{type:'standby'}),true);
  R.tick(w,.25);R.tick(w,.25);assert.equal(s.ind??null,null,how+': one formation');assert.equal(s.indRun??null,null);assert.ok(C.len(s.vel)>300,how+': still flying at '+C.len(s.vel));
  for(let i=0;i<40;i++)R.tick(w,.25);assert.ok(!s.indRun&&(s.n===12||(s.downs||[]).every(d=>d.why!=='hull')));}
});

// Stage 3 b-3 (2026-12-03; user「爆弾投下とミサイル/魚雷投下、機銃掃射は単機ごとで対艦攻撃(各機の連携は行う)」): on its run each craft lets its
// stores go, strafes and drops by itself, from where it is; the squadron's stores are spent once and its damage is the sum of its craft's.
test('on its run each craft releases its stores, strafes and drops its bombs by itself; the squadron\'s stores are spent once',()=>{
 for(const [craft,approach] of [['xwing','bow'],['tie_sa','bow']]){
  const {w,t,wing,s}=strike(craft,approach),ammo0=s.ammo.slice(),seen=new Set(),from=[],dmgT=new Set(),shotT=new Map();let last=s.dmg||0,spent=null,broke=false,maxOff=0;
  for(let tm=0;tm<200&&!((s.runs||0)>=1&&!s.ind);tm+=.25){const pos=new Map((s.ind||[]).map(q=>[q.id,q.pos.slice()])),was=new Map((s.ind||[]).map(q=>[q.id,[!!q.rel,!!q.shot,!!q.ran]]));R.tick(w,.25);if(s.ind&&s.indRun===t.id)broke=true;
   for(const m of w.missiles)if(m.sq===s.id&&!seen.has(m.id)){seen.add(m.id);/* the round left from a craft's place at the start of this step, not from the squadron's centre */let best=Infinity;for(const p of pos.values())best=Math.min(best,C.len(C.sub(p,m.pos)));from.push({t:w.time,n:m.n,bomb:!!m.bomb,kind:m.kind,off:best});}
   if((s.dmg||0)>last+1e-12){dmgT.add(w.time);last=s.dmg;}
   for(const q of s.ind||[]){const b=was.get(q.id);if(b&&!b[1]&&q.shot)shotT.set(q.id,w.time);}
   if((s.runs||0)>=1&&!spent)spent=s.ammo.slice();}
  assert.ok(broke,craft+': in pieces on its run');const stores=from.filter(m=>!m.bomb),bombs=from.filter(m=>m.bomb);
  // each station that let go: twelve rounds' worth, in twelve places, a craft's salvo each; the squadron's count went down by one salvo
  s.ldg.forEach((x,i)=>{const k=Math.min(ammo0[i],x.salvo),rs=from.filter(m=>m.kind===x.kind&&!!m.bomb===!!x.bomb);if(!(k>0)||!rs.length)return;assert.equal(rs.length,12*s.ldg.filter(y=>y.kind===x.kind&&!!y.bomb===!!x.bomb).length,`${craft} ${x.kind}: ${rs.length} salvoes for 12 craft`);assert.ok(rs.every(m=>m.n===k),'a craft\'s salvo each');assert.equal(spent[i],ammo0[i]-k,`${craft} ${x.kind}: the squadron's stores spent once`);});
  assert.ok(stores.length+bombs.length>=12,`${craft}: let go ${stores.length} + ${bombs.length}`);for(const m of from)maxOff=Math.max(maxOff,m.off);assert.ok(maxOff<1,`${craft}: a round left ${maxOff} m from any craft`);
  assert.equal(shotT.size,12,craft+': every craft strafed once');if(craft==='tie_sa')assert.ok(bombs.length===12,'twelve bomb salvoes: '+bombs.length);
  assert.ok(s.dmg>0);
 }
});
test('a craft shot down before its turn takes its share of the salvo with it; a second break on the same run lets nothing go twice',()=>{
 const {w,t,wing,s}=strike('ywing','bow');let n=0;while(!s.ind&&n++<600)R.tick(w,.25);assert.ok(s.ind&&s.indRun===t.id);assert.ok(s.ind.every(q=>!q.rel&&!q.shot&&!q.ran),'nothing let go yet at the break');
 const id=R.squadSlots(s)[0];R.craftDown(w,s.sys,s,id,'pd',t.id);assert.equal(s.n,11);const seen=[];
 for(let i=0;i<400&&!((s.runs||0)>=1);i++){R.tick(w,.25);for(const m of w.missiles)if(m.sq===s.id&&!seen.includes(m))seen.push(m);}
 const kinds=new Map();for(const m of seen){const k=m.kind+(m.bomb?':b':'');kinds.set(k,(kinds.get(k)||0)+1);}assert.ok(kinds.size>=1);for(const [k,c] of kinds)assert.ok(c<=s.n+1&&c<=11,`${k}: ${c} salvoes from at most 11 craft`);
 // a squadron that has let its torpedoes go, is made one formation and breaks again on the same run: its craft start as having let go
 const {w:w2,t:t2,s:s2}=strike('xwing','bow');n=0;while(!(s2.fired&&s2.ind)&&n++<800)R.tick(w2,.25);assert.ok(s2.fired&&s2.ind&&s2.indRun===t2.id);const all=new Set(w2.missiles.filter(m=>m.sq===s2.id).map(m=>m.id)),am=s2.ammo.slice();
 s2.ind=null;s2.indRun=null;let again=false;for(let i=0;i<60&&!((s2.runs||0)>=1);i++){R.tick(w2,.25);if(s2.ind){again=true;assert.ok(s2.ind.every(q=>q.rel),'they have let go already');}for(const m of w2.missiles)if(m.sq===s2.id)all.add(m.id);}
 assert.ok(again,'it broke again on the same run');assert.ok(all.size<=12,'torpedo salvoes on the one run: '+all.size);assert.deepEqual(s2.ammo,am);
});

// 2026-12-04: the paths of stage 3 b-3 that had no test (docs/benchmarks/strategic-movement-2026-12-03/README.md, "テストの無い経路"), and the
// time a squadron has to line up on a run from above or below (RULES.runLineMinS).
test('fast craft line up on a run from above or below in time, and fly it craft by craft',()=>{
 // Until 2026-12-04 the limit was distance / cruise speed * 3 + 6 s. A squadron slows to turn onto its entry, so the time it needs does not
 // fall with its cruise speed: X-wings, A-wings and TIE/ln ran out of time on every such run (attackRun.late) and stayed one formation.
 for(const [craft,approach] of [['xwing','above'],['awing','below'],['tie_ln','above']]){const {w,t,wing,s}=strike(craft,approach);let ready=null,late=null,lim=null,broke=false,t0=null;
  for(let i=0;i<1200&&!(s.runs>=1);i++){const was=wing.phase;R.tick(w,.25);if(wing.phase==='run'&&was!=='run'&&t0==null){t0=w.time;lim=wing.attackRun.until-w.time;}
   if(t0!=null&&wing.phase==='run'){const r=wing.attackRun;if(r.lineReady&&ready==null){ready=w.time-t0;late=!!r.late;}if(s.ind&&s.indRun===t.id)broke=true;}}
  assert.equal(late,false,`${craft} ${approach}: lined up after ${ready} s of ${lim} s`);assert.ok(lim>=R.RULES.runLineMinS,`${craft} ${approach}: ${lim} s to line up`);assert.ok(broke,`${craft} ${approach}: craft by craft on its run`);
  assert.ok(s.runs>=1&&s.dmg>0);assert.equal((s.downs||[]).filter(d=>d.why==='hull').length,0);}
 // A level run is lined up from the start, and the same limit is the limit of the run itself (forced release, breaking away): unchanged (physics review 2026-12-04).
 for(const [craft,approach] of [['xwing','bow'],['ywing','port']]){const {w,t,wing,s}=strike(craft,approach);let lim=null,want=null;
  for(let i=0;i<1200&&lim==null;i++){const was=wing.phase,c=s.pos.slice();R.tick(w,.25);if(wing.phase==='run'&&was!=='run'){lim=wing.attackRun.until-w.time;assert.equal(wing.attackRun.lineReady,true);want=[c,s.pos].map(p=>Math.max(12,C.len(C.sub(t.pos,p))/Math.max(100,C.propulsionTerminalSpeed(s.drive.p)*C.CRUISE_SPEED_TARGET.target)*3+6));}}
  assert.ok(lim!=null&&lim>=Math.min(...want)-1e-6&&lim<=Math.max(...want)+1e-6,`${craft} ${approach}: ${lim} s for its run; distance / cruise speed * 3 + 6 gives ${want}`);assert.ok(lim<R.RULES.runLineMinS);}
});
// A raid: the carrier in one system, its target in the next (as tests/raid-regressions.cjs sets it up).
function raid(){
 const w=R.createWorld({mode:'test',region:'kuat',seed:13,sensors:false,designs:['mc80home','imperial'].map(k=>plain(D[k])),sides:[{faction:'rebel',ai:false},{faction:'empire',ai:false}],fleets:[[{design:'mc80home',air:[{craft:'xwing',n:12}]}],[{design:'imperial'}]]});
 const us=[...w.units.values()],home=us.find(u=>u.side===0),t=us.find(u=>u.side===1),wing=[...w.wings.values()][0],s=w.squads.get(wing.squads[0]),g=w.groups.get(home.group),from=home.sys,edge=w.sector.edges[w.sector.systems[from].links[0]],to=edge.a===from?edge.b:edge.a;
 for(const u of us){u.manual=false;u.velocity=[0,0,0];u.warp=null;u.jump=null;R.orderUnit(w,u.id,{type:'hold'});}
 return {w,home,t,wing,s,g,from,to};
}
test('a raiding squadron recalled in pieces on its run is one formation at once, and comes home through hyperspace',()=>{
 const {w,home,t,wing,s,from,to}=raid();t.sys=to;t.pos=[0,0,0];w.groups.get(t.group).sys=to;assert.equal(R.orderRaid(w,wing.id,to).ok,true);
 let n=0;while(!(s.ind&&s.indRun)&&n++<1600)R.tick(w,.25);assert.ok(s.ind&&s.indRun===t.id&&s.sys===to,'in pieces on its run in the raided system');for(let i=0;i<24;i++)R.tick(w,.25);assert.ok(s.ind,'still on its run');
 const mean=s.ind.reduce((a,c)=>C.add(a,c.pos),[0,0,0]).map(x=>x/s.ind.length);assert.equal(R.orderWing(w,wing.id,{type:'standby'}),true);R.tick(w,.25);R.tick(w,.25);
 assert.equal(s.ind??null,null,'one formation: the way home of a raid is steered as a formation');assert.equal(s.indRun??null,null);assert.equal(s.indJoin??null,null);assert.equal(s.state,'return');
 assert.ok(C.len(C.sub(s.pos,mean))<1500,'it goes on from where its craft were, '+C.len(C.sub(s.pos,mean))+' m off');assert.ok(C.len(s.vel)>300,'still flying, at '+C.len(s.vel));
 for(n=0;s.state!=='docked'&&n<3200;n++){R.tick(w,.25);assert.equal(s.ind??null,null);}assert.equal(s.state,'docked');assert.equal(home.sys,from);assert.equal(s.n,12);
});
test('a squadron forming up on its way home when its carrier jumps is one formation, and follows it',()=>{
 const {w,home,t,wing,s,g,from,to}=raid(),f=[Math.cos(home.yaw),0,Math.sin(home.yaw)];t.sys=from;w.groups.get(t.group).sys=from;t.pos=C.add(home.pos,C.mul(f,40000));
 assert.equal(R.orderWing(w,wing.id,{type:'strike',target:t.id,approach:'bow'}),true);let n=0;while(!(s.ind&&s.indRun)&&n++<1200)R.tick(w,.25);assert.ok(s.ind&&s.indRun);for(let i=0;i<32;i++)R.tick(w,.25);assert.ok(s.ind,'still on its run');
 // the departure of tests/fighter-follow-integration.cjs: a full charge, the bow on the jump vector
 const route=R.routePath(w.sector,from,to),a=w.sector.systems[route.path[0]].pos,b=w.sector.systems[route.path[1]].pos;home.yaw=Math.atan2(b[1]-a[1],b[0]-a[0]);home.velocity=[0,0,0];for(const id of g.units){const u=w.units.get(id);if(u)u.hyperE=C.hyperChargeNeedJ(u.p);}
 assert.equal(R.orderJump(w,g.id,to).ok,true);R.tick(w,.25);assert.equal(s.state,'return');assert.ok(s.ind&&s.indJoin!=null,'recalled for the jump in pieces: forming up on the way');
 g.spool.t=g.spool.need-.25;for(n=0;n<80&&!s.follow;n++)R.tick(w,.25);assert.ok(s.follow,'it follows its carrier with its own hyperdrive');R.tick(w,.25);
 assert.equal(s.ind??null,null,'one formation for the jump');assert.equal(s.indJoin??null,null);
 for(n=0;s.state!=='docked'&&n<3200;n++){R.tick(w,.25);assert.equal(s.ind??null,null);}assert.equal(s.state,'docked');assert.equal(s.sys,to);assert.equal(home.sys,to);assert.equal(s.n,12);
});
test('a squadron forming up that the enemy comes upon fights on from where its craft are; forming up ends at JOIN.maxS',()=>{
 const {w,t,sq}=meet([{craft:'xwing',n:12,wingNo:1}],[{craft:'tie_ln',n:6,wingNo:1},{craft:'tie_ln',n:12,wingNo:2}]),a=sq.find(q=>q.side===0),w2=[...w.wings.values()].filter(x=>x.side===1)[1],b2=sq.find(q=>q.wing===w2.id);
 assert.equal(R.orderWing(w,w2.id,{type:'cap',point:C.add(t.pos,[0,0,90000]),radius:6000}),true);/* the second enemy squadron waits far off */
 let n=0;while(!(a.ind&&a.indJoin>=3&&a.state==='out')&&n++<2400)R.tick(w,.25);assert.ok(a.ind&&a.indJoin>=3,'the first fight over, forming up');assert.ok(!b2.ind&&b2.state==='out'&&b2.n===12);
 // forming up left alone ends by JOIN.maxS at the latest (a squadron circling its patrol point: measured 120 s, some craft still 100 to 300 m out)
 {const x=meet([{craft:'xwing',n:12,wingNo:1}],[{craft:'tie_ln',n:6,wingNo:1}]),q=x.sq.find(q=>q.side===0);let most=0,ended=false,m=0;while(!(q.ind&&q.indJoin!=null)&&m++<2400)R.tick(x.w,.25);
  for(m=0;m<2400&&!ended;m++){R.tick(x.w,.25);if(q.ind&&q.indJoin!=null){most=Math.max(most,q.indJoin);assert.equal(q.ind.length,q.n);}else if(q.ind)most=0;/* the enemy came upon it again */else ended=true;}
  assert.ok(ended&&!q.ind,'one formation after '+most+' s');assert.ok(most<=R.JOIN.maxS,'forming up took '+most+' s');assert.ok(q.joinEnd<=R.JOIN.near||most>=R.JOIN.maxS-.25,`ended ${q.joinEnd} m out after ${most} s`);assert.ok(q.n>0&&C.len(q.vel)>100);}
 // a craft moves by about its own speed times the step: one flown twice in the step it is taken up again (once to its place, once in its fight) would move about double
 const snapOf=()=>new Map(a.ind.map(c=>[c.id,{p:c.pos.slice(),v:C.len(c.vel)}])),moved=(c,h)=>{const d=C.len(C.sub(c.pos,h.p)),lim=(Math.max(h.v,C.len(c.vel))*1.15+40)*.25;assert.ok(d<=lim,`a craft moved ${d} m in a step at ${h.v} to ${C.len(c.vel)} m/s`);};
 const at=snapOf();b2.pos=C.add(a.pos,[0,200,1200]);R.tick(w,.25);
 assert.ok(a.ind&&a.indJoin==null,'its craft fight on');assert.equal(a.ind.length,a.n);for(const c of a.ind)moved(c,at.get(c.id));
 let fought=0;for(let i=0;i<8;i++){const p=snapOf();R.tick(w,.25);assert.ok(a.ind&&a.indJoin==null);if(a.dogfight===w.time)fought++;for(const c of a.ind)if(p.has(c.id))moved(c,p.get(c.id));}
 assert.ok(fought>=6,'in its air fight again: '+fought+' of 8 steps');assert.ok(b2.ind,'and the squadron that came upon it');
});
test('a craft of a squadron forming up on its way home that flies into a hull is lost to it',()=>{
 const {w,u,t,sq}=meet([{craft:'xwing',n:12,wingNo:1}],[{craft:'tie_ln',n:12,wingNo:1}],'imperial'),a=sq.find(q=>q.side===0);
 let n=0;while(!(a.ind&&a.indJoin==null)&&n++<1200)R.tick(w,.25);for(let i=0;i<40;i++)R.tick(w,.25);assert.ok(a.ind&&a.n===12,'in its air fight');
 assert.equal(R.orderWing(w,a.wing,{type:'standby'}),true);R.tick(w,.25);R.tick(w,.25);assert.equal(a.state,'return');assert.ok(a.ind&&a.indJoin!=null,'sent home in pieces: forming up on the way');
 // one craft is put in the middle of the enemy carrier's hull (a state the test sets by hand: the way home does not steer round hulls, and this is the check that takes the craft)
 const sh=C.hullShape(t.p),tb=C.hullTB(sh,[0,0,0],0),c=a.ind[3];c.pos=[t.pos[0],t.pos[1]+(tb[0]+tb[1])/2,t.pos[2]];R.tick(w,.25);
 assert.equal(a.n,11);assert.equal(a.ind.length,11);assert.ok(!a.ind.some(x=>x.id===c.id));const d=a.downs[a.downs.length-1];assert.equal(d.why,'hull');assert.equal(d.by,t.id);assert.equal(d.id,c.id);
 for(n=0;a.state!=='docked'&&n<2400;n++)R.tick(w,.25);assert.equal(a.state,'docked');assert.equal(a.n,11);assert.equal(a.ind??null,null);
});
