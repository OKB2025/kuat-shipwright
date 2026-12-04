// Load of the per-craft air model (Core.fleetAirSetup / fleetTick): time per 0.25 s step by the number of craft in the air.
// usage: node load-craft.cjs <root> <squadrons per side> [seconds=120] [airCtl=squadrons]   (ISD with TIEs vs MC75 with X/Y wings, 80 km apart, both strike)
const fs=require('fs'),path=require('path'),vm=require('vm');const [root,nQ='2',secs='120',ctl]=process.argv.slice(2),cx=vm.createContext({console:{log(){},warn(){},error:console.error}});
for(const f of ['data/reference.js','data/imperial2.js','data/user-examples.js','data/fleet.js','js/core.js'])vm.runInContext(fs.readFileSync(path.join(root,f),'utf8'),cx,{filename:f});
const C=vm.runInContext('Core',cx),F=vm.runInContext('YardFleetData',cx),plain=x=>JSON.parse(JSON.stringify(x));
const profiles={};for(const k of ['craft_tie_ln','craft_tie_sa','craft_xwing',C.FLEET_AIR.roles.ywing.key]){const xs=C.buildDesign(k),S=C.computeStats(xs);profiles[k]={p:C.fleetProfile(S,xs.name,xs),liftSpare:Math.max(0,(S.craftSystems?.landingSupport||0)-S.mass)};}
const isd=C.fleetUnit('isd','imperial',plain(F.designs.imperial.p),1),foe=C.fleetUnit('foe','mc75',plain(F.designs.mc75.p),0);isd.pos=[40000,0,0];isd.yaw=Math.PI;foe.pos=[-40000,0,0];
const n=+nQ,cap=+(ctl||n);isd.p.airCtl=cap;foe.p.airCtl=cap;for(const u of [isd,foe])u.order={...u.order,type:'hold',fire:false};
const B=C.fleetBattle([foe,isd],true);B.seed=5;const h=Math.ceil(n/2),l=n-h;
C.fleetAirSetup(B,[{home:'isd',type:'tie_sa',count:12*l},{home:'isd',type:'tie_ln',count:12*h},{home:'foe',type:'ywing',count:12*l},{home:'foe',type:'xwing',count:12*h}].filter(x=>x.count),profiles,{});B.air.posture[0].strike=B.air.posture[1].strike=true;
const ts=[],by=[];let peak=0;const t0=process.hrtime.bigint();
for(let s=0;s<+secs;s+=.25){const a=process.hrtime.bigint();C.fleetTick(B,.25,{});const ms=Number(process.hrtime.bigint()-a)/1e6;ts.push(ms);const live=B.units.filter(u=>C.craftUnit(u)&&!u.dead&&!u.absent&&!u.out).length;by.push([live,ms]);if(live>peak)peak=live;}
const srt=ts.slice().sort((a,b)=>a-b),sum=ts.reduce((a,b)=>a+b,0),top=by.filter(x=>x[0]>=peak*.9),left=[0,1].map(t=>B.units.filter(u=>C.craftUnit(u)&&u.team===t&&!u.dead).length);
console.error(JSON.stringify({squadronsPerSide:n,craftSetUp:n*24,units:B.units.length,peakCraftInAir:peak,craftLeft:left,ticks:ts.length,meanMs:+(sum/ts.length).toFixed(1),p50:+srt[srt.length>>1].toFixed(1),p95:+srt[Math.floor(srt.length*.95)].toFixed(1),maxMs:+srt.at(-1).toFixed(1),meanMsNearPeak:+(top.reduce((a,x)=>a+x[1],0)/top.length).toFixed(1),wallS:+(Number(process.hrtime.bigint()-t0)/1e9).toFixed(1)}));
