#!/usr/bin/env node
'use strict';
// 2026-12-30 (user「区画を箱ではなく構造物に指定で作らせて」「ルクレハルクの運用甲板もハッチに並行になるように作り直して」; docs/zone-by-structure-2026-12-30.md) The Lucrehulk's ring, in three steps on its saved design:
//   zones: its hangar and storage boxes become structures of the ring itself. Sections 4 and 5 (each a body of revolution, 5 degrees a step) are parted at a radius: the inner band is the hangar, the next one
//          of section 4 the store, the rest keeps the section's id, name and everything on it. The boxes' ids go to the new structures, so what the stores hold (zoneContents) and the groups stay.
//   decks: the twelve decks along the inner wall are turned square to their hatches. Each stands in a frame of its own (a structure of the hull form turned with it, as the Golan's, the Acclamator's and the
//          Proclamator's side decks have it), which carries the hatch: the opening, the deck and the hangar behind lie on one line at right angles to the wall.
//   carve: the room of each frame is taken out of the ring's bodies, so that the opening looks into its deck and not at the wall (the solid library in js/core.js).
//   node scripts/lucrehulk-ring-decks.cjs <in.json[.gz]> <out.json>
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),zlib=require('node:zlib'),root=path.resolve(__dirname,'..'),log=[];
function solids(){// js/core.js with its solid library's entry in reach
 const cx=vm.createContext({console,performance,setTimeout,clearTimeout,TextEncoder,TextDecoder,structuredClone});for(const f of ['data/reference.js','data/imperial2.js','data/fleet.js','js/core.js']){let t=fs.readFileSync(path.join(root,f),'utf8');if(f==='js/core.js'){const at='combatModuleDamage, convertArmorPlates,';if(!t.includes(at))throw Error('the exports of js/core.js have changed');t=t.replace(at,'solidApi,'+at);}vm.runInContext(t,cx,{filename:f});}return vm.runInContext('Core',cx).solidApi();}
// The boxes of 2026-12-29 (docs/interior-inside-2026-12-29.md), four and two to a side turned along the ring, are taken as the three of a side they were parted from.
function join(d){const split=new Set([6110,6111,6112,6113,6114,6115]),box=p=>/^zone(Hangar|Storage|Charge)$/.test(p.k);if(!d.parts.some(p=>split.has(p.id)&&box(p)))return;
 d.parts=d.parts.filter(p=>!(split.has(p.id)&&box(p)));for(const p of d.parts)if(box(p))p.label=p.label.replace(/・(前|中|後)$/,'');for(const id of split)delete d.zoneContents?.[50000000+id];for(const g of d.groups||[])if(Array.isArray(g.parts))g.parts=g.parts.filter(i=>!split.has(i));
 if(d.deckHeatM3===4444825.67)d.deckHeatM3=4424825.67;/* the 20,000 m³ added there for the shape the boxes left */}
