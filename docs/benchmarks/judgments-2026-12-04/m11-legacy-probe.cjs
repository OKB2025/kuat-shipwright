const fs=require('fs'),path=require('path'),vm=require('vm');const root=path.resolve(process.argv[2]||'.');
const cx=vm.createContext({console:{log(){},warn(){},error:console.error}});for(const f of ['data/reference.js','data/imperial2.js','data/fleet.js','js/core.js'])vm.runInContext(fs.readFileSync(path.join(root,f),'utf8'),cx,{filename:f});
const C=vm.runInContext('Core',cx),src=fs.readFileSync(path.join(root,'tests/missile-launcher-clearance.cjs'),'utf8');
const i=src.indexOf('function profile(');const j=src.indexOf('\n}\n',i)+3;vm.runInContext(src.slice(i,j)+';this.profile=profile;',cx);
for(const [x,z] of [[-200,0],[0,800],[0,1500],[-500,300]]){const p=cx.profile(false),q=cx.profile(false);q.msl=0;q.imsl=0;q.modules=q.modules.slice(0,1);
 const a=C.fleetUnit('a','A',p,0),b=C.fleetUnit('b','B',q,1);a.pos=[0,0,0];b.pos=[x,0,z];for(const s of b.sec||[]){s.max*=1e6;s.s=s.max;}a.order={...a.order,type:'hold',target:'b',fire:true};b.order={...b.order,type:'hold',fire:false,autoPointDefense:false};
 const B=C.fleetBattle([a,b],true);B.seed=7;let ext=0,kinds=new Set(),rd=0,n=0;for(let t=0;t<60;t+=.25){C.fleetTick(B,.25,{});for(const m of B.missiles){n++;kinds.add(m.kind);if(m.rd)rd++;if(m.extend)ext++;}}
 console.log(JSON.stringify({at:[x,z],kinds:[...kinds],rdSteps:rd,steps:n,extendSteps:ext,log:B.missileLog}));}
