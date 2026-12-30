// 2026-12-30 (user「宇宙港とつながる軌道エレベータも作って」; docs/orbital-elevator-2026-12-30.md) The lift from the shipyard in the sea of Corellia to the port in orbit: its cars, the port at its head, what runs into it, a flight that begins there.
'use strict';
const path=require('node:path'),fs=require('node:fs'),assert=require('node:assert/strict'),{test}=require('node:test');
const root=path.resolve(process.env.KS_TEST_ROOT||path.join(__dirname,'..')),{x,run}=require('./helpers/trial-page.cjs')(root),C=run('C'),G=run('Gfx'),D=run('YardFleetData'),J=v=>JSON.parse(JSON.stringify(v));
const KEY='sea_shipyard',ORBIT='orbital_spaceport',port=D.designs[KEY]?.p,dice=seed=>()=>{seed=(seed*1664525+1013904223)>>>0;return seed/2**32;};
const prof=k=>{if(D.designs[k])return D.designs[k].p;const c=D.blueprints[k].craft;return {name:c.name,len:c.dims[0],width:c.dims[1],height:c.dims[2],maxSpeed:c.craft.speed,accel:40,turnRate:.2,propulsion:{massKg:c.craft.mass*1000}};};
const ships=['gozanti','chi_dropship','lambda_shuttle','zeta_carryall','sentinel_lander','munificent','rho_shuttle','kappa_shuttle','sheathipede_shuttle'].map(key=>({key,p:prof(key)})),box=c=>{const e=[c.h[0],c.h[1]+c.h[0]*Math.abs(c.f[1]),c.h[2]+c.h[0]*Math.abs(c.f[2])];return [0,1,2].flatMap(j=>[c.pos[j]-e[j],c.pos[j]+e[j]]);};
const H=(()=>{const q=G.harborOf(1);return {key:'test',list:q.list,R:5.5e6,lift:{x:q.lift.at[0],z:q.lift.at[1],foot:q.lift.foot,top:2e5}};})();

