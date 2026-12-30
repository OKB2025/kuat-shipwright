// 2026-12-30 (user「輸送が止まる」; docs/orbital-elevator-2026-12-30.md) The orbital elevator under fire: which part a hit strikes, what breaks it, what then stops, and that nothing else does.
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
const steps=(sec,dt=.05)=>{x.args={n:Math.round(sec/dt),dt};run('for(let i=0;i<args.n;i++){trial.t+=args.dt;patrolStep(args.dt,false);seaYardStep(args.dt);liftStep(args.dt);seaYardServe(args.dt);}');};
// Rounds that end at the lift, over the water by h, from the open sea (or by the way given): n rounds of tt.
const fire=(h,tt,n=1,more={},side=[3000,0])=>{x.args={h,tt,n,more,side};return run(`(()=>{const F=seaYardFrame(),R=trialSys().planet.radius,H=Gfx.harborOf(Galaxy.hash(trialSys().key)%9973).lift.at,[a,c]=args.side,p=seaYardPlace(F,[H[0]+a,args.h,H[1]+c],R),q=seaYardPlace(F,[H[0]-a,args.h,H[1]-c],R);let b=null;for(let i=0;i<args.n;i++){b={prev:p,pos:q,vel:tv.sub(q,p),life:1,tt:args.tt,kind:'bolt',...args.more};trialPortCut(b);trialGroundStrike(b);}return {lift:!!b.lift,field:!!b.field,life:b.life};})()`);};
const down=()=>J(run('trial.sky2?.rec.down||{}')),state=()=>J(run('liftState()'));
const over=()=>{run('trial.resetGen=(trial.resetGen||0)+1');flight('corellia','orbit','cr90',{bounds:[-75,-20,-25,75,20,25]});steps(2);};

