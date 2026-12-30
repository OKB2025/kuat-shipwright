// 2026-12-30 (user「公試の標的はオンオフできるようにして」; docs/trial-targets-switch-2026-12-30.md): the trial's targets are put out and taken away with one switch, at any time, for ships, craft and vehicles (js/app.js, run whole without a page).
const fs=require('node:fs'),path=require('node:path'),zlib=require('node:zlib'),assert=require('node:assert/strict'),{test}=require('node:test');
const root=path.resolve(process.env.KS_TEST_ROOT||path.join(__dirname,'..')),{x,run}=require('./helpers/trial-page.cjs')(root),read=f=>fs.readFileSync(path.join(root,f),'utf8');
const design=k=>JSON.parse(zlib.gunzipSync(fs.readFileSync(path.join(root,`data/examples/${k}/design.json.gz`)))),KEY={ship:'cr90',craft:'x_wing_remodel',ground:'sabre_tank'};
x.setTimeout=(f,t)=>t<=50?setTimeout(f,0):0/* the wait until the flight is on */;x.said=[];x.kept={};x.D={};x.K=null;for(const k of [...Object.values(KEY),'at_at'])x.D[k]=design(k);
run(`renderPanel=renderSpecTargets=syncHud=loadShow=loadHide=loadHideSoon=()=>{};toast=s=>{window.said.push(s);};LS.get=k=>window.kept[k]??null;LS.set=(k,v)=>{window.kept[k]=v;};
view=new Proxy({canvas:{clientWidth:900,clientHeight:600},off:[0,0,0],cam:{target:[0,0,0],th:Math.PI,ph:1.4,r:120},look:null,fleetCache:new Map(),city:null,breaks:new Map(),eye(){return [-120,40,0]}},{get(t,k){return k in t?t[k]:k==='gl'||k==='drawLand'||k==='pland'?undefined:()=>null;}});
window.geo=(k,o)=>Gfx.fleetGeometry(C.deserialize(window.D[k]),o);window.kpt={};window.prof=k=>window.kpt[k]||=YardFleetData.designs[k]?{...YardFleetData.designs[k].p,catalogOnly:false}:(()=>{const s=C.deserialize(window.D[k]);C.remount(s,{keepFitPose:true});C.syncCompartments(s);return C.fleetProfile(C.computeStats(s),s.name,s);})();
window.ast={};fleetAsset=async k=>window.ast[k]||={key:k,design:window.D[k],p:window.prof(k),geometry:window.geo(k)};
YardEngineClient.request=job=>Promise.resolve(job==='fleet'?{design:window.D[window.K],profile:window.prof(window.K),stats:{},geometry:window.geo(window.K,{trial:true})}:{clear:[]});YardEngineClient.post=()=>{};fleet.mode='design';`);
const settle=async()=>{for(let i=0;i<40;i++)await new Promise(r=>setTimeout(r,1));},begin=async kind=>{if(run('trial.on'))run('trialStop()');x.said.length=0;x.K=KEY[kind];await run(kind==='ground'?'ship=C.deserialize(window.D[window.K]);S={power:1e12};trialStart({})':'ship=S=null;trialStart({design:window.D[window.K]})');await settle();assert.equal(run('trial.on'),true,x.said.join('|'));};
const step=(sec,dt=1/20)=>{x.n=Math.round(sec/dt);run(`for(let i=0;i<window.n;i++){trialStep(${dt});spaceStep(${dt});}`);},J=s=>JSON.parse(JSON.stringify(run(s))),marks=()=>run('(trial.battle?.b.units||[]).filter(u=>u.trialTarget!=null&&!u.dead).length'),press=async()=>{run("trialCommand('targets')");await settle();},button=()=>run('trialHudHTML()').match(/<button[^>]*data-trial-cmd="targets".*?<\/button>/)?.[0]||'';

