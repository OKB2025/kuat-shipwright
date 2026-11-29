const fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
const [root,k]=process.argv.slice(2);
const cx=vm.createContext({console:{log(){},warn(){},error:console.error}});
for(const f of ['data/reference.js','data/imperial2.js','data/fleet.js','js/core.js'])vm.runInContext(fs.readFileSync(path.join(root,f),'utf8'),cx,{filename:f});
const C=vm.runInContext('Core',cx),F=vm.runInContext('YardFleetData',cx).designs,copy=x=>JSON.parse(JSON.stringify(x));
const a=C.fleetUnit('a','imperial',copy(F.imperial.p),0),t=C.fleetUnit('t',k,copy(F[k].p),1);
a.pos=[0,0,0];t.pos=[9000,0,-500];a.yaw=0;t.yaw=Math.PI;a.velocity=[0,0,0];t.velocity=[0,0,0];
a.order={...a.order,type:'attack',target:'t',fire:false};t.order={...t.order,type:'attack',target:'a',fire:process.env.NOFIRE?false:true};
const b=C.fleetBattle([a,t],true);b.seed=1;const S=r=>r?r.reduce((x,y)=>x+(y||0),0):0,E=x=>(+x).toExponential(2);
for(let s=0;s<4;s++){C.fleetTick(b,.25,{});const h=t.ht;console.log(b.time,'e',JSON.stringify(Object.fromEntries(Object.entries(h.e||{}).map(([q,v])=>[q,E(v)]))),'engineE',E(S(h.engineE)),'reactorE',E(S(h.reactorE)),'feedE',E(S(h.feedE)),'esw',E(S(h.esw)),'energy',(+t.energy).toFixed(1),'fire',JSON.stringify(t.fire?.slice?.(0,3)));}