test('what still passes: all of it, two rails of three, or nothing',()=>{
 const S=C.SkyLift,r=S.fresh();assert.deepEqual(J(S.state(r)),{share:1,stopped:false,rails:[true,true,true],why:null});assert.ok(S.lose(r,'car4','昇降機の破壊'));assert.equal(S.lose(r,'car4','x'),false,'once');assert.equal(S.lose(r,'roof','x'),false,'no such part');
 let q=S.state(r);assert.ok(Math.abs(q.share-2/3)<1e-9&&!q.stopped);assert.deepEqual(J(q.rails),[true,false,true]);S.lose(r,'car1','x');assert.ok(Math.abs(S.state(r).share-2/3)<1e-9,'the same rail');S.lose(r,'span20','柱の切断');q=S.state(J(r));assert.deepEqual([q.share,q.stopped,q.why],[0,true,'柱の切断']);S.mend(r,'span20');assert.ok(!S.state(r).stopped);S.mend(r);assert.equal(S.state(r).share,1);assert.equal(S.state(null).share,1);
});
test('its parts are designs that stand by themselves: nothing fails with nobody firing',()=>{
 for(const k of new Set(Object.values(C.SkyLift.DESIGN))){const p=D.designs[k]?.p;assert.ok(p?.modules?.length,k);const u=C.fleetUnit('a',k,p,1);u.pos=[0,0,0];const b=C.fleetBattle([u],true);for(let i=0;i<1200;i++)C.fleetTick(b,.5,{rules:{range:2e4,step:.5,damage:.7},extra:new Map(),boltGuns:null,gravity:false,planet:null,radial:true});const kind=k==='lift_car'?'car':k==='lift_span'?'span':'foot';assert.equal(C.SkyLift.brokenBy(kind,u),null,k+': '+u.out);if(kind!=='car')assert.ok(u.shieldMax>0&&u.shield>=u.shieldMax*.99,k);}
 assert.equal(C.SkyLift.brokenBy('foot',{dead:true,mods:[]}),'駅の崩壊');
});
test('a great ship\'s fire cuts the column: the cars brake and stand, nothing comes up any more',()=>{
 over();const T=run('trial');assert.equal(run('seaYardRate({lift:true})'),run('seaYardRate()'));const hit=J(fire(60000,40,60));assert.deepEqual(hit,{lift:true,field:true,life:0});for(let i=0;i<40&&!state().stopped;i++){steps(.2,.1);if(!state().stopped)fire(60000,40,20);}
 const s=state();assert.equal(s.stopped,true);assert.deepEqual(Object.keys(down()),['span23']);assert.equal(run('seaYardRate({lift:true})'),0);assert.ok(run('seaYardRate({sea:true})')>80,'the port in the sea has its stores');
 const cars=()=>J(run('seaYardView().lift.cars.map(c=>[c.id,c.y])')),pace=()=>J(run('trial.sky2.pace'));steps(5);assert.ok(pace().every(k=>k>.5&&k<1),'they brake: '+pace());steps(25);assert.deepEqual(pace(),[0,0,0]);const a=cars();steps(20,.5);assert.deepEqual(cars(),a,'they stand');assert.equal(a.length,G.LIFT.cars*3);
 const L=run('seaYardView().lift');assert.ok(L.list.length>0);assert.ok(!L.list.some(q=>q.m===run('Gfx.liftOf(2e5,62).list.find(q=>q.m===2)?.m')&&false));const whole=G.liftOf(L.top,run('trial.sky2.H.foot'));assert.notEqual(run('seaYardView().lift.key'),whole.key,'drawn anew');
 const m=[];x.m=m;run('liftMark(m)');assert.equal(m.length,1);assert.equal(m[0].lab(),'軌道エレベータ：輸送停止');T.pat=null;
});
test('one car: its rail stops, the other two go on',()=>{
 over();const c=J(run('(seaYardLift(),Gfx.liftCars(trial.sky2.L,trial.sky2.run))')).filter(c=>c.y>5000&&c.y<1.9e5)[0],w=c.a*2*Math.PI/3;fire(c.y,2,3,{},[Math.cos(w)*3000,Math.sin(w)*3000]);steps(.5,.1);assert.deepEqual(Object.keys(down()),['car'+c.id]);const s=state();assert.ok(Math.abs(s.share-2/3)<1e-9&&!s.stopped);assert.ok(Math.abs(run('seaYardRate({lift:true})/seaYardRate()')-2/3)<1e-9);
 assert.ok(!J(run('seaYardView().lift.cars.map(c=>c.id)')).includes(c.id),'it is gone');steps(40,.2);const p=J(run('trial.sky2.pace'));assert.equal(p[c.a],0);assert.equal(p.filter(k=>k===1).length,2);
});
test('a corvette\'s light guns do not get through its field; the stations take far more than the column',()=>{
 over();for(let i=0;i<120;i++){fire(60000,.26);steps(1,.1);}assert.deepEqual(down(),{});for(const h of [400,199500]){const q=J(fire(h,40,30));assert.ok(q.lift&&q.field,'at '+h);steps(1,.1);}assert.deepEqual(down(),{},'1,200 TT at each');const ids=J(run('[...trial.sky2.units.keys()]'));assert.ok(ids.includes('foot')&&ids.includes('head'),ids.join());
});
test('a new flight finds it whole; in a patrol the first hit is warned of, once',()=>{
 over();fire(60000,.5);const P=run('trial.pat');assert.match(P.alertText,/軌道エレベータに射撃が命中/);P.alertText='';fire(60000,.5);assert.equal(P.alertText,'');fire(60000,40,200);steps(1,.1);assert.equal(state().stopped,true);run('trial.resetGen=(trial.resetGen||0)+1');assert.equal(run('seaYardLift().rec.down.span23'),undefined);assert.equal(state().share,1);
});
test('a missile is its own kind of hit: the field does not stop it',()=>{
 over();const q=fire(60000,20,1,{msl:true});assert.deepEqual([q.lift,q.field],[true,false]);steps(.3,.1);const u=run('trial.sky2.units.get("span23")?.u');assert.ok(!u||u.sec.some(s=>s.s<s.max),'its structure is hurt');
});
test('every new word has its English',()=>{
 const src=fs.readFileSync(path.join(root,'js/lang-en.js'),'utf8');for(const w of ['軌道エレベータ：輸送停止','軌道エレベータ：柱の切断。輸送が止まりました','軌道エレベータが止まっているため、補給できません','補給が終わりました'])assert.ok(src.includes(`"${w}":`),w);
});
