const assert=require('node:assert/strict'),{test}=require('node:test'),{C,P,near,unit,allocate,tick}=require('./helpers/global-energy-runtime.cjs');
C.HEAT.qAllowJPerKg=1e20;
// 2026-12-21 #170 (expectation changed; user「ヴェネターも原作艦なのでヴェネターのサイズで85%ほどになるように効率を見直して」): at its normal input an engine wastes C.engineWasteFraction(1) (1.46 %, was 5 %); the reactor's 4 % is unchanged.
const W=C.engineWasteFraction(1);assert.ok(W>.0146&&W<.01462,'the waste at the normal input');
test('actual conversion heat belongs to the funding reactor; an isolated idle source contributes zero',()=>{const u=unit();u.p.modules.push({k:'reactor',part:9,port:'p9',domain:'isolated',size:1,share:1});u.mods.push(1);u.p.grid.domains.push({id:'isolated',P,sources:[{moduleIndex:6,P}],modules:[6]});u.p.heat.src.push({id:'p9',k:'reactor',n:'Idle',g:'high',sh:1,m:[6],sec:-1});allocate(u);near(u.ht.reactorE[0],.04*P);near(u.ht.reactorE[6],0);tick(u);near(u.ht.qJ,(.04+W)*P);});
test('solar-funded equipment adds its actual machinery heat but no reactor conversion heat',()=>{const u=unit({sourceKind:'dissipator'});allocate(u);near(u.propulsion.actualInputW,P);near(u.ht.reactorHeatJ,0);tick(u);near(u.ht.qJ,W*P);near(C.shipFuelState(u).consumedKg,0);});
test('unmatched legacy sources conserve heat in the common pool instead of losing unmapped inflow',()=>{const u=unit();u.p.heat.src=u.p.heat.src.filter(s=>s.k!=='engine');allocate(u);near(u.ht.e.engine,W*P);tick(u);near(u.ht.qJ,(.04+W)*P);});
test('destroying a source after generation does not erase already accumulated energy',()=>{const u=unit();allocate(u);u.mods[0]=0;u.mods[1]=0;tick(u);near(u.ht.qJ,(.04+W)*P);near(C.shipFuelState(u).fuelEnergyJ,1.04*P);});
test('thermal substeps conserve lifetime generation and fuel exactly once, including combat clones',()=>{const u=unit();for(let i=0;i<8;i++){allocate(u,{},.5);tick(u,.5);}near(u.ht.qJ,4*(.04+W)*P);near(u.ht.actualGeneratedElectricalJ,4*P);near(u.ht.reactorHeatJ,.16*P);near(C.shipFuelState(u).fuelEnergyJ,4.16*P);const clone={...u,...C.combatClone(u)};C.shipFuelSyncThermalLedger(clone);near(C.shipFuelState(clone).fuelEnergyJ,4.16*P);assert.notEqual(clone.fuelState,u.fuelState);});

test('a shared feed books only accepted charge and thrust, deferring cooler losses without changing the grants',()=>{
 const u=unit({efficiency:.5,coolingW:P/8,weaponW:P/4});
 const power=C.allocateConnectedPower({
  sources:[{id:'p1',powerW:P,moduleIndex:0}],links:u.p.grid.powerPaths,
  loads:[{kind:'cooling',id:'cooling:p4',port:'p4',requestedInputW:P/8},
         {kind:'weapons',id:'weapons:5',port:'f6',requestedInputW:P/4},
         {kind:'engines',id:'engine:3',port:'p3',requestedInputW:P/8}],
 });
 near(power.draw,P);
 near(power.feedLossW,P/2);
 const before=JSON.stringify(power);
 // A half-full bank accepts only half the grant. The cooler's draw is
 // settled by heatTick, so now only P/8 each goes to the gun and engine.
 C.heatAccrue(u,{propulsion:{power,engines:[]},draw:P/2,engines:P/8,weapons:P/8},0,1);
 near(u.ht.actualGeneratedElectricalJ,P/2);
 near(u.ht.reactorE[0],.04*P/2);
 near(u.ht.feedE[2],P/4);
 near(u.ht.feedLossJ,P/4);
 assert.equal(JSON.stringify(power),before);
});
