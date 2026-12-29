'use strict';
/* 2026-12-28 (user「レールガンの熱と反応は強めにして」「熱で間隔が伸びるというより、冷却の電力に充電が奪われるという感じで」; docs/railgun-heat-recoil-2026-12-28.md): the cooler of a shell gun's barrel lives on the gun's own feed, so its charge comes late; the kick rocks what carries it. */
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),{smallWalker,settled}=require('./helpers/small-walker.cjs'),trialOf=require('./helpers/walker-trial.cjs');
const root=path.resolve(process.env.KS_TEST_ROOT||path.join(__dirname,'..')),x=vm.createContext({console,structuredClone,performance});
for(const f of ['data/reference.js','data/imperial2.js','data/fleet.js','js/core.js'])vm.runInContext(fs.readFileSync(path.join(root,f),'utf8'),x,{filename:f});
const {C,R,G}=vm.runInContext('({C:Core,R:Rts,G:Ground})',x),plain=v=>JSON.parse(JSON.stringify(v)),rel=(a,b,e=1e-9)=>assert.ok(Math.abs(a-b)<=e*Math.max(1e-30,Math.abs(b)),`${a} != ${b}`);
const gun=(boreM,barrelM,fire)=>C.fitSpec({k:'claser',a:2,boreM,barrelM,fire}),B=JSON.parse(fs.readFileSync(path.join(root,'data/examples/manifest.json'),'utf8')).ships;
const KEYS=['at_ap','at_te','broadsword_mavr_howitzer','broadsword_mavr_rail','hag','hag_m','scythe_havr_rail','spha_rail'],record=k=>JSON.parse(fs.readFileSync(path.join(root,'data/examples',k,'ground.json'),'utf8'));
// Shots of a gun that fires all it can: when each left.
const fire=(rail,T,dt=.05)=>{let q=0,left=0,t=0;const at=[];while(t<T){const s=C.gunChargeShare(rail.cool,q);q=C.gunBarrelStep(rail.cool,q,s,dt);if(left<=1e-9){at.push(t);left+=rail.everyS;}left-=dt*s;t+=dt;}return at;};

test('two fifths of a railcannon\'s power are heat, a slow howitzer\'s next to none; speed, range and power of the shot are what they were',()=>{
 const r=gun(.28,8,{mode:'rail'}),h=gun(.3,6.6,{mode:'howitzer'}),q=r.gunRule.rail;assert.ok(1-q.eff>.35&&1-q.eff<.45,1-q.eff);assert.ok(1-h.gunRule.rail.eff<.02);assert.equal(Math.round(q.mps),6173);rel(r.gunRule.heatFrac,1-q.eff);
 assert.ok(1-gun(.28,12.9,{mode:'rail'}).gunRule.rail.eff>1-q.eff,'faster, hotter');assert.ok(1-gun(.28,8,{mode:'rail',charge:.25}).gunRule.rail.eff<.5*(1-q.eff),'a smaller charge, cooler');
});

test('the cooler drinks from the gun\'s own feed: the first shots come at the pace set, later ones as fast as what is left can charge them',()=>{
 const q=gun(.28,8,{mode:'rail'}).gunRule.rail,at=fire(q,400),gap=at.slice(1).map((t,i)=>t-at[i]),share=C.gunSteadyShare(q.cool);assert.ok(gap[0]<1.25*q.everyS,gap[0]);for(let i=1;i<8;i++)assert.ok(gap[i]>=gap[i-1]-.11,gap.slice(0,8).join());rel(gap.at(-1),q.everyS/share,.02);assert.ok(share>.4&&share<.55,share);
 // Left alone it cools, and the next shots are quick again.
 let b=1;for(let i=0;i<120;i++)b=C.gunBarrelStep(q.cool,b,0,1);assert.ok(b<.01);assert.equal(C.gunChargeShare(q.cool,0),1);assert.equal(C.gunChargeShare(undefined,1),1);
 const h=gun(.3,6.6,{mode:'howitzer'}).gunRule.rail,l=fire(h,300);assert.ok((l.at(-1)-l[0])/(l.length-1)<1.06*h.everyS);
 // A wider barrel takes longer to heat, and to cool.
 assert.ok(gun(.75,14.5,{mode:'rail'}).gunRule.rail.cool[1]>2*q.cool[1]);
});

