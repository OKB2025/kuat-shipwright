// 2026-12-27 (user「宇宙港も調べて作って」; docs/ground-spaceport-2026-12-27.md): a structure can be a landing pad, a design with pads is a port on the ground, its traffic comes down from above (Core portStep), and a patrol that begins there (js/app.js, run
// whole without a page: tests/helpers/trial-page.cjs), where the flown ship can land on a pad too.
'use strict';
const path=require('node:path'),assert=require('node:assert/strict'),{test}=require('node:test');
const root=path.resolve(process.env.KS_TEST_ROOT||path.join(__dirname,'..')),{x,run}=require('./helpers/trial-page.cjs')(root),C=run('C'),D=run('YardFleetData'),J=v=>JSON.parse(JSON.stringify(v));
const KEY='ground_spaceport',port=D.designs[KEY]?.p,dice=seed=>()=>{seed=(seed*1664525+1013904223)>>>0;return seed/2**32;};
const prof=k=>{if(D.designs[k])return D.designs[k].p;const c=D.blueprints[k].craft;return {name:c.name,len:c.dims[0],width:c.dims[1],height:c.dims[2],maxSpeed:c.craft.speed,accel:40,turnRate:.2,propulsion:{massKg:c.craft.mass*1000}};};
const ships=['gozanti','chi_dropship','lambda_shuttle','zeta_carryall','sentinel_lander','munificent','rho_shuttle','kappa_shuttle','sheathipede_shuttle'].map(key=>({key,p:prof(key)}));

test('a structure becomes a landing pad: kept in the save, beside what hangs under it, and in the list of parts',()=>{
 const s=C.newShip({...C.HULLS.block,L:300,W:100,H:40},'発着台','port');C.ensurePrimaryHull(s,{newDesign:true});const id=s.nextId++;s.parts.push({id,k:'struct',c:[150,45,0],s:[90,70,2],form:'box',taper:0,yaw:0});const hull=s.parts[0].id;
 assert.equal(C.setPartPad(s,hull,{}).ok,false,'the hull itself is none');assert.equal(C.setPartPad(s,id,{mpa:5000}).ok,true);assert.equal(C.padOf(s.parts.find(p=>p.id===id)).mpa,C.PADS.most);C.setPartPad(s,id,{mpa:50});C.setPartClamp(s,id,{});
 const back=C.deserialize(J(C.serialize(s))),q=back.parts.find(p=>p.id===id);assert.deepEqual(J(q.pad),{mpa:50});assert.ok(q.clamp,'its underside may be a clamp');const l=C.padList(back)[0],b=C.partAABB(q);assert.equal(l.at[1],b[4],'its top');assert.ok(Math.abs(l.plate[0]-90)<.01&&Math.abs(l.plate[1]-70)<.01);
 const soft=l.limitT;C.setPartPad(back,id,{mpa:100});assert.ok(Math.abs(C.padList(back)[0].limitT/soft-2)<1e-6,'twice as hard, twice the load');C.setPartPad(back,id,null);assert.equal(C.padList(back).length,0);
 assert.deepEqual(J(C.listPresetPart('landingPad').pad),{mpa:100});assert.equal(C.groundPort(s),true);s.parts.push({id:s.nextId++,k:'engine',c:[5,20,0],d:5});assert.equal(C.groundPort(s),false,'one with an engine flies');
});

test('the bundled port: twenty-one pads, one of them for an Acclamator, and nothing that says it lacks an engine',()=>{
 assert.ok(port,'bundled');assert.equal(port.cls.port,true);assert.equal(C.exampleFleetHidden(KEY),true);const B=C.portBerths(port);assert.equal(B.length,21);assert.ok(B.every(b=>b.pad));assert.ok(B[0].vol<=B.at(-1).vol);
 const big=B.at(-1),a=D.designs.acclamator.p;assert.ok(a.len<=big.m.box[0]&&a.width<=big.m.box[1]);assert.ok(C.motionMassKg(a)/1000<=big.m.limitT,'it bears the ship');
 for(const u of ships){const n=B.filter(b=>C.portWay(port,b,u,B)).length;assert.ok(n>0,u.key);if(u.key==='munificent')assert.equal(n,1,'only the great one');}
});

