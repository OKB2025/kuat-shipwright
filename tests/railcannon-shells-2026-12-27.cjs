'use strict';
// 2026-12-27 (user「レールキャノンの弾頭に重量計算を入れて。弾丸は基本陽子弾頭で」「魚雷と同様、撃ち落とせるようにして」; docs/railcannon-shells-2026-12-27.md): the shells of railcannons and howitzers (Core CRAFT_SHELL): what they weigh and hold, what the vehicle
// carries of them and what it weighs with them, the howitzer, the shell magazine, and how point defence shoots them down in the fleet battle, on the ground and in the trial.
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),{smallWalker,settled}=require('./helpers/small-walker.cjs'),trialOf=require('./helpers/walker-trial.cjs');
const root=path.resolve(process.env.KS_TEST_ROOT||path.join(__dirname,'..')),flight=trialOf(root),{C,near,call,step,look}=flight,plain=v=>JSON.parse(JSON.stringify(v)),{C:D,R,data}=require(path.join(root,'scripts/update-ship-examples.cjs')).loadRuntime(root);
const gun=(boreM,barrelM,fire)=>C.fitSpec({k:'claser',a:2,boreM,barrelM,fire}),rel=(a,b,e=1e-9)=>assert.ok(Math.abs(a-b)<=e*Math.abs(b),`${a} is not ${b}`),Q=C.CRAFT_SHELL;
const armedWalker=(low,up)=>{const w=smallWalker(C);for(const id of w.low)w.s.fits.find(f=>f.id===id).fire=low;if(up)for(const id of w.up)w.s.fits.find(f=>f.id===id).fire=up;settled(C,w.s);return w;};

test('a shell weighs what its size and its warhead make of it, and its yield goes by the warhead\'s mass',()=>{
 const a=C.shellFigures(.28,1),long=C.shellFigures(.28,2),big=C.shellFigures(.56,1),solid=C.shellFigures(.28,1,'solid');
 rel(a.lengthM,1.12);rel(a.kg,4600*.28**3);rel(long.kg,2*a.kg);rel(big.kg,8*a.kg);rel(a.warKt,a.chargeKg/1000*C.ORDNANCE_BASIS.warheadTTPerT*1e9);rel(long.warKt,2*a.warKt);rel(big.warKt,8*a.warKt);
 // The case is iron and the charge is a torpedo's: together they fill the body and make the mass.
 rel((a.kg-a.chargeKg)/(Q.iron*1000)+a.chargeKg/(C.ORDNANCE_BASIS.density*1000),a.m3);rel(solid.kg,a.m3*Q.iron*1000);assert.equal(solid.warKt,0);assert.ok(solid.kg>a.kg);
 const r=gun(.28,8,{mode:'rail'}).gunRule;assert.equal(r.rail.shell.kind,'proton');rel(r.shotKt,r.rail.moveKt+r.rail.shell.warKt);near([r.shotKt/1e6],[1.462],.01,'GT');
 // The power pays for the motion alone, as it did: the warhead comes with the shell.
 rel(gun(.28,8,{mode:'rail'}).power,r.rail.moveKt/1e9*4.184e21/r.rail.eff/6);const s=gun(.28,8,{mode:'rail',shell:'solid'}).gunRule;assert.ok(s.rail.mps<r.rail.mps&&s.shotKt<r.shotKt/50);rel(r.rail.kgms,C.RAIL_KICK.k*r.rail.shell.kg*r.rail.mps);/* 2026-12-28 three times the shell's own: docs/railgun-heat-recoil-2026-12-28.md */
});

