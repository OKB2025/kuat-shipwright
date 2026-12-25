'use strict';
// 2026-12-26 (user「AT-STのこの歩き方も出来るようにして」, with a recording): how a walker on two legs goes (js/core.js MOTION.pair and Motion). The walker of these tests is built here, of ordinary parts in round measures: legs that bend
// forward at a knee behind the hip, a second joint low on the shank, an ankle, a flat foot, and a head on a mount. What is measured is read from the poses the game draws, never from the walk's own bookkeeping alone.
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('fs'),path=require('path'),vm=require('vm');
const {smallWalker,settled}=require('./helpers/small-walker.cjs');
const x=vm.createContext({console,performance,structuredClone,setTimeout,clearTimeout,TextEncoder,TextDecoder});for(const f of ['data/reference.js','data/imperial2.js','data/fleet.js','js/core.js'])vm.runInContext(fs.readFileSync(path.join(__dirname,'..',f),'utf8'),x,{filename:f});
const C=vm.runInContext('Core',x),M=C.Motion,RAD=Math.PI/180,plain=v=>JSON.parse(JSON.stringify(v)),near=(a,b,e,s)=>a.forEach((v,i)=>assert.ok(Math.abs(v-b[i])<=e,`${s||''} [${i}] ${v}, not ${b[i]}`));

