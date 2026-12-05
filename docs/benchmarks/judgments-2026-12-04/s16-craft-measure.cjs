// S-16 on the craft examples as the trial and the design screen build them (buildDesign -> computeStats -> fleetProfile, which carries
// the hull's height field hf): old shell (hull half x k + m, m = craftM for a craft) vs new (x shieldShellEnclose); where the proximity
// burst (craftFuseRadius) falls along each local axis. argv[2] = checkout root.
const fs=require('fs'),vm=require('vm'),path=require('path'),root=process.argv[2]||'/home/user/kuat-shipwright';
const cx=vm.createContext({console:{log(){},warn(){},error(){}}});for(const f of ['data/reference.js','data/imperial2.js','data/user-examples.js','data/fleet.js','js/core.js'])vm.runInContext(fs.readFileSync(path.join(root,f),'utf8'),cx);
const C=vm.runInContext('Core',cx),keys=Object.keys(C.SHIP_EXAMPLES).filter(k=>C.SHIP_EXAMPLES[k].craft),rows=[];let changed=0;
rows.push(['craft','shieldMax','len','cls.craft','hf','old semi x/y/z','new semi x/y/z','f','fuse','body','burst','axes x y z (old,new)','flips'].join('\t'));
for(const key of keys){const s=C.buildDesign(key);C.syncCompartments(s);C.remount(s);C.syncCompartments(s);const S=C.computeStats(s),p=C.fleetProfile(S,key,s),u=C.fleetUnit('x','own',p,0);
 const h=C.hullHalf(p),m=p?.cls?.craft?C.SHIELD_SHELL.craftM:C.SHIELD_SHELL.m,old=h.map(v=>v*C.SHIELD_SHELL.k+m),nw=C.shieldShellSemi(p),f=nw[0]/old[0];
 const fuse=C.craftFuseRadius(u),body=C.proxBodyRadius(u),ax=[0,1,2].map(i=>({old:fuse<old[i],new:fuse<nw[i]})),flips=ax.map((a,i)=>a.old!==a.new?'xyz'[i]:'').join('');if(flips)changed++;
 rows.push([key,(u.shieldMax||0).toFixed(3),(+p.len).toFixed(1),!!p.cls?.craft,!!p.hf,old.map(v=>v.toFixed(1)).join('/'),nw.map(v=>v.toFixed(1)).join('/'),f.toFixed(3),fuse.toFixed(1),body.toFixed(1),fuse>body?'prox':'body',ax.map(a=>(a.old?'I':'o')+(a.new?'I':'o')).join(' '),flips||'-'].join('\t'));
 console.error(key,'done');}
rows.push(`craft examples ${keys.length}, with a flip ${changed}`);console.log(rows.join('\n'));
