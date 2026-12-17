const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict'),{test}=require('node:test');
const root=path.resolve(process.env.KS_TEST_ROOT||path.join(__dirname,'..')),cx=vm.createContext({console,performance:{now:()=>0}});
for(const file of ['data/reference.js','data/imperial2.js','data/fleet.js','js/core.js','js/gfx.js']){let source=fs.readFileSync(path.join(root,file),'utf8');if(file==='js/core.js'&&process.env.KS_TURRET_COMPARTMENT_PATCH)source=require(process.env.KS_TURRET_COMPARTMENT_PATCH)(source);vm.runInContext(source,cx,{filename:file});}
const {C,G}=vm.runInContext('({C:Core,G:Gfx})',cx),plain=v=>JSON.parse(JSON.stringify(v)),near=(a,b,eps=1e-5)=>assert.ok(Math.abs(a-b)<=eps,`${a} != ${b}`);
const faces=[[0,1,2,3],[4,7,6,5],[0,4,5,1],[3,2,6,7],[0,3,7,4],[1,5,6,2]],box=(L,H,W,offset=[0,0,0])=>({verticesM:[[-1,0,-1],[1,0,-1],[1,1,-1],[-1,1,-1],[-1,0,1],[1,0,1],[1,1,1],[-1,1,1]].map(v=>[v[0]*L/2+offset[0],v[1]*H+offset[1],v[2]*W/2+offset[2]]),faces});
let serial=0;
// 2026-11-25 expectation changed (gun rules, user: a laser is its barrel alone with its gas kept elsewhere; only a turbolaser or an ion cannon has
// a feed compartment in the ship; recorded in docs/benchmarks/gun-rules-2026-11-24/expectation-changes.md): the fixture gun was a copy of pd,
// a laser (gunRule.kind 'laser'), which no longer has a charging compartment (needsCapacitor false, no entry in chargingStatus or chargeInfo).
// The compartment accounting is tested on a copy of a turbolaser, twin40 (two barrels, no feed factor); the copy takes twin40's rule only
// for its kind, its 5 TT volley is the fixture's own. `base` and `tt` are options for the laser, least-volume and feed-factor cases below.
function register(solids,{metadata=true,base='twin40',tt=5}={}){
 const key='volumeTest'+(++serial),barrel=box(30,.5,.5,[20,.5,0]),all=[...solids,barrel],points=all.flatMap(q=>q.verticesM),low=[0,1,2].map(i=>Math.min(...points.map(p=>p[i]))),high=[0,1,2].map(i=>Math.max(...points.map(p=>p[i]))),size=high.map((v,i)=>v-low[i]),center=high.map((v,i)=>(v+low[i])/2),indices=[];let offset=0;
 for(const q of all){const center=q.verticesM.reduce((s,p)=>s.map((v,i)=>v+p[i]/q.verticesM.length),[0,0,0]);for(const row of q.faces){let ids=row.slice(),a=q.verticesM[ids[0]],n=C.cross(C.sub(q.verticesM[ids[1]],a),C.sub(q.verticesM[ids[2]],a));if(C.dot(n,C.sub(center,a))>0)ids.reverse();for(let j=1;j+1<ids.length;j++)indices.push(offset+ids[0],offset+ids[j],offset+ids[j+1]);}offset+=q.verticesM.length;}
 const data=Buffer.alloc(points.length*10+indices.length*2);points.forEach((p,i)=>p.forEach((v,k)=>data.writeInt16LE(Math.round((v-center[k])/size[k]*65532),i*6+k*2)));indices.forEach((v,i)=>data.writeUInt16LE(v,points.length*10+i*2));
 C.REFERENCE_ASSETS[key]={kind:'fit',plainMetal:true,n:points.length,faces:indices.length/3,indexBytes:2,size,c:center,mount:[0,0,0],forward:[1,0,0],up:[0,1,0],data:data.toString('base64'),...(metadata?{turretCompartment:{version:1,role:'gunhouse',convexes:solids}}:{})};
 /* 2026-12-17 R24 turret swap (user「砲塔のモデル入れ替え」): the new twin40 model's barrels are drawn under the least bore, so twin40 now has
    feedK ≈ 1.15 (was none); the fixture keeps a turbolaser rule with no feed factor by dropping feedK/coilShortK/boreShortK from its copy
    (the copy takes twin40's rule only for its kind, as above). Was: assert.equal(C.FITS.twin40.gunRule.feedK,undefined). */
 let rule=C.FITS[base].gunRule;if(base==='twin40'){assert.equal(rule.kind,'turbolaser');const {feedK,coilShortK,boreShortK,...plainRule}=rule;rule=Object.freeze(plainRule);assert.equal(rule.feedK,undefined);}
 C.FITS[key]={...C.FITS[base],gunRule:rule,key,asset:key,tt,boltTT:tt/2,barrels:2,power:tt*C.TT,cycle:1,mass:100,crew:1,cost:1000,fm:size[0],hm:size[1],wm:size[2],r:Math.max(size[0],size[2])/2,weaponSizing:{factor:1,sourceSize:size,sourceVolume:size.reduce((a,b)=>a*b,1)}};
 return key;
}
function fixture(solids=[box(10,2,5)],options={}){const key=register(solids,options),s=C.newShip({L:100,W:100,H:30,assembly:true},'Gunhouse volume fixture');s.parts=[];C.placePart(s,'struct',[50,-10,0],[100,100,20],{form:'box',corner:0},false);const f={id:s.nextId++,k:key,p:[50,0,0],a:2,ped:0,base:0,low:0,float:false};s.fits.push(f);return {s,f,key};}
function status(s,f){C.syncCompartments(s);return C.chargingStatus(s,new Set())[f.id];}

