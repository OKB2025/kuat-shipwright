// Build fresh fleet profiles from the example designs (so new profile fields are present). usage: node profiles.cjs <root> <out.json> key,key
const fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');const [root,out,keys]=process.argv.slice(2);
const cx=vm.createContext({console:{log(){},warn(){},error:console.error},performance:{now:()=>Date.now()}});
for(const f of ['data/reference.js','data/imperial2.js','data/fleet.js','js/core.js'])vm.runInContext(fs.readFileSync(path.join(root,f),'utf8'),cx,{filename:f});
const C=vm.runInContext('Core',cx);const res=fs.existsSync(out)?JSON.parse(fs.readFileSync(out)):{};
for(const k of keys.split(',')){const t0=Date.now();const ship=C.buildDesign(k);const S=C.computeStats(ship);res[k]=JSON.parse(JSON.stringify(C.fleetProfile(S,ship.name,ship)));console.error(k,((Date.now()-t0)/1000).toFixed(1)+'s');fs.writeFileSync(out,JSON.stringify(res));}
