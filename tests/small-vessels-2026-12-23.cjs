// 2026-12-23 #133 (user 2026-12-22「小型機扱いは無くす」,「何故小型機かどうかで判定する必要がある？」; 2026-11-25「航空機と艦船に明確な隔絶を設けない。ただ艦の特性として
// 導き出される運用が違うだけ」): what a vessel under 60 m does in a battle goes by what it carries and by whether a ship sent it up (u.sortie, u.wing), not by
// its class: its turrets fire all round, its point defence fires at craft, the fighters of its side defend it, it turns away and arrives as any ship does.
// The vessels here are made in the test: 50 m long, with a reactor, a tank, an engine, a cockpit and the guns named.
// Run: node --test tests/small-vessels-2026-12-23.cjs
'use strict';
const path=require('node:path'),assert=require('node:assert/strict'),{test}=require('node:test');
const root=path.resolve(process.env.KS_TEST_ROOT||path.join(__dirname,'..')),{C,R,data}=require(path.join(root,'scripts/update-ship-examples.cjs')).loadRuntime(root),plain=x=>JSON.parse(JSON.stringify(x));
function vessel(fits=[],L=50,name='Boat',more=()=>{}){const s=C.newShip({L,W:14,H:9,assembly:true},name);C.placePart(s,'struct',[L/2,4.5,0],[L*.8,6,10],{form:'box'},false);
 const put=(k,c,more={})=>{const id=s.nextId++;s.parts.push({id,k,c,...more});return id;},gen=put('gen',[L*.35,4.5,0],{d:4});put('fuel',[L*.55,4.5,0],{d:3});put('engine',[L*.12,4.5,0],{d:3,dir:[-1,0,0],reactor:gen,engineLength:6});C.placePart(s,'cockpit',[L*.8,7.6,0]);more(put);
 for(const [k,x] of fits){const h=C.rayEnv(s,[x,60,0],[0,-1,0],{structOnly:true}),r=C.placeFit(s,k,h.p,h.n,0,false);assert.ok(r.fit,k);}
 const p=plain(C.fleetProfile(C.computeStats(s),s.name,s));assert.equal(!!p.cls?.craft,L<60);p.systems.laserGasSeconds=1e6;/* gas is not what is looked at here */return p;}
const target=vessel([],50,'Target');

test('the turrets of a small vessel of its own fire all round; its fixed guns, and the guns of a craft a ship sent up, wait for the bow and a solution',()=>{
 const guns={turret:vessel([['cturret',30]]),fixed:vessel([['claser',30]]),both:vessel([['cturret',30],['claser',20]])};
 const fired=(k,mark,deg)=>{const still=p=>{const q=plain(p);q.turnRate=0;q.propulsion.engines=[];return q;},u=C.fleetUnit('u',k,still(guns[k]),0),t=C.fleetUnit('t','t',still(target),1),a=deg*Math.PI/180,at=[400*Math.cos(a),0,400*Math.sin(a)];
  if(mark==='sortie')u.sortie={home:'h',tgt:'t'};if(mark==='wing')u.wing=1;u.order={...u.order,type:'hold',fire:true};t.order={...t.order,type:'hold',fire:false};
  const b=C.fleetBattle([u,t],true);b.seed=3;let n=0;for(let i=0;i<40;i++){u.pos=[0,0,0];t.pos=at.slice();u.velocity=[0,0,0];t.velocity=[0,0,0];C.fleetTick(b,.25,{collide:false});n+=u.gunFiredTT||0;}return {n,solution:u.gunSolution};};
 for(const deg of [0,30,90,180]){
  assert.ok(fired('turret','own',deg).n>0,`the turret at ${deg}°`);assert.ok(fired('both','own',deg).n>0,`turret and fixed gun at ${deg}°`);
  for(const mark of ['sortie','wing']){const r=fired('turret',mark,deg);assert.equal(r.n,0,`sent up (${mark}), ${deg}°: held`);assert.ok(r.solution<C.CRAFT_GUN_SOLUTION.minHit,'for want of a solution');}
  assert.equal(fired('fixed','own',deg).n,0,`the fixed gun at ${deg}°: held`);
 }
});

