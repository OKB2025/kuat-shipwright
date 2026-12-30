'use strict';
/* 2026-12-23 #201 (user「大気圏内は生命維持に必要な電力や排熱もそこまで電力が必要にはならないはず」): a vehicle works inside an atmosphere, so its figures leave out the power for living space and
   electronics that a design is charged by its volume, and the heat of that power; on legs or wheels alone it needs no lift power either. In space (a fleet, an air wing) it needs both, as any
   other design. docs/vehicle-design-2026-12-22.md */
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),test=require('node:test'),assert=require('node:assert/strict');
const root=path.resolve(process.env.KS_TEST_ROOT||path.join(__dirname,'..')),read=f=>fs.readFileSync(path.join(root,f),'utf8'),app=read('js/app.js');
const {C}=require(path.join(root,'scripts/update-ship-examples.cjs')).loadRuntime(root),{designWorker}=require('./helpers/worker-harness.cjs');
const plain=v=>JSON.parse(JSON.stringify(v)),near=(a,b,e=1e-9,m='')=>assert.ok(Math.abs(a-b)<=Math.max(1e-6,Math.abs(b))*e,`${m} ${a} != ${b}`);
// A body 10 m long that runs on a charging part: on wheels (.6 m³), or with a nozzle astern (9.6 m³). The same parts can be begun as a small craft or as a ship.
function design(gear='wheel',cls='vehicle'){const s=C.newShip({...C.HULLS.block,L:10,W:5,H:2.8},'V',cls);s.zoning='parts';s.zoningVersion=1;
 const room=gear==='nozzle'?[3,2,1.6]:[1,1,.6];s.parts=[{id:3,k:'chargeStore',c:[5.5,1.4,0],d:Math.cbrt(room[0]*room[1]*room[2]),room}];
 if(gear==='nozzle')s.parts.push({id:2,k:'engine',c:[-.5,1.4,0],d:1,nozzleLength:1,bodyLength:2,bodyRadius:.52,dir:[-1,0,0]});
 else for(const [i,x,z] of [[4,2,2.6],[5,2,-2.6],[6,8,2.6],[7,8,-2.6]])s.parts.push({id:i,k:'wheel',c:[x,.3,z],s:[1.6,1.6,.5],form:'cylinder',taper:0,exterior:true});
 s.nextId=8;return s;}
const services=S=>S.draw.hotel-(S.draw.systems||0)-(S.draw.dissipators||0),hotel=S=>S.heat.presets.reactor.gen;

