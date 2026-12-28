'use strict';
/* 2026-12-16 #95 direct descent (user 2026-12-09「直接降下して下すシャトルや舟艇、アサルトシップなどには必要」, 2026-12-16「搭載機の場合艦の格納庫から車両や兵員を
   引っ張り運用甲板に準備した状態で発進可能」): a designed craft puts down, in one sortie, the troops and vehicles it takes from its carrier's hangar onto its
   troop decks that have a flap door. Those decks' volume is the room: one seat per TROOP_SEAT_M3, and each sortie troops and vehicles share it (landTick);
   the largest such deck, kept upright, bounds a vehicle's shape. Without a flap door on a troop deck the craft lands nothing.
   Expectations rewritten after the physics review of 2026-12-16: the deck box is upright [floor sides, height, 1] (y is up), the size is exact
   (288 m³ / AVIATION_SIZE_VOLUME as a hangar's capacity, not rounded up; round 2 of the physics review dropped a ×VEHICLE_STOW_FACTOR
   that counted the aisles twice), and stowLoad no longer takes seats for loaded vehicles — the deck is
   shared per sortie in landTick instead of being reduced once for the whole battle. */
const test=require('node:test'),assert=require('node:assert/strict'),path=require('path');
const fs=require('fs'),vm=require('vm');
const root=path.resolve(process.env.KS_TEST_ROOT||path.join(__dirname,'..')),{C,R}=require(path.join(root,'scripts/update-ship-examples.cjs')).loadRuntime(root);
// A 30×12×10 m lander with a 12×6×4 m troop deck on its starboard side (as tests/troop-deck-2026-12-16.cjs), its door a flap or a plain sliding door.
const lander=flap=>{const s=C.newShip({L:40,W:20,H:20,assembly:true},'Lander');s.parts=[{id:1,k:'struct',form:'box',yaw:0,pitch:0,roll:0,c:[0,0,0],s:[30,12,10]}];s.fits=[];s.hatches=[];s.nextId=2;
 C.placePart(s,'hangar',[0,1,3],6,{room:[12,6,4],troopSeats:true},false);const p=s.parts.find(q=>q.k==='hangar');C.computeStats(s);C.setAviationSurfaceMode(s,p,'stbd','open');C.computeStats(s);
 const h=s.hatches.find(x=>x.bay===p.id);h.motion='slide';if(flap)h.door='flap';return s;};
// Objects made by the loaded runtime live in its own realm: compare them as JSON.
const same=(a,b,m)=>assert.equal(JSON.stringify(a),JSON.stringify(b),m);
const snapOf=s=>C.designCraftSnapshot(s,C.computeStats(s),'lander');
const bays=[{id:0,dims:[200,100,50],capacity:1000,connected:true,vol:1e6,doors:[[60,60]]}];
const speeders=n=>({id:'v:speeder',kind:'vehicle',type:'speeder',name:'speeder',dims:C.VEHICLE_TYPES.speeder.dims,size:C.vehicleStowSize(C.VEHICLE_TYPES.speeder.dims),count:n});
const atst={id:'v:atst',kind:'vehicle',type:'atst',name:'AT-ST',dims:C.VEHICLE_TYPES.atst.dims,size:C.vehicleStowSize(C.VEHICLE_TYPES.atst.dims),count:1};
const wing=(row,n=2)=>({id:'a',kind:'craft',name:'lander',dims:[30,12,10],size:C.stowSize([30,12,10]),count:n,...row});


