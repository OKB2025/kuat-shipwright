// 2026-12-28 (user「軌道上ノ宇宙港はこんな感じで」「この形で進める」; docs/orbital-port-2026-12-28.md): the port in orbit as a ring with piers, where big ships lie at mooring devices beside each other, bow in, and the freighters hang from clamps below; their traffic
// (Core portMoorStep beside portStep) and how a patrol shows it (js/app.js).
'use strict';
const path=require('node:path'),fs=require('node:fs'),zlib=require('node:zlib'),assert=require('node:assert/strict'),{test}=require('node:test');
const root=path.resolve(process.env.KS_TEST_ROOT||path.join(__dirname,'..')),{x,run}=require('./helpers/trial-page.cjs')(root),C=run('C'),D=run('YardFleetData'),J=v=>JSON.parse(JSON.stringify(v));
const KEY='orbital_spaceport',port=D.designs[KEY].p,dice=seed=>()=>{seed=(seed*1664525+1013904223)>>>0;return seed/2**32;},unit=k=>({key:k,p:prof(k)});
const prof=k=>{if(D.designs[k])return D.designs[k].p;const c=D.blueprints[k].craft;return {name:c.name,len:c.dims[0],width:c.dims[1],height:c.dims[2],maxSpeed:c.craft.speed,accel:40,turnRate:.2,propulsion:{massKg:c.craft.mass*1000}};};
const design=()=>C.deserialize(JSON.parse(zlib.gunzipSync(fs.readFileSync(path.join(root,'data/examples',KEY,'design.json.gz')))));

test('its places are parts of the list, none of its own: mooring devices about the ring and clamps under it',()=>{
 const d=design(),m=d.parts.filter(p=>p.k==='mooring'),c=C.clampList(d);assert.ok(m.length>=20&&c.length>=30);assert.equal(port.berths.length,m.length);assert.equal(C.portBerths(port).length,c.length);
 assert.equal(port.cls.port,true);assert.equal(C.exampleFleetHidden(KEY),true);
 // every device looks out from the port's middle
 for(const b of port.berths){const r=Math.hypot(b.p[0],b.p[2]);assert.ok((b.p[0]*b.n[0]+b.p[2]*b.n[2])/r>.99);}
});

// Two ships' plans, by their outlines, and how far apart they are (the longest gap along any of their sides' normals).
const plan=(at,f,p)=>C.mooringPlan(p).map(([a,b])=>[at[0]+f[0]*a-f[2]*b,at[2]+f[2]*a+f[0]*b]);
const apart=(A,B)=>{let g=-Infinity;for(const S of [A,B])for(let i=0;i<S.length;i++){const u=S[i],v=S[(i+1)%S.length],n=[v[1]-u[1],u[0]-v[0]],l=Math.hypot(...n);if(l<1e-6)continue;const at=L=>{let lo=Infinity,hi=-Infinity;for(const w of L){const d=(w[0]*n[0]+w[1]*n[1])/l;if(d<lo)lo=d;if(d>hi)hi=d;}return [lo,hi];},p=at(A),q=at(B);g=Math.max(g,p[0]-q[1],q[0]-p[1]);}return g;};
test('Imperial-class ships lie at all the berths at once, bow in, and do not touch each other or the port',()=>{
 for(const k of ['imperial2','imperial','victory','venator','nebula','munificent']){const p=prof(k),s=C.portMoorSeats(port,p);assert.equal(s.length,port.berths.length,k);assert.equal(new Set(s.map(q=>q.at[1])).size,1,'all at one height');
  for(const q of s){assert.ok(q.f[0]*q.n[0]+q.f[2]*q.n[2]<-.99,'bow in');const own=C.mooringSeat(port,port.berths[q.i],p);assert.ok(q.at[1]>=own.at[1]-1e-6,'no lower than the berth lets it');}
  const P=s.map(q=>plan(q.at,q.f,p));let near=Infinity;for(let i=0;i<P.length;i++)for(let j=i+1;j<P.length;j++)near=Math.min(near,apart(P[i],P[j]));assert.ok(near>50,`${k}: ${near}`);
  assert.ok(C.mooringClear(s[0],p,s[1],p));}
 assert.equal(C.mooringClear(...[0,1].flatMap(i=>[C.portMoorSeats(port,prof('secutor'))[i],prof('secutor')])),false,'one of 2,200 m has the next berth left free');
});

test('a freighter of half a kilometre has a clamp, a Munificent too; the one too heavy for any clamp lies at the ring',()=>{
 const B=C.portBerths(port),ways=k=>B.filter(b=>C.portWay(port,b,unit(k),B)).length;assert.ok(ways('container_transport')>=6);assert.ok(ways('munificent')>=1);assert.equal(ways('munificent_container'),0);
 const P=C.portNew(port,dice(3)),u=unit('munificent_container');assert.equal(C.portTakes(P,u),false);assert.equal(C.portArrive(P,u,{moored:true}),null,'no anchorage beside a port with mooring devices');const c=C.portMoorArrive(P,u,{moored:true});assert.equal(c.st,'berth');
});

