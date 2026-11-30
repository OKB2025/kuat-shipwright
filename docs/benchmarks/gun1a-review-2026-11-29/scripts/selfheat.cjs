const fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
const [root,k,mode]=process.argv.slice(2);
const cx=vm.createContext({console:{log(){},warn(){},error:console.error}});
for(const f of ['data/reference.js','data/imperial2.js','data/fleet.js','js/core.js'])vm.runInContext(fs.readFileSync(path.join(root,f),'utf8'),cx,{filename:f});
const C=vm.runInContext('Core',cx),F=vm.runInContext('YardFleetData',cx).designs,copy=x=>JSON.parse(JSON.stringify(x));
const a=C.fleetUnit('a','imperial',copy(F.imperial.p),0),t=C.fleetUnit('t',k,copy(F[k].p),1);
a.pos=[0,0,0];t.pos=[mode==='far'?400000:9000,0,-500];a.yaw=0;t.yaw=Math.PI;a.velocity=[0,0,0];t.velocity=[0,0,0];
a.order={...a.order,type:'hold',fire:false};t.order=mode==='move'?{...t.order,type:'move',to:[-100000,0,0],fire:false}:{...t.order,type:'attack',target:'a',fire:mode!=='nofire'};
const b=C.fleetBattle([a,t],true);b.seed=1;let ev=null;
for(let s=0;s<240;s++){C.fleetTick(b,.25,{});const e=b.events.find(e=>/熱限界/.test(e.text));if(e){ev=e;break;}}
console.log(root.slice(-6),k,mode,ev?('heat limit at '+ev.time):'no heat limit in 60 s','peak',t.ht?.peak?.toFixed(3));
