'use strict';
/* 2026-12-23 #192 (user「反応炉は基本車両には搭載しない方針で」): a design that carries no reactor runs on its charging zones. They feed its drives, guns and
   services; what they give is taken off what they hold; an empty store is a loss of power, and docking fills it. How much they give is ours: the full store over
   an hour, the endurance the user set for the ships' fuel (2026-12-21「全力運転の時間を揃える」「むしろISDの方を全力運転1時間に合わせて」). It goes by what the
   design holds, not by its class. Spec: docs/vehicle-design-2026-12-22.md, docs/charge-zone-main-gun-2026-12-19.md. */
const test=require('node:test'),assert=require('node:assert/strict'),path=require('path');
const root=path.resolve(process.env.KS_TEST_ROOT||path.join(__dirname,'..')),{C}=require(path.join(root,'scripts/update-ship-examples.cjs')).loadRuntime(root);
const plain=x=>JSON.parse(JSON.stringify(x)),near=(a,b,e=1e-9,m='')=>assert.ok(Math.abs(a-b)<=Math.max(1e-12,Math.abs(b))*e,`${m} ${a} != ${b}`),HOUR=3600;
const codes=S=>S.warnings.map(w=>w.code),texts=S=>S.warnings.map(w=>w.text).join('\n');
// A vehicle 10 m long and 2.8 m high (lower than one 4 m deck) with an engine astern; its power is a charging box, a placed charging part or a reactor.
function speeder({box=[3,2,1.6],at=[5.5,1.4,0],zoning='decks',reactor=false,cls='vehicle'}={}){
 const s=C.newShip({...C.HULLS.block,L:10,W:5,H:2.8},'Speeder',cls);s.zoning=zoning;if(zoning==='parts')s.zoningVersion=1;
 s.parts=[{id:2,k:'engine',c:[-.5,1.4,0],d:1,nozzleLength:1,bodyLength:2,bodyRadius:.52,...(reactor?{reactor:1}:{}),dir:[-1,0,0]}];
 if(reactor)s.parts.push({id:1,k:'gen',c:[6,1.4,0],d:1.2},{id:4,k:'fuel',c:[8,1.4,0],d:1});
 if(box)s.parts.push({id:3,k:zoning==='parts'?'chargeStore':'zoneCharge',c:at,d:Math.cbrt(box[0]*box[1]*box[2]),room:box});
 s.nextId=5;return s;}
// A gunship of 300 m with a drawn charging zone and a turbolaser; with a reactor or without.
function gunship(reactor){const s=C.newShip({L:300,W:120,H:80,sec:'rect',plan:'rect'},'Gunship');s.parts=reactor?[{id:1,k:'gen',c:[200,40,0],d:20},{id:2,k:'fuel',c:[200,40,30],d:5}]:[];s.fits=[{id:3,k:'triple40',p:[100,80,0],a:2,ped:0,base:0,low:0,float:false}];s.nextId=4;
 const a=C.zoneSplit(s,1,0,150);C.zoneSetKind(s,a.ids[0],'charge');const t=C.zoneSplit(s,a.ids[1],0,270);C.zoneSetKind(s,t.ids[1],'storage');C.zoneSetContents(s,t.ids[1],{gas:1});const S=C.settleDeckHeat(s);return {s,S,p:C.fleetProfile(S,'g',s)};}
const boat=(()=>{let g;return ()=>g||(g=gunship(false));})();
// Two units six kilometres apart: the first fires, the second holds its fire.
function duel(pa,pb,{steps=80,dt=.25,store=1,each=null}={}){pa=plain(pa);pb=plain(pb);for(const q of [pa,pb]){q.systems=q.systems||{};q.systems.laserGasSeconds=1e6;}
 if(store!==1){pa.fuel.capacityJ*=store;pa.fuel.parts=pa.fuel.parts.map(([i,J])=>[i,J*store]);}
 const a=C.fleetUnit('a','A',pa,0),b=C.fleetUnit('b','B',pb,1);a.pos=[0,0,0];b.pos=[6000,0,0];b.yaw=Math.PI;b.order={...b.order,type:'hold',fire:false};a.order={...a.order,type:'attack',target:'b'};
 const B=C.fleetBattle([a,b],true);B.seed=7;let fired=0,outAt=null;for(let i=0;i<steps;i++){C.fleetTick(B,dt);fired+=a.gunFiredTT||0;if(a.out&&outAt==null)outAt=B.time;each?.(a,B,i);}return {a,b,B,fired,outAt};}

