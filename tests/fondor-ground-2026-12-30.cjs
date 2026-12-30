// 2026-12-30 (user「フォンドアも…地表の都市部分と鉱山、工業地帯」; docs/fondor-ground-2026-12-30.md): the towns of a world whose map has works (Core CLIMATES: works; Gfx worksSquare): each lives by a trade, a pit is a level floor with benches and ramps
// about it, what is solid of the works is what is drawn of them, and on a battlefield they are cover.
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),trialOf=require('./helpers/walker-trial.cjs');
const root=path.resolve(process.env.KS_TEST_ROOT||path.join(__dirname,'..')),flight=trialOf(root),{C,G,run,x,view}=flight,app=fs.readFileSync(path.join(root,'js/app.js'),'utf8');
const cut=(a,b)=>{const i=app.indexOf(a),j=app.indexOf(b,i+a.length);assert.ok(i>=0&&j>i,a);return app.slice(i,j)+'\n';};
const planet=key=>{x.key=key;return run(`(()=>{const v=Galaxy.SYSTEMS.find(g=>g.key===key).v,ax=v.axis||[0,0,1],l=Math.hypot(...ax);return {kind:v.k,radius:v.r,axis:ax.map(q=>q/l),look:v.look||null,world:key};})()`);};
const P=planet('fondor'),K=P.kind,W=run('World').of(P),land=n=>{const l=Math.hypot(...n),d=n.map(q=>q/l),S=G.landOf(W,run('World').frameAt(d,P.radius));G.landUse(S);G.cityWorld(K);return S;};
const towns=(n,size=7)=>{const S=land(n),[u,v]=run('World').spotAt(S.at,n.map(q=>q/Math.hypot(...n))),I=Math.floor(u/G.TOWN.cell),J=Math.floor(v/G.TOWN.cell),out=[];for(let i=-size;i<=size;i++)for(let j=-size;j<=size;j++){const t=G.townIn(K,I+i,J+j);if(t)out.push(t);}return {S,list:out};};
const about=t=>{const n=Math.ceil(t.r/G.CITY.cell),out=[];for(let i=-n;i<=n;i++)for(let j=-n;j<=n;j++){const q=G.citySquare(Math.floor(t.u/G.CITY.cell)+i,Math.floor(t.v/G.CITY.cell)+j);if(!q.bare&&q.town===t)out.push(q);}return out;};
const PLACES=[[0,1,0],[1,.2,.3],[-.5,.4,-.8]];

