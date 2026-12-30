// 2026-12-30 the user's Defender-class Cruiser (docs/defender-cruiser-2026-12-30.md). Run: node --test tests/defender-cruiser-2026-12-30.cjs
'use strict';
const fs=require('node:fs'),path=require('node:path'),zlib=require('node:zlib'),assert=require('node:assert/strict'),{test}=require('node:test');
const root=path.resolve(process.env.KS_TEST_ROOT||path.join(__dirname,'..')),{C,data}=require(path.join(root,'scripts/update-ship-examples.cjs')).loadRuntime(root),J=v=>JSON.parse(JSON.stringify(v));
const KEY='defender_cruiser',design=()=>JSON.parse(zlib.gunzipSync(fs.readFileSync(path.join(root,'assets/source/examples',KEY+'.json.gz')))),ship=C.deserialize(design()),S=C.computeStats(ship);

test('in the list as a ship of the New Republic, with the guns it was sent with, all seated',()=>{
 const row=data.designs[KEY],n={};for(const f of ship.fits){n[f.k]=(n[f.k]||0)+1;assert.ok(!f.float,f.id);}
 assert.equal(row.faction,'rebel');assert.deepEqual(n,{monCal80:7,trc:1,monCalPDRing:24});assert.equal(ship.techGen,6);assert.deepEqual(J(C.EXAMPLE_DOCTRINES?.[KEY]||{type:'heavyFrigate'}).type,'heavyFrigate');
});
test('its compartments: seven, both hangars open to two mouths each, every craft and man aboard, nothing to warn of',()=>{
 const leaves=n=>n.axis==null?[n.kind]:[...leaves(n.a),...leaves(n.b)];assert.deepEqual(leaves(ship.zones.root).sort(),['empty','empty','empty','empty','empty','hangar','hangar']);
 assert.deepEqual(J(S.warnings),[]);assert.equal(S.zoneHeld,0);
 const a=S.plannedAviation;assert.equal(a.requestedCount,26);assert.equal(a.embarkedCount,26);assert.equal(a.deployableCount,26);assert.equal(a.bays.length,2);for(const b of a.bays){assert.ok(b.connected);assert.equal(b.doors.length,2);}
 assert.equal(S.plannedHousing.short,0);assert.equal(S.engineLinks,11);
});
test('the four mouths open through the hull behind their frames, down to the flight decks',()=>{
 const hull=ship.parts.find(p=>p.primaryHull);assert.equal(ship.hatches.length,4);
 for(const h of ship.hatches){assert.equal(h.hullOwner,hull.id);const cut=hull.hullData.hatches.find(q=>q.id===h.id);assert.ok(cut,h.id);
  const bay=ship.parts.find(p=>p.id===h.bay),sg=Math.sign(h.n[2]),front=sg*bay.c[2]+bay.room[1]/2,z=[cut.cut[2],cut.cut[5]].map(v=>sg*(v+hull.c[2]));assert.ok(Math.max(...z)>95,'the hole starts outside the hull '+z);assert.ok(Math.min(...z)<=front+1e-6,`it reaches the deck: ${z} against ${front}`);
  assert.ok(Math.abs(Math.abs(h.a[0]-h.b[0])-26)<1e-9);assert.equal(h.w,8.6);}
});
