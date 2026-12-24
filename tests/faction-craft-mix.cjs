// 2026-12-20 #163 (user「航空機の役割から各陣営の機体をコストや使用リソースを見て自動で割り振る」, landers「設計が届くまで残す」):
// the craft designs bundled with the game fly under their own design keys, and a built-in faction's standard air wing is drawn
// from its bundled craft by role, price and hangar room (Rts.factionCraftMix).
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict'),{test}=require('node:test');
const root=path.resolve(process.env.KS_TEST_ROOT||path.join(__dirname,'..'));
function load(){const cx=vm.createContext({console});for(const f of ['data/reference.js','data/imperial2.js','data/fleet.js','js/core.js'])vm.runInContext(fs.readFileSync(path.join(root,f),'utf8'),cx,{filename:f});
 return vm.runInContext('({C:Core,R:Rts,F:YardFleetData})',cx);}
const {C,R,F}=load();
const bundled=Object.entries(F.blueprints).filter(([,b])=>b.listing?.craft);

test('every bundled craft design is registered under its design key, with its faction and name',()=>{
 assert.ok(bundled.length>=17,'bundled craft: '+bundled.length);
 for(const [ex,b] of bundled){const k=R.exampleCraftKeys[ex];assert.ok(k&&R.CRAFT[k],ex+' registered');const c=R.CRAFT[k];
  assert.equal(c.design,true);assert.equal(c.example,ex);assert.equal(c.faction,b.listing.faction);assert.equal(c.name,b.listing.name);
  assert.equal(c.snapshot.ref,ex);assert.equal(R.craftPrice(k).source,'snapshot');}
});

test('a built-in faction flies six squadrons of its own bundled craft: four fighters and two strike craft',()=>{
 for(const f of ['empire','rebel','republic','cis']){const mix=R.CRAFT_MIX[f];assert.equal(mix.length,6,f);
  for(const k of mix){assert.equal(R.CRAFT[k].faction,f,f+' '+k);assert.notEqual(R.CRAFT[k].role,'transport');}
  const strike=mix.filter(k=>R.CRAFT[k].role==='bomber');
  assert.equal(strike.length,2,f+' strike craft (bombers) '+strike.length);assert.deepEqual([mix[2],mix[5]],[...strike],f+' a strike squadron after each two fighter squadrons');
  assert.deepEqual(R.factionCraftMix(f),mix,f+' the same answer each time');}
 // The U-wing (transport) is never in a wing; the TIE/ln (no strike ordnance) can only be a fighter.
 assert.ok(!R.CRAFT_MIX.rebel.includes(R.exampleCraftKeys.u_wing));
 assert.ok(R.CRAFT_MIX.empire.includes(R.exampleCraftKeys.tie_ln_remodel));assert.notEqual(R.CRAFT[R.exampleCraftKeys.tie_ln_remodel].role,'bomber');
});

test('the same files load to the same keys and mixes (a save names them by key)',()=>{
 const again=load();assert.deepEqual({...again.R.exampleCraftKeys},{...R.exampleCraftKeys});
 for(const f of ['empire','rebel','republic','cis'])assert.deepEqual([...again.R.CRAFT_MIX[f]],[...R.CRAFT_MIX[f]]);
});

test('a carrier\'s default complement carries the bundled design on each row',()=>{
 const info={slotCap:72},air=R.defaultAir(info,'rebel',[]);assert.ok(air.length>0);
 for(const q of air){assert.ok(R.CRAFT[q.craft].example,q.craft);assert.ok(q.design&&q.design.ref===R.CRAFT[q.craft].example);}
});

// 2026-12-20 #163 C (user「機種表と航空機の価格表の後始末も進めて」): the built-in fighter types are gone, so a faction with no
// bundled craft has an empty wing (was: the built-in list tie_ln ×4, tie_in, tie_sa).
test('a faction with no bundled craft has no standard wing',()=>{
 const cx=vm.createContext({console});for(const f of ['data/reference.js','data/imperial2.js'])vm.runInContext(fs.readFileSync(path.join(root,f),'utf8'),cx,{filename:f});
 vm.runInContext('var YardFleetData={designs:[],blueprints:{}};',cx);vm.runInContext(fs.readFileSync(path.join(root,'js/core.js'),'utf8'),cx,{filename:'js/core.js'});
 const R0=vm.runInContext('Rts',cx);for(const f of ['empire','rebel','republic','cis'])assert.deepEqual([...R0.CRAFT_MIX[f]],[],f);
});

