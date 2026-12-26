// 2026-12-07 J12-a (Q-9, docs/judgment-audit-2026-12-04.md; regression re-review): the trial's escorts (app.js escortsFire) fire a
// gun fired by eye (the fleet table's eye row, 2 km) only within that range, and spread and fly its bolts by the guns' own reach
// (fleetReach(p,{spread:true})), as the fleet battle does. No example ship can be put out as an escort while the examples are empty,
// so the production function is run here on a hand-made fire-table profile.
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict'),{test}=require('node:test');
const root=path.resolve(process.env.KS_TEST_ROOT||path.join(__dirname,'..')),app=fs.readFileSync(path.join(root,'js/app.js'),'utf8');
function fn(name){const m=new RegExp('function '+name+'\\s*\\(').exec(app);assert.ok(m,name);for(let i=app.indexOf('}',m.index);i>=0;i=app.indexOf('}',i+1)){const s=app.slice(m.index,i+1);try{new vm.Script(s);return s;}catch{}}assert.fail(name);}
const line=start=>{const i=app.indexOf(start);assert.ok(i>=0,start);return app.slice(i,app.indexOf('\n',i));};
const RANGE=20000/* beyond the close band's 9 km, so the spread at the gun's reach differs from the spread at the eye range */;
function setup(eye){
 const cx=vm.createContext({console}),run=s=>vm.runInContext(s,cx);
 for(const f of ['data/reference.js','data/imperial2.js','data/fleet.js','js/core.js'])run(fs.readFileSync(path.join(root,f),'utf8'));
 run('const C=Core;'+line('const tv={')+line('const TRIAL_GUN={'));
 run(`let r=0;Math.random=()=>[.31,.62,.17,.83,.45,.58,.29,.71][(r++)%8];const resetRandom=()=>{r=0;};
  const sndAt=()=>{},trialJumpCommitted=()=>false,trialBoxOnLine=()=>false,trialIntercept=()=>null,trialApply=(R,v)=>v,escortSystemsUnit=e=>e.unit;
  const trial={P:[0,0,0],R:[1,0,0,0,1,0,0,0,1],p:{len:300,height:60,width:150},bolts:[],fx:[],escorts:[]};
  const p={len:300,height:60,width:150,fireTable:1,gunBands:{long:[1,1,1,1,1,1],mid:[0,0,0,0,0,0],close:[0,0,0,0,0,0]},
   gunBandRules:{long:[{kind:'turbolaser',holdM:12000,rangeM:${RANGE},${eye?'eyeM:2000,':''}w:1}],mid:[],close:[]},gunArcs:[1,1,1,1,1,1]};
  const escort=()=>({key:'fixture',p,pos:[0,0,-2000],V:[0,0,0],R:[1,0,0,0,1,0,0,0,1],gun:0,unit:{p:{},out:false,dead:false}});`);
 for(const n of ['hullAimAt','trialAimAt'])run(fn(n));/* 2026-12-25 fixture changed (no expectation changed): guns are laid on the place js/app.js trialAimAt gives (user「シルエットから1番大きい位置を狙う」); a target without a ship's profile is its own place */
 run(fn('escortsFire'));return run;
}
test('Q-9: an escort with a gun fired by eye fires within 2 km, and its bolt spreads and flies by the gun\'s own reach',()=>{
 const run=setup(true);
 assert.equal(run('C.fleetReach(p)'),2000,'it fires to its eye range');assert.equal(run('C.fleetReach(p,{spread:true})'),RANGE,'the gun\'s own reach');
 run("trial.escorts=[escort()];resetRandom();escortsFire(.1,{alive:true,pos:[1500,0,-2000],vel:[0,0,0]},true)");
 assert.equal(run('trial.bolts.length'),2,'two bolts at 1.5 km');
 for(let i=0;i<2;i++){const life=run(`trial.bolts[${i}].life`);assert.ok(Math.abs(life-RANGE/run('TRIAL_GUN.boltSpeed'))<1e-12,`the bolt flies the gun's reach: ${life}`);}
 // The direction the bolt leaves in is the production scatter at the gun's own reach (the same draws), not at the eye range.
 const aim=run('C.norm(trial.bolts[0].vel)'),want=run(`resetRandom();Math.random()/* escortsFire's reload draw */;C.gunScatter(C.norm([1500,0,0]),p,C.gunSpreadRange(${RANGE},'close'))`),eyeAim=run(`resetRandom();Math.random();C.gunScatter(C.norm([1500,0,0]),p,C.gunSpreadRange(2000,'close'))`);
 for(let k=0;k<3;k++)assert.ok(Math.abs(aim[k]-want[k])<1e-12,`spread by the gun's reach: ${aim} vs ${want}`);
 assert.ok(Math.hypot(aim[0]-eyeAim[0],aim[1]-eyeAim[1],aim[2]-eyeAim[2])>1e-9,'the test tells the two ranges apart');
});
test('Q-9: beyond 2 km an escort holds its fire by eye; with its guns directed it fires there',()=>{
 let run=setup(true);run("trial.escorts=[escort()];escortsFire(.1,{alive:true,pos:[3000,0,-2000],vel:[0,0,0]},true)");
 assert.equal(run('trial.bolts.length'),0,'no bolt at 3 km by eye');assert.equal(run('trial.escorts[0].gun'),.5);
 run=setup(false);assert.equal(run('C.fleetReach(p)'),RANGE);run("trial.escorts=[escort()];escortsFire(.1,{alive:true,pos:[3000,0,-2000],vel:[0,0,0]},true)");
 assert.equal(run('trial.bolts.length'),2,'a directed gun fires at 3 km');
});
