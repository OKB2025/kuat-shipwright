// 2026-12-28 (user「主翼は大気圏内で実際に主翼として働けるようにして また大気圏内で艦艇が高度を下げる時や航空機が実際に揚力を得てる時とか自然にリパルサーを弱めて欲しい」; docs/wing-lift-2026-12-28.md):
// the wings of a design bear its weight in the air by their area, shape, pose, speed, density and attitude; the repulsorlift bears the rest, and lets a part go on the way down.
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),zlib=require('node:zlib');
const root=path.resolve(process.env.KS_TEST_ROOT||path.join(__dirname,'..')),app=fs.readFileSync(path.join(root,'js/app.js'),'utf8'),x=vm.createContext({console,structuredClone,Math}),run=c=>vm.runInContext(c,x);
for(const f of ['data/reference.js','data/imperial2.js','data/fleet.js','js/core.js'])vm.runInContext(fs.readFileSync(path.join(root,f),'utf8'),x,{filename:f});
const C=run('Core'),GROUND=6.12e6,PLANET={center:[0,0,0],radius:GROUND,air:true},within=(v,a,b,m='')=>assert.ok(v>=a&&v<=b,`${m} ${v} is not within ${a} … ${b}`),copy=v=>JSON.parse(JSON.stringify(v));
const ship=k=>{const s=C.deserialize(JSON.parse(zlib.gunzipSync(fs.readFileSync(path.join(root,'data/examples',k,'design.json.gz')))));C.remount(s,{keepFitPose:true});C.syncCompartments(s);return s;};
const made=new Map(),DATA=run('YardFleetData').designs,profile=k=>{if(!made.has(k))made.set(k,DATA[k]?DATA[k].p:(()=>{const s=ship(k);return C.fleetProfile(C.computeStats(s),s.name,s);})());return made.get(k);};
const line=a=>{const i=app.indexOf('\n'+a)+1;assert.ok(i>0,a);return app.slice(i,app.indexOf('\n',i))+'\n';},cut=(a,b)=>{const i=app.indexOf(a),j=app.indexOf(b,i);assert.ok(i>=0&&j>i,a);return app.slice(i,j)+'\n';};
run(`const C=Core,TT_J=C.TT,trial={},tv={add:(a,b,k=1)=>a.map((n,i)=>n+b[i]*k),sub:C.sub,scale:C.mul,dot:C.dot,len:C.len,norm:C.norm,cross:C.cross},toast=()=>{},$=()=>null;
 const trialCol=(r,i)=>r.slice(i*3,i*3+3),trialFrame=(f,u)=>{const F=C.norm(f),r=C.norm(C.cross(F,u));return [...F,...C.cross(r,F),...r];},trialSys=()=>({planet:{radius:${GROUND}},floor:0}),trialControlAccel=(u,a)=>a,trialSpaceHold=()=>false,trialFoilStep=()=>{},trialCraftSystemsStep=()=>{},trialGunnery=dt=>trialPowerStep(dt,0),trialAirStep=u=>C.airMark(u,{center:[0,0,0],radius:${GROUND}},trial.P)
 const trialRot=(v,a,t)=>C.add(C.add(C.mul(v,Math.cos(t)),C.mul(C.cross(a,v),Math.sin(t))),C.mul(a,C.dot(a,v)*(1-Math.cos(t))));`);
run(line('const TRIAL_TELEGRAPH=')+line('const trialUp=')+cut('function trialAttitude(){','function trialSystemsUnit(){')+cut('function trialSystemsUnit(){','// ---- gunnery ----')+cut('function trialPowerStep(dt,want){','\nconst TT_J=C.TT;'));
const trial=run('trial'),DT=1/30,steps=s=>{for(let i=0;i<Math.round(s/DT);i++)run(`trialStep(${DT})`);},high=()=>C.len(trial.P)-GROUND,climb=()=>C.dot(trial.V,C.norm(trial.P));
function fly(key,{height=1500,throttle=0,speed=0,down=0}={}){
 const p=profile(key),u=C.fleetUnit('t','t',p,0),a=-down*Math.PI/180;u._profile=p;C.heatInit(u);
 Object.assign(trial,{p,battle:null,systemsUnit:u,energy:{E:p.wCap||0,cap:p.wCap||0},P:[0,GROUND+height,0],V:C.mul([Math.cos(a),Math.sin(a),0],speed),vf:speed,w:[0,0,0],stick:{x:0,y:0},keyStick:{x:0,y:0},keys:new Set(),rudder:0,level:false,tele:1,throttle,craft:C.craftUnit(u),t:0,dust:{H:100,pos:[]},rec:{top:0},engF:0,thrust:0,thrustWant:0});nose(down);return u;
}
function nose(down){const a=-down*Math.PI/180;trial.R=run(`trialFrame([${Math.cos(a)},${Math.sin(a)},0],[${-Math.sin(a)},${Math.cos(a)},0])`);}
const F=[1,0,0],UP=[0,1,0];
function unit(key,{height=0,mods,fo}={}){const u=C.fleetUnit('u','u',copy(profile(key)),0);u.pos=[0,GROUND+height,0];C.airMark(u,PLANET);if(mods)u.mods=mods(u);if(fo)u.fo=fo(u);return u;}
const reach=(u,v=250,dir=UP)=>C.wingReach(u,F,UP,[v,0,0],dir);

