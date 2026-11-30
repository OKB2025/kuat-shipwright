const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict'),{test}=require('node:test');
const root=path.resolve(process.env.KS_TEST_ROOT||path.join(__dirname,'..')),cx=vm.createContext({console});
for(const file of ['data/reference.js','data/imperial2.js','data/fleet.js','js/core.js']){
 let source=fs.readFileSync(path.join(root,file),'utf8');
 if(file==='js/core.js'){
  // Expose the registered source recipe so family/seat checks run before the
  // separate common propulsion and thermal refit, without duplicating recipes.
  const hook='SHIP_EXAMPLES[d.key]={...example,build:';assert.equal(source.split(hook).length,2);
  source=source.replace(hook,'SHIP_EXAMPLES[d.key]={...example,_testBuild:d.build,build:');
 }
 vm.runInContext(source,cx,{filename:file});
}
const C=vm.runInContext('Core',cx),ships=new Map();
function ship(key){if(!ships.has(key))ships.set(key,C.SHIP_EXAMPLES[key]._testBuild(key.startsWith('recusant')?{}:{stage:'fitted'}));return ships.get(key);}
const plans={
 // v25 (PR #112): the MC-30C carries no tractor beams (user's instruction); trc:2 removed.
 mc30c:{monCalPD:10,single500:16,cmsl:8},
 mc75:{monCalPD:20,monCal34:12,monCal150Ion:16,cmsl:12,trc:6},
 munificent:{munBow:1,munTwin:18,pd:58},
 providence:{monCalPD:58,monCal200Triple:14,cmsl:34,trc:4},
 providenceDn:{monCalPD:24,monCal80:34,monCal200Triple:14,cmsl:34,trc:10},
 recusant:{recProw:1,recTwin:1,recKeel:1,refVen:4,pd:30,monCal34:26,monCalPD:10},
 recusantDn:{stl:9,refVen:21,pd:90,monCal34:24},
 lucrehulk:{monCalPD:4,monCal34:28,quad1Rapid:14,trc:6},
 /* 2026-11-14 user decision: the dorsal point-defence pair on the nose of the armoured blister is left out (400 -> 398) */subjugator:{monCalPD:398,monCal34:700,monCal80:20,monCal200Triple:20,cmsl:10,trc:2}
};
for(const [key,counts] of Object.entries(plans))test(`${key} preserves its curated weapon roster and native spherical seats`,()=>{
 const s=ship(key),weapons=s.fits.filter(f=>C.FITS[f.k]?.cat==='w');
 if(key.startsWith('providence'))assert.equal(s.fits.filter(f=>(C.fitSpec(f).ion||0)>0).length,0,'the current Providence recipes omit both bow ion cannons');
 if(key==='mc30c'){assert.equal(s.fits.filter(f=>C.fitSpec(f).ion>0).length,0,'no oversized ion batteries');for(const f of s.fits.filter(f=>f.k==='single500')){assert.equal(C.fitSpec(f).boltTT,.5);assert.equal(C.fitSpec(f).barrels,1);assert.equal(C.fitSpec(f).cycle,C.FITS.single500.cycle);}}
 for(const [kind,total] of Object.entries(counts))assert.equal(s.fits.filter(f=>f.k===kind).length,total,kind);
 for(const f of weapons){
  assert.ok(Object.hasOwn(counts,f.k),'no obsolete or unrelated weapon '+f.k);assert.equal(f.float,false,'seated '+f.id);
  assert.ok(f.p.every(Number.isFinite),'finite mount '+f.id);
  if(f.k.startsWith('monCal')||f.k==='single500'){
   assert.equal(C.isBallTurret(f),true);assert.equal(C.fitSpec(f).barrels,['monCalPD','monCal200Triple'].includes(f.k)?3:1);
   // Probe only the local contact face, so a valid trench wall is not replaced
   // by a more distant outer surface during the assertion.
   const up=C.fitUp(f),h=C.rayEnv(s,C.add(f.p,C.mul(up,.1)),C.mul(up,-1),{maxT:.2,structOnly:true});
   assert.ok(h,'native contact '+f.k+' #'+f.id);assert.ok(C.len(C.sub(h.p,f.p))<.025,'flush spherical seat '+f.id);
  }
 }
});

