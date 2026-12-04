// 2026-12-04 (#14「公試の宙域戦を同じ宙域に」) The ordinary trial uses the fleet game's space for its system (Rts.sceneForKey, the planet at
// the origin): the edge start lies inside that disc and faces the planet, the ship is held at the edge like a fleet ship (Rts.spaceHold:
// what it had of speed outward is lost), and the system's moons are drawn as bodies around the trial ship.
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict'),{test}=require('node:test');
const root=path.resolve(process.env.KS_TEST_ROOT||path.join(__dirname,'..')),app=fs.readFileSync(path.join(root,'js/app.js'),'utf8');
function fn(name){const m=new RegExp('function '+name+'\\s*\\(').exec(app);assert.ok(m,name);for(let i=app.indexOf('}',m.index);i>=0;i=app.indexOf('}',i+1)){const s=app.slice(m.index,i+1);try{new vm.Script(s);return s;}catch{}}assert.fail(name);}
function setup(sysKey){
 const cx=vm.createContext({console}),run=s=>vm.runInContext(s,cx);
 for(const f of ['data/reference.js','data/imperial2.js','data/fleet.js','js/core.js'])run(fs.readFileSync(path.join(root,f),'utf8'));
 run(`const R=Rts,C=Core,tv={dot:C.dot,norm:C.norm,add:(a,b,k=1)=>C.add(a,C.mul(b,k)),sub:C.sub,len:C.len,scale:C.mul,cross:C.cross};
 const trial={sysKey:${JSON.stringify(sysKey)},p:{len:12,wCap:0},turrets:[],launchers:[],mode:'trial',start:'edge'},view=null,TRIAL_GUN={targets:0};
 const spaceCineEnd=()=>{},trialDust=()=>{},escortsInit=()=>{},trialFoilReset=()=>{},trialCraftSystemsReset=()=>{},trialTargetsBattle=()=>{};`);
 run(fn('trialFrame'));
 const a=app.indexOf('const SYSTEMS={};'),b=app.indexOf('function trialDust()',a);assert.ok(a>=0&&b>a);run(app.slice(a,b));run(fn('trialReset'));run(fn('trialPilotFiringOrder'));run(fn('gunFiringSequence'));
 return {run,C:run('Core')};
}
test('the edge start lies inside the system disc, sideways from the planet, and faces it',()=>{
 for(const key of ['coruscant','bespin','yavin']){
  const {run,C}=setup(key);if(!run(`!!SYSTEMS[${JSON.stringify(key)}]`))continue;run('trialReset()');
  const t=run('trial'),sc=run('trialScene()'),s=run('trialSys()');
  assert.ok(run('R.spaceInside(trialScene(),trial.P)'),`${key}: start inside the disc`);
  assert.equal(t.P[1],0,`${key}: on the disc's plane`);
  assert.ok(C.len(t.P)>sc.radius*.95,`${key}: near the edge (${C.len(t.P)} of ${sc.radius})`);
  const f=t.R.slice(0,3);assert.ok(C.dot(f,C.norm(C.mul(t.P,-1)))>.999,`${key}: faces the planet`);
  assert.ok(C.len(t.P)>s.planet.radius,`${key}: outside the planet`);
 }
});
test('the trial ship is held at the edge: no farther, the outward speed is lost, the sideways speed kept',()=>{
 const {run,C}=setup('coruscant');run('trialReset()');
 const sc=run('trialScene()');run(`trial.P=[${sc.radius+5000},0,0];trial.V=[300,0,40];trialSpaceHold()`);
 const t=run('trial');assert.ok(Math.abs(t.P[0]-sc.radius)<1e-6);assert.equal(t.V[0],0);assert.equal(t.V[2],40);assert.match(t.warn,/宙域の端/);
 run(`trial.P=[0,${sc.half+100},0];trial.V=[0,-20,0];trial.warn='';`);assert.equal(run('trialSpaceHold()'),true);assert.equal(run('trial').P[1],sc.half);assert.equal(run('trial').V[1],-20,'inward speed kept');
 run(`trial.P=[1e6,0,0];trial.warn='';`);assert.equal(run('trialSpaceHold()'),false);assert.equal(run('trial').warn,'');
 run(`trial.P=[${sc.radius-1000},0,0];trial.warn='';`);assert.equal(run('trialSpaceHold()'),false);assert.match(run('trial').warn,/接近/,'warned near the edge');
 run('trial.rts={}');run(`trial.P=[${sc.radius*2},0,0]`);assert.equal(run('trialSpaceHold()'),false,'fleet battles keep their own space');
});
test('the system moons are drawn around the trial ship at their scene places',()=>{
 const {run,C}=setup('bespin');run('trialReset()');
 const sc=run('trialScene()');assert.ok(sc.moons.length>0,'Bespin has moons in the scene');
 const b=run('trialSceneBodies()'),t=run('trial');assert.equal(b.length,sc.moons.length+(sc.parentDir?1:0));
 sc.moons.forEach((m,i)=>{for(let k=0;k<3;k++)assert.ok(Math.abs(b[i].center[k]-(m.pos[k]-t.P[k]))<1e-6);assert.equal(b[i].radius,m.radius);});
 run('trial.jump={}');assert.equal(run('trialSceneBodies()'),null,'none in hyperspace');
});
test('fleet-battle pilot view: the moons come from the fleet scene, turned by the battle frame (spaceWorldPos), relative to the ship',()=>{
 const {run,C}=setup('bespin');run(fn('spaceWorldPos'));run(app.match(/const trialApply=.*;/)[0]);
 const sc=run('Rts.sceneForKey("bespin",SYSTEMS.bespin.planet.radius)');assert.ok(sc.moons.length>0);
 run(`const __sc=Rts.sceneForKey("bespin",SYSTEMS.bespin.planet.radius);__sc.center=[5e6,-2e6,7e6];__sc.moons.forEach(m=>{m.pos=C.add(m.pos,__sc.center);});Rts.systemScene=()=>__sc;
  trial.battle={rts:true,O:[1e5,2e5,-3e5],E:trialFrame([0,0,1],[0,1,0])};trial.rts={w:{},sys:'s'};trial.P=[1000,2000,3000];`);
 const b=run('trialSceneBodies()'),t=run('trial'),s2=run('__sc'),E=t.battle.E;
 const rot=v=>[E[0]*v[0]+E[3]*v[1]+E[6]*v[2],E[1]*v[0]+E[4]*v[1]+E[7]*v[2],E[2]*v[0]+E[5]*v[1]+E[8]*v[2]];
 s2.moons.forEach((m,i)=>{const want=C.sub(rot(C.sub(m.pos,s2.center)),t.P);for(let k=0;k<3;k++)assert.ok(Math.abs(b[i].center[k]-want[k])<1e-3,`moon ${i} axis ${k}`);});
 run('trial.battle={}');assert.equal(run('trialSceneBodies()'),null,'not before the fleet battle is set up');
});
test('arrival run from the edge (warpLook): starts the full run behind, gone by 0.9 s, the old look when there is no run',()=>{
 const {run}=setup('coruscant');run(app.match(/const WARP=\{[^}]*\};/)[0]);run(fn('warpLook'));
 assert.equal(run('warpLook(0,100,5e7).D'),5e7);
 const late=run('warpLook(.9,100,5e7)'),old=run('warpLook(.9,100,0)');assert.equal(late.D,old.D);assert.equal(late.stretch,old.stretch);
 for(const t of [0,.1,.5,2])assert.deepEqual(run(`warpLook(${t},100)`),run(`warpLook(${t},100,0)`));
 assert.ok(run('warpLook(.3,100,5e7).D')<run('warpLook(.1,100,5e7).D'),'shrinks');
});