test('only the closed gunhouse contributes usable volume, excluding barrels and empty envelope corners',()=>{
 const {s,f}=fixture([{verticesM:[[0,0,0],[10,0,0],[0,6,0],[0,0,10]],faces:[[0,2,1],[0,1,3],[0,3,2],[1,2,3]]}]),a=C.turretCompartment(s,f);near(a.housingVolume,100);near(a.externalVolume,100);near(a.housingUsed,100);near(a.internalRequired,0);assert.ok(C.fitSpec(f).fm*C.fitSpec(f).wm*C.fitSpec(f).hm>1000,'the visible barrel and empty tetrahedron envelope are much larger than the actual room');
});

test('embedded gunhouse volume is subtracted from the real union of overlapping hull structures',()=>{
 const {s,f}=fixture();for(let i=0;i<2;i++)C.placePart(s,'struct',[50,.5,0],[10,5,1],{form:'box',corner:0},false);const a=C.turretCompartment(s,f);near(a.housingVolume,100);near(a.externalVolume,50);near(a.embeddedVolume,50);near(a.internalRequired,0);const q=status(s,f);near(q.externalUsed,50);near(q.embeddedUsed,50);near(q.internalVolume,0);near(q.internalOccupiedVolume,50);near(q.volume,100);near(q.storedTT,5);
});

test('embedded gunhouse remains occupied even when its exterior already houses the whole bank',()=>{
 const {s,f}=fixture([box(10,10,10)]);C.placePart(s,'struct',[50,.5,0],[10,10,1],{form:'box',corner:0},false);const cargo=C.placePart(s,'cargo',[50,.5,0],4,{room:[4,4,.5]},false),q=status(s,f),room=C.allOccupied(s).find(p=>p.turretRoom);near(q.externalVolume,900);near(q.embeddedVolume,100);near(q.housingUsed,100);near(q.internalRequired,0);near(q.internalOccupiedVolume,100);assert.ok(room);near(C.partVolume(room),100);assert.ok(C.inPart(room,[50,.5,0]));assert.ok(!C.inPart(room,[50,-.5,0]),'the reservation is the clipped intrusion, not its envelope');assert.equal(C.overlapParts(room,cargo),false,'the flexible cargo must move out of the weapon-owned intrusion');
});

test('embedded house equipment counts once before reserving the remaining bank below deck',()=>{
 const {s,f,key}=fixture([box(10,3,5)]);C.FITS[key].tt=27.5;C.FITS[key].boltTT=13.75;C.FITS[key].power=27.5*C.TT;C.placePart(s,'struct',[50,1,0],[10,5,2],{form:'box',corner:0},false);const q=status(s,f);near(q.required,550);near(q.externalUsed,50);near(q.embeddedUsed,100);near(q.housingUsed,150);near(q.internalRequired,400);near(q.internalVolume,400);near(q.internalOccupiedVolume,500);near(q.volume,550);near(q.storedTT,27.5);
});

