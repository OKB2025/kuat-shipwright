// 2026-12-22 #184 (user「MGLT値は通常航行の最速／停止力は戦闘時(ターボレーザー/イオン砲を発射するのに必要)／シールドの有無は関係ない」):
// a design's MGLT is its top speed in normal travel, at 1 MGLT = c / 1e6; in battle the holding force is on and the same MGLT is
// 20 m/s each; turbolasers and ion cannons fire only under that force; the shield, stowed or deployed, changes no speed.
// Run: node --test tests/normal-top-speed-2026-12-22.cjs
'use strict';
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict'),{test}=require('node:test');
const root=path.resolve(process.env.KS_TEST_ROOT||path.join(__dirname,'..')),{C,R}=require(path.join(root,'scripts/update-ship-examples.cjs')).loadRuntime(root);
const D=require('./helpers/user-dreadnought.cjs');let made=null;const profile=()=>(made||(made=D.design(C))).profile;
const near=(a,b,rel,msg)=>assert.ok(Math.abs(a-b)<=rel*Math.max(Math.abs(a),Math.abs(b)),`${msg||''} ${a} vs ${b}`),plain=x=>JSON.parse(JSON.stringify(x));
const unit=cruising=>{const u=C.fleetUnit('a','nebulonb',profile(),0);if(cruising)u.cruising=true;u.maneuver=0;u.turnUse=0;u.hyperE=1e40;u.velocity=[0,0,0];return u;};

