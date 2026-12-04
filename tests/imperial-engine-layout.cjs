const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),zlib=require('node:zlib'),assert=require('node:assert/strict'),{test}=require('node:test');
const {propulsionNetworkEvidence,conduitCrossingSurvey}=require('../scripts/audit-ship-examples.cjs');
const root=path.resolve(process.env.KS_TEST_ROOT||path.join(__dirname,'..')),cx=vm.createContext({console,performance});
for(const file of ['data/reference.js','data/imperial2.js','data/user-examples.js','data/fleet.js','js/core.js'])vm.runInContext(fs.readFileSync(path.join(root,file),'utf8'),cx,{filename:file});
const C=vm.runInContext('Core',cx),plain=v=>JSON.parse(JSON.stringify(v)),near=(a,b)=>assert.ok(Number.isFinite(a)&&Math.abs(a-b)<=Math.max(1,Math.abs(b))*1e-8,`${a} != ${b}`);
function fixture(){
 const ship=C.newShip({L:1600,W:1183.6,H:300,start:90/1600,sec:'rect',plan:'rect',bowW:1,bowH:1,stern:1},'ISD shared machinery');ship.parts=[];ship.fits=[];ship.armor={hull:0,cit:0};ship.detail=0;
 ship.parts=[{id:1,k:'gen',c:[433.5,115,0],d:151},...[-1,1].map((sg,i)=>({id:i+2,k:'aux',c:[253,118,sg*290],d:36}))];ship.nextId=4;
 for(const [d,mouth,rating,rows,label]of [[112,54,8.874516193012107e23,[[136.8,-233.6],[136.8,0],[136.8,233.6]],'主イオン機関・ベル型ノズル'],[55.7,79,1.0915815930223888e23,[[92.9,-116.6],[180.6,-116.6],[92.9,116.6],[180.6,116.6]],'上下二段の補助イオン機関']]){
  const nozzleLength=C.engineBaseline('internal',d,'nozzleLength');for(const [y,z]of rows)ship.parts.push({...C.equipmentOptions('internalTurbine'),id:ship.nextId++,k:'engine',label,c:[mouth+nozzleLength/2,y,z],d,nozzleLength,dir:[-1,0,0],reactor:1,busFeed:true,propulsionModelVersion:1,ratedInputW:rating,driveProfileId:'standard',machineryGradeId:'advanced',machineryLengthM:15,machineryRadiusM:30,machineryOffsetM:nozzleLength/2});
 }
 return ship;
}
function fitted(){const ship=fixture(),before=plain(ship.parts.filter(p=>p.k==='engine')),power=ship.parts.filter(C.isReactor).reduce((n,p)=>n+C.reactorPower(p),0),result=C.refitShipPropulsion(ship,'imperial');return{ship,before,power,result,cores:ship.parts.filter(p=>p.k==='engineCore'),nozzles:ship.parts.filter(p=>p.k==='engine')};}
function savedSharedDesign(key){const stage=process.env.KS_SHARED_ENGINE_STAGE_PREFIX,file=stage?path.join(stage+'-'+key,'blueprints',key+'.json'):path.join(root,'assets/source',key+'-shared-core-factory-blueprints',key+'.json.gz'),bytes=fs.readFileSync(file);return JSON.parse(file.endsWith('.gz')?zlib.gunzipSync(bytes):bytes);}
function auxiliariesBetweenMainRuns(ship,drive){
 const nozzles=ship.parts.filter(p=>p.k==='engine'),owner=ship.parts.find(p=>p.k==='engineCore'&&nozzles.filter(q=>q.machineryId===p.id).length===3),primary=nozzles.filter(p=>p.machineryId===owner.id),center=primary.find(p=>Math.abs(p.c[2]-owner.c[2])<1e-6),central=drive.routes.find(r=>r.nozzleId===center.id),atX=(route,x)=>{for(const seg of route.segments){const dx=seg.b[0]-seg.a[0];if(Math.abs(dx)<1e-8||x<Math.min(seg.a[0],seg.b[0])-1e-6||x>Math.max(seg.a[0],seg.b[0])+1e-6)continue;return C.add(seg.a,C.mul(C.sub(seg.b,seg.a),(x-seg.a[0])/dx));}assert.fail(route.id+' must cross the auxiliary body slab');};
 for(const core of ship.parts.filter(p=>p.k==='engineCore'&&nozzles.some(n=>n.machineryId===p.id&&!primary.includes(n)))){const side=Math.sign(core.c[2]),outer=drive.routes.find(r=>primary.some(n=>n.id===r.nozzleId&&Math.sign(n.c[2])===side)),lo=core.c[0]-core.length/2,hi=core.c[0]+core.length/2,xs=[lo,core.c[0],hi,...[...central.path,...outer.path].map(p=>p[0]).filter(x=>x>lo&&x<hi)];
  for(const x of xs){const innerAt=atX(central,x),outerAt=atX(outer,x);assert.ok(side*(core.c[2]-innerAt[2])>core.d/2+central.radius,'the complete auxiliary body stays outside the central shaft at x='+x);assert.ok(side*(outerAt[2]-core.c[2])>core.d/2+outer.radius,'the complete auxiliary body stays inside the outer main shaft at x='+x);}
 }
}

