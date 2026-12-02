// Field-by-field comparison: the user's source design against the stored example (after the load steps), and against the example before adoption (origin/main).
const fs=require('fs'),z=require('zlib'),cp=require('child_process');const [root,out]=process.argv.slice(2);
const keys=JSON.parse(fs.readFileSync(root+'/assets/source/user-examples-2026-12-02/manifest.json','utf8')).designs;
const gun=b=>JSON.parse(z.gunzipSync(b));const eq=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const num=(a,b)=>{if(typeof a==='number'&&typeof b==='number')return Math.abs(a-b);if(Array.isArray(a)&&Array.isArray(b)&&a.length===b.length&&a.every(x=>typeof x==='number'))return Math.max(0,...a.map((x,i)=>Math.abs(x-b[i])));return null;};
function diff(A,B){const r={added:[],removed:[],fields:{},max:{}};const m=new Map(B.map(p=>[p.id,p]));const seen=new Set();
 for(const p of A){const q=m.get(p.id);if(!q){r.removed.push(p.id+':'+p.k);continue;}seen.add(p.id);for(const k of new Set([...Object.keys(p),...Object.keys(q)])){if(eq(p[k],q[k]))continue;(r.fields[k]=r.fields[k]||[]).push(p.id);const d=num(p[k],q[k]);if(d!=null)r.max[k]=Math.max(r.max[k]||0,d);}}
 for(const q of B)if(!seen.has(q.id))r.added.push(q.id+':'+q.k);return r;}
const sum=d=>({added:d.added,removed:d.removed,fields:Object.fromEntries(Object.entries(d.fields).map(([k,v])=>[k,{n:v.length,ids:v.slice(0,8),...(d.max[k]!=null?{maxAbs:d.max[k]}:{})}]))});
const res={};
for(const key of Object.keys(keys)){const src=gun(fs.readFileSync(`${root}/assets/source/user-examples-2026-12-02/${key}.json.gz`)),st=gun(fs.readFileSync(`${root}/data/examples/${key}/design.json.gz`));
 let old=null;try{old=gun(cp.execSync(`git -C ${root} show origin/main:data/examples/${key}/design.json.gz`,{maxBuffer:1<<30}));}catch(e){}
 const top=Object.keys({...src,...st}).filter(k=>!['parts','fits'].includes(k)&&!eq(src[k],st[k]));
 res[key]={counts:{src:[src.parts.length,src.fits.length],stored:[st.parts.length,st.fits.length],old:old&&[old.parts.length,old.fits.length]},srcToStored:{top,parts:sum(diff(src.parts,st.parts)),fits:sum(diff(src.fits,st.fits))},
  oldToSrc:old&&{parts:sum(diff(old.parts,src.parts)),fits:sum(diff(old.fits,src.fits))},
  forms:{src:src.parts.reduce((a,p)=>(a[p.form||'-']=(a[p.form||'-']||0)+1,a),{}),old:old&&old.parts.reduce((a,p)=>(a[p.form||'-']=(a[p.form||'-']||0)+1,a),{})},
  struts:{src:src.parts.filter(p=>/接続支柱/.test(p.label||'')).map(p=>p.id),old:old?old.parts.filter(p=>/接続支柱/.test(p.label||'')).map(p=>p.id):null}};}
fs.writeFileSync(out+'/result.json',JSON.stringify(res,null,1));
for(const [k,r] of Object.entries(res)){const s=r.srcToStored;console.log(k.padEnd(13),'src→stored parts',JSON.stringify(Object.fromEntries(Object.entries(s.parts.fields).map(([f,v])=>[f,v.n+(v.maxAbs!=null?'/'+v.maxAbs.toPrecision(2):'')]))),'+'+s.parts.added.length,'-'+s.parts.removed.length,'fits',JSON.stringify(Object.fromEntries(Object.entries(s.fits.fields).map(([f,v])=>[f,v.n+(v.maxAbs!=null?'/'+v.maxAbs.toPrecision(2):'')]))),'+'+s.fits.added.length,'-'+s.fits.removed.length,'top',s.top.join(','));}
