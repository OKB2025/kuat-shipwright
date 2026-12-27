'use strict';
/* 2026-12-19 #156 charging zone and main guns (user「貯蔵庫や格納庫と同じような区画に充電区画を追加」「任意の種類の砲を「主砲」として任意のタイミングに
   あらかじめ充電された分の給電を開始できる」; answers: 容量「旧充電区画と同じ」(0.05 TT/m³), 「システム設計のタブを作り、主砲や副砲を割り当てる(操作するのは主砲)」,
   充電「余った電力で自動」, 命令「プレイヤーの命令＋AI」, aim「格納庫を持ち航空機と両立する艦と格納庫を少なくして充電区画で砲戦を強化する艦を性格的に分けれるようにしたい」).
   Spec: docs/charge-zone-main-gun-2026-12-19.md. */
const test=require('node:test'),assert=require('node:assert/strict'),path=require('path');
const root=path.resolve(process.env.KS_TEST_ROOT||path.join(__dirname,'..')),{C}=require(path.join(root,'scripts/update-ship-examples.cjs')).loadRuntime(root);
const plain=x=>JSON.parse(JSON.stringify(x)),near=(a,b,e=1e-6,m='')=>assert.ok(Math.abs(a-b)<=Math.max(1e-12,Math.abs(b))*e,`${m} ${a} != ${b}`);
const mk=(gun='triple40')=>{const s=C.newShip({L:300,W:120,H:80,sec:'rect',plan:'rect'},'Charge zone');s.parts=[{id:1,k:'gen',c:[200,40,0],d:20},{id:2,k:'fuel',c:[200,40,30],d:5}];s.fits=[{id:3,k:gun,p:[100,80,0],a:2,ped:0,base:0,low:0,float:false}];s.nextId=4;return s;};
const charged=(s,main=true)=>{const a=C.zoneSplit(s,1,0,150);C.zoneSetKind(s,a.ids[0],'charge');const t=C.zoneSplit(s,a.ids[1],0,270);C.zoneSetKind(s,t.ids[1],'storage');C.zoneSetContents(s,t.ids[1],{gas:1})/* the laser gas every gun needs is in the storage zone (aft of the reactor at x 190-210 m) */;if(main)s.fits[0].gunRole='main';return a.ids[0];};
test('the charging zone is a zone kind, a zone box and a deck code, and takes priority over parts as the hangar and storage zones do',()=>{
 assert.equal(C.ZONE_KINDS.charge.name,'充電区画');assert.equal(C.ZONE_KINDS.charge.part,'chargeStore');assert.equal(C.ZONE_KINDS.charge.priority,true);
 assert.equal(C.ZONE_BOX_PARTS.zoneCharge,'charge');assert.ok(Number.isInteger(C.DECK_CELL.charge));
 assert.equal(C.MAIN_FEED.ttM3,0.05);assert.deepEqual([...C.MAIN_FEED.modes],['auto','on','hold']);
});
test('a charging zone stores 0.05 TT per m³ of its room and is counted as the zone it is',()=>{
 const s=mk(),id=charged(s),S=C.computeStats(s),z=C.zoneReport(s).zones.find(q=>q.id===id);
 assert.ok(z.volume>0);near(S.mainCharge.m3,z.volume,1e-6,'room');near(S.mainCharge.tt,z.volume*0.05,1e-9,'store');near(S.mainCharge.J,S.mainCharge.tt*C.TT,1e-9,'J');
 assert.equal(S.mainGunN,1);near(S.mainGunW,C.FITS.triple40.power,1e-9,'the main gun\'s rated input');
 const n=mk(),Sn=C.computeStats(n);assert.equal(Sn.mainCharge?.tt||0,0,'no zone, no store');assert.equal(Sn.mainGunN||0,0);
});
test('a gun\'s role is saved with the design; a launcher or a point-defence gun cannot be a main gun',()=>{
 assert.equal(C.mainGunEligible({id:9,k:'pd'}),false,'point defence guards against craft and missiles (physics review H)');assert.equal(C.mainGunEligible({id:9,k:'triple40'}),true,'a dual-purpose gun can be a main gun');
 const s=mk();charged(s);s.fits.push({id:4,k:'shipMsl',p:[150,80,0],a:2,ped:0,base:0,low:0,float:false,gunRole:'main'});s.nextId=5;
 assert.equal(C.isMainGun(s.fits[0]),true);assert.equal(C.mainGunEligible(s.fits[1]),false);assert.equal(C.isMainGun(s.fits[1]),false);
 const back=C.deserialize(plain(C.serialize(s)));assert.equal(back.fits.find(f=>f.id===3).gunRole,'main');assert.equal(back.fits.find(f=>f.id===4).gunRole,undefined,'the launcher\'s role is dropped');
 const sub=mk();assert.equal(C.deserialize(plain(C.serialize(sub))).fits[0].gunRole,undefined,'secondary is the default');
});
test('the profile carries the store, what it pours out, the main guns\' rated input and their rated fire; with no charging zone it carries none',()=>{
 const s=mk();charged(s);const S=C.computeStats(s),p=C.fleetProfile(S,'cz',s);
 near(p.mainStore.tt,S.mainCharge.tt,1e-12,'tt');/* 2026-12-27 expectation changed (user「砲はただの蛇口のようなもので実質的な火力は艦そのものの反応炉で基本決まる そしてその供給に任意の砲に対して蓄電が追加されることで短時間の高火力投射が可能になる」): the store pours all it holds into the main guns in MAIN_FEED.burstS; was: the main guns' rated input, now ratedW */near(p.mainStore.W,p.mainStore.tt*C.TT/C.MAIN_FEED.burstS,1e-12,'W: the whole store in burstS');near(p.mainStore.ratedW,C.mainGunInputW(S.mainGunW,p),1e-12,'ratedW: the reactor\'s input, as the mounts draw it (physics review D)');near(C.designMainGunInputW(s,S),p.mainStore.ratedW,1e-12,'the design\'s own figure');assert.deepEqual(p.mainStore.fits,[3]);assert.ok(p.mainStore.parts.length>=1&&p.mainStore.parts.every(([mi,tt])=>mi>=0&&tt>0),'each room is a module');
 assert.ok(['long','mid','close'].some(b=>(p.mainBands?.[b]||[]).some(v=>v>0)),'the main guns\' rated fire');
 const q=C.fleetProfile(C.computeStats(mk()),'none',mk());assert.equal(q.mainStore,undefined);
});
const duel=(mode,steps=120)=>{const s=mk();charged(s);const P=C.fleetProfile(C.computeStats(s),'cz',s),a=C.fleetUnit('a','cz',plain(P),0),b=C.fleetUnit('b','cz',plain(P),1);a.pos=[0,0,0];b.pos=[3000,0,0];b.yaw=Math.PI;
 for(const u of [a,b])u.order={...u.order,type:'hold'};C.setMainFeed(a,mode);C.setMainFeed(b,'hold');const B=C.fleetBattle([a,b],true);B.seed=7;let fired=0,fed=0;const cap=C.mainStoreCapTT(a),start=a.mainStore;
 for(let i=0;i<steps;i++){C.fleetTick(B,.25);fired+=a.gunFiredTT||0;if(a.mainFeeding)fed++;}return {a,b,fired,fed,cap,start};};
