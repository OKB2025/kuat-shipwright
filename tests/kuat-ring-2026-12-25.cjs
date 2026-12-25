// 2026-12-25 (user「クアットの造船リングや都市地形も」; docs/kuat-ring-2026-12-25.md): the shipyard ring about Kuat as a thing of its own (js/gfx.js YARD): the same bodies every time, a ring that closes, faces that hold a hull and end a round;
// and the towns on a world with land (TOWN): levelled ground, buildings on it, streets of the city's own kind.
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),trialOf=require('./helpers/walker-trial.cjs');
const root=path.resolve(process.env.KS_TEST_ROOT||path.join(__dirname,'..')),flight=trialOf(root),{C,G,run,x,trial,view,near}=flight,plain=v=>JSON.parse(JSON.stringify(v)),R=5.2e6,KUAT={radius:R,axis:[.2,.95,.24],yard:1.205};
const Y=G.yardOf(KUAT),rnd=(()=>{let s=11;return()=>(s=(s*16807)%2147483647)/2147483647;})();
run(`SYSTEMS.kuat={key:'kuat',name:'クワット',planet:{radius:${R},kind:1,axis:[.2,.95,.24],ring:[1.16,1.25]},sun:[-.384,.5,.776],altitude:180000};SYSTEMS.bare={key:'bare',name:'環なし',planet:{radius:${R},kind:2,axis:[0,1,0]},sun:[1,0,0],altitude:180000};view.yardOn=p=>p.yard>1;`);
const pose=(P,o={})=>{Object.assign(trial,{on:true,ground:false,sysKey:'kuat',P:[...P],V:[0,0,0],R:[1,0,0,0,1,0,0,0,1],p:{len:300,height:80,width:120},asset:{geometry:{center:[0,0,0],bounds:[-150,-40,-60,150,40,60]}},planetGone:null,jump:null,yardWas:null,warn:'',chart:null,turrets:[],...o});};