test('the ordinary ISD machinery recipe has one large main body and two independent paired auxiliary bodies',()=>{
 const {ship,before,power,result,cores,nozzles}=fitted(),main=nozzles.filter(p=>/主イオン/.test(p.label)),aux=nozzles.filter(p=>/補助/.test(p.label));assert.equal(cores.length,3);assert.equal(result.engines.length,3);assert.equal(main.length,3);assert.equal(aux.length,4);
 const owner=p=>C.engineOwner(p,ship),mainCore=owner(main[0]);assert.ok(main.every(p=>owner(p)===mainCore));assert.equal(mainCore.c[1],155);assert.equal(mainCore.c[2],0);near(mainCore.d,242);near(mainCore.length,140);near(mainCore.c[0],286);assert.ok(mainCore.c[0]+mainCore.length/2<ship.parts.find(p=>p.id===1).c[0]-75.5,'the complete main cylinder is aft of the main reactor');
 const auxOwners=[];for(const sg of [-1,1]){const pair=aux.filter(p=>Math.sign(p.c[2])===sg),core=owner(pair[0]);assert.ok(pair.every(p=>owner(p)===core));assert.notEqual(core,mainCore);auxOwners.push(core);near(core.c[1],136.75);near(core.c[2],sg*55);near(core.c[0],200.5);near(core.d,70);near(core.length,20);assert.ok(core.c[0]+core.length/2<mainCore.c[0]-mainCore.length/2,'the auxiliary cylinders clear the full main body');}
 assert.notEqual(auxOwners[0],auxOwners[1]);near(auxOwners[0].c[0],auxOwners[1].c[0]);assert.equal(result.ordinary,true);near(result.inputW,cores.reduce((n,p)=>n+p.ratedInputW,0));assert.notEqual(result.inputW,before.reduce((n,p)=>n+p.ratedInputW,0),'old nozzle nameplate input cannot replace real ordinary machinery volume');near(ship.parts.filter(C.isReactor).reduce((n,p)=>n+C.reactorPower(p),0),power);
 for(const core of cores){const outlets=nozzles.filter(p=>owner(p)===core),requested=outlets.reduce((n,p)=>n+p.nozzleShare,0);near(core.ratedInputW,requested);near(core.ratedInputW,C.partVolume(core)*C.PROPULSION.referenceInputDensity);assert.equal(core.machineryGradeId,'standard');near(C.resolveEngineSpec(core,ship).densityFactor,1);assert.equal(C.resolveEngineSpec(core,ship).valid,true);const axis=C.norm(core.dir),fr=C.frameAxis(axis);for(let slab=0;slab<=8;slab++)for(const radial of [0,.5,1])for(let angle=0;angle<64;angle++){const phi=angle*Math.PI/32,q=C.add(core.c,C.add(C.mul(axis,(slab/8-.5)*core.length),C.add(C.mul(fr.v,core.d/2*radial*Math.cos(phi)),C.mul(fr.w,core.d/2*radial*Math.sin(phi)))));assert.equal(C.insideOriginalEnvelope(ship,q),true,'the complete ordinary cylinder must fit the actual envelope');}assert.equal(C.insideOriginalEnvelope(ship,core.c),true);for(const other of ship.parts.filter(p=>p!==core&&p.k!=='engine'))assert.equal(C.overlapParts(core,other),false,'fixed bodies and reactors have disjoint occupied volume');}
 for(const nozzle of nozzles){const old=before.find(p=>p.id===nozzle.id);assert.deepEqual(plain(nozzle.c),old.c);near(nozzle.d,old.d);near(nozzle.nozzleLength,old.nozzleLength);assert.equal(C.engineVented(ship,nozzle),true);assert.equal(C.resolveEngineSpec(nozzle,ship).valid,true);}
 const requests=C.buildPropulsionRequests(nozzles.map(p=>C.resolveEngineSpec(p,ship)));near(requests.reduce((n,p)=>n+p.requestedInputW,0),result.inputW);assert.equal(new Set(requests.map(p=>p.machineryId)).size,3,'seven outlets cannot duplicate the three bodies upstream input');
});

