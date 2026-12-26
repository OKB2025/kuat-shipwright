// 2026-12-25 (user「他の星は山や川、谷等の地形も生成させて」「起伏のある地形でもウォーカーは動ける？」; docs/atmosphere-2026-12-25.md): the land of the other worlds (js/gfx.js), which hulls and rounds meet (js/app.js), and a
// walker on it: each foot on the ground under it, the body leaning with the slope, and a stop where the legs cannot take it.
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),{smallWalker,settled}=require('./helpers/small-walker.cjs'),trialOf=require('./helpers/walker-trial.cjs');
const root=path.resolve(process.env.KS_TEST_ROOT||path.join(__dirname,'..')),flight=trialOf(root),{C,G,run,x,trial,view,near,RADIUS}=flight,plain=v=>JSON.parse(JSON.stringify(v)),WORLDS=[1,2,4,5,6,7,8,9],SEAS=[1,2,4,7,8,9];
run(`Object.assign(SYSTEMS.coruscant,{key:'coruscant',name:'コルサント'});SYSTEMS.coruscant.planet.kind=0;for(const [k,kind] of [['tatooine',6],['hoth',4],['endor',8],['naboo',2],['geonosis',5],['bespin',3]])SYSTEMS[k]={key:k,name:k,planet:{radius:${RADIUS},kind},sun:[.787,.407,.463],floor:0};`);
const rnd=(()=>{let s=7;return()=>(s=(s*16807)%2147483647)/2147483647;})(),spots=(n,w=4e6)=>Array.from({length:n},()=>[(rnd()-.5)*w,(rnd()-.5)*w]);

test('every world but the city and the cloud deck has land of its own: the same every time, no higher than said, with water only where it has water',()=>{
 for(const k of [0,3]){assert.equal(G.LAND.kinds[k],null);assert.equal(G.landAt(k,100,200),0);}
 for(const k of WORLDS){let lo=1e9,hi=-1e9,wet=0,flow=0;const list=spots(2500);for(const [u,v] of list){const h=G.landHeight(k,u,v,20);assert.ok(Number.isFinite(h));lo=Math.min(lo,h);hi=Math.max(hi,h);if(G.landAt.water>h-1e-9&&Math.abs(G.landAt.river)<1)flow++;if(SEAS.includes(k)&&h===0)wet++;}
  assert.ok(hi<G.landTop(k),`${k}: ${hi} under ${G.landTop(k)}`);assert.ok(hi>700,'mountains on '+k+': '+hi);if(SEAS.includes(k)){assert.ok(lo>=0&&wet>40,'its sea is at 0');}else assert.equal(flow,0,'no water flows on '+k);const [u,v]=list[5],a=G.landAt(k,u,v,20);G.landAt(2,1,2);assert.equal(G.landAt(k,u,v,20),a);}
 for(const k of [1,2,4,8]){let flow=0;for(const [u,v] of spots(8000)){G.landAt(k,u,v,20);if(Math.abs(G.landAt.river)<1)flow++;}assert.ok(flow>12,'rivers on '+k+': '+flow);}
});
test('a tile holds the land at its points, meets its neighbours edge to edge and blends into the tile it came out of',()=>{
 const n=G.LAND.cells,N=n+1;for(const k of [2,6]){const p=G.landTile(k,3,1,-1),t=G.landTile(k,2,3,-2,p),r=G.landTile(k,2,4,-2),c=t.S/n;assert.equal(t.S,G.LAND.tile*4);
  for(const [a,b] of [[0,0],[5,17],[n,n],[31,2]])assert.ok(Math.abs(t.H[(b+1)*(n+3)+a+1]-G.landAt(k,3*t.S+a*c,-2*t.S+b*c,c*.8))<.01);for(let b=0;b<=n;b++)assert.equal(t.Y[b*N+n],r.Y[b*N],'edge '+b);
  // The coarse height of a point that the parent has too is the parent's own: F[1] of every second point.
  for(const [a,b] of [[0,0],[8,16],[32,32]])assert.equal(t.F[(b*N+a)*8+1],p.H[(b/2+1+(-2&1)*n/2)*(n+3)+a/2+1+(3&1)*n/2]);for(const y of t.Y)assert.ok(y>=t.lo&&y<=t.hi+1e-3);}
});
test('the ground is felt as it is drawn, and under a foot it is the same whether its tile is there or not',()=>{
 const k=2,l=1,S=G.LAND.tile*2,i=3,j=4,t=G.landTile(k,l,i,j),land={kind:k,leaf:new Map([[G.landKey(l,i,j),t]]),tiles:new Map()},n=G.LAND.cells;for(const [a,b] of [[0,0],[7,9],[20,3]])assert.ok(Math.abs(G.landGround(k,(i+a/n)*S,(j+b/n)*S,land)-t.Y[b*(n+1)+a])<1e-3);
 assert.equal(G.landGround(k,-5e5,77,land),G.landHeight(k,-5e5,77,16),'where nothing is drawn');const near0=G.landTile(k,0,6,8);for(const [u,v] of [[6.2*512,8.7*512],[6.99*512,8.01*512],[6.5*512,8.5*512]]){const bare=G.landFloor(k,u,v,null),drawn=G.landFloor(k,u,v,{kind:k,leaf:new Map(),tiles:new Map([[G.landKey(0,6,8),near0]])});near(drawn,bare,.01,'floor');assert.ok(bare[1]>=bare[0]-1e-9);}
});
test('a straight path ends where it goes into the land',()=>{
 const k=2;let hits=0;for(const [u,v] of spots(60,3e5)){const y=G.landHeight(k,u,v,16),a=[u,v,y+60],b=[u+9000,v+2000,y+40],s=G.landStruck(k,a,b,null);const at=t=>a[2]+(b[2]-a[2])*t-G.landHeight(k,a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t,16);if(s==null){for(let t=0;t<=1;t+=.02)assert.ok(at(t)>-25,'nothing in its way');}else{hits++;assert.ok(Math.abs(at(s))<6,'on the surface: '+at(s));for(let t=0;t<s-.01;t+=.01)assert.ok(at(t)>-25);}}
 assert.ok(hits>15,'mountains in the way of '+hits);assert.equal(G.landStruck(k,[0,0,9e3],[9e3,0,9e3],null),null);
});