test('the shells on the guns and in the magazines are in the design\'s mass once, and the magazine is a part of the list',()=>{
 const none=armedWalker({mode:'rail',rounds:0}),w=armedWalker({mode:'rail'}),S0=C.computeStats(none.s),S=C.computeStats(w.s),kg=C.shellFigures(C.craftLaserRule(w.s.fits.find(f=>f.id===w.low[0])).boreM).kg;
 assert.equal(S.shells.guns.size,2);for(const g of S.shells.guns.values()){assert.equal(g.n,40);rel(g.kg,kg);}near([S.mass-S0.mass],[80*kg/1000],.01);assert.equal(C.computeStats(smallWalker(C).s).shells,undefined);
 // The magazine: as many as its room holds, shared by how fast the guns fire, and weighed with it.
 const M=smallWalker(C);for(const id of M.low)M.s.fits.find(f=>f.id===id).fire={mode:'rail'};const at=M.s.parts.find(p=>p.k==='struct').c.slice();C.placePart(M.s,'shellMag',at,1,{allowOverlap:true,autoFit:false,room:[1,1,1]});for(const p of M.s.parts.filter(p=>!C.isShapePart(p)&&p.k!=='shellMag'&&C.overlapParts?.(p,M.s.parts.at(-1))))M.s.parts.splice(M.s.parts.indexOf(p),1);settled(C,M.s);
 const P=M.s.parts.find(p=>p.k==='shellMag'),T=C.computeStats(M.s),m=T.shells.mags.get(P.id);assert.ok(m,'it counts');const m3=C.shellFigures(C.craftLaserRule(M.s.fits.find(f=>f.id===M.low[0])).boreM).m3;assert.ok(m.n>0&&m.n*m3<=m.room*Q.pack+1e-9&&(m.n+2)*m3>m.room*Q.pack);rel(m.t,m.n*kg/1000);assert.equal([...T.shells.guns.values()].reduce((n,g)=>n+g.n,0),80+m.n);
 const bare=C.shellPlan(M.s,id=>id===P.id);assert.equal(bare.mags.size,0,'one that is out of use holds none');assert.ok(!C.LIST_PRESETS.some(q=>q.k==='shellMag')&&C.PARTS.shellMag.desc,'an ordinary part');
});

test('a howitzer is another way of firing the same gun: slow, far on the ground, with a nearest place it can hit',()=>{
 const rail=gun(.5,5,{mode:'rail'}).gunRule,h=gun(.5,5,{mode:'howitzer'}).gunRule,L=h.rail.lob;assert.equal(gun(.5,5,{mode:'howitzer'}).name,'重砲');assert.equal(h.boreM,rail.boreM);assert.equal(h.barrelM,rail.barrelM);assert.deepEqual(plain(h.rail.shell),plain(rail.rail.shell),'the same shell');
 assert.ok(h.rail.mps<rail.rail.mps/5);assert.ok(L.rangeM>.3*h.rail.mps**2/Q.g&&L.rangeM<.9*h.rail.mps**2/Q.g/* 2026-12-30 through the air, over a round world (docs/railgun-reach-2026-12-30.md) */);assert.ok(L.nearM<L.rangeM/15);assert.equal(h.rangeM,Q.lobReachS*h.rail.mps);assert.ok(gun(.5,5,{mode:'howitzer'}).power<gun(.5,5,{mode:'rail'}).power/10);
 const w=armedWalker({mode:'rail',slugK:1.5}),f=w.s.fits.find(f=>f.id===w.low[0]),size=[f.boreM,f.barrelM],frame=plain(C.fitFrameOf(f));f.fire=C.normalizeFire('claser',{...f.fire,mode:'howitzer'});assert.deepEqual([f.boreM,f.barrelM],size);assert.deepEqual(plain(C.fitFrameOf(f)),frame);assert.equal(f.fire.slugK,1.5);
 assert.deepEqual(plain(C.LIST_PRESETS.filter(q=>q.type==='howitzer').map(q=>q.id)),['gunHowitzer','gunHowitzerHeavy','gunRailgunHeavy'/* docs/heavy-railgun-2026-12-27.md */]);for(const q of C.LIST_PRESETS.filter(q=>['rail','howitzer'].includes(q.type)))assert.equal(C.gunModeOf(C.listPresetPart(q.id)),q.type);
});

test('every shot takes a shell; with none left the gun is silent until it is filled again',()=>{
 const m={id:7,shells:3,shellT:.1,volleyTT:.002},u={p:{surface:{mounts:[m,{id:8,volleyTT:1}]}}};assert.equal(C.shellsLeft(u,m),3);assert.equal(C.shellsNeedT(u),0);for(let i=0;i<3;i++)C.shellsSpend(u,m,1);
 assert.equal(C.shellsLeft(u,m),0);rel(C.shellsNeedT(u),.3);C.shellsRefill(u,.5);near([C.shellsLeft(u,m)],[1.5],1e-9);C.shellsRefill(u);assert.equal(C.shellsLeft(u,m),3);assert.equal(C.shellsLeft(u,{id:8}),Infinity);assert.equal(C.shellRoundsOwn({fire:{mode:'howitzer'}}),20);assert.equal(C.shellRoundsOwn({fire:{mode:'beam'}}),0);
});

