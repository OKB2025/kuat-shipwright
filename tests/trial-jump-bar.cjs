// 2026-12-04 X-3 (docs/judgment-audit-2026-12-04.md; user「古い判定、誤った判定を全て作り直して」「シールドに限らず全て」): the trial's jump
// took no notice of the wider space's bars (docs/space-hyperspace-spec-2026-11-30.md §5; user「ジャンプ不可になるのは低層の80km以下で」「ジャンプ不可の
// 範囲は作る。主星がある側の半分」), which the fleet game applies (Rts.jumpBarred). js/app.js trialJumpBar now judges the trial's ship and its
// escorts with the same rule (Rts.sceneJumpBarred on the trial's scene, the planet at the origin), and trialHyperspaceReadiness holds the
// jump while barred, until the burst has begun.
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict'),{test}=require('node:test');
const root=path.resolve(process.env.KS_TEST_ROOT||path.join(__dirname,'..')),app=fs.readFileSync(path.join(root,'js/app.js'),'utf8');
function fn(name){const m=new RegExp('function '+name+'\\s*\\(').exec(app);assert.ok(m,name);for(let i=app.indexOf('}',m.index);i>=0;i=app.indexOf('}',i+1)){const s=app.slice(m.index,i+1);try{new vm.Script(s);return s;}catch{}}assert.fail(name);}
// The harness of tests/trial-space-edge.cjs: the trial's systems and scene, the planet at the origin.
function setup(sysKey){
 const cx=vm.createContext({console}),run=s=>vm.runInContext(s,cx);
 for(const f of ['data/reference.js','data/imperial2.js','data/fleet.js','js/core.js'])run(fs.readFileSync(path.join(root,f),'utf8'));
 run(`const R=Rts,C=Core,tv={dot:C.dot,norm:C.norm,add:(a,b,k=1)=>C.add(a,C.mul(b,k)),sub:C.sub,len:C.len,scale:C.mul,cross:C.cross};
 const trial={sysKey:${JSON.stringify(sysKey)},p:{len:12,wCap:0},turrets:[],launchers:[],mode:'trial',start:'low'},view=null,TRIAL_GUN={targets:0};
 const spaceCineEnd=()=>{},trialDust=()=>{},escortsInit=()=>{},trialFoilReset=()=>{},trialCraftSystemsReset=()=>{},trialTargetsBattle=()=>{};`);
 run(fn('trialFrame'));
 const a=app.indexOf('const SYSTEMS={};'),b=app.indexOf('function trialDust()',a);assert.ok(a>=0&&b>a);run(app.slice(a,b));run(fn('trialReset'));run(fn('trialPilotFiringOrder'));run(fn('gunFiringSequence'));
 run(fn('trialJumpBar'));run(fn('trialAlliesAlong'));run(fn('trialBattleWorld'))/* the battle's ships of our side, judged too (regression review 2026-12-04) */;
 assert.ok(run(`!!SYSTEMS[${JSON.stringify(sysKey)}]`),sysKey);run('trialReset()');
 return {run,C:run('Core'),R:run('Rts')};
}
const at=(run,p)=>{run(`trial.P=${JSON.stringify(p)};trial.escorts=[];`);return run('trialJumpBar()');};

test('at or under 80 km over the planet the trial ship may not jump; above it, it may',()=>{
 const {run,R}=setup('coruscant'),r=run('trialSys()').planet.radius;
 assert.equal(R.HYPER_SPACE.minAltitude,8e4);
 assert.equal(at(run,[0,r+6e4,0]),'low-altitude','60 km up');
 assert.equal(at(run,[0,r+8e4,0]),'low-altitude','80 km up: the bar takes its edge');
 assert.equal(at(run,[0,r+8.1e4,0]),'jump-exclusion','81 km up: over the low bar, inside the jump-exclusion zone');assert.equal(at(run,[0,r*3.7,0]),'jump-exclusion','3.7 radii');assert.equal(at(run,[0,r*3.8,0]),null,'3.8 radii: outside it');/* 2026-12-09 #97 B expectation changed: above 80 km the trial ship is still inside the jump-exclusion zone (gravity of 0.7 m/s² or more: out to 3.74 radii), where no jump begins; the places this test means to be free of every bar are now 4 radii out */
 run('trialReset()');assert.ok(run('trialSys()').altitude>8e4,'the usual start is above the bar');assert.equal(run('trialJumpBar()'),'jump-exclusion','a trial begins inside the jump-exclusion zone: it flies out of it before it jumps (was: free to jump, 2026-12-09 #97 B)');
 assert.equal(R.jumpBarred({},null),null,'the fleet game\'s wrapper: no ship, no bar');
});

