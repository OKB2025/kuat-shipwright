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
// 2026-12-08 fixture changed (user「旧作例を使った試験はやめて」): the ship is the Dreadnought-class the user rebuilt, not the old GR-75. Its nozzle #400
// (35.8 m across, at [19.7,118.8,-23.4], body x 15.2-24.2) stands on a mount foundation that runs on to x 53; its reactor is #622. The
// places and sizes below are the old test's, moved to this nozzle (the old ones were nozzle #54, reactor #47, an 8 m reactor).
const NOZ=400,GEN=622,AX=[118.8,-23.4],ball=(g,x,d)=>{const q={...g,c:[x,...AX],d};delete q.length;delete q.dir;return q;};
/* 2026-12-08: the Dreadnought-class the user rebuilt (tests/helpers/user-dreadnought.cjs), in place of the old example (user「旧作例を使った試験はやめて」) */function gr75(){return require('./helpers/user-dreadnought.cjs').ship(C);}
const bodyBox=p=>C.partAABB({...p,engineMountSupport:undefined});
// The true overlap of two bodies, by 30³ points in the overlap of their bodies' boxes.
function overlapM3(a,b){const A=bodyBox(a),B=bodyBox(b),lo=[0,1,2].map(k=>Math.max(A[k],B[k])),hi=[0,1,2].map(k=>Math.min(A[k+3],B[k+3]));let v=1;for(let k=0;k<3;k++)v*=Math.max(0,hi[k]-lo[k]);if(!(v>0))return 0;
 let n=0;const N=30;for(let i=0;i<N;i++)for(let j=0;j<N;j++)for(let k=0;k<N;k++){const q=[i,j,k].map((t,x)=>lo[x]+(hi[x]-lo[x])*(t+.5)/N);if(C.inPart(a,q)&&C.inPart(b,q))n++;}return n/N**3*v;}
let built=null;
function withFoundation(){if(built)return built;const ship=gr75();C.computeStats(ship);const e=ship.parts.find(p=>p.id===NOZ);built={ship,e};return built;}

test('a nozzle\'s box takes in its mount foundation, which is not part of its body',()=>{
 const {e}=withFoundation();assert.ok(e.engineMountSupport,'nozzle #400 stands on a foundation');
 const body=bodyBox(e),all=C.partAABB(e);assert.ok(all[3]-body[3]>5,`the foundation runs on past the body: ${body[3]} → ${all[3]}`);
 assert.equal(C.inPart(e,[(body[3]+all[3])/2,(body[1]+body[4])/2,(body[2]+body[5])/2]),false,'a point of the foundation is not inside the nozzle');
});

test('a reactor sunk into a nozzle on a foundation overlaps it (it was missed: the points lay along the foundation)',()=>{
 const {e,ship}=withFoundation(),g0=ship.parts.find(p=>p.id===GEN);assert.equal(g0.k,'gen','#622 is a reactor (a capsule along dir when given a length)');
 // A reactor of 20 m reaching 6 m into the nozzle's 9 m body from the front, its centre over the foundation.
 const g=ball(g0,28,20);const v=overlapM3(e,g);assert.ok(v>3,`the bodies overlap: ${v.toFixed(2)} m³`);
 assert.equal(C.overlapParts(e,g),true);assert.equal(C.overlapParts(g,e),true,'either way round');
 // A long reactor along the nozzle's axis, over the whole foundation.
 const long={...ball(g0,40,20),length:50,dir:[1,0,0]};assert.ok(overlapM3(e,long)>3);assert.equal(C.overlapParts(e,long),true);
 // Clear of the nozzle, over the foundation only: no overlap (the foundation is not the nozzle's body).
 const clear=ball(g0,35,6);assert.equal(overlapM3(e,clear),0);assert.equal(C.overlapParts(e,clear),false,'over the foundation alone');
 const away=ball(g0,80,8);assert.equal(C.overlapParts(e,away),false);
});

test('the whole ship: the nozzle and the reactor are reported, and the reactor gives no power',()=>{
 // The ship with its reactor made a 20 m ball and moved into nozzle #400.
 const ship=gr75();{const i=ship.parts.findIndex(p=>p.id===GEN);ship.parts[i]=ball(ship.parts[i],28,20);}
 const S=C.computeStats(ship),e=ship.parts.find(p=>p.id===NOZ);assert.ok(e.engineMountSupport,'the nozzle keeps its foundation');
 assert.equal(S.info[NOZ].overlap,true,'the nozzle');assert.equal(S.info[GEN].overlap,true,'the reactor');
 /* 2026-12-17 R24 turret swap (user「固定台座は円形以外は含めない。円形部分は艦内に入り込む区画扱い」): old the ship as built had no overlap, so this was 2; the R24 point-defence round base now sinks 2.58 m into the hull as a turret room, and the user's back-to-back PD pairs on a 2.1 m plate (#246/#247 … #335/#336, 8 pairs) meet inside it, and the rooms of #258/#338 reach the ventral deck #601: 19 compartments of the ship as built. Asked, the user kept the design and changed only the tests (「今回は試験だけ直す」; 「ドレッドノート級の修正はこっちで行う」) */
 const built0=C.computeStats(gr75()).overlap;/* 2026-12-18 #148 (user「点防御の02は支柱を含んで」): was 19 (the 02 round base sank 2.58 m into the hull as a turret room and the back-to-back pairs met inside it); the 02 post now stands on the mount plane with no hull room (embedded 12.73 m³ → 0), so the ship as built has no overlap again, as before the R24 swap */assert.equal(built0,0);assert.equal(S.overlap,2+built0);
 assert.equal(S.Vgen,0,'an overlapping reactor gives no power');
 assert.ok(S.warnings.some(w=>w.text===`重なり合っている区画があります（${2+built0} 区画）。`),'the overlap warning');
 assert.ok(S.warnings.some(w=>/^反応炉 #622 は配置が無効/.test(w.text)),'the reactor warning');
 // The same reactor moved clear of the nozzle (and of everything else): no warning.
 // The ship as the user built it: no overlap.
 const ok=gr75();const S0=C.computeStats(ok);assert.equal(S0.overlap,built0/* (R24: the PD round-base rooms above; was 0) */);assert.ok(S0.Vgen>0);
});

test('the points are laid in the overlap of the bodies\' boxes',()=>{
 const core=fs.readFileSync(path.join(root,'js/core.js'),'utf8'),fn=core.slice(core.indexOf('function overlapParts(a,b){'),core.indexOf('function conflicts(ship,pt'));
 assert.match(fn,/const A=partBodyAABB\(a\),B=partBodyAABB\(b\);if\(!boxesOverlap\(A,B,\.1\)\)return false;/);assert.doesNotMatch(fn,/const A=partAABB\(a\)/);
});
