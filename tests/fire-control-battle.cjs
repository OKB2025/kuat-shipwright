// 2026-12-04 G-5 (user「古い判定、誤った判定を全て作り直して」「シールドに限らず全て」): what a ship in battle can direct is read from what still stands.
/* 2026-12-25 rewritten (user「主砲管制枠の機能を無くす。今実装されてる「兵装を選べる」機能により同じTTごとに選んで射撃をする(それ以外は自動射撃)」, docs/main-gun-choice-2026-12-25.md): the count of directed
   turrets (the bridge 1, the fire-control rooms, the outside domes and the fire director; the ISD 19, counted again as each was lost) is retired, and the tests of the count with it. They read
   examples removed on 2026-12-05 and had failed since. What stays: a ship whose bridges are all lost lays its guns by eye, out to its sight of 1 km (user 2026-11-19「艦橋で停止するのは統制射撃と判断能力」),
   and so does the ship a player flies. Read from the bundled Imperial I, the Munificent and the Dreadnaught as they are saved. */
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),zlib=require('node:zlib'),assert=require('node:assert/strict'),{test}=require('node:test');
const root=path.resolve(process.env.KS_TEST_ROOT||path.join(__dirname,'..')),cx=vm.createContext({console:{log(){},warn(){},error(){}}});
for(const f of ['data/reference.js','data/imperial2.js','data/fleet.js','js/core.js'])vm.runInContext(fs.readFileSync(path.join(root,f),'utf8'),cx,{filename:f});
const C=vm.runInContext('Core',cx),copy=x=>JSON.parse(JSON.stringify(x)),READ={};
const profile=key=>copy(READ[key]||(READ[key]=JSON.parse(zlib.gunzipSync(fs.readFileSync(path.join(root,'data/examples',key,'prepared.json.gz')))).profile));
const unit=(key,id='a',team=0)=>{const u=C.fleetUnit(id,key,profile(key),team);u.pos=[0,0,0];u.yaw=0;return u;};
const bridges=p=>p.modules.flatMap((m,i)=>m.k==='bridge'?[i]:[]),guns=u=>u.p.surface.mounts.filter(m=>m.controlled!=null);
const lock=(u,id)=>{u.gunLock={target:id,since:0,at:C.GUN_LOCK.acquireS};};

test('every gun of a ship is directed, whatever rooms, domes and devices it has lost; only the point defence carries no mark',()=>{
 for(const key of ['imperial','munificent','dreadnaught']){const u=unit(key),all=guns(u);assert.ok(all.length>=19,key+' '+all.length);assert.ok(all.every(m=>C.mountDirected(u,m)===true),key);
  u.p.modules.forEach((m,i)=>{if(m.k!=='bridge')u.mods[i]=0;});assert.ok(all.every(m=>C.mountDirected(u,m)===true),key+': all but the bridge lost');
  for(const m of u.p.surface.mounts)if(m.controlled==null)assert.equal(C.mountDirected(u,m),null);}
});
test('one bridge standing is enough; with none left every gun is laid by eye, out to 1 km, and a lock does not help',()=>{
 for(const key of ['imperial','dreadnaught']){const u=unit(key),B=bridges(u.p),t={id:'t',p:{len:300},shield:0,shieldMax:100},gun=guns(u).find(m=>m.gun>0&&!m.manualFire);assert.ok(B.length&&gun,key);
  if(B.length===1){u.p.modules=[...u.p.modules,{...u.p.modules[B[0]],name:'second bridge (test fixture)'}];u.mods=[...u.mods,1];B.push(u.p.modules.length-1);}
  lock(u,'t');assert.equal(C.mountFireGate(u,t,gun,9000),1,key+': locked, beyond its sight');u.mods[B[0]]=0;assert.equal(C.fireDirectionStands(u),true);assert.equal(C.mountFireGate(u,t,gun,9000),1,key+': another bridge stands');
  for(const i of B)u.mods[i]=0;assert.equal(C.fireDirectionStands(u),false);assert.ok(guns(u).every(m=>C.mountDirected(u,m)===false));
  assert.equal(C.mountFireGate(u,t,gun,1050),0,key+': no bridge left');assert.equal(C.mountFireGate(u,t,gun,990),1,key+': within 1 km');for(const i of B)u.mods[i]=1;assert.equal(C.mountFireGate(u,t,gun,9000),1,key+': restored');}
 assert.equal(C.fireDirectionStands({p:{modules:[{k:'hull'}]},mods:[1]}),true,'a design with no bridge of its own is run from the command built into it');
});
test('a ship without a tracking sensor fires its main guns past its sight, two seconds after it begins its lock',()=>{
 // Before: the Dreadnaughts, the Lucrehulk, the Munificent, the Recusant, the Providence and the Invisible Hand had no slot, held no lock and never fired beyond 1–2 km.
 for(const key of ['dreadnaught','munificent']){const a=unit(key),b=unit(key,'b',1);assert.equal(C.shipTrackSlots(a),0,key);b.pos=[8000,0,0];a.yaw=.35;b.yaw=Math.PI/2;
  for(const u of [a,b])u.order={...u.order,type:'hold',power:'balanced'};b.order.fire=false;const w=C.fleetBattle([a,b],true);w.seed=7;let at=null,spent=0;for(let i=0;i<20;i++){C.fleetTick(w,.5);const v=a.surfaceLastFire?.spent||0;if(v>1){at??=w.time;spent+=v;}}
  assert.ok(at>=C.GUN_LOCK.acquireS&&at<=C.GUN_LOCK.acquireS+1.01,`${key}: the first volley at ${at} s`);assert.ok(spent>20,`${key}: ${spent} TT in 10 s`)/* measured: the Munificent 27.8 TT from its 200 GT guns (its bow gun is still charging) */;}
});

