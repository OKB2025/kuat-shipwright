'use strict';
// 2026-12-27 The look of a battle (docs/battle-look-2026-12-27.md): glow, sharp sun, streaks and the soot on living ships. What goes to the renderer and what it makes of it; the pictures themselves need a real WebGL.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),{test}=require('node:test');
const root=path.resolve(process.env.KS_TEST_ROOT||path.join(__dirname,'..')),gfx=fs.readFileSync(path.join(root,'js/gfx.js'),'utf8'),page=require('./helpers/trial-page.cjs')(root),run=s=>JSON.parse(page.run(`JSON.stringify((()=>{${s}})())`));
const near=(a,b,e=1e-6)=>a.forEach((v,i)=>assert.ok(Math.abs(v-b[i])<=e,`${a} vs ${b}`));
page.run(`globalThis.__store={};LS.get=k=>__store[k]??null;LS.set=(k,v)=>{__store[k]=v;};
 globalThis.__geo={center:[0,10,0]};view={fleetCache:new Map([['s',__geo]])};
 globalThis.__stage=()=>{Object.assign(trial,{t:0,R:[1,0,0,0,1,0,0,0,1],P:[0,0,0],V:[0,0,0],battle:{O:[0,0,0],E:[1,0,0,0,1,0,0,0,1],acc:0,lead:0},rts:{w:{time:100,acc:0}},camF:null,motion:null,spectate:true,specCam:'chase',cine:null,jump:null});return {key:'s',p:{len:1000},pos:[5000,0,0],yaw:0,velocity:[0,0,0]};};`);

test('the three switches are on until they are turned off, are kept, and an unknown one is not taken in',()=>{
 assert.deepEqual(run('return lookSettings()'),{bloom:true,sun:true,blur:true});
 assert.deepEqual(run("lookSet('blur',false);lookSet('other',true);return [lookSettings(),view.fx,__store]"),[{bloom:true,sun:true,blur:false},{bloom:true,sun:true,blur:false},{'yard.look':'{"bloom":true,"sun":true,"blur":false}'}]);
 assert.deepEqual(run("__store['yard.look']='{broken';const a=lookSettings();delete __store['yard.look'];return a"),{bloom:true,sun:true,blur:true});
 const html=page.run('soundSettingsHTML()');for(const k of ['bloom','sun','blur'])assert.ok(html.includes(`data-title-look="${k}" aria-pressed="true"`),k);
});

test('a hit leaves soot at its place on the model, and it goes with the ship',()=>{
 const r=run("const u=__stage();hullBurn(u,tv.add(spaceWorld(u),[100,20,0]),60);const a=hullBurns(u).map(b=>({...b}));u.pos=[9000,50,0];const c=hullBurns(u).map(b=>({...b}));return [a,c]");
 assert.equal(r[0].length,1);near(r[0][0].p,[100,30,0],1e-3);assert.equal(r[0][0].r,60*.62);assert.deepEqual(r[1],r[0]);
});
test('it cools on the clock of the battle, which runs while trial.t stands still',()=>{
 assert.deepEqual(run("const u=__stage();hullBurn(u,spaceWorld(u),60);const o=[];for(const s of [0,4.5,9,60]){trial.rts.w.time=100+s;o.push(hullBurns(u)[0].heat);}return o"),[1,.25,0,0]);
});
test('soot on a wreck cools as well, though its unit is gone',()=>{
 assert.deepEqual(run("const u=__stage();hullBurn(u,spaceWorld(u),60);trial.wrecks=[{key:'s',pos:[0,0,0],rot:null,c:[0,0,0],burns:hullBurns(u),char:.8,seam:[0,0,0,0]}];const o=[];for(const s of [0,4.5,60]){trial.rts.w.time=100+s;o.push(spaceWreckDraw()[0].burns[0].heat);}trial.wrecks=[];return o"),[1,.25,0]);
});
test('what a ship lost while nobody looked does not blow up when it is seen again',()=>{
 const r=run(`const u=__stage(),q=[];let now=0;const was=performance.now;performance.now=()=>now;Object.assign(u,{mods:[1,1],secOf:[0,0],secLost:[]});u.p.modules=[{k:'weapon'},{k:'weapon'}];trial.rts=null;trial.battle.b={units:[u]};trial.wounds=[];
  fxWounds(.25);now=250;u.mods[0]=0;fxWounds(.25);q.push(trial.wounds.length);trial.wounds=[];now=60000;u.mods[1]=0;u.secLost.push(0);fxWounds(.25);q.push(trial.wounds.length);performance.now=was;return q`);assert.deepEqual(r,[1,0]);
});
test('hits beside each other make one mark, wider and blacker; past eight the faintest gives way; a mark stays under its limits',()=>{
 const r=run(`const u=__stage(),at=(x,D,k)=>hullBurn(u,tv.add(spaceWorld(u),[x,0,0]),D,k);at(0,60);const one={...hullBurns(u)[0]};at(5,60);const two=hullBurns(u).map(b=>({...b}));for(let i=0;i<60;i++)at(0,900);const most=hullBurns(u).map(b=>({...b}));
  const v=__stage();for(let i=0;i<8;i++)hullBurn(v,tv.add(spaceWorld(v),[i*100-400,0,0]),i===3?10:40);const n8=hullBurns(v).length;hullBurn(v,tv.add(spaceWorld(v),[450,0,0]),50);const l=hullBurns(v);return {one,two,most,n8,n:l.length,min:Math.min(...l.map(b=>b.r))}`);
 assert.equal(r.two.length,1);assert.ok(r.two[0].r>r.one.r&&r.two[0].k>r.one.k);assert.equal(r.most.length,1);assert.ok(r.most[0].r<=1000*.085*1.25+1e-9&&r.most[0].k<=1);assert.deepEqual([r.n8,r.n],[8,8]);assert.ok(r.min>10*.62);
});
test('nothing is marked where nothing was struck: no size, a ship out of the picture, one without a model',()=>{
 assert.deepEqual(run("const u=__stage();hullBurn(u,[0,0,0],0);hullBurn({...u,absent:true},[0,0,0],60);const w={...u,key:'none'};hullBurn(w,[0,0,0],60);return [hullBurns(u),hullBurns(w)]"),[null,null]);
});

