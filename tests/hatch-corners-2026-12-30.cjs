// 2026-12-30 (user「隅も斜めにしてから」): the corners of a hatch's mouth may be cut off on a slant, on any design (docs/hatch-corners-2026-12-30.md).
// Run: node --test tests/hatch-corners-2026-12-30.cjs
'use strict';
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict'),{test}=require('node:test');
const root=path.resolve(process.env.KS_TEST_ROOT||path.join(__dirname,'..')),read=f=>fs.readFileSync(path.join(root,f),'utf8');
const cx=vm.createContext({console});for(const f of ['data/reference.js','data/imperial2.js','data/fleet.js','js/core.js','js/gfx.js'])vm.runInContext(read(f),cx,{filename:f});const {C,G}=vm.runInContext('({C:Core,G:Gfx})',cx);
const near=(a,b,e,what='')=>assert.ok(Math.abs(a-b)<=e,`${what} ${a} != ${b}`),J=v=>JSON.parse(JSON.stringify(v));
// A block 100 x 60 x 40 m with a deck that comes to its skin on one face.
function block(face,{hull=false,mode='ray'}={}){
 const s=hull?C.newShip({L:100,W:60,H:40},'corners'):C.newShip({L:100,W:100,H:100,assembly:true},'corners');s.fits=[];s.hatches=[];s.detail=0;s.autoHabitation=false;
 const host=hull?null:{id:1,k:'struct',form:'box',c:[0,0,0],s:[100,60,40]};if(host)s.parts=[host];s.nextId=20;
 const c={top:[0,10,0],port:[0,0,-20],stbd:[0,0,20],fore:[40,0,0],aft:[-40,0,0]}[face],p={id:2,k:'hangar',c,d:20,room:[20,20,20]};s.parts.push(p);C.setAviationSurfaceMode(s,p,face,mode);const h=s.hatches.find(h=>h.bay===2&&h.face===face);assert.ok(h,face);return {s,p,h};
}
const area=(C2,b)=>{const O=C2.openingOutline(b);let a=0;O.forEach((p,i)=>{const q=O[(i+1)%O.length];a+=p[0]*q[1]-q[0]*p[1];});return Math.abs(a)/2;};

