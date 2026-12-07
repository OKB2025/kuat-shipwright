// 2026-12-07 (user「エンジンが反応炉に減り込んでも警告を出さなくなったので修正して」): Core.overlapParts tests 5×5×5 points in the
// overlap of the two parts' boxes for a point inside both bodies. A nozzle's box (partAABB) also took in its mount foundation
// (engineMountSupportGeometry), which inPart does not hold, so the points were spread over the foundation's length and could miss a
// nozzle sunk into a reactor (the user's dreadnought: a nozzle wholly inside the reactor, 9,112 m³ of overlap, reported as no overlap).
// The points are now laid in the overlap of the bodies' boxes (partBodyAABB): the same test of the same bodies, on the region where
// both can hold a point.
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),zlib=require('node:zlib'),assert=require('node:assert/strict'),{test}=require('node:test');
const root=path.resolve(process.env.KS_TEST_ROOT||path.join(__dirname,'..')),cx=vm.createContext({console:{log(){},warn(){},error(){}},performance});
for(const f of ['data/reference.js','data/imperial2.js','data/fleet.js','js/core.js'])vm.runInContext(fs.readFileSync(path.join(root,f),'utf8'),cx,{filename:f});
const C=vm.runInContext('Core',cx);
// The GR-75 (a design the user sent on 2026-12-02): its nozzle #54 stands on a mount foundation that runs 7.2 m forward of its 3.6 m body.
function gr75(){const raw=JSON.parse(zlib.gunzipSync(fs.readFileSync(path.join(root,'assets/source/user-examples-2026-12-02/gr75.json.gz'))));return C.deserialize(raw.design||raw);}
const bodyBox=p=>C.partAABB({...p,engineMountSupport:undefined});
// The true overlap of two bodies, by 30³ points in the overlap of their bodies' boxes.
function overlapM3(a,b){const A=bodyBox(a),B=bodyBox(b),lo=[0,1,2].map(k=>Math.max(A[k],B[k])),hi=[0,1,2].map(k=>Math.min(A[k+3],B[k+3]));let v=1;for(let k=0;k<3;k++)v*=Math.max(0,hi[k]-lo[k]);if(!(v>0))return 0;
 let n=0;const N=30;for(let i=0;i<N;i++)for(let j=0;j<N;j++)for(let k=0;k<N;k++){const q=[i,j,k].map((t,x)=>lo[x]+(hi[x]-lo[x])*(t+.5)/N);if(C.inPart(a,q)&&C.inPart(b,q))n++;}return n/N**3*v;}
let built=null;
function withFoundation(){if(built)return built;const ship=gr75();C.computeStats(ship);const e=ship.parts.find(p=>p.id===54);built={ship,e};return built;}

test('a nozzle\'s box takes in its mount foundation, which is not part of its body',()=>{
 const {e}=withFoundation();assert.ok(e.engineMountSupport,'nozzle #54 stands on a foundation');
 const body=bodyBox(e),all=C.partAABB(e);assert.ok(all[3]-body[3]>5,`the foundation runs on past the body: ${body[3]} → ${all[3]}`);
 assert.equal(C.inPart(e,[(body[3]+all[3])/2,(body[1]+body[4])/2,(body[2]+body[5])/2]),false,'a point of the foundation is not inside the nozzle');
});

test('a reactor sunk into a nozzle on a foundation overlaps it (it was missed: the points lay along the foundation)',()=>{
 const {e,ship}=withFoundation(),g0=ship.parts.find(p=>p.id===47);assert.equal(g0.k,'gen','#47 is a reactor (a capsule along dir when given a length)');
 // A reactor of 8 m reaching 4 m into the nozzle's 3.6 m body from the front, its centre over the foundation.
 const g={...g0,c:[18,4.5,-4.4],d:8};const v=overlapM3(e,g);assert.ok(v>3,`the bodies overlap: ${v.toFixed(2)} m³`);
 assert.equal(C.overlapParts(e,g),true);assert.equal(C.overlapParts(g,e),true,'either way round');
 // A long reactor along the nozzle's axis, over the whole foundation.
 const long={...g0,c:[22,4.5,-4.4],d:8,length:16,dir:[1,0,0]};assert.ok(overlapM3(e,long)>3);assert.equal(C.overlapParts(e,long),true);
 // Clear of the nozzle, over the foundation only: no overlap (the foundation is not the nozzle's body).
 const clear={...g0,c:[19.5,4.5,-4.4],d:3};assert.equal(overlapM3(e,clear),0);assert.equal(C.overlapParts(e,clear),false,'over the foundation alone');
 const away={...g0,c:[30,4.5,-4.4],d:4};assert.equal(C.overlapParts(e,away),false);
});

test('the whole ship: the nozzle and the reactor are reported, and the reactor gives no power',()=>{
 // The GR-75 with its main reactor moved into nozzle #54 (the two engine cores out of the way, so only this pair can overlap).
 const ship=gr75();ship.parts=ship.parts.filter(p=>p.id!==73&&p.id!==74);const g=ship.parts.find(p=>p.id===47);g.c=[18,4.5,-4.4];g.d=8;
 const S=C.computeStats(ship),e=ship.parts.find(p=>p.id===54);assert.ok(e.engineMountSupport,'the nozzle keeps its foundation');
 assert.equal(S.info[54].overlap,true,'the nozzle');assert.equal(S.info[47].overlap,true,'the reactor');assert.equal(S.overlap,2);
 assert.equal(S.Vgen,0,'an overlapping reactor gives no power');
 assert.ok(S.warnings.some(w=>w.text==='重なり合っている区画があります（2 区画）。'),'the overlap warning');
 assert.ok(S.warnings.some(w=>/^反応炉 #47 は配置が無効/.test(w.text)),'the reactor warning');
 // The same reactor moved clear of the nozzle (and of everything else): no warning.
 const ok=gr75();ok.parts=ok.parts.filter(p=>p.id!==73&&p.id!==74);const S0=C.computeStats(ok);assert.equal(S0.overlap,0);assert.ok(S0.Vgen>0);
});

test('the points are laid in the overlap of the bodies\' boxes',()=>{
 const core=fs.readFileSync(path.join(root,'js/core.js'),'utf8'),fn=core.slice(core.indexOf('function overlapParts(a,b){'),core.indexOf('function conflicts(ship,pt'));
 assert.match(fn,/const A=partBodyAABB\(a\),B=partBodyAABB\(b\);if\(!boxesOverlap\(A,B,\.1\)\)return false;/);assert.doesNotMatch(fn,/const A=partAABB\(a\)/);
});