const box=c=>[[1,1],[1,-1],[-1,-1],[-1,1]].map(([a,b])=>[c.pos[0]+a*c.h[0],c.pos[2]+b*(c.h[2]+c.h[0]*Math.abs(c.f[2]))]),over=(a,b)=>Math.abs(a.pos[1]-b.pos[1])-a.h[1]-b.h[1]-[a,b].reduce((s,c)=>s+(c.moor?0:c.h[0]*Math.abs(c.f[1])),0);
test('an hour of traffic with four sides: the big ships and the traders come and go, and nobody touches anybody',()=>{
 for(const [seed,keys] of [[1,['imperial2','victory']],[2,['venator','acclamator']],[3,['nebula','mon_mothma']],[4,['munificent','providence']]]){
  const rand=dice(seed),P=C.portNew(port,rand),big=keys.map(unit),civ=['gozanti','rho_shuttle','bulk_freighter','aril_freighter','container_transport'].map(unit),n={};let go=0,goBig=0,near=Infinity;
  for(let i=0;i<30&&(P.big||[]).length<16;i++)C.portMoorArrive(P,big[i%2],{moored:true});assert.ok(P.big.length>=14);for(let i=0;i<10;i++)C.portArrive(P,civ[i%5],{moored:true});
  for(let t=0;t<900;t+=.1){if(P.ships.length<14&&t>=go){go=t+4+rand()*6;C.portArrive(P,civ[Math.floor(rand()*5)],{below:rand()<.3});}if(P.big.length<16&&t>=goBig){goBig=t+20+rand()*20;C.portMoorArrive(P,big[Math.floor(rand()*2)]);}
   for(const e of [...C.portStep(P,.1),...C.portMoorStep(P,.1)])n[(e.c.moor?'big ':'')+e.ev]=(n[(e.c.moor?'big ':'')+e.ev]||0)+1;
   if(Math.round(t*10)%10===0){const L=[...P.big,...P.ships],Q=L.map(c=>c.moor?plan(c.pos,c.f,c.p):box(c));for(let i=0;i<P.big.length;i++)for(let j=i+1;j<L.length;j++){const v=over(L[i],L[j]);if(v>=near)continue;near=Math.min(near,Math.max(v,apart(Q[i],Q[j])));}
    const b=P.big.map(c=>c.berth);assert.equal(new Set(b).size,b.length,'one ship to a berth');}}
  assert.ok(near>40,`${keys}: ${near}`);assert.ok(n.dock>5&&n['big dock']>5&&n['big undock']>5&&n['big left']>5,JSON.stringify(n));}
});

test('a big ship waits for one that lies across its way, and in a fight none leaves its berth',()=>{
 const P=C.portNew(port,dice(5)),step=(dt,env)=>{C.portStep(P,dt,env);return C.portMoorStep(P,dt,env);},c=C.portMoorArrive(P,unit('imperial2'));assert.equal(c.st,'go');assert.ok(Math.hypot(...c.pos)>14000);const mid=c.s.at.map((v,i)=>v+c.s.n[i]*3000),wall=[{pos:mid,R:[1,0,0,0,1,0,0,0,1],h:[300,100,300]}];
 for(let t=0;t<200;t+=.1)step(.1,{others:wall});assert.equal(c.v,0);assert.ok(c.d>3000+c.h[0]);for(let t=0;t<600&&c.st!=='berth';t+=.1)step(.1);assert.equal(c.st,'berth');assert.deepEqual(J(c.pos),J(c.s.at));
 c.stay=1;for(let t=0;t<60;t+=.1)step(.1,{alert:true});assert.equal(c.st,'berth');let ev=[];for(let t=0;t<900&&P.big.length;t+=.1)ev.push(...step(.1).map(e=>e.ev));assert.deepEqual(ev,['undock','left']);assert.ok(c.f[0]*c.s.n[0]+c.f[2]*c.s.n[2]>.99,'bow out when it goes');
});

test('the height field: finer for a design of many kilometres, as it was for every other',()=>{
 assert.ok(port.hf.nx>100&&port.len/port.hf.nx<110);for(const [k,d] of Object.entries(D.designs))if(k!==KEY&&d.p.hf){if(k==='kuat_harbor_tier_l'||k==='kuat_harbor_tier_xl'){assert.ok(d.p.hf.nx>48&&d.p.len/d.p.hf.nx<110,k);continue;}/* 2026-12-28 the two wider mooring rings of Kuat's harbour are over 6 km too */if(/^deathstar/.test(k)){assert.equal(d.p.hf.nx,160,k);continue;}/* 2026-12-30 the user's Death Stars, 160 km across: the finest field there is */assert.equal(d.p.hf.nx,48,k);}
 const g=D.designs.golan_m3185.p;for(const b of g.berths)assert.ok(b.top.st<8,'its steps are of its whole height');
});

