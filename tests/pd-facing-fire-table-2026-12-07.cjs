// J12-a (2026-12-07): user answers of 2026-12-05 to the judgment audit (docs/judgment-audit-2026-12-04.md).
//  - Q-3「A」: a point-defence or dual-purpose gun never fires at a ship; with automatic interception OFF it is idle.
//  - Q-9「A」: the fleet profile's gun figures are built from the mounts as they fire: no point defence, guns outside the
//    fire-control count only by eye (2 km), ion guns only on a field that is down.
//  - M-4「A」(facing): the fleet battle's point defence engages a round or a craft only from a side one of its guns faces.
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict'),{test}=require('node:test');
const root=path.resolve(process.env.KS_TEST_ROOT||path.join(__dirname,'..')),cx=vm.createContext({console});
for(const file of ['data/reference.js','data/imperial2.js','data/fleet.js','js/core.js'])vm.runInContext(fs.readFileSync(path.join(root,file),'utf8'),cx,{filename:file});
const C=vm.runInContext('Core',cx),copy=x=>JSON.parse(JSON.stringify(x)),cache=new Map(),statsOf=new Map();
// A 500 m box with a reactor, fuel, a pump and laser gas (the pattern of tests/point-defense-toggle.cjs). The point-defence
// gun stands on the top face, so its arcs cover forward, aft, both sides and up, and not down.
function profile(key){
 if(!cache.has(key)){
  const ship=C.newShip({L:500,W:300,H:160,plan:'rect',sec:'rect'},'J12-a '+key);
  ship.parts=[{id:1,k:'gen',d:100,c:[250,80,0]},{id:3,k:'fuel',d:40,c:[100,80,0]},{id:4,k:'pump',d:21,c:[250,80,-75]}];
  const fits=[{id:2,k:'pd',p:[250,160,0],a:2,ped:0,base:0,low:0,float:false}];let id=10;
  if(key==='armed'){for(const x of [60,130,200,300,370,440])fits.push({id:id++,k:'triple40',p:[x,160,60],a:2,ped:0,base:0,low:0,float:false});fits.push({id:id++,k:'ion',p:[300,160,-60],a:2,ped:0,base:0,low:0,float:false});}
  ship.fits=fits;ship.nextId=id;/* 2026-12-08 #82 (user「レーザーガスを貯蔵区画に統合」): the laser-gas device is retired; the same 64000 m³ of gas is held by a storage zone */require('./helpers/store-gas.cjs').loadGas(C,ship,64000);if(key!=='aggregate')assert.equal(C.enableSurfaceMode(ship,true).ok,true);
  const S=C.computeStats(ship);statsOf.set(key,S);cache.set(key,C.fleetProfile(S,ship.name,ship));
 }
 return copy(cache.get(key));
}
const near=(a,b,tol,msg)=>assert.ok(Math.abs(a-b)<=tol*Math.max(1,Math.abs(b)),`${msg||''} ${a} vs ${b}`);
/* 2026-12-25 fixture changed (user「主砲管制枠の機能を無くす」, docs/main-gun-choice-2026-12-25.md): by eye alone fire the trench rows now, so the tests of the eye range mark the six triple turbolasers as such a row and make
   the table again (before, the count of directed guns left them out: one slot, taken by the ion cannon). */
const byEye=p=>{for(const m of p.surface.mounts)if(m.gun>0&&!C.pdMount({p},m)){m.controlled=false;m.trenchAggregate=true;}C.fleetFireTable(p,statsOf.get('armed'));return p;};
const target=d=>({pos:[d,0,0],p:{len:100,width:50,height:20},yaw:0,shield:0,shieldMax:0});

