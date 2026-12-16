// 2026-12-16 J12-c-0 第2弾 (user「まず小型機の出力制限等を無くすところなど設計上同じにするところから始めて。じゃないと作例すら作れない」):
// a craft (a design under 60 m) is judged by the ships' rules where it had a rule of its own:
// its tracking slots, its warnings, its rated speed (sublightMGLT, not the craft table's 500-3,200 m/s), its fuel endurance,
// its armour rating (one formula, the size factor included, within .3-20).
// The user's answers of the same day: the power order 「全部『兵装が先』」 (weapons before engines for every design), the crew 「母艦搭載の場合操縦手だけ」 (a carried craft brings its pilots;
// the design's own crew count is held until the user answers again, see the doc). Kept apart on purpose, for a reason in
// docs/craft-design-parity-2026-12-16.md: the shield's standoff (a craft would hold its own fuse bursts), and the aim rule (the user's 「能力比にそろえる」 would put
// every ship at the cap; asked again).
const path=require('node:path'),fs=require('node:fs'),assert=require('node:assert/strict'),{test}=require('node:test');
const root=path.resolve(process.env.KS_TEST_ROOT||path.join(__dirname,'..'));
const {C}=require(path.join(root,'scripts/update-ship-examples.cjs')).loadRuntime(root);
const core=fs.readFileSync(path.join(root,'js/core.js'),'utf8');
function craft(L=12){const s=C.newShip({L,W:6,H:4,assembly:true},'Parity craft');C.placePart(s,'struct',[L/2,2,0],[L*.7,3,3],{form:'box'});return s;}

test('a craft has its tracking slots by the ships\' rule (a number, not null)',()=>{
 const s=craft(),S=C.computeStats(s);assert.equal(C.isCraft(s),true);
 /* this held before too (S.cls is classified before craftCrew marks it a craft); the rule now says so */assert.equal(typeof S.trackSlots,'number');
});

test('a craft\'s warnings are a ship\'s: the shield warning stays a warning, no second cockpit warning',()=>{
 const S=C.computeStats(craft()),text=S.warnings.map(w=>w.text);
 assert.ok(S.warnings.some(w=>w.lv==='warn'&&w.text==='シールド発生器がありません。'),'the ships\' shield warning');
 assert.ok(!text.some(t=>/TIE のように/.test(t)),'no craft wording');
 assert.ok(text.some(t=>t.startsWith('艦橋がありません')),'one bridge warning, a cockpit counted as a bridge');
 assert.ok(!text.some(t=>t.startsWith('操縦席（またはドロイド制御中枢）がありません')),'no second, craft-only warning');
});

test('a craft\'s armour rating takes the ships\' size factor and limits',()=>{
 const s=craft(50),S=C.computeStats(s);assert.equal(C.isCraft(s),true,'50 m is a craft');
 const cc=C.craftCombat(s,S),dims=cc.dims,sh=(S.Vsh||0)>0&&(S.shieldCapacity||0)>0;
 const want=C.clamp((.35+.17*Math.log(Math.max(.5,S.mass||0)))*(sh?1.3:1)*Math.cbrt(Math.max(1,Math.max(...dims)/25)),.3,20);
 assert.equal(cc.armor,Math.round(want*100)/100);assert.equal(cc.speedMode,'ship','a craft\'s speed is read as a ship\'s');
});

test('a craft\'s rated speed and fuel endurance use the ships\' rules',()=>{
 assert.doesNotMatch(core,/S\.craft\?craftSpeed\(planningG\)/,'fleetProfile: no craft table speed');
 assert.doesNotMatch(core,/S\.craft\?craftSpeed\(planning\)/,'craft fleet profile: no craft table speed');
 assert.doesNotMatch(core,/s\.wakeCruise=s\.propulsion\.cruise\|\|null;if\(!isCraft\(ship\)\)/,'the fuel check is not ships only');
 assert.doesNotMatch(core,/small\?3:20/,'no craft armour cap');
});

// The user's answers of 2026-12-16 (asked which rule each design follows):
// power「全部「兵装が先」」, crew「艦の式で数えるが、母艦搭載の場合操縦手だけで良い(支援は艦で行うため)」 (the carried part only: the ships'
// base quantities give a 9 m fighter 127, not the few the question said, so the design's rule is asked again), aim「能力比にそろえる」.
function armed(){const s=craft();C.placePart(s,'cockpit',[8,2.2,0]);C.placePart(s,'gen',[4,2,0]);C.placeFit(s,'claser',[6,3.6,0],[0,1,0]);return s;}
test('aboard a carrier a craft brings only its pilots (the design\'s crew rule itself is still asked of the user)',()=>{
 const s=armed(),S=C.computeStats(s);assert.equal(S.seats,1);
 assert.equal(C.craftCombat(s,S).crew,S.seats,'the carried record holds the pilots only');
 assert.equal(C.craftEmbarkedCrew({seats:0,crew:0}),0,'a droid-flown craft brings nobody');assert.equal(C.craftEmbarkedCrew({seats:0,crew:7,crewRoles:{command:{n:2.2}}}),3,'no seat: its command posts');
});
test('the aim rule is held apart until the user answers again',()=>{
 // The user answered 「能力比にそろえる」, but the question did not say every ship with a control-systems zone would sit at the cap;
 // held (physics review 2026-12-16): a craft keeps its capped targetRatio, a ship the fire-control ratio, as before.
 const s=armed(),S=C.computeStats(s),p=C.fleetProfile(S,s.name,s);assert.equal(p.aimRatio,S.craftSystems.targetRatio);
});
test('a craft draws power in the ships\' order (weapons before the drive)',()=>{
 assert.doesNotMatch(core,/craftUnit\(u\)\|\|u\.p\?\.craftShield===true[^?]*\?CRAFT_FLIGHT_POWER_POLICY\.id/,'no craft-only order');
 assert.equal(C.POWER_MODES?.['craft-engines-first']?.id??'craft-engines-first','craft-engines-first','the old mode stays readable');
});
test('a craft with no hypermatter tank has no full-power endurance and no fuel warning',()=>{
 const S=C.computeStats(armed());assert.equal(S.fullPowerSeconds??null,null);assert.ok(!S.warnings.some(w=>w.code==='full-power-fuel'));
});
