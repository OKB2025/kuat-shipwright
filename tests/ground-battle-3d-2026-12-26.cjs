// 2026-12-26 (user「抽象的な地上作戦を実際の地上での動きに繋げて、AT-ATとAT-STを使い、兵員は軽く描写」「艦隊戦から地上戦まで繋げれるようにして」; docs/ground-battle-3d-2026-12-26.md): the ground battle's scene (js/app.js, gs…) without a page:
// where it is fought, what the figures do, a design's own legs, the landing craft's way down, and the way from the fleet battle to the ground and back.
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),{smallWalker,settled}=require('./helpers/small-walker.cjs'),trialOf=require('./helpers/walker-trial.cjs');
const root=path.resolve(process.env.KS_TEST_ROOT||path.join(__dirname,'..')),flight=trialOf(root),{C,G,run,x,trial,view}=flight,app=fs.readFileSync(path.join(root,'js/app.js'),'utf8'),plain=v=>JSON.parse(JSON.stringify(v));
const cut=(a,b)=>{const i=app.indexOf(a),j=app.indexOf(b,i+a.length);assert.ok(i>=0&&j>i,a);return app.slice(i,j)+'\n';};
// The page around the scene: what draws and sounds only keeps count.
run(`var R=Rts,GD=Ground,gdUnitVisible=()=>true,fxCount={},voy={w:null},GV={sel:new Set(),speed:1,paused:false},innerWidth=1200,innerHeight=800,renderHealth={lost:false},renderRetryTimer=0;for(const [k,v] of Object.entries({DEATH:{most:10},VOY_BOLT:{empire:[1,2,3],rebel:[3,2,1],cis:[2,2,2],republic:[1,1,1],neutral:[0,0,0]},wreckForget(){},deathStep(){}}))globalThis[k]??=v;
 for(const n of ['fxGreat','fxBlast','fxHit','fxLight','fxPuff'])globalThis[n]=()=>{fxCount[n]=(fxCount[n]||0)+1;};`);
run(cut('// The ground battle in 3D (2026-12-26','// v26 PLAN-007 ground combat').replace(/\/\/ =+\s*$/,''));
Object.assign(view,{gl:{},drawLand(){},land:null,setFigures(l){x.figures=l;},dropWorld(){},setPuffs(){},setShocks(){},renderScale:.8,fleetCache:new Map(),pruneFleet(){}});view.canvas.getBoundingClientRect=()=>({left:0,top:0,width:900,height:600});view.cam={target:[1,2,3],th:.4,ph:1.2,r:500,fov:.7};
Object.assign(run('SYSTEMS'),{endor:{key:'endor',planet:{kind:8,radius:flight.RADIUS},sun:[.8,.4,.4],floor:0}});
const battle=(kind,o={})=>{x.o=o;x.kind=kind;return run(`(()=>{const land=gsLand(kind,o.seed||24);return GD.createBattle({seed:o.seed||24,planet:{kind,name:'試験'},...(o.land&&land?{land}:{}),sides:[{faction:'empire',ai:false,role:'attack',forces:[{kind:'veh',key:'atst',n:2},{kind:'inf',name:'歩兵中隊',troops:144}],air:{sorties:0},lift:o.lift||null},{faction:'rebel',ai:true,role:'defend',forces:GD.garrison('rebel',2)}]});})()`);};
const near=(a,b,e,t)=>assert.ok(Math.abs(a-b)<=e,`${t||''}: ${a} ≠ ${b}`);