test('in battle the store starts full; 給電 adds the store to the main guns\' fire and drains it, 保留 keeps it',()=>{
 const on=duel('on'),hold=duel('hold');
 near(on.start,on.cap,1e-12,'starts full');assert.ok(on.fed>0,'it fed');assert.ok(on.a.mainStore<on.cap,'the store drained');assert.ok(on.fired>hold.fired,`fed fire ${on.fired} > ${hold.fired}`);
 assert.equal(hold.fed,0,'hold never feeds');near(hold.a.mainStore,hold.cap,1e-9,'hold keeps the store');
 const auto=duel('auto');assert.ok(auto.fed>0,'自動 feeds while a main gun bears on an enemy ship');
});
test('spare power charges the store, after the hyperdrive; it never goes past what is left of the rooms',()=>{
 const s=mk();charged(s);const P=C.fleetProfile(C.computeStats(s),'cz',s),u=C.fleetUnit('a','cz',plain(P),0),cap=C.mainStoreCapTT(u);
 u.mainStore=cap/2;u.hyperE=Infinity;const W=C.mainStoreChargeStep(u,1e30,0,1);assert.ok(W>0,'it charged');assert.ok(u.mainStore>cap/2&&u.mainStore<=cap+1e-9);
 u.mainStore=cap;assert.equal(C.mainStoreChargeStep(u,1e30,0,1),0,'full: nothing more');
 u.mainStore=cap/2;assert.equal(C.mainStoreChargeStep(u,1e20,1e20,1),0,'no spare power: no charge');
 const mi=P.mainStore.parts[0][0];u.mods[mi]=0;assert.equal(C.mainStoreCapTT(u),cap-P.mainStore.parts[0][1],'a burnt room loses its share');C.mainStoreSync(u);assert.ok(u.mainStore<=C.mainStoreCapTT(u)+1e-9,'the store is cut to what is left');
});
test('the feed order is validated as the other orders are',()=>{
 const u={order:{}};assert.equal(C.setMainFeed(u,'on'),true);assert.equal(C.mainFeedMode(u),'on');assert.equal(C.setMainFeed(u,'bogus'),false);assert.equal(C.mainFeedMode(u),'on');
 assert.equal(C.mainFeedMode({order:{}}),'auto','auto by default');
});
test('the trial\'s flown ship without gun banks: the feed tops its gun bank from the store, up to the main guns\' rated input, with the firing heat',()=>{
 const s=mk();charged(s);const P=C.fleetProfile(C.computeStats(s),'cz',s),u=C.fleetUnit('a','cz',plain(P),0),cap=C.mainStoreCapTT(u),eta=1/C.weaponInputFactor(u.p);
 C.setMainFeed(u,'hold');assert.equal(C.mainFeedBankStep(u,1e9,true,1),0,'保留: nothing');near(u.mainStore,cap,1e-12);
 C.setMainFeed(u,'auto');assert.equal(C.mainFeedBankStep(u,1e9,false,1),0,'自動 with no main gun firing: nothing');
 C.setMainFeed(u,'on');const h0=u.heat?.e?.weapon||0,add=C.mainFeedBankStep(u,1e9,false,1);
 near(add,P.mainStore.W*C.mainFeedHeatK(u)/C.TT*eta,1e-9,'one second at the rated input, through the heat governor');near(u.mainStore,cap-add/eta,1e-9,'the store pays the input');assert.equal(u.mainFeeding,true);
 if(u.heat?.e)assert.ok(u.heat.e.weapon>h0,'the firing heat');
 assert.equal(C.mainFeedBankStep(u,0,false,1),0,'a full bank takes nothing');
});

