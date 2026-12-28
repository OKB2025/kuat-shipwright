// 2026-12-16 #116 (user answers to the #112 open points): the planned load takes numbers a designer can change once the examples arrive
// —「想定搭載は作例が来たあと弄れるように汎用的に数値を入れられるようにして」「補給量も同様」— and "10 sorties" means ten full loads
// (「10回出撃は満タン10回分ということ」). A row's own figures (spec) and the design's store settings (plannedStores) are saved, cleaned and
// read back; a key left out keeps the type's figure or the standard store value.
const path=require('node:path'),assert=require('node:assert/strict'),{test}=require('node:test');
const root=path.resolve(process.env.KS_TEST_ROOT||path.join(__dirname,'..'));
const {loadRuntime}=require(path.join(root,'scripts/update-ship-examples.cjs'));const {C,R}=loadRuntime(root);
const U=require(path.join(root,'tests/helpers/user-dreadnought.cjs'));
const plain=v=>JSON.parse(JSON.stringify(v)),near=(a,b,m)=>assert.ok(Math.abs(a-b)<=1e-6*Math.max(1,Math.abs(b)),`${m||''} ${a} vs ${b}`);
// 2026-12-20 #163 C (user「機種表と航空機の価格表の後始末も進めて」): the catalogue X-wing is retired (its rows are dropped), so the row is
// the bundled X-wing design (its snapshot, one seat, fuel and gas of its own); a row's spec replaces the design's figures as it did the type's.
// Was: [{id:'x',name:'X',type:'xwing',count:24}].
const B=require(path.join(root,'tests/helpers/bundled-craft.cjs')),XW=R.CRAFT[B.xwing].snapshot,XKEY='design:'+XW.ref;
const AIR=[{id:'x',name:'X',design:XW,count:24}];
function ship(extra={}){const s=U.ship(C);s.plannedAir=plain(AIR);Object.assign(s,plain(extra));return s;}
const base=ship(),S0=C.computeStats(base);

test('a row keeps its own figures, cleaned; unknown keys and bad values are dropped',()=>{
 const [r]=C.normalizeAirWings([{...AIR[0],spec:{seats:3.4,massT:12.5,fuelM3:-1,gasM3:'x',bogus:5,torpedoes:6}}]);
 assert.deepEqual(plain(r.spec),{seats:3,massT:12.5,fuelM3:0,torpedoes:6});
 assert.equal(C.normalizeAirWings([{...AIR[0],spec:{bogus:1}}])[0].spec,undefined,'an empty spec is not kept');
});

test('seats, mass, fuel, gas and rounds of a row replace the type\'s figures in the planned figures',()=>{
 const s=ship({plannedAir:[{...AIR[0],spec:{seats:2,massT:10,fuelM3:1,fuelT:.5,gasM3:.2,missiles:0,torpedoes:4}}]}),S=C.computeStats(s),L=S.planned;
 const x=S.plannedAirWing.types.find(t=>t.key===XKEY)/* 2026-12-20 #163 C: a design row's key; was 'xwing' */;assert.equal(x.aircrew,48,'24 craft × 2 seats');
 near(L.craftT,240,'24 × 10 t');near(L.need.fuel.m3,24*1*10,'fuel: 10 full tanks of 1 m³');near(L.need.fuel.t,24*.5*10);near(L.need.gas.m3,24*.2*10);
 assert.equal(L.need.rounds.byKind.torpedo,24*4*2,'torpedoes: the row\'s 4 a sortie × 2 sorties');assert.equal(L.need.rounds.byKind.missile,0);
 // 2026-12-20 #163 C (user「機種表と航空機の価格表の後始末も進めて」): the design's seat (crew 1) for the catalogue's. Was: key 'xwing', 'the catalogue seat (1)'.
 assert.equal(XW.craft.crew,1);assert.equal(S0.plannedAirWing.types.find(t=>t.key===XKEY).aircrew,24,'without a spec the design\'s seat (1) stays');
});

test('the design\'s store settings change the sortie counts, the days and the size of a spare round',()=>{
 const one=C.computeStats(ship({plannedAir:[{...AIR[0],spec:{torpedoes:4}}]})).planned;
 const s=ship({plannedAir:[{...AIR[0],spec:{torpedoes:4}}],plannedStores:{torpedoSorties:5,roundM3:1,roundT:.2,fuelSorties:3}}),L=C.computeStats(s).planned;
 assert.equal(L.need.rounds.byKind.torpedo,24*4*5);near(L.need.rounds.m3,L.need.rounds.count*1);near(L.need.rounds.t,L.need.rounds.count*.2);
 assert.ok(one.need.fuel.m3>0,'2026-12-20 #163 C: the design row has fuel of its own, so the scaling below is always checked (was: only if the type had fuel)');near(L.need.fuel.m3,one.need.fuel.m3*3/10,'fuel scales with the full loads');
 assert.deepEqual(plain(C.plannedStoresOf(s).custom).sort(),['fuelSorties','roundM3','roundT','torpedoSorties']);
 assert.equal(C.plannedStoresOf(base).fuelSorties,10,'standard: ten full loads');assert.equal(C.plannedStoresOf(base).roundM3,3);
});

