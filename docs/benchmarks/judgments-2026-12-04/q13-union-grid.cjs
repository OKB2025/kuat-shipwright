// E-7: the union volume of each model sensor at grid 64, 128 (the code) and 256 lines (in memory only), and a Monte Carlo check by the per-shell inside test.
const fs=require('fs'),path=require('path'),vm=require('vm');const root=path.resolve(process.argv[2]||'.');
function load(N){const cx=vm.createContext({console:{log(){},warn(){},error(){}}});for(const f of ['data/reference.js','data/imperial2.js','data/fleet.js','js/core.js']){let s=fs.readFileSync(path.join(root,f),'utf8');if(f==='js/core.js'){if(!s.includes(' const N=128,b=[Infinity'))throw new Error('N');s=s.replace(' const N=128,b=[Infinity',` const N=${N},b=[Infinity`);}vm.runInContext(s,cx,{filename:f});}return vm.runInContext('Core',cx);}
const ids=['isd_sensor_port','isd_tractor_i','isd_tractor_ii'],out={};
for(const N of [64,128,256]){const C=load(N);for(const id of ids){(out[id]??={})['grid'+N]=C.referenceUnionVolume(id);}}
// Monte Carlo: a sensor-shaped part with s = [1,1,1] (the asset's own units) placed at the origin; inside by the per-shell test (inStruct)
const C=load(128);let seed=7;const rnd=()=>(seed=(seed*1103515245+12345)%2147483648)/2147483648;
for(const id of ids){const p={k:'struct',form:'reference',skinAsset:id,meshCollider:true,c:[0,0,0],s:[1,1,1],yaw:0};let n=0,M=20000;for(let i=0;i<M;i++){const q=[rnd()-.5,rnd()-.5,rnd()-.5];if(C.inStruct(p,q))n++;}out[id].monteCarlo=n/M;out[id].mcSigma=Math.sqrt(n/M*(1-n/M)/M);}
console.log(JSON.stringify(out,null,1));
