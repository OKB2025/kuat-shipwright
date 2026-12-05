// Physics review item 4: in data/fleet.js, the modules of kinds fire can be aimed at (COMBAT.exposed) that carry no measured outside share
// (exp), no fitting (fit) and no external mark (ext): on those the ion rule falls back to the kind. Run: node count.cjs <root>
const path=require('path'),root=path.resolve(process.argv[2]),{C,data}=require(path.join(root,'scripts/update-ship-examples.cjs')).loadRuntime(root);
let total=0,miss=[],versions={};
for(const [key,d] of Object.entries(data.designs)){const p=d.p;if(!p)continue;versions[p.profileVersion]=(versions[p.profileVersion]||0)+1;
 for(const m of p.modules||[]){if(!(C.COMBAT.exposed[m.k]>0))continue;total++;if(!Number.isFinite(m.exp)&&m.fit==null&&m.ext!==1)miss.push(`${key} ${m.k} ${m.name}`);}}
console.log(JSON.stringify({profileVersions:versions,exposedKindModules:total,withoutExpFitExt:miss.length,list:miss.slice(0,40)},null,1));
