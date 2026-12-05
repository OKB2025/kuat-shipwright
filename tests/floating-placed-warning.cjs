'use strict';
// E-9 (judgment audit 2026-12-04, fixed 2026-12-05): the floating count and the warning must agree. computeStats marks every
// occupied item floating when under 2% of it is inside the hull or a structure, the items placed with a part included (an engine's
// machinery path, a gun's charging room or gunhouse, a command room). The grounding step rewrote the warning from the parts alone,
// so the Munificent's two machinery paths (nozzles #53 and #54 sit below the stern structures; the nearest structure is 8.7 m from
// the paths) gave a floating count of 2 and no warning. The example's shape is not changed here (reference-fidelity rules): the
// warning names the nozzles, which the user can move.
const path=require('node:path'),assert=require('node:assert/strict'),{test}=require('node:test');
const root=path.resolve(process.env.KS_TEST_ROOT||path.join(__dirname,'..')),U=require(path.join(root,'scripts/update-ship-examples.cjs')),{C}=U.loadRuntime(root);
const plain=x=>JSON.parse(JSON.stringify(x));
test('the Munificent: two floating machinery paths, one warning that selects their nozzles',()=>{
 const s=C.buildDesign('munificent'),S=C.computeStats(s),own=new Set(s.parts.map(p=>p.id));
 const marked=Object.entries(S.info).filter(([,v])=>v.floating).map(([id])=>+id);
 assert.equal(S.floating,marked.length,'the count is the marks');
 const parts=marked.filter(id=>own.has(id)),placed=marked.filter(id=>!own.has(id));
 assert.equal(placed.length,2,'two items placed with a part: '+placed);
 const w=S.warnings.find(x=>x.code==='floating-placed');assert.ok(w,'the warning is there');assert.match(w.text,/ 2 個/);
 assert.deepEqual(plain(w.targets).sort((a,b)=>a.id-b.id),[{list:'parts',id:53},{list:'parts',id:54}],'it selects the two nozzles');
 assert.deepEqual(plain(S.floatingPlacedWith.map(x=>x.kind)),['機関の動力路','機関の動力路']);
 assert.equal(S.warnings.some(x=>/浮いている区画/.test(x.text)),parts.length>0,'the parts\' warning only when a part floats');
});
test('the owner of a placed item: a drive route selects its nozzle, a charging room its gun, a command room its window',()=>{
 assert.deepEqual(plain(C.occupiedOwner({id:-8000000,k:'machinery',coreId:187,nozzleId:51})),{list:'parts',id:51},'a drive route (was itself, in no list)');
 assert.deepEqual(plain(C.occupiedOwner({id:-53,k:'machinery',reactor:45,nozzle:53})),{list:'parts',id:53});
 assert.deepEqual(plain(C.occupiedOwner({id:-200064,k:'capacitor',weaponId:64})),{list:'fits',id:64});
 assert.deepEqual(plain(C.occupiedOwner({id:-100062,k:'command',windowId:62})),{list:'fits',id:62});
 assert.deepEqual(plain(C.occupiedOwner({id:7,k:'gen'})),{list:'parts',id:7});
});
