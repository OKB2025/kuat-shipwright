// 2026-12-26 (user「地上兵器はスロットル、ブレーキ、ハンドルにした方がいいかも」「スロットルではなくアクセル」; docs/ground-controls-2026-12-26.md): a vehicle on the ground is driven by an accelerator, a brake and a wheel, by the trial's own functions (js/app.js).
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),zlib=require('node:zlib'),car=require('./helpers/small-car.cjs'),{smallWalker,settled}=require('./helpers/small-walker.cjs'),trialOf=require('./helpers/walker-trial.cjs');
const root=path.resolve(process.env.KS_TEST_ROOT||path.join(__dirname,'..')),flight=trialOf(root),{C,near,call,step,look}=flight,app=fs.readFileSync(path.join(root,'js/app.js'),'utf8'),W=C.MOTION.roll;
const heading=()=>call('trialAttitude').heading,turned=(a,b)=>((b-a+540)%360)-180;
const wheels=async()=>{const c=car(C);settled(C,c.s);const t=await flight.start(c.s);look([1,0,0]);step(1);return t;},legs=async()=>{const t=await flight.start(settled(C,smallWalker(C).s));look([1,0,0]);step(1);return t;};
// A vehicle on nozzles: the bundled V-wing taken for one. The reactor's step is left out of the helper, so each step the engines give what the trial asked for in the one before.
const nozzles=async()=>{const s=C.deserialize(JSON.parse(zlib.gunzipSync(fs.readFileSync(path.join(root,'assets/source/examples/v_wing_remodel.json.gz')))));s.shipClass='vehicle';C.remount(s,{keepFitPose:true});C.syncCompartments(s);const t=await flight.start(s,C.fleetProfile(C.computeStats(s),s.name,s)),u=call('trialSystemsUnit'),
 each=()=>{u.propulsion={...(u.propulsion||{}),actualAccelMps2:u.p.propulsion.ratedAccelMps2*Math.min(1,t.thrustWant||0),motionScale:undefined,actualInputW:1,outputRatio:t.thrustWant};};look([1,0,0]);return {t,go:(s,o)=>{t.pedal=o;step(s,{each});}};};

