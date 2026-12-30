'use strict';
/* 2026-12-28 (user「兵士のリモデル。ジェダイは剣を振るモーションもつけて」; docs/infantry-remodel-2026-12-28.md): which company wears which of the remodelled soldiers, and the Jedi's cuts: the poses, when the figure strikes, who falls, and that the battle's reckoning is the same with them. */
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),trialOf=require('./helpers/walker-trial.cjs');
const root=path.resolve(process.env.KS_TEST_ROOT||path.join(__dirname,'..')),flight=trialOf(root),{C,G,run,x,trial,view}=flight,app=fs.readFileSync(path.join(root,'js/app.js'),'utf8');
const cut=(a,b)=>{const i=app.indexOf(a),j=app.indexOf(b,i+a.length);assert.ok(i>=0&&j>i,a);return app.slice(i,j)+'\n';};
run(`var R=Rts,GD=Ground,gdUnitVisible=()=>true,fxCount={},voy={w:null},GV={sel:new Set(),speed:1,paused:false},innerWidth=1200,innerHeight=800,renderHealth={lost:false},renderRetryTimer=0;for(const [k,v] of Object.entries({DEATH:{most:10},VOY_BOLT:{empire:[1,2,3],rebel:[3,2,1],cis:[2,2,2],republic:[1,1,1],neutral:[0,0,0]},wreckForget(){},deathStep(){}}))globalThis[k]??=v;
 for(const n of ['fxGreat','fxBlast','fxHit','fxLight','fxPuff'])globalThis[n]=()=>{fxCount[n]=(fxCount[n]||0)+1;};`);
run(cut('// The ground battle in 3D (2026-12-26','// v26 PLAN-007 ground combat').replace(/\/\/ =+\s*$/,''));
Object.assign(view,{gl:{},drawLand(){},land:null,setFigures(l){x.figures=l;},dropWorld(){},setPuffs(){},setShocks(){},renderScale:.8,fleetCache:new Map(),pruneFleet(){}});view.canvas.getBoundingClientRect=()=>({left:0,top:0,width:900,height:600});view.cam={target:[1,2,3],th:.4,ph:1.2,r:500,fov:.7};
Object.assign(run('SYSTEMS'),{endor:{key:'endor',planet:{kind:8,radius:flight.RADIUS},sun:[.8,.4,.4],floor:0}});
const T=G.soldierPoses(),N=G.FIGURE_STRIDE,near=(a,b,e,m='')=>assert.ok(Math.abs(a-b)<=e,`${m}: ${a} vs ${b}`),dist=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1],a[2]-b[2]);
const bone=(row,b,p,w=1)=>[0,1,2].map(r=>{const o=(row*T.W+b*3+r)*4;return T.data[o]*p[0]+T.data[o+1]*p[1]+T.data[o+2]*p[2]+w*T.data[o+3];}),CUTS=['cutA','cutB','cutC'];
const soldiers=on=>{if(on){view.canSoldiers=()=>true;view.matrices=()=>({VP:[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,1e6]});view.canvas.height=600;view.setSoldiers=l=>{x.soldiers=l;};}else{delete view.canSoldiers;delete view.setSoldiers;delete view.matrices;delete view.canvas.height;}x.soldiers=null;};
// The Jedi and some droids d m off, on level terms; what each side may shoot is up to the test.
const field=(d,o={})=>{Object.assign(x,{d,o});return run(`(()=>{const b=GD.createBattle({seed:o.seed||7,planet:{kind:8,name:'試験'},land:{...gsLand(8,24),free:false},sides:[{faction:'republic',ai:false,role:'attack',forces:[{kind:'inf',men:'jedi',troops:1,name:'j'}],air:{sorties:0},lift:null},{faction:'cis',ai:false,role:'defend',forces:Array.from({length:o.many||1},(_,i)=>({kind:'inf',men:'b1',droid:true,troops:o.men||36,name:'e'+i})),air:{sorties:0},lift:null}]});GD.start(b);b.units.forEach((u,i)=>{u.pos=[1500+(i>1?(i%2?1:-1)*40*Math.floor(i/2):0),u.side?1300-d:1300];u.heading=u.side?Math.PI/2:-Math.PI/2;u.landed=true;u.order={type:'hold'};});return b;})()`);};
const go=(b,n,dt,each=()=>{},quiet=false)=>{x.b=b;x.dt=dt;for(let i=0;i<n;i++){if(quiet)run('b.units.forEach(u=>{if(u.cd)u.cd=u.cd.map(()=>1e9);})');run('GD.step(b,dt);trial.t+=dt;gs.time=b.time+(b.acc||0);gs.dt=gs.lapse=dt;gsCount();gsMove(dt);gsFire(dt);trial.asset=null;gsCamera(dt);gsFigures()');each(run('gs'),i);}};
const jediOf=gs=>[...gs.figs.values()].find(g=>g.army==='jedi');

