'use strict';
// 2026-12-20 #163 C: the design keys in tests/helpers/bundled-craft.cjs are the keys Rts gives the bundled craft designs, each of the craft the
// retired built-in type stood for; a bundled design that changes moves its key, and this test names the one to update.
const path=require('node:path'),assert=require('node:assert/strict'),{test}=require('node:test');
const root=path.resolve(process.env.KS_TEST_ROOT||path.join(__dirname,'..')),{C,R}=require(path.join(root,'scripts/update-ship-examples.cjs')).loadRuntime(root);
const B=require('./helpers/bundled-craft.cjs');
test('each stand-in key is the bundled design of its craft, and the retired type is gone',()=>{
 for(const [old,ex] of Object.entries(B.EXAMPLE)){assert.equal(R.exampleCraftKeys[ex],B.KEY[old],old+' → '+ex);assert.ok(R.CRAFT[B.KEY[old]]?.design,old);
  assert.ok(!R.CRAFT[old]&&!Object.hasOwn(C.CRAFT_TYPES,old)&&C.RETIRED_CRAFT_TYPES.has(old),old+' retired');}
});