test('Q-3: a point-defence gun adds nothing to fire on a ship, automatic interception ON or OFF, surface or aggregate',()=>{
 for(const key of ['pd','aggregate']){
  const p=profile(key);
  if(key==='pd'){assert.equal(p.surface.mounts.length,1);assert.equal(C.pdMount({p},p.surface.mounts[0]),true,'the mount is point defence');}else assert.equal(p.surface,undefined);
  for(const enabled of [true,false]){
   const u=C.fleetUnit('own','own',copy(p),0);u.pos=[0,0,0];u.yaw=0;C.setAutomaticPointDefense(u,enabled);
   assert.equal(C.fleetFire(u,target(1000),1000).gun,0,`${key} ${enabled?'ON':'OFF'}: no gun fire at a ship`);
   if(key==='pd')assert.equal(C.surfaceFleetFire(u,target(1000),1000).gun,0,`surface ${enabled?'ON':'OFF'}`);
  }
 }
});

test('Q-9: the fleet table leaves point defence out, keeps a trench row to 2 km and counts ion only on a downed field',()=>{
 const p=profile('armed'),ms=p.surface.mounts;assert.equal(p.fireTable,1);
 // First as the profile stands: the six triple turbolasers fire to their own reach (2026-12-25). Then laid by eye.
 const guns=ms.filter(m=>m.gun>0&&!C.pdMount({p},m));assert.equal(guns.length,6);assert.ok([...guns,ms.find(m=>m.ion>0)].every(m=>m.controlled===true),'every gun but the point defence');
 for(const r of Object.values(p.gunBandRules).flat())assert.equal(r.eyeM,undefined,'no sight limit');assert.ok(C.bandFireAt(p,2500)>0,'they fire beyond 2 km');assert.ok(p.gunRateBest>0);
 byEye(p);
 assert.ok(p.gunBands.close.every(v=>v===0),'the point-defence gun is not in the ship-fire table');
 const rows=Object.values(p.gunBandRules).flat();assert.ok(rows.length>0);for(const r of rows)assert.equal(r.eyeM,2000,'a row laid by eye carries the eye range');
 assert.equal(C.gunShotShare(rows[0],2500),0);assert.ok(C.gunShotShare(rows[0],1500)>0);
 assert.ok(C.bandFireAt(p,1500)>0,'within 2 km the eye guns fire');assert.equal(C.bandFireAt(p,2500),0,'beyond 2 km no gun fires on a ship with its field up');
 assert.ok(C.bandFireAt(p,2500,{fieldDown:true})>0,'the directed ion cannon fires on a downed field');assert.ok(C.bandFireAt(p,1500,{fieldDown:true})>C.bandFireAt(p,1500));
 assert.equal(p.gunRateBest,0,'the directed gun rate counts no eye gun');assert.ok(p.ionRateBest>0);
 assert.equal(C.ionFieldDown({shieldMax:100,shield:5}),true);assert.equal(C.ionFieldDown({shieldMax:100,shield:50}),false);assert.equal(C.ionFieldDown({}),true);
 assert.ok(C.fleetReach(p)>2000,'the reach is the ion cannon\'s');
});

