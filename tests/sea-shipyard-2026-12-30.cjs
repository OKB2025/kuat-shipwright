// 2026-12-30 (user「コレリアは「アソーカ」で出てきたような海上の造船施設を作って」「宇宙港とつながる軌道エレベータも作って」「この形で進める」; docs/sea-shipyard-2026-12-30.md): the harbour of wharves and islands in Corellia's sea, the port among them, the lift to the port in orbit, what
// is solid of them, what a ship is given that lies there, and the parts they are put together from. js/app.js runs whole without a page (tests/helpers/trial-page.cjs).
'use strict';
const path=require('node:path'),fs=require('node:fs'),assert=require('node:assert/strict'),{test}=require('node:test');
const root=path.resolve(process.env.KS_TEST_ROOT||path.join(__dirname,'..')),{x,run}=require('./helpers/trial-page.cjs')(root),C=run('C'),G=run('Gfx'),D=run('YardFleetData'),J=v=>JSON.parse(JSON.stringify(v));
const KEY='sea_shipyard',ORBIT='orbital_spaceport',port=D.designs[KEY]?.p,dice=seed=>()=>{seed=(seed*1664525+1013904223)>>>0;return seed/2**32;};
const prof=k=>{if(D.designs[k])return D.designs[k].p;const c=D.blueprints[k].craft;return {name:c.name,len:c.dims[0],width:c.dims[1],height:c.dims[2],maxSpeed:c.craft.speed,accel:40,turnRate:.2,propulsion:{massKg:c.craft.mass*1000}};};
const ships=['gozanti','chi_dropship','lambda_shuttle','zeta_carryall','sentinel_lander','munificent','rho_shuttle','kappa_shuttle','sheathipede_shuttle'].map(key=>({key,p:prof(key)})),box=c=>{const e=[c.h[0],c.h[1]+c.h[0]*Math.abs(c.f[1]),c.h[2]+c.h[0]*Math.abs(c.f[2])];return [0,1,2].flatMap(j=>[c.pos[j]-e[j],c.pos[j]+e[j]]);};
const H=(()=>{const q=G.harborOf(1);return {key:'test',list:q.list,R:5.5e6,lift:{x:q.lift.at[0],z:q.lift.at[1],foot:q.lift.foot,top:2e5}};})();

