// A ship fires at a non-firing ISD for N s; fired TT/s vs its profile rate, turret fill and ship heat. usage: node fastgun.cjs <root> <profiles.json|-> key [dist] [sec]
const fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');const [root,pj,k,distS,secS]=process.argv.slice(2);
const cx=vm.createContext({console:{log(){},warn(){},error:console.error}});
for(const f of ['data/reference.js','data/imperial2.js','data/fleet.js','js/core.js'])vm.runInContext(fs.readFileSync(path.join(root,f),'utf8'),cx,{filename:f});
const C=vm.runInContext('Core',cx),F=vm.runInContext('YardFleetData',cx).designs,copy=x=>JSON.parse(JSON.stringify(x)),P=pj!=='-'?JSON.parse(fs.readFileSync(pj)):{};
const pa=copy(P[k]||F[k].p),a=C.fleetUnit('a',k,pa,0),t=C.fleetUnit('t','imperial',copy(F.imperial.p),1);a.pos=[0,0,0];t.pos=[+(distS||4000),0,0];a.yaw=0;t.yaw=Math.PI;a.velocity=[0,0,0];t.velocity=[0,0,0];
a.order={...a.order,type:'attack',target:'t',fire:true};t.order={...t.order,type:'hold',fire:false};const b=C.fleetBattle([a,t],true);b.seed=1;let tt=0,t0=null,last=0;const SEC=+(secS||60);
for(let s=0;s<SEC/0.25;s++){const sh=C.fleetTick(b,.25,{})||[];for(const q of sh)if(q.from==='a'){tt+=q.fired??q.gun??0;if(t0==null)t0=b.time;}
 if(b.time-last>=10||s===0){last=b.time;const ms=(a.p.surface?.mounts||[]).filter(m=>m.heat);console.log(' t',b.time,'firedTT',tt.toPrecision(3),'fill',ms.map(m=>C.surfaceTurretFill?C.surfaceTurretFill(a,m).toFixed(2):'?').join('/'),'shipHeat',a.ht?.peak?.toFixed(3),'qJ/cap',a.ht?(a.ht.qJ/a.ht.capacityJ).toFixed(3):'-','wpnW',(a.pw?.wpn||0).toExponential(2),'engF',(a.engF||0).toFixed(2));}
 if(a.dead||t.dead)break;}
const ev=b.events.filter(e=>e.id==='a').slice(0,4).map(e=>e.time+':'+e.text);
console.log(k,'fired TT/s',(tt/Math.max(1e-9,b.time-(t0||0))).toPrecision(3),'profile gunRateBest',pa.gunRateBest.toPrecision(3),'first',t0,'events',JSON.stringify(ev));
