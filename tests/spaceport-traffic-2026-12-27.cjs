// 2026-12-27 (user「宇宙港も調べて作って」「自動生成される民間船として宇宙港を行き来させて」; docs/spaceport-traffic-2026-12-27.md): a port is any design with docking clamps, its traffic (Core portStep) and how a patrol shows it (js/app.js, run
// whole without a page: tests/helpers/trial-page.cjs).
'use strict';
const path=require('node:path'),assert=require('node:assert/strict'),{test}=require('node:test');
const root=path.resolve(process.env.KS_TEST_ROOT||path.join(__dirname,'..')),{x,run}=require('./helpers/trial-page.cjs')(root),C=run('C'),D=run('YardFleetData'),J=v=>JSON.parse(JSON.stringify(v));
const KEY='orbital_spaceport',port=D.designs[KEY]?.p,dice=seed=>()=>{seed=(seed*1664525+1013904223)>>>0;return seed/2**32;};
const prof=k=>{if(D.designs[k])return D.designs[k].p;const c=D.blueprints[k].craft;return {name:c.name,len:c.dims[0],width:c.dims[1],height:c.dims[2],maxSpeed:c.craft.speed,accel:40,turnRate:.2,propulsion:{massKg:c.craft.mass*1000}};};
const ships=['gozanti','chi_dropship','lambda_shuttle','zeta_carryall','sentinel_lander','munificent','rho_shuttle','kappa_shuttle','sheathipede_shuttle'].map(key=>({key,p:prof(key)}));

test('the bundled port: a station by its class, sixteen berths, and no ship of a fleet',()=>{
 assert.ok(port,'bundled');assert.equal(port.cls.port,true);assert.equal(port.cls.station,true);assert.equal(C.portBerths(port).length,16);assert.equal(C.exampleFleetHidden(KEY),true);assert.equal(C.exampleFleetHidden('gozanti'),false);
 const s=C.newShip({...C.HULLS.block,L:300,W:100,H:80},'t','port');s.shipClass='port';assert.equal(C.shipClassFor(300,'port').id,'port');assert.equal(C.shipClassFor(300).id,'frigate','no length makes a ship one');assert.equal(C.shipClassFor(5000,'station').name,'バトルステーション');
});

test('every ship has a berth of its size or none; its way in ends hanging under the clamp, and the port stands nowhere in it',()=>{
 const B=C.portBerths(port),s=C.hullShape(port);for(const u of ships){const ways=B.map(b=>[b,C.portWay(port,b,u,B)]).filter(q=>q[1]);if(u.key==='munificent'){assert.equal(ways.length,0,'too large');continue;}assert.ok(ways.length>0,u.key);
  for(const [b,w] of ways){assert.deepEqual(J(w.seat),J(C.clampSeat(b.m,u,0)));assert.deepEqual(J(w.way.at(-1)),J(w.seat));assert.ok(w.way[0][0]<-s.hx&&w.out.at(-1)[0]>s.hx,'in from astern, out ahead');
   // (the last box, up into the clamp, ends at the clamp's plane; the level ones are checked whole)
   for(const [p,q] of [[w.way[0],w.way[1]],[w.out[1],w.out[2]]])for(let k=0;k<=80;k++){const m=p.map((v,i)=>v+(q[i]-v)*k/80);for(const dx of [-1,0,1])for(const dy of [-1,1])for(const dz of [-1,1])assert.ok(!(C.hullIn(s,[m[0]+dx*w.h[0],m[1]+dy*w.h[1],m[2]+dz*w.h[2]])>0),`${u.key} berth ${b.id}`);}}}
 assert.equal(C.portWay(port,{...B[0],m:{...B[0].m,limitT:1}},ships[2],B),null,'heavier than the clamp bears');
});

