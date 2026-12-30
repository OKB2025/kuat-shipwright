// 2026-12-30 (user「フォンドアも軌道上の複数の宇宙港…造船のリング型ドックをそのまま複数宇宙に並べる」; docs/fondor-docks-2026-12-30.md): shipyards that stand by themselves over a planet. Core Yards says where, Gfx yardDock what they are built of, Rocks and Rts what a battle meets of them, the trial flies among them.
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),trialOf=require('./helpers/walker-trial.cjs');
const root=path.resolve(process.env.KS_TEST_ROOT||path.join(__dirname,'..')),flight=trialOf(root),{C,G,run,x,trial,near}=flight,plain=v=>JSON.parse(JSON.stringify(v)),Yards=run('Yards'),Rocks=run('Rocks'),R=run('typeof Rts==="undefined"?null:Rts');
const V=run('Galaxy.SYSTEMS').find(s=>s.key==='fondor').v,RAD=V.r,L=Yards.list('fondor',RAD),far=(a,b)=>Math.hypot(...a.map((v,k)=>v-b[k])),Y=G.yardOf({radius:RAD,docks:'fondor'}),R0=RAD+Yards.of('fondor').high;
run(`SYSTEMS.fondor={key:'fondor',name:'フォンドア',planet:{radius:${RAD},kind:2,axis:[0,1,0]},sun:[-.35,.5,.8],altitude:228000};SYSTEMS.bare={key:'bare',name:'なし',planet:{radius:5e6,kind:2,axis:[0,1,0]},sun:[1,0,0],altitude:180000};view.yardOn=p=>p.yard>1||!!p.docks;`);
const pose=(P,o={})=>{Object.assign(trial,{on:true,ground:false,sysKey:'fondor',P:[...P],V:[0,0,0],R:[1,0,0,0,1,0,0,0,1],p:{len:300,height:80,width:120},asset:{geometry:{center:[0,0,0],bounds:[-150,-40,-60,150,40,60]}},planetGone:null,jump:null,yardWas:null,warn:'',chart:null,turrets:[],...o});};