test('a body with a ring has one, one without has none; its stretches close about the planet and each is made the same every time',()=>{
 assert.equal(G.yardOf({radius:R,yard:0}),null);assert.equal(G.yardOf(null),null);assert.ok(Math.abs(Y.n*Y.L-2*Math.PI*Y.r0)<1e-3);
 for(const i of [0,17,Y.n-1]){const q=[.4*Y.L,-3000,900],P=G.yardOut(Y,i,q);near(G.yardIn(Y,i,P),q,1e-4);assert.equal(G.yardIndex(Y,P),i);}
 // The end of one stretch is the beginning of the next.
 const a=G.yardOut(Y,Y.n-1,[Y.L/2,0,0]),b=G.yardOut(Y,0,[-Y.L/2,0,0]);assert.ok(C.len(C.sub(a,b))<Y.L*.03);
 const first=plain(G.yardParts(Y,5));G.yardOf({radius:R,axis:[0,1,0],yard:1.3});const again=G.yardOf(KUAT);assert.deepEqual(plain(G.yardParts(again,5)),first);assert.ok(first.length>10);
 // The things on a face are kept by its square (j, k), each below 64 (yardFit): no body may be longer than that, on any world with a ring.
 for(const [r,k] of [[5.2e6,1.205],[5.7e6,1.17],[6.1e6,1.165],[4.4e6,1.18]]){const y=G.yardOf({radius:r,axis:[.2,.95,.24],yard:k});let most=0;for(let i=0;i<y.n;i++)for(const o of G.yardParts(y,i))most=Math.max(most,...o.h);assert.ok(2*most/G.YARD.fit<64,r+': '+most);}G.yardOf(KUAT);
 for(let i=0;i<Y.n;i+=7)for(const o of G.yardParts(again,i)){assert.ok([...o.p,...o.h].every(Number.isFinite)&&o.h.every(h=>h>0));assert.ok(Math.abs(o.p[1])+o.h[1]<=G.YARD.high*1.3&&Math.abs(o.p[2])<=G.YARD.wide,JSON.stringify(o));}
});
test('its faces hold a round body out of them, the shortest way, and a straight path ends on the first of them',()=>{
 const Y=G.yardOf(KUAT);let held=0,struck=0;
 for(let k=0;k<400;k++){const i=Math.floor(rnd()*Y.n),list=G.yardParts(Y,i).filter(o=>o.big&&!o.m&&!o.s),o=list[Math.floor(rnd()*list.length)];if(!o)continue;
  const P=G.yardOut(Y,i,o.p.map((v,j)=>v+(rnd()*2-1)*o.h[j]*.9)),by=G.yardPush(Y,P,20);assert.ok(by,'in the middle of a body it is pushed');held++;assert.ok(by.every(Number.isFinite));
  // From outside the ring towards the middle of the body: it ends before it.
  const away=G.yardOut(Y,i,[o.p[0],90000,o.p[2]]),t=G.yardStruck(Y,away,G.yardOut(Y,i,o.p));assert.ok(t&&t.t>0&&t.t<1&&Math.abs(C.len(t.n)-1)<1e-6);struck++;}
 assert.ok(held>200&&struck>200);
 for(let i=0;i<Y.n;i++)for(const o of G.yardParts(Y,i))assert.ok(Math.abs(o.p[0])+o.h[0]<Y.L/2+G.YARD.over,'one that stands out over the end of its stretch is looked for from the next one');
 assert.equal(G.yardPush(Y,[0,0,0],100),null);assert.equal(G.yardStruck(Y,G.yardOut(Y,3,[0,2e5,0]),G.yardOut(Y,3,[5e4,2e5,0])),null);
});
test('a ship that flies into the ring is stopped at it, without going through at any speed, and is told so; its rounds end there',()=>{
 pose([0,R+2e5,0]);assert.ok(run('trialYardOf()'));pose([0,R+2e5,0],{sysKey:'bare'});assert.equal(run('trialYardOf()'),null);pose([0,R+2e5,0],{planetGone:'kuat'});assert.equal(run('trialYardOf()'),null,'gone with its planet');
 const Y=G.yardOf(KUAT),i=20,o=G.yardParts(Y,i).filter(o=>o.big&&!o.m&&!o.s).sort((a,b)=>b.h[0]*b.h[2]-a.h[0]*a.h[2])[0],F=G.yardFrame(Y,i),far=G.yardOut(Y,i,[o.p[0],70000,o.p[2]]);
 for(const speed of [300,8000,60000]){pose(far,{V:C.mul(F[1],-speed)});x.dt=1/30;let n=0;while(n++<9000/Math.max(1,speed/300)&&!trial.warn.includes('接触')){trial.warn='';trial.P=C.add(trial.P,C.mul(trial.V,1/30));run('trialYardHold(dt)');}
  assert.equal(trial.warn,'造船リングに接触','at '+speed);assert.ok(G.yardIn(Y,i,trial.P)[1]>o.p[1],'not through it at '+speed);assert.ok(C.dot(trial.V,F[1])>-1,'its speed into it is gone');}
 x.b={prev:far,pos:G.yardOut(Y,i,[o.p[0],-70000,o.p[2]]),life:1,vel:C.mul(F[1],-1e5)};run('trialYardCut(b)');assert.equal(x.b.yard,true);assert.ok(G.yardIn(Y,i,x.b.pos)[1]>=o.p[1]-1);
 x.b={prev:[0,R+2e5,0],pos:[0,R+3e5,0],life:1,vel:[0,1e5,0]};run('trialYardCut(b)');assert.equal(x.b.yard,undefined);
});
test('the start 「造船リング」 is free of every body, beside the ring; without a ring there is none',()=>{
 pose([0,R+2e5,0]);const q=run('trialYardStart(trialSys())');assert.ok(q);assert.equal(G.yardPush(G.yardOf(KUAT),q.P,300),null);assert.ok(G.yardOff(G.yardOf(KUAT),q.P)<3e4);near([C.dot(q.R.slice(0,3),q.R.slice(3,6)),C.len(q.R.slice(0,3))],[0,1],1e-9);
 pose([0,R+2e5,0],{sysKey:'bare'});assert.equal(run('trialYardStart(trialSys())'),null);assert.match(fs.readFileSync(path.join(root,'js/app.js'),'utf8'),/\{k:'yard',ring:true,name:'造船リング'\}/);
});
test('a world with land has towns on ground made level; Coruscant and the desert have none of them, and Coruscant stays as it was',()=>{
 const list=[];for(let i=-14;i<14;i++)for(let j=-14;j<14;j++){const t=G.townIn(1,i,j);if(t)list.push(t);}assert.ok(list.length>50&&list.length<500,'of 784 fields '+list.length);assert.ok(list.some(t=>t.six)&&list.some(t=>!t.six));
 assert.equal(G.cityWorld(6),false);assert.equal(G.cityWorld(1),true);assert.deepEqual(plain(G.townIn(1,list[0].i??Math.floor(list[0].u/G.TOWN.cell),list[0].j??Math.floor(list[0].v/G.TOWN.cell))),plain(list[0]));
 let buildings=0,tall=0;for(const t of list.slice(0,14)){assert.ok(t.r>=G.TOWN.least*.99&&t.r<=G.TOWN.most);
  for(let k=0;k<12;k++){const a=k*Math.PI/6;for(const f of [.2,.6]){const u=t.u+Math.cos(a)*t.r*f,v=t.v+Math.sin(a)*t.r*f,h=G.landAt(1,u,v,16);if(Math.abs(G.landAt.river)>1.5)assert.ok(Math.abs(h-t.level)<.01,'level '+h+' '+t.level);else assert.ok(h<=t.level+.01);}}
  for(let a=Math.floor((t.u-t.r)/1024);a<=(t.u+t.r)/1024;a++)for(let b=Math.floor((t.v-t.r)/1024);b<=(t.v+t.r)/1024;b++){const q=G.citySquare(a,b);if(q.bare)continue;for(const T of G.cityThings(q)){buildings++;tall=Math.max(tall,T.all);assert.ok(Math.hypot(T.u-t.u,T.v-t.v)<t.r*1.2,'within the town');assert.ok(T.all<1600);}}
  assert.equal(G.cityBase(t.u,t.v),t.level);assert.ok(G.citySquare(Math.floor((t.u+t.r*2)/1024),Math.floor(t.v/1024)).bare,'open country outside');}
 assert.ok(buildings>5000&&tall>200,buildings+' '+tall);
 // Paths 12 m over the streets, beside the avenues: nearly all of them end on a building; none 3 km up does.
 let ends=0;for(const t of list){const at=h=>G.cityLine([t.u-9000,t.v+150,t.level+h],[t.u+9000,t.v+150,t.level+h],null,null),w=at(12);if(w!=null){ends++;assert.ok(w>0&&w<1);}assert.equal(at(3000),null);}assert.ok(ends>list.length*.85,ends+' of '+list.length);const t=list[0];
 G.cityWorld(0);assert.equal(G.cityBase(t.u,t.v),0);assert.ok(!G.citySquare(3,4).bare);
});
test('in a town a ship stops at a wall, one over its streets rests on no roof that is not there, and a round wounds the building it ends in',()=>{
 G.cityWorld(1);let t=null;for(let i=-14;i<14&&!t;i++)for(let j=-14;j<14&&!t;j++)t=G.townIn(1,i,j);let T=null;const a0=Math.floor((t.u-t.r)/1024),b0=Math.floor((t.v-t.r)/1024);
 // A block with an open way to its west wall, 60 m of it at least.
 for(let a=a0;a<a0+12&&!T;a++)for(let b=b0;b<b0+12&&!T;b++){const q=G.citySquare(a,b);if(q.bare)continue;for(const B of G.cityThings(q))if(!B.tower&&B.all>45&&!G.cityPush(B.u-B.w/2-60,B.v,40,30,null,null)&&G.cityStruck([B.u-B.w/2-60,B.v,30],[B.u,B.v,30],null,null)!=null){T=B;break;}}
 assert.ok(T,'a wall to fly at');const fly=(u,v,h,o={})=>{pose([0,R+t.level+h,0],{low:true,p:{len:60,height:16,width:30,mass:2e4,propulsion:{massKg:2e7}},asset:{geometry:{center:[0,0,0],bounds:[-30,-8,-15,30,8,15]}},ruins:null,cityThru:null,field:null,fx:[],puffs:[],...o});view.city={};view.land=null;const q=run('trialChart()');q.u=u;q.v=v;};
 fly(T.u-T.w/2-24,T.v,30);assert.equal(run('trialCityOn()'),true);near([run('trialStreetAt(trial.P)')[2]],[30],1e-3,'over the street');trial.V=C.mul(run('trial.chart.a'),6);trial.R=run('trialFrame(trial.chart.a,[0,1,0])');run('trialCityHold()');assert.match(trial.warn,/ビルに接触/);assert.ok(C.dot(trial.V,trial.chart.a)<.01);assert.equal(trial.ruins,null);
 fly(T.u-T.w/2-60,T.v,30);const q=trial.chart,b={prev:[...trial.P],pos:C.add(trial.P,C.mul(q.a,T.w/2+60)),vel:C.mul(q.a,9000),life:1,tt:200e-9,rule:{shotKt:200}};x.b=b;run('trialCityCut(b)');assert.ok(b.gnd||b.city,'it ends there: '+Object.keys(b));const end=run('trialStreetAt(b.pos)');assert.ok(Math.abs(end[0]-(T.u-T.w/2))<T.w*.5&&end[0]<T.u,'at the wall');
 run('trialCityStrike(b)');assert.ok(trial.ruins?.own.length||trial.ruins?.squares.size,'the building has a wound');
 pose([0,R+3000,0],{sysKey:'coruscant',low:true});view.city={};run('SYSTEMS.coruscant.key="coruscant";SYSTEMS.coruscant.planet.kind=0');assert.equal(run('trialCityOn()'),true);assert.ok(!G.citySquare(3,4).bare,'and Coruscant is all city');view.city=null;
});
test('after a flight over another world Coruscant is itself again: a flight that begins there does so over the towers under it',()=>{
 run('SYSTEMS.coruscant.key="coruscant";SYSTEMS.coruscant.planet.kind=0');const S=G.CITY.cell,RC=flight.RADIUS;G.cityWorld(0);let T=null;for(let i=0;i<200&&!T;i++)for(let j=0;j<40&&!T;j++)T=G.citySquare(i,j).towers.find(t=>t.h>1900)||null;assert.ok(T,'a tower of more than 1,900 m');
 const lat=T.v/RC,lon=T.u/RC;x.p0=C.mul([Math.cos(lat)*Math.cos(lon),Math.sin(lat),Math.cos(lat)*Math.sin(lon)],RC+1500);view.gl={};pose([0,RC,0],{sysKey:'coruscant'});G.cityWorld(1);assert.ok(G.citySquare(3,4).bare,'the towns of Kuat are asked for');
 const at=run('trialLandStart(SYSTEMS.coruscant,p0)');assert.ok(C.len(at)-RC>T.h+40,`${C.len(at)-RC} over ${T.h}`);assert.ok(!G.citySquare(3,4).bare);
 // The renderer sets it with every picture, lets go of another world's city, and leaves Coruscant's behind when a flight ends.
 const text=fs.readFileSync(path.join(root,'js/gfx.js'),'utf8');assert.match(text,/cityWorld\(ground\.kind \|\| 0\); if \(this\.city && this\.cityOf !== cityLand\) this\.dropCity\(\);[^\n]*const city = this\.cityState\(/);assert.match(text,/dropWorld\(\) \{[^\n]*this\.dropYard\(\); cityWorld\(0\); \}/);delete view.gl;
});
