'use strict';
/* 2026-12-19 #155 (user「何故自動配置なのに排熱が足りないのか」, answered「再充填の熱も含める（推奨）」; docs/deck-heat-refill-2026-12-19.md).
   The decks' automatic heat-converter room covered only the reactor's full output, so a ship whose shield refill from a cold heat store
   overflowed (the 'refill-heat' warning) stayed short however the decks were settled. The room now covers the larger of the two. */
const path=require('node:path'),assert=require('node:assert/strict'),{test}=require('node:test');
const root=path.resolve(process.env.KS_TEST_ROOT||path.join(__dirname,'..')),{C}=require(path.join(root,'scripts/update-ship-examples.cjs')).loadRuntime(root);
const mk=()=>{const s=C.newShip({L:300,W:120,H:80,sec:'rect',plan:'rect'},'Deck refill fixture');s.parts=[{id:1,k:'gen',c:[60,40,0],d:14},{id:2,k:'command',c:[250,40,0],d:10},{id:3,k:'engine',c:[15,40,0],d:12,dir:[-1,0,0]},{id:4,k:'fuel',c:[100,40,30],d:8},{id:5,k:'shield',c:[160,40,0],d:10}];s.nextId=10;C.syncCompartments(s);return s;};

test('the refill figures carry the cooling now in hand and the cooling a cold refill needs, by the same fit the warning reads',()=>{
 const s=mk(),S=C.settleDeckHeat(s,8);assert.ok(S.refillHeat&&Number.isFinite(S.refillHeat.coolW)&&Number.isFinite(S.refillHeat.coolNeedW),'coolW and coolNeedW are given');
 assert.ok(S.refillHeat.ok&&S.refillHeat.coolNeedW<=S.refillHeat.coolW,'the fixture itself refills safely');
 // the same fixture with almost no heat store and cooling (review: the check must see a refill that overflows)
 const T={...S,warnings:[],heat:{...S.heat,capacityJ:S.heat.capacityJ*1e-3,net:{...S.heat.net,dis:[{cap:S.refillHeat.coolW*1e-3}]}}};C.shieldRefillHeatStats(s,T);const R=T.refillHeat;
 assert.equal(R.ok,false);assert.ok(T.warnings.some(w=>w.code==='refill-heat'),'it is warned of');assert.ok(R.coolNeedW>R.coolW&&R.coolNeedW>0,`it needs more cooling (${R.coolNeedW} against ${R.coolW})`);
 // with exactly coolNeedW of cooling the refill just fits (the warning's own rule, shieldRefillHeatFit)
 const f=C.shieldRefillHeatFit(T.shieldCapacity,R.share,T.heat.capacityJ,R.coolNeedW,T.power);
 assert.ok(f.ok&&Math.abs(f.room-f.J)/f.J<1e-5,`room ${f.room} against the refill's heat ${f.J}`);
});

test('the automatic converter room grows to cover a refill that overflows, and keeps it when the reactor alone would trim it',()=>{
 const s=mk();s.deckHeatM3=1000;const dens=C.REACTOR_POWER_DENSITY*C.HEAT.disK.hdis,base={deckPlan:{usableM3:1e12}};
 // the reactor is met with room to spare (it alone would trim the room back), while the refill needs 500 m³ more of cooling
 const steady={heat:{presets:{reactor:{shortfallW:0,pathLimited:false,addConverterM3:0,cap:dens*1000,gen:dens*600}}}};
 assert.ok(C.deckHeatSettle(s,{...base,...steady})<1000,'without a refill the excess is given back (as before)');
 const grow=C.deckHeatSettle(s,{...base,...steady,refillHeat:{ok:false,coolW:dens*1000,coolNeedW:dens*1500}});
 assert.ok(Math.abs(grow-1500)<0.01,`the room grows to the refill's need (${grow})`);
 // a refill that fits with 100 m³ spare: trimmed to the refill's need, not to the reactor's
 const trim=C.deckHeatSettle(s,{...base,...steady,refillHeat:{ok:true,coolW:dens*1000,coolNeedW:dens*900}});
 assert.ok(Math.abs(trim-900)<0.01,`trimmed only to the refill's need (${trim})`);
 // the room stays within the decks' free floor
 assert.equal(C.deckHeatSettle(s,{deckPlan:{usableM3:1200},...steady,refillHeat:{ok:false,coolW:dens*1000,coolNeedW:dens*5000}}),1200);
 // a reactor shortfall still wins when it asks for more
 const short={heat:{presets:{reactor:{shortfallW:1,pathLimited:false,addConverterM3:2000,cap:dens*1000,gen:dens*3000}}}};
 assert.equal(C.deckHeatSettle(s,{...base,...short,refillHeat:{ok:false,coolW:dens*1000,coolNeedW:dens*1500}}),3000);
});