test('a gun downs the more of the shells the slower they are, the farther they come from and the larger they are; several together share it',()=>{
 const q=(D,mps,bore=.28)=>({D,off:100,mps,bore,lengthM:4*bore,reach:20000}),one=x=>C.shellGunChance(x,1e6,56),turret=x=>C.shellGunChance(x,10,53);
 for(const f of [one,turret]){assert.ok(f(q(1000,6170))<f(q(3000,6170))&&f(q(3000,6170))<f(q(9000,6170)));assert.ok(f(q(2000,6170))<f(q(2000,3230))&&f(q(2000,3230))<f(q(2000,584)));}assert.ok(turret(q(2000,6170,.2))<turret(q(2000,6170,.5)));
 // A gun of a warship downs whatever it is laid on in time: how much of the half circle it can swing through while the shell flies.
 near([one(q(3000,6170))],[3000/6170*56/180],.02);const rows=[{n:20,perS:1e6,degS:56}];assert.ok(C.shellsPast(q(5000,6170),rows)<.01);assert.ok(C.shellsPast(q(5000,6170),rows,20)>.5,'twenty at once');assert.equal(C.shellsPast(q(5000,6170),[]),1);
});

const world=ship=>{const d=plain(data.designs.imperial),e=plain(data.designs[ship]);d.key='A';e.key='B';const w=R.createWorld({mode:'test',region:'kuat',seed:13,sensors:false,designs:[d,e],sides:[{faction:'empire',ai:false},{faction:'rebel',ai:false}],fleets:[[{design:'A',air:[],ground:R.canonGround([])}],[{design:'B',air:[],ground:R.canonGround([])}]]}),u=[...w.units.values()].find(u=>u.side===0),t=[...w.units.values()].find(u=>u.side===1);w.groups.get(t.group).sys=u.sys;t.sys=u.sys;t.pos=C.add(u.pos,[40000,0,0]);for(const x of [u,t])R.orderGroup(w,x.group,{type:'hold',fire:false});for(let i=0;i<40;i++)R.tick(w,.25);return {w,u,t};};
test('in the fleet battle the ships on the other side shoot at shells with the point defence they have, and pay for it',()=>{
 const {u,t}=world('munificent'),shell={mps:6170,bore:.28,lengthM:1.12},past=(D,o={})=>C.shellsThrough([u,t],x=>x.side!==u.side,C.add(t.pos,[-D,0,0]),t.pos,{...shell,...o},1/6,.25,{});
 const at=[1000,3000,9000].map(D=>past(D));assert.ok(at[0]>at[1]&&at[1]>at[2],at.join());assert.ok(at[2]<.4,at.join());assert.ok(past(1000,{mps:584})<at[0]);assert.ok(t.shellsMet>0&&t.shellsDowned>0&&!u.shellsMet);
 C.setAutomaticPointDefense(t,false);assert.equal(past(9000),1,'switched off');C.setAutomaticPointDefense(t,true);assert.equal(C.shellsThrough([u],x=>x.side!==u.side,C.add(t.pos,[-9000,0,0]),t.pos,shell,1/6,.25,{}),1,'none of the other side');
 // Of the rounds that hit, those that were shells land or not, each whole.
 const r={land:10,miss:5,n:15,hits:10};assert.deepEqual(plain(C.shellsLand(r,1,0,Math.random)),{...r,land:0});assert.equal(C.shellsLand(r,1,1,Math.random),r);rel(C.shellsLand(r,.5,0,Math.random).land,5);
});