test('M-4 facing: point defence on the top face does not engage what comes from below',()=>{
 const p=profile('aggregate');assert.equal(p.aaArcs[5],0,'no arc downward');assert.ok(p.aaArcs[4]>0);
 const u=C.fleetUnit('own','own',copy(p),0);u.pos=[0,0,0];u.yaw=0;u.dualDefense=true;u.dualWeights=p.dualPurpose?.tiers?.map(()=>1)/* as fleetDefense sets them each step while ON */;
 assert.equal(C.pdFacing(u,[0,-1500,0]),0);assert.ok(C.pdFacing(u,[0,1500,0])>0);assert.ok(C.pdFacing(u,[1500,0,0])>0);
 const fly=(from,vel,until)=>{const own=C.fleetUnit('own','own',copy(p),0),foe=C.fleetUnit('foe','enemy',copy(p),1);own.pos=[0,0,0];foe.pos=[0,0,20000];own.yaw=foe.yaw=0;own.order.fire=foe.order.fire=false;foe.manual=true;
  const b=C.fleetBattle([own,foe],true),m={id:'m1',salvo:'m1',team:foe.team,side:foe.side,from:foe.id,target:own.id,n:1,tt:25,kind:'shipMsl',pos:from.slice(),vel,s:100,top:100,life:60,range:60000,traveled:0,unguided:true};(b.missiles||(b.missiles=[])).push(m);
  for(let i=0;i<80&&m.n>0&&until(m);i++)C.fleetTick(b,.25,{collide:false});return m;};
 // 2026-12-26 test code changed (#231): the rounds fly straight on (unguided). They steer now at the place the guns are laid on, here a metre from the box's middle, and the case asks for a round exactly on the axis:
 // the arcs' shares go by the bearing's parts, so a round a metre off it, 1,434 m below, already has the side guns' fire (the same before the change).
 const below=fly([0,-1500,0],[0,100,0],m=>m.pos[1]<-300)/* stop before the step that carries it past the hull (collision off) */;assert.ok(below.pos[1]>=-300&&below.pos[1]<-80,'it came up under the hull: '+below.pos[1]);assert.equal(below.pdShotAt||0,0,'not engaged while below');
 const side=fly([1500,0,0],[-100,0,0],m=>m.pos[0]>300);assert.ok((side.pdShotAt||0)>0,'engaged from the side');
});

// Physics review of J12-a (FAIL 4): point defence pays for the share of its guns that face a point (the arcs, as the request is made), and now fires
// that share too: fundAutomaticPointDefense tells the share (.facing), and the fleet battle scales its bolts by it, so a salvo from a side the
// top-mounted gun covers only in part takes that part of the fire (it took the whole battery's).
test('M-4 facing share: point defence fires at a salvo the share of its guns that face it, the share it pays for',()=>{
 const p=profile('aggregate'),unit=()=>{const u=C.fleetUnit('own','own',copy(p),0);u.pos=[0,0,0];u.yaw=0;u.dualDefense=true;u.dualWeights=p.dualPurpose?.tiers?.map(()=>1);return u;};
 const facing=pos=>{const o={};C.fundAutomaticPointDefense(unit(),pos,.25,{},1,o);return o.facing;};
 const up=facing([0,1500,0]),side=facing([1500,0,0]),down=facing([0,-1500,0]);
 assert.ok(up>0&&side>0&&side<up,`up ${up}, side ${side}`);assert.equal(down??0,0);
 const fly=(from,vel)=>{const own=C.fleetUnit('own','own',copy(p),0),foe=C.fleetUnit('foe','enemy',copy(p),1);own.pos=[0,0,0];foe.pos=[0,0,20000];own.yaw=foe.yaw=0;own.order.fire=foe.order.fire=false;foe.manual=true;
  const b=C.fleetBattle([own,foe],true),m={id:'m1',salvo:'m1',team:foe.team,side:foe.side,from:foe.id,target:own.id,n:1,tt:25,kind:'shipMsl',pos:from.slice(),vel,s:100,top:100,life:60,range:60000,traveled:0};(b.missiles||(b.missiles=[])).push(m);
  C.fleetTick(b,.25,{collide:false});return m.pdShotAt||0;};
 // the side salvo starts as far from the mount (on the top face) as the one above, so the hit chance is the same and only the facing differs
 const n=C.pdMountNearest(unit(),[0,1500,0]),hitUp=fly([0,1500,0],[0,-100,0]),hitSide=fly([Math.sqrt(n.d*n.d-n.at[1]*n.at[1]),0,0],[-100,0,0]);
 assert.ok(hitUp>0&&hitSide>0);near(hitSide/hitUp,side/up,.02,'the fire follows the facing share');
});