// size: the same vehicle larger or smaller. foot: [length, width] of the soles, z: how far their middles stand from the centre line (as built .1 m apart). Hips 6 m up, knees 1 m lower and 1.5 m behind them, a joint on the shank 2.2 m up, ankles 1.2 m up.
function strider({size:k=1,foot=[2.4,1.4],z:out=.75,name='二脚の歩行車'}={}){
 const s=C.newShip({...C.HULLS.block,L:2.4*k,W:1.2*k,H:1.4*k},name,'vehicle');s.zoning='parts';s.zoningVersion=1;C.ensurePrimaryHull(s,{newDesign:true}).c=[3*k,6.3*k,0];let id=s.nextId;const v=a=>a.map(q=>q*k);
 const disc=(kind,c,d,n,motion)=>{s.parts.push({id:id++,k:kind,c:v(c),s:v([d,d,.25]),form:'cylinder',taper:0,exterior:true,surfaceNormal:n,...(motion?{motion}:{})});return id-1;},box=(c,[a,b,w])=>{s.parts.push({id:id++,k:'struct',c:v(c),s:v([a,w,b])/* length, width, height */,form:'box',taper:0,exterior:true});return id-1;};
 // Ranges are said for the side the disc looks to: a port joint counts its turns the other way round.
 const legs=[1,-1].map(z=>{const n=[0,0,z],r=(lo,hi)=>z>0?{lo,hi}:{lo:-hi,hi:-lo},at=.75*z,hip=disc('actuator',[3,6,at],.8,n,r(-35,30)),thigh=box([2.25,5.5,at],[1.4,.4,.25]),knee=disc('actuator',[1.5,5,at],.6,n,r(-45,45)),shin=box([1.85,3.6,at],[.3,2.4,.25]),low=disc('actuator',[2.2,2.2,at],.4,n,r(-45,45)),shank=box([2.7,1.65,at],[1,1.1,.25]),ankle=disc('actuator',[3,1.2,at],.4,n,r(-40,40)),sole=box([3.2,.2,out*z],[foot[0],.4,foot[1]]);return {z,hip,thigh,knee,shin,low,shank,ankle,sole};});
 const neck=disc('traverse',[3,7.1,0],.8,[0,1,0],{left:45,right:45,up:6,down:7}),head=box([3.2,7.9,0],[2.2,1.4,1.6]);s.parts.find(p=>p.id===neck).motion.members={parts:[head],fits:[]};
 s.groups=legs.flatMap(l=>[[l.hip,l.thigh],[l.knee,l.shin],[l.low,l.shank],[l.ankle,l.sole]]).map(parts=>({id:id++,parts,fits:[],groups:[]}));s.nextId=id;return {s,legs,neck,head,k,foot,out,part:i=>s.parts.find(p=>p.id===i)};
}
// The walker on its ground: go() moves it on as its steps say and looks at every pose: x ahead, z to starboard, a its turn to port. see(t, frame) is told what each foot, hip and link is doing.
function ground(w,W){
 const g={x:0,z:0,a:0,t:0},legs=w.rig.legs,[fl,fw]=W.foot.map(q=>q*W.k/2),down=legs.map(()=>null),side=l=>l.side;
 const spot=(q,link,p)=>{const b=M.at(q.body,link==null?p:M.at(q.links[link],p)),X=b[0]-w.c[0],Z=b[2]-w.c[2],c=Math.cos(g.a),s=Math.sin(g.a);return [g.x+X*c+Z*s,b[1]-w.c[1],g.z-X*s+Z*c];};
 g.go=(seconds,{dt=1/60,go=1,turn=0,see}={})=>{
  const o={up:0,slip:0,toe:0,sink:0,err:0,over:0,most:0,both:0,frames:0,meet:0};let last=null;
  for(let n=Math.round(seconds/dt);n>0;n--){const d=M.step(w,dt,go,turn),c=Math.cos(g.a),s=Math.sin(g.a);g.x+=d.ahead*c+d.side*s;g.z+=d.side*c-d.ahead*s;g.a+=d.turn;g.t+=dt;const q=M.pose(w),feet=[];let air=0;o.frames++;
   legs.forEach((l,i)=>{const id=l.ids[l.ids.length-1],f=w.feet[i],y=f.y||0,c=l.foot.c,at=[[1,1],[1,-1],[-1,-1],[-1,1]].map(([a,b])=>spot(q,id,[c[0]+a*fl,c[1],c[2]+b*fw]));feet.push(at);for(const p of at)o.sink=Math.max(o.sink,y-p[1]);
    if(f.p>=0)air++;if(f.p>=w.law.toe)down[i]=null;else{/* it stands, or stands on its toe yet */if(!down[i])down[i]=at;for(const j of [0,1]){o.slip=Math.max(o.slip,Math.hypot(at[j][0]-down[i][j][0],at[j][2]-down[i][j][2]));o.toe=Math.max(o.toe,Math.abs(at[j][1]-y));}}});
   if(apart(feet[0],feet[1])<=0)o.meet++;o.up=Math.max(o.up,air);if(!air)o.both++;o.err=Math.max(o.err,q.err);
   w.rig.links.forEach((l,i)=>{if(l.kind!=='joint')return;o.over=Math.max(o.over,l.lo-q.ang[i],q.ang[i]-l.hi);if(last)o.most=Math.max(o.most,Math.abs(q.ang[i]-last[i])/dt);});last=q.ang;see?.(g.t,{q,feet,d,spot:(link,p)=>spot(q,link,p)});}
  o.both/=o.frames;return o;};
 return g;
}
// How far two rectangles seen from above stand apart along the best of their own axes (0 or less: they overlap).
function apart(a,b){let best=-Infinity;for(const [p,q]of [[a[0],a[1]],[a[1],a[2]],[b[0],b[1]],[b[1],b[2]]]){const n=[p[2]-q[2],q[0]-p[0]],l=Math.hypot(...n)||1,on=r=>r.map(v=>(v[0]*n[0]+v[2]*n[1])/l),A=on(a),B=on(b);best=Math.max(best,Math.min(...A)-Math.max(...B),Math.min(...B)-Math.max(...A));}return best;}
const fine=(q,name,more={})=>{const {slip=.01,sink=.01,err=.005}=more;assert.ok(q.slip<slip&&q.toe<.01&&q.sink<sink&&q.err<err,`${name}: a standing toe slides ${q.slip} m and leaves the ground by ${q.toe} m, a foot goes ${q.sink} m into it, a leg misses its foot by ${q.err} m`);assert.ok(q.up<=1,name+': both feet are off the ground');assert.ok(q.over<1e-6,`${name}: a joint is ${q.over}° past its stop`);assert.equal(q.meet,0,name+': the feet run into each other');};

test('two legs go by the walk of the two-legged recording, any other number by the four-legged one, whatever the design is called',()=>{
 const W=strider(),r=M.rig(W.s),w=M.walker(r),P=C.MOTION.pair;assert.equal(r.why,'');assert.equal(r.legs.length,2);assert.equal(w.law,P);assert.ok(Math.abs(w.h-6)<1e-9);
 near([w.period,w.stride],[2*Math.sqrt(6/5.89),P.stride*6],1e-9,'a cycle of 2.0 s at 5.89 m, by the square root of the height');assert.equal(M.walker(M.rig(smallWalker(C).s)).law,C.MOTION.walk);
 // Nothing but the shape counts: another name, other numbers of the parts, the same vehicle twice as large.
 const figures=w=>[w.stride/w.h,w.period/Math.sqrt(w.h),w.turn*Math.sqrt(w.h),w.shift/w.h,w.rough/w.h];near(figures(M.walker(M.rig(strider({name:'AT-ST'}).s))),figures(w),1e-12);near(figures(M.walker(M.rig(strider({size:2}).s))),figures(w),.02,'twice as large');
 assert.deepEqual(plain(C.walkFigures(W.s)),{legs:2,strideM:w.stride,periodS:w.period,speedMps:w.speed,turnDegS:w.turn/M.RAD});
});

