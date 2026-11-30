const fs=require('fs'),vm=require('vm');const load=f=>{const c={};vm.createContext(c);vm.runInContext(fs.readFileSync(f,'utf8')+';this.D=YardFleetData;',c);return c.D.designs;};
const A=load(process.argv[2]),B=load(process.argv[3]);const out={};
function walk(a,b,p,acc){if(typeof a==='number'&&typeof b==='number'){if(Math.abs(a-b)>1e-9*Math.max(1,Math.abs(a)))acc.push([p,a,b]);return;}
 if(a&&b&&typeof a==='object'&&typeof b==='object'){for(const k of new Set([...Object.keys(a),...Object.keys(b)]))walk(a[k],b[k],p+'.'+k,acc);return;}
 if(JSON.stringify(a)!==JSON.stringify(b))acc.push([p,a===undefined?'∅':JSON.stringify(a).slice(0,60),b===undefined?'∅':JSON.stringify(b).slice(0,60)]);}
for(const k of Object.keys(B)){const acc=[];walk(A[k]?.p,B[k]?.p,'p',acc);if(acc.length)out[k]=acc;}
const paths={};for(const k in out)for(const [p] of out[k]){const g=p.replace(/\.\d+/g,'.#');(paths[g]=paths[g]||new Set()).add(k);}
for(const g of Object.keys(paths).sort())console.log(g.padEnd(60),[...paths[g]].join(','));
console.log('ships changed:',Object.keys(out).length);fs.writeFileSync(process.argv[4],JSON.stringify(out,null,1));