const box=c=>{const e=[c.h[0],c.h[1]+c.h[0]*Math.abs(c.f[1]),c.h[2]+c.h[0]*Math.abs(c.f[2])];return [0,1,2].flatMap(j=>[c.pos[j]-e[j],c.pos[j]+e[j]]);};
test('hours of traffic: they come down upright onto the pads, stand there and climb away, and none ever meets another or the port',()=>{
 for(const [seed,over] of [[1,0],[2,900],[3,2500]]){const rand=dice(seed),P=C.portNew(port,rand,{over}),n={};let next=0,near=Infinity;assert.equal(P.ground,true);assert.ok(P.lane>over&&P.lane>P.s.hy);
  for(let i=0;i<8;i++)C.portArrive(P,ships[Math.floor(rand()*5)],{moored:true});assert.ok(P.ships.length>4);for(const c of P.ships){const m=P.berths.find(b=>b.id===c.berth).m;assert.ok(Math.abs(c.pos[1]-c.h[1]-m.p[1]-C.PORT.ground.stand)<.01,'its keel just over the pad');}
  for(let t=0;t<2400;t+=.05){if(P.ships.length<14&&t>=next){next=t+3+rand()*6;C.portArrive(P,ships[Math.floor(rand()*ships.length)]);}
   for(const e of C.portStep(P,.05))n[e.ev]=(n[e.ev]||0)+1;
   if(Math.round(t*20)%5===0){for(const c of P.ships)if(c.pos[1]-c.h[1]<P.lane-20&&c.st!=='berth')assert.ok(Math.hypot(c.pos[0]-c.seat[0],c.pos[2]-c.seat[2])<1,'under the lanes only over its own pad');
    const B=P.ships.map(box);for(let i=0;i<B.length;i++)for(let j=i+1;j<B.length;j++){const g=Math.max(...[0,2,4].map(k=>Math.max(B[i][k]-B[j][k+1],B[j][k]-B[i][k+1])));if(g<near)near=g;}}
   const b=P.ships.map(c=>c.berth);assert.equal(new Set(b).size,b.length,'one ship to a pad');}
  assert.ok(near>0,`seed ${seed}: ${near}`);assert.ok(n.dock>40&&n.undock>40&&n.left>40,JSON.stringify(n));}
});
test('a pad that somebody else has is left alone',()=>{const P=C.portNew(port,dice(4)),big=P.berths.at(-1).id,u=ships.find(s=>s.key==='munificent');P.held=new Set([big]);assert.equal(C.portArrive(P,u,{moored:true}),null);P.held=new Set();assert.equal(C.portArrive(P,u,{moored:true}).berth,big);});

