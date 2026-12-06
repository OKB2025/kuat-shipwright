// 2026-12-06 user「シールドハッチの位置がズレる」: a hatch kept as its own cut box (a hull structure's mouth whose bay part is
// gone) faces aft on a step amidships. Its ray shield was drawn on the ship's outermost skin on that side (the stern,
// 250 m away), because the plating was looked for from far outside the ship. It lies on the plating at the mouth.
const path=require('node:path'),assert=require('node:assert/strict'),{test}=require('node:test');
const root=path.resolve(process.env.KS_TEST_ROOT||path.join(__dirname,'..')),{C}=require(path.join(root,'scripts/update-ship-examples.cjs')).loadRuntime(root);
const ship=()=>{const s=C.newShip({L:200,W:60,H:40,sec:'rect',plan:'rect'},'Step fixture');s.hull.assembly=true;
 s.parts=[{id:1,k:'struct',c:[150,20,0],s:[100,60,40]},/* the fore body: its aft wall at x=100 carries the mouth */{id:2,k:'struct',c:[15,20,0],s:[30,60,40]}/* the stern block, with open space between */];s.nextId=3;return s;};
const hatch={id:9,k:'ray',a:[100,10,-10],b:[100,10,10],n:[-1,0,0],w:10,portal:true,face:'aft',open:1,aperture:.85,cut:[100,5,-10,115,15,10]};

test('the mouth of a cut-box hatch lies on the plating at the box, not on the outermost skin',()=>{
 const s=ship(),{axis,longAxis,widthAxis}=C.hatchAxes(hatch);assert.deepEqual([axis,longAxis,widthAxis],[0,2,1]);
 assert.ok(Math.abs(C.originalSurface(s,0,0,10,-1)-0)<.01,'seen from far aft the first skin is the stern block');
 for(const z of [-10,0,10])for(const y of [5,10,15]){const p=C.openingSurfacePoint(s,hatch,z,y),r=C.openingRimPoint(s,hatch,z,y);
  assert.ok(p&&Math.abs(p[0]-(100-.9))<.05,`field point at z ${z} y ${y}: ${p}`);assert.equal(p[1],y);assert.equal(p[2],z);assert.deepEqual(r,p);}
});

test('with no plating near the box the box face is the mouth',()=>{
 const s=ship(),far={...hatch,cut:[60,5,-10,75,15,10],a:[60,10,-10],b:[60,10,10]},p=C.openingSurfacePoint(s,far,0,10);
 assert.ok(p&&Math.abs(p[0]-(60-.9))<1e-9,String(p));
});