// ---- in the trial ----
const I9=[1,0,0,0,1,0,0,0,1],sky=(sys,h,o={})=>{Object.assign(trial,{on:true,ground:false,sysKey:sys,P:[0,RADIUS+h,0],V:[0,0,0],R:I9,p:{len:300,height:80,width:120},asset:{geometry:{center:[0,0,0],bounds:[-150,-40,-60,150,40,60]}},chart:null,ruins:null,cityThru:null,landUV:null,scrapeT:1e9,turrets:[],warn:'',...o});const kind=trial.low=run('trialSys().planet.kind');trial.low=true;view.city=null;view.land=G.LAND.kinds[kind]?{kind,leaf:new Map(),tiles:new Map()}:null;run('trialChart()');};
// The ship over the place u, v of the map.
const over=(u,v)=>{const q=trial.chart;q.u=u;q.v=v;},steep=(k,lo,hi)=>{for(let i=0;i<9000;i++){const [[u,v]]=spots(1,6e5),h=G.landHeight(k,u,v,16),s=Math.hypot(G.landHeight(k,u+60,v,16)-h,G.landHeight(k,u,v+60,16)-h)/60;if(h>20&&s>lo&&s<hi)return [u,v,h];}assert.fail('no such slope');};
test('a hull is held over the land as high as it stands there, and loses only its speed into it; without land nothing is asked',()=>{
 for(const s of ['coruscant','bespin']){sky(s,500);assert.equal(run('trialLandOn()'),false);assert.equal(run('trialLandAt(trial.P)'),0);}
 sky('naboo',5000);const [u,v,h]=steep(2,.3,.6);over(u,v);assert.ok(Math.abs(run('trialLandAt(trial.P)')-h)<.01);trial.P=[0,RADIUS+h+20,0];run('trialChart()');trial.V=[60,-80,0];const v0=plain(trial.V);run('trialLandHold()');const up=C.len(trial.P)-RADIUS;assert.ok(up>h+40,`raised from ${h+20} to ${up}`);
 x.q=run('trialLandUnder(trial.P,trial.R,[150,40,60],0)');assert.ok(x.q.lift<=0&&x.q.lift>-60,'clear of all that is under it: '+x.q.lift);const n=C.norm(C.sub(trial.V,v0));assert.ok(n[1]>.5,'pushed out of the slope');assert.ok(C.len(trial.V)<=C.len(v0)+1e-6);assert.match(trial.warn,/地形に衝突|これ以上は降下できません/);
 trial.P=[0,RADIUS+h+3000,0];trial.V=[60,0,0];trial.warn='';run('trialLandHold()');assert.deepEqual(plain(trial.V),[60,0,0]);assert.ok(Math.abs(C.len(trial.P)-RADIUS-h-3000)<1e-6);
 // Units of the battle likewise.
 x.q=run(`trialLandKeep(null,[0,${RADIUS+h},0],[0,-50,0],{len:60,height:20,width:30},trial.R)`);assert.ok(C.len(x.q.pos)-RADIUS>h+10);assert.ok(x.q.vel[1]>-50);
});
test('a shot ends on the slope it flies into',()=>{
 sky('naboo',5000);const [u,v,h]=steep(2,.35,.7);over(u,v);trial.P=[0,RADIUS+h+400,0];run('trialChart()');const d=C.norm([.5,-1,.2]);x.a=trial.P;x.d=d;const t=run('trialSurfaceHit(a,d,5000)');assert.ok(t>0&&t<5000);const p=C.add(trial.P,C.mul(d,t));x.p=p;assert.ok(Math.abs(C.len(p)-RADIUS-run('trialLandAt(p)'))<4);
});