test('the wings of the design make the lift: by the square of the speed, by the density, and by the way they stand, whatever the craft is called',()=>{
 const w=unit('x_wing_remodel'),L=reach(w);within(L/9.8,.5,.8,'an X-wing at 250 m/s near the ground');within(reach(w,500)/L,3.999,4.001,'twice the speed');assert.equal(reach(w,0),0,'none at rest');
 const up=unit('x_wing_remodel',{height:8500});within(reach(up)/L,.3,.4,'8.5 km up the air is thinner');
 within(reach(unit('tie_ln_remodel'))/9.8,.005,.1,'the panels of a TIE/ln stand upright: next to none of its weight');assert.ok(reach(unit('tie_ln_remodel'),250,[0,0,1])>5*reach(unit('tie_ln_remodel')),'but on its side, and in a level turn, they do bear');
 assert.ok(reach(unit('tie_in_remodel'))>3*reach(unit('tie_ln_remodel')),'the bent wings of an interceptor give more');
 const s=ship('x_wing_remodel'),a=C.wingAir(s);s.name='名無し';assert.deepEqual(copy(C.wingAir(s)),copy(a),'the name has no part in it');s.parts=s.parts.filter(p=>!a.w.some(r=>r.id===p.id));assert.equal(C.wingAir(s),null,'without its wings, nothing');
 for(const k of ['imperial','acclamator'])assert.equal(reach(unit(k)),0,k+' has no wings');
});
test('S-foils, damage and space',()=>{
 const n=profile('x_wing_remodel').foils.length,open=reach(unit('x_wing_remodel',{fo:()=>({d:Array(n).fill(1)})})),shut=reach(unit('x_wing_remodel',{fo:()=>({d:Array(n).fill(0)})}));within(shut/open,.6,.9,'shut, two and two lie together and share the air');
 const half=reach(unit('x_wing_remodel',{fo:()=>({d:Array(n).fill(.5)})}));assert.ok(half>shut&&half<open);
 const p=profile('x_wing_remodel'),lose=k=>u=>u.p.modules.map(m=>p.wingAir.w.slice(0,k).some(r=>r.id===m.part)?0:1);within(reach(unit('x_wing_remodel',{mods:lose(1)}))/open,.7,.8,'one of four wings shot away');assert.equal(reach(unit('x_wing_remodel',{mods:lose(4)})),0,'and all of them');
 const u=unit('x_wing_remodel',{height:3e5});assert.equal(u.inAir,undefined);assert.equal(reach(u),0);assert.equal(C.airHoldStep(u,.1,F,UP,[250,0,0],[0,9,0]),null);assert.equal(u.borne,undefined,'no field in space');assert.equal(C.liftIdleW(u),0);
});
test('level flight: the wings and the repulsorlift bear the weight together, the faster the less for the repulsorlift, and the craft neither sinks nor loses its speed by it',()=>{
 const share=(key,o)=>{const u=fly(key,o),h=high();steps(20);within(u.borne.wing+u.borne.lift,.999,1.001,key+' the whole weight');within(high()-h,-2,8,key+' keeps its height');assert.equal(u.lift,1);assert.ok(!u.out);return {...u.borne,v:C.len(trial.V)};};
 const fast=share('x_wing_remodel',{throttle:1,speed:250}),slow=share('x_wing_remodel',{throttle:.02,speed:120});within(fast.v*3.6,1040,1105,'as fast as before (2026-12-28 with its S-foils closed: docs/foils-in-air-2026-12-28.md, was 1,040-1,052)');within(fast.wing,.65,.8);assert.ok(slow.lift>fast.lift+.2,`${slow.lift} at ${slow.v} m/s, ${fast.lift} at ${fast.v}`);
 assert.ok(share('x_wing_remodel',{throttle:1,speed:250,height:9000}).lift>fast.lift,'higher up more is left to it');within(share('tie_ln_remodel',{throttle:1,speed:250}).lift,.9,1);assert.equal(share('imperial',{throttle:.3,speed:100}).wing,0);
});
test('with the bow down a ship lets a part of its weight go and settles; level again it is caught without a swing, and stops short of the ground',()=>{
 const u=fly('imperial',{height:12000,throttle:.15,speed:100,down:10});let least=1,most=0,was=null,jump=0;const look=s=>{for(let i=0;i<s*30;i++){steps(DT);const k=u.borne.lift;least=Math.min(least,k);most=Math.max(most,k);if(was!=null)jump=Math.max(jump,Math.abs(k-was));was=k;}};
 look(20);within(least,.45,.55,'it lets go of half at the most');assert.ok(climb()<-30,'and sinks: '+climb());nose(0);look(15);within(most,1,1.1001,'the lift it has to spare stops it');assert.ok(jump<.03,'no sudden change: '+jump);within(climb(),-.3,.3,'level');within(u.borne.lift,.999,1.001);const h=high();look(20);within(high()-h,-6,6,'and it stays there (its bow is set level once, and the ground curves away)');assert.equal(u.lift,1);assert.equal(u.fall,undefined);
 // What it is caught with is what the repulsorlift has to spare over the weight, not more: against the same ship without any (its way is bent by its hull and engines alone).
 const caught=ease=>{const u=fly('imperial',{height:12000,throttle:.15,speed:170});C.airMark(u,PLANET,trial.P);trial.V=[170,-40,0];if(ease)u.sinks=.01;const v=climb();let e=0;for(let i=0;i<30;i++){if(!ease)delete u.sinks;steps(DT);e=Math.max(e,-(u.sinks||0));}return {dv:climb()-v,e};},with_=caught(true),alone=caught(false);within(with_.e,.099,.1001,'the margin');within(with_.dv-alone.dv,.2,1.0,'m/s in the first second');
 // A dip before a climb gives no push upward.
 const rise=dip=>{const u=fly('imperial',{height:3000,throttle:.3,speed:170});if(dip){nose(1);steps(1);}nose(-10);steps(10);return climb();};within(rise(true)-rise(false),-1.5,1.5,'it does not raise the ship');
 fly('imperial',{height:900,throttle:0,speed:60,down:20});let low=Infinity,v=0;for(let i=0;i<60*30;i++){steps(DT);low=Math.min(low,high());v=climb();}assert.ok(low>=0&&v>-6,`it eases down over the ground: ${low} m, ${v} m/s`);
});
test('a craft with its bow down goes faster by its own weight, its repulsorlift weaker the whole way',()=>{
 fly('x_wing_remodel',{height:12000,throttle:0,speed:200});steps(15);const level=C.len(trial.V),u=fly('x_wing_remodel',{height:12000,throttle:0,speed:200,down:45});steps(15);assert.ok(C.len(trial.V)>1.5*level,`without thrust, ${C.len(trial.V)} m/s against ${level} level`);assert.ok(u.borne.lift<.71,'at the most what is across its way: the repulsorlift bears '+u.borne.lift);assert.equal(u.lift,1);
});
test('a craft on the ground with its bow down is not driven along it',()=>{fly('x_wing_remodel',{height:0,throttle:0,speed:0,down:45});steps(30);within(C.len(trial.V),0,1);});
test('ships of a fleet battle go down on their repulsorlift and stop at their height; what it does not take leaves the plant to the rest',()=>{
 const u=C.fleetUnit('a','a',copy(profile('imperial')),0),z=C.fleetUnit('z','z',copy(profile('tie_ln_remodel')),1);u.pos=[0,GROUND+6000,0];u.velocity=[100,0,0];z.pos=[0,GROUND+1e6,0];z.order={...z.order,type:'hold',fire:false};u.order={...u.order,type:'move',point:[15000,GROUND+3000,0],fire:false};const b=C.fleetBattle([u,z],true);b.seed=3;let least=1,low=Infinity,asked=[];
 for(let t=0;t<120;t+=.5){C.fleetTick(b,.5,{planet:PLANET});least=Math.min(least,u.borne.lift);low=Math.min(low,C.len(u.pos)-GROUND);if(u.borne.lift<.6)asked.push(C.liftIdleW(u));}
 within(least,.49,.6);within(C.len(u.pos)-GROUND,2950,3080,'at its height');assert.ok(low>2950,'not under it: '+low);within(u.borne.lift,.97,1.03,'the whole weight again');assert.ok(!u.dead&&!u.out&&!u.fall&&!u.crash&&u.lift===1,'no hull that falls');
 assert.ok(asked.length&&asked.every(W=>W>0));const loads=C.shipPowerLoads(u,{}),fixed=l=>l.filter(r=>r.id.startsWith('fixed')).reduce((n,r)=>n+r.requestedInputW,0),full=fixed(loads.loads||loads);u.borne={w:0,wing:0,lift:.5};const eased=C.shipPowerLoads(u,{});within((full-fixed(eased.loads||eased))/C.liftIdleW(u),.95,1.05,'its services ask for that much less');
});
test('without power the wings let it glide, and it still comes down; a hull shot dead falls as it did',()=>{
 const drop=(key,o)=>{const u=C.fleetUnit('a','a',copy(profile(key)),0);u.pos=[0,GROUND+12000,0];u.velocity=[270,0,0];Object.assign(u,o);let t=0;for(;t<600&&!u.crash;t+=.5){C.airMark(u,PLANET);C.planetFall(u,.5,PLANET,()=>.5);}assert.ok(u.crash,key+' comes down');return t;};
 const out={out:'電源喪失',powerLossDisabled:true};assert.ok(drop('x_wing_remodel',out)>drop('x_wing_remodel',{dead:true})+3);assert.equal(drop('imperial',out),drop('imperial',{dead:true}));
});
test('no share is left behind: a reactor shot out, a hull out of action',()=>{
 for(const [name,hit] of [['reactor',u=>{u.mods=u.p.modules.map(m=>m.k==='reactor'?0:1);}],['out',u=>{u.out='艦橋喪失';}]]){const u=C.fleetUnit('a','a',copy(profile('imperial')),0),z=C.fleetUnit('z','z',copy(profile('tie_ln_remodel')),1);u.pos=[0,GROUND+6000,0];u.velocity=[100,0,0];z.pos=[0,GROUND+1e6,0];z.order={...z.order,type:'hold',fire:false};u.order={...u.order,type:'move',point:[15000,GROUND+3000,0],fire:false};const b=C.fleetBattle([u,z],true);
  for(let t=0;t<10;t+=.5)C.fleetTick(b,.5,{planet:PLANET});assert.ok(u.borne.lift<.6);hit(u);C.fleetTick(b,.5,{planet:PLANET});assert.equal(u.borne,undefined,name);assert.equal(u.sinks,undefined,name);assert.equal(C.liftIdleW(u),0);}
});
test('a craft saved with a design keeps the table of its wings; one saved before gets it, from its own blueprint or from today\'s bundled craft; a table that is none is dropped',()=>{
 const s=ship('x_wing_remodel'),S=C.computeStats(s),p=C.craftPowerProfile(s,S);assert.deepEqual(copy(p.wingAir),copy(C.wingAir(s)));
 for(const k of ['x_wing_remodel','tie_in_remodel']){const own=run('YardFleetData').blueprints[k].craft,w=copy(own.craft.powerProfile.wingAir);assert.ok(w.w.length,k);assert.deepEqual(copy(C.wingAir(ship(k))),w,k+': the stored figures are those of the design');
  const old=copy(own);delete old.craft.powerProfile.wingAir;assert.deepEqual(copy(C.cleanDesignCraft(old).craft.powerProfile.wingAir),w,k+' saved before');
  if(old.blueprint)continue;const bad=copy(own);bad.ref=undefined;for(const w of [[{id:1}],[1],[null],'x'])for(const v of [1]){const c=copy(bad);c.craft.powerProfile.wingAir={v,w};const got=C.cleanDesignCraft(c);assert.ok(got?.craft.powerProfile.modules.length);assert.equal(got.craft.powerProfile.wingAir,undefined);}}
});
