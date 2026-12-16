// The ion compartment stays at 2 m³ for now (it takes no room inside the structure; physics review 2026-12-16).
// 2026-12-16 J12-c-0 (user「まず小型機の出力制限等を無くすところなど設計上同じにするところから始めて」「小型であるほどに燃料効率が下がる部分も直して」):
// a craft laser and launcher magazine reach ship scale and keep those values through saving and loading;
// a craft's parts reach a ship's largest sizes; every reactor burns its reactant completely.
const path=require('node:path'),assert=require('node:assert/strict'),{test}=require('node:test');
const root=path.resolve(process.env.KS_TEST_ROOT||path.join(__dirname,'..'));
const {C}=require(path.join(root,'scripts/update-ship-examples.cjs')).loadRuntime(root);
function craft(){const s=C.newShip({L:12,W:8,H:3},'craft caps');s.parts=[{id:1,k:'gen',c:[4,1.5,0],d:1},{id:2,k:'fuel',c:[6,1.5,0],d:.6}];s.nextId=5;C.placeFit(s,'claser',[8,3,0],[0,1,0]);C.placeFit(s,'ctorp',[3,3,0],[0,1,0]);return s;}
test('a craft laser, ion compartment and magazine at the new largest values survive a save and load',()=>{
 const s=craft();assert.equal(C.isCraft(s),true);const [lz,tp]=s.fits;Object.assign(lz,{boreM:3,barrelM:60,ionBoxM3:2,rateHz:10});tp.magazine=256;
 const back=C.deserialize(JSON.parse(JSON.stringify(C.serialize(s))));const [l2,t2]=back.fits;
 assert.equal(l2.boreM,3);assert.equal(l2.barrelM,60);assert.equal(l2.ionBoxM3,2);assert.equal(l2.rateHz,10);assert.equal(t2.magazine,256);
 const b=C.craftLaserRule(l2);assert.equal(b.boreM,3);assert.equal(b.barrelM,60);assert.equal(b.rateHz,10);assert.equal(C.craftMagazineWant(t2),256);
 assert.equal(C.fitSpec(l2).ionBoxM3,2);assert.equal(C.cleanCraftFireArcs?C.cleanCraftFireArcs([{k:'claser',dir:[1,0,0],barrelM:60,rateHz:10,boreM:3}])[0].barrelM:60,60,'the fleet arc keeps a 60 m barrel');
});
test('values past the new limits are still held to them',()=>{
 const s=craft();Object.assign(s.fits[0],{boreM:9,barrelM:999,ionBoxM3:9999,rateHz:99});s.fits[1].magazine=9999;
 const back=C.deserialize(JSON.parse(JSON.stringify(C.serialize(s))));const [l2,t2]=back.fits;
 const r=C.craftLaserRule(l2);assert.equal(r.boreM,C.CRAFT_LASER_YIELD.maxBore);assert.equal(r.barrelM,C.CRAFT_LASER_YIELD.maxBarrel);assert.equal(r.rateHz,C.CRAFT_LASER_YIELD.maxRate);
 assert.equal(C.craftMagazineWant(t2),C.CRAFT_BAY.magazineMax);assert.equal(C.fitSpec(l2).ionBoxM3,C.CRAFT_ION.maxBoxM3);
});
test('a craft part reaches a ship part\'s largest size; craft-only parts keep their own',()=>{
 const s=craft(),ship=C.newShip({L:300,W:120,H:80},'ship');
 for(const k of ['gen','engine','shield','hyper','fuel','sensor']){const a=C.partLimits(s,k),b=C.partLimits(ship,k);assert.ok(a.max>=b.max,k+' max');assert.ok(a.def<b.def||a.def===b.def,k+' default stays small');}
 assert.ok(C.partLimits(s,'cockpit').max<2,'the cockpit seat keeps its own size');
});
test('every reactor burns its reactant completely, whatever its size',()=>{
 for(const v of [.01,.5,20,600,1e5])assert.equal(C.reactorBurnEfficiency(v),1);
 const S=C.computeStats(craft());assert.equal(S.reactantEfficiency,1);
});
