// Physics review 2026-11-25 (third review of the gun rules), the points it failed:
// 1. the gunhouse's share of a gun's charge is counted at the density its feed compartment holds its volleys at (it was the fixed
//    0.05 TT/m3, which made the gunhouse's share larger than the whole charge for a gun at the least volume or with feedK);
// 2. a mount carries its own input factor, and fills at its own rate (a laser beside turbolasers filled at 1/mean of its rate);
// 4. the least feed compartment is for each gun: a battery's record stands for aggregateCount of them.
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),zlib=require('node:zlib'),assert=require('node:assert/strict'),{test}=require('node:test');
const root=path.resolve(process.env.KS_TEST_ROOT||path.join(__dirname,'..')),context=vm.createContext({console:{log(){},warn(){},error(){}}});
for(const file of ['data/reference.js','data/imperial2.js','data/fleet.js','js/core.js'])vm.runInContext(fs.readFileSync(path.join(root,file),'utf8'),context,{filename:file});
const C=vm.runInContext('Core',context),near=(a,b,e=1e-9)=>assert.ok(Math.abs(a-b)<=e*Math.max(1,Math.abs(a),Math.abs(b)),`${a} != ${b}`);
function built(key){const s=C.deserialize(JSON.parse(zlib.gunzipSync(fs.readFileSync(path.join(root,'data/examples',key,'design.json.gz')))));C.syncCompartments(s);C.remount(s);const S=C.computeStats(s);return {s,S,p:C.fleetProfile(S,s.name,s)};}
test('the least feed compartment is for each gun of a battery',()=>{
 /* 2026-12-17 R24 conversion (user「記録ごと消して、古い保存はR24の部品に置き換えて」): old single6MT (a 100 MT single turbolaser), now single200 (the 200 GT single turbolaser) because single6MT was deleted from C.FITS and loads as pd, a point defence; single200 keeps the role of a single gun under 2.5 TT a volley, roomless alone and given the least volume per gun in a trench row */
 const one=C.weaponChargeSpec({k:'single200',id:1}),forty=C.weaponChargeSpec({k:'single200',id:1,trenchAggregate:true,aggregateCount:40});
 /* 2026-12-05 expectation changed (user「そこまで大きくない砲には内部区画は必要ないのでは？」「その線で実装して」「小型機でも無くす」, docs/parts-consolidation-2026-12-05.md): a single turbolaser or ion cannon under 2.5 TT a volley (GUN_RULES.feedMinM3 × CHARGE_TT_M3) has no room inside and no least volume; only a trench row keeps the least. Was: one.targetVolume === feedMinM3 and the same density for both */near(one.targetVolume,one.volleyTT*(C.FITS.single200.gunRule.feedK>1?C.FITS.single200.gunRule.feedK:1)/C.CHARGE_TT_M3);assert.equal(C.gunRoomless({k:'single200',id:1}),true);assert.equal(C.gunRoomless({k:'single200',id:1,trenchAggregate:true,aggregateCount:40}),false);near(forty.targetVolume,40*C.GUN_RULES.feedMinM3);near(forty.volleyTT,40*one.volleyTT);
 const big=C.weaponChargeSpec({k:'oct40',id:1}),bigTen=C.weaponChargeSpec({k:'oct40',id:1,trenchAggregate:true,aggregateCount:10});near(bigTen.targetVolume,10*big.targetVolume);assert.ok(big.targetVolume>C.GUN_RULES.feedMinM3);
});
test('a gunhouse holds its share of the charge at the compartment\'s own density, never more than the whole',()=>{
 for(const key of ['cr90','hammerhead']){const {s,S,p}=built(key);let fed=0;
  for(const m of p.surface.mounts){const f=s.fits.find(x=>x.id===m.id);if(!C.needsCapacitor(f)){assert.equal(m.housingCapacity,undefined);continue;}fed++;
   const q=S.chargeInfo[f.id],spec=C.weaponChargeSpec(f);near(m.housingCapacity,q.housingUsed*spec.ttPerM3);assert.ok(m.housingCapacity<=m.capacity*(1+1e-9),`${key} #${m.id}: gunhouse ${m.housingCapacity} of ${m.capacity}`);assert.ok(spec.ttPerM3<C.CHARGE_TT_M3,'these guns are at the least volume or carry feedK');}
  assert.ok(fed>0);}
});
test('a mount carries its own input factor: a laser\'s is the plant\'s efficiency alone, a turbolaser\'s its charge factor over it',()=>{
 const {s,p}=built('hammerhead'),eta=p.energyModel.eta;let lasers=0,turbo=0;
 for(const m of p.surface.mounts){const d=C.fitSpec(s.fits.find(x=>x.id===m.id));near(m.inputK,C.weaponChargeFactor(d)/eta);near(m.power,d.power/eta);
  // filling at m.power for one cycle delivers one volley: the mount fills as fast as it fires
  near(m.power*m.cycle/C.TT/m.inputK,m.volleyTT,1e-6);
  if(d.gunRule.kind==='laser'){lasers++;near(m.inputK,1/eta);}else{turbo++;assert.ok(m.inputK>1/eta);}}
 assert.ok(lasers>0&&turbo>0,'the Sphyrna carries both kinds');assert.ok(C.weaponInputFactor(p)>1/eta,'and its mean factor is above a laser\'s own');
});
// Physics re-review 2026-11-25: the earlier fix gave a mount its own factor only in its per-step limit; the grant its module
// receives was still turned into charge by the ship's mean, so a laser beside turbolasers still filled at 1/mean of its rate.
// Each mount is granted its own rated input for one second, from empty: it fills by exactly its own rate (power / inputK), and
// what is left of a grant is what the mount did not take, in input.
test('granted its rated input, each mount fills at its own rate and is charged its own input',()=>{
 const {p}=built('hammerhead'),u=C.fleetUnit('a','hammerhead',JSON.parse(JSON.stringify(p)),0),mounts=u.p.surface.mounts,mean=C.weaponInputFactor(u.p);
 C.surfacePowerStep(u,C.fleetSystems(u),null,0,1e-9,0);for(const m of mounts)u.surfaceBanks[m.id]=0;
 u.pw={...(u.pw||{}),weaponInputs:Object.fromEntries(mounts.map(m=>[m.module,m.power]))};delete u.pw.weaponInputRemainingJ;
 const offered=mounts.reduce((n,m)=>n+m.power,0),dt=1;C.surfacePowerStep(u,C.fleetSystems(u),null,0,dt,offered);
 let lasers=0;for(const m of mounts){const want=Math.min(m.capacity,m.power*dt/C.TT/m.inputK),got=u.surfaceBanks[m.id];near(got,want,1e-6);
  // 2026-11-29 expectation changed (stage 1b, docs/gun-power-heat-spec-2026-11-28.md): a turbolaser's or ion cannon's turret takes w(f) of its input as
  // heat (w0 when cold), so it is charged its own input over (1 − w); a laser is charged its own input as before.
  const left=u.pw.weaponInputRemainingJ[m.module],taken=m.power*dt-left;near(taken,got*C.TT*m.inputK/(m.heat?1-C.turretHeatLoss(m.heat.w0,0):1),1e-6);
  if(m.inputK<mean*(1-1e-6)){lasers++;assert.ok(got>m.power*dt/C.TT/mean*(1+1e-6),'a laser takes more than the mean would have let it');}}
 assert.ok(lasers>0);near(u.surfaceLastFire.acceptedInputTT*C.TT,mounts.reduce((n,m)=>n+u.surfaceBanks[m.id]*C.TT*m.inputK/(m.heat?1-C.turretHeatLoss(m.heat.w0,0):1),0),1e-6);
});