// ---- the patrol ----
x.dice=dice(11);run('Math.random=dice');run(`view={cam:{target:[0,0,0],r:900,th:0,ph:1.5,frame:null},eye:()=>[-900,0,0],canvas:{},loadFleet(){},yardOn:()=>false};`);
const all=[...new Set([...['old','new'].flatMap(e=>[...run(`patrolShips('${e}')`)].map(s=>s.key.replace(/^civ:/,''))),...Object.values(J(run('PATROL_BIG'))).flat().map(r=>r.key)])];x.given={ships:Object.fromEntries(all.map(k=>[k,prof(k)])),port,KEY};
function flight(level,flown='imperial2',paint='empire'){
 x.args={level,flown,paint};run(`patrolOpt.civ=args.level;fleet.assets.clear();for(const [k0,p] of Object.entries(given.ships)){const k=fleetExampleData(k0)?k0:'civ:'+k0;fleet.assets.set(k,{key:k,p,geometry:{}});}fleet.assets.set(given.KEY,{key:given.KEY,p:given.port,geometry:{}});
 trial.sysKey='kuat';trial.escortKeys=[];trial.asset={key:args.flown,p:YardFleetData.designs[args.flown].p,design:{paint:args.paint,reference:args.flown},geometry:{bounds:[-800,-200,-450,800,200,450]}};trial.p=trial.asset.p;trial.mode='trial';trial.t=0;trial.battle=null;trial.jump=null;trial.escorts=[];trial.bolts=[];trial.missiles=[];trial.fx=[];trial.V=[0,0,0];trial.w=[0,0,0];const q0=trialInitialPose(trialSys());trial.P=q0.P;trial.R=q0.R;trial.on=true;patrolReset();trial.pat.encAt=null;`);return run('trial');
}
const steps=(sec,dt=.05)=>{x.args={n:Math.round(sec/dt),dt};run('for(let i=0;i<args.n;i++){trial.t+=args.dt;patrolStep(args.dt,false);}');};
test('every row of the table of warships is an example with a berth at the port, of its own side',()=>{
 for(const [side,rows] of Object.entries(J(run('PATROL_BIG'))))for(const r of rows){assert.ok(D.designs[r.key],r.key);assert.equal(D.designs[r.key].faction,side,r.key);assert.ok(C.portMoorSeats(port,prof(r.key)).length>10,r.key);}
});
test('a patrol: warships of its side lie at the ring from the start, the flown design first; the setting says how many',()=>{
 for(const [flown,side] of [['imperial2','empire'],['venator','republic'],['nebula','rebel'],['munificent','cis']]){const T=flight(2,flown,side),P=T.pat;steps(.1);const war=P.civ.filter(c=>c.kind==='moor');assert.ok(war.length>=6&&war.length<=P.bigWant,side+' '+war.length);
  assert.ok(war.some(c=>c.key===flown),'the flown design is among them');for(const c of war)assert.equal(D.designs[c.key].faction,side);
  const L=C.portNew(port).s,d=C.len(C.sub(P.portAt.O,T.P));assert.ok(d>L.hx+1500&&d<22000,'clear of it: '+d);}
 const n=flight(1).pat;steps(.1);assert.ok(n.civ.filter(c=>c.kind==='moor').length<=6);assert.equal(new Set(n.civ.filter(c=>c.kind==='moor').map(c=>c.key)).size,1,'one model to load');assert.equal(flight(0).pat.bigWant,0);
});
test('they are no civil ships, stay in a fight, come and go in peace, and nothing flies or fires through them',()=>{
 const T=flight(2),P=T.pat;steps(.1);const seen=P.seen,war=P.civ.filter(c=>c.kind==='moor');assert.equal(seen,P.civ.filter(c=>c.kind==='civ').length);
 const c=war[0];x.args={c};const q=run('trialPortStruck(tv.add(args.c.pos,trialCol(args.c.R,1),2000),tv.add(args.c.pos,trialCol(args.c.R,1),-2000))');assert.ok(q&&q.ship&&q.t>0&&q.t<1);assert.ok(run('trialPortPush(tv.add(args.c.pos,trialCol(args.c.R,1),-60),args.c.R,[400,60,200])').ship);
 run('trial.battle={b:{units:[]},E:[1,0,0,0,1,0,0,0,1],O:trial.P}');steps(120);assert.equal(war.filter(w=>!P.civ.includes(w)).length,0,'nobody left');run('trial.battle=null');
 const ids=new Set();let marks=[];for(let k=0;k<90;k++){steps(10);for(const w of P.civ)if(w.kind==='moor'){ids.add(w.id);if(w.pc)assert.ok(Math.abs(C.len(C.sub(w.pos,P.portAt.O))-C.len(w.pc.pos))<1);}marks.push(...run('(()=>{const m=[];patrolMarks(m);return m.map(q=>q.lab("9"));})()'));}
 assert.ok(ids.size>war.length+5,ids.size+' in a quarter of an hour');assert.ok(marks.some(m=>/^(Imperial II|Victory)-class .* · 9 km$/.test(m)),'those under way have a mark: '+[...new Set(marks)].slice(0,9));assert.ok(run('patrolDraw()').length>8);
});