test('in a moon\'s system, the primary\'s side of the space is barred, the other side is not (as on the strategic map)',()=>{
 for(const key of ['yavin','endor']){
  const {run}=setup(key),sc=run('trialScene()'),d=sc.parentDir,far=sc.radius*.5;assert.ok(d,`${key}: the scene has a primary`);
  assert.equal(at(run,[d[0]*far,0,d[2]*far]),'primary-side',`${key}: toward the primary`);
  assert.equal(at(run,[-d[0]*far,0,-d[2]*far]),null,`${key}: away from it`);
  assert.equal(run(`R.sceneJumpBarred(trialScene(),[${-d[0]*far},0,${-d[2]*far}])`),run(`R.sceneJumpBarred(trialScene(),trial.P)`),`${key}: one rule`);
 }
});

test('no body, or a planet the superlaser took: no altitude bar',()=>{
 const {run}=setup('terminus');assert.equal(run('trialSys().noBody'),true);assert.equal(at(run,[0,1000,0]),null,'Terminus: nothing to be low over');
 const c=setup('coruscant'),r=c.run('trialSys()').planet.radius;assert.equal(at(c.run,[0,r+6e4,0]),'low-altitude');
 c.run('trial.planetGone=trial.sysKey');assert.equal(at(c.run,[0,r+6e4,0]),null,'the planet is gone');
});

test('an escort under the bar holds the jump too; the fleet battle\'s pilot view asks the fleet game',()=>{
 const {run}=setup('coruscant'),r=run('trialSys()').planet.radius;
 run(`trial.P=[0,${r*4},0];trial.escorts=[{pos:[0,${r+5e4},0]}];`);/* 2026-12-09 #97 B expectation changed: above 80 km the trial ship is still inside the jump-exclusion zone (gravity of 0.7 m/s² or more: out to 3.74 radii), where no jump begins; the places this test means to be free of every bar are now 4 radii out */assert.equal(run('trialJumpBar()'),'low-altitude','the escort is low');
 run(`trial.escorts=[{pos:[0,${r+3e5},0]}];`);assert.equal(run('trialJumpBar()'),'jump-exclusion','an escort inside the zone holds the jump too');run(`trial.escorts=[{pos:[0,${r*4+1e5},0]}];`);assert.equal(run('trialJumpBar()'),null);
 run('trial.rts={w:{units:new Map([["u1",{id:"u1",sys:3}]])},uid:"u1"};var seen=[];Rts.jumpBarred=(w,u)=>(seen.push(u.id),"primary-side");');
 assert.equal(run('trialJumpBar()'),'primary-side');assert.equal(run('seen.join()'),'u1','the flown unit of the strategic map, judged by Rts.jumpBarred');
});

test('the readiness holds a barred jump (reason shown) until the burst has begun',()=>{
 const {run}=setup('coruscant'),r=run('trialSys()').planet.radius;
 run(fn('trialDepartureFoe'));run(fn('trialHyperspaceReadiness'));
 run(`var trialSystemsUnit=()=>({}),trialCol=()=>[1,0,0],trialHyperClass=()=>1,escortSystemsUnit=e=>e;Core.hyperspaceReadiness=()=>({ready:true,powerReady:true});`);
 run(`trial.P=[0,${r+6e4},0];trial.escorts=[];trial.jump=null;`);
 let s=run('trialHyperspaceReadiness()');assert.equal(s.ready,false);assert.equal(s.reason,'low-altitude');assert.equal(s.barred,'low-altitude');
 run(`Core.hyperspaceReadiness=()=>({ready:false,reason:'hyper-charging',charge:.4})`);s=run('trialHyperspaceReadiness()');assert.equal(s.reason,'hyper-charging','charging is told first');assert.equal(s.barred,'low-altitude');
 run(`Core.hyperspaceReadiness=()=>({ready:true,powerReady:true});trial.jump={burst:{t:.1}}`);s=run('trialHyperspaceReadiness()');assert.equal(s.ready,true,'the burst has begun: no bar (Rts jumpBarStatus)');
 run(`trial.jump=null;trial.P=[0,${r+2e5},0]`);s=run('trialHyperspaceReadiness()');assert.equal(s.ready,true,'200 km up, inside the zone, charged: 2026-12-10 expectation changed (user「満充填されたハイパードライブによる加速なので燃料は使用せず一気に加速する」 — the drive\'s burst takes it out; it was held as jump-exclusion)');assert.equal(s.barred,undefined);
 run(`Core.hyperspaceReadiness=()=>({ready:false,reason:'hyper-charging',charge:.4})`);s=run('trialHyperspaceReadiness()');assert.equal(s.ready,false);assert.equal(s.reason,'hyper-charging');assert.equal(s.barred,'jump-exclusion','charging inside the zone: the zone is told');run(`Core.hyperspaceReadiness=()=>({ready:true,powerReady:true})`);run(`trial.P=[0,${r*4},0]`);s=run('trialHyperspaceReadiness()');assert.equal(s.ready,true);assert.equal(s.barred,undefined);
});