// Every ship's box, as wide as its bow is turned.
const box=c=>{const e=[c.h[0],c.h[1]+c.h[0]*Math.abs(c.f[1]),c.h[2]+c.h[0]*Math.abs(c.f[2])];return [0,1,2].flatMap(j=>[c.pos[j]-e[j],c.pos[j]+e[j]]);};
test('hours of traffic: they come, lie at the berths and leave, and none ever meets another',()=>{
 for(const seed of [1,2,3,4,5,6]){const rand=dice(seed),P=C.portNew(port,rand),n={};let next=0,near=Infinity;
  for(let i=0;i<8;i++)C.portArrive(P,ships[Math.floor(rand()*5)],{moored:true});assert.ok(P.ships.length>4);
  for(let t=0;t<2400;t+=.05){if(P.ships.length<14&&t>=next){next=t+3+rand()*6;C.portArrive(P,ships[Math.floor(rand()*ships.length)],{below:rand()<.3});}
   for(const e of C.portStep(P,.05))n[e.ev]=(n[e.ev]||0)+1;
   if(Math.round(t*20)%5===0){const B=P.ships.map(box);for(let i=0;i<B.length;i++)for(let j=i+1;j<B.length;j++){const g=Math.max(...[0,2,4].map(k=>Math.max(B[i][k]-B[j][k+1],B[j][k]-B[i][k+1])));if(g<near)near=g;}}
   const b=P.ships.map(c=>c.berth);assert.equal(new Set(b).size,b.length,'one ship to a berth');}
  assert.ok(near>0,`seed ${seed}: ${near}`);assert.ok(n.dock>60&&n.undock>60&&n.left>60,JSON.stringify(n));}
});

test('a ship waits for a warship that lies across its lane, and goes on when it has left',()=>{
 const P=C.portNew(port,dice(5)),c=C.portArrive(P,ships[2]),E=[1,0,0,0,1,0,0,0,1];while(c.st!=='go')C.portStep(P,.1);const lane=c.path.find(p=>p[0]>-P.s.hx-2000)||c.path[0],wall=[{pos:[-1200,lane[1],lane[2]],R:E,h:[400,150,400]}];
 for(let t=0;t<120;t+=.1)C.portStep(P,.1,{others:wall});assert.equal(c.st,'go');assert.equal(c.v,0);assert.ok(c.pos[0]+c.h[0]<-1600,'short of it: '+c.pos[0]);
 for(let t=0;t<200&&c.st!=='berth';t+=.1)C.portStep(P,.1);assert.equal(c.st,'berth');
});

test('in a fight nobody starts in or out; what is in the lanes goes on to its berth',()=>{
 const P=C.portNew(port,dice(8)),a=C.portArrive(P,ships[2],{moored:true}),c=C.portArrive(P,ships[3]);a.stay=1;for(let t=0;t<200;t+=.1)C.portStep(P,.1,{alert:true});assert.equal(a.st,'berth');assert.equal(c.st,'in');assert.equal(c.v,0,'at its waiting place');assert.equal(C.portBreaks(c),true);assert.equal(C.portBreaks(a),false);
 for(let t=0;t<200&&c.st!=='go';t+=.1)C.portStep(P,.1);assert.equal(c.st,'go');for(let t=0;t<400&&c.st!=='berth';t+=.1)C.portStep(P,.1,{alert:true});assert.equal(c.st,'berth');
});

test('the port is solid: the way out of it, and where a line meets it',()=>{
 const s=C.hullShape(port);assert.equal(C.portPush(port,[0,s.hy+300,0],50),null);const l=[0,0,0],v=C.portPush(port,l,20);assert.ok(v&&Math.hypot(...v)>20);assert.equal(C.portPush(port,l.map((q,i)=>q+v[i]),19.9),null,'out of it');
 const q=C.portStruck(port,[0,s.hy+1000,0],[0,-s.hy-1000,0]);assert.ok(q&&q.t>0&&q.t<.5);assert.deepEqual(J(q.n),[0,1,0]);assert.equal(C.portStruck(port,[-5000,s.hy+50,0],[5000,s.hy+50,0]),null);assert.ok(C.portStruck(port,[-5000,0,0],[5000,0,0]));
});