test('without the setting a mouth is the box it was; a value that is no pair of sizes counts as none',()=>{
 const {s,h}=block('top');assert.ok([6,8].includes(C.openingBounds(s,h).length));assert.equal(C.cleanHatchChamfer(undefined),null);for(const v of [[],[3],[3,0],[NaN,2],['3',2],{}])assert.equal(C.cleanHatchChamfer(v),null);
});
test('on every face the mouth is an octagon: its planes, its closed body and its area agree',()=>{
 for(const face of ['top','port','stbd','fore','aft']){const {s,h}=block(face),was=C.openingBounds(s,h),A0=C.hatchOpenArea(s,h);C.setHatchChamfer(s,h,[4,3]);const b=C.openingBounds(s,h);assert.ok(C.openingChamfered(b),face);
  assert.deepEqual(J(b.slice(0,6)),J(was.slice(0,6)),face+': its box stays');near(area(C,b),A0-24,.02*A0,face+' outline');near(C.hatchOpenArea(s,h),A0-24,.01*A0,face+' open area');
  const T=[];for(const f of C.openingFaces(b))C.triangulateFan(f,T);const {axis,longAxis:l,widthAxis:u}=C.hatchAxes(h),depth=b[axis+3]-b[axis];
  const mid=[0,1,2].map(i=>(b[i]+b[i+3])/2),P=C.openingPlanes(b);assert.equal(P.length,10);assert.ok(P.every(({n,d})=>C.dot(n,mid)<d));for(const f of C.openingFaces(b))for(const q of f)assert.ok(P.every(({n,d})=>C.dot(n,q)<=d+1e-6),face+': no corner of the body lies outside its planes');
  const corner=mid.slice();corner[l]=b[l]+1;corner[u]=mid[u]-(b[u+3]-b[u])/2+.5;assert.ok(!P.every(({n,d})=>C.dot(n,corner)<=d),face+': the corner is out');near(C.openingEdge(b,b[l],u),(was[u+3]-was[u])/2-3,1e-6);assert.ok(depth>0);
  C.setHatchChamfer(s,h,null);assert.deepEqual(J(C.openingBounds(s,h)),J(was),face+': square again');near(C.hatchOpenArea(s,h),A0,1e-6);}
});
test('the cut in the structure has the slanted corners: its material keeps them and stays a closed solid',()=>{
 for(const face of ['top','port','aft']){const {s,h,p}=block(face),host=s.parts.find(q=>q.id===1),vol=()=>{C.hullGeo(s);return C.meshVolume(C.structTriangles(host));},b0=C.openingBounds(s,h),v0=vol();C.setHatchChamfer(s,h,[4,3]);const b=C.openingBounds(s,h),v1=vol(),{axis}=C.hatchAxes(h),n=h.n[axis],skin=C.partAABB(host)[axis+(n>0?3:0)],depth=Math.abs(skin-(n>0?b[axis]:b[axis+3]));
  near(v1-v0,24*depth,.05*24*depth+1,face+' material kept in the corners');assert.ok(b0.length<b.length);assert.ok(p);}
});
test('a hull\'s own hatch takes the setting from its handle, keeps the area with it, and both survive saving',()=>{
 const {s,p}=block('port',{hull:true});C.ensurePrimaryHull(s);C.syncAviationSurfaces(s);const h=s.hatches.find(h=>h.bay===p.id);
 if(!h.hullOwner)assert.fail('the hatch belongs to the hull');const own=s.parts.find(q=>q.id===h.hullOwner),local=()=>own.hullData.hatches.find(a=>a.id===h.hullHatch),A0=C.hatchOpenArea(s,h),cut=J(local().cut);
 C.setHatchChamfer(s,h,[4,3]);assert.deepEqual(J(local().chamfer),[4,3]);assert.deepEqual(J(local().cut),cut,'the box it keeps is the square one');near(C.hatchOpenArea(s,h),A0-24*A0/((cut[3]-cut[0])*(cut[4]-cut[1])),.02*A0);assert.ok(C.openingChamfered(C.openingBounds(s,h)));
 const t=C.deserialize(J(C.serialize(s))),g=t.hatches.find(q=>q.id===h.id);assert.deepEqual(J(g.chamfer),[4,3]);assert.ok(C.openingChamfered(C.openingBounds(t,g)));near(C.hatchOpenArea(t,g),C.hatchOpenArea(s,h),1e-6);
 C.setHatchChamfer(s,h,null);assert.equal(local().chamfer,undefined);near(C.hatchOpenArea(s,h),A0,1e-6*A0);assert.deepEqual(J(C.openingBounds(s,h)).length<9,true);
});
test('a corner larger than the mouth is held to it, and doors clear what lies between their leaves',()=>{
 const {s,h}=block('top');C.setHatchChamfer(s,h,[500,500]);const b=C.openingBounds(s,h);assert.ok(b[8]<(b[3]-b[0])/2&&b[9]<(b[5]-b[2])/2);assert.ok(C.hatchOpenArea(s,h)>0);
 C.setHatchChamfer(s,h,[4,3]);h.motion='slide';h.open=1;const full=C.hatchOpenArea(s,h,1),half=C.hatchOpenArea(s,h,.5);near(C.hatchOpenArea(s,h,0),0,1e-9);assert.ok(half>full*.5-1e-6&&half<full,`${half} of ${full}`);
 const T=C.slidingHatchPanels({...s},h);assert.equal(T.length,2);const O=C.openingBounds(s,h),P=C.openingPlanes(O);for(const q of T)for(let i=0;i<q.tris.length;i+=3)assert.ok(P.every(({n,d})=>C.dot(n,[q.tris[i],q.tris[i+1],q.tris[i+2]])<=d+1e-3),'the leaves have the mouth\'s outline');
});
test('the ray shield fills the octagon and nothing more',()=>{
 for(const face of ['top','port','aft']){const {s,h}=block(face);C.hullGeo(s);C.setHatchChamfer(s,h,[4,3]);C.hullGeo(s);const b=C.openingBounds(s,h),g=G.meshHatches(s).ray,P=C.openingPlanes(b).slice(6),{longAxis:l,widthAxis:u}=C.hatchAxes(h);let A=0;
  for(let i=0;i<g.ni;i+=3){const v=[0,1,2].map(k=>g.idx[i+k]);if(g.col[v[0]*4+3]<200)continue;const q=v.map(a=>[g.pos[a*3],g.pos[a*3+1],g.pos[a*3+2]]);for(const w of q)assert.ok(P.every(({n,d})=>C.dot(n,w)<=d+1e-3),face);A+=C.len(C.cross(C.sub(q[1],q[0]),C.sub(q[2],q[0])))/2;}
  near(A,area(C,b),.01*A,face+' field');assert.ok(l!==u);}
});
test('the design screen offers it for every opening, both kinds, and in English',()=>{
 const app=read('js/app.js'),en=read('js/lang-en.js');assert.match(app,/hatchCornersHTML\(p,h,q\)/);assert.match(app,/data-aviation-corner="shape"/);assert.match(app,/C\.setHatchChamfer\(ship,h,next\)/);for(const k of ['口の隅','斜めに切る','四角','隅の前後（m）','隅の上下（m）','隅の左右（m）'])assert.ok(en.includes('"'+k+'":'),k);
});
