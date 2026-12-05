// E-7: Monte Carlo of the union volume with a sound generator (mulberry32; the earlier LCG lost bits in double arithmetic), by the per-shell inside test.
const fs=require('fs'),path=require('path'),vm=require('vm');const root=path.resolve(process.argv[2]||'.');
const cx=vm.createContext({console:{log(){},warn(){},error(){}}});for(const f of ['data/reference.js','data/imperial2.js','data/fleet.js','js/core.js'])vm.runInContext(fs.readFileSync(path.join(root,f),'utf8'),cx,{filename:f});
const C=vm.runInContext('Core',cx);function mulberry32(a){return function(){a|=0;a=a+0x6D2B79F5|0;let t=Math.imul(a^a>>>15,1|a);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296;}}
const out={};for(const id of ['isd_sensor_port','isd_tractor_i','isd_tractor_ii']){const rnd=mulberry32(12345);const p={k:'struct',form:'reference',skinAsset:id,meshCollider:true,c:[0,0,0],s:[1,1,1],yaw:0};let n=0,M=+(process.argv[3]||100000);for(let i=0;i<M;i++){if(C.inStruct(p,[rnd()-.5,rnd()-.5,rnd()-.5]))n++;}
 out[id]={M,monteCarlo:n/M,sigma:Math.sqrt(n/M*(1-n/M)/M),grid128:C.referenceUnionVolume(id)};}
console.log(JSON.stringify(out,null,1));