test('every world with a ground has fields that are dry and can be walked over; a gas giant has none and the city its level deck',()=>{
 assert.equal(run('gsLand(3,5)'),null);assert.deepEqual(plain(run('gsLand(0,5).at(700,900)')),[0,null]);
 for(const k of [1,2,4,5,6,7,8,9]){const n=run(`GS_SITES[${k}].length`);assert.ok(n>=4,'fields on '+k);
  for(let s=0;s<n;s++){x.k=k;x.s=s;const q=plain(run('(()=>{const g=gsLand(k,s);let wet=0,steep=0,n=0;for(let a=100;a<3000;a+=200)for(let b=100;b<2000;b+=200){const p=g.at(a,b),e=g.at(a+16,b)[0]-p[0],f=g.at(a,b+16)[0]-p[0];n++;if(p[1]!=null)wet++;if(Math.hypot(e,f)/16>Math.tan(.42))steep++;}return [wet/n,steep/n];})()'));assert.ok(q[0]<.03,`${k}/${s}: ${q[0]} under water`);assert.ok(q[1]<.12,`${k}/${s}: ${q[1]} too steep`);}
  // On the corners of its grid the ground is the land's own, and it is the same every time.
  const uv=plain(run(`gsLand(${k},1).site.uv`)),X=Math.ceil(uv[0]/16)*16,Z=Math.ceil(uv[1]/16)*16;near(run(`gsLand(${k},1).at(${X-uv[0]+1500},${Z-uv[1]+1000})[0]`),G.landAt(k,X,Z,16*.8),1e-6,'land '+k);}
});
test('a place of the map and its place in the world are one and the same',()=>{x.b=battle(8);run('gsOpen(b)');for(const [a,b,h] of [[0,0,0],[2999,1999,40],[1500,1000,12]]){const p=plain(run(`gsMap(gsAt(${a},${b},${h}))`));near(p[0],a,.01);near(p[1],b,.01);near(C.len(run(`gsAt(${a},${b},${h})`)),flight.RADIUS+h,1e-3);}run('gsClose()');});
test('the scene gives back what it borrowed: the camera, the trial and the system',()=>{
 trial.bolts=['mine'];trial.puffs=['puff'];trial.sysKey='coruscant';trial.walk=null;const was={cam:plain(view.cam),off:plain(view.off),scale:view.renderScale,sys:plain(Object.keys(run('SYSTEMS')))};x.b=battle(8);assert.equal(run('gsOpen(b)'),true);assert.equal(run('gsOn()'),true);assert.equal(trial.on,false,'nobody flies in it');assert.notDeepEqual(plain(view.cam),was.cam);assert.deepEqual(plain(trial.bolts),[]);
 run('gsClose()');assert.equal(run('gsOn()'),false);assert.deepEqual(plain(view.cam),was.cam);assert.deepEqual(plain(view.off),was.off);assert.equal(view.renderScale,was.scale);assert.deepEqual(plain(trial.bolts),['mine']);assert.deepEqual(plain(trial.puffs),['puff']);assert.equal(trial.sysKey,'coruscant');assert.deepEqual(plain(Object.keys(run('SYSTEMS'))),was.sys);trial.bolts=[];trial.puffs=[];
 x.b=battle(3);assert.equal(run('gsOpen(b)'),false,'no ground, no scene');assert.equal(run('gsOn()'),false);
});
test('the figures follow each unit’s strength: they stand by it, and as many fall as it loses',()=>{
 const b=x.b=battle(8);run('GD.start(b);gsOpen(b);gsCount()');const inf=b.units.find(u=>u.side===0&&u.kind==='inf'),veh=b.units.find(u=>u.side===0&&u.kind==='veh'),g=run('gs').figs.get(inf.id),v=run('gs').figs.get(veh.id);assert.ok(inf.landed&&veh.landed);
 assert.ok(g.list.length>=inf.n/12&&g.list.length<=inf.n/3,'a figure for a few men: '+g.list.length);assert.equal(v.list.length,veh.n);for(const f of [...g.list,...v.list]){assert.ok(Math.hypot(f.x-f.g.at[0],f.y-f.g.at[1])<60);}
 const n=g.list.length;inf.n=Math.floor(inf.n/2);veh.n-=1;run('gsCount()');assert.ok(Math.abs(g.list.length-n/2)<=1);assert.equal(v.list.length,veh.n);const dead=run('gs.dead');assert.equal(dead.length,n-g.list.length+1);
 trial.t=(trial.t||0)+2;run('gsMove(.1)');assert.ok(dead.filter(f=>!f.wreck).every(f=>f.fall===1),'the fallen lie');trial.t+=300;run('gsMove(.1)');assert.equal(run('gs.dead').length,0,'and are gone in time');run('gsClose()');
});
test('light figures run after their unit without jumping, and the picture holds as many as there are',()=>{
 const b=x.b=battle(8);run('GD.start(b);gsOpen(b);gsCount()');const inf=b.units.find(u=>u.side===0&&u.kind==='inf'),g=run('gs').figs.get(inf.id),a=[...inf.pos];inf.pos=[a[0]+60,a[1]-40];let most=0,was=g.list.map(f=>[f.x,f.y]);
 for(let i=0;i<600;i++){run('gsMove(.1)');g.list.forEach((f,j)=>{most=Math.max(most,Math.hypot(f.x-was[j][0],f.y-was[j][1])/.1);was[j]=[f.x,f.y];});}
 assert.ok(most>1&&most<9,'metres a second at most: '+most);const m=g.list.reduce((s,f)=>[s[0]+f.x/g.list.length,s[1]+f.y/g.list.length],[0,0]);assert.ok(Math.hypot(m[0]-inf.pos[0],m[1]-inf.pos[1])<12,'they have come up with it');
 trial.asset=null;run('gsCamera(.02);gs.dt=0;gsFigures()');const men=x.figures.filter(q=>['trooper','droid'].includes(q.m)).reduce((n,q)=>n+q.n,0);assert.ok(men>=g.list.length);assert.ok(x.figures.some(q=>q.m==='tree'&&q.n>20),'woods where the map has them');assert.equal(x.figures.find(q=>q.m==='mast').n,3);for(const q of x.figures)for(let i=0;i<q.n*G.FIGURE_STRIDE;i++)assert.ok(Number.isFinite(q.d[i]),q.m);run('gsClose()');
});
test('a vehicle that stands for a design walks on that design’s own legs, each foot on the ground, and the trial’s own walk is left alone',()=>{
 const s=settled(C,smallWalker(C).s),geo=G.fleetGeometry(s);x.asset={key:'gs:small',geometry:geo,p:null};const b=x.b=battle(8);run('GD.start(b);gsOpen(b);gsCount();trial.walk="mine"');const u=b.units.find(q=>q.side===0&&q.kind==='veh');u.prof={...u.prof,ref:'small',dims:[8,5,6]};run('gs').assets.set('small',x.asset);
 run('gsCamera(.02);gsNearest()');const g=run('gs').figs.get(u.id),f=g.list[0];assert.ok(f.walk?.w,'on its own legs');const a=[f.x,f.y];u.pos=[u.pos[0],u.pos[1]-60];let far=0;
 for(let i=0;i<400;i++){run('gsMove(.1)');far=Math.max(far,Math.hypot(f.x-a[0],f.y-a[1]));}
 assert.ok(far>20,'it has gone '+far+' m');assert.ok(Math.hypot(f.x-u.pos[0],f.y-u.pos[1])<40,'and is where its unit is');x.f=f;const h=C.len(f.walk.G)-flight.RADIUS-run('gsGround(f.x,f.y)');assert.ok(Math.abs(h)<2,'its body stays over the level the feet reach: '+h);assert.ok(f.P.every(Number.isFinite)&&f.R.every(Number.isFinite));assert.equal(trial.walk,'mine');trial.walk=null;run('gsClose()');
});
test('a landing craft comes down, puts its ramp out, and those it brings walk down the ramp',()=>{
 const b=x.b=battle(8);run('GD.start(b);gsOpen(b)');const u=b.units.find(q=>q.side===0&&q.kind==='inf'),l={id:'l1',side:0,key:'x',ref:null,dims:[43,20,28],at:[1500,1700],heading:-Math.PI/2,t0:b.time+1,t1:b.time+40,t2:b.time+48,t3:b.time+80,t4:b.time+110,lost:null,cargo:[{u:u.id,m:u.n}],ramp:{high:6,sill:21,foot:40,hold:5,wide:14}};b.landers=[l];const gs=run('gs'),at=t=>{gs.time=t;run('gsLanders(.1)');const L=gs.landers.get('l1');return L&&{h:C.len(L.P)-flight.RADIUS-run('gsGround(1500,1700)'),ramp:L.ramp,L};};
 const hs=[1,10,20,30,39].map(t=>at(l.t0-1+t).h);assert.ok(hs[0]>1500,'high at first: '+hs);for(let i=1;i<hs.length;i++)assert.ok(hs[i]<hs[i-1],'down and down: '+hs);const on=at(l.t1);near(on.h,14,.01,'on its legs');assert.equal(on.ramp,0);assert.equal(at(l.t2).ramp,1);
 u.landed=true;u.pos=[1500,1600];gs.figs.delete(u.id);gs.time=l.t2+1;run('gsCount()');const g=gs.figs.get(u.id),f=g.list[0];assert.ok(f.from,'out of its hold');assert.ok(Math.abs(f.y-1700)<25);x.L=at(l.t2+1).L;const deck=run('gsRampAt(L,1500,1700)'),sill=run(`gsRampAt(L,1500,${1700-21})`),mid=run('gsRampAt(L,1500,1700-30)'),foot=run('gsRampAt(L,1500,1700-39.9)');near(deck,sill,1e-9);assert.ok(sill>mid&&mid>foot);near(foot,run('gsGround(1500,1660)'),.3,'the foot of the ramp is on the ground');
 for(let i=0;i<400&&f.from;i++)run('gsMove(.1)');assert.equal(f.from,null,'down the ramp');run('gsClose()');
});
test('a shot of the battle flies from the one who fired to where it hit, once',()=>{
 const b=x.b=battle(8);run('GD.start(b);gsOpen(b);gsCount();fxCount.fxHit=0');const own=b.units.find(q=>q.side===0&&q.kind==='veh'),foe=b.units.find(q=>q.side===1&&q.landed!==false);foe.landed=true;run('gsCount()');b.fx=[{k:'g',a:[...own.pos],z:[...foe.pos],t:b.time,side:0,u:own.id,v:foe.id,w:0,hit:true,n:1}];for(let i=0;i<100&&!trial.bolts.length;i++)run('gsFire(.01)');assert.equal(trial.bolts.length,1);const q=trial.bolts[0],p=plain(run('gsMap(trial.bolts[0].pos)'));assert.ok(Math.hypot(p[0]-own.pos[0],p[1]-own.pos[1])<60);x.to=q.to;const z=plain(run('gsMap(to)'));assert.ok(Math.hypot(z[0]-foe.pos[0],z[1]-foe.pos[1])<60);
 for(let i=0;i<200;i++)run('gsFire(.05)');assert.equal(trial.bolts.length,0);assert.equal(run('fxCount.fxHit'),1,'it was fired once and burst once');run('gsClose()');
});
// 2026-12-26 user「艦砲射撃と航空機の援護で上陸を始める形に」
test('a shot of a ship overhead comes out of the sky by the battle’s clock and bursts where the battle says, once',()=>{
 const b=x.b=battle(8);run('GD.start(b);gsOpen(b);gsCount();fxCount.fxBlast=0');x.sh={side:0,ship:'s',dir:1,at:[1400,700],t0:b.time,t:b.time+6};b.shells=[x.sh];run('gs.time=sh.t0;gsShells();gsShells()');assert.equal(trial.bolts.length,1);
 const high=()=>C.len(trial.bolts[0].pos)-flight.RADIUS;const top=high();assert.ok(top>.85*run('GD.SUPPORT.altM'),'from where the ship stands');run('gs.time=(sh.t0+sh.t)/2');assert.equal(run('gsShell(trial.bolts[0])'),true);const mid=high();assert.ok(Math.abs(mid/top-.5)<.04,'half way after half the time: '+mid);
 const to=plain(run('gsMap(trial.bolts[0].to)'));near(to[0],1400,1);near(to[1],700,1);run('gs.time=sh.t+.1');assert.equal(run('gsShell(trial.bolts[0])'),false);assert.equal(run('fxCount.fxBlast'),1);trial.bolts=[];b.shells=[];run('gsShells()');assert.equal(trial.bolts.length,0);run('gsClose()');
});
test('until the craft come the view looks at what the ships fire at, one place after the other, and leaves it to a hand that moves it',()=>{
 const b=x.b=battle(8);run('GD.start(b)');b.support={side:0,ships:[{id:'s',name:'S',guns:1,sigma:140,fall:19}],busy:0,strike:0,cover:0,craft:{}};b.sides[0].hold=b.time+180;const rebel=b.units.find(u=>u.side===1),fort=(id,pos)=>({...rebel,id,kind:'fort',key:'fort',n:1,n0:1,pending:0,landed:true,pos});b.units.push(fort('f1',[700,500]),fort('f2',[2300,600]));
 run('gsOpen(b)');const T0=b.time,shot=(at,t)=>({side:0,ship:'s',dir:1,at,t0:T0,t:T0+t}),look=(t,s=4)=>{x.t=T0+t;x.s=s;run('gs.time=t;for(let i=0;i<s*30;i++)gsCamera(1/30)');return plain(run('gs.focus'));},by=(q,p,t)=>assert.ok(Math.hypot(q[0]-p[0],q[1]-p[1])<12,`${t}: ${q}`),still=look(0);
 b.shells=[shot([2250,650],10),shot([2400,500],11),shot([720,520],12)];by(look(1),[2300,600],'where most of the shots go');assert.ok(view.cam.r<560&&view.cam.ph>1.38,'low enough to see them fall');b.shells=[shot([700,480],40),shot([690,520],40),shot([2300,640],40)];by(look(14),[2300,600],'it stays there while it is fired at');
 b.units.find(u=>u.id==='f2').n=0;by(look(16),[2300,600],'the smoke has not gone yet');by(look(20),[700,500],'the next one');b.units.find(u=>u.id==='f1').n=0;b.shells=[];b.sides[0].hold=b.time;look(40);assert.equal(run('gs.prey'),null,'the craft are next');
 b.sides[0].hold=b.time+180;b.units.find(u=>u.id==='f1').n=1;b.shells=[shot([700,500],90)];run('gs.touched=1;gs.focus=[1500,1500]');by(look(50),[1500,1500],'a hand has it');run('gsClose()');assert.notDeepEqual(still,[700,500]);
});
test('the aircraft of the support fly low over the place at the time of their attack, and are gone again',()=>{
 const b=x.b=battle(8);run('GD.start(b);gsOpen(b);gsCount()');b.support={side:0,ships:[],busy:0,strike:12,cover:12,craft:{strike:null,cover:null}};b.airs=[{side:0,at:[1500,900],t:b.time+8}];run('gs.time=b.time;gsBombers()');assert.equal(run('gs.flights.length'),0,'not yet');run('gs.time=b.time+2;gsBombers();gsBombers()');assert.equal(run('gs.flights.length'),1);
 const over=()=>{run('gs.figs2=[];');const was=run('gsPut');x.seen=[];run('gsPut=(k,p)=>{if(k==="speeder")seen.push(gsMap(p));}');run('gsFlights()');x.was=was;run('gsPut=was');return plain(x.seen);};
 run('gs.time=b.airs[0].t');const at=over();assert.equal(at.length,3);assert.ok(at.some(p=>Math.hypot(p[0]-1500,p[1]-900)<20),JSON.stringify(at));run('gs.time=b.airs[0].t-5');const before=over();assert.ok(before.every(p=>Math.hypot(p[0]-1500,p[1]-900)>800&&Math.hypot(p[0]-1500,p[1]-900)<1300));run('gs.time=b.airs[0].t+20');assert.equal(over().length,0);assert.equal(run('gs.flights.length'),0);run('gsClose()');
});
