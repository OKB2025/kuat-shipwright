// 2026-12-28 (docs/kept-models-2026-12-28.md) A device keeps the finished model of a bundled ship while its print stands, whatever else a release changes. So the print has to change with the model: each one is worked out again here from the
// code and the design. One that fails says that a ship looks (or is made) otherwise than when its print was taken: if that is meant, run
//   node scripts/example-shapes.cjs --keys KEY,KEY && node scripts/update-asset-manifest.cjs
// and commit what it changes. Without that, devices would go on showing the older model.
'use strict';
const path=require('node:path'),assert=require('node:assert/strict'),{test}=require('node:test');
const root=path.resolve(process.env.KS_TEST_ROOT||path.join(__dirname,'..')),S=require('../scripts/example-shapes.cjs'),stored=require('../scripts/example-files.cjs').loadFleet(root).shapes||{},keys=S.shipKeys(root);
for(const key of keys.filter(k=>!S.HEAVY.includes(k)))test('the print of '+key+' is that of its model as it is made now',()=>{
 assert.equal(S.prints(root,[key])[key],stored[key],`the model of ${key} has changed: node scripts/example-shapes.cjs --keys ${key} && node scripts/update-asset-manifest.cjs`);
});