const K=1/C.AVIATION_SIZE_VOLUME,SEAT=C.TROOP_SEAT_M3/C.AVIATION_SIZE_VOLUME;// as hangarCapacity (physics review round 2: a vehicle's stow size already counts its aisles)
test('a designed lander carries what its flap-door troop decks hold; with no flap door it carries nothing',()=>{
 const s=lander(true),S=C.computeStats(s),c=C.designCarry(s,S);
 assert.equal(S.troopRamp,true);assert.equal(c.troops,S.seatTroops,'every seat of the ramp deck');assert.equal(c.troops,240);
 same(c.box,[6,12,4,1],'the 12×6 m floor and the 4 m height (y is up) bound a vehicle');
 assert.equal(c.size,288*K,'the deck volume in stow units as a hangar counts it, not rounded');
 assert.equal(c.seatSize,SEAT);
 const snap=snapOf(s);assert.equal(snap.craft.role,'transport');same(snap.craft.carry,c);
 const n=lander(false),N=C.computeStats(n);assert.equal(N.troopRamp,false);assert.equal(C.designCarry(n,N),null);assert.equal(snapOf(n).craft.carry,null,'troop decks without a ramp: recorded as carrying nothing');
 const plain=C.newShip({L:40,W:20,H:20,assembly:true},'Plain');plain.parts=[{id:1,k:'struct',form:'box',yaw:0,pitch:0,roll:0,c:[0,0,0],s:[30,12,10]}];plain.fits=[];plain.hatches=[];plain.nextId=2;
 const ps=snapOf(plain);assert.ok(ps&&!Object.hasOwn(ps.craft,'carry'),'no troop deck, no carry record');
});

test('the deck box is upright: a vehicle taller than the deck does not pass it on its side',()=>{
 const box=[6,12,4,1];
 assert.equal(C.boxFits([5,3,3.5],box),true);
 assert.equal(C.boxFits([5,3,6],box),false,'6 m tall: lying down would fit a sorted box, standing it does not');
 assert.equal(C.boxFits([5,3,6],[4,6,12]),true,'catalogue boxes (three sides) keep the sorted comparison');
 assert.equal(C.boxFits([13,3,2],box),false);
});

test('a saved snapshot keeps its carry; one saved before carry was recorded gains only the carry, under the same key',()=>{
 for(const flap of [true,false]){const snap=JSON.parse(JSON.stringify(snapOf(lander(flap))));const want=snap.craft.carry;
  same(C.cleanDesignCraft(JSON.parse(JSON.stringify(snap))).craft.carry,want);
  const key=R.registerDesignCraft(JSON.parse(JSON.stringify(snap)));
  const old=JSON.parse(JSON.stringify(snap));delete old.craft.carry;const before=JSON.parse(JSON.stringify(C.cleanDesignCraft(JSON.parse(JSON.stringify(snap)))));
  const once=C.cleanDesignCraft(old);same(once.craft.carry,want,'rebuilt from the blueprint');
  const a=JSON.parse(JSON.stringify(once)),b=before;delete a.craft.carry;delete b.craft.carry;same(a,b,'nothing but the carry changes');
  same(C.cleanDesignCraft(JSON.parse(JSON.stringify(once))),once,'stable when cleaned again');
  assert.equal(R.registerDesignCraft(old),key,'the key does not depend on the carry');}
 // A blueprint of an older save: the deck is a troopbay, or a hangar marked troopSeats.
 const snap=JSON.parse(JSON.stringify(snapOf(lander(true))));delete snap.craft.carry;
 assert.ok(snap.blueprint.parts.some(p=>p.k==='hangar'&&p.troopSeats===true),'the lander deck is a troop-seat hangar');
 const tb=JSON.parse(JSON.stringify(snap));tb.blueprint.parts=tb.blueprint.parts.map(p=>p.k==='hangar'?(({troopSeats,airRole,...q})=>({...q,k:'troopbay'}))(p):p);
 same(C.cleanDesignCraft(tb).craft.carry,C.cleanDesignCraft(JSON.parse(JSON.stringify(snapOf(lander(true))))).craft.carry,'a saved troop cabin (troopbay) is read as the same ramp deck');
 assert.equal(C.cleanCarry({troops:5,size:-1,seatSize:.1}),null,'a malformed carry is dropped');
 assert.equal(C.cleanCarry({troops:5000,size:.01,seatSize:.001,box:[6,12,4,1]}).troops,Math.floor(.01/(SEAT)+1e-9),'no more troops than the deck holds seats');
 assert.equal(C.cleanCarry({troops:5,size:.01,seatSize:.001,box:[6,12,4,1]}).seatSize,SEAT,'one seat is the rule, not the saved value');
 assert.equal(C.cleanCarry({troops:5,size:1,seatSize:.1,box:[4,6,12]}),null,'a carry with no upright deck shape is not one designCarry makes: dropped');
});

