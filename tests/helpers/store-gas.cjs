// 2026-12-08 #82 (user「レーザーガスの予備ではなくレーザーガスを貯蔵区画に統合」): a test ship that needs laser gas gets it as the contents of a
// storage zone; the laser-gas device these fixtures used is retired. loadGas(C,ship,m3) makes a storage zone if the ship has none (a tenth
// of its first empty zone, cut across the length) and gives it the share that holds m3 cubic metres of gas. Returns the zone id.
function storageZone(C,ship){
 const have=[...C.storageZoneIds(ship)][0];if(have)return have;
 const b=C.zoneBounds(ship),leaf=C.zoneState(ship).leaves.find(l=>l.kind!=='crew'&&l.kind!=='storage')||C.zoneState(ship).leaves[0],box=[0,1,2].map(i=>Math.max(leaf.box[i],b[i])).concat([3,4,5].map(i=>Math.min(leaf.box[i],b[i])));
 const z=C.zoneSplit(ship,leaf.id,0,box[0]+(box[3]-box[0])*.1);if(!z.ok)throw new Error('store-gas: '+z.error);
 const set=C.zoneSetKind(ship,z.ids[0],'storage');if(!set.ok)throw new Error('store-gas: '+set.error);return z.ids[0];
}
function loadStore(C,ship,kind,m3){
 const id=storageZone(C,ship),row=C.storeTotals(ship).zones.find(r=>r.id===id);if(!row||!(row.usableM3>=m3))throw new Error('store-gas: the storage zone holds '+(row?.usableM3||0)+' m³, asked '+m3);
 const cur=C.zoneContents(ship,id),next={gas:cur.gas,rounds:cur.rounds,supply:cur.supply,[kind]:m3/row.usableM3};const r=C.zoneSetContents(ship,id,next);if(!r.ok)throw new Error('store-gas: '+r.error);return id;
}
const loadGas=(C,ship,m3)=>loadStore(C,ship,'gas',m3);
module.exports={storageZone,loadStore,loadGas};
