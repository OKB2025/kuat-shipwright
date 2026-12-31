// 2026-12-30 (user「デススターのレーザーは出力によりこのように着弾が変わるように」「こんな感じの破壊」, docs/superlaser-impact-2026-12-30.md) The output of a superlaser is chosen on a trial; what it does to the planet goes by the energy of the shot.
'use strict';
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict'),{test}=require('node:test');
const root=path.resolve(process.env.KS_TEST_ROOT||path.join(__dirname,'..')),app=fs.readFileSync(path.join(root,'js/app.js'),'utf8'),gfx=fs.readFileSync(path.join(root,'js/gfx.js'),'utf8'),runtime=vm.createContext({console});
for(const f of ['data/reference.js','data/imperial2.js','data/fleet.js','js/core.js'])vm.runInContext(fs.readFileSync(path.join(root,f),'utf8'),runtime,{filename:f});
const C=vm.runInContext('Core',runtime),section=(a,b)=>{const i=app.indexOf(a),j=app.indexOf(b,i+a.length);assert.ok(i>=0&&j>i,a);return app.slice(i,j);};
function flight(){
 const run=s=>vm.runInContext(s,cx),cx=vm.createContext({C,console,performance:{now:()=>0},setTimeout:()=>0});
 run(`const identity=[1,0,0,0,1,0,0,0,1],notices=[],trial={},view=null,window=globalThis;
 const tv={add:(a,b,k=1)=>a.map((v,i)=>v+b[i]*k),sub:C.sub,scale:C.mul,dot:C.dot,len:C.len,norm:C.norm,cross:C.cross};
 const trialApply=(M,v)=>[M[0]*v[0]+M[3]*v[1]+M[6]*v[2],M[1]*v[0]+M[4]*v[1]+M[7]*v[2],M[2]*v[0]+M[5]*v[1]+M[8]*v[2]],trialApplyT=(M,v)=>[M[0]*v[0]+M[1]*v[1]+M[2]*v[2],M[3]*v[0]+M[4]*v[1]+M[5]*v[2],M[6]*v[0]+M[7]*v[1]+M[8]*v[2]],trialCol=(M,i)=>M.slice(i*3,i*3+3);
 const toast=s=>notices.push(s),sndUI=()=>{},sndAt=()=>{},sndPick=()=>'',trialExplosion=()=>{},sourceText=n=>n.textContent,esc=String,shipTag=String;
 const TRIAL_PD={radius:{craft:10}},SPACE_RULES={step:.25},trialSystemsUnit=()=>trial.systemsUnit,trialFoilUnit=null;const PLANET=6.4e6,SYS={key:'here',name:'試験の星',planet:{radius:PLANET}};
 const trialSys=()=>SYS,spaceWorld=u=>u.pos,spaceRotU=()=>identity,document={getElementById:()=>null};
 const trialPlanetReach=()=>5.5e7,trialSurfaceHit=(o,a,far)=>{const b=C.dot(o,a),q=b*b-C.dot(o,o)+PLANET*PLANET;if(q<0)return null;const t=-b-Math.sqrt(q);return t>0&&t<=far?t:null;};`);
 for(const line of app.split('\n'))if(line.startsWith('const superweaponEnergyTT='))run(line);
 run(section('const trialSwKinds=','function spaceSurfaceTurretPose('));
 run(`function board(model=1){const E=C.SW_COMBAT.slaser.E,p={name:'station',hp:1e9,len:160000,width:160000,height:160000,D:0,shieldBuffer:0,wCap:0,crewNeed:0,crewMax:0,maxSpeed:0,accel:0,turnRate:0,gunArcs:Array(6).fill(0),ionArcs:Array(6).fill(0),
   sw:[{id:10,k:'slaser',aim:'bow',mz:[0,0,0],Emax:E,E,d:54720,chargeT:86400,chargeW:C.TT*1e6,efficiency:.8,r:1,rk:'gen',mod:1,mode:'beam'}],modules:[{k:'reactor',part:1,port:'p1',size:100,share:1,domain:'main'},{k:'superweapon',part:10,port:'p10',size:1,share:1,domain:'main',powerConnected:true}],energyModel:{version:model,eta:.75},grid:{P:C.TT*1e9}};
  const u=C.fleetUnit('me','fixture',p);u.manual=true;u.pos=[-2e7,0,0];u.yaw=0;u.team=0;u.sw=[{c:1,st:'ready',t:0,mode:'beam',fireNow:false}];delete u.weaponLedger;
  Object.assign(trial,{on:true,p:u.p,battle:null,systemsUnit:u,swSolo:u,swSelect:'all',swPower:null,P:[-2e7,0,0],R:identity.slice(),targets:[],drones:[],asset:{geometry:{targetRadius:10}},fx:[],swfx:[],gun:{},strikes:null,planetGone:null,planetBlast:null});notices.length=0;return u;}
  const fly=s=>{for(let t=0;t<s;t+=.1)trialSwSoloStep(.1);};`);
 return run;
}
test('the full shot breaks the planet, a smaller one strikes it once and leaves it whole',()=>{
 const run=flight();run('board();trialSwFire();fly(6.5)');assert.equal(run('trial.planetGone'),'here');assert.equal(run('trial.strikes'),null);
 run('board();trial.swPower=2/53;trialSwFire();fly(6.5)');assert.equal(run('trial.planetGone'),null);assert.equal(run('trial.strikes.length'),1);assert.ok(Math.abs(run('trial.strikes[0].zt')-2)<.01);assert.ok(run('trial.strikes[0].n[0]')<-.999999,'where the beam came in');
 assert.match(run('notices.join()'),/着弾（2 ZT）/);
});
test('what a smaller shot did not use stays, and is enough for the next one',()=>{
 const run=flight();for(const model of [0,1]){run(`board(${model});trial.swPower=15/53;trialSwFire();fly(6.5+C.SW_COMBAT.slaser.over.T+1)`);const c=run('trial.swSolo.sw[0].c'),st=run('trial.swSolo.sw[0].st');assert.equal(st,'charge');assert.ok(Math.abs(c-(1-15/53))<.01,'left '+c);
  assert.equal(run('trial.swPower=1,trialSwCan(trial.p.sw[0],trial.swSolo.sw[0])'),false,'the full shot has to wait');assert.equal(run('trial.swPower=30/53,trialSwCan(trial.p.sw[0],trial.swSolo.sw[0])'),true);
  run('trialSwPowerNext()');assert.equal(run('trial.swPower'),2/53,'no output is offered that the charge does not reach');run('trialSwFire();fly(6.5)');assert.equal(run('trial.strikes.length'),2);}
});
test('with targets about, a beam that meets no ship reaches the planet too; where a battle is fought it does not',()=>{
 const run=flight();run(`const shot=(plan,tt)=>{const u=board();trial.battle={E:identity,O:[0,0,0],me:u,plan,b:{units:[u]}};Object.assign(u.sw[0],{beamEnergyTT:tt});for(let i=0;i<26;i++)swShotFx({from:'me',i:0,k:'slaser',mode:'beam',to:[],free:true,axis:[1,0,0],distance:2e6,dur:.25,started:!i},new Map([['me',u]]));}`);
 run('shot({targets:true},5e9)');assert.equal(run('trial.strikes?.length'),1);assert.equal(run('trial.planetGone'),null);run('shot({targets:true},5.3e10)');assert.equal(run('trial.planetGone'),'here');run('shot({},5.3e10)');assert.equal(run('trial.planetGone'),null);assert.equal(run('trial.strikes'),null);
});
test('a ship in a battle fires the chosen share, and its ship shot where none is chosen',()=>{
 const run=flight();run(`const fire=(o)=>{const u=board();const n=C.superweaponCommand(u,'all',{free:true,...o});let e=0;for(let i=0;i<40;i++)for(const s of C.superweaponStep(u,.25,{foes:[],all:[u],time:i*.25,damage:1,sys:C.fleetSystems(u)}))e+=s.energyTT||0;return [n.queued,e];}`);
 const [q,e]=run('fire({})'),[p,f]=run('fire({share:15/53})');assert.equal(q,1);assert.equal(p,1);assert.ok(e/2e9>.95&&e/2e9<=1.0001,'2 ZT: '+e);assert.ok(f/1.5e10>.95&&f/1.5e10<=1.0001,'15 ZT: '+f);
});
test('a beam stays one beam between its reports, and its line reaches the planet',()=>{
 const run=flight();run(`{const u=board();trial.battle={E:identity,O:[0,0,0],me:u,plan:{targets:true},b:{units:[u]}};u.sw[0].beamEnergyTT=5e9;for(let i=0;i<4;i++){swShotFx({from:'me',i:0,k:'slaser',mode:'beam',to:[],free:true,axis:[1,0,0],distance:2e6,dur:.5,started:!i},new Map([['me',u]]));for(let k=0;k<10;k++)swFxPoints(.05);}}`);
 assert.equal(run('trial.swfx.length'),1);assert.ok(run('trial.swfx[0].age')>1.9);run("trial.battle.b.units[0].sw[0].st='beam';for(let k=0;k<30;k++)swFxPoints(.05)");assert.ok(run('trial.swfx[0]?.age')>3.3,'late reports do not end it');/* its picture ends by its own clock, half a second after it has reached the ground */assert.equal(run('trialSwBeamLines().pos.length'),0,'nothing is left of it on the screen');run('trial.swfx[0].age=1.4');const L=run('[...trialSwBeamLines().pos]').slice(-6);assert.ok(Math.hypot(L[3]-L[0],L[4]-L[1],L[5]-L[2])>1e7,'the line: '+L);
 run("trial.battle.b.units[0].sw[0].st='cool';for(let k=0;k<4;k++)swFxPoints(.05)");assert.equal(run('trial.swfx.length'),0,'it ends with the shot');
 run("trial.swSolo.sw[0].st='beam';trial.swfx=[{solo:true,i:0,k:'slaser',mode:'beam',life:.1,max:.1,age:0,distance:1e6}];for(let k=0;k<6;k++)swFxPoints(.05)");assert.equal(run('trial.swfx.length'),0,'a shot from before the battle does not stay');
});
test('its size goes by the cube root of the energy, and is as many metres on any world',()=>{
 const m=gfx.match(/const strikeSize = (.*?), STRIKE_LONG/);assert.ok(m);const size=vm.runInNewContext('('+m[1]+')');assert.ok(Math.abs(size(16,6.4e6)/size(2,6.4e6)-2)<1e-9);assert.ok(Math.abs(size(2,3.2e6)/size(2,6.4e6)-2)<1e-9);
});
test('the chosen output is for one flight, and the heat of a shot goes by what it fired',()=>{
 assert.ok(/swSelect='all';trial\.swPower=null/.test(app)&&/swSelect:'all',swPower:null/.test(app));
 const core=fs.readFileSync(path.join(root,'js/core.js'),'utf8');assert.ok(/heatSwShot\(u,w,shotTT\)/.test(core)&&/swOverload\(u,w,keep\?x\.beamEnergyTT:0\)/.test(core));
});
test('the pieces and the dust fly the same paths, and nothing of it stays up',()=>{
 const js=t=>t.replace(/\b(sqrt|max|min)\(/g,'Math.$1('),GR=+gfx.match(/#define GR ([\d.]+)/)[1],fall=gfx.match(/vec3 vel\(vec3 q\)\{float t=tt\(\);return \(q\+vec3\(0\.0,(.+?),0\.0\)\)\/\(t\*VU\);\}/)[1],up=gfx.match(/vec3 path\(vec3 v,float t\)\{float V=v\.y\*t,D=(.+?),b=(.+?),y=(.+?);return/);
 const vy=new Function('q','t','GR','return (q.y+'+js(fall)+')/t'),y=new Function('v','t','GR','const V=v.y*t,D='+js(up[1])+',b='+js(up[2])+';return '+js(up[3]));
 for(const v of [.03,.08,.15])for(const t of [2,10,25]){const h=y({y:v},t,GR);if(h>0)assert.ok(Math.abs(vy({y:h},t,GR)-v)<1e-6,v+' '+t+' '+h);}
 assert.equal(y({y:.05},2*.05/GR+.1,GR)<=1e-9,true,'a slow piece is down again');const down=v=>{let t=1;while(y({y:v},t,GR)>1e-9&&t<200)t+=.5;return t;};assert.ok(down(.08)<45&&down(.15)<90,'the main part too, before it has faded: '+down(.08)+' '+down(.15));
 assert.match(gfx,/1\.0-smoothstep\(70\.0,102\.0,uT\)/);
});