// Physics review of J12-a (FAIL 2): the eye range ends where a row fires, not how its bolts scatter: inside 2 km the fire is the same as with no
// eye range at all (the spread is set by the guns' own reach, fleetReach {spread:true}).
test('Q-9: the spread is the guns\' own, the eye range only ends where a row fires',()=>{
 const p=byEye(profile('armed')),open=copy(p);for(const rows of Object.values(open.gunBandRules))for(const r of rows)delete r.eyeM;
 near(C.bandFireAt(p,1500),C.bandFireAt(open,1500),1e-12,'inside the eye range');assert.equal(C.bandFireAt(p,2500),0);assert.ok(C.bandFireAt(open,2500)>0);
 assert.equal(C.fleetReach(p),Math.max(2000,...p.ionRules.map(r=>r.rangeM)));assert.equal(C.fleetReach(p,{spread:true}),C.fleetReach(open,{spread:true}));assert.ok(C.fleetReach(p,{flight:true})>=C.fleetReach(open)/* 2026-12-29 (expectation changed; user「ターボレーザーが実際に届いてる距離まで射程を広げて」, docs/turbolaser-reach-2026-12-29.md): the bolts fly on past the range the spread goes by */);
 const eyeOnly=copy(p);eyeOnly.ionArcs=[0,0,0,0,0,0];assert.equal(C.fleetReach(eyeOnly),2000);assert.ok(C.fleetReach(eyeOnly,{spread:true})>2000);
});

// Physics review of J12-a (FAIL 3, note 11): the distances weighed end at a row's sight, and a ship whose guns fire only by eye closes to the floor the two
// hulls keep when that is beyond its sight (two 2 km hulls: 2.8 km), rather than standing off at 14 km where nothing it carries fires.
test('Q-9 standoff: an eye-only ship weighs no distance beyond its sight and closes to the hulls\' floor',()=>{
 const p=byEye(profile('armed'));p.ionArcs=[0,0,0,0,0,0];p.ionRules=[];p.modules=p.modules.filter(m=>m.k!=='launcher');
 const d=C.fleetStandoffDistances(p,p,10);assert.ok(d.every(x=>x<=2000*1.03+1),'every candidate within sight (or just outside theirs): '+d);assert.ok(d.some(x=>x<2000));
 const r=C.fleetStandoffJudge(p,p,10);assert.ok(r.distance>0&&r.distance<=2000,'a small pair fights inside its sight: '+r.distance);
 const big={...copy(p),len:2000};assert.equal(C.fleetStandoffJudge(big,big,(2000+2000)*.7).distance,2800,'the floor, not 14 km');
});

// Physics review of J12-a (notes 5, 6): an aggregate profile's estimates leave out the dual-purpose battery, as fleetFire does; a fire table holds no point
// defence, so nothing is taken from it twice.
test('Q-3 estimates: the aggregate profile leaves the dual-purpose battery out of bandFireAt and arcFireAt; the fire table is not reduced again',()=>{
 const arcs=[3,3,3,3,3,3],zero=[0,0,0,0,0,0],base={gunBands:{long:zero,mid:arcs,close:zero},gunBandRules:{},gunArcs:arcs};
 const dual={...copy(base),dualPurpose:{gunBands:{long:zero,mid:arcs,close:zero},gunArcs:arcs}};
 assert.ok(C.bandFireAt(base,1000)>0);assert.equal(C.bandFireAt(dual,1000),0);assert.ok(C.arcFireAt(base,0,1000)>0);assert.equal(C.arcFireAt(dual,0,1000),0);
 const table={...copy(dual),fireTable:1};assert.equal(C.bandFireAt(table,1000),C.bandFireAt(base,1000));assert.equal(C.arcFireAt(table,0,1000),C.arcFireAt(base,0,1000));
});

// Regression review of J12-a: a gun with no rule of its own still gets its row, at its band's range, so a gun fired by eye ends at sight.
test('Q-9: a mount with no gun rule keeps a row at its band\'s range, with the eye range when it fires by eye',()=>{
 const p=profile('armed');for(const m of p.surface.mounts)if(!(m.ion>0))delete m.rule;byEye(p);
 const rows=Object.values(p.gunBandRules).flat();assert.ok(rows.length>0);for(const r of rows){assert.equal(r.kind,'band');assert.equal(r.eyeM,2000);}
 assert.ok(C.bandFireAt(p,1500)>0);assert.equal(C.bandFireAt(p,2500),0);
});

