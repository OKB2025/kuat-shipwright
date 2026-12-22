/* 2026-12-06 new zone model (user: an undivided design is one empty zone, 「空き区画のまま」): with no crew zone a design has no living
   space and no life support from it, so the fixture ships below get a crew zone over the whole interior (crewZone), which is what an undivided design
   was before. (Later the same day the needed crew was made to be aboard in battle anyway; these fixtures still need the living space.) */
// A shot that gets through surface armour is recorded for the battle X-ray
// replay (u.hitLog, read by hitcamDraw / voyHitText in js/app.js) and handed
// to ctx.hit, the same as a penetration of the box armour zones. Before this,
// combatResolve's surface path ran combatPenetrate without a record, so ships
// with surface armour (every current example) never produced a replay.
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict'),{test}=require('node:test');
const root=path.resolve(process.env.KS_TEST_ROOT||path.join(__dirname,'..')),cx=vm.createContext({console});for(const f of ['data/reference.js','data/imperial2.js','data/fleet.js','js/core.js'])vm.runInContext(fs.readFileSync(path.join(root,f),'utf8'),cx,{filename:f});const C=vm.runInContext('Core',cx);
function fixture(thickness,dens){const s=C.newShip({L:240,W:120,H:60,plan:'rect',sec:'rect'},'Penetration record');/* 2026-12-07 fixture changed (user「乗員区画は貯蔵区画らと同様、重ねは拒否する形にして。空き区画に個別配置のパーツを置ける。」): a crew zone over the whole interior now holds the reactors out of use, so the crew zone is the upper half of the interior (y ≥ 30 m, under the top plates the shots hit) and the reactors (y 15-25 m) stand in an empty zone. No expectation changed. *//* 2026-12-16 #135 fixture changed (review item; user spec「区画を「甲板」単位で管理する」): the crew kind is gone and the crew quarters are given out over the decks only as large as the crew need (near the reactor here), so nothing stood under the top plates the shots hit any more, and a shot that reaches no module is not recorded. The old crew zone over the upper half (y ≥ 30 m) made one quarters module in each quarter of the length; four reactors of 40 m at the middle of each quarter of the length take that place (the shots also strike the bottom and the sides) (a hangar zone there is one module and gives no record on main either). No expectation changed. (was a crew zone, crewZone) */s.parts=[{id:1,k:'gen',c:[100,20,0],d:10},...[30,90,150,210].map((x,i)=>({id:2+i,k:'gen',c:[x,30,0],d:40}))];s.fits=[];s.nextId=6;C.enableSurfaceMode(s,true);for(const p of C.surfacePatches(s))C.setSurfaceConfig(s,p.id,{armor:{thickness}});if(dens)s.armor.hullDens=dens;return s;}
function unit(s){const S=C.computeStats(s),p=C.fleetProfile(S,s.name,s),u=C.fleetUnit('target','target',p,0);u.pos=[0,0,0];u.yaw=0;return u;}
// 2026-11-19 fixture changed: the shot quantum is the one combatResolve itself uses, C.hullBreakTT(p)*C.COMBAT.quantum
// (js/core.js combatResolve), instead of max(1, p.hp*quantum). With the v30 damage model the ship-wide hp is retired and what
// it takes to break the hull comes from its sections' volume and density (docs/damage-penetration.md, docs/handoff-2026-11-19/
// README.md); profile.hp is a stale figure that combat no longer reads, and its quantum (16.7 TT here) was 1.6e7 times the
// real one. The stopped shot in the second test was 1 TT, which an 8 m plate no longer stops (it absorbs about 4.5e-4 TT
// under the same model); one quantum (about 4e-5 TT for that hull) is still stopped. The record rules being tested are unchanged.
function quantum(u){return C.hullBreakTT(u.p)*C.COMBAT.quantum;}
function topPoints(u,n,any=false){return u.p.surface.patches.filter(q=>q.exposed&&(any||q.normal[1]>.9)).slice(0,n).map(q=>q.center.slice());}
function shoot(u,points,E){const o=C.combatIncoming();o.direct=E*points.length;o.by.shooter=E*points.length;o.face[4]=1;o.hits=points.map(point=>({point,direct:E}));const calls=[];
 const ctx={time:12.34,damage:1,rand:()=>.5,ev(){},out(){},sunk(){},hit:(v,rec)=>calls.push([v,rec])};C.combatResolve(ctx,u,o,.25,C.fleetSystems(u));return calls;}

