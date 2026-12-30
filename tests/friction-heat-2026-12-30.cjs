// 2026-12-30 (user「摩擦熱は蓄熱にカウントして、シールドで防げるようにして」; docs/friction-heat-2026-12-30.md): the heat of the way through the air goes into the ship's one store, and a standing field keeps it out at its own cost.
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const root=path.resolve(process.env.KS_TEST_ROOT||path.join(__dirname,'..')),x=vm.createContext({console,structuredClone,performance});
for(const f of ['data/reference.js','data/imperial2.js','data/fleet.js','js/core.js'])vm.runInContext(fs.readFileSync(path.join(root,f),'utf8'),x,{filename:f});
const {C,DATA}=vm.runInContext('({C:Core,DATA:YardFleetData.designs})',x),app=fs.readFileSync(path.join(root,'js/app.js'),'utf8'),near=(a,b,r,m='')=>assert.ok(Math.abs(a-b)<=r*Math.max(1e-12,Math.abs(b)),`${m} ${a} is not ${b}`),RAD=6e6,ctx=()=>({time:0,rand:()=>.5,ev(){},out(){},sunk(){},hit(){}});
const P=(k,kind)=>({center:[0,0,0],radius:RAD,...(q=>q?{atm:q}:{})(k?C.worldAir(k,kind):null)}),ship=(h,v,{key='imperial',W=P(),up=false}={})=>{const u=C.fleetUnit('u','u',structuredClone(DATA[key].p),0);u.pos=[0,RAD+h,0];u.velocity=[0,-v,0];u.cruising=true;u.shield=up?u.shieldMax:0;if(!up)u.stowed=true;C.airMark(u,W);C.heatOf(u);return u;};
// a fall from 200 km at v without thrust: what reached the store (shares of it), and what the field paid (shares of it)
const fall=(v,o={})=>{const u=ship(2e5,v,o),W=o.W||P(),dt=.05,cap=C.heatOf(u).capacityJ;let hull=0,paid=0,t=0;while(u.pos[1]-RAD>5e3&&t<200){C.airMark(u,W);if(u.inAir)C.frictionStep(ctx(),u,dt);hull+=(u.friction?.hullW||0)*dt/cap;paid+=u.shieldMax>0?(u.friction?.shieldW||0)*dt/(u.shieldMax*C.TT):0;const m=C.integratePropulsionMotion(u,u.velocity,[0,0,0],dt,{forward:[0,-1,0]});u.velocity=m.velocity;u.pos=u.pos.map((p,i)=>p+m.displacement[i]);t+=dt;}return {u,hull,paid};};

