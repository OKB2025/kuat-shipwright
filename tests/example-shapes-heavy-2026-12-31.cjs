// The prints of the few bundled designs whose model takes minutes to make (S.HEAVY), as tests/example-shapes-2026-12-28.cjs has them for all the others: see there.
'use strict';
const path=require('node:path'),assert=require('node:assert/strict'),{test}=require('node:test');
const root=path.resolve(process.env.KS_TEST_ROOT||path.join(__dirname,'..')),S=require('../scripts/example-shapes.cjs'),stored=require('../scripts/example-files.cjs').loadFleet(root).shapes||{},keys=S.shipKeys(root);
test('every heavy design is a bundled one',()=>assert.deepEqual(S.HEAVY.filter(k=>!keys.includes(k)),[]));
for(const key of S.HEAVY)test('the print of '+key+' is that of its model as it is made now',()=>{
 assert.equal(S.prints(root,[key])[key],stored[key],`the model of ${key} has changed: node scripts/example-shapes.cjs --keys ${key} && node scripts/update-asset-manifest.cjs`);
});
