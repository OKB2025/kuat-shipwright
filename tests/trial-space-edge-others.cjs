// 2026-12-04 X-6 (docs/judgment-audit-2026-12-04.md; user「古い判定、誤った判定を全て作り直して」「シールドに限らず全て」): in the ordinary trial only the
// trial ship stopped at the edge of the system space (trialSpaceHold, tests/trial-space-edge.cjs); its escorts and the ships of its battle
// flew on out of it. js/app.js trialSpaceHoldBattle and trialSpaceHoldEscorts hold them there as the fleet game's ships are held
// (Rts.spaceHold): no farther; what they had of speed outward is lost, the rest kept.
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict'),{test}=require('node:test');
const root=path.resolve(process.env.KS_TEST_ROOT||path.join(__dirname,'..')),app=fs.readFileSync(path.join(root,'js/app.js'),'utf8');
function fn(name){const m=new RegExp('function '+name+'\\s*\\(').exec(app);assert.ok(m,name);for(let i=app.indexOf('}',m.index);i>=0;i=app.indexOf('}',i+1)){const s=app.slice(m.index,i+1);try{new vm.Script(s);return s;}catch{}}assert.fail(name);}
const decl=name=>{const m=new RegExp('^const '+name+'=.*;$','m').exec(app);assert.ok(m,name);return m[0];};
// The harness of tests/trial-space-edge.cjs: the trial's systems and scene, the planet at the origin.
function setup(sysKey='coruscant'){
 const cx=vm.createContext({console}),run=s=>vm.runInContext(s,cx);
 for(const f of ['data/reference.js','data/imperial2.js','data/fleet.js','js/core.js'])run(fs.readFileSync(path.join(root,f),'utf8'));
 run(`const R=Rts,C=Core,tv={dot:C.dot,norm:C.norm,add:(a,b,k=1)=>C.add(a,C.mul(b,k)),sub:C.sub,len:C.len,scale:C.mul,cross:C.cross};
 const trial={sysKey:${JSON.stringify(sysKey)},p:{len:12,wCap:0},turrets:[],launchers:[],mode:'trial',start:'low'},view=null,TRIAL_GUN={targets:0};
 const spaceCineEnd=()=>{},trialDust=()=>{},escortsInit=()=>{},trialFoilReset=()=>{},trialCraftSystemsReset=()=>{},trialTargetsBattle=()=>{};`);
 run(fn('trialFrame'));
 const a=app.indexOf('const SYSTEMS={};'),b=app.indexOf('function trialDust()',a);assert.ok(a>=0&&b>a);run(app.slice(a,b));run(fn('trialReset'));run(fn('trialPilotFiringOrder'));run(fn('gunFiringSequence'));
 for(const n of ['trialApply','trialApplyT'])run(decl(n));for(const n of ['trialSpaceHoldBattle','trialSpaceHoldEscorts'])run(fn(n));
 run('trialReset()');return {run,C:run('Core'),sc:run('trialScene()')};
}
const near=(a,b,msg,eps=1e-6)=>assert.ok(a.length===b.length&&a.every((x,i)=>Math.abs(x-b[i])<=eps*Math.max(1,Math.abs(b[i]))),msg+': '+JSON.stringify(a)+' vs '+JSON.stringify(b));

