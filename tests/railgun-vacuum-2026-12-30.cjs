'use strict';
/* 2026-12-30 (user「レールガンの排熱は空気中に熱が伝播して冷やせるから成り立つものとして、宇宙空間ではほぼ1回撃つと使用不能になるくらいの代物でいい」; docs/railgun-vacuum-2026-12-30.md): the barrel of a shell gun gives its heat to the air around it; in space one shot puts it out of use for the battle (「戦闘中は戻さない」). */
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),{smallWalker,settled}=require('./helpers/small-walker.cjs'),trialOf=require('./helpers/walker-trial.cjs');
const root=path.resolve(process.env.KS_TEST_ROOT||path.join(__dirname,'..'));
const {C,R,data}=require(path.join(root,'scripts/update-ship-examples.cjs')).loadRuntime(root),plain=v=>JSON.parse(JSON.stringify(v)),rel=(a,b,e=1e-9)=>assert.ok(Math.abs(a-b)<=e*Math.max(1e-30,Math.abs(b)),`${a} != ${b}`);
const gun=(boreM,barrelM,fire)=>C.fitSpec({k:'claser',a:2,boreM,barrelM,fire}),fighter=()=>{const d=C.buildDesign('x_wing_remodel'),g=d.fits.filter(f=>f.k==='claser');g[0].fire=C.normalizeFire('claser',{...(g[0].fire||{}),mode:'rail'});const S=C.computeStats(d);return {g,S,p:C.fleetProfile(S,d.name,d)};};
// Shots in T seconds of a gun that always has something to fire at, in air of the given share of sea level's density.
const shots=(cool,everyS,share,T)=>{const u={gunAir:share},m={id:1,cool},dt=.1;let q=0,charge=0,n=0;for(let t=0;t<T;t+=dt){const hot=C.gunHot(u,m),s=hot?0:C.gunChargeShare(cool,q);q=C.gunBarrelStep(cool,q,s,dt);charge+=s*dt;C.gunShotHeat(u,m,0,dt);if(!hot&&charge>=everyS-1e-9){charge=0;n++;C.gunShotHeat(u,m,1);}}return n;};

test('in air of the ground\'s density nothing changes; the thinner the air, the fewer the shots; in space one, for every shell gun of whatever design',()=>{
 for(const [bore,barrel,mode]of [[.05,1,'rail'],[.28,8,'rail'],[.75,14.5,'rail'],[.3,6.6,'howitzer'],[1.2,40,'howitzer']]){const q=gun(bore,barrel,{mode}).gunRule.rail,at=[1,.9,.5,.2,.05,0].map(a=>shots(q.cool,q.everyS,a,120));assert.equal(at[0],at[1]);for(let i=1;i<at.length;i++)assert.ok(at[i]<=at[i-1],at.join());assert.ok(at[0]>5&&at.at(-1)===1,`${bore} ${mode}: ${at}`);}
 assert.equal(C.railAir({}),0,'nothing said: space');assert.equal(C.railAir({gunAir:1}),1);assert.ok(C.railAir({inAir:{share:C.airShare({radius:6e6},9000)}})<.6);assert.equal(C.railAir({inAir:{share:1}}),1);
});

test('in a battle a barrel that has fired in space does not come back; after it, it does in about half an hour, a wider one later; air brings it back at once (user「戦闘中は戻さない」)',()=>{
 const m={id:1,cool:gun(.3,8,{mode:'rail'}).gunRule.rail.cool},made=()=>{const u={p:{shellGuns:[m]}};C.gunShotHeat(u,m,1);return u;};
 const u=made();for(let t=0;t<3*3600;t+=10)C.gunsCoolStep(u,10,t);assert.ok(C.gunHot(u,m));assert.equal(C.gunHotWait(u,m),Infinity);
 rel(C.railBackS(m.cool),1800,.05);C.gunsCoolStep(u,10,3*3600,true);rel(C.gunHotWait(u,m),1800,.05);for(let t=1;t<170;t++)C.gunsCoolStep(u,10,3*3600+t*10,true);assert.ok(C.gunHot(u,m));for(let t=170;t<190;t++)C.gunsCoolStep(u,10,3*3600+t*10,true);assert.ok(!C.gunHot(u,m));
 const wide=gun(.75,14.5,{mode:'rail'}).gunRule.rail.cool;assert.ok(C.railBackS(wide)>2*1800);const v=made();v.gunAir=1;let t=0;while(C.gunHot(v,m)&&t<9999){C.gunsCoolStep(v,1);t++;}assert.ok(t<120,t);
 // The time between two battles counts: the clock has gone on while no step was made.
 const w=made();C.gunsCoolStep(w,.25,100);assert.ok(C.gunHot(w,m));C.gunsCoolStep(w,.25,100+3600);assert.ok(!C.gunHot(w,m));
});