// ---- the flight ----
run(`view={cam:{target:[0,0,0],r:900,th:0,ph:1.5,frame:null},eye:()=>[-900,0,0],canvas:{},loadFleet(){},yardOn:()=>false};`);
const civil=[...new Set(['old','new'].flatMap(e=>J(run(`patrolShips('${e}').map(r=>r.key)`))).map(k=>k.replace(/^civ:/,'')))];
x.given={ships:Object.fromEntries([...ships.map(u=>[u.key,u.p]),...civil.map(k=>[k,prof(k)])]),ports:{[KEY]:port,[ORBIT]:D.designs[ORBIT].p}};
function flight(sys,at,flown='acclamator',geometry=null){
 x.args={sys,flown,geometry,at};x.dice=dice(11);run('Math.random=dice');run(`patrolOpt.civ=2;if(args.at==='orbit')delete patrolOpt.port;else patrolOpt.port=args.at;patrolOpt.sys=args.sys;fleet.assets.clear();for(const [k0,p] of Object.entries(given.ships)){const k=fleetExampleData(k0)?k0:'civ:'+k0;fleet.assets.set(k,{key:k,p,geometry:{}});}for(const [k,p] of Object.entries(given.ports))fleet.assets.set(k,{key:k,p,geometry:{}});
 trial.returnTo='title';trial.sysKey=args.sys;trial.asset={key:args.flown,p:YardFleetData.designs[args.flown].p,design:{},geometry:args.geometry||{bounds:[-376,-90,-230,376,90,230]}};trial.p=trial.asset.p;trial.mode='trial';trial.ground=false;trial.t=0;trial.battle=null;trial.jump=null;trial.land=null;trial.field=null;trial.chart=null;trial.seaPort=null;trial.yardServe=null;trial.pat=null;trial.escorts=[];trial.bolts=[];trial.missiles=[];trial.fx=[];trial.V=[0,0,0];trial.w=[0,0,0];trial.systemsUnit=null;const q0=trialInitialPose(trialSys());trial.P=q0.P;trial.R=q0.R;trial.on=true;trial.low=args.at!=='orbit';patrolReset();`);return run('trial');
}
const steps=(sec,dt=.05)=>{x.args={n:Math.round(sec/dt),dt};run('for(let i=0;i<args.n;i++){trial.t+=args.dt;patrolStep(args.dt,false);seaYardStep(args.dt);seaYardServe(args.dt);}');};
test('the cars of the lift: between its foot and the port, no faster than set, never two in one place on a rail',()=>{
 const L=G.liftOf(2e5,62),T=G.LIFT;let was=null;for(let t=0;t<2400;t+=1){const c=G.liftCars(L,t);assert.equal(c.length,T.cars*3);for(const q of c)assert.ok(q.y>=62&&q.y<=2e5&&q.v<=T.speed+1e-6);if(was)c.forEach((q,i)=>assert.ok(Math.abs(q.y-was[i].y)<=T.speed*1.01,'a jump at '+t));was=c;}
 const g=run('seaYardRate()');assert.ok(g>80&&g<200,'tonnes a second: '+g);
});
test('a patrol in orbit begins at the port at the head of the lift over Corellia, and elsewhere as before',()=>{
 const T=flight('corellia','orbit'),r=run('trialSys().planet.radius'),A=T.pat.portAt;assert.equal(T.pat.ground,false);assert.equal(T.pat.portKey,ORBIT);assert.equal(A.lift,true);const h=C.len(A.O)-r;assert.ok(h>2e5&&h<2.02e5,'its height: '+h);assert.ok(C.len(C.sub(T.P,A.O))<16000);steps(60);assert.ok(T.pat.port&&T.pat.civ.length>0);assert.equal(T.seaPort,null,'the port is the patrol\'s own, not another one');
 const F=run('seaYardFrame()'),foot=run('seaYardPlace(seaYardFrame(),[Gfx.HARBOR.ring[0],0,Gfx.HARBOR.ring[1]])');assert.ok(C.dot(C.norm(C.sub(A.O,foot)),F.Y)>.999999,'straight over the ring on the wharf');
 const K=flight('kuat','orbit');assert.ok(!K.pat.portAt.lift);assert.equal(run('seaYardView()'),null,'no harbour is drawn over Kuat');
});
test('a flight that runs into the lift is stopped beside it',()=>{
 flight('corellia','sea','cr90',{bounds:[-75,-20,-25,75,20,25]});const at=p=>{x.args={p};return run('seaYardPlace(seaYardFrame(),args.p)');};
 const a=at([4000,5000,-900]),b=at([5400,5000,-900]);x.args={a,b};const q=run('trialPortStruck(args.a,args.b)');assert.equal(q?.word,'軌道エレベータ');assert.ok(Math.abs(q.t*1400-645)<8,'at its rail: '+q.t*1400);
 run('trial.P=args.a;trial.V=tv.scale(tv.norm(tv.sub(args.b,args.a)),4000);trial.portWas=null;trial.warn="";trialPortHold(.1);trial.P=tv.add(trial.P,trial.V,.35);trialPortHold(.35)');assert.equal(run('trial.warn'),'軌道エレベータに接触');x.args={p:at([4700,5000,-900])};assert.ok(run('tv.len(tv.sub(trial.P,args.p))')<200,'it ends beside it');assert.ok(run('tv.len(trial.V)')<400,'its speed is gone');
});
test('the starts of a trial: by day, by night and at the head of the lift, on every world with a harbour and no other',()=>{
 run(`trial.returnTo=null;trial.pat=null;trial.battlePlan=null;trial.jump=null;trial.sysKey='corellia'`);const ks=()=>J(run('trialStarts().filter(x=>x.sea).map(x=>x.k)'));assert.deepEqual(ks(),['sea','seaNight','lift']);run(`trial.sysKey='tatooine'`);assert.deepEqual(ks(),[]);
 const wet=J(run('Object.keys(SYSTEMS).filter(k=>seaYardSpot(k))'));assert.ok(wet.length>=20,'worlds with room for one: '+wet.length);for(const k of ['corellia','chandrila','naboo'].filter(k=>run('SYSTEMS')[k]))assert.ok(wet.includes(k),k);
 run(`trial.sysKey='corellia';trial.start='lift'`);const q=run('trialInitialPose(trialSys())'),r=run('trialSys().planet.radius');assert.ok(C.len(q.P)-r>1.9e5&&C.len(q.P)-r<2.2e5);run(`trial.start='sea'`);assert.ok(C.len(run('trialInitialPose(trialSys())').P)-r<5000);
});
test('every new word has its English',()=>{
 const src=fs.readFileSync(path.join(root,'js/lang-en.js'),'utf8');for(const w of ['軌道エレベータ','軌道エレベータの宇宙港','軌道エレベータに接触','前方に軌道エレベータ'])assert.ok(src.includes(`"${w}":`),w);
});