test('carried landers take troops and vehicles from the carrier; one larger than the deck stays aboard',()=>{
 const snap=snapOf(lander(true)),key=R.registerDesignCraft(snap),L=C.craftLift(key);
 assert.equal(L.troops,240);same(L.box,[6,12,4,1]);assert.equal(L.size,288*K);
 const lift=veh=>C.stowLoad(bays,[wing({type:key})],veh);
 let st=lift([]);assert.equal(st.lift.troops,480,'two landers, 240 each');
 st=lift([speeders(3)]);
 assert.equal(st.vehicles[0].loaded,3);assert.equal(st.lift.troops,480,'seats are not taken once for the battle: the deck is shared each sortie');
 assert.equal(st.lift.sharedTroops,480);assert.equal(st.lift.sharedSize,2*288*K);assert.equal(st.lift.seatSize,L.seatSize);
 st=lift([atst]);assert.equal(st.vehicles[0].loaded,0);assert.equal(st.vehicles[0].landable,false,'an AT-ST (9 m tall) is taller than the 4 m deck');
 const byRow=C.stowLoad(bays,[wing({design:snap})],[speeders(3)]);assert.equal(byRow.lift.troops,480,'a planned row that holds the design reads the same carry');
 assert.equal(C.rowLift({kind:'ship',type:key}),null,'a carried ship does not land');
 assert.equal(C.rowLift({kind:'craft',design:{craft:{carry:{troops:5,size:1,seatSize:.1}}}}),null,'a carry with no deck shape lifts nothing');
 /* 2026-12-28 expectation changed (user「砲塔無しのシャリオットのAPCタイプを作って」, docs/table-craft-to-designs-2026-12-28.md): the ITT is the Chariot now; its old box, 3.5 m tall, is what is tried here (was: by the type itt) */const box=[8.77,4.5,3.5],itt={id:'v:itt',kind:'vehicle',name:'ITT',dims:box,size:C.vehicleStowSize(box),count:1};
 st=C.stowLoad(bays,[wing({type:key},4)],[itt]);assert.equal(st.vehicles[0].loaded,1,'an ITT (3.5 m tall) rides on the decks');assert.equal(st.lift.troopsInVehicles,0,'its troops are the decks\' seats, not counted again');assert.equal(st.lift.troops,960);
 const fleet=R.shipStow({stow:{bays:[{d:[200,100,50],cap:1000,c:true,doors:[[60,60]],vol:1e6}]}},[{craft:key,n:2}],[],[]);assert.equal(fleet.lift.troops,480,'the fleet reads it too');
 // The old short key of a design (fleet saves before 2026-11) lifts the same.
 const c=C.cleanDesignCraft(snap).craft,dims=snap.dims,sig=(snap.ref||'')+'|'+snap.name+'|'+[c.role,c.speed,c.aa,c.strike,c.armor,c.crew].join(',')+'|'+dims.join(',')+(c.hyper>0?'|h'+c.hyper:'');let h=0;for(let i=0;i<sig.length;i++)h=(Math.imul(h,31)+sig.charCodeAt(i))|0;
 same(C.craftLift('dsn'+(h>>>0).toString(36)),C.craftLift(key),'legacy alias');
 C.registerDesignLift(key,undefined);assert.equal(C.craftLift(key).troops,240,'a record without the carry field does not erase the lift of its key');
 C.registerDesignLift(key,snap.craft.carry);
});

test('a lander with no flap door lifts nothing, whatever its seats',()=>{
 const key=R.registerDesignCraft(snapOf(lander(false)));assert.equal(C.craftLift(key),null);
 const st=C.stowLoad(bays,[wing({type:key})],[speeders(3)]);assert.equal(st.lift.troops,0);assert.equal(st.vehicles[0].loaded,0);
});

