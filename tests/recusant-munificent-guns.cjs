// The Recusant's and the Munificent's model-cut guns (docs/recusant-munificent-guns.md): catalog outputs as the user
// set them, fixed mounts that bear along the bow, the example placements, and the crew still fitting aboard.
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict'),{test}=require('node:test');
const root=path.resolve(process.env.KS_TEST_ROOT||path.join(__dirname,'..')),cx=vm.createContext({console,performance:{now:()=>0}});
for(const file of ['data/reference.js','data/imperial2.js','data/user-examples.js','data/fleet.js','js/core.js'])vm.runInContext(fs.readFileSync(path.join(root,file),'utf8'),cx,{filename:file});
const C=vm.runInContext('Core',cx),near=(a,b,e=1e-9)=>assert.ok(Math.abs(a-b)<=e,`${a} != ${b}`);

test('catalog outputs follow the user (2 PT prow gun, 360 TT twins, 2.5 PT x2 bow gun, 300 GT rapid ventral twins)',()=>{
 /* 2026-12-17 R24 conversion (user「記録ごと消して、古い保存はR24の部品に置き換えて」): old row ['recTwin',2,360,false] (the hanging twin, retired into recKeel with its record kept); recTwin and its rec_twin_pod record are deleted and an old save loads it as recKeel, which is checked in its own row, so the recTwin row becomes the conversion check below */
 assert.equal(C.FITS.recTwin,undefined);assert.equal(C.canonicalWeaponKind('recTwin'),'recKeel');assert.equal(C.REFERENCE_ASSETS.rec_twin_pod,undefined,'rec_twin_pod removed with its record');
 for(const [k,barrels,bolt,fixed] of [['recProw',1,2000,true],['recKeel',4/* 2026-12-17 R24 turret swap (user「4門の固定砲1種に統合」): old 2 barrels, now 4 because R24 43 is one fixed mount with two upper and two lower 360 TT barrels and recTwin was merged into it */,360,true],['munBow',2,2500,true],['munTwin',2,.2/* 2026-12-17 R24 turret swap (user「砲塔のモデル入れ替え」, answer 2026-12-17): munTwin (42, mun_ventral_twin50) is now 200 GT a barrel (was 300 GT) */,false]]){
  const d=C.FITS[k],a=C.REFERENCE_ASSETS[d.asset];assert.ok(a,k+' asset registered');
  // 2026-11-24 expectation changed (gun rules; docs/benchmarks/gun-rules-2026-11-24/expectation-changes.md): a cycle charges every
  // barrel's shot with its confinement, gunRule.shotChargeTT = E × (1 + barrel ÷ 19 m), at the charging rate (power = chargeRateTT × TT;
  // was power × cycle = the salvo's energy). munTwin's cycle is its charging time (gunRule.cycle; was 0.2 s).
  assert.equal(d.barrels,barrels,k);near(d.boltTT,bolt);near(d.tt,barrels*bolt);const r=d.gunRule;assert.equal(r.kind,'turbolaser',k);
  near(d.power*d.cycle/C.TT,barrels*r.shotChargeTT,barrels*r.shotChargeTT*1e-12);near(r.shotChargeTT,bolt*(1+C.GUN_RULES.r24.tlHeat)/* 2026-12-17 R24 turret swap (user「充電の圧縮率も無くして、発熱量の損失分のみの追加」): old bolt × (1 + barrel ÷ 19 m) × compression (2026-11-24/11-28), now bolt × (1 + 3 %) because a shot's charge adds only the PDF's charging heat loss (TL 3 %) */,bolt*1e-12);assert.equal(d.cycle,r.cycle);near(d.power,r.chargeRateTT*C.TT,d.power*1e-12);
  assert.equal(!!d.fixedMount,fixed,k);assert.equal(a.muzzlePoints.length,barrels,k+' a muzzle per barrel');
  if(k==='munTwin'){near(d.cycle,r.cycle);near(d.tt,.4);assert.equal(d.name,'腹部200GT 2連装速射砲');near(a.boltTT,.2);near(a.volleyTT,.4);}/* 2026-12-17 R24 turret swap (user answer 2026-12-17): 200 GT a barrel, 0.4 TT a volley, renamed 「腹部200GT 2連装速射砲」 (was 300 GT, 0.6 TT, 「腹部300GT 2連装速射砲」) */
  /* 2026-12-17 R24 conversion (user「記録ごと消して、古い保存はR24の部品に置き換えて」): old — a meshRemoved record was allowed for recTwin only; there are no such records now, so every gun here is held to the triangle budget */assert.equal(a.meshRemoved,undefined,k);assert.ok(a.faces<=5000,k+' triangle budget')/* 2026-12-17 (user「データだけ残ってるものも消して」): recTwin, retired into recKeel, keeps its record but its rec_twin_pod mesh is removed, so it has no triangle count to hold to the budget */;assert.equal(C.weaponModelScale({k}),1,k+' native model size');assert.equal(C.needsCapacitor({k}),true,k+' charges like any gun');}
});

test('the Recusant carries the three bow guns at the model positions, the flank ball ports, and its crew fits',()=>{
 const s=C.buildDesign('recusant'),S=C.computeStats(s),at=k=>s.fits.filter(f=>f.k===k);
 for(const [k,p] of [['recProw',[906.9,14.29,0]],['recTwin',[1071.4,52.86,0]],['recKeel',[1095.7,60.32,0]]]){
  const [f]=at(k);assert.ok(f&&!f.float,k);f.p.forEach((v,i)=>near(v,p[i],.02));}
 assert.deepEqual(Array.from(S.fitInfo[at('recProw')[0].id]),[1,0,0,0,0,0],'the fixed prow gun bears along the bow');
 assert.equal(at('monCal34').filter(f=>/^flank-ball/.test(f.batteryZone)).length,16);assert.equal(at('monCalPD').length,10);
 assert.equal(at('stl').length,0,'the old prow twin is gone');
 assert.ok(S.habit>=1,'crew fits: '+S.habit);
});

test('the Munificent carries the bow gun and 18 ventral twins with barrels outboard, and its crew fits',()=>{
 const s=C.buildDesign('munificent'),S=C.computeStats(s),tw=s.fits.filter(f=>f.k==='munTwin');
 const [bow]=s.fits.filter(f=>f.k==='munBow');assert.ok(bow&&!bow.float);assert.deepEqual(Array.from(S.fitInfo[bow.id]),[1,0,0,0,0,0]);
 assert.equal(s.fits.filter(f=>['ion','monCal150Ion','stl'].includes(f.k)).length,0,'the ion cannons and the old prow twins are gone');
 assert.equal(tw.length,18);for(const f of tw){assert.equal(f.float,false);const g=C.authoredTurretGeometry(f);assert.ok(Math.sign(g.fw[2])===Math.sign(f.p[2])&&Math.abs(g.fw[2])>.99,'barrels point outboard');}
 assert.ok(S.habit>=1,'crew fits: '+S.habit);
});
