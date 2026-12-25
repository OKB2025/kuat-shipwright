// 2026-12-25 (user「コルサントは地表を覆うビル群や交通の光点を自動生成できるようにして」「ビルは衝突判定を入れて、可能であれば破壊表現があるといいかも」; docs/atmosphere-2026-12-25.md): the city of Coruscant (js/gfx.js):
// the same buildings every time, walls and roofs that hold a hull and end a round, and what is shot or driven down of it, there and in the trial (js/app.js).
const {test}=require('node:test'),assert=require('node:assert/strict'),path=require('node:path'),trialOf=require('./helpers/walker-trial.cjs');
const root=path.resolve(process.env.KS_TEST_ROOT||path.join(__dirname,'..')),flight=trialOf(root),{C,G,run,x,trial,view,near,RADIUS}=flight,plain=v=>JSON.parse(JSON.stringify(v)),S=G.CITY.cell;
run(`SYSTEMS.coruscant.key='coruscant';SYSTEMS.coruscant.planet.kind=0;`);
// A block (id below 1000) and a tower standing free enough for a test, of the squares about the origin.
const find=(tower,ok=()=>true)=>{for(let i=0;i<60;i++)for(let j=0;j<60;j++)for(const T of G.cityThings(G.citySquare(i,j)))if(!!T.tower===tower&&ok(T))return T;assert.fail('no such building');};