test('coincident closed house pieces are counted once and open or missing metadata receives no credit',()=>{
 const repeated=fixture([box(10,2,5),box(10,2,5)]);near(C.turretCompartment(repeated.s,repeated.f).housingVolume,100);
 const missing=fixture([box(10,2,5)],{metadata:false});near(C.turretCompartment(missing.s,missing.f).externalVolume,0);near(status(missing.s,missing.f).internalVolume,100);
 const open=box(10,2,5);open.faces=faces.slice(1);const invalid=fixture([open]);near(C.turretCompartment(invalid.s,invalid.f).externalVolume,0);near(status(invalid.s,invalid.f).internalVolume,100);
});

test('a larger external house reduces the reserved internal depth without increasing stored energy',()=>{
 const small=fixture([box(5,1,5)]),large=fixture([box(10,1,5)]),full=fixture([box(10,3,5)]),a=status(small.s,small.f),b=status(large.s,large.f),c=status(full.s,full.f);near(a.internalRequired,75);near(b.internalRequired,50);near(c.internalRequired,0);/* 2026-12-05 expectation changed (user「充電区画は箱は廃止、しかし艦内占有区画として砲の下面から円筒状の区画を作る」, docs/parts-consolidation-2026-12-05.md 追加の指示): the room under the gun is a cylinder (gunTrunk); its length is read, was the box's depth boxSize[1] */assert.ok(C.weaponCapacitors(large.s)[0].length<C.weaponCapacitors(small.s)[0].length);assert.equal(C.weaponCapacitors(full.s).length,0);for(const q of [a,b,c]){near(q.required,100);near(q.volume,100);near(q.storedTT,5);near(q.ratio,1);}
});

// 2026-11-25 expectation changed (gun rules): lasers (pd, monCalPD, twin6MT, single500MT, and the retired ltl that reads as pd) have no feed
// compartment; turbolasers and ion cannons have, the four corvette guns made turbolasers included. Was: pd and ltl true.
test('turbolasers and ion cannons share compartment accounting while lasers, launchers, craft and tractors remain excluded',()=>{
 /* 2026-12-17 R24 conversion (user「記録ごと消して、古い保存はR24の部品に置き換えて」): old list ended single6MT, twin500MT, quad500MT, sphyrnaTwin500MT (the corvette guns made turbolasers); they are deleted and load as pd, twin200, quad200, pd, so those R24 guns are checked in their place */
 for(const k of ['quad500','twin40','ionL','pd','twin200','quad200'])assert.equal(C.needsCapacitor({k}),true,k);
 /* 2026-12-17 R24 turret swap (user「威力を下げなくていい、1MTの軽ターボレーザーという扱いにして」「撃ち方は通常の砲の式の通り」): old pd and monCalPD were lasers, now they are
    light turbolasers (gunRule.kind 'turbolaser') fired by the normal gun rule; they keep their compartment (needsCapacitor true, checked below). */
 for(const k of ['pd','monCalPD'])assert.equal(C.FITS[k].gunRule.kind,'turbolaser',k);
 /* 2026-12-17 R24 conversion (user「記録ごと消して、古い保存はR24の部品に置き換えて」): old twin6MT and single500MT were the ship lasers (kind 'laser', no compartment); they are deleted and load as pd, so no ship laser is left: the lasers are the craft lasers, checked at the end (claser, cturret: no compartment) */
 for(const k of ['twin6MT','single500MT']){assert.equal(C.FITS[k],undefined,k);assert.equal(C.canonicalWeaponKind(k),'pd',k);assert.equal(C.needsCapacitor({k}),true,k+' loads as pd, which has a compartment');}
 // 2026-11-25 expectation changed (user「0.1秒で15秒間射撃できる量の発射ガス区画を作って」): the point-defence lasers have a firing-gas compartment; other lasers have none.
 for(const [k,d]of Object.entries(C.FITS))if(d.gunRule?.kind==='laser')assert.equal(d.craft,true,k+': every laser left is a craft laser');for(const k of ['pd','monCalPD','ltl'].filter(k=>C.FITS[k].pointDefense===true))assert.equal(C.needsCapacitor({k}),true,k+' has a gas compartment');
 let ruled=0;for(const [k,d]of Object.entries(C.FITS))if(d.gunRule&&!d.craft&&!d.fixed){ruled++;assert.equal(C.needsCapacitor({k}),d.gunRule.kind!=='laser'||d.gunRule.burstVolleys>1,k+' ('+d.gunRule.kind+')');}assert.ok(ruled>40);
 for(const k of ['claser','cturret','cmsl','itl','trc'])assert.equal(C.needsCapacitor({k}),false,k);
});

