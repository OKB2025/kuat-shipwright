// 2026-12-21 #176 a storage zone's compression. User: 「ルクレハルクの貨物などはもっと重くできないか」, answered
// 「貯蔵区画内の燃料やガスは圧縮可能に」, and for the bundled Lucrehulk 25 times (user「むしろ保持電力を保つための大出力なのでは？」; the earlier answer「最大の 220.9 倍」was replaced).
// The zone follows the hypermatter tank's own rules (#90, #98, #169): its laser gas and the craft fuel of its free share are held k times over
// (k from 1 to HYPERMATTER_TANK.kMax); the pressure vessel weighs the shell density (laser gas 0.30, fuel 0.25 t/m³) × the compressed
// volume × (k^γ − 1); holding draws tankHoldWPerM3(k) for each compressed cubic metre. Spare rounds and crew supplies are not compressed.
const assert=require('node:assert/strict'),path=require('node:path'),{test}=require('node:test');
const {C}=require('../scripts/update-ship-examples.cjs').loadRuntime(process.env.KS_TEST_ROOT||path.resolve(__dirname,'..'));
const {storageZone}=require('./helpers/store-gas.cjs');
const plain=x=>JSON.parse(JSON.stringify(x)),near=(a,b,rel=1e-9,msg)=>assert.ok(Math.abs(a-b)<=Math.abs(b)*rel+1e-12,msg||`${a} != ${b}`);
const mk=()=>{const s=C.newShip({L:400,W:120,H:60},'Stores');C.zoneSplit(s,1,0,300);s.parts=[{id:1,k:'gen',c:[200,30,0],d:20},{id:2,k:'fuel',c:[150,30,0],d:10}];s.fits=[];s.nextId=100;return s;};
const G=C.HYPERMATTER_TANK.gamma,KMAX=C.HYPERMATTER_TANK.kMax;

test('an uncompressed zone reads as before; the compression is saved, clamped to the tank\'s limit, and dropped at 1',()=>{
 const s=mk(),id=storageZone(C,s);C.zoneSetContents(s,id,{gas:.2,rounds:.3,supply:.1});
 assert.deepEqual(plain(C.zoneContents(s,id)),{gas:.2,rounds:.3,supply:.1,free:1-.2-.3-.1});assert.equal(C.storeCompression(C.zoneContents(s,id)),1);
 assert.equal(C.zoneSetContents(s,id,{gas:.2,compress:10}).ok,true);assert.deepEqual(plain(s.zoneContents),{[id]:{gas:.2,compress:10}});assert.equal(C.zoneContents(s,id).compress,10);
 const saved=plain(C.serialize(s));assert.deepEqual(saved.zoneContents,{[id]:{gas:.2,compress:10}});assert.equal(C.zoneContents(C.deserialize(plain(saved)),id).compress,10);
 C.zoneSetContents(s,id,{gas:.2,compress:1e9});assert.equal(s.zoneContents[id].compress,KMAX);
 C.zoneSetContents(s,id,{gas:.2,compress:1});assert.deepEqual(plain(s.zoneContents),{[id]:{gas:.2}});
 C.zoneSetContents(s,id,{gas:.2,compress:'x'});assert.deepEqual(plain(s.zoneContents),{[id]:{gas:.2}});
 C.zoneSetContents(s,id,{compress:5});assert.deepEqual(plain(s.zoneContents),{[id]:{compress:5}},'a zone of free hold alone keeps its compression (the craft fuel)');
 C.zoneSetContents(s,id,{});assert.equal(s.zoneContents,undefined);
});
test('gas and craft fuel are held k times over; rounds and supplies are not; the room for cargo does not change',()=>{
 const s=mk(),id=storageZone(C,s);C.zoneSetContents(s,id,{gas:.4,rounds:.2,supply:.1});const a=C.storeTotals(s),k=8;
 C.zoneSetContents(s,id,{gas:.4,rounds:.2,supply:.1,compress:k});const b=C.storeTotals(s);
 near(b.gasM3,a.gasM3*k);near(b.gasTT,a.gasTT*k);near(b.roundsM3,a.roundsM3);near(b.supplyM3,a.supplyM3);assert.equal(b.spareRounds,a.spareRounds);
 near(a.fuelM3,a.freeM3);near(b.fuelM3,a.freeM3*k);near(b.freeM3,a.freeM3);near(b.usableM3,a.usableM3);
 const Sa=(C.zoneSetContents(s,id,{gas:.4,rounds:.2,supply:.1}),C.computeStats(s)),Sb=(C.zoneSetContents(s,id,{gas:.4,rounds:.2,supply:.1,compress:k}),C.computeStats(s));
 near(Sb.cargoCapacity,Sa.cargoCapacity);near(Sb.craftSystems.laserGasSeconds??0,(Sa.craftSystems.laserGasSeconds??0)*k);
});
test('the mass: k times the gas, plus a pressure vessel of shell density × compressed volume × (k^γ − 1)',()=>{
 const s=mk(),id=storageZone(C,s),share={gas:.4,rounds:.2,supply:.1},k=8;C.zoneSetContents(s,id,share);const a=C.storeTotals(s),Sa=C.computeStats(s),u=a.usableM3;
 C.zoneSetContents(s,id,{...share,compress:k});const b=C.storeTotals(s),Sb=C.computeStats(s);
 const shell=u*(Math.pow(k,G)-1)*(.4*C.TANK_SHELL_DENS.laserGas+.3*C.TANK_SHELL_DENS.fuel);near(b.shellT,shell);assert.equal(a.shellT,0);
 const gas=u*.4*C.STORE_KINDS.gas.tM3;near(b.massT-a.massT,gas*(k-1)+shell);near(Sb.tankContentT-Sa.tankContentT,gas*(k-1)+shell,1e-9,'the ship carries what the zone weighs');assert.ok(Sb.mass-Sa.mass>=(gas*(k-1)+shell)*(1-1e-9),'and its mass rises by at least that (what scales with the mass follows)');
 near(b.zones.find(r=>r.id===id).massT,b.massT);
});
test('holding the compression draws the tank\'s holding power for each compressed cubic metre, as a standing system load',()=>{
 const s=mk(),id=storageZone(C,s),share={gas:.4,rounds:.2,supply:.1},k=8;C.zoneSetContents(s,id,share);const a=C.storeTotals(s),Sa=C.computeStats(s);assert.equal(a.holdW,0);
 C.zoneSetContents(s,id,{...share,compress:k});const b=C.storeTotals(s),Sb=C.computeStats(s),W=a.usableM3*(.4+.3)*C.tankHoldWPerM3(k);
 near(b.holdW,W);near(C.tankHoldWPerM3(k),C.HYPERMATTER_TANK.holdWPerM3*(Math.pow(k,G)-1));
 near(Sb.draw.storeHold,W);assert.equal(Sa.draw.storeHold,0);assert.ok(Sb.draw.systems-Sa.draw.systems>=W*(1-1e-9),'the standing systems load carries it (the heavier ship\'s attitude control adds its own)');
 C.zoneSetContents(s,id,{rounds:.6,supply:.4,compress:k});const c=C.storeTotals(s);assert.equal(c.holdW,0,'a zone of rounds and supplies alone has nothing to compress');assert.equal(c.shellT,0);
});