// 2026-12-19 #156 physics review (A, C, E, F, G): the feed goes through the heat governor, it stops with no weapon power or laser gas,
// a fed main gun without its own heat store fires the fed charge, and a damaged room loses its share of what the store held.
const unitOf=(mode='on')=>{const s=mk();charged(s);const P=C.fleetProfile(C.computeStats(s),'cz',s),u=C.fleetUnit('a','cz',plain(P),0);C.setMainFeed(u,mode);C.mainStoreSync(u);return {P,u};};
test('the feed\'s rate goes through the heat governor\'s weapon factor; at 0 it does not feed',()=>{
 const {P,u}=unitOf(),eta=1/C.weaponInputFactor(u.p);assert.ok(C.heatProfile(u.p),'the fixture has a heat network');
 u.heatGov={...C.heatGovernor(u),weapon:.5};near(C.mainFeedHeatK(u),.5,1e-12,'K');const add=C.mainFeedBankStep(u,1e9,false,1);near(add,P.mainStore.W*.5/C.TT*eta,1e-9,'half the rated input');
 u.heatGov={...u.heatGov,weapon:0};assert.equal(C.mainFeedOn(u,true),false,'a cut-off governor stops the feed');assert.equal(C.mainFeedBankStep(u,1e9,true,1),0);
});
test('no weapon power or no laser gas: the feed does not start',()=>{
 const a=unitOf().u;assert.equal(C.mainFeedOn(a,true),true);a.laserGas=0;assert.equal(C.mainFeedOn(a,true),false,'out of laser gas');
 const b=unitOf().u;b.p.modules.forEach(m=>{if(m.k==='weapon')m.powerConnected=false;});assert.equal(C.powerFactor(b,'weapon'),0);assert.equal(C.mainFeedOn(b,true),false,'no weapon power');
});
test('a damaged charging room loses its share of what the store held',()=>{
 const {P,u}=unitOf('hold'),cap=C.mainStoreCapTT(u),mi=P.mainStore.parts[0][0];u.mainStore=cap*.8;u.mods[mi]=.5;C.mainStoreSync(u);
 near(u.mainStore,cap*.8*.5,1e-9,'0.8 of the store × the half left, not cut to the new cap only');
 C.mainStoreSync(u);near(u.mainStore,cap*.4,1e-9,'once only');
});
test('a battle\'s mount without a heat store fires what the feed gave it on top of its rated fire, within the heat budget; 保留 does not',()=>{
 const TT=C.TT,mod=(k,part)=>({k,part,port:'p'+part,domain:'main',size:1,share:1,at:.5,powerConnected:true}),modules=[mod('reactor',1),mod('weapon',2),mod('chargeStore',3)];
 const mk2=(mode,heat)=>{const p={name:'feed',hp:1e9,len:100,width:40,height:20,D:0,shieldBuffer:0,reserve:0,wCap:1000,crewNeed:0,maxSpeed:100,accel:1,turnRate:.1,gunArcs:Array(6).fill(0),ionArcs:Array(6).fill(0),modules:plain(modules),energyModel:{version:0},
   propulsion:{version:1,engines:[],massKg:1e9,ratedThrustN:0,ratedAccelMps2:0,accelerationLimitMps2:1e20},
   grid:{P:100*TT,fixed:0,cooling:0,De:0,Ds:0,Dw:40*TT,domains:[{id:'main',P:100*TT,sources:[{moduleIndex:0,P:100*TT}],modules:[0,1,2]}],trunks:[],fixedLoads:[],coolingLoads:[],powerPaths:[{from:'p1',to:'bus',cap:1000*TT,efficiency:1,ok:true},{from:'bus',to:'p2',cap:1000*TT,ok:true},{from:'bus',to:'p3',cap:1000*TT,ok:true}]},
   surface:{mounts:[{id:4,module:1,power:40*TT,capacity:1000,gun:10,ion:0,boltTT:1,band:'mid',arcs:Array(6).fill(1),muzzle:[0,0,0],main:true}],patches:[],devices:[]},mainStore:{tt:500,W:40*TT,fits:[4],parts:[[2,500]]}};
  const u=C.fleetUnit('f','f',p);u.energy=0;u.surfaceBanks={4:5};C.setMainFeed(u,mode);if(heat)u.order={...u.order,heat};C.fleetPowerStep(u,C.fleetSystems(u),{p:{len:10,width:10},pos:[100,0,0],yaw:0},10,1);return u;};
 const on=mk2('on'),hold=mk2('hold');
 near(hold.surfaceLastFire.spent,10,1e-9,'held: its rated fire');assert.equal(hold.mainStore,500);
 /* physics review (2nd, 2026-12-19): the fed charge fires as fed (no fixed × (1 + rateK)); what fires on top of the rated 10 TT is what the store
    paid, and in balanced running the step's weapon heat budget bounds it below the rated input (40 TT in this 1 s step) */
 const fed=on.surfaceLastFire.spent-10,recharged=(on.pw.mainStore||0)*1/C.TT;assert.ok(fed>0&&fed<40,`fed ${fed}`);assert.equal(on.mainFeeding,true);
 assert.equal(recharged,0,'no charge while feeding');near(on.mainStore,500-fed,1e-9,'the store paid what fired on top of the rated fire');near(on.pw.mainFedHeatW,fed*C.TT*C.HEAT.waste.weapon,1e-9,'its firing heat, booked for the charge caps');
 // In full running (order heat 'full') there is no budget: the store's whole flow fires. The store does not charge while it feeds (physics
 // review, 3rd: the plant's spare is not passed straight through it), so it pays that. 2026-12-27 expectation changed (user「砲はただの蛇口」): 500 TT in 60 s, was the gun's rated input of 40 TT.
 const flow=500/C.MAIN_FEED.burstS,full=mk2('on','full');near(full.surfaceLastFire.spent,10+flow,1e-9,'full running: rated fire + what the store pours out');near(full.mainStore,500-flow,1e-9,'full running: the store paid it');assert.equal(full.pw.mainStore||0,0,'no charge while feeding');
});
// Physics review (2nd, 2026-12-19) item 1: on the shared bank the step's fire fraction is what fired over the whole fire asked (the main guns'
// added fire in full), so a heat-cut feed (K < 1) is not reported as full fire while the store pays only K of it.
test('shared bank: a heat-cut feed pays K of the added fire, and the fire fraction counts the whole fire asked',()=>{
 const s=mk();charged(s);const P=C.fleetProfile(C.computeStats(s),'cz',s);assert.ok(!P.surface?.mounts,'the shared-bank path');
 for(const fill of [0,.62]){const u=C.fleetUnit('a','cz',plain(P),0);u.energy=0;C.setMainFeed(u,'on');u.order={...u.order,heat:'full'}/* no balance budget: K alone */;const h=C.heatOf(u);h.qJ=fill*h.capacityJ;
  const K=C.mainFeedHeatK(u),R=10,dt=.25,eta=1/C.weaponInputFactor(u.p),st0=u.mainStore;u._mainFeedShare=.5;if(fill>0)assert.ok(K>0&&K<1,`K ${K}`);else assert.equal(K,1);
  const ret=C.fleetPowerStep(u,C.fleetSystems(u),{p:{len:10,width:10},pos:[1000,0,0],yaw:0},R,dt),input=(u.pw.mainFed||0)*dt/C.TT,mainFull=R*.5*eta*dt;
  near(input*eta,mainFull*K,1e-9,'the store pays K of the added fire');near(st0-u.mainStore+(u.pw.mainStore||0)*dt/C.TT,input,1e-9,'the store drop is the input fed');
  near(ret,u.gunFiredTT/(R*eta*dt),1e-9,'the fire fraction: what fired over the whole fire asked');}
});
// Physics review (3rd, 2026-12-19): the same balance in the strict energy model (eta != 1): the shared bank pays K of the added fire in output
// terms, and a fed mount fires the store's input over its input factor.
test('strict energy model: the feed\'s payment and fire balance on both paths',()=>{
 const s=mk();charged(s);const P={...plain(C.fleetProfile(C.computeStats(s),'cz',s)),energyModel:{version:1,eta:.95}},eta=1/C.weaponInputFactor(P);assert.ok(eta<.99);
 const u=C.fleetUnit('a','cz',plain(P),0);u.energy=0;C.setMainFeed(u,'on');u.order={...u.order,heat:'full'};const h=C.heatOf(u);h.qJ=.62*h.capacityJ;const K=C.mainFeedHeatK(u),R=10,dt=.25,st0=u.mainStore;u._mainFeedShare=.5;
 const ret=C.fleetPowerStep(u,C.fleetSystems(u),{p:{len:10,width:10},pos:[1000,0,0],yaw:0},R,dt),input=(u.pw.mainFed||0)*dt/C.TT;
 near(input*eta,R*.5*eta*dt*K,1e-9,'shared: K of the added fire');near(st0-u.mainStore,input,1e-9,'shared: the store pays the input');near(ret,u.gunFiredTT/(R*eta*dt),1e-9,'shared: fire fraction');
 const TT=C.TT,mod=(k,part)=>({k,part,port:'p'+part,domain:'main',size:1,share:1,at:.5,powerConnected:true});
 const run=mode=>{const p={name:'feed',hp:1e9,len:100,width:40,height:20,D:0,shieldBuffer:0,reserve:0,wCap:1000,crewNeed:0,maxSpeed:100,accel:1,turnRate:.1,gunArcs:Array(6).fill(0),ionArcs:Array(6).fill(0),modules:[mod('reactor',1),mod('weapon',2),mod('chargeStore',3)],energyModel:{version:1,eta:.95},
   propulsion:{version:1,engines:[],massKg:1e9,ratedThrustN:0,ratedAccelMps2:0,accelerationLimitMps2:1e20},
   grid:{P:100*TT,fixed:0,cooling:0,De:0,Ds:0,Dw:40*TT,domains:[{id:'main',P:100*TT,sources:[{moduleIndex:0,P:100*TT}],modules:[0,1,2]}],trunks:[],fixedLoads:[],coolingLoads:[],powerPaths:[{from:'p1',to:'bus',cap:1000*TT,efficiency:1,ok:true},{from:'bus',to:'p2',cap:1000*TT,ok:true},{from:'bus',to:'p3',cap:1000*TT,ok:true}]},
   surface:{mounts:[{id:4,module:1,power:40*TT,capacity:1000,gun:10,ion:0,boltTT:1,band:'mid',arcs:Array(6).fill(1),muzzle:[0,0,0],main:true}],patches:[],devices:[]},mainStore:{tt:500,W:40*TT,fits:[4],parts:[[2,500]]}};
  const v=C.fleetUnit('f','f',p);v.energy=0;v.surfaceBanks={4:5};C.setMainFeed(v,mode);v.order={...v.order,heat:'full'};C.fleetPowerStep(v,C.fleetSystems(v),{p:{len:10,width:10},pos:[100,0,0],yaw:0},10,1);return {v,k:C.weaponInputFactor(p)};};
 const on=run('on'),hold=run('hold');assert.ok(on.k>1.01);near(on.v.surfaceLastFire.spent-hold.v.surfaceLastFire.spent,(500-on.v.mainStore)/on.k,1e-9,'surface: the added fire is the input over the factor');
});
// Physics review (2nd, 2026-12-19) item 2: in balanced running the feed's heat takes only the step's weapon heat budget; it stops before the
// store passes the governor's start. (This test ship has no heat converters: its hotel heat alone keeps filling the store after that, in 保留
// as well, so the check is on the feeding steps.)
test('balanced running: the feed stops before the heat store passes the governor start, with no heat damage while it feeds',()=>{
 const s=mk();charged(s);const P=C.fleetProfile(C.computeStats(s),'cz',s),a=C.fleetUnit('a','cz',plain(P),0),b=C.fleetUnit('b','cz',plain(P),1);a.pos=[0,0,0];b.pos=[3000,0,0];b.yaw=Math.PI;
 for(const u of [a,b])u.order={...u.order,type:'hold'};C.setMainFeed(a,'on');C.setMainFeed(b,'hold');const B=C.fleetBattle([a,b],true);B.seed=7;let steps=0,maxFill=0,minDL=1;
 for(let i=0;i<120;i++){C.fleetTick(B,.25);const h=C.heatOf(a);if(a.mainFeeding){steps++;maxFill=Math.max(maxFill,h.qJ/h.capacityJ);minDL=Math.min(minDL,h.damageLimit??1);}}
 assert.ok(steps>0,'it fed');assert.ok(maxFill<=C.HEAT.governStart+.01,`fill while feeding ${maxFill}`);assert.equal(minDL,1);assert.equal((a.heatGov||{}).mode,'balance');
});
// Physics review (4th, 2026-12-19): once the store is empty, the plant's spare must not charge it while the order would feed (else a charge
// step and a feed step alternate and pass the spare straight to the guns). With the hyperdrive full, the store low, full running and 給電,
// what the guns get from the store over 40 steps is no more than what it held at the start, on both paths.
test('an emptied store is not topped up while the order would feed: no pass-through on either path over 40 steps',()=>{
 for(const st0 of [0,3]){
  const s=mk();charged(s);const P=C.fleetProfile(C.computeStats(s),'cz',s),a=C.fleetUnit('a','cz',plain(P),0),b=C.fleetUnit('b','cz',plain(P),1);a.pos=[0,0,0];b.pos=[3000,0,0];b.yaw=Math.PI;
  for(const u of [a,b])u.order={...u.order,type:'hold',heat:'full'};C.setMainFeed(a,'on');C.setMainFeed(b,'hold');const B=C.fleetBattle([a,b],true);B.seed=7;a.mainStore=st0;
  let chg=0,fedIn=0,feeds=0;for(let i=0;i<40;i++){a.hyperE=Infinity;C.fleetTick(B,.25);chg+=(a.pw?.mainStore||0)*.25/C.TT;fedIn+=(a.mainFeeding?(a.pw?.mainFed||0)*.25/C.TT:0);if(a.mainFeeding)feeds++;}
  assert.equal(chg,0,`shared bank, store ${st0}: no charge while 給電 bears`);assert.ok(fedIn<=st0+1e-9,`shared bank, store ${st0}: fed ${fedIn} <= ${st0}`);assert.ok(st0>0?feeds>0:feeds===0,`feeding steps ${feeds}`);
 }
 const TT=C.TT,mod=(k,part)=>({k,part,port:'p'+part,domain:'main',size:1,share:1,at:.5,powerConnected:true});
 for(const st0 of [0,3]){
  const p={name:'feed',hp:1e9,len:100,width:40,height:20,D:0,shieldBuffer:0,reserve:0,wCap:1000,crewNeed:0,maxSpeed:100,accel:1,turnRate:.1,gunArcs:Array(6).fill(0),ionArcs:Array(6).fill(0),modules:[mod('reactor',1),mod('weapon',2),mod('chargeStore',3)],energyModel:{version:0},
   propulsion:{version:1,engines:[],massKg:1e9,ratedThrustN:0,ratedAccelMps2:0,accelerationLimitMps2:1e20},
   grid:{P:100*TT,fixed:0,cooling:0,De:0,Ds:0,Dw:40*TT,domains:[{id:'main',P:100*TT,sources:[{moduleIndex:0,P:100*TT}],modules:[0,1,2]}],trunks:[],fixedLoads:[],coolingLoads:[],powerPaths:[{from:'p1',to:'bus',cap:1000*TT,efficiency:1,ok:true},{from:'bus',to:'p2',cap:1000*TT,ok:true},{from:'bus',to:'p3',cap:1000*TT,ok:true}]},
   surface:{mounts:[{id:4,module:1,power:40*TT,capacity:1000,gun:10,ion:0,boltTT:1,band:'mid',arcs:Array(6).fill(1),muzzle:[0,0,0],main:true}],patches:[],devices:[]},mainStore:{tt:500,W:40*TT,fits:[4],parts:[[2,500]]}};
  const run=(mode,st)=>{const v=C.fleetUnit('f','f',plain(p));v.energy=0;v.surfaceBanks={4:5};C.setMainFeed(v,mode);v.order={...v.order,heat:'full'};v.mainStore=st;let fire=0,chg=0;
   for(let i=0;i<40;i++){C.fleetPowerStep(v,C.fleetSystems(v),{p:{len:10,width:10},pos:[100,0,0],yaw:0},10,.25);fire+=v.surfaceLastFire?.spent||0;chg+=(v.pw?.mainStore||0)*.25/TT;}return {v,fire,chg};};
  // The baseline is 給電 with an empty store: 保留 charges the store, and that charge's reactor heat brings the heat governor's weapon factor
  // down sooner, so 保留 fires less for reasons of its own.
  const on=run('on',st0),empty=run('on',0),hold=run('hold',st0);assert.equal(on.chg,0,`surface, store ${st0}: no charge while 給電`);assert.equal(empty.chg,0);assert.ok(hold.chg>0,'保留 charges from the spare');
  assert.ok(on.fire-empty.fire<=st0+1e-9,`surface, store ${st0}: added fire ${on.fire-empty.fire} <= ${st0}`);near(on.v.mainStore,0,1e-9,`surface, store ${st0}: spent`);
 }
});
test('a fleet order to a ship, a task group or a task force carries the feed order; a bad value is refused',()=>{
 const fs=require('fs'),vm=require('vm'),cx=vm.createContext({console});for(const f of ['data/reference.js','data/imperial2.js','data/fleet.js','js/core.js'])vm.runInContext(fs.readFileSync(path.join(root,f),'utf8'),cx,{filename:f});
 const {C:K,R}=vm.runInContext('({C:Core,R:Rts})',cx),s=mk();charged(s);const p=K.fleetProfile(K.computeStats(s),'cz',s);
 const w=R.createWorld({region:'kuat',seed:17,sensors:false,designs:[{key:'cz',name:'Charge zone',p,info:{mass:1000,capital:false,sensor:1}}],sides:[{faction:'rebel',ai:false},{faction:'empire',ai:false}],fleets:[[{design:'cz',air:[],ground:[],troops:0},{design:'cz',air:[],ground:[],troops:0}],[{design:'cz',air:[],ground:[],troops:0}]]});
 const own=[...w.units.values()].filter(u=>u.side===0),g=w.groups.get(own[0].group);
 assert.equal(R.orderUnit(w,own[0].id,{mainFeed:'bogus'}),false);assert.equal(K.mainFeedMode(own[0]),'auto');
 assert.equal(R.orderUnit(w,own[0].id,{mainFeed:'hold'}),true);assert.equal(K.mainFeedMode(own[0]),'hold');assert.equal(K.mainFeedMode(own[1]),'auto','only that ship');
 assert.equal(R.orderGroup(w,g.id,{mainFeed:'bogus'}),false);assert.equal(R.orderGroup(w,g.id,{mainFeed:'on'}),true);assert.ok(own.filter(u=>u.group===g.id).every(u=>K.mainFeedMode(u)==='on'),'every ship of the group');
 const c=[...(w.ctgs?.values?.()||[])].find(c=>c.side===0&&c.tgs.includes(g.id));assert.ok(c,'the side has a task force');assert.equal(R.orderCtg(w,c.id,{mainFeed:'hold'}),true);assert.ok(own.filter(u=>u.group===g.id).every(u=>K.mainFeedMode(u)==='hold'),'a task force passes it to its groups');
});
