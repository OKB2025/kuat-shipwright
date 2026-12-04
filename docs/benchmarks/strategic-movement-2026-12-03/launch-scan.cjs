// Which example carriers lose a launched squadron to their own hull: for every design with hangar mouths, each mouth's forming point against the hull's height field.
const fs=require('fs'),path=require('path'),vm=require('vm');const root=process.argv[2],cx=vm.createContext({console:{log(){},warn(){},error:console.error}});
for(const f of ['data/reference.js','data/imperial2.js','data/user-examples.js','data/fleet.js','js/core.js'])vm.runInContext(fs.readFileSync(path.join(root,f),'utf8'),cx,{filename:f});
const {C,R,D,P}=vm.runInContext('({C:Core,R:Rts,D:YardFleetData.designs,P:YardFleetData})',cx);
const rows=[];for(const [k,d] of Object.entries(D)){const p=d.p;if(!p)continue;const ms=p.mouths||[];if(!ms.length)continue;const sh=C.hullShape(p);
 ms.forEach((m,i)=>{const e=C.add(m.p,C.mul(m.n,R.RULES.exitD)),tb=C.hullTB(sh,e,0),inside=!!tb&&e[1]<=tb[0]&&e[1]>=tb[1];rows.push({design:k,mouth:i,n:m.n.map(x=>+x.toFixed(2)).join(','),end:e.map(x=>+x.toFixed(0)).join(','),hull:tb?tb.map(x=>+x.toFixed(0)).join('..'):'-',inside});});}
console.log('designs with mouths',new Set(rows.map(r=>r.design)).size,'mouths',rows.length,'ending inside the hull',rows.filter(r=>r.inside).length);for(const r of rows.filter(r=>r.inside))console.log(JSON.stringify(r));
