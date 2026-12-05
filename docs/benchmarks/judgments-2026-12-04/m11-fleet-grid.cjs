// M-11 in the fleet battle (fleetMissilesFly, the trial's and the fleet screen's path): tests/fleet-missiles-arrive.cjs's duel (an MC75
// whose cell launchers fire the air missile, guns removed, against a tough Dreadnaught holding fire), the target placed near the MC75
// at several bearings; 60 s; rounds launched, hit, lost. argv[2] = root.
const fs=require('fs'),vm=require('vm'),path=require('path'),root=process.argv[2],cx=vm.createContext({console:{log(){},warn(){},error(){}}});
for(const f of ['data/reference.js','data/imperial2.js','data/fleet.js','js/core.js'])vm.runInContext(fs.readFileSync(path.join(root,f),'utf8'),cx,{filename:f});
const C=vm.runInContext('Core',cx),F=vm.runInContext('YardFleetData',cx),plain=x=>JSON.parse(JSON.stringify(x));
function duel(pos){const pa=plain(F.designs.mc75.p);pa.gunArcs=pa.gunArcs.map(()=>0);pa.ionArcs=(pa.ionArcs||[]).map(()=>0);
 pa.modules=[...pa.modules,{k:'sensor',name:'dome (fixture)',size:31527,trackVol:30340,share:1,at:.5,domain:'main'}];
 const a=C.fleetUnit('a','mc75',pa,0),b=C.fleetUnit('b','dreadnaught',plain(F.designs.dreadnaught.p),1);b.pos=pos;b.yaw=Math.PI;for(const x of b.sec){x.max*=1e6;x.s=x.max;}
 a.order={...a.order,type:'hold',target:'b',fire:true};b.order={...b.order,type:'hold',fire:false,autoPointDefense:false};const B=C.fleetBattle([a,b],true);B.seed=7;return {a,b,B};}
let tot={l:0,h:0};const rows=[];
for(const pos of [[-500,0,0],[-1000,0,0],[-2000,0,0],[0,0,800],[0,0,1500],[0,600,0],[1200,0,300],[3000,0,0],[-1500,0,1500]]){const f=duel(pos),r0=f.a.ammo.reduce((n,v)=>n+(v||0),0);let orbit=0;
 for(let t=0;t<60;t+=.25){C.fleetTick(f.B,.25,{});}
 const launched=r0-f.a.ammo.reduce((n,v)=>n+(v||0),0),L=f.B.missileLog||{};tot.l+=launched;tot.h+=L.hit||0;
 rows.push(`target ${pos.join(',')}: launched ${launched}, hit ${(L.hit||0).toFixed(2)}, log ${JSON.stringify(L).slice(0,160)}`);}
rows.push(`total launched ${tot.l}, hit ${tot.h.toFixed(2)}`);console.log(rows.join('\n'));