test('the place: open water with land behind it, by day and where it is getting dark, the same every time',()=>{
 for(const night of [false,true]){x.args={night};const q=run('seaYardSpot("corellia",args.night)');assert.ok(q);assert.ok(q.dry<.06,'its wharves stand in water: '+q.dry);assert.ok(q.land>.6,'land behind it: '+q.land);assert.equal(run('seaYardSpot("corellia",args.night)'),q);const up=C.dot(q.n,C.norm(run('SYSTEMS.corellia.sun')));assert.ok(night?up<-.05:up>.25,'the sun: '+up);}
 assert.equal(run('seaYardSpot("tatooine")'),null,'no sea, no harbour');assert.equal(run('seaYardSpot("coruscant")'),null);
});
test('the harbour of a seed is always the same, its hulls lie on their slips and its great wharves do not touch',()=>{
 const q=G.harborOf(1);assert.ok(q.list.length>9000&&q.list.length<20000,'bodies: '+q.list.length);assert.equal(G.harborOf(1),q);const other=G.harborOf(2);assert.notDeepEqual(other.list.slice(-50).map(b=>b.p),q.list.slice(-50).map(b=>b.p));
 const wharf=G.harborForm('wharf'),big=q.list.filter(b=>b.s===wharf&&b.m===G.HARBOR_M.stone&&b.h[2]>400).map(b=>[b.p[2]-b.h[2],b.p[2]+b.h[2]]).sort((a,b)=>a[0]-b[0]);assert.equal(big.length,10);for(let i=1;i<big.length;i++)assert.ok(big[i][0]>big[i-1][1]+60,'a channel between them');
 const hulls=q.list.filter(b=>b.s>=G.HARBOR_HULLS);assert.ok(hulls.length>12);for(const h of hulls){assert.ok(q.list.some(b=>b.s===wharf&&Math.abs(b.p[2]-h.p[2])+h.h[0]<=b.h[2]+1&&Math.abs(b.p[0]-h.p[0])+h.h[2]<=b.h[0]+1),'a hull hangs over the edge');}
 for(const b of q.list){assert.ok(b.p.every(Number.isFinite)&&b.h.every(v=>v>=0));assert.ok(b.s<G.HARBOR_HULLS||G.harborMesh(b.s).length>0);}
});
test('what is solid: a line ends where it first meets something, and a hull that is pushed out stands free',()=>{
 const near=(q,t,why)=>{assert.ok(q,why);assert.ok(Math.abs(q.t-t)<.02,why+': '+q.t);};near(G.harborStruck(H,[0,3000,-900],[9400,3000,-900]),(4700-55)/9400,'the lift');assert.equal(G.harborStruck(H,[0,3000,-900],[9400,3000,-900]).lift,true);assert.ok(G.harborStruck(H,[4700,150000,5000],[4700,150100,-5000])?.lift,'the lift, high up');
 assert.equal(G.harborStruck(H,[4700,2.2e5,5000],[4700,2.2e5,-5000]),null,'over its head');assert.equal(G.harborStruck(H,[0,5000,-900],[0,5000,9000]),null);const down=G.harborStruck(H,[6000,900,-900],[6000,-10,-900]);assert.ok(down&&down.n[1]===1,'a wharf from above');
 const S=G.harborSolidOf(H);assert.ok(S.top===2e5&&S.span[0]>-20000&&S.span[1]<26000);const r=dice(5);let hit=0,stuck=0,off=0;for(let i=0;i<6000;i++){let p=[-14000+r()*30000,25+r()*230,-10500+r()*21000],by,n=0;const R=4+r()*30;while((by=G.harborPush(H,p,R))&&n<60){assert.ok(by.every(Number.isFinite)&&Math.hypot(...by)<700);p=p.map((v,k)=>v+by[k]);n++;}if(n)hit++;if(n===60)stuck++;}assert.ok(hit>400);assert.ok(stuck<hit*.06,`${stuck} of ${hit} never came free`);
 for(let i=0;i<120;i++){const a=[-9000+r()*20000,r()*300,-9000+r()*18000],b=[a[0]+(r()-.5)*6000,r()*300,a[2]+(r()-.5)*6000],q=G.harborStruck(H,a,b);let t=null;for(let j=0;j<=4000;j++)if(G.harborPush(H,a.map((v,k)=>v+(b[k]-v)*j/4000),.01)){t=j/4000;break;}if((!!q)!==(t!=null)||q&&Math.abs(q.t-t)>.003)off++;}assert.ok(off<=4,`${off} of 120 lines differ from walking them`);
});
test('the bundled port: a wharf with eight pads, the greatest for an Acclamator, and no engine asked for',()=>{
 assert.ok(port,'bundled');assert.equal(port.cls.port,true);assert.equal(C.exampleFleetHidden(KEY),true);const B=C.portBerths(port);assert.equal(B.length,8);assert.ok(B.every(b=>b.pad));const a=D.designs.acclamator.p,m=B.at(-1).m;assert.ok(a.len<=m.box[0]&&a.width<=m.box[1]&&C.motionMassKg(a)/1000<=m.limitT);
 for(const u of ships)assert.ok(B.some(b=>C.portWay(port,b,u,B)),u.key);
 for(const seed of [1,2]){const rand=dice(seed),P=C.portNew(port,rand,{over:900}),n={};let next=0,near=Infinity;for(let i=0;i<5;i++)C.portArrive(P,ships[Math.floor(rand()*5)],{moored:true});
  for(let t=0;t<1500;t+=.05){if(P.ships.length<9&&t>=next){next=t+3+rand()*6;C.portArrive(P,ships[Math.floor(rand()*ships.length)]);}for(const e of C.portStep(P,.05))n[e.ev]=(n[e.ev]||0)+1;if(Math.round(t*20)%5===0){const B=P.ships.map(box);for(let i=0;i<B.length;i++)for(let j=i+1;j<B.length;j++)near=Math.min(near,Math.max(...[0,2,4].map(k=>Math.max(B[i][k]-B[j][k+1],B[j][k]-B[i][k+1]))));}}
  assert.ok(near>0,`seed ${seed}: ${near}`);assert.ok(n.dock>10&&n.left>10,JSON.stringify(n));}
});