test('the kick is three times the shell\'s momentum, and it rocks what carries the gun',()=>{
 const q=gun(.28,8,{mode:'rail'}).gunRule.rail;rel(q.kgms,3*q.shell.kg*q.mps);assert.equal(C.rockAim(0),1);assert.ok(C.rockAim(C.RAIL_KICK.aimMps)===.5&&C.rockAim(.5)>C.rockAim(1));assert.ok(C.rockStep(1,C.RAIL_KICK.settleS)<.4&&C.rockStep(0,1)===0);assert.equal(C.rockPace(9,1),C.RAIL_KICK.least);assert.equal(C.rockPace(0,1),1);
});

test('the examples with such guns carry both in their ground records, and none is tipped over by its own gun',()=>{
 for(const k of KEYS){const g=record(k),w=g.guns.filter(q=>q.rounds>=0);assert.ok(w.length,k);for(const q of w){assert.equal(q.cool?.length,2,k);assert.ok(q.kick>0,k);
  // As if its rear edge, 35 % of its length behind its weight, caught fast: all of a level shot's push turns it about that edge, and has to lift its weight (at 45 % of its height) over it.
  const [L,,H]=g.dims,h=H/2+(q.at?.[0]?.[1]||0),om=3*q.kick*h/(L*L+H*H),e=om*om*(L*L+H*H)/6,tip=9.81*(Math.hypot(.35*L,.45*H)-.45*H);assert.ok(e<.5*tip,`${k}: ${e/tip}`);}}
 const push=k=>record(k).guns.find(q=>q.kick>0).kick;assert.ok(push('hag_m')>push('hag')&&push('hag')>push('broadsword_mavr_rail')&&push('broadsword_mavr_rail')>push('at_te'),'the lighter, the farther');
});

test('ground battle: a railcannon fires slower the longer it fires and rocks after each shot, which every gun of the vehicle feels; vehicles without one are untouched',()=>{
 const b=G.createBattle({seed:5,planet:{kind:2,name:'t'},sides:[{faction:'empire',name:'A',ai:true,role:'attack',forces:[{kind:'veh',key:'dv_broadsword_mavr_rail',n:4,name:'a'}],air:{sorties:0}},{faction:'cis',name:'B',ai:true,role:'defend',forces:[{kind:'veh',key:'dv_aat',n:4,name:'b'}],air:{sorties:0}}]});
 const u=b.units.find(u=>u.side===0),foe=b.units.find(q=>q.side===1),i=u.prof.weapons.findIndex(w=>w.rounds>=0),w=u.prof.weapons[i],cd=1/Math.max(.05,w.rof);assert.ok(w.cool&&w.kick>0);assert.ok(foe.prof.weapons.every(w=>!w.cool&&!w.kick));
 // The time a gun takes from shot to shot when it always has something to fire at.
 const gaps=q=>{const at=[];q.cd=q.cd.map(()=>0);for(let t=0;t<1200;t++){G.gunsStep(q,1);if(q.cd[i]<=0){at.push(t);q.cd[i]=cd;}}return at.slice(1).map((t,k)=>t-at[k]);},g=gaps(u),tail=g.slice(-5).reduce((a,b)=>a+b,0)/5;
 rel(tail,cd/C.gunSteadyShare(w.cool),.07);assert.ok(g[0]<1.35*cd&&tail>1.7*cd,g.join());const f=gaps({...foe,cd:u.cd.map(()=>0)});assert.ok(f.every(v=>v===Math.ceil(cd)),f.join());
 // In the battle itself: it rocks, and what it stands against does not.
 let rock=0;G.start(b);while(!b.result&&b.time<900){G.step(b,1);for(const q of b.units)if(q.kind==='veh'){if(q.side===0)rock=Math.max(rock,q.rock||0);else assert.ok(!q.rock);}}assert.ok(rock>.9*w.kick,rock);
});

