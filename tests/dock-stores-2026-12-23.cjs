// 2026-12-23 #198 The rounds of launch tubes and pylons, which are no modules of the profile, are kept on the page (trial.launchers, spaceAmmo). The dock's resupply (Core.dockResupplyStep) knows
// only the modules, so a craft that had fired them stayed empty in every dock and aboard its ship until the trial began again; docs/ship-docking.md and
// docs/craft-as-ships.md promise that it is resupplied there. They fill now at the dock's rate, C.DOCK.refillS, and are full once no more than C.DOCK.full is lacking.
// Run: node --test tests/dock-stores-2026-12-23.cjs
'use strict';
const fs=require('node:fs'),path=require('node:path'),zlib=require('node:zlib'),vm=require('node:vm'),assert=require('node:assert/strict'),{test}=require('node:test');
const root=path.resolve(process.env.KS_TEST_ROOT||path.join(__dirname,'..')),app=fs.readFileSync(path.join(root,'js/app.js'),'utf8'),gfx=fs.readFileSync(path.join(root,'js/gfx.js'),'utf8');
const {C,data}=require(path.join(fs.realpathSync(root+'/scripts'),'update-ship-examples.cjs')).loadRuntime(root),plain=x=>JSON.parse(JSON.stringify(x));
const line=start=>{const l=app.split('\n').find(x=>x.startsWith(start));assert.ok(l,start);return l;};
const cut=(name,src=app,need=true)=>{const m=new RegExp('\\n(async )?function '+name+'\\(').exec(src);if(!m&&!need)return '';assert.ok(m,name);const s=src.slice(m.index+1),e=s.slice(1).search(/\n(async )?function /);return s.slice(0,e<0?undefined:e+1);};
const I=[1,0,0,0,1,0,0,0,1],STEP=1/30;
/* the bundled Y-wing: two tubes of two torpedoes and four pylons of one missile each, none of them a module */
const Y=C.deserialize(JSON.parse(zlib.gunzipSync(fs.readFileSync(path.join(root,'data/examples/btl_a4/design.json.gz'))))),P=plain(C.fleetProfile(C.computeStats(Y),Y.name,Y)),HOST=plain(data.designs.venator.p);
const G=vm.createContext({C,surfaceRenderFits:m=>m.fits||[]});vm.runInContext(cut('craftLaunchers',gfx)+'\nthis.f=craftLaunchers;',G);
function trial(extra=[]){const told=[],cx=vm.createContext({C,Math,console,trial:null,view:null,esc:x=>x,toast(t){told.push(t);},spaceLog(){},spaceSync(){},spaceOrders(){},spaceRefresh(){},trialHudUpdate(){},trialHudRemount(){},trialSpawnJumping:()=>false,trialWingCan:()=>true,trialLauncherPowered:()=>true,
  trialDust(){},trialFoilReset(){},trialCraftSystemsReset(){},spaceWorld:u=>u.pos,spaceVel:u=>u.velocity,spaceRotU:()=>I,trialSystemsUnit:()=>cx.trial.battle.me});
 vm.runInContext([line('const tv='),line('const trialApply='),line('const TRIAL_WING='),...['trialWingUnits','trialWingPlace','trialDeckTake','trialWingLaunch','trialFlyAdopt','trialWingStep','trialLauncherModule','trialMissileCells','spaceDockStep','spaceAmmo'].map(n=>cut(n)),cut('trialStoresRefill',app,false)].join('\n')+'\nthis.f={trialWingLaunch,trialFlyAdopt,trialWingStep,trialMissileCells,spaceDockStep,spaceAmmo};',cx);
 const p={...P,modules:[...P.modules,...extra]},host=C.fleetUnit('h','venator',plain(HOST),0),me=C.fleetUnit('w1','ywing',p,0);host.pos=[0,0,0];host.velocity=[0,0,0];me.velocity=[0,0,0];me.wing={home:'h',recall:false,aboard:null,clear:0};
 assert.ok(host.p.mouths.some(m=>{me.pos=C.dockLocalToWorld(host,m.in);return C.dockState(host,me)?.inside;}),'a berth in the carrier');
 cx.trial={on:true,p,wing:{busy:false,n:1,recall:false},fly:{home:'h',assets:new Map([['w1',{trial:{key:'t',p,geometry:{}},plain:'ywing'}]])},battle:{b:{units:[host,me],time:0},me,modIndex:new Map(p.modules.map((m,i)=>[m.fit,i]).filter(([f])=>f!=null)),O:[0,0,0],E:I,acc:0},
  launchers:G.f(Y).map(l=>({...l,reload:0,queue:0,next:0})),turrets:[],energy:{E:1,cap:1},thrustWant:0,V:[0,0,0],P:[0,0,0],R:I,throttle:0};
 const f=cx.f,rounds=()=>Array.from(cx.trial.launchers,l=>f.trialMissileCells(l).reduce((a,b)=>a+b,0));
 return {t:cx.trial,f,host,me,told,rounds,empty(){for(const l of cx.trial.launchers)while(f.spaceAmmo(l,true,1));},dock(secs){for(let n=Math.round(secs/STEP);n-->0;)f.spaceDockStep(STEP);}};}
