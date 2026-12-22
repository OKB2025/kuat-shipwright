// 2026-12-16 J12-c-0 第2弾 (user「まず小型機の出力制限等を無くすところなど設計上同じにするところから始めて。じゃないと作例すら作れない」):
// a craft (a design under 60 m) is judged by the ships' rules where it had a rule of its own:
// its tracking slots, its warnings, its rated speed (sublightMGLT, not the craft table's 500-3,200 m/s), its fuel endurance,
// its armour rating (one formula, the size factor included, within .3-20).
// The user's answers of the same day: the power order 「全部『兵装が先』」 (weapons before engines for every design), the crew 「母艦搭載の場合操縦手だけ」 (a carried craft brings its pilots;
// asked again with the figures: the design's crew by the ships' base quantities, the machinery by its size 「機関要員を炉の大きさに比例」),
// and the aim 「あればとりあえず1、そのあとは容積による」. Kept apart on purpose, for a reason in docs/craft-design-parity-2026-12-16.md:
// the shield's standoff (a craft would hold its own fuse bursts).
const path=require('node:path'),fs=require('node:fs'),assert=require('node:assert/strict'),{test}=require('node:test');
// 2026-12-20 #163 C (user「機種表と航空機の価格表の後始末も進めて」): the built-in fighter types are retired; craft that flew one fly the bundled
// design of the same craft (tests/helpers/bundled-craft.cjs).
const B=require('./helpers/bundled-craft.cjs');
const root=path.resolve(process.env.KS_TEST_ROOT||path.join(__dirname,'..'));
const {C}=require(path.join(root,'scripts/update-ship-examples.cjs')).loadRuntime(root);
const core=fs.readFileSync(path.join(root,'js/core.js'),'utf8');
function craft(L=12){const s=C.newShip({L,W:6,H:4,assembly:true},'Parity craft');C.placePart(s,'struct',[L/2,2,0],[L*.7,3,3],{form:'box'});return s;}

test('a craft has its tracking slots by the ships\' rule (a number, not null)',()=>{
 const s=craft(),S=C.computeStats(s);assert.equal(C.isCraft(s),true);
 /* this held before too (S.cls is classified before craftCrew marks it a craft); the rule now says so */assert.equal(typeof S.trackSlots,'number');
});

test('a craft\'s warnings are a ship\'s: the shield warning stays a warning, no second cockpit warning',()=>{
 const S=C.computeStats(craft()),text=S.warnings.map(w=>w.text);
 assert.ok(S.warnings.some(w=>w.lv==='warn'&&w.text==='シールド発生器がありません。'),'the ships\' shield warning');
 assert.ok(!text.some(t=>/TIE のように/.test(t)),'no craft wording');
 assert.ok(text.some(t=>t.startsWith('艦橋がありません')),'one bridge warning, a cockpit counted as a bridge');
 assert.ok(!text.some(t=>t.startsWith('操縦席（またはドロイド制御中枢）がありません')),'no second, craft-only warning');
});

test('a craft\'s armour rating takes the ships\' size factor and limits',()=>{
 const s=craft(50),S=C.computeStats(s);assert.equal(C.isCraft(s),true,'50 m is a craft');
 const cc=C.craftCombat(s,S),dims=cc.dims,sh=(S.Vsh||0)>0&&(S.shieldCapacity||0)>0;
 const want=C.clamp((.35+.17*Math.log(Math.max(.5,S.mass||0)))*(sh?1.3:1)*Math.cbrt(Math.max(1,Math.max(...dims)/25)),.3,20);
 assert.equal(cc.armor,Math.round(want*100)/100);assert.equal(cc.speedMode,'ship','a craft\'s speed is read as a ship\'s');
});

test('a craft\'s rated speed and fuel endurance use the ships\' rules',()=>{
 assert.doesNotMatch(core,/S\.craft\?craftSpeed\(planningG\)/,'fleetProfile: no craft table speed');
 assert.doesNotMatch(core,/S\.craft\?craftSpeed\(planning\)/,'craft fleet profile: no craft table speed');
 assert.doesNotMatch(core,/s\.wakeCruise=s\.propulsion\.cruise\|\|null;if\(!isCraft\(ship\)\)/,'the fuel check is not ships only');
 assert.doesNotMatch(core,/small\?3:20/,'no craft armour cap');
});