test('a battle ship past the edge is held there in the trial\'s space, its outward speed lost',()=>{
 const {run,sc}=setup(),R0=sc.radius;
 // the battle's frame turned a quarter about y and set off from the planet: the ship is judged where the trial draws it (B.O + B.E·pos)
 run(`trial.battle={b:{units:[{id:'out',team:1,pos:[0,0,0],velocity:[0,0,0]},{id:'in',team:1,pos:[0,0,0],velocity:[30,0,0]},{id:'me',team:0,manual:true,pos:[0,0,0]}]},O:[${R0-1000},0,0],E:[0,0,-1,0,1,0,1,0,0],acc:0};
  const B=trial.battle,u=B.b.units[0];u.pos=trialApplyT(B.E,[${R0+4000}-B.O[0],0,0]);u.velocity=trialApplyT(B.E,[200,0,50]);B.b.units[2].pos=trialApplyT(B.E,[${R0+9000}-B.O[0],0,0]);`);
 const before=run('JSON.stringify(trial.battle.b.units[1])');run('trialSpaceHoldBattle()');
 const B=run('trial.battle'),u=B.b.units[0],w=run('tv.add(trial.battle.O,trialApply(trial.battle.E,trial.battle.b.units[0].pos))');
 near(w,[R0,0,0],'at the edge');const v=run('trialApply(trial.battle.E,trial.battle.b.units[0].velocity)');near(v,[0,0,50],'outward speed lost, the rest kept',1e-9);
 assert.equal(u.atEdge,true);assert.equal(run('JSON.stringify(trial.battle.b.units[1])'),before,'a ship inside is untouched');
 assert.ok(run(`tv.len(tv.add(trial.battle.O,trialApply(trial.battle.E,trial.battle.b.units[2].pos)))`)>R0+8000,'the flown ship is the trial\'s own (trialSpaceHold), not moved here');
});
test('a ship above the space\'s half height is held at it; dead, absent and arriving ships are left',()=>{
 const {run,sc}=setup();
 run(`trial.battle={b:{units:[{id:'up',team:1,pos:[0,${sc.half+500},0],velocity:[0,-20,0]},{id:'dead',team:1,dead:true,pos:[0,${sc.half+500},0]},{id:'absent',team:1,absent:true,pos:[0,${sc.half+500},0]},{id:'warp',team:1,warp:{t:0,at:1},pos:[0,${sc.half+500},0]}]},O:[0,0,0],E:[1,0,0,0,1,0,0,0,1],acc:0};trialSpaceHoldBattle();`);
 const us=run('trial.battle.b.units');assert.equal(us[0].pos[1],sc.half);assert.equal(us[0].velocity[1],-20,'inward speed kept');
 for(const u of us.slice(1))assert.equal(u.pos[1],sc.half+500,u.id+': left as it was');
});
test('an escort past the edge is held there; not during a jump, not in the fleet battle\'s pilot view',()=>{
 const {run,sc}=setup(),R0=sc.radius;
 run(`trial.escorts=[{pos:[${R0+3000},0,0],V:[100,0,-40]},{pos:[${R0-3000},0,0],V:[100,0,0]}];trialSpaceHoldEscorts();`);
 const es=run('trial.escorts');near(es[0].pos,[R0,0,0],'at the edge');near(es[0].V,[0,0,-40],'outward speed lost');near(es[1].pos,[R0-3000,0,0],'inside: untouched');
 run(`trial.escorts=[{pos:[${R0+3000},0,0],V:[100,0,0]}];trial.jump={phase:'enter'};trialSpaceHoldEscorts();`);assert.equal(run('trial.escorts[0].pos[0]'),R0+3000,'a jump carries them out (the burst)');
 // physics review 2026-12-04: while the drives charge (the spool) they are held, as the flown ship is; only the burst on carries them out
 run(`trial.escorts=[{pos:[${R0+3000},0,0],V:[100,0,0]}];trial.jump={phase:'spool'};trialSpaceHoldEscorts();`);assert.equal(run('trial.escorts[0].pos[0]'),R0,'held while the drives charge');
 for(const ph of ['tunnel','exit','brake','arrive']){run(`trial.escorts=[{pos:[${R0+3000},0,0],V:[100,0,0]}];trial.jump={phase:'${ph}'};trialSpaceHoldEscorts();`);assert.equal(run('trial.escorts[0].pos[0]'),R0+3000,ph+': placed by the jump about the flown ship');}
 run(`trial.jump=null;trial.rts={};trialSpaceHoldEscorts();trial.battle={b:{units:[{id:'x',team:1,pos:[${R0*2},0,0],velocity:[0,0,0]}]},O:[0,0,0],E:[1,0,0,0,1,0,0,0,1],acc:0};trialSpaceHoldBattle();`);
 assert.equal(run('trial.escorts[0].pos[0]'),R0+3000,'the fleet battle\'s pilot view: its own space');assert.equal(run('trial.battle.b.units[0].pos[0]'),R0*2);
});
