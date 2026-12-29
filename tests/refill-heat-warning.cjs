// 2026-12-04 E-13 (user「古い判定、誤った判定を全て作り直して」「シールドに限らず全て」; docs/judgment-audit-2026-12-04.md): the design screen warned of
// a refill's heat by comparing the refill's generator-size share with the whole heat store (no plant waste, no cooling, nothing kept spare),
// while the battle's start rule (shieldRefillSafe) counts all three. The CR-90 was told a refill would lose it (1.5 × the store) though the
// battle refills it safely; the Acclamator's figure was 46.4 × where the battle's is 4.0 ×. Both now read shieldRefillHeatFit, the warning
// after the heat figures (shieldRefillHeatStats, a stage of computeStats), for a cold store as a ship enters battle.
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),zlib=require('node:zlib'),assert=require('node:assert/strict'),{test}=require('node:test');
const root=path.resolve(process.env.KS_TEST_ROOT||path.join(__dirname,'..')),cx=vm.createContext({console:{log(){},warn(){},error(){}}});
for(const f of ['data/reference.js','data/imperial2.js','data/fleet.js','js/core.js'])vm.runInContext(fs.readFileSync(path.join(root,f),'utf8'),cx,{filename:f});
const C=vm.runInContext('Core',cx),core=fs.readFileSync(path.join(root,'js/core.js'),'utf8');
function stats(key){const s=C.deserialize(JSON.parse(zlib.gunzipSync(fs.readFileSync(path.join(root,'data/examples',key,'design.json.gz')))));C.syncCompartments(s);C.remount(s);const S=C.computeStats(s);return {S,p:C.fleetProfile(S,s.name,s)};}
test('the fit: the fill brings its share and the plant\'s waste; the room is the store left and the cooling through the fill, less the spare',()=>{
 const f=C.shieldRefillHeatFit(1e24,.1,2e22,3e22,1e23),w=f.J/1e24-.1;assert.ok(w>0&&w<1,'the plant\'s waste share');
 assert.ok(Math.abs(f.room-(2e22+3e22*1e24/1e23)*C.SHIELD_FIELD.refillHeatRoom)<=1e10,'the room');assert.equal(f.ok,f.J<=f.room);
 assert.equal(C.shieldRefillHeatFit(1e24,.1,-5,3e22,1e23).room,(3e22*1e24/1e23)*C.SHIELD_FIELD.refillHeatRoom,'a store over full leaves no room, not less');
});
test('the design screen warns exactly where the battle would not start a refill from a cold store',()=>{
 for(const [key,warns] of [['cr90',false],['acclamator',true]]){
  const {S,p}=stats(key),u=C.fleetUnit('u',key,p,0),h=C.heatOf(u);assert.equal(h.qJ,0,key+': a ship enters battle with a cold store');
  assert.ok(S.refillHeat,key+': the design figures');assert.equal(S.refillHeat.ok,C.shieldRefillSafe(u),key+': the design screen and the battle agree');
  const w=(S.warnings||[]).filter(x=>/再充填の熱/.test(x.text||''));assert.equal(w.length,warns?1:0,key+': '+w.map(x=>x.text).join(' / '));
  if(warns){assert.equal(w[0].code,'refill-heat');assert.match(w[0].text,new RegExp((S.refillHeat.J/S.refillHeat.roomJ).toFixed(1).replace('.','\\.')+' 倍'));}
 }
});
test('the old comparison is gone and the battle reads the same fit',()=>{
 assert.ok(!/蓄熱の容量の \$\{\(heatJ \/ storeJ\)/.test(core),'the share against the store alone');
 assert.ok(/function shieldRefillSafe\(u\)\{const h=heatOf\(u\);if\(!h\)return true;return shieldRefillHeatFit\(/.test(core));
 assert.ok(/heatStats,wingStats,shieldRefillHeatStats\]/.test(core),'a stage after the heat and wing figures');
});