test('a made faction copied from a built-in one keeps the bundled craft of its wing through a save',()=>{
 // 2026-12-20 #163 regression review: the copy starts from CRAFT_MIX[base], which names bundled craft now; they were dropped as designs.
 const d=R.factionDef('rebel'),raw=JSON.parse(JSON.stringify({...d,id:'u_test',name:'Test',base:'rebel'})),n=R.normalizeFactionDef(raw);
 assert.ok(n,'normalized');assert.deepEqual(n.craft,[...R.CRAFT_MIX.rebel]);
 const again=R.normalizeFactionDef(JSON.parse(JSON.stringify(n)));assert.deepEqual(again.craft,n.craft,'the same after a round trip');
 const one=R.normalizeFactionDef({...JSON.parse(JSON.stringify(n)),craft:[R.exampleCraftKeys.x_wing_remodel,...n.craft.slice(1)]});assert.equal(one.craft.length,6);
 assert.equal(R.normalizeFactionDef({...raw,craft:['dsn_not_a_craft']}).craft.length,6,'an unknown key falls back to the base wing');
});

test('each bundled craft snapshot was made under the current profile, weapon and price versions',()=>{
 // 2026-12-20 #163 regression review: craft.json carries no blueprint, so a version raised without regenerating it would load a craft that cannot be rebuilt.
 for(const [ex,k] of Object.entries(R.exampleCraftKeys)){const s=R.CRAFT[k].snapshot;
  assert.equal(s.weaponProfileVersion,C.WEAPON_PROFILE_VERSION,ex+' weapon profile (run scripts/refresh-examples.cjs)');
  assert.equal(s.craft.powerProfile?.profileVersion,C.FLEET_PROFILE_VERSION,ex+' fleet profile (run scripts/refresh-examples.cjs)');
  assert.equal(s.craft.priceVersion,C.COST_MODEL.version,ex+' price model (run scripts/refresh-examples.cjs)');
  assert.notEqual(s.requiresBlueprint,true,ex);assert.notEqual(R.CRAFT[k].requiresBlueprint,true,ex);}
});

test('a craft that carries bombs, or heavy anti-ship ordnance for its faction, flies as a bomber',()=>{
 // 2026-12-20 #163 (user「爆弾＋重い対艦装備」, physics review): the bundled bombers were all read as fighters (the classifier saw only the bomb bay).
 const role=ex=>R.CRAFT[R.exampleCraftKeys[ex]].role,design=ex=>R.CRAFT[R.exampleCraftKeys[ex]].snapshot.craft.role;
 assert.equal(design('tie_sa'),'bomber','TIE/sa: bombs in its drop chute');assert.equal(design('hyena_bomber_remodel'),'bomber','Hyena: bombs in its launchers');
 for(const ex of ['tie_sa','hyena_bomber_remodel','btl_a4','btl_b'])assert.equal(role(ex),'bomber',ex);
 // 2026-12-23 #188 (expectations changed; user「1は小さく」): none of these is a bomber. With the lighter craft four of them reach 4,000 G with one seat aboard, the
 // rule for 迎撃機 (2026-12-10 #97 a), now judged on the design's own acceleration; on the estimate made before the engines' power was known all seven read 'fighter'.
 for(const ex of ['x_wing_remodel','vulture_droid_remodel','arc_170'])assert.equal(role(ex),'fighter',ex);
 for(const ex of ['tie_ln_remodel','tie_in_remodel','a_wing_remodel','v_wing_remodel'])assert.equal(role(ex),'interceptor',ex);
 // 2026-12-21 #170 (expectation changed): the B-wing was 'fighter'. The rule is the same (heavy anti-ship ordnance beside its faction's mean, against its air rating beside the mean); at 8-fold structure it is slower, its air rating fell more than the others', and it crosses over.
 // 2026-12-23 #188 (expectation changed back): at its own weight again (37.9 t instead of 128.6) it is a 'fighter' as before #170.
 assert.equal(design('a_sf_01_b_wing'),'fighter');assert.equal(role('a_sf_01_b_wing'),'fighter');
 assert.equal(role('u_wing'),'transport');
});
