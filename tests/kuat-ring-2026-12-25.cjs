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
test('enemy fire at the flown ship, and the battle\'s missiles, end at the ring when it is between them; beside it they come through',()=>{
 const app=fs.readFileSync(path.join(root,'js/app.js'),'utf8'),from=n=>app.slice(app.indexOf(n)),to=(n,e)=>{const s=from(n);return s.slice(0,s.indexOf(e));};
 run(`var hits=[],spaceBoltDamage=(t,d)=>hits.push(d),hullFacePoint=(t,R,c,a,b,q)=>q,spaceWorld=u=>u.at,spaceVel=()=>[0,0,0],spaceRotU=(E,u)=>u.R;${to('function hullSegmentHit(','\n//')}\n${to('function spaceBolts(','\n}\n')}\n}`);
 const i=20,o=G.yardParts(Y,i).filter(o=>o.big&&!o.m&&!o.s).sort((a,b)=>b.h[0]*b.h[2]-a.h[0]*a.h[2])[0],F=G.yardFrame(Y,i),under=G.yardOut(Y,i,[o.p[0],o.p[1]-o.h[1]-3000,o.p[2]]),over=G.yardOut(Y,i,[o.p[0],o.p[1]+o.h[1]+3000,o.p[2]]),beside=G.yardOut(Y,i,[o.p[0],9e4,o.p[2]]);
 for(const [me,foe,reach] of [[under,over,false],[beside,C.add(beside,C.mul(F[1],6000)),true]]){pose(me);assert.equal(!!trial.low,false,'far over the air');const u={id:'me',manual:true,p:trial.p,at:me,R:trial.R,shield:0};trial.battle={O:[0,0,0],E:[1,0,0,0,1,0,0,0,1],b:{units:[u],missiles:[]},me:u};run('hits.length=0');trial.fx=[];
  const l=C.len(C.sub(me,foe)),b={pos:[...foe],vel:C.mul(C.norm(C.sub(me,foe)),9000),life:9,delay:0,tt:400,target:u,dmg:{gun:400,ion:0,shot:200e-9,src:'e',from:[...foe]}};x.b=b;run('trial.vbolts=[b]');for(let k=0;k<600&&trial.vbolts.length;k++)run('spaceBolts(1/60)');assert.equal(trial.vbolts.length,0);assert.equal(run('hits.length'),reach?1:0,reach?'it strikes':'it is stopped');if(!reach)assert.ok(G.yardIn(Y,i,b.pos)[1]>=o.p[1]-1&&l>6000);
  const m={target:'me',n:1,life:5,tt:1e-6,pos:[...me]};trial.battle.b.missiles=[m];x.at=new Map([[m,[...foe]]]);run('trialGroundRounds(at)');assert.equal(m.n,reach?1:0);}
 trial.battle=null;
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
// ---------- What a hunt for faults found (2026-12-25) ----------
test('the shapes as they are drawn stay in their boxes and have the planes that are felt',()=>{
 G.YARD_SHAPES.forEach((planes,s)=>{const f=G.yardShape(s),on=planes.map(()=>0);for(let i=0;i<f.length;i+=6)planes.forEach(([x,y,z,d],k)=>{const e=x*f[i]+y*f[i+1]+z*f[i+2]-d;assert.ok(e<1e-6,`shape ${s}: a corner stands out by ${e}`);if(e>-1e-6)on[k]++;});for(let i=0;i<f.length;i+=6)assert.ok([0,1,2].every(k=>Math.abs(f[i+k])<=1+1e-6));assert.ok(on.every(n=>n>=3),`shape ${s}: every plane is drawn`);});
});
test('what stands on a face and shows over its edge is there for an eye behind the face too',()=>{
 G.yardOf(KUAT);let seen=0,gone=0;for(let i=2;i<Y.n&&seen<250;i+=11){const l=G.yardParts(Y,i),b=l.filter(q=>q.big&&!q.m&&q.s===0&&q.h[0]>5000&&q.h[2]>5000);for(const q of b.slice(0,3)){
  // Below the upper face and out to the side of the body.
  const c=[q.p[0],q.p[1]+q.h[1]-700,q.p[2]+q.h[2]+2500];if(l.some(o=>o!==q&&c.every((v,k)=>Math.abs(v-o.p[k])<o.h[k]+50)))continue;const E=G.yardOut(Y,i,c),list=[],have=new Set();for(const _ of G.yardSquares(Y,i,c,list));for(const x of list)have.add(x[1].p.join());
  const F=G.yardFace(q,0);for(let j=0;j<F.n;j++)for(let k=0;k<F.m;k++)for(const x of G.yardFit(Y,i,l.indexOf(q),0,j,k)){if(x.h[1]<250)continue;const tip=[...x.p];tip[1]+=x.h[1]*.9;const P=G.yardOut(Y,i,tip),far=C.len(C.sub(P,E));if(far>11000)continue;const z=G.yardStruck(Y,E,P);if(z&&(1-z.t)*far>120)continue;seen++;if(!have.has(x.p.join()))gone++;}}}
 assert.ok(seen>20,'masts in sight: '+seen);assert.equal(gone,0,`${gone} of ${seen} in sight are not drawn`);
});
test('close under a deck the eye stays out of it, and the aim is not taken at the eye',()=>{
 let n=0;view.eye=function(){const c=this.cam,s=Math.sin(c.ph),d=[c.r*s*Math.cos(c.th),c.r*Math.cos(c.ph),c.r*s*Math.sin(c.th)];return C.add(c.target,run('(R,v)=>trialApply(R,v)')(c.frame,d));};
 const within=P=>{const i=G.yardIndex(Y,P);return [i,(i+1)%Y.n,(i+Y.n-1)%Y.n].some(j=>{const p=G.yardIn(Y,j,P);return G.yardAbout(Y,j,p,p,false,q=>G.yardPlanes(q).every(k=>k[0]*(p[0]-q.p[0])+k[1]*(p[1]-q.p[1])+k[2]*(p[2]-q.p[2])<=k[3]));});};
 for(let i=3;i<Y.n&&n<60;i+=5)for(const q of G.yardParts(Y,i).filter(q=>q.big&&!q.m&&q.s===0&&q.h[0]>3000&&q.h[2]>3000).slice(0,3)){const P=G.yardOut(Y,i,[q.p[0]+(rnd()-.5)*q.h[0],q.p[1]-q.h[1]-215,q.p[2]+(rnd()-.5)*q.h[2]]),F=G.yardFrame(Y,i);if(within(P))continue;n++;
  pose(P,{R:run('trialFrame')(F[0],F[1]),p:{len:1600,height:430,width:900}});const r=2420,cam=view.cam={th:Math.PI,ph:1.54,r,frame:trial.R,target:C.mul(F[1],r*.2)};x.cam=cam;run('trialYardEye(cam)');const eye=C.add(trial.P,view.eye());assert.ok(!within(eye),'the eye is in the deck');x.at=eye;x.dir=F[0];assert.ok(run('trialYardAhead(at,dir,20000)')>1,'the aim');}
 assert.ok(n>30,n+' places');delete view.eye;
});
test('no building of a town stands over a river, and a long hull feels a town that only its bow is over',()=>{
 G.cityWorld(1);let towns=0,wet=0;for(let i=-60;i<60&&towns<60;i+=3)for(let j=-60;j<60&&towns<60;j+=3){const t=G.townIn(1,i,j);if(!t)continue;towns++;
  for(let a=Math.floor((t.u-t.r)/1024);a<=(t.u+t.r)/1024;a++)for(let b=Math.floor((t.v-t.r)/1024);b<=(t.v+t.r)/1024;b++){const q=G.citySquare(a,b);if(q.bare)continue;let near=false;for(let k=0;k<25&&!near;k++){G.landAt(1,(a+(k%5)/4)*1024,(b+Math.floor(k/5)/4)*1024,400);near=Math.abs(G.landAt.river)<4;}if(!near)continue;
   for(const T of G.cityThings(q))for(const [e,f] of [[0,0],[.5,.5],[-.5,.5],[.5,-.5],[-.5,-.5]]){G.landAt(1,T.u+e*T.w,T.v+f*T.d,16);if(Math.abs(G.landAt.river)<1)wet++;}}}
 assert.ok(towns>=40);assert.equal(wet,0,'corners over the river');
 let should=0,felt=0;const h=[4000,300,1000];for(let i=-14;i<14&&should<25;i++)for(let j=-14;j<14&&should<25;j++){const t=G.townIn(1,i,j);if(!t||t.r>8000)continue;const y=t.level+40;pose([0,R+y+h[1],0],{low:true,p:{len:8000,height:600,width:2000},ruins:null,cityThru:null,field:null});view.city={};view.land=null;const q=run('trialChart()');q.u=t.u-t.r*1.32;q.v=t.v;trial.R=run('trialFrame(trial.chart.a,[0,1,0])');x.bx=h;const o=run('trialCityRounds(trial.P,trial.R,bx)');let real=false;
  for(const {c,r} of o.list){const U=o.u+C.dot(c,o.q.a),W=o.v+C.dot(c,o.q.b);if(G.cityBase(U,W)===t.level&&G.cityPush(U,W,r,40,null,null,new Map()))real=true;}if(real){should++;if(run('trialCityPush(trial.P,trial.R,bx,new Map())'))felt++;}}
 assert.ok(should>10,'bows in buildings: '+should);assert.equal(felt,should);view.city=null;
});
test('a town is drawn for an eye lower than its streets, and stays razed from afar',()=>{
 const text=fs.readFileSync(path.join(root,'js/gfx.js'),'utf8'),draw=/\n  drawTowns\(m, ground, E, h\) \{[\s\S]*?\n  \}\n/.exec(text)[0],drawn=[],me={townSets:null,inst:{},gl:{createBuffer:()=>({})},cityModels:{},townState:()=>({near:[{key:'a',level:200},{key:'b',level:10}]}),drawCity:(m,g,S)=>drawn.push(S.h),dropCitySet(){},dropCity(){}};
 new Function('LAND','cityWorld','me','return ({'+draw+'}).drawTowns.call(me,{},{kind:1,air:1,a:[1,0,0]},[0,0,0],60)')(G.LAND,()=>true,me);assert.deepEqual(drawn,[-140,50],'the one 140 m over the eye as well');assert.ok(me.city);
 const land=text.slice(text.indexOf('const FS_LAND'),text.indexOf('const VS_CARS'));assert.match(land,/uniform vec4 uBurn\[/);assert.match(land,/lampK\*=1\.0-burn\.x;/);assert.match(text,/if \(K\.towns\) \(ground\.ruins\?\.fields \|\| \[\]\)/);
});