function zones(d){
const CX=1609,R1=920.7,R2=1068.3/* m from the ring's middle: the bands that give the hangars and the store the room of the boxes */,r5=v=>+v.toFixed(10)/* a mesh with a face of four corners keeps ten decimals on load, one of triangles five (8 mm on an 800 m section: the seams then lie apart and count as skin) */;
const world=p=>p.mesh.v.map(v=>[p.c[0]+v[0]*p.s[0],p.c[1]+v[1]*p.s[2],p.c[2]+v[2]*p.s[1]]);
// stations and profile, read back from the mesh
function read(p,side){const V=world(p),st=new Map();for(const v of V){const a=Math.atan2(CX-v[0],side*v[2])*180/Math.PI,k=Math.round(a);if(Math.abs(a-k)>.02)throw Error('station '+a);if(!st.has(k))st.set(k,[]);st.get(k).push([Math.hypot(v[0]-CX,v[2]),v[1]]);}
 const ks=[...st.keys()].sort((a,b)=>a-b),P=st.get(ks[0]);for(const k of ks)if(st.get(k).length!==P.length||st.get(k).some((q,i)=>Math.hypot(q[0]-P[i][0],q[1]-P[i][1])>.05))throw Error('no body of revolution');return {ks,P};}
const clip=(P,R,sg)=>{const o=[];P.forEach((a,i)=>{const b=P[(i+1)%P.length],A=sg*(a[0]-R)>=0,B=sg*(b[0]-R)>=0;if(A)o.push(a);if(A!==B){const t=(R-a[0])/(b[0]-a[0]);o.push([R,a[1]+(b[1]-a[1])*t]);}});return o;};
const area=P=>P.reduce((n,a,i)=>{const b=P[(i+1)%P.length];return n+(a[0]*b[1]-b[0]*a[1])/2;},0);
function ears(P){const I=P.map((_,i)=>i),T=[],cr=(a,b,c)=>(b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0]),s=Math.sign(area(P));let g=0;while(I.length>3&&g++<999){let best=-1,q=-1;for(let i=0;i<I.length;i++){const [a,b,c]=[I[(i+I.length-1)%I.length],I[i],I[(i+1)%I.length]],A=P[a],B=P[b],C=P[c],k=s*cr(A,B,C);if(!(k>1e-6))continue;if(I.some(j=>j!==a&&j!==b&&j!==c&&s*cr(A,B,P[j])>=-1e-9&&s*cr(B,C,P[j])>=-1e-9&&s*cr(C,A,P[j])>=-1e-9))continue;const l=[[A,B],[B,C],[C,A]].map(([u,v])=>Math.hypot(u[0]-v[0],u[1]-v[1])),m=k/Math.max(...l)**2;if(m>q){q=m;best=i;}}if(best<0)throw Error('ear');T.push([I[(best+I.length-1)%I.length],I[best],I[(best+1)%I.length]]);I.splice(best,1);}T.push(I);return T;}
function sweep(P,ks,side){if(area(P)<0)P=P.slice().reverse();const n=P.length,V=[],F=[];for(const k of ks){const a=k*Math.PI/180;for(const [r,y] of P)V.push([CX-r*Math.sin(a),y,side*r*Math.cos(a)]);}
 for(let s=0;s<ks.length-1;s++)for(let i=0;i<n;i++){const a=s*n+i,b=s*n+(i+1)%n;F.push([a,b,b+n,a+n]);}const E=ears(P);for(const [a,b,c] of E){F.push([c,b,a]);const o=(ks.length-1)*n;F.push([a+o,b+o,c+o]);}
 let vol=0;for(const [a,b,c] of F.flatMap(f=>f.length>3?[[f[0],f[1],f[2]],[f[0],f[2],f[3]]]:[f])){const [A,B,C]=[V[a],V[b],V[c]].map(v=>[v[0]-CX,v[1],v[2]]);vol+=(A[0]*(B[1]*C[2]-B[2]*C[1])-A[1]*(B[0]*C[2]-B[2]*C[0])+A[2]*(B[0]*C[1]-B[1]*C[0]))/6;}if(vol<0)for(const f of F)f.reverse();return {V,F,vol:Math.abs(vol)};}