test('a ship\'s mount fires once and then neither draws power nor counts as ready; in air it goes on',()=>{
 const run=air=>{const m={id:9,module:0,gun:1/6,ion:0,volleyTT:1,boltTT:1,capacity:1,cycle:6,power:C.TT*1.5/6,inputK:1.5,heatFrac:1/3,cool:[.7,18],shells:40},p={len:20,modules:[{k:'weapon',hp:1}],surface:{mounts:[m],patches:[]},grid:{P:C.TT*100,domains:[{id:'main',P:C.TT*100}]}},u={id:'u',p,mods:[1],pos:[0,0,0],yaw:0,velocity:[0,0,0],surfaceBanks:{9:0},heat:null,...(air?{gunAir:1}:{})};
  let n=0,late=0;for(let t=0;t<200;t+=.1){C.surfaceManualCharge(u,C.TT*50,.1);if(t>60)late+=u.surfaceLastFire?.acceptedInputTT||0;if(u.surfaceBanks[9]>=1-1e-9&&!C.gunHot(u,m)){u.surfaceBanks[9]=0;C.gunShotHeat(u,m,1);n++;}}return {n,late,u};};
 const s=run(false),a=run(true);assert.equal(s.n,1);assert.ok(a.n>10,a.n);assert.ok(s.late<1.6&&a.late>10,`${s.late} ${a.late}`);
});

test('the computer does not throw its one shot away: not at craft, not where it would likely miss; in air, and by a player\'s hand, as before',()=>{
 assert.ok(!C.railWorth(0,true,1)&&!C.railWorth(0,false,.4)&&C.railWorth(0,false,.6)&&C.railWorth(1,true,.01)&&C.railWorth(.5,false,.3));
 const {p}=fighter(),fired=(craft,hit,o={})=>{const u={p:plain(p),...o};C.shellFeed(u,1e-3,.25,craft,hit);return u.shellFire?.perS>0;};assert.equal(fired(true,1),false);assert.equal(fired(false,.1),false);assert.equal(fired(false,.9),true);assert.equal(fired(true,1,{gunAir:1}),true);assert.equal(fired(true,1,{manual:true}),true);
});

test('a squadron\'s strafing run in space is one shot of each such gun; in a dogfight it uses the others',()=>{
 const {g,S,p}=fighter(),c=R.registerDesignCraft({name:'rail-vacuum-wing',dims:S.dims,craft:{role:'fighter',speed:1000,speedMode:'ship',aa:1,gun:1000,strike:1000,armor:1,crew:0,mass:S.mass,powerProfile:p,fireArcs:g.map(f=>({k:f.k,cycle:C.fitSpec(f).cycle,fixed:true,dir:[1,0,0],up:[0,1,0],pos:[0,0,0],gun:1,aa:1,fire:f.fire,boreM:f.boreM,barrelM:f.barrelM}))}});
 const s={id:'w',craft:c,side:0,pos:[0,0,0],h:[1,0,0],vel:[0,0,0],laserGas:100,weaponDemand:true};R.squadPropulsion(s,0,0);R.squadPropulsion(s,0,.25);
 const q=R.squadWeaponEnergy(s,[1000,0,0],20).shells;rel(q.shots,1);rel(q.back,C.railBackS(C.fitSpec(g[0]).gunRule.rail.cool));assert.ok(q.back>300);const all=R.squadWeaponEnergy(s,[1000,0,0],20).gunShots;s.railB=q.back;s.railS=q.back-1/* they have fired */;const rest=R.squadWeaponEnergy(s,[1000,0,0],20);assert.ok(!(rest.shells?.shots>0));rel(all-rest.gunShots,1,1e-6);
});