test('a barrel raised high sends the push into the ground, and the weak charge of a throw neither pushes nor heats (user「めちゃくちゃ高い俯角で撃って反動を地面で吸収する方式にできない？」)',()=>{
 const D=Math.PI/180;assert.equal(C.kickShare(1,0,true),1);assert.ok(C.kickShare(1,45*D,true)<.4&&C.kickShare(1,65*D,true)<1e-9&&C.kickShare(1,73*D,true)===0);assert.ok(C.kickShare(1,65*D,false)>.4,'under way nothing holds it');rel(C.kickShare(.5,0,true),.5);
 const c=C.shellCharge(5311,824/5311);assert.ok(c.e<.03&&c.h<.001);assert.deepEqual(plain(C.shellCharge(5311,1)),{e:1,h:1});
 // Whatever design it is: a railcannon on a mount that looks up 60° or more throws, any other does not, and a howitzer has a rule of its own.
 const f={k:'claser',boreM:.36,barrelM:7.2,fire:{mode:'rail'}},q=C.shellThrow(f,60);assert.ok(q.mps>5000&&q.lob.rangeM>1e6&&q.lob.nearM<2500);/* 2026-12-30 any charge up to the full one (docs/railgun-reach-2026-12-30.md) */assert.equal(C.shellThrow(f,59),null);assert.equal(C.shellThrow({...f,fire:{mode:'howitzer'}},80),null);
 for(const k of ['hag','hag_m'])assert.ok(record(k).guns.some(q=>q.lob&&q.mps>5000&&q.at[0][5]>=65),k);
});

test('ground battle: the HAG-M throws high at what its side sees, keeps its pace and hardly moves; a level shot at full charge shoves it',()=>{
 const land={at:()=>[10,null]},b=G.createBattle({seed:3,planet:{kind:2,name:'t'},land,sides:[{faction:'cis',name:'A',ai:false,role:'defend',forces:[{kind:'veh',key:'dv_hag_m',n:1,name:'a'}],air:{sorties:0}},{faction:'empire',name:'B',ai:false,role:'attack',forces:[{kind:'veh',key:'dv_broadsword_mavr',n:4,name:'b'}],air:{sorties:0}}]});G.start(b);
 const u=b.units.find(u=>u.side===0),foe=b.units.find(q=>q.side===1),i=u.prof.weapons.findIndex(w=>w.lob),w=u.prof.weapons[i];assert.ok(i>=0&&w.kick>4);for(const q of b.units)if(q!==u&&q!==foe)q.n=0;
 u.pos=[200,1000];u.heading=0;foe.pos=[2300,1000];u.cd=u.cd.map(()=>0);const at=[];let rock=0;const sd=b.sides[0];sd.vis.add(foe.id);sd.foesT=null;
 for(let t=0;t<600;t++){const n=(b.shells||[]).length;if(G.lobFire(b,u,w,i,1)===true&&(b.shells||[]).length>n&&u.cd[i]>0){const s=b.shells.at(-1);if(!at.length)assert.ok(s.lob.th>=64*Math.PI/180,s.lob.th);at.push(t);rock=Math.max(rock,u.rock||0);}do{G.gunsStep(u,1);t++;}while(u.cd[i]>0&&t<600);foe.pos=[2300,1000];}
 assert.ok(at.length>8,at.join());assert.ok(rock<.01,rock);const gap=at.slice(1).map((v,k)=>v-at[k]);assert.ok(Math.max(...gap)-Math.min(...gap)<=2,gap.join());
});

