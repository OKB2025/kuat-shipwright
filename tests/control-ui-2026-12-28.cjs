// 2026-12-28 (user「地上兵器や艦船、航空機の操作UIも他のゲームなどを参考に作り直して」「1 操縦桿」; docs/control-ui-2026-12-28.md): the left thumb moves, the right one aims and fires. The trial's own functions (js/app.js), without a page.
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),zlib=require('node:zlib'),car=require('./helpers/small-car.cjs'),{settled}=require('./helpers/small-walker.cjs');
const root=path.resolve(process.env.KS_TEST_ROOT||path.join(__dirname,'..')),flight=require('./helpers/walker-trial.cjs')(root),{C,call,run,step,look,notes}=flight,app=fs.readFileSync(path.join(root,'js/app.js'),'utf8'),css=fs.readFileSync(path.join(root,'js/design-ui.css'),'utf8'),deg=180/Math.PI;
// Out in space, 160 km up, bow to +x, upright.
run('var trialStartFree=()=>null;const groundFigures=trialFigures,groundPose=trialInitialPose;');
const space=on=>run(on?`trialFigures=()=>({ok:true});trialInitialPose=()=>({P:[0,${flight.RADIUS+160000},0],R:[1,0,0,0,1,0,0,0,1]})`:'trialFigures=groundFigures;trialInitialPose=groundPose');
const kept={},made=name=>kept[name]||=(()=>{const s=C.deserialize(JSON.parse(zlib.gunzipSync(fs.readFileSync(path.join(root,'assets/source/examples',name+'.json.gz')))));C.remount(s,{keepFitPose:true});C.syncCompartments(s);return {s,p:C.fleetProfile(C.computeStats(s),s.name,s)};})();
const fly=async(name,throttle=.7)=>{space(true);const {s,p}=made(name),t=await flight.start(s,p),u=call('trialSystemsUnit'),
 each=()=>{u.propulsion={...(u.propulsion||{}),actualAccelMps2:u.p.propulsion.ratedAccelMps2*Math.min(1,t.thrustWant||0),motionScale:undefined,actualInputW:1,outputRatio:t.thrustWant};},go=s=>step(s,{each,dt:1/20}),at=()=>{const a=call('trialAttitude');return {h:a.heading,p:a.pitch*deg,b:a.bank*deg};};look([1,0,0]);t.throttle=throttle;go(3);return {t,u,go,at};};
const turned=(a,b)=>((b-a+540)%360)-180;