test('the same place always has the same city: streets between the blocks, towers in its middle, nothing higher than the limit',()=>{
 const list=[];let towers=0,lots=0,top=0;for(let i=-20;i<20;i++)for(let j=-20;j<20;j++){const q=G.citySquare(i,j);towers+=q.towers.length;list.push(JSON.stringify(q.towers));for(const s of G.citySolids(q)){top=Math.max(top,s.top);if(!s.r){lots++;assert.ok(s.u1>s.u0&&s.v1>s.v0);assert.ok(s.u0>=i*S+G.CITY.street-.01&&s.u1<=(i+1)*S-G.CITY.street+.01,'the avenue is free');}}}
 assert.ok(towers>300&&lots>2e4,`${towers} towers, ${lots} blocks and roofs`);assert.ok(top>1200&&top<G.CITY.top,'the highest '+top);let k=0;for(let i=-20;i<20;i++)for(let j=-20;j<20;j++)assert.equal(JSON.stringify(G.citySquare(i,j).towers),list[k++]);
});
test('a round body is put out of a wall the shortest way, or onto the roof, and one in the street or in the open field is left alone',()=>{
 const T=find(false,T=>T.w>80&&T.d>80&&T.all-T.h<1),inside=G.cityPush(T.u,T.v,10,2,null);assert.ok(inside);const u=T.u+inside[0],v=T.v+inside[1],y=2+inside[2];assert.equal(G.cityPush(u,v,9.9,y,null),null,'free after it');
 const roof=G.cityPush(T.u,T.v,10,T.h-3,null);near(roof,[0,0,3.01],.02,'onto the roof');assert.equal(G.cityPush(T.u,T.v,10,T.h+1,null),null);assert.equal(G.cityPush(T.u,T.v,10,G.CITY.top+1,null),null);
 const i=T.q.i,j=T.q.j;assert.equal(G.cityPush(i*S,(j+.5)*S,20,1,null),null,'the avenue');assert.equal(G.cityPush(T.u,T.v,10,2,{u:T.u,v:T.v,r:3000}),null,'the open field of the vehicles\' trial');
});
test('a round ends on the first wall or roof in its way',()=>{
 const T=find(true,T=>T.h>700&&T.tower.kind!==2),r=(T.w+T.d)/4,y=T.h*.3,a=[T.u-r-300,T.v,Math.max(y,400)],t=G.cityStruck(a,[T.u,T.v,Math.max(y,400)],null);assert.ok(t>0&&t<1);assert.ok(a[0]+(T.u-a[0])*t<=T.u,'before its middle');
 assert.equal(G.cityStruck([T.u,T.v,G.CITY.top+5],[T.u+500,T.v,G.CITY.top+5],null),null,'above everything');const B=find(false,T=>T.all-T.h<1),d=G.cityStruck([B.u,B.v,B.h+90],[B.u,B.v,B.h-90],null);assert.ok(Math.abs(d-.5)<.06,'on the roof: '+d);
});
test('a small shot leaves a hole, more of them bring the upper part down over the side, and what is gone no longer stops anything',()=>{
 const T=find(true,T=>T.h>600&&T.tower.kind===1),ruins=G.cityRuins(),y=T.h*.6,at=[T.u-T.w*.5,T.v,y],kt=((T.w+T.d)/4)**3*.02,one=G.cityHit(ruins,at,[1,0,0],kt,false);assert.equal(one.hurt>=1,true);assert.equal(one.falls.length,0,'one shot: a hole '+one.s+' m wide');assert.equal(G.cityHeight(ruins,T),T.all);assert.ok(Math.abs(one.s-Math.cbrt(kt))<1e-9);assert.ok(Math.abs(one.deep-one.s/G.RUIN.rho)<1e-9);
 let n=1,fall=null;for(;n<80&&!fall;n++)fall=G.cityHit(ruins,at,[1,0,0],kt,false).falls.find(f=>f.T.id===T.id);assert.ok(fall&&n>2,`${n} shots bring it down`);assert.equal(fall.over,true);near([Math.abs(fall.from-y)<60?1:0],[1],0,'where it was struck');assert.ok(fall.lean[0]<-.99,'toward the side that is gone');assert.ok(G.cityHeight(ruins,T)<=y+30);
 assert.ok(G.cityPush(T.u,T.v,10,T.h*.8,null));assert.equal(G.cityPush(T.u,T.v,10,Math.max(T.h*.8,500),null,ruins),null,'the air where its top was');let t=0,last=.1;const seen=[];while(ruins.falls.length&&t<60){for(const e of G.cityFallStep(ruins,1/30))seen.push(e.k);const f=ruins.falls.find(f=>f.T===T);if(f){assert.ok(f.tilt>=last-1e-9);last=f.tilt;}t+=1/30;}
 assert.ok(t>4&&t<40,'its fall takes '+t+' s');assert.ok(seen.includes('crash')&&seen.includes('dust'));assert.ok(ruins.heaps.length>=1);
});
test('a building struck at its foot comes down on itself and leaves a heap; a great shot clears the ground; another flight begins with the whole city',()=>{
 const T=find(false,T=>T.h>60&&T.h<140&&T.w>40&&T.w<90&&T.d>40&&T.d<90),ruins=G.cityRuins(),out=G.cityHit(ruins,[T.u,T.v,8],[0,0,-1],(T.w*.9)**3*.6,true),f=out.falls.find(f=>f.T.id===T.id);assert.ok(f);assert.equal(f.over,false);for(let i=0;i<30*30&&ruins.falls.length;i++)G.cityFallStep(ruins,1/30);assert.equal(ruins.falls.length,0);const left=G.cityHeight(ruins,T);assert.ok(left<14,'what is left is '+left+' m high');assert.ok(ruins.heaps.length>0);
 const big=G.cityHit(ruins,[T.u,T.v,0],[0,0,-1],1e9,true);assert.ok(big.field.r>=G.RUIN.raze&&big.field.r<=G.RUIN.most);assert.equal(G.cityPush(T.u,T.v,30,1,null,ruins),null);assert.equal(G.cityStruck([T.u-200,T.v,30],[T.u+200,T.v,30],null,ruins),null);assert.ok(G.cityHeight(null,T)===T.all,'the city itself is not changed');assert.equal(G.cityHit(ruins,[0,0,0],[0,0,-1],0,true),null);
 // However much is shot at, no more is kept than the limits say.
 const many=G.cityRuins();for(let k=0;k<900;k++)G.cityHit(many,[k*37%9000,k*91%9000,30],[0,0,-1],4e4,true);for(let i=0;i<900;i++)G.cityFallStep(many,1/20);assert.ok(many.own.length<=G.RUIN.own&&many.heaps.length<=G.RUIN.heaps&&many.fields.length<=G.RUIN.fields,`${many.own.length} ${many.heaps.length}`);
});