test('the share that reaches the skin is Sutton and Graves\' law: less for a great nose and in thick air, never over a half; none below 500 m/s',()=>{
 const p={height:4,width:8},rho=1e-3;near(C.frictionShare(p,rho/1.225),2*1.7415e-4/Math.sqrt(rho*2),1e-9);assert.ok(C.frictionShare({height:480,width:900},rho)<.1*C.frictionShare(p,rho)*1.01);assert.ok(C.frictionShare(p,1)<C.frictionShare(p,1e-3));assert.equal(C.frictionShare(p,1e-12),.5);assert.equal(C.frictionShare(p,0),0);
 for(const h of [0,1500,2e4])for(const v of [50,290,500])assert.equal(C.frictionW(ship(h,v),v),0);assert.ok(C.frictionW(ship(3e4,900),900)>0);assert.equal(C.frictionW(ship(2e5,18000),18000),0,'no air');
 const bare=ship(5e3,3000,{W:{center:[0,0,0],radius:RAD,atm:C.worldAir(null,5,true)}});assert.equal(C.frictionW(bare,3000),0,'an airless world');
});
test('it is the drag of the flight: as much more as the drag, on whatever scale the hull moves',()=>{
 const u=ship(4e4,4000),w=C.frictionW(u,4000),a=C.airDragRate(u,4000)*4000,c=C.propulsionMotion(u).acc0;const e=u.p.propulsion;near(w,C.FRICTION.scale*C.frictionShare(u.p,u.inAir.share)*(1-(500/4000)**2)*(e.cores||e.engines).reduce((n,q)=>n+q.ratedInputW,0)*a/(e.ratedAccelMps2*C.motionScaleOf(u)),.02);assert.ok(c>0);
 u.cruising=false;near(C.frictionW(u,4000),w,1e-9,'with the holding force on, both are on the scale of the battle');
});
test('an ordinary way down leaves a little in the store, a fast one much, and none of them stops the ship; a field keeps it out and pays for it',()=>{
 const slow=fall(5000),fast=fall(18000),held=fall(18000,{up:true});assert.ok(slow.hull>.01&&slow.hull<.1,`${slow.hull}`);assert.ok(fast.hull>.15&&fast.hull<.4,`${fast.hull}`);assert.ok(fast.hull>3*slow.hull);assert.equal(C.heatOf(fast.u).online,true);
 assert.ok(held.hull<.01,`${held.hull}`);assert.ok(held.paid>1e-4,'its own energy');assert.ok(held.u.shield<held.u.shieldMax);assert.equal(held.u.lastShieldHit,undefined,'nobody fired at it');
 for(const k of [['kessel',5],['hoth',4]]){const w=fall(18000,{W:P(...k)});assert.ok(w.hull>.1&&w.hull<.5,k[0]+' '+w.hull);}
});
test('a field that is down, stowed or turned away lets it through',()=>{
 const one=(f)=>{const u=ship(5e4,9000,{up:true});f(u);C.airMark(u,P());const q=C.heatOf(u).qJ;C.frictionStep(ctx(),u,.05);return (C.heatOf(u).qJ-q)/(u.friction.w*.05);};
 near(one(u=>{u.shield=0;}),1,1e-9);near(one(u=>{u.stowed=true;}),1,1e-9);near(one(u=>{u.shieldFace=[0,1,0];}),1,1e-9,'its face to the sky, the wind from below');assert.ok(one(()=>{})<.01);assert.ok(one(u=>{u.shieldFace=[0,-1,0];})<.01);
});
test('an automatic field goes up ahead of a fast way into the air and stays till it is slow; a slow one, a way out and an order leave it as it was',()=>{
 const at=(h,v,o,was)=>{const u=ship(h,v);if(was)u.frictionAhead=true;if(o)u.order={stow:o};C.airMark(u,P());C.shieldStowUpdate(u,false);return u.stowed!==true;};
 assert.equal(at(2e5,18000),true);assert.equal(at(4e5,18000),false,'still far');assert.equal(at(2e5,5000),false);assert.equal(at(2e5,-18000),false,'on its way out');assert.equal(at(5e4,5000,null,true),true);assert.equal(at(5e4,2000,null,true),false);assert.equal(at(2e5,18000,'stow'),false,'the order');
 const u=ship(2e5,18000);C.airMark(u,P());assert.equal(C.shieldStowUpdate(u,false),false);assert.equal(C.cruising(u),true,'and no holding force comes with it');
});
test('every heat step counts it, once; the trial shows it',()=>{
 const u=ship(5e4,9000);u.velocity=[0,-9000,0];const q=C.heatOf(u).qJ;C.heatTick(ctx(),u,.05);near(C.heatOf(u).qJ-q,C.frictionW(u,9000)*.05,.02);
 assert.match(app,/摩擦熱で蓄熱\$\{q\.fill\}%：減速かシールドで防げます/);assert.match(app,/'シールドが摩擦熱を防いでいます'/);
});
test('the landing craft, which fly a way that is laid down for them, stay well under half of their store on it',()=>{
 const {R}=vm.runInContext('({R:Rts})',x);let n=0;for(const key of Object.keys(R.CRAFT)){if(!C.craftLift(key))continue;const p=R.craftPowerOf(R.CRAFT[key]);if(!p?.propulsion||p.estimated||!(p.maxSpeed>0))continue;for(const k of [['coruscant',0],['kessel',5],['hoth',4]]){const atm=C.worldAir(...k),u=C.fleetUnit('w',key,p,0),a=C.propulsionMotion(u).acc0,cap=C.heatOf(u)?.capacityJ;if(!cap)continue;let v=0,d=0,q=0;const D=240000;
  while(d<D){u.inAir={share:C.airShare({radius:6e6,...(atm?{atm}:{})},300+D-d),...(atm?{atm}:{})};if(!(u.inAir.share>0))delete u.inAir;v=Math.max(30,Math.min(v+a*(1-v/p.maxSpeed),Math.max(C.airTopSpeed(u,a,a/p.maxSpeed),v-300),Math.sqrt(900+2*a*(D-d))));d+=v;q+=C.frictionW(u,v);}n++;assert.ok(q/cap<.4,`${R.CRAFT[key].name} ${k[0]} ${q/cap}`);}}assert.ok(n>9,`${n}`);
});