test('the accelerator brings a vehicle on wheels to its full speed; let go it runs out slowly, the brake stops it sooner; it stays at a stand until the brake is put down again, and that drives it backwards',async()=>{
 const t=await wheels(),k=t.walk.w;t.pedal={go:1};step(4);near([t.vf],[W.accel*4],.5);step(8);near([t.vf],[k.speed],1e-6);
 t.pedal={go:0};step(5);near([t.vf],[k.speed-.4*5],.1,'without a pedal');t.pedal={brake:1};step(2);near([t.vf],[k.speed-2-W.brake*2],.4,'with the brake');step(8);assert.equal(t.vf,0);const P=[...t.P];step(3);near(t.P,P,0,'held down it stands');
 t.pedal={brake:0};step(.2);t.pedal={brake:1};step(4);near([t.vf],[-W.back*k.speed],1e-6);assert.equal(t.drive.back,true);t.pedal={go:1};step(1);assert.ok(t.vf>-W.back*k.speed+4,'the accelerator brakes it first');step(4);assert.ok(t.vf>5);
 t.pedal={go:0,brake:0};step(80);assert.equal(t.vf,0,'and it comes to a stand by itself');flight.stop();
});
test('the wheel turns it to its side by as much as it is turned, and springs back; a key turns it over as long as it is held',async()=>{
 const t=await wheels();t.pedal={go:1};step(4);const h=heading();t.pedal={go:1,steer:.5};step(2);near([t.rudder],[1],1e-9);assert.ok(turned(h,heading())>0,'right');t.pedal={go:1,steer:null};step(1.5);assert.equal(t.rudder,0);
 t.keys.add('KeyA');step(.1);assert.ok(t.rudder<0&&t.rudder>-2,'on its way over');step(.3);assert.equal(t.rudder,-2);t.keys.delete('KeyA');step(.4);assert.equal(t.rudder,0);
 t.keys.add('KeyW');t.pedal=null;step(1);assert.ok(t.throttle>.3);t.keys.clear();t.keys.add('KeyS');step(8);assert.equal(t.vf,0);t.keys.clear();
 t.pad={go:.5,brake:0,steer:-.4};step(20);near([t.throttle],[.5],1e-6,'a trigger half down is half the speed');near([t.rudder],[-.8],1e-9);t.pad=null;t.keys.clear();flight.stop();
});
test('a walker obeys the same pedals: it walks, stops on its feet, steps back, and turns on the spot by the wheel alone',async()=>{
 const t=await legs(),k=t.walk.w;t.pedal={go:1};step(3*k.period);near([k.go],[1],1e-6);t.pedal={brake:1};step(2*k.period);near([k.go],[0],1e-6);t.pedal={brake:0};step(.2);t.pedal={brake:1};step(3*k.period);near([k.go],[-.5],1e-6);t.pedal={brake:0};step(6*k.period);near([k.go],[0],1e-6);
 const h=heading(),P=[...t.P];t.pedal={steer:1};step(2*k.period);assert.ok(turned(h,heading())>5);assert.ok(C.len(C.sub(t.P,P))<.5*k.h);flight.stop();
});
test('a vehicle on nozzles: full thrust with the pedal down, a light pull against its way without one, all of it to brake; it comes to a stand and drives backwards stern first; it keeps itself level and over its ground',async()=>{
 const {t,go}=await nozzles();assert.equal(t.still,false);assert.equal(!!t.walk,false);go(6,{go:1});const v=t.vf;assert.ok(v>20);go(1,{});assert.ok(t.vf<v&&t.vf>v*.8,`out of ${v} it keeps ${t.vf}`);near([t.throttle],[-.2],1e-9);const w=t.vf;go(1,{brake:1});assert.ok(w-t.vf>2*(v-w),`the brake is far stronger: ${v} ${w} ${t.vf}`);
 go(60,{brake:1});near([t.vf],[0],.01);const P=[...t.P];go(3,{brake:1});near(t.P,P,.05,'it stands');go(.2,{});go(4,{brake:1});assert.ok(t.vf<-3,'backwards '+t.vf);const back=t.vf;go(3,{brake:1});assert.ok(t.vf<back,'and on, not turned about to run forward');
 go(3,{go:1});assert.ok(t.vf>0);const h=heading();go(2,{go:1,steer:1});assert.ok(turned(h,heading())>0);go(60,{});near([t.vf],[0],.01);
 t.R=[Math.cos(.2),Math.sin(.2),0,-Math.sin(.2),Math.cos(.2),0,0,0,1];const low=C.len(t.P);t.P=C.add(t.P,C.mul(C.norm(t.P),20));go(8,{});assert.ok(Math.abs(call('trialAttitude').pitch)<.03,'level again');near([C.len(t.P)],[low],.05,'down to its ground');flight.stop();
});
test('nothing changes until a pedal or the wheel is touched, and a new start forgets them',async()=>{
 const t=await wheels();t.throttle=1;step(3);assert.equal(t.drive,null);const v=t.vf;assert.ok(v>5);t.pedal={go:1};step(.1);assert.ok(t.drive);call('trialReset');assert.deepEqual([t.drive,t.pedal,t.pad,t.throttle],[null,null,null,0]);flight.stop();
});
test('on the ground the panel has the wheel and the pedals in place of the lever, the arrows and the stick; a ship keeps hers',()=>{
 const hud=/function trialHudHTML\(\)\{[^]*?\n\}\n/.exec(app)[0],run=(ground,still,walk)=>{const x=vm.createContext({ground,still,walk});vm.runInContext(`const C={VOLLEY:{name:{}}},ship=null,esc=String,GUN_MODES={free:{name:'',short:''}},TRIAL_MSL_AIM_NAME={auto:''},trial={ground,still,walk:walk?{w:{}}:null,launchers:[],p:{}},f=()=>'',trialWhere=f,trialFoilButtonHTML=f,trialCamName=f,trialSandbox=f,trialPlaceCan=f,trialSys=()=>({name:''}),trialStartFree=f,trialStartOpt=()=>({name:''}),trialCanSpawn=f,trialWingCan=f,trialFlyingCraft=f,trialStillText=f,trialGunSwitchButtons=f,trialDefenseEnabled=f,trialThrottleCommand=()=>0,trialRudderText=f,trialMissileHudState=()=>({text:''}),trialSwKinds=()=>[],trialHasFoils=f;${hud}`,x);return vm.runInContext('trialHudHTML()',x);};
 const has=(s,...k)=>k.map(k=>s.includes(k));const ship=run(false,false,false),tank=run(true,false,false),walker=run(true,false,true),still=run(true,true,false);
 for(const s of [tank,walker])assert.deepEqual(has(s,'data-th-handle','data-th-go','data-th-brake','data-th-throttle','data-th-rudderbar','data-th-stick','スロットル','アクセル'),[true,true,true,false,false,false,false,true]);
 assert.deepEqual(has(ship,'data-th-handle','data-th-go','data-th-brake','data-th-throttle','data-th-rudderbar','data-th-stick','アクセル'),[false,false,false,true,true,true,false]);assert.deepEqual(has(still,'data-th-handle','data-th-go','data-th-throttle','data-th-stick'),[false,false,false,false]);
});