test('a small vessel\'s point defence fires at enemy craft; docked, or with no such gun, it does not',()=>{
 const boat=vessel([['pdTwin03',30]]);assert.ok(boat.aa>0&&boat.modules.some(m=>m.pd));const still=p=>{const q=plain(p);q.turnRate=0;q.propulsion.engines=[];return q;};
 const engaged=(p,docked)=>{const u=C.fleetUnit('u','boat',still(p),0),mate=C.fleetUnit('m','own',still(target),0),t=C.fleetUnit('t','t',still(target),1);u.order={...u.order,type:'hold',fire:false};if(docked){u.docked={host:'m',local:[0,0,0]};u.order={...u.order,type:'dock',target:'m'};}mate.order={...mate.order,type:'hold',fire:false};t.order={...t.order,type:'hold',fire:false};C.setAutomaticPointDefense(u,true);
  const b=C.fleetBattle([u,mate,t],true);b.seed=2;let n=0;for(let i=0;i<20;i++){if(!docked)u.pos=[0,0,0];mate.pos=[2500,300,0];/* 300 m beside the line of fire: the guns are not held for it (150 m), and it takes strays of what they fire (within 600 m) */t.pos=[5000,0,0];for(const x of [u,mate,t])x.velocity=[0,0,0];C.fleetTick(b,.25,{collide:false});n+=u.pdStray||0;}return n;};
 assert.ok(engaged(boat)>0,'it fires at the craft 5 km off');assert.equal(engaged(boat,true),0,'docked: not out of the hangar');assert.equal(engaged(target),0,'no point defence, nothing fired');
});

test('the fighters of its side go up for a small vessel threatened far from the carrier',()=>{
 const F=(()=>{const s=C.newShip({L:12,W:6,H:4,assembly:true},'Fighter');C.placePart(s,'struct',[6,2,0],[8.4,3,3],{form:'box'});return plain(C.fleetProfile(C.computeStats(s),s.name,s));})();
 const run=withBoat=>{const home=C.fleetUnit('h','dreadnaught',plain(data.designs.dreadnaught.p),0),foe=C.fleetUnit('z','dreadnaught',plain(data.designs.dreadnaught.p),1);home.pos=[0,0,0];foe.pos=[0,0,400000];const units=[home,foe];if(withBoat){const u=C.fleetUnit('b','boat',plain(target),0);u.pos=[60000,0,0];u.order={...u.order,type:'hold',fire:false};units.push(u);}
  const B=C.fleetBattle(units,true);B.seed=3;C.fleetAirSetup(B,[{home:'h',type:'dsnF',count:12},{home:'z',type:'dsnF',count:12}],{dsnF:{p:F}},{});
  /* one enemy fighter, 20 km from the small vessel and 80 km from the carrier (FLEET_AIR.intercept is 40 km) */const e=C.fleetUnit('e','dsnF',plain(F),1);e.pos=[80000,0,0];e.sortie={home:'z',sq:'none',key:'dsnF',mission:'air',stores:[],phase:'approach'};B.units.push(e);
  let up=0;for(let i=0;i<4*30;i++){for(const x of B.units)if(x.id==='h'||x.id==='z')x.order={...x.order,type:'hold',fire:false};e.pos=[80000,0,0];e.velocity=[0,0,0];C.fleetTick(B,.25);up=Math.max(up,B.units.filter(x=>x.sortie&&x.team===0).length);}return up;};
 assert.equal(run(false),0,'without the small vessel nothing of its side is threatened');assert.ok(run(true)>0,'they go up for it');
});

test('a group of small vessels comes out of hyperspace as a group of ships does: at the speed of the place, not at its battle speed',()=>{
 const p=vessel([],50,'Boat',put=>{put('hyper',[35,4.5,0],{d:2});put('navComputer',[30,7,0],{d:.3});}),boat=k=>({key:k,name:k,p:plain(p),info:{len:50,hyper:2,sensor:1,crew:p.crewNeed,crewNeed:p.crewNeed},side:data.designs.munificent.side,cls:'craft'}),ship=k=>({key:k,name:k,p:plain(data.designs[k].p),info:plain(data.designs[k].info||{}),side:data.designs[k].side,cls:data.designs[k].cls});
 const w=R.createWorld({region:'kuat',seed:13,sensors:true,designs:[boat('boat'),ship('recusant')],sides:[{faction:'empire',ai:false},{faction:'cis',ai:false}],fleets:[[{design:'boat',air:[],ground:[],troops:0}],[{design:'recusant',air:[],ground:[],troops:0}]]});
 const g=[...w.groups.values()].find(x=>x.side===0),u=w.units.get(g.units[0]),S=w.sector.systems,to=S[g.sys].links.map(i=>w.sector.edges[i]).map(q=>q.a===g.sys?q.b:q.a)[0];
 assert.equal(C.craftUnit(u),true);for(let i=0;i<120;i++)R.tick(w,.25);u.hyperE=C.hyperUnitNeedJ(u);const r=R.orderJump(w,g.id,to);if(!r.ok){assert.fail('no jump: '+JSON.stringify(r));}
 for(let i=0;i<6000&&g.sys!==to;i++)R.tick(w,.25);assert.equal(g.sys,to);let v=0;for(let i=0;i<40;i++){R.tick(w,.25);if(!u.warp)v=Math.max(v,C.len(u.velocity));}
 assert.ok(v>1.05*u.p.maxSpeed,`it runs in at ${v.toFixed(0)} m/s, its battle speed is ${u.p.maxSpeed.toFixed(0)}`);
});