// ---- on foot ----
// The ground next to the eye as the renderer has it: its finest tiles, each made when it is first asked for.
const drawn=kind=>{const made=new Map();return {kind,leaf:new Map(),tiles:{get:q=>{if(!made.has(q)){const j=q%262144-131072,i=(q-j-131072)/262144-131072;made.set(q,G.landTile(kind,0,i,j));}return made.get(q);}}};};
const DEG=180/Math.PI,walk=async(place,uv)=>{Object.assign(view,{gl:{},drawLand:()=>{},pland:{},land:G.LAND.kinds[run('SYSTEMS')[place]?.planet.kind]?drawn(run('SYSTEMS')[place].planet.kind):null,city:null});const w=settled(C,smallWalker(C).s);trial.place=place;const t=await flight.start(w);trial.place=null;if(uv){t.landUV=uv;run('trialReset()');for(const g of t.turrets){g.clear=true;g.charge=1;}}return t;};
const floor=p=>{x.p=p;return run('(()=>{const q=trialCityAt(p);return [q[2],...Gfx.landFloor(trialLandKind(),q[0],q[1],view.land)];})()');},/* 2026-12-26 (docs/walker-any-terrain-2026-12-26.md): walk.F is the whole slope now, and how the body stands over it is walk.body, so its lean is read from the body itself */body=()=>{const F=trial.walk.F,b=trial.walk.body.R,m=v=>C.add(C.add(C.mul(F.slice(0,3),v[0]),C.mul(F.slice(3,6),v[1])),C.mul(F.slice(6,9),v[2]));return {ahead:m(b.slice(0,3)),up:m(b.slice(3,6)),side:m(b.slice(6,9))};},feet=()=>trial.walk.w.feet.map(f=>C.add(trial.walk.G,C.add(C.add(C.mul(trial.walk.F.slice(0,3),f.x),C.mul(trial.walk.F.slice(3,6),f.y||0)),C.mul(trial.walk.F.slice(6,9),f.z)))),lean=()=>Math.acos(Math.min(1,C.dot(body().up,C.norm(trial.walk.G))))*DEG;
test('each world the walkers are taken to begins on dry, gentle ground with heights ahead',()=>{
 for(const place of run('TRIAL_PLACES').slice(1)){const kind=run('SYSTEMS')[place].planet.kind,[u,v]=run(`trialPlaceSpot(${kind})`),h=(a,b)=>G.landHeight(kind,u+a,v+b,60),y=h(0,0);assert.ok(Math.abs(G.landAt.river)>=3,place+' a river');assert.ok(run(`TRIAL_SPOTS`)[kind],place+' has no place of its own');
  assert.ok(y>=4&&y<=900,place+' '+y);for(const [a,b] of [[90,0],[-90,0],[0,90],[0,-90],[0,-400],[0,-800]])assert.ok(Math.abs(h(a,b)-y)/Math.hypot(a,b,60)<=.16,place+' is steep');let top=0;for(const [a,b] of [[-1500,-4200],[0,-5200],[1500,-4200],[-700,-3000],[900,-3000]])top=Math.max(top,h(a,b)-y);assert.ok(top>200,place+': nothing to see ahead, '+top);}
});
test('on uneven ground a walker sets each foot on the ground under it, keeps it there while it stands, and leans no more than ten degrees',async()=>{
 for(const place of ['tatooine','hoth','endor']){const t=await walk(place);assert.equal(t.sysKey,place);assert.ok(t.landUV);const w=t.walk.w,held=new Map();let bend=0,off=0,far=0;t.throttle=1;const from=[...t.P];
  flight.step(20,{each:()=>{const p=feet();w.feet.forEach((f,i)=>{if(f.p<0){const q=floor(p[i]);assert.ok(Math.abs(q[0]-q[1])<.02,`${place}: foot ${i} is ${q[0]-q[1]} m off the ground`);if(held.has(i))assert.ok(C.len(C.sub(held.get(i),p[i]))<.02,`foot ${i} stays where it stands: ${C.len(C.sub(held.get(i),p[i]))}`);held.set(i,p[i]);off=Math.max(off,f.off||0);}else held.delete(i);});bend=Math.max(bend,lean());}});
  far=C.len(C.sub(t.P,from));assert.ok(far>15,`${place}: ${far} m on its way`);assert.ok(bend<10.6,'lean '+bend);assert.ok(off<.02*w.h,'its legs reach the ground: '+off);}
});
test('it stops before a slope its legs cannot take, says so, and may turn back',async()=>{
 // 2026-12-26 (user「ウォーカーの地形走破力はもっと高くしてほしい」): it climbs the 25 m step of the mesa country this test had it stop at, so the wall is made here, steeper than any land has (72°): level for 45 m ahead (its way at the start is −z, −v on the map).
 const own=G.landFloor;G.landFloor=(k,u,v)=>{const y=300+Math.min(60,Math.max(0,-v-45)*3);return [y,y];};try{const spot=[0,0];
 const t=await walk('tatooine',spot);t.throttle=1;flight.step(45);assert.equal(t.warn,'斜面が急で進めません');assert.ok(C.len(t.V)<.05,'it stands: '+C.len(t.V));const gone=-t.P[2];assert.ok(gone>20&&gone<48,'before the wall: '+gone);const at=[...t.P];t.throttle=null;t.tele=run('TRIAL_TELEGRAPH.findIndex(q=>q[1]<0)');assert.ok(t.tele>=0,'the lever has a place astern');flight.step(12);assert.ok(C.len(C.sub(t.P,at))>3,'and back it goes');}finally{G.landFloor=own;}
});
test('water deeper than its legs are at home in stops it; a shallow one does not',async()=>{
 // 2026-12-26: it wades until the underside of its body would be wet (Motion.wade), and no longer only to .45 of its hips' height: the bed made here goes down from 2.5 m by 4 cm every metre ahead.
 const own=G.landFloor;G.landFloor=(k,u,v)=>[-2.5+v*.04,0];try{
 const t=await walk('naboo',[0,0]);t.throttle=1;flight.step(3);assert.equal(t.warn,'');flight.step(25);assert.equal(t.warn,'水が深くて進めません');assert.ok(-t.P[2]>2,'it had gone on where it was shallow');const deep=Math.max(...feet().map(p=>{const q=floor(p);return q[2]-q[1];}));assert.ok(deep>2.5&&deep<=C.Motion.wade(t.walk.w)+.3&&C.Motion.wade(t.walk.w)<t.walk.w.h,'it stands in the water: '+deep);}finally{G.landFloor=own;}
});
test('on Coruscant it walks on the level deck as before, and the button takes it from world to world and back',async()=>{
 const t=await walk(null);assert.equal(t.sysKey,'coruscant');assert.equal(t.landUV,null);assert.ok(t.walk.w.feet.every(f=>!f.y));const seen=[t.sysKey];for(let i=0;i<6;i++){run('trialPlaceNext()');seen.push(t.sysKey);assert.equal(!!t.landUV,t.sysKey!=='coruscant',t.sysKey);}
 assert.deepEqual(seen,['coruscant','tatooine','hoth','endor','naboo','geonosis','coruscant']);view.pland=null;run('trialPlaceNext()');assert.equal(t.sysKey,'coruscant');assert.match(flight.notes.at(-1),/変えられません/);
});
test('when the 3D view is lost on another world, the vehicle goes on on the level deck and not on hills nobody sees',async()=>{
 const t=await walk('tatooine');assert.ok(t.landUV);assert.ok(run('trialLandOn()'));view.pland=null;assert.equal(run('trialPlaceCan()'),false);run('trialPlaceLost()');assert.equal(t.sysKey,'coruscant');assert.equal(t.landUV,null);assert.equal(run('trialLandOn()'),false);assert.match(flight.notes.at(-1),/コルサントに戻しました/);
 const loop=fs.readFileSync(path.join(root,'js/app.js'),'utf8').split('function trialLoop(now){')[1].slice(0,900);assert.match(loop,/if\(trial\.ground&&trial\.landUV&&[^\n]*!trialPlaceCan\(\)\)trialPlaceLost\(\);/,'every picture looks for it');
});