test('the walk of the recording: heel first, over the toe; a quick step and a pause on both feet; the shank swings from ahead to behind; hips that lean and a head that stays level',()=>{
 for(const dt of [1/60,1/30]){
  const W=strider(),w=M.walker(M.rig(W.s)),g=ground(w,W),legs=w.rig.legs,name=`steps of ${dt.toFixed(3)} s`;fine(g.go(8,{dt}),name+', first steps');
  const seen=[],P=l=>l.P,shank=(f,l)=>{const a=f.spot(l.hinges[1],P(l)[1]),b=f.spot(l.hinges[1],P(l)[2]);return Math.atan2(b[0]-a[0],a[1]-b[1])/RAD;/* ° ahead of the plumb line */},thigh=(f,l)=>{const a=f.spot(l.hinges[0],P(l)[0]),b=f.spot(l.hinges[0],P(l)[1]);return Math.atan2(a[1]-b[1],a[0]-b[0])/RAD;/* ° below the level */};
  const head=w.rig.links.findIndex(l=>l.id===W.neck),q=g.go(3*w.period,{dt,see:(t,f)=>seen.push({t,body:f.spot(null,[3,6,0])[1],speed:f.d.ahead/dt,p:w.feet.map(o=>o.p),shank:legs.map(l=>shank(f,l)),thigh:legs.map(l=>thigh(f,l)),hip:legs.map((l,i)=>f.spot(l.hinges[0],P(l)[0])),toe:f.feet.map(o=>(o[0][1]+o[1][1])/2),heel:f.feet.map(o=>(o[2][1]+o[3][1])/2),ahead:f.feet.map(o=>(o[0][0]+o[2][0])/2),
   lean:Math.asin(f.q.body.R[7])/RAD,head:Math.asin(M.mat(f.q.body.R,f.q.links[head].R)[7])/RAD})});fine(q,name);
  assert.ok(Math.abs(q.both-(1-2*C.MOTION.pair.swing))<.05,`${name}: both feet stand for ${q.both} of the time`);assert.ok(q.most<900,`${name}: a joint turns at ${q.most}°/s`);
  const of=k=>seen.map(o=>o[k]),span=a=>Math.max(...a)-Math.min(...a);let lands=0,lifts=0;
  seen.forEach((o,n)=>{if(!n)return;const b=seen[n-1];for(const i of [0,1]){
   if(b.p[i]<0&&o.p[i]>=0){lifts++;assert.ok(b.shank[i]<-12&&b.shank[i]>-32,`${name}: the shank leans ${b.shank[i]}° as the heel leaves (behind: below 0)`);assert.ok(o.ahead[i]<o.ahead[1-i]-.3*w.h);
    const side=legs[i].side,up=o.hip[i][1]-o.hip[1-i][1];assert.ok(up>.05,`${name}: the hip of the leg behind stands ${up} m higher`);assert.ok(side*o.lean>3&&side*o.lean<5,`${o.lean}°`);}
   if(b.p[i]>=0&&o.p[i]<0){lands++;assert.ok(o.shank[i]>12&&o.shank[i]<32,`${name}: the shank leans ${o.shank[i]}° as the foot lands`);assert.ok(o.ahead[i]>o.ahead[1-i]+.3*w.h);assert.ok(Math.abs(b.toe[i]-b.heel[i])<.12,`${name}: a foot lands flat: ${b.toe[i]-b.heel[i]} m`);}
   if(o.p[i]>.1&&o.p[i]<.33)assert.ok(o.toe[i]<.01&&o.heel[i]>b.heel[i]-1e-6,`${name}: the heel rises over a toe that stays down`);}
   assert.ok(Math.abs(o.head)<1e-6,`${name}: the head leans by ${o.head}°`);});
  assert.equal(lifts,6);assert.equal(lands,6);assert.ok(Math.max(...seen.flatMap(o=>o.heel.map((h,i)=>h-o.toe[i])))>1.2,'the foot droops well');assert.ok(Math.min(...of('thigh').flat())<8&&Math.max(...of('thigh').flat())>18,'the thigh comes up to the level and goes down again: '+[Math.min(...of('thigh').flat()),Math.max(...of('thigh').flat())]);
  // The body rises and falls twice in a cycle by some .07 of the hips' height, and is never above the height it stands at.
  const y=of('body'),tops=y.filter((v,n)=>n>0&&n<y.length-1&&v>y[n-1]&&v>=y[n+1]).length;assert.ok(span(y)>.06*w.h&&span(y)<.085*w.h,`${name}: ${span(y)} m`);assert.ok(Math.max(...y)<w.h&&Math.min(...y)>.85*w.h);assert.ok(tops>=5&&tops<=7,`${name}: ${tops} times`);
  assert.ok(span(of('speed'))>.4*w.speed,'it goes on in surges');assert.ok(Math.abs(g.z)<1e-6&&Math.abs(g.a)<1e-9,'and straight ahead');
 }
});

