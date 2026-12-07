// 2026-12-07 J12-a (physics re-review): a damage-carrying bolt in the trial's space battle draws its band as Core weighs the fire
// (spaceBoltBands, app.js), flies that band's guns' own reach, and spreads by gunSpreadRange (the guns' own reach, never less than the
// band's nominal range), as fleetFire's hit chance assumes. Before, a band whose rules reach short of its nominal range spread its bolts
// wider than Core expects. The production function is run on a hand-made profile.
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict'),{test}=require('node:test');
const root=path.resolve(process.env.KS_TEST_ROOT||path.join(__dirname,'..')),app=fs.readFileSync(path.join(root,'js/app.js'),'utf8');
function fn(name){const m=new RegExp('function '+name+'\\s*\\(').exec(app);assert.ok(m,name);for(let i=app.indexOf('}',m.index);i>=0;i=app.indexOf('}',i+1)){const s=app.slice(m.index,i+1);try{new vm.Script(s);return s;}catch{}}assert.fail(name);}
function setup(rules){
 const cx=vm.createContext({console}),run=s=>vm.runInContext(s,cx);
 for(const f of ['data/reference.js','data/imperial2.js','data/fleet.js','js/core.js'])run(fs.readFileSync(path.join(root,f),'utf8'));
 run(`const C=Core;const z=()=>[0,0,0,0,0,0];
  const a={pos:[0,0,0],yaw:0,p:{len:100,width:40,height:20,gunBands:{long:z(),mid:[1,1,1,1,1,1],close:z()},gunBandRules:${JSON.stringify(rules)}}};
  const t={pos:[2000,0,0],yaw:0,p:{len:100,width:40,height:20}};`);
 run(fn('spaceBoltBands'));return run;
}
const pick=run=>JSON.parse(run('JSON.stringify(spaceBoltBands(a,t)())'));
test('a mid-band gun whose rules reach 3 km flies 3 km and spreads by the mid band\'s 22 km, as fleetFire',()=>{
 const run=setup({long:[],mid:[{kind:'laser',rangeM:3000,w:1}],close:[]}),b=pick(run);
 assert.equal(b.life,3000,'it flies its own reach');assert.equal(b.spread,run("C.gunSpreadRange(3000,'mid')"));assert.equal(b.spread,run('C.GUN_BANDS.mid.range'),'the band\'s nominal range is the floor');
});
test('a gun reaching past its band\'s nominal range spreads by its own reach; one fired by eye still flies its own reach',()=>{
 let b=pick(setup({long:[],mid:[{kind:'turbolaser',rangeM:30000,w:1}],close:[]}));assert.equal(b.life,30000);assert.equal(b.spread,30000);
 b=pick(setup({long:[],mid:[{kind:'turbolaser',rangeM:30000,eyeM:2000,w:1}],close:[]}));assert.equal(b.life,30000,'the eye range ends where it fires, not how far it flies');assert.equal(b.spread,30000);
});
