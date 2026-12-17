// 2026-12-08 #82 (user「レーザーガスの予備ではなくレーザーガスを貯蔵区画に統合」): a test ship that needs laser gas gets it as the contents of a
// storage zone; the laser-gas device these fixtures used is retired. loadGas(C,ship,m3) makes a storage zone if the ship has none (a tenth
// of its first empty zone, cut across the length) and gives it the share that holds m3 cubic metres of gas. Returns the zone id.
// 2026-12-16 #135 (docs/deck-management-2026-12-16.md): a craft without decks (ship.zoning 'parts', the default for a craft) has no zones; its
// stores go in a hold part (k 'cargo'), numbered C.ZONE_STRUCT_BASE + its id. For such a craft this makes a hold over the first tenth of its
// length (the same place the storage zone was cut), 40% of its width and height about the centre line (so it stays inside a tapered bow and keeps its whole volume), instead of the storage zone.
function storageZone(C,ship){
 const have=[...C.storageZoneIds(ship)][0];if(have)return have;
 if(C.shipZoning&&C.shipZoning(ship)==='parts'){const b=C.zoneBounds(ship),L=(b[3]-b[0])*.1,W=(b[5]-b[2])*.4,H=(b[4]-b[1])*.4,id=ship.nextId=Math.max(ship.nextId||1,...ship.parts.map(p=>p.id+1));
  ship.parts.push({id,k:'cargo',c:[b[0]+L/2,(b[1]+b[4])/2,(b[2]+b[5])/2],d:Math.max(L,W,H),room:[L,H,W]});ship.nextId=id+1;return C.ZONE_STRUCT_BASE+id;}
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
