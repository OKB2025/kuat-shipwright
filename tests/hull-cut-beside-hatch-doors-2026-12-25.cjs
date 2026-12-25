// 2026-12-25: a hull that is cut out (its docking well) and has a hatch with doors beside the cut: the doors stand apart from the hull's closed mesh, and cut together with it they left the cut's own
// wall open beside them. The Venator's docking well had no ceiling over 22 × 78 m: one looked into the hull there, and the plate of a partition was drawn down into the well.
'use strict';
const fs=require('node:fs'),path=require('node:path'),zlib=require('node:zlib'),assert=require('node:assert/strict'),{test}=require('node:test');
const root=path.resolve(process.env.KS_TEST_ROOT||path.join(__dirname,'..')),{C}=require(path.join(root,'scripts/update-ship-examples.cjs')).loadRuntime(root),dir=path.join(root,'data/examples');
const area=T=>{let A=0;for(let i=0;i+8<T.length;i+=9)A+=Math.hypot(...C.cross([T[i+3]-T[i],T[i+4]-T[i+1],T[i+5]-T[i+2]],[T[i+6]-T[i],T[i+7]-T[i+1],T[i+8]-T[i+2]]))/2;return A;};
test('the drawn hull of the Venator is its closed mesh with the doors beside it: nothing of the closed mesh is missing',()=>{
 const raw=JSON.parse(zlib.gunzipSync(fs.readFileSync(path.join(dir,'venator/design.json.gz')))),s=C.deserialize(raw.design||raw),p=s.parts.find(q=>C.isHullStructure(q)&&q.hullData?.solidCuts?.length&&q.hullData.hatches?.some(h=>h.portal));assert.ok(p,'a hull with cuts and hatches');
 C.syncCompartments(s);const g=C.hullStructureGeometry(s,p),M=g.materialTris;assert.ok(g.tris.length>M.length,'the doors come after it');let off=0;for(let i=0;i<M.length;i++)if(g.tris[i]!==M[i])off++;assert.equal(off,0);
 // the ceilings of the cuts: as much of them in the drawn hull as in the closed mesh
 const flat=T=>{const out=new Map();for(let i=0;i+8<T.length;i+=9)if(Math.abs(T[i+1]-T[i+4])<1e-3&&Math.abs(T[i+1]-T[i+7])<1e-3){const y=T[i+1].toFixed(1);out.set(y,(out.get(y)||0)+area(T.slice(i,i+9)));}return out;},A=flat(M),B=flat(g.tris);for(const [y,a] of A)assert.ok(B.get(y)>=a*(1-1e-9),`y ${y}: ${B.get(y)} of ${a} m²`);
 assert.ok(Math.abs(g.area-area(g.tris))<=1e-6*g.area,'the area the figures take is that of the drawn hull');
});
// The cut a design makes in all its structures (「船体と構造物の全体」) left the same hole, and once the hull's own cut was right the two differed.
test('a cut through the whole ship leaves the hull the shape a cut of the hull\'s own leaves it, with a hatch\'s doors beside it',()=>{
 for(const [face,open] of [['bottom',0],['bottom',.4],['port',0]])for(const c of [[90,10,0],[70,5,18]]){
  const make=wide=>{const s=C.newShip({L:200,W:80,H:60,plan:'rect',sec:'rect',bowW:1,bowH:1,stern:1},'cut');s.parts=[];s.fits=[];const p=C.ensurePrimaryHull(s);s.nextId=60;
   p.hullData.hatches=[{id:4,k:'open',portal:true,face,open,aperture:1,motion:'slide',w:16,...(face==='port'?{a:[60,30,-40],b:[110,30,-40],n:[0,0,-1],cut:[60,22,-45,110,38,-28]}:{a:[60,0,0],b:[110,0,0],n:[0,-1,0],cut:[60,-15,-8,110,12,8]})}];C.syncHullStructure(s,p);
   const cut=C.normalizeSolidCut({id:20,shape:'box',c,s:[60,40,30],rotation:[0,0,0],...(wide?{structures:true}:{})});if(wide)s.solidCuts=[cut];else p.hullData.solidCuts=[cut];C.hullGeo(s);return area(C.structTriangles(p));};
  const own=make(false),wide=make(true);assert.ok(own>1000&&Math.abs(own-wide)<=1e-6*own,`${face} hatch, ${open} open, cut at ${c}: ${wide} m² for ${own}`);}
});
