// SWAPI surface gravities, unpowered atmospheric flight and induced drag.
'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs'),path=require('node:path');
const root=path.resolve(process.env.KS_TEST_ROOT||path.join(__dirname,'..'));
const ctx=vm.createContext({console,performance,structuredClone});
for(const f of ['data/reference.js','data/imperial2.js','data/fleet.js','js/core.js'])
 vm.runInContext(fs.readFileSync(path.join(root,f),'utf8'),ctx,{filename:f});
const {C,R,D}=vm.runInContext('({C:Core,R:Rts,D:YardFleetData.designs})',ctx);
const near=(a,b,tol=1e-10)=>assert.ok(Math.abs(a-b)<tol,a+' vs '+b);
const radius=6120000,world=(gal,extra={})=>({sector:{systems:[{gal,planet:{radius,kind:2,...extra}}]}});
const planet=k=>R.sysPlanet(world(k),0);
const F=[1,0,0],UP=[0,1,0],V=[250,0,0];
const p=JSON.parse(fs.readFileSync(path.join(root,'data/examples/x_wing_remodel/craft.json'))).craft.powerProfile;
function craft(){
 const u=C.fleetUnit('x','x',structuredClone({...p,cls:{craft:true}}),0);
 Object.assign(u,{pos:[0,radius,0],velocity:V.slice(),att:{f:F.slice(),up:UP.slice()}});
 C.airMark(u,{radius,center:[0,0,0]});return u;
}
test('SWAPI surface g drives inverse square pull, altitude load, potential and exclusion radius',()=>{
 const cases={hoth:1.1,endor:.85,geonosis:.9,felucia:.75,malastare:1.56,dathomir:.9};
 for(const [k,scale] of Object.entries(cases)){
  const P=planet(k),g=9.8*scale,at=r=>C.add(P.center,[0,r,0]),u={pos:at(radius+500)};
  near(P.g0,g);near(C.len(C.planetGravity(P,at(radius))),g);
  near(C.len(C.planetGravity(P,at(2*radius))),g/4);
  near(C.potentialEnergyJ(P,1,at(radius))/radius,-g);
  C.airMark(u,P);near(C.airGravity(u),C.len(C.planetGravity(P,u.pos)));
  const body=C.jumpExclusionSources(R.sceneForKey(k,radius))[0];
  near(body.g0,g);near(C.jumpExclusionRadius(body)/radius,Math.sqrt(g/C.TRAFFIC_CONTROL.jumpGravityMps2));
 }
 assert.equal(R.sysPlanet(world('hoth',{gal:'endor'}),0).g0,C.resolvePlanetG0(radius,2,'endor'));
});
test('density fallback covers unit-g entries, anonymous and airless worlds without altering atmosphere',()=>{
 const calc=(r,d)=>4*Math.PI/3*6.67430e-11*d*r;
 for(const [key,kind,r,d] of [['coruscant',0,radius,5000],['bespin',3,59000000,1100],['mustafar',9,radius,5000],['other',4,3e6,1800],[null,2,radius,5000],[null,3,4e7,1100]]){
  const w=world(key,{radius:r,kind}),p=R.sysPlanet(w,0),expected=calc(r,d);
  near(p.g0,expected);near(R.systemScene(w,0).g0,expected);
  assert.equal(p.atm??null,C.worldAir(key,kind));
  assert.equal(R.sysPlanet(w,0).g0,p.g0);
 }
 const w=world(null,{kind:5}),sy=w.sector.systems[0];sy.kind='barren';sy.pop=0;
 near(R.sysPlanet(w,0).g0,calc(radius,5000));assert.equal(R.sysPlanet(w,0).atm.k,0);
 sy.planet.kind=4;sy.planet.radius=2*radius;
 near(R.sysPlanet(w,0).g0,calc(2*radius,1800));
 sy.planet.gal='hoth';near(R.sysPlanet(w,0).g0,10.78);
 for(const r of [0,-1,Infinity,NaN,undefined])assert.equal(C.resolvePlanetG0(r,2),9.8);
 near(C.resolvePlanetG0(1,3,'hoth'),10.78);
 near(C.worldAir('bespin',3).H,C.AIR.scaleM*285/288);
});
test('the trial, shell solver and live shell use the same surface gravity',()=>{
 const app=fs.readFileSync(path.join(root,'js/app.js'),'utf8');
 const line=start=>app.split('\n').find(l=>l.startsWith(start));
 vm.runInContext('const C=Core,tv={len:C.len,norm:C.norm,scale:C.mul,add:(a,b,k=1)=>C.add(a,C.mul(b,k))},trialSys=()=>({planet:{radius:6120000,g0:C.resolvePlanetG0(6120000,4,"hoth")}});\n'+
  [line('function trialPull('),line('const trialShellOf='),line('function trialShellFall(')].join('\n'),ctx);
 near(vm.runInContext('trialShellWorld().g0',ctx),10.78);
 near(vm.runInContext('trialPull([0,6120000,0])[1]',ctx),-10.78);
 near(vm.runInContext('(()=>{const b={pos:[0,6120000,0],vel:[0,0,0]};trialShellFall(b,.25);return b.vel[1]})()',ctx),-10.78*.25);
 const range=k=>C.shellReach({kg:45,bore:.155},900,{radius,g0:C.resolvePlanetG0(radius,2,k),air:false},Math.PI/3).D;
 assert.ok(range('felucia')>range('hoth'));
});
test('falling uses 20% of the hull air rate even after complete loss of lift and has exact frozen-rate displacement',()=>{
 const u=craft(),k=C.airDragRate(u,250)*.2,h=.04;
 u.lift=0;u.dead=true;near(C.airDragRate(u,250,true),k);assert.ok(k>0);
 const r=C.fallMotion(u,V,[0,-9.8,0],h),gain=-Math.expm1(-k*h)/k;
 near(r.velocity[0],250*Math.exp(-k*h));near(r.velocity[1],-9.8*gain);
 near(r.displacement[0],250*gain);near(r.displacement[1],-9.8*(h-gain)/k);
 C.airMark(u,null);const free=C.fallMotion(u,V,[0,-9.8,0],h);
 near(free.velocity[0],250);near(free.velocity[1],-9.8*h);
});
test('an unpowered Imperial falling from 12 km slows only in air, including outside fleetTick',()=>{
 const drop=(air,dt)=>{
  const P=planet('coruscant');P.air=air;
  const u=C.fleetUnit('a','test',structuredClone(D.imperial.p),0);
  Object.assign(u,{pos:C.add(P.center,[0,radius+12000,0]),dead:true,lift:0,velocity:[0,0,0]});
  for(let i=0;i*dt<120&&!u.crash;i++)C.planetFall(u,dt,P,()=>.5);
  assert.ok(u.crash);return u.crash;
 };
 const free=drop(false,.25),air=drop(true,.25),small=drop(true,.05);
 assert.ok(air.seconds>free.seconds&&air.energyJ<free.energyJ&&air.speed<free.speed);
 near(air.speed,small.speed,.2);const g=planet('coruscant').g0;near(free.speed,Math.sqrt(2*g*12000*radius/(radius+12000)),3);near(air.speed,267,3);
});
test('twice the actual lift gives four times the induced drag, saturated at wingReach',()=>{
 const u=craft(),limit=C.wingReach(u,F,UP,V,UP);assert.ok(limit>0);
 const rate=k=>C.airHoldStep(u,2,F,UP,V,C.mul(UP,k*limit)).dragRate;
 const base=rate(0),a=rate(.25),b=rate(.5),full=rate(1);
 assert.equal(base,0);assert.ok(a>0);near(b,4*a);near(full,4*b);near(rate(2),full);
 const after=()=>C.integratePropulsionMotion(u,V,[0,0,0],.25,{forward:F}).velocity[0];
 const loaded=after();rate(0);assert.ok(after()>loaded);
 u.mods=u.p.modules.map(()=>0);assert.equal(rate(1),0);
 C.airMark(u,null);assert.equal(u.borne,undefined);assert.equal(C.airDragRate(u,250),0);
});
test('an individual dogfighter pays wing drag without writing to the shared squadron drive',()=>{
 const u=craft(),initial=JSON.stringify(u.borne);
 const fly=x=>C.craftFightStep(x,null,{},.25,{acc:0,acc0:0,turn:1,nominalTurn:1},null,null,{point:[10000,radius,0],speed:250});
 const withWings=fly(u);assert.equal(JSON.stringify(u.borne),initial);
 const bare=structuredClone(u);delete bare.p.wingAir;
 assert.ok(withWings.velocity[0]<fly(bare).velocity[0]);
 C.airMark(u,null);C.airMark(bare,null);near(fly(u).velocity[0],fly(bare).velocity[0]);
});
test('each mapped body carries one surface gravity from the sector into flight and ground scenes',()=>{
 const {Galaxy,World}=vm.runInContext('({Galaxy,World})',ctx);
 let count=0;
 for(const {key,v} of Galaxy.SYSTEMS){
  if(R.sceneNoBody(key))continue;
  const w=world(key,{radius:v.r,kind:v.k,gal:key}),sy=w.sector.systems[0];
  Object.freeze(sy.planet);
  const expected=C.resolvePlanetG0(v.r,v.k,key);
  near(R.sysPlanet(w,0).g0,expected);
  near(World.planetOf(sy).g0,expected);
  near(R.sceneForKey(key,v.r).g0,expected);
  near(R.sceneForKey('rts',v.r,expected).g0,expected);
  count++;
 }
 assert.ok(count>80);
});