const FULL=[2,2,1,1,1,1],NONE=FULL.map(()=>0);

test('in a dock the launch tubes and pylons take on their rounds at the rate of the dock, to the last one',()=>{
 const T=trial();assert.deepEqual(T.rounds(),FULL);T.empty();assert.deepEqual(T.rounds(),NONE);
 T.t.thrustWant=1;T.dock(600);assert.equal(T.me.trialDocked,undefined);assert.deepEqual(T.rounds(),NONE,'under way it is in no dock: nothing');
 T.t.thrustWant=0;T.dock(C.DOCK.refillS);assert.ok(T.me.trialDocked,'docked');const share=1-Math.exp(-1);
 for(const l of T.t.launchers)assert.ok(Math.abs(l.ammo-l.ammo0*share)<1e-9,`after one time constant ${l.ammo} of ${l.ammo0}`);assert.deepEqual(T.rounds(),[1,1,0,0,0,0],'whole rounds only');assert.equal(T.f.spaceAmmo(T.t.launchers[2],false,1),false);
 T.dock(-Math.log(C.DOCK.full)*C.DOCK.refillS-C.DOCK.refillS+1);assert.deepEqual(T.rounds(),FULL,'the last round as well');for(const l of T.t.launchers)assert.equal(l.ammo,l.ammo0);
 T.dock(60);for(const l of T.t.launchers)assert.equal(l.ammo,l.ammo0,'and no more than that');assert.equal(T.f.spaceAmmo(T.t.launchers[2],true,1),true,'the pylon fires again');
});

test('a launcher that is a module of the profile is the core\'s: its magazine is filled there, and only there',()=>{
 const T=trial([{k:'launcher',fit:'own',id:'fown',stock:6,x:0,y:0,z:0}]),i=T.me.p.modules.findIndex(m=>m.fit==='own');T.t.launchers=[{id:'own',kind:'cmsl',salvo:1,ammo:2,ammo0:6}];T.me.ammo[i]=2;const alone=C.fleetUnit('x','ywing',plain(T.me.p),0);alone.ammo[i]=2;
 T.dock(30);for(let n=Math.round(30/STEP);n-->0;)C.dockResupplyStep(alone,STEP);assert.ok(T.me.ammo[i]>2);assert.equal(T.me.ammo[i],alone.ammo[i]);assert.equal(T.t.launchers[0].ammo,2,'the page\'s own count is left alone');
});

test('a craft the player has flown gets them back aboard its ship too, and in a dock it went to by itself',async()=>{
 for(const how of ['aboard','docked']){const T=trial();T.empty();const F=T.t.fly.assets.get('w1');F.launchers=T.t.launchers;F.turrets=[];/* the player goes back to the ship (trialFly) */T.t.battle.me=T.host;T.t.p=T.host.p;T.t.launchers=[];
  const wait=secs=>{for(let n=Math.round(secs/STEP);n-->0;)T.f.trialWingStep(STEP);T.t.battle.b.time+=secs;};
  wait(600);assert.deepEqual(Array.from(F.launchers,l=>l.ammo),NONE,'out in space: nothing');
  if(how==='aboard'){T.me.wing.recall=true;T.me.docked={host:'h'};wait(1);assert.ok(T.me.wing.aboard!=null&&T.me.absent,'landed on a recall');wait(299);await T.f.trialWingLaunch();assert.equal(T.me.wing.aboard,null,'out again: '+T.told.at(-1));}
  else{T.me.docked={host:'h'};wait(300);assert.equal(T.me.wing.aboard,null);delete T.me.docked;}
  T.f.trialFlyAdopt(F.trial,T.me,F);assert.equal(T.t.battle.me,T.me);assert.deepEqual(T.rounds(),FULL,how);}
});