test('a company wears what the battle calls it: b1 no heavy droids, b2 nothing else, others mixed; the commandos have a colour of their own',()=>{
 const kinds=(army,men)=>{x.a={army,u:{men}};return new Set(run('Array.from({length:112},(_,i)=>{const f={jx:0,jy:0};gsEnlist(a,f,i);return f.man;})'));};
 assert.deepEqual([...kinds('droid','b2')],['droidHeavy']);const b1=kinds('droid','b1');assert.ok(b1.has('droid')&&b1.has('droidLead')&&!b1.has('droidHeavy'));assert.ok(kinds('droid').has('droidHeavy'));for(const a of ['shock','line','ranger','partisan'])assert.deepEqual([...kinds(a)].sort(),[a,a+'Gun',a+'Lead'].sort());
 for(const a of ['shock','line','ranger','partisan','droid','jedi'])for(const m of [undefined,'b1','b2','commando'])for(const k of kinds(a,m))assert.ok(G.SOLDIERS[k],k);
 soldiers(true);const own=men=>{x.men=men;run(`b=GD.createBattle({seed:3,planet:{kind:8,name:'t'},land:{...gsLand(8,24),free:false},sides:[{faction:'republic',ai:false,role:'attack',forces:[{kind:'inf',troops:12,name:'r',...(men?{men}:{})}],air:{sorties:0},lift:null},{faction:'cis',ai:false,role:'defend',forces:[{kind:'inf',troops:4,name:'e',droid:true}],air:{sorties:0},lift:null}]});GD.start(b);gsOpen(b);gsCount();gs.dt=.1;gsMove(.1);trial.asset=null;gsCamera(.1);gsFigures()`);const l=x.soldiers.find(q=>/^ranger/.test(q.m)),c=[...l.d.slice(12,15)];run('gsClose()');return c.map(v=>+v.toFixed(2));};
 assert.notDeepEqual(own('commando'),own('ranger'));soldiers(false);
});
test('three cuts, each from where the one before ends, out of the guard and into it again; the blade goes a long way fast and the hands stay on the hilt',()=>{
 const tip=r=>bone(r,13,[1.27,1.19,0]),at=k=>T.at[k],end=k=>at(k).row+at(k).n;for(const k of ['guard',...CUTS])assert.ok(at(k),k);assert.ok(T.rows<=T.H);
 for(const [a,b] of [['cutA','cutB'],['cutB','cutC']])for(const p of [[1.27,13],[0,0],[0,2]])assert.ok(dist(bone(end(a),p[1],[p[0],1.2,0]),bone(at(b).row,p[1],[p[0],1.2,0]))<.02,`${a} to ${b}`);assert.ok(dist(tip(at('cutA').row),tip(at('guard').row))<.03);assert.ok(dist(tip(end('cutC')),tip(at('guard').row))<.03);
 for(const k of CUTS){const q=at(k);let way=0,front=-9,low=9;for(let i=0;i<q.n;i++){way+=dist(tip(q.row+i),tip(q.row+i+1));assert.ok(dist(tip(q.row+i),tip(q.row+i+1))<1,`${k} ${i}: no leap between two poses`);}for(let i=0;i<=q.n;i++){const p=tip(q.row+i);front=Math.max(front,p[0]);low=Math.min(low,p[1]);const grip=bone(q.row+i,13,[0,1.17,.012]),fist=bone(q.row+i,4,[0,.84,.205]);assert.ok(dist(grip,fist)<.06,`${k} ${i}: the right hand is ${dist(grip,fist).toFixed(3)} m off the hilt`);for(const [f,z] of [[9,.105],[12,-.105]])assert.ok(Math.abs(bone(q.row+i,f,[0,.09,z])[1]-bone(at('guard').row,f,[0,.09,z])[1])<.12,'the feet stay down');}
  assert.ok(way>2.5,`${k}: the tip goes ${way.toFixed(1)} m`);assert.ok(front>1.3,`${k} reaches ${front.toFixed(2)} m before him`);assert.ok(low>0,`${k}: not into the ground`);}
 let was=-1;for(let t=0;t<=1.0001;t+=.01){const a=G.bladeWay(t);assert.ok(a>=was&&a>=0&&a<=1.0001);was=a;}near(G.bladeWay(0),0,1e-9);near(G.bladeWay(1),1,1e-9);assert.ok(G.bladeWay(.66)-G.bladeWay(.46)>.49,'half the way in a fifth of the time');
});
test('the Jedi closes with the nearest of the men it is among and cuts; the one who falls is the one at the blade',()=>{
 soldiers(true);const b=field(24,{men:60});x.b=b;run('gsOpen(b);gsCount()');const seen=new Set(),falls=[];let dead=0;
 go(b,400,.05,gs=>{const g=jediOf(gs),f=g.list[0];seen.add(f.clipTop);if(f.clipTop!==f.clip)seen.add('on the move');const d=gs.dead;for(const q of d.slice(dead))if(CUTS.includes(f.clipTop))falls.push(Math.hypot(q.x-f.x,q.y-f.y));dead=d.length;assert.ok(Math.hypot(f.x-g.at[0],f.y-g.at[1])<38);},true);
 for(const k of [...CUTS,'guard','run','on the move'])assert.ok(seen.has(k),`${k} was seen: ${[...seen]}`);assert.ok(![...seen].some(k=>/[sS]hoot|aim/.test(k)),'a blade is not aimed');assert.ok(falls.length>=2,falls.length+' fell while it cut');assert.ok(falls.every(d=>d<3.5),falls.map(d=>d.toFixed(1)).join());
 const f=jediOf(run('gs')).list[0],q=run('gs').dead;assert.ok(q.every(m=>m.die));assert.ok(f.cut||f.clip);run('gsClose()');soldiers(false);
});
test('beside a vehicle whose leg is being cut the Jedi strikes at it; where nobody is within reach the blade is still',()=>{
 soldiers(true);const b=run(`(()=>{const b=GD.createBattle({seed:7,planet:{kind:8,name:'t'},land:{...gsLand(8,24),free:false},sides:[{faction:'republic',ai:false,role:'attack',forces:[{kind:'inf',men:'jedi',troops:1,name:'j'}],air:{sorties:0},lift:null},{faction:'empire',ai:false,role:'defend',forces:[{kind:'veh',key:'atst',n:1,name:'w'}],air:{sorties:0},lift:null}]});GD.start(b);const [j,w]=b.units;j.pos=[1500,1300];w.pos=[1500,1282];for(const q of w.line||[]){q.x=1500;q.y=1282;q.h=0;}for(const u of [j,w]){u.landed=true;u.order={type:'hold'};}return b;})()`);x.b=b;run('gsOpen(b);gsCount()');go(b,45,.05,()=>{},true);run('gsSettle()');
 const n={cut:0,all:0};go(b,250,.05,(gs,i)=>{if(i<150)return;const g=jediOf(gs),f=g.list[0];n.all++;if(CUTS.includes(f.clipTop))n.cut++;},true);assert.ok(n.cut>n.all*.5,`${n.cut} of ${n.all}`);run('gsClose()');
 const c=field(400);x.b=c;run('gsOpen(b);gsCount()');go(c,60,.05,gs=>assert.ok(!CUTS.includes(jediOf(gs).list[0].clipTop)),true);run('gsClose()');soldiers(false);
});
test('bolts that the blade turns away end at it, and a cut meets them',()=>{
 soldiers(true);const b=field(80,{men:120,many:4});x.b=b;run('gsOpen(b);gsCount()');let warded=0,met=0;const seen=new Set();
 go(b,200,.05,gs=>{const g=jediOf(gs);if(!g?.list.length)return;const f=g.list[0];for(const q of trial.bolts)if(q.ward&&!seen.has(q)){seen.add(q);warded++;const p=run('gsAt')(f.x,f.y,(f.hy||0)+1.25);assert.ok(C.len(C.sub(q.to,p))<1.6,'at the blade');}if(f.wardAt!=null&&Math.abs(trial.t-f.wardAt)<.05&&CUTS.includes(f.clipTop))met++;});
 assert.ok(b.units[0].parried>0);assert.ok(warded>0&&warded<=b.units[0].parried,`${warded} drawn of ${b.units[0].parried}`);assert.ok(met>0);run('gsClose()');soldiers(false);
});
test('what is handed to the picture: only a Jedi that strikes on the move has a pose of its own above the hips, at the height of the hips it runs on',()=>{
 soldiers(true);const b=field(24,{men:60});x.b=b;run('gsOpen(b);gsCount()');let two=0;go(b,300,.05,()=>{for(const q of x.soldiers)for(let i=0;i<q.n;i++){const d=q.d.subarray(i*N,i*N+N);assert.ok(d.every(Number.isFinite));if(/^jedi/.test(q.m)){assert.ok(d[17]>=-1&&d[17]<=2);if(d[18]>0){two++;assert.ok(d[18]-1<T.rows&&Math.abs(d[11])<.2);}}else assert.ok(d[18]===0&&d[11]===0&&d[17]>=0&&d[17]<=1,q.m);}},true);assert.ok(two>0);run('gsClose()');soldiers(false);
 near(G.poseHips(T.at.idle.row),bone(T.at.idle.row,0,[0,.97,0])[1],1e-6);
 const src=fs.readFileSync(path.join(root,'js/gfx.js'),'utf8');assert.match(src,new RegExp(`\\(row\\+0\\.5\\)/${T.H}\\.0`),'the shader knows how high the table is');
});
test('the battle comes out the same to the last man with the cuts, with the light figures and with no picture at all',()=>{
 const out=[];for(const mode of ['men','light','none']){soldiers(mode==='men');const b=field(26,{men:90,many:3,seed:11});x.b=b;if(mode==='none')for(let i=0;i<240;i++)run('GD.step(b,.25)');else{run('gsOpen(b);gsCount()');go(b,240,.25);}out.push(JSON.stringify(b.units.map(u=>[u.id,u.n,u.pos,u.heading,u.sup,u.kills,u.parried])));if(mode!=='none')run('gsClose()');}
 soldiers(false);assert.equal(out[0],out[2]);assert.equal(out[1],out[2]);assert.ok(JSON.parse(out[2]).some(u=>u[5]>0),'the blade did cut');
});