test('an MGLT is a millionth of the speed of light in normal travel and 20 m/s in battle, whatever the shield does',()=>{
 const u=unit(true),mglt=u.p.maxSpeed/20;near(C.normalTopSpeed(u),mglt*299.792458,1e-12);near(C.normalTopSpeed({p:{maxSpeed:1200}}),17987.54748,1e-9,'an Imperial-class: 60 MGLT, 18 km/s');
 for(const stowed of [true,false]){u.stowed=stowed;u.cruising=true;for(const ctl of [C.TRAFFIC_CONTROL.controlledSpeedMps,C.TRAFFIC_CONTROL.laneSpeedMps])assert.equal(C.unitSpeedLimit(u,ctl),C.normalTopSpeed(u),'normal travel');delete u.cruising;assert.equal(C.unitSpeedLimit(u),u.p.maxSpeed,'in battle');}
 /* a design whose MGLT is above it keeps to the controlled speed */const fast=unit(true);fast.p={...fast.p,maxSpeed:C.TRAFFIC_CONTROL.laneSpeedMps};assert.equal(C.unitSpeedLimit(fast,1e5),1e5);
});
test('turbolasers and ion cannons fire only under the holding force; lasers and point defence do not ask it',()=>{
 const free={cruising:true};for(const m of [{gun:40,heat:{}},{gun:0,ion:40,heat:{}},{gun:40,ion:40,heat:{}}]){assert.equal(C.recoilMount(m),true);assert.equal(C.holdingFireOk(free,m),false);assert.equal(C.holdingFireOk({},m),true);}
 assert.equal(C.holdingFireOk(free,{gun:.001}),true);
 const app=fs.readFileSync(path.join(root,'js/app.js'),'utf8'),a=app.indexOf('const trialRecoilGun='),b=app.indexOf('function trialTurretState(',a);assert.ok(a>0&&b>a);const me={cruising:true,order:{}},cx=vm.createContext({trial:{},trialSystemsUnit:()=>me});vm.runInContext(app.slice(a,b)+';globalThis.on=trialGunSwitchOn;globalThis.ordered=trialGunOrdered;',cx);
 const guns={turbolaser:{fed:true},ion:{fed:true,ionOnly:true,ionAny:true},laser:{fed:false}};
 assert.deepEqual(Object.values(guns).map(g=>cx.on(g)),[false,false,true],'cruising');assert.deepEqual(Object.values(guns).map(g=>cx.ordered(g)),[true,true,true],'the trigger still asks for them');
 delete me.cruising;assert.deepEqual(Object.values(guns).map(g=>cx.on(g)),[true,true,true]);me.order.ion='off';assert.equal(cx.on(guns.ion),false,'its own switch');assert.equal(cx.ordered(guns.ion),false,'switched off, it does not call the force up');
});
const world=(n=3)=>{const p=profile(),own={design:'own',air:[],ground:[],troops:0},w=R.createWorld({region:'kuat',seed:13,sensors:false,designs:[{key:'own',name:'Own',p,info:{capital:false,sensor:1}},{key:'enemy',name:'Enemy',p:plain(p),info:{capital:false,sensor:1}}],sides:[{faction:'rebel',ai:false},{faction:'empire',ai:false}],fleets:[Array.from({length:n},()=>own),[{design:'enemy',air:[],ground:[],troops:0}]]});const us=[...w.units.values()].filter(x=>x.side===0);return {w,us,g:w.groups.get(us[0].group),dir:[Math.cos(us[0].yaw),0,Math.sin(us[0].yaw)]};};
test('the strategic map: ships in formation run at their MGLT, together, and stop at the mark — the same with the shields kept up',()=>{
 const run=stow=>{const {w,us,g,dir}=world(),way=1.2e6,to=us[0].pos.map((x,i)=>x+dir[i]*way);assert.equal(R.orderGroup(w,g.id,{type:'move',point:to,stow,stay:true/* 2026-12-28 to stop there: docs/idle-cruise-2026-12-28.md */}),true);let top=0,lag=0,t=null,rest=0;
  for(let i=0;i<800;i++){R.tick(w,.25);const v=us.map(u=>C.len(u.velocity));top=Math.max(top,...v);lag=Math.max(lag,...us.map(u=>C.len(C.sub(u.pos,g.tf.ref))));rest=Math.max(...v)<5?rest+1:0;if(i>40&&rest===8){t=i*.25;break;}}
  const c=[0,1,2].map(k=>us.reduce((n,u)=>n+u.pos[k],0)/us.length);return {top,lag,t,off:C.len(C.sub(c,to)),limit:C.normalTopSpeed(us[0])};};
 const a=run('auto'),b=run('deploy');for(const x of [a,b]){assert.ok(x.top<=x.limit*1.002&&x.top>x.limit*.85,`top ${x.top} of ${x.limit}`);assert.ok(x.t!=null&&x.t<120,'it stops: '+x.t);assert.ok(x.off<15e3,'at the mark: '+x.off);assert.ok(x.lag<15e3,'together: '+x.lag);}
 near(a.top,b.top,1e-6,'the shield changes nothing');assert.equal(a.t,b.t);
});
test('out of hyperspace a ship comes at its MGLT at most, not at the controlled speed',()=>{
 const src=fs.readFileSync(path.join(root,'js/core.js'),'utf8');assert.match(src,/function arriveSpeed\(scene, p, us\)[^\n]*C\.normalTopSpeed\(u\)/);assert.match(src,/ctl = Math\.min\(ctl, c, C\.normalTopSpeed\(u\)/,'the frame of a formation');
});
test('the trial: the flown ship is held to its MGLT in normal travel, and the row and the notice say so',()=>{
 const app=fs.readFileSync(path.join(root,'js/app.js'),'utf8'),cut=(from,to)=>{const a=app.indexOf(from),b=app.indexOf(to,a);assert.ok(a>0&&b>a,from);return app.slice(a,b);},tv=/const tv=\{[^\n]*\};/.exec(app)[0];
 const u=unit(true),cx=vm.createContext({C,R:{TF:{margin:.9}},trial:{P:[0,0,0],V:[0,0,0],escorts:[]},trialScene:()=>null,escortSystemsUnit:e=>e?.unit||null,cruiseSpeedText:v=>(v/1000).toFixed(1)+' km/s'});vm.runInContext(tv+cut('function trialTopSpeed(','const TRIAL_EDGE_WARN=')+cut('function trialCruiseHTML(','function trialReset(')+';globalThis.go=trialControlAccel;globalThis.row=trialCruiseHTML;',cx);
 const top=C.normalTopSpeed(u),m={acc:14000,acc0:14000};cx.trial.V=[top*2,0,0];assert.equal(cx.go(u,[14000,0,0],m,.05)[0],-14000,'over it: braked');assert.equal(cx.trial.controlSpeed,top);
 cx.trial.V=[top,0,0];cx.go(u,[14000,0,0],m,.05);const h=cx.row(u);assert.match(h,/巡航速度（通常航行の最高速度）/);assert.ok(h.includes((top/1000).toFixed(1)+' km/s'),h);
 // 2026-12-23: with escorts, no faster than the slowest of them can keep up with (as a task force of the fleet game goes); one out of action does not hold it
 const mate=k=>{const x=C.fleetUnit('a','a',u.p,0);x.p={...x.p,maxSpeed:u.p.maxSpeed*k};return x;},slow=mate(.8),quick=mate(2);cx.trial.escorts=[{unit:quick},{unit:slow}];
 cx.trial.V=[top,0,0];assert.equal(cx.go(u,[14000,0,0],m,.05)[0],-Math.min(14000,(top-top*.8*.9)/.05),'braked to what the slower escort keeps up with');near(cx.trial.controlSpeed,top*.8*.9,1e-9);const g=cx.row(u);assert.match(g,/巡航速度（僚艦が付いてこられる速度）/);assert.ok(g.includes((top*.72/1000).toFixed(1)+' km/s'),g);
 slow.out='電源喪失';cx.go(u,[14000,0,0],m,.05);assert.equal(cx.trial.controlSpeed,top,'a faster escort changes nothing, and one adrift is left');cx.trial.escorts=[];
 // on the strategic map (trial.rts) a ship flown by hand is held to it as well
 cx.trial.rts={};cx.trial.V=[top*2,0,0];assert.equal(cx.go(u,[14000,0,0],m,.05)[0],-14000,'the map: braked');assert.equal(cx.trial.controlSpeed,top);cx.trial.rts=null;
 delete u.cruising;assert.deepEqual([...cx.go(u,[14000,0,0],m,.05)],[14000,0,0],'in battle the force itself holds it');
});
test('the trial shows the speeds of normal travel in km/s, as the design screen does; the help tells the rule',()=>{
 const app=fs.readFileSync(path.join(root,'js/app.js'),'utf8'),cx=vm.createContext({num:x=>String(x)});vm.runInContext(/const trialSpeedText=[^\n]*/.exec(app)[0]+';globalThis.f=trialSpeedText;',cx);
 assert.deepEqual([850,9999,18012,-18012,86700,2.4e6].map(v=>cx.f(v)),['850 m/s','9999 m/s','18.0 km/s','-18.0 km/s','86.7 km/s','2400 km/s']);assert.match(app,/set\('speed',trialSpeedText\(v\)\)/);
 const html=fs.readFileSync(path.join(root,'index.html'),'utf8'),en=fs.readFileSync(path.join(root,'js/lang-en.js'),'utf8'),rule='最高速度は、通常航行では設計の MGLT 値（1 MGLT は光速の100万分の1、約300 m/s）、停止力が入っている間は 1 MGLT につき 20 m/s。';
 for(const s of [html,en]){assert.ok(s.includes(rule));assert.ok(!s.includes('最高速度は推力と抵抗の釣り合いで決まる'));}
 const help=/<dt>公試<\/dt><dd>([^<]*)<\/dd>/.exec(html)[1];assert.ok(en.includes(JSON.stringify(help)),'the English text of the whole paragraph');
});
test('the trial: the trigger holds the force on for the stand-down time; the timer of the screen captures is another clock',()=>{
 const app=fs.readFileSync(path.join(root,'js/app.js'),'utf8'),line=/^function trialShooting\(\)[^\n]*$/m.exec(app)[0],tick=app.slice(app.indexOf('function shotTick('),app.indexOf('\n}',app.indexOf('function shotTick(')));assert.doesNotMatch(line,/trial\.shotAt/);assert.match(tick,/trial\.shotAt/);assert.doesNotMatch(tick,/recoilAt/);
 const trial={t:5,shotAt:0,recoilAt:null,fire:false,turrets:[{fed:true}]},cx=vm.createContext({C,trial,trialRecoilGun:t=>!!t.fed,trialGunOrdered:()=>true});vm.runInContext(line+';globalThis.f=trialShooting;',cx);
 assert.equal(cx.f(),false,'a capture just taken is not a shot');trial.fire=true;assert.equal(cx.f(),true);trial.fire=false;trial.t=5+C.SHIELD_STOW.standDownS-.1;assert.equal(cx.f(),true);trial.t=5+C.SHIELD_STOW.standDownS;assert.equal(cx.f(),false);
});
test('fighters fight at the speed they had: the quicker stop does not widen their turns beyond their guns',()=>{
 /* the bundled X-wing and TIE/ln: rated acceleration in G, turn rate in rad/s, the speed they turned at before accelScale went from 1/500 to 1/100 */
 for(const [name,g,w,before] of [['X-wing',2898,.2252,252],['TIE/ln',3570,.2967,236]]){const p={accel:g*C.G0*C.FLEET_RULES.accelScale,turnRate:w},v=C.cornerSpeed({p});near(v,before,.01,name);assert.ok(v/w<1.5*C.CRAFT_DOGFIGHT.gun,`${name}: a circle of ${v/w} m`);}
});
test('the design screen: the cruise at the MGLT, and the new texts read in English',()=>{
 const S=D.design(C).S,w=S.wakeCruise,top=Math.round(S.MGLT);near(w.mgltTop,S.MGLT,1e-6,'the design\'s MGLT');near(w.speedMps,w.mgltTop*299.792458,1e-9);assert.equal(w.controlled,false);assert.ok(w.freeSpeedMps>w.speedMps);
 const app=fs.readFileSync(path.join(root,'js/app.js'),'utf8'),a=app.indexOf('function cruiseSpeedText('),b=app.indexOf('// 2026-12-07 (user',a),cx=vm.createContext({C,num:String,sci:x=>x.toExponential(2),fuelHoursText:s=>s+' s'});vm.runInContext(app.slice(a,b)+';globalThis.rows=wakeCruiseRows;',cx);const row=cx.rows(S)[0];assert.equal(row[0],'巡航速度（通常航行の最高速度）');assert.ok(row[1].endsWith(`（${top} MGLT）`),row[1]);
 const storage=new Map(),c=vm.createContext({navigator:{language:'en-US'},localStorage:{getItem:k=>storage.get(k),setItem:(k,v)=>storage.set(k,v)},CustomEvent:function(){},dispatchEvent(){},console});c.window=c;c.globalThis=c;for(const f of ['js/lang-en.js','js/i18n.js'])vm.runInContext(fs.readFileSync(path.join(root,f),'utf8'),c,{filename:f});
 for(const s of [row[0],row[1],'最大速力（通常航行）','最大速力（戦闘時）','最高速度まで減速中','最高'])assert.doesNotMatch(c.KSI18n.t(s),/[ぁ-んァ-ヶ一-龠]/,s);
});
// 2026-12-23 (additional review): the switch 「停止力：常に入」 is the pilot's. Left in the orders of a ship handed back to the map, it held that ship and its whole group to battle speed for good.
test('the pilot’s switch of the holding force goes when the pilot leaves: the ship and its group cruise again',()=>{
 const app=fs.readFileSync(path.join(root,'js/app.js'),'utf8'),fn=n=>{const a=app.indexOf('\nfunction '+n+'(');assert.ok(a>0,n);const l=app.slice(a+1,app.indexOf('\n',a+1));return /\}\s*$/.test(l)&&l.split('{').length===l.split('}').length?l:app.slice(a+1,app.indexOf('\n}',a)+2);};
 const run=press=>{const {w,us,g,dir}=world(),me=us[0],voy={w,pilot:{uid:me.id,sys:me.sys},quiet:true},cx=vm.createContext({C,trial:{battle:{me}},voy,trialSystemsUnit:()=>me,trialStowUpdate:()=>false,trialHoldingLabel:()=>'',toast:()=>{},voyOver3D:()=>{},document:{querySelector:()=>null}});
  vm.runInContext(fn('trialHoldingToggle')+'\n'+fn('trialHoldingLeave')+'\n'+fn('voyPilotEnd')+';globalThis.press=trialHoldingToggle;globalThis.leave=voyPilotEnd;',cx);
  me.manual=true;me.order={...me.order,ion:'off'};if(press){cx.press();assert.equal(me.order.holding,'on');}cx.leave();assert.equal(me.manual,false);assert.equal(Object.hasOwn(me.order,'holding'),false);assert.equal(me.order.ion,'off','the other orders stay');
  assert.equal(R.orderGroup(w,g.id,{type:'move',point:us[0].pos.map((x,i)=>x+dir[i]*1.2e6)}),true);let top=0;for(let i=0;i<200;i++){R.tick(w,.25);top=Math.max(top,...us.map(u=>C.len(u.velocity)));}return top;};
 const plain=run(false),after=run(true);near(after,plain,1e-9);assert.ok(after>.85*C.normalTopSpeed(unit(true)),'normal travel: '+after);
 // whoever hands a flown ship over takes the switch off: no other way out was added without it
 const ways=[...app.matchAll(/\b\w+\.manual ?= ?false;/g)];assert.equal(ways.length,2);for(const m of ways)assert.match(app.slice(m.index,m.index+330),/trialHoldingLeave\(\w+\)/);
});
test('the trial’s record 0→全速 is not taken across a change of the holding force: each has its own full speed',()=>{
 const app=fs.readFileSync(path.join(root,'js/app.js'),'utf8'),a=app.indexOf(' const r=trial.rec,vmax='),b=app.indexOf(' if(Math.abs(typeof trialHelm===',a)/* 2026-12-28 (user「地上兵器や艦船、航空機の操作UIも…作り直して」, docs/control-ui-2026-12-28.md): the stick is the helm */;assert.ok(a>0&&b>a);
 const trial={rec:{top:0},t:0,vf:0,controlSpeed:null},unit={cruising:true},cx=vm.createContext({C,trial,unit,p:{maxSpeed:875},trialThrottleCommand:()=>1});vm.runInContext('globalThis.step=()=>{'+app.slice(a,b)+'};',cx);
 const go=(t,v)=>{trial.t=t;trial.vf=v;trial.controlSpeed=unit.cruising?13130:null;cx.step();};
 go(0,0);assert.ok(trial.rec.run);go(1.8,6400);assert.ok(trial.rec.run);delete unit.cruising;go(1.85,6400);assert.equal(trial.rec.run,null,'the shot brought the force on: the run is off');assert.equal(trial.rec.accel,undefined);
 unit.cruising=true;go(20,0);go(23.7,13000);assert.ok(Math.abs(trial.rec.accel-3.7)<1e-9,'an undisturbed run is taken');
});
