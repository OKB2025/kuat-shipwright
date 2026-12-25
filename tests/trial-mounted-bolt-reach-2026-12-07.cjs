// 2026-12-07 #75 (after the J12-a record in docs/judgment-audit-2026-12-04.md): a damage-carrying bolt fired at the trial's flown ship
// from a known mount flies its mount's own rule reach and spreads as Core's surfaceFleetFire lands that mount's fire
// (gunSpreadRange(rule.rangeM, band); 'long' for an ion bolt). Before, it flew and spread by its band's nominal range, so a gun whose
// rule reaches past it (browser6's fixture: 40.0–42.7 km) lost the bolt and its damage before arrival. A ruled gun outside the
// fire-control count (by eye) spreads with no fire control, as Core's eyeChance (before: the ship's fire control). The production function
// (spaceMountBoltReach, app.js) is run on hand-made mounts with Core's own mountDirected; the ship's fire-control state (fleetSystems)
// is stubbed at 0.8 so that the two cases differ. spaceShots is checked to use it.
// Physics review of #75 (2026-12-07, FAIL): a gun bolt of an ion-led volley could come from an ion-only mount and fly the ion rule. Each
// damage-carrying bolt now comes from a cell of its own kind, a gun bolt uses its mount only when the mount carries guns, a malformed rule range
// falls back to the band, and the bolt's life gets the muzzle's offset from the shooter's centre and the target's motion over the flight
// (spaceBoltLifeMargin). Tests 6-8 were added for these; test 3's and test 5's wording / patterns follow the new code.
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict'),{test}=require('node:test');
const root=path.resolve(process.env.KS_TEST_ROOT||path.join(__dirname,'..')),app=fs.readFileSync(path.join(root,'js/app.js'),'utf8');
function fn(name){const m=new RegExp('function '+name+'\\s*\\(').exec(app);assert.ok(m,name);for(let i=app.indexOf('}',m.index);i>=0;i=app.indexOf('}',i+1)){const s=app.slice(m.index,i+1);try{new vm.Script(s);return s;}catch{}}assert.fail(name);}
const cx=vm.createContext({console}),run=s=>vm.runInContext(s,cx);
for(const f of ['data/reference.js','data/imperial2.js','data/fleet.js','js/core.js'])run(fs.readFileSync(path.join(root,f),'utf8'));
run('const C=Object.assign(Object.create(Core),{fleetSystems:()=>({fire:.8})});');run(fn('spaceMountBoltReach'));
const FIRE=.8,reach=(mount,ion=false)=>JSON.parse(run(`(()=>{const m=${JSON.stringify(mount??null)}??undefined,a={p:{surface:{mounts:m?[m]:[]}}};return JSON.stringify(spaceMountBoltReach(a,m,${ion}));})()`)),R=k=>run(`C.GUN_BANDS.${k}.range`);
test('a gun whose rule reaches past its band flies and spreads by its own reach (40.0–42.7 km no longer lost)',()=>{
 const m={band:'long',gun:40,rule:{kind:'turbolaser',rangeM:42747.36}};const b=reach(m);
 assert.ok(R('long')<42747.36,'the fixture reaches past the long band');assert.equal(b.life,42747.36);assert.equal(b.spread,run("C.gunSpreadRange(42747.36,'long')"));assert.equal(b.spread,42747.36);assert.equal(b.fire,FIRE,'a directed gun spreads with the ship\'s fire control');
});
test('a gun whose rule reaches short of its band flies its own reach and spreads with the band as the floor (as surfaceFleetFire)',()=>{
 const b=reach({band:'mid',gun:5,rule:{kind:'laser',rangeM:3000}});assert.equal(b.life,3000);assert.equal(b.spread,R('mid'));
 const eye=reach({band:'mid',gun:5,controlled:false,trenchAggregate:true/* 2026-12-25 (user「主砲管制枠の機能を無くす」, docs/main-gun-choice-2026-12-25.md): what fires by eye alone is a trench row */,rule:{kind:'laser',rangeM:3000}});assert.deepEqual({life:eye.life,spread:eye.spread},{life:b.life,spread:b.spread},'a gun fired by eye fires inside 2 km but its bolt still flies and spreads by its rule');
 assert.equal(eye.fire,0,'by eye: no fire control (Core eyeChance)');assert.equal(reach({band:'mid',gun:5,controlled:true,rule:{kind:'laser',rangeM:3000}}).fire,FIRE);assert.equal(b.fire,FIRE,'outside the count (controlled unset): the ship\'s fire control, as Core');
});
test('a mount with no rule keeps its band\'s nominal range and the ship\'s fire control (even by eye, as Core chance()); a mount band Core does not know is read as mid here (spaceShots never sends one: such a bolt draws its band)',()=>{
 assert.deepEqual(reach({band:'close',gun:1}),{life:R('close'),spread:R('close'),fire:FIRE});assert.deepEqual(reach({band:'odd',gun:1}),{life:R('mid'),spread:R('mid'),fire:FIRE});
 assert.deepEqual(reach({band:'close',gun:1,controlled:false}),{life:R('close'),spread:R('close'),fire:FIRE});
});
test('an ion bolt: an ion mount with a rule flies its rule and spreads on the long band; otherwise the long band (as before)',()=>{
 assert.deepEqual(reach({band:'mid',ion:3,rule:{kind:'ion',rangeM:30000}},true),{life:30000,spread:R('long'),fire:FIRE});
 assert.deepEqual(reach({band:'mid',ion:3,rule:{kind:'ion',rangeM:55000}},true),{life:55000,spread:55000,fire:FIRE});
 assert.deepEqual(reach({band:'mid',ion:3,controlled:false,trenchAggregate:true,rule:{kind:'ion',rangeM:30000}},true),{life:30000,spread:R('long'),fire:0},'an ion gun by eye: Core eyeChance(rangeM, long)');
 assert.deepEqual(reach({band:'mid',gun:3,rule:{kind:'laser',rangeM:3000}},true),{life:R('long'),spread:R('long'),fire:FIRE},'an ion bolt drawn from a gun mount keeps the long band');
 assert.deepEqual(reach(undefined,true),{life:R('long'),spread:R('long'),fire:FIRE});
});
test('spaceShots takes a mounted bolt\'s life, spread and fire-control state from spaceMountBoltReach; a bolt with no mount band still draws its band',()=>{
 const s=fn('spaceShots');assert.match(s,/own=s\.bolt&&\(ionBolt\|\|C\.GUN_BANDS\[mount\?\.band\]\?\.range&&mount\.gun>0\)\?spaceMountBoltReach\(a,mount,ionBolt\):null/);assert.match(s,/picked=s\.bolt&&!own\?bandOf\(\):null/);
 assert.match(s,/emitter=spaceShotEmitter\(a,t,i,s\.bolt\?ionBolt:!!s\.ion,/);assert.match(s,/reach=s\.bolt\?\(own\?own\.life:picked\.life\)\+spaceBoltLifeMargin\(from,spaceWorld\(a\),spaceVel\(t\),tof\)/);assert.match(s,/life:\(picked\.life\+spaceBoltLifeMargin\(from,spaceWorld\(a\),spaceVel\(t\),tof\)/);assert.match(s,/C\.gunScatter\(tv\.norm\(d\),a\.p,own\?own\.spread:picked\.spread,own\?own\.fire:C\.fleetSystems\(a\)\.fire,/);/* 2026-12-17 R24 turret swap (user「モデルと一緒に入れる」, the PDF bolt speed): old life:reach/TRIAL_GUN.boltSpeed; a ship's bolts now fly at its own guns' speed (Core fleetBoltMps), the trial constant only when it has none */assert.match(s,/const boltMps=C\.fleetBoltMps\?\.\(a\.p\)\|\|TRIAL_GUN\.boltSpeed/);assert.match(s,/life:reach\/boltMps/);
});
test('a gun bolt does not fly an ion-only mount\'s rule, and a malformed rule range falls back to the band (physics review of #75)',()=>{
 assert.deepEqual(reach({band:'long',gun:0,ion:3,rule:{kind:'ion',rangeM:30000}},false),{life:R('long'),spread:R('long'),fire:FIRE},'the ion rule is not the gun bolt\'s');
 for(const rangeM of [Infinity,NaN,0,-5,undefined])assert.deepEqual(reach({band:'long',gun:2,rule:{kind:'turbolaser',rangeM}}),{life:R('long'),spread:R('long'),fire:FIRE},'rangeM '+rangeM);
});
test('the life margin is the muzzle\'s offset from the shooter\'s centre plus the target\'s travel over the flight',()=>{
 run(fn('spaceBoltLifeMargin'));
 assert.equal(run('spaceBoltLifeMargin([3,4,0],[0,0,0],[0,0,0],2)'),5);assert.equal(run('spaceBoltLifeMargin([0,0,0],[0,0,0],[30,40,0],2)'),100);
 assert.equal(run('spaceBoltLifeMargin([3,4,0],[0,0,0],[30,40,0],-1)'),5,'no negative flight time');assert.equal(run('spaceBoltLifeMargin([3,4,0],[0,0,0],undefined,2)'),5);
});
test('spaceShots: each damage bolt leaves a cell of its own kind and flies that mount\'s rule plus the margin (ion-led and gun-led volleys)',()=>{
 const cy=vm.createContext({console}),go=s=>vm.runInContext(s,cy);
 for(const f of ['data/reference.js','data/imperial2.js','data/fleet.js','js/core.js'])go(fs.readFileSync(path.join(root,f),'utf8'));
 go(`const C=Core,I=[1,0,0,0,1,0,0,0,1],trial={battle:{b:{units:[]},E:I},vbolts:[],fx:[]},TRIAL_GUN={boltSpeed:4500},SPACE_RULES={step:.25};
  const tv={add:(a,b,k=1)=>a.map((v,i)=>v+k*b[i]),sub:(a,b)=>a.map((v,i)=>v-b[i]),scale:(a,k)=>a.map(v=>v*k),dot:(a,b)=>a.reduce((s,v,i)=>s+v*b[i],0),len:a=>Math.hypot(...a),norm:C.norm};
  const spaceWorld=u=>u.pos,spaceAimWorld=(a,t)=>t.aimAt||t.pos/* 2026-12-25 fixture changed (no expectation changed): where the guns are laid on a ship (js/app.js); without a hull's shape its middle */,spaceVel=u=>u.velocity||[0,0,0],spaceHullPoint=u=>u.pos,sndAt=()=>{},sndGunRange=()=>({}),sndFac=()=>'',sndSalvo=()=>'',sndPick=()=>'',swShotFx=()=>{};
  const spaceBoltBands=()=>()=>({life:40000,spread:40000}),calls=[];let muzzle=[0,0,0];
  const spaceShotEmitter=(a,t,index,ion)=>{calls.push(ion);return {pos:tv.add(a.pos,muzzle),dir:[0,0,1],fit:ion?2:1,cell:'c',unit:a.id};};
  let seed=11;Math.random=()=>{seed^=seed<<13;seed^=seed>>>17;seed^=seed<<5;return (seed>>>0)/4294967296;};`);
 go(fn('spaceMountBoltReach'));go(fn('spaceBoltLifeMargin'));go(fn('spaceShots'));
 go(`const p={...C.GUN_ACCURACY.reference,fireControl:true,modules:[],len:300,surface:{mounts:[{id:1,band:'long',gun:2,ion:0,rule:{kind:'turbolaser',rangeM:42747.36}},{id:2,band:'long',gun:0,ion:3,rule:{kind:'ion',rangeM:30000}}]}},a={id:'a',p,pos:[0,0,0],yaw:0,mods:[],team:1},t={id:'b',p:{len:100},pos:[0,0,41000],manual:true};trial.battle.b.units=[a,t];
  globalThis.shoot=(bolt,off=[0,0,0])=>{trial.vbolts=[];calls.length=0;muzzle=off;spaceShots([{from:'a',to:'b',gun:90,ion:bolt.ion>bolt.gun,bolt:{shot:1,src:'x',from:[0,0,0],...bolt}}]);return JSON.stringify({calls,bolts:trial.vbolts.map(v=>({ion:v.ion,fit:v.sourceFit,reach:v.life*4500,gun:v.dmg.gun,ionDmg:v.dmg.ion}))});};`);
 const near=(x,y,m)=>assert.ok(Math.abs(x-y)<1e-6,m+': '+x+' vs '+y);
 const ionLed=JSON.parse(go("shoot({gun:1,ion:2})"));
 assert.deepEqual(ionLed.calls,[true,true,false],'ion-led: two ion bolts from ion cells, the gun bolt from a gun cell');
 assert.deepEqual(ionLed.bolts.map(b=>[b.ion,b.fit]),[[true,2],[true,2],[false,1]]);near(ionLed.bolts[0].reach,30000,'ion bolt: the ion rule');near(ionLed.bolts[2].reach,42747.36,'gun bolt: the gun mount\'s rule, not the ion mount\'s 30 km');
 near(ionLed.bolts[2].gun,1,'the gun energy rides the gun bolt');near(ionLed.bolts[0].ionDmg+ionLed.bolts[1].ionDmg,2,'the ion energy rides the ion bolts');
 const gunLed=JSON.parse(go("shoot({gun:2,ion:1})"));
 assert.deepEqual(gunLed.calls,[true,false,false],'gun-led: the ion bolt from an ion cell (before: from a gun cell, on the long band)');near(gunLed.bolts[0].reach,30000,'the ion bolt flies the ion mount\'s rule');near(gunLed.bolts[1].reach,42747.36,'gun bolt');
 const behind=JSON.parse(go("shoot({gun:1,ion:0},[0,0,-150])"));near(behind.bolts[0].reach,42747.36+150,'a muzzle 150 m behind the centre adds 150 m');
 // 2026-12-25 (user「狙い定めるシルエットから1番大きい位置を狙う」): laid on a place farther off than the ship's middle the bolt flies that much farther; on a nearer one no less and no more.
 go("t.aimAt=[0,0,41600]");near(JSON.parse(go("shoot({gun:1,ion:0})")).bolts[0].reach,42747.36+600,'600 m beyond the middle');go("t.aimAt=[0,0,40400]");near(JSON.parse(go("shoot({gun:1,ion:0})")).bolts[0].reach,42747.36,'600 m before it');
});
