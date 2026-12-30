// 2026-12-28 (user「Sフォイルは空力上の意味はあるのか？むしろ危なそうだけど」, then「そうする」 to: closed as a rule in the air, open they cost resistance, moved or held open too fast they jam or break; docs/foils-in-air-2026-12-28.md).
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),zlib=require('node:zlib');
const root=path.resolve(process.env.KS_TEST_ROOT||path.join(__dirname,'..')),x=vm.createContext({console,structuredClone,Math}),run=c=>vm.runInContext(c,x);
for(const f of ['data/reference.js','data/imperial2.js','data/fleet.js','js/core.js'])vm.runInContext(fs.readFileSync(path.join(root,f),'utf8'),x,{filename:f});
const C=run('Core'),BP=run('YardFleetData').blueprints,GROUND=6.12e6,PLANET={center:[0,0,0],radius:GROUND,air:true},copy=v=>JSON.parse(JSON.stringify(v)),within=(v,a,b,m='')=>assert.ok(v>=a&&v<=b,`${m} ${v} is not within ${a} … ${b}`);
const FOILS=['x_wing_remodel','arc_170','a_sf_01_b_wing','blade_wing','u_wing','v_19_torrent_remodel','v_wing_remodel'],profile=k=>copy(BP[k].craft.craft.powerProfile);
const whole=k=>{const s=C.deserialize(JSON.parse(zlib.gunzipSync(fs.readFileSync(path.join(root,'data/examples',k,'design.json.gz')))));C.remount(s,{keepFitPose:true});C.syncCompartments(s);return C.fleetProfile(C.computeStats(s),s.name,s);};
function unit(k,{height=0,d=0,id='u'}={}){const u=C.fleetUnit(id,id,profile(k),0);u.pos=[0,GROUND+height,0];C.airMark(u,PLANET);C.foilInit(u);u.fo.d.fill(d);u.fo.want.fill(d);return u;}
const step=(u,want,v,s)=>{const ev=[];for(let i=0;i<Math.round(s*30);i++)C.foilStep(u,1/30,()=>want,t=>ev.push(t),C.airPressure(u,v));return ev;};

