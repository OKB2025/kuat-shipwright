// 2026-12-23 #133 (user 2026-12-22「小型機扱いは無くす」,「何故小型機かどうかで判定する必要がある？」): how a launcher of the ship flown in the trial lets its
// rounds go is asked of the launcher, by its own station in the profile, not of the ship's class for all of them at once:
//  - a launch tube, a pylon, a bomb bay, or a missile launcher whose load the design names (docs/planned-load-2026-12-11.md「設計に積み荷を持たせる」):
//    round by round (Core.fleetAirRelease), on a design of any length. Until now a design of 60 m or more could not fire them in a battle at all;
//  - every other missile launcher: in the ship's salvo (Core.manualMissileFire);
//  - a launcher whose load is named is left out of the pilot's salvo, or it would fire twice at one order.
// Run: node --test tests/trial-launcher-stores-2026-12-23.cjs
'use strict';
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict'),{test}=require('node:test');
const root=path.resolve(process.env.KS_TEST_ROOT||path.join(__dirname,'..')),app=fs.readFileSync(path.join(root,'js/app.js'),'utf8');
const {C}=require(path.join(root,'scripts/update-ship-examples.cjs')).loadRuntime(root),plain=x=>JSON.parse(JSON.stringify(x));
const line=start=>{const l=app.split('\n').find(x=>x.startsWith(start));assert.ok(l,start);return l;};
const cut=name=>{const i=app.indexOf('function '+name+'(');assert.ok(i>=0,name);const j=app.indexOf('\nfunction ',i+1);return app.slice(i,j);};
const I=[1,0,0,0,1,0,0,0,1];
/* a hull with a reactor, a tank, an engine, a cockpit, a launch tube at the bow and two missile launchers on its back */
function design(L){const s=C.newShip({L,W:14,H:9,assembly:true},'Corvette');C.placePart(s,'struct',[L/2,4.5,0],[L*.8,6,10],{form:'box'},false);
 const put=(k,c,more={})=>{const id=s.nextId++;s.parts.push({id,k,c,...more});return id;},gen=put('gen',[L*.35,4.5,0],{d:4});put('fuel',[L*.55,4.5,0],{d:3});put('engine',[L*.12,4.5,0],{d:3,dir:[-1,0,0],reactor:gen,engineLength:6});C.placePart(s,'cockpit',[L*.8,7.6,0]);
 for(const [k,p,n] of [['ctorp',[L,4.5,0],[1,0,0]],['cmsl',[L*.33,60,0],[0,1,0]],['shipMsl',[L*.5,60,0],[0,1,0]]]){const h=C.rayEnv(s,p,C.mul(n,-1),{structOnly:true}),r=C.placeFit(s,k,h.p,h.n,0,false);assert.ok(r.fit,k);}
 return s;}
const idOf=(s,k)=>s.fits.find(f=>f.k===k).id,profile=s=>plain(C.fleetProfile(C.computeStats(s),s.name,s));
const listOf=s=>s.fits.map(f=>({id:f.id,kind:f.k==='ctorp'?'ptorp':f.k,ion:false,tt:1,range:10000,axis:[1,0,0],origin:[0,0,0],salvo:1,cycle:1,reload:0,queue:0,next:0,ammo:6,ammo0:6,cells:1}));
function trialOf(s,p,{battle=true}={}){
 const cx=vm.createContext({C,R:null,Math,console,trial:null,sndAt(){},toast(t){cx.told.push(t);},told:[],spaceSync(){},trialLauncherPowered:()=>true,spaceAmmo:()=>true,trialMissileCells:()=>[1],trialLauncherModule:()=>null,trialAimPart:()=>null,trialRot:v=>v});
 vm.runInContext([line('const tv='),line('const trialApply='),line('const TRIAL_MSL='),cut('trialBattleMissiles')/* up to the next function: TRIAL_STORES with it */,line('function trialStoreLauncher('),cut('trialMissiles')].join('\n')+'\nthis.f={trialMissiles,trialStoreLauncher};',cx);
 const me=C.fleetUnit('me','corvette',plain(p),0),t=C.fleetUnit('t','target',plain(p),1);me.pos=[0,0,0];t.pos=[3000,0,0];t.yaw=Math.PI;for(const u of [me,t])u.order={...u.order,type:'hold',fire:false};const b=C.fleetBattle([me,t],true);b.seed=3;C.fleetTick(b,.25,{collide:false});me.manual=true;/* the grid has run once, as the trial runs a hand-flown ship's: the launchers have their power */
 cx.trial={p,battle:battle?{b,me,O:[0,0,0],E:I}:null,launchers:listOf(s),missiles:[],fx:[],gun:{missiles:0},mslOrder:true,mslAim:'auto',R:I,P:[0,0,0],V:[0,0,0],asset:{geometry:{center:[0,0,0]}},aim:null};
 return {cx,b,me,t,fire(lock={alive:true,unit:battle?t:null,pos:[3000,0,0],vel:[0,0,0]},dt=.25){cx.trial.mslOrder=true;cx.f.trialMissiles(dt,lock);},store:k=>cx.f.trialStoreLauncher({id:idOf(s,k)})};}
