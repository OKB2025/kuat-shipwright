// Before adoption: what the game's own load (deserialize, remount keepFitPose) made of the stored Mandator II launchers.
const fs=require('fs'),vm=require('vm'),z=require('zlib'),root=process.argv[2];
const cx=vm.createContext({console:{log(){},warn(){},error(){}},performance});for(const f of ['data/reference.js','data/imperial2.js','data/fleet.js','js/core.js'])vm.runInContext(fs.readFileSync(root+'/'+f,'utf8'),cx,{filename:f});const C=vm.runInContext('Core',cx);
const st=s=>s.fits.filter(f=>f.k==='shipMsl').map(f=>[f.launcherBlocked,f.localMount,!!f.tilt,f.float].join('/')).join(' | ');
const raw=JSON.parse(z.gunzipSync(fs.readFileSync(root+'/data/examples/mandator2/design.json.gz')));console.log('file ',st(raw));
C.withFrozenStructures(()=>{const s=C.deserialize(raw);console.log('deser',st(s));C.syncCompartments(s);C.remount(s,{keepFitPose:true});console.log('keep ',st(s));});