test('without a reactor the charging zones are the plant: the full store over an hour, for any class of design',()=>{
 assert.equal(C.STORE_RUN.fullPowerS,HOUR);
 for(const cls of ['vehicle','fighter']){const s=speeder({cls}),S=C.computeStats(s);
  assert.equal(S.storeRun,true,cls);near(S.mainCharge.m3,3*2*1.6,1e-6,'the box');near(S.mainCharge.J,S.mainCharge.m3*C.MAIN_FEED.ttM3*C.TT,1e-9,'0.05 TT per m³');
  near(S.power,S.mainCharge.J/HOUR,1e-12,'watts');near(S.powerNominal,S.power,1e-12);assert.ok(S.accelG>100&&S.MGLT>10,`${S.accelG} G ${S.MGLT} MGLT`);
  const p=C.fleetProfile(S,s.name,s);assert.equal(p.fuel.basis,'charge-zone');near(p.fuel.capacityJ,S.mainCharge.J,1e-12);near(C.fuelFullPowerSeconds(p.fuel.capacityJ,C.designReactorRatedW(S),0),HOUR,1e-9,'an hour at full power');
  assert.ok(!p.mainStore,'the main guns have no feed of their own beside it');assert.ok(!codes(S).includes('full-power-fuel'));assert.ok(codes(S).includes('store-run'));}
});
test('a bigger zone gives more, and none at all is said once',()=>{
 const a=C.computeStats(speeder({box:[2,1,1]})),b=C.computeStats(speeder());near(b.power/a.power,9.6/2,1e-6);assert.ok(b.accelG>a.accelG&&b.MGLT>a.MGLT);
 const n=C.computeStats(speeder({box:null}));assert.equal(n.power,0);assert.equal(n.storeRun,undefined);assert.equal(n.accelG,0);assert.match(texts(n),/ジェネレーターがありません。充電区画（バッテリー）か反応炉を/);assert.ok(!codes(n).includes('store-run'));
});
test('a box in a hull lower than a deck keeps its own size; of one that sticks out only the part inside counts, and one outside is refused',()=>{
 near(C.computeStats(speeder()).mainCharge.m3,9.6,1e-6);const out=C.computeStats(speeder({at:[9.5,1.4,0]}));assert.ok(out.mainCharge.m3>3&&out.mainCharge.m3<7,String(out.mainCharge.m3));
 // Placed as the page places it: the box keeps its size (it was refused before: it was stood on a whole deck of 4 m, which such a hull has no room for).
 const place=c=>{const s=Object.assign(C.newShip({...C.HULLS.block,L:10,W:5,H:2.8},'Low','vehicle'),{zoning:'decks'}/* 2026-12-23 #199: a vehicle has none unless its designer picks them; the box belongs to a design with decks */),hull=C.ensurePrimaryHull(s,{newDesign:true});s._cache=null;const r=C.preparePlacementDraft(s,{id:-1,k:'zoneCharge',c,d:Math.cbrt(2),room:[2,1,1]},{mode:'direct',hostId:hull.id,geometryRevision:1,placementModelVersion:C.PLACEMENT_MODEL_VERSION});assert.ok(r.ok,JSON.stringify(r.error||r.code||''));const p={...r.part,id:s.nextId++};s.parts.push(p);s._cache=null;C.snapDeckParts(s);return {s,p,g:plain(C.refreshPlacementGeometry(s))};};
 for(const [c,m3] of [[[5,1.4,0],2],[[9.5,1.4,0],1.5]]){const {s,p,g}=place(c);assert.deepEqual(g.failed,[]);assert.deepEqual(plain(p.room),[2,1,1]);near(C.computeStats(s).mainCharge.m3,m3,1e-6);}
 const {s:far,g}=place([5,30,0]);assert.equal(g.failed[0]?.code,'empty-shape');const S=C.computeStats(far);assert.equal(S.power,0);assert.match(texts(S),/区画の箱が船内にかかっていません/);
});
test('a charging part without decks is a plant too; the kind of zone the design does not use is named',()=>{
 const S=C.computeStats(speeder({zoning:'parts'}));assert.equal(S.storeRun,true);near(S.power,9.6*C.MAIN_FEED.ttM3*C.TT/HOUR,1e-6);assert.ok(!codes(S).includes('charge-zoning'));
 const box=speeder({zoning:'parts',box:null});box.parts.push({id:3,k:'zoneCharge',c:[5.5,1.4,0],d:2,room:[2,2,2]});const Sb=C.computeStats(box);assert.equal(Sb.power,0);assert.match(texts(Sb),/「区画化しない」設計では働きません/);
 const part=speeder({box:null});part.parts.push({id:3,k:'chargeStore',c:[5.5,1.4,0],d:2,room:[2,2,2]});const Sp=C.computeStats(part);assert.equal(Sp.power,0);assert.match(texts(Sp),/「構造物の区画」で「充電区画」を選//* 2026-12-30 expectation changed (user「箱は置けなくする」): it names the setting to use now, no longer the box */);
});
test('a design with a reactor is as before: its zones feed the main guns alone',()=>{
 const s=speeder({reactor:true}),S=C.computeStats(s);assert.ok(S.mainCharge.J>0);for(const k of ['storeRun','storePower','storePlant','powerNominal'])assert.equal(S[k],undefined,k);
 const p=C.fleetProfile(S,s.name,s);assert.equal(p.fuel.basis,'installed-reactant-volume');assert.ok(p.mainStore?.tt>0);assert.equal(C.storePlant(s).length,0);assert.ok(!(p.grid.domains||[]).some(d=>(d.sources||[]).some(q=>q.store)));
 // One that gives nothing (no tank) is still a design with a reactor: nothing takes its place.
 const dry=speeder({reactor:true});dry.parts=dry.parts.filter(q=>q.k!=='fuel');assert.equal(C.computeStats(dry).storeRun,undefined);
});
test('a store raises no field: no shield, and a generator without a reactor is named',()=>{
 const {S,p}=boat();assert.equal(S.shieldCapacity||0,0);assert.equal(p.shieldCapacity||0,0);assert.doesNotMatch(texts(S),/シールド発生器がありません/);
 const s=speeder();s.parts.push({id:9,k:'shield',c:[2.6,1.4,0],d:.8});s.nextId=10;assert.match(texts(C.computeStats(s)),/反応炉がないため、シールドは張れません/);
});
test('in battle what is used is what was given: no conversion heat, and the guns fire as with a reactor',()=>{
 const {S,p}=boat(),x=duel(p,p,{steps:80}),f=x.a.fuelState,h=x.a.ht;
 assert.ok(x.fired>0);near(f.fuelEnergyJ,h.actualGeneratedElectricalJ,1e-9,'the ledger');assert.equal(h.reactorHeatJ||0,0);assert.ok(!x.a.out);
 const g=C.shipFuelGauge(x.a);assert.equal(g.store,true);near(g.share,1-f.fuelEnergyJ/S.mainCharge.J,1e-9);near(g.reactorW,S.power,1e-9);
});
test('an empty store is a loss of power whatever the step, and docking brings the unit back',()=>{
 const {p}=boat(),store=300*C.TT/p.fuel.capacityJ;
 for(const dt of [.25,1]){const x=duel(p,p,{steps:Math.round(40/dt),dt,store});assert.equal(x.a.out,'電源喪失');assert.ok(x.outAt>5&&x.outAt<40,String(x.outAt));near(x.a.fuelState.fuelEnergyJ,x.a.fuelState.capacityJ,2e-5,'nothing beyond the store');assert.equal(C.shipElectricalAvailableW(x.a),0);
  if(dt===.25){x.a.fuelState.fuelEnergyJ=0;for(let i=0;i<8;i++)C.fleetTick(x.B,dt);assert.ok(!x.a.out,'refilled');assert.ok(C.shipElectricalAvailableW(x.a)>0);}}
});
test('a broken room takes its share of the output and of what was held',()=>{
 const {S,p}=boat(),at=p.fuel.parts[0][0];assert.equal(p.modules[at].k,'capacitor');let before,after,gone;
 duel(p,p,{steps:64,each:(a,B,i)=>{const f=a.fuelState;if(i===39){before=[f.capacityJ,f.fuelEnergyJ];a.mods[at]=.5;}if(i===41)after=[f.capacityJ,f.fuelEnergyJ,C.shipElectricalAvailableW(a)];if(i===50)a.mods[at]=0;if(i===53)gone=[f.capacityJ,C.shipElectricalAvailableW(a),a.out];}});
 near(after[0],before[0]/2,1e-9,'half the store');near(after[2],S.power/2,1e-6,'half the output');near(1-after[1]/after[0],1-before[1]/before[0],2e-3,'the share left');assert.deepEqual(gone,[0,0,'電源喪失']);
});
test('the spare output of solar panels goes into the store',()=>{
 const s=C.newShip({L:200,W:60,H:40,plan:'rect',sec:'rect'},'Solar');s.parts=[{id:3,k:'zoneCharge',c:[60,20,0],d:10,room:[10,10,10]}];s.fits=[];s.nextId=10;assert.ok(C.placePart(s,'solarPanel',[100,21,0],[20,40,.1]));
 const S=C.computeStats(s);assert.ok(S.storeRun&&S.solarPower>0);near(S.power,S.storePower+S.solarPower,1e-9);near(S.powerNominal,S.power,1e-12);near(C.designReactorRatedW(S),S.storePower,1e-9,'the store alone runs down');
 const u=C.fleetUnit('a','A',plain(C.fleetProfile(S,s.name,s)),0),B=C.fleetBattle([u],true);C.fleetTick(B,.25);const f=u.fuelState,row=k=>u.propulsion.power.sources.find(q=>q.reactor===k);
 f.fuelEnergyJ=f.capacityJ/2;const a=f.fuelEnergyJ;for(let i=0;i<8;i++)C.fleetTick(B,.25);const used=row(true).drawW,spare=row(false).availableW-row(false).drawW;assert.ok(used>0,'the zone feeds the hull, though the panel stands nearer to its middle');near(spare,S.solarPower,1e-9);near(f.fuelEnergyJ-a,(used-spare)*2,1e-6,'what the hull takes less what the panel gives');
 // More sun than the hull takes: it fills, and never beyond full.
 const p=plain(C.fleetProfile(S,s.name,s)),sun=used*3/S.solarPower;for(const d of p.grid.domains)for(const q of d.sources)if(!q.store)q.P*=sun;const v=C.fleetUnit('b','B',p,0),D=C.fleetBattle([v],true);C.fleetTick(D,.25);const g=v.fuelState;g.fuelEnergyJ=g.capacityJ*.01;for(let i=0;i<12;i++){const b=g.fuelEnergyJ;C.fleetTick(D,.25);assert.ok(g.fuelEnergyJ<b||b===0,'it fills');assert.ok(g.fuelEnergyJ>=0);}
});
test('a consumer takes the zone it names, else the nearest; a save keeps the design\'s figures',()=>{
 const s=speeder({box:[1.5,2,1.6],at:[4,1.4,0]});s.parts.push({id:5,k:'zoneCharge',c:[8,1.4,0],d:1.7,room:[1.5,2,1.6]});s.nextId=6;const S=C.computeStats(s),rooms=C.storePlant(s);assert.equal(rooms.length,2);
 const e=s.parts.find(p=>p.k==='engine'),nearest=C.plantFor(s,e);assert.ok(nearest.c[0]<6);const other=rooms.find(r=>r.id!==nearest.id);assert.equal(C.plantFor(s,{...e,reactor:other.id}).id,other.id);assert.equal(C.plantFor(s,{...e,reactor:0}),null,'none on purpose');
 const t=C.deserialize(plain(C.serialize(s))),T=C.computeStats(t);for(const k of ['power','accelG','MGLT','mass'])near(T[k],S[k],1e-9,k);
});
test('the page takes the rooms from the Worker\'s figures and measures none itself',()=>{
 const s=speeder(),S=plain(C.computeStats(s)),page=C.deserialize(plain(C.serialize(s)));page._client=true;assert.equal(C.storePlant(page).length,0);
 C.adoptStorePlant(page,S.storePlant);const r=C.storePlant(page);assert.equal(r.length,1);near(C.electricalSourcePower(r[0]),S.power,1e-12);assert.equal(C.plantFor(page,page.parts.find(p=>p.k==='engine')).id,S.storePlant[0].id);
 C.adoptStorePlant(page,undefined);assert.equal(C.storePlant(page).length,0,'figures without any clear them');
});
// 2026-12-23 #194 (user「ATATのエネルギーセルはこのサイズなので」, the cell of the AT-AT being about 1.0 × 1.0 × 0.6 m in a hull 6 m high).
function walker({L=14,H=6,box=[1,1,.6],at=[4,2.3,0],legs=true,engine=false,deck=null}={}){
 const s=C.newShip({...C.HULLS.block,L,W:6,H},'Walker','vehicle');s.zoning='decks';/* 2026-12-23 #199: these tests are of boxes and decks */s.parts=[];if(legs)for(const x of [3,11])for(const z of [1,-1])s.parts.push({id:s.nextId++,k:'actuator',c:[x,1,z*3.2],s:[1.6,1.6,.8],form:'cylinder',taper:0,exterior:true,surfaceNormal:[0,0,z]});
 if(engine)s.parts.push({id:s.nextId++,k:'engine',c:[-.5,2,0],d:1,nozzleLength:1,bodyLength:2,bodyRadius:.52,dir:[-1,0,0]});
 const p={id:s.nextId++,k:'zoneCharge',c:at,d:Math.cbrt(box[0]*box[1]*box[2]),room:box,...(deck||{})};s.parts.push(p);return {s,p};}
test('a charging box keeps its own height and place in a hull of several decks, and stands on the decks when told to',()=>{
 const {s,p}=walker();assert.equal(C.deckFrame(s).n>1,true,'the hull is higher than one deck');assert.equal(C.snapDeckParts(s),0);assert.deepEqual(plain([p.c,p.room]),[[4,2.3,0],[1,1,.6]]);assert.equal(p.deckSpan,undefined);
 near(C.computeStats(s).mainCharge.m3,.6,1e-4,'the box as it was drawn');const t=C.deserialize(plain(C.serialize(s))),q=t.parts.find(x=>x.k==='zoneCharge');assert.deepEqual(plain([q.c,q.room]),[[4,2.3,0],[1,1,.6]],'a save keeps it');
 // Told to (甲板にそろえる; a box saved before is so): a whole deck, as the hangar and storage boxes always stand.
 const F=C.deckFrame(s),{s:u,p:d}=walker({deck:{deckBase:0,deckSpan:1}});assert.equal(C.snapDeckParts(u),1);near(d.room[2],F.pitch,1e-12);near(d.c[1],F.y0+F.pitch/2,1e-12);
 const {s:v}=walker(),h={id:v.nextId++,k:'zoneStorage',c:[8,2.3,0],d:1,room:[1,1,.6]};v.parts.push(h);C.snapDeckParts(v);assert.equal(h.deckSpan,1,'a storage box takes the deck it stands nearest, as before');
});
test('a design on legs or wheels alone draws no attitude power for its mass; with a nozzle, or without either, as before',()=>{
 const on=C.computeStats(walker().s),fly=C.computeStats(walker({engine:true}).s),box=C.computeStats(walker({legs:false}).s);
 assert.equal(on.draw.attitude,0);assert.ok(on.power>0);near(box.draw.systems-on.draw.systems,box.draw.attitude,.02,'the standing load is less by it');
 for(const S of [fly,box])near(S.draw.attitude,C.builtInAttitudeW(S.mass),1e-9);
 // The legs turn it: no shortfall of the attitude control is told, however little the store gives.
 near(on.craftSystems.maneuverRatio,1,1e-9);assert.doesNotMatch(texts(on),/姿勢制御/);
 // Thrusters placed on it draw and count as anywhere.
 const {s}=walker();assert.ok(C.placePart(s,'thruster',[7,6,0],[1,1,1]));const T=C.computeStats(s);near(T.thrusters.countedM3,1,1e-9);near(T.draw.attitude,C.THRUSTER.powerWPerM3,1e-9);assert.ok(T.craftSystems.maneuverRatio>1);
});
// 2026-12-24 (physics review)
test('only a vehicle turns on its gear, and only on gear in use: a joint on a station, a wheel on a small craft or a wheel lying loose takes no attitude power away',()=>{
 const own=S=>near(S.draw.attitude,C.builtInAttitudeW(S.mass),1e-9);
 // A battle station with one joint of 2 cm turns its mass by power, as without it.
 const station=joint=>{const s=C.newShip({...C.HULLS.block,L:1200,W:600,H:300},'B','station');s.zoning='parts';s.zoningVersion=1;s.parts=[{id:3,k:'gen',c:[600,100,0],d:60}];if(joint)s.parts.push({id:4,k:'actuator',c:[600,300,0],s:[.02,.02,.02],form:'cylinder',taper:0,exterior:true});s.nextId=5;return C.computeStats(s);};
 const [bare,jointed]=[station(false),station(true)];assert.equal(jointed.runningGear.actuator,1);own(jointed);near(jointed.draw.attitude,bare.draw.attitude,1e-6);
 const car=(cls,y=.3)=>{const s=C.newShip({...C.HULLS.block,L:10,W:5,H:2.8},'V',cls);s.zoning='parts';s.zoningVersion=1;s.parts=[{id:3,k:'chargeStore',c:[5.5,1.4,0],d:Math.cbrt(.6),room:[1,1,.6]}];for(const [i,x,z] of [[4,2,2.6],[5,2,-2.6],[6,8,2.6],[7,8,-2.6]])s.parts.push({id:i,k:'wheel',c:[x,y,z],s:[1.6,1.6,.5],form:'cylinder',taper:0,exterior:true});s.nextId=8;return C.computeStats(s);};
 assert.equal(car('vehicle').draw.attitude,0);own(car('starfighter'));
 // Wheels that have come off the body hold nothing up: they are not among its running gear, and it turns its mass and carries itself by power until they are back on it.
 const s=C.newShip({...C.HULLS.block,L:10,W:5,H:2.8},'V','vehicle');s.zoning='parts';s.zoningVersion=1;const hull=C.ensurePrimaryHull(s,{newDesign:true}),y=hull.c[1];s.parts.push({id:s.nextId++,k:'chargeStore',c:[5.5,y,0],d:Math.cbrt(.6),room:[1,1,.6]});
 const wheels=[[2,1],[2,-1],[8,1],[8,-1]].map(([x,z])=>{const h=C.rayPart([x,y-.6,z*60],[0,0,-z],hull),p={id:s.nextId++,k:'wheel',c:[x,y-.6,h.p[2]+z*.25],s:[1.6,1.6,.5],form:'cylinder',taper:0,host:hull.id},r=C.preparePlacementDraft(s,p,{part:p,partId:p.id,placementModelVersion:C.PLACEMENT_MODEL_VERSION,mode:'surface',parentStructureId:hull.id,hostId:hull.id,hit:{p:h.p,n:h.n},geometryRevision:1});assert.equal(r.ok,true,r.error);s.parts.push(r.part);return r.part;});
 const move=(list,dy)=>{for(const p of list)p.c=[p.c[0],p.c[1]+dy,p.c[2]];C.refreshPlacementGeometry(s);return C.computeStats(s);},gear=(S,n)=>{assert.equal(S.runningGear?.wheel||0,n);if(n)assert.equal(S.draw.attitude,0);else{own(S);assert.ok(S.draw.systems>S.draw.attitude,'and its lift');}};
 gear(move([],0),4);gear(move(wheels.slice(0,1),-9),3);gear(move(wheels.slice(1),-9),0);gear(C.computeStats((t=>{C.refreshPlacementGeometry(t);return t;})(C.deserialize(plain(C.serialize(s))))),0);gear(move(wheels,9),4);
});
test('what a design holds is what the rooms its plant runs on hold: the full store lasts the hour whatever part is out of use',()=>{
 const hour=S=>{assert.equal(S.storeRun,true);near(S.mainCharge.J/S.storePower,HOUR,1e-9);assert.deepEqual(plain(S.mainCharge.rooms.map(r=>r.id)),plain(S.storePlant.map(r=>r.id)));};
 const two=more=>{const s=speeder({zoning:'parts',box:[1,1,.6]});s.parts.push({id:5,k:'chargeStore',c:[3,1.4,0],d:1,room:[1,1,1],...more});s.nextId=6;return C.computeStats(s);};
 const both=two({});hour(both);assert.equal(both.storePlant.length,2);
 const waits=two({surfaceUnplaced:true});hour(waits);assert.deepEqual(plain(waits.storePlant.map(r=>r.id)),[3],'a part that has no place yet gives nothing and holds nothing');near(waits.mainCharge.m3,.6,1e-6);
 const out=two({c:[3,30,0]});hour(out);assert.deepEqual(plain(out.storePlant.map(r=>r.id)),[3]);
 // A part that reaches into a drawn charging zone takes its room from both figures alike.
 const s=speeder({zoning:'decks'});s.parts.push({id:5,k:'sensor',c:[5.5,1.4,0],d:.8});s.nextId=6;hour(C.computeStats(s));
});
test('the editor lays the converter room a cell needs on the decks; where they have no room the warning says so',()=>{
 const heat=T=>plain(T.warnings).filter(w=>w.code==='heat'&&w.text.includes('甲板の熱変換室')).map(w=>w.text),{s}=walker();
 // 2026-12-23 #201 (user「大気圏内は生命維持に必要な電力や排熱もそこまで電力が必要にはならないはず」): a walker makes no heat by standing there any more, so two lasers make it here.
 assert.deepEqual(heat(C.computeStats(s)),[]);for(const z of [1.2,-1.2])assert.ok(!C.placeFit(s,'claserH',[10,6,z],[0,1,0],0,false).err);const S=C.computeStats(s);
 assert.match(heat(S)[0]||'',/^充電区画の最大出力で廃熱 .*甲板の空きへ自動で足します/);const T=C.settleDeckHeat(s);assert.ok(s.deckHeatM3>0);assert.ok(T.deckPlan.heatM3>=T.deckPlan.heatTargetM3-1e-9);assert.deepEqual(heat(T),[],'its heat is dealt with');
 const low=speeder(),L=C.settleDeckHeat(low);assert.equal(L.deckPlan.usableM3,0,'a hull 2.8 m high holds no deck of 4 m');assert.equal(low.deckHeatM3,undefined);const t=heat(L);
 assert.ok(L.heat.presets.reactor.shortfallW>0);assert.equal(t.length,1);assert.match(t[0],/甲板の空きが足りません（甲板 1 層の高さは 4 m）。空きを作るか、区画割の「内部の扱い」で「区画化しない」を選び/);assert.doesNotMatch(t[0],/自動で足します/);
});
test('a craft\'s stored power profile keeps the store, with its design and without',()=>{
 const s=speeder({cls:'fighter'}),S=C.computeStats(s),p=C.craftPowerProfile(s,S);assert.equal(p.fuel.basis,'charge-zone');
 for(const back of [C.cleanCraftPowerProfile(plain(p)),C.cleanCraftPowerProfile(plain(p),C.serialize(s))]){assert.ok(back);assert.deepEqual(plain(back.fuel),plain(p.fuel));assert.ok(back.grid.domains.some(d=>d.sources.some(q=>q.store===true)));}
});