test('a shot through surface armour leaves a replay record and calls ctx.hit',()=>{
 const u=unit(fixture(0)),[point]=topPoints(u,1);assert.ok(point,'an exposed top patch');assert.ok(u.p.surface.patches.length>0);assert.equal(u.hitLog.length,0);
 const Q=quantum(u),calls=shoot(u,[point],Q*4);
 assert.equal(u.hitLog.length,1,'one penetration recorded');assert.equal(calls.length,1,'ctx.hit called once');
 const rec=u.hitLog[0];assert.equal(calls[0][0],u);assert.equal(calls[0][1],rec);
 // What hitcamDraw / voyHitText / voyClock read.
 assert.equal(rec.face,4,'top face');assert.ok(Number.isInteger(rec.sec)&&rec.sec>=0&&rec.sec<u.sec.length);assert.ok(Array.isArray(rec.path));
 assert.equal(rec.t,12.3);assert.equal(rec.src,'shooter');assert.equal(rec.thick,0);assert.ok(Number.isFinite(rec.integrity)&&rec.integrity>=0&&rec.integrity<=1);
 assert.equal(rec.patch,u.surfaceLastHit.patch);assert.ok(rec.E>0);
});

test('a shot stopped by surface armour leaves no record',()=>{
 const u=unit(fixture(8,C.ARMOR_DENSITY.max)),[point]=topPoints(u,1),calls=shoot(u,[point],quantum(u)*1e-3/* 2026-12-21 #170 (fixture changed; user 1/1000「穴の大きさの式を変える」「装甲圧をもっと上げられるように」): the hole is a thousandth as wide, so 8 m of ordinary steel stops next to nothing; the plate is of the greatest density and the shot a thousandth of the quantum */)/* 2026-11-19 expectation changed: was 1 TT, see quantum() */;
 assert.equal(u.surfaceLastHit?.handled,true);assert.equal(u.surfaceLastHit.remaining,0,'absorbed');assert.equal(u.hitLog.length,0);assert.equal(calls.length,0);
});

test('at most three penetrations are recorded per resolve and the log keeps the last 24',()=>{
 const u=unit(fixture(0)),pts=topPoints(u,5,true),Q=quantum(u);assert.equal(pts.length,5);
 assert.equal(shoot(u,pts,Q).length,3);assert.equal(u.hitLog.length,3);
 for(let i=0;i<10;i++)shoot(u,pts,Q);assert.equal(u.hitLog.length,24);
});

// Box-armour path (no surface patches): the same record, thick from the zone (Z.T).
function boxUnit(){const s=C.newShip({L:240,W:120,H:60,plan:'rect',sec:'rect'},'Box armour');/* 2026-12-16 #135 fixture changed: four reactors at the middle of each quarter in place of the crew zone, as fixture() above */s.parts=[{id:1,k:'gen',c:[100,20,0],d:10},{id:2,k:'gen',c:[120,20,0],d:10},{id:3,k:'gen',c:[140,20,0],d:10},...[30,90,150,210].map((x,i)=>({id:4+i,k:'gen',c:[x,30,0],d:40}))];s.fits=[];s.nextId=8;return unit(s);}
test('a box-armour penetration records thick from the zone, at most three per resolve, one ctx.hit each',()=>{
 const u=boxUnit();assert.ok(!(u.p.surface?.patches?.length),'fixture has no surface patches');
 // 2026-11-19 fixture changed: the target's sections are made a million times sturdier, as in tests/dual-purpose-weapons.cjs.
 // Under the v30 section damage (u.hp retired, docs/damage-penetration.md) the first penetration of this unarmoured 240 m box
 // breaks a section and sinks it (measured: dead after one record), and a dead ship takes no further penetrations, so the
 // three-record cap could never be reached. The cap and the record contents are what this test checks; they are unchanged.
 for(const x of u.sec){x.max*=1e6;x.s=x.max;}
 const Q=quantum(u),o=C.combatIncoming();o.direct=Q*200;o.by.shooter=Q*200;o.face[4]=1;o.aim={auto:1};
 const calls=[],ctx={time:3.21,damage:1,rand:()=>.5,ev(){},out(){},sunk(){},hit:(v,rec)=>calls.push([v,rec])};
 C.combatResolve(ctx,u,o,.25,C.fleetSystems(u));
 assert.equal(u.hitLog.length,3,'capped at three records per resolve');assert.equal(calls.length,3,'ctx.hit once per record');
 const Z=C.combatZones(u.p,u.sec.length);
 u.hitLog.forEach((rec,n)=>{assert.equal(calls[n][1],rec);assert.equal(calls[n][0],u);const z=rec.sec*6+rec.face;assert.equal(rec.thick,+Z.T[z].toFixed(2),'thick is the zone plate');assert.ok(rec.integrity>=0&&rec.integrity<=1);assert.equal(rec.t,3.2);assert.equal(rec.src,'shooter');assert.equal(rec.patch,undefined);});
 assert.ok(Z.T.some(t=>t>0),'zones carry a plate thickness');
});

test('a surface remnant too small to reach a module is not recorded',()=>{
 const u=unit(fixture(0)),[point]=topPoints(u,1),Q=quantum(u),calls=shoot(u,[point],Q*1e-9/* 2026-12-21 #170 (fixture changed): was .01 of the quantum; with the narrower hole that reaches a module */);
 assert.equal(u.surfaceLastHit?.handled,true);assert.ok(u.surfaceLastHit.remaining>0,'it did get through');assert.equal(u.hitLog.length,0);assert.equal(calls.length,0);
});
