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
  const strike=mix.filter(k=>C.missionOrdnance({stations:R.CRAFT[k].stations,reference:R.CRAFT[k].ref},'strike',true).length>0);
  assert.ok(strike.length>=2,f+' strike craft '+strike.length);
  assert.deepEqual(R.factionCraftMix(f),mix,f+' the same answer each time');}
 // The U-wing (transport) is never in a wing; the TIE/ln (no strike ordnance) can only be a fighter.
 assert.ok(!R.CRAFT_MIX.rebel.includes(R.exampleCraftKeys.u_wing));
 assert.ok(R.CRAFT_MIX.empire.slice(0,4).includes(R.exampleCraftKeys.tie_ln_remodel));
});

test('the same files load to the same keys and mixes (a save names them by key)',()=>{
 const again=load();assert.deepEqual({...again.R.exampleCraftKeys},{...R.exampleCraftKeys});
 for(const f of ['empire','rebel','republic','cis'])assert.deepEqual([...again.R.CRAFT_MIX[f]],[...R.CRAFT_MIX[f]]);
});

test('a carrier\'s default complement carries the bundled design on each row',()=>{
 const info={slotCap:72},air=R.defaultAir(info,'rebel',[]);assert.ok(air.length>0);
 for(const q of air){assert.ok(R.CRAFT[q.craft].example,q.craft);assert.ok(q.design&&q.design.ref===R.CRAFT[q.craft].example);}
});

test('a faction with no bundled craft keeps the built-in list',()=>{
 const cx=vm.createContext({console});for(const f of ['data/reference.js','data/imperial2.js'])vm.runInContext(fs.readFileSync(path.join(root,f),'utf8'),cx,{filename:f});
 vm.runInContext('var YardFleetData={designs:[],blueprints:{}};',cx);vm.runInContext(fs.readFileSync(path.join(root,'js/core.js'),'utf8'),cx,{filename:'js/core.js'});
 const R0=vm.runInContext('Rts',cx);assert.deepEqual([...R0.CRAFT_MIX.empire],['tie_ln','tie_ln','tie_ln','tie_ln','tie_in','tie_sa']);
});
