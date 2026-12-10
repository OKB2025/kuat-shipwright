// 2026-12-05 (user「姿勢制御スラスタは曲がる時にだけ作動するようにして」): the manoeuvring thrusters' electricity is drawn only while
// the ship turns. The design figure keeps the whole draw (the worst case: turning), as draw.attitude inside draw.hotel.
const fs=require('node:fs'),path=require('node:path'),zlib=require('node:zlib'),assert=require('node:assert/strict'),{test}=require('node:test');
const root=path.resolve(process.env.KS_TEST_ROOT||path.join(__dirname,'..')),{C,R}=require(path.join(root,'scripts/update-ship-examples.cjs')).loadRuntime(root);
const near=(a,b,rel=1e-6,msg='')=>assert.ok(Math.abs(a-b)<=rel*Math.max(Math.abs(a),Math.abs(b),1e-30),`${msg} ${a} vs ${b}`);
// An old saved design with spare power (a Nebulon-B) is given one 200 m³ thruster part in a free place.
let made=null;
function design(){
 if(made)return made;/* 2026-12-08: the Dreadnought-class the user rebuilt (tests/helpers/user-dreadnought.cjs), in place of the old example (user「旧作例を使った試験はやめて」) */const ship=require('./helpers/user-dreadnought.cjs').ship(C);
 // 2026-12-08 #81 (user「旧姿勢制御スラスターは廃止パーツに移行」): the retired attitude-thruster part draws nothing now, so the fixture lays a
 // face thruster of the same 200 m³ (20 × 20 × 0.5 m) on the hull's back instead. What is tested (the draw only while turning) is unchanged.
 const S0=C.computeStats(ship),H=.5/* 2026-12-10 the thruster's depth is free (C.THRUSTER.height is gone); the fixture keeps the 0.5 m box it had, so the same 200 m³ */,V=20*20*H,B=C.partAABB(ship.parts.find(p=>p.k==='struct'));let S=null,id=null;
 out:for(let ix=1;ix<20;ix++){const x=B[0]+(B[3]-B[0])*ix/20,top=C.rayEnv(ship,[x,B[4]+1e4,0],[0,-1,0],{});if(!top?.p)continue;const t=C.placePart(ship,'thruster',[x,top.p[1]+H/2,0],[20,20,H],{surfaceNormal:[0,1,0],allowOverlap:true});if(!t)continue;id=t.id;S=C.computeStats(ship);if(S.draw.attitude>0&&!S.info[id]?.overlap&&C.thrusterVolume(ship,t).openM2>=400-1e-6/* 2026-12-10 a place where the whole flat face lies on the skin: the open test looks 10 cm over it (THRUSTER.clear), so on the curved back a 20 m panel must sit where the skin is flat */)break out;ship.parts.splice(ship.parts.indexOf(t),1);S=null;}
 assert.ok(S,'a free place for the thruster part');return made={ship,S,S0,V,profile:C.fleetProfile(S,'nebulonb',ship)};
}
const unit=(id,team=0)=>C.fleetUnit(id,'nebulonb',design().profile,team);
test('the design figure lists the thrusters\' draw inside the hotel load (the turning case)',()=>{
 const {S,S0,V}=design();near(S.draw.attitude,V*C.CRAFT_SYSTEMS.power.thruster+C.builtInAttitudeW(S.mass),1e-5,'attitude draw');near(S0.draw.attitude,C.builtInAttitudeW(S0.mass),1e-9,'without thrusters')/* 2026-12-10 #103 (expectation changed): every ship carries the built-in control of its own mass (5e14 W a tonne while turning), so the draw is the thruster's plus that, and 0 without thrusters is now the built-in draw alone */;
 assert.ok(S.draw.systems>=S.draw.attitude&&S.draw.hotel>=S.draw.systems,'attitude is part of systems, systems part of hotel');
 near(design().profile.grid.attitude,S.draw.attitude,1e-12,'the fleet profile carries it');
});
test('a ship holding its heading draws nothing for the thrusters; a turning ship draws its share',()=>{
 const g=design().profile.grid,A=g.attitude,whole=g.fixed-g.cooling,draw=use=>{const u=unit('a');u.maneuver=0;if(use!==undefined)u.turnUse=use;const r=C.allocateShipPower(u,C.fleetSystems(u),{throttle:0,shields:0,weapons:0},1,'balanced');return {hotel:C.gridHotelW(u,u.p.grid),draw:r.got.draw};};
 const idle=draw(0),half=draw(.5),full=draw(1),untouched=draw(undefined);
 near(idle.hotel,whole-A,1e-12,'no turn');near(half.hotel,whole-A/2,1e-12,'half turn');near(full.hotel,whole,1e-12,'full turn');near(untouched.hotel,whole,1e-12,'a unit no movement step touched keeps the whole draw');
 near(half.draw-idle.draw,A/2,2e-2,'the plant gives half the thrusters\' draw more');assert.ok(full.draw>half.draw&&half.draw>idle.draw);
 assert.equal(C.attitudeIdleW({turnUse:0},{}),0,'a stored profile without the field is unchanged');assert.equal(C.gridHotelW({turnUse:0},{fixed:5,cooling:2}),3);
});
test('in a battle the thrusters work while the ship turns and stop when it flies straight',()=>{
 const run=point=>{const u=unit('a');u.pos=[0,0,0];u.yaw=0;u.velocity=[0,0,0];u.order={...u.order,type:'move',point,fire:false};const B=C.fleetBattle([u],false);B.seed=3;const seen=[];for(let i=0;i<40;i++){C.fleetTick(B,.5);seen.push({use:u.turnUse,fixed:u.pw?.fixed,yaw:u.yaw});}return seen;};
 const straight=run([50000,0,0]),turning=run([0,0,50000]);
 assert.ok(straight.every(s=>s.use===0),'flying straight: no use '+JSON.stringify(straight.slice(0,3)));
 assert.ok(turning[0].use>0,'turning: in use '+JSON.stringify(turning.slice(0,3)));assert.ok(Math.abs(turning.at(-1).yaw)>1e-3,'it did turn');
 const A=design().profile.grid.attitude;assert.ok(turning[2].fixed-straight[2].fixed>A*.5,`the fixed load is larger while turning: ${turning[2].fixed} vs ${straight[2].fixed}`);
});
// 2026-12-05 regression review: the heat follows the electricity drawn, with and without heat converters.
test('the heat of the fixed load falls with the thrusters\' draw, also on a ship with no heat converter',()=>{
 const heat=(use,strip)=>{const u=unit('a');if(strip){u.p={...u.p,heat:u.p.heat?{...u.p.heat,dis:(u.p.heat.dis||[]).map(d=>({...d,power:0}))}:u.p.heat};}u.maneuver=0;u.turnUse=use;const s=C.fleetSystems(u);let fixed=0;for(let i=0;i<4;i++){C.fleetPowerStep(u,s,null,0,.5);fixed=u.pw.fixed;}return {fixed};};
 const A=design().profile.grid.attitude;
 for(const strip of [false,true]){const idle=heat(0,strip),full=heat(1,strip);assert.ok(full.fixed-idle.fixed>A*.5,`fixed load after the heat step (${strip?'no converter':'converters'}): ${full.fixed} vs ${idle.fixed}`);}
 const g=design().profile.grid,u={turnUse:0,p:{grid:g}};
 near(C.coolingPowerReserveFixed(u,g),Math.max(0,g.fixed-g.attitude),1e-12,'the load heatAccrue is given when no converter is rated');
});
// 2026-12-05 physics review
test('the idle thrusters are taken from the services\' common row, not from other equipment\'s rows',()=>{
 /* 2026-12-10 #103 (fixture changed): the built-in attitude control makes the attitude draw some 90% of this ship's fixed load, more than the 8-in-10 share the
    common row had here, so the deduction ran over into the other row. The other row is now a fifth of the load without the attitude draw; what is tested is unchanged */
 const p0=design().profile,A=p0.grid.attitude,whole=p0.grid.fixed-p0.grid.cooling,xW=(whole-A)*.2,p={...p0,grid:{...p0.grid,fixedLoads:[{id:'hotel',port:null,domain:'main',weight:whole-xW},{id:'x',port:null,domain:'main',weight:xW}]}};
 const rows=use=>{const u=C.fleetUnit('a','nebulonb',p,0);u.maneuver=0;u.turnUse=use;return Object.fromEntries(C.shipPowerLoads(u,{throttle:0,shields:0,weapons:0}).filter(l=>l.kind==='fixed').map(l=>[l.id,l.requestedInputW]));};
 const idle=rows(0),full=rows(1);near(idle['fixed:x'],xW,1e-9,'the other row keeps its whole share');near(idle['fixed:x'],full['fixed:x'],1e-9,'turning or not');
 near(full['fixed:hotel']-idle['fixed:hotel'],A,1e-9,'the common row carries the thrusters');
});
test('a ship out of the fight draws nothing for the thrusters, whatever turn it was in',()=>{
 const g=design().profile.grid;near(C.attitudeIdleW({turnUse:1,out:'power'},g),g.attitude,1e-12);near(C.attitudeIdleW({turnUse:1},g),0,1e-12);near(C.attitudeIdleW({turnUse:NaN},g),0,1e-12,'a broken value keeps the whole draw');
});
test('the built-in craft carry their thrusters\' draw apart, so a squadron flying straight does not pay for it',()=>{
 let n=0;for(const k of Object.keys(R.CRAFT)){const p=R.craftPowerOf(R.CRAFT[k]);if(!p)continue;n++;const g=p.grid,hotel=g.fixed-g.cooling;assert.ok(g.attitude>0&&g.attitude<=hotel*(1+1e-9),`${k}: ${g.attitude} of ${hotel}`);
  const u=C.fleetUnit('s',k,p,0);u.turnUse=0;near(C.gridHotelW(u,u.p.grid),hotel-g.attitude,1e-9,k+' straight');u.turnUse=1;near(C.gridHotelW(u,u.p.grid),hotel,1e-9,k+' turning');}
 assert.ok(n>0,'some craft have a power profile');
});
// Extra review (2026-12-05): on the strategic map a ship lying still in a quiet system has no movement step, so nothing
// set its turn share and it kept the whole draw. The quiet-system power step now counts it as not turning; a share left
// over from an earlier turn is cleared as well.
test('on the strategic map a ship lying still in a quiet system does not pay for its thrusters',()=>{
 const g=design().profile.grid,whole=g.fixed-g.cooling;
 for(const left of [undefined,.7]){
  const w=R.createWorld({mode:'test',sides:[{faction:'rebel',ai:false},{faction:'empire',ai:false}],fleets:[]}),u=unit('q'+left);
  Object.assign(u,{side:0,sys:0,velocity:[0,0,0]});if(left===undefined)delete u.turnUse;else u.turnUse=left;w.units.set(u.id,u);
  assert.equal(R.step(w,R.TICK),1);assert.ok(!w.battles.has(0)&&!w.stir?.has(0),'the system is quiet');
  assert.equal(u.turnUse,0,'left '+left);near(C.gridHotelW(u,u.p.grid),whole-g.attitude,1e-12,'the services without the thrusters');
  const fixedGot=Object.entries(u.propulsion?.power?.granted||{}).filter(([k])=>k==='fixed'||k.startsWith('fixed:')).reduce((a,[,v])=>a+v,0);
  assert.ok(fixedGot<=(whole-g.attitude)*(1+1e-9),`the granted fixed load holds no thruster share: ${fixedGot} of ${whole-g.attitude}`);assert.ok(fixedGot>0);
 }
});