test('on the ground, each sortie shares the decks between troops and vehicles, and everything lands in time',()=>{
 const ctx=vm.createContext({console,navigator:{language:'ja-JP'}});for(const f of ['data/reference.js','data/imperial2.js','data/user-examples.js','data/fleet.js','js/core.js'])vm.runInContext(fs.readFileSync(path.join(root,f),'utf8'),ctx,{filename:f});
 const {C:VC,R:VR,G}=vm.runInContext('({C:Core,R:Rts,G:Ground})',ctx);
 const s=VC.newShip({L:40,W:20,H:20,assembly:true},'Lander');s.parts=[{id:1,k:'struct',form:'box',yaw:0,pitch:0,roll:0,c:[0,0,0],s:[30,12,10]}];s.fits=[];s.hatches=[];s.nextId=2;
 VC.placePart(s,'hangar',[0,1,3],6,{room:[12,6,4],troopSeats:true},false);const p=s.parts.find(q=>q.k==='hangar');VC.computeStats(s);VC.setAviationSurfaceMode(s,p,'stbd','open');VC.computeStats(s);
 const hh=s.hatches.find(x=>x.bay===p.id);hh.motion='slide';hh.door='flap';
 const key=VR.registerDesignCraft(VC.designCraftSnapshot(s,VC.computeStats(s),'l'));
 const cfg=G.drillConfig({seed:3,extra:{speeder:6}});cfg.sides[0].lift=G.liftOf([[key,2]]);const L=cfg.sides[0].lift;
 assert.equal(L.sharedTroops,480);assert.ok(Math.abs(L.sharedSize-2*288*K)<1e-12);
 const b=G.createBattle(cfg),sd=b.sides[0],sp=VC.vehicleStowSize(VC.VEHICLE_TYPES.speeder.dims),mine=()=>b.units.filter(u=>u.side===0&&!sd.stranded.includes(u));
 const landed=k=>mine().filter(u=>u.kind===k).reduce((a,u)=>a+u.n,0);
 let last=sd.sorties,inf=landed('inf'),veh=landed('veh'),sorties=0;const seq=[];G.start?.(b);
 for(let i=0;i<4000&&mine().some(u=>u.pending>0);i++){G.step(b,.5);if(sd.sorties!==last){last=sd.sorties;sorties++;const di=landed('inf')-inf,dv=landed('veh')-veh;inf+=di;veh+=dv;
  assert.ok(di<=480,'no more troops than seats');if(sorties===1)assert.equal(di,480,'the first sortie fills every seat (no seat lost to the rounded lift.size)');assert.ok(di*L.seatSize+dv*sp<=L.sharedSize*(1+1e-9),'troops and vehicles together fit the decks of one sortie');seq.push([di,dv]);}}
 same(seq,[[480,0],[96,4],[0,2]],'force-list order: troops fill the seats, then the rest of the troops and the speeders that fit, then the last speeders');
 assert.equal(mine().reduce((a,u)=>a+u.pending,0),0,'every unit lands');assert.ok(sorties>=2,'more than one sortie is needed');assert.ok(veh>=6,'the speeders land');
});

