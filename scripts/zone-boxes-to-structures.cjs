#!/usr/bin/env node
'use strict';
// 2026-12-30 (user「区画を箱ではなく構造物に指定で作らせて」「移して、入口も案内に替える」; docs/zone-by-structure-2026-12-30.md)
// Turns the zone boxes (zoneHangar, zoneStorage, zoneCharge) of a saved design into structures of the ship's own section, set inside it, whose 構造物の区画 (zoneFill) is the same kind of zone. Each keeps the
// box's id (so its contents and its groups stay), its name and its room: the length and the breadth are solved for the volume the game measured for the box. It ends clear of the skin, so nothing is seen of it
// from outside, and takes no more of the machinery and rooms beside it than the box did. No body of the ship is touched.
//   node scripts/zone-boxes-to-structures.cjs <key>...    the example's source file (assets/source/examples/) is taken in again without its boxes; then run build-user-examples.cjs and refresh-examples.cjs --keys
//   node scripts/zone-boxes-to-structures.cjs --file <in.json[.gz]> <out.json>
const LEAST=.6;// the shortest a hold may become, as a share of the box's length, before it is kept narrower than the hull
// The design as the game has it: its boxes stand on whole decks.
function load(C,d){const s=C.deserialize(JSON.parse(JSON.stringify(d)));C.syncCompartments(s);C.snapDeckParts(s);return s;}
// strict: also clear of the mounts, and of the machinery between one height of the section and the next (convert: where the plain hold would take in something new).
function holds(C,d,{want={},only=null,strict=false}={}){
 d=JSON.parse(JSON.stringify(d));const s=load(C,d),box=s.parts.filter(p=>C.zoneBoxKind(p)&&(!only||only.includes(p.id))),log=[];
 const S=s.parts.filter(p=>C.isStructuralPart(p)&&!p.surfaceUnplaced&&!p.exterior&&!p.plate),bb=new Map(S.map(p=>[p,C.partAABB(p)]));
 for(const p of box){
  const [L,H,W]=[p.room[0],p.room[2],p.room[1]],c=p.c.slice(),near=S.filter(h=>{const b=bb.get(h);let n=0;if(b[0]>c[0]+L/2||b[3]<c[0]-L/2||b[1]>c[1]+H/2||b[4]<c[1]-H/2||b[2]>c[2]+W/2||b[5]<c[2]-W/2)return false;for(let i=0;i<8;i++)for(let j=0;j<8;j++)for(let k=0;k<8;k++)if(C.inStruct(h,[c[0]+((i+.5)/8-.5)*L,c[1]+((j+.5)/8-.5)*H,c[2]+((k+.5)/8-.5)*W]))n++;return n>=26;})/* the bodies that hold at least a twentieth of the box */;
  const hx=[L/2,H/2,W/2],keep=s.parts.filter(o=>o!==p&&!C.isStructuralPart(o)&&!C.zoneBoxKind(o)&&!o.surfaceUnplaced).map(o=>C.partAABB(o)).filter(b=>b&&b.every(Number.isFinite)).filter(b=>b[0]<=c[0]+L*2&&b[3]>=c[0]-L*2&&b[1]<c[1]+H/2&&b[4]>c[1]-H/2)/* machinery and rooms: the hold takes no more of them than the box did (inside) */.map(b=>[b[0]-L*.1,b[1]-.02*H,b[2]-.02*W,b[3]+L*.1,b[4]+.02*H,b[5]+.02*W]);
  if(strict){const e=Math.max(.15,.2*Math.min(L,H,W));for(const f of s.fits){const v=f.p;if(Array.isArray(v)&&v.every(Number.isFinite)){const u=(f.n||[0,0,0]).map(t=>t*Math.max(L,H,W))/* and the way it looks out */;keep.push([0,1,2].map(i=>v[i]-e-(i?0:L*.1)+Math.min(0,u[i])).concat([0,1,2].map(i=>v[i]+e+(i?0:L*.1)+Math.max(0,u[i]))));}}}
  const inside=q=>!keep.some(b=>q[0]>b[0]&&q[0]<b[3]&&q[1]>b[1]&&q[1]<b[4]&&q[2]>b[2]&&q[2]<b[5]&&!(Math.abs(q[0]-c[0])<=hx[0]&&Math.abs(q[1]-c[1])<=hx[1]&&Math.abs(q[2]-c[2])<=hx[2]))&&hull(q),hull=q=>near.some(h=>{const b=bb.get(h);return q.every((v,i)=>v>=b[i]&&v<=b[i+3])&&C.inStruct(h,q);}),big=Math.max(L,H,W);
  // how far from q along ±axis the ship goes on, up to `most`
  const run=(q,a,dir,most)=>{if(!inside(q))return 0;const n=48,at=t=>{const v=q.slice();v[a]+=dir*t;return inside(v);};let lo=0,hi=null;for(let i=1;i<=n;i++){const t=most*(i/n)**1.5;if(at(t))lo=t;else{hi=t;break;}}if(hi==null)return most;for(let i=0;i<12;i++){const m=(lo+hi)/2;if(at(m))lo=m;else hi=m;}return lo;};
  const NX=6,NY=6,gap=t=>Math.max(.04,Math.min(.5,t*.03));/* kept clear of the skin */
  // a point of the ship in the box's section at x, to measure from
  const seed=x=>{for(const f of [0,.25,-.25,.45,-.45])for(const g of [0,.25,-.25,.45,-.45]){const q=[x,c[1]+f*H,c[2]+g*W];if(inside(q))return q;}return null;};
  const shape=(len,wide/* 1: to the skin; else the half width allowed */)=>{const rings=[];for(let i=0;i<=NX;i++){const x=c[0]-len/2+len*i/NX,q=seed(x);if(!q){rings.push(null);continue;}
    let y0=q[1]-run(q,1,-1,q[1]-(c[1]-H/2)),y1=q[1]+run(q,1,1,c[1]+H/2-q[1]);if(y0>c[1]-H/2+1e-6)y0+=gap(H);if(y1<c[1]+H/2-1e-6)y1-=gap(H);if(!(y1-y0>.05*H)){rings.push(null);continue;}
    const row=[];/* how far the machinery lets the hold go to one side at the heights between the rows beside row j */const clear=(j,sg,most)=>{let t=most;for(let n=-8;n<=8;n++){const y=y0+(y1-y0)*Math.min(1,Math.max(0,(j+n/8)/NY));for(const b of keep)if(x>b[0]&&x<b[3]&&y>b[1]&&y<b[4]){const e=sg>0?b[2]-q[2]:q[2]-b[5];if(e>=0&&e<t)t=e;}}return t;};for(let j=0;j<=NY;j++){const y=y0+(y1-y0)*(.001+.998*j/NY),v=[x,y,q[2]],lim=(sg)=>Math.max(0,(c[2]+sg*wide-q[2])*sg);let a=run(v,2,-1,lim(-1)),b=run(v,2,1,lim(1));if(a<lim(-1)-1e-6)a-=gap(W);if(b<lim(1)-1e-6)b-=gap(W);if(strict){a=clear(j,-1,a);b=clear(j,1,b);}row.push([x,y,q[2]-Math.max(.01*W,a),q[2]+Math.max(.01*W,b)]);}rings.push(row);}
   // the longest unbroken stretch about the box's middle
   let i0=NX>>1;if(!rings[i0]){const k=rings.map((r,i)=>r?i:-1).filter(i=>i>=0).sort((a,b)=>Math.abs(a-i0)-Math.abs(b-i0))[0];if(k==null)return null;i0=k;}let i1=i0;while(i0>0&&rings[i0-1])i0--;while(i1<NX&&rings[i1+1])i1++;if(i1-i0<1)return null;return rings.slice(i0,i1+1);};
  const area=r=>{let v=0;for(let j=0;j<NY;j++)v+=(r[j][3]-r[j][2]+r[j+1][3]-r[j+1][2])/2*(r[j+1][1]-r[j][1]);return v;},vol=R=>{let v=0;for(let i=0;R&&i+1<R.length;i++)v+=(area(R[i])+area(R[i+1]))/2*(R[i+1][0][0]-R[i][0][0]);return v;};
  // the box's own room within the ship
  let n=0,m=0;const N=14;for(let i=0;i<N;i++)for(let j=0;j<N;j++)for(let k=0;k<N;k++){n++;if(inside([c[0]+((i+.5)/N-.5)*L,c[1]+((j+.5)/N-.5)*H,c[2]+((k+.5)/N-.5)*W]))m++;}
  const goal=L*H*W*m/n*(want[p.id]??1),solve=(f,lo,hi)=>{for(let i=0;i<22;i++){const t=(lo+hi)/2;if(vol(f(t))<goal)lo=t;else hi=t;}return (lo+hi)/2;},far=Math.min(W*1.25/* at most two and a half times as wide as the box */,Math.max(...[...bb.values()].map(b=>Math.max(Math.abs(b[2]-c[2]),Math.abs(b[5]-c[2]))))+1);
  let len,wide=far;if(vol(shape(L*LEAST,far))<goal){len=solve(t=>shape(t,far),L*LEAST,L*3);}else{len=L*LEAST;wide=solve(t=>shape(len,t),W/4,far);}
  const R=shape(len,wide);if(!R){log.push({id:p.id,fail:'no section'});continue;}
  const V=[],F=[],K=R.length,P=2*(NY+1),id=(i,j,side)=>i*P+(side?P-1-j:j);R.forEach(r=>{for(let j=0;j<=NY;j++)V.push([r[j][0],r[j][1],r[j][3]]);for(let j=NY;j>=0;j--)V.push([r[j][0],r[j][1],r[j][2]]);});
  for(let i=0;i+1<K;i++)for(let j=0;j<P;j++){const k=(j+1)%P;F.push([i*P+j,(i+1)*P+j,(i+1)*P+k,i*P+k]);}for(const [i,back] of [[0,false],[K-1,true]])for(let j=0;j<NY;j++){const f=[id(i,j,0),id(i,j+1,0),id(i,j+1,1),id(i,j,1)];F.push(back?f.reverse():f);}
  let vs=0;for(const f of F)for(let t=1;t+1<f.length;t++){const [a,b,e]=[V[f[0]],V[f[t]],V[f[t+1]]];vs+=(a[0]*(b[1]*e[2]-b[2]*e[1])-a[1]*(b[0]*e[2]-b[2]*e[0])+a[2]*(b[0]*e[1]-b[1]*e[0]))/6;}if(vs<0)F.forEach(f=>f.reverse());
  const lo=[0,1,2].map(a=>Math.min(...V.map(v=>v[a]))),hi=[0,1,2].map(a=>Math.max(...V.map(v=>v[a]))),cc=lo.map((v,a)=>+((v+hi[a])/2).toFixed(6)),ss=lo.map((v,a)=>+(hi[a]-v).toFixed(6)),mesh={v:V.map(v=>v.map((x,a)=>+((x-cc[a])/ss[a]).toFixed(10))),f:F};
  const i=d.parts.findIndex(q=>q.id===p.id),old=d.parts[i],kind=C.zoneBoxKind(p);d.parts.splice(i,1);
  d.parts.push({id:p.id,k:'struct',c:cc,s:[ss[0],ss[2],ss[1]],taper:0,form:'mesh',yaw:0,offsetX:0,offsetZ:0,crewProfile:'automated',label:old.label&&old.label!==C.COMP?.[p.k]?.name?old.label:({storage:'貯蔵庫',hangar:'格納庫',charge:'充電室'})[kind],skin:'plain',mesh,zoneFill:kind});
  log.push({id:p.id,kind,label:old.label,box:[L,W,H].map(v=>+v.toFixed(1)).join('x'),now:[ss[0],ss[2],ss[1]].map(v=>+v.toFixed(1)).join('x'),full:wide===far,goal:+goal.toPrecision(4),vol:+Math.abs(vs).toPrecision(4)});
 }
 delete d.structuralMaterial;/* the record of the bodies' overlaps goes by their shapes: it is made anew */return {d,log};
}
// The same, with each hold's room matched to what the game measured for its box.
// strict where the plain hold would take the place of something that worked: a part of the ship's machinery, or a mount that loses its footing.
// air: the craft and vehicles its rooms take (a hold too narrow for two rows abreast takes fewer of them, however large it is).
function trouble(C,s){C.remount(s,{keepFitPose:true});C.syncCompartments(s);/* as the game opens a design */const S=C.computeStats(s),A=S.plannedAviation||{};return {air:(A.embarkedCount||0)+(A.deployableCount||0)+(A.vehicles||[]).reduce((n,v)=>n+(v.embarked||0)+(v.deployable||0),0),held:(S.warnings||[]).filter(w=>w.code==='zone-held').reduce((n,w)=>n+(+/(\d+) 個/.exec(w.text)?.[1]||1),0),loose:s.fits.filter(f=>f.float).length};}
// How many points of the holds' faces lie more than .3 m outside the ship without them: between two of its sections a hold is straight, where the hull may curve in.
function outside(C,d,ids){
 const t=C.deserialize(JSON.parse(JSON.stringify({...d,parts:d.parts.filter(p=>!ids.includes(p.id))}))),s=C.deserialize(JSON.parse(JSON.stringify(d)));let n=0;
 for(const p of s.parts){if(!ids.includes(p.id))continue;const T=C.structTriangles(p);for(let i=0;i+8<T.length;i+=9)for(const [u,v] of [[0,0],[.5,0],[0,.5],[.5,.5],[1/3,1/3]]){const q=[0,1,2].map(a=>T[i+a]+(T[i+3+a]-T[i+a])*u+(T[i+6+a]-T[i+a])*v),l=Math.hypot(...q.map((x,a)=>p.c[a]-x)),in_=q.map((x,a)=>x+(p.c[a]-x)*Math.min(1,.3/Math.max(1e-9,l)));if(!C.insideOriginalEnvelope(t,in_))n++;}}
 return n;
}
function convert(C,design){
 const copy=()=>JSON.parse(JSON.stringify(design)),was=new Map(C.zoneMeasure(load(C,design)).rows.map(r=>[r.id,r.volume])),before=trouble(C,load(C,design));let r=null;
 // plain bodies of the boxes' own measures, if they hold the same to within `off`
 const same=most=>{const d=copy(),src=load(C,design),log=[];for(const p of src.parts.filter(p=>C.zoneBoxKind(p))){const o=d.parts.splice(d.parts.findIndex(q=>q.id===p.id),1)[0];d.parts.push({id:p.id,k:'struct',form:'box',c:p.c.slice(),s:[p.room[0],p.room[1],p.room[2]],taper:0,yaw:p.yaw||0,offsetX:0,offsetZ:0,crewProfile:'automated',label:o.label||'貯蔵庫',skin:'plain',zoneFill:C.zoneBoxKind(p)});log.push({id:p.id,kind:C.zoneBoxKind(p),label:o.label,box:p.room.join('x'),now:'the same',room:[was.get(C.ZONE_STRUCT_BASE+p.id)]});}
  delete d.structuralMaterial;const now=new Map(C.zoneMeasure(load(C,d)).rows.map(q=>[q.id,q.volume]));let off=0;for(const l of log){l.room[1]=now.get(C.ZONE_STRUCT_BASE+l.id)||0;off+=Math.abs(l.room[1]/l.room[0]-1);}return off<most*log.length?{d,log}:null;};
 for(const strict of [false,true]){const want={};let best=null;/* the room is counted in cells: the nearest of the tries is kept */
  for(let n=0;n<7;n++){r=holds(C,copy(),{want,strict});if(r.log.some(l=>l.fail))throw Error('no room of the ship found for box '+r.log.filter(l=>l.fail).map(l=>l.id));const now=new Map(C.zoneMeasure(load(C,r.d)).rows.map(q=>[q.id,q.volume]));let ok=true,off=0;
   for(const l of r.log){const a=was.get(C.ZONE_STRUCT_BASE+l.id),b=now.get(C.ZONE_STRUCT_BASE+l.id);l.room=[a,b];if(a>0&&b>0)off+=Math.abs(b/a-1);if(a>0&&b>0&&Math.abs(b/a-1)>.004){want[l.id]=(want[l.id]??1)*a/b;ok=false;}}if(!best||off<best.off-1e-9)best={off,r};else if(n>=3)break;if(ok)break;}r=best.r;
  // a box well inside a body, whose hull-shaped hold the cells cannot bring within 4 % of its room: a plain body of the box's own measures, which holds just as much
  if(r.log.length&&best.off>.04*r.log.length)r=same(.01)||r;
  if(r.log.length&&outside(C,r.d,r.log.map(l=>l.id)))r=same(.01)||r;
  if(!r.log.length)break;const t=trouble(C,load(C,r.d));if(t.held<=before.held&&t.loose<=before.loose&&t.air>=before.air)break;if(strict){if(t.air<before.air){const o=same(.01),u=o&&trouble(C,load(C,o.d));if(u&&u.air>=before.air&&u.held<=before.held&&u.loose<=before.loose)return o;}console.error('left: '+JSON.stringify({before,after:t}));}}
 return r;
}
module.exports={holds,convert};
if(require.main===module){
 const fs=require('node:fs'),path=require('node:path'),zlib=require('node:zlib'),{execFileSync}=require('node:child_process'),root=path.resolve(__dirname,'..'),{C}=require('./update-ship-examples.cjs').loadRuntime(root),args=process.argv.slice(2);
 const read=f=>{const b=fs.readFileSync(f);return JSON.parse(b[0]===31&&b[1]===139?zlib.gunzipSync(b):b);},say=(k,r)=>console.log(k+': '+(r.log.map(l=>`#${l.id} ${l.kind} ${l.box} -> ${l.now} m, ${l.room.map(v=>v==null?'-':+v.toPrecision(5)).join(' -> ')} m3`).join('; ')||'no zone box'));
 if(args[0]==='--file'){const r=convert(C,read(args[1]));fs.writeFileSync(args[2],JSON.stringify(r.d));say(args[1],r);}
 else for(const key of args){const r=convert(C,read(path.join(root,'assets/source/examples',key+'.json.gz')));say(key,r);if(!r.log.length)continue;const f=path.join(require('node:os').tmpdir(),'ks-'+key+'-'+process.pid+'.json');fs.writeFileSync(f,JSON.stringify(r.d));try{execFileSync(process.execPath,[path.join(__dirname,'build-user-examples.cjs'),'--add',key,f],{stdio:'inherit'});}finally{fs.unlinkSync(f);}}
}
