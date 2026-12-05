// 2026-12-05 G-7 (user「古い判定、誤った判定を全て作り直して」「シールドに限らず全て」; audit G-7): the fleet profile's gun rule rows (gunBandRules,
// ionRules) are one for each rule, not one for each kind of fit. Before, the first fit of a kind gave its rule (reach, fade, hold) to every
// fit of that kind: a TIE/in's two 860 m lasers reached 1,663 m with the four long ones' fade, a B-wing's 860 m lasers 1,710 m.
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict'),{test}=require('node:test');
const root=path.resolve(process.env.KS_TEST_ROOT||path.join(__dirname,'..')),cx=vm.createContext({console:{log(){},warn(){},error(){}}});
for(const f of ['data/reference.js','data/imperial2.js','data/user-examples.js','data/fleet.js','js/core.js'])vm.runInContext(fs.readFileSync(path.join(root,f),'utf8'),cx,{filename:f});
const C=vm.runInContext('Core',cx),profile=key=>{const s=C.buildDesign(key);return C.fleetProfile(C.computeStats(s),s.name,s);};

test('a TIE/in\'s lasers of two barrels keep two rules: beyond the short ones\' reach only the long ones\' share is left',()=>{
 const rows=profile('craft_tie_in').gunBandRules.close;assert.equal(rows.length,2,JSON.stringify(rows));
 const [long,short]=[...rows].sort((a,b)=>b.rangeM-a.rangeM);assert.ok(long.rangeM>1600&&short.rangeM<900,`${long.rangeM} ${short.rangeM}`);assert.ok(long.fadeM>short.fadeM);
 const d=1200,want=long.w*Math.exp(-d/long.fadeM)/(long.w+short.w);assert.ok(Math.abs(C.gunRulesShare(rows,d)-want)<1e-12,'the short lasers are out of reach');
 assert.ok(Math.abs(C.gunRulesShare(rows,500)-(long.w*Math.exp(-500/long.fadeM)+short.w*Math.exp(-500/short.fadeM))/(long.w+short.w))<1e-12,'each fades by its own rule');});

test('a B-wing\'s ion guns keep each its own hold; one rule stays one row',()=>{
 const p=profile('craft_bwing'),ion=p.ionRules;assert.ok(ion.length>=2,JSON.stringify(ion));for(const r of ion){assert.equal(r.kind,'ion');assert.equal(r.holdM,r.rangeM,'C-6: an ion bolt holds to its reach');}
 assert.equal(p.gunBandRules.close.length,2,'its 1,710 m laser and its 860 m ones');
 assert.equal(profile('craft_xwing').gunBandRules.close.length,1,'the X-wing\'s four lasers of one barrel: one row');});