test('three real electrical inputs feed seven independent mechanical routes and survive saving',()=>{
 const {ship,cores,nozzles,result}=fitted();ship.links=cores.map(core=>({kind:'power',from:'p'+core.reactor,to:'p'+core.id,cap:core.feedCapacityW}));
 const feed=C.engineTransmission(ship),drive=C.engineDriveRoutes(ship);assert.equal(feed.routes.length,3);assert.equal(drive.routes.length,7);assert.equal(C.engineMachineryPaths(ship).length,0,'separate outlets cannot create implicit duplicate bodies');
 for(const route of feed.routes){assert.equal(route.ok,true,route.id+': '+route.reason);assert.equal(route.limited,false);near(route.capacityW,route.requestedCapacityW);assert.ok(route.capacityW>=cores.find(p=>'p'+p.id===route.to).ratedInputW);near(route.efficiency,Math.exp(-C.ENGINE_FEED_LOSS_PER_M*route.length));}
 for(const nozzle of nozzles){const route=drive.routes.find(r=>r.nozzleId===nozzle.id),core=C.engineOwner(nozzle,ship),outlets=nozzles.filter(p=>p.machineryId===core.id).length;assert.ok(route);assert.equal(route.coreId,nozzle.machineryId);assert.equal(route.ok,true,route.id+': '+route.reason);assert.equal(route.limited,false);near(route.capacityW,route.requestedCapacityW);near(route.capacityW,core.ratedInputW*.95/outlets);near(route.efficiency,1);}
 for(const [network,kind]of [[feed,'electrical'],[drive,'mechanical']]){const evidence=propulsionNetworkEvidence(C,ship,network,kind);assert.equal(evidence.independentOutsideSamples,0);assert.equal(evidence.independentHardObstacleIds.length,0);assert.equal(evidence.externalEntryFailures.length,0);assert.equal(evidence.terminalContactFailures.length,0);assert.equal(evidence.volumeConsistent,true);}
 assert.equal(conduitCrossingSurvey(C,ship,{routes:[...feed.routes,...drive.routes]}).crossings.length,0,'physical electrical and mechanical housings cannot cross outside their real terminals');
 const saved=plain(C.serialize(ship)),loaded=C.deserialize(saved);assert.equal(loaded.parts.filter(p=>p.k==='engineCore').length,3);for(const p of loaded.parts.filter(p=>p.k==='engine'))assert.equal(C.engineOwner(p,loaded).id,nozzles.find(q=>q.id===p.id).machineryId);near(loaded.parts.filter(p=>p.k==='engineCore').reduce((n,p)=>n+p.ratedInputW,0),result.inputW);assert.ok(saved.parts.every(p=>p.id>0),'generated transport geometry is not authored machinery');
});

// v24 Each Onager nozzle has its own engine body directly forward of it, on its axis, so every drive shaft is
// a short straight run (docs/engine-layout-v24.md). The earlier shared main body sat by the reactor 400 m
// forward and three of its shafts could not be routed.
test('the actual Onager machinery puts one engine body directly forward of each of its five nozzles',()=>{
 const ship=C.SHIP_EXAMPLES.onager.build(),originalPower=ship.parts.filter(C.isReactor).reduce((n,p)=>n+C.reactorPower(p),0),guns=ship.parts.filter(p=>p.k==='sbeam'),payload=C.publicJSON(guns),geometry=C.publicJSON({hull:ship.hull,cuts:ship.cuts,subs:ship.subs,solidCuts:ship.solidCuts,parts:ship.parts.filter(C.isShapePart)}),outlets=ship.parts.filter(p=>p.k==='engine').map(p=>({id:p.id,d:p.d,mouth:C.add(p.c,C.mul(C.norm(p.dir),C.partDims(p).l/2))}));ship.reference='onager';
 const result=C.refitShipPropulsion(ship,'onager'),cores=ship.parts.filter(p=>p.k==='engineCore'),nozzles=ship.parts.filter(p=>p.k==='engine');
 assert.equal(cores.length,5);assert.equal(nozzles.length,5);
 for(const nozzle of nozzles){const core=C.engineOwner(nozzle,ship);assert.ok(core&&core.k==='engineCore');assert.equal(nozzles.filter(p=>p.machineryId===core.id).length,1);near(core.c[1],nozzle.c[1]);near(core.c[2],nozzle.c[2]);near(core.d,nozzle.d);
  const throat=nozzle.c[0]+C.partDims(nozzle).l/2,rear=core.c[0]-core.length/2;assert.ok(rear>=throat-1e-6&&rear-throat<30,'engine body '+core.id+' starts within 30 m forward of its nozzle throat ('+(rear-throat)+' m)');}
 assert.equal(C.publicJSON(guns),payload);near(ship.parts.filter(C.isReactor).reduce((n,p)=>n+C.reactorPower(p),0),originalPower);assert.equal(C.publicJSON({hull:ship.hull,cuts:ship.cuts,subs:ship.subs,solidCuts:ship.solidCuts,parts:ship.parts.filter(C.isShapePart)}),geometry);
 for(const nozzle of nozzles){const old=outlets.find(p=>p.id===nozzle.id);near(nozzle.d,old.d);const mouth=C.add(nozzle.c,C.mul(C.norm(nozzle.dir),C.partDims(nozzle).l/2));for(let axis=0;axis<3;axis++)near(mouth[axis],old.mouth[axis]);}
 const drive=C.engineDriveRoutes(ship);assert.equal(drive.routes.length,5);for(const route of drive.routes){assert.equal(route.ok,true,route.id+': '+route.reason);assert.ok(route.length<40,route.id+' is a short shaft ('+route.length+' m)');}
 const S=C.computeStats(ship);assert.equal(S.engineShaftBroken,0);assert.equal(S.floating||0,0);assert.ok(result.inputW>0);
});