test('standing, starting, stopping, going back, turning on the spot and in a bend: toes that stay, feet that keep apart',()=>{
 const W=strider(),rig=M.rig(W.s),fresh=()=>{const w=M.walker(rig);return [w,ground(w,W)];};
 {const [w,g]=fresh();g.go(1,{go:0});const q=M.pose(w);for(const T of [q.body,...q.links])near([...T.R,...T.t],[1,0,0,0,1,0,0,0,1,0,0,0],1e-9,'it stands as built');}
 {const [w,g]=fresh();fine(g.go(5.3),'a start');assert.ok(w.shift>1&&w.fore>.9,'the body goes ahead of its feet in the walk');fine(g.go(4*w.period,{go:0}),'a stop');assert.equal(w.on,false);assert.ok(w.feet.every(f=>f.p<0)&&w.fore<.01&&w.roll===0&&Math.abs(w.bob)<1e-9,'and stands over them again');const x=g.x;g.go(2,{go:0});assert.ok(Math.abs(g.x-x)<1e-9);fine(g.go(5),'on from there');}
 {const [w,g]=fresh();fine(g.go(12,{go:-1}),'back');assert.ok(g.x<-6&&g.x>-.5*w.speed*12,`${g.x} m`);}
 for(const turn of [1,-1]){const [w,g]=fresh();fine(g.go(12,{go:0,turn}),'on the spot '+turn);assert.ok(Math.hypot(g.x,g.z)<.01&&g.a*turn>.75*w.turn*12&&g.a*turn<=w.turn*12+1e-9,`${g.a} of ${w.turn*12} rad`);fine(g.go(3*w.period,{go:0}),'and to a stand');}
 {const [,g]=fresh();fine(g.go(12,{turn:1}),'a bend');assert.ok(g.a>1);fine(g.go(6,{turn:-.5}),'and the other way');fine(g.go(6,{go:-.6,turn:.5}),'and back',{sink:.03});}
 {const [,g]=fresh();for(let i=0;i<24;i++)fine(g.go(.6+.35*(i%4),{go:[1,0,1,0,-1,-.5,.3][(i*5)%7],turn:[0,1,-1,0,.6][(i*3)%5]}),'the lever to and fro '+i,{sink:.03,slip:.02,err:.02});}
});

test('soles of any shape keep apart: long ones that would meet as they turn go round each other, and those that meet as built are left as they are',()=>{
 for(const [foot,out]of [[[3.4,1.4],.75],[[2.4,2.4],1.25],[[1,1],.75]]){const W=strider({foot,z:out}),w=M.walker(M.rig(W.s)),g=ground(w,W);assert.ok(w,`${foot}`);assert.ok(w.gap>0);for(const o of [{go:0,turn:1},{turn:1},{go:0,turn:-1},{go:-1,turn:-1}])fine(g.go(7,o),`soles of ${foot} m, ${JSON.stringify(o)}`,{sink:.04,slip:.02,err:.02});}
 const W=strider({foot:[2.4,1.8]}),w=M.walker(M.rig(W.s));assert.equal(w.gap,null);const g=ground(w,W);assert.ok(g.go(6,{turn:1}).err<.02);
});

