// 2026-12-02 (user: "Xウィングが150,000クレジット、TIE/lnが60,000クレジット、インペリアルI級が150,000,000 クレジットになるように各部品、区画の値段を調整")
// The three examples cost exactly that (build cost plus the crew at 1,000 cr a head). The prices come from one ratio on every
// part, compartment and fitting (COST_MODEL.scale), a further one on hull and armour (COST_MODEL.hullArmor) and the
// hyperdrive's install fee.
const path=require('node:path'),assert=require('node:assert/strict'),{test}=require('node:test');
const root=path.resolve(process.env.KS_TEST_ROOT||path.join(__dirname,'..')),U=require(path.join(root,'scripts/update-ship-examples.cjs')),{C,data}=U.loadRuntime(root);
test('the craft catalogue: the X-wing 150,000 cr and the TIE/ln 60,000 cr',()=>{
 const x=C.craftCatalogPrice('xwing'),t=C.craftCatalogPrice('tie_ln');assert.ok(x&&t,'the catalogue is current for this price model');
 assert.equal(x.total,150000);assert.equal(x.build,149000);assert.equal(x.crew,1000);assert.equal(t.total,60000);assert.equal(t.build,59000);assert.equal(t.crew,1000);
});
test('the catalogue rows are what the designs cost now',()=>{
 for(const [key,type,total] of [['craft_xwing','xwing',150000],['craft_tie_ln','tie_ln',60000]]){const price=C.designCost(C.computeStats(C.buildDesign(key)));assert.equal(price.total,total,key);assert.equal(price.build,C.craftCatalogPrice(type).build,key);}
});
test('the Imperial I example: 150,000,000 cr',()=>{
 const price=C.designCost(data.designs.imperial.info);assert.equal(price.total,150000000);assert.equal(price.crew,Math.round(data.designs.imperial.info.crewNeed*1000));
});
test('the price model: one ratio on every part and fitting, a lower one on hull and armour, the crew unchanged',()=>{
 const M=C.COST_MODEL;assert.equal(M.version,25);/* 2026-12-05 expectation changed a fifth time: model 25 (phase B: seats add to the crew a price counts, laser yields changed) *//* 2026-12-05 expectation changed a fourth time: model 24, a ball turret no longer pays for a room inside (user「3球体砲は区画を作らない」) *//* 2026-12-05 expectation changed a third time: model 23, a gun under 2.5 TT a volley no longer pays for a room inside (user「そこまで大きくない砲には内部区画は必要ないのでは？」); the scales are unchanged. Before (22): 2026-12-05 expectation changed again: model 22, tanks weigh their contents (user「貯蔵庫は搭載ガス分の重量が発生するようにして」) so the repulsorlift's price by mass changes (additional review); the scales are unchanged. Before: 2026-12-05 expectation changed: model 21, the parts consolidation's reactor power densities (REACTOR_GRADES, P-4) enter the price signature (physics review F12, docs/parts-consolidation-2026-12-05.md); no ratio changed. Before: 2026-12-04 expectation changed again: model 20, hullArmor re-solved after the model sensors took their model's volume (E-7 / Q-13; the three targets unchanged). Before: model 19, hullArmor re-solved after the ISD-72x generators were halved (the three targets unchanged) */assert.ok(M.scale>0&&M.scale<1&&M.hullArmor>0&&M.hullArmor<1);
 assert.ok(Math.abs(M.hull-0.6*M.scale*M.hullArmor)<1e-12);assert.ok(Math.abs(M.armor-30*M.scale*M.hullArmor)<1e-12);
 const list=k=>C.COST_INSTALL[k]+2*C.PARTS[k].cost;
 for(const k of ['gen','shield','hyper','fuel'])assert.ok(Math.abs(C.partBuildCost({k,d:1},2)-list(k)*M.scale)<1e-6,k);
 assert.ok(Math.abs(C.partBuildCost({k:'struct'},10)-10*C.PARTS.struct.cost*M.scale*M.hullArmor)<1e-9,'a structure is hull');
 const gun={k:'claser'};assert.ok(Math.abs(C.fitBuildCost(gun)-(Math.max(0,C.fitSpec(gun).cost||0)+C.COST_MOUNT_INSTALL.claser)*M.scale)<1e-6);
 assert.equal(C.designCost({cost:0,crew:7}).crew,7000);
});