// Physics review of J12-a (FAIL 1): the escorts weigh a fire-table ship by the guns that fire on a ship (eye guns too), not the old gunBest with its
// point defence when its directed rate is 0.
test('escortThreat weighs a fire-table ship by its ship-fire guns',()=>{
 const g=5,A={pos:[1000,0,0],p:{fireTable:1,gunRateBest:0,gunArcs:[g,g,g,g,g,g],gunBest:1e6}},B={pos:[-1000,0,0],p:{gunRateBest:g}};
 const c=C.escortThreat({pos:[0,0,0]},[A,B]);assert.ok(Math.abs(c[0])<1e-9,'equal weights: '+c);
});

// Regression review of J12-a (2026-12-07): a profile of an earlier version (a saved battle or a record without its blueprint) is
// read through automaticDefenseProfile, which drops its point-defence flags. Its aggregate gun figures include the dual-purpose
// battery, so that battery fired at a ship at 1 km (9.4e-7 TT, ON or OFF) once its flag was gone. Q-3 holds for it too, and its
// ordinary fire is kept. The battery is taken out from v33 (C.POINT_DEFENSE_ROLES_VERSION): from v31 it holds point defence
// only (weaponRoles), and from v33 it is scaled by the plant as the gun figures are (part of v32 scaled the figures and not the
// battery). Physics review of 756608c5: the fixtures are this version's profiles made as an earlier version made them, with no
// fire table and the battery inside the gun figures (this version's table leaves point defence out, so it goes back in; the
// aggregate profile, with no mounts, has no table and holds it already).
const V=C.POINT_DEFENSE_ROLES_VERSION??33;
function earlier(fresh,version){
 const p=copy(fresh);if(version===undefined)delete p.profileVersion;else p.profileVersion=version;
 if(p.fireTable){const dp=p.dualPurpose,add=(a,b)=>a.map((v,i)=>v+((b||[])[i]||0));
  if(dp){p.gunArcs=add(p.gunArcs,dp.gunArcs);for(const k of Object.keys(p.gunBands))p.gunBands[k]=add(p.gunBands[k],dp.gunBands?.[k]);p.gunRateBest=Math.max(...p.gunArcs);p.gunRateMean=p.gunArcs.reduce((x,y)=>x+y,0)/6;}
  delete p.fireTable;}
 return p;
}
test('Q-3: point defence is read from an earlier profile from v33',()=>assert.equal(C.POINT_DEFENSE_ROLES_VERSION,33));
test('Q-3: a profile of an earlier version gives its point defence no fire on a ship either, and keeps its ordinary fire',()=>{
 for(const version of [C.FLEET_PROFILE_VERSION-1,V])for(const key of ['pd','aggregate','armed']){
  const fresh=profile(key),stale=earlier(fresh,version),dp=fresh.dualPurpose;assert.ok(dp?.gunArcs?.some(v=>v>0),key+': the fixture has a dual-purpose battery');
  if(key!=='aggregate')assert.ok(stale.gunArcs.some((v,i)=>v>fresh.gunArcs[i]),key+': the earlier figures hold the battery');
  for(const enabled of [true,false]){
   const unit=p=>{const u=C.fleetUnit('own','own',copy(p),0);u.pos=[0,0,0];u.yaw=0;C.setAutomaticPointDefense(u,enabled);return u;},u=unit(stale),tag=`${key} v${version} ${enabled?'ON':'OFF'}`;
   assert.equal(u.p.aa,0,tag+': the earlier profile keeps no automatic interception');assert.equal(u.p.dualPurpose,undefined);
   // The battery leaves the figures: what stays is this version's ship fire (the table's), or none for a point-defence ship.
   const want=key==='aggregate'?fresh.gunArcs.map((v,i)=>Math.max(0,v-dp.gunArcs[i])):fresh.gunArcs;
   u.p.gunArcs.forEach((v,i)=>near(v,want[i],1e-12,tag+' arc '+i));
   if(key!=='armed'){assert.ok(u.p.gunArcs.every(v=>v===0),tag+': no residue in the arcs '+u.p.gunArcs);for(const [k,a] of Object.entries(u.p.gunBands||{}))assert.ok(a.every(v=>v===0),tag+': no residue in band '+k+' '+a);}
   near(u.p.gunRateBest,Math.max(...u.p.gunArcs),1e-12,tag+' best rate follows the arcs');near(u.p.gunRateMean,u.p.gunArcs.reduce((x,y)=>x+y,0)/6,1e-12,tag+' mean rate follows the arcs');
   if(key!=='armed'){assert.equal(C.fleetFire(u,target(1000),1000).gun,0,`${tag}: no fire at a ship`);if(u.p.surface)assert.equal(C.surfaceFleetFire(u,target(1000),1000).gun,0);}
   else{const v=unit(fresh);near(C.fleetFire(u,target(1000),1000).gun,C.fleetFire(v,target(1000),1000).gun,1e-9,tag+': ordinary fire kept');assert.ok(C.fleetFire(u,target(1000),1000).gun>0);}
   (u.p.surface?.mounts||[]).forEach((m,i)=>{if(C.pdMount({p:fresh},fresh.surface.mounts[i]))assert.equal(m.gun,0,'a point-defence mount keeps no ship fire');else assert.equal(m.gun,fresh.surface.mounts[i].gun);});
  }
 }
});