// A fighter of the examples (no surface settings) with some of its four lasers made railcannons, and the walker above (none either) as a unit of a fleet battle.
const railWing=n=>{const d=D.buildDesign('x_wing_remodel'),g=d.fits.filter(f=>f.k==='claser');for(const f of g.slice(0,n))f.fire=D.normalizeFire(f.k,{...(f.fire||{}),mode:'rail'});const S=D.computeStats(d);return {d,S,g,p:D.fleetProfile(S,d.name,d)};};
test('a unit\'s own railcannons fire shells in the fleet battle: they are shot at, they run out, and the guns beside them keep their power',()=>{
 const {S,g,p}=railWing(1),row=p.shellGuns[0];assert.equal(p.shellGuns.length,1);assert.equal(row.shells,40);rel(row.volleyTT,D.fitSpec(g[0]).tt);assert.equal(railWing(0).p.shellGuns,undefined);
 const u=D.fleetUnit('a','x',plain(p),0),t=D.fleetUnit('b','imperial',plain(data.designs.imperial.p),1);t.pos=[4900,0,0];u.gunAir=1/* 2026-12-30 in space it has one shot */;const b=D.fleetBattle([u,t],true);b.seed=3;for(let i=0;i<160;i++)D.fleetTick(b,.25,{});
 assert.ok(t.shellsMet>1&&t.shellsDowned>0&&t.shellsDowned<=t.shellsMet,`${t.shellsMet} met`);assert.ok(D.shellsLeft(u,row)<39);near([40-D.shellsLeft(u,row)],[t.shellsMet],1.5);
 for(const [n,air]of [[1,1],[4,1],[1,0],[4,0]]){const q=railWing(n).p,v=D.fleetUnit('a','x',plain(q),0),o=D.fleetUnit('b','imperial',plain(data.designs.imperial.p),1);o.pos=[4900,0,0];if(air)v.gunAir=1;const c=D.fleetBattle([v,o],true);c.seed=3;for(let i=0;i<160;i++)D.fleetTick(c,.25,{});const each=40-D.shellsLeft(v,q.shellGuns[0]);if(!air){assert.ok(each>.95&&each<1.1,`${n} railcannons in space: ${each} shells each`);continue;}/* 2026-12-30 where there is no air to cool its barrel, one shot (docs/railgun-vacuum-2026-12-30.md) */assert.ok(each>.8*40/6*D.gunSteadyShare(q.shellGuns[0].cool)/* 2026-12-28 as its barrel heats up, its cooler takes part of the power (docs/railgun-heat-recoil-2026-12-28.md) */&&each<1.05*40/6,`${n} railcannons: ${each} shells each in 40 s`);}
 // Out of shells it fires no more of them, and what its other guns fire stays.
 const all=p.shellAll,k=row.w/all;D.shellsSpend(u,row,99);near([D.shellFeed(u,1,.25)],[1-k],1e-9);assert.equal(D.unitShells(u,.25),null);D.shellsRefill(u);for(const k of ["surfaceBarrelHeat","surfaceShotHeat","surfaceShotLock"])delete u[k];assert.equal(D.shellFeed(u,1e-9,.25),1e-9);near([D.unitShells(u,.25).share],[k],1e-9);
 // The power it draws is for the shells' motion: with the plant it has, every gun fires at its own rate.
 assert.ok(S.weaponChargeFactor<.2&&p.weaponCharge===S.weaponChargeFactor);
 for(const n of [0,1,4]){const q=railWing(n),key='rail-wing-'+n,c=R.registerDesignCraft({name:key,dims:q.S.dims,craft:{role:'fighter',speed:1000,speedMode:'ship',aa:1,gun:1000,strike:1000,armor:1,crew:0,mass:q.S.mass,powerProfile:q.p,fireArcs:q.g.map(f=>({k:f.k,cycle:D.fitSpec(f).cycle,fixed:true,dir:[1,0,0],up:[0,1,0],pos:[0,0,0],gun:1,aa:1,fire:f.fire,boreM:f.boreM,barrelM:f.barrelM}))}}),s={id:key,craft:c,side:0,pos:[0,0,0],h:[1,0,0],vel:[0,0,0],laserGas:100,weaponDemand:true};
  R.squadPropulsion(s,0,0);R.squadPropulsion(s,0,.25);near([R.squadWeaponEnergy(s,[1000,0,0],1).gunShots],[q.g.slice(n).length*4+n/6],q.g.length*.01+.05,`${n} railcannons`);}
});
test('mounts say what they fire, and a magazine that is hit blows up by the warheads left in it',()=>{
 const m={id:7,shells:10,shellT:.1,volleyTT:.002,shell:{mps:6000,bore:.3,lengthM:1.2}},u={p:{surface:{mounts:[m,{id:8,volleyTT:1}]}},surfaceLastFire:{cells:[{fit:7,gun:.002},{fit:8,gun:.006}]}},q=C.unitShells(u,.25);
 near([q.share,q.mps,q.bore,q.lengthM,q.perS],[.25,6000,.3,1.2,1],1e-9);assert.equal(C.unitShells({...u,surfaceLastFire:{cells:[{fit:8,gun:1}]}},.25),null);
 const mag={k:'magazine',rounds:{7:4},live:{7:.001}},mag2={...mag};Object.assign(u.p,{modules:[mag,mag2]});u.mods=[1,1];rel(C.shellsLive(u,mag),.004);C.shellsSpend(u,m,5);rel(C.shellsLive(u,mag),.002);const wreck=i=>{u.mods[i]=0;C.shellsLose(u,u.p.modules[i]);};wreck(0);near([C.shellsLeft(u,m)],[3],1e-9);wreck(1);near([C.shellsLeft(u,m)],[1],1e-9);C.shellsSpend(u,m,9);assert.equal(C.shellsLive(u,mag),0,'an empty one does not');
 // Repaired and filled again (little by little, as at a dock) it holds shells as before.
 u.mods=[1,1];for(let i=0;i<60;i++)C.shellsRefill(u,.5);rel(C.shellsLive(u,mag),.004,1e-6);wreck(0);near([C.shellsLeft(u,m)],[6],1e-6);
});