test('gunhouse overlap follows the actual wall mount frame and authored yaw',()=>{
 const {s,f}=fixture();f.p=[100,-10,0];f.a=0;const outside=C.turretCompartment(s,f);near(outside.externalVolume,100);f.p=[99,-10,0];const embedded=C.turretCompartment(s,f);near(embedded.externalVolume,50);f.p=[100,-10,0];f.assetYaw=90;near(C.turretCompartment(s,f).externalVolume,100);
});

test('explicit salvo and allocation settings survive saving without a size-derived energy bonus',()=>{
 const {s,f}=fixture([box(10,3,5)]);f.chargeSalvos=3;f.chargeScale=2;const before=status(s,f);near(before.required,300);near(before.plannedVolume,600);near(before.housingUsed,150);near(before.internalRequired,450);near(before.storedTT,C.weaponChargeSpec(f).volleyTT)/* 2026-11-28 expectation changed (docs/gun-power-heat-spec-2026-11-28.md): a turbolaser's room holds one volley whatever its salvo setting, and no longer sets what the gun holds */;const loaded=C.deserialize(C.serialize(s)),after=status(loaded,loaded.fits[0]);for(const k of ['required','plannedVolume','housingUsed','internalRequired','internalVolume','volume','storedTT'])near(after[k],before[k]);assert.ok(!C.serialize(loaded).parts.some(p=>p.k==='capacitor'),'derived room reservations are recomputed from ordinary saved fittings');
});

test('planned or stale bank boxes never report unallocated volume as operational capacity',()=>{
 const {s,f}=fixture([box(5,1,5)]);status(s,f);f.chargeSalvos=2;let q=C.turretCompartment(s,f);assert.equal(q.allocationPending,true);near(q.internalVolume,0);C.weaponCapacitors(s);q=C.turretCompartment(s,f);assert.equal(q.allocationPending,true);near(q.internalVolume,0);q=status(s,f);assert.equal(q.allocationPending,false);near(q.internalVolume,175);near(q.storedTT,C.weaponChargeSpec(f).volleyTT)/* 2026-11-28 expectation changed (docs/gun-power-heat-spec-2026-11-28.md): a turbolaser's room holds one volley whatever its salvo setting, and no longer sets what the gun holds */;
});

test('normal guns project to uneven exterior decks without automatic risers, while manual supports remain explicit',()=>{
 const {s}=fixture();s.fits=[];C.placePart(s,'struct',[60,1,0],[10,20,2],{form:'box',corner:0},false);const f={id:s.nextId++,k:'pd',p:[50,-15,0],a:2,ped:0,base:8,low:-4,slope:12,float:false};C.mountFit(s,f);assert.ok(!f.float,'normal turret station rays still project to the exterior from approximate coordinates');near(f.p[1],0);for(const key of ['base','low','slope','ped'])near(f[key],0);near(C.len(C.sub(C.fitOrigin(f),f.p)),0);
 f.ped=3;C.mountFit(s,f);near(C.dot(C.sub(C.fitOrigin(f),f.p),C.fitUp(f)),3);for(const key of ['base','low','slope'])near(f[key],0);s.fits=[f];const loaded=C.deserialize(C.serialize(s));near(loaded.fits[0].ped,3);near(loaded.fits[0].base,0);
 const missile={id:s.nextId++,k:'cmsl',p:[20,0,0],a:2,ped:0,base:0,low:0,float:false,launchPitch:45};const g=C.launcherGeometry(missile);assert.ok(g.supportHeight>0,'the separately requested missile angle mechanism is retained');
});

test('bank hardware mass and cost stay constant when the same equipment moves into an external gunhouse',()=>{
 const a=fixture([box(5,1,5)]),b=fixture([box(10,3,5)]);const A=C.computeStats(a.s),B=C.computeStats(b.s);near(A.chargingTotalVolume,100);near(B.chargingTotalVolume,100);near(A.mass,B.mass);near(A.chargingHardwareMass,B.chargingHardwareMass);near(A.chargingHardwareCost,B.chargingHardwareCost);near(A.costBy.weapons,B.costBy.weapons);near(A.chargeInfo[a.f.id].storedTT,B.chargeInfo[b.f.id].storedTT);
});

test('destroying the turret removes its external bank capacity and prevents stored-charge firing',()=>{
 const {s,f}=fixture();s.surfaces={version:C.SURFACE_VERSION,mode:'strict',patches:[]};const S=C.computeStats(s),p=C.fleetProfile(S,s.name,s),u=C.fleetUnit('house-bank','fixture',p,0),m=p.surface.mounts.find(m=>m.id===f.id);assert.ok(m);near(m.housingCapacity,5);u.energy=5;u.surfaceBanks={[f.id]:5};u.mods[m.module]=0;assert.equal(C.surfaceSpend(u,f.id,1).ok,false);near(C.surfaceMountEnergy(u,f.id),0);
});