// ---- the patrol ----
run(`view={cam:{target:[0,0,0],r:900,th:0,ph:1.5,frame:null},eye:()=>[-900,0,0],canvas:{},loadFleet(){},yardOn:()=>false};`);
// (every civil kind the patrol may pick has its model ready, as in the game: the examples made as civil ships fly here too)
const civil=[...new Set(['old','new'].flatMap(e=>J(run(`patrolShips('${e}').map(r=>r.key)`))).map(k=>k.replace(/^civ:/,'')))];
x.given={ships:Object.fromEntries([...ships.map(u=>[u.key,u.p]),...civil.map(k=>[k,prof(k)])]),port,KEY};
function flight(sys,flown='acclamator',geometry=null){
 x.args={sys,flown,geometry};x.dice=dice(11);run('Math.random=dice');/* the same traffic every run */run(`patrolOpt.civ=2;patrolOpt.port='ground';patrolOpt.sys=args.sys;fleet.assets.clear();for(const [k0,p] of Object.entries(given.ships)){const k=fleetExampleData(k0)?k0:'civ:'+k0;fleet.assets.set(k,{key:k,p,geometry:{}});}fleet.assets.set(given.KEY,{key:given.KEY,p:given.port,geometry:{}});
 trial.returnTo='title';trial.sysKey=args.sys;trial.asset={key:args.flown,p:YardFleetData.designs[args.flown].p,design:{},geometry:args.geometry||{bounds:[-376,-90,-230,376,90,230]}};trial.p=trial.asset.p;trial.mode='trial';trial.ground=false;trial.t=0;trial.battle=null;trial.jump=null;trial.land=null;trial.field=null;trial.chart=null;trial.escorts=[];trial.bolts=[];trial.missiles=[];trial.fx=[];trial.V=[0,0,0];trial.w=[0,0,0];const q0=trialInitialPose(trialSys());trial.P=q0.P;trial.R=q0.R;trial.on=true;trial.low=true;patrolReset();`);return run('trial');
}
const steps=(sec,dt=.05)=>{x.args={n:Math.round(sec/dt),dt};run('for(let i=0;i<args.n;i++){trial.t+=args.dt;patrolStep(args.dt,false);}');};
for(const sys of ['tatooine','endor','coruscant'])test(`${sys}: the port stands on the ground ahead, its pads over the highest place under it, ships on them and none of them in the ground`,()=>{
 const T=flight(sys);assert.equal(T.pat.ground,true);assert.equal(T.pat.portKey,KEY);const A=T.pat.portAt,r=run('trialSys().planet.radius'),d=C.len(C.sub(A.O,T.P));assert.ok(d>3000&&d<22000,'near enough to be seen: '+d);const up=C.norm(A.O);assert.ok(C.dot(A.R.slice(3,6),up)>.99999,'upright');
 x.args={A};const under=run(`(()=>{const k=trialSys().planet.kind,A=args.A,s=C.hullShape(given.port);let lo=1/0,hi=-1/0;if(!Gfx.LAND.kinds[k])return [0,0];for(let i=-10;i<=10;i++)for(let j=-10;j<=10;j++){const x=i/10*s.hx,z=j/10*s.hz,h=Gfx.landAt(k,A.u+x*Math.cos(A.a)-z*Math.sin(A.a),A.v+x*Math.sin(A.a)+z*Math.cos(A.a),24);lo=Math.min(lo,h);hi=Math.max(hi,h);}return [lo,hi];})()`);
 const pad=C.len(C.add(A.O,C.mul(up,A.deck)))-r,foot=C.len(A.O)-r-C.hullShape(port).hy;assert.ok(Math.abs(pad-A.h)<1);assert.ok(pad>=under[1]+1,`pads at ${pad}, ground up to ${under[1]}`);assert.ok(foot<=under[0]+2,`foundation down to ${foot}, ground down to ${under[0]}`);
 steps(120);const P=T.pat;assert.ok(P.port.ground);assert.ok(P.moored>=2,'ships on the pads');for(const c of P.civ)assert.ok(C.len(c.pos)-r>A.h-5,'over the ground: '+c.tag);assert.equal(run('patrolDraw()')[0].key,KEY);assert.ok(P.civ.every(c=>!c.warp),'they come out of the sky, not out of hyperspace');
});
test('no enemy comes while one flies low over it; in orbit it does, and after a jump the port is the one in orbit',()=>{
 const T=flight('tatooine');run('trial.pat.encAt=trial.t');steps(30);assert.equal(T.pat.enc,0);assert.ok(T.pat.encAt>T.t,'put off');run('trial.low=false;trial.pat.ground&&(trial.pat.encAt=trial.t+1e6)');steps(5);assert.ok(T.pat.encAt>T.t+9e5,'its own time, once out of the air');
 run('trial.pat.encAt=null;patrolArrive()');assert.equal(T.pat.ground,false);assert.equal(T.pat.portKey,'orbital_spaceport');run('delete patrolOpt.port');const O=flight('kuat');void O;run(`delete patrolOpt.port;patrolReset()`);assert.equal(run('trial.pat.ground'),false);assert.equal(run('patrolPortKey()'),'orbital_spaceport');
});
test('a world without ground keeps the port in orbit, and the setting says so',()=>{
 const gas=run(`Object.keys(SYSTEMS).find(k=>SYSTEMS[k].planet?.kind===3&&!SYSTEMS[k].noBody)`);assert.ok(gas);assert.equal(run(`patrolGroundSys('${gas}')`),false);const T=flight(gas);assert.equal(T.pat.ground,false);x.args={gas};assert.match(run('patrolOpt.sys=args.gas;patrolPortChoice()'),/disabled/);assert.match(run("patrolOpt.sys='tatooine';patrolPortChoice()"),/aria-pressed="true">地上/);
});
test('the flown Acclamator lands on the great pad, stands there with its hull over it, and rises again',()=>{
 x.raw=require('node:zlib').gunzipSync(require('node:fs').readFileSync(path.join(root,'data/examples/acclamator/design.json.gz'))).toString();run('globalThis.d=C.deserialize(JSON.parse(raw))');const g=run('Gfx.fleetGeometry(d,{trial:true})');const T=flight('tatooine','acclamator',g);run(`trial.pat.ships.set('gozanti',patrolShips('new').find(s=>s.key==='gozanti'));trial.pat.civKeys=['gozanti'];`);/* a container ship may stand on the great pad, and then the flown one comes down beside the port */run(`trialRigReset();trial.turrets=[];trial.launchers=[];trial.swSolo={p:{modules:[]},order:{}};trial.systemsUnit=null;`);steps(1);
 run('trialLandCommand()');assert.equal(T.land.phase,'search');x.off=false;for(let i=0;i<20&&T.land?.phase==='search';i++)run('trialLandMove(.05,off)');assert.equal(T.land?.phase,'fly');const big=T.pat.port.berths.at(-1),A=T.pat.portAt;assert.equal(T.land.site.pad,big.id);assert.ok(T.land.site.share>run('trialLandGear().f.share'),'the pad is harder than the ground');
 for(let i=0;i<20*400&&T.land.phase==='fly';i++){run('trialLandMove(.05,off)');if(i%20===0)steps(1,1);}assert.equal(T.land.phase,'stand');assert.ok(T.pat.port.held.has(big.id));assert.ok(!T.pat.port.ships.some(c=>c.berth===big.id));
 const E=A.R,rel=C.sub(T.P,A.O),l=[0,1,2].map(i=>C.dot(rel,E.slice(i*3,i*3+3)));assert.ok(Math.abs(l[0]-big.m.p[0])+376<=big.m.box[0]/2+5&&Math.abs(l[2]-big.m.p[2])<30,'on the middle of the pad: '+l.map(v=>v.toFixed(1)));const low=l[1]-(g.center[1]-T.asset.geometry.rig.gear.low);assert.ok(low-big.m.p[1]>3&&low-big.m.p[1]<9,'its hull over the pad: '+(low-big.m.p[1]));
 run('trialLandCommand()');for(let i=0;i<20*90&&T.land;i++)run('trialLandMove(.05,off)');assert.equal(T.land,null);steps(1);assert.equal(T.pat.port.held.size,0,'the pad is free again');
});