// ---- the second bug hunt, 2026-12-25 ----
test('the land stays fine under a ship however far it flies: the tiles just made are not the first to be thrown away',()=>{
 const gl=new Proxy({},{get:(o,k)=>k in o?o[k]:k==='getProgramParameter'||k==='getShaderParameter'?(p,q)=>q===gl.ACTIVE_UNIFORMS||q===gl.ACTIVE_ATTRIBUTES?0:1:/^[A-Z_0-9]+$/.test(k)?k.split('').reduce((a,c)=>(a*31+c.charCodeAt(0))%1e9,7):()=>({})}),r=Object.create(G.Renderer.prototype);
 Object.assign(r,{gl,canvas:{height:720},cam:{fov:.8},land:null,cityLight(){}});r.pland={p:{},u:{},a:{aG:0,aH:1,aN:2}};const VP=new Float32Array(16);VP[15]=1e12;const shadow=[new Float32Array(32),new Float32Array(8),new Float32Array(4)],R=6.12e6,k=2;let u=17600,ms=0;x.clock=()=>ms;run('performance.now=clock');
 const frame=()=>{ms=0;const h=Math.max(50,G.landHeight(k,u,3300,16)+400),P=[0,R+h,0];r.drawLand({eye:[0,0,0],VP},{kind:k,air:1,P,R,sun:[0,1,0],a:[1,0,0],b:[0,0,1],uv:[u,3300]},P,h,shadow);return r.land;};let Q=frame();assert.equal(Q.missing,0);
 // Here no picture has a limit of time, only 100 m of way a picture: 22 km.
 for(let i=0;i<220;i++){u+=100;Q=frame();}assert.ok(Q.tiles.size<=G.LAND.keep+40,'the store is full: '+Q.tiles.size);for(let i=0;i<30;i++)Q=frame();assert.equal(Q.missing,0,'nothing is left to make once it stands still');assert.ok(Q.leaf.has(G.landKey(0,Math.floor(u/512),Math.floor(3300/512))),'the finest tile under it');
 run('performance.now=()=>0');
});
test('far from the eye the ground is felt as it is drawn there: going over into the coarser tile, by the two triangles of each cell, the water on top',()=>{
 const k=2,l=1,S=G.LAND.tile*2,n=G.LAND.cells,N=n+1;let seen=0;for(const [i,j] of [[3,4],[9,-7],[14,2]]){const t=G.landTile(k,l,i,j,G.landTile(k,2,i>>1,j>>1));t.l=l;for(const far of [.5,1.7,2.4,3.4]){const eye=[(i-far)*S,(j+.3)*S,300],land={kind:k,eye,leaf:new Map([[G.landKey(l,i,j),t]]),tiles:new Map()};t.d=Math.hypot(Math.max(0,i*S-eye[0]),300);
  // As the shader works it out (VS_LAND), corner by corner.
  const y=(a,b)=>{const q=b*N+a,m=Math.min(1,Math.max(0,(Math.hypot((i+a/n)*S-eye[0],(j+b/n)*S-eye[1],300)-G.LAND.split*S*1.4)/(G.LAND.split*S*.6)));return Math.max(t.F[q*8]*(1-m)+t.F[q*8+1]*m,t.F[q*8+2]);};
  for(let c=0;c<120;c++){const a=c*7%n,b=c*13%n,p=(c*.37)%1,q=(c*.61)%1,A=y(a,b),D=y(a+1,b+1),want=q>=p?A+(y(a,b+1)-A)*q+(D-y(a,b+1))*p:A+(y(a+1,b)-A)*p+(D-y(a+1,b))*q,got=G.landGround(k,(i+(a+p)/n)*S,(j+(b+q)/n)*S,land);assert.ok(Math.abs(got-want)<.02,`${far} tiles off: ${got} for ${want}`);if(Math.abs(want-(t.Y[b*N+a]*(1-p)*(1-q)+t.Y[b*N+a+1]*p*(1-q)+t.Y[(b+1)*N+a]*(1-p)*q+t.Y[(b+1)*N+a+1]*p*q))>1)seen++;}}}
 assert.ok(seen>20,'it matters: '+seen);
});
test('on an even slope the body leans with it along its way too, the soles stand on the ground, and it stops where the legs could not hold them there',async()=>{
 // User 2026-12-25「起伏のある地形でもウォーカーは動ける？」. The ground made for it: g metres up for each metre along, down or across its way.
 const own=G.landFloor;try{for(const [way,g,stops] of [['up',.12,false],['down',.12,false],['across',.12,false],['up',.25,false],['down',.25,false],['up',.6,false],['down',.6,false],['up',1.9,true]]){/* 2026-12-26: 31° (.6) is walked now; put on 62° (1.9), more than the steepest that is looked at, it does not go up, but may still come down */
  const t=await walk('tatooine',[0,0]);G.landFloor=(k,u,v)=>{const h=300+(way==='up'?-v*g:way==='down'?v*g:u*g);return [h,h];};run('trialReset()');for(const q of t.turrets){q.clear=true;q.charge=1;}t.throttle=1;const w=t.walk.w;let off=0;
  flight.step(6,{each:()=>{const c=t.asset.geometry.center;w.rig.legs.forEach((l,i)=>{if(!(w.feet[i].p<0))return;const id=l.ankle>=0?l.ankle:l.hinges[l.hinges.length-1],p=C.add(t.P,C.mul(t.R.slice(0,3),0));x.f=[id,l.foot.c,c];x.p0=p;const s=run('(()=>{const r=trial.rig,p=tv.add(trial.P,trialApply(trial.R,tv.sub(C.Motion.at(r.T[f[0]],f[1]),f[2]))),q=trialCityAt(p);return q[2]-Gfx.landFloor(trialLandKind(),q[0],q[1],view.land)[0];})()');off=Math.max(off,Math.abs(s));});}});
  const f=t.walk.F,b=body(),up=C.norm(t.walk.G),pitch=Math.asin(C.dot(b.ahead,up))*DEG,roll=Math.asin(C.dot(b.side,up))*DEG,most=Math.atan(g)*DEG,want=Math.min(10,most);if(!stops)assert.ok(off<.05,`${way} ${g}: a sole ${off} m off the ground`);/* one that was set down on a slope too steep for it does not reach the ground everywhere */
  if(way==='across')assert.ok(Math.abs(pitch)<1&&Math.abs(Math.abs(roll)-want)<1,`${way} ${g}: ${pitch}°, ${roll}°`);else if(!stops)assert.ok((way==='up'?pitch:-pitch)>=(g<.2?want-1:5)&&(way==='up'?pitch:-pitch)<=(g<.2?want:most)+1/* the sway of its walk is in these; over 10° it leans on with the slope only where its legs and its weight ask for it */&&Math.abs(roll)<1,`${way} ${g}: ${pitch}° along its way`);assert.equal(t.warn==='斜面が急で進めません',stops,`${way} ${g}: ${t.warn}`);if(stops)assert.ok(C.len(t.V)<.3);
  // From outside one sees the slope: the view stands level (it leaned with the body, and a slope looked like a plain).
  t.camF=null;run('trialCamera(1/30)');assert.ok(Math.abs(C.dot(t.camF.slice(3,6),C.norm(t.P))-1)<1e-9&&C.dot(t.camF.slice(0,3),C.norm(C.sub(f.slice(0,3),C.mul(up,C.dot(up,f.slice(0,3))))))>.97,`${way} ${g}: the view`);}}finally{G.landFloor=own;}
 // How much its legs can take up follows from the legs: more than a twentieth of their height, less than a sixth.
 const w=(await walk('tatooine')).walk.w;assert.ok(w.rough>.05*w.h&&w.rough<.17*w.h,'of '+w.h+' m: '+w.rough);
});