test('saved actual ISD and Onager designs keep the complete auxiliary bodies between the actual main shaft paths',()=>{
 for(const key of ['imperial','onager']){
  const ship=savedSharedDesign(key),before=C.publicJSON(ship);
  // The worker mirrors this already validated public state with JSON.parse;
  // repeating loader migrations would test a different physical input.
  const feed=C.engineTransmission(ship),drive=C.engineDriveRoutes(ship);auxiliariesBetweenMainRuns(ship,drive);
  for(const route of drive.routes){assert.equal(route.ok,true,route.id+': '+route.reason);assert.equal(route.limited,false,route.id);near(route.capacityW,route.requestedCapacityW);}
  const evidence=propulsionNetworkEvidence(C,ship,drive,'mechanical');assert.equal(evidence.independentOutsideSamples,0);assert.equal(evidence.independentHardObstacleIds.length,0);assert.equal(evidence.terminalContactFailures.length,0);assert.equal(evidence.externalEntryFailures.length,0);assert.equal(conduitCrossingSurvey(C,ship,{routes:[...feed.routes,...drive.routes]}).crossings.length,0);assert.equal(C.publicJSON(ship),before,'routing keeps nozzle mouths, poses and all authored public fields unchanged');
 }
});

test('renaming the actual Onager main body and outer nozzles preserves every physical shaft route',()=>{
 const ship=savedSharedDesign('onager'),nozzles=ship.parts.filter(p=>p.k==='engine'),body=ship.parts.find(p=>p.k==='engineCore'&&nozzles.filter(q=>q.machineryId===p.id).length===3),outer=nozzles.filter(p=>p.machineryId===body.id&&Math.abs(p.c[2]-body.c[2])>body.d),geometry=()=>{const net=C.engineDriveRoutes(ship);return plain({routes:net.routes,parts:net.parts,volume:net.volume,length:net.length,mass:net.massTonnes,cost:net.cost,powerLinks:net.powerLinks});},baseline=geometry();assert.equal(outer.length,2);
 for(const [p,label]of [[body,'主機A'],[outer[0],'右舷ノズルA'],[outer[1],'左舷ノズルA']]){p.label=label;const authored=C.publicJSON(ship),actual=geometry();assert.deepEqual(actual,baseline,'cosmetic name changes preserve paths, radii, capacities, occupied volume and cost');auxiliariesBetweenMainRuns(ship,C.engineDriveRoutes(ship));assert.equal(C.publicJSON(ship),authored,'routing cannot change nozzle poses or authored fields after renaming');}
});

test('historical saved engine bodies retain their authored geometry, ratings and ownership when loaded',()=>{
 for(const key of ['imperial','onager']){
  const raw=savedSharedDesign(key),before=plain(raw),loaded=C.deserialize(plain(raw)),roundtrip=C.serialize(loaded),fields=['id','k','c','d','dir','length','nozzleLength','machineryId','nozzleShare','ratedInputW','driveProfileId','machineryGradeId','machineryLengthM','machineryRadiusM','machineryOffsetM','feedCapacityW'];
  for(const original of before.parts.filter(p=>p.k==='engine'||p.k==='engineCore')){
   const restored=loaded.parts.find(p=>p.id===original.id),saved=roundtrip.parts.find(p=>p.id===original.id);assert.ok(restored);assert.ok(saved);
   for(const field of fields)if(Object.hasOwn(original,field)){assert.deepEqual(plain(restored[field]),original[field],key+' loaded '+original.id+'.'+field);assert.deepEqual(plain(saved[field]),original[field],key+' saved '+original.id+'.'+field);}
   if(original.k==='engine')assert.equal(C.engineOwner(restored,loaded).id,original.machineryId,'loader cannot refit a historical shared body into current factory hardware');
  }
  assert.deepEqual(plain(raw),before,'the immutable historical input is never rewritten');
 }
});
