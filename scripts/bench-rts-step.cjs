// node scripts/bench-rts-step.cjs /path/to/before-core.js [--verify]
// Compare the menu battle, not the preview fleetTick or a rendering loop.
// Use a separate run for state comparison so its allocations never enter timings.
'use strict';
const fs=require('node:fs'),vm=require('node:vm'),zlib=require('node:zlib');
const {isDeepStrictEqual:same}=require('node:util');
const [before,...flags]=process.argv.slice(2),verify=flags.includes('--verify');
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
 const start=performance.now();
 const w=R.createWorld({region:'kuat',seed:77,sensors:true,convoyMode:false,designs,
  sides:[{faction:'empire',ai:false},{faction:'republic',ai:false}],
  fleets:designs.map(({key})=>Array.from({length:count},()=>({design:key,air:[],ground:[],troops:0})))});
 const units=[...w.units.values()],sys=units[0].sys;
 for(const g of w.groups.values())Object.assign(g,{sys,inbound:null,order:{type:'hold'}});
 units.forEach((u,i)=>{
  if(!u.p.surface?.mounts?.length)throw Error('Expected individual mounts');
  Object.assign(u,{sys,pos:[u.side?8000:0,0,3000*(i%count-1.5)],yaw:u.side?Math.PI:0,
   velocity:[0,0,0],warp:null,jump:null,order:{...u.order,type:'hold',fire:true,autoPointDefense:true}});
 });
 const setup=performance.now()-start,draws=[];
 if(verify){const rand=w.rand;w.rand=()=>{const n=rand();draws.push(n);return n;};}
 return {w,units,setup,draws,R,ms:[],shots:0};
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
function series(count,steps,first){
 const inputs=engines.map(designs),runs=[];
 for(const k of [first,1-first])runs[k]=battle(engines[k],inputs[k],count);
 for(let i=0;i<steps;i++){
  for(let j=0;j<2;j++){
   const r=runs[(first+i+j)%2],start=performance.now();
   const n=r.R.step(r.w,.25);
   r.ms.push(performance.now()-start);
   if(n!==1)throw Error('Expected one complete tick');
   if(r.units.some(u=>u.lastShot))r.shots++;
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
 console.log(JSON.stringify(verify?{ships:n*2,matched:85,shots:results[0].shots}:{ships:n*2,before:results[0],after:results[1]}));
}
