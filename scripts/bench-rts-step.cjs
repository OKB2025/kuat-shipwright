// node scripts/bench-rts-step.cjs /path/to/before-core.js [--verify] [--air] or --core
// node --expose-gc scripts/bench-rts-step.cjs <before-core.js> --fleet
// node scripts/bench-rts-step.cjs <before-core.js> --fleet --verify
// Compare the menu battle, not the preview fleetTick or a rendering loop.
// Use a separate run for state comparison so its allocations never enter timings.
'use strict';
const fs=require('node:fs'),vm=require('node:vm'),zlib=require('node:zlib');
const {isDeepStrictEqual:same}=require('node:util');
const [before,...flags]=process.argv.slice(2),verify=flags.includes('--verify');
// --core compares the integrated step with a previous core.js (changed combat rules).
const compare=flags.includes('--core'),fleet=flags.includes('--fleet');
if(fleet&&compare)throw Error('Choose --fleet or --core');
if(compare&&verify)throw Error('Use --core alone. New combat rules change battle outcomes.');
let scenario='';
const air=flags.includes('--air')||compare||fleet?require('../tests/helpers/bundled-craft.cjs'):null;
if(!before)throw Error('Supply the previous js/core.js');
for(const f of ['data/reference.js','data/imperial2.js','data/fleet.js'])
 vm.runInThisContext(fs.readFileSync(f,'utf8'),{filename:f});
const engines=[before,'js/core.js'].map(filename=>vm.runInThisContext(
 '(()=>{\n'+fs.readFileSync(filename,'utf8')+'\nreturn {C:Core,R:Rts};})()',{filename}));
const files=['imperial','venator'].map(key=>[key,zlib.gunzipSync(
 fs.readFileSync('data/examples/'+key+'/prepared.json.gz')).toString()]);