const world=(ship,veh)=>{const d=plain(data.designs[ship]),e=plain(data.designs.imperial);d.key='A';e.key='B';const w=R.createWorld({mode:'test',region:'kuat',seed:13,sensors:false,designs:[d,e],sides:[{faction:'empire',ai:false},{faction:'rebel',ai:false}],fleets:[[{design:'A',air:[],ground:R.canonGround(Object.entries(veh).map(([type,count])=>({kind:'vehicle',type,count})),'empire')}],[{design:'B',air:[]}]]}),u=[...w.units.values()].find(u=>u.side===0),t=[...w.units.values()].find(u=>u.side===1);w.groups.get(t.group).sys=u.sys;t.sys=u.sys;t.pos=C.add(u.pos,[400000,0,0]);R.orderGroup(w,u.group,{type:'hold'});R.orderGroup(w,t.group,{type:'hold',fire:false});return {w,u,t};};
test('a vehicle in a hatch has one shot in space for the battle, and putting it away and out again does not give it another',()=>{
 const k='dv_broadsword_mavr_rail',{w,u,t}=world('procursator',{[k]:4}),run=(s,f)=>{for(let i=0;i<s*4;i++){f?.();R.tick(w,.25);}},op=R.hatchOpenings(u,k).find(h=>h.room>0);assert.equal(R.orderHatch(w,u.id,op.m,k,1).ok,true);run(60);
 const dir=C.hatchBay(R.builtMouths(u)[op.m]).n,near=()=>{t.pos=C.add(u.pos,R.shipToWorld(u,C.mul(dir,3000)));t.velocity=[0,0,0];t.hp=t.hpMax||t.hp;},used=()=>Object.values(u.hatchGuns?.[0]?.used||{}).reduce((a,b)=>a+b,0);
 run(120,near);const one=used();assert.ok(one>.9&&one<=1.01,one);assert.equal(R.hatchInfo(w,u)[0].hot,Infinity);assert.ok(w.battles.has(u.sys));
 assert.equal(R.orderHatch(w,u.id,op.m,k,0).ok,true);run(90,near);assert.ok(!u.hatchGuns);assert.equal(R.orderHatch(w,u.id,op.m,k,1).ok,true);run(150,near);assert.ok(u.hatchGuns[0].n===1);assert.ok(used()<.05,used());
});

test('in the trial the gun fires once in space, says why it is silent, and goes on firing in air',async()=>{
 const shoot=async air=>{const flight=trialOf(root),K=flight.C,w=smallWalker(K);for(const id of w.low)w.s.fits.find(f=>f.id===id).fire={mode:'rail',everyS:3,shell:'proton',together:true,rounds:60};settled(K,w.s);const t=await flight.start(w.s,{propulsion:{massKg:9e4}});flight.look([1,0,0]);if(air!=null)for(const u of [t.systemsUnit])Object.defineProperty(u,'gunAir',{get:()=>air,set(){},configurable:false,enumerable:true});
  flight.step(3);const g=t.turrets.find(q=>q.id===w.low[0]);for(const q of t.turrets)q.reload=0;const at=[];let last=g.shotAt;t.fire=true;flight.step(40,{dt:1/60,each:()=>{if(g.shotAt!=null&&g.shotAt!==last){last=g.shotAt;at.push(last);}}});const why=flight.call('trialWhyNot');flight.stop();return {n:at.length,why:why?.text};};
 const space=await shoot(0),air=await shoot(null);assert.equal(space.n,1);assert.match(space.why||'',/^砲身が熱く撃てません：/);assert.ok(air.n>6);assert.doesNotMatch(air.why||'',/砲身/);
});

test('the design screen says it, in Japanese and in English',()=>{
 const app=fs.readFileSync(path.join(root,'js/app.js'),'utf8'),y=vm.createContext({console,navigator:{language:'en-US'}});for(const f of ['js/lang-en.js','js/i18n.js'])vm.runInContext(fs.readFileSync(path.join(root,f),'utf8'),y,{filename:f});
 const line=vm.runInNewContext(app.slice(app.indexOf('const coolTimeText='),app.indexOf('\n',app.indexOf('const coolTimeText=')))+';coolTimeText');assert.equal(line(1800),'約 30 分');assert.equal(line(45),'約 45 秒');
 for(const s of ['宇宙で撃つと',`1発で砲身が熱くなり、その戦闘ではもう撃てない（終わってから${line(1800)}で戻る）`,'宇宙では1回の戦闘に1発',`砲身が熱く撃てません：冷えるまで ${line(45)}`,'砲身が熱く撃てません：この戦闘ではもう使えません','戦闘が終わるまで','砲身が冷えるのを待っています','砲身過熱']){assert.ok(app.includes(s.split(/約|冷えるまで|この戦闘では/)[0].replace(/ $/,''))||fs.readFileSync(path.join(root,'js/core.js'),'utf8').includes(s),s);assert.doesNotMatch(y.KSI18n.t(s),/[぀-ヿ㐀-鿿]/,s);}
});
