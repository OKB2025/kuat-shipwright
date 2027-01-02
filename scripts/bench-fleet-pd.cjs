// Run from the repository root. An optional path to a previous js/core.js
// interleaves a baseline with the current implementation on identical snapshots.
'use strict';
const fs=require('node:fs'),vm=require('node:vm'),zlib=require('node:zlib');
const profile=k=>JSON.parse(zlib.gunzipSync(fs.readFileSync('data/examples/'+k+'/prepared.json.gz')),
 (_,v)=>v&&typeof v.$num==='string'?Number(v.$num):v).profile;
const I=profile('imperial'),V=profile('venator');
for(const f of ['data/reference.js','data/imperial2.js','data/fleet.js'])vm.runInThisContext(fs.readFileSync(f,'utf8'),{filename:f});
function load(file){
 const src=fs.readFileSync(file,'utf8');
 return vm.runInThisContext('(()=>{\n'+src+'\nreturn Core;})()',{filename:file});
}
function sample(C,n,targets,salvos,flight=false,startM=9000){
 const units=Array.from({length:8},(_,i)=>{
  const home=i<4,u=C.fleetUnit('s'+i,home?'imperial':'venator',home?I:V,home?1:0);
  u.order.fire=false;u.pos=[home?0:30000,0,3000*(i%4-1.5)];u.yaw=home?0:Math.PI;
  return u;
 });
 const b=C.fleetBattle(units,true);b.seed=77;b.missiles=[];
 for(let j=0;j<n;j++){
  const target=units[j%targets],salvo=j%salvos,u=units[4+salvo%4];
  const m=C.shipMissileRelease(b,u,target,{n:1,kind:'shipMsl',tt:.047,range:60000},{mode:'radar'});
  m.pos=[startM+Math.floor(salvo/4)*90,20*j%113-55,target.pos[2]+(u.pos[2]-target.pos[2])*.25+((j*13)%120-60)];
  m.vel=[-2000,0,0];m.s=2000;m.launchClearance=0;m.traveled=30000-startM;m.salvo=u.id+'@'+Math.floor(salvo/4);
 }
 if(flight){
  const rounds=b.missiles.slice(),byId=new Map(units.map(u=>[u.id,u])),down=new Set();
  let engagedFirst=0,downAt5km=0;
  for(let i=0;i<80&&b.missiles.length;i++){
   C.fleetTick(b,.25);
   if(i===0)engagedFirst=rounds.filter(m=>m.pdShotAt>0).length;
   for(const m of rounds)if(m.downed&&!down.has(m)){
    down.add(m);
    const center=byId.get(m.target).pos;
    if(Math.hypot(...m.pos.map((v,k)=>v-center[k]))>=5000)downAt5km++;
   }
  }
  const {hit=0,downed=0,pdDisabled=0}=b.missileLog||{};
  const expired=rounds.filter(m=>m.lost).length;
  if(b.missiles.length||downed+hit+expired!==n)throw Error('unresolved rounds in benchmark');
  return {engagedFirst,hit,downed,downAt5km,pdDisabled,expired};
 }
 const start=performance.now();
 C.fleetTick(b,.25);
 const ms=performance.now()-start;
 const cells=units.reduce((v,u)=>v+(u.pointDefenseLastFire?.cells?.length||0),0);
 if(!cells)throw Error('scenario did not engage point defence');
 return {ms,cells};
}
const args=process.argv.slice(2);
const engines=[...args.filter(a=>a!=='--flight'),'js/core.js'].map(file=>({file,C:load(file)}));
if(args.includes('--flight')){
 for(const [missiles,targets,salvos,startM] of [[64,1,8,9000],[256,1,32,9000],[256,4,32,9000],[64,1,8,22000],[256,1,32,22000]]){
  const results=engines.map(({C,file})=>({file,...sample(C,missiles,targets,salvos,true,startM)}));
  console.log(JSON.stringify({missiles,targets,salvos,startM,results}));
 }
 return;
}
for(let i=0;i<6;i++)for(const {C} of engines)sample(C,64,1,8);
for(const row of [[64,1,8],[256,1,4],[256,1,32],[256,4,32],[1024,4,128]]){
 const times=engines.map(()=>[]);
 for(let i=0;i<13;i++)for(let j=0;j<engines.length;j++){
  const k=(i+j)%engines.length,result=sample(engines[k].C,...row);
  if(i>=2)times[k].push(result);
 }
 const [missiles,targets,salvos]=row;
 console.log(JSON.stringify({missiles,targets,salvos,results:times.map((runs,k)=>({file:engines[k].file,...runs.sort((a,b)=>a.ms-b.ms)[5]}))}));
}