test('the ship\'s charging step gives the cooler its part, takes no more than the gun\'s rated power and books all of it as heat',()=>{
 const m={id:9,module:0,gun:1/6,ion:0,volleyTT:1,boltTT:1,capacity:1,cycle:6,power:C.TT*1.5/6,inputK:1.5,heatFrac:1/3,cool:[.7,18],shells:40},p={len:20,modules:[{k:'weapon',hp:1}],surface:{mounts:[m],patches:[]},grid:{P:C.TT*100,domains:[{id:'main',P:C.TT*100}]}},u={id:'u',p,mods:[1],pos:[0,0,0],yaw:0,velocity:[0,0,0],surfaceBanks:{9:0},heat:null};
 let shots=0,most=0;const at=[];for(let t=0;t<200;t+=.1){C.surfaceManualCharge(u,C.TT*50,.1);most=Math.max(most,u.surfaceLastFire.acceptedInputTT/.1);if(u.surfaceBanks[9]>=1-1e-9){u.surfaceBanks[9]=0;shots++;at.push(t);}}
 assert.ok(shots>10,shots);assert.ok(most<=.25*(1+1e-6),most);rel(at.at(-1)-at.at(-2),6*1.7,.03);assert.ok(at[1]-at[0]<at.at(-1)-at.at(-2)-2);assert.ok(u.surfaceBarrelHeat[9]>.5&&u.surfaceBarrelHeat[9]<.65);
});

test('in the trial a shot lifts the nose of what carries the gun, which comes to rest again, and a gun kept firing takes longer from shot to shot',async()=>{
 const flight=trialOf(root),K=flight.C,w=smallWalker(K);for(const id of w.low)w.s.fits.find(f=>f.id===id).fire={mode:'rail',everyS:3,shell:'proton',together:true,rounds:60};settled(K,w.s);const t=await flight.start(w.s,{propulsion:{massKg:9e4}});flight.look([1,0,0]);flight.step(3);const g=t.turrets.find(q=>q.id===w.low[0]);for(const q of t.turrets)q.reload=0;
 const up=()=>Math.asin(K.dot([t.R[0],t.R[1],t.R[2]],K.norm(t.P))),rest=up();let most=0,last=null;const at=[];t.fire=true;flight.step(75,{dt:1/60,each:()=>{most=Math.max(most,up()-rest);if(g.shotAt!=null&&g.shotAt!==last){last=g.shotAt;at.push(last);}}});t.fire=false;
 const gap=at.slice(1).map((v,i)=>v-at[i]);assert.ok(gap.length>10,gap.join());assert.ok(most>.002&&most<.2,`${most} rad`);assert.ok(gap.at(-1)>1.2*gap[0],gap.map(v=>v.toFixed(2)).join());flight.step(8,{dt:1/60});assert.equal(t.sway,null);assert.ok(Math.abs(up()-rest)<.002);flight.stop();
});

test('in the trial a railcannon on a mount that looks up far enough is raised and throws; the vehicle hardly stirs and the gun keeps its pace',async()=>{
 const flight=trialOf(root),K=flight.C,shoot=async up=>{const w=smallWalker(K);for(const id of w.low)w.s.fits.find(f=>f.id===id).fire={mode:'rail',everyS:3,shell:'proton',together:true,rounds:60};for(const id of w.chin)w.part(id).motion.up=up;settled(K,w.s);const t=await flight.start(w.s,{propulsion:{massKg:9e4}});flight.look([1,-.0004,0]);flight.step(8);const g=t.turrets.find(q=>q.id===w.low[0]);for(const q of t.turrets)q.reload=0;
  const at=[];let last=null,el=0,push=0;t.fire=true;flight.step(40,{dt:1/60,each:()=>{if(g.shotAt!=null&&g.shotAt!==last){last=g.shotAt;at.push(last);const q=t.bolts.filter(b=>b.slug).at(-1);if(q)el=Math.max(el,Math.asin(K.dot(K.norm(q.vel),K.norm(t.P)))*180/Math.PI);}push=Math.max(push,Math.abs(t.sway?.w[0]||0));}});flight.stop();return {n:at.length,gap:at.at(-1)-at.at(-2),el,push};};
 const low=await shoot(15),high=await shoot(70);assert.ok(low.el<20&&high.el>55,`${low.el} ${high.el}`);assert.ok(high.push<.1*low.push,`${high.push} of ${low.push}`);assert.ok(high.gap<1.15*3&&low.gap>1.3*3,`${high.gap} ${low.gap}`);
});
