'use strict';
// 2026-12-29 (user「ルクレハルクの内装が外に出てるから修正して また他にも同様の艦がないか確認」; docs/interior-inside-2026-12-29.md): no hangar, storage or charging box, no reactor and no shield generator of a bundled design
// comes out through its hull, and the inspection tells of a box that does by the ship's own bodies, not by the coarse measuring grid.
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),zlib=require('node:zlib');
const root=path.resolve(process.env.KS_TEST_ROOT||path.join(__dirname,'..')),{C}=require('../scripts/update-ship-examples.cjs').loadRuntime(root),dir=path.join(root,'data/examples');
const read=key=>JSON.parse(zlib.gunzipSync(fs.readFileSync(path.join(dir,key,'design.json.gz')))),plain=v=>JSON.parse(JSON.stringify(v));
const LIMIT=.3/* ★ m: what a curved skin and a flat box may differ by before it is seen */;
// What stands out on purpose, or is left as the user's design has it: [design, part]: how far it may (m).
const KNOWN={'u_wing 114':.5/* the deflector's dome */,'proclamator 283':1.6/* the main reactor's end touches the belly's slope; told the user 2026-12-29 */};

// Points spread over a triangle mesh, about n of them, each a hair inside the body.
function spread(T,c,n){
 const tri=[];let A=0;for(let i=0;i+8<T.length;i+=9){const a=[T[i],T[i+1],T[i+2]],u=[T[i+3]-a[0],T[i+4]-a[1],T[i+5]-a[2]],v=[T[i+6]-a[0],T[i+7]-a[1],T[i+8]-a[2]],s=Math.hypot(u[1]*v[2]-u[2]*v[1],u[2]*v[0]-u[0]*v[2],u[0]*v[1]-u[1]*v[0])/2;if(s>0){tri.push([a,u,v,s]);A+=s;}}
 const out=[];for(const [a,u,v,s] of tri){const m=Math.max(1,Math.round(n*s/A));for(let j=0;j<m;j++){let r=(j+.5)*.61803398875%1,q=(j+.5)*.7548776662%1;if(r+q>1){r=1-r;q=1-q;}out.push([0,1,2].map(i=>{const w=a[i]+u[i]*r+v[i]*q;return w+(c[i]-w)*1e-4;}));}}
 return out;
}
function ball(c,r,n){return Array.from({length:n},(_,i)=>{const y=1-2*(i+.5)/n,a=i*2.399963,s=Math.sqrt(1-y*y);return [c[0]+r*s*Math.cos(a),c[1]+r*y,c[2]+r*s*Math.sin(a)];});}
// How far q is from the nearest face of the ship's bodies.
function distance(skins,q){
 let best=Infinity;for(const {T,b} of skins){let d=0;for(let a=0;a<3;a++){const e=Math.max(b[a]-q[a],0,q[a]-b[a+3]);d+=e*e;}if(d>=best)continue;
  for(let i=0;i+8<T.length;i+=9){const A=[T[i],T[i+1],T[i+2]],B=[T[i+3],T[i+4],T[i+5]],D=[T[i+6],T[i+7],T[i+8]],ab=C.sub(B,A),ac=C.sub(D,A),ap=C.sub(q,A),d1=C.dot(ab,ap),d2=C.dot(ac,ap),bb=C.dot(ab,ab),cc=C.dot(ac,ac),bc=C.dot(ab,ac),d3=d1-bb,d4=d2-bc,d5=d1-bc,d6=d2-cc,vc=d1*d4-d3*d2,vb=d5*d2-d1*d6,va=d3*d6-d5*d4;let s,t;
   if(d1<=0&&d2<=0)s=t=0;else if(d3>=0&&d4<=d3){s=1;t=0;}else if(vc<=0&&d1>=0&&d3<=0){s=d1/(d1-d3);t=0;}else if(d6>=0&&d5<=d6){s=0;t=1;}else if(vb<=0&&d2>=0&&d6<=0){s=0;t=d2/(d2-d6);}else if(va<=0&&d4>=d3&&d5>=d6){t=(d4-d3)/((d4-d3)+(d5-d6));s=1-t;}else{const n=va+vb+vc;s=vb/n;t=vc/n;}
   let e=0;for(let a=0;a<3;a++)e+=(ap[a]-ab[a]*s-ac[a]*t)**2;if(e<best)best=e;}}
 return Math.sqrt(best);
}
// The parts of a ship that come out of it, with how far.
function standsOut(s,parts){
 const outer=s.parts.filter(p=>p.exterior&&C.isShapePart(p)),inside=q=>C.insideOriginalEnvelope(s,q)||outer.some(p=>C.inStruct(p,q));let skins=null;const found=[];
 for(const p of parts){const pts=p.k==='struct'?spread(C.structTriangles(p),p.c,400):Array.isArray(p.room)?spread(C.structTriangles(C.roomShape(p)),p.c,400):C.capsulePart(p)?spread(C.capsuleTriangles(p),p.c,300):ball(p.c,p.d/2*.9999,200),out=pts.filter(q=>!inside(q));if(!out.length)continue;
  if(!skins){skins=[];const add=T=>{if(!T?.length)return;const b=[Infinity,Infinity,Infinity,-Infinity,-Infinity,-Infinity];for(let i=0;i<T.length;i++){const a=i%3;if(T[i]<b[a])b[a]=T[i];if(T[i]>b[a+3])b[a+3]=T[i];}skins.push({T,b});};for(const q of s.parts)if(C.isShapePart(q)&&!q.exterior)add(C.structTriangles(q));if(!s.hull.assembly)add(C.hullGeo(s).tris);}
  found.push({id:p.id,label:p.label||p.k,far:Math.max(...out.map(q=>distance(skins,q)))});}
 return found;
}
// 2026-12-30 (docs/zone-by-structure-2026-12-30.md) the bundled designs have no boxes: the structures made of them, by the boxes' ids, are measured against the ship without them.
const MOVED=require('../scripts/zone-boxes-2026-12-30.json');
const boxes=s=>s.parts.filter(p=>C.zoneBoxKind(p)&&!p.surfaceUnplaced&&Array.isArray(p.room)),plant=s=>s.parts.filter(p=>(p.k==='gen'||p.k==='shield')&&!p.surfacePatch&&!p.surfaceUnplaced);

