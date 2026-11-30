// usage: node meshvol.cjs <root> <out.json> key... : the volume enclosed by each turret model's mesh (divergence theorem, per
// component when the asset lists them; |signed volume| of each), with the model's own closed-housing figure (turretCompartment.volumeM3).
const fs=require('fs'),path=require('path'),vm=require('vm');const [root,out,...keys]=process.argv.slice(2);const cx=vm.createContext({console:{log(){},warn(){},error(){}}});
for(const f of ['data/reference.js','data/imperial2.js','data/fleet.js','js/core.js'])vm.runInContext(fs.readFileSync(path.join(root,f),'utf8'),cx,{filename:f});
const C=vm.runInContext('Core',cx),A=C.REFERENCE_ASSETS;const res={};
for(const k of keys){const d=C.FITS[k],a=A[d.asset],m=C.decodeReference(d.asset),pos=m.pos,idx=m.idx;const s=[d.fm/a.size[0],d.hm/a.size[1],d.wm/a.size[2]];
 const V=i=>[(a.c[0]+pos[i*3]*a.size[0])*s[0],(a.c[1]+pos[i*3+1]*a.size[1])*s[1],(a.c[2]+pos[i*3+2]*a.size[2])*s[2]];
 const tri=t=>{const p=V(idx[t]),q=V(idx[t+1]),r=V(idx[t+2]);return (p[0]*(q[1]*r[2]-q[2]*r[1])-p[1]*(q[0]*r[2]-q[2]*r[0])+p[2]*(q[0]*r[1]-q[1]*r[0]))/6;};
 // components: [{firstIndex,indices}] or similar; fall back to the whole mesh
 const comps=(a.components||[]).map(c=>({a:c.firstIndex??c.indexStart??c.start,n:c.indices??c.indexCount??c.count,name:c.name||c.role||c.kind})).filter(c=>Number.isFinite(c.a)&&c.n>0);
 let whole=0;for(let t=0;t<idx.length;t+=3)whole+=tri(t);
 let per=0;const parts=[];for(const c of comps){let v=0;for(let t=c.a;t<c.a+c.n;t+=3)v+=tri(t);per+=Math.abs(v);parts.push([c.name,+Math.abs(v).toPrecision(3)]);}
 res[k]={meshM3:Math.abs(whole),byComponentM3:comps.length?per:null,parts,housingM3:a.turretCompartment?.volumeM3??null,boxM3:d.fm*d.wm*d.hm,compKeys:a.components?.[0]?Object.keys(a.components[0]).join(','):''};}
fs.writeFileSync(out,JSON.stringify(res,null,1));for(const [k,v] of Object.entries(res))console.log(k,'mesh',v.meshM3.toPrecision(3),'byComp',v.byComponentM3?.toPrecision(3),'housing',v.housingM3&&v.housingM3.toPrecision(3),'box',v.boxM3.toPrecision(3),'| comp keys',v.compKeys,'|',JSON.stringify(v.parts).slice(0,160));
