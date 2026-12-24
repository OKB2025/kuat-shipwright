// 2026-12-23 (#188). The strategic map's hangar gave a squadron its rounds, laser gas and jump charge back and left its tank as it was: it flew every sortie on the
// fuel of its first and was dry after two to five of them. The fleet battle's hangar fills the tank (C.dockResupplyStep; user, 2026-11-17「燃料・充電」).
// Run: node --test tests/hangar-refuel-2026-12-23.cjs
'use strict';
const fs=require('node:fs'),path=require('node:path'),zlib=require('node:zlib'),assert=require('node:assert/strict'),{test}=require('node:test');
const root=path.resolve(process.env.KS_TEST_ROOT||path.join(__dirname,'..')),{C,R}=require(path.join(root,'scripts/update-ship-examples.cjs')).loadRuntime(root);
const design=k=>C.deserialize(JSON.parse(zlib.gunzipSync(fs.readFileSync(path.join(root,'data/examples',k,'design.json.gz')))));
function squad(){const s=design('x_wing_remodel'),key=R.registerDesignCraft(C.designCraftSnapshot(s,C.computeStats(s)));assert.ok(key);const q={id:'q',craft:key,side:0,n:12,h:[1,0,0],pos:[0,0,0],vel:[0,0,0],state:'out'};R.squadStores(q);R.squadPropulsion(q);assert.ok(q.drive);return q;}
const left=q=>{const f=C.shipFuelState(q.drive);return 1-f.fuelEnergyJ/f.capacityJ;};

test('a squadron takes on fuel in the hangar with its rounds',()=>{
 const q=squad(),f=C.shipFuelState(q.drive);assert.ok(f.capacityKnown);assert.equal(left(q),1);
 C.shipFuelAccrueGeneration(q.drive,.6*f.capacityJ,0);q.ammo=q.ammo.map(()=>0);assert.ok(Math.abs(left(q)-.4)<1e-9);assert.ok(f.remainingKg<.41*f.capacityJ/f.specificEnergyJPerKg);
 R.rearmSquad(q);assert.equal(left(q),1);assert.equal(f.remainingKg,f.capacityJ/f.specificEnergyJPerKg);assert.equal(f.consumedKg,0);assert.ok(q.ammo.some(n=>n>0));
});

test('a squadron brought in with a dry tank flies again once it is served',()=>{
 const q=squad(),f=C.shipFuelState(q.drive);C.shipFuelAccrueGeneration(q.drive,f.capacityJ,0);R.squadPropulsion(q);assert.equal(q.disabled,'電源喪失');assert.equal(left(q),0);
 R.rearmSquad(q);R.squadPropulsion(q);assert.equal(q.disabled,undefined);assert.equal(q.drive.out||null,null);assert.equal(left(q),1);
});
