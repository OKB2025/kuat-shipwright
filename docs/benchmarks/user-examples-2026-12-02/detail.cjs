// Value-level differences: the user's file against the stored example, nested paths with both values. usage: node detail.cjs <repo> <out>
const fs=require('fs'),z=require('zlib'),cp=require('child_process');const [root,out]=process.argv.slice(2);
const keys=Object.keys(JSON.parse(fs.readFileSync(root+'/assets/source/user-examples-2026-12-02/manifest.json','utf8')).designs);
const gun=b=>JSON.parse(z.gunzipSync(b)),short=v=>{const s=JSON.stringify(v);return s===undefined?'∅':s.length>70?s.slice(0,67)+'…('+s.length+')':s;};
function walk(a,b,p,o){if(JSON.stringify(a)===JSON.stringify(b))return;const obj=x=>x&&typeof x==='object';
 if(obj(a)&&obj(b)&&Array.isArray(a)===Array.isArray(b)&&(!Array.isArray(a)||a.length===b.length)){for(const k of new Set([...Object.keys(a),...Object.keys(b)]))walk(a[k],b[k],p+'.'+k,o);}
 else o.push([p,a,b]);}
const res={commit:cp.execSync(`git -C ${root} rev-parse HEAD`).toString().trim(),keys:{}};
for(const key of keys){const src=gun(fs.readFileSync(`${root}/assets/source/user-examples-2026-12-02/${key}.json.gz`)),st=gun(fs.readFileSync(`${root}/data/examples/${key}/design.json.gz`));
 const r=res.keys[key]={top:{},parts:{},fits:{}};
 for(const k of new Set([...Object.keys(src),...Object.keys(st)])){if(k==='parts'||k==='fits')continue;const o=[];walk(src[k],st[k],k,o);if(o.length)r.top[k]={n:o.length,first:o.slice(0,6).map(([p,a,b])=>p+': '+short(a)+' → '+short(b))};}
 for(const list of ['parts','fits']){const m=new Map(st[list].map(x=>[x.id,x]));for(const x of src[list]){const y=m.get(x.id);for(const k of new Set([...Object.keys(x),...Object.keys(y)])){const o=[];walk(x[k],y[k],'',o);if(!o.length)continue;const g=r[list][k]=r[list][k]||{items:0,paths:{},max:0,examples:[]};g.items++;
   for(const [p,a,b] of o){const gp=p.replace(/\.\d+/g,'[]')||'(value)';g.paths[gp]=(g.paths[gp]||0)+1;if(typeof a==='number'&&typeof b==='number')g.max=Math.max(g.max,Math.abs(a-b));if(g.examples.length<4)g.examples.push('#'+x.id+' '+(p||'')+': '+short(a)+' → '+short(b));}}}}}
fs.writeFileSync(out+'/detail.json',JSON.stringify(res,null,1));
for(const [k,r] of Object.entries(res.keys)){console.log('== '+k);for(const [f,v] of Object.entries(r.top))console.log('  top '+f+' ('+v.n+') '+v.first.slice(0,3).join(' ; '));for(const l of ['parts','fits'])for(const [f,g] of Object.entries(r[l]))console.log('  '+l+' '+f+' items='+g.items+' max='+g.max.toPrecision(3)+' paths='+JSON.stringify(g.paths).slice(0,200)+' e.g. '+g.examples.slice(0,2).join(' ; ').slice(0,260));}