test('curated CIS model-cut gun yields, cadences and native variant branches are retained',()=>{
 for(const [key,barrels,boltTT,cycle] of [['recProw',1,2000,15],['recTwin',2,360,15],['recKeel',2,360,15],['munBow',2,2500,1.6],['munTwin',2,.3,.2]]){
  const d=C.FITS[key];assert.equal(d.barrels,barrels,key);assert.equal(d.boltTT,boltTT,key);/* 2026-11-24 gun rules: the interval is the charging time of the shots (the table's 15 / 15 / 15 / 1.6 / 0.2 s are kept as gunLegacy.cycle) */assert.equal(d.gunLegacy.cycle,cycle,key);assert.equal(d.cycle,d.gunRule.cycle,key);assert.ok(Math.abs(d.cycle-barrels*d.gunRule.shotChargeTT/d.gunRule.chargeRateTT)<=1e-12*d.cycle,key+' fires as fast as it charges');assert.ok(Math.abs(d.gunRule.shotChargeTT-boltTT*(1+d.gunRule.barrelM/19)*(d.gunRule.compression||1)/* 2026-11-28 expectation changed (docs/gun-power-heat-spec-2026-11-28.md, user「射程分のプラスの圧縮電力」): a shot's charge also carries the compression for its range, gunRule.compression */)<=1e-9*boltTT,key);assert.equal(d.tt,barrels*boltTT,key);assert.equal(C.weaponModelScale({k:key}),1,key+' retains the source-model scale');
 }
 const rec=ship('recusant');assert.equal(rec.fits.filter(f=>f.k==='monCal34'&&f.batteryZone.startsWith('flank-ball')).length,16);assert.equal(rec.fits.filter(f=>f.k==='monCal34'&&/^(port|stbd)-side$/.test(f.batteryZone)).length,10);
 const dn=ship('recusantDn');assert.equal(dn.fits.filter(f=>['recProw','recTwin','recKeel'].includes(f.k)).length,0,'the existing dreadnought branch keeps its separate armament');
 assert.equal(ship('munificent').fits.filter(f=>C.fitSpec(f).ion>0).length,0,'the curated Munificent omits ion batteries');
});
test('Subjugator keeps both fixed hyper-ion cannons alongside its spherical battery refit',()=>{
 const s=ship('subjugator'),guns=s.parts.filter(p=>p.k==='hion');assert.equal(guns.length,2);
 for(const gun of guns){assert.equal(gun.d,310.8);assert.ok(s.parts.some(p=>p.id===gun.reactor&&p.k==='gen'));}
});
test('Lucrehulk rapid quads use the full CIS model and the LH-3210 freighter removes every gun',()=>{
 const s=ship('lucrehulk'),guns=s.fits.filter(f=>f.k==='quad1Rapid');assert.equal(guns.length,14);
 for(const f of guns){const d=C.fitSpec(f);assert.equal(d.barrels,4);assert.equal(d.tt,4);assert.ok(d.fm>=C.fitSpec({k:'quad500'}).fm);assert.equal(f.float,false);assert.ok(guns.some(g=>g!==f&&Math.abs(g.p[0]-f.p[0])<.01&&Math.abs(g.p[2]+f.p[2])<.01),'mirrored equatorial rapid battery');}
 const cargo=ship('lh3210');assert.equal(cargo.fits.filter(f=>C.FITS[f.k]?.cat==='w'&&f.k!=='trc').length,0);assert.equal(cargo.fits.filter(f=>f.k==='trc').length,6);
});
// v25 (PR #112): the Dreadnaught's armament is the user's design (34 TT spherical turbolasers in the blisters,
// triple spherical PD lasers, 6 MT single heavy lasers), replacing the v22 Legends roster (quad200/twin200/pd).
// The mean shot of a laser's barrels by the laser rule (20 + 780 x (bore^2 - 0.01) / 0.15 kt), in TT.
const sameTT=(a,b,label,rel=1e-12)=>assert.ok(Math.abs(a-b)<=rel*Math.abs(b),`${label}: ${a} != ${b}`);
function laserBolt(k){const r=C.FITS[k].gunRule;assert.equal(r.kind,'laser',k);for(const b of r.perBarrel)sameTT(b.kt,C.laserShotKt(b.bore),k+' barrel');return r.perBarrel.reduce((n,b)=>n+b.kt,0)/r.perBarrel.length/C.KT_PER_TT;}
// 2026-11-25 (user decision): single6MT, twin500MT, quad500MT and sphyrnaTwin500MT are turbolasers whose shot is the decided one
// (GUN_RULES.turbolaserShot: 100 MT, 200 GT, 200 GT, 200 MT), not the laser shot of their drawn bores. Their models are unchanged,
// so the drawn bore is still on the rule (drawnBoreM) and the gun needs a feed compartment.
function turboBolt(k){const r=C.FITS[k].gunRule,tt=C.GUN_RULES.turbolaserShot[k];assert.equal(r.kind,'turbolaser',k);assert.ok(tt>0,k);sameTT(r.shotKt/C.KT_PER_TT,tt,k+' rule shot');assert.equal(C.needsCapacitor({k}),true,k);return tt;}
test('CR90 native light/heavy guns and the Dreadnaught armament from the user design retain their distinct rosters',()=>{
 const cr=ship('cr90');for(const [k,n] of Object.entries({twin500MT:2,single6MT:4}))assert.equal(cr.fits.filter(f=>f.k===k).length,n,k);
 const native=cr.fits.filter(f=>C.FITS[f.k]?.cat==='w');assert.equal(native.length,6);assert.ok(native.every(f=>['twin500MT','single6MT'].includes(f.k)));/* 2026-11-25: both are turbolasers with the decided shot (twin500MT 200 GT, single6MT 100 MT); 2026-11-24 they were lasers by their drawn bores (285 kt, 117 kt), before that 500 MT and 6 MT. The drawn bores are as they were. */for(const f of native)sameTT(C.fitSpec(f).boltTT,turboBolt(f.k),f.k);sameTT(turboBolt('twin500MT'),.2,'twin500MT');sameTT(turboBolt('single6MT'),1e-4,'single6MT');sameTT(C.FITS.twin500MT.gunRule.drawnBoreM,.2468,'twin500MT drawn bore',.01);sameTT(C.FITS.single6MT.gunRule.drawnBoreM,.1692,'single6MT drawn bore',.01);
 const dn=ship('dreadnaught');for(const [k,n] of Object.entries({monCal34:10,monCalPD:20,single6MT:10}))assert.equal(dn.fits.filter(f=>f.k===k).length,n,k);assert.equal(dn.fits.length,40);
 assert.equal(cr.fits.filter(f=>f.k.startsWith('monCal')||f.k.startsWith('casemate')).length,0);
 for(const s of [cr,dn])assert.equal(s.fits.filter(f=>f.float).length,0);
});