test('the docks of Fondor: scattered over a wide belt at heights, sides, turns and leanings of their own, the same every time, wide gaps between them, room kept for fleets, landings and arrivals',()=>{
 assert.equal(Yards.of('kuat'),null);assert.equal(Yards.list('coruscant',6e6),null);assert.deepEqual(plain(Yards.list('fondor',RAD)),plain(L));
 const n=k=>L.filter(d=>d.kind===k).length;assert.ok(L.length>50&&n('ring')>14&&n('arc')>25&&n('port')>=5,L.length+' '+n('ring')+' '+n('arc')+' '+n('port'));
 for(const a of L){for(const b of L)if(a.i<b.i)assert.ok(far(a.p,b.p)>15400,a.i+' '+b.i);const h=Math.hypot(...a.p)-RAD;assert.ok(h>195000&&h<261000);for(const i of [0,1,2])for(const j of [0,1,2])assert.ok(Math.abs(C.dot(a.F[i],a.F[j])-(i===j?1:0))<1e-9);assert.ok(C.dot(C.cross(a.F[0],a.F[1]),a.F[2])>.99);const up=C.dot(a.F[1],a.p.map(v=>v/Math.hypot(...a.p)));assert.ok(up>Math.cos(.43));}
 const near=L.filter(d=>d.p[1]>0&&Math.hypot(d.p[0],d.p[2])<3e5),high=d=>Math.hypot(...d.p)-R0,spread=l=>{const m=l.reduce((a,b)=>a+b)/l.length;return Math.sqrt(l.reduce((a,b)=>a+(b-m)**2,0)/l.length);};assert.ok(near.length>=24);assert.ok(spread(near.map(high))>1e4&&spread(near.map(d=>d.p[0]))>3e4,'not in rows, not at one height');
 for(let k=0;k<12;k++){const c=Math.cos(k*Math.PI/12),s=Math.sin(k*Math.PI/12),off=near.map(d=>d.p[0]*c-d.p[2]*s).sort((a,b)=>a-b);let most=0;for(const o of off)most=Math.max(most,off.filter(v=>v>=o&&v<o+8000).length);assert.ok(most<near.length*.4,'no line of them at '+k);}
 const by=L.filter(d=>d.by),T=Yards.of('fondor').free;assert.ok(by.length>=7&&by.some(d=>d.kind==='port'));for(const d of near){const o=Math.hypot(d.p[0],d.p[2]);assert.ok(o-d.r>2e4,'nothing over or under the middle');if(o<9e4&&Math.abs(high(d))<7000)for(const a of T.ways)assert.ok(Math.abs(d.p[0]*Math.cos(a)-d.p[2]*Math.sin(a))-d.r>1.5e4,'the way of the fleets');}
});
test('what a dock is built of lies within its ball, the same every time; between its slips there are quays; the port keeps the measures of the design',()=>{
 for(const kind of ['arc','ring','port'])for(const seed of [0,1,2]){const l=G.yardDock(kind,seed),K=Yards.KINDS[kind];assert.equal(G.yardDock(kind,seed+3),l);assert.ok(l.length>300&&l.length<4000,kind+' '+l.length);
  for(const q of l){assert.ok([...q.p,...q.h].every(Number.isFinite)&&q.h.every(h=>h>0));const c=Math.cos(q.yaw||0),s=Math.sin(q.yaw||0);for(const e of [1,-1])for(const f of [1,-1])assert.ok(Math.hypot(q.p[0]+e*q.h[0]*c+f*q.h[2]*s,q.p[1],q.p[2]+f*q.h[2]*c-e*q.h[0]*s)<K.r*1.001,kind+' '+JSON.stringify(q));}
  if(kind==='port')continue;assert.equal(Yards.quays(kind).length>=K.slips.length,true);const hulls=l.filter(q=>q.near&&q.s>=G.YARD_SHAPES.length+4);assert.ok(hulls.length>=K.slips.length-2);for(const q of hulls){const r=Math.hypot(q.p[0],q.p[2]);assert.ok(Math.abs(r-q.h[2]-Yards.BOW)<1,'its bow at the cradle');}}
 const port=fs.readFileSync(path.join(root,'docs/orbital-port-2026-12-28.md'),'utf8');assert.match(port,/背骨 13\.6 km/);assert.equal(G.DOCK_PORT.spine*2,13600);
});
test('every slip has the ring cranes of Kuat\'s yard about it: the same bodies, its ship within them',()=>{
 const N=G.YARD_SHAPES.length,kuat=G.yardOf({radius:5e6,axis:[0,1,0],yard:1.2,port:'peace'}),own=(()=>{G.yardParts(kuat,G.YARD_PORT.hub);return kuat.port.list.filter(q=>q.s>N&&q.s<N+4);})();assert.ok(own.length>40);
 for(const kind of ['arc','ring'])for(const seed of [0,1,2]){const l=G.yardDock(kind,seed),K=Yards.KINDS[kind],cranes=l.filter(q=>q.s===N+1),arms=l.filter(q=>q.s===N+2||q.s===N+3);assert.equal(cranes.length,K.slips.length*3);assert.equal(arms.length,cranes.length);
  for(const q of cranes){assert.ok(own.some(o=>o.s===q.s&&o.m===q.m&&o.h.every((h,k)=>Math.abs(h-q.h[k])<1e-6)),'the measures of Kuat\'s');assert.ok(K.slips.some(a=>Math.abs(Math.sin((a*Math.PI/180-q.yaw)/2))<1e-9));}
  for(const h of l.filter(q=>q.near&&q.s>=N+4)){const c=cranes.find(q=>Math.abs(Math.sin((h.yaw-q.yaw)/2))>.999),r=c.h[0]/1.09;assert.ok(Math.hypot(h.h[0],h.h[1]*.35)<r,'the ship goes through: '+h.h);}
  assert.ok(l.filter(q=>q.far&&q.s===N).length===K.slips.length*2,'from afar two plain hoops');}
});
test('the balls that stand for a dock in a battle cover its great bodies, and none stands where nothing is but in a slip',()=>{
 for(const kind of ['arc','ring']){const S=Yards.solids(kind),l=G.yardDock(kind,1);for(const q of l)if(q.big&&!q.nc&&q.m!==7&&!q.far)assert.ok(S.some(b=>far(b.slice(0,3),q.p)<b[3]+80),kind+' '+q.p);
  const empty=S.filter(b=>!l.some(q=>[0,1,2].every(k=>Math.abs(q.p[k]-b[k])<(q.b||q.h)[k]+b[3]*.35)));assert.ok(empty.length<=6,kind+' '+empty.length);}
});
test('a straight way ends at a dock and a hull is put out of it; past it both are free',()=>{
 const i=L.findIndex(d=>d.by&&d.kind==='ring'),at=q=>G.yardOut(Y,i,q);near(G.yardIn(Y,i,at([10,20,30])),[10,20,30],1e-6);assert.equal(G.yardIndex(Y,at([900,0,1200])),i);assert.equal(G.yardOff(Y,at([0,300,0])),0);
 const hit=G.yardStruck(Y,at([300,6000,2050]),at([300,-6000,2050]));assert.ok(hit&&Math.abs(G.yardIn(Y,i,C.add(at([300,6000,2050]),C.mul(C.sub(at([300,-6000,2050]),at([300,6000,2050])),hit.t)))[1])<320);assert.ok(Math.abs(C.len(hit.n)-1)<1e-6);
 assert.equal(G.yardStruck(Y,at([0,6000,0]),at([0,1500,0])),null);assert.equal(G.yardPush(Y,at([0,3000,0]),200),null);const P=at([300,190,2230]);let by=G.yardPush(Y,P,60);assert.ok(by&&by.every(Number.isFinite));for(let k=0;k<4&&G.yardPush(Y,C.add(P,by),50);k++)by=C.add(by,G.yardPush(Y,C.add(P,by),60));assert.equal(G.yardPush(Y,C.add(P,by),50),null);assert.ok(C.len(by)<200);
 // from far off, over the whole street
 assert.ok(G.yardStruck(Y,at([300,60000,2050]),at([300,-60000,2050])));
});
test('the trial: a ship is stopped at a dock and told so, its rounds end there, 「造船ドック」 begins free of all of it and is offered only where there are docks',()=>{
 pose([0,R0,0]);assert.ok(run('trialYardOf()')?.docks);assert.equal(run('trialYardName(trialYardOf())'),'造船ドック');pose([0,R0,0],{sysKey:'bare'});assert.equal(run('trialYardOf()'),null);assert.equal(run('trialDocks(trialSys())'),null);
 const i=L.findIndex(d=>d.by&&d.kind==='arc'),F=L[i].F,over=G.yardOut(Y,i,[200,3000,2300]);for(const speed of [300,9000]){pose(over,{V:C.mul(F[1],-speed)});x.dt=1/30;let n=0;while(n++<4000&&!trial.warn.includes('接触')){trial.warn='';trial.P=C.add(trial.P,C.mul(trial.V,1/30));run('trialYardHold(dt)');}assert.equal(trial.warn,'造船ドックに接触','at '+speed);assert.ok(G.yardIn(Y,i,trial.P)[1]>100);}
 x.b={prev:over,pos:G.yardOut(Y,i,[200,-3000,2300]),life:1,vel:C.mul(F[1],-1e5)};run('trialYardCut(b)');assert.equal(x.b.yard,true);
 pose([0,R0,0]);const q=run('trialDocksStart(trialSys())');assert.ok(q);assert.equal(G.yardPush(Y,q.P,400),null);assert.ok(G.yardOff(Y,q.P)<9000);near([C.dot(q.R.slice(0,3),q.R.slice(3,6)),C.len(q.R.slice(0,3))],[0,1],1e-9);pose([0,R0,0],{sysKey:'bare'});assert.equal(run('trialDocksStart(trialSys())'),null);
});
test('in a battle the docks are in the way, and nothing takes them away or moves them; rocks keep clear of them; other systems have none',()=>{
 const fixed=Yards.field('fondor',RAD,228000,75000);assert.ok(fixed.length>300);assert.equal(Yards.field('fondor',RAD,60000,75000).length,0,'a battle at another height is not among them');
 const F=Rocks.field({rocks:[],fixed}),k=F.list[0];assert.equal(Rocks.hurt(F,k,5),false);const was=[...k.pos];Rocks.move(F,k,[0,0,0]);assert.deepEqual([...k.pos],was);assert.ok(Rocks.first(F,[k.pos[0],k.pos[1]+5000,k.pos[2]],[k.pos[0],k.pos[1]-5000,k.pos[2]]).rock.fixed);assert.equal(Rocks.first(F,[k.pos[0],k.pos[1]+5000,k.pos[2]],[k.pos[0],k.pos[1]-5000,k.pos[2]],0,true),null);
 for(const a of [0,.57])assert.equal(Rocks.first(F,[-Math.sin(a)*7e4,0,-Math.cos(a)*7e4],[Math.sin(a)*7e4,0,Math.cos(a)*7e4],2500),null,'the ways the fleets come');assert.equal(Rocks.first(F,[0,0,0],[0,-39000,0],15000),null,'the way down to the ground');
 const both=Rocks.field({seed:3,key:'fondor',fixed}),rock=both.list.filter(q=>!q.fixed);assert.ok(rock.length>800);for(const q of rock)for(const d of fixed)assert.ok(far(q.pos,d.pos)>q.r+d.r);
 const a=Rocks.field({seed:3,key:'x'}),b=Rocks.field({seed:3,key:'x',fixed:[]});assert.deepEqual(plain(a.list),plain(b.list));assert.equal(a.fixed,undefined);
});
test('a fleet battle over Fondor has them, one elsewhere has not; a ship ordered through a dock goes round it',()=>{
 const D=JSON.parse(JSON.stringify(run('YardFleetData.designs.victory'))),make=region=>R.createWorld({seed:4,region,designs:[D],siege:null,sides:[{faction:'empire',ai:false},{faction:'republic',ai:false}],fleets:[[{design:'victory',name:'A'}],[{design:'victory',name:'B'}]]});
 const w=make('fondor');assert.equal(w.sector.systems[0].gal,'fondor');const F=R.rocksOf(w,0);assert.ok(F.fixed>300);for(const s of w.sector.systems)if(s.gal!=='fondor')assert.equal(R.rocksOf(w,s.id),null,s.gal);assert.equal(R.rocksOf(make('kuat'),0),null);
 const u=[...w.units.values()][0],ring=L.find(d=>d.by&&d.kind==='ring'),mid=[ring.p[0],ring.p[1]-R0,ring.p[2]];u.sys=0;for(const o of w.units.values())if(o!==u)o.sys=1;u.pos=[mid[0]+9000,mid[1],mid[2]+300];u.velocity=[0,0,0];const g=w.groups.get(u.group);if(g&&'sys' in g)g.sys=0;const to=[mid[0]-9000,mid[1],mid[2]+300];assert.equal(R.orderGroup(w,u.group,{type:'move',point:to}),true);let off=0;
 for(let i=0;i<4*160&&far(u.pos,to)>2500;i++){R.tick(w,.25);for(const k of Rocks.near(F,u.pos,0))assert.fail('inside '+k.id+' at '+i);off=Math.max(off,Math.abs(u.pos[1]-mid[1]),Math.abs(u.pos[2]-to[2]));}
 assert.ok(far(u.pos,to)<=2500&&off>500,'it came there, '+Math.round(far(u.pos,to))+' m left, round by '+Math.round(off)+' m');
});
test('the parts of the list: the arm and the piece of a dock are closed bodies, and sixteen pieces close into a ring',()=>{
 for(const id of ['dockArm','dockArc']){const p=C.listPresetPart(id),edge=new Map();let vol=0;assert.equal(p.k,'struct');for(const f of p.mesh.f)for(let k=0;k<f.length;k++){const a=f[k],b=f[(k+1)%f.length],q=a<b?a+','+b:b+','+a;edge.set(q,(edge.get(q)||0)+(a<b?1:-1));if(k>0&&k<f.length-1){const [X,Z,W]=[f[0],f[k],f[k+1]].map(i=>p.mesh.v[i]);vol+=(X[0]*(Z[1]*W[2]-Z[2]*W[1])-X[1]*(Z[0]*W[2]-Z[2]*W[0])+X[2]*(Z[0]*W[1]-Z[1]*W[0]))/6;}}assert.ok([...edge.values()].every(v=>v===0)&&vol>0,id);for(const v of p.mesh.v)assert.ok(v.every(c=>Math.abs(c)<=.5));}
 const p=C.listPresetPart('dockArc'),v=p.mesh.v.map(q=>q.map((c,k)=>c*p.s[k])),r=Math.max(...v.map(q=>q[0])),wide=Math.max(...v.map(q=>q[2])),slope=(()=>{const e=v.filter(q=>q[2]>wide*.5).sort((a,b)=>a[0]-b[0]),a=e[0],b=v.find(q=>q[2]===wide);return Math.atan2(b[2]-a[2],b[0]-a[0]);})();assert.ok(Math.abs(slope-Math.PI/16)<.01,'its end lies on the ray of a sixteenth: '+slope);assert.ok(r>0);
});
