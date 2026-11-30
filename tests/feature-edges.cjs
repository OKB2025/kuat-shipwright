// 2026-11-30 (user「船体の描画負荷がひどいので共有辺を1本にまとめ、隣の面との傾きの差が1°未満の線を省いて」): outlines drawn from faces keep each shared
// edge once and leave out the edges between faces bent by less than 1°. The helper is read from js/gfx.js.
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict'),{test}=require('node:test');
const root=path.resolve(process.env.KS_TEST_ROOT||path.join(__dirname,'..')),g=fs.readFileSync(path.join(root,'js/gfx.js'),'utf8'),a=g.indexOf('const FEATURE_EDGE_DEG'),b=g.indexOf('function lineSet() {');
assert.ok(a>=0&&b>a);const cx=vm.createContext({});vm.runInContext(g.slice(a,b)+';this.featureEdges=featureEdges;this.triangleFeatureEdges=triangleFeatureEdges;this.FEATURE_EDGE_DEG=FEATURE_EDGE_DEG;',cx);
const T=tris=>new Float32Array(tris.flat(2));
test('a cube keeps its 12 edges once each, not the 36 of its triangles',()=>{
 const P=[[0,0,0],[1,0,0],[1,1,0],[0,1,0],[0,0,1],[1,0,1],[1,1,1],[0,1,1]],F=[[0,2,1],[0,3,2],[4,5,6],[4,6,7],[0,1,5],[0,5,4],[1,2,6],[1,6,5],[2,3,7],[2,7,6],[3,0,4],[3,4,7]];
 assert.equal(cx.triangleFeatureEdges(T(F.map(f=>f.map(i=>P[i])))).length,12);
});
test('a flat quad of two triangles drops its diagonal; a fold of 0.5° is dropped, one of 2° kept; an open edge stays',()=>{
 const flat=[[[0,0,0],[1,0,0],[1,1,0]],[[0,0,0],[1,1,0],[0,1,0]]];assert.equal(cx.triangleFeatureEdges(T(flat)).length,4,'the four sides, no diagonal');
 const fold=deg=>{const r=deg*Math.PI/180,h=[0,Math.cos(r),Math.sin(r)];return [[[0,0,0],[1,0,0],[1,-1,0]],[[0,0,0],[1,-1,0],[0,-1,0]],[[0,0,0],[0,1,0].map((_,k)=>h[k]),[1,0,0]],[[1,0,0],h,[1,0,0].map((v,k)=>v+h[k])]];};
 const shared=e=>e.some(([p,q])=>Math.abs(p[1])<1e-9&&Math.abs(q[1])<1e-9&&Math.abs(p[2])<1e-9&&Math.abs(q[2])<1e-9&&Math.abs(Math.abs(p[0]-q[0])-1)<1e-9);
 assert.equal(shared(cx.featureEdges(fold(.5))),false,'bent 0.5°: the shared edge goes');assert.equal(shared(cx.featureEdges(fold(2))),true,'bent 2°: it stays');
 assert.equal(cx.FEATURE_EDGE_DEG,1);
});
test('the result for a triangle array is cached',()=>{const t=T([[[0,0,0],[1,0,0],[0,1,0]]]);assert.equal(cx.triangleFeatureEdges(t),cx.triangleFeatureEdges(t));});
