// v24 A reactor delivers only what its reactant feed equipment supplies (REACTANT_SUPPLY).
// Synthetic fixtures that exercise power, propulsion or heat add feed equipment sized for
// their reactors, in the first free spot next to a reactor inside the hull.
// 2026-12-05 changed (parts consolidation, decision 1 and P-1「ハイパーマターの量分だけ反応炉を回すことができる」): the feed equipment
// is retired and a reactor runs at its rated output while any hypermatter tank holds fuel, so the helper adds a small tank (k 'fuel',
// the cylinder) instead. Its volume is still the old feed's (the reactors' volume / 70, the retired REACTANT_SUPPLY.reactorPerPump, x margin)
// so the fixtures keep the same free-spot search and about the same room taken; the size no longer limits the output.
function addReactantFeed(C,ship,options={}){
 const reactors=ship.parts.filter(p=>C.isReactor(p));if(!reactors.length)return null;
 const Vgen=reactors.reduce((n,p)=>n+C.partVolume(p),0),volume=Vgen/70*(options.margin??1.05),d=Math.cbrt(volume/(Math.PI/2))/* the volume of the old cylinder of length 2d: V = π/2·d³; since 2026-12-08 (#90) the tank is the capsule of that volume, length 2d + d/3 */;
 const occupied=(()=>{try{return C.allOccupied(ship);}catch{return ship.parts;}})();
 const probe={id:-1,k:'fuel',d,length:2*d+d/3,dir:[1,0,0],c:[0,0,0],autoFit:false}/* the shape that is placed (physics review 2026-12-08) */;
 const free=c=>{probe.c=c;const b=C.partAABB(probe);if(!C.insideOriginalEnvelope(ship,c))return false;for(const q of [[b[0],b[1],b[2]],[b[3],b[4],b[5]],[b[0],b[4],b[5]],[b[3],b[1],b[2]]])if(!C.insideOriginalEnvelope(ship,q))return false;return !occupied.some(p=>p.id!==probe.id&&C.overlapParts(probe,p));};
 for(const r of reactors.slice().sort((a,b)=>C.partVolume(b)-C.partVolume(a))){
  const b=C.partAABB(r),gap=d*.6+.01;
  for(const c of [[r.c[0],r.c[1],b[5]+gap],[r.c[0],r.c[1],b[2]-gap],[r.c[0],b[4]+gap,r.c[2]],[r.c[0],b[1]-gap,r.c[2]],[b[3]+gap,r.c[1],r.c[2]],[b[0]-gap,r.c[1],r.c[2]]])
   if(free(c)){
    // A fixed high id leaves the fixture's own ids and nextId untouched.
    const used=new Set(ship.parts.map(q=>q.id));let id=990000;while(used.has(id))id++;
    const p={id,k:'fuel',c:c.slice(),d,length:2*d+d/3,dir:[1,0,0],autoFit:false}/* 2026-12-08 #90: a tank with no length is now a sphere (a third of the volume); the capsule of the old cylinder's volume keeps the fixtures' mass and figures as they were */;ship.parts.push(p);return p;
   }
 }
 if(options.required!==false)throw new Error('no room for reactant feed equipment');
 return null;
}
module.exports={addReactantFeed};