test('the streaks follow the unit the camera follows; none in the fleet view, in a scene or in a jump; paused, the last ones stay',()=>{
 const r=run(`__stage();const o=[trialMotion(1/60)];trial.camF=[1,0,0,0,1,0,0,0,1];trial.V=[10,0,0];voy.speed=4;o.push(trialMotion(1/60));trial.camF=[0,0,-1,0,1,0,1,0,0];o.push(trialMotion(1/60));o.push(trialMotion(0));
  for(const q of [{specCam:'fleet'},{cine:{}},{jump:{phase:'tunnel'}}]){const was={};for(const k in q)was[k]=trial[k];Object.assign(trial,q);o.push(trialMotion(1/60));Object.assign(trial,was);}trial.spectate=false;o.push(trialMotion(1/60));trial.rts=null;o.push(trialMotion(1/60));return o`);
 assert.equal(r[0],null);assert.deepEqual(r[1],{V:[10,0,0],F:[1,0,0,0,1,0,0,0,1],F0:null,dt:1/60,rate:4});assert.deepEqual(r[2].F0,r[1].F);assert.deepEqual(r[3],{...r[2],F0:null});assert.deepEqual(r.slice(4,7),[null,null,null]);assert.deepEqual([r[7].rate,r[8].rate],[1,1],'flown by hand, and in a trial');
});

// ---- the renderer's side ----
const cut=(a,b)=>{const i=gfx.indexOf(a),j=gfx.indexOf(b,i+a.length);assert.ok(i>=0&&j>i,a);return gfx.slice(i,j);};
test('a unit is looked at for streaks only when it moves against the followed one by half a pixel or the frame turns',()=>{
 const f=new Function(cut('function unitStreak(','\nRenderer.prototype.postDrop')+';return unitStreak;')(),X={V:[100,0,0],T:1/60,turn:0,near:5};
 assert.equal(f(X,{},20,500,900),null,'no speed known');assert.equal(f(X,{vel:[100,0,0]},20,500,900),null,'keeps pace');near(f(X,{vel:[0,0,0]},20,500,900),[-100/60,0,0]);assert.equal(f(X,{vel:[0,0,0]},20,50000,900),null,'far off');
 near(f({...X,turn:2},{vel:[100,0,0]},20,500,900),[0,0,0]);assert.equal(f(X,{vel:[0,0,0],stretch:9},20,500,900),null,'going into hyperspace');assert.equal(f(X,{vel:[NaN,0,0]},20,500,900),null);
});
test('the marks go to the shader in the model frame, eight at most',()=>{
 const f=new Function(cut('const BURN_AT =','// How far a unit goes against')+';return burnUniforms;')();assert.equal(f(null),null);assert.equal(f([]),null);
 const u=f(Array.from({length:10},(_,i)=>({p:[i,2,3],r:4+i,k:.5,heat:.25})));near([...u.at.slice(28)],[7,2,3,11]);near([...u.k.slice(0,2)],[.5,.25]);const one=f([{p:[1,1,1],r:2,k:1}]);near([...one.at.slice(0,8)],[1,1,1,2,0,0,0,0]);near([...one.k.slice(0,4)],[1,0,0,0]);
 // 2026-12-28 four figures a mark: soot, glow, how much of it is a hole, how it burns in there (docs/destruction-scenes-2026-12-25.md); a hull without a hole is drawn as before.
 assert.equal(one.open,false);const hole=f([{p:[1,1,1],r:2,k:1},{p:[5,1,1],r:4,k:.8,open:.4,fire:.6,n:[0,1,0]}]);assert.equal(hole.open,true);near([...hole.k.slice(4,8)],[.8,0,.4,.6]);near([...hole.d.slice(3,6)],[0,1,0]);
});
test('without the switches, in the design view and in a list, the picture goes straight to the canvas',()=>{
 const G=page.x.Gfx||page.run('Gfx'),calls=[],make=fx=>Object.assign(Object.create(G.Renderer.prototype),{fx,gl:{FRAMEBUFFER:1,bindFramebuffer:(...a)=>calls.push(a)},postProgram:()=>({}),postTargets:()=>({fb:'aside'}),post:null});
 for(const [fx,opt] of [[undefined,{fleet:[],mode:'trial'}],[{bloom:false,sun:true,blur:false},{fleet:[],mode:'trial',motion:{}}],[{bloom:false,sun:false,blur:true},{fleet:[],mode:'trial'}],[{bloom:true,blur:true},{mode:'normal'}],[{bloom:true,blur:true},{fleet:[],mode:'review'}]]){const r=make(fx);r.postBegin(opt);assert.equal(r._post,null);}
 assert.deepEqual(calls,[]);const r=make({bloom:true});r.postBegin({fleet:[],mode:'trial'});assert.equal(r._post.fb,'aside');assert.deepEqual(calls,[[1,'aside']]);
 const s=make({bloom:true});s.postTargets=()=>null;s.postBegin({fleet:[],mode:'trial'});assert.equal(s._post,null,'no room for it: as before');
});
