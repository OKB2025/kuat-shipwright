'use strict';
// 2026-12-27 (user「SPHAと同じエネルギーを使うレールガンも作ればいい」「連射して合計をそろえる」; docs/heavy-railgun-2026-12-27.md): the heavy railgun of the list, and the SPHA's chassis with it as an example of its own.
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),zlib=require('node:zlib');
const root=path.resolve(process.env.KS_TEST_ROOT||path.join(__dirname,'..')),x=vm.createContext({console,navigator:{language:'en-US'}});for(const f of ['data/reference.js','data/imperial2.js','data/fleet.js','js/core.js','js/lang-en.js','js/i18n.js'])vm.runInContext(fs.readFileSync(path.join(root,f),'utf8'),x,{filename:f});
const {C,B}=vm.runInContext('({C:Core,B:YardFleetData.blueprints})',x),design=k=>JSON.parse(zlib.gunzipSync(fs.readFileSync(path.join(root,'data/examples',k,'design.json.gz'))));
const beam=B.spha_t.ground.guns.find(g=>g.beam),cycleS=beam.beam.burnS+beam.beam.chargeS,rail=B.spha_rail.ground.guns.find(g=>g.shell);

test('in the time an SPHA-T burns and charges once the gun throws what that beam pours out, over 20 km',()=>{
 const g=C.listPresetPart('gunRailgunHeavy'),r=C.fitSpec(g).gunRule;assert.equal(C.gunModeOf(g),'howitzer');assert.equal(r.boreM,1.2);assert.ok(Math.abs(r.rail.shell.kg-23846)<1);assert.ok(Math.abs(r.shotKt/1e6-343.6)<.1);
 const all=cycleS/r.rail.everyS*r.shotKt/1e9;assert.ok(Math.abs(all/beam.beam.tt-1)<.06,`${all} TT against ${beam.beam.tt}`);assert.ok(r.rail.lob.rangeM>30000&&r.rail.lob.nearM<1000);/* 2026-12-30 through the air, over a round world (docs/railgun-reach-2026-12-30.md) */
 // It is an ordinary gun of the list, fired flat as a railcannon as well; loaded with the two shells it holds by itself.
 const flat=C.fitSpec({...g,fire:{...g.fire,mode:'rail'}}).gunRule;assert.deepEqual([flat.boreM,flat.barrelM,flat.rail.shell.kg],[r.boreM,r.barrelM,r.rail.shell.kg]);assert.ok(flat.rail.mps>6*r.rail.mps);assert.equal(C.shellRoundsOwn(g),2);
});
test('the SPHA\'s chassis carries it: lighter than the SPHA-T, as fast on the same legs, with its shells aboard; the SPHA-T is as it was',()=>{
 const a=B.spha_rail,b=B.spha_t,A=a.ground,T=b.ground;assert.deepEqual([a.listing.vehicle,a.listing.faction,A.legs,A.speed],[true,'empire',T.legs,T.speed]);assert.ok(A.mass<T.mass&&A.climb>=T.climb);assert.ok(a.battle?.url);
 assert.deepEqual([rail.name,rail.shell,rail.rounds,rail.cycle],['重砲','proton',17,6]);assert.ok(Math.abs(rail.kt/1e6-343.6)<.1);assert.ok(rail.lob[0]>30000)/* 2026-12-30 33 km through the air, 39 km without it (docs/railgun-reach-2026-12-30.md) */;assert.ok(T.guns[0].beam&&T.mass>44000)/* 2026-12-27 44,750 t with the volumes of the closed solids (#332); 45,371 t before */;
 // One shot pushes the vehicle by a third of a metre a second, and with the gun held fast its push is a quarter of the weight.
 const q=C.fitSpec(C.listPresetPart('gunRailgunHeavy')).gunRule,kg=A.mass*1000;assert.ok(q.rail.kgms/kg<.35*C.RAIL_KICK.k);/* 2026-12-28 the kick is three times the shell's momentum */assert.ok(C.CRAFT_SHELL.lobPa*Math.PI/4*q.boreM**2/(kg*C.CRAFT_SHELL.g)<.3);
 // Its shells lie in two magazines each long enough for a shell; nothing of the beam's dish is left ahead of the barrel's housing.
 const d=design('spha_rail'),mags=d.parts.filter(p=>p.k==='shellMag');assert.equal(mags.length,2);for(const m of mags)assert.ok(m.room[0]>=rail.size[1]);assert.equal(d.parts.filter(p=>p.k==='gen').length,1);assert.ok(!rail.dish&&!d.parts.some(p=>p.k==='struct'&&p.c[0]>52));
});
test('its texts read in English',()=>{const q=C.LIST_PRESETS.find(q=>q.id==='gunRailgunHeavy');for(const s of [q.name,q.sub])assert.doesNotMatch(x.KSI18n.t(s),/[぀-ヿ㐀-鿿]/,s);});