// 2026-12-30 (user「右、左をロール、そしてラダーペダルを入れる形に操作を変えたい」): was a stick that banked the craft into a level turn and brought it back upright.
test('a craft\'s stick to the side rolls it and nothing else; let go, it stays banked and flies on; banked and pulled, it turns; 「水平」 brings it upright',async()=>{
 const {t,go,at}=await fly('x_wing_remodel');assert.equal(t.craft,true);
 for(const x of [.6,-.6]){const a=at();t.stick={x,y:0};go(.5);t.stick={x:0,y:0};go(1.5);const b=at();assert.equal(Math.sign(b.b),Math.sign(x));assert.ok(Math.abs(b.b)>10,`rolls ${b.b}`);assert.ok(Math.abs(turned(a.h,b.h))<1&&Math.abs(b.p-a.p)<1,'the nose stays where it was');
  go(3);assert.ok(Math.abs(at().b-b.b)<.5,'and the bank stays');const c=at();t.stick={x:0,y:1};go(1);t.stick={x:0,y:0};go(.5);assert.ok(turned(c.h,at().h)*Math.sign(x)>3,'pulled, it turns to the side it leans to');call('trialCommand','neutral');go(5);assert.ok(Math.abs(at().b)<.5&&Math.abs(at().p)<.5);}
 flight.stop();
});
test('the two pedals swing the nose, the deeper the faster, against each other when both are down; keys and the gamepad work them too; a ship has none',async()=>{
 const {t,go,at}=await fly('x_wing_remodel'),of=f=>{const a=at();t.feet=f;go(1);t.feet=null;const b=at();go(1);call('trialCommand','neutral');go(3);return {d:turned(a.h,b.h),b:b.b,p:b.p-a.p};},r=of({l:0,r:1}),half=of({l:0,r:.5}),l=of({l:1,r:0}),both=of({l:1,r:1});
 assert.ok(r.d>5&&Math.abs(r.b)<3&&Math.abs(r.p)<3,JSON.stringify(r));assert.ok(half.d>0&&half.d<r.d*.7);assert.ok(l.d<-5);assert.ok(Math.abs(both.d)<.2);
 const hold=(...k)=>{t.keys.clear();for(const c of k)t.keys.add(c);run(app.match(/const TRIAL_HOLD=[^\n]*/)[0].replace('const ','var '));run(app.match(/function trialKeyStick\(\)\{[^\n]*/)[0]);call('trialKeyStick');};
 hold('KeyE');assert.equal(call('trialFeetInput'),1);assert.equal(call('trialStickInput').x,0);hold('KeyA');assert.equal(call('trialFeetInput'),0);assert.equal(call('trialStickInput').x,-1);hold();t.padFeet=-1;assert.equal(call('trialFeetInput'),-1);t.padFeet=0;flight.stop();
 const s=await fly('cr90');s.t.feet={l:0,r:1};assert.equal(call('trialFeetInput'),0);hold('KeyE');assert.equal(call('trialStickInput').x,1,'Q and E roll a ship');hold();s.t.feet=null;flight.stop();
});
// The panel itself, with nothing else on it.
const hud=/const TRIAL_ICON=[^]*?\n(?=function trialBindHud\()/.exec(app)[0],panel=(style,craft)=>{const x=vm.createContext({style,craft});vm.runInContext(`const TRIAL_LEVER_ASTERN=50,trialLeverOf=t=>t,trialThrottleText=()=>"",C={VOLLEY:{name:{}}},ship=null,esc=String,GUN_MODES={free:{name:'',short:''}},TRIAL_MSL_AIM_NAME={auto:''},trial={craft,ground:false,launchers:[],p:{}},f=()=>'',trialWhere=f,trialFoilButtonHTML=f,trialCamName=f,trialSandbox=f,trialPlaceCan=f,trialSys=()=>({name:''}),trialStartFree=f,trialStartOpt=()=>({name:''}),trialCanSpawn=f,trialWingCan=f,trialFlyingCraft=f,trialStillText=f,trialGunSwitchButtons=f,trialDefenseEnabled=f,trialThrottleCommand=()=>0,trialGateButtonHTML=f,trialLandButtonHTML=f,trialRudderText=f,trialMissileHudState=()=>({text:''}),trialSwKinds=()=>[],trialHasFoils=f,TRIAL_STICK={roll:'ロールとペダル',turn:'傾けて曲がる'},trialStickStyle=()=>style,trialRolls=()=>craft&&style==='roll';${hud}`,x);return vm.runInContext('trialHudHTML()',x);};
// 2026-12-30 (user「操縦桿方式は今の方式も残しつつ選べる形にして」): the way of 2026-12-28 stays, to be picked.
test('flown by 「傾けて曲がる」 a craft\'s stick to the side leans it over and turns it that way, in height; let go, it comes back level and the turn stops',async()=>{
 call('trialStickSet','turn');
 const {t,go,at}=await fly('x_wing_remodel');assert.equal(t.craft,true);
 for(const x of [.8,-.8]){const a=at();t.stick={x,y:0};go(3);const b=at();assert.equal(Math.sign(b.b),Math.sign(x));assert.ok(Math.abs(b.b)>35&&Math.abs(b.b)<60,`leans ${b.b}`);assert.ok(turned(a.h,b.h)*Math.sign(x)>30,`turns ${turned(a.h,b.h)}`);assert.ok(Math.abs(b.p)<2,`keeps its height ${b.p}`);
  t.stick={x:0,y:0};go(4);const c=at();assert.ok(Math.abs(c.b)<1.5);assert.ok(Math.abs(turned(c.h,(go(1),at().h)))<.2,'and flies straight on');}
 t.stick={x:0,y:1};go(1);assert.ok(at().p>10,'pulled, the nose rises');t.stick={x:1,y:0};go(2);assert.ok(Math.abs(at().p)<80);
 const w=[3,0,0],m=[3,1,1];call('trialBankTurn',w,{pitch:1.4,bank:0},m,1,1);assert.equal(w[0],3,'near the vertical it rolls no faster than it can');assert.equal(call('trialFeetInput'),0);call('trialStickSet','roll');flight.stop();
});
test('half over it turns less than full over; keys held turn it and Q and E roll it as before, without coming back by itself',async()=>{
 call('trialStickSet','turn');
 const {t,go,at}=await fly('x_wing_remodel'),of=x=>{const a=at().h;t.stick={x,y:0};go(3);t.stick={x:0,y:0};const d=turned(a,at().h);go(3);return d;};assert.ok(of(.5)<of(1)*.6);
 t.keys.add('KeyD');go(2);assert.ok(at().b>30,'D leans it to starboard');t.keys.clear();go(4);assert.ok(Math.abs(at().b)<1.5);
 t.keyStick={x:1,y:0};go(.3);t.keyStick={x:0,y:0};const b=at().b;assert.ok(Math.abs(b)>5);go(3);assert.ok(Math.abs(at().b-b)<12,'a roll of one\'s own stays');assert.equal(call('trialFeetInput'),0);call('trialStickSet','roll');flight.stop();
});
test('which of the two ways a craft\'s stick works is picked in the menu and the settings, kept on the device, and shown on the panel; at first it rolls',async()=>{
 const {t}=await fly('x_wing_remodel'),kept={};flight.x.LS={get:k=>kept[k]??null,set:(k,v)=>{kept[k]=v;}};
 run('trialStickPick=null');assert.equal(call('trialStickStyle'),'roll');let h=panel('roll',true);assert.match(h,/data-th-feet/);assert.match(h,/操縦桿 ロールとペダル/);assert.match(h,/左<br>ロール/);
 call('trialStickSet','turn');assert.equal(kept['yard.craftStick'],'turn');run('trialStickPick=null');assert.equal(call('trialStickStyle'),'turn');h=panel('turn',true);assert.doesNotMatch(h,/data-th-feet|左<br>ロール/);assert.match(h,/操縦桿 傾けて曲がる/);assert.match(h,/離すと水平に戻る。/);
 t.feet={l:0,r:1};assert.equal(call('trialFeetInput'),0,'no pedals then');call('trialStickSet','何か');assert.equal(call('trialStickStyle'),'roll');assert.equal(t.feet,null);flight.stop();
 assert.doesNotMatch(panel('roll',false),/data-trial-cmd="stick"/,'a ship has one way only');
 assert.match(app,/data-title-stick="\$\{k\}"/);assert.match(app,/if \(d\.titleStick\) \{ trialStickSet\(d\.titleStick\)/);
});
test('a ship\'s stick is her helm: she turns as far as it is over and straightens when it is let go; an order left by the keys gives way',async()=>{
 const {t,go,at}=await fly('cr90');t.rudder=-2;t.helm=null;go(3);const port=at().h;assert.ok(turned(90,port)<0);t.rudder=0;t.helm=1;go(20);const a=at();assert.ok(turned(port,a.h)>20);assert.ok(Math.abs(a.b)<1);t.helm=null;go(6);const h=at().h;go(5);assert.ok(Math.abs(turned(h,at().h))<.2);flight.stop();
});
test('a course: she comes to it by herself, upright, and says so; a touch of the helm takes it back; craft and vehicles take none',async()=>{
 const {t,go,at}=await fly('cr90'),dir=call('trialCourseDir',{hdg:130/deg,climb:8/deg});assert.equal(call('trialCourseSet',dir),true);for(let i=0;i<30&&t.course;i++)go(2);const a=at();assert.equal(t.course,null);assert.ok(Math.abs(turned(130,a.h))<.6&&Math.abs(a.p-8)<.6&&Math.abs(a.b)<.6,JSON.stringify(a));assert.ok([...notes].some(n=>/進路に乗りました/.test(n)));
 call('trialCourseSet',call('trialCourseDir',{hdg:0,climb:0}));go(1);assert.ok(t.course);t.helm=.3;go(.1);assert.equal(t.course,null);t.helm=null;
 call('trialCourseSet',call('trialCourseDir',{hdg:0,climb:0}));call('trialReset');assert.equal(t.course,null,'nor is it kept by a new start');flight.stop();const x=await fly('x_wing_remodel');assert.equal(call('trialCourseSet',dir),false);x.t.course={hdg:4,climb:0};const h=x.at().h;x.go(1);assert.equal(x.t.course,null,'nor does one take over the ship\'s it came out of');assert.ok(Math.abs(turned(h,x.at().h))<.2);flight.stop();
});
test('the marks over the view: where she really goes shows as soon as it leaves the bow, the course while she turns to it; nothing is asked of the picture past its far plane',async()=>{
 const {t,go}=await fly('cr90'),els={};flight.x.hudBox={getBoundingClientRect:()=>({left:0,top:0,right:900,bottom:600,width:900,height:600}),querySelector:s=>els[/data-th="(\w+)"/.exec(s)[1]]||=(()=>{const em={textContent:''};return {hidden:true,style:{},em,querySelector:()=>em};})()};
 run("var trialDurText=s=>s+' 秒';page={find:s=>s==='#trialHud'?hudBox:null};view.cam.far=90000;view.project=p=>{const e=C.sub(p,view.eye()),L=C.len(e),d=trialApplyT(trial.R,e);return [450+d[2]/L*400,300-d[1]/L*400,L>view.cam.far?1.01:.9];}");
 try{t.helm=null;t.V=t.R.slice(0,3).map(v=>v*900);call('trialWayHud');assert.equal(els.drift.hidden,true,'straight on there is nothing to show');t.helm=1;go(5);call('trialWayHud');assert.equal(els.drift.hidden,false);assert.match(els.drift.em.textContent,/^流れ 左へ\d+°$/,'turning to starboard she still drifts to port');assert.doesNotMatch(els.drift.className,/ r( |$)/,'its word on the far side from the sight');
  {const V=t.V,f=t.R.slice(0,3),s=t.R.slice(6,9);t.V=f.map((v,i)=>(v+s[i]*.15)*900);call('trialWayHud');assert.match(els.drift.className,/ r( |$)/);assert.ok(els.bow.hidden||/ bare$/.test(els.bow.className),'nor two words on one another');t.V=V;}t.helm=null;assert.equal(els.course.hidden,true);
  call('trialCourseSet',call('trialCourseDir',{hdg:170/deg,climb:0}));go(.2);call('trialWayHud');assert.equal(els.course.hidden,false);assert.match(t.courseText,/^進路 右\d+°・あと /);t.course=null;call('trialWayHud');assert.equal(els.course.hidden,true);assert.equal(t.courseText,'');
 }finally{run('page=null');}flight.stop();
});
test('no thrust while the guns take the plant: a short refill passes unsaid, a long one is called what it is; engines that cannot run are said at once',async()=>{
 const {t,u}=await fly('cr90'),say=()=>call('trialPropulsionWarning');run('var mainOutput=trialMainOutput,output=1;trialMainOutput=()=>output');t.throttle=.7;t.noThrust=null;t.power={got:{weapons:1e18}};assert.equal(say(),'');run('output=0');assert.equal(say(),'');t.t+=1;assert.equal(say(),'');t.t+=2.5;assert.equal(say(),'出力を砲の充電へ回しています。その間は推力が出ません。');
 run('output=1');assert.equal(say(),'');run('output=0');assert.equal(say(),'','counted anew');t.power={got:{weapons:0}};t.t+=1.5;assert.match(say(),/^推進出力が得られません/);const f=C.powerFactor;try{C.powerFactor=(v,k,...a)=>k==='engine'?0:f(v,k,...a);t.noThrust=null;t.power={got:{weapons:1e18}};assert.match(say(),/^推進出力が得られません/);}finally{C.powerFactor=f;run('trialMainOutput=mainOutput');}flight.stop();
});
// 2026-12-28 changed (user「逆噴射の後退ができるようにして」, docs/reverse-thrust-2026-12-28.md): below 「停止」 the lever has 「後退」, over the quarter kept for it.
test('the lever: its stops run from astern to full, what is shown and what a finger sets agree, one step up and down goes from stop to stop, down to astern',async()=>{
 const {t}=await fly('cr90',0),stops=[...call('trialLeverStops')].map(s=>[...s]);assert.deepEqual(stops.map(s=>s[1]),['全速','3/4','1/2','1/4','停止','後進']);
 for(const v of [-1,-.4,0,.1,.33,.5,.8,1])assert.ok(Math.abs(call('trialLeverValue',call('trialLeverAt',v))-v)<1e-9);assert.deepEqual([call('trialLeverValue',-.1),call('trialLeverValue',2)],[-1,1]);assert.equal(call('trialLeverAt',0),.25);
 const seen=[];for(let i=0;i<5;i++){call('trialCommand','lever+');seen.push(t.throttle);}assert.deepEqual(seen,[.25,.5,.75,1,1]);t.throttle=.6;call('trialCommand','lever-');assert.equal(t.throttle,.5);t.throttle=.25;for(const v of [0,-1,-1]){call('trialCommand','lever-');assert.equal(t.throttle,v);}flight.stop();
});
test('「拡大」 shows it three times as large and leaves the sight where it was; looking about leaves the guns on what they were on',async()=>{
 const {t}=await fly('cr90'),c=flight.view.cam;for(let i=0;i<20;i++)call('trialViewStep',c,.05);assert.ok(Math.abs(c.fov-.72)<1e-9);call('trialCommand','zoom');for(let i=0;i<20;i++)call('trialViewStep',c,.05);assert.ok(Math.abs(Math.tan(.36)/Math.tan(c.fov/2)-3)<1e-9);call('trialCommand','zoom');for(let i=0;i<20;i++)call('trialViewStep',c,.05);assert.ok(Math.abs(c.fov-.72)<1e-9);
 t.camF||=[...t.R];Object.assign(c,{th:1,ph:1.2});call('trialFreeLook',true);const d=[...call('trialSight').dir];call('trialLookBy',300,-40);assert.notEqual(c.th,1);assert.deepEqual([...call('trialSight').dir],d);call('trialFreeLook',false);assert.deepEqual([c.th,c.ph],[1,1.2],'and the view comes back');assert.equal(t.freeLook,null);flight.stop();
});
test('「目標」 goes through the enemies from the nearest on, then frees the guns again; friends and the lost are left out',async()=>{
 const {t}=await fly('cr90'),foe=(name,x,more={})=>({name,alive:true,pos:[t.P[0]+x,t.P[1],t.P[2]],radius:10,...more});t.targets=[foe('far',9000),foe('near',2000),foe('friend',500,{ally:true}),foe('gone',100,{alive:false})];
 const seq=[];for(let i=0;i<3;i++){call('trialTargetNext');seq.push([t.gunMode,t.gunTarget?.name]);}assert.deepEqual(seq,[['enemy','near'],['enemy','far'],['free',undefined]]);
 const [far,near]=t.targets;t.gunMode='enemy';t.gunTarget=near;t.aim={lock:near};call('trialTargetNext');assert.equal(t.gunTarget,far);assert.equal(call('trialGunTarget',near),far,'the one still in the sight does not take the guns back');call('trialGunTarget',null);assert.equal(call('trialGunTarget',near),near,'until the sight has left it');t.gunMode='free';t.aim={lock:null};t.targets=[];notes.length=0;call('trialTargetNext');assert.match(notes[0],/目標がありません/);flight.stop();
});
test('why the guns are silent is said in words, one reason at a time, and only when they are asked to fire',async()=>{
 const {t,u}=await fly('cr90'),gun=o=>({id:1,k:'stl',pd:false,dead:false,ready:false,held:false,reload:0,starved:false,charge:1,power:1,arc:true,clearDir:[1,0,0],clear:true,aimed:true,cycle:1,barrels:1,...o}),why=o=>{t.turrets=[gun(o)];t.weaponSets=null;return call('trialWhyNot');};t.energy={E:1e9,cap:1e9};u.order={};t.fire=false;t.askedAt=null;t.aim={lock:null};assert.equal(why({arc:false}),null,'nobody asks');t.fire=true;
 const cruising=C.cruising;C.cruising=()=>false;try{
  assert.equal(why({ready:true}),null,'they fire');for(const [o,re] of [[{held:true},/味方が射線/],[{arc:false},/射界の外/],[{clear:false},/自分の船体/],[{gasStarved:true},/ガス切れ/],[{charge:0},/充電装置/],[{aimed:false},/回しています/],[{reload:4.2},/装填中 あと 5 秒/],[{starved:true},/砲を充電中/],[{rechargeT:2,aimed:false},/充填中/],[{rule:{beam:{feed:{}}},starved:true},/準備中/],[{},/準備中/]])assert.match(why(o).text,re,JSON.stringify(o));
  u.p.shellGuns=[{id:1,shells:0}];assert.equal(why({rule:{rail:{}},starved:true}).text,'弾切れ');delete u.p.shellGuns;
  assert.equal(why({starved:true,shotAt:t.t-.5}),null,'between two shots of steady fire nothing is said');assert.ok(why({starved:true,shotAt:t.t-2}));
  t.gunMode='home';assert.deepEqual({...why({arc:false})},{text:'砲を固定中：押すと解除',cmd:'gun:free'});t.gunMode='free';assert.match(why({dead:true}).text,/壊れています/);t.jump={phase:'spool'};assert.equal(why({arc:false}),null,'nor in the middle of a jump');t.jump=null;
 }finally{C.cruising=cruising;}
 t.turrets=[];flight.stop();
});
test('the wheel: the thumb slides from it onto the accelerator and the brake and steers on; slid out over the top, the accelerator stays down until the brake or another press',()=>{
 const el=(top,height)=>{const l={};return {addEventListener:(e,f)=>(l[e]||=[]).push(f),fire(e,x,y,id=1){for(const f of l[e]||[])f({preventDefault(){},pointerId:id,clientX:x,clientY:y});},setPointerCapture(){},classList:{add(){},remove(){}},getBoundingClientRect:()=>({left:0,width:100,top,height})};},els={handle:el(50,92),go:el(0,46),brake:el(150,44)};
 const x=vm.createContext({trial:{pedal:null},C:{clamp:(a,b,c)=>Math.max(b,Math.min(c,a))}}),i=app.indexOf('function trialBindDrive(');vm.runInContext(app.slice(i,app.indexOf('\n}\n',i)+3),x);x.hud={querySelector:s=>els[/data-th-(\w+)/.exec(s)[1]]||null};vm.runInContext('trialBindDrive(hud)',x);const p=()=>x.trial.pedal;
 els.handle.fire('pointerdown',50,90);assert.deepEqual([p().steer,p().go,p().brake],[0,0,0]);els.handle.fire('pointermove',71,90);assert.equal(p().steer,.5);els.handle.fire('pointermove',71,20);assert.deepEqual([p().go,p().brake,p().steer],[1,0,.5]);els.handle.fire('pointermove',8,170);assert.deepEqual([p().go,p().brake,p().steer],[0,1,-1]);els.handle.fire('pointerup',8,170);assert.deepEqual([p().go,p().brake,p().steer],[0,0,null]);
 els.go.fire('pointerdown',50,20);els.go.fire('pointermove',50,-20);assert.equal(p().lock,true);els.go.fire('pointerup',50,-20);assert.deepEqual([p().go,p().lock],[0,true]);els.go.fire('pointerdown',50,20);els.go.fire('pointerup',50,20);assert.equal(p().lock,false);
 els.go.fire('pointerdown',50,20);els.go.fire('pointermove',50,-20);els.go.fire('pointerup',50,-20);els.brake.fire('pointerdown',50,170);assert.equal(p().lock,false,'the brake lets it go');els.brake.fire('pointerup',50,170);
});
test('a finger on the pedals: higher is deeper, it slides from one to the other, two fingers count each for its own, and let go both are up',()=>{
 const h={},box={getBoundingClientRect:()=>({left:100,top:200,width:106,height:78}),setPointerCapture(){},addEventListener:(k,f)=>h[k]=f},hud={querySelector:s=>s==='[data-th-feet]'?box:null},go=(k,id,x,y)=>h[k]({pointerId:id,clientX:x,clientY:y,preventDefault(){}});x=vm.createContext({hud,trial:{feet:null,craft:true},TRIAL_HAND:{foot:.25},trialRolls:()=>true,C:{clamp:(a,b,c)=>Math.max(b,Math.min(c,a))}}),part=n=>{const i=app.indexOf('function '+n+'(');return app.slice(i,app.indexOf('\n}\n',i)+3);};vm.runInContext(part('trialBindFeet')+/function trialFeetInput.*/.exec(app)[0]+'\n'+/function trialFeetHud.*/.exec(app)[0]+'\ntrialBindFeet(hud)',x);const f=()=>{const v=x.trial.feet;return v&&{l:+v.l.toFixed(2),r:+v.r.toFixed(2)};};
 go('pointerdown',1,120,205);assert.deepEqual(f(),{l:1,r:0});go('pointermove',1,120,275);assert.deepEqual(f(),{l:.25,r:0});go('pointermove',1,190,239);assert.equal(f().l,0);assert.ok(f().r>.5&&f().r<.75);go('pointerdown',2,110,205);assert.equal(f().l,1);go('pointerup',2,110,205);assert.equal(f().l,0);go('pointerup',1,190,239);assert.equal(f(),null);
});
test('an accelerator that is held on drives as one under the thumb does',async()=>{
 space(false);const c=car(C);settled(C,c.s);const t=await flight.start(c.s);look([1,0,0]);step(1);t.pedal={go:0,lock:true};step(6);const v=t.vf;assert.ok(v>5);t.pedal={go:0,brake:.6,lock:true};step(1);assert.equal(t.pedal.lock,false,'any brake lets it go');assert.ok(t.vf<v);flight.stop();
});
test('nothing on the panel for a thumb is under 44 points, and flown by keys the thumbs\' buttons go away',()=>{
 const size=(sel,k)=>{const m=[...css.matchAll(new RegExp(`(?:^|\\n) *#trialHud ${sel}\\{([^}]*)\\}`,'g'))].map(m=>new RegExp(`(?:^|;)(?:min-)?${k}:(\\d+)px`).exec(m[1])?.[1]).filter(Boolean).map(Number);return m[0];};
 for(const [sel,k] of [['\\.th-ic','height'],['\\.th-rb','width'],['\\.th-tag','height'],['\\.th-own','height'],['\\.th-pedal','height'],['\\.th-foot','height'],['\\.th-foot','width'],['\\.th-lever','width'],['\\.th-fire','--sz'],['\\.th-msl','--sz'],['\\.th-free','height']]){const v=size(sel,k);assert.ok(v>=44,`${sel} ${k} ${v}`);}
 assert.match(css,/#trialHud\.keys :is\(\.th-fire,\.th-msl,\.th-rb,\.th-stick,\.th-above,\.th-handle,\.th-feet\)\{display:none\}/);
});