test('row figures and store settings survive save and load; designs carried in a hangar do not take them',()=>{
 // 2026-12-20 #163 C (user「機種表と航空機の価格表の後始末も進めて」): the design row is read back as it is (only catalogue rows become scale
 // rows, #144), so its spec is again exactly {seats:2} and its design stays; the #144 conversion is checked on a lander row (lambda, 2 seats, no
 // rounds) given 4 seats. Was: one row of type 'xwing' whose read-back spec had seats 2 and the type's 4 torpedoes.
 const s=ship({plannedAir:[{...AIR[0],spec:{seats:2}},{id:'l',name:'L',type:'c9979'/* 2026-12-28 expectation changed (user「設計のないLAAT/iはあるものに統合して」「4つもまとめて」, docs/table-craft-to-designs-2026-12-28.md): was lambda, a design now; the C-9979 is still a row of the table */,count:4,spec:{seats:4}}],plannedStores:{groundDays:30,bogus:1}}),saved=C.serialize(s);
 assert.deepEqual(plain(saved.plannedStores),{groundDays:30});assert.deepEqual(plain(saved.plannedAir[0].spec),{seats:2});
 const back=C.deserialize(plain(saved));assert.deepEqual(plain(back.plannedStores),{groundDays:30});/* 2026-12-17 #144 (user「今の無いはずの航空機を搭載する想定はやめて」): was spec deep-equal {seats:2}; now a type row read back becomes a
    scale row whose spec carries the type's other known figures too (rounds; a catalogue type has no mass), so the row's own seats must survive and win. */
 assert.deepEqual(plain(back.plannedAir[0].spec),{seats:2});assert.equal(back.plannedAir[0].design?.ref,XW.ref,'the design row keeps its design');
 const bs=plain(back.plannedAir[1].spec);assert.equal(bs.seats,4,'the row\'s own seats win over the type\'s 88');assert.equal(back.plannedAir[1].type,undefined);assert.equal(bs.torpedoes,0,'the type\'s rounds (a C-9979 has none) kept as the scale\'s figure');
 assert.equal(C.serialize(ship()).plannedStores,undefined,'nothing written when nothing is set');
 const bp=C.cleanDesignBlueprint?C.cleanDesignBlueprint(plain(saved)):null;if(bp){assert.equal(bp.plannedStores,undefined);assert.equal(bp.plannedAir,undefined);}
});

test('the planned load weighs in the design; its crew is unchanged',()=>{
 const S=C.computeStats(ship({plannedAir:[{...AIR[0],spec:{seats:9,massT:99}}],plannedStores:{fuelSorties:50}}));
 // 2026-12-22 #169/#170 (expectation changed; user「航空機の重量なども数えて」「想定搭載として組み込まれるものも重量として加算して」): was mass, cost and aEff unchanged too.
 for(const k of ['crew','crewCapacity'])if(typeof S0[k]==='number')assert.equal(S[k],S0[k],k);
 assert.ok(S.plannedLoadT>=99*AIR[0].count*(AIR[0].size||1)*(1-1e-9)||S.plannedLoadT>=99*AIR[0].count,'the craft at the 99 t their row states: '+S.plannedLoadT);assert.ok(Math.abs(S.mass-S.plannedLoadT-S0.mass+(S0.plannedLoadT||0))<=1e-3*S0.mass,`${S.mass} - ${S.plannedLoadT} vs ${S0.mass}`);assert.ok((S.mass-S0.mass)*(S.aEff-S0.aEff)<=0,'the lighter of the two accelerates faster');
});

// physics review 2026-12-16 (FAIL and notes): the store warning reads the design's settings; fuel given in m³ or t alone takes the other from
// the reactant density; rounds are whole loads; a carried ship keeps no planned figures of its own.
test('the store warning names the design\'s own sortie counts and days',()=>{
 const S=C.computeStats(ship({plannedAir:[{...AIR[0],spec:{torpedoes:400}}],plannedStores:{fuelSorties:4,torpedoSorties:7,groundDays:20}}));
 const w=S.warnings.filter(x=>x.code==='planned-stores');assert.ok(w.length>0,'the rounds overflow the store zones');
 for(const x of w){assert.match(x.text,/燃料は満タン 4 回/);assert.match(x.text,/魚雷は 7 回/);assert.match(x.text,/20 日分/);assert.doesNotMatch(x.text,/魚雷は 2 回|15 日分/);}
});
test('fuel in m³ or t alone gives the other by the reactant density; round sorties are whole; carried ships drop a spec',()=>{
 const d=C.PARTS.fuel.dens,[a]=[C.computeStats(ship({plannedAir:[{...AIR[0],spec:{fuelM3:2}}]})).planned],[b]=[C.computeStats(ship({plannedAir:[{...AIR[0],spec:{fuelT:3}}]})).planned];
 near(a.need.fuel.t,24*2*d*10);near(b.need.fuel.m3,24*(3/d)*10);
 assert.deepEqual(plain(C.cleanPlannedStores({bombSorties:2.6,missileSorties:.4,torpedoSorties:1.5,fuelSorties:2.5})),{fuelSorties:2.5,bombSorties:3,missileSorties:0,torpedoSorties:2});
 assert.equal(C.normalizeAirWings([{kind:'ship',name:'s',dims:[10,5,3],count:1,spec:{massT:5}}])[0].spec,undefined);
});