// v25 (PR #112): the GR-75's two guns are the user's design: small turrets (cturret) under the forward hull, not the v22 top PD guns.
test('GR-75 carries exactly two small turrets from the user design',()=>{
 const s=ship('gr75'),guns=s.fits.filter(f=>C.FITS[f.k]?.cat==='w');assert.equal(guns.length,2);assert.ok(guns.every(f=>f.k==='cturret'&&!f.float&&f.a===3));assert.ok(guns.some(f=>f.p[2]>0)&&guns.some(f=>f.p[2]<0));
});

test('Sphyrna uses two native bow twin heavy lasers and one aft twin light turbolaser',()=>{
 const s=ship('hammerhead'),guns=s.fits.filter(f=>C.FITS[f.k]?.cat==='w'),bow=guns.filter(f=>f.k==='twin6MT'),aft=guns.filter(f=>f.k==='sphyrnaTwin500MT');assert.equal(s.name,'スフィルナ級コルベット');assert.equal(guns.length,3);assert.equal(bow.length,2);assert.equal(aft.length,1);assert.ok(bow.some(f=>f.p[2]<0)&&bow.some(f=>f.p[2]>0));assert.ok(bow.every(f=>f.p[0]>aft[0].p[0]));/* 2026-11-24: lasers by bore. The bow twin's two barrels differ (0.364 m 658 kt, 0.554 m 1.57 MT); boltTT is their mean. The aft twin is (2026-11-25) a 200 MT light turbolaser, GUN_RULES.turbolaserShot; it was a 261 kt medium laser by its drawn bore, which is unchanged. */for(const f of bow){assert.equal(C.fitSpec(f).barrels,2);sameTT(C.fitSpec(f).boltTT,laserBolt('twin6MT'),'twin6MT');}assert.deepEqual(Array.from(C.FITS.twin6MT.gunRule.perBarrel,b=>Math.round(b.kt)),[658,1566]);assert.equal(C.fitSpec(aft[0]).barrels,2);sameTT(C.fitSpec(aft[0]).boltTT,turboBolt('sphyrnaTwin500MT'),'sphyrnaTwin500MT');sameTT(turboBolt('sphyrnaTwin500MT'),2e-4,'sphyrnaTwin500MT');assert.equal(Math.round(C.laserShotKt(C.FITS.sphyrnaTwin500MT.gunRule.drawnBoreM)),261,'the drawn bore is unchanged');assert.ok(guns.every(f=>f.float===false));
});