test('its towns live by one of three trades, about as often as the map says; the same place always has the same; other worlds have what they had',()=>{
 const n={};let all=0;for(const p of PLACES)for(const t of towns(p).list){n[t.trade]=(n[t.trade]||0)+1;all++;}assert.ok(all>250,all+' towns');for(const [k,w] of Object.entries(W.works))assert.ok(Math.abs(n[k]/all-w)<.12,`${k}: ${n[k]} of ${all}`);
 const pick=()=>JSON.stringify(towns(PLACES[1]).list.slice(0,20).map(t=>[t.u,t.v,t.trade,t.level,about(t).map(q=>[q.plan,q.turn,q.towers])]));assert.equal(pick(),pick());
 // Without works on its map the same kind of world has no towns; Kuat's have no trade.
 const tat=planet('tatooine'),T=run('World').of(tat);assert.equal(T.works,null);G.landUse(G.landOf(T,run('World').frameAt([0,1,0],tat.radius)));assert.equal(G.townsOn(tat.kind),false);
 const kuat=planet('kuat'),Q=G.landOf(run('World').of(kuat),run('World').frameAt([0,1,0],kuat.radius));G.landUse(Q);assert.equal(G.cityWorld(kuat.kind),true);const [ku,kv]=run('World').spotAt(Q.at,[0,1,0]).map(q=>Math.floor(q/G.TOWN.cell));let seen=0;for(let i=-9;i<=9;i++)for(let j=-9;j<=9;j++){const t=G.townIn(kuat.kind,ku+i,kv+j);if(t){seen++;assert.equal(t.trade,undefined);}}assert.ok(seen>9,seen+' towns on Kuat');
});
test('a pit: a level floor below the land, benches that a walker does not climb, and ramps, one at least for every vehicle',()=>{
 let pits=0;for(const p of PLACES){const {list}=towns(p);for(const t of list.filter(t=>t.trade==='mine').slice(0,8)){pits++;assert.ok(t.land-t.level>=G.PIT.least0&&t.level>=14,`${t.land} → ${t.level}`);for(let k=0;k<40;k++){const a=k*2.4,d=t.r*Math.sqrt(k/40);assert.equal(G.landAt(K,t.u+Math.cos(a)*d,t.v+Math.sin(a)*d,6),t.level);}
  const steep=a=>{let most=0,was=null;for(let d=t.r;d<=t.r*t.rim;d+=25){const h=G.landAt(K,t.u+Math.cos(a)*d,t.v+Math.sin(a)*d,12);if(was!=null)most=Math.max(most,Math.atan(Math.abs(h-was)/25)*57.3);was=h;}return most;};
  const ways=t.ramps.map(q=>steep(q[0]));assert.ok(Math.max(...ways)<26&&Math.min(...ways)<17,`the ramps: ${ways}°`);const side=(t.ramps[0][0]+t.ramps[1][0])/2;assert.ok(steep(side)>24,'the benches: '+steep(side));
  assert.ok(about(t).some(q=>q.towers.some(o=>G.CITY_TOWERS[o.kind].name==='digger')),'a digger');}}assert.ok(pits>=12,pits+' pits');
});
test('what is drawn faces outward and has no gaps in its numbers; near by a square of works is no more than 20,000 triangles, from afar 2,700',()=>{
 for(const k of [...Array.from({length:6},(_,i)=>10+i),...Array.from({length:10},(_,i)=>108+i)])for(const fine of [true,false]){const V=G.cityMesh(k,fine),sc=k===14?[260,100,64]:[1,1,1];let bad=0;assert.ok(V.every(Number.isFinite),'kind '+k);if(k>=100)assert.ok(V.length/24<(fine?20000:2700),`plan ${k}: ${V.length/24}`);
  for(let i=0;i<V.length;i+=24){const p=[0,8,16].map(o=>[0,1,2].map(m=>V[i+o+m]*sc[m])),n=[0,1,2].map(m=>V[i+3+m]/sc[m]),c=C.cross(C.sub(p[1],p[0]),C.sub(p[2],p[0]));if(C.dot(c,n)<=0&&!(Math.abs(n[1])>.999))bad++;}assert.ok(bad<=V.length/24*(fine?.004:.008),`kind ${k}: ${bad} of ${V.length/24} look inward`);}
});
test('what is solid of the works is what is drawn of them: level rays end where the drawn walls are',()=>{
 const {list}=towns(PLACES[0]),kinds=new Map(),ray=(P,from,dir)=>{let best=Infinity;for(let i=0;i<P.length;i+=3){const A=P[i],B=P[i+1],D=P[i+2],E=C.sub(B,A),F=C.sub(D,A),h=C.cross(dir,F),det=C.dot(E,h);if(Math.abs(det)<1e-9)continue;const s=C.sub(from,A),u=C.dot(s,h)/det;if(u<0||u>1)continue;const m=C.cross(s,E),v=C.dot(dir,m)/det;if(v<0||u+v>1)continue;const l=C.dot(F,m)/det;if(l>0)best=Math.min(best,l);}return best;};
 for(const t of list)for(const q of about(t))for(const [k,o] of q.towers.entries())if(o.kind>=10&&!kinds.has(o.kind))kinds.set(o.kind,{q,t:o,k});assert.equal(kinds.size,6);
 for(const {q,t,k} of kinds.values()){const V=G.cityMesh(t.kind,true),c=Math.cos(t.a),n=Math.sin(t.a),P=[],name=G.CITY_TOWERS[t.kind].name;for(let i=0;i<V.length;i+=8){const a=V[i]*t.w,b=V[i+2]*t.d;P.push([t.u+c*a+n*b,V[i+1]*t.h,t.v+c*b-n*a]);}const own=G.citySolids(q).filter(s=>s.id===1000+k),only={...q,solids:own},was=q.solids;
  const reach=t.w+t.d,alone=G.cityRuins();for(let i=-1;i<=1;i++)for(let j=-1;j<=1;j++)for(const o of G.cityThings(G.citySquare(q.i+i,q.j+j)))if(o.id!==1000+k||i||j)G.cityCut(alone,o,0);let ghosts=0,gaps=0,all=0;
  for(let e=0;e<20;e++)for(let g=0;g<20;g++){const a=e*Math.PI/10+.1,y=(g+.5)/20*t.h*.97,o=((g*7+e*5)%20/20-.5)*t.w*.9,dir=[Math.cos(a),0,Math.sin(a)],from=[t.u-dir[0]*reach-dir[2]*o,y,t.v-dir[2]*reach+dir[0]*o],drawn=ray(P,from,dir),hit=G.cityStruck([from[0],from[2],y],[from[0]+dir[0]*2*reach,from[2]+dir[2]*2*reach,y],null,alone);all++;if(hit!=null&&drawn===Infinity)ghosts++;else if(hit==null&&drawn<Infinity)gaps++;}
  const loose=name==='digger'||name==='column';assert.ok(ghosts<=all*(loose?.08:.03)&&gaps<=all*(loose?.12:.04),`${name}: of ${all} lines ${ghosts} end where nothing is drawn, ${gaps} pass through`);}
 // The lots of a district, met from above: the solid top is the drawn one within a few metres.
 for(let p=G.WORKS.first;p<=G.WORKS.racks;p++){const V=G.cityMesh(100+p,true),T=[];for(let i=0;i<V.length;i+=8)T.push([V[i],V[i+1],V[i+2]]);let off=0,all=0;const solids=G.cityPlan(p).flatMap(l=>l.solid);for(let k=0;k<260;k++){const X=((k*.618)%1-.5)*900,Z=((k*.3247)%1-.5)*900,d=ray(T,[X,300,Z],[0,-1,0]),drawn=d===Infinity?0:Math.max(0,300-d),top=Math.max(0,...solids.filter(s=>s.r?Math.hypot(X-s.cx,Z-s.cz)<s.r:X>s.x0&&X<s.x1&&Z>s.z0&&Z<s.z1).map(s=>s.h));all++;if(Math.abs(top-drawn)>9)off++;}assert.ok(off<=all*.06,`plan ${p}: ${off} of ${all} places`);}
});
test('a walker of 22 m goes under every pipe that crosses a lane, and through the gate',()=>{
 for(let p=G.WORKS.first;p<G.WORKS.first+G.WORKS.plans;p++)for(const l of G.cityPlan(p))for(const q of l.pipes)for(let i=0;i+1<q.p.length;i++){const [a,b]=[q.p[i],q.p[i+1]],mid=[(a[0]+b[0])/2,(a[2]+b[2])/2],own=G.cityPlan(p).some(o=>mid[0]>o.x0-9&&mid[0]<o.x1+9&&mid[1]>o.z0-9&&mid[1]<o.z1+9);if(Math.abs(a[1]-b[1])<.1&&!own)assert.ok(a[1]-q.r>=22,`plan ${p}: a pipe at ${a[1]-q.r} m`);}
});
// ---- on a battlefield (js/app.js, gsTowns) ----
run(`var R=Rts,GD=Ground,gdUnitVisible=()=>true,fxCount={},voy={w:null},GV={sel:new Set(),speed:1,paused:false},innerWidth=1200,innerHeight=800,renderHealth={lost:false},renderRetryTimer=0;for(const [k,v] of Object.entries({DEATH:{most:10},VOY_BOLT:{empire:[1,2,3],rebel:[3,2,1],cis:[2,2,2],republic:[1,1,1],neutral:[0,0,0]},wreckForget(){},deathStep(){}}))globalThis[k]??=v;for(const n of ['fxGreat','fxBlast','fxHit','fxLight','fxPuff'])globalThis[n]=()=>{fxCount[n]=(fxCount[n]||0)+1;};`);
run(cut('// The ground battle in 3D (2026-12-26','// v26 PLAN-007 ground combat').replace(/\/\/ =+\s*$/,''));
Object.assign(view,{gl:{},drawLand(){},land:null,setFigures(){},dropWorld(){},setPuffs(){},setShocks(){},renderScale:.8,fleetCache:new Map(),pruneFleet(){}});
test('on a battlefield they hide and hold up as woods do, a wide vehicle keeps to the lanes, and about the objectives nothing stands',()=>{
 const {S,list}=towns(PLACES[0]),t=list.filter(t=>t.trade==='industry').sort((a,b)=>b.r-a.r)[0];x.P=P;x.n=G.landDir(S,t.u,t.v);
 const b=x.b=run(`(()=>{const land=gsLand(P.kind,5,false,false,{planet:P,n});globalThis.L=land;return GD.createBattle({seed:5,planet:{kind:P.kind,name:'試験'},land,sides:[{faction:'empire',ai:true,role:'attack',forces:[{kind:'veh',key:'atat',n:2},{kind:'inf',name:'歩兵中隊',troops:144}],air:{sorties:0},lift:null},{faction:'rebel',ai:true,role:'defend',forces:GD.garrison('rebel',2)}]});})()`);
 const L=run('L'),uv=L.site.uv;let built=0,open=0,wrong=0;for(let i=-40;i<70;i+=2)for(let j=-40;j<70;j+=2){const X=i*100+50,Y=j*100+50,c=L.cover(X,Y),g=L.stand(X,Y);if(c){built++;assert.ok(g.tall>1.5&&g.gap>0);}else open++;const roof=G.landWith(L.site.S,()=>{G.cityWorld(K);return G.cityRoof(uv[0]-1500+X,uv[1]-1000+Y);});if(roof>1.5&&!c)wrong++;}
 assert.ok(built>150&&open>400,`${built} squares built over, ${open} open`);assert.ok(wrong<=built*.04,wrong+' roofs that hide nothing');
 // What lies about the objectives is open in the battle and in the picture.
 run('trial.ruins=null;gsTownsClear(L,b)');const r=run('trial.ruins');G.landWith(L.site.S,()=>{G.cityWorld(K);for(const [X,Y,R] of b.map.clear)for(let k=0;k<30;k++){const a=k*2.4,d=(R||165)*.97*Math.sqrt(k/30);assert.equal(G.cityRoof(uv[0]-1500+X+Math.cos(a)*d,uv[1]-1000+Y+Math.sin(a)*d,null,r),0);}});
 run('GD.start(b)');for(let i=0;i<4000&&!b.result;i++)run('GD.step(b,.5)');assert.ok(b.result||b.time>1900);for(const u of b.units)assert.ok(u.pos.every(Number.isFinite));
});
