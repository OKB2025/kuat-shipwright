// 2026-12-06 normal-space motion stage 2 (user spec 2026-12-05 and answers): a ship's shield is stowed or deployed.
// Stowed: the wake's resistance, no speed limit (relativistic). Deployed: k(M) v, as before. Automatic (deployed when an
// enemy is detected, stowed otherwise) and by order per ship ('stow' / 'deploy' / 'auto'), one rule for the player and the
// AI, the switch instant. My reading, not the user's words: a stowed field takes nothing and keeps what it holds.
// 2026-12-22 #184 (setup changed; user「最高速度はシールド展開有り無しに関わらず、ターボレーザーの射撃の反動抑制のために停止力がかかるという設定にして」, answer「巡航中は切る」): a ship moves as these tests say while the holding force is off
// (u.cruising), which used to go with the shield being stowed; "stowed" in the messages about motion below is a cruising ship. Stowing the shield alone changes no speed (its own test below).
const fs=require('node:fs'),path=require('node:path'),zlib=require('node:zlib'),assert=require('node:assert/strict'),{test}=require('node:test');
const root=path.resolve(process.env.KS_TEST_ROOT||path.join(__dirname,'..')),{C,R}=require(path.join(root,'scripts/update-ship-examples.cjs')).loadRuntime(root);
const near=(a,b,rel=1e-9,msg='')=>assert.ok(Math.abs(a-b)<=rel*Math.max(Math.abs(a),Math.abs(b),1e-30),`${msg} ${a} vs ${b}`),c=299792458;
const M=1.18e10,bare=()=>({p:{propulsion:{massKg:M},maxSpeed:340},velocity:[0,0,0]});
test('the resistance follows the state: k(M) v deployed, the wake stowed, at the speed the step starts with',()=>{
 const u=bare();u.velocity=[300,0,0];assert.equal(C.massDragRate(u),C.motionResistanceRate(M),'deployed: as before, to the bit');assert.equal(C.massDragRate(u.p),C.motionResistanceRate(M),'a profile has no state');
 u.cruising=true;near(C.massDragRate(u)*300,C.wakeResistanceAccel(M,300),1e-12);near(C.massDragRate(u,[0,4e4,3e4])*5e4,C.wakeResistanceAccel(M,5e4),1e-12,'the velocity the caller steps with');
 assert.equal(C.massDragRate({...u,cruising:false}),C.motionResistanceRate(M));
});
test('stowed, a ship coasts as the spec\'s formula says, and deployed as before',()=>{
 const u=bare();u.cruising=true;u.velocity=[1e5,0,0];let t=0;while(u.velocity[0]>5e4){u.velocity=C.integratePropulsionMotion(u,u.velocity,[0,0,0],.25).velocity;t+=.25;}near(t,C.motionCoastSeconds(M,1e5,5e4,true),1e-5,'100 → 50 km/s');
 const d=bare();d.velocity=[300,0,0];const m=C.integratePropulsionMotion(d,d.velocity,[0,0,0],2),k=C.motionResistanceRate(M);near(m.velocity[0],300*Math.exp(-2*k),1e-12);assert.equal(m.relativistic,undefined,'battle speeds are not touched by the relativistic step');
 for(let i=0;i<2400;i++)d.velocity=C.integratePropulsionMotion(d,d.velocity,[20,0,0],.25).velocity;near(d.velocity[0],20/k,1e-6,'deployed: settles at a / k');
});
test('stowed there is no speed limit, and no thrust reaches the speed of light',()=>{
 const u=bare();u.cruising=true;let x=0;for(let i=0;i<2400;i++){const m=C.integratePropulsionMotion(u,u.velocity,[40,0,0],.25);u.velocity=m.velocity;x+=m.displacement[0];}
 assert.ok(u.velocity[0]>23000&&u.velocity[0]<24000,'600 s at 40 m/s2 against the wake: '+u.velocity[0]);assert.ok(u.velocity[0]>60*340,'far above the deployed top speed');near(x,7.19e6,1e-2);
 const r=bare();r.cruising=true;r.velocity=[.99*c,0,0];for(let i=0;i<1000;i++){const m=C.integratePropulsionMotion(r,r.velocity,[1e5,0,0],10);assert.equal(m.relativistic,true);r.velocity=m.velocity;}assert.ok(r.velocity[0]<c&&r.velocity[0]>.99*c,String(r.velocity[0]/c));
 // far below c the relativistic step is the plain one
 const a=bare();a.cruising=true;a.velocity=[4e4,0,0];const m=C.integratePropulsionMotion(a,a.velocity,[40,0,0],.25);near(m.velocity[0],4e4+(40-C.wakeResistanceAccel(M,4e4))*.25,1e-7);
});
test('the rule: by order, or automatic — deployed when an enemy is detected, stowed otherwise; a craft as a ship',()=>{
 const u=bare();assert.equal(C.shieldStowMode(u),'auto');assert.equal(C.shieldStowUpdate(u,false),true);assert.equal(C.shieldStowed(u),true);assert.equal(C.shieldStowUpdate(u,true),false);assert.equal(C.shieldStowed(u),false);assert.equal(Object.hasOwn(u,'stowed'),false,'deployed leaves no mark');
 u.order={stow:'stow'};assert.equal(C.shieldStowUpdate(u,true),true,'ordered stowed, an enemy or not');u.order={stow:'deploy'};assert.equal(C.shieldStowUpdate(u,false),false);u.order={stow:'nonsense'};assert.equal(C.shieldStowMode(u),'auto');
 const craft={p:{cls:{craft:true},propulsion:{massKg:1e4}},velocity:[0,0,0],order:{stow:'stow'}};assert.equal(C.craftUnit(craft),true);assert.equal(C.shieldStowUpdate(craft,false),true);assert.equal(C.shieldStowed(craft),true);/* 2026-12-23 (expectation changed; since 2026-12-16 J12-c-0, user「設計上同じにする」, a craft stows as a ship): was never stowed */
 const dead={...bare(),dead:true,stowed:true};assert.equal(C.shieldStowUpdate(dead,false),false);assert.equal(dead.stowed,undefined);assert.deepEqual([...C.SHIELD_STOW.modes],['auto','stow','deploy']);
});
// A real design (an old saved one; the game has no example ships since 2026-12-05).
/* 2026-12-08: the Dreadnought-class the user rebuilt (tests/helpers/user-dreadnought.cjs), in place of the old Nebulon-B example (user「旧作例を使った試験はやめて」) */const design=()=>require('./helpers/user-dreadnought.cjs').design(C,'nebulonb');
const unit=(id,team=0)=>C.fleetUnit(id,'nebulonb',design().profile,team);
test('2026-12-22 #184: the holding force goes by the fight, not by the shield; without it the turbolasers do not fire',()=>{
 // user「最高速度はシールド展開有り無しに関わらず、ターボレーザーの射撃の反動抑制のために停止力がかかるという設定にしてそれにより巨大な抵抗が艦にかかる形に(これがないとターボレーザーの射撃はできない)」, answer「巡航中は切る」
 for(const stow of ['auto','stow','deploy']){const u=bare();u.order={stow};C.shieldStowUpdate(u,false);assert.equal(C.cruising(u),true,stow+': no enemy, it cruises');assert.equal(C.holdingState(u),'cruise');C.shieldStowUpdate(u,true);assert.equal(C.cruising(u),false,stow+': an enemy, the force is on');assert.equal(Object.hasOwn(u,'cruising'),false);assert.equal(C.holdingState(u),'holding');
  u.velocity=[300,0,0];assert.equal(C.massDragRate(u),C.motionResistanceRate(M),stow+': the same resistance');assert.equal(C.unitSpeedLimit(u),340,stow+': the same top speed');}
 {const u=bare();u.order={holding:'on'};C.shieldStowUpdate(u,false);assert.equal(C.cruising(u),false,'held on by hand with nobody about');assert.equal(C.shieldStowed(u),true,'the shield still goes by its own order');}
 {const u=bare();u.order={stow:'stow'};C.shieldStowUpdate(u,false);u.velocity=[5e4,0,0];C.shieldStowUpdate(u,true,false);assert.equal(C.holdingState(u),'braking','fast: it slows with its engines first, whatever the order for the shield');u.velocity=[340,0,0];C.shieldStowUpdate(u,true,false);assert.equal(C.holdingState(u),'holding');}
 {const u=bare();u.hyperBurst={};u.order={holding:'on'};C.shieldStowUpdate(u,true);assert.equal(C.cruising(u),true,'off through a jump\'s burst');}
 const tl={gun:40,heat:{}},ion={gun:0,ion:40,heat:{}},laser={gun:.001};assert.equal(C.recoilMount(tl),true);assert.equal(C.recoilMount(ion),true/* 2026-12-22 (user「停止力は戦闘時(ターボレーザー/イオン砲を発射するのに必要)」) */);assert.equal(C.recoilMount(laser),false);
 const c1={cruising:true};assert.equal(C.holdingFireOk(c1,tl),false);assert.equal(C.holdingFireOk(c1,ion),false);assert.equal(C.holdingFireOk(c1,laser),true);assert.equal(C.holdingFireOk({},tl),true);
 assert.equal(C.FLEET_RULES.accelScale,.01,'「5倍速く」: was 1/500');
});
test('a stowed field takes nothing and keeps what it holds; deployed it takes the hit as before',()=>{
 const a=unit('a'),b=unit('b');assert.ok(a.shieldMax>0&&a.shield>0,'the design has a field');b.stowed=true;const before=b.shield,E=a.shieldMax*.01;
 const ra=C.shieldReceive(a,{energy:E},{time:0}),rb=C.shieldReceive(b,{energy:E},{time:0});
 assert.ok(a.shield<before,'deployed: the field is drawn down');assert.ok(ra.leaked<E*.5,'deployed: most is held: '+ra.leaked/E);assert.equal(b.shield,before,'stowed: the field keeps what it holds');near(rb.leaked,E,1e-9,'stowed: all of it comes through');
 assert.equal(C.shieldFieldMeets(a,[1e4,0,0]),true);assert.equal(C.shieldFieldMeets(b,[1e4,0,0]),false);
});
// Reviews 2026-12-06: a fleet battle is a battle — automatic means deployed there, with an enemy left or not (the scenes
// and tests of one fleet alone move as they did). Stowed only by order.
test('in a fleet battle: automatic is deployed, with an enemy or alone; ordered stowed a ship keeps to the same top speed',()=>{
 const run=(order,foe)=>{const u=unit('a');u.pos=[0,0,0];u.yaw=0;u.velocity=[0,0,0];u.order={...u.order,type:'move',point:[5e7,0,0],fire:false,...order};const list=[u];if(foe){const f=unit('f',1);f.pos=[0,0,4e6];f.order={...f.order,type:'hold',fire:false};list.push(f);}const B=C.fleetBattle(list,false);B.seed=3;let top=0,stowed=0,n=0;for(let i=0;i<240;i++){C.fleetTick(B,.5);top=Math.max(top,C.len(u.velocity));stowed+=u.stowed?1:0;n++;}return {u,top,stowed,n};};
 const max=design().profile.maxSpeed;assert.ok(max>0);
 const alone=run({}),held=run({stow:'deploy'}),met=run({},true),forced=run({stow:'stow'},true);/* 2026-12-22 #184 (expectation changed; user「最高速度はシールド展開有り無しに関わらず」, answer「巡航中は切る」): ordered stowed it ran past its top speed (> 1.5 times); a fleet battle is a battle, the holding force is on, and the shield's order changes no speed */
 assert.equal(alone.stowed,0,'alone, automatic: deployed');assert.ok(alone.top<=max*1.02);const only=run({stow:'stow'});assert.equal(only.stowed,only.n);assert.ok(only.top<=max*1.02&&only.top>max*.9,`stowed, the same top speed: ${only.top} vs ${max}`);assert.equal(C.unitSpeedLimit(only.u),max);assert.equal(C.cruising(only.u),false);assert.ok(Math.abs(only.top-held.top)<max*.01,`stowed ${only.top}, deployed ${held.top}`);
 assert.equal(held.stowed,0);assert.ok(held.top<=max*1.02,`deployed keeps to it: ${held.top} vs ${max}`);
 assert.equal(met.stowed,0,'an enemy in the battle: deployed');assert.ok(met.top<=max*1.02);
 assert.equal(forced.stowed,forced.n,'ordered stowed with an enemy there');assert.ok(forced.top<=max*1.02);
});
test('on the strategic map: the order is taken per ship and per group, and a ship with no enemy detected stows',()=>{
 const p=design().profile,w=R.createWorld({region:'kuat',seed:13,sensors:false,designs:[{key:'own',name:'Own',p,info:{capital:false,sensor:1}},{key:'enemy',name:'Enemy',p:JSON.parse(JSON.stringify(p)),info:{capital:false,sensor:1}}],sides:[{faction:'rebel',ai:false},{faction:'empire',ai:false}],fleets:[[{design:'own',air:[],ground:[],troops:0}],[{design:'enemy',air:[],ground:[],troops:0}]]});
 const u=[...w.units.values()].find(x=>x.side===0),f=[...w.units.values()].find(x=>x.side===1);assert.ok(u&&f);
 assert.equal(R.orderUnit(w,u.id,{stow:'bogus'}),false);assert.equal(R.orderUnit(w,u.id,{stow:'deploy'}),true);assert.equal(u.order.stow,'deploy');assert.equal(R.orderGroup(w,u.group,{stow:'bogus'}),false);
 assert.equal(u.sys!==f.sys,true,'the fleets start in different systems');for(let i=0;i<4;i++)R.tick(w,.25);assert.equal(C.shieldStowed(u),false,'ordered deployed');
 assert.equal(R.orderUnit(w,u.id,{stow:'auto'}),true);for(let i=0;i<4;i++)R.tick(w,.25);assert.equal(C.shieldStowed(u),true,'no enemy in its system: stowed');
 // the enemy arrives in its system: a battle there is a detection
 Object.assign(f,{sys:u.sys,pos:[u.pos[0]+20000,u.pos[1],u.pos[2]],warp:null,jump:null});const g=w.groups.get(f.group);if(g){g.sys=u.sys;g.inbound=null;}for(let i=0;i<8;i++)R.tick(w,.25);assert.equal(C.shieldStowed(u),false,'an enemy in its system: deployed');
});
test('the stow controls read in English',()=>{
 const vm=require('node:vm'),storage=new Map(),c=vm.createContext({navigator:{language:'en-US'},localStorage:{getItem:k=>storage.get(k),setItem:(k,v)=>storage.set(k,v)},CustomEvent:function(type,init){this.type=type;this.detail=init?.detail;},dispatchEvent(){},console});c.window=c;c.globalThis=c;
 for(const f of ['js/lang-en.js','js/i18n.js'])vm.runInContext(fs.readFileSync(path.join(root,f),'utf8'),c,{filename:f});const i=c.KSI18n;
 for(const s of ["シールドの収納","今：収納中","今：展開中","今：収納中 2 隻／展開中 3 隻","自動：敵を探知したら展開し、いなければ収納します。巡航の速さから戦闘に入るときは、減速してから展開します（被弾したとき、敵が 14 km 以内のときはすぐ展開）。収納中のシールドは攻撃を受け止めません。収納しても展開しても艦の速さは変わりません。"/* 2026-12-22 #184 (text changed): the speed no longer goes by the shield */,"停止力","今：入","今：切（巡航）","今：減速中（減速してから入ります）","今：入 2 隻／減速中 1 隻／切 3 隻","ターボレーザーとイオン砲の射撃の反動を抑える力です。戦闘に入ると働き、巨大な抵抗で艦を大きく減速させます（1 MGLT あたり 20 m/s）。通常航行と跳躍の間は切れ、艦は MGLT の値（1 MGLT＝光速の 100 万分の 1）まで出せますが、そのあいだターボレーザーとイオン砲は撃てません。","停止力：自動（切・巡航）","停止力：自動（減速中）","停止力：自動（入）","停止力：常に入（入）","停止力：常に入（減速中）","停止力：常に入（切・巡航）"/* 2026-12-09 #97 C: the note now tells of braking before deploying (user spec §4) */,"今：減速中（減速してから展開）","今：減速中 1 隻／収納中 2 隻／展開中 3 隻","シールド収納：自動（収納中）","シールド収納：自動（展開中）","シールド収納：収納（収納中）","シールド収納：展開（展開中）","シールド収納：収納（展開中）","シールド収納：展開（収納中）","自動","収納","展開"]){const e=i.t(s);assert.ok(!/[\u3040-\u30ff\u4e00-\u9fff]/.test(e),s+' → '+e);}
});
test('a ship out of action is not stowed; a deployed ship above 30 km/s keeps k(M) v with the relativistic step; local fields stand down with the main one',()=>{
 const u=bare();u.out=true;u.stowed=true;assert.equal(C.shieldStowUpdate(u,false),false);assert.equal(u.stowed,undefined);
 const d=bare();d.velocity=[5e4,0,0];const m=C.integratePropulsionMotion(d,d.velocity,[0,0,0],.25),k=C.motionResistanceRate(M);assert.equal(m.relativistic,true);near(m.velocity[0],5e4*Math.exp(-.25*k),1e-6,'the deployed resistance, to the relativistic correction (about 4e-8)');
 // (localFieldMeet is not exported: the rule is read in the source)
 assert.match(fs.readFileSync(path.join(root,'js/core.js'),'utf8'),/function localFieldMeet\(u,i,beamTT,ctx\)\{[^\n]*if\(!\(J>0\)\|\|u\.stowed===true/);
});
/* 2026-12-06 (physics review of the first version): this test measured the distance from the start, whichever way —
   the ship started with its bow 159 degrees off the goal and, stowed, ran 22 km AWAY from it while it turned (the "at
   least 8% of full speed" was 8% of what the wake allows). The goal is now set by the angle off the bow, and what is
   measured is the way made toward the goal and the drift across it. */
const mapRun=(stow,off,{sensors=false}={})=>{const p=design().profile,w=R.createWorld({region:'kuat',seed:13,sensors,designs:[{key:'own',name:'Own',p,info:{capital:false,sensor:1}},{key:'enemy',name:'Enemy',p:JSON.parse(JSON.stringify(p)),info:{capital:false,sensor:1}}],sides:[{faction:'rebel',ai:false},{faction:'empire',ai:false}],fleets:[[{design:'own',air:[],ground:[],troops:0}],[{design:'enemy',air:[],ground:[],troops:0}]]});
 const u=[...w.units.values()].find(x=>x.side===0),p0=[...u.pos],a=u.yaw+off,dir=[Math.cos(a),0,Math.sin(a)];assert.equal(R.orderUnit(w,u.id,{type:'move',point:[u.pos[0]+dir[0]*5e7,u.pos[1],u.pos[2]+dir[2]*5e7],stow:stow==='hold'?'auto':stow}),true);if(stow==='hold')u.order.holding='on';/* 2026-12-22 #184: 'hold' = the holding force on with no enemy about (the trial's switch): the ship these runs are compared with; it was one with its shield deployed */
 let top=0,back=0,cross=0;for(let i=0;i<480;i++){R.tick(w,.25);const d=C.sub(u.pos,p0),f=d[0]*dir[0]+d[2]*dir[2];top=Math.max(top,C.len(u.velocity||[0,0,0]));back=Math.min(back,f);cross=Math.max(cross,Math.abs(d[0]*dir[2]-d[2]*dir[0]));}
 const d=C.sub(u.pos,p0);return {w,u,top,forward:d[0]*dir[0]+d[2]*dir[2],back,cross,stowed:C.shieldStowed(u),max:u.p.maxSpeed};};
test('on the strategic map a cruising ship makes more way toward its goal than one under the holding force (goal ahead), its shield stowed or not',()=>{
 const a=mapRun('auto',0),d=mapRun('hold',0),open=mapRun('deploy',0);assert.equal(a.stowed,true);assert.equal(open.stowed,false);assert.ok(Math.abs(open.top-a.top)<1&&Math.abs(open.forward-a.forward)<1e-6*a.forward,`the shield deployed changes nothing: ${open.top} m/s, ${open.forward} m vs ${a.top}, ${a.forward}`);assert.ok(d.top<=d.max*1.02,'deployed keeps to its top speed: '+d.top);assert.ok(a.top>d.top*1.5,`stowed is faster: ${a.top} vs ${d.top}`);assert.ok(a.forward>d.forward*1.2,`and further toward the goal: ${a.forward} vs ${d.forward}`);assert.ok(a.cross<1&&a.back>-1,'straight: '+a.cross);
});
test('a stowed ship coming round to a goal astern or abeam does not run away along its bow',()=>{
 for(const off of [Math.PI,Math.PI/2]){const a=mapRun('auto',off),d=mapRun('hold',off);assert.equal(a.stowed,true);
  assert.ok(a.back>=d.back-50,`off ${off}: no further back than deployed (${a.back} vs ${d.back})`);/* 2026-12-08 (#92) expectation changed (user's answer「本来の加速（定格）」): a stowed ship is on the physical scale, about 15 km/s² here, 500 times the acceleration this bound was set for (3 times the deployed drift, 52 km). It gets under way once its bow is within SHIELD_STOW.wakeWithinRad (5°) of its course, so it is off the line by what that angle gives before it has come round: measured 65.6 km on the 50,000 km run (0.13 %), against the deployed ship's 17.3 km. The bound is 0.2 % of the run. */assert.ok(a.cross<=Math.max(d.cross*3,5e7*.002),`off ${off}: drift ${a.cross} vs ${d.cross}`);assert.ok(a.forward>=d.forward-50,`off ${off}: way made ${a.forward} vs ${d.forward}`);}
 /* the rule itself. 2026-12-08 (#92) expectation changed with the physical scale: the deployed speed while the bow is within 90° of the course and NOTHING with the bow turned away (it was the creeping 8 % of it: at 15 km/s² a ship was at that speed at once and made more way off than a deployed one — it stands and turns), and what the wake allows comes in within SHIELD_STOW.wakeWithinRad (5°, it was 45°) */
 const u={p:{maxSpeed:200},cruising:true},k=e=>Math.max(.08,Math.cos(e)),sp=e=>C.stowedTurnSpeed(u,3e4*k(e),k(e),Math.cos(e));
 assert.equal(sp(Math.PI),0);assert.equal(C.SHIELD_STOW.wakeWithinRad,5*Math.PI/180);assert.ok(Math.abs(sp(.1)-200*Math.cos(.1))<1e-9,'6° off: the deployed speed alone');assert.ok(sp(.04)>200&&sp(.04)<3e4,'2° off: part of what the wake allows');assert.ok(Math.abs(sp(1)-200*Math.cos(1))<1e-9);assert.ok(Math.abs(sp(0)-3e4)<1e-6);assert.ok(sp(.3)>sp(.6)&&sp(.6)>sp(.8));
 assert.equal(C.stowedTurnSpeed({p:{maxSpeed:200}},500,.5,.5),500,'a deployed ship: unchanged');assert.equal(C.stowedTurnSpeed(u,500,.5,.5,true),500,'a blow or a run: unchanged');
});
test('a ship whose engines or reactor get no power is not stowed; a contact not yet detected does not deploy',()=>{
 const {u,w}=mapRun('auto',0,{sensors:true});assert.equal(C.shieldStowed(u),true);
 const pf=C.powerFactor(u,'engine');assert.ok(pf>0);
 const core=fs.readFileSync(path.join(root,'js/core.js'),'utf8');assert.match(core,/u\.out\|\|powerFactor\(u,'engine'\)<=0\|\|powerFactor\(u,'reactor'\)<=0/);
 /* detection: an entry at stage 0 (in the system, not detected) leaves the ship stowed; a bearing (stage 1) deploys it */
 const tc=w.sides[u.side].tc||(w.sides[u.side].tc=new Map());tc.set('ghost',{id:'ghost',sys:u.sys,st:0});R.tick(w,.25);assert.equal(C.shieldStowed(u),true,'stage 0: still stowed');
 /* 2026-12-09 #97 C (user spec §4) expectation changed: this ship is under way faster than its deployed top speed, so on detecting it first brakes stowed and then deploys (it used to deploy on the same tick) */
 tc.get('ghost').st=1;R.tick(w,.25);if(C.len(u.velocity)>u.p.maxSpeed){assert.equal(C.shieldStowState(u),'braking','stage 1: braking to deploy');for(let i=0;i<4*120&&C.shieldStowed(u);i++)R.tick(w,.25);}assert.equal(C.shieldStowed(u),false,'stage 1: deployed');
});
test('a stowed task group keeps its formation at wake speeds, and its frame comes down with the ships when they deploy',()=>{
 /* physics review 2026-12-06: the frame only changes by the ships' thrust; deployed, the ships lose their way in seconds.
    Without the correction the three ships were 66 km behind their frame 100 s after the order (measured). */
 const p=design().profile,own={design:'own',air:[],ground:[],troops:0},w=R.createWorld({region:'kuat',seed:13,sensors:false,designs:[{key:'own',name:'Own',p,info:{capital:false,sensor:1}},{key:'enemy',name:'Enemy',p:JSON.parse(JSON.stringify(p)),info:{capital:false,sensor:1}}],sides:[{faction:'rebel',ai:false},{faction:'empire',ai:false}],fleets:[[own,own,own],[{design:'enemy',air:[],ground:[],troops:0}]]});
 const us=[...w.units.values()].filter(x=>x.side===0),u=us[0],g=w.groups.get(u.group),dir=[Math.cos(u.yaw),0,Math.sin(u.yaw)];assert.equal(us.length,3);assert.equal(new Set(us.map(x=>x.group)).size,1);
 assert.equal(R.orderGroup(w,g.id,{type:'move',point:[u.pos[0]+dir[0]*5e7,u.pos[1],u.pos[2]+dir[2]*5e7]}),true);
 const lag=()=>Math.max(...us.map(x=>C.len(C.sub(x.pos,g.tf.ref)))),sp=x=>C.len(x.velocity||[0,0,0]);
 for(let i=0;i<400;i++)R.tick(w,.25);const f=C.len(g.tf.vel);assert.ok(us.every(C.shieldStowed));assert.ok(f>u.p.maxSpeed*3,'the frame runs past the deployed top speed: '+f);for(const x of us)assert.ok(Math.abs(sp(x)-f)<f*.05,`a ship keeps the frame's speed: ${sp(x)} vs ${f}`);assert.ok(lag()<2000,'in formation: '+lag());
 assert.ok(R.groupInfo?R.groupInfo(w,g.id).vSus<=u.p.maxSpeed*1.001:g.tf.vSus<=u.p.maxSpeed*1.001,'the sustained speed shown is the deployed one, not the speed of light');
 assert.equal(R.orderGroup(w,g.id,{stow:'deploy'}),true);for(const x of us)x.order.holding='on';/* 2026-12-22 #184 */let worst=0;for(let i=0;i<240;i++){R.tick(w,.25);worst=Math.max(worst,lag());}
 assert.ok(us.every(x=>!C.shieldStowed(x)));assert.ok(worst<2000,'the frame does not run on without its ships: '+worst);assert.ok(C.len(g.tf.vel)<Math.max(u.p.maxSpeed,sp(u))*1.1+1);
});
test('each fleet judges that it enters combat when its side detects an enemy; its ships then deploy, and the field and the charging guns show',()=>{
 /* user 2026-12-06「交戦と通常に明確な区分を設けない」「各艦隊が『いまから交戦状態に入る』と判断して各艦が戦闘準備を開始」「シールド展開や武装のチャージ開始は巨大なシグネクチャ」 */
 const mk=(D,stow,hold)=>{const p=design().profile,w=R.createWorld({region:'kuat',seed:13,sensors:true,designs:[{key:'own',name:'Own',p,info:{capital:false,sensor:1}},{key:'enemy',name:'Enemy',p:JSON.parse(JSON.stringify(p)),info:{capital:false,sensor:1}}],sides:[{faction:'rebel',ai:false},{faction:'empire',ai:false}],fleets:[[{design:'own',air:[],ground:[],troops:0}],[{design:'enemy',air:[],ground:[],troops:0}]]});
  const u=[...w.units.values()].find(x=>x.side===0),e=[...w.units.values()].find(x=>x.side===1);e.sys=u.sys;w.groups.get(e.group).sys=u.sys;e.pos=[u.pos[0]+D,u.pos[1],u.pos[2]];if(stow)R.orderUnit(w,u.id,{stow});if(hold)u.order={...u.order,fire:false};
  let em=0;for(let i=0;i<80;i++){R.tick(w,.25);em=Math.max(em,w.sides[1].tc?.get(u.id)?.snr?.em||0);}return {w,u,e,g:w.groups.get(u.group),em};};
 /* far apart in the same system, nothing detected: no battle switch deploys them — both stay stowed, no fleet is in combat */
 const far=mk(3e6);assert.equal(C.shieldStowed(far.u),true);assert.equal(C.shieldStowed(far.e),true);assert.ok(!far.g.combat);assert.equal(far.w.events.some(x=>x.readiness),false);
 /* close: detected, the fleet judges it is entering combat (one event), its ships deploy */
 const near=mk(1e5);assert.equal(near.g.combat,true);assert.equal(C.shieldStowed(near.u),false);assert.equal(near.w.events.filter(x=>x.readiness&&x.side===0).length,1);
 /* the signatures: nothing stowed and not in combat; the shield plant's rating deployed; the guns' feed when the fleet is in combat and fire is not held */
 const u=far.u,field=C.shieldFieldSignatureW({...u,stowed:undefined}),guns=C.gunChargeSignatureW(u);assert.equal(C.shieldFieldSignatureW(u),0,'stowed: no field shows');assert.ok(field>0&&guns>0);
 assert.equal(C.gunChargeSignatureW({...u,order:{...u.order,fire:false}}),0);assert.equal(C.shieldFieldSignatureW({...u,stowed:undefined,out:'x'}),0);assert.equal(C.shieldFieldSignatureW({...u,stowed:undefined,p:{...u.p,cls:{...u.p.cls,craft:true}}}),field,'a small vessel shows its field as a ship does')/* 2026-12-23 (expectation changed; since 2026-12-16 J12-c-0, user「設計上同じにする」): was 0 for a craft */;
 /* seen from the other side at 200 km (measured 2026-12-06: with the field and the guns the passive reach is about 470 km by estimate, a contact is held at 200 km and none at 400 km): a ship ordered to deploy shows (EM), a stowed one does not */
 /* stowed alone is not quiet: its fleet has judged combat (the enemy is detected), so its guns charge and show (3.45 against 4.20 measured); quiet is stowed with fire held */const quiet=mk(2e5,"stow",true),gunsOnly=mk(2e5,"stow"),loud=mk(2e5,"deploy");assert.ok(gunsOnly.em>quiet.em&&loud.em>gunsOnly.em,`deployed ${loud.em} > stowed with guns ${gunsOnly.em} > stowed, fire held ${quiet.em}`);assert.ok(loud.em>quiet.em*10&&loud.em>0,`deployed ${loud.em} vs stowed ${quiet.em}`);
});
test('review 2026-12-06: power cut ends the stow; a combined group passes the order on; a stowed group turning does not run off',()=>{
 const {u,w}=mapRun('stow',0);assert.equal(C.shieldStowed(u),true);u.ht={...(u.ht||{}),online:false};assert.equal(C.powerFactor(u,'engine'),0);assert.equal(C.shieldStowUpdate(u,false),false);assert.equal(C.shieldStowed(u),false,'no power: not stowed');
 const c=[...w.ctgs.values()].find(x=>x.side===0);if(c){const v=[...w.units.values()].filter(x=>x.side===0);assert.equal(R.orderCtg(w,c.id,{stow:'deploy'}),true);assert.ok(v.every(x=>x.order.stow==='deploy'));assert.equal(R.orderCtg(w,c.id,{stow:'bogus'}),false);}else assert.fail('no combined group in the test world');
 /* a group of three, ordered to a point abeam and astern: no ship further back or further off than the same group deployed (with a margin) */
 const run=(off,stow)=>{const p=design().profile,own={design:'own',air:[],ground:[],troops:0},w=R.createWorld({region:'kuat',seed:13,sensors:false,designs:[{key:'own',name:'Own',p,info:{capital:false,sensor:1}},{key:'enemy',name:'Enemy',p:JSON.parse(JSON.stringify(p)),info:{capital:false,sensor:1}}],sides:[{faction:'rebel',ai:false},{faction:'empire',ai:false}],fleets:[[own,own,own],[{design:'enemy',air:[],ground:[],troops:0}]]});
  const us=[...w.units.values()].filter(x=>x.side===0),f=us[0],a=f.yaw+off,dir=[Math.cos(a),0,Math.sin(a)],p0=us.map(x=>[...x.pos]);R.orderGroup(w,f.group,{type:'move',point:[f.pos[0]+dir[0]*5e7,f.pos[1],f.pos[2]+dir[2]*5e7],stow});
  let back=0;for(let i=0;i<480;i++){R.tick(w,.25);us.forEach((x,k)=>{const d=C.sub(x.pos,p0[k]);back=Math.min(back,d[0]*dir[0]+d[2]*dir[2]);});}
  return {back,forward:Math.min(...us.map((x,k)=>{const d=C.sub(x.pos,p0[k]);return d[0]*dir[0]+d[2]*dir[2];})),stowed:us.every(C.shieldStowed)};};
 for(const off of [Math.PI/2,Math.PI]){const a=run(off,'auto'),d=run(off,'deploy');assert.equal(a.stowed,true);assert.ok(a.back>=d.back*1.5-500,`off ${off}: back ${a.back} vs ${d.back}`);assert.ok(a.forward>=d.forward-500,`off ${off}: way made ${a.forward} vs ${d.forward}`);}
});
test('the map card: the stow choice for every vessel, the order marked; the click sends the order',()=>{
 const vm=require('node:vm'),app=fs.readFileSync(path.join(root,'js/app.js'),'utf8'),i0=app.indexOf('const VOY_STOW='),i1=app.indexOf('function voyPowerAimHTML(list) {');assert.ok(i0>0&&i1>i0);
 const cx=vm.createContext({C:{craftUnit:u=>!!u.craft},voyCommon:(list,f)=>{const v=f(list[0]);return list.every(u=>f(u)===v)?v:null;}});vm.runInContext(app.slice(i0,i1),cx);const html=l=>vm.runInContext('voyStowHTML',cx)(l);
 const ship=o=>({order:o||{}});assert.match(html([{craft:true,order:{}}]),/シールドの収納[\s\S]*停止力/);assert.equal(html([]),'')/* 2026-12-23 #133 (expectation changed; user「小型機扱いは無くす」): was no choice for a card of craft alone, which stow by the same rule */;
 const h=html([ship()]);assert.match(h,/シールドの収納/);assert.match(h,/data-vstow="auto" aria-pressed="true"/);assert.match(h,/data-vstow="stow" aria-pressed="false"/);assert.match(h,/今：展開中/);
 assert.match(html([{...ship({stow:'stow'}),stowed:true}]),/data-vstow="stow" aria-pressed="true"[\s\S]*今：収納中/);
 const mixed=html([ship({stow:'stow'}),ship({stow:'deploy'})]);assert.doesNotMatch(mixed,/aria-pressed="true"/);
 assert.match(app,/if \(d\.vstow\) \{ voyApply\(\{stow: d\.vstow\}\); voyRenderSide\(\); return; \}/);assert.match(app,/\$\{voyGunSwitchHTML\(list\)\}\$\{voyStowHTML\(list\)\}/);
});
test('regression review 2026-12-06 (stage 2b): a detachment keeps the judgment, the fleet stands down 30 s after the last contact, the ship carries the flag the signature reads',()=>{
 const p=design().profile,w=R.createWorld({region:'kuat',seed:13,sensors:false,designs:[{key:'own',name:'Own',p,info:{capital:false,sensor:1}},{key:'enemy',name:'Enemy',p:JSON.parse(JSON.stringify(p)),info:{capital:false,sensor:1}}],sides:[{faction:'rebel',ai:false},{faction:'empire',ai:false}],fleets:[[{design:'own',air:[],ground:[],troops:0},{design:'own',air:[],ground:[],troops:0}],[{design:'enemy',air:[],ground:[],troops:0}]]});
 const own=[...w.units.values()].filter(x=>x.side===0),e=[...w.units.values()].find(x=>x.side===1),g=w.groups.get(own[0].group);assert.equal(own.length,2);assert.equal(own[1].group,g.id);
 for(let i=0;i<8;i++)R.tick(w,.25);assert.ok(!g.combat,'the enemy is in another system: no judgment');assert.ok(own.every(u=>C.shieldStowed(u)&&!u.readied));
 e.sys=g.sys;w.groups.get(e.group).sys=g.sys;e.pos=[own[0].pos[0]+3e6,own[0].pos[1],own[0].pos[2]];for(let i=0;i<8;i++)R.tick(w,.25);
 assert.equal(g.combat,true);assert.ok(own.every(u=>!C.shieldStowed(u)&&u.readied===true),'deployed, and the flag is on each ship');const said=()=>w.events.filter(x=>x.readiness&&x.side===0).length;assert.equal(said(),1);
 /* the signature reads the ship's own flag: no world is needed (the display, a Worker's copy) */const sig=R.unitSig(own[0]).em,{readied,...quiet}=own[0];assert.ok(sig>R.unitSig(quiet).em,'the guns show only on a ship whose fleet has judged combat');
 const h=R.splitGroup(w,g.id,[own[1].id]);assert.ok(h);assert.equal(h.combat,true);assert.equal(h.combatAt,g.combatAt);for(let i=0;i<8;i++)R.tick(w,.25);assert.equal(said(),1,'the detachment does not announce again');
 assert.equal(R.mergeGroups(w,g.id,h.id),true);assert.equal(g.combat,true);
 /* the enemy leaves the system: the judgment holds for SHIELD_STOW.standDownS, then the ships stow */
 const other=[...w.groups.values()].map(x=>x.sys).concat(w.systems?.map?.((_,i)=>i)||[]).find(s=>s!=null&&s!==g.sys);e.sys=other??null;w.groups.get(e.group).sys=e.sys;const t0=w.time;
 while(w.time-t0<C.SHIELD_STOW.standDownS-5)R.tick(w,.25);assert.equal(g.combat,true,'still in combat '+(w.time-t0)+' s after the last contact');assert.ok(!C.shieldStowed(own[0]));
 while(w.time-t0<C.SHIELD_STOW.standDownS+5)R.tick(w,.25);assert.ok(!g.combat,'stood down');assert.ok(own.every(u=>C.shieldStowed(u)&&!u.readied));
});
test('physics review 2026-12-06 (stage 2b): a wrecked gun does not charge; a full field at rest still shows its rating',()=>{
 const p=design().profile,w=R.createWorld({region:'kuat',seed:13,sensors:false,designs:[{key:'own',name:'Own',p,info:{capital:false,sensor:1}}],sides:[{faction:'rebel',ai:false},{faction:'empire',ai:false}],fleets:[[{design:'own',air:[],ground:[],troops:0}],[]]});
 const u=[...w.units.values()][0],M=u.p.modules,guns=C.gunChargeSignatureW(u);assert.ok(guns>0);
 const wrecked={...u,mods:M.map((m,i)=>m.k==='weapon'?0:(u.mods?.[i]??1))};assert.equal(C.gunChargeSignatureW(wrecked),0,'every gun wrecked: nothing charges');
 const half={...u,mods:M.map((m,i)=>m.k==='weapon'?.5:(u.mods?.[i]??1))};assert.ok(Math.abs(C.gunChargeSignatureW(half)-guns/2)<=guns*1e-9,'half-damaged guns show half');
 /* the field: the shield plant's rated input (grid.Ds), by generator — whole when undamaged, in proportion when damaged, nothing when the generators are wrecked.
    Nothing granted to the shield this second (a full field at rest) changes nothing, and neither does a shieldDissipationW on the profile (second physics review: one definition). */
 const sh=M.map((m,i)=>i).filter(i=>M[i].k==='shield'),Ds=u.p.grid.Ds,open={...u,stowed:undefined,order:{...u.order,stow:'deploy'}};assert.ok(sh.length>0&&Ds>0,'the fixture has shield generators and a rated input');assert.ok(!C.shieldStowed(open));
 const f=C.shieldFieldSignatureW(open);assert.ok(Math.abs(f-Ds*C.SHIELD_STOW.fieldEm)<=Ds*1e-9,`undamaged and powered it shows the rated input: ${f} against ${Ds}`);
 assert.equal(C.shieldFieldSignatureW({...open,propulsion:{...(u.propulsion||{}),power:{granted:{}}}}),f,'at rest, drawing nothing: the same');
 assert.equal(C.shieldFieldSignatureW({...open,p:{...u.p,shieldDissipationW:184034}}),f,'a dissipation rating on the profile does not change it');
 const halfF=C.shieldFieldSignatureW({...open,mods:M.map((m,i)=>m.k==='shield'?.5:1)});assert.ok(Math.abs(halfF-f/2)<=f*1e-9,'generators half damaged: half');
 assert.equal(C.shieldFieldSignatureW({...open,mods:M.map((m,i)=>m.k==='shield'?0:1)}),0,'generators wrecked: no field shows');
 /* third physics review 2026-12-06: the even damage above gives half whatever the shares are, so it does not test the split. One generator alone wrecked, and one alone
    cut from its power, each take away exactly that generator's share of the rated input; a share that is not a number counts as nothing and leaves the result finite. */
 {const wt=i=>Math.max(0,M[i].share??M[i].size??1),tot=sh.reduce((n,i)=>n+wt(i),0),k=sh[0],want=f*(1-wt(k)/tot);
  const one=C.shieldFieldSignatureW({...open,mods:M.map((m,i)=>i===k?0:1)});assert.ok(Math.abs(one-want)<=f*1e-9,`one generator wrecked: ${one} against ${want}`);
  const cut=C.shieldFieldSignatureW({...open,p:{...u.p,modules:M.map((m,i)=>i===k?{...m,powerConnected:false}:m)}});assert.ok(Math.abs(cut-want)<=f*1e-9,`one generator without power: ${cut} against ${want}`);
  const nan=C.shieldFieldSignatureW({...open,p:{...u.p,modules:M.map((m,i)=>i===k?{...m,share:NaN}:m)}});assert.ok(Number.isFinite(nan)&&nan>=0&&nan<=f*(1+1e-9),`a share that is not a number: ${nan}`);
  const nanD=C.shieldFieldSignatureW({...open,mods:M.map((m,i)=>i===k?NaN:1)});assert.ok(Math.abs(nanD-want)<=f*1e-9,`a damage figure that is not a number counts as wrecked: ${nanD}`);
  console.log(`# field: whole ${f} one-wrecked ${one} generators ${sh.length}`);}
 /* a flown ship carries no old judgment */
 u.readied=true;u.manual=true;R.tick(w,.25);assert.ok(!u.readied,'manual: the flag is cleared');
});