// ---- the patrol ----
x.dice=dice(11);run('Math.random=dice');/* the same traffic every run: with real dice about one run in thirty has half the ships */
run(`view={cam:{target:[0,0,0],r:900,th:0,ph:1.5,frame:null},eye:()=>[-900,0,0],canvas:{},loadFleet(){},yardOn:()=>false};`);
// (every kind the patrol may pick has its model ready: the table's and the civil examples)
x.given={ships:Object.fromEntries([...new Set([...ships.map(u=>u.key),...['old','new'].flatMap(e=>[...run(`patrolShips('${e}')`)].map(s=>s.key.replace(/^civ:/,'')))])].map(k=>[k,prof(k)])),port,KEY};
function flight(level,sys='kuat',flown='imperial2'){
 x.args={level,sys,flown};run(`patrolOpt.civ=args.level;fleet.assets.clear();for(const [k0,p] of Object.entries(given.ships)){const k=fleetExampleData(k0)?k0:'civ:'+k0;fleet.assets.set(k,{key:k,p,geometry:{}});}fleet.assets.set(given.KEY,{key:given.KEY,p:given.port,geometry:{}});
 trial.sysKey=args.sys;trial.asset={key:args.flown,p:YardFleetData.designs[args.flown].p,design:{},geometry:{bounds:[-800,-200,-450,800,200,450]}};trial.p=trial.asset.p;trial.mode='trial';trial.t=0;trial.battle=null;trial.jump=null;trial.escorts=[];trial.bolts=[];trial.missiles=[];trial.fx=[];trial.V=[0,0,0];trial.w=[0,0,0];const q0=trialInitialPose(trialSys());trial.P=q0.P;trial.R=q0.R;trial.on=true;patrolReset();trial.pat.encAt=null;`);return run('trial');
}
const steps=(sec,dt=.05)=>{x.args={n:Math.round(sec/dt),dt};run('for(let i=0;i<args.n;i++){trial.t+=args.dt;patrolStep(args.dt,false);}');};
test('a patrol: the port stands ahead with ships at its berths, more come and go, and the setting says how many',()=>{
 const T=flight(2);steps(.1);const P=T.pat;assert.ok(P.port);const d=C.len(C.sub(P.portAt.O,T.P));assert.ok(d>8000&&d<20000,'near enough to be seen: '+d);assert.ok(P.moored>=3,'berths taken from the start');
 const seen=new Set();for(let k=0;k<60;k++){steps(10);for(const c of P.civ)seen.add(c.id);assert.ok(P.port.ships.length<=P.want);for(const c of P.civ)if(c.pc)assert.ok(Math.abs(C.len(C.sub(c.pos,P.portAt.O))-C.len(c.pc.pos))<1,'its place in the world');}
 assert.ok(seen.size>25,seen.size+' ships in ten minutes');assert.ok(run('patrolDraw()').some(u=>u.key===KEY));const marks=run('(()=>{const m=[];patrolMarks(m);return m.map(q=>q.lab("9"));})()');assert.match(marks[0],/^宇宙港 · 9 km · 停泊 \d+ 隻$/);
 const many=P.want,few=flight(1);steps(200);assert.ok(few.pat.want<many&&few.pat.port.ships.length<=few.pat.want&&few.pat.port.ships.length>1);
 const none=flight(0);steps(60);assert.equal(none.pat.port,null);assert.equal(none.pat.civ.length,0);assert.equal(run('patrolPortKey()'),null);
});
test('an enemy: those on their way in turn and jump away, those at the berths stay, and it does not come out in the port',()=>{
 const T=flight(3);steps(120);const P=T.pat,at=P.port.ships.filter(c=>c.st==='berth').length;assert.ok(at>0);run(`trial.battle={b:{units:[]},E:[1,0,0,0,1,0,0,0,1],O:trial.P};for(const c of trial.pat.civ)if(c.kind==='civ')patrolFlee(c,tv.add(trial.P,[0,0,15000]),2);`);
 const left=P.civ.filter(c=>!c.pc).length;steps(90);assert.equal(P.port.ships.filter(c=>c.st==='in').length,0,'nobody waits there');assert.ok(P.port.ships.filter(c=>c.st==='berth').length>=at);assert.ok(left>=0&&P.civ.every(c=>c.pc||c.kind==='hulk'||c.t>0));run('trial.battle=null');
 x.args={a:0};const keep=run(`(()=>{const E=trialFrame(trialCol(trial.R,0),tv.norm(trial.P)),out=[];for(let i=0;i<40;i++){const a=patrolBearing(E,trial.P,16000,[{p:{len:1600}}],i/40*6.283),w=tv.add(trial.P,trialApply(E,[Math.cos(a)*16000,400,Math.sin(a)*16000]));out.push(tv.len(tv.sub(w,trial.pat.portAt.O)));}return Math.min(...out);})()`);assert.ok(keep>4000,'nearest '+keep);
});
test('a port that cannot be made ready: the traffic flies as it does in a system without one; a hulk in the lanes is waited for',()=>{
 const T=flight(2);run('fleet.assets.delete(given.KEY);patrolReset();trial.pat.encAt=null');assert.equal(T.pat.queue[0],KEY,'asked for once more');run('trial.pat.queue=[];trial.pat.failed.add(given.KEY)');steps(60);assert.equal(T.pat.port,null);assert.ok(T.pat.civ.length>0&&T.pat.civ.every(c=>!c.pc));
 const H=flight(1);steps(1);run('trial.pat.civ.push({kind:"hulk",id:999,p:YardFleetData.designs.munificent.p,pos:trial.pat.portAt.O.slice(),vel:[0,0,0],R:trial.pat.portAt.R.slice(),h:[1,0,0],axis:[0,1,0],rate:0,t:0,vis:true})');assert.equal(run('patrolPortOthers().length'),2);
 assert.equal(C.designLimitsFor('port'),C.designLimitsFor('station'),'no size limit, as its class says');assert.notEqual(C.designLimitsFor('cruiser'),C.designLimitsFor('port'));
});
test('hulls, rounds and the aim end at the port; the flown ship cannot go through it',()=>{
 const T=flight(1);steps(.1);const A=T.pat.portAt;x.args={A};
 assert.ok(run('trialPortStruck(tv.add(args.A.O,trialApply(args.A.R,[-6000,0,0])),args.A.O)'));const b=run(`(()=>{const b={prev:tv.add(args.A.O,trialApply(args.A.R,[-6000,0,0])),pos:args.A.O,life:1,vel:[1,0,0]};trialPortCut(b);return b;})()`);assert.equal(b.gnd,true);assert.ok(C.len(C.sub(b.pos,A.O))>50);
 run('trial.P=args.A.O.slice();trial.V=[0,0,0];trial.warn="";for(let i=0;i<6;i++)trialPortHold(.05)');const by=run('trialPortPush(trial.P,trial.R,[800,200,450])');assert.ok(!by||C.len(by)<60,'pushed out');assert.equal(T.warn==='宇宙港に接触'||T.warn==='',true);assert.ok(C.len(C.sub(T.P,A.O))>200);
});
test('which designs fly: a table, by era, and every civil example without a row in it',()=>{
 const keys=e=>[...run(`patrolShips('${e}')`)].map(s=>s.key);assert.ok(keys('new').includes('civ:lambda_shuttle')&&keys('new').includes('gozanti'));assert.ok(keys('old').includes('gozanti')&&keys('old').includes('civ:rho_shuttle')&&!keys('old').includes('civ:lambda_shuttle'));
 run(`YardFleetData.blueprints.t_civil={listing:{name:'Test Hauler｜x',faction:'civil',len:40,craft:true},craft:{dims:[40,20,10]}}`);try{assert.ok(keys('new').includes('civ:t_civil')&&keys('old').includes('civ:t_civil'));}finally{run('delete YardFleetData.blueprints.t_civil');}
});
