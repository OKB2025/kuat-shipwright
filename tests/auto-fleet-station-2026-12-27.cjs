// 2026-12-27 A station that cannot leave its place is not put into a mobile fleet by the automatic make-up, whatever role the player gave it (docs/design-doctrine-2026-12-27.md, docs/golan-gate-2026-12-27.md).
// Run: node --test tests/auto-fleet-station-2026-12-27.cjs
'use strict';
const path=require('node:path'),assert=require('node:assert/strict'),{test}=require('node:test');
const root=path.resolve(process.env.KS_TEST_ROOT||path.join(__dirname,'..')),{run}=require('./helpers/trial-page.cjs')(root);
test('the Golan with the role ライン stays out of every automatic fleet, and is still there to be taken by hand',()=>{
 run('voyEnsureExamples()');const as=role=>run(`voyDoctrineSet('golan_m3185',{roles:['${role}']})`),fleet=scale=>run(`voyObShips(voyAutoOrbat('empire','${scale}',R.rng(7))).map(s=>s.key)`);
 const plain=['small','standard','large','decisive'].map(fleet);assert.ok(plain.every(k=>k.length>0&&!k.includes('golan_m3185')));
 for(const role of ['line','escort','siege','carrier']){as(role);assert.ok(run(`voyDoctrinePlace(voyDesign('golan_m3185'))`),role);['small','standard','large','decisive'].forEach((s,i)=>assert.deepEqual([...fleet(s)],[...plain[i]],role+' '+s));}
 assert.ok(run(`voyPool().some(d=>d.key==='golan_m3185')`));
});