for(const kind of ['ship','craft','ground'])test(`${kind}: there at first; off, every target and drone is gone and nothing is aimed at; the flight goes on; on again, they stand whole ahead`,async()=>{
 x.kept={};run('trial.targetsOn=null');await begin(kind);assert.equal(!!run('trial.ground'),kind==='ground');assert.equal(marks(),4);assert.match(button(),/aria-checked="true".*標的あり/);step(.5);assert.equal(run('trial.drones.length'),4);
 run("trialCommand('gun:enemy')");step(.3);assert.ok(run('!!trial.gunTarget'));run('trialWatch(true)');assert.ok(run('!!trial.watch'));run('window.B0=trial.battle');
 await press();assert.equal(marks(),0);assert.deepEqual(J('[trial.targets.length,trial.drones.length,trial.gunTarget,trial.heldLock,trial.watch,trial.hitcam,trial.gunMode]'),[0,0,null,null,null,null,'free']);assert.equal(x.kept['yard.trialTargets'],'off');assert.match(button(),/aria-checked="false".*標的なし/);
 step(12);assert.equal(marks(),0,'none comes back by itself');assert.equal(run('trial.drones.length'),0);assert.equal(run('trial.battle===window.B0&&!trial.battle.result'),true,'her own battle goes on');assert.equal(run('trial.gun.kills'),0,'none is counted as shot down');
 assert.ok(J('[...trial.P,...trial.V,...trial.R]').every(Number.isFinite));
 await press();assert.equal(marks(),4);assert.equal(x.kept['yard.trialTargets'],'on');const at=J('trial.battle.b.units.filter(u=>u.trialTarget!=null).map(u=>({off:tv.sub(spaceWorld(u),trial.P),whole:u.mods.every(m=>m>=1)&&!C.outOfAction(u)}))'),bow=J('trialCol(trial.R,0)');
 for(const q of at){const d=Math.hypot(...q.off);assert.ok(q.whole);assert.ok(q.off.reduce((n,v,i)=>n+v*bow[i],0)/d>.7,'ahead');assert.ok(d<40000);}step(1);assert.equal(run('trial.drones.length'),4);
});
test('the choice is kept: a new start and the next trial begin without targets, and the ship still has her battle about her',async()=>{
 x.kept={'yard.trialTargets':'off'};run('trial.targetsOn=null');await begin('ship');assert.equal(marks(),0);assert.equal(run('!!trial.battle?.me'),true);run("trialCommand('reset')");await settle();assert.equal(marks(),0);step(1);assert.equal(run('trial.drones.length'),0);assert.ok(run('!!trial.battle'));
 await press();assert.equal(marks(),4,'brought though none were loaded at the start');await begin('craft');assert.equal(marks(),4);
});
for(const kind of ['ship','craft','ground'])test(`${kind}: without targets the guns fire where they are pointed, and the sight rests until they do`,async()=>{
 x.kept={};run('trial.targetsOn=null');await begin(kind);await press();step(5);assert.equal(run('trialSightRest()'),true);
 // the engine that finds the line of fire free is not here: it is
 const fire=sec=>{for(let i=0;i<sec*20;i++){run('for(const t of trial.turrets){t.clear=true;t.charge=1;t.clearDir=trialBarrel(t,t.yaw,t.el).map(v=>v*1.3);}trial.energy.E=trial.energy.cap=1e9;');step(.05);}},n=run('trial.gun.shots');
 run('trial.asset.stats={craftSystems:{laserUnits:1e6}};trialCraftSystemsReset();view.eye=()=>[-120,0,0]');run('trial.fire=true;trial.fire2=true');fire(8);assert.equal(run('trialSightRest()'),false);assert.ok(run('trial.gun.shots')>n);assert.ok(J('trial.bolts.map(b=>b.pos)').flat().every(Number.isFinite));
 run('trial.fire=trial.fire2=false');step(1);assert.equal(run('trialSightRest()'),false);step(3);assert.equal(run('trialSightRest()'),true);run("trial.zoom=true");assert.equal(run('trialSightRest()'),false);run('trial.zoom=false');step(4);
 x.said.length=0;run("trialCommand('target')");assert.match(x.said.join(),/標的を消しています/);await press();assert.equal(run('trialSightRest()'),false);run('view.eye=()=>[-120,40,0]');
});
test('rounds and missiles on their way when it is pressed fly on or end; nothing fails',async()=>{
 x.kept={};run('trial.targetsOn=null');await begin('craft');step(.5);run(`trial.fire=true;trialCommand('gun:enemy')`);step(1);run(`for(const target of [trial.targets[0],trial.drones[0]])trial.missiles.push({pos:[...trial.P],prev:[...trial.P],base:[...trial.V],h:trialCol(trial.R,0),s:400,life:20,range:9000,traveled:0,kind:'medMissile',target,dir:trialCol(trial.R,0),weight:1,trail:0,boost:.1,tt:1});`);
 step(.5);assert.equal(run('trial.missiles.length'),2);await press();step(.5);assert.equal(run('trial.missiles.filter(m=>m.life>0).length'),2,'they fly on');assert.ok(J('trial.missiles.map(m=>m.pos)').flat().every(Number.isFinite));run('trial.fire=false');step(30);assert.equal(run('trial.missiles.length'),0);
 await begin('ship');run('trial.targetsOn=true');await settle();
});
test('pressed twice at once, or while a jump runs: four or none, never eight',async()=>{
 x.kept={};run('trial.targetsOn=null');await begin('ship');for(let i=0;i<5;i++)run("trialCommand('targets')");await settle();assert.equal(marks(),0);for(let i=0;i<5;i++)run("trialCommand('targets')");await settle();assert.equal(marks(),4);step(1);
 // on while the drive charges, for longer than the switch waits: they come where she arrives all the same
 await press();run('trial.targetAsset=null;trialTargetsCarry();trial.jump={phase:"spool"}');run("trialCommand('targets')");await new Promise(r=>setTimeout(r,20));assert.equal(marks(),0);assert.match(x.said.join(),/ジャンプを終えた所/);run('trialTargetsTake();trial.jump=null;trialTargetsRestore(true)');assert.equal(marks(),4);await settle();assert.equal(marks(),4);step(1);
 // off before she leaves: none where she arrives
 run('trialTargetsCarry()');await press();run('trialTargetsTake();trialTargetsRestore(true)');assert.equal(marks(),0);
 // on in the tunnel: they come where she arrives, once
 run('trialTargetsCarry();trialTargetsTake();trial.jump={phase:"tunnel"}');run("trialCommand('targets')");await settle();assert.equal(marks(),0);run('trial.jump=null;trialTargetsRestore(true)');await settle();assert.equal(marks(),4);
});
test('an enemy the player put out stays, and the sight with it; put out from low over a planet no target stands in the ground',async()=>{
 x.kept={};run('trial.targetsOn=null');await begin('ship');run(`{const u=C.fleetUnit('e1','cr90',window.prof('cr90'),1);u.trialSpawned=true;u.pos=tv.add(trial.battle.me.pos,[9000,0,0]);u.order={type:'hold'};trial.battle.b.units.push(u);spaceRefresh();}`);
 await press();assert.equal(marks(),0);assert.deepEqual(J('trial.targets.map(t=>t.unit.id)'),['e1']);assert.equal(run('trialSightRest()'),false);
 run(`{const r=trialSys().planet.radius;trial.P=tv.scale(tv.norm(trial.P),r+300);trial.low=true;trial.V=[0,0,0];}`);await press();const h=J(`trial.battle.b.units.filter(u=>u.trialTarget!=null).map(u=>tv.len(spaceWorld(u))-trialSys().planet.radius)`);assert.equal(h.length,4);assert.ok(Math.min(...h)>=400-1,String(h));run('trialStop()');
});
test('a ship that loses her power without targets drifts on: the trial does not end as a stand-off',async()=>{
 x.kept={};run('trial.targetsOn=null');await begin('ship');await press();run("trial.battle.me.out='電源喪失'");step(2);assert.equal(run('trial.battle.result'),null);assert.equal(run('trial.on'),true);run('trialStop()');
});
test('no switch where there are no targets: in a fleet battle and on the title\'s patrol',()=>{
 run("window.was=[trial.mode,trial.battlePlan,trial.returnTo,trial.rts];trial.rts={}");assert.equal(run('trialTargetsButtonHTML()'),'');run("trial.rts=null;trial.returnTo='title'");assert.equal(run('trialTargetsButtonHTML()'),'');run("trial.returnTo=null;trial.mode='battle';trial.battlePlan={}");assert.equal(run('trialTargetsButtonHTML()'),'');run('[trial.mode,trial.battlePlan,trial.returnTo,trial.rts]=window.was');
});
test('its words are in the English list; the button is as large as those beside it',()=>{
 const en=read('js/lang-en.js'),css=read('js/design-ui.css');for(const w of ['標的あり','標的なし','公試の標的','標的の出し入れ','標的を前方に出しました'])assert.ok(en.includes(`"${w}": "`),w);assert.match(css,/#trialHud \.th-ic\{[^}]*height:44px/);assert.match(css,/#trialHud\.rest \.th-reticle\{opacity:0\}/);
});