// The user's answers of 2026-12-16 (asked which rule each design follows):
// power「全部「兵装が先」」, crew「艦の式で数えるが、母艦搭載の場合操縦手だけで良い(支援は艦で行うため)」 (the carried part only: the ships'
// base quantities give a 9 m fighter 127, not the few the question said, so the design's rule is asked again), aim「能力比にそろえる」.
function armed(){const s=craft();C.placePart(s,'cockpit',[8,2.2,0]);C.placePart(s,'gen',[4,2,0]);C.placeFit(s,'claser',[6,3.6,0],[0,1,0]);return s;}
test('aboard a carrier a craft brings only its pilots (the design\'s crew rule itself is still asked of the user)',()=>{
 const s=armed(),S=C.computeStats(s);assert.equal(S.seats,1);
 assert.equal(C.craftCombat(s,S).crew,S.seats,'the carried record holds the pilots only');
 assert.equal(C.craftEmbarkedCrew({seats:0,crew:0}),0,'a droid-flown craft brings nobody');assert.equal(C.craftEmbarkedCrew({seats:0,crew:7,crewRoles:{command:{n:2.2}}}),3,'no seat: its command posts');
});
test('one aim rule: any fire control gives 1, the volume above that; none, the bridge share alone',()=>{
 // 2026-12-16 J12-c-0 第3弾 (user, asked again with the figures:「あればとりあえず1、そのあとは容積による」).
 const A=C.AIM_MODEL;assert.equal(C.aimRatioOf({fireControlVolume:0,bridgeVolume:0,aimGuns:4}),0,'no fire control, no bridge');
 assert.equal(C.aimRatioOf({fireControlVolume:.001,bridgeVolume:0,aimGuns:4}),1,'any fire control: 1');
 assert.equal(C.aimRatioOf({fireControlVolume:8000,bridgeVolume:0,aimGuns:4}),2,'the volume above 1: 8,000 m³ for 4 guns');
 assert.equal(C.aimRatioOf({fireControlVolume:0,bridgeVolume:1e9,aimGuns:4}),A.bridgeMax,'a bridge alone');
 assert.equal(C.aimRatioOf({fireControlVolume:.001,bridgeVolume:0,aimGuns:0,craftSystems:{targetDemand:1}}),1,'a craft counts its own weapons');
 assert.equal(C.aimRatioOfSystems({targetCapacity:0,targetDemand:2}),0);assert.equal(C.aimRatioOfSystems({targetCapacity:.5,targetDemand:2}),1);
 assert.equal(C.aimRatioOfSystems({targetCapacity:C.CRAFT_SYSTEMS.targetCapacity*4000,targetDemand:2}),2,'the systems record, the same volume rule');
 const s=armed(),S=C.computeStats(s),p=C.fleetProfile(S,s.name,s);assert.equal(p.aimRatio,C.aimRatioOf(S),'the fleet profile reads the rule');
 const src=fs.readFileSync(path.join(root,'js/core.js'),'utf8');assert.ok(src.includes('aimRatio: C.aimRatioOfSystems(sys)')&&src.includes('aimRatio:C.aimRatioOfSystems(sys)'),'runAim and strafeLand read the same rule');
});
test('a craft is crewed by the ships\' base quantities, its machinery by its size',()=>{
 // 2026-12-16 J12-c-0 第3弾 (user: 「艦の式で数える」, then told a 9 m fighter would get 127:「機関要員を炉の大きさに比例」).
 const s=craft(12);C.placePart(s,'cockpit',[9,2.2,0]);C.placePart(s,'gen',[5.4,2,0],1.6);const S=C.computeStats(s),V=C.partVolume(s.parts.find(p=>p.k==='gen'));
 assert.ok(S.crewRoles,'a craft has the ships\' crew roles');assert.ok(S.crewRoles.engineering.n>0&&S.crewRoles.engineering.n<1,`engineering ${S.crewRoles.engineering.n}`);
 const base=C.CREW_PROFILES.manual.machineryBase*V/1000/* 100 persons at 1,000 m³ and above */;assert.ok(S.crewRoles.engineering.n>=base-1e-9&&S.crewRoles.engineering.n<base+.05,`${S.crewRoles.engineering.n} vs ${base} plus the energy it passes`);
 assert.ok(S.crew>=1&&S.crew<3,`crew ${S.crew}`);
});
test('a droid craft with no seat is run by its droid brain: its posts are counted, no person stands them',()=>{
 // 2026-12-16 J12-c-0 第3弾 (regression/physics review): before this, a droid craft whose reactor passed about 4 m³ got a person and was no longer droid-crewed
 const s=craft(14);C.placePart(s,'droidbrain',[9,2.2,0]);C.placePart(s,'gen',[5.4,2,0],3);const S=C.computeStats(s);
 assert.ok(C.partVolume(s.parts.find(p=>p.k==='gen'))>10,'a reactor above 10 m³');assert.ok(S.crewRoles.engineering.n>1,`engineering posts ${S.crewRoles.engineering.n}`);
 assert.equal(S.crew,0);assert.equal(S.droidCrewed,true);assert.equal(C.craftEmbarkedCrew(S),0);
 const m=craft(14);C.placePart(m,'droidbrain',[9,2.2,0]);C.placePart(m,'cockpit',[11,2.2,0]);C.placePart(m,'gen',[5.4,2,0],3);const M=C.computeStats(m);assert.ok(M.crew>=2,`a seat makes it crewed: ${M.crew}`);
});
test('a craft draws power in the ships\' order (weapons before the drive)',()=>{
 assert.doesNotMatch(core,/craftUnit\(u\)\|\|u\.p\?\.craftShield===true[^?]*\?CRAFT_FLIGHT_POWER_POLICY\.id/,'no craft-only order');
 assert.equal(C.POWER_MODES?.['craft-engines-first']?.id??'craft-engines-first','craft-engines-first','the old mode stays readable');
});
test('a craft with no hypermatter tank has no full-power endurance and no fuel warning',()=>{
 const S=C.computeStats(armed());assert.equal(S.fullPowerSeconds??null,null);assert.ok(!S.warnings.some(w=>w.code==='full-power-fuel'));
});

