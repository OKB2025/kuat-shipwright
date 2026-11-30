const fs=require('fs'),path=require('path'),vm=require('vm'),zlib=require('zlib');
function load(root){const cx=vm.createContext({console:{log(){},warn(){},error(){}},performance});for(const f of ['data/reference.js','data/imperial2.js','data/fleet.js','js/core.js'])vm.runInContext(fs.readFileSync(path.join(root,f),'utf8'),cx,{filename:f});return vm.runInContext('Core',cx);}
const [oldRoot,newRoot,designRoot]=process.argv.slice(2),A=load(oldRoot),B=load(newRoot);
function walk(a,b,p,acc){if(typeof a==='number'&&typeof b==='number'){if(Math.abs(a-b)>1e-9*Math.max(1,Math.abs(a)))acc.push(p+': '+a+' → '+b);return;}
 if(a&&b&&typeof a==='object'&&typeof b==='object'){for(const k of new Set([...Object.keys(a),...Object.keys(b)]))if(!/^_/.test(k))walk(a[k],b[k],p+'.'+k,acc);return;}
 if(typeof a!=='function'&&JSON.stringify(a)!==JSON.stringify(b))acc.push(p+': '+String(JSON.stringify(a)).slice(0,60)+' → '+String(JSON.stringify(b)).slice(0,60));}
for(const key of process.argv[5].split(',')){const raw=JSON.parse(zlib.gunzipSync(fs.readFileSync(path.join(designRoot,'data/examples',key,'design.json.gz'))));
 const run=C=>{const s=C.deserialize(JSON.parse(JSON.stringify(raw)));C.syncCompartments?.(s);const S=C.computeStats(s);return {S:JSON.parse(JSON.stringify(S,(k,v)=>ArrayBuffer.isView(v)?undefined:v)),p:JSON.parse(JSON.stringify(C.fleetProfile(S,s.name,s),(k,v)=>ArrayBuffer.isView(v)?undefined:v))};};
 const a=run(A),b=run(B),acc=[];walk(a.S,b.S,'S',acc);walk(a.p,b.p,'p',acc);console.log('== '+key+' ('+acc.length+')');for(const l of acc.map(l=>l.replace(/\.\d+(?=[.:])/g,'.#').replace(/: .*/,'')).filter((v,i,x)=>x.indexOf(v)===i))console.log('  '+l);}