// Physics review round 3: the trial's flown ship marked its guns once, when boarded, so a ship that lost its bridge fired past eye range.
// trialFireControlRefresh (js/app.js) marks them again whenever that changes. Run here on the source itself, with the Imperial I as the flown ship.
test('the trial\'s flown ship marks its guns again as its bridges go: past its sight only while one stands',()=>{
 const app=fs.readFileSync(path.join(root,'js/app.js'),'utf8'),cut=name=>{const i=app.indexOf('function '+name+'(');assert.ok(i>=0,name);const j=app.indexOf('\nfunction ',i+1);return app.slice(i,j);};
 const u=unit('imperial'),p=u.p,X=vm.createContext({C,u,trial:null});vm.runInContext(cut('trialFireControlState')+'\n'+cut('trialFireControlRefresh')+'\nfunction trialSystemsUnit(){return u;}',X);
 const turrets=guns(u).map(m=>({id:m.id,k:'x',reach0:5000,reach:5000}));X.trial={p,craft:false,turrets};const run=()=>vm.runInContext('trialFireControlRefresh()',X);
 run();for(const t of turrets){assert.equal(t.reach,5000,'boarded whole: '+t.id);assert.equal(t.controlled,true);assert.equal(t.eyeM,undefined);}
 const B=bridges(p);for(const i of B)u.mods[i]=0;run();for(const t of turrets){assert.equal(t.reach,C.FIRE_CONTROL.visualMinM,'no bridge: every gun sees out to 1 km ('+t.id+')');assert.equal(t.eyeM,C.FIRE_CONTROL.visualMinM);assert.equal(t.controlled,false);}
 for(const i of B)u.mods[i]=1;run();for(const t of turrets){assert.equal(t.reach,5000,'restored: '+t.id);assert.equal(t.eyeM,undefined);}
 assert.ok(/C\.syncPowerLossDisabled\(me\);trialFireControlRefresh\(\);/.test(app),'trialGunnery calls it each frame');
});
test('a profile made before, whose guns outside the count are marked false, directs them too; only its trench rows fire by eye',()=>{
 const u=unit('munificent'),all=guns(u);all.forEach((m,i)=>{m.controlled=i===0;});Object.assign(u.p,{fireControlTurrets:1,fireControlOrder:[[0,1]]});assert.ok(all.every(m=>C.mountDirected(u,m)===true));
 all[1].trenchAggregate=true;assert.equal(C.mountDirected(u,all[1]),false);
 const core=fs.readFileSync(path.join(root,'js/core.js'),'utf8'),app=fs.readFileSync(path.join(root,'js/app.js'),'utf8');
 assert.ok(/eye=mountDirected\(u,m\)===false/.test(core));assert.ok(/tier:mountDirected\(u,m\)===false\?1:0/.test(core));assert.ok(/eye=!!m&&C\.mountDirected\(u,m\)===false/.test(app),'the trial\'s turret state');
});
