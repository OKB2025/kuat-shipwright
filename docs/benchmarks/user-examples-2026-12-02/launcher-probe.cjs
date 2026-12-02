// Mandator II embedded launchers: the user's file against the game's load (deserialize, remount keepFitPose). usage: node probe.cjs <repo>
const fs=require('fs'),vm=require('vm'),root=process.argv[2];
const cx=vm.createContext({console:{log(){},warn(){},error(){}},performance});for(const f of ['data/reference.js','data/imperial2.js','data/fleet.js','js/core.js'])vm.runInContext(fs.readFileSync(root+'/'+f,'utf8'),cx,{filename:f});const C=vm.runInContext('Core',cx);
const r3=v=>v?v.map(x=>+x.toFixed(4)).join(','):'-';const st=s=>s.fits.filter(f=>f.k==='shipMsl').map(f=>f.id+' blocked='+f.launcherBlocked+' local='+f.localMount+' tilt='+r3(f.tilt)+' n='+r3(f.n)+' float='+!!f.float).join('\n  ');
const raw=JSON.parse(vm.runInContext('USER_EXAMPLES.mandator2',cx));console.log('user file\n  '+st(raw));
C.withFrozenStructures(()=>{const s=C.deserialize(raw);console.log('deserialize\n  '+st(s));C.syncCompartments(s);C.remount(s,{keepFitPose:true});console.log('remount keepFitPose\n  '+st(s));const S=C.computeStats(s);console.log('stats msl',JSON.stringify({mass:S.mass,cost:S.cost}));const out=C.serialize(s);console.log('serialized\n  '+st(typeof out==='string'?JSON.parse(out):out));});
