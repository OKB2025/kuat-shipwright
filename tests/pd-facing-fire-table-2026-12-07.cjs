// J12-a (2026-12-07): user answers of 2026-12-05 to the judgment audit (docs/judgment-audit-2026-12-04.md).
//  - Q-3「A」: a point-defence or dual-purpose gun never fires at a ship; with automatic interception OFF it is idle.
//  - Q-9「A」: the fleet profile's gun figures are built from the mounts as they fire: no point defence, guns outside the
//    fire-control count only by eye (2 km), ion guns only on a field that is down.
//  - M-4「A」(facing): the fleet battle's point defence engages a round or a craft only from a side one of its guns faces.
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict'),{test}=require('node:test');
const root=path.resolve(process.env.KS_TEST_ROOT||path.join(__dirname,'..')),cx=vm.createContext({console});
for(const file of ['data/reference.js','data/imperial2.js','data/fleet.js','js/core.js'])vm.runInContext(fs.readFileSync(path.join(root,file),'utf8'),cx,{filename:file});
const C=vm.runInContext('Core',cx),copy=x=>JSON.parse(JSON.stringify(x)),cache=new Map();
// A 500 m box with a reactor, fuel, a pump and laser gas (the pattern of tests/point-defense-toggle.cjs). The point-defence
// gun stands on the top face, so its arcs cover forward, aft, both sides and up, and not down.
function profile(key){
 if(!cache.has(key)){
  const ship=C.newShip({L:500,W:300,H:160,plan:'rect',sec:'rect'},'J12-a '+key);
  ship.parts=[{id:1,k:'gen',d:100,c:[250,80,0]},{id:3,k:'fuel',d:40,c:[100,80,0]},{id:4,k:'pump',d:21,c:[250,80,-75]},{id:5,k:'laserGas',d:40,c:[420,80,0],room:[40,40,40]}];
  const fits=[{id:2,k:'pd',p:[250,160,0],a:2,ped:0,base:0,low:0,float:false}];let id=10;
  if(key==='armed'){for(const x of [60,130,200,300,370,440])fits.push({id:id++,k:'triple40',p:[x,160,60],a:2,ped:0,base:0,low:0,float:false});fits.push({id:id++,k:'ion',p:[300,160,-60],a:2,ped:0,base:0,low:0,float:false});}
  ship.fits=fits;ship.nextId=id;if(key!=='aggregate')assert.equal(C.enableSurfaceMode(ship,true).ok,true);
  cache.set(key,C.fleetProfile(C.computeStats(ship),ship.name,ship));
 }
 return copy(cache.get(key));
}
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

test('Q-9: the fleet table leaves point defence out, keeps undirected guns to 2 km and counts ion only on a downed field',()=>{
 const p=profile('armed'),ms=p.surface.mounts;assert.equal(p.fireTable,1);
 // This fixture: one fire-control slot, taken by the ion cannon (the largest volley first, assignFireControl); the six
 // triple turbolasers are outside the count (by eye); the point-defence gun is outside it by rule.
 assert.equal(ms.filter(m=>m.gun>0&&!C.pdMount({p},m)&&m.controlled===false).length,6);assert.equal(ms.find(m=>m.ion>0).controlled,true);
 assert.ok(p.gunBands.close.every(v=>v===0),'the point-defence gun is not in the ship-fire table');
 const rows=Object.values(p.gunBandRules).flat();assert.ok(rows.length>0);for(const r of rows)assert.equal(r.eyeM,2000,'an undirected row carries the eye range');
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
  const b=C.fleetBattle([own,foe],true),m={id:'m1',salvo:'m1',team:foe.team,side:foe.side,from:foe.id,target:own.id,n:1,tt:25,kind:'shipMsl',pos:from.slice(),vel,s:100,top:100,life:60,range:60000,traveled:0};(b.missiles||(b.missiles=[])).push(m);
  for(let i=0;i<40&&m.n>0&&until(m);i++)C.fleetTick(b,.25,{collide:false});return m;};
 const below=fly([0,-1500,0],[0,100,0],m=>m.pos[1]<-300)/* stop before the step that carries it past the hull (collision off) */;assert.ok(below.pos[1]>=-300&&below.pos[1]<-80,'it came up under the hull: '+below.pos[1]);assert.equal(below.pdShotAt||0,0,'not engaged while below');
 const side=fly([1500,0,0],[-100,0,0],m=>m.pos[0]>300);assert.ok((side.pdShotAt||0)>0,'engaged from the side');
});