// The departure's emergency stop (js/app.js trialDepartureFoe / trialDepartureBlock / trialEmergencyDeparture), as the fleet game's
// (Rts departureFoe, emergencyDepartureStop; tests/hyperspace-space-rules.cjs): a ship of another side within ±15 km of a ship's jump line,
// ahead of it, cuts the burst short 0.5 s in; that ship stops level with it at 150 m/s, its charge spent, its heat at 85 %; a ship whose
// way is clear goes back to where its burst began with its charge refunded; the jump is off.
function departure(){
 const {run,C}=setup('coruscant'),decl=n=>{const m=new RegExp('^const '+n+'=.*;$','m').exec(app);assert.ok(m,n);return m[0];};
 for(const n of ['trialApply','trialApplyT','SPACE_RULES'])run(decl(n));
 for(const n of ['trialDepartureFoe','trialDepartureBlock','trialHyperImpact','trialEmergencyDeparture','trialJumpReadinessText','trialHyperspaceReadiness'])run(fn(n));
 run(`var logs=[],spaceLog=(t,u)=>logs.push(t),toasts=[],toast=t=>toasts.push(t),trialCol=(r,i)=>r.slice(i*3,i*3+3),trialTargetsRestore=()=>{},trialHyperText=()=>'',escortSystemsUnit=e=>e.unit,me=null,trialSystemsUnit=()=>me;
  const plain=x=>JSON.parse(JSON.stringify(x)),ship=(id,team)=>{const u=Core.fleetUnit(id,'cr90',plain(YardFleetData.designs.cr90.p),team);u.hyperE=Core.hyperUnitNeedJ(u);return u;};`);
 return {run,C};
}
// The flown ship at the origin heading +x, one escort 30 km to its side; the burst begun, both carried 1,000 km on before the cut.
function cut(run,foes){
 // (physics review 2026-12-04: the flown ship is the battle's own ship, B.me, in its units, as js/app.js has it; trialHyperImpact tells it apart)
 run(`{me=Object.assign(ship('me',0),{manual:true,pos:[0,0,0],velocity:[100,0,0]});trial.P=[0,0,0];trial.V=[100,0,0];trial.R=[1,0,0,0,1,0,0,0,1];const esc={pos:[0,0,-30000],V:[100,0,0],unit:ship('esc',0)};trial.escorts=[esc];
  trial.battle={b:{units:[...${JSON.stringify(foes)}.map(([id,team,pos,real])=>real?Object.assign(ship(id,team),{pos,velocity:[0,0,0]}):({id,team,pos,velocity:[0,0,0]})),me],time:0},me,O:[0,0,0],E:[1,0,0,0,1,0,0,0,1],acc:0};
  const dir=[1,0,0],j=trial.jump={phase:'enter',t:.5,dir,burst:Core.hyperspaceBurstStart(trial.V,dir,1e6),burstFrom:trial.P.slice()};me.hyperBurst=j.burst;
  esc.burst=Core.hyperspaceBurstStart(esc.V,dir,1e6);esc.burstFrom=esc.pos.slice();j.block=trialDepartureBlock(dir);
  const charge0={me:me.hyperE,esc:esc.unit.hyperE};j.burst.spentJ=me.hyperE*.25;me.hyperE*=.75;esc.burst.spentJ=esc.unit.hyperE*.25;esc.unit.hyperE*=.75;
  trial.P=[1e6,0,0];esc.pos=[1e6,0,-30000];trial.V=[Core.hyperspaceBurstSpeed(.5),0,0];esc.V=trial.V.slice()/* what the burst has made of it by the cut */;var esc0=esc,charge=charge0,block=j.block;}`);
 return run('block');
}
test('a ship of another side on the flown ship\'s line: the flown ship halts short of it, the escort goes back with its charge',()=>{
 const {run,C}=departure();const block=cut(run,[['foe',1,[3e6,0,5000]]]);
 assert.ok(block&&block.foes.has('me'),'the flown ship\'s way is blocked');assert.equal(block.foes.size,1,'the escort 30 km to the side has a clear way (35 km off its line)');assert.equal(block.at,.5);
 run('trialEmergencyDeparture(trial.jump)');const t=run('trial'),me=run('me'),esc=run('esc0'),H=run('R.HYPER_SPACE');
 assert.ok(Math.abs(t.P[0]-3e6)<H.shortOf,'by the ship in the way: '+t.P[0]);assert.deepEqual([...t.P].slice(1),[0,0],'along its line from where its burst began');/* 2026-12-31 (expectation changed; user「小型艦の方が停止力が小さいのでギリギリ大型艦がぶつからない調整をして」, docs/jump-blocked-2026-12-30.md): a CR90 has little holding force: from 3 km short of him it runs on, and as its line does not touch him it comes to rest beside him */assert.equal(me.shield,0,'its shield is gone');/* 2026-12-30 (expectation changed; user「…このように停止してシールドも消失した状態になるように」, docs/jump-blocked-2026-12-30.md): short of him by both half lengths and 3 km, as in the fleet game; was level with him */
 assert.deepEqual([...t.V],[H.residual,0,0]);assert.equal(me.hyperE,0,'its charge spent');assert.equal(me.hyperBurst,undefined);
 const h=C.heatOf(me);assert.ok(h.qJ>=h.capacityJ*H.heat*(1-1e-9),'its heat at 85 %: '+h.qJ/h.capacityJ);
 assert.deepEqual([...esc.pos],[0,0,-30000],'the escort back where its burst began');assert.deepEqual([...esc.V],[100,0,0]);assert.equal(esc.burst,null);
 assert.ok(Math.abs(esc.unit.hyperE-run('charge.esc'))<1e-6*run('charge.esc'),'its charge refunded');
 assert.equal(t.jump,null,'the jump is off');assert.match(run('toasts.join()'),/突入を中止し、急減速/)/* 2026-12-28 the proofread wording (#337; it was 緊急停止) */;
});
test('a ship in the escort\'s way only: the escort halts short of it, the flown ship goes back with its charge',()=>{
 const {run,C}=departure();const block=cut(run,[['foe',1,[2e6,0,-31000]]]);
 assert.equal(block.foes.size,1);assert.ok(!block.foes.has('me'),'31 km off the flown ship\'s line: clear');
 run('trialEmergencyDeparture(trial.jump)');const t=run('trial'),me=run('me'),esc=run('esc0');
 assert.deepEqual([...t.P],[0,0,0],'the flown ship back where its burst began');assert.deepEqual([...t.V],[100,0,0]);assert.ok(Math.abs(me.hyperE-run('charge.me'))<1e-6*run('charge.me'),'its charge refunded');
 assert.ok(Math.abs(esc.pos[0]-2e6)<run('R.HYPER_SPACE').shortOf,'the escort by the ship in its way: '+esc.pos[0]);assert.deepEqual([...esc.pos].slice(1),[0,-30000]);/* 2026-12-31 (expectation changed; user「小型艦の方が停止力が小さいのでギリギリ大型艦がぶつからない調整をして」, docs/jump-blocked-2026-12-30.md): a CR90 has little holding force: from 3 km short of him it runs on, and as its line does not touch him it comes to rest beside him *//* 2026-12-30 (expectation changed; user「…このように停止してシールドも消失した状態になるように」, docs/jump-blocked-2026-12-30.md): short of him by both half lengths and 3 km, as in the fleet game; was level with him */assert.equal(esc.unit.hyperE,0);
});
test('no cut: nothing ahead, a friend, a ship behind, one beyond 15 km of every line',()=>{
 const {run}=departure();
 assert.equal(cut(run,[]),null,'nothing there');
 assert.equal(cut(run,[['friend',0,[3e6,0,0]]]),null,'a ship of our side');
 assert.equal(cut(run,[['behind',1,[-3e6,0,0]]]),null,'behind the line');
 assert.equal(cut(run,[['wide',1,[3e6,0,15500]]]),null,'15.5 km off the flown ship\'s line, 45.5 km off the escort\'s');
 assert.ok(cut(run,[['edge',1,[3e6,0,15000]]])?.foes.has('me'),'15 km: in the corridor');
});
test('the readiness tells of a ship in the way before the burst',()=>{
 const {run}=departure();run('trial.jump=null');
 assert.match(run(`trialJumpReadinessText({ready:true,foeAhead:{t:3e6,lat:0,id:'foe'}})`),/進路上に敵艦/);
 assert.equal(run(`trialJumpReadinessText({ready:true,foeAhead:null})`),'ジャンプ準備完了');
});