test('an oversized exterior gunhouse retains the same finite bank and charges only through the shared power budget',()=>{
 const {s,f}=fixture([box(20,3,10)]);C.placePart(s,'gen',[20,-10,0],4,{},false);s.surfaces={version:C.SURFACE_VERSION,mode:'strict',patches:[]};const S=C.computeStats(s),p=C.fleetProfile(S,s.name,s),u=C.fleetUnit('charged-house','fixture',p,0),m=p.surface.mounts.find(m=>m.id===f.id);near(p.wCap,5);near(m.capacity,5);near(m.housingCapacity,5);u.energy=0;u.surfaceBanks={[f.id]:0};assert.ok(p.grid.P>0);const request=p.grid.P*.1,allocation=C.allocateShipPower(u,C.fleetSystems(u),{weapons:request,throttle:0,deferHeat:true},1,'balanced');assert.ok(allocation.got.weapons>0&&allocation.got.weapons<=request);const charged=C.surfaceManualCharge(u,allocation.got.weapons,1),expected=allocation.got.weapons/C.TT*p.energyModel.eta;assert.ok(charged>0);near(charged,expected,expected*1e-9);near(C.surfaceMountEnergy(u,f.id),charged,expected*1e-9);assert.ok(charged<=m.capacity,'a large visible gunhouse cannot create unrequested energy capacity');
});

// 2026-11-25 added (gun rules): the three cases of the new rules, on the same fixture.
test('a laser has no feed compartment: no bank room, no gunhouse reservation in the hull and no charging entry',()=>{
 const {s,f,key}=fixture([box(10,10,10)],{base:'claser'}/* 2026-11-25 was 'pd', which now has a gas compartment; a laser that is no point defence */);/* 2026-12-17 R24 conversion (user「記録ごと消して、古い保存はR24の部品に置き換えて」): old base twin6MT, the ship laser, deleted (loads as pd); no ship laser is left, so the fixture copies the craft laser claser's laser rule onto the same ship-mounted test gun with the craft and fixed flags cleared, so that only its laser rule decides */C.FITS[key]={...C.FITS[key],craft:false,fixed:false};assert.equal(C.FITS[key].gunRule.kind,'laser');C.placePart(s,'struct',[50,.5,0],[10,10,1],{form:'box',corner:0},false);assert.equal(C.needsCapacitor(f),false);assert.equal(status(s,f),undefined);assert.equal(C.weaponCapacitors(s).length,0);assert.ok(!C.allOccupied(s).some(p=>p.turretRoom||p.k==='capacitor'),'the embedded house of a laser reserves nothing');const S=C.computeStats(s);assert.equal(S.chargeInfo[f.id],undefined);near(S.chargingTotalVolume,0);
});

test('a turbolaser feed compartment is never under the least volume, and a compartment at the least holds its volleys and no more',()=>{
 const least=C.GUN_RULES.feedMinM3,per=C.CHARGE_TT_M3;assert.equal(least,50);
 // 1 TT a volley: 20 m³ by the volley, so the least 50 m³, holding 1 TT (not 50 × 0.05 = 2.5 TT).
 const {s,f}=fixture([box(5,1,5)],{tt:1}),spec=C.weaponChargeSpec(f);assert.ok(1/per<least);/* 2026-12-05 expectation changed (user「そこまで大きくない砲には内部区画は必要ないのでは？」「その線で実装して」「小型機でも無くす」, docs/parts-consolidation-2026-12-05.md): a single turbolaser or ion cannon under 2.5 TT a volley (GUN_RULES.feedMinM3 × CHARGE_TT_M3) has no room inside and no least volume; only a trench row keeps the least. Was: a 1 TT gun took the least 50 m³, 25 in its house and 25 inside */near(spec.volleyVolume,1/per);near(spec.targetVolume,1/per);near(spec.ttPerM3,per);assert.equal(C.gunRoomless(f),true);let q=status(s,f);near(q.required,1/per);near(q.externalUsed,1/per);near(q.internalRequired,0);near(q.volume,1/per);near(q.storedTT,1);near(q.ratio,1);assert.ok(!C.weaponCapacitors(s).some(p=>p.weaponId===f.id),'no room inside');
 // Two volleys still fit the least (40 m³ by the volleys); three need 60 m³, above the least, at the plain 0.05 TT/m³.
 f.chargeSalvos=2;let two=C.weaponChargeSpec(f);near(two.targetVolume,2/per);near(two.ttPerM3,per);/* physics review 2026-11-25: one volley's room is its share of the whole at the density the room holds its volleys at, not the least again */near(two.volleyVolume,1/per);q=status(s,f);near(q.volume,25/* what its house holds: nothing is asked inside */);near(q.internalRequired,0);near(q.storedTT,two.volleyTT)/* 2026-11-28 expectation changed (docs/gun-power-heat-spec-2026-11-28.md): a turbolaser's room holds one volley whatever its salvo setting, and no longer sets what the gun holds */;
 f.chargeSalvos=3;let three=C.weaponChargeSpec(f);near(three.targetVolume,3/per);assert.ok(three.targetVolume>least);near(three.ttPerM3,per);near(three.volleyVolume,1/per);q=status(s,f);near(q.required,3/per);near(q.storedTT,three.volleyTT)/* 2026-11-28 expectation changed (docs/gun-power-heat-spec-2026-11-28.md): a turbolaser's room holds one volley whatever its salvo setting */;
 // The 5 TT fixture gun is above the least: 100 m³ as before.
 const plain5=fixture(),big=C.weaponChargeSpec(plain5.f);near(big.targetVolume,5/per);near(big.ttPerM3,per);
});