test('uneven ground, legs that turn too little, and legs whose knees stand under the hips',()=>{
 // Each foot lands as much higher or lower as the walker says its legs can take up.
 {const W=strider(),w=M.walker(M.rig(W.s)),g=ground(w,W);assert.ok(w.rough>.03*w.h,`${w.rough} m`);let i=0;for(const o of [{},{turn:.6},{go:-1},{go:0,turn:1}])for(let k=0;k<Math.round(8*60);k++){const was=w.feet.map(f=>f.p>=0),q=g.go(1/60,o);assert.ok(q.err<.03&&q.over<1e-6,`${JSON.stringify(o)}: ${q.err}`);w.feet.forEach((f,j)=>{if(was[j]&&f.p<0)f.y=w.rough*[1,-1,.4,-.7,0][i++%5];});}assert.ok(i>20);}
 // Less range: a shorter stride, or none and the reason.
 let last=Infinity;for(const k of [1,.7,.45]){const W=strider();for(const l of W.legs)for(const j of ['hip','knee','low','ankle']){const m=W.part(l[j]).motion;m.lo*=k;m.hi*=k;}const w=M.walker(M.rig(W.s));assert.ok(w&&w.stride<=last+1e-9,`${k}: ${w?.stride}`);last=w.stride;fine(ground(w,W).go(8),`ranges of ${k}`,{sink:.02});}assert.ok(last<4);
 {const W=strider();for(const l of W.legs)for(const j of ['hip','knee','low','ankle'])W.part(l[j]).motion={lo:-1,hi:1};assert.deepEqual(plain(C.walkFigures(W.s)),{why:'range'});}
 // Straight legs: nothing to go ahead of, and they walk.
 const w=smallWalker(C),gone=w.legs.slice(2).flatMap(l=>Object.values(l));w.s.parts=w.s.parts.filter(p=>!gone.includes(p.id));w.s.groups=w.s.groups.map(o=>({...o,parts:o.parts.filter(i=>!gone.includes(i))})).filter(o=>o.parts.length);for(const id of w.legs.slice(0,2).flatMap(l=>Object.values(l)))w.part(id).c[0]=4;
 const k=M.walker(M.rig(w.s));assert.equal(k.law,C.MOTION.pair);assert.equal(k.shift,0);const q=ground(k,{k:1,foot:[1.3,1.3]}).go(8);fine(q,'straight legs');
});