test('a railcannon that lobs its shells keeps the shape it has',()=>{
 const x=vm.createContext({console});for(const f of ['data/reference.js','data/imperial2.js','data/fleet.js','js/core.js','js/gfx.js'])vm.runInContext(fs.readFileSync(path.join(root,f),'utf8'),x,{filename:f});const [K,G]=vm.runInContext('[Core,Gfx]',x);
 const drawn=mode=>{const f={id:1,k:'claser',a:2,p:[0,0,0],boreM:.3,barrelM:6.6,ped:0,base:0,low:0,...(mode?{fire:K.normalizeFire('claser',{mode})}:{})},m=G.meshFits({fits:[f],parts:[]},null,null,[f]),out=[];const walk=v=>{if(ArrayBuffer.isView(v)||Array.isArray(v)&&typeof v[0]==='number')out.push([...v].map(n=>+n.toFixed(5)).join());else if(v&&typeof v==='object')for(const k of Object.keys(v))walk(v[k]);};walk(m);return out.join('|');};
 const rail=drawn('rail');assert.ok(rail.length>500);assert.equal(drawn('howitzer'),rail);assert.notEqual(drawn(),rail);
});

test('on the ground the turning laser guns of the vehicles shoot at them; a design\'s record says what its shells are',()=>{
 const x=vm.createContext({console,structuredClone,performance});for(const f of ['data/reference.js','data/imperial2.js','data/fleet.js','js/core.js'])vm.runInContext(fs.readFileSync(path.join(root,f),'utf8'),x,{filename:f});const G=vm.runInContext('Ground',x),F=vm.runInContext('YardFleetData',x);
 const te=F.blueprints.at_te.ground.guns.find(q=>q.shell);assert.equal(te.shell,'proton');assert.equal(te.rounds,40);assert.deepEqual(plain(te.size),[.3,1.2]);assert.ok(te.mps>5000&&te.kt>1e6);
 const prof=G.vehicleProfile('atte'),w=prof.weapons.find(w=>w.shell);assert.equal(w.rounds,40);assert.equal(w.mps,te.mps);assert.equal(w.guard,undefined);assert.ok(G.vehicleProfile('aat').weapons.some(w=>w.guard));assert.ok(prof.weapons.every(w=>!(w.guard&&w.guard.perS<1)));
 const b=G.createBattle({seed:5,planet:{kind:6},land:{at:()=>[0,null]},sides:[{faction:'republic',ai:true,role:'attack',forces:[{kind:'veh',key:'atte',n:4,name:'a'},{kind:'veh',key:'atte',n:4,name:'b'}]},{faction:'cis',ai:true,role:'defend',forces:[{kind:'veh',key:'aat',n:4,name:'c',obj:0},{kind:'veh',key:'aat',n:4,name:'d',obj:1},{kind:'veh',key:'aat',n:4,name:'e',obj:2}]}]});G.start(b);while(!b.result&&b.time<2400)G.step(b,1);
 const [met,down]=b.shotDown[1];assert.ok(met>5,`${met} shells came`);assert.ok(down>0&&down<met,`${down} of ${met}`);const u=b.units.find(u=>u.key==='atte');assert.ok(!u||u.ammo[prof.weapons.indexOf(w)]<40*u.n0,'they are spent');
});