test('what is solid of a tower is what is drawn of it: a level ray ends where the drawn walls are',()=>{
 // The drawn model of each kind, turned and stretched as the program does it, struck by level rays; the solid bodies by the same. (2026-12-25, bug hunt: bullets and arches were drawn flatter than they are solid, and the shafts under a dish or a dome wider.)
 const kinds=[];for(let i=0;i<60;i++)for(let j=0;j<60;j++)for(const [k,t] of G.citySquare(i,j).towers.entries())kinds[t.kind]=kinds[t.kind]||{q:G.citySquare(i,j),t,k};assert.equal(kinds.filter(Boolean).length,8);
 for(const {q,t,k} of kinds){const V=G.cityMesh(t.kind,true),c=Math.cos(t.a),n=Math.sin(t.a),P=[];for(let i=0;i<V.length;i+=8){const a=V[i]*t.w,b=V[i+2]*t.d;P.push([t.u+c*a+n*b,V[i+1]*t.h,t.v+c*b-n*a]);}
  const reach=t.w+t.d,alone=G.cityRuins();let ghosts=0,gaps=0,all=0,worst=0;for(let i=-3;i<=3;i++)for(let j=-3;j<=3;j++)for(const o of G.cityThings(G.citySquare(q.i+i,q.j+j)))if(o.id!==1000+k||i||j){G.cityOwn(alone,o);const e=alone.squares.get(o.q.key);e.cut.set(o.id,0);e.solids=null;}// the tower by itself
  for(let e=0;e<24;e++)for(let g=0;g<24;g++){const a=e*Math.PI/12+.1,y=(g+.5)/24*t.h*.97,o=((g*7+e*5)%24/24-.5)*t.w*.9,dir=[Math.cos(a),Math.sin(a)],from=[t.u-dir[0]*reach-dir[1]*o,y,t.v-dir[1]*reach+dir[0]*o];let drawn=Infinity,solid=Infinity;
   for(let i=0;i<P.length;i+=3){const A=P[i],B=P[i+1],D=P[i+2],E=C.sub(B,A),F=C.sub(D,A),h=C.cross([dir[0],0,dir[1]],F),det=C.dot(E,h);if(Math.abs(det)<1e-9)continue;const s=C.sub(from,A),u=C.dot(s,h)/det;if(u<0||u>1)continue;const m=C.cross(s,E),v=(dir[0]*m[0]+dir[1]*m[2])/det;if(v<0||u+v>1)continue;const l=C.dot(F,m)/det;if(l>0)drawn=Math.min(drawn,l);}
   const hit=G.cityStruck([from[0],from[2],y],[from[0]+dir[0]*2*reach,from[2]+dir[1]*2*reach,y],null,alone);if(hit!=null)solid=hit*2*reach;all++;if(solid<Infinity&&drawn===Infinity)ghosts++;else if(drawn<Infinity&&solid===Infinity)gaps++;else if(drawn<Infinity)worst=Math.max(worst,Math.abs(solid-drawn)/t.w);}
  assert.ok(ghosts<=all*.025&&gaps<=all*.03&&worst<.4,`kind ${t.kind}: of ${all} lines ${ghosts} end where nothing is drawn, ${gaps} pass through, at most ${worst} of its width apart`);}
});
test('a cleared field stays clear also after four more; a little off the top is just that; what is coming down is never forgotten',()=>{
 // 2026-12-25, bug hunt.
 const T=find(false,T=>T.w>60&&T.d>60&&T.h>60),r=G.cityRuins();G.cityHit(r,[T.u,T.v,0],[0,0,-1],1e9,true);assert.ok(G.cityHeight(r,T)<2);for(let k=1;k<=5;k++)G.cityHit(r,[T.u+k*40000,T.v,0],[0,0,-1],1e9,true);assert.ok(r.fields.length<=G.RUIN.fields);assert.ok(G.cityHeight(r,T)<2,'it stands again: '+G.cityHeight(r,T));
 const B=find(false,T=>T.h>150&&T.all-T.h<1),q=G.cityRuins();G.cityFell(q,B,B.h-8,[0,1,0]);assert.ok(Math.abs(G.cityHeight(q,B)-(B.h-8))<1e-9,'8 m off its top leave '+G.cityHeight(q,B));assert.equal(q.falls.length,0);
 const m=G.cityRuins();let n=0;for(let i=0;i<40&&n<200;i++)for(let j=0;j<40&&n<200;j++)for(const t of G.cityThings(G.citySquare(i,j))){if(n>=200||t.h<60)continue;G.cityFell(m,t,t.h*(n%2?.7:.2),[1,0,0]);n++;}assert.ok(m.falls.length<=G.RUIN.falls);for(const f of m.falls)assert.ok(m.own.includes(f.o),'a falling one is kept');let up=0;for(let i=0;i<40*60&&m.falls.length;i++){const was=new Map(m.falls.map(f=>[f,G.cityHeight(m,f.T)]));G.cityFallStep(m,1/60);for(const [f,h] of was)up=Math.max(up,G.cityHeight(m,f.T)-h);}assert.ok(up<.01,'nothing grows again: '+up);assert.equal(m.falls.length,0);
});