test('in the air a vehicle draws nothing for living space and electronics; on wheels or legs nothing for lift',()=>{
 for(const gear of ['wheel','nozzle']){const s=design(gear),air=C.computeStats(s),space=C.spaceStats(s);assert.equal(C.worksInAir(s),true);
  near(services(air),0,1e-6*space.draw.hotel,gear+': no services');assert.ok(services(space)>5e15,gear+': '+services(space)+' W in space');assert.ok(hotel(air)<hotel(space),'nor their heat');
  if(gear==='wheel')assert.equal(air.draw.systems,0,'the wheels carry it');else near(air.draw.systems,space.draw.systems,1e-9,'the nozzle vehicle is held up and turned by power as before');
  assert.equal(air.mass,space.mass);assert.equal(air.power,space.power);near(air.repulsorSupport,space.repulsorSupport,1e-12,'the built-in lift itself stays');
  const p=C.fleetProfile(air,s.name,s),q=C.fleetProfile(space,s.name,s);near(p.grid.fixed,air.draw.hotel,1e-9,'what the trial draws');near(q.grid.fixed,space.draw.hotel,1e-9);}
});
test('nor for the crew in their seats, whose life support is part of the seat (2026-12-08); a droid brain still draws its own power',()=>{
 const seated=(n,cls)=>{const s=design('wheel',cls);for(let i=0;i<n;i++)s.parts.push({id:20+i,k:'cockpit',c:[2+i*1.5,1.4,0],d:C.PARTS.cockpit.def,room:[1.1,.7,1.2]});s.nextId=30;return s;},V=1.1*.7*1.2;
 const none=C.computeStats(seated(0)),three=C.computeStats(seated(3));assert.equal(three.seats,3);assert.equal(three.crew,3);near(services(three),services(none),1e-6*2e15,'three seats in the air');assert.ok(three.draw.hotel<1e12,three.draw.hotel+' W');
 const space=n=>C.spaceStats(seated(n)),more=services(space(3))-services(space(0));near(more,3*V*2e15,1e-6,'each seat in space');near(services(C.computeStats(seated(3,'starfighter'))),services(space(3)),1e-9,'as any small craft');
 const brain=design('wheel');brain.parts.push({id:20,k:'droidbrain',c:[2,1.4,0],d:C.PARTS.droidbrain.def});assert.ok(C.computeStats(brain).draw.hotel>3e15,'its computing');
});
test('a vehicle that makes no heat at all keeps its engines and the charge of its guns free; one whose converters are lost does not',()=>{
 const s=design('wheel');s.parts.push({id:20,k:'hdis',c:[8,1.4,0],d:.4,room:[.4,.4,.4]});const S=C.computeStats(s),p=plain(C.fleetProfile(S,s.name,s));assert.equal(p.grid.fixed-(p.grid.cooling||0),0,'nothing draws');assert.ok(S.heat.disCap>1e17);
 const run=(q,seconds,each)=>{const u=C.fleetUnit('u','U',plain(q),0),v=C.fleetUnit('v','V',plain(q),1);v.pos=[9e6,0,0];for(const x of [u,v])x.order={...x.order,type:'hold',fire:false};const B=C.fleetBattle([u,v],true);B.seed=7;for(let t=0;t<seconds;t+=.25){each?.(u);C.fleetTick(B,.25);}return C.heatGovernor(u);};
 const g=run(p,5);assert.equal(g.weapon,1);assert.equal(g.engine,1);assert.equal(g.active,false);
 // the rule of 2026-11-15 stays for a converter that is shot away, and for a unit without energy: held until its store has something again
 const at=p.modules.findIndex(m=>m.k==='dissipator');assert.ok(at>=0);assert.equal(run(p,5,u=>{u.mods[at]=0;}).weapon,0);
 let n=0,out=null;assert.equal(run(p,5,u=>{if(n++<8)return;const f=u.fuelState;f.fuelEnergyJ=f.capacityJ;out=u.out;}).weapon,0);assert.equal(out,'電源喪失');
 n=0;assert.equal(run(p,8,u=>{const f=u.fuelState;if(!f)return;n++;if(n===8)f.fuelEnergyJ=f.capacityJ;if(n===20){assert.equal(u.ht.runK,0);f.fuelEnergyJ=0;}}).weapon,1,'filled again');
});
test('cooling is asked for the heat that is made: a store gives its power without a loss of its own (2026-12-24)',()=>{
 const s=design('wheel');s.parts.push({id:20,k:'hdis',c:[8,1.4,0],d:1,room:[1,1,1]});const S=C.computeStats(s),p=plain(C.fleetProfile(S,s.name,s));assert.equal(S.storeRun,true);const u=C.fleetUnit('u','U',p,0);
 const W=1e16,sum=q=>q.reduce((a,b)=>a+b,0),d=p.heat.dis.filter(q=>q.power>0),k=d[0].power/d[0].cap,asked=sum(Array.from(C.coolingDemandW(u,p.heat,{weapons:W})));near(asked,(p.weaponWaste??C.HEAT.waste.weapon)*W*k*C.HEAT.coolingHeadroom,1e-9,'the guns\' heat alone');
 // the same guns on a reactor: its conversion loss on top
 const r=plain(p);r.fuel={...r.fuel,basis:'stores'};const v=C.fleetUnit('v','V',r,0);near(sum(Array.from(C.coolingDemandW(v,r.heat,{weapons:W}))),((p.weaponWaste??C.HEAT.waste.weapon)+C.HEAT.waste.reactor)*W*k*C.HEAT.coolingHeadroom,1e-9);
});
test('in space it counts as the same design begun as a small craft; the figures in the air come back afterwards',()=>{
 for(const gear of ['wheel','nozzle']){const s=design(gear),first=JSON.stringify(plain(C.computeStats(s))),space=C.spaceStats(s),craft=C.computeStats(design(gear,'starfighter'));
  assert.deepEqual(plain(space.draw),plain(craft.draw),gear);assert.deepEqual(plain(space.heat.presets),plain(craft.heat.presets));for(const k of ['mass','power','accelG','MGLT','fuelHours'])assert.equal(space[k],craft[k],k);
  assert.equal(JSON.stringify(plain(C.computeStats(s))),first,'space leaves nothing behind');assert.equal(space.inSpace,true);assert.equal(C.computeStats(s).inSpace,undefined);}
});
test('a ship, a small craft and a vehicle too long to be one have the same figures everywhere',()=>{
 for(const s of [design('nozzle','starfighter'),C.newShip({...C.HULLS.block,L:140,W:30,H:20},'Ship'),C.newShip({...C.HULLS.block,L:601,W:30,H:20},'Long','vehicle')]){assert.equal(C.worksInAir(s),false,s.name);
  const a=C.computeStats(s);assert.ok(services(a)>0);assert.deepEqual(plain(C.spaceStats(s)),plain(a));assert.equal(C.spaceStats(s).inSpace,undefined);}
});
test('an air wing gets the figures of space from a vehicle’s design, whichever ones are at hand',()=>{
 const s=design('nozzle'),craft=design('nozzle','starfighter'),of=(d,S)=>plain(C.designCraftSnapshot(d,S)).craft,want=of(craft,C.computeStats(craft));
 for(const S of [C.computeStats(s),C.spaceStats(s)]){const got=of(s,S);for(const k of ['powerProfile','systems','heat','speed','accelG'])assert.deepEqual(got[k],want[k],k);}
 const air=C.computeStats(s).draw.hotel;assert.ok(want.powerProfile.grid.fixed>air+5e15,`${want.powerProfile.grid.fixed} W in space, ${air} in the air`);
});
test('the Worker answers the ground trial with the figures of the air and a fleet with those of space, in any order',async()=>{
 const W=designWorker(root,C),s=design('wheel'),state=plain(C.serialize(s)),d=(()=>{const q=C.deserialize(plain(state));C.syncCompartments(q);C.remount(q,{keepFitPose:true});C.syncCompartments(q);return q;})();
 const air=C.computeStats(d).draw.hotel,space=C.spaceStats(d).draw.hotel;let id=0;assert.ok(space>1.5*air);
 const ask=async o=>{W.send({type:'fleet',id:++id,design:state,...o});return W.wait('fleet',undefined);};
 for(const [o,want] of [[{ground:true,trial:true},air],[{},space],[{statsOnly:true},space],[{ground:true,statsOnly:true},air],[{trial:true},space],[{lite:true},space]]){const r=await ask(o);near(r.stats.draw.hotel,want,1e-9,JSON.stringify(o));near(r.profile.grid.fixed,want,1e-9,JSON.stringify(o));}
 const known=await ask({profileKnown:true,statsKnown:true});assert.equal(known.stats,null);assert.equal(known.profile,null);
 const craft=plain(C.serialize(design('wheel','starfighter')));W.send({type:'fleet',id:++id,design:craft,statsOnly:true});const a=await W.wait('fleet',undefined);W.send({type:'fleet',id:++id,design:craft,statsOnly:true,ground:true});const b=await W.wait('fleet',undefined);assert.equal(a.stats.draw.hotel,b.stats.draw.hotel,'the mark changes nothing for another design');
});
test('the page asks for the air only for the trial on the ground, and never hands a battle in space the editor’s figures of a vehicle',async()=>{
 const cut=(a,b)=>{const i=app.indexOf(a),j=app.indexOf(b,i+a.length);assert.ok(i>=0&&j>i,a);return app.slice(i,j);};
 const run=async(opts,cls)=>{const s=design('nozzle',cls),x=vm.createContext({C,ship:s,S:C.computeStats(s),asked:[],console:{error(){},warn(){}}});
  vm.runInContext(`const trialMark=()=>{},heavyPage=()=>false,trial={},view={},fleet={mode:'design',assets:new Map()},esc=String,toast=()=>{},loadShow=()=>{},loadHide=()=>{},hideBusyOverlay=()=>{},fleetHash=()=>'h',fleetExampleData=()=>null,trialVehicle=()=>C.shipClassOf(ship).id==='vehicle',
   trialReactorOn=()=>true,trialProfile=()=>({}),trialFigures=()=>({ok:true}),trialEditorKnown=()=>({p:{},stats:S}),YardEngineClient={request(type,o){asked.push(o);throw new Error('stop here');}};`,x);
  vm.runInContext(cut('async function trialStart(','\nfunction trialStop(')+'\n'+cut('function trialModelAsk(','\n'),x);await vm.runInContext('trialStart',x)(opts);assert.equal(x.asked.length,1);return x.asked[0];};
 const ground=await run({},'vehicle');assert.equal(ground.ground,true);assert.equal(ground.profileKnown,true,'the editor holds these');
 const battle=await run({battle:{}},'vehicle');assert.equal(battle.ground,undefined);assert.equal(battle.profileKnown,undefined,'the Worker works out the figures of space');
 const craft=await run({},'starfighter');assert.equal(craft.ground,undefined);assert.equal(craft.profileKnown,true);
 const x=vm.createContext({asked:[]});vm.runInContext(`const trial={ground:true},YardEngineClient={request(type,o){asked.push(o);}};`+cut('function trialModelAsk(','\n'),x);vm.runInContext('trialModelAsk({});trial.ground=false;trialModelAsk({});',x);assert.deepEqual(x.asked.map(o=>o.ground),[true,undefined]);
});
test('the power and heat window says so for a vehicle, in both languages',()=>{
 const note=app.match(/C\.worksInAir\(ship\)\?'<p class="note">([^<]*)<\/p>'/)[1];assert.match(note,/大気圏内/);assert.match(note,/宇宙/);
 const x=vm.createContext({console,navigator:{language:'en-US'}});for(const f of ['js/lang-en.js','js/i18n.js'])vm.runInContext(read(f),x,{filename:f});const en=vm.runInContext('KSI18n.t('+JSON.stringify(note)+')',x);assert.doesNotMatch(en,/[\u3040-\u30ff\u3400-\u9fff]/);assert.match(en,/atmosphere/);
});