function put(p,m){const lo=[0,1,2].map(a=>Math.min(...m.V.map(v=>v[a]))),hi=[0,1,2].map(a=>Math.max(...m.V.map(v=>v[a]))),c=lo.map((v,a)=>(v+hi[a])/2),e=hi.map((v,a)=>v-lo[a]);p.c=c;p.s=[e[0],e[2],e[1]];p.mesh={...p.mesh,v:m.V.map(v=>[0,1,2].map(a=>r5((v[a]-c[a])/e[a]))),f:m.F};return p;}
for(const [side,sec,boxes] of [[-1,104,[6102,6104]],[-1,105,[6100]],[1,111,[6107,6109]],[1,112,[6105]]]){
 const p=d.parts.find(p=>p.id===sec),{ks,P}=read(p,side),bands=boxes.length>1?[[null,+R1],[+R1,+R2],[+R2,null]]:[[null,+R1],[+R1,null]],at=d.parts.indexOf(p),made=[];
 bands.forEach(([a,b],i)=>{let Q=P;if(a!=null)Q=clip(Q,a,1);if(b!=null)Q=clip(Q,b,-1);const m=sweep(Q,ks,side),id=boxes[i];if(id==null){put(p,m);log.push([sec,p.label,Math.round(m.vol)]);return;}
  const box=d.parts.find(q=>q.id===id),q=put(JSON.parse(JSON.stringify(p)),m);q.id=id;q.label=box.label;q.zoneFill={zoneHangar:'hangar',zoneStorage:'storage',zoneCharge:'charge'}[box.k];made.push(q);log.push([id,q.label,q.zoneFill,Math.round(m.vol)]);});
 d.parts=d.parts.filter(q=>!boxes.includes(q.id));d.parts.splice(d.parts.indexOf(p)+1,0,...made);}
}
function decks(d){
const CX=1609,FACE=747.2/* m from the ring's middle: the wall's facets lie at 747.6 to 748.3 */,L=89,W=109.1/* keeps the floor of the twelve as it was, 9,712 m² each */,H=38,Y=419.5,OPEN=85,OH=32.3,T=2,BACK=1;
const A=[-52.5,-32.5,-12.5,7.5,27.5,47.5]/* deg from the beam toward the stern: the middles of the lintels over the hatches */;const r=v=>+v.toFixed(6);
let next=d.nextId;const by=id=>d.parts.find(p=>p.id===id);
A.forEach((deg,i)=>{const frames=[];for(const side of [-1,1]){const id=4700+2*i+(side>0?1:0),p=by(id),h=d.hatches.find(h=>h.bay===id),a=deg*Math.PI/180,out=[-Math.sin(a),0,side*Math.cos(a)]/* from the ring's middle to the wall */,yaw=side*deg,face=side<0?'stbd':'port',n=out.map(v=>-v+0),t=[Math.cos(yaw*Math.PI/180),0,Math.sin(yaw*Math.PI/180)],at=(k,y)=>[CX+out[0]*k,y,out[2]*k];
  p.c=at(FACE+W/2,Y).map(r);p.room=[L,W,H];p.d=Math.cbrt(L*W*H);p.yaw=yaw;p.pitch=0;p.roll=0;p.aviationSurfaces={[face]:'ray'};
  const FL=L+2*T,FH=H+2*T,FW=W+BACK,fid=next++,zf=side<0?FW/2:-FW/2,x0=(FL-OPEN)/2,x1=x0+OPEN,ym=FH/2,cy=[ym-OH/2,ym+OH/2],m=at(FACE,Y);
  const local={id:h.id,k:'ray',a:[x0,ym,zf],b:[x1,ym,zf],n:[0,0,-side],w:OH,portal:true,face,open:1,aperture:.85,cut:[x0,cy[0],zf-.3,x1,cy[1],zf+.3],openArea:r(OPEN*OH)};
  Object.assign(h,{a:m.map((v,k)=>r(v-t[k]*OPEN/2)),b:m.map((v,k)=>r(v+t[k]*OPEN/2)),n:n.map(v=>+v.toFixed(12)),w:OH,hullOwner:fid,hullHatch:h.id,face});
  const f={id:fid,k:'struct',c:at(FACE+FW/2,Y).map(r),s:[FL,FW,FH],taper:0,form:'hull',yaw,offsetX:0,offsetZ:0,crewProfile:'automated',label:p.label.replace('発着甲板','発着口・開口枠'),skin:'plain',pitch:0,roll:0,paint:'#c2c1b8',
   hullProfile:{plan:'rect',sec:'warship',L:FL,W:FW,H:FH,bowW:1,bowH:1,stern:1,deckWidth:.98,belt:.98,chineHeight:.5,keelWidth:.98,bowFree:true,name:p.label.replace('発着甲板','発着口・隔壁'),stations:[[0,1,1,0,.98,.98,.98,.5],[1,1,1,0,.98,.98,.98,.5]],assembly:false},
   hullData:{cuts:[],trenches:[],solidCuts:[],subs:[],hatches:[local]},zoneFill:'empty'};frames.push(f);d.parts.splice(d.parts.indexOf(p)+1,0,f);}
 frames[0].tw=frames[1].id;frames[1].tw=frames[0].id;});
d.nextId=next;
}
function carve(d){
const api=solids();
const frames=d.parts.filter(p=>p.form==='hull'&&/発着口・開口枠$/.test(p.label||'')&&/内周/.test(p.label));
const make=(V,T)=>new api.Manifold(new api.Mesh64({numProp:3,vertProperties:Float64Array.from(V.flat()),triVerts:Uint32Array.from(T.flat())}));
const boxes=frames.map(f=>{const yaw=f.yaw*Math.PI/180,ex=[Math.cos(yaw),0,Math.sin(yaw)],ez=[-Math.sin(yaw),0,Math.cos(yaw)],[L,W,H]=f.s,hx=L/2-1,hy=H/2-1,sg=f.hullData.hatches[0].n[2],z0=sg>0?-W/2+.5:-W/2-20,z1=sg>0?W/2+20:W/2-.5;const V=[];for(const x of [-hx,hx])for(const y of [-hy,hy])for(const z of [z0,z1])V.push([0,1,2].map(i=>f.c[i]+ex[i]*x+(i===1?y:0)+ez[i]*z));const T=[[0,1,3],[0,3,2],[4,6,7],[4,7,5],[0,4,5],[0,5,1],[2,3,7],[2,7,6],[0,2,6],[0,6,4],[1,5,7],[1,7,3]];const M=make(V,T);return {f,M,b:[0,1,2].map(i=>Math.min(...V.map(v=>v[i]))).concat([0,1,2].map(i=>Math.max(...V.map(v=>v[i]))))};});
for(const p of d.parts){if(p.form!=='mesh'||p.exterior||!/環状船体|周ドック階層|内周格納庫/.test(p.label||''))continue;const V=p.mesh.v.map(v=>[p.c[0]+v[0]*p.s[0],p.c[1]+v[1]*p.s[2],p.c[2]+v[2]*p.s[1]]),b=[0,1,2].map(i=>Math.min(...V.map(v=>v[i]))).concat([0,1,2].map(i=>Math.max(...V.map(v=>v[i])))),hit=boxes.filter(q=>[0,1,2].every(i=>q.b[i]<b[i+3]&&q.b[i+3]>b[i]));if(!hit.length)continue;
 let M=make(V,p.mesh.f.flatMap(f=>{const o=[];for(let i=1;i+1<f.length;i++)o.push([f[0],f[i],f[i+1]]);return o;}));const v0=M.volume();for(const q of hit)M=M.subtract(q.M);const v1=M.volume();if(Math.abs(v1-v0)<1e-6*v0)continue;
 M=M.simplify?M.simplify(1e-4):M;const g=M.getMesh64(),n=g.numProp,P=[],F=[];for(let i=0;i<g.vertProperties.length;i+=n)P.push([g.vertProperties[i],g.vertProperties[i+1],g.vertProperties[i+2]]);const id=new Map();if(g.mergeFromVert)for(let i=0;i<g.mergeFromVert.length;i++)id.set(Number(g.mergeFromVert[i]),Number(g.mergeToVert[i]));const at=i=>{i=Number(i);while(id.has(i))i=id.get(i);return i;};
 for(let i=0;i<g.triVerts.length;i+=3)F.push([at(g.triVerts[i]),at(g.triVerts[i+1]),at(g.triVerts[i+2])]);
 // join coplanar pairs of triangles into flat faces of four corners where that gives a convex one: the mesh then keeps ten decimals on load
 const key=(a,b)=>a+'_'+b,E=new Map();F.forEach((f,i)=>f.forEach((a,j)=>E.set(key(a,f[(j+1)%3]),i)));const sub=(a,b)=>a.map((v,i)=>v-b[i]),cr=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]],nr=v=>{const l=Math.hypot(...v)||1;return v.map(x=>x/l);},N=F.map(f=>nr(cr(sub(P[f[1]],P[f[0]]),sub(P[f[2]],P[f[0]])))),used=new Set(),G=[];
 F.forEach((f,i)=>{if(used.has(i))return;for(let j=0;j<3;j++){const a=f[j],q=f[(j+1)%3],c=f[(j+2)%3],k=E.get(key(q,a));if(k===undefined||k===i||used.has(k))continue;if(N[i].reduce((s,v,x)=>s+v*N[k][x],0)<1-1e-12)continue;const e=F[k].find(v=>v!==a&&v!==q),R=[a,e,q,c];let ok=true;for(let t=0;t<4;t++){const u=cr(sub(P[R[(t+1)%4]],P[R[t]]),sub(P[R[(t+2)%4]],P[R[(t+1)%4]]));if(u.reduce((s,v,x)=>s+v*N[i][x],0)<1e-3)ok=false;}if(Math.abs(sub(P[e],P[a]).reduce((s,v,x)=>s+v*N[i][x],0))>1e-6)ok=false;if(!ok)continue;used.add(i);used.add(k);G.push(R);return;}used.add(i);G.push(f);});
 const keep=[...new Set(G.flat())],ix=new Map(keep.map((v,i)=>[v,i])),lo=[0,1,2].map(a=>Math.min(...keep.map(i=>P[i][a]))),hi=[0,1,2].map(a=>Math.max(...keep.map(i=>P[i][a]))),c=lo.map((v,a)=>(v+hi[a])/2),e=hi.map((v,a)=>v-lo[a]);
 p.c=c;p.s=[e[0],e[2],e[1]];p.mesh={...p.mesh,v:keep.map(i=>[0,1,2].map(a=>+((P[i][a]-c[a])/e[a]).toFixed(10))),f:G.map(f=>f.map(v=>ix.get(v)))};log.push(`${p.id} ${p.label}: ${Math.round(v0)} -> ${Math.round(v1)} m3`);}
}
module.exports={join,zones,decks,carve};
if(require.main===module){const [,,IN,OUT]=process.argv,b=fs.readFileSync(IN),d=JSON.parse(b[0]===31&&b[1]===139?zlib.gunzipSync(b):b);join(d);zones(d);decks(d);delete d.structuralMaterial;carve(d);fs.writeFileSync(OUT,JSON.stringify(d));console.log(log.map(l=>Array.isArray(l)?l.join(' '):l).join('\n'));}