// ---- the flight ----
run(`view={cam:{target:[0,0,0],r:900,th:0,ph:1.5,frame:null},eye:()=>[-900,0,0],canvas:{},loadFleet(){},yardOn:()=>false};`);
const civil=[...new Set(['old','new'].flatMap(e=>J(run(`patrolShips('${e}').map(r=>r.key)`))).map(k=>k.replace(/^civ:/,'')))];
x.given={ships:Object.fromEntries([...ships.map(u=>[u.key,u.p]),...civil.map(k=>[k,prof(k)])]),ports:{[KEY]:port,[ORBIT]:D.designs[ORBIT].p}};
function flight(sys,at,flown='acclamator',geometry=null){
 x.args={sys,flown,geometry,at};x.dice=dice(11);run('Math.random=dice');run(`patrolOpt.civ=2;if(args.at==='orbit')delete patrolOpt.port;else patrolOpt.port=args.at;patrolOpt.sys=args.sys;fleet.assets.clear();for(const [k0,p] of Object.entries(given.ships)){const k=fleetExampleData(k0)?k0:'civ:'+k0;fleet.assets.set(k,{key:k,p,geometry:{}});}for(const [k,p] of Object.entries(given.ports))fleet.assets.set(k,{key:k,p,geometry:{}});
 trial.returnTo='title';trial.sysKey=args.sys;trial.asset={key:args.flown,p:YardFleetData.designs[args.flown].p,design:{},geometry:args.geometry||{bounds:[-376,-90,-230,376,90,230]}};trial.p=trial.asset.p;trial.mode='trial';trial.ground=false;trial.t=0;trial.battle=null;trial.jump=null;trial.land=null;trial.field=null;trial.chart=null;trial.seaPort=null;trial.yardServe=null;trial.pat=null;trial.escorts=[];trial.bolts=[];trial.missiles=[];trial.fx=[];trial.V=[0,0,0];trial.w=[0,0,0];trial.systemsUnit=null;const q0=trialInitialPose(trialSys());trial.P=q0.P;trial.R=q0.R;trial.on=true;trial.low=args.at!=='orbit';patrolReset();`);return run('trial');
}
const steps=(sec,dt=.05)=>{x.args={n:Math.round(sec/dt),dt};run('for(let i=0;i<args.n;i++){trial.t+=args.dt;patrolStep(args.dt,false);seaYardStep(args.dt);seaYardServe(args.dt);}');};
test('a patrol from the sea shipyard: the port lies among the wharves, its pads over the water, ships come down on them',()=>{
 const T=flight('corellia','sea');assert.equal(T.pat.ground&&T.pat.sea,true);assert.equal(T.pat.portKey,KEY);const A=T.pat.portAt,r=run('trialSys().planet.radius'),up=C.norm(A.O);assert.ok(C.dot(A.R.slice(3,6),up)>.99999,'upright');const pad=C.len(C.add(A.O,C.mul(up,A.deck)))-r;assert.ok(pad>40&&pad<60,'its pads over the water: '+pad);
 assert.ok(C.len(C.sub(T.P,A.O))<16000);steps(120);assert.ok(T.pat.moored>=1&&T.pat.port.ships.length>=3);for(const c of T.pat.civ)assert.ok(C.len(c.pos)-r>pad-5);
 // nothing of the harbour stands where the port does: its own pads are free from above
 x.args={A};for(const b of T.pat.port.berths){x.args={A,p:b.m.p};const q=run('trialPortStruck(portOut(args.A,[args.p[0],args.p[1]+900,args.p[2]]),portOut(args.A,[args.p[0],args.p[1]+3,args.p[2]]))');assert.equal(q,null,'over '+b.id);}
});
test('the flown Acclamator lands on the great pad, is supplied there but not mended, and rises again',{timeout:240000},()=>{
 x.raw=require('node:zlib').gunzipSync(fs.readFileSync(path.join(root,'data/examples/acclamator/design.json.gz'))).toString();run('globalThis.d=C.deserialize(JSON.parse(raw))');const g=run('Gfx.fleetGeometry(d,{trial:true})'),T=flight('corellia','sea','acclamator',g);run(`trial.pat.ships.set('gozanti',patrolShips('new').find(s=>s.key==='gozanti'));trial.pat.civKeys=['gozanti'];trialRigReset();trial.turrets=[];trial.launchers=[];`);steps(1);
 const u=run('trialSystemsUnit()');run('trialLandCommand()');x.off=false;for(let i=0;i<20&&T.land?.phase==='search';i++)run('trialLandMove(.05,off)');assert.equal(T.land?.phase,'fly');assert.equal(T.land.site.pad,T.pat.port.berths.at(-1).id);
 for(let i=0;i<20*600&&T.land.phase==='fly';i++){run('trialLandMove(.05,off)');if(i%20===0)steps(1,1);}assert.equal(T.land.phase,'stand');
 u.mods=u.mods.map((m,i)=>i%7===0?0:i%2?.4:m);u.crew*=.5;for(const s of u.sec)s.s*=.5;const worn=u.mods.slice();u.fire=(u.fire||u.sec.map(()=>0)).map((f,i)=>i?f:.4);run('trial.yardServe=null');steps(1,.5);const all=T.yardServe.all;assert.ok(all>1,'what it lacks: '+all+' t');assert.match(run('seaYardServeText()'),/補給 \d+%/);steps(Math.ceil(all/run('seaYardRate()'))+5,.5);assert.equal(T.yardServe.done,true);assert.equal(run('seaYardServeText()'),'');
 /* 2026-12-30 user「せいぜい数日で応急処置ができるくらいが関の山では？」: no yard mends in the hours of a battle */assert.deepEqual(u.mods.map((m,i)=>m>worn[i]?u.p.modules[i].k+' '+worn[i]+' to '+m:'').filter(Boolean).slice(0,9).join(),'','nothing broken is mended');assert.ok(u.fire.every(f=>!(f>0)),'its fires are out');assert.ok(u.crew>=(u.p.crewMax??u.p.crewNeed)*.999);assert.ok(u.sec.every(s=>s.s<s.max*.6));
 run('trialLandCommand()');for(let i=0;i<20*90&&T.land;i++)run('trialLandMove(.05,off)');assert.equal(T.land,null);
});
test('nothing is handed over while the ship moves on, or with an enemy at hand',()=>{
 const T=flight('corellia','sea','cr90',{bounds:[-75,-20,-25,75,20,25]});steps(2);const u=run('trialSystemsUnit()'),A=T.pat.portAt;run('trial.P=tv.add(trial.pat.portAt.O,trialCol(trial.pat.portAt.R,1),trial.pat.port.s.hy+400)');u.crew*=.5;T.V=[90,0,0];steps(1);assert.equal(T.yardServe,null);T.V=[0,0,0];steps(1);assert.ok(T.yardServe);
 x.foe={team:1,dead:false,pos:[0,0,0]};run(`trial.battle={b:{units:[foe]},me:trial.systemsUnit,O:trial.P,E:[1,0,0,0,1,0,0,0,1],acc:0}`);run('seaYardServe(.1)');assert.equal(T.yardServe,null,'an enemy at hand');run('trial.battle=null');void A;
});
test('a round ends at a wharf',()=>{
 flight('corellia','sea','cr90',{bounds:[-75,-20,-25,75,20,25]});const at=p=>{x.args={p};return run('seaYardPlace(seaYardFrame(),args.p)');};
 run('trial.warn=""');x.args={b:{prev:at([6000,300,-900]),pos:at([6000,20,-900]),life:1}};run('trialPortCut(args.b)');assert.equal(x.args.b.gnd,true);
});
test('the starts of a trial: by day and by night, on every world with a harbour and no other',()=>{
 run(`trial.returnTo=null;trial.pat=null;trial.battlePlan=null;trial.jump=null;trial.sysKey='corellia'`);const ks=()=>J(run('trialStarts().filter(x=>x.sea&&!x.lift).map(x=>x.k)'));assert.deepEqual(ks(),['sea','seaNight']);run(`trial.sysKey='tatooine'`);assert.deepEqual(ks(),[]);
 const wet=J(run('Object.keys(SYSTEMS).filter(k=>seaYardSpot(k))'));assert.ok(wet.length>=20,'worlds with room for one: '+wet.length);for(const k of ['corellia','chandrila','naboo'].filter(k=>run('SYSTEMS')[k]))assert.ok(wet.includes(k),k);
 run(`trial.sysKey='corellia';trial.start='sea'`);const r=run('trialSys().planet.radius');assert.ok(C.len(run('trialInitialPose(trialSys())').P)-r<5000);
});
test('what the wharves are put together from stands in the list of parts: closed meshes of any size',()=>{
 const V=([a,b,c])=>(a[0]*(b[1]*c[2]-b[2]*c[1])-a[1]*(b[0]*c[2]-b[2]*c[0])+a[2]*(b[0]*c[1]-b[1]*c[0]))/6;for(const id of ['quayCrane','portalCrane','wharf','dockWall','dockRoof','sphereTank','driveCore','chimney']){const p=C.listPresetPart(id);assert.ok(p?.mesh,id);assert.equal(p.form,'mesh');const edge=new Map();let v=0;for(const f of p.mesh.f){for(let k=0;k<f.length;k++){const e=f[k]+'>'+f[(k+1)%f.length];assert.ok(!edge.has(e),id+': an edge twice');edge.set(e,1);}for(let k=1;k+1<f.length;k++)v+=V([f[0],f[k],f[k+1]].map(i=>p.mesh.v[i]));}
  for(const e of edge.keys())assert.ok(edge.has(e.split('>').reverse().join('>')),id+': open');assert.ok(v>.01&&v<=1,id+': its faces look out');assert.ok(p.mesh.v.flat().every(q=>Math.abs(q)<=.5001));
  const s=C.newShip({...C.HULLS.block,L:300,W:100,H:40},'試し','station');C.ensurePrimaryHull(s,{newDesign:true});s.parts.push({id:s.nextId++,c:[0,200,0],taper:0,yaw:0,...J(p)});const back=C.deserialize(J(C.serialize(s))).parts.at(-1);assert.equal(back.form,'mesh');assert.deepEqual(back.s,J(p.s));}
});
test('every new word has its English',()=>{
 const src=fs.readFileSync(path.join(root,'js/lang-en.js'),'utf8');for(const w of ['海上造船所','海上造船所（夜）','前方に海上造船所','補給が終わりました',...['quayCrane','portalCrane','wharf','dockWall','dockRoof','sphereTank','driveCore','chimney'].flatMap(id=>{const q=run('C').LIST_PRESETS.find(q=>q.id===id);return [q.name,q.sub];})])assert.ok(src.includes(`"${w}":`),w);
});
