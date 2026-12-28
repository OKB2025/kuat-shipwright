// User decision 2026-11-16「エータ2はそもそもカタログからも外して、実装予定は無し」: the Eta-2 is out of the craft catalogue, the
// RTS craft table, the reference speeds and the Venator's standard complement; a saved complement naming it loads without it.
const path=require('node:path'),assert=require('node:assert/strict'),{test}=require('node:test');
const {C,R}=require('../scripts/update-ship-examples.cjs').loadRuntime(process.env.KS_TEST_ROOT||path.resolve(__dirname,'..'));
test('no table or complement offers the Eta-2',()=>{
 assert.ok(!Object.hasOwn(C.CRAFT_TYPES,'eta2'));assert.ok(!R.CRAFT.eta2);assert.equal(C.sublightReference('eta2').status,'assumed');
 const v=C.builtinComplement('venator');assert.ok(!JSON.stringify(v).includes('eta2'));
 // 2026-12-20 #163 C (user「何故設計にない機体の機種表が存在するのか」「機種表と航空機の価格表の後始末も進めて」): the built-in fighter and bomber
 // types are retired like the Eta-2, so the Venator's complement keeps only its landers (was: it kept a V-wing row).
 assert.ok(v.air.length>0&&v.air.every(r=>!C.RETIRED_CRAFT_TYPES.has(r.type)&&!C.CRAFT_TYPES[r.type]&&R.CRAFT[R.exampleCraftKeys[r.type]]?.snapshot),JSON.stringify(v.air));/* 2026-12-28 expectation changed (user「設計のないLAAT/iはあるものに統合して」「4つもまとめて」, docs/table-craft-to-designs-2026-12-28.md): its rows name the bundled designs (was: types of the table) */
 for(const k of ['tie_ln','tie_in','tie_sa','xwing','ywing','awing','bwing','vwing','arc170','btlb','v19','z95','vulture','tri','hyena','uwing','tie_adv','hmp','generic']){
  assert.ok(C.RETIRED_CRAFT_TYPES.has(k),k);assert.ok(!Object.hasOwn(C.CRAFT_TYPES,k),k);assert.ok(!R.CRAFT[k],k);}
});
test('a saved complement naming the Eta-2 loads without that row; other rows keep their place',()=>{
 // 2026-12-20 #163 C: the V-wing and ARC-170 are retired too, so the kept rows are landers (was vwing 12 and arc170 4 kept).
 const rows=C.normalizeAirWings([{id:'air-1',name:'LAAT/i',type:'laat',count:12},{id:'air-2',name:'イータ2 アクティス迎撃機隊',type:'eta2',count:192},{id:'air-4',name:'Vウイング',type:'vwing',count:12},{id:'air-3',name:'ラムダ',type:'lambda',count:4}]);
 /* 2026-12-28 expectation changed (user「設計のないLAAT/iはあるものに統合して」「4つもまとめて」, docs/table-craft-to-designs-2026-12-28.md): the kept rows are the designed craft (was: the types laat and lambda) */assert.deepEqual(rows.map(r=>[r.id,r.type,r.design?.ref,r.count]),[['air-1',undefined,'laat_i_gunship',12],['air-3',undefined,'lambda_shuttle',4]]);
});