// ---- in the trial ----
run('var fxGreat=()=>{},fxBlast=()=>{},fxPuff=()=>{};');
const fly=(u,v,h,V,o={})=>{Object.assign(trial,{on:true,ground:false,low:true,sysKey:'coruscant',P:[0,RADIUS+h,0],V,R:[1,0,0,0,1,0,0,0,1],p:{len:60,height:16,width:30,mass:2e4,propulsion:{massKg:2e7}},asset:{geometry:{center:[0,0,0],bounds:[-30,-8,-15,30,8,15]}},chart:null,ruins:null,cityThru:null,field:null,turrets:[],warn:'',fx:[],puffs:[],...o});view.city={};view.land=null;const q=run('trialChart()');q.u=u;q.v=v;return q;};
test('a ship in the trial stops at a wall and rests on a roof; heavy and fast enough it goes through and leaves a hole',()=>{
 const T=find(false,T=>T.w>120&&T.d>120&&T.all-T.h<1&&T.h>60);let q=fly(T.u,T.v,T.h+4,[0,-9,0]);run('trialCityHold()');near([C.len(trial.P)-RADIUS],[T.h+8],1.2,'its keel on the roof');assert.ok(trial.V[1]>-.01);assert.match(trial.warn,/ビルの上/);
 const way=C.mul(q.a,1),from=[T.u-T.w/2-24,T.v];fly(...from,30,[0,0,0]);trial.V=C.mul(run('trial.chart.a'),6);trial.R=run('trialFrame(trial.chart.a,[0,1,0])');run('trialCityHold()');assert.ok(C.dot(trial.V,trial.chart.a)<.01,'slowly: it stops');assert.match(trial.warn,/ビルに接触/);assert.equal(trial.ruins,null,'and nothing breaks');
 fly(...from,30,[0,0,0]);trial.V=C.mul(run('trial.chart.a'),400);trial.R=run('trialFrame(trial.chart.a,[0,1,0])');run('trialCityHold()');const left=C.dot(trial.V,trial.chart.a);assert.match(trial.warn,/ビルに衝突|ビルに接触/);assert.ok(trial.ruins?.squares.size>0,'the wall is stove in');assert.ok(left<400);assert.ok(way);
 const hard=left;fly(...from,30,[0,0,0],{p:{len:60,height:16,width:30,mass:2e7,propulsion:{massKg:2e10}}});trial.V=C.mul(run('trial.chart.a'),400);trial.R=run('trialFrame(trial.chart.a,[0,1,0])');run('trialCityHold()');const heavy=C.dot(trial.V,trial.chart.a);assert.ok(heavy>380&&heavy>hard,`a thousand times as heavy: ${heavy} m/s are left, ${hard} before`);assert.ok(trial.cityThru.size>0,'it is inside');
});
test('a round that ends in the city wounds the building, less so after much air, and nothing of it is kept on another map',()=>{
 const T=find(false,T=>T.w>100&&T.d>100&&T.all-T.h<1&&T.h>60);const shot=(airT)=>{fly(T.u,T.v,T.h+400,[0,0,0]);x.b={prev:[0,RADIUS+T.h+60,0],pos:[0,RADIUS+T.h-60,0],vel:[0,-3000,0],tt:200e-9*1e0,airT,rule:{shotKt:200},life:1};run('trialCityCut(b)');assert.equal(x.b.bld,true);near([C.len(x.b.pos)-RADIUS],[T.h],14,'on the roof');run('trialCityStrike(b)');const e=trial.ruins.squares.get(T.q.key),o=e.own.get(T.id);return o.wounds[0][3];};
 const near0=shot(0),far=shot(8e3);assert.ok(near0>1&&far<near0*.75,`${near0} → ${far}`);assert.ok(run('trialRuins()'));// (2026-12-25, bug hunt: a climb of more than 20 km began the map anew, so the ship came back to another city. The map now goes along however far the way was; only another world, or the end of the flight, begins it anew.)
 const was=plain(run('trialChart()'));trial.P=C.mul(C.norm([1e6,RADIUS,2e5]),RADIUS+3e5);run('trialChart()');trial.P=was.P;const back=plain(run('trialChart()'));near([back.u,back.v],[was.u,was.v],.5,'back over the same place');assert.ok(run('trialRuins()'),'and over what was shot there');run("SYSTEMS.other={...SYSTEMS.coruscant,key:'other'};trial.sysKey='other';trialChart()");assert.equal(run('trialRuins()'),undefined,'a jump: another map, a whole city');trial.sysKey='coruscant';
});
