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