test('a small ramp deck (below the 0.01 rounding of lift.size) still lands its troops',()=>{
 const s=C.newShip({L:20,W:12,H:12,assembly:true},'Skiff');s.parts=[{id:1,k:'struct',form:'box',yaw:0,pitch:0,roll:0,c:[0,0,0],s:[12,8,8]}];s.fits=[];s.hatches=[];s.nextId=2;
 C.placePart(s,'hangar',[0,0,2.5],6,{room:[2.5,3,2.5],troopSeats:true},false);const p=s.parts.find(q=>q.k==='hangar');C.computeStats(s);C.setAviationSurfaceMode(s,p,'stbd','open');C.computeStats(s);
 const h=s.hatches.find(x=>x.bay===p.id);assert.ok(h,'the deck has a hatch');h.motion='slide';h.door='flap';
 const c=C.designCarry(s,C.computeStats(s));assert.ok(c&&c.troops>0&&c.troops<=18&&c.size<.005,'a deck of under 21.9 m³');
 const ctx=vm.createContext({console,navigator:{language:'ja-JP'}});for(const f of ['data/reference.js','data/imperial2.js','data/user-examples.js','data/fleet.js','js/core.js'])vm.runInContext(fs.readFileSync(path.join(root,f),'utf8'),ctx,{filename:f});
 const {R:VR,G}=vm.runInContext('({C:Core,R:Rts,G:Ground})',ctx);
 const key=VR.registerDesignCraft(JSON.parse(JSON.stringify(C.designCraftSnapshot(s,C.computeStats(s),'skiff'))));
 const cfg=G.drillConfig({seed:3});cfg.sides[0].lift=G.liftOf([[key,1]]);assert.equal(cfg.sides[0].lift.size,0,'rounded to 0 for display');
 const b=G.createBattle(cfg),sd=b.sides[0],inf=()=>b.units.filter(u=>u.side===0&&u.kind==='inf'&&!sd.stranded.includes(u));const before=inf().reduce((a,u)=>a+u.n,0);
 let last=sd.sorties;G.start?.(b);for(let i=0;i<4000&&sd.sorties<last+1;i++)G.step(b,.5);
 assert.equal(inf().reduce((a,u)=>a+u.n,0)-before,c.troops,'the first sortie puts down every seat');
});

test('the fleet landing path carries the shared decks into the ground battle; fractions of seats of several decks do not add up',()=>{
 const ctx=vm.createContext({console,navigator:{language:'ja-JP'}});for(const f of ['data/reference.js','data/imperial2.js','data/user-examples.js','data/fleet.js','js/core.js'])vm.runInContext(fs.readFileSync(path.join(root,f),'utf8'),ctx,{filename:f});
 const {C:VC,R:VR,G}=vm.runInContext('({C:Core,R:Rts,G:Ground})',ctx);
 const key=VR.registerDesignCraft(JSON.parse(JSON.stringify(snapOf(lander(true)))));
 // landingCheck merges each ship's R.shipStow lift with C.liftMerge into one lift, which orderLanding hands to createBattle.
 const st=VR.shipStow({stow:{bays:[{d:[200,100,50],cap:1000,c:true,doors:[[60,60]],vol:1e6}]}},[{craft:key,n:2}],[],[]),lift={troops:0,size:0,boxes:[]};VC.liftMerge(lift,st.lift);VC.liftMerge(lift,st.lift);
 assert.equal(lift.sharedTroops,960);assert.ok(Math.abs(lift.sharedSize-4*288*K)<1e-12);assert.equal(lift.troops,960);
 const cfg=G.drillConfig({seed:3});cfg.sides[0].lift=lift;const b=G.createBattle(cfg);
 assert.equal(b.sides[0].lift.sharedTroops,960);assert.ok(Math.abs(b.sides[0].lift.sharedSize-4*288*K)<1e-12);assert.equal(b.sides[0].lift.seatSize,SEAT);
 const bad=G.drillConfig({seed:3});bad.sides[0].lift={troops:10,size:1,boxes:[],sharedTroops:10,sharedSize:1,seatSize:Infinity};assert.equal(G.createBattle(bad).sides[0].lift.seatSize,undefined,'an infinite seat is refused');
 // Two decks of 15.6 seats record 15 each: 30 land, not 31.
 const frac=G.drillConfig({seed:3});frac.sides[0].lift={troops:30,size:0,boxes:[],sharedTroops:30,sharedSize:31.2*SEAT,seatSize:SEAT};
 const fb=G.createBattle(frac),sd=fb.sides[0],inf=()=>fb.units.filter(u=>u.side===0&&u.kind==='inf').reduce((a,u)=>a+u.n,0),n0=inf();G.start?.(fb);
 for(let i=0;i<4000&&sd.sorties<1;i++)G.step(fb,.5);assert.equal(inf()-n0,30);
});