// Review follow-up 2026-12-04 (physics and regression reviews of X-3).
// A ship whose own line runs through the ship in its way (within their two half widths, as Rts emergencyDepartureStop judges it)
// collides with it: both take the blow at HYPER_SPACE.impact (400 m/s ★), as C.hullImpact counts it (the fleet game's hyperImpact).
// Physics review 2026-12-04 (this test is new in this PR and was changed with the fix): the flown ship's blow comes in the battle's next
// step (C.fleetTick, u.hyperImpact {by, vn}), merged with the push of the same pair into one blow (Rts moveShips), not at the stop.
const hurt=u=>JSON.stringify([u.hp,u.sec,u.zi,u.out,u.dead]);
test('a line through the ship in the way: the stopped ship and that ship both take the blow of a 400 m/s collision, once, in the battle\'s next step; a line beside it does not',()=>{
 const {run,C}=departure(),H=run('R.HYPER_SPACE');assert.equal(H.impact,400);
 let block=cut(run,[['foe',1,[3e6,0,0],true]]);const before=run('hurt0=JSON.stringify([me.hp,me.sec,me.zi])');
 const foe0=run(`JSON.stringify([trial.battle.b.units[0].hp,trial.battle.b.units[0].sec,trial.battle.b.units[0].zi])`);
 run('trialEmergencyDeparture(trial.jump)');
 assert.equal(block.foes.get('me').impact,0,'nothing given at the stop');assert.deepEqual({...run('me.hyperImpact')},{by:'foe',vn:400});
 assert.equal(run('JSON.stringify([me.hp,me.sec,me.zi])'),before,'not yet');assert.equal(run(`JSON.stringify([trial.battle.b.units[0].hp,trial.battle.b.units[0].sec,trial.battle.b.units[0].zi])`),foe0);
 assert.deepEqual([...run('me.pos')],[3e6,0,0],'the battle unit stands where the flown ship stopped');
 run(`var bb=Object.assign(trial.battle.b,Core.fleetBattle(trial.battle.b.units,false));Core.fleetTick(bb,SPACE_RULES.step,{rules:SPACE_RULES,radial:true,gravity:false});`);
 assert.equal(run('me.hyperImpact'),undefined);const pair=run('bb.bumps').filter(x=>[x.a,x.z].sort().join()==='foe,me');assert.equal(pair.length,1,'one blow for the pair');assert.equal(pair[0].vn,400);
 assert.notEqual(run('JSON.stringify([me.hp,me.sec,me.zi])'),before,'the stopped ship is damaged');
 assert.notEqual(run(`JSON.stringify([trial.battle.b.units[0].hp,trial.battle.b.units[0].sec,trial.battle.b.units[0].zi])`),foe0,'the ship in the way is damaged');
 assert.deepEqual([...run('trial.P')],[3e6,0,0],'stopped where the fleet game stops it');
 // CR-90 widths: 9.4 m (p.width) → half widths 4.7 + 4.7 m. 5 km beside the line: in the corridor, no collision.
 const w=run('ship("x",1).p.width');assert.ok(w>0);
 const {run:run2}=departure();block=cut(run2,[['foe',1,[3e6,0,5000],true]]);const f0=run2(`JSON.stringify([trial.battle.b.units[0].hp,trial.battle.b.units[0].sec])`),m0=run2('JSON.stringify([me.hp,me.sec])');
 run2('trialEmergencyDeparture(trial.jump)');assert.equal(block.foes.get('me').impact,undefined,'no blow');assert.equal(run2('me.hyperImpact'),undefined);
 // Once the battle has its result, spaceStep runs no fleetTick: the flown ship takes the blow at the stop, as an escort does (physics review 2026-12-04).
 const {run:run3}=departure();block=cut(run3,[['foe',1,[3e6,0,0],true]]);run3('trial.battle.result={won:true}');const m3=run3('JSON.stringify([me.hp,me.sec,me.zi])');
 run3('trialEmergencyDeparture(trial.jump)');assert.ok(block.foes.get('me').impact>0,'given at the stop');assert.equal(run3('me.hyperImpact'),undefined,'no flag left for a step that will not come');assert.notEqual(run3('JSON.stringify([me.hp,me.sec,me.zi])'),m3);
 assert.equal(run2(`JSON.stringify([trial.battle.b.units[0].hp,trial.battle.b.units[0].sec])`),f0);assert.equal(run2('JSON.stringify([me.hp,me.sec])'),m0);
 {const P=[...run2('trial.P')];assert.ok(Math.abs(P[0]-3e6)<run2('R.HYPER_SPACE').shortOf,'stopped all the same: '+P[0]);assert.deepEqual(P.slice(1),[0,0]);}/* 2026-12-31 (expectation changed; user「小型艦の方が停止力が小さいのでギリギリ大型艦がぶつからない調整をして」, docs/jump-blocked-2026-12-30.md): a CR90 has little holding force: from 3 km short of him it runs on, and as its line does not touch him it comes to rest beside him *//* 2026-12-30 (expectation changed; user「…このように停止してシールドも消失した状態になるように」, docs/jump-blocked-2026-12-30.md): short of him by both half lengths and 3 km, as in the fleet game; was level with him */
});
test('an escort whose line runs through the ship in its way takes the blow too; its unit keeps its own place afterwards',()=>{
 const {run,C}=departure();const block=cut(run,[['foe',1,[2e6,0,-30000],true]]);
 const e0=run('JSON.stringify([esc0.unit.hp,esc0.unit.sec])'),f0=run(`JSON.stringify([trial.battle.b.units[0].hp,trial.battle.b.units[0].sec])`),pos0=run('JSON.stringify(esc0.unit.pos)');
 const fu=run('trial.battle.b.units[0]'),heatT=u=>{const h=C.heatOf(u);return JSON.stringify([h.qJ,h.t||0,h.elapsed||0]);}/* the heat's clock too: a step of time adds to it (C.heatTick) */,fh0=heatT(fu),fs0=JSON.stringify(fu.shield??null);
 run('trialEmergencyDeparture(trial.jump)');
 // (physics review 2026-12-04) resolved with no time step: the ship in the way's heat and shield do not run on
 assert.equal(heatT(fu),fh0,'its heat and the heat\'s clock as they were');assert.equal(JSON.stringify(fu.shield??null),fs0,'its shield as it was');assert.equal(run('me.hyperImpact'),undefined,'the flown ship, clear, is not flagged');
 assert.ok(block.foes.get(run('esc0')).impact>0);assert.notEqual(run('JSON.stringify([esc0.unit.hp,esc0.unit.sec])'),e0,'the escort is damaged');
 assert.notEqual(run(`JSON.stringify([trial.battle.b.units[0].hp,trial.battle.b.units[0].sec])`),f0,'so is the ship in its way');
 assert.equal(run('JSON.stringify(esc0.unit.pos)'),pos0,'the escort\'s unit is put back where it was (the escort\'s place is esc.pos)');
 assert.deepEqual([...run('esc0.pos')],[2e6,0,-30000]);
});
test('the ships of our side that had begun to leave come back on the stop',()=>{
 const {run}=departure();cut(run,[['foe',1,[3e6,0,5000]],['ally',0,[0,0,20000]]]);
 run(`{const a=trial.battle.b.units[1];a.depart={t:.9};a.absent=true;a.hidden=true;trial.jump.departed=['ally'];}`);
 run('trialEmergencyDeparture(trial.jump)');const a=run('trial.battle.b.units[1]');
 assert.equal(a.absent,false);assert.equal(a.hidden,false);assert.equal(a.depart,undefined);
});
test('the warning before the burst looks along each ship\'s line, the escorts\' too; ships of the battle at their true place',()=>{
 const {run}=departure();cut(run,[['foe',1,[2e6,0,-31000]]]);
 run(`trial.P=[0,0,0];esc0.pos=[0,0,-30000];esc0.R=[1,0,0,0,1,0,0,0,1];trial.jump=null;Core.hyperspaceReadiness=()=>({ready:true,powerReady:true});var trialHyperClass=()=>1,trialJumpBar=()=>null;`);
 const s=run('trialHyperspaceReadiness()');assert.equal(s.foeAhead?.id,'foe','in the escort\'s way only');
 // a ship of the battle drawn ahead of its place (acc: the drawing's lead within a step) is judged where it is
 run(`trial.battle.acc=1;trial.battle.b.units[0].velocity=[0,0,1e6];`);assert.equal(run('trialDepartureFoe([0,0,0],[1,0,0])'),null,'31 km off the flown ship\'s line, whatever its speed');
});
test('the battle\'s ships of our side are judged by the bar; not the flown ship\'s own unit, the dead, the absent, the enemy, nor after the battle',()=>{
 const {run}=setup('coruscant'),r=run('trialSys()').planet.radius;
 const decl=n=>{const m=new RegExp('^const '+n+'=.*;$','m').exec(app);assert.ok(m,n);return m[0];};for(const n of ['trialApply'])run(decl(n));
 run(`trial.P=[0,${r*4},0];trial.escorts=[];trial.battle={b:{units:[{id:'ally',team:0,pos:[0,${r+5e4},0]}]},O:[0,0,0],E:[1,0,0,0,1,0,0,0,1]};`);/* 2026-12-09 #97 B expectation changed: above 80 km the trial ship is still inside the jump-exclusion zone (gravity of 0.7 m/s² or more: out to 3.74 radii), where no jump begins; the places this test means to be free of every bar are now 4 radii out */
 assert.equal(run('trialJumpBar()'),'low-altitude','a ship of our side 50 km up, which would leave with the flown ship');
 for(const [k,v] of [['dead',true],['absent',true],['manual',true],['team',1],['warp',{t:0}]]){run(`Object.assign(trial.battle.b.units[0],{team:0,dead:false,absent:false,manual:false,warp:null},{${k}:${JSON.stringify(v)}})`);assert.equal(run('trialJumpBar()'),null,k);}
 run(`Object.assign(trial.battle.b.units[0],{team:0,warp:null});trial.battle.result={kind:'win'}`);assert.equal(run('trialJumpBar()'),null,'after the battle no ship leaves with it');
 run(`trial.battle.result=null;trial.battle.O=[0,${3e5},0]`);assert.equal(run('trialJumpBar()'),null,'its place is B.O + E·pos: 350 km up, over the low bar; inside the zone, which does not hold the allies of the trial\'s battle')/* 2026-12-09 #97 B expectation changed twice: first to 'jump-exclusion' (the zone), then back to free — the allies move by the battle's rules (deployed, about 0.5 km/s) and have no run out of the zone, so judged by it they held the flown ship for hours (Opus review) */;run(`trial.battle.O=[0,${r*3},0]`);assert.equal(run('trialJumpBar()'),null,'B.O + E·pos: 4 radii out');
});
// 2026-12-18 #132 (user 2026-12-16「航空機も従う」): a flown craft is held by the jump-exclusion zone as a ship is (main exempted trial.craft in
// trialJumpBar and trialInExclusion), so its burst begun in the zone enters only once out of it, as the fleet game's craft (Rts.jumpBarred).
test('a flown craft is held by the jump-exclusion zone as a ship is',()=>{
 const {run}=setup('coruscant'),r=run('trialSys()').planet.radius;run(fn('trialInExclusion'));
 for(const craft of [false,true]){run(`trial.craft=${craft};trial.rts=null;`);assert.equal(at(run,[0,r+2e5,0]),'jump-exclusion',`200 km up (craft ${craft})`);assert.equal(run(`trialInExclusion([0,${r+2e5},0])`),true,`in the zone (craft ${craft})`);assert.equal(at(run,[0,r*4,0]),null,`4 radii out (craft ${craft})`);assert.equal(run(`trialInExclusion([0,${r*4},0])`),false);}
});
