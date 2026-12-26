// 2026-12-26 (user「地上車両などを作る上で足りない装置などは新しく追加していい」; docs/wheel-drive-2026-12-26.md): a vehicle on wheels drives in its trial, by Core Motion (rollOf, roller, rollStep, rollPose) and the trial's own functions (js/app.js).
const {test}=require('node:test'),assert=require('node:assert/strict'),path=require('node:path'),car=require('./helpers/small-car.cjs'),{hoopCar}=car,{smallWalker,settled}=require('./helpers/small-walker.cjs'),trialOf=require('./helpers/walker-trial.cjs');
const root=path.resolve(process.env.KS_TEST_ROOT||path.join(__dirname,'..')),flight=trialOf(root),{C,near,call,step,look}=flight,M=C.Motion,W=C.MOTION.roll,plain=v=>JSON.parse(JSON.stringify(v));
const made=o=>{const c=car(C,o);settled(C,c.s);return c;};

test('its speed goes by the size of its wheels, its turning by its length; with too few wheels, or its belly on the ground, it says why it does not drive',()=>{
 const a=C.rollFigures(made().s),b=C.rollFigures(made({tyre:1}).s);assert.equal(a.wheels,4);near([a.speedMps,b.speedMps],[22.8,22.8*Math.SQRT1_2],1e-3);near([a.circleM],[5/Math.tan(20*Math.PI/180)],1e-6,'both axles turned 20°');
 near([C.Motion.walker(M.rig({...made().s},true)).turn],[Math.sqrt(3*2*Math.tan(20*Math.PI/180)/5)],1e-6);assert.equal(22.8*Math.sqrt(3.8)*3.6>159.5&&22.8*Math.sqrt(3.8)*3.6<160.5,true,'the A6 Juggernaut\'s 160 km/h on wheels of 3.8 m radius');
 for(const [wheels,why]of [[[0],'few'],[[0,2],'few'],[[0,1],'poise']/* side by side, but with the whole body behind them */])assert.deepEqual(plain(C.rollFigures(made({wheels}).s)),{why},wheels.join());assert.deepEqual(plain(C.rollFigures(made({low:0}).s)),{why:'other'});assert.ok(C.ROLL_WHY.few&&C.ROLL_WHY.other&&C.ROLL_WHY.poise);
 assert.equal(C.rollFigures(made({cls:'fighter'}).s),null,'only a vehicle');assert.equal(C.rollFigures(settled(C,smallWalker(C).s)),null);
});
test('its figures and its record for the ground battle carry the drive',()=>{
 const {s}=made(),S=C.computeStats(s),f=C.rollFigures(s);assert.deepEqual(plain(S.roll),plain(f));assert.equal(S.engN,0);const r=C.groundRecord(s,S);near([r.speed,r.turn,r.climb,r.wade],[22.8,f.turnDegS,22,.9],.06);assert.deepEqual([r.legs,r.wheels],[0,true]);
 assert.ok(C.inspect?!JSON.stringify(C.inspect(s,S)||[]).includes('まだ計算しない'):true);
});
test('what lies round the axle in the wheel\'s group turns with it, the arm does not; the editor\'s list and a walker\'s are as before',()=>{
 const {s,made:w}=made(),rig=M.rig(s,true),on=id=>rig.links.find(l=>l.parts.includes(id));for(const m of w){assert.equal(on(m.wheel).id,m.wheel);assert.equal(on(m.tyre).id,m.wheel);assert.equal(on(m.arm),undefined);near([on(m.wheel).r],[1],1e-6,'with its tyre');}
 assert.equal(M.rig(s),null);const v=settled(C,smallWalker(C).s);assert.deepEqual(plain(M.rig(v,true)),plain(M.rig(v)));assert.equal(M.walker(M.rig(v,true)).wheels,undefined);
});
test('it drives by the lever, its wheels roll without slipping, and it brakes to a stand',async()=>{
 const {s,made:w}=made(),t=await flight.start(s),k=t.walk?.w;assert.ok(k?.wheels);assert.equal(t.still,false);look([1,0,0]);step(1);let p=[...t.P];step(1);near(t.P,p,0,'it stands');
 t.throttle=1;const i=t.rig.rig.links.findIndex(l=>l.id===w[0].wheel);let turned=0,was=k.spun[i];p=[...t.P];step(4,{each:()=>{let d=k.spun[i]-was;if(d<-Math.PI)d+=2*Math.PI;turned+=d;was=k.spun[i];}});near([turned*t.rig.rig.links[i].r],[C.len(C.sub(t.P,p))],.01);near([t.vf],[W.accel*4],1e-6);
 const top=M.ap(t.rig.T[i].R,[0,1,0]);near(top,[Math.sin(k.spun[i]),Math.cos(k.spun[i]),0],1e-6,'the top of the wheel goes ahead');step(8);near([t.vf],[k.speed],1e-6,'full speed');
 t.throttle=0;p=[...t.P];step(6);assert.equal(t.vf,0);near([C.len(C.sub(t.P,p))],[k.speed**2/(2*W.brake)],.5);p=[...t.P];step(1);near(t.P,p,0,'it stands again');flight.stop();
});
test('it turns only on the way, no tighter than its axles allow and, when it is fast, no harder than it is pushed sideways',async()=>{
 const {s}=made(),t=await flight.start(s),k=t.walk.w;look([1,0,0]);t.rudder=2;const F=[...t.walk.F];step(2);near(t.walk.F,F,1e-9,'standing it keeps its way');
 const bend=()=>Math.abs(t.w[1])/Math.abs(t.vf);t.throttle=.15;step(4);near([bend()],[k.bend],1e-6);const h=call('trialAttitude').heading;step(.5);assert.ok(((call('trialAttitude').heading-h+540)%360-180)>0,'to the right');
 t.throttle=1;step(12);near([Math.abs(t.w[1])*t.vf],[W.side],1e-3,'m/s² sideways');assert.ok(Math.abs(t.w[1])<=k.turn+1e-9);flight.stop();
});
// 2026-12-26: the Hailfire droid tank stands on two large rings, each driven by wheels that run inside it.
const hoops=o=>{const c=hoopCar(C,o);settled(C,c.s);return c;};
test('two rings side by side carry a body that hangs between them low enough; the wheels inside drive them at their own speed; a ring nothing drives is no wheel',()=>{
 const c=hoops(),r=M.rig(c.s,true),f=C.rollFigures(c.s),on=id=>r.links.find(l=>l.parts.includes(id));assert.equal(r.roll.two,true);assert.deepEqual(plain(r.roll.wheels.map(i=>r.links[i].id)),c.rings);near([f.speedMps],[W.speed*Math.sqrt(.4)],1e-6,'that of the wheels of .4 m, not of the ring of 4 m');
 assert.equal(f.circleM,0);near([f.wadeM],[2],1e-6);near([f.turnDegS],[Math.min(W.spot,2*W.pivot*f.speedMps/5*180/Math.PI)],1e-6);c.rings.forEach((id,i)=>{assert.equal(on(c.plates[i]).id,id,'the plate on the ring turns with it');for(const w of c.inner[i])assert.equal(on(w).in,id);});assert.equal(on(c.arm),undefined,'the arm does not');
 assert.deepEqual(plain(C.rollFigures(hoops({up:5}).s)),{why:'poise'},'the body too high');assert.deepEqual(plain(C.rollFigures(hoops({ahead:4}).s)),{why:'poise'},'the body too far ahead');assert.equal(M.rig(hoops({drive:false}).s,true)?.links?.some(l=>l.hoop)||false,false);
});
test('it turns where it stands with its rings running against each other, and rolls without slipping',async()=>{
 const c=hoops(),t=await flight.start(c.s),k=t.walk.w,L=t.rig.rig.links,ring=c.rings.map(id=>L.findIndex(l=>l.id===id)),run=async s=>{const by=ring.map(()=>0),was=ring.map(i=>k.spun[i]);step(s,{each:()=>ring.forEach((i,j)=>{let d=k.spun[i]-was[j];if(d>Math.PI)d-=2*Math.PI;if(d<-Math.PI)d+=2*Math.PI;by[j]+=d;was[j]=k.spun[i];})});return by;};look([1,0,0]);step(1);
 t.rudder=2;const P=[...t.P],h=call('trialAttitude').heading;step(1);const by=await run(1);near(t.P,P,.02,'on the spot');near([Math.abs(t.w[1])],[k.spot],1e-6);assert.ok(((call('trialAttitude').heading-h+540)%360-180)>0,'to the right');near([by[0]+by[1]],[0],1e-6);near([Math.abs(by[0])*4],[k.spot*2.5],1e-3,'half the track round the middle');
 t.rudder=0;step(2);t.throttle=1;const p=[...t.P],q=await run(2);near([q[0]*4,q[1]*4],[1,1].map(()=>C.len(C.sub(t.P,p))),.05);const inner=L.findIndex(l=>l.id===c.inner[0][0]);near(M.ap(t.rig.T[inner].R,[0,1,0]),[Math.sin(k.spun[inner]),Math.cos(k.spun[inner]),0],1e-6,'the wheel inside turns the same way');flight.stop();
});

