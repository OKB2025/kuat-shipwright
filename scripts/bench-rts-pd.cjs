// Run node scripts/bench-rts-pd.cjs [path/to/baseline.js] [--flight] at the repo root.
// Exercise the normal menu battle clock, with real mounted profiles, no browser.
'use strict';
const fs=require('node:fs'),vm=require('node:vm'),zlib=require('node:zlib');
for(const f of ['data/reference.js','data/imperial2.js','data/fleet.js'])vm.runInThisContext(fs.readFileSync(f,'utf8'),{filename:f});
const profiles=['imperial','venator'].map(key=>{
 const data=JSON.parse(zlib.gunzipSync(fs.readFileSync('data/examples/'+key+'/prepared.json.gz')),
  (_,v)=>v&&typeof v.$num==='string'?Number(v.$num):v);
 return {key,p:data.profile,stats:data.displayStats};
});
function load(file){
 const {C,R}=vm.runInThisContext('(()=>{\n'+fs.readFileSync(file,'utf8')+'\nreturn {C:Core,R:Rts};})()',{filename:file});
 const designs=profiles.map(({key,p,stats})=>({key,name:key,p:C.emptyDesignProfile(p),info:R.designInfo(stats,p)}));
 return {file,C,R,designs};
}
function sample({C,R,designs},n,targets,flight=false){
 const w=R.createWorld({region:'kuat',seed:77,sensors:false,convoyMode:false,designs,
  sides:[{faction:'empire',ai:false},{faction:'republic',ai:false}],
  fleets:designs.map(({key})=>Array.from({length:4},()=>({design:key,air:[],ground:[],troops:0})))});
 const units=[...w.units.values()],sys=units[0].sys,defenders=units.filter(u=>u.side===0),attackers=units.filter(u=>u.side===1);
 for(const g of w.groups.values())Object.assign(g,{sys,inbound:null,order:{type:'hold'}});
 for(const ships of [defenders,attackers])ships.forEach((u,i)=>{
  if(!u.p.surface?.mounts?.length)throw Error('expected individual mounts');
  Object.assign(u,{sys,pos:[u.side?30000:0,0,3000*(i-1.5)],yaw:u.side?Math.PI:0,velocity:[0,0,0],warp:null,jump:null,
   order:{...u.order,type:'hold',fire:false,autoPointDefense:true}});
 });
 const rounds=Array.from({length:n},(_,i)=>{
  const u=attackers[i%4],t=defenders[i%targets];
  return {id:'m'+i,sys,side:u.side,from:u.id,target:t.id,n:1,kind:'shipMsl',tt:.047,range:60000,
   pos:[9000+(i*37%900),20*i%113-55,t.pos[2]+(u.pos[2]-t.pos[2])*.25+(i*13%120-60)],
   vel:[-2000,0,0],s:2000,life:45,traveled:21000,launchClearance:0,shipGuide:'radar'};
 });
 w.missiles.push(...rounds);
 const start=performance.now();
 if(R.step(w,.25)!==1)throw Error('expected one world tick');
 const ms=performance.now()-start;
 const cells=defenders.reduce((v,u)=>v+(u.pointDefenseLastFire?.cells?.length||0),0);
 if(!cells)throw Error('scenario did not engage point defence');
 const engaged=rounds.filter(m=>m.pdShotAt>0).length;
 if(!flight)return {ms,cells,engaged};
 for(let i=1;i<80&&w.missiles.length&&!w.result;i++)R.step(w,.25);
 const downed=rounds.filter(m=>m.downed>0).length,hit=rounds.filter(m=>m.hit>0).length;
 return {engaged,downed,hit,other:n-downed-hit,remaining:w.missiles.length};
}
const args=process.argv.slice(2),flight=args.includes('--flight');
const engines=[...args.filter(a=>a!=='--flight'),'js/core.js'].map(load);
if(!flight)for(let i=0;i<4;i++)for(const e of engines)sample(e,64,1);
for(const [n,targets] of [[64,1],[256,1],[256,4],[1024,4]]){
 const runs=engines.map(()=>[]);
 for(let i=0;i<(flight?1:13);i++)for(let j=0;j<engines.length;j++){
  const k=(i+j)%engines.length,r=sample(engines[k],n,targets,flight);
  if(flight||i>=2)runs[k].push(r);
 }
 console.log(JSON.stringify({n,targets,results:runs.map((a,i)=>({file:engines[i].file,...(flight?a[0]:a.sort((a,b)=>a.ms-b.ms)[5])}))}));
}
