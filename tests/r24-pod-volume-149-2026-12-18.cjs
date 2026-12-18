// 2026-12-18 #149 (user「ポッドを別部品に」; found in the #148 reviews): a Mon Cal pod is made of overlapping pieces, and its volume
// was the sum of their signed volumes, 4-8 % over the room the pod fills. It is now the union of its pieces, measured by the
// converter (scripts/build-r24-turrets.py, before hidden faces are culled) and stored on the asset as unionVolume.
// Reference values: the union of the source pieces in KUAT_73_R24.json (union_volume at 256 lines, the converter's own measure),
// cross-checked by a Monte Carlo of 40,000 points (55A 7,748 ± 41, 55C 5,494 ± 30, 56F 671 ± 3.5 m³).
const path=require('node:path'),assert=require('node:assert/strict'),{test}=require('node:test');
const root=path.resolve(process.env.KS_TEST_ROOT||path.join(__dirname,'..'));
const {C}=require(path.join(root,'scripts/update-ship-examples.cjs')).loadRuntime(root);
const UNION={'55A':7701.01,'55B':13582.21,'55C':5503.16,'55D':25322.01,'55E':120259.18,'55F':823.54,'56A':5998.27,'56B':10524.96,'56C':4252.25,'56D':19588.07,'56E':117576.44,'56F':667.84};
const pod=n=>({id:1,...C.equipmentOptions('monCalPod'+n),c:[0,0,0],yaw:0,pitch:0,roll:0});

test('every Mon Cal pod holds the union of its pieces (within 0.1 % of the source measure), not the sum of their volumes',()=>{
 for(const [n,u] of Object.entries(UNION)){const a=C.REFERENCE_ASSETS['moncal_pod_'+n];assert.ok(a?.unionVolume>0,n+': the asset records its union');
  const p=pod(n),v=C.partVolume(p);assert.ok(Math.abs(v-u)<=u*1e-3,`${n}: ${v} != ${u}`);
  assert.ok(Math.abs(v-a.unionVolume*p.s[0]*p.s[1]*p.s[2])<1e-6*v,n+': the asset\'s union times its three sizes');}
});

test('a resized pod scales its union by its three sizes',()=>{
 const p=pod('55C'),v=C.partVolume(p);p.s=p.s.map((x,i)=>x*[2,1,.5][i]);assert.ok(Math.abs(C.partVolume(p)-v)<1e-6*v,'2 × 1 × 0.5 keeps the volume');
 p.s=p.s.map(x=>x*2);assert.ok(Math.abs(C.partVolume(p)-8*v)<1e-6*8*v,'twice each size is eight times the volume');
});

/* 2026-12-18 #149 (physics reviews): on a ship the pod's room comes from its mesh joined with the other structures and cut by the solid cuts;
   every such volume is scaled by union / mesh. The pod's mesh is open (faces hidden inside its other pieces are culled), so its signed volume moves
   with the point it is taken about: main gave 55A 9,527 m³ beside a cut elsewhere on the ship, and a pod sunk 3 m into a 400 m tall plate kept all
   of its 8,342 m³ (6,267 on a 40 m plate). Every volume of a pod is now taken about the pod's own centre, so the place on the ship does not matter.
   References from the source pieces (the converter's union measure, 512 × 512 lines along the pod's length): 55A above its bottom + 3 m 4,826.7 m³;
   with the 20 m slab from 10 to 30 m behind its centre removed 5,001.9, in front 6,493.1. The mesh share is an approximation: within 6 %. */
const podShip=({H=40,X=0,sink=0,cut=null})=>{const L=200,s=C.newShip({L,W:120,H,assembly:true},'p');s.parts=[];s.fits=[];s.nextId=1;C.placePart(s,'struct',[L/2+X,0,0],[L,120,H],{form:'box'},false);
 const o=C.equipmentOptions('monCalPod55A'),p={id:s.nextId++,...o,c:[L/2+X,H/2+o.s[2]/2-sink,0],yaw:0,pitch:0,roll:0};
 if(cut==='far')s.solidCuts=[C.normalizeSolidCut({id:70,shape:'box',c:[20+X,10,H],s:[10,10,10],structures:true})];
 else if(cut!=null)s.solidCuts=[C.normalizeSolidCut({id:70,shape:'box',c:[p.c[0]+cut,p.c[1],p.c[2]],s:[20,40,40],structures:true})];
 s.parts.push(p);return s;};
const mat=s=>C.computeStats(s).info[s.parts[1].id].materialVolume;
const part=s=>{C.computeStats(s);return C.partVolume(s.parts[1]);};/* the ship's cuts reach the part through computeStats */
const near=(v,ref,tol,msg)=>assert.ok(Math.abs(v-ref)<=ref*tol,`${msg}: ${v.toFixed(1)} against ${ref}`);
test('on a ship: a pod free or beside a cut elsewhere holds its union, wherever it sits',()=>{
 for(const q of [{},{H:400},{X:500},{cut:'far'},{H:400,cut:'far'}]){const s=podShip(q),m=JSON.stringify(q);
  near(part(s),UNION['55A'],1e-3,m+' part');near(mat(s),UNION['55A'],1e-3,m+' material');}
});
test('on a ship: a sunk pod loses its overlap the same on a low, a tall and a moved plate, near the source union above the plate',()=>{
 const ref=mat(podShip({sink:3}));near(ref,4826.7,0.06,'sunk 3 m against the source pieces above the plate');
 for(const q of [{H:400,sink:3},{H:4,sink:3},{X:500,sink:3},{sink:3,cut:'far'},{H:400,sink:3,cut:'far'}])near(mat(podShip(q)),ref,1e-3,JSON.stringify(q));
});
test('on a ship: a solid cut through a pod takes the source union\'s share, wherever the pod sits',()=>{
 for(const [cut,ref] of [[-20,5001.9],[20,6493.1]]){const v=part(podShip({cut}));near(v,ref,0.03,'cut '+cut);
  for(const q of [{cut,H:400},{cut,X:500}]){const s=podShip(q);near(part(s),v,1e-3,JSON.stringify(q)+' part');near(mat(s),v,1e-3,JSON.stringify(q)+' material');}}
});
