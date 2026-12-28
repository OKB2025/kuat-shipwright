'use strict';
// 2026-12-20 #163 C (user「設計に積み荷を持たせる（推奨）」): a craft's load is stored on its design. Each launch tube, missile tube, pylon and
// bomb bay may name the round it carries and how many (fit.load / bombBay part.load = {k, n}); the canon loadouts by craft type are gone.
const path=require('node:path'),fs=require('node:fs'),zlib=require('node:zlib'),assert=require('node:assert/strict'),{test}=require('node:test');
const root=path.resolve(process.env.KS_TEST_ROOT||path.join(__dirname,'..')),{C,R}=require(path.join(root,'scripts/update-ship-examples.cjs')).loadRuntime(root);
const B=require('./helpers/bundled-craft.cjs'),plain=x=>JSON.parse(JSON.stringify(x));
const source=name=>JSON.parse(zlib.gunzipSync(fs.readFileSync(path.join(root,'assets/source/examples',name))));
test('a store load is a known round and a whole, non-negative count',()=>{
 assert.equal(C.cleanStoreLoad({k:'nope',n:3}),null);assert.equal(C.cleanStoreLoad({k:'ptorp',n:-1}),null);assert.equal(C.cleanStoreLoad([1]),null);assert.equal(C.cleanStoreLoad(null),null);
 assert.deepEqual(plain(C.cleanStoreLoad({k:'ptorp',n:2.6})),{k:'ptorp',n:3});assert.equal(C.cleanStoreLoad({k:'ptorp',n:1e9}).n,1e4);
});
test('the bundled craft carry the loads written into their designs',()=>{
 const want={bwing:[{k:'ptorp',n:3}],btlb:[{k:'ptorp',n:6},{k:'bomb',n:3},{k:'bomb',n:3}],tie_sa:[{k:'ptorp',n:4},{k:'bomb',n:8}],xwing:[{k:'ptorp',n:3}]};
 const file={bwing:'a_sf_01_b_wing.json.gz',btlb:'btl_b.json.gz',tie_sa:'tie_sa.json.gz',xwing:'x_wing_remodel.json.gz'};
 for(const [t,load] of Object.entries(want)){assert.deepEqual(plain(C.craftLoadout(R.CRAFT[B[t]]).load),load,t+' bundled');
  const L=C.craftLoadout(C.deserialize(source(file[t])));assert.deepEqual(plain(L.load),load,t+' design');assert.equal(L.canon,true,t+' the design names its own load');}
});
test('a design keeps its store loads through save and load, and drops a load that names no round',()=>{
 const s=C.deserialize(source('a_sf_01_b_wing.json.gz')),named=s.fits.filter(f=>f.load);assert.ok(named.length>0);
 const back=C.deserialize(plain(C.serialize(s)));assert.deepEqual(plain(back.fits.filter(f=>f.load).map(f=>[f.id,f.load])),plain(named.map(f=>[f.id,f.load])));
 const o=plain(C.serialize(s));o.fits.find(f=>f.load).load={k:'nope',n:2};const bad=C.deserialize(o);assert.equal(bad.fits.filter(f=>C.cleanStoreLoad(f.load)).length,named.length-1);
});
test('planned rows naming a retired craft type are dropped and the design says how many',()=>{
 const o=plain(C.serialize(C.deserialize(source('a_sf_01_b_wing.json.gz'))));o.plannedAir=[{type:'xwing',count:2},{type:'tie_ln',count:3},{type:'lambda',count:1}];
 const s=C.deserialize(o);assert.equal(s.retiredCraftRows,2);/* 2026-12-28 expectation changed (user「設計のないLAAT/iはあるものに統合して」「4つもまとめて」, docs/table-craft-to-designs-2026-12-28.md): the kept row is the designed Lambda (was a scale row of the group 'lambda') */assert.deepEqual(plain(s.plannedAir.map(r=>r.design?.ref)),['lambda_shuttle']);
});
test('a bomb bay keeps a load other than its default through save and load, and a round the store cannot take falls back to the default',()=>{
 // physics review 2026-12-20: the bay's default is 8 bombs, so a stored 5 shows the part load survives; a tube naming bombs (a hand-edited file) carries its default.
 const s=C.deserialize(source('tie_sa.json.gz')),bay=s.parts.find(p=>p.load);assert.ok(bay,'the TIE/sa bomb bay names its load');bay.load={k:'bomb',n:5};
 const back=C.deserialize(plain(C.serialize(s)));assert.deepEqual(plain(back.parts.find(p=>p.id===bay.id).load),{k:'bomb',n:5});
 const bombs=C.craftOrdnance({stations:C.craftStations(back),load:C.craftLoadout(back).load}).filter(x=>x.kind==='bomb').reduce((n,x)=>n+x.n,0);assert.equal(bombs,5);
 const x=C.deserialize(source('x_wing_remodel.json.gz'));for(const f of x.fits)if(f.load)f.load={k:'bomb',n:3};const L=C.craftLoadout(x);assert.ok(L.load.length>0);for(const l of L.load)assert.notEqual(l.k,'bomb');assert.equal(L.canon,false,'a load no store can take is not the design\'s own (physics re-review 2026-12-20)');
});
test('a stored count above what the store holds is held to its capacity, and an empty load of 0 stays the design\'s own',()=>{
 // regression review 2026-12-20: a hand-edited count (99 torpedoes in a tube) is held to the store; 0 is the editor's empty load.
 const x=C.deserialize(source('x_wing_remodel.json.gz')),tubes=x.fits.filter(f=>f.load);assert.ok(tubes.length>0);
 for(const f of tubes)f.load={k:'ptorp',n:99};const L=C.craftLoadout(x);for(const l of L.load)if(l.k==='ptorp')assert.ok(l.n<99&&l.n>0,`held to capacity: ${l.n}`);
 const run=C.craftOrdnance({stations:L.stations,load:L.load}).filter(o=>o.kind==='ptorp').reduce((n,o)=>n+o.n,0);assert.ok(run>0&&run<99*tubes.length);
 for(const f of tubes)f.load={k:'ptorp',n:0};const Z=C.craftLoadout(x);assert.equal(Z.canon,true);assert.equal(C.craftOrdnance({stations:Z.stations,load:Z.load}).filter(o=>o.kind==='ptorp').length,0);
});
test('a planned row that carries its own design stays even when its type names a retired craft',()=>{
 const o=plain(C.serialize(C.deserialize(source('a_sf_01_b_wing.json.gz'))));o.plannedAir=[{type:'xwing',count:2,design:R.CRAFT[B.xwing].snapshot,name:'X'},{type:'tie_ln',count:3}];
 const s=C.deserialize(o);assert.equal(s.retiredCraftRows,1);assert.equal(s.plannedAir.length,1);assert.equal(s.plannedAir[0].design.ref,'x_wing_remodel');
});
