'use strict';
// E-10 (judgment audit 2026-12-04, fixed 2026-12-05): an assembled ship's hull.L is its main hull alone (the Lucrehulk's 651 m of
// 3,234 m, the Munificent's 128 m of 825 m). The guns' arc rays (fireArcs, turretClear, trench rows) stopped at hull.L × 2.2 + 400 m,
// short of such a ship's far side, and the floating check's contact tolerance (groundingStats) was 0.1 % of hull.L. Both now take the
// ship's whole extent.
const fs=require('node:fs'),path=require('node:path'),zlib=require('node:zlib'),assert=require('node:assert/strict'),{test}=require('node:test');
const root=path.resolve(process.env.KS_TEST_ROOT||path.join(__dirname,'..')),{C}=require(path.join(root,'scripts/update-ship-examples.cjs')).loadRuntime(root);
test('the Lucrehulk\'s arc rays reach past its whole ring',()=>{
 const ship=C.deserialize(JSON.parse(zlib.gunzipSync(fs.readFileSync(path.join(root,'data/examples/lucrehulk/design.json.gz')))));
 assert.ok(ship.hull.assembly&&ship.hull.L<700,'hull.L is the main hull: '+ship.hull.L);
 const hf=C.heightfield(ship),obst=[{b:[0,0,-1617,3234,10,1617]}],old=ship.hull.L*2.2+400,reach=C.arcReach(ship,hf,obst);
 assert.ok(old<3234,'the old reach ('+old.toFixed(0)+' m) fell short of the ring');assert.ok(reach>3234*2.2,'the reach is '+reach.toFixed(0)+' m');
 // A ship whose main hull is its whole extent keeps its reach at least as long as before.
 const small=C.deserialize(JSON.parse(zlib.gunzipSync(fs.readFileSync(path.join(root,'data/examples/gr75/design.json.gz')))));
 assert.ok(C.arcReach(small,C.heightfield(small),[])>=small.hull.L*2.2+400);
});
test('the sources: the arc rays and the contact tolerance take the extent',()=>{
 const src=fs.readFileSync(path.join(root,'js/core.js'),'utf8');
 assert.ok(/const maxT = arcReach\(ship, hf, obst\)/.test(src),'fireArcs');assert.ok(/const maxT=arcReach\(ship,ctx\.hf,ctx\.obst\)/.test(src),'turretClear');
 assert.ok(/maxT=arcReachCache\.get\(obst\)\?\?arcReach\(ship,heightfield\(ship\),obst\)/.test(src),'trench rows');
 assert.ok(/tol=clamp\(Math\.max\(ship\.hull\.L,extent\)\*\.001,1\.5,6\)/.test(src),'groundingStats');
 assert.ok(!/hull\.L ?\* ?2\.2 ?\+ ?400/.test(src),'no ray reach on hull.L alone is left');
});