test('a box in a narrow part of a large ship is judged by the ship itself, and one that stands out is told',()=>{
 const make=z=>{const s=C.newShip({L:1200,W:600,H:200,plan:'rect',sec:'rect'},'Narrow arm');s.zoning='decks';s.hull.assembly=true;s.parts=[{id:1,k:'struct',form:'box',c:[0,100,0],s:[1200,600,200]},{id:2,k:'struct',form:'box',c:[900,100,0],s:[600,14,14]},{id:3,k:'zoneStorage',d:1,corner:0,autoFit:false,c:[900,100,z],room:[300,12,12]}];s.fits=[];s.nextId=9;return C.deserialize(plain(C.serialize(s)));};
 const told=s=>C.computeStats(s).warnings.find(w=>w.code==='zone-box-outside'),box=s=>s.parts.find(p=>p.id===3);
 const a=make(0);assert.deepEqual(standsOut(a,boxes(a)),[]);assert.ok(C.boxOutsideShare(a,box(a))>.1,'the grid misses the arm');assert.equal(C.boxOutsideBodies(a,box(a)),0);assert.equal(told(a),undefined);
 const b=make(7);assert.ok(Math.abs(C.boxOutsideBodies(b,box(b))-.5)<.1);assert.deepEqual(plain(told(b).targets),[{list:'parts',id:3}]);const [o]=standsOut(b,boxes(b));assert.ok(Math.abs(o.far-6)<.1,String(o?.far));
});

// Every bundled design is read once for both tests below: reading them is most of the time.
let seen=null;
function bundled(){
 if(seen)return seen;seen={boxes:0,holds:0,plant:0,box:[],machine:[]};
 for(const key of fs.readdirSync(dir)){if(!fs.existsSync(path.join(dir,key,'design.json.gz')))continue;const d=read(key),s=C.deserialize(plain(d)),ids=MOVED[key]||[],kept=s.parts.filter(p=>ids.includes(p.id)),rooms=boxes(s),machines=plant(s),line=o=>`${key} ${o.id} ${o.label} ${o.far.toFixed(2)} m`;seen.boxes+=rooms.length;seen.plant+=machines.length;
  for(const o of standsOut(s,rooms))if(o.far>LIMIT)seen.box.push(line(o));
  seen.holds+=kept.length;if(kept.length){const t=C.deserialize({...d,parts:d.parts.filter(p=>!ids.includes(p.id))});for(const o of standsOut(t,kept))if(o.far>LIMIT)seen.box.push(line(o));}
  for(const p of rooms){const v=C.boxOutsideBodies(s,p);if(v>.05)seen.box.push(`${key} ${p.id} ${(v*100).toFixed(0)} %`);}
  for(const o of standsOut(s,machines))if(o.far>(KNOWN[key+' '+o.id]??LIMIT))seen.machine.push(line(o));}
 return seen;
}
test('no hangar, storage or charging room set in the hull of a bundled design comes out of it',()=>{const {boxes:n,holds,box}=bundled();assert.equal(n,0,'boxes: 70 and more before 2026-12-30');assert.equal(holds,Object.values(MOVED).flat().length);assert.deepEqual(box,[]);});
test('no reactor and no shield generator of a bundled design comes out of its hull',()=>{const {plant:n,machine}=bundled();assert.ok(n>=200,String(n));assert.deepEqual(machine,[]);});

test('the Lucrehulk keeps its hangar room, all of it in reach of a hatch',()=>{
 const s=C.deserialize(read('lucrehulk')),rows=C.zoneMeasure(s).rows,sum=k=>rows.filter(r=>r.kind===k).reduce((n,r)=>n+r.volume,0);
 assert.ok(Math.abs(sum('hangar')/660.25e6-1)<.01,String(sum('hangar')));assert.ok(Math.abs(sum('storage')/50.22e6-1)<.01,String(sum('storage')));
 const row=JSON.parse(zlib.gunzipSync(fs.readFileSync(path.join(dir,'lucrehulk/prepared.json.gz')))).displayStats;assert.equal(row.aviation.connectedCapacity,row.aviation.capacity);assert.ok(!row.warnings.some(w=>w.code==='zone-box-outside'));
});
