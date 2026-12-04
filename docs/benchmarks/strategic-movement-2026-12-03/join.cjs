// How a squadron comes back into formation after an air fight or an attack run. usage: MODE=fight|run [CRAFT=..] [AP=bow] node join.cjs <root> [seconds]
const fs=require('fs'),path=require('path'),vm=require('vm');const root=process.argv[2],T=+process.argv[3]||300,cx=vm.createContext({console:{log(){},warn(){},error(){}}});
for(const f of ['data/reference.js','data/imperial2.js','data/user-examples.js','data/fleet.js','js/core.js'])vm.runInContext(fs.readFileSync(path.join(root,f),'utf8'),cx,{filename:f});
const {C,R,D}=vm.runInContext('({C:Core,R:Rts,D:YardFleetData.designs})',cx),plain=v=>JSON.parse(JSON.stringify(v)),mode=process.env.MODE||'run';
const da=plain(D.venator),db=plain(D[mode==='fight'?'venator':'imperial']);da.key='A';db.key='B';
const w=R.createWorld({mode:'test',region:'kuat',seed:+process.env.SEED||13,sensors:false,designs:[da,db],sides:[{faction:'rebel',ai:false},{faction:'empire',ai:false}],fleets:[[{design:'A',air:[{craft:process.env.CRAFT||'xwing',n:12,wingNo:1}]}],[{design:'B',air:mode==='fight'?[{craft:'tie_ln',n:12,wingNo:1}]:[]}]]});
const gs=[...w.groups.values()],g=gs.find(g=>g.side===0),fg=gs.find(g=>g.side===1),u=w.units.get(g.flag),t=w.units.get(fg.flag),f=[Math.cos(u.yaw),0,Math.sin(u.yaw)];
fg.sys=u.sys;t.sys=u.sys;t.pos=C.add(u.pos,C.mul(f,mode==='fight'?60000:40000));t.yaw=u.yaw+Math.PI;t.velocity=[0,0,0];R.orderGroup(w,fg.id,{type:'hold'});R.orderGroup(w,g.id,{type:'hold'});
for(const s of w.squads.values())if(s.home===t.id){s.sys=t.sys;s.pos=t.pos.slice();}
if(mode==='fight'){const mid=C.add(u.pos,C.mul(f,30000));for(const wg of w.wings.values())R.orderWing(w,wg.id,{type:'cap',point:mid,radius:6000});}else R.orderWing(w,[...w.wings.values()].find(x=>x.side===0).id,{type:'strike',target:t.id,approach:process.env.AP||'bow'});
const ev=[],st=new Map();let maxStep=0,maxSq=0;
for(let tm=0;tm<T;tm+=.25){const b=new Map();for(const s of w.squads.values())b.set(s.id,{ind:!!s.ind,join:s.ind&&s.indJoin!=null,pos:s.pos&&s.pos.slice(),far:s.joinFar,cr:new Map((s.ind||[]).map(q=>[q.id,q.pos.slice()])),pl:s.ind?null:null});R.tick(w,.25);
 for(const s of w.squads.values()){const a=b.get(s.id);if(!a||s.state!=='out')continue;const join=!!(s.ind&&s.indJoin!=null),v=C.len(s.vel||[0,0,0]);
  if(a.pos&&s.pos){const d=C.len(C.sub(s.pos,a.pos));if(d>v*.25+60&&d>maxSq){maxSq=d;ev.push(`${w.time} ${s.craft} squadron point moved ${d.toFixed(0)} m in a step (speed ${v.toFixed(0)})`);}}
  for(const q of s.ind||[]){const p=a.cr.get(q.id);if(p)maxStep=Math.max(maxStep,C.len(C.sub(q.pos,p))-C.len(q.vel)*.25);}
  if(!a.join&&join)st.set(s.id,{t0:w.time,spread:Math.max(...s.ind.map(q=>C.len(C.sub(q.pos,s.pos))))});
  if(a.join&&!join){const x=st.get(s.id)||{};ev.push(`${w.time} ${s.craft} ${s.state} ${s.ind?'taken up again (fight/run)':'formation'} after ${(w.time-x.t0).toFixed(2)} s; spread at start ${x.spread?.toFixed(0)} m; furthest craft from its place at the last step ${a.far?.toFixed(1)} m`);}
  if(!a.ind&&s.ind)ev.push(`${w.time} ${s.craft} broke (${s.indRun?'run':'fight'})`);}}
console.log(ev.join('\n'));console.log(JSON.stringify({maxCraftStepBeyondOwnSpeedM:+maxStep.toFixed(1),left:[...w.squads.values()].map(s=>s.craft+':'+s.n+':'+(s.downs||[]).map(d=>d.why).join('')),runs:[...w.squads.values()].map(s=>s.runs||0),dmg:[...w.squads.values()].map(s=>+(s.dmg||0).toFixed(5))}));