// 2026-12-16 J12-c-0 第4弾 (user「小型機の速度が過去の式で制限されてない？」, then「小型機レベルのe+18とかのシールドならほぼ抵抗を受けない形にして」,
// asked how:「容量に比例、上限1倍」): a craft stows its shield as a ship does (fleet units, map squadrons, the trial), and the deployed
// resistance takes the shield's share of k(M) (capacity / 1e25 J, at most 1); what it leaves is the wake every ship leaves.
const near=(a,b,t=1e-9)=>assert.ok(Math.abs(a-b)<=t*Math.max(1,Math.abs(b)),a+' vs '+b);
// 2026-12-21 #169 (expectation changed; user「抵抗はシールド出力で決まるのでは？」「係数を掛けるのはやめて」): the share has no cap (3e25 J resists three times 1e25 J).
test('the deployed resistance follows the shield\'s capacity (1e25 J is the whole k(M), and a larger field resists in proportion)',()=>{
 const M=1e4,k=C.motionResistanceRate(M),p=J=>({propulsion:{massKg:M},shieldBuffer:J/C.TT});
 assert.equal(C.DEPLOYED_SHIELD_REF_J,1e25);
 assert.ok(Math.abs(C.deployedShieldShare(p(1e18))-1e-7)<1e-12,'a craft field of 1e18 J: a ten-millionth');
 near(C.deployedShieldShare(p(3e25)),3,1e-12,'no cap: three times');
 assert.equal(C.deployedShieldShare({propulsion:{massKg:M}}),1,'a profile that does not say keeps the whole k(M)');
 assert.equal(C.deployedShieldShare({...p(0),estimated:true}),1,'the estimated catalogue records keep it');
 assert.equal(C.deployedShieldShare(p(0)),0,'no shield: no field resistance');
 assert.equal(C.massDragRate(p(1e25)),k,'the whole share is k(M) to the bit');
 const tiny=C.massDragRate({p:p(1e18),velocity:[300,0,0]});assert.ok(tiny<k*1e-3,'a craft field barely brakes: '+tiny);
 const a=10;assert.equal(C.deployedEquilibriumSpeed(M,a,1),a/k);
 const none=C.deployedEquilibriumSpeed(M,a,0),wake=C.wakeEquilibriumSpeed(M,a);assert.ok(Math.abs(none/wake-1)<1e-6,'share 0 settles where the wake does');
 const mid=C.deployedEquilibriumSpeed(M,a,.5);assert.ok(mid>a/k&&mid<a/(.5*k)*(1+1e-9));near(C.deployedResistanceAccel(M,mid,.5),a,1e-6);
});
test('a craft stows its shield as a ship does, and moves stowed on the physical scale',()=>{
 const u={p:{cls:{craft:true},propulsion:{massKg:1e4}},order:{}};u.p.shieldBuffer=1;
 assert.equal(C.craftUnit(u),true);
 assert.equal(C.shieldStowUpdate(u,false),true,'no enemy detected: stowed');assert.equal(C.shieldStowed(u),true);
 assert.equal(C.motionScaleOf(u),1,'stowed: the physical scale, as a ship');
 assert.equal(C.shieldStowUpdate(u,true),false,'an enemy detected: deployed');assert.equal(C.motionScaleOf(u),C.FLEET_RULES.accelScale);
 const app=fs.readFileSync(path.join(root,'js/app.js'),'utf8');
 assert.doesNotMatch(app,/data-trial-cmd="stow-cycle"[^;]*\btrial\.craft|if\(me&&!trial\.craft\)h\+=`<button[^`]*stow-cycle/,'the trial shows the stow control for a craft');assert.doesNotMatch(app,/function trialCycleStow\(\)\{[^}]*trial\.craft/,'and a craft can cycle it');
 assert.doesNotMatch(app,/if\(!u\|\|trial\.craft\)/,'the trial stows a flown craft');
});
// 2026-12-16 (user「近づくと自動で減速するのではなく逆噴射で減速して艦に近づき、トラクタービームで捕捉されて回収」;「ハッチまで引いて入れる」,「相対速度を合わせて侵入」)
function squadronWorld(enemy,trac){const vm=require('node:vm'),cx=vm.createContext({console:{log(){},warn(){},error(){}}});for(const f of ['data/reference.js','data/imperial2.js','data/fleet.js','js/core.js'])vm.runInContext(fs.readFileSync(path.join(root,f),'utf8'),cx,{filename:f});
 const {R,D}=vm.runInContext('({R:Rts,D:YardFleetData.designs})',cx),plain=x=>JSON.parse(JSON.stringify(x));
 const w=R.createWorld({mode:'test',region:'kuat',sensors:false,seed:37,designs:[plain(D.dreadnaught)],sides:[{faction:'rebel',ai:false},{faction:'empire',ai:false}],fleets:[[{design:'dreadnaught',air:[{craft:B.xwing,n:4}]}],enemy?[{design:'dreadnaught',air:[]}]:[]]});
 const home=[...w.units.values()].find(u=>u.side===0),wing=[...w.wings.values()][0],s=w.squads.get(wing.squads[0]);if(!home.p.mouths?.length)home.p={...home.p,mouths:[{hatchId:603,p:[5,-47.6,0],n:[-1,0,0],ax:[0,0,1],o:[41.8,11.2],r:0.1095,in:[24,-47.4,0],d:19,sl:1,bs:[38,13.5,44]}]}/* 2026-12-17 R24 turret swap (user「固定台座は円形以外は含めない。円形部分は艦内に入り込む区画扱い」; the Dreadnought is the user's to fix:「ドレッドノート級の修正はこっちで行う」): old the example's profile had this aft mouth of hatch #603; the R24 point-defence twins #258/#338 now sink their round base into the hull, where its room overlaps hangar #601, so the regenerated profile has no mouth. The squadron's return is tested against the mouth the profile had (recorded from data/fleet.js at 0bd1ee5b) */;if(trac)home.p={...home.p,trac:1};
 for(const u of w.units.values()){u.manual=false;u.velocity=[0,0,0];R.orderUnit(w,u.id,{type:'hold'});}
 if(enemy){const e=[...w.units.values()].find(u=>u.side===1);e.sys=home.sys;e.pos=[home.pos[0]+3e6,home.pos[1],home.pos[2]];}
 Object.assign(s,{state:'out',sys:home.sys,pos:[home.pos[0]-3e6,home.pos[1],home.pos[2]],h:[-1,0,0],vel:[0,0,0],ops:null,t:0,launched:w.time});wing.phase='on';
 return {w,R,home,s,dist:()=>Math.hypot(...s.pos.map((x,k)=>x-home.pos[k])),rel:()=>Math.hypot(...s.vel.map((x,k)=>x-(home.velocity||[0,0,0])[k]))};}