// 2026-12-27 (independent review): in the ground battle the vehicles turn on the spot, which most wheelbases cannot: their pictures circled about their places for ever.
test('in the ground battle a wheeled vehicle is drawn where the battle has it, and stands when its platoon has halted',async()=>{
 const app=require('node:fs').readFileSync(require('node:path').join(root,'js/app.js'),'utf8'),{x,run}=flight,line=a=>{const i=app.indexOf(a);assert.ok(i>=0,a);return app.slice(i,app.indexOf('\n',i))+'\n';},fn=a=>{const i=app.indexOf(a);assert.ok(i>=0,a);return app.slice(i,app.indexOf('\n}\n',i)+2)+'\n';};
 const {s}=made(),rec=C.groundRecord(s,C.computeStats(s));await flight.start(s);x.rig=M.rig(s,true);x.rec=rec;
 const out=run(`(()=>{const gs={speed:1};${['const gsWrap =','const gsR =','const gsAt =','const gsMap ='].map(line).join('')}const fresh=f=>({w:C.Motion.walker(rig),F:trialFrame([Math.cos(f.h),0,Math.sin(f.h)],tv.norm(gsAt(f.x,f.y,0))),G:gsAt(f.x,f.y,0),floor:()=>[0,0]}),gsPose=()=>{},gsRaise=f=>{f.walk=fresh(f);};${fn('function gsRoll(')}${fn('function gsWalk(')}
  const G=Ground,b=G.createBattle({seed:5,planet:{kind:2},land:{at:()=>[100,null]},sides:[{faction:'empire',role:'attack',forces:[{kind:'veh',key:'atst',n:4,name:'w'}],lift:null},{faction:'cis',role:'defend',forces:[{kind:'inf',name:'g',troops:10}]}]}),u=b.units.find(u=>u.side===0),foe=b.units.find(u=>u.side===1);
  u.prof={...u.prof,dims:[...rec.dims],drive:'wheels',legs:0,speedMs:rec.speed,turn:rec.turn,climb:rec.climb,wade:rec.wade};u.go=null;u.pos=[600,1000];u.heading=0;u.path=null;G.lineUp(b,true);G.start(b);
  const F=new Map(u.line.map(q=>{const f={x:q.x,y:q.y,h:q.h,g:{u}};f.walk=fresh(f);return [q,f];})),drive=sec=>{const r={far:0,path:0,core:0};for(let i=0;i<sec;i++){foe.pos=[2995,5];foe.sight=1;foe.sup=1;G.step(b,1);u.line.forEach(q=>{const f=F.get(q),v=Math.hypot(q.x-q.px,q.y-q.py);r.core+=v;for(let j=1;j<=15;j++){const k=j/15,a=[f.x,f.y];gsWalk(f,q.px+(q.x-q.px)*k,q.py+(q.y-q.py)*k,gsWrap(q.ph+gsWrap(q.h-q.ph)*k),1/15,v);r.path+=Math.hypot(f.x-a[0],f.y-a[1]);r.far=Math.max(r.far,Math.hypot(f.x-q.x,f.y-q.y));}});}r.off=Math.max(...u.line.map(q=>Math.hypot(F.get(q).x-q.x,F.get(q).y-q.y)));r.turn=Math.max(...u.line.map(q=>Math.abs(gsWrap(F.get(q).h-q.h))));r.spun=F.get(u.line[0]).walk.w.spun.find(v=>v)||0;return r;};
  const out=[];for(const to of [[900,1000],[900,1200]]){G.order(b,u.id,{type:'move',to});out.push(drive(70),drive(20));}return out;})()`);
 for(const i of [0,2]){const r=out[i];assert.ok(r.core>200,'it drove');assert.ok(r.far<30&&Math.abs(r.path-r.core)<.05*r.core,JSON.stringify(r));assert.ok(r.off<.1&&r.turn<.05,JSON.stringify(r));assert.ok(r.spun,'its wheels turned');}
 for(const i of [1,3])assert.ok(out[i].path<.1,'halted it stands');flight.stop();
});