// Before v33 (or with no version) the battery and the flags may hold an ordinary turret's AA share (before v31: FITS marks
// ordinary turrets dualPurpose without pointDefense) or a battery scaled unlike the figures (part of v32), so such a profile
// keeps all its gun fire and only loses the flags and its AA, as tests/combat-point-defense-targeting.cjs 8 asks. Recorded in
// docs/judgment-audit-2026-12-04.md (J12-a, fourth review): a point-defence gun in such a record still fires at a ship; the
// usual flow rebuilds the profile first.
test('Q-3 boundary: a profile older than v33 or without a version keeps its gun fire and loses only the flags',()=>{
 for(const version of [V-1,31,undefined])for(const key of ['pd','armed']){
  const fresh=profile(key),stale=earlier(fresh,version),u=C.fleetUnit('own','own',copy(stale),0);u.pos=[0,0,0];u.yaw=0;
  assert.equal(u.p.aa,0);assert.equal(u.p.dualPurpose,undefined);assert.deepEqual(copy(u.p.gunArcs),copy(stale.gunArcs),key+' '+version+': gun arcs kept');assert.deepEqual(copy(u.p.gunBands),copy(stale.gunBands));assert.equal(u.p.gunRateBest,stale.gunRateBest);
  assert.ok((u.p.modules||[]).every(m=>!m.pd&&!m.dualPurpose));
  (u.p.surface?.mounts||[]).forEach((m,i)=>{assert.ok(!m.pd&&!m.dualPurpose);assert.equal(m.gun,fresh.surface.mounts[i].gun,'mount fire kept');});
 }
});

// Physics review of f66c5731: a hand-made earlier profile with empty arc arrays keeps finite rates (no -Infinity or NaN).
test('Q-3: an earlier profile with empty gun arcs keeps its rates finite',()=>{
 const p=earlier(profile('pd'),V);p.gunArcs=[];p.dualPurpose.gunArcs=[];p.gunRateBest=5;p.gunRateMean=3;
 const u=C.fleetUnit('own','own',p,0),q=u.p;assert.deepEqual(copy(q.gunArcs),[]);assert.equal(q.gunRateBest,5);assert.equal(q.gunRateMean,3);assert.equal(q.aa,0);assert.equal(q.dualPurpose,undefined);
});
