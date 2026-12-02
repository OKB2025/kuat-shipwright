const fs=require('fs'),vm=require('vm'),root=process.argv[2];
const cx=vm.createContext({console:{log(){},warn(){},error(){}},performance});for(const f of ['data/reference.js','data/imperial2.js','data/user-examples.js','data/fleet.js','js/core.js'])vm.runInContext(fs.readFileSync(root+'/'+f,'utf8'),cx,{filename:f});const C=vm.runInContext('Core',cx);
const st=s=>s.fits.filter(f=>f.k==='shipMsl').map(f=>[f.launcherBlocked,f.localMount,!!f.tilt,f.float,f.launchPitch].join('/')).join(' | ');
for(const opt of [{keepFitPose:true},undefined]){C.withFrozenStructures(()=>{const s=C.buildDesign('mandator2');console.log('built',st(s));C.syncCompartments(s);console.log('sync ',st(s));C.remount(s,opt);console.log('remount',JSON.stringify(opt),st(s));});}
