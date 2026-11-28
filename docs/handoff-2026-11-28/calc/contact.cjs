// usage: node contact.cjs <root> <out.json> key... : the area where each turret model meets its mounting plane
// The model is in metres as c + pos × size with y up and the mount at y = 0 (a ball turret is sunk below it).
// The contact is the cross-section at y0 = max(lowest point, 0) + 5% of the height (1% catches chamfered bottom edges): the convex hull of where the
// mesh's edges cross that plane. Also the convex hull of the whole model seen from above, for reference.
const fs=require('fs'),path=require('path'),vm=require('vm');const [root,out,...keys]=process.argv.slice(2);const cx=vm.createContext({console:{log(){},warn(){},error(){}}});
for(const f of ['data/reference.js','data/imperial2.js','data/fleet.js','js/core.js'])vm.runInContext(fs.readFileSync(path.join(root,f),'utf8'),cx,{filename:f});
const C=vm.runInContext('Core',cx),A=C.REFERENCE_ASSETS;
const hull=P=>{P=P.slice().sort((a,b)=>a[0]-b[0]||a[1]-b[1]);if(P.length<3)return 0;const cr=(o,a,b)=>(a[0]-o[0])*(b[1]-o[1])-(a[1]-o[1])*(b[0]-o[0]);const lo=[],up=[];for(const p of P){while(lo.length>=2&&cr(lo.at(-2),lo.at(-1),p)<=0)lo.pop();lo.push(p);}for(const p of P.slice().reverse()){while(up.length>=2&&cr(up.at(-2),up.at(-1),p)<=0)up.pop();up.push(p);}const h=lo.slice(0,-1).concat(up.slice(0,-1));let s=0;for(let i=0;i<h.length;i++){const a=h[i],b=h[(i+1)%h.length];s+=a[0]*b[1]-b[0]*a[1];}return Math.abs(s)/2;};
const res={};
for(const k of keys){const d=C.FITS[k];if(!d?.asset||!A[d.asset]){res[k]=null;continue;}const a=A[d.asset],m=C.decodeReference(d.asset);const pos=m.pos||m.positions||m.p,idx=m.idx||m.index||m.indices;
 const s=[d.fm/a.size[0],d.hm/a.size[1],d.wm/a.size[2]];const V=i=>[ (a.c[0]+pos[i*3]*a.size[0])*s[0],(a.c[1]+pos[i*3+1]*a.size[1])*s[1],(a.c[2]+pos[i*3+2]*a.size[2])*s[2]];
 const n=pos.length/3,vs=[];let minY=1e9,maxY=-1e9;for(let i=0;i<n;i++){const v=V(i);vs.push(v);minY=Math.min(minY,v[1]);maxY=Math.max(maxY,v[1]);}
 const y0=Math.max(minY,0)+.05*(maxY-minY),pts=[];
 for(let t=0;t<idx.length;t+=3)for(const [i,j] of [[idx[t],idx[t+1]],[idx[t+1],idx[t+2]],[idx[t+2],idx[t]]]){const p=vs[i],q=vs[j];if((p[1]-y0)*(q[1]-y0)<0){const u=(y0-p[1])/(q[1]-p[1]);pts.push([p[0]+u*(q[0]-p[0]),p[2]+u*(q[2]-p[2])]);}}
 res[k]={contactM2:hull(pts),topM2:hull(vs.map(v=>[v[0],v[2]])),boxM2:d.fm*d.wm,sunkM:Math.max(0,-minY),heightM:maxY-minY,keys:Object.keys(m).join(',')};}
fs.writeFileSync(out,JSON.stringify(res,null,1));console.log(JSON.stringify(res,(k,x)=>typeof x==='number'?+x.toPrecision(3):x));