// 2026-12-05 (user「その線で実装して」: a gun under 2.5 TT a volley has no room inside): the line itself. At exactly 2.5 TT the gun keeps its
// room (50 m³, the house's share and the rest inside); a little under it has none.
test('the line is 2.5 TT a volley: at it a gun keeps its room inside, just under it has none',()=>{
 const at=fixture([box(5,1,5)],{tt:2.5}),qa=status(at.s,at.f);assert.equal(C.gunRoomless(at.f),false);near(qa.required,50);near(qa.externalUsed,25);near(qa.internalRequired,25);assert.ok(C.weaponCapacitors(at.s).some(p=>p.weaponId===at.f.id&&p.k==='gunTrunk'));
 const under=fixture([box(5,1,5)],{tt:2.49}),qu=status(under.s,under.f);assert.equal(C.gunRoomless(under.f),true);near(qu.internalRequired,0);near(qu.externalUsed,25);assert.ok(!C.weaponCapacitors(under.s).some(p=>p.weaponId===under.f.id));near(qu.storedTT,2.49);near(qu.ratio,1);
});

test('a gun with a feed factor needs that many times the compartment for the same stored volley',()=>{
 /* 2026-12-17 R24 turret swap (user「最低口径と最低コイル長もなくして、PDFの式のみで」「充電の圧縮率も無くして、発熱量の損失分のみの追加」): old twin500MT had
    feedK ≈ 3.51 (drawn under the least coil and bore) and needed feedK times the compartment; now the least bore/coil and feedK are gone, no gun
    has a feed factor, and twin500MT stores its volley at the plain CHARGE_TT_M3 (k = 1). */
 for(const [key,d] of Object.entries(C.FITS))assert.equal(d.gunRule?.feedK,undefined,key+' has no feed factor');
 const k=1,per=C.CHARGE_TT_M3;/* 2026-12-17 R24 conversion (user「記録ごと消して、古い保存はR24の部品に置き換えて」): old base twin500MT, deleted; an old save loads it as twin200, the base now (also with no feed factor) */assert.equal(C.FITS.twin500MT,undefined);assert.equal(C.canonicalWeaponKind('twin500MT'),'twin200');assert.equal(C.FITS.twin200.gunRule.feedK,undefined,'twin200 has no feed factor');const {s,f,key}=fixture([box(10,3,5)],{base:'twin200'});assert.equal(C.FITS[key].gunRule.feedK,undefined);const spec=C.weaponChargeSpec(f);near(spec.volleyTT,5);near(spec.volleyVolume,5*k/per);near(spec.targetVolume,5*k/per);near(spec.ttPerM3,per/k);const q=status(s,f);near(q.required,5*k/per);/* with k = 1 the 100 m³ volley fits inside the 150 m³ gunhouse: housingUsed old 150 now min(150,100), internalRequired old 5k/per-150 now max(0,…) */near(q.housingUsed,Math.min(150,5*k/per));near(q.internalRequired,Math.max(0,5*k/per-150));near(q.volume,5*k/per);near(q.storedTT,5);near(q.ratio,1);
});