test('in the trial a howitzer is laid high on the ground and its shell comes down where it was aimed; the shot pushes the vehicle back',async()=>{
 const rule=gun(.3,6.6,{mode:'howitzer'}).gunRule,q={kg:rule.rail.slugKg,bore:rule.boreM};for(const [x,h]of [[2000,0],[8000,150],[8000,-150]]){const v=C.shellSpeed(q,x,h,Math.PI/4,rule.rail.mps);rel(C.shellFly(q,v,Math.PI/4,null,0,h).D,x,1e-3);}/* 2026-12-30 through the air, over a round world (docs/railgun-reach-2026-12-30.md) */
 assert.equal(C.shellSpeed(q,100,200,Math.PI/4,rule.rail.mps),Infinity);assert.ok(rule.rail.lob.rangeM>8000);
 // The small walker's guns look up 30° at the most (its neck and their own mounts): that high to the far place, flat to the near one.
 const w=armedWalker({mode:'howitzer',everyS:5}),t=await flight.start(w.s,{propulsion:{massKg:2e4}});const fire=way=>{look(way);t.fire=false;step(4);const go=t.walk.w.go;let from=null,last=null,kick=0;t.fire=true;step(30,{dt:1/60,each:()=>{const b=t.bolts.find(b=>b.lob);if(!b)return;from||={v:C.len(b.vel),at:[...b.pos],aim:C.add(t.P,t.aim.point),el:Math.asin(C.dot(C.norm(b.vel),C.norm(b.pos)))*180/Math.PI};kick=Math.min(kick,t.walk.w.go-go);last=b;t.fire=false;}});return {...from,kick,miss:C.len(C.sub(last.pos,from.aim)),far:C.len(C.sub(from.aim,from.at)),ground:last.gnd};};
 for(const way of [[1,-.004,0],[1,-.02,0]]){const s=fire(way);assert.ok(s.ground&&s.kick<0,'it comes down, and it kicks');assert.ok(s.miss<.06*s.far+15/* a flat shot at a place on the ground */,`${s.miss} m from the place, ${s.far} m off, at ${s.el}°`);}flight.stop();
});

test('the warhead comes with the shell: the gun that throws it is no dearer, no larger and takes no more power for it',()=>{
 for(const [bore,barrel]of [[.36,7.2],[.75,14.5]])for(const k of ['claser','ctwin']){const q=C.FITS[k];if(!q?.outputClass)continue;const spec=shell=>C.fitSpec({k,boreM:bore,barrelM:barrel,fire:C.normalizeFire(k,{mode:'rail',everyS:8,shell})}),solid=spec('solid'),proton=spec('proton');
  assert.ok(proton.tt>100*solid.tt,`${k}: the shell does more`);for(const f of ['mass','wm','hm'])near([proton[f]/solid[f]],[1],1e-9,f);/* 2026-12-28 the lighter shell leaves faster and heats the barrel more, so the power goes by the motion given to each and its loss */const each=q=>q.power*q.gunRule.rail.eff/q.gunRule.rail.moveKt;near([each(proton)/each(solid)],[1],1e-9,'power');assert.ok(proton.power<1.2*solid.power);assert.ok(proton.cost<=solid.cost&&proton.cost>.8*solid.cost,`${k}: ${proton.cost} and ${solid.cost}, by the motion each is given`);}
});

test('every new text reads in English',()=>{
 const x=vm.createContext({console,navigator:{language:'en-US'}});for(const f of ['js/lang-en.js','js/i18n.js'])vm.runInContext(fs.readFileSync(path.join(root,f),'utf8'),x,{filename:f});const jp=/[぀-ヿ㐀-鿿]/,ok=s=>{const o=x.KSI18n.t(s);assert.doesNotMatch(o,jp,s+' => '+o);};
 for(const q of C.LIST_PRESETS){ok(q.name);ok(q.sub);}ok(C.PARTS.shellMag.name);ok(C.PARTS.shellMag.desc);for(const k of Object.values(Q.kinds))ok(k.name);
 for(const s of ['砲弾の入っていない弾倉が 1 区画あります。ほかの部品と重なっているか、箱が砲弾より小さすぎます。','砲弾の入っていない弾倉が 2 区画あります。レールキャノンか重砲を取り付けてください。','砲が持つ弾が 8.0 m³ を占め、車体の容積の 12% になります。砲が持つ弾を減らすか、「砲弾の弾倉」へ移してください。','弾倉と合わせて 40 発・4.04 t','合計 21 発・12.1 t','レールキャノン 0.28 m：40 発（1発 101 kg）','積んでいる砲弾','砲が持つ弾','40 発','この設計にはレールキャノンも重砲もありません。','砲弾が 1 発も入りません。箱を大きくしてください。','弾切れです。格納庫へ戻すと積み直します','砲弾の誘爆','弾切れ','弾 2.47 t','弾の無いレールキャノンか重砲が 2 門あります。砲が持つ弾を増やすか、「砲弾の弾倉」を置いてください。'])ok(s);
});