test('a map squadron stows out of battle and flies home at the controlled speed; with an enemy in the system it stays deployed',()=>{
 const run=enemy=>{const W=squadronWorld(enemy,false);let maxv=0;for(let i=0;i<60;i++){W.R.tick(W.w,.5);maxv=Math.max(maxv,Math.hypot(...(W.s.vel||[0,0,0])));}return {stowed:!!W.s.drive?.stowed,maxv,dist:W.dist(),top:C.normalTopSpeed({p:W.R.CRAFT[B.xwing].powerProfile}),battle:W.R.CRAFT[B.xwing].powerProfile.maxSpeed};};
 const quiet=run(false),war=run(true);
 assert.equal(quiet.stowed,true);assert.ok(quiet.maxv>5e4&&quiet.maxv<=Math.min(1e5,quiet.top)*1.0001,'up to its MGLT (81 km/s for the X-wing, under the controlled 100 km/s), '+quiet.maxv)/* 2026-12-22 #184 (expectation changed; user「MGLT値は通常航行の最速」): was the controlled 100 km/s */;assert.ok(quiet.dist<3e6-1e6,'and on its way home');
 assert.equal(war.stowed,false,'an enemy in the system: deployed');assert.ok(war.maxv<=war.battle*1.0001&&war.maxv<quiet.maxv/10,'in battle: no more than the craft\'s battle speed, '+war.maxv)/* 2026-12-22 #184 (expectation changed; user「5倍速く」): was < 2,000 m/s, what the old acceleration reached in the 30 s; five times the acceleration reaches 3,112 of its 5,408 m/s */;
});
test('a squadron home brakes by its own thrust against the carrier; a tractor beam takes it at rest within reach and hauls it to the hatch',()=>{
 for(const trac of [true,false]){const W=squadronWorld(false,trac);let cap=null,closest=Infinity,heldRel=null;
  for(let i=0;i<264/* 2026-12-22 #184 (user「MGLT値は通常航行の最速」): was 240 (120 s); 3,000 km at the X-wing's 81 km/s instead of 100 km/s takes 6 s longer, aboard after 125.5 s */&&W.s.state!=='docked';i++){W.R.tick(W.w,.5);if(W.s.state==="docked")break;{const d=W.dist();if(Number.isFinite(d))closest=Math.min(closest,d);}if(W.s.recoverTow){const d=W.dist();if(!cap)cap={d,v:W.rel(),n:0,last:d,step:0};cap.n++;assert.ok(Number.isFinite(d),'hauled along a real path');cap.step=Math.max(cap.step,Math.abs(d-cap.last));cap.last=d;}if(W.s.ops?.k==='hold'&&heldRel==null)heldRel=W.rel();}
  assert.equal(W.s.state,'docked',`${trac?'beam':'no beam'}: aboard`);assert.ok(closest>=40,`${trac?'beam':'no beam'}: it never ran through its carrier (closest ${closest} m)`);
  if(trac){assert.ok(cap,'the beam took it');assert.ok(cap.v<=10,'at rest against the carrier: '+cap.v);assert.ok(cap.d<=2500+W.home.p.len/2+10,'within the beam\'s reach: '+cap.d);assert.ok(cap.n>=2&&cap.step<=160*.5+1,'hauled at the hatch rate (160 m/s), not put there: '+cap.n+' ticks, step '+cap.step);}
  else{assert.equal(cap,null,'no beam: it goes in by itself');assert.ok(heldRel!=null&&heldRel<1,'at rest at the gate: '+heldRel);}}
});
// 2026-12-16 (physics review of 第4弾): the stop with a small shield's share, the controlled speed over a high deployed top, a unit out of action
test('a small share: the stop counts the drive with the resistance, the controlled speed caps a stowed unit, a unit out of action keeps its own field\'s resistance',()=>{
 const M=1e4,k=C.motionResistanceRate(M),p=J=>({propulsion:{massKg:M},shieldBuffer:J/C.TT});
 near(C.deployedStopWay(1000,0,10),1000*1000/20,1e-12);near(C.deployedStopWay(1000,k,0),1000/k,1e-12);
 for(const kk of [k,k*1e-3,k*1e-6]){const d=C.deployedStopWay(5e4,kk,20);assert.ok(d>0&&d<=5e4*5e4/40*(1+1e-9)&&d<=5e4/kk*(1+1e-9),'no longer than either alone');near(C.deployedStopSpeed(d,kk,20),5e4,1e-6);}
 {const q=k*1e-7,way=C.deployedStopWay(5e4,q,20);assert.ok(way<=5e4/q&&way>.9*5e4/q&&way<.02*5e4*5e4/40,'a craft\'s field takes most of its way off; the drive alone needs 68 times as far: '+way);}/* 2026-12-22 #169/#170 (expectation changed; user「抵抗はシールド出力で決まるのでは？」「インペリアル級に合わせて」): was > 1e7 m for a share of 1e-6 (the drive's stop, 62,500 km). k(M) is anchored on the Imperial-class now: the field's v/k is 951 km, the two together 915 km */
 const dead={p:p(1e18),velocity:[300,0,0],dead:true};assert.ok(Math.abs(C.massDragRate(dead)/(k*1e-7)-1)<1e-9,'out of action: the resistance of its own field, as alive')/* 2026-12-22 #169/#170 (expectation changed; user「抵抗はシールド出力で決まるのでは？」): was the whole k(M) (reviews 2026-12-06, so a wreck does not drift for ever on the wake). A share is no longer capped at 1: the constant stopped an X-wing dead in one step and let an Imperial-class coast ten times as far as alive */;
 const src=fs.readFileSync(path.join(root,'js/core.js'),'utf8');
 assert.match(src,/function unitSpeedLimit\(u,controlMps=TRAFFIC_CONTROL\.laneSpeedMps\)\{[^\n]*return Math\.min\(ctl,normalTopSpeed\(u\),Math\.max\(top,/,'stowed: the controlled speed is the cap, whatever the deployed top'/* 2026-12-22 (user「MGLT値は通常航行の最速」): and its MGLT */);
 assert.match(src,/function unitCruise\(u\)\{return craftUnit\(u\)\?cruiseSpeed\(\[cruiseRowOf\(u\)\]\):groupCruise\(\[u\],u\);\}/,'a stowed craft has its own fuel-best cruise');
 // (second physics review) the cruise is read the same way where a group comes out and where a stowed formation holds its speed
 assert.match(src,/function arriveSpeed\(scene, p, us\)[^\n]*C\.unitCruise\(u\)/);assert.match(src,/function sustainSpeed\(u, s, asDeployed, w\)[^\n]*cr=C\.unitCruise\(u\)/);
 // (second physics review) out of action for crew, bridge or power (u.out) as shieldStowUpdate holds it deployed: the whole k(M)
 const out={p:p(1e18),velocity:[300,0,0],out:'乗員不足'};assert.ok(Math.abs(C.massDragRate(out)/(k*1e-7)-1)<1e-9,'u.out: its own field too');assert.ok(Math.abs(C.unitResistanceShare(out)-1e-7)<1e-16)/* 2026-12-22 #169: as above */;
 // (second physics review) a squadron's throttle is asked against the thrust of the scale it moves on (stowed: physical), not the battle's (it asked 500x, measured 202 for 0.407)
 assert.match(src,/rated=s\.drive\?C\.propulsionMotion\(s\.drive\)\.acc0/);
 // (second physics review) deployed with a small share the resistance no longer helps the stop: planned as stowed (half the thrust, half a step more room); measured 2.1 km past a 10 km mark before
 const u={p:{...p(1e18),maxSpeed:1e4},stowed:false};const full=Math.sqrt(2*50*1e4);/* 2026-12-22 #184 (expectations changed; user「シールド展開時の艦の停止速度が遅過ぎる」「5倍速く」): was well under the full-thrust stop speed and the same at any share. Under the holding force the stop is planned with the force and half the thrust together (deployedStopSpeed), eased by three steps: a small field leaves it near the half-thrust stop, a larger one allows more speed */const plan=x=>{const v=C.deployedStopSpeed(1e4,k*C.unitResistanceShare(x),.5*50);return 1/(1/v+3*.5/1e4);};assert.ok(C.deployedStopSpeed(1e4,k*C.unitResistanceShare(u),25)>full*Math.SQRT1_2,'the force helps the stop at half thrust');near(C.arrivalSpeed(u,50,1e4,2,.5),plan(u),1e-9,'the force and half the thrust');const mid={p:{...p(C.DEPLOYED_SHIELD_REF_J*.5),maxSpeed:40},stowed:false},lo=C.arrivalSpeed(mid,50,1e4,2,.5);near(lo,plan(mid),1e-9,'half a field');assert.ok(lo>C.arrivalSpeed(u,50,1e4,2,.5),'the greater force stops it sooner');
 const big={p:{...p(C.DEPLOYED_SHIELD_REF_J),maxSpeed:20},stowed:false};near(C.arrivalSpeed(big,50,1e4,2,.5),plan(big),1e-9,'share 1 too')/* 2026-12-22 #169 (expectation changed; user「抵抗はシールド出力で決まるのでは？」): was the full-thrust stop at share 1 and between the two by the share. k(M) no longer takes the way off within metres at any share (60 MGLT is 1,200 m/s); planned so, ships ran past their mark and circled it for minutes */;
});