function designs({C,R}){
 return files.map(([key,json])=>{
  const data=JSON.parse(json,(_,v)=>v&&typeof v.$num==='string'?Number(v.$num):v);
  const p=data.profile;
  return {key,name:key,p:C.emptyDesignProfile(p),info:R.designInfo(data.displayStats,p)};
 });
}
function battle({R},designs,count){
 const scenarios=compare||fleet,flying=scenarios?scenario!=='ships':!!air,far=scenario==='formation';
 const fire=!scenarios||scenario==='ships'||scenario==='mixed',separation=fire?8000:far?2000000:100000;
 const missile=scenarios&&scenario!=='mixed';
 if(missile&&flying)R.setCraftDuty(air.tie_in,'interceptor');
 const start=performance.now();
 const w=R.createWorld({region:'kuat',seed:77,sensors:true,convoyMode:false,designs,
  sides:[{faction:'empire',ai:false},{faction:'republic',ai:false}],
  fleets:designs.map(({key})=>Array.from({length:count},()=>({design:key,air:flying?[{craft:key==='imperial'?(missile?air.tie_in:air.tie_ln):air.xwing,n:12,wingNo:1}]:[],ground:[],troops:0})))});
 const units=[...w.units.values()],sys=units[0].sys;
 for(const g of w.groups.values())Object.assign(g,{sys,inbound:null,order:{type:'hold'}});
 units.forEach((u,i)=>{
  if(!u.p.surface?.mounts?.length)throw Error('Expected individual mounts');
  Object.assign(u,{sys,pos:[u.side?separation:0,0,3000*(i%count-1.5)],yaw:u.side?Math.PI:0,
   velocity:[0,0,0],warp:null,jump:null,order:{...u.order,type:'hold',fire,autoPointDefense:fire}});
 });
 if(flying){
  for(const wing of w.wings.values()){
   R.orderWing(w,wing.id,{type:'cap',point:[separation/2,0,0],radius:2000});wing.phase='go';
   for(const id of wing.squads){
    const s=w.squads.get(id),side=s.side?1:-1,home=w.units.get(s.ship)||w.units.get(s.home);
    Object.assign(s,{sys,state:'out',ops:null,n:s.n0,slots:Array.from({length:s.n0},(_,i)=>i),
     t:0,runs:0,ran:false,fired:false,laserGas:null,lifeSupport:null,pos:[separation/2+side*(far?500000:scenario==='intercept'?1750:850),100,home.pos[2]],
     h:[-side,0,0],vel:[-side*200,0,0],launched:w.time});
   }
  }
 }
 const setup=performance.now()-start,draws=[];
 if(verify){const rand=w.rand;w.rand=()=>{const n=rand();draws.push(n);return n;};}
 return {w,units,setup,draws,R,ms:[],shots:0,flak:0,individual:0,rejoin:0};
}
// Compare all dynamic state including power ledgers, heat, fuel, orders,
// projectiles and events. Compare the large static profiles at the end only.
function state({w,units,draws},full){
 const result={...w,rand:draws};
 if(!full){
  result.designs=null;
  result.units=units.map(u=>({...u,p:null,_engineHeatFull:u._engineHeatFull?.W}));
 }
 return result;
}
function series(count,steps,first,separate=false){
 const inputs=engines.map(designs),runs=[];
 for(const k of [first,1-first])runs[k]=battle(engines[k],inputs[k],count);
 if(separate)for(const r of runs)for(const u of r.units){
  u.order.fire=false;u.order.autoPointDefense=false;
 }
 for(let i=0;i<steps;i++){
  // Exercise the return to formation with a gap in the slot list. Leave the
  // individual craft in reverse order to cover non-contiguous slot lookup.
  if(separate&&i===4)for(const r of runs)for(const s of r.w.squads.values()){
   if(!s.ind?.length)throw Error('Expected close engagement');
   const dz=s.side?50000:-50000;
   s.pos[2]+=dz;
   for(const q of s.ind)q.pos[2]+=dz;
   s.ind.splice(2,1);s.slots.splice(2,1);s.n--;s.ind.reverse();
  }
  for(let j=0;j<2;j++){
   const r=runs[(first+i+j)%2],start=performance.now();
   const n=r.R.step(r.w,.25);
   r.ms.push(performance.now()-start);
   if(n!==1)throw Error('Expected one complete tick');
   if(r.units.some(u=>u.lastShot))r.shots++;
   if(air){
    if(r.units.some(u=>u.flakLast?.at===r.w.time))r.flak++;
    for(const s of r.w.squads.values())if(s.ind?.length){
     r.individual+=s.ind.length;if(s.indJoin!=null)r.rejoin+=s.ind.length;
    }
   }
  }
  if(verify){
   const [a,b]=runs.map(r=>state(r,i===steps-1));
   if(!same(a,b))throw Error('Mismatch at '+count+' vs '+count+' tick '+i+': '+Object.keys(a).filter(k=>!same(a[k],b[k])));
   for(const r of runs)r.draws.length=0;
  }
 }
 return runs;
}
const round=x=>Math.round(x*10)/10;
if(fleet){
 // Measure one battle at a time, alternating the order. Use a disposable world for warm-up
 // and fresh profiles for every run, including first use of each hull.
 if(!verify&&!global.gc)throw Error('Run --fleet with node --expose-gc');
 for(const [name,n] of [['ships',4],['formation',4],['intercept',2],['mixed',2],['mixed',4],['ships',8]]){
  scenario=name;
  const steps=name==='ships'||name==='mixed'?85:40;
  if(verify){
   series(n,steps,0);
   console.log(JSON.stringify({name,ships:2*n,matched:steps}));
   continue;
  }
  const results=[[],[]];
  for(let i=-1;i<3;i++)for(const k of i&1?[1,0]:[0,1]){
   const engine=engines[k],r=battle(engine,designs(engine),n);
   global.gc();
   for(let j=0;j<(i<0?16:steps);j++){
    const start=performance.now(),count=r.R.step(r.w,.25);
    r.ms.push(performance.now()-start);
    if(count!==1)throw Error('Expected one complete tick');
   }
   if(i>=0)results[k].push(r.ms);
  }
  function stats(runs){
   const ms=runs.flat().sort((a,b)=>a-b),q=p=>round(ms[Math.ceil(p*ms.length)-1]);
   return {ticks:ms.length,median:q(.5),p95:q(.95),max:q(1),over14:ms.filter(x=>x>14).length,
    at8_25:runs.map(run=>round(run[32])),runs};
  }
  console.log(JSON.stringify({name,ships:2*n,before:stats(results[0]),after:stats(results[1])}));
 }
}else if(compare){
 // Alternate both the construction and first-to-step order. Warm up in
 // disposable worlds, then measure the entire opening, including first fire.
 const reps=Number(process.env.REPS||4);
 const round=x=>Math.round(x*100)/100;
 const cpu=()=>{const u=process.cpuUsage();return (u.user+u.system)/1000;};
 for(const [name,n] of [['ships',4],['formation',4],['intercept',2],['mixed',2]]){
  if(process.env.ONLY&&!process.env.ONLY.split(',').includes(name))continue;
  scenario=name;const steps=name==='ships'||name==='mixed'?85:40;
  const results=engines.map(()=>({wall:[],cpu:[],runs:[]}));
  for(let r=-1;r<reps;r++){
   const pair=[],first=r&1;
   for(const k of [first,1-first]){
    const a=battle(engines[k],designs(engines[k]),n);
    pair[k]={...a,track:new Set(),single:0,live:0,guns:0};
   }
   for(let i=0;i<(r<0?16:steps);i++){
    const j=(i+first)%2;
    for(const k of [j,1-j]){
     const a=pair[k],t=performance.now(),c=cpu();
     const count=a.R.step(a.w,.25);
     const elapsed=cpu()-c,ms=performance.now()-t;
     if(count!==1)throw Error('Unexpected clock advance');
     if(r<0)continue;
     results[k].wall.push(ms);results[k].cpu.push(elapsed);
     for(const m of a.w.missiles)if(m.airTarget)a.track.add(m.id);
     let single=0,live=0;
     for(const q of a.w.squads.values()){single+=q.ind?.length||0;live+=q.n;}
     a.single=Math.max(single,a.single);a.live=live;
     if(a.units.some(u=>u.lastShot))a.guns++;
    }
   }
   if(r>=0)pair.forEach((a,k)=>{
    if((name==='formation'&&(a.single||a.live!==24*n||a.guns||a.track.size))||
       (name==='intercept'&&(!a.single||k===1&&!a.track.size))||
       (name==='mixed'&&(!a.single||!a.guns))||(name==='ships'&&!a.guns))throw Error('Invalid scenario '+JSON.stringify({name,k,single:a.single,guns:a.guns,missiles:a.track.size}));
    results[k].runs.push({single:a.single,live:a.live,missiles:a.track.size,guns:a.guns});
   });
  }
  function stats({wall,cpu,runs}){
   const q=(l,p)=>round(l.slice().sort((a,b)=>a-b)[Math.ceil(p*l.length)-1]);
   return {ticks:wall.length,wallMedian:q(wall,.5),wall95:q(wall,.95),cpuMedian:q(cpu,.5),cpu95:q(cpu,.95),cpuMean:round(cpu.reduce((a,b)=>a+b)/cpu.length),runs};
  }
  console.log(JSON.stringify({name,ships:n*2,craft:name==='ships'?0:24*n,before:stats(results[0]),after:stats(results[1])}));
 }
}else{
if(!verify)series(2,42,0);
for(const n of [2,4,8]){
 const samples=Array.from({length:verify?1:2},(_,i)=>series(n,85,i));
 const results=engines.map((_,k)=>{
  const runs=samples.map(s=>s[k]),ms=runs.flatMap(r=>r.ms.slice(5)).sort((a,b)=>a-b);
  const q=p=>round(ms[Math.ceil(ms.length*p)-1]);
  if(!runs.every(r=>r.shots>0))throw Error('No gunnery');
  return {shots:runs[0].shots,setupMs:runs.map(r=>round(r.setup)),ticks:ms.length,
   median:q(.5),p95:q(.95),max:q(1),over14:ms.filter(x=>x>14).length,
   totalMs:runs.map(r=>round(r.setup+r.ms.reduce((a,b)=>a+b,0)))};
 });
 if(air){
  const {flak,individual,rejoin}=samples[0][0];
  console.log(JSON.stringify({craft:24*n,flakTicks:flak,individualSteps:individual,rejoinSteps:rejoin}));
 }
 console.log(JSON.stringify(verify?{ships:n*2,matched:85,shots:results[0].shots}:{ships:n*2,before:results[0],after:results[1]}));
}
if(verify&&air){
 const [r]=series(2,36,0,true);
 if(!r.rejoin)throw Error('Missing rejoin');
 console.log(JSON.stringify({ships:4,matched:36,rejoinSteps:r.rejoin}));
}

}