test('open they cost resistance and speed; a craft without S-foils and one in space meet what they met',()=>{
 for(const k of FOILS){const shut=unit(k),open=unit(k,{d:1});for(const v of [100,200,270])assert.ok(C.airDragRate(open,v)>1.05*C.airDragRate(shut,v),k+' at '+v);assert.ok(C.airTopSpeed(open,20)<.97*C.airTopSpeed(shut,20),k);
  const half=unit(k,{d:.5});assert.ok(C.airDragRate(half,200)>C.airDragRate(shut,200)&&C.airDragRate(half,200)<C.airDragRate(open,200));}
 const t=C.fleetUnit('t','t',profile('tie_ln_remodel'),0);t.pos=[0,GROUND,0];C.airMark(t,PLANET);assert.equal(C.airWallOf(t),C.airWall);const l=unit('lambda_shuttle',{d:1});assert.equal(C.airWallOf(l),C.airWall,'landing wings are no S-foils');
 const s=unit('x_wing_remodel',{height:3e5,d:1});assert.equal(C.airDragRate(s,300),0);assert.equal(C.foilSafeSpeed(s),null);
});
test('the speeds they stand follow their shape, their drive and the density of the air, not one number',()=>{
 const S=k=>C.foilSafeSpeed(unit(k)),X=S('x_wing_remodel'),A=S('arc_170');within(X.move*3.6,680,760,'X-wing, moved');within(X.hold*3.6,850,930,'kept open');assert.ok(A.move<.7*X.move&&A.hold<X.hold,'the thin panels of an ARC-170 stand less');for(const k of FOILS){const q=S(k);assert.ok(q.move>80&&q.hold>q.move,k);}
 const up=C.foilSafeSpeed(unit('x_wing_remodel',{height:5000}));within(up.move/X.move,1.3,1.4,'5 km up');
 for(const k of ['lambda_shuttle','sentinel_lander'])assert.equal(C.foilSafeSpeed(unit(k)),null,k);
});
test('slow enough they open; too fast the drive stalls and they jam, one before the other; held open too fast they break; in space nothing of it',()=>{
 let u=unit('x_wing_remodel');const S=C.foilSafeSpeed(u);assert.deepEqual(step(u,1,S.move,6),[]);assert.ok(u.fo.d.every(d=>d===1)&&!u.fo.jam.some(Boolean));assert.deepEqual(step(u,1,S.hold,30),[]);
 u=unit('x_wing_remodel');const quick=[0,0];step(u,1,20,.5);quick[0]=u.fo.d[0];u=unit('x_wing_remodel');step(u,1,S.move,.5);quick[1]=u.fo.d[0];assert.ok(quick[1]<.7*quick[0],'slower against the wind');
 u=unit('x_wing_remodel');const ev=step(u,1,1.35*S.move,.6);assert.ok(ev.length===0&&!u.fo.jam.some(Boolean),'not at once');const later=step(u,1,1.35*S.move,8);assert.equal(later.length,4);assert.ok(later.every(t=>/風圧でSフォイルが固着/.test(t)));assert.ok(u.fo.d.every(d=>d<.2));
 const when=()=>{const w=unit('x_wing_remodel'),out=[];for(let i=0;i<300;i++)if(step(w,1,1.2*S.move,1/30).length)out.push(i);return out;},times=when();assert.ok(times.length>1&&times.at(-1)-times[0]>6,'one before the other: '+times);assert.deepEqual(when(),times,'and the same each time');
 u=unit('x_wing_remodel',{d:1});const broke=step(u,1,1.6*S.hold,1.9);assert.ok(broke.some(t=>/破損・固着/.test(t)));const m=u.p.modules.findIndex(q=>q.part===u.p.foils[0].id);assert.ok(u.mods[m]<=C.FOIL_AIR.torn);const lift=C.wingTable(u)[1];step(u,1,1.6*S.hold,30);assert.ok(C.wingTable(u)[1]<lift&&u.mods[m]===0,'torn off in the end');assert.equal(step(u,1,1.6*S.hold,10).length,0,'and no more is said of it');
 u=unit('x_wing_remodel',{height:3e5});assert.deepEqual(step(u,1,5000,3),[]);assert.ok(u.fo.d.every(d=>d===1));assert.equal(u.fo.wear,undefined);
});
test('one side that does not move rolls the hull away from the greater lift until the thrusters have taken it up',()=>{
 const u=unit('x_wing_remodel',{d:1}),v=200;C.airHoldStep(u,1,[1,0,0],[0,1,0],[v,0,0],[0,9.8,0]);assert.equal(C.foilUpset(u,1/30,v),0,'even');
 const i=u.p.foils.findIndex(f=>f.air.z[0]>0);u.fo.jam[i]=true;u.fo.d[i]=0;const a=C.foilRoll(u,v);assert.ok(a>0,'less lift to starboard: that side goes down');const j=u.p.foils.findIndex(f=>f.air.z[0]<0);const w=unit('x_wing_remodel',{d:1});C.airHoldStep(w,1,[1,0,0],[0,1,0],[v,0,0],[0,9.8,0]);w.fo.jam[j]=true;w.fo.d[j]=0;assert.ok(C.foilRoll(w,v)<0);
 let turned=0,rate=0;for(let t=0;t<40;t+=1/30){rate=C.foilUpset(u,1/30,v);turned+=rate/30;}within(turned*180/Math.PI,1,40,'degrees');assert.ok(Math.abs(rate)<.02*a,'taken up');
});
test('an AI X-wing flies closed, slows before it opens for the fight, breaks nothing, and shuts them again',()=>{
 const u=C.fleetUnit('x1','x1',whole('x_wing_remodel'),0),z=C.fleetUnit('t1','t1',whole('tie_ln_remodel'),1);u.pos=[-9000,GROUND+1500,0];u.velocity=[270,0,0];z.pos=[9000,GROUND+1500,300];z.yaw=Math.PI;z.velocity=[-150,0,0];z.order={...z.order,type:'attack',target:'x1',fire:false};u.order={...u.order,type:'attack',target:'t1',fire:false};
 const b=C.fleetBattle([u,z],true);b.seed=4;let far=0,over=0,open=false;for(let t=0;t<70;t+=.25){C.fleetTick(b,.25,{planet:PLANET});const d=C.len(C.sub(u.pos,z.pos)),S=C.foilSafeSpeed(u),v=C.len(u.velocity),q=u.fo.d[0];if(d>5500&&!open)far=Math.max(far,q);if(q>0&&q<1&&v>S.move*1.02)over++;if(q===1)open=true;}
 assert.equal(far,0,'closed on the way');assert.ok(open,'open in the fight');assert.equal(over,0,'never moved too fast');assert.ok(!u.fo.jam.some(Boolean));u.order={...u.order,type:'move',point:[60000,GROUND+1500,0],target:null};for(let t=0;t<25;t+=.25)C.fleetTick(b,.25,{planet:PLANET});assert.ok(u.fo.d.every(d=>d===0),'closed again');
 const s=C.fleetUnit('s','s',whole('x_wing_remodel'),0),y=C.fleetUnit('y','y',whole('tie_ln_remodel'),1);s.pos=[0,0,0];y.pos=[5000,0,0];s.order={...s.order,type:'attack',target:'y'};const sp=C.fleetBattle([s,y],true);for(let t=0;t<5;t+=.5)C.fleetTick(sp,.5,{});assert.equal(s.fo,undefined,'in space as before');
});
test('one that is jammed open is flown no faster than it stands; one that is gone neither costs resistance nor sets a limit',()=>{
 const p=whole('arc_170');for(const many of [1,4]){const u=C.fleetUnit('a','a',copy(p),0);u.pos=[0,GROUND+1500,0];u.velocity=[150,0,0];u.order={...u.order,type:'move',point:[9e4,GROUND+1500,0]};const b=C.fleetBattle([u],true);b.seed=1;C.fleetTick(b,.25,{planet:PLANET});for(let i=0;i<many;i++){u.fo.jam[i]=true;u.fo.d[i]=1;}
  let most=0,limit=Infinity;for(let t=0;t<40;t+=.25){C.fleetTick(b,.25,{planet:PLANET});most=Math.max(most,C.len(u.velocity));limit=Math.min(limit,C.foilSafeSpeed(u).hold);}assert.ok(most<limit&&most>.8*limit,`${most} of ${limit}`);assert.ok(!u.mods||u.mods.every(m=>m===1),'nothing broken');}
 const u=unit('arc_170',{d:1}),shut=unit('arc_170');assert.equal(C.foilSafeSpeed(shut).now,Infinity);u.mods=u.p.modules.map(m=>u.p.foils.some(f=>f.id===m.part)?0:1);assert.equal(C.foilSafeSpeed(u),null);assert.equal(C.airWallOf(u)(200),C.airWall(200));u.fo.jam.fill(true);delete u.mods;assert.equal(C.foilSafeSpeed(u).move,null);assert.ok(C.foilSafeSpeed(u).now>80);
});
test('one that guards or holds its place opens them as it fires; one held down by its heat while it is slow opens them to shed it',()=>{
 const X=whole('x_wing_remodel'),Z=whole('tie_ln_remodel');for(const [type,open] of [['hold',true],['move',false]]){const u=C.fleetUnit('x','x',copy(X),0),z=C.fleetUnit('t','t',copy(Z),1);u.pos=[-1500,GROUND+1500,0];u.velocity=[150,0,0];z.pos=[1500,GROUND+1500,100];z.yaw=Math.PI;z.velocity=[-150,0,0];z.order={...z.order,type:'attack',target:'x',fire:false};u.order={...u.order,type,point:[-6e4,GROUND+1500,0]};
  const b=C.fleetBattle([u,z],true);b.seed=2;let n=0;for(let t=0;t<20;t+=.25){C.fleetTick(b,.25,{planet:PLANET});if(u.fo?.d.every(d=>d===1))n++;}assert.equal(n>20,open,type+' '+n);}
 const u=unit('u_wing',{height:1500}),v=120;u.velocity=[v,0,0];u.order={type:'move'};u.heatGov={engine:.1};let first=null;for(let t=0;t<12;t+=.25){C.foilFly(u,.25,false,()=>{});if(first==null&&u.fo.want.some(w=>w))first=t;}within(first,2.5,3.5,'after three seconds of it');u.heatGov={engine:1};for(let t=0;t<40;t+=.25)C.foilFly(u,.25,false,()=>{});assert.ok(u.fo.d.every(d=>d===0),'and shut again');
});
test('a craft saved before its hinges were told of is given them; a row that cannot be reckoned with is dropped',()=>{
 const own={...copy(BP.x_wing_remodel.craft),ref:'x_wing_remodel'},old=copy(own);delete old.blueprint;delete own.blueprint;for(const f of old.craft.powerProfile.foils)delete f.air;assert.ok(C.bundledCraftNow(old).craft.powerProfile.foils.every(f=>f.air));assert.equal(C.bundledCraftNow(own),own);
 const good=own.craft.powerProfile.foils[0].air;for(const [air,kept] of [[good,true],[{...good,k:'x'},false],[{...good,m:0},false],[{m:good.m,h:good.h,k:good.k},false],[true,false],[null,false]]){const p=copy(own.craft.powerProfile);p.foils[0].air=air;const q=C.cleanCraftPowerProfile(p);assert.ok(q);assert.equal(!!q.foils[0].air,kept,JSON.stringify(air));}
});
test('the texts with figures are there in English',()=>{
 const y=vm.createContext({console,Intl,navigator:{language:'en-US'}});y.window=y;for(const f of ['js/lang-en.js','js/i18n.js'])vm.runInContext(fs.readFileSync(path.join(root,f),'utf8'),y,{filename:f});vm.runInContext("KSI18n.setLanguage?.('en')",y);
 for(const s of ['Sフォイル 780 km/hまで','Sフォイルの限界','開閉は時速730 kmまで','開いたままは時速890 kmまで','開いたままは時速890 km、開閉は時速730 kmまで','左翼 #1：風圧でSフォイルが固着（12% 展開）','左翼 #1：風圧でSフォイルが破損・固着','左翼 #1：風圧でSフォイルを失った','速すぎます：時速810 kmまで落とさないと、Sフォイルが風圧で壊れます','固着：時速890 kmまで','固着'])assert.doesNotMatch(vm.runInContext(`KSI18n.t(${JSON.stringify(s)},'en')`,y).replace('左翼',''),/[ぁ-んァ-ヶ一-龠]/,s);
});
test('the screen has the colours of the limit, a chip and a row for it',()=>{
 const page=fs.readFileSync(path.join(root,'index.html'),'utf8'),app=fs.readFileSync(path.join(root,'js/app.js'),'utf8');assert.match(page,/\.foil-limit\.near\{[^}]*\}\.foil-limit\.over\{/);assert.ok(app.includes("'foillimit'"));assert.match(app,/`Sフォイル \$\{q\.top\} km\/hまで`/);
});