const kinds=b=>Array.from(b.missiles||[],m=>m.kind).sort();

test('each launcher by its own station: tubes and named loads go round by round, a standard launcher in the salvo; a small craft\'s all go round by round',()=>{
 const s=design(90),p=profile(s);assert.equal(!!p.cls?.craft,false,'90 m is not a small craft');assert.equal(p.stations.length,3);let T=trialOf(s,p);
 assert.deepEqual(['ctorp','cmsl','shipMsl'].map(T.store),[true,false,false]);
 s.fits.find(f=>f.k==='cmsl').load={k:'cmsl',n:6};T=trialOf(s,profile(s));assert.deepEqual(['ctorp','cmsl','shipMsl'].map(T.store),[true,true,false],'its load is named');
 s.fits.find(f=>f.k==='cmsl').load={k:'no such round',n:6};T=trialOf(s,profile(s));assert.equal(T.store('cmsl'),false,'a name the launcher cannot take is no load');
 const small=design(50),q=profile(small);assert.equal(!!q.cls?.craft,true);assert.deepEqual(['ctorp','cmsl','shipMsl'].map(trialOf(small,q).store),[true,true,true]);
 assert.equal(trialOf(s,{...p,stations:[]}).store('ctorp'),false,'no stations (a design without stores): the salvo');
});

test('in a battle one order fires them all, each launcher once: the tube\'s torpedo, the named round and the standard launcher\'s missile',()=>{
 for(const named of [false,true]){const s=design(90);if(named)s.fits.find(f=>f.k==='cmsl').load={k:'cmsl',n:6};const T=trialOf(s,profile(s));T.fire();
  assert.deepEqual(kinds(T.b),['cmsl','ptorp','shipMsl'],`named ${named}: ${JSON.stringify(kinds(T.b))}`);assert.equal(T.cx.trial.missiles.length,0,'nothing in the trial\'s own flight');
  assert.ok(T.b.missiles.every(m=>m.from==='me'&&m.target==='t'&&m.n===1));assert.equal(T.cx.trial.gun.missiles,3);assert.deepEqual([...T.cx.told].filter(t=>/ありません|射程外/.test(t)),[]);}
});

test('the salvo leaves out what its caller skips, and only that; the fleet\'s own step fires every launcher as before',()=>{
 const s=design(90);s.fits.find(f=>f.k==='cmsl').load={k:'cmsl',n:6};const p=profile(s),shoot=skip=>{const {b,me,t}=trialOf(s,p);return Array.from(C.manualMissileFire(b,me,t,.25,skip?{skip}:{}).rounds,r=>r.kind).sort();};
 assert.deepEqual(shoot(null),['cmsl','shipMsl']);assert.deepEqual(shoot(m=>m.fit===idOf(s,'cmsl')),['shipMsl']);assert.deepEqual(shoot(()=>true),[]);
 assert.ok(C.computeStats(s).mslSalvo>0);const bare=design(90);assert.equal(C.computeStats(bare).mslSalvo,C.computeStats(s).mslSalvo,'a named load changes nothing of the ship\'s salvo');
});

test('on the drone range every launcher fires in the trial\'s own flight, on a design of any length',()=>{
 for(const L of [50,90]){const s=design(L),T=trialOf(s,profile(s),{battle:false});T.fire();assert.equal(T.cx.trial.missiles.length,3,L+' m');assert.equal((T.b.missiles||[]).length,0);}
});

test('the drawn launchers know their own station (js/gfx.js)',()=>{
 const gfx=fs.readFileSync(path.join(root,'js/gfx.js'),'utf8'),i=gfx.indexOf('function craftLaunchers(');assert.ok(i>0);assert.match(gfx.slice(i,i+4000),/ids\?\.includes\('f'\+f\.id\)/);
});
