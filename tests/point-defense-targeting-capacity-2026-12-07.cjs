// 2026-12-07 (user「照準処理能力の対象に点防御は数えないで。点防御は自己完結したCIWS」): the targeting check (craftSystemRequirements →
// craftSystemsStats) counted every weapon fit in its demand, the point-defence mounts too, so a ship's point defence lowered the share of the
// targeting capacity its guns got (targetRatio → fireK → accuracy) and raised the shortage warning. A point-defence mount (weaponRoles:
// alone or dual-purpose; it never fires at a ship, Q-3) aims itself: it takes no share of the targeting capacity, nor of the fire-control
// rooms (aimGuns, the guns a ship's fire-control rooms serve). Its laser gas and power are counted as before.
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict'),{test}=require('node:test');
const root=path.resolve(process.env.KS_TEST_ROOT||path.join(__dirname,'..')),cx=vm.createContext({console:{log(){},warn(){},error(){}},performance});
for(const f of ['data/reference.js','data/imperial2.js','data/fleet.js','js/core.js'])vm.runInContext(fs.readFileSync(path.join(root,f),'utf8'),cx,{filename:f});
const C=vm.runInContext('Core',cx);
// A 100 m hull with no fire-control room, its fits along the back.
function ship(fits){const s=C.newShip({L:100,W:40,H:20},'Point defence targeting');s.parts=s.parts.filter(p=>p.k!=='firecontrol'&&p.k!=='targetComputer');
 s.fits=fits.map((f,i)=>({id:100+i,p:[20+i*12,20,0],a:2,ped:0,base:0,low:0,float:false,...(typeof f==='string'?{k:f}:f)}));return s;}
const stats=s=>{const S=C.computeStats(s);return {S,R:C.craftSystemRequirements(s,S),cs:S.craftSystems,p:C.fleetProfile(S,s.name,s)};};
const shortage=S=>S.warnings.filter(w=>/^照準処理能力が不足しています/.test(w.text));

test('the point-defence kinds are the two point-defence lasers',()=>{
 const pd=Object.entries(C.FITS).filter(([,d])=>d.cat==='w'&&!d.retired&&C.weaponRoles(d).pointDefense).map(([k])=>k).sort();
 assert.deepEqual(pd,['ciws8','monCalPD','monCalPDRing'/* 2026-12-30 the Mon Calamari ships' ring-mounted gun (docs/mon-cal-ships-2026-12-30.md) */,'pd','pdQuad01','pdQuad40','pdTwin03','quadL200MT']/* 2026-12-27 (user「足りないターボレーザーなども構造で作った上でそのメッシュを使い武装として実装して」): the close-in octuple and the 200 MT anti-air quad are added (old: the other five) *//* 2026-12-17 (user「JSONに入ってる装備は全て実装して」, answer「全部 1 MT」): old the two point-defence guns; the R24 sheets 01/03/40 add three 1 MT point-defence guns */);assert.equal(C.weaponRoles(C.FITS.single40).pointDefense,false,'a turbolaser is not point defence');
});

test('a ship armed with point defence alone asks no targeting capacity and has no shortage',()=>{
 for(const k of ['pd','monCalPD']){const {S,R,cs,p}=stats(ship([k,k,k,k]));
  assert.equal(R.targetDemand,0,k);assert.equal(cs.targetDemand,0);assert.equal(cs.targetRatio,1);assert.equal(cs.fireK,1,'accuracy is not lowered');
  assert.equal(shortage(S).length,0,'no shortage warning');assert.equal(S.aimGuns,0,'no gun for the fire-control rooms');assert.equal(p.aimRatio,1);
  assert.ok(R.gasTTs>0,'its laser gas is still counted');}
});

test('with a turbolaser, only the turbolaser is counted; the point defence still spends gas',()=>{
 const tl=stats(ship(['single40'])),mixed=stats(ship(['single40','pd','pd','pd'])),pdOnly=stats(ship(['pd','pd','pd']));
 assert.equal(mixed.R.targetDemand,tl.R.targetDemand);assert.equal(mixed.R.targetDemand,1);assert.equal(mixed.S.aimGuns,1);
 assert.equal(mixed.cs.fireK,tl.cs.fireK,'the same accuracy as the turbolaser alone');assert.equal(mixed.S.accuracy,tl.S.accuracy);
 assert.ok(Math.abs(mixed.R.gasTTs-(tl.R.gasTTs+pdOnly.R.gasTTs))<1e-12,'the gas is the sum of both');
 assert.equal(shortage(mixed.S).length,1,'the turbolaser alone is still short of a fire-control room');assert.match(shortage(mixed.S)[0].text,/必要 1 基分/);
});

test('a scaled point-defence mount counts nothing either',()=>{
 const big=stats(ship([{k:'pd',scale:2},{k:'monCalPD',scale:1.5}]));assert.equal(big.R.targetDemand,0);assert.equal(big.cs.fireK,1);
});

test('the fire-control room describes it, and saved profiles are recomputed',()=>{
 assert.match(C.PARTS.firecontrol.desc,/点防御は自己完結しているので数えません。/);assert.ok(C.FLEET_PROFILE_VERSION>=61);
});

test('the systems installed on a design size the fire-control room for its guns, not its point defence',()=>{
 const fixture=fits=>{const s=C.newShip({L:20,W:10,H:5},'Installed systems');/* 2026-12-07 fixture changed (user「乗員区画は貯蔵区画らと同様、重ねは拒否する形にして。空き区画に個別配置のパーツを置ける。」): the crew zone over the whole interior would now hold the parts placed in it out of use; this test does not use living space (a ship without a crew zone fights with its full crew, 97d5ad03), so the fixture keeps no zones. No expectation changed. */
  s.parts.push({id:1,k:'cockpit',d:.97,room:[1.1,.7,1.2],c:[8.9,2,0],seats:1});s.nextId=20;s.fits.push(...fits.map((k,i)=>({id:3+i,k,scale:1,p:[18-i*3,4,0],a:2,base:0,ped:0})));C.computeStats(s);
  C.installCraftSystems(s,{mass:20,anchors:[[10,2,0]]});return s.parts.filter(p=>p.k==='firecontrol');};
 /* 2026-12-07 #89 (user「制御システム区画（航法＋射撃管制を 1 つの箱に統合）」): the installer now always fits one control-systems zone,
    at least the navigation's 0.01 m³, so point defence alone gets one room of the navigation's size — none of it for the point defence; was 0 rooms. */
 const pdOnly=fixture(['pd','pd']);assert.equal(pdOnly.length,1,'point defence alone: one room, for the navigation');
 const gun=fixture(['claser']),mixed=fixture(['claser','pd','pd']);assert.equal(gun.length,1);assert.equal(mixed.length,1);
 assert.ok(C.partVolume(pdOnly[0])<=C.partVolume(gun[0])+1e-12,'no larger than the room for one gun (here both are the navigation minimum): the point defence adds nothing');
 assert.equal(C.partVolume(mixed[0]),C.partVolume(gun[0]),'the same room as for the gun alone');
});

// Physics review (2026-12-07): the fire-control rooms' guns (aimGuns) are judged by the fit's migrated kind, as the targeting demand is
// (fitSpec): a legacy light turbolaser fit ('ltl', now the point-defence laser) counts in neither.
test('a legacy point-defence fit counts in neither the demand nor the fire-control rooms\' guns',()=>{
 const {S,R}=stats(ship(['ltl','ltl']));assert.equal(R.targetDemand,0);assert.equal(S.aimGuns,0);
});
