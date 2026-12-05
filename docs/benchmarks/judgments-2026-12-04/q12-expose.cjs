// Q-12: per example, the bridge / sensor / fire-control modules: exposed before (by kind) and now (by m.exp). Run: node expose.cjs <root> [keys]
const fs=require('fs'),path=require('path'),zlib=require('zlib');const root=process.argv[2];
const {C}=require(path.join(root,'scripts/update-ship-examples.cjs')).loadRuntime(root);
const keys=(process.argv[3]||'imperial,cr90,venator,mc80home,executor,hammerhead,nebulonb,acclamator').split(',');const out={};
for(const key of keys){const f=path.join(root,'data/examples',key,'design.json.gz');if(!fs.existsSync(f))continue;const s=C.deserialize(JSON.parse(zlib.gunzipSync(fs.readFileSync(f))));C.syncCompartments(s);const S=C.computeStats(s),mods=C.fleetModules(s,S);
 const old=m=>!!m&&(C.COMBAT.exposed[m.k]===1&&(m.k==='bridge'||m.fit!=null)||m.ext===1);
 out[key]=mods.filter(m=>['bridge','sensor','fire'].includes(m.k)).map(m=>({k:m.k,name:m.name,fit:m.fit!=null,exp:m.exp,old:old(m),now:C.exposedMod(m)}));}
console.log(JSON.stringify(out,null,1));