test('in the trial, on a slope: a foot stays where it stands, its toe until it leaves the ground, and the legs reach',async()=>{
 const flight=require('./helpers/walker-trial.cjs')(path.join(__dirname,'..')),{C,G,run,x,trial,view,RADIUS}=flight,own=G.landFloor;run(`SYSTEMS.tatooine={key:'tatooine',name:'tatooine',planet:{radius:${RADIUS},kind:6},sun:[.787,.407,.463],floor:0};`);
 const sole=(l,p)=>{x.f=[l.ankle,p,trial.asset.geometry.center];return run('tv.add(trial.P,trialApply(trial.R,tv.sub(C.Motion.at(trial.rig.T[f[0]],f[1]),f[2])))');};
 // The ground made for it: .25 m up for each metre along its way (−v), down or across.
 try{for(const [way,rise]of [['up',(u,v)=>-v],['down',(u,v)=>v],['across',u=>u]]){
  G.landFloor=(k,u,v)=>{const h=300+.25*rise(u,v);return [h,h];};Object.assign(view,{gl:{},drawLand:()=>{},pland:{},land:{kind:6,leaf:new Map(),tiles:new Map()},city:null});trial.place='tatooine';const t=await flight.start(settled(C,strider().s));trial.place=null;t.landUV=[0,0];run('trialReset()');for(const g of t.turrets){g.clear=true;g.charge=1;}
  const w=t.walk.w,from=[...t.P],down=[null,null];assert.equal(w.rig.legs.length,2);assert.equal(w.law.tip,C.MOTION.pair.tip);
  for(const [s,rudder]of [[6,0],[6,1]]){t.throttle=1;let slid=0,miss=0;flight.step(s,{each:()=>{t.rudder=rudder;w.rig.legs.forEach((l,i)=>{const f=w.feet[i];if(f.p>=w.law.toe){down[i]=null;return;}const at=sole(l,[l.foot.c[0]+l.foot.toe,l.foot.c[1],l.foot.c[2]]);if(!down[i])down[i]=at;slid=Math.max(slid,C.len(C.sub(at,down[i])));miss=Math.max(miss,f.p<0&&f.off||0);});}});
   assert.ok(slid<.02&&miss<.01,`${way}, rudder ${rudder}: a toe moves ${slid} m, a leg misses its foot by ${miss} m`);assert.equal(t.warn,'');}
  const far=C.len(C.sub(t.P,from));assert.ok(far>12,`${way}: ${far} m on its way`);}}finally{G.landFloor=own;run('trialStop()');}
});
// 2026-12-26 (review of this walk) What the walk is worked out from has to be what the body then does: legs whose joints turn less than an AT-ST's stopped in the middle of every step with a foot off its place, hardly turned the vehicle, or were told that they
// could not walk at all, though the walk before this one took them along.
test('legs of other builds with joints that turn little walk, turn and stay on their feet as they are said to',()=>{
 // pts: the joints from the hip down [x, y] in metres, all of them turning by R degrees either way.
 const made=(pts,R)=>{const s=C.newShip({...C.HULLS.block,L:2,W:1.92,H:1.2},'二脚','vehicle');s.zoning='parts';s.zoningVersion=1;C.ensurePrimaryHull(s,{newDesign:true}).c=[0,5.65,0];let id=s.nextId;
  const legs=[1,-1].flatMap(z=>pts.map(([x,y],i)=>{const q=pts[i+1],joint=id++,seg=id++;s.parts.push({id:joint,k:'actuator',c:[x,y,.8*z],s:[i===pts.length-1?.35:.5,i===pts.length-1?.35:.5,.2],form:'cylinder',taper:0,exterior:true,surfaceNormal:[0,0,z],motion:{lo:-R,hi:R}},
    {id:seg,k:'struct',c:q?[(x+q[0])/2,(y+q[1])/2,.8*z]:[.2,.15,.8*z],s:q?[Math.max(.3,Math.abs(x-q[0])*.98),.2,Math.abs(y-q[1])*.98]:[1.6,1,.3],form:'box',taper:0,exterior:true});return [joint,seg];}));
  s.groups=legs.map(parts=>({id:id++,parts,fits:[],groups:[]}));s.nextId=id;return M.rig(s);};
 const run=(w,seconds,go,turn)=>{const o={x:0,a:0,err:0,still:0};for(let t=0;t<seconds;t+=1/60){const d=M.step(w,1/60,go,turn);o.x+=d.ahead;o.a+=d.turn;o.err=Math.max(o.err,M.pose(w).err);if(Math.abs(d.ahead)<.02*w.speed/60&&Math.abs(d.turn)<.02*w.turn/60)o.still++;}o.x/=seconds;o.a/=seconds;return o;};
 // the slowest it may walk (km/h) and turn (degrees a second), each a little under what these legs reach
 for(const [name,pts,R,walk,turn] of [['straight legs, ±45°',[[0,5],[0,2.6],[0,.5]],45,6,25],['a long shin, ±60°',[[0,5],[0,3.8],[0,.5]],60,7,25],['a second joint on the shank, ±30°',[[0,5],[-1.2,4],[-.6,2],[0,.6]],30,7,25],
  ['hip and knee alone, ±15°',[[0,5],[-.3,2.6]],15,3.5,20],['a knee behind the hip, ±15°',[[0,5],[-.8,2.7],[0,.5]],15,4,20],['a knee far behind the hip, ±15°',[[0,5],[-1.6,3.2],[0,.5]],15,4,20],['a knee far behind the hip, ±45°',[[0,5],[-1.6,3.2],[0,.5]],45,7,25]]){
  const w=M.walker(made(pts,R));assert.ok(w,name+' walk');assert.ok(w.speed*3.6>walk,`${name}: ${w.speed*3.6} km/h`);assert.ok(w.turn/RAD>turn,`${name}: ${w.turn/RAD}°/s`);
  for(const [way,go,to] of [['straight on',1,0],['on the spot',0,1],['in a bend',1,1]]){run(w,3*w.period,go,to);const o=run(w,6*w.period,go,to);assert.ok(o.err<.005,`${name}, ${way}: a standing foot is ${o.err} m off its place`);assert.equal(o.still,0,`${name}, ${way}: it stands still in ${o.still} frames`);
   if(go&&!to)assert.ok(Math.abs(o.x/w.speed-1)<.02,`${name}: ${o.x} m/s, said to be ${w.speed}`);if(!go)assert.ok(Math.abs(o.a/w.turn-1)<.02,`${name}: ${o.a/RAD}°/s, said to be ${w.turn/RAD}`);}}
});
